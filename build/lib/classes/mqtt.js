"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var mqtt_exports = {};
__export(mqtt_exports, {
  MQTTClientClass: () => MQTTClientClass,
  MQTTServerClass: () => MQTTServerClass,
  minimalMqttFilters: () => minimalMqttFilters,
  mqttFilterCovers: () => mqttFilterCovers,
  mqttTopicMatches: () => mqttTopicMatches
});
module.exports = __toCommonJS(mqtt_exports);
var import_mqtt = __toESM(require("mqtt"));
var import_level = require("level");
var import_aedes_persistence_level = __toESM(require("aedes-persistence-level"));
var factory = __toESM(require("aedes-server-factory"));
var import_library = require("../controller/library");
var import_aedes = require("aedes");
var import_node_crypto = require("node:crypto");
var import_promises = require("node:timers/promises");
var forge = __toESM(require("node-forge"));
var import_berry_install = require("../tools/berry-install");
var import_tft_version = require("../tools/tft-version");
var import_used_resources = require("../tools/used-resources");
var import_mqtt_access = require("./mqtt-access");
var import_retained_queue = require("./retained-queue");
function mqttTopicMatches(filter, topic) {
  const f = filter.split("/");
  const t = topic.split("/");
  for (let i = 0; i < f.length; i++) {
    if (f[i] === "#") {
      return true;
    }
    if (i >= t.length) {
      return false;
    }
    if (f[i] !== "+" && f[i] !== t[i]) {
      return false;
    }
  }
  return f.length === t.length;
}
function mqttFilterCovers(filter, other) {
  const a = filter.split("/");
  const b = other.split("/");
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "#") {
      return true;
    }
    if (i >= b.length || b[i] === "#") {
      return false;
    }
    if (a[i] !== "+" && a[i] !== b[i]) {
      return false;
    }
  }
  return a.length === b.length;
}
function minimalMqttFilters(filters) {
  const distinct = [...new Set(filters)];
  return distinct.filter((f) => !distinct.some((o) => o !== f && mqttFilterCovers(o, f)));
}
class MQTTClientClass extends import_library.BaseClass {
  client;
  data = {};
  ready = false;
  messageCallback;
  clientId;
  // Flat registry of subscriptions (topic + callback)
  subscriptDB = [];
  // Filters subscribed at the broker - never two overlapping ones, see minimalMqttFilters()
  brokerTopics = /* @__PURE__ */ new Set();
  _onConnect;
  _onDisconnect;
  constructor(adapter, ip, port, username, password, tls, callback) {
    super(adapter, "mqttClient");
    this.clientId = `iobroker_${(0, import_node_crypto.randomUUID)()}`;
    this.messageCallback = callback;
    this.client = import_mqtt.default.connect(`${tls ? "tls" : "mqtt"}://${ip}:${port}`, {
      username,
      password,
      clientId: this.clientId,
      rejectUnauthorized: false
    });
    this.client.on("connect", () => {
      this.log.debug("MQTT connected.");
      this.ready = true;
      if (this._onConnect) {
        this._onConnect.callback(this._onConnect.timeout);
      }
      void this.adapter.setState("info.connection", true, true);
    });
    this.client.on("disconnect", () => {
      this.ready = false;
      this.log.info("MQTT disconnected (graceful).");
      if (this._onDisconnect) {
        void this._onDisconnect.callback(this._onDisconnect.timeout);
      }
      void this.adapter.setState("info.connection", false, true);
    });
    this.client.on("error", (err) => {
      this.ready = false;
      this.log.error(`MQTT error: ${JSON.stringify(err)}`);
    });
    this.client.on("close", () => {
      this.ready = false;
      this.log.info("MQTT connection closed.");
      if (this._onDisconnect) {
        void this._onDisconnect.callback(this._onDisconnect.timeout);
      }
      void this.adapter.setState("info.connection", false, true);
    });
    this.client.on("message", (topic, message) => {
      const _helper = async (topic2, message2) => {
        const strMessage = message2.toString();
        if (strMessage.startsWith('{"T1":')) {
          return;
        }
        const callbacks = this.subscriptDB.filter((entry) => mqttTopicMatches(entry.topic, topic2));
        if (this.adapter.config.debugLogMqtt) {
          this.log.debug(
            `MQTT message: matched ${callbacks.length} handler(s) | topic="${topic2}" | payload="${message2.toString()}"`
          );
        }
        const toRemove = [];
        for (const c of callbacks) {
          try {
            if (await c.callback(topic2, strMessage)) {
              toRemove.push({ topic: c.topic, callback: c.callback });
            }
          } catch (e) {
            this.log.warn(
              `MQTT handler threw for topic="${topic2}": ${String(e)} (handler kept, no unsubscribe)`
            );
          }
        }
        if (toRemove.length > 0) {
          for (const rem of toRemove) {
            const before = this.countCallbacks(rem.topic);
            this.removeSubscriptionEntry(rem.topic, rem.callback);
            const after = this.countCallbacks(rem.topic);
            if (after > 0 && this.adapter.config.debugLogMqtt) {
              this.log.debug(
                `MQTT keep subscription: topic="${rem.topic}" still has ${after}/${before} handler(s)`
              );
            }
          }
          this.updateBrokerSubscriptions();
        }
      };
      void _helper(topic, message);
    });
  }
  async waitConnectAsync(timeout) {
    return new Promise((resolve, reject) => {
      this._onConnect = {
        timeout: this.adapter.setTimeout(() => {
          reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
        }, timeout),
        callback: (timeoutRef) => {
          if (timeoutRef) {
            this.adapter.clearTimeout(timeoutRef);
          }
          this._onConnect = void 0;
          resolve();
        }
      };
    });
  }
  async waitPanelConnectAsync(_topic, timeout) {
    return new Promise((resolve, reject) => {
      const topic = `${_topic}/tele/INFO1`;
      this.log.debug(`Wait for panel connect on: ${topic}`);
      let ref;
      if (timeout > 0) {
        ref = this.adapter.setTimeout(() => {
          reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
        }, timeout);
      }
      void this.subscribe(topic, async () => {
        if (ref) {
          this.adapter.clearTimeout(ref);
        }
        this.log.debug(`Panel connect detected: ${topic}`);
        resolve();
        return true;
      });
    });
  }
  /**
   * Waits for the `UrlFetch` answer of Tasmota on `stat/RESULT`.
   *
   * @param _topic panel topic
   * @param timeout ms, 0 = no timeout
   * @returns resolves with `{"UrlFetch":"Done"}`, rejects with any other UrlFetch answer (`Failed`) or on timeout
   */
  async waitTasmotaUrlFetch(_topic, timeout) {
    return new Promise((resolve, reject) => {
      const topic = `${_topic}/stat/RESULT`;
      this.log.debug(`Check if Tasmota install berry: ${topic}`);
      let ref;
      if (timeout > 0) {
        ref = this.adapter.setTimeout(() => {
          reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
        }, timeout);
      }
      void this.subscribe(topic, async (_topic2, _message) => {
        const result = (0, import_berry_install.parseUrlFetchResult)(_message);
        if (result === "none") {
          return false;
        }
        if (ref) {
          this.adapter.clearTimeout(ref);
        }
        if (result === "failed") {
          this.log.debug(`Tasmota berry download failed: ${_topic2} with message: ${_message}`);
          reject(new Error(`UrlFetch failed: ${_message}`));
          return true;
        }
        this.log.debug(`Tasmota install berry detected: ${_topic2} with message: ${_message}`);
        resolve();
        return true;
      });
    });
  }
  /**
   * Asks the display for its startup event (`CustomSend pageType~pageStartup`) and waits for
   * `{"CustomRecv":"event,startup,..."}` on `tele/RESULT`. The listener is removed afterwards,
   * also on timeout.
   *
   * @param _topic panel topic
   * @param timeout ms to wait for the answer
   * @returns model and version of the display, null without an answer within the timeout
   */
  async requestDisplayStartup(_topic, timeout) {
    const topic = `${_topic}/tele/RESULT`;
    this.log.debug(`Request display startup on: ${_topic}`);
    let done = () => {
    };
    const result = new Promise((resolve) => {
      done = resolve;
    });
    const timer = {};
    const listener = async (_t, message) => {
      const info = (0, import_tft_version.parseDisplayStartup)(message);
      if (!info) {
        return false;
      }
      if (timer.ref) {
        this.adapter.clearTimeout(timer.ref);
      }
      this.log.debug(`Display startup detected: ${_t} with message: ${message}`);
      done(info);
      return true;
    };
    await this.subscribe(topic, listener);
    timer.ref = this.adapter.setTimeout(() => {
      this.removeByFunction(listener);
      done(null);
    }, timeout);
    await this.publish(`${_topic}/cmnd/CustomSend`, "pageType~pageStartup");
    return result;
  }
  async waitTasmotaHasInternet(_topic, timeout, hostname) {
    return new Promise((resolve, reject) => {
      const topic = `${_topic}/tele/RESULT`;
      this.log.debug(`Check if Tasmota has internet access on: ${topic}`);
      let ref;
      if (timeout > 0) {
        ref = this.adapter.setTimeout(() => {
          reject(new Error(`Timeout for main mqttclient after ${timeout}ms`));
        }, timeout);
      }
      void this.subscribe(topic, async (_topic2, _message) => {
        var _a, _b;
        const payload = JSON.parse(_message);
        if (!((_b = (_a = payload.Ping) == null ? void 0 : _a[hostname]) == null ? void 0 : _b.Reachable)) {
          return false;
        }
        if (ref) {
          this.adapter.clearTimeout(ref);
        }
        this.log.debug(
          `Tasmota connect to raw.githubusercontent.com detected: ${_topic2} with message: ${_message}`
        );
        resolve();
        return true;
      });
    });
  }
  async publish(topic, message, opt) {
    try {
      if (!this.client.connected) {
        if (this.adapter.config.debugLogMqtt) {
          this.log.debug(`Publish skipped (not connected): topic="${topic}" payload="${message}"`);
        }
        return;
      }
      if (this.adapter.config.debugLogMqtt) {
        this.log.debug(`Publish: topic="${topic}" payload="${message}"`);
      }
      await this.client.publishAsync(topic, message, opt);
    } catch (e) {
      this.log.error(`Error in publish (topic="${topic}"): ${e}`);
    }
  }
  unsubscribe(topic) {
    const index = this.subscriptDB.findIndex((m) => m.topic === topic);
    if (index !== -1) {
      this.subscriptDB.splice(index, 1);
      const count = this.countCallbacks(topic);
      if (count === 0) {
        this.updateBrokerSubscriptions();
      } else if (this.adapter.config.debugLogMqtt) {
        this.log.debug(`keep subscription: topic="${topic}" still has ${count} handler(s)`);
      }
    }
  }
  removeByFunction(callback) {
    const toRemove = this.subscriptDB.filter((m) => m.callback === callback);
    for (const rem of toRemove) {
      this.removeSubscriptionEntry(rem.topic, rem.callback);
      const count = this.countCallbacks(rem.topic);
      if (count > 0 && this.adapter.config.debugLogMqtt) {
        this.log.debug(`keep subscription: topic="${rem.topic}" still has ${count} handler(s)`);
      }
    }
    this.updateBrokerSubscriptions();
  }
  async subscribe(topic, callback) {
    if (this.subscriptDB.findIndex((m) => m.topic === topic && m.callback === callback) !== -1) {
      if (this.adapter.config.debugLogMqtt) {
        this.log.debug(`subscribe skipped (duplicate handler): ${topic}`);
      }
      return;
    }
    const firstOnTopic = this.subscriptDB.findIndex((m) => m.topic === topic) === -1;
    this.subscriptDB.push({ topic, callback });
    if (firstOnTopic) {
      await this.syncBrokerSubscriptions();
    } else if (this.adapter.config.debugLogMqtt) {
      const count = this.countCallbacks(topic);
      this.log.debug(`added handler for topic="${topic}" (handlers on topic: ${count})`);
    }
  }
  /** Fire-and-forget variant of syncBrokerSubscriptions() for the removal paths. */
  updateBrokerSubscriptions() {
    this.syncBrokerSubscriptions().catch(
      (e) => this.log.warn(`MQTT subscription update failed: ${e instanceof Error ? e.message : String(e)}`)
    );
  }
  /**
   * Bring the broker-side subscriptions in line with the registered handlers.
   * A filter covered by another one is not subscribed (its handlers get the messages of the covering
   * subscription), so every message arrives exactly once. A covering filter is subscribed before the
   * ones it replaces are unsubscribed - no message gets lost in between.
   */
  async syncBrokerSubscriptions() {
    const wanted = new Set(minimalMqttFilters(this.subscriptDB.map((m) => m.topic)));
    const toSubscribe = [...wanted].filter((t) => !this.brokerTopics.has(t));
    const toUnsubscribe = [...this.brokerTopics].filter((t) => !wanted.has(t));
    for (const t of toSubscribe) {
      this.brokerTopics.add(t);
    }
    for (const t of toUnsubscribe) {
      this.brokerTopics.delete(t);
    }
    try {
      await Promise.all(
        toSubscribe.map((t) => {
          this.log.debug(`subscribe to: ${t}`);
          return this.client.subscribeAsync(t, { qos: 1 });
        })
      );
    } catch (e) {
      for (const t of toSubscribe) {
        this.brokerTopics.delete(t);
      }
      for (const t of toUnsubscribe) {
        this.brokerTopics.add(t);
      }
      throw e;
    }
    for (const t of toUnsubscribe) {
      if (!this.brokerTopics.has(t)) {
        this.log.debug(`unsubscribe from: ${t}`);
        this.client.unsubscribe(t);
      }
    }
    if (this.adapter.config.debugLogMqtt && toSubscribe.length + toUnsubscribe.length > 0) {
      for (const t of new Set(this.subscriptDB.map((m) => m.topic))) {
        if (!wanted.has(t)) {
          this.log.debug(`topic="${t}" is covered by another subscription - no own broker subscription`);
        }
      }
    }
  }
  async destroy() {
    await this.delete();
    const endMqttClient = () => new Promise((resolve) => {
      this.client.end(false, () => resolve());
    });
    await endMqttClient();
  }
  // ========= Internal helpers (no change to external API/returns) =========
  /**
   * Count registered callbacks for a given topic.
   *
   * @param topic the topic to check
   */
  countCallbacks(topic) {
    return this.subscriptDB.reduce((acc, m) => m.topic === topic ? acc + 1 : acc, 0);
  }
  /**
   * Remove exactly one (topic, callback) pair from registry (no logging, no broker action).
   *
   * @param topic the topic
   * @param callback the callback
   */
  removeSubscriptionEntry(topic, callback) {
    const idx = this.subscriptDB.findIndex((m) => m.topic === topic && m.callback === callback);
    if (idx !== -1) {
      this.subscriptDB.splice(idx, 1);
    }
  }
}
async function readTextFile(adapter, metaId, fileName) {
  const { file } = await adapter.readFileAsync(metaId, fileName);
  if (file == null) {
    throw new Error(`${metaId}/${fileName} is empty`);
  }
  return file.toString();
}
const DRAIN_TIMEOUT_MS = 5e3;
const DEFAULT_MAX_TOPIC_LEVELS = 100;
const SYS_PREFIX = "$SYS/";
const CLOSE_TIMEOUT_MS = 300;
class MQTTServerClass extends import_library.BaseClass {
  aedes;
  server;
  controller;
  intervals = [];
  callbacks = {};
  ready = false;
  test = void 0;
  /** clients that logged in with the main user. A client that is neither here nor in guestNames may do nothing */
  mainClients = /* @__PURE__ */ new WeakSet();
  /** guest name of a client that logged in as guest */
  guestNames = /* @__PURE__ */ new WeakMap();
  /** guests that announced a last will outside of their topics */
  forbiddenWills = /* @__PURE__ */ new WeakSet();
  /** clients that passed the login but are not registered in the broker yet */
  pendingClients = /* @__PURE__ */ new Set();
  /** pending guests to close as soon as they are registered */
  revokedClients = /* @__PURE__ */ new WeakSet();
  /** registered clients by client id */
  activeClients = /* @__PURE__ */ new Map();
  /** waits for pending retained messages and closes the database; aedes itself does not */
  closePersistence;
  static async createMQTTServer(adapter, port, username, password, path, testCase = false, guests) {
    var _a;
    let mqttKeys;
    if (await adapter.fileExistsAsync(adapter.namespace, "keys/private-key.pem") && await adapter.fileExistsAsync(adapter.namespace, "keys/public-key.pem") && await adapter.fileExistsAsync(adapter.namespace, "keys/certificate.pem")) {
      try {
        const privateKey = await readTextFile(adapter, adapter.namespace, "keys/private-key.pem");
        const publicKey = await readTextFile(adapter, adapter.namespace, "keys/public-key.pem");
        const certificate = await readTextFile(adapter, adapter.namespace, "keys/certificate.pem");
        await adapter.writeFileAsync(`${adapter.namespace}.keys`, "private-key.pem", privateKey);
        await adapter.writeFileAsync(`${adapter.namespace}.keys`, "public-key.pem", publicKey);
        await adapter.writeFileAsync(`${adapter.namespace}.keys`, "certificate.pem", certificate);
        await adapter.delFileAsync(adapter.namespace, "keys/private-key.pem");
        await adapter.delFileAsync(adapter.namespace, "keys/public-key.pem");
        await adapter.delFileAsync(adapter.namespace, "keys/certificate.pem");
        adapter.log.info(`Moved keys to ${adapter.namespace}.keys`);
      } catch (err) {
        adapter.log.error(`Failed to migrate key files: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (await adapter.fileExistsAsync(`${adapter.namespace}.keys`, "private-key.pem") && await adapter.fileExistsAsync(`${adapter.namespace}.keys`, "public-key.pem") && await adapter.fileExistsAsync(`${adapter.namespace}.keys`, "certificate.pem")) {
      try {
        mqttKeys = { privateKey: "", publicKey: "", certPem: "" };
        mqttKeys.privateKey = await readTextFile(adapter, `${adapter.namespace}.keys`, "private-key.pem");
        mqttKeys.publicKey = await readTextFile(adapter, `${adapter.namespace}.keys`, "public-key.pem");
        mqttKeys.certPem = await readTextFile(adapter, `${adapter.namespace}.keys`, "certificate.pem");
        await adapter.extendObject(`${adapter.namespace}`, {
          type: "meta",
          native: {
            mqttKeys
          }
        });
        await adapter.delFileAsync(`${adapter.namespace}.keys`, "private-key.pem");
        await adapter.delFileAsync(`${adapter.namespace}.keys`, "public-key.pem");
        await adapter.delFileAsync(`${adapter.namespace}.keys`, "certificate.pem");
        adapter.log.info(`Moved keys to ${adapter.namespace}.keys`);
      } catch (err) {
        adapter.log.error(`Failed to migrate key files: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    const obj = await adapter.getObjectAsync(`${adapter.namespace}`);
    if ((_a = obj == null ? void 0 : obj.native) == null ? void 0 : _a.mqttKeys) {
      mqttKeys = obj.native.mqttKeys;
    }
    if (!((mqttKeys == null ? void 0 : mqttKeys.privateKey) && (mqttKeys == null ? void 0 : mqttKeys.publicKey) && (mqttKeys == null ? void 0 : mqttKeys.certPem))) {
      adapter.log.info(`Create new keys for MQTT server.`);
      mqttKeys = { privateKey: "", publicKey: "", certPem: "" };
      const prekeys = forge.pki.rsa.generateKeyPair(4096);
      mqttKeys.privateKey = forge.pki.privateKeyToPem(prekeys.privateKey);
      mqttKeys.publicKey = forge.pki.publicKeyToPem(prekeys.publicKey);
      const cert = forge.pki.createCertificate();
      cert.publicKey = prekeys.publicKey;
      cert.serialNumber = "01";
      cert.validity.notBefore = /* @__PURE__ */ new Date();
      cert.validity.notAfter = /* @__PURE__ */ new Date();
      cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1);
      const attrs = [
        { name: "commonName", value: "localhost" },
        { name: "countryName", value: "DE" },
        { name: "organizationName", value: "Meine Firma" }
      ];
      cert.setSubject(attrs);
      cert.setIssuer(attrs);
      cert.sign(prekeys.privateKey, forge.md.sha256.create());
      mqttKeys.certPem = forge.pki.certificateToPem(cert);
      await adapter.extendObject(`${adapter.namespace}`, {
        type: "meta",
        native: {
          mqttKeys
        }
      });
    }
    const instance = new MQTTServerClass(adapter, port, username, password, path, mqttKeys, testCase, guests);
    await instance.start(port);
    return instance;
  }
  constructor(adapter, port, username, password, path, keyPair, testCase = false, guests) {
    super(adapter, "mqttServer");
    const persistence = (0, import_aedes_persistence_level.default)(new import_level.Level(path));
    (0, import_retained_queue.storeRetainedInBackground)(
      persistence,
      (action, topic, e) => this.log.warn(
        `Retained message could not be ${action === "store" ? "stored" : "read"}: topic="${topic}", ${String(e)}`
      )
    );
    this.closePersistence = () => persistence.destroy();
    this.aedes = new import_aedes.Aedes({ persistence, drainTimeout: DRAIN_TIMEOUT_MS });
    this.aedes.addListener("error", (err) => {
      this.log.warn(`MQTT broker error: ${String(err)}`);
    });
    if (testCase) {
    }
    this.server = factory.createServer(this.aedes, {
      tls: {
        key: Buffer.from(keyPair.privateKey),
        cert: Buffer.from(keyPair.certPem)
      }
    });
    this.server.on("error", (err) => {
      this.ready = false;
      this.log.error(`MQTT server error on port ${port}: ${String(err)}`);
    });
    this.aedes.authenticate = (client, un, pw, callback) => {
      if (guests && un !== void 0 && un !== username && pw !== void 0) {
        void this.confirmGuest(guests, client, un, pw).then((confirmed) => callback(null, confirmed));
        return;
      }
      const confirm = username === un && password === (pw == null ? void 0 : pw.toString());
      if (!confirm) {
        this.log.warn(`Login denied: client="${client.id}", username="${un != null ? un : "undefined"}"`);
      } else {
        this.log.debug(`Client "${client.id}" login successful (user="${un != null ? un : "undefined"}").`);
        this.mainClients.add(client);
        if (!client.closed) {
          this.displacePendingGuests(client.id);
          this.addPendingClient(client);
        }
      }
      callback(null, confirm);
    };
    this.aedes.preConnect = (client, packet, callback) => {
      var _a;
      const willError = packet.will ? this.checkWillTopic(packet.will.topic) : "";
      if (willError) {
        this.log.warn(
          `Connection denied: client="${packet.clientId}", username="${(_a = packet.username) != null ? _a : "undefined"}" (${willError})`
        );
        callback(new Error(willError), false);
        return;
      }
      if (packet.username !== username) {
        packet.clean = true;
        if (packet.will && !(0, import_mqtt_access.guestMayPublish)(packet.will.topic)) {
          this.forbiddenWills.add(client);
        }
      }
      callback(null, true);
    };
    const defaultAuthorizePublish = this.aedes.authorizePublish;
    this.aedes.authorizePublish = (client, packet, callback) => {
      const isOldWill = "brokerId" in packet && packet.brokerId !== this.aedes.id;
      if (!client || this.mainClients.has(client) || isOldWill) {
        defaultAuthorizePublish(client, packet, callback);
        return;
      }
      const guest = this.guestNames.get(client);
      if (guest === void 0) {
        this.log.warn(`Publish denied: client="${client.id}" is not logged in, topic="${packet.topic}"`);
        callback(new Error("not logged in"));
        return;
      }
      if ((0, import_mqtt_access.guestMayPublish)(packet.topic)) {
        callback(null);
        return;
      }
      this.log.warn(`Publish denied: guest="${guest}", topic="${packet.topic}"`);
      callback(new Error("topic not allowed"));
    };
    const defaultAuthorizeSubscribe = this.aedes.authorizeSubscribe;
    this.aedes.authorizeSubscribe = (client, subscription, callback) => {
      if (this.mainClients.has(client)) {
        defaultAuthorizeSubscribe(client, subscription, callback);
        return;
      }
      const guest = this.guestNames.get(client);
      if (guest === void 0) {
        this.log.warn(
          `Subscribe denied: client="${client.id}" is not logged in, topic="${subscription.topic}"`
        );
        callback(null, null);
        return;
      }
      if ((0, import_mqtt_access.guestMaySubscribe)(subscription.topic)) {
        callback(null, subscription);
        return;
      }
      this.log.warn(`Subscribe denied: guest="${guest}", topic="${subscription.topic}"`);
      callback(null, null);
    };
    const defaultAuthorizeForward = this.aedes.authorizeForward;
    this.aedes.authorizeForward = (client, packet) => this.mainClients.has(client) || this.guestNames.has(client) && (0, import_mqtt_access.guestMaySubscribe)(packet.topic) ? defaultAuthorizeForward(client, packet) : null;
    this.aedes.on("clientDisconnect", (client) => {
      if (this.activeClients.get(client.id) === client) {
        this.activeClients.delete(client.id);
      }
    });
    this.aedes.on("client", (client) => {
      this.pendingClients.delete(client);
      this.activeClients.set(client.id, client);
      if (this.guestNames.has(client)) {
        if (this.revokedClients.has(client)) {
          client.close();
        }
        return;
      }
      for (const key in this.callbacks) {
        if (this.callbacks[key]) {
          if (client.id.startsWith(key)) {
            if (this.adapter.config.debugLogMqtt) {
              this.log.debug(`Client ${client.id} connected. Call callback.`);
            }
            if (this.callbacks[key].timeout) {
              this.adapter.clearTimeout(this.callbacks[key].timeout);
              this.callbacks[key].timeout = void 0;
            }
            this.callbacks[key].callback();
            delete this.callbacks[key];
          }
        }
      }
      const interval = this.adapter.setInterval(
        (index) => {
          if (this.controller) {
            const result = this.controller.mqttClientConnected(client.id);
            if (result) {
              this.log.debug(`Client ${client.id} connected.`);
            }
            if (result || result === void 0) {
              this.adapter.clearInterval(this.intervals[index]);
              this.intervals[index] = void 0;
              for (let a = this.intervals.length - 1; a >= 0; a--) {
                if (this.intervals[a] === void 0) {
                  this.intervals.splice(a, 1);
                } else {
                  break;
                }
              }
            }
          }
        },
        1e3,
        this.intervals.length
      );
      this.intervals.push(interval);
    });
  }
  /** Most levels a topic may have; aedes has the value, but not in its types */
  get maxTopicLevels() {
    return "maxTopicLevels" in this.aedes && typeof this.aedes.maxTopicLevels === "number" ? this.aedes.maxTopicLevels : DEFAULT_MAX_TOPIC_LEVELS;
  }
  /**
   * Can the broker publish a last will with this topic? If not, aedes stores it all the same, but can neither
   * publish nor delete it after a crash.
   *
   * @param topic topic of the last will
   * @returns what is wrong with it, empty if nothing
   */
  checkWillTopic(topic) {
    if (topic.split("/").length > this.maxTopicLevels) {
      return "topic of the last will has too many levels";
    }
    return topic.startsWith(SYS_PREFIX) ? `topic of the last will is reserved (${SYS_PREFIX})` : "";
  }
  /**
   * Remembers a client between its login and its registration in the broker. If that fails in between, the
   * broker reports nothing, but closes the connection.
   *
   * @param client the client
   */
  addPendingClient(client) {
    this.pendingClients.add(client);
    client.conn.once("close", () => this.pendingClients.delete(client));
  }
  /**
   * Closes all connections of a guest (deleted or new password).
   *
   * @param name name of the guest
   */
  disconnectGuest(name) {
    for (const client of this.pendingClients) {
      if (this.guestNames.get(client) === name) {
        this.revokedClients.add(client);
      }
    }
    for (const client of [...this.activeClients.values()]) {
      if (this.guestNames.get(client) === name) {
        client.close();
      }
    }
  }
  /**
   * Login of a guest.
   *
   * @param guests the known guests
   * @param client the connecting client
   * @param name user name
   * @param password password as received
   * @returns true if the client may connect
   */
  async confirmGuest(guests, client, name, password) {
    let reason = "";
    try {
      if (!await guests.verify(name, password)) {
        reason = "wrong user or password";
      } else if (this.forbiddenWills.has(client)) {
        reason = "topic of the last will not allowed";
      } else if (this.isClientIdTaken(client.id, name)) {
        reason = "client id is used by another client";
      }
    } catch (e) {
      reason = String(e);
    }
    if (client.closed) {
      return false;
    }
    if (reason) {
      this.log.warn(`Login denied: client="${client.id}", username="${name}" (${reason})`);
      return false;
    }
    this.guestNames.set(client, name);
    this.addPendingClient(client);
    this.log.debug(`Client "${client.id}" login successful (guest="${name}").`);
    return true;
  }
  /**
   * Would a guest with this client id throw out somebody else? The broker closes the older connection with the
   * same id. Only a guest's own older connection may be replaced.
   *
   * @param id client id
   * @param name name of the guest
   * @returns true if the id is in use by the main user or another guest
   */
  isClientIdTaken(id, name) {
    const active = this.activeClients.get(id);
    return [...this.pendingClients, ...active ? [active] : []].some(
      (c) => !c.closed && c.id === id && this.guestNames.get(c) !== name
    );
  }
  /**
   * The main user takes a client id that a guest is just about to register: the guest would come second and
   * throw the panel out, so it gets another id and is closed.
   *
   * @param id client id
   */
  displacePendingGuests(id) {
    for (const client of this.pendingClients) {
      if (client.id === id && this.guestNames.has(client)) {
        client.id = `displaced_${(0, import_node_crypto.randomUUID)()}`;
        this.revokedClients.add(client);
      }
    }
  }
  async start(port) {
    await this.aedes.listen();
    await new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(port, () => {
        this.server.removeListener("error", reject);
        this.ready = true;
        this.log.info(`MQTT server started and listening on port ${port}`);
        void (0, import_used_resources.registerUsedResource)(this.adapter, "tcpPort", { port });
        resolve();
      });
    });
  }
  /** Stops the server. Resolves when the database is closed, at the latest after {@link CLOSE_TIMEOUT_MS} */
  async destroy() {
    void this.delete();
    for (let a = this.intervals.length - 1; a >= 0; a--) {
      if (this.intervals[a] !== void 0) {
        this.adapter.clearInterval(this.intervals[a]);
      }
    }
    this.intervals = [];
    this.server.close();
    const closed = new Promise((resolve) => this.aedes.close(() => resolve())).then(() => this.closePersistence()).catch((e) => this.log.warn(`MQTT database could not be closed: ${String(e)}`));
    await Promise.race([closed, (0, import_promises.setTimeout)(CLOSE_TIMEOUT_MS, void 0, { ref: false })]);
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  MQTTClientClass,
  MQTTServerClass,
  minimalMqttFilters,
  mqttFilterCovers,
  mqttTopicMatches
});
//# sourceMappingURL=mqtt.js.map
