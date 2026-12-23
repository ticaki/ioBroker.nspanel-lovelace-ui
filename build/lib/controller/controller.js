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
var controller_exports = {};
__export(controller_exports, {
  Controller: () => Controller
});
module.exports = __toCommonJS(controller_exports);
var Library = __toESM(require("./library"));
var import_states_controller = require("./states-controller");
var Panel = __toESM(require("./panel"));
var import_definition = require("../const/definition");
var import_system_notifications = require("../classes/system-notifications");
var import_tools = require("../const/tools");
var import_tasmota_ble = require("../tools/tasmota-ble");
var import_Color = require("../const/Color");
var import_pageAlarm = require("../pages/pageAlarm");
var import_pageTrash = require("../pages/tools/pageTrash");
var import_trashPickup = require("../pages/tools/trashPickup");
var definition = __toESM(require("../const/definition"));
var adminShareConfig = __toESM(require("../types/adminShareConfig"));
var import_panel_setup = require("../tools/panel-setup");
var import_panel_target = require("./panel-target");
var import_screensaver_notify_queue = require("../pages/screensaver-notify-queue");
var import_alexa_timer = require("../classes/alexa-timer");
var import_panel_online = require("../tools/panel-online");
class Controller extends Library.BaseClass {
  mqttClient;
  statesControler;
  panels = [];
  minuteLoopTimeout;
  dateUpdateTimeout;
  dailyIntervalTimeout;
  trashRefreshTimeout;
  /** next end of a pickup time of a trash page, see {@link refreshTrashPickups} */
  trashPickupTimeout;
  /** PIN lockout of alarm pages with shared status, key = page name */
  globalPinLocks = /* @__PURE__ */ new Map();
  /** dates of all trash pages by unique id, the value of `definition.trashPagesState` */
  trashPages = {};
  /** dates of all trash pages by unique id as the source delivered them, before the pickup time */
  trashSource = {};
  dataCache = {};
  options;
  globalPanelInfo = {
    availableTftFirmwareVersion: {},
    availableTasmotaFirmwareVersion: "",
    availableTasmotaBleVersion: ""
  };
  systemNotification;
  /** Resolves when init() has created the internal states and all configured panels */
  initPromise;
  /** Owner of the web panels - set by the web server, removes clones with their real panel */
  virtualPanelManager;
  /** timers of Echo devices (alexa2), shared by screensavers and page items */
  alexaTimers;
  constructor(adapter, options) {
    super(adapter, options.name);
    switch (this.adapter.config.colorTheme) {
      case 1:
        import_Color.Color.setTheme(import_Color.Color.topicalTheme);
        break;
      case 2:
        import_Color.Color.setTheme(import_Color.Color.technicalTheme);
        break;
      case 3:
        import_Color.Color.setTheme(import_Color.Color.sunsetTheme);
        break;
      case 4:
        import_Color.Color.setTheme(import_Color.Color.volcanoTheme);
        break;
      case 5: {
        const custom = this.buildCustomColorTheme();
        import_Color.Color.setTheme(custom);
        this.adapter.log.debug(`Custom ColorTheme angewendet: ${JSON.stringify(custom)}`);
        break;
      }
      case 0:
      default:
        import_Color.Color.setTheme(import_Color.Color.defaultTheme);
        break;
    }
    this.adapter.controller = this;
    this.mqttClient = options.mqttClient;
    this.statesControler = new import_states_controller.StatesControler(this.adapter);
    this.systemNotification = new import_system_notifications.SystemNotifications(this.adapter);
    this.alexaTimers = new import_alexa_timer.AlexaTimerRegistry({
      log: this.log,
      language: () => this.library.getLocalLanguage(),
      subscribePattern: (pattern, listener) => this.statesControler.subscribePattern(pattern, listener),
      unsubscribePattern: (pattern, listener) => this.statesControler.unsubscribePattern(pattern, listener),
      getForeignStates: (pattern) => this.adapter.getForeignStatesAsync(pattern),
      setForeignState: async (id, val) => {
        await this.adapter.setForeignStateAsync(id, val, false);
      },
      setTimeout: (cb, ms) => this.adapter.setTimeout(cb, ms),
      clearTimeout: (timer) => this.adapter.clearTimeout(timer),
      now: () => Date.now(),
      getChannelIds: async (pattern) => Object.keys(await this.adapter.getForeignObjectsAsync(pattern, "channel")).map(
        (id) => {
          var _a;
          return (_a = id.split(".").pop()) != null ? _a : id;
        }
      )
    });
    this.options = options;
    if (this.adapter.mqttServer) {
      this.adapter.mqttServer.controller = this;
    }
    if (options.createVirtualPanelManager) {
      this.virtualPanelManager = options.createVirtualPanelManager(this);
    }
    this.initPromise = this.init(options.panels);
    this.log.debug(`${this.name} created`);
  }
  minuteLoop = async () => {
    const now = /* @__PURE__ */ new Date();
    const minute = now.getMinutes();
    try {
      if (minute === 0) {
        for (const panel of this.panels) {
          panel.sendDimmode();
        }
      }
      if (minute % 5 === 1) {
        for (const panel of this.panels) {
          panel.requestStatusTasmota();
        }
      }
      const currentTime = await this.getCurrentTime();
      await this.statesControler.setInternalState("///time", currentTime, true);
      const currentTimeString = await this.getCurrentTimeString();
      await this.statesControler.setInternalState("///timeString", currentTimeString, true);
      await this.adapter.delay(10);
    } catch (e) {
      this.log.error(`minuteLoop error: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
    }
    const next = new Date(now);
    next.setSeconds(0, 10);
    next.setMinutes(now.getMinutes() + 1);
    const diff = next.getTime() - Date.now();
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.minuteLoopTimeout = this.adapter.setTimeout(() => this.minuteLoop(), diff);
  };
  /**
   * Loop every hour
   * Update Date every day at hour 0
   * check every 8 hours for new online version
   *
   * @returns void
   */
  hourLoop = async () => {
    var _a;
    const now = /* @__PURE__ */ new Date();
    const next = new Date(now);
    const hourNow = now.getHours();
    next.setHours(hourNow + 1, 0, 1, 200);
    const diff = next.getTime() - now.getTime();
    try {
      if (hourNow === 0) {
        const currentTime = await this.getCurrentTime();
        this.log.debug(`Set current Date with time: ${new Date(currentTime).toString()}`);
        await this.statesControler.setInternalState("///date", currentTime, true);
      }
    } catch (err) {
      this.log.error(`dateUpdateLoop failed: ${err}`);
    }
    if (hourNow % 8 === 0) {
      await this.checkOnlineVersion();
    }
    if (hourNow % 6 === 0) {
      await this.getTrashDaten();
    }
    for (const panel of this.panels) {
      try {
        await ((_a = panel.screenSaver) == null ? void 0 : _a.hourlyRefresh());
      } catch (err) {
        this.log.error(`hourlyRefresh of panel ${panel.name} failed: ${String(err)}`);
      }
    }
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.dateUpdateTimeout = this.adapter.setTimeout(() => this.hourLoop(), diff);
  };
  getCurrentTime = async () => {
    return new Promise((resolve) => resolve(Date.now()));
  };
  getCurrentTimeString = async () => {
    return new Promise(
      (resolve) => resolve((/* @__PURE__ */ new Date()).toLocaleString("de-DE", { hour: "2-digit", minute: "2-digit" }))
    );
  };
  onLibraryStateChange = async (id, state) => {
    var _a, _b;
    if (!id.startsWith("panels.") || state.ack) {
      return;
    }
    const endsWith = id.split(".").slice(-2).join(".");
    switch (endsWith) {
      case "cmd.activated": {
        const name = id.split(".").slice(1, -2).join(".");
        if (state.val === true) {
          const panel = this.panels.find((p) => p.name === name);
          if (panel) {
            break;
          }
          const mac = id.split(".").slice(1, 2).join(".");
          const topic = (_a = this.adapter.config.panels.find((p) => p.id === mac)) == null ? void 0 : _a.topic;
          const panelConfig = this.options.panels.find((p) => p.topic === topic);
          if (panelConfig) {
            await this.addPanel(structuredClone(panelConfig));
          }
        } else if (state.val === false) {
          const panel = (_b = this.panels.find((p) => p.name === name && !p.isVirtual)) != null ? _b : this.panels.find((p) => p.name === name);
          if (panel) {
            await this.removePanel(panel);
          }
          await this.setDeactivatedStatus(name);
        }
        await this.library.writedp(
          `panels.${name}.cmd.activated`,
          !!state.val,
          definition.genericStateObjects.panel.panels.cmd.activated
        );
        break;
      }
      default:
        break;
    }
  };
  /**
   * Handles internal commands based on the provided id and state.
   *
   * @param id - The identifier for the internal command.
   * @param _state - The state associated with the command.
   * @returns The value of the internal state or null if not applicable.
   */
  onInternalCommand = async (id, _state) => {
    if (!id.startsWith("///")) {
      return null;
    }
    const token = id.split("///").pop();
    switch (token) {
      case "cmd/NotificationCustomID": {
        if (!_state || typeof _state.val === "object") {
          break;
        }
        await this.library.writedp(`pagePopup.id`, _state.val, import_definition.genericStateObjects.panel.panels.pagePopup.id);
        break;
      }
      case "cmd/NotificationCustomRight": {
        if (!_state || typeof _state.val === "object") {
          break;
        }
        await this.library.writedp(
          `pagePopup.buttonRight`,
          _state.val,
          import_definition.genericStateObjects.panel.panels.pagePopup.buttonRight
        );
        break;
      }
      case "cmd/NotificationCustomLeft": {
        if (!_state || typeof _state.val === "object") {
          break;
        }
        await this.library.writedp(
          `pagePopup.buttonLeft`,
          _state.val,
          import_definition.genericStateObjects.panel.panels.pagePopup.buttonLeft
        );
        break;
      }
      case "cmd/NotificationCustomMid": {
        if (!_state || typeof _state.val === "object") {
          break;
        }
        await this.library.writedp(
          `pagePopup.buttonMid`,
          _state.val,
          import_definition.genericStateObjects.panel.panels.pagePopup.buttonMid
        );
        break;
      }
      case "AdapterStoppedBoolean":
      case "AdapterNoConnectionBoolean":
      case "AdapterNoConnection":
      case "AdapterStopped": {
        if (this.dataCache[token] && this.dataCache[token].time < Date.now() - 5e3) {
          delete this.dataCache[token];
        }
        let save = false;
        if (!this.dataCache[token]) {
          this.dataCache[token] = { time: Date.now(), data: {} };
          save = true;
        }
        let list;
        if (save) {
          list = await this.adapter.getObjectViewAsync("system", "instance", {
            startkey: `system.adapter`,
            endkey: `system.adapter}`
          });
          this.dataCache[token].data[`system#view.instance`] = list;
        } else {
          list = this.dataCache[token].data[`system#view.instance`];
        }
        if (!list || !list.token) {
          return null;
        }
        let total = 0;
        let withProblems = 0;
        for (const item of list.rows) {
          const obj = item.value;
          if (!obj.common.enabled || obj.common.mode !== "daemon") {
            continue;
          }
          if (token === "AdapterStopped" || token === "AdapterStoppedBoolean") {
            let state;
            if (save) {
              state = await this.adapter.getForeignStateAsync(`${item.id}.alive`);
              this.dataCache[token].data[`${item.id}.alive`] = state;
            } else {
              state = this.dataCache[token].data[`${item.id}.alive`];
            }
            if (state && !state.val) {
              withProblems++;
              if (token === "AdapterStoppedBoolean") {
                return true;
              }
            }
            total++;
          } else if (token === "AdapterNoConnection" || token === "AdapterNoConnectionBoolean") {
            const nID = item.id.split(".").slice(2).join(".");
            let state;
            if (save) {
              state = await this.adapter.getForeignStateAsync(`${nID}.info.connection`);
              this.dataCache[token].data[`${nID}.info.connection`] = state;
            } else {
              state = this.dataCache[token].data[`${nID}.info.connection`];
            }
            if (state && !state.val) {
              withProblems++;
              if (token === "AdapterNoConnectionBoolean") {
                return true;
              }
            }
            total++;
          }
        }
        if (token === "AdapterNoConnectionBoolean" || token === "AdapterStoppedBoolean") {
          return false;
        }
        return `(${withProblems}/${total})`;
      }
    }
    return null;
  };
  async init(panels) {
    var _a;
    await this.statesControler.setInternalState(
      "///time",
      await this.getCurrentTime(),
      true,
      {
        name: "",
        type: "number",
        role: "value.time",
        read: true,
        write: false
      },
      this.getCurrentTime
    );
    await this.statesControler.setInternalState(
      "///timeString",
      await this.getCurrentTimeString(),
      true,
      {
        name: "",
        type: "string",
        role: "text",
        read: true,
        write: false
      },
      this.getCurrentTimeString
    );
    await this.statesControler.setInternalState(
      "///date",
      await this.getCurrentTime(),
      true,
      {
        name: "",
        type: "number",
        role: "value.time",
        read: true,
        write: false
      },
      this.getCurrentTime
    );
    await this.statesControler.setInternalState(
      `///AdapterNoConnection`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///AdapterStopped`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///AdapterNoConnectionBoolean`,
      true,
      true,
      (0, import_tools.getInternalDefaults)("boolean", "indicator", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///AdapterStoppedBoolean`,
      true,
      true,
      (0, import_tools.getInternalDefaults)("boolean", "indicator", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///cmd/NotificationCustomLeft`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///cmd/NotificationCustomMid`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///cmd/NotificationCustomRight`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.statesControler.setInternalState(
      `///cmd/NotificationCustomID`,
      "",
      true,
      (0, import_tools.getInternalDefaults)("string", "text", false),
      this.onInternalCommand
    );
    await this.library.writedp(`panels`, void 0, import_definition.genericStateObjects.panel._channel);
    await this.library.writedp(`pagePopup`, void 0, import_definition.genericStateObjects.panel.panels.pagePopup._channel);
    for (const key of Object.keys(import_definition.genericStateObjects.panel.panels.pagePopup)) {
      if (key !== "_channel") {
        await this.library.writedp(
          `pagePopup.${key}`,
          void 0,
          import_definition.genericStateObjects.panel.panels.pagePopup[key]
        );
      }
    }
    await this.library.writedp(
      `screensaverNotify`,
      void 0,
      import_definition.genericStateObjects.panel.panels.screensaverNotify._channel
    );
    await this.library.writedp(
      `screensaverNotify.id`,
      void 0,
      import_definition.genericStateObjects.panel.panels.screensaverNotify.id
    );
    void this.systemNotification.init();
    await this.initTrashPagesState();
    const configured = (_a = this.adapter.config.panels) != null ? _a : [];
    const skippedTopics = /* @__PURE__ */ new Set();
    const onceTopics = /* @__PURE__ */ new Set();
    for (const index of (0, import_panel_setup.duplicatePanelIdIndexes)(configured)) {
      const entry = configured[index];
      this.log.warn(
        `Panel ${entry.name} (topic ${entry.topic}, id ${entry.id}) uses the id of another panel entry and is not started - remove the duplicate in the admin!`
      );
      if (configured.findIndex((p) => (p == null ? void 0 : p.topic) === entry.topic) === index) {
        skippedTopics.add(entry.topic);
      } else {
        onceTopics.add(entry.topic);
      }
    }
    const startedTopics = /* @__PURE__ */ new Set();
    const tasks = [];
    for (const panelConfig of panels) {
      if (panelConfig === void 0) {
        continue;
      }
      const topic = panelConfig.topic;
      if (topic !== void 0) {
        if (skippedTopics.has(topic) || onceTopics.has(topic) && startedTopics.has(topic)) {
          continue;
        }
        startedTopics.add(topic);
      }
      tasks.push(this.addPanel(structuredClone(panelConfig)));
    }
    await Promise.all(tasks);
    void this.minuteLoop();
    void this.hourLoop();
    this.scheduleTrashRefresh();
    await this.checkOnlineVersion();
    await this.getTrashDaten(true);
    this.log.info(`${this.panels.length} Panels initialized`);
  }
  /**
   * Marks a panel as switched off in the states the admin reads.
   *
   * Without this the panel keeps the status of the previous run - usually `connected` - and the
   * panel overview would show a panel as running that was never started.
   *
   * @param panelId - id of the panel, the part between `panels.` and the next dot
   */
  setDeactivatedStatus = async (panelId) => {
    await this.library.writedp(
      `panels.${panelId}.status`,
      adminShareConfig.reversePanelStatusStates("deactivated"),
      definition.genericStateObjects.panel.panels.status
    );
    await (0, import_panel_online.writePanelOnline)(this.library, `panels.${panelId}.info`, false);
  };
  addPanel = async (panel) => {
    var _a;
    let index = this.panels.findIndex((p) => p.topic === panel.topic);
    if (index !== -1) {
      this.adapter.testSuccessful = false;
      this.adapter.log.error(`Panel ${panel.name} with topic ${panel.topic} already exists`);
      return false;
    }
    index = this.adapter.config.panels.findIndex((p) => p.topic === panel.topic);
    if (index === -1) {
      this.adapter.testSuccessful = false;
      this.adapter.log.error(`Panel ${panel.name} with topic ${panel.topic} not found in config`);
      return false;
    }
    const pristine = structuredClone(panel);
    panel.name = this.adapter.config.panels[index].id;
    panel.friendlyName = this.adapter.config.panels[index].name;
    if (!this.library.isPanelActivated(panel.name)) {
      this.log.info(`Panel ${panel.friendlyName} (${panel.name}) is deactivated, skipping initialization.`);
      await this.setDeactivatedStatus(panel.name);
      return false;
    }
    panel.controller = this;
    panel.scriptName = panel.scriptName || "missing";
    if (this.adapter.config.panels[index].kind === "web") {
      if (!this.virtualPanelManager) {
        this.log.warn(`Web panel ${panel.friendlyName} (${panel.topic}) skipped - web panels are disabled`);
        return false;
      }
      panel.kind = "web";
      panel.channel = this.virtualPanelManager.channelFor(this.adapter.config.panels[index].topic);
    }
    const model = (_a = panel.model) != null ? _a : this.adapter.config.panels[index].model;
    if (panel.kind !== "web" && model && (0, import_tools.isWebModel)(model)) {
      this.adapter.testSuccessful = false;
      this.log.error(
        `Panel ${panel.friendlyName} (${panel.topic}) is a hardware panel with the web model ${model} - not created. Choose eu, us-l or us-p.`
      );
      return false;
    }
    const newPanel = await Panel.Panel.create(this.adapter, panel);
    if (await newPanel.isValid()) {
      await newPanel.init();
      const known = this.options.panels.findIndex((p) => p && p.topic === pristine.topic);
      if (known === -1) {
        this.options.panels.push(pristine);
      } else {
        this.options.panels[known] = pristine;
      }
      this.panels.push(newPanel);
      newPanel.markInitDone();
      this.log.debug(`Panel ${newPanel.name} created`);
      return true;
    }
    await newPanel.setStatus("error");
    await newPanel.delete();
    this.adapter.testSuccessful = false;
    this.log.error(`Panel ${panel.name} has a invalid configuration.`);
    return false;
  };
  removePanel = async (panel) => {
    const index = this.panels.findIndex((p) => p.topic === panel.topic);
    if (index !== -1) {
      this.panels.splice(index, 1);
      await panel.delete();
      this.log.info(`Panel ${panel.topic} removed!`);
    } else {
      this.log.error(`Panel ${panel.topic} not found`);
    }
    if (!panel.isVirtual && this.virtualPanelManager) {
      await this.virtualPanelManager.removeClonesOf(panel.topic);
    }
  };
  /**
   * The configuration of a panel of the admin table (hardware or standalone web panel), looked
   * up by its topic or, as a fallback, by its id. A web clone is built from it.
   *
   * @param topicOrId topic or id of the panel
   * @returns the configuration as handed to the controller, or undefined
   */
  getPanelConfig(topicOrId) {
    var _a;
    let config = this.options.panels.find((p) => p && p.topic === topicOrId);
    if (!config) {
      const topic = (_a = this.adapter.config.panels.find((p) => p.id === topicOrId)) == null ? void 0 : _a.topic;
      config = topic ? this.options.panels.find((p) => p && p.topic === topic) : void 0;
    }
    return config;
  }
  /**
   * Create a web clone of a hardware panel with its own message channel.
   * Unlike addPanel the topic is not checked against the admin panel table - the clone
   * carries a topic of its own (`<topic>/web`) and shares the states tree of the hardware
   * panel (`name` = id of the hardware panel).
   *
   * @param config clone of the real panel's configuration, name/topic/friendlyName/sourceTopic already set
   * @param channel the in-process channel to the browser
   * @returns the panel, or undefined if the configuration is invalid
   */
  async addVirtualPanel(config, channel) {
    await this.initPromise;
    if (this.unload || !config.topic || !config.name) {
      return void 0;
    }
    if (this.panels.some((p) => p.topic === config.topic)) {
      this.log.error(`Web panel ${config.name} with topic ${config.topic} already exists`);
      return void 0;
    }
    config.kind = "web";
    config.channel = channel;
    config.controller = this;
    config.scriptName = config.scriptName || "missing";
    const newPanel = await Panel.Panel.create(this.adapter, config);
    if (await newPanel.isValid()) {
      await newPanel.init();
      this.panels.push(newPanel);
      newPanel.markInitDone();
      this.log.debug(`Web panel ${newPanel.name} created`);
      return newPanel;
    }
    await newPanel.setStatus("error");
    await newPanel.delete();
    this.log.error(`Web panel ${config.name} has a invalid configuration.`);
    return void 0;
  }
  mqttClientConnected = (id) => {
    if (id === this.mqttClient.clientId) {
      return true;
    }
    const index = (0, import_panel_setup.panelIndexForMqttClient)(
      id,
      this.panels.map((p) => ({
        clientName: this.library.cleandp(p.friendlyName),
        macId: p.name,
        isVirtual: p.isVirtual
      }))
    );
    if (index !== -1) {
      void this.panels[index].setStatus("connected");
      if (this.panels[index].initDone) {
        this.panels[index].restartLoops();
        return true;
      }
    }
    return false;
  };
  async setGlobalNotificationDismiss(id) {
    if (!id) {
      return;
    }
    for (const panel of this.panels) {
      if (panel.screenSaver) {
        await panel.screenSaver.setGlobalNotificationDismiss(id);
      }
    }
  }
  async setGlobalAlarmStatus(name, status) {
    for (const page of this.getGlobalAlarmPages(name)) {
      await page.setStatusGlobal(status);
    }
  }
  /**
   * @param name page name of an alarm page with shared status
   * @returns the instances of this page on all panels
   */
  getGlobalAlarmPages(name) {
    const result = [];
    for (const panel of this.panels) {
      const page = panel.getPagebyUniqueID(name);
      if (page instanceof import_pageAlarm.PageAlarm && page.isGlobal) {
        result.push(page);
      }
    }
    return result;
  }
  /**
   * PIN lockout shared by all instances of an alarm page with shared status.
   *
   * @param name page name
   * @returns the shared lockout state, created on first use
   */
  getGlobalPinLock(name) {
    let lock = this.globalPinLocks.get(name);
    if (!lock) {
      lock = new import_pageAlarm.PinLock(this.adapter, () => void this.updateGlobalAlarmPages(name));
      this.globalPinLocks.set(name, lock);
    }
    return lock;
  }
  /**
   * Refresh all instances of an alarm page with shared status (only visible ones send).
   *
   * @param name page name
   * @returns Promise that resolves after all updates
   */
  async updateGlobalAlarmPages(name) {
    for (const page of this.getGlobalAlarmPages(name)) {
      await page.update();
    }
  }
  async delete() {
    var _a;
    this.unload = true;
    if (this.minuteLoopTimeout) {
      this.adapter.clearTimeout(this.minuteLoopTimeout);
    }
    if (this.dateUpdateTimeout) {
      this.adapter.clearTimeout(this.dateUpdateTimeout);
    }
    if (this.dailyIntervalTimeout) {
      this.adapter.clearInterval(this.dailyIntervalTimeout);
    }
    if (this.trashRefreshTimeout) {
      this.adapter.clearTimeout(this.trashRefreshTimeout);
    }
    if (this.trashPickupTimeout) {
      this.adapter.clearTimeout(this.trashPickupTimeout);
      this.trashPickupTimeout = void 0;
    }
    for (const lock of this.globalPinLocks.values()) {
      lock.clear();
    }
    this.globalPinLocks.clear();
    if (this.systemNotification) {
      await this.systemNotification.delete();
    }
    if (this.virtualPanelManager) {
      await this.virtualPanelManager.deleteAll();
    }
    await ((_a = this.alexaTimers) == null ? void 0 : _a.deleteAll());
    if (this.statesControler) {
      await this.statesControler.delete();
    }
    const tasks = [];
    for (const a of this.panels) {
      if (a) {
        tasks.push(a.delete());
      }
    }
    await Promise.all(tasks);
    this.panels = [];
    this.dataCache = {};
    await super.delete();
  }
  async setPopupNotification(data) {
    let temp;
    try {
      temp = typeof data === "string" ? JSON.parse(data) : data;
    } catch {
      this.log.error("setPopupNotification: Invalid data format, must be valid JSON or object");
      return;
    }
    this.log.debug(`setPopupNotification called with data: ${JSON.stringify(temp)}`);
    const details = {
      id: typeof temp.id === "string" ? temp.id : "missing",
      priority: typeof temp.priority === "number" ? temp.priority : 50,
      alwaysOn: typeof temp.alwaysOn === "boolean" ? temp.alwaysOn : true,
      type: typeof temp.type === "string" ? temp.type : "information",
      global: temp.global !== false,
      headline: typeof temp.headline === "string" ? temp.headline : "Missing Headline",
      headlineFont: adminShareConfig.headlineFontOf(temp.headlineFont),
      text: typeof temp.text === "string" ? temp.text : "Missing Text",
      buttonLeft: typeof temp.buttonLeft === "string" ? temp.buttonLeft : "",
      buttonMid: typeof temp.buttonMid === "string" ? temp.buttonMid : "",
      buttonRight: typeof temp.buttonRight === "string" ? temp.buttonRight : "",
      icon: typeof temp.icon === "string" ? temp.icon : void 0,
      iconColor: temp.iconColor != null ? (0, import_tools.getRGBFromValue)(temp.iconColor) : void 0,
      iconBlinkColor: temp.iconBlinkColor != null ? (0, import_tools.getRGBFromValue)(temp.iconBlinkColor) : void 0,
      largeIcon: temp.largeIcon === true,
      buttonLeftIcon: typeof temp.buttonLeftIcon === "string" ? temp.buttonLeftIcon : void 0,
      buttonRightIcon: typeof temp.buttonRightIcon === "string" ? temp.buttonRightIcon : void 0,
      textSize: typeof temp.textSize === "string" ? temp.textSize : typeof temp.textSize === "number" ? String(temp.textSize) : void 0,
      colorHeadline: temp.colorHeadline != null ? (0, import_tools.getRGBFromValue)(temp.colorHeadline) : void 0,
      colorText: temp.colorText != null ? (0, import_tools.getRGBFromValue)(temp.colorText) : void 0,
      colorButtonLeft: temp.colorButtonLeft != null ? (0, import_tools.getRGBFromValue)(temp.colorButtonLeft) : void 0,
      colorButtonMid: temp.colorButtonMid != null ? (0, import_tools.getRGBFromValue)(temp.colorButtonMid) : void 0,
      colorButtonRight: temp.colorButtonRight != null ? (0, import_tools.getRGBFromValue)(temp.colorButtonRight) : void 0,
      buzzer: !temp.buzzer || !(temp.buzzer === true || typeof temp.buzzer === "string") ? false : temp.buzzer
    };
    const { panels, missing } = (0, import_panel_target.resolvePanelTargets)(this.panels, temp.panel);
    for (const pName of missing) {
      this.log.error(`setPopupMessage: Panel ${pName} not found`);
    }
    const names = (0, import_panel_target.uniquePanelNames)(panels);
    details.global = details.global && names.length > 1;
    for (const name of names) {
      await this.statesControler.setInternalState(
        `${name}/cmd/popupNotificationCustom`,
        JSON.stringify(details),
        false
      );
    }
  }
  /**
   * sendTo `screensaverNotify`: without `id` the single notification of the screensaver (heading/headline, text,
   * enabled - as the `cmd.screenSaver.*Notification` states), with `id` an entry of the queue of the screensaver
   * (fields of `setPopupNotification`). `panel`: name, friendlyName or topic, string or array, missing = all panels.
   *
   * @param data the message of the sendTo
   * @returns true when at least one panel got the message
   */
  async screensaverNotify(data) {
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      this.log.warn(`Invalid message in screensaverNotify: ${JSON.stringify(data)}`);
      return false;
    }
    const message = { ...data };
    const { panels, missing } = (0, import_panel_target.resolvePanelTargets)(this.panels, message.panel);
    for (const pName of missing) {
      this.log.warn(`Panel ${pName} not exists!`);
    }
    const names = (0, import_panel_target.uniquePanelNames)(panels.filter((p) => p.screenSaver));
    if (names.length === 0) {
      return false;
    }
    const details = (0, import_screensaver_notify_queue.parseScreensaverNotifyDetails)(message);
    if (details) {
      details.global = details.global && names.length > 1;
      for (const name of names) {
        await this.statesControler.setInternalState(
          `${name}/cmd/screensaverNotificationCustom`,
          JSON.stringify(details),
          false
        );
      }
      return true;
    }
    const heading = typeof message.heading === "string" ? message.heading : typeof message.headline === "string" ? message.headline : void 0;
    const enabled = !!message.enabled;
    for (const name of names) {
      if (!enabled) {
        await this.statesControler.setInternalState(
          `${name}/cmd/screensaverActivateNotification`,
          false,
          false
        );
      }
      if (heading !== void 0) {
        await this.statesControler.setInternalState(
          `${name}/cmd/screensaverHeadingNotification`,
          heading,
          false
        );
      }
      if (typeof message.text === "string") {
        await this.statesControler.setInternalState(
          `${name}/cmd/screensaverTextNotification`,
          message.text,
          false
        );
      }
      if (enabled) {
        await this.statesControler.setInternalState(`${name}/cmd/screensaverActivateNotification`, true, false);
      }
    }
    return true;
  }
  async notificationToPanel() {
    if (!this.panels) {
      return;
    }
    await this.statesControler.setInternalState("///Notifications", true, true);
  }
  checkOnlineVersion = async () => {
    await this.writeTFTVersion();
  };
  async writeTFTVersion() {
    try {
      const result = await this.adapter.getVersionsJson();
      const data = result;
      if (!data) {
        this.log.error("No version data received.");
        return;
      }
      this.globalPanelInfo.availableTftFirmwareVersion = result;
      this.globalPanelInfo.availableTasmotaFirmwareVersion = (0, import_tools.getTasmotaVersionFromJson)(
        result,
        this.adapter.config.useBetaTFT === true
      );
      this.globalPanelInfo.availableTasmotaBleVersion = (0, import_tasmota_ble.getBleVersionFromJson)(result);
      for (const panel of this.panels) {
        await panel.writeInfo();
      }
    } catch {
    }
  }
  async getTasmotaVersion() {
    var _a, _b;
    try {
      const result = await this.adapter.getVersionsJson();
      if (!result) {
        this.log.error("No version data received.");
        return "";
      }
      const TasmotaVersionOnline = (0, import_tools.getTasmotaVersionFromJson)(result, this.adapter.config.useBetaTFT === true);
      this.globalPanelInfo.availableTasmotaFirmwareVersion = TasmotaVersionOnline;
      this.globalPanelInfo.availableTasmotaBleVersion = (0, import_tasmota_ble.getBleVersionFromJson)(result);
      for (const panel of this.panels) {
        panel.updateTasmotaOnlineVersion();
        await panel.writeInfo();
      }
    } catch {
    }
    return (_b = (_a = this.globalPanelInfo) == null ? void 0 : _a.availableTasmotaFirmwareVersion) != null ? _b : "";
  }
  /**
   * Baut ein zusammengefasstes Farb-Objekt aus allen Color-Accordion Arrays.
   * Nimmt Color.defaultTheme als Basis und überschreibt nur definierte Werte.
   *
   */
  buildCustomColorTheme() {
    return import_Color.Color.buildCustomTheme(this.adapter.config, (key, value) => {
      this.log.debug(`Color property ${key} with value ${value} is not valid and will be ignored.`);
    });
  }
  /**
   * Plans the daily update of the trash dates at 00:01 local time, in addition to the 6 hour run of
   * `hourLoop`. The time is calculated anew each day, a fixed interval would drift on a DST change.
   */
  scheduleTrashRefresh() {
    if (this.unload || this.adapter.unload) {
      return;
    }
    const now = /* @__PURE__ */ new Date();
    this.trashRefreshTimeout = this.adapter.setTimeout(
      () => this.runTrashRefresh(),
      (0, import_pageTrash.getNextTrashRefresh)(now).getTime() - now.getTime()
    );
  }
  /**
   * One daily update of the trash dates. A failure must not end the daily updates.
   */
  async runTrashRefresh() {
    try {
      await this.getTrashDaten();
    } catch (e) {
      this.log.error(`Daily trash update failed: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
    }
    this.scheduleTrashRefresh();
  }
  /**
   * Creates the internal state of the templates `text.trash.*` with one empty entry per trash page.
   *
   * Has to run before the panels are created: a data item whose internal state does not exist yet is
   * dropped for good (`Dataitem.isValidAndInit`), the item would never hide and never update. The empty
   * entries also keep the order of the page configuration, a page whose source fails on the first run
   * stays the first page.
   */
  async initTrashPagesState() {
    var _a;
    for (const entry of (_a = this.adapter.config.pageConfig) != null ? _a : []) {
      if (entry.card === "cardTrash") {
        this.trashPages[entry.uniqueName] = [];
      }
    }
    await this.statesControler.setInternalState(
      definition.trashPagesState,
      "",
      false,
      (0, import_tools.getInternalDefaults)("string", "text", false)
    );
    await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
    await this.cleanUpTrashStates();
  }
  /**
   * @param uniqueName unique name of a trash page
   * @returns the id of its folder of dates below the adapter, `trash.<page>`
   */
  trashStatesId(uniqueName) {
    return `trash.${this.library.cleandp(uniqueName, false, true)}`;
  }
  /**
   * Deletes below `trash.` what no trash page writes any more: channels `<n>` from `stateCount` on, the folders of
   * pages that are gone or write no dates, and `trash` itself when nothing is left.
   */
  async cleanUpTrashStates() {
    var _a;
    try {
      const counts = /* @__PURE__ */ new Map();
      for (const entry of (_a = this.adapter.config.pageConfig) != null ? _a : []) {
        if (entry.card === "cardTrash") {
          const count = (0, import_trashPickup.getTrashSettings)(entry).stateCount;
          if (count > 0) {
            counts.set(this.trashStatesId(entry.uniqueName), count);
          }
        }
      }
      const prefix = `${this.adapter.namespace}.`;
      const objects = await this.adapter.getForeignObjectsAsync(`${prefix}trash.*`);
      const remove = /* @__PURE__ */ new Set();
      for (const fullId of Object.keys(objects != null ? objects : {})) {
        if (!fullId.startsWith(`${prefix}trash.`)) {
          continue;
        }
        const parts = fullId.slice(prefix.length).split(".");
        const page = parts.slice(0, 2).join(".");
        const count = counts.get(page);
        if (count === void 0) {
          remove.add(page);
        } else if (parts.length >= 3 && !(/^\d+$/.test(parts[2]) && Number(parts[2]) < count)) {
          remove.add(parts.slice(0, 3).join("."));
        }
      }
      if (counts.size === 0 && (remove.size > 0 || await this.adapter.getObjectAsync("trash"))) {
        remove.clear();
        remove.add("trash");
      }
      for (const id of remove) {
        await this.library.cleanUpTree([], [`${id}.`], id.split(".").length);
        if (await this.adapter.getObjectAsync(id)) {
          await this.adapter.delObjectAsync(id, { recursive: true });
        }
        this.log.debug(`Trash states: deleted ${id}`);
      }
    } catch (e) {
      this.log.warn(`Trash states: clean up failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  /**
   * Writes the first `stateCount` shown dates of a trash page to `trash.<page>.<n>`, channels without a date are
   * emptied. Only changed values are written (library.writedp).
   *
   * @param entry the trash page
   * @param entry.uniqueName unique name of the page
   * @param shown the shown dates, the value of `///pageTrash_<page>`
   */
  async writeTrashStates(entry, shown) {
    const { pickup, stateCount: count } = (0, import_trashPickup.getTrashSettings)(entry);
    if (count === 0) {
      return;
    }
    const defs = definition.genericStateObjects.trash;
    const base = this.trashStatesId(entry.uniqueName);
    await this.library.writedp("trash", void 0, { ...defs._channel, common: { ...defs._channel.common } });
    await this.library.writedp(base, void 0, {
      ...defs.page,
      common: { ...defs.page.common, name: entry.uniqueName }
    });
    for (let n = 0; n < count; n++) {
      const m = shown[n];
      const id = `${base}.${n}`;
      await this.library.writedp(id, void 0, { ...defs.entry, common: { ...defs.entry.common } });
      const values = [
        ["date", m ? (0, import_trashPickup.trashPickupDate)(m, pickup) : 0],
        ["color", m ? trashColorHex(m.color) : ""],
        ["icon", m ? m.icon : ""],
        ["text", m ? m.text : ""]
      ];
      for (const [key, val] of values) {
        const def = defs[key];
        await this.library.writedp(`${id}.${key}`, val, { ...def, common: { ...def.common } });
      }
    }
  }
  async getTrashDaten(init = false) {
    try {
      if (!this.adapter.config.pageConfig) {
        this.log.debug("No pageConfig available, skipping trash data update.");
        return;
      }
      const trashEntries = this.adapter.config.pageConfig.filter((e) => e.card === "cardTrash");
      this.log.debug(`Found ${trashEntries.length} trash card configurations.`);
      let trashPagesChanged = false;
      for (const entry of trashEntries) {
        try {
          const state = entry.trashState || "";
          let result;
          if (entry.trashImport) {
            if (!state) {
              this.log.warn(`No trash state defined for entry: ${entry.uniqueName}`);
              continue;
            }
            const daten = await this.adapter.getForeignStateAsync(state);
            if (!daten || !daten.val || daten.val === null || daten.val === "") {
              this.log.warn(`Trash state ${state} has no data .`);
              continue;
            }
            this.log.debug(`Processing trash data from state ${state} for entry ${entry.uniqueName}`);
            result = await (0, import_pageTrash.getTrashDataFromState)(daten.val, entry);
          } else {
            if (!entry.trashFile || typeof entry.trashFile !== "string" || entry.trashFile.trim() === "") {
              this.log.warn(`No trash .ics-file defined for entry: ${entry.uniqueName}`);
              continue;
            }
            this.log.debug(
              `Processing trash data from file ${entry.trashFile} for entry ${entry.uniqueName}`
            );
            result = await (0, import_pageTrash.getTrashDataFromFile)(entry, this.adapter);
          }
          if (result.error) {
            this.log.error(
              `Error processing trash data for ${entry.uniqueName}: ${JSON.stringify(result.error)}`
            );
            continue;
          }
          const messages = result.messages;
          this.trashSource = { ...this.trashSource, [entry.uniqueName]: messages };
          const shown = (0, import_trashPickup.trashMessagesAfterPickup)(messages, (0, import_trashPickup.getTrashSettings)(entry).pickup, Date.now());
          this.trashPages = { ...this.trashPages, [entry.uniqueName]: shown };
          trashPagesChanged = true;
          if (init) {
            await this.statesControler.setInternalState(
              `///pageTrash_${entry.uniqueName}`,
              "",
              false,
              (0, import_tools.getInternalDefaults)("string", "text", false)
            );
            this.log.debug(`Set InternalState for ///pageTrash_${entry.uniqueName}`);
            await this.adapter.delay(10);
          }
          await this.statesControler.setInternalState(`///pageTrash_${entry.uniqueName}`, shown, false);
          await this.writeTrashStates(entry, shown);
          this.log.debug(`count of trash messages : ${shown.length}`);
          this.log.debug(`Trash message for entry ${entry.uniqueName}: ${JSON.stringify(shown)}`);
        } catch (error) {
          this.log.error(`Error processing trash entry ${entry.uniqueName}: ${error.message}`);
        }
      }
      if (trashPagesChanged) {
        await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
      }
      await this.refreshTrashPickups();
    } catch (error) {
      this.log.error(`getTrashDaten error: ${error.message}`);
    }
  }
  /**
   * Brings the trash pages up to the current time without reading the sources again: a pickup that is over at the
   * pickup time of its page - without one at the time of its event - leaves the page and
   * `definition.trashPagesState`. Plans itself for the next such end with the adapter timer; all-day events without
   * a pickup time end at midnight, the daily read of the sources takes care of them.
   */
  async refreshTrashPickups() {
    var _a;
    if (this.trashPickupTimeout) {
      this.adapter.clearTimeout(this.trashPickupTimeout);
      this.trashPickupTimeout = void 0;
    }
    if (this.unload || this.adapter.unload) {
      return;
    }
    const now = Date.now();
    const times = [];
    let changed = false;
    for (const entry of (_a = this.adapter.config.pageConfig) != null ? _a : []) {
      if (entry.card !== "cardTrash") {
        continue;
      }
      const source = this.trashSource[entry.uniqueName];
      const { pickup } = (0, import_trashPickup.getTrashSettings)(entry);
      if (!source || !pickup && !source.some(import_trashPickup.trashHasOwnTime)) {
        continue;
      }
      for (const m of source) {
        const end = pickup || (0, import_trashPickup.trashHasOwnTime)(m) ? (0, import_trashPickup.trashPickupEnd)(m, pickup) : void 0;
        if (end !== void 0) {
          times.push(end);
        }
      }
      const shown = (0, import_trashPickup.trashMessagesAfterPickup)(source, pickup, now);
      const before = this.trashPages[entry.uniqueName];
      if (shown.length !== (before == null ? void 0 : before.length) || shown.some((m, i) => m !== before[i])) {
        this.trashPages = { ...this.trashPages, [entry.uniqueName]: shown };
        changed = true;
        await this.statesControler.setInternalState(`///pageTrash_${entry.uniqueName}`, shown, false);
        await this.writeTrashStates(entry, shown);
      }
    }
    if (changed) {
      await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
    }
    const delay = (0, import_trashPickup.nextTrashChangeDelay)(times, now);
    if (delay !== void 0 && !this.unload && !this.adapter.unload) {
      this.trashPickupTimeout = this.adapter.setTimeout(() => {
        this.trashPickupTimeout = void 0;
        this.refreshTrashPickups().catch(
          (e) => this.log.error(`Trash pickup update failed: ${e instanceof Error ? e.message : String(e)}`)
        );
      }, delay + 500);
    }
  }
}
function trashColorHex(color) {
  const valid = [color.r, color.g, color.b].every((c) => Number.isInteger(c) && c >= 0 && c <= 255);
  return valid ? import_Color.Color.ConvertRGBtoHex(color.r, color.g, color.b) : "";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Controller
});
//# sourceMappingURL=controller.js.map
