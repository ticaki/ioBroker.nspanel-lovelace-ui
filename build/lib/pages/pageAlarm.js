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
var pageAlarm_exports = {};
__export(pageAlarm_exports, {
  PageAlarm: () => PageAlarm,
  PinLock: () => PinLock
});
module.exports = __toCommonJS(pageAlarm_exports);
var import_Page = require("../classes/Page");
var import_Color = require("../const/Color");
var import_definition = require("../const/definition");
var import_icon_mapping = require("../const/icon_mapping");
var import_tools = require("../const/tools");
var import_knob = require("../types/knob");
var globals = __toESM(require("../types/function-and-const"));
const PageAlarmMessageDefault = {
  event: "entityUpd",
  headline: "Page Grid",
  intNameEntity: "",
  navigation: "button~bSubPrev~~~~~button~bSubNext~~~~",
  button1: "",
  status1: "",
  button2: "",
  status2: "",
  button3: "",
  status3: "",
  button4: "",
  status4: "",
  icon: "",
  iconColor: "",
  numpad: "disable",
  flashing: "disable"
};
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
class PinLock {
  /**
   * @param timers - adapter timer functions
   * @param onExpire - called after the lockout is lifted, to refresh the panels
   */
  constructor(timers, onExpire) {
    this.timers = timers;
    this.onExpire = onExpire;
  }
  timers;
  onExpire;
  /** failed attempts since the last correct PIN, not limited */
  failCount = 0;
  /** wait time of the running lockout in seconds, as shown on the panel */
  lockSeconds = 0;
  /** time the running lockout ends (ms since epoch) */
  lockedUntil = 0;
  timeout = null;
  /** @returns true while a lockout is running */
  get locked() {
    return !!this.timeout;
  }
  /** @returns whole seconds until the running lockout ends, at least 1; undefined without a lockout */
  get remainingSeconds() {
    if (!this.locked) {
      return void 0;
    }
    return Math.min(this.lockSeconds, Math.max(1, Math.ceil((this.lockedUntil - Date.now()) / 1e3)));
  }
  /**
   * Count a failed PIN attempt and (re)start the lockout with 2^failCount seconds.
   * The timer duration is capped to the largest value setTimeout accepts (2^31-1 ms),
   * the counter itself is not limited.
   */
  fail() {
    this.clear();
    this.failCount++;
    const delayMs = Math.min(2 ** this.failCount * 1e3, MAX_TIMEOUT_MS);
    this.lockSeconds = Math.floor(delayMs / 1e3);
    this.lockedUntil = Date.now() + delayMs;
    this.timeout = this.timers.setTimeout(() => {
      this.timeout = null;
      this.onExpire();
    }, delayMs);
  }
  /** correct PIN: reset the counter */
  reset() {
    this.failCount = 0;
  }
  /** stop a running lockout timer (unload) */
  clear() {
    if (this.timeout) {
      this.timers.clearTimeout(this.timeout);
      this.timeout = null;
    }
  }
}
const triggeredIconColor = String(import_Color.Color.rgb_dec565({ r: 223, g: 76, b: 30 }));
const alarmStates = ["disarmed", "armed", "arming", "pending", "triggered", "triggeredDisarmable"];
function alarmStatusOf(val) {
  return Number.isInteger(val) && val >= 0 && val < alarmStates.length ? alarmStates[val] : void 0;
}
class PageAlarm extends import_Page.Page {
  status = "armed";
  useStates = true;
  alarmType = "alarm";
  pathToStates = "";
  items;
  approveId = "";
  statusState = "";
  isGlobal = false;
  updatePanelTimeout = null;
  /** last invalid status value that was already logged, so it is warned only once */
  lastInvalidStatus = void 0;
  async setMode(m) {
    if (this.useStates) {
      await this.library.writedp(
        `${this.pathToStates}.mode`,
        m,
        import_definition.genericStateObjects.panel.panels.alarm.cardAlarm.mode
      );
    }
  }
  /**
   * Get the current alarm status.
   *
   * Reads the persisted status from the configured states (if state
   * management is enabled) and maps numeric indices to the corresponding
   * AlarmStates value.
   *
   * @returns Promise resolving to the current alarm status
   */
  async getStatus() {
    if (this.useStates) {
      const state = this.library.readdb(`${this.pathToStates}.status`);
      if (state) {
        if (typeof state.val === "number") {
          this.status = this.statusFromValue(
            state.val,
            `${this.adapter.namespace}.${this.pathToStates}.status`
          );
        }
      }
    }
    return this.status;
  }
  /**
   * Map a number of the status state to the alarm status. Invalid values (not a whole number 0..5)
   * become 'disarmed' with a warning - once per new invalid value. The state itself is not changed.
   *
   * @param val - number from the status state
   * @param id - id of the status state, for the warning
   * @returns the alarm status
   */
  statusFromValue(val, id) {
    const status = alarmStatusOf(val);
    if (status !== void 0) {
      this.lastInvalidStatus = void 0;
      return status;
    }
    if (!Object.is(this.lastInvalidStatus, val)) {
      this.lastInvalidStatus = val;
      this.log.warn(`alarm page ${this.name}: invalid status ${val} in ${id}, using 0 (disarmed)`);
    }
    return "disarmed";
  }
  /**
   * Set the current alarm status and persist it when using states.
   *
   * @param value - new alarm status to set
   * @param persist - false: do not write the status state (e.g. it holds an invalid value that is only read as disarmed)
   * @returns Promise that resolves when the status has been persisted
   */
  async setStatus(value, persist = true) {
    this.status = value;
    if (this.useStates && persist) {
      await this.library.writedp(
        `${this.pathToStates}.status`,
        alarmStates.indexOf(this.status),
        import_definition.genericStateObjects.panel.panels.alarm.cardAlarm.status
      );
    }
    if (this.isGlobal) {
      await this.basePanel.controller.setGlobalAlarmStatus(this.name, this.status);
    }
  }
  async setStatusGlobal(value) {
    this.status = value;
    this.delayUpdate();
  }
  pin = "0";
  /** own PIN lockout of a page without shared status */
  localPinLock;
  /** panel model `knob`: result of the last input, until an `entityUpd` took it along */
  inputResult;
  constructor(config, options) {
    super(config, options);
    if (options.config && options.config.card == "cardAlarm") {
      this.config = options.config;
    }
    const data = this.config?.data;
    this.pathToStates = this.library.cleandp(`panels.${this.basePanel.name}.alarm.${this.name}`, false, false);
    if (data?.global?.type === "const" && !!data.global.constVal) {
      this.isGlobal = true;
      this.pathToStates = this.library.cleandp(`alarm.${this.name}`, false, false);
    }
    this.minUpdateInterval = 1e3;
    this.neverDeactivateTrigger = true;
    this.approveId = this.library.cleandp(`${this.pathToStates}.approve`, false, false);
    this.statusState = this.library.cleandp(`${this.pathToStates}.status`, false, false);
  }
  /**
   * Initialize the alarm page.
   *
   * This method prepares dataitems, default channels and initial runtime
   * values (pin, alarmType, status). It is called during the Page
   * initialization sequence and may perform asynchronous calls to the
   * StatesController and adapter library.
   *
   * @returns Promise that resolves when initialization is complete
   */
  async init() {
    const config = structuredClone(this.config);
    if (!(config?.card === "cardAlarm" && config.data)) {
      throw new Error("PageAlarm: invalid configuration");
    }
    await this.library.writedp(this.approveId, false, import_definition.genericStateObjects.panel.panels.alarm.cardAlarm.approve);
    await this.library.writedp(
      `panels.${this.basePanel.name}.alarm`,
      void 0,
      import_definition.genericStateObjects.panel.panels.alarm._channel
    );
    await this.library.writedp(`alarm`, void 0, import_definition.genericStateObjects.panel.panels.alarm._channel);
    await this.library.writedp(
      `${this.pathToStates}`,
      void 0,
      import_definition.genericStateObjects.panel.panels.alarm.cardAlarm._channel
    );
    await this.library.writedp(
      this.statusState,
      void 0,
      import_definition.genericStateObjects.panel.panels.alarm.cardAlarm.status
    );
    config.data.approveState = {
      type: "triggered",
      dp: `${this.adapter.namespace}.${this.approveId}`
    };
    config.data.statusState = {
      type: "triggered",
      dp: `${this.adapter.namespace}.${this.statusState}`
    };
    const tempConfig = this.enums || this.dpInit ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, void 0, this.enums) : config;
    const tempItem = await this.basePanel.statesControler.createDataItems(
      tempConfig,
      this
    );
    this.items = tempItem;
    this.items.card = "cardAlarm";
    await super.init();
    this.useStates = true;
    this.alarmType = (this.items?.data?.alarmType && await this.items.data.alarmType.getString()) ?? "alarm";
    if (this.alarmType === "alarm") {
      const status = await this.getStatus();
      if (status === "pending") {
        await this.setStatus("armed");
      } else if (status === "arming") {
        await this.setStatus("disarmed");
      } else {
        await this.setStatus(this.status);
      }
      await this.library.writedp(
        `${this.pathToStates}.mode`,
        "",
        import_definition.genericStateObjects.panel.panels.alarm.cardAlarm.mode
      );
    } else {
      await this.setStatus("armed");
    }
    this.pin = (this.items && this.items.data && this.items.data.pin && await this.items.data.pin.getString()) ?? "";
    if (this.pin == "-1") {
      this.pin = this.adapter.config.pw1 ? this.adapter.config.pw1 : "";
    }
    if (this.isKnob && (0, import_knob.isKnobCodeTooLong)(this.neededPin)) {
      this.log.warn(
        `alarm page ${this.name}: the PIN has more than ${import_knob.KNOB_ALARM_MAX_DIGITS} digits and cannot be entered on a NSKnob`
      );
    }
  }
  /**
   * Build the current message payload and send it to the panel.
   *
   * The message is assembled from the configured dataitems and the
   * internal alarm status. If the page is not visible or incorrectly
   * configured the update is skipped.
   *
   * @returns Promise that resolves after the message was sent (or skipped)
   */
  async update() {
    if (!this.visibility || this.unload || this.adapter.unload) {
      return;
    }
    await super.update();
    const message = {};
    const items = this.items;
    if (!items || items.card !== "cardAlarm") {
      return;
    }
    const data = items.data;
    await this.getStatus();
    message.intNameEntity = this.id;
    message.headline = (data.headline && await data.headline.getTranslatedString()) ?? this.name;
    message.navigation = this.getNavigation();
    const knobFields = this.takeKnobFields();
    if (this.alarmType === "alarm") {
      if (this.pinLock.locked) {
        message.button1 = `${this.library.getTranslation("locked_for")}`;
        message.status1 = "";
        message.button2 = ` ${this.pinLock.lockSeconds} s`;
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon("key-alert-outline");
        message.iconColor = String(import_Color.Color.rgb_dec565({ r: 255, g: 0, b: 0 }));
        message.numpad = "disable";
        message.flashing = "enable";
      } else if (this.status === "armed" || this.status === "triggeredDisarmable") {
        const triggered = this.status === "triggeredDisarmable";
        message.button1 = (data.button5 && await data.button5.getTranslatedString()) ?? "";
        message.status1 = message.button1 ? "D1" : "";
        message.button2 = (data.button6 && await data.button6.getTranslatedString()) ?? "";
        message.status2 = message.button2 ? "D2" : "";
        message.button3 = (data.button7 && await data.button7.getTranslatedString()) ?? "";
        message.status3 = message.button3 ? "D3" : "";
        message.button4 = (data.button8 && await data.button8.getTranslatedString()) ?? "";
        message.status4 = message.button4 ? "D4" : "";
        message.icon = import_icon_mapping.Icons.GetIcon(triggered ? "bell-ring" : "shield-home");
        message.iconColor = triggered ? triggeredIconColor : "63488";
        message.numpad = "enable";
        message.flashing = triggered ? "enable" : "disable";
      } else if (this.status === "disarmed") {
        message.button1 = (data.button1 && await data.button1.getTranslatedString()) ?? "";
        message.status1 = message.button1 ? "A1" : "";
        message.button2 = (data.button2 && await data.button2.getTranslatedString()) ?? "";
        message.status2 = message.button2 ? "A2" : "";
        message.button3 = (data.button3 && await data.button3.getTranslatedString()) ?? "";
        message.status3 = message.button3 ? "A3" : "";
        message.button4 = (data.button4 && await data.button4.getTranslatedString()) ?? "";
        message.status4 = message.button4 ? "A4" : "";
        message.icon = import_icon_mapping.Icons.GetIcon("shield-off");
        message.iconColor = String(import_Color.Color.rgb_dec565(import_Color.Color.Green));
        message.numpad = "enable";
        message.flashing = "disable";
      } else if (this.status == "arming" || this.status == "pending") {
        message.button1 = this.library.getTranslation(this.status);
        message.status1 = "";
        message.button2 = "";
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon(this.status == "arming" ? "shield" : "shield-off");
        message.iconColor = String(import_Color.Color.rgb_dec565({ r: 243, g: 179, b: 0 }));
        message.numpad = "disable";
        message.flashing = "enable";
      } else {
        message.button1 = this.library.getTranslation(this.status);
        message.status1 = "";
        message.button2 = "";
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon("bell-ring");
        message.iconColor = triggeredIconColor;
        message.numpad = "enable";
        message.flashing = "enable";
      }
    } else if (this.alarmType === "unlock") {
      if (this.pinLock.locked) {
        message.button1 = `${this.library.getTranslation("locked_for")}`;
        message.status1 = "";
        message.button2 = ` ${this.pinLock.lockSeconds} s`;
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon("key-alert-outline");
        message.iconColor = String(import_Color.Color.rgb_dec565({ r: 255, g: 0, b: 0 }));
        message.numpad = "disable";
        message.flashing = "enable";
      } else if (this.status == "triggered" || this.status == "triggeredDisarmable") {
        message.button1 = this.library.getTranslation("locked");
        message.status1 = "";
        message.button2 = "";
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon("lock-off");
        message.iconColor = String(import_Color.Color.rgb_dec565({ r: 255, g: 0, b: 0 }));
        message.numpad = "disable";
        message.flashing = "enable";
      } else {
        message.button1 = this.library.getTranslation("unlock");
        message.status1 = "U1";
        message.button2 = "";
        message.status2 = "";
        message.button3 = "";
        message.status3 = "";
        message.button4 = "";
        message.status4 = "";
        message.icon = import_icon_mapping.Icons.GetIcon("lock-remove");
        message.iconColor = String(import_Color.Color.rgb_dec565({ r: 223, g: 76, b: 30 }));
        message.numpad = "enable";
        message.flashing = "enable";
      }
    }
    this.sendToPanel(this.getMessage(message, knobFields), false);
  }
  /** @returns true if the page is shown on a NSKnob */
  get isKnob() {
    return (0, import_knob.isKnobModel)(this.basePanel.info?.nspanel?.model);
  }
  /**
   * The PIN an input needs, empty = none. On a knob `0` is no PIN: the admin stores it for a new page and for a field
   * that was cleared. Every other model asks for the 0.
   */
  get neededPin() {
    return this.isKnob && this.pin === "0" ? "" : this.pin;
  }
  /**
   * The fields only a knob gets behind the message of the NSPanel. The result of the last input is taken: the next
   * message has none any more.
   *
   * @returns the fields 27 to 32, empty for every other panel model
   */
  takeKnobFields() {
    if (!this.isKnob) {
      return [];
    }
    const result = this.inputResult;
    this.inputResult = void 0;
    return (0, import_knob.knobAlarmTail)(this.pinLock.remainingSeconds, !!this.neededPin, result);
  }
  /**
   * Another page is shown or this one is shown anew: a result nobody saw is out of date (a door that leads to another
   * page).
   *
   * @param val - true if the page becomes visible
   */
  async onVisibilityChange(val) {
    this.inputResult = void 0;
    await super.onVisibilityChange(val);
  }
  getMessage(message, knobFields = []) {
    let result = PageAlarmMessageDefault;
    result = { ...result, ...message };
    return (0, import_tools.getPayload)(
      (0, import_tools.getPayloadRemoveTilde)("entityUpd", this.shortHeadline(result.headline)),
      result.navigation,
      (0, import_tools.getPayloadRemoveTilde)(
        result.intNameEntity,
        result.button1,
        result.status1,
        result.button2,
        result.status2,
        result.button3,
        result.status3,
        result.button4,
        result.status4,
        result.icon,
        result.iconColor,
        result.numpad,
        result.flashing
      ),
      ...knobFields
    );
  }
  async onStateChange(id, _state) {
    if (this.unload || this.adapter.unload) {
      return;
    }
    if (id && !_state.new.ack && this.items?.card === "cardAlarm") {
      if (id === this.items?.data?.approveState?.options?.dp) {
        const approved = this.items.data && await this.items.data.approved?.getBoolean();
        if (approved) {
          if (this.updatePanelTimeout) {
            this.adapter.clearTimeout(this.updatePanelTimeout);
            this.updatePanelTimeout = null;
          }
          await this.getStatus();
          const val = _state.new.val;
          if (val) {
            if (this.status === "pending") {
              await this.setStatus("disarmed");
            } else if (this.status === "arming") {
              await this.setStatus("armed");
            }
          } else {
            if (this.status === "pending") {
              await this.setStatus("armed");
            } else if (this.status === "arming") {
              await this.setStatus("disarmed");
            }
          }
          await this.adapter.setForeignStateAsync(id, !!val, true);
          if (this.unload || this.adapter.unload) {
            return;
          }
          this.delayUpdate();
        }
      }
      if (id === this.items?.data?.statusState?.options?.dp && typeof _state.new.val === "number") {
        if (this.updatePanelTimeout) {
          this.adapter.clearTimeout(this.updatePanelTimeout);
          this.updatePanelTimeout = null;
        }
        const valid = alarmStatusOf(_state.new.val) !== void 0;
        await this.setStatus(this.statusFromValue(_state.new.val, id), valid);
        if (this.unload || this.adapter.unload) {
          return;
        }
        this.delayUpdate();
      }
    }
  }
  async onStateTrigger(_dp, _from) {
  }
  /**
   * Handle a button event coming from the panel.
   *
   * The incoming event contains the action code (A1/A2/A3/A4/D1/U1/...) and
   * an optional value (for example a numeric PIN). This method validates
   * the PIN (when configured), updates the internal status machine and
   * triggers the configured mode/state writes.
   *
   * @param _event - event payload from the touch panel
   * @returns Promise that resolves after the event has been handled
   */
  async onButtonEvent(_event) {
    if (this.unload || this.adapter.unload) {
      return;
    }
    const button = _event.action;
    const value = _event.opt;
    if (!this.items || this.items.card !== "cardAlarm") {
      return;
    }
    const approved = this.items.data && await this.items.data.approved?.getBoolean();
    if (globals.isAlarmButtonEvent(button)) {
      await this.getStatus();
      if (this.status === "triggered" || this.status === "triggeredDisarmable" && this.alarmType !== "alarm") {
        return;
      }
      const pinLock = this.pinLock;
      const pin = this.neededPin;
      if (pin && pinLock.locked) {
        pinLock.fail();
        this.inputResult = "fail";
        this.log.warn(
          `PIN attempt during lockout rejected. try ${pinLock.failCount}! Delay next attempt by ${pinLock.lockSeconds} seconds`
        );
        await this.updatePinLockPages();
        return;
      }
      if (pin && pin != value) {
        pinLock.fail();
        this.inputResult = "fail";
        this.log.warn(
          `Wrong pin entered. try ${pinLock.failCount}! Delay next attempt by ${pinLock.lockSeconds} seconds`
        );
        await this.updatePinLockPages();
        return;
      }
      pinLock.reset();
      this.inputResult = "ok";
      this.log.debug(`Alarm event ${button}`);
      switch (button) {
        case "A1":
        case "A2":
        case "A3":
        case "A4": {
          if (this.status === "disarmed" && approved) {
            await this.setStatus("arming");
            await this.setMode(button);
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.delayUpdate();
          } else if (this.status === "arming") {
          } else if (!approved) {
            await this.setStatus("armed");
            await this.setMode(button);
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.delayUpdate();
          }
          break;
        }
        case "D1":
        case "D2":
        case "D3":
        case "D4": {
          if ((this.status === "armed" || this.status === "triggeredDisarmable") && approved) {
            await this.setStatus("pending");
            await this.setMode(button);
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.delayUpdate();
          } else if (this.status === "pending") {
          } else if (!approved) {
            await this.setStatus("disarmed");
            await this.setMode(button);
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.delayUpdate();
          }
          break;
        }
        case "U1": {
          const entry = this.items;
          const item = entry.data;
          const value2 = (item.setNavi && await item.setNavi.getString()) ?? null;
          if (value2 !== null) {
            await this.basePanel.navigation.setTargetPageByName(value2);
            break;
          }
          await this.setStatus("disarmed");
          await this.setStatus("armed");
          break;
        }
      }
      if (this.isKnob && this.visibility && this.inputResult && !this.updatePanelTimeout) {
        this.delayUpdate();
      }
    }
  }
  /**
   * PIN lockout of this page: shared by all panels for a page with shared status, otherwise its own.
   *
   * @returns the lockout state to use
   */
  get pinLock() {
    if (this.isGlobal) {
      return this.basePanel.controller.getGlobalPinLock(this.name);
    }
    if (!this.localPinLock) {
      this.localPinLock = new PinLock(this.adapter, () => void this.update());
    }
    return this.localPinLock;
  }
  /**
   * Show the changed lockout: on all panels for a page with shared status, otherwise this page.
   *
   * @returns Promise that resolves after the update
   */
  async updatePinLockPages() {
    if (this.isGlobal) {
      await this.basePanel.controller.updateGlobalAlarmPages(this.name);
    } else {
      await this.update();
    }
  }
  delayUpdate() {
    if (this.updatePanelTimeout) {
      this.adapter.clearTimeout(this.updatePanelTimeout);
      this.updatePanelTimeout = null;
    }
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.updatePanelTimeout = this.adapter.setTimeout(
      () => {
        this.updatePanelTimeout = null;
        void this.update();
      },
      50 + Math.ceil(Math.random() * 50)
    );
  }
  async delete() {
    if (this.updatePanelTimeout) {
      this.adapter.clearTimeout(this.updatePanelTimeout);
      this.updatePanelTimeout = null;
    }
    this.localPinLock?.clear();
    await super.delete();
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PageAlarm,
  PinLock
});
//# sourceMappingURL=pageAlarm.js.map
