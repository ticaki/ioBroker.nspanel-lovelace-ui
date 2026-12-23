"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var mqtt_access_exports = {};
__export(mqtt_access_exports, {
  MQTT_ACCESS_UNLOCK_MS: () => MQTT_ACCESS_UNLOCK_MS,
  MQTT_GUESTS_OBJECT_ID: () => MQTT_GUESTS_OBJECT_ID,
  MqttAccess: () => MqttAccess,
  MqttAccessGate: () => MqttAccessGate,
  MqttGuestStore: () => MqttGuestStore,
  SENDTO_GET_MQTT_ACCESS_COMMAND: () => SENDTO_GET_MQTT_ACCESS_COMMAND,
  guestMayPublish: () => guestMayPublish,
  guestMaySubscribe: () => guestMaySubscribe,
  hostAddresses: () => hostAddresses,
  isAdminSender: () => isAdminSender,
  parseGuestName: () => parseGuestName
});
module.exports = __toCommonJS(mqtt_access_exports);
var import_node_crypto = require("node:crypto");
var import_node_os = require("node:os");
const SENDTO_GET_MQTT_ACCESS_COMMAND = "getMqttAccess";
const MQTT_GUESTS_OBJECT_ID = "mqtt.guests";
const MQTT_ACCESS_UNLOCK_MS = 3 * 60 * 1e3;
const GUEST_TOPIC_PREFIX = "nlui-ble/";
const PANEL_LWT_SUFFIX = "/tele/LWT";
const PASSWORD_BYTES = 32;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
function guestMayPublish(topic) {
  return topic.length > GUEST_TOPIC_PREFIX.length && topic.startsWith(GUEST_TOPIC_PREFIX) && !/[+#]/.test(topic);
}
function guestMaySubscribe(filter) {
  if (filter.startsWith(GUEST_TOPIC_PREFIX)) {
    return filter.length > GUEST_TOPIC_PREFIX.length;
  }
  return !/[+#]/.test(filter) && !filter.startsWith("$") && filter.endsWith(PANEL_LWT_SUFFIX);
}
function isAdminSender(from) {
  return /^system\.adapter\.admin\.\d+$/.test(from);
}
function parseGuestName(value, mainUsername) {
  if (typeof value !== "string") {
    return void 0;
  }
  const name = value.trim();
  return /^[A-Za-z0-9._-]{1,64}$/.test(name) && name !== mainUsername ? name : void 0;
}
function hostAddresses(preferred, interfaces = (0, import_node_os.networkInterfaces)()) {
  const addresses = /* @__PURE__ */ new Set();
  for (const list of Object.values(interfaces)) {
    for (const info of list != null ? list : []) {
      if (info.family === "IPv4" && !info.internal) {
        addresses.add(info.address);
      }
    }
  }
  const result = [...addresses];
  return preferred && addresses.has(preferred) ? [preferred, ...result.filter((a) => a !== preferred)] : result;
}
function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    (0, import_node_crypto.scrypt)(password, Buffer.from(salt, "base64url"), HASH_BYTES, (err, key) => err ? reject(err) : resolve(key));
  });
}
function isRecord(value) {
  return typeof value === "object" && value !== null && "name" in value && typeof value.name === "string" && "salt" in value && typeof value.salt === "string" && "hash" in value && typeof value.hash === "string" && "createdAt" in value && typeof value.createdAt === "number";
}
class MqttGuestStore {
  adapter;
  guests = /* @__PURE__ */ new Map();
  loading;
  /** changes run one after another, otherwise one would overwrite the other */
  queue = Promise.resolve();
  constructor(adapter) {
    this.adapter = adapter;
  }
  /**
   * Reads the guests once. A failed read is reported and tried again with the next call.
   */
  load() {
    var _a;
    (_a = this.loading) != null ? _a : this.loading = this.read().catch((e) => {
      this.loading = void 0;
      throw e;
    });
    return this.loading;
  }
  /** name and creation time of every guest */
  summaries() {
    return [...this.guests.values()].map(({ name, createdAt }) => ({ name, createdAt }));
  }
  /**
   * Creates a guest with a new password; replaces the password of an existing one.
   *
   * @param name checked name
   * @returns the password, only known here
   */
  async create(name) {
    const password = (0, import_node_crypto.randomBytes)(PASSWORD_BYTES).toString("base64url");
    const salt = (0, import_node_crypto.randomBytes)(SALT_BYTES).toString("base64url");
    const hash = (await hashPassword(password, salt)).toString("base64url");
    await this.change((guests) => guests.set(name, { name, salt, hash, createdAt: Date.now() }));
    return password;
  }
  /**
   * Removes a guest.
   *
   * @param name name of the guest
   * @returns true if it existed
   */
  async remove(name) {
    let removed = false;
    await this.change((guests) => {
      removed = guests.delete(name);
    });
    return removed;
  }
  /**
   * Checks a login.
   *
   * @param name user name
   * @param password password as received
   * @returns true if the guest exists and the password matches
   */
  async verify(name, password) {
    await this.load();
    const guest = this.guests.get(name);
    if (!guest) {
      return false;
    }
    const expected = Buffer.from(guest.hash, "base64url");
    const actual = await hashPassword(password, guest.salt);
    return expected.length === actual.length && (0, import_node_crypto.timingSafeEqual)(expected, actual) && this.guests.get(name) === guest;
  }
  async read() {
    var _a;
    const obj = await this.adapter.getObjectAsync(MQTT_GUESTS_OBJECT_ID);
    const raw = (_a = obj == null ? void 0 : obj.native) == null ? void 0 : _a.guests;
    const list = Array.isArray(raw) ? raw : [];
    const valid = list.filter(isRecord);
    if (valid.length !== list.length) {
      this.adapter.log.warn(`${MQTT_GUESTS_OBJECT_ID}: ${list.length - valid.length} invalid guest(s) ignored`);
    }
    this.guests = new Map(valid.map((g) => [g.name, g]));
  }
  /**
   * Applies a change: written first, effective only if writing worked.
   *
   * @param apply changes the copy it gets
   */
  change(apply) {
    const run = async () => {
      await this.load();
      const next = new Map(this.guests);
      apply(next);
      await this.adapter.setObjectAsync(MQTT_GUESTS_OBJECT_ID, {
        type: "meta",
        common: {
          name: "Guests of the internal MQTT server",
          type: "meta.user",
          expert: true
        },
        native: { guests: [...next.values()] }
      });
      this.guests = next;
    };
    const result = this.queue.then(run);
    this.queue = result.catch(() => void 0);
    return result;
  }
}
class MqttAccessGate {
  adapter;
  timer;
  expiresAt = 0;
  constructor(adapter) {
    this.adapter = adapter;
  }
  /** time left in ms, 0 = locked */
  get remainingMs() {
    return Math.max(0, this.expiresAt - Date.now());
  }
  /** Allows one request for the next 3 minutes. */
  open() {
    this.openUntil(Date.now() + MQTT_ACCESS_UNLOCK_MS);
  }
  /**
   * Uses the permission up. Synchronous, so only one of several simultaneous requests gets it.
   *
   * @returns end of the window for `restore()`, undefined if locked
   */
  consume() {
    const expiresAt = this.remainingMs > 0 ? this.expiresAt : void 0;
    this.close();
    return expiresAt;
  }
  /**
   * Gives an unused permission back, as long as its time is not over.
   *
   * @param expiresAt result of `consume()`
   */
  restore(expiresAt) {
    if (expiresAt > Date.now() && expiresAt > this.expiresAt) {
      this.openUntil(expiresAt);
    }
  }
  /** Locks and stops the timer. */
  close() {
    this.expiresAt = 0;
    if (this.timer) {
      this.adapter.clearTimeout(this.timer);
      this.timer = void 0;
    }
  }
  openUntil(expiresAt) {
    this.close();
    this.expiresAt = expiresAt;
    this.timer = this.adapter.setTimeout(() => this.close(), expiresAt - Date.now());
  }
}
class MqttAccess {
  store;
  gate;
  options;
  constructor(options) {
    this.options = options;
    this.store = new MqttGuestStore(options.adapter);
    this.gate = new MqttAccessGate(options.adapter);
  }
  /**
   * `getMqttAccess`: creates the login of the caller.
   *
   * @param message `{ iam: string }`
   * @returns the login or an error
   */
  async request(message) {
    const { adapter, mainUsername, port } = this.options;
    if (!this.options.isBrokerActive()) {
      return this.noInternalBroker();
    }
    const iam = typeof message === "object" && message !== null && "iam" in message ? message.iam : void 0;
    const name = parseGuestName(iam, mainUsername);
    if (name === void 0) {
      return {
        error: "invalidName",
        message: 'Field "iam" must be a name of 1 to 64 characters (A-Z a-z 0-9 . _ -) that is not in use'
      };
    }
    const hosts = this.options.addresses();
    if (hosts.length === 0) {
      return { error: "noAddress", message: "This host has no IPv4 network address" };
    }
    const permission = this.gate.consume();
    if (permission === void 0) {
      return {
        error: "locked",
        message: "Not allowed. Press the button for the MQTT access in the admin of the adapter and try again"
      };
    }
    let password;
    try {
      password = await this.store.create(name);
    } catch (e) {
      this.gate.restore(permission);
      adapter.log.error(`MQTT access for "${name}" could not be saved: ${String(e)}`);
      return { error: "saveFailed", message: "The access could not be saved, see the log of the adapter" };
    }
    this.options.disconnectGuest(name);
    adapter.log.info(`MQTT access for "${name}" created`);
    return {
      ok: true,
      host: hosts[0],
      hosts,
      port,
      tls: true,
      rejectUnauthorized: false,
      username: name,
      password,
      topics: [`${GUEST_TOPIC_PREFIX}#`]
    };
  }
  /**
   * `mqttAccessUnlock`: allows one request for 3 minutes.
   *
   * @returns the list or an error
   */
  async unlock() {
    if (!this.options.isBrokerActive()) {
      return this.noInternalBroker();
    }
    this.gate.open();
    return this.list();
  }
  /**
   * `mqttAccessList`: the guests without any secrets.
   *
   * @returns the list
   */
  async list() {
    await this.store.load();
    const remainingMs = this.gate.remainingMs;
    const guests = this.store.summaries();
    return {
      active: this.options.isBrokerActive(),
      remainingMs,
      guests,
      relevant: remainingMs > 0 || guests.length > 0 || this.options.hasBlePanel()
    };
  }
  /**
   * `mqttAccessDelete`: removes a guest and closes its connections.
   *
   * @param message `{ name: string }`
   * @returns the remaining guests
   */
  async remove(message) {
    const name = typeof message === "object" && message !== null && "name" in message ? message.name : void 0;
    const ok = typeof name === "string" && await this.store.remove(name);
    if (ok) {
      this.options.disconnectGuest(name);
      this.options.adapter.log.info(`MQTT access for "${name}" removed`);
    }
    return { ok, ...await this.list() };
  }
  noInternalBroker() {
    return { error: "noInternalBroker", message: "The internal MQTT server of this instance is not running" };
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  MQTT_ACCESS_UNLOCK_MS,
  MQTT_GUESTS_OBJECT_ID,
  MqttAccess,
  MqttAccessGate,
  MqttGuestStore,
  SENDTO_GET_MQTT_ACCESS_COMMAND,
  guestMayPublish,
  guestMaySubscribe,
  hostAddresses,
  isAdminSender,
  parseGuestName
});
//# sourceMappingURL=mqtt-access.js.map
