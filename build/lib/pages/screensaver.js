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
var screensaver_exports = {};
__export(screensaver_exports, {
  INDICATOR_LONG_PRESS_MASK_MIN_VERSION: () => INDICATOR_LONG_PRESS_MASK_MIN_VERSION,
  NOTIFY_BACKGROUND_MIN_VERSION: () => NOTIFY_BACKGROUND_MIN_VERSION,
  Screensaver: () => Screensaver,
  indicatorLongPressMask: () => indicatorLongPressMask,
  indicatorTextBit: () => indicatorTextBit,
  indicatorTextSlotCount: () => indicatorTextSlotCount,
  resolveScreensaverOptions: () => resolveScreensaverOptions,
  screensaverNotifyPayload: () => screensaverNotifyPayload
});
module.exports = __toCommonJS(screensaver_exports);
var Definition = __toESM(require("../const/definition"));
var globals = __toESM(require("../types/function-and-const"));
var import_icon_mapping = require("../const/icon_mapping");
var import_Page = require("../classes/Page");
var tools = __toESM(require("../const/tools"));
var import_pageItem = require("./pageItem");
var import_Color = require("../const/Color");
var import_screensaver_info_icon = require("./screensaver-info-icon");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_knob = require("../types/knob");
var import_popup_page = require("./popup-page");
var import_knob_message = require("./knob-message");
var import_screensaver_notify_queue = require("./screensaver-notify-queue");
var import_screensaver_timer = require("./screensaver-timer");
function isScreensaverConfig(config) {
  return typeof config.card === "string" && config.card.startsWith("screensaver");
}
function resolveScreensaverOptions(options) {
  const config = options.config;
  if (!config || !isScreensaverConfig(config)) {
    return { options };
  }
  const mode = config.mode;
  const card = config.card;
  if (globals.isScreenSaverMode(mode) && typeof card === "string" && globals.isScreenSaverCardType(card)) {
    return { options };
  }
  return {
    options: { ...options, config: { ...config, card: "screensaver", mode: "standard" } },
    rejected: { mode, card }
  };
}
const INDICATOR_LONG_PRESS_MASK_MIN_VERSION = "6.2.0";
const NOTIFY_BACKGROUND_MIN_VERSION = "6.2.0";
function screensaverNotifyPayload(heading, text, colors, withBackground) {
  const fields = [colors.head, colors.text, ...withBackground ? [colors.background] : []].map(
    (c) => import_Color.Color.isRGB(c) ? String(import_Color.Color.rgb_dec565(c)) : ""
  );
  if (withBackground && fields[2] !== "" && colors.blink !== void 0) {
    fields.push(String(colors.blink));
  }
  while (fields.length > 0 && fields[fields.length - 1] === "") {
    fields.pop();
  }
  return tools.getPayload(tools.getPayloadRemoveTilde("notify", heading, tools.toPanelLineBreaks(text)), ...fields);
}
function indicatorLongPressMask(supported) {
  let mask = 0;
  for (let i = 0; i < supported.length; i++) {
    if (supported[i]) {
      mask += 2 ** i;
    }
  }
  return mask;
}
function indicatorTextSlotCount(model, slots) {
  if (model === "us-p" || model === "web-p" || (0, import_knob.isKnobModel)(model)) {
    return slots;
  }
  return Math.min(slots, model === "web-l" ? 7 : 5);
}
function indicatorTextBit(slots) {
  return 2 ** Math.max(8, slots);
}
class Screensaver extends import_Page.Page {
  items;
  step = 0;
  blockButtons;
  rotationTime = 3e5;
  screensaverSwipe = false;
  _infoIcon = "";
  timeoutRotation = void 0;
  /** Minimum pause between two weatherUpdate/color bursts - protects the Nextion serial buffer */
  static minUpdateInterval = 1e3;
  /** time of the last burst that was really sent, a press on an item sets it back to 0 */
  lastUpdateTs = 0;
  updateThrottle = void 0;
  /** counts the runs of update(): only the newest may send, an older one read older values */
  updateRun = 0;
  /** counts the runs of HandleScreensaverStatusIcons(): only the newest goes on after the pause */
  statusIconsRun = 0;
  /** how often update() read the values since the last {@link hourlyRefresh} */
  updateCount = 0;
  /**
   * ms update() and HandleScreensaverStatusIcons() wait before they read the values: changes that arrive right
   * after the trigger (e.g. the real value after an outdated one) are taken along
   */
  static collectDelay = 5;
  /** running pauses of {@link waitForCollect}: delete() clears the timers and ends the waits */
  collectWaits = /* @__PURE__ */ new Set();
  /** places update() reads and sends (also status icons and notification): their waiting triggers are dropped */
  static updatePlaces = /* @__PURE__ */ new Set([
    "left",
    "bottom",
    "indicator",
    "alternate",
    "favorit",
    "mainIcon",
    "mricon",
    "notify"
  ]);
  /** last sent message per type, see {@link sendIfChanged} */
  lastSent = /* @__PURE__ */ new Map();
  /** analog clock of a knob: what the last `weatherUpdate` told about the value of the main icon */
  knobZenith;
  /** analog clock of a knob: the value written last after a `rotate`, the same one is not written again */
  knobZenithWritten;
  /** knob: the picture in the middle, when it comes from an address or a state ({@link initKnobUserImage}) */
  knobUserImage;
  /** a touch cleared the active notification on the HMI: it takes `weatherUpdate` and `color~` again */
  notifyHidden = false;
  headingNotification = "";
  textNotification = "";
  customNotification = false;
  /** notifications of the sendTo `screensaverNotify` with an id, see screensaver-notify-queue */
  notifyQueue = [];
  notifyQueueSeq = 0;
  /** text of the popup a tap on the icon of the user opens (`cmd.screenSaver.infoText`), empty: no popup */
  infoText = "";
  /** font of {@link infoText} in the popup (`cmd.screenSaver.infoTextFont`), see {@link screensaverInfoFont} */
  _infoTextFont = import_screensaver_info_icon.SCREENSAVER_INFO_FONT_DEFAULT;
  /** color of the icon of the user (`cmd.screenSaver.infoColor`), undefined: `Color.fgTimeAdd` */
  _infoColor = void 0;
  /** the clock blinks red/white (`cmd.screenSaver.clockBlink`), see {@link sendsClockBlink} */
  _clockBlink = false;
  /** the info icon of the last `time~`, undefined: none */
  shownInfoIcon = void 0;
  activeNotification = false;
  activeNotifyId = "";
  /**
   * id of the configured notification whose content is on the HMI, '' when none is (nothing shown, a custom one or
   * a reload with `pageType~`). Only a new content of this notification is throttled, see {@link notifyContentInterval}.
   */
  shownNotifyId = "";
  /**
   * A configured notification sends a new content of the notification that is shown at most this often: a value
   * that changes every second must not flood the panel. Showing, hiding and a change to another notification
   * (enabled, priority) are not throttled, nor the custom notification of sendTo/cmd.
   */
  static notifyContentInterval = 3e4;
  /** time of the last send of a configured notification, the start of the throttle window */
  notifyContentTs = 0;
  /** sends the content that waited for the end of the throttle window */
  notifyContentTimer = void 0;
  /**
   * The page item whose popup a long press of an indicator opened ({@link openIndicatorPopup}), until the screensaver
   * is shown again ({@link onVisibilityChange}).
   */
  indicatorPopup = void 0;
  /**
   * The current run of the tap counter of the HMI (`vaTap`, the opt of `bExit`) began with a tap on a dark display
   * (standby brightness 0) while a notification stood on it, see {@link onExitTap}. Decided once with opt 1 and kept
   * for the following taps of the run: the notification is gone after the second one, the third must still leave.
   */
  wakeTapRun = false;
  /**
   * A tap that follows a tap on the timer is still the same double click up to this long after it (and the one
   * before, for more than two taps). The HMI has no limit of its own - all screensaver pages: `tc0` press does
   * `vaTap.val+=1` and prepares `bExit,<vaTap>`, its release sends it. Only `tmSleep` sets `vaTap.val=0` when the
   * display dims after `sleepTimeout`, or a reload of the page. So every later tap arrives with opt > 1 and this
   * limit must come from here: a quick double tap is over within it, even with the way over Tasmota and MQTT.
   */
  static timerTapWindow = 1e3;
  /** timer instead of the clock, undefined = none or not usable */
  clockTimer = void 0;
  timerSources = /* @__PURE__ */ new Map();
  timerMemory = /* @__PURE__ */ new Map();
  /** unit and kind of the data states as far as read */
  timerCommon = /* @__PURE__ */ new Map();
  timerPatterns = [];
  timerSelection = import_screensaver_timer.TIMER_OFF;
  /** the timer was tapped away, the clock is shown - only at runtime */
  timerTappedAway = false;
  lastTimerTap = 0;
  timerTick = void 0;
  /** page items of this panel that use this timer, see {@link addClockTimerListener} */
  clockTimerListeners = /* @__PURE__ */ new Set();
  /** a page item is the source of the timer, see {@link connectClockTimerItem} */
  timerItem = void 0;
  /** an Echo device is the source of the timer (clockTimer.alexa), see {@link initClockTimer} */
  alexaTimer = void 0;
  /** last timer message on the display, the time trigger of the clock must not repeat it */
  lastTimerPayload = "";
  /** timer status of the last `color~` */
  colorTimerStatus = "off";
  /** the last `color~` was for a shown timer */
  colorTimerShown = false;
  /** color of the info icon (tTimeAdd) of the last `color~`, -1 = none sent yet */
  colorTimeAdd = -1;
  /** the HMI drops `color~` while a notification is shown */
  colorsDropped = false;
  /** the HMI drops `weatherUpdate` while a notification is shown */
  weatherDropped = false;
  /**
   * The page was loaded again (`pageType~`): `time~` follows the content of the next update(), behind `color~` and
   * `weatherUpdate~` - the HMI sets the clock from a global variable while loading the page, it is not urgent.
   */
  timeAfterRender = false;
  //readonly mode: Types.ScreensaverModeType = 'standard';
  constructor(config, pageOptions) {
    const { options, rejected } = resolveScreensaverOptions(pageOptions);
    if (rejected) {
      config.adapter.log.warn(
        `Screensaver '${config.name}' of panel '${config.panel.friendlyName || config.panel.name}': mode '${String(rejected.mode)}' (card '${String(rejected.card)}') is not known to this adapter version - using 'standard' instead. The stored configuration stays unchanged.`
      );
    }
    if (!options.config || options.config.card !== "screensaver" && options.config.card !== "screensaver2" && options.config.card !== "screensaver3" && options.config.card !== "screensaver5") {
      config.adapter.log.error(
        `Invalid card for screensaver: ${options ? JSON.stringify(options) : "undefined"}`
      );
      throw new Error("Screensaver: invalid config card");
    }
    switch (options.config.mode) {
      case "standard":
      case "alternate": {
        config.card = "screensaver";
        break;
      }
      case "advanced": {
        config.card = "screensaver2";
        break;
      }
      case "easyview": {
        config.card = "screensaver3";
        break;
      }
      case "tiles": {
        config.card = "screensaver5";
        break;
      }
    }
    options.alwaysOn = "none";
    super(config, options, true);
    this.screensaverSwipe = options.config.screensaverSwipe ?? false;
    this.clockTimer = options.config.clockTimer?.enabled ? options.config.clockTimer : void 0;
    this.rotationTime = options.config.rotationTime !== 0 && options.config.rotationTime < 3 ? 3e3 : options.config.rotationTime * 1e3;
    this.neverDeactivateTrigger = true;
    this.replayTriggerPerSource = true;
  }
  async init() {
    await super.init();
    this.pageItems = await this.createPageItems(this.pageItemConfig);
    await this.basePanel.setScreensaverSwipe(this.screensaverSwipe);
    if (this.pageItems) {
      const indicators = this.pageItems.filter((x) => x && x.config && x.config.modeScr === "indicator");
      for (let a = 0; a < indicators.length; a++) {
        await this.library.writedp(
          `panels.${this.basePanel.name}.buttons.indicator-${a + 1}`,
          void 0,
          Definition.genericStateObjects.panel.panels.buttons.indicator
        );
        await this.library.writedp(
          `panels.${this.basePanel.name}.buttons.indicatorLong-${a + 1}`,
          void 0,
          Definition.genericStateObjects.panel.panels.buttons.indicatorLong
        );
      }
    }
    await this.initClockTimer();
    await this.initKnobUserImage();
  }
  /** Knob: the picture from an address or a state, in the size of the screensaver this panel shows */
  async initKnobUserImage() {
    const config = this.config;
    if (!this.isKnob || this.knobUserImage || !config || !("knobImage" in config)) {
      return;
    }
    const { knobImage: kind, knobImageSource: source } = config;
    if (!(0, import_knob.isKnobImageSourceKind)(kind) || !source) {
      return;
    }
    if (kind === "state" && (source.includes("*") || source.startsWith(`${this.adapter.namespace}.`))) {
      this.log.warn(
        `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}': the state '${source}' cannot be the source of the picture - it must be one state outside of this adapter.`
      );
      return;
    }
    this.knobUserImage = await this.adapter.knobImages?.openUserImage({
      kind,
      source,
      size: (0, import_knob.knobImageSizeOf)(this.basePanel.knobSaverKind),
      states: this.controller.statesControler,
      onChange: () => void this.update()
    });
    this.knobUserImage?.setActive(this.visibility);
  }
  /**
   * Connects the states of the timer. A timer that can not run is dropped with one warning, the clock stays.
   */
  async initClockTimer() {
    const timer = this.clockTimer;
    if (!timer || this.timerSources.size > 0 || this.timerPatterns.length > 0 || this.alexaTimer) {
      return;
    }
    const label = `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}'`;
    if ((0, import_adminShareConfig.clockTimerUsesPageItem)(timer) && (0, import_adminShareConfig.isClockTimerComplete)(timer)) {
      return;
    }
    if (timer.alexa && (0, import_adminShareConfig.clockTimerUsesAlexa)(timer) && (0, import_adminShareConfig.isClockTimerComplete)(timer)) {
      this.alexaTimer = this.controller.alexaTimers.get(timer.alexa);
      this.alexaTimer.addListener(this.onTimerItemChange);
      await this.alexaTimer.ready;
      return;
    }
    if (!(0, import_adminShareConfig.isClockTimerComplete)(timer)) {
      const reason = (0, import_adminShareConfig.clockTimerUsesAlexa)(timer) ? "no alexa2 instance or Echo device is chosen" : (0, import_adminShareConfig.clockTimerUsesPageItem)(timer) ? "no page item is chosen" : (0, import_adminShareConfig.clockTimerUsesSlots)(timer) ? `invalid slot patterns (${(0, import_adminShareConfig.checkClockTimerPatterns)(timer.activePattern ?? "", timer.dataPattern ?? "")}): '${timer.activePattern ?? ""}', '${timer.dataPattern ?? ""}' - both need exactly one * after a path` : "the on/off state and the data state are both required";
      this.log.warn(`${label}: timer is ignored, ${reason}.`);
      this.clockTimer = void 0;
      return;
    }
    const states = this.controller.statesControler;
    try {
      if ((0, import_adminShareConfig.clockTimerUsesSlots)(timer)) {
        const patterns = [(timer.activePattern ?? "").trim(), (timer.dataPattern ?? "").trim()];
        if (patterns.some((p) => p.startsWith(`${this.adapter.namespace}.`))) {
          throw new Error(`patterns must not refer to the adapter's own namespace: ${patterns.join(", ")}`);
        }
        this.timerPatterns = patterns;
        for (const pattern of patterns) {
          await states.subscribePattern(pattern, this.onTimerPatternState);
        }
        for (const pattern of patterns) {
          const found = await this.adapter.getForeignStatesAsync(pattern);
          for (const [id, state] of Object.entries(found)) {
            this.applyTimerPatternState(id, state);
          }
        }
      } else {
        const activeId = timer.activeState.trim();
        const dataId = timer.dataState.trim();
        await states.setTrigger(activeId, this);
        await states.setTrigger(dataId, this);
        this.timerSources.set("", {
          activeId,
          dataId,
          activeVal: await states.getStateVal(activeId),
          dataVal: await states.getStateVal(dataId)
        });
      }
    } catch (err) {
      this.log.warn(`${label}: timer is ignored: ${String(err)}`);
      await this.releaseTimerPatterns();
      this.timerSources.clear();
      this.clockTimer = void 0;
    }
  }
  /**
   * Connects a page item as the source of the timer, also while its page was never shown. No item, no countdown or
   * a circle (the item uses this screensaver): one warning and the clock stays, the states of the item are not read.
   */
  async connectClockTimerItem() {
    const itemId = this.clockTimer && (0, import_adminShareConfig.clockTimerUsesPageItem)(this.clockTimer) ? this.clockTimer.itemId : void 0;
    if (!itemId || this.timerItem) {
      return;
    }
    const found = this.basePanel.findPageItemsById(itemId);
    const item = found.length === 1 ? await found[0].page.getPageItemAt(found[0].index) : void 0;
    let problem = "";
    if (found.length > 1) {
      problem = `the id is used by ${found.length} items of this panel`;
    } else if (!item) {
      problem = "this panel has no such item";
    } else if (item.usesScreensaverTimer) {
      problem = "the item itself uses the timer of the screensaver, that is a circle: remove 'use the timer of the screensaver' from the item or choose another source";
    } else if (!item.isCountdownSource()) {
      problem = "the item shows no countdown (alarm clock or display without STATUS)";
    }
    if (problem || !item) {
      this.log.warn(
        `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}': timer from page item '${itemId}' is ignored: ${problem}.`
      );
      this.clockTimer = void 0;
      await item?.delete();
      return;
    }
    this.timerItem = item;
    await item.useAsClockTimerSource(this.onTimerItemChange);
  }
  onTimerItemChange = () => {
    this.clockTimerListeners.forEach((listener) => listener());
    void this.onStateTriggerSuperDoNotOverride("timer", this);
  };
  /**
   * ends the subscriptions by pattern
   */
  async releaseTimerPatterns() {
    const patterns = this.timerPatterns;
    this.timerPatterns = [];
    for (const pattern of patterns) {
      try {
        await this.controller.statesControler.unsubscribePattern(pattern, this.onTimerPatternState);
      } catch (err) {
        this.log.debug(`Timer: unsubscribe of ${pattern} failed: ${String(err)}`);
      }
    }
  }
  /**
   * takes the value of a slot state; a slot of which both states are deleted is gone
   *
   * @param id state id
   * @param state the state, null when it was deleted
   * @returns true when something changed
   */
  applyTimerPatternState(id, state) {
    const [activePattern, dataPattern] = this.timerPatterns;
    const val = state ? state.val : void 0;
    let changed = false;
    for (const [pattern, field] of [
      [activePattern, "activeVal"],
      [dataPattern, "dataVal"]
    ]) {
      const key = (0, import_screensaver_timer.timerSlotKey)(pattern, id);
      if (key === void 0) {
        continue;
      }
      let source = this.timerSources.get(key);
      if (!source) {
        if (val === void 0) {
          continue;
        }
        source = {
          activeId: activePattern.replace("*", key),
          dataId: dataPattern.replace("*", key),
          activeVal: void 0,
          dataVal: void 0
        };
        this.timerSources.set(key, source);
      }
      if (source[field] !== val) {
        source[field] = val;
        changed = true;
      }
      if (source.activeVal === void 0 && source.dataVal === void 0) {
        this.timerSources.delete(key);
      }
    }
    return changed;
  }
  onTimerPatternState = (id, state) => {
    if (this.applyTimerPatternState(id, state)) {
      this.clockTimerListeners?.forEach((listener) => listener());
      void this.onStateTriggerSuperDoNotOverride(id, this);
    }
  };
  /**
   * the values of the two states of a simple timer; the trigger follows
   *
   * @param dp state id
   * @param state old and new state
   * @param state.old old state
   * @param state.new new state
   */
  async onStateChange(dp, state) {
    const source = this.timerSources?.get("");
    if (source?.activeId === dp) {
      source.activeVal = state.new.val;
    }
    if (source?.dataId === dp) {
      source.dataVal = state.new.val;
    }
    if (source?.activeId === dp || source?.dataId === dp) {
      this.clockTimerListeners?.forEach((listener) => listener());
    }
    return Promise.resolve();
  }
  /**
   * unit and kind of a data state, read once
   *
   * @param id data state
   * @returns what the object says
   */
  async timerCommonOf(id) {
    const known = this.timerCommon.get(id);
    if (known) {
      return known;
    }
    const obj = await this.controller.statesControler.getObjectAsync(id);
    if (!obj || obj.type !== "state") {
      return { countdownState: false };
    }
    const common = { unit: obj.common.unit, countdownState: (0, import_screensaver_timer.isCountdownCommon)(obj.common) };
    this.timerCommon.set(id, common);
    return common;
  }
  /**
   * The next memory of all slots, the current one stays as it is.
   *
   * @param now current time in ms
   * @returns the memory per slot and whether a new timer began
   */
  async evaluateTimerSlots(now) {
    const memory = /* @__PURE__ */ new Map();
    let started = false;
    const view = await this.timerSourceView();
    if (view) {
      const key = "item";
      const step = (0, import_screensaver_timer.stepTimerItem)(this.timerMemory.get(key), view);
      memory.set(key, step.memory);
      return { memory, started: step.started };
    }
    for (const [key, source] of this.timerSources) {
      const common = await this.timerCommonOf(source.dataId);
      const step = (0, import_screensaver_timer.stepTimerSlot)(
        this.timerMemory.get(key),
        {
          on: (0, import_screensaver_timer.isTimerOn)(source.activeVal),
          value: source.dataVal,
          unit: common.unit,
          countdownState: common.countdownState
        },
        now
      );
      memory.set(key, step.memory);
      started = started || step.started;
    }
    return { memory, started };
  }
  /**
   * @returns the countdown of a page item or an Echo device as source, undefined for states as source
   */
  async timerSourceView() {
    if (this.timerItem) {
      return this.timerItem.getCountdownView();
    }
    return this.alexaTimer?.getView();
  }
  /**
   * What a page item of this panel can do with the timer (`useScreensaverTimer`). Only reads: the evaluation of the
   * display - and with it a tapped away timer and the sending of the display - stays with {@link refreshTimer}.
   *
   * @returns undefined when this screensaver has no usable timer
   */
  async getClockTimerAccess() {
    if (!this.clockTimer) {
      return void 0;
    }
    const now = Date.now();
    const { memory } = await this.evaluateTimerSlots(now);
    const selection = (0, import_screensaver_timer.selectTimer)(memory, now);
    const view = await this.timerSourceView();
    if (view) {
      return {
        selection,
        ticking: (0, import_screensaver_timer.nextTimerWakeMs)(memory, selection, false, now) !== void 0,
        canStart: view.status === "off" && view.canStart,
        canStop: view.status !== "off" && view.canStop
      };
    }
    const shown = selection.key === void 0 ? void 0 : this.timerSources.get(selection.key);
    const free = await this.findTimerStartSlot();
    return {
      selection,
      ticking: (0, import_screensaver_timer.nextTimerWakeMs)(memory, selection, false, now) !== void 0,
      canStart: !!free && free.activeCommon.write !== false && free.dataCommon.write !== false,
      canStop: !!shown && (await this.timerStateCommon(shown.activeId))?.write !== false
    };
  }
  /**
   * Starts the timer in the lowest free slot: first the data, so that switching on never sees the old one.
   *
   * @param seconds duration
   * @returns true when it was written
   */
  async startClockTimer(seconds) {
    if (this.timerItem) {
      return this.timerItem.startAsClockTimerSource(seconds);
    }
    if (this.alexaTimer) {
      return this.alexaTimer.getView().status === "off" && this.alexaTimer.start(seconds);
    }
    const slot = await this.findTimerStartSlot();
    if (!slot || seconds <= 0 || slot.activeCommon.write === false || slot.dataCommon.write === false) {
      return false;
    }
    const value = (0, import_screensaver_timer.timerStartValue)(slot.dataCommon, seconds, Date.now());
    return await this.writeTimerState(slot.source.dataId, value) && await this.writeTimerState(slot.source.activeId, (0, import_screensaver_timer.timerActiveValue)(slot.activeCommon, true));
  }
  /**
   * Switches off the slot that is shown.
   *
   * @returns true when it was written
   */
  async stopClockTimer() {
    if (this.timerItem) {
      return this.timerItem.stopAsClockTimerSource();
    }
    if (this.alexaTimer) {
      return this.alexaTimer.stop();
    }
    const access = await this.getClockTimerAccess();
    const shown = access?.selection.key === void 0 ? void 0 : this.timerSources.get(access.selection.key);
    const common = shown && await this.timerStateCommon(shown.activeId);
    if (!shown || !common || common.write === false) {
      return false;
    }
    return this.writeTimerState(shown.activeId, (0, import_screensaver_timer.timerActiveValue)(common, false));
  }
  /**
   * A page item is told about every change of the states of the timer.
   *
   * @param listener called on a change, must not throw
   */
  addClockTimerListener(listener) {
    this.clockTimerListeners.add(listener);
  }
  /**
   * @param listener as given to {@link addClockTimerListener}
   */
  removeClockTimerListener(listener) {
    this.clockTimerListeners?.delete(listener);
  }
  /**
   * @returns the slot a start takes: the lowest one that is off and whose two states exist
   */
  async findTimerStartSlot() {
    for (const key of (0, import_screensaver_timer.orderTimerSlotKeys)(this.timerSources.keys())) {
      const source = this.timerSources.get(key);
      if (!source || (0, import_screensaver_timer.isTimerOn)(source.activeVal)) {
        continue;
      }
      const activeCommon = await this.timerStateCommon(source.activeId);
      const dataCommon = await this.timerStateCommon(source.dataId);
      if (activeCommon && dataCommon) {
        return { source, activeCommon, dataCommon };
      }
    }
    return void 0;
  }
  /**
   * @param id state id
   * @returns common of the state, undefined when it does not exist
   */
  async timerStateCommon(id) {
    const obj = await this.controller.statesControler.getObjectAsync(id);
    return obj?.type === "state" ? obj.common : void 0;
  }
  /**
   * @param id state id
   * @param value value to write, as a command - only states of the adapter are written confirmed
   * @returns false when it failed, that is logged
   */
  async writeTimerState(id, value) {
    try {
      await this.adapter.setForeignStateAsync(id, value, id.startsWith(`${this.adapter.namespace}.`));
      return true;
    } catch (err) {
      this.log.warn(`Timer: cannot write ${id}: ${String(err)}`);
      return false;
    }
  }
  /**
   * Evaluates all slots for now. A new timer, or another slot on the display, brings a tapped away timer back.
   *
   * @returns what the display has to show
   */
  async refreshTimer() {
    if (!this.clockTimer) {
      return import_screensaver_timer.TIMER_OFF;
    }
    const now = Date.now();
    const { memory, started } = await this.evaluateTimerSlots(now);
    this.timerMemory = memory;
    const selection = (0, import_screensaver_timer.selectTimer)(this.timerMemory, now);
    if (started || selection.status === "off" || selection.key !== void 0 && selection.key !== this.timerSelection.key) {
      this.timerTappedAway = false;
    }
    this.timerSelection = selection;
    return selection;
  }
  /**
   * a state of the timer changed: without a timer before and after it there is nothing to send
   */
  async onTimerStatesChanged() {
    const before = this.timerSelection.status;
    const selection = await this.refreshTimer();
    if (before !== "off" || selection.status !== "off") {
      await this.HandleTime();
    }
  }
  clearTimerTick() {
    if (this.timerTick) {
      this.adapter.clearTimeout(this.timerTick);
      this.timerTick = void 0;
    }
  }
  /**
   * Wakes up for the next change of the display that comes without a state change.
   *
   * @param selection what the display shows
   */
  scheduleTimerTick(selection) {
    this.clearTimerTick();
    if (!this.visibility || this.unload || this.adapter.unload) {
      return;
    }
    const wait = (0, import_screensaver_timer.nextTimerWakeMs)(this.timerMemory, selection, this.timerTappedAway, Date.now());
    if (wait !== void 0) {
      this.timerTick = this.adapter.setTimeout(() => {
        this.timerTick = void 0;
        void this.HandleTime();
      }, wait);
    }
  }
  /**
   * The slots of a place (indicator, bottom) with pinned items (admin `pinned`, page item `pinnedSlot`): a pinned
   * item stands on its slot on every window, hidden it leaves the slot empty (no filler takes it). The other items
   * (shown ones, then fillers up to the free slots) fill the remaining slots in their order and skip every pinned slot - with more
   * of them than free slots they page through the free slots (window `step % windows`, windows = ceil(items /
   * free slots)). A numeric `enabled` (overwrite) wins on its slot of every window. A pin outside the slots
   * counts as no pin.
   *
   * @param candidates shown, filler and hidden pinned items of the place, sorted by their order
   * @param max slots of the place on this model
   * @param overwrite payloads of the items with a numeric `enabled`, by slot
   * @param overwriteItems their page items, by slot
   * @param step paging step of the screensaver
   * @returns payloads and page items by slot of the window to send, null without a pin or with an overwrite
   *          outside the slots (the caller works as without pins)
   */
  static placePinnedItems(candidates, max, overwrite, overwriteItems, step = 0) {
    const pins = /* @__PURE__ */ new Map();
    for (const entry of candidates) {
      const slot = entry.pinnedSlot;
      if (slot != null && Number.isInteger(slot) && slot >= 0 && slot < max && !pins.has(slot)) {
        pins.set(slot, entry);
      }
    }
    if (pins.size === 0 || overwrite.length > max) {
      return null;
    }
    const pinnedEntries = new Set(pins.values());
    const rest = candidates.filter((e) => !pinnedEntries.has(e) && !e.hidden);
    const free = max - pins.size;
    let fillersLeft = Math.max(0, free - rest.filter((e) => !e.isFiller).length);
    let sequence = [];
    for (const entry of rest) {
      if (!entry.isFiller) {
        sequence.push(entry);
      } else if (fillersLeft > 0) {
        sequence.push(entry);
        fillersLeft--;
      }
    }
    if (free > 0 && sequence.length > free) {
      const windows = Math.ceil(sequence.length / free);
      const windowIdx = step % windows;
      sequence = sequence.slice(free * windowIdx, free * (windowIdx + 1));
    }
    const payloads = [];
    const items = [];
    let next = 0;
    for (let slot = 0; slot < max; slot++) {
      const pin = pins.get(slot);
      if (pin) {
        const shown = !pin.hidden && !pin.isFiller;
        payloads[slot] = shown ? pin.payload : "";
        items[slot] = shown ? pin.item : void 0;
      } else if (next < sequence.length) {
        payloads[slot] = sequence[next].payload;
        items[slot] = sequence[next].item;
        next++;
      } else {
        payloads[slot] = "";
        items[slot] = void 0;
      }
    }
    Object.assign(payloads, overwrite);
    Object.assign(items, overwriteItems);
    return { payloads, items };
  }
  /**
   * Build the screensaver message for requested places (order-preserving, parallel).
   *
   * - Runs only for screensaver cards.
   * - Keeps configured order by collecting (place, index, payload) and sorting by index per place.
   * - Numeric `enabled` → overwrite by index; boolean `enabled=false` → skip.
   *
   * @param places Places to include in the message.
   */
  async getData(places) {
    const config = this.config;
    if (!config || !globals.isScreenSaverCardType(config.card)) {
      return null;
    }
    const message = {
      options: {
        indicator: [],
        left: [],
        time: [],
        date: [],
        bottom: [],
        mricon: [],
        favorit: [],
        mainIcon: [],
        alternate: [],
        notify: []
      }
    };
    const overwrite = {
      indicator: [],
      left: [],
      time: [],
      date: [],
      bottom: [],
      mricon: [],
      favorit: [],
      mainIcon: [],
      alternate: [],
      notify: []
    };
    if (!this.pageItems) {
      return message;
    }
    const model = "model" in config ? config.model : "eu";
    const layout = this.mode;
    const results = await Promise.all(
      this.pageItems.map(async (pageItem, idx) => {
        const place = pageItem?.config?.modeScr;
        if (!place) {
          return null;
        }
        if (place === "alternate" && this.mode !== "alternate") {
          return null;
        }
        if (!places.includes(place)) {
          return null;
        }
        const max = Definition.ScreenSaverConst[layout][place].maxEntries[model];
        if (max === 0) {
          return null;
        }
        if (place !== "notify") {
          const enabledNum = await tools.getEnabledNumber(pageItem.dataItems?.data?.enabled);
          if (enabledNum != null) {
            if (enabledNum >= 0) {
              const payload2 = await pageItem.getPageItemPayload();
              if (payload2 !== "") {
                return { kind: "overwrite", place, enabledIndex: enabledNum, payload: payload2, item: pageItem };
              }
            }
            return null;
          }
        }
        const pinnedSlot = place === "indicator" || place === "bottom" ? pageItem.config?.pinnedSlot : void 0;
        const enabledBool = await pageItem.isEnabled();
        if (enabledBool === false) {
          if (pageItem.config?.fillIfBelowMin) {
            const payload2 = await pageItem.getPageItemPayload(true);
            return { kind: "filler", place, idx, payload: payload2, item: pageItem, pinnedSlot };
          }
          if (pinnedSlot != null) {
            return { kind: "hidden", place, idx, item: pageItem, pinnedSlot };
          }
          return null;
        }
        const payload = await pageItem.getPageItemPayload();
        return { kind: "append", place, idx, payload, item: pageItem, pinnedSlot };
      })
    );
    const combinedByPlace = {
      indicator: [],
      left: [],
      time: [],
      date: [],
      bottom: [],
      mricon: [],
      favorit: [],
      mainIcon: [],
      alternate: [],
      notify: []
    };
    const indicatorOverwrite = [];
    for (const r of results) {
      if (!r) {
        continue;
      }
      if (r.kind === "overwrite") {
        overwrite[r.place][r.enabledIndex] = r.payload;
        if (r.place === "indicator") {
          indicatorOverwrite[r.enabledIndex] = r.item;
        }
      } else if (r.kind === "hidden") {
        combinedByPlace[r.place].push({
          idx: r.idx,
          payload: "",
          isFiller: false,
          item: r.item,
          pinnedSlot: r.pinnedSlot,
          hidden: true
        });
      } else {
        combinedByPlace[r.place].push({
          idx: r.idx,
          payload: r.payload,
          isFiller: r.kind === "filler",
          item: r.item,
          pinnedSlot: r.pinnedSlot
        });
      }
    }
    let indicatorItems = [];
    for (const key in message.options) {
      const place = key;
      if (!places.includes(place)) {
        continue;
      }
      const maxForFill = Definition.ScreenSaverConst[layout][place].maxEntries[model] ?? Definition.ScreenSaverConst[layout][place].maxEntries.eu;
      const candidates = combinedByPlace[place].sort((a, b) => a.idx - b.idx);
      const combined = candidates.filter((e) => !e.hidden);
      const regularCount = combined.filter((e) => !e.isFiller).length;
      let fillersLeft = Math.max(0, maxForFill - regularCount);
      const slotItems = [];
      for (const entry of combined) {
        if (entry.isFiller) {
          if (fillersLeft > 0) {
            message.options[place].push(entry.payload);
            slotItems.push(entry.item);
            fillersLeft--;
          }
        } else {
          message.options[place].push(entry.payload);
          slotItems.push(entry.item);
        }
      }
      Object.assign(message.options[place], overwrite[place]);
      if (place === "indicator") {
        Object.assign(slotItems, indicatorOverwrite);
        const pinned = Screensaver.placePinnedItems(
          candidates,
          maxForFill,
          overwrite.indicator,
          indicatorOverwrite,
          this.step
        );
        if (pinned) {
          message.options.indicator = pinned.payloads;
          slotItems.length = 0;
          slotItems.push(...pinned.items);
        }
      } else if (place === "bottom") {
        const pinned = Screensaver.placePinnedItems(candidates, maxForFill, overwrite.bottom, [], this.step);
        if (pinned) {
          message.options.bottom = pinned.payloads;
        }
      }
      let max = Definition.ScreenSaverConst[layout][place].maxEntries[model];
      if (max == null) {
        max = Definition.ScreenSaverConst[layout][place].maxEntries.eu;
      }
      if (place === "notify") {
        message.options[place] = message.options[place].filter((n) => n && n !== "~~~~~");
        max = message.options[place].length;
      }
      let items = message.options[place] || [];
      if (items.length > max) {
        const windows = Math.ceil(items.length / max);
        const windowIdx = this.step % windows;
        items = items.slice(max * windowIdx, max * (windowIdx + 1));
        message.options[place] = items;
        if (place === "indicator") {
          indicatorItems = slotItems.slice(max * windowIdx, max * (windowIdx + 1));
        }
      } else if (place === "indicator") {
        indicatorItems = slotItems;
      }
      for (let i = 0; i < max; i++) {
        const msg = message.options[place][i];
        if (!msg) {
          message.options[place][i] = tools.getPayload("", "", "", "", "", "");
        } else {
          const arr = msg.split("~");
          arr[0] = "";
          if (place !== "indicator" && place !== "notify") {
            arr[1] = "";
          }
          if (place !== "notify" && arr.length > 2) {
            if (!this.readsIconFont(place)) {
              arr[2] = tools.stripIconFontSuffix(arr[2]);
            } else {
              arr[2] = tools.dropIconFontWithoutGlyphs(arr[2]);
            }
          }
          message.options[place][i] = tools.getPayloadArrayRemoveTilde(arr);
        }
      }
      if (place === "indicator") {
        const sent = message.options.indicator;
        message.indicatorLongPress = sent.map(
          (payload, i) => !!payload.replace(/~/g, "") && this.supportsIndicatorLongPress(indicatorItems[i])
        );
        const textSlots = indicatorTextSlotCount(model, sent.length);
        message.indicatorText = sent.some(
          (payload, i) => i < textSlots && !!payload.replace(/~/g, "") && this.showsIndicatorText(indicatorItems[i])
        );
      }
    }
    return message;
  }
  /**
   * Send (or clear) a screensaver notification to the panel if the panel is online.
   *
   * @param enabled When true, send heading + text; otherwise clear the notify.
   */
  sendNotify(enabled) {
    if (!this.basePanel.isOnline) {
      return;
    }
    this.customNotification = enabled && (this.headingNotification !== "" || this.textNotification !== "");
    void this.HandleNotification();
  }
  /**
   * @param enabled When true, send heading + text; otherwise clear the notify.
   * @param heading heading of the notification
   * @param text text of the notification
   * @param blink second background (RGB565) of a notification of the admin list, undefined = no blinking
   * @param colors headline/text colors instead of the ones of the theme (queue of the sendTo)
   * @returns true when a message went out
   */
  #sendNotify(enabled, heading = "", text = "", blink, colors) {
    if (!this.basePanel.isOnline) {
      return false;
    }
    const wasActive = this.activeNotification;
    this.activeNotification = enabled && (heading !== "" || text !== "");
    if (!this.activeNotification) {
      this.shownNotifyId = "";
    }
    if (!this.activeNotification && !wasActive) {
      return false;
    }
    const sent = this.sendIfChanged(
      "notify",
      this.notifyPayload(this.activeNotification, heading, text, blink, colors)
    );
    if (sent) {
      this.notifyHidden = false;
    }
    if (!this.activeNotification) {
      this.resendDropped();
    }
    return sent;
  }
  /**
   * Sends a configured notification. A new content of the notification that is already shown goes out at most every
   * {@link Screensaver.notifyContentInterval} ms: at once when the last send is longer ago, otherwise once at the end
   * of the window with the values of then (HandleNotification reads them again). Nothing goes out for it while a
   * touch has cleared it on the HMI ({@link notifyHidden}) - it comes back with the next `pageType~`. Another
   * notification (enabled, priority) and one after a reload are sent at once.
   *
   * @param id id of the page item of the notification
   * @param heading heading of the notification
   * @param text text of the notification
   * @param blink second background (RGB565) of the notification, undefined = no blinking. Like the colors of the
   * theme it is part of the payload: a new color of the shown notification counts as a new content.
   * @param colors headline/text colors instead of the ones of the theme (queue of the sendTo)
   */
  sendConfiguredNotify(id, heading, text, blink, colors) {
    if (this.shownNotifyId === id && this.activeNotification) {
      if (this.notifyHidden || this.lastSent.get("notify") === this.notifyPayload(true, heading, text, blink, colors)) {
        return;
      }
      const wait = this.notifyContentTs + Screensaver.notifyContentInterval - Date.now();
      if (wait > 0) {
        this.scheduleNotifyContent(wait);
        return;
      }
    }
    this.clearNotifyContentTimer();
    if (this.#sendNotify(true, heading, text, blink, colors)) {
      this.notifyContentTs = Date.now();
    }
    this.shownNotifyId = this.activeNotification ? id : "";
  }
  /**
   * Starts the timer for the end of the throttle window of the notification content, unless it runs already.
   *
   * @param wait ms up to the end of the window
   */
  scheduleNotifyContent(wait) {
    if (this.notifyContentTimer || this.unload || this.adapter.unload) {
      return;
    }
    this.notifyContentTimer = this.adapter.setTimeout(() => {
      this.notifyContentTimer = void 0;
      if (this.unload || this.adapter.unload || !this.visibility) {
        return;
      }
      void this.HandleNotification();
    }, wait);
  }
  clearNotifyContentTimer() {
    if (this.notifyContentTimer) {
      this.adapter.clearTimeout(this.notifyContentTimer);
      this.notifyContentTimer = void 0;
    }
  }
  /**
   * @param enabled false: the message that clears the notification
   * @param heading headline
   * @param text text
   * @param blink second background (RGB565) of a notification of the admin list, undefined = no blinking
   * @param custom headline/text colors instead of the ones of the theme (queue of the sendTo)
   */
  notifyPayload(enabled, heading, text, blink, custom) {
    if (!enabled) {
      return tools.getPayload("notify", "", "");
    }
    const colors = {
      head: custom?.head ?? import_Color.Color.fgNotifyHead,
      text: custom?.text ?? import_Color.Color.fgNotifyText,
      background: import_Color.Color.bgNotify,
      blink
    };
    return screensaverNotifyPayload(heading, text, colors, this.sendsNotifyBackground());
  }
  /**
   * true when `notify~` carries the background (field 5): a web panel or a TFT {@link NOTIFY_BACKGROUND_MIN_VERSION}+
   */
  sendsNotifyBackground() {
    return this.basePanel.isVirtual || this.basePanel.meetsVersion(NOTIFY_BACKGROUND_MIN_VERSION);
  }
  /**
   * Sends a message of a filtered type when it differs from the last one of that type.
   *
   * @param kind type of the message
   * @param payload the message
   * @returns true when it was sent
   */
  sendIfChanged(kind, payload) {
    if (this.lastSent.get(kind) === payload) {
      return false;
    }
    this.lastSent.set(kind, payload);
    super.resetLastMessage();
    this.sendToPanel(payload, false);
    return true;
  }
  /**
   * Sends again what the HMI dropped while a notification was shown (`tNotifyHead`/`tNotifyText` not empty): the
   * memory holds these messages as sent. Only useful as soon as the notification is gone from the display.
   */
  resendDropped() {
    const weather = this.lastSent.get("weatherUpdate");
    if (this.weatherDropped && weather !== void 0) {
      this.lastSent.delete("weatherUpdate");
      this.weatherDropped = false;
      this.sendWeather(weather);
    }
    if (this.colorsDropped) {
      this.lastSent.delete("color");
      this.sendColors();
    }
  }
  sendWeather(payload) {
    if (this.sendIfChanged("weatherUpdate", payload)) {
      this.weatherDropped = this.dropsValues();
    }
  }
  /**
   * Any touch makes the HMI clear a notification by itself (`tc0` press, unless the display is off) - and the adapter
   * only hears of `bExit` or of the indicator. The notification stays active here and is not sent again, also not
   * with a new content of the same notification: it comes back with the next `pageType~` (or another notification
   * takes its place). What the HMI dropped behind it can go out now. With a standby
   * brightness of 0 the touch may have hit a dark display and cleared nothing: then what follows still counts as
   * dropped and is repeated with the next touch or the end of the notification. A tap with a counter above 1 always
   * hit an awake display (the first tap of the run woke it), so the HMI cleared the notification then.
   *
   * @param taps taps counted by the HMI since it dimmed last (opt of the event), undefined when not known
   */
  onTouch(taps) {
    if (!this.activeNotification) {
      return;
    }
    this.notifyHidden = taps !== void 0 && taps > 1 || !this.standbyDark();
    this.resendDropped();
  }
  /**
   * A press of the screensaver that is no touch of the background (`buttonPress2`/`buttonPress3` of an indicator,
   * the info icon): the HMI clears a shown notification with every touch, so the press takes it away like the tap of
   * `bExit` does (onScreensaverTouch of the panel): the touch is noted ({@link onTouch}),
   * `cmd.screenSaver.activateNotification` is set to false and the notification is dismissed
   * ({@link deactivateNotify}). Without a notification nothing happens. A press that only woke the dark display
   * ({@link onIndicatorWakeTap}) does not come here; the action of the press runs after this as before.
   *
   * @param opt opt of the event, the taps counted by the HMI
   */
  async onNotifyPress(opt) {
    if (!this.activeNotification) {
      return;
    }
    this.onTouch(Screensaver.tapCount(opt));
    await this.library.writedp(
      `panels.${this.basePanel.name}.cmd.screenSaver.activateNotification`,
      false,
      Definition.genericStateObjects.panel.panels.cmd.screenSaver.activateNotification
    );
    await this.deactivateNotify();
  }
  /**
   * @returns true when the active standby brightness (day or night) is 0: the display is dark in standby
   */
  standbyDark() {
    const dim = this.basePanel.dim;
    return (dim.dayMode ? dim.standby : dim.nightStandby) <= 0;
  }
  /**
   * @param opt opt of the event, the taps counted by the HMI
   * @returns the number of taps, undefined when the event has none
   */
  static tapCount(opt) {
    const taps = parseInt(opt, 10);
    return isNaN(taps) ? void 0 : taps;
  }
  /**
   * Decides what a touch of the screensaver background (`bExit,<taps>`, also a tile that is no key) does when the
   * standby brightness is 0. The HMI (`tc0` press) clears a shown notification by itself only when `dim!=0`, wakes
   * the display and counts `vaTap` up to the next dimming. So on a dark display the first tap shows the notification
   * that stood there unseen - it must not dismiss it at once.
   *
   * State: {@link wakeTapRun} is decided with every tap of opt 1 (the start of a run of the counter): standby
   * brightness of the current mode is 0 and a notification stands on the HMI (active, not cleared by an earlier
   * touch - configured or manual). Within such a run:
   * - opt 1: `wake` - nothing is dismissed, no state is written, no navigation.
   * - opt 2: `dismiss` - the tap on the notification of today, but never a navigation, also with double click.
   * - opt 3 and more: `leave` - to the main page like a tap without notification, also with double click.
   *
   * The run is kept for its taps even when the notification is gone after opt 2 (dismissed, or cleared by the HMI
   * when it cannot be dismissed). A tap without a number, a new run with opt 1 under other conditions and every
   * `pageType~` (the HMI sets `vaTap` back with a reload) end it. Outside a run the result is `normal`.
   * For `dismiss` and `leave` the touch is noted here ({@link onTouch}) - {@link onTimerTap} is not used for them.
   *
   * On a knob opt 1 always is `wake` with standby brightness 0, also without a notification.
   *
   * @param opt opt of the event, the taps counted by the HMI
   * @returns what the tap does
   */
  onExitTap(opt) {
    const taps = Screensaver.tapCount(opt);
    if (taps === void 0) {
      this.wakeTapRun = false;
      return "normal";
    }
    if (taps <= 1) {
      this.wakeTapRun = this.standbyDark() && this.activeNotification && !this.notifyHidden;
      return this.wakeTapRun || this.isKnob && this.standbyDark() ? "wake" : "normal";
    }
    if (!this.wakeTapRun) {
      return "normal";
    }
    this.onTouch(taps);
    return taps === 2 ? "dismiss" : "leave";
  }
  /**
   * A press of an indicator tile (TFT 6.0.8+, `<page>?<n>,button,<taps>`, tap or long press) on a dark display
   * (standby brightness 0): the first touch of a run of the tap counter (opt 1) only wakes the display - no
   * `buttons.indicator(Long)-N`, no command, no popup, no long press. Independent of a notification; `dismiss` and
   * `leave` of {@link onExitTap} do not apply to indicators. Like a `bExit` with opt 1 the touch decides
   * {@link wakeTapRun}: a notification that stood on the dark display is shown now and the next background tap
   * (opt 2) takes it away. A press without a tap count (TFT before 6.0.8) is never a wake tap.
   *
   * On a knob the double click option decides with a standby brightness of 1 and more: with it the first press only
   * wakes as well, without it the press acts.
   *
   * @param opt opt of the event, the taps counted by the HMI
   * @returns true when the press only woke the display and is done
   */
  onIndicatorWakeTap(opt) {
    const taps = Screensaver.tapCount(opt);
    if (taps === void 0 || taps > 1) {
      return false;
    }
    this.onExitTap(opt);
    return this.standbyDark() || this.isKnob && this.basePanel.screenSaverDoubleClick;
  }
  /**
   * The knob counts its presses anew without a press of opt 1: it was dimmed, or turned on the screensaver (that
   * wakes the display and counts as the first press, so the next one comes with opt 2). An old {@link wakeTapRun}
   * must not take that press for its own.
   */
  endWakeTapRun() {
    this.wakeTapRun = false;
  }
  /**
   * @returns true while the HMI drops `weatherUpdate` and `color~`
   */
  dropsValues() {
    return this.activeNotification && !this.notifyHidden;
  }
  /**
   * The memory of the filtered messages goes with the one of the base class.
   */
  resetLastMessage() {
    super.resetLastMessage();
    this.lastSent.clear();
  }
  /**
   * A wanted `pageType~` must reach the panel, also when it is the last message: nothing else was sent since then.
   *
   * @param force see {@link Page.sendType}
   */
  sendType(force) {
    if (force || this.basePanel.lastCard !== this.card) {
      super.resetLastMessage();
    }
    super.sendType(force);
  }
  /**
   * The screensaver takes its first colors along with the pageType: `pageType~<card>~~<bg>?<time>?<ampm>?<date>`
   * (the values of the fields 1-4 of `color~`). TFT 6.1.0+ sets them while loading the page, before it is drawn the
   * first time - without them `color~` draws the whole page again. Older TFTs only read field 1 and keep field 3 in
   * a variable the screensavers do not use. `color~` still follows for all other colors.
   *
   * @returns the pageType message with the colors
   */
  getPageTypePayload() {
    const payload = super.getPageTypePayload();
    if (!globals.isScreenSaverCardType(this.card)) {
      return payload;
    }
    return `${payload}~~${this.pageTypeColors()}`;
  }
  /**
   * @returns background, time, AM/PM and date color as RGB565, separated by `?`
   */
  pageTypeColors() {
    return [import_Color.Color.background, this.timeColor(), import_Color.Color.fgTimeAmPm, import_Color.Color.fgDate].map((color) => import_Color.Color.rgb_dec565(color)).join("?");
  }
  /**
   * Every `pageType~` loads the page again on the HMI: empty values, default colors and no notification
   * (`vscope` 0, `txt` empty in tNotifyHead and tNotifyText, `load` hides both), whoever asked for it.
   * Everything follows with the next update(), each way that sends a pageType runs one.
   *
   * @param payload the message
   * @param ackForType see {@link BaseTriggeredPage.sendToPanelClass}
   * @param force see {@link BaseTriggeredPage.sendToPanelClass}
   * @param opt see {@link BaseTriggeredPage.sendToPanelClass}
   */
  sendToPanelClass(payload, ackForType, force, opt) {
    if (this.indicatorPopup && this.sleep && !payload.startsWith("entityUpdateDetail") && !payload.startsWith("pageType~popup")) {
      return;
    }
    if (payload.startsWith("pageType~")) {
      this.lastSent.clear();
      this.activeNotification = false;
      this.colorsDropped = false;
      this.weatherDropped = false;
      this.lastTimerPayload = "";
      this.notifyHidden = false;
      this.shownNotifyId = "";
      this.wakeTapRun = false;
      this.lastUpdateTs = 0;
      this.timeAfterRender = true;
    }
    super.sendToPanelClass(payload, ackForType, force, opt);
  }
  /** Current info icon (readonly property wrapper). */
  get infoIcon() {
    return this._infoIcon;
  }
  /**
   * Update the info icon and trigger time handling refresh.
   */
  set infoIcon(infoIcon) {
    this._infoIcon = infoIcon;
    void this.HandleTime();
  }
  /**
   * Update the screensaver view with data for selected places.
   * - Prepends an empty payload to 'alternate' if it contains entries
   * - Sends a 'weatherUpdate' payload with concatenated place arrays and the colors, only when they changed: the same
   *   content sends nothing and starts no pause
   * - Waits {@link Screensaver.collectDelay} ms first, only the newest run goes on; then the trigger throttle starts
   *   again and the waiting triggers of the places sent here are dropped.
   * - At most one burst every 1 s: a change arriving earlier waits for one deferred update, which reads the values
   *   again. Time/date updates are not affected, a press on an item ends the pause.
   * - Status icons and notifications come along with every update that is not deferred, only when they changed.
   * - After a `pageType~` the order is `color~` (draws the empty page with its background), `weatherUpdate~`,
   *   `time~` and then everything else.
   */
  async update() {
    if (!this.visibility) {
      return;
    }
    const run = ++this.updateRun;
    if (!await this.waitForCollect() || run !== this.updateRun) {
      return;
    }
    this.restartTriggerThrottle((from) => Screensaver.updatePlaces.has(this.placeOf(from) ?? ""));
    this.updateCount++;
    await super.update();
    const analog = this.knobAnalog;
    const places = analog ? ["favorit"] : ["left", "bottom", "indicator", "alternate", "favorit"];
    if (this.isKnob) {
      places.push("mainIcon");
    }
    const message = await this.getData(places);
    if (message && analog) {
      message.knob = {
        zenith: message.options.mainIcon[0] ? await this.readKnobZenith() : void 0,
        dateWindow: (0, import_knob.knobDateWindow)(/* @__PURE__ */ new Date(), this.library.getLocalLanguage())
      };
    }
    if (run !== this.updateRun || !this.visibility) {
      return;
    }
    if (message === null) {
      await this.sendTimeAfterRender();
      return;
    }
    const msg = this.weatherPayload(message);
    this.knobZenith = message.knob?.zenith;
    if (this.knobZenith?.value !== this.knobZenithWritten) {
      this.knobZenithWritten = void 0;
    }
    if (this.lastSent.get("weatherUpdate") !== msg || this.lastSent.get("color") !== this.colorPayload()) {
      const now = Date.now();
      const wait = this.lastUpdateTs + Screensaver.minUpdateInterval - now;
      if (wait > 0) {
        if (!this.updateThrottle && !this.unload && !this.adapter.unload) {
          this.updateThrottle = this.adapter.setTimeout(() => {
            this.updateThrottle = void 0;
            void this.update();
          }, wait);
        }
        await this.sendTimeAfterRender();
        return;
      }
      this.lastUpdateTs = now;
      this.sendColors();
      this.sendWeather(msg);
    }
    await this.sendTimeAfterRender();
    await this.sendStatusIcons();
    await this.HandleNotification();
  }
  /**
   * Called every hour: when update() did not read the values since the last call, it runs now - values of read
   * functions without a trigger are read again. update() also sends the status icons. Then the counter starts again at 0.
   */
  async hourlyRefresh() {
    if (this.updateCount === 0) {
      await this.update();
    }
    this.updateCount = 0;
  }
  /**
   * Waits {@link Screensaver.collectDelay} ms.
   *
   * @returns false when the page or the adapter unloads or the page is no longer visible
   */
  async waitForCollect() {
    if (this.unload || this.adapter.unload) {
      return false;
    }
    await new Promise((resolve) => {
      const wait = {
        timer: void 0,
        resolve: () => {
          this.collectWaits.delete(wait);
          resolve();
        }
      };
      this.collectWaits.add(wait);
      wait.timer = this.adapter.setTimeout(wait.resolve, Screensaver.collectDelay);
    });
    return !this.unload && !this.adapter.unload && this.visibility;
  }
  /**
   * The place (modeScr) of the item that sent a trigger.
   *
   * @param from the source of the trigger
   * @returns the place, undefined for anything but an item of this page (e.g. the time/timer of the page itself)
   */
  placeOf(from) {
    if (!(from instanceof import_pageItem.PageItem) || !this.pageItems) {
      return void 0;
    }
    const index = parseInt(from.id.split("?")[1]);
    return this.pageItems[index]?.config?.modeScr;
  }
  /**
   * Sends `time~` once after a `pageType~`, see {@link timeAfterRender}.
   */
  async sendTimeAfterRender() {
    if (!this.timeAfterRender) {
      return;
    }
    this.timeAfterRender = false;
    await this.HandleTime();
  }
  async createPageItems(pageItemsConfig) {
    return await super.createPageItems(pageItemsConfig);
  }
  sendColors() {
    const colorPayload = this.colorPayload();
    this.colorTimerStatus = this.timerSelection?.status ?? "off";
    this.colorTimerShown = this.isTimerShown();
    this.colorTimeAdd = import_Color.Color.rgb_dec565(this.timeAddColor());
    if (this.sendIfChanged("color", colorPayload)) {
      this.colorsDropped = this.dropsValues();
    }
  }
  colorPayload() {
    return `color~${import_Color.Color.rgb_dec565(import_Color.Color.background)}~${import_Color.Color.rgb_dec565(this.timeColor())}~${import_Color.Color.rgb_dec565(import_Color.Color.fgTimeAmPm)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgDate)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgMain)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgForecast)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgBar)}~${import_Color.Color.rgb_dec565(import_Color.Color.fgMainAlt)}~${import_Color.Color.rgb_dec565(this.timeAddColor())}`;
  }
  /**
   * @returns color of the info icon: the timer overrides it as long as it is active, the icon of the user has
   * the color of `cmd.screenSaver.infoColor`
   */
  timeAddColor() {
    switch (this.timerSelection?.status) {
      case "running":
      case "paused":
        return import_Color.Color.Orange;
      case "expired":
        return import_Color.Color.Red;
      default:
        return this.shownInfoIcon?.user && this._infoColor || import_Color.Color.fgTimeAdd;
    }
  }
  /**
   * @returns color of the time: the one of the timer while it is on the display - after a tap to the clock only the
   * icon keeps it
   */
  timeColor() {
    return this.isTimerShown() ? this.timeAddColor() : import_Color.Color.fgTime;
  }
  /**
   * @returns true while the display shows the timer instead of the clock
   */
  isTimerShown() {
    const status = this.timerSelection?.status ?? "off";
    return status !== "off" && !this.timerTappedAway;
  }
  async onVisibilityChange(v) {
    this.closeIndicatorPopup();
    this.knobUserImage?.setActive(v);
    this.step = 0;
    if (v) {
      this.lastUpdateTs = 0;
      this.resetLastMessage();
      this.timerTappedAway = false;
      this.lastTimerTap = 0;
      this.lastTimerPayload = "";
      this.timeAfterRender = true;
      this.sendType();
      await this.restartRotationLoop();
      await this.sendTimeAfterRender();
    } else {
      if (this.timeoutRotation) {
        this.adapter.clearTimeout(this.timeoutRotation);
      }
      this.clearTimerTick();
    }
  }
  async restartRotationLoop() {
    if (this.timeoutRotation) {
      this.adapter.clearTimeout(this.timeoutRotation);
    }
    await this.rotationLoop();
  }
  rotationLoop = async () => {
    if (!this.visibility) {
      return;
    }
    await this.update();
    if (this.rotationTime === 0) {
      this.step = 0;
      return;
    }
    this.step = this.step > 1e4 ? 0 : this.step + 1;
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.timeoutRotation = this.adapter.setTimeout(
      this.rotationLoop,
      this.rotationTime < 3e3 ? 3e3 : this.rotationTime
    );
  };
  /**
   * ..
   *
   * @param _dp - the dp that triggered the state
   * @param from - the class that triggered the state
   */
  onStateTrigger = async (_dp, from) => {
    const config = this.config;
    if (!config || !globals.isScreenSaverCardType(config.card)) {
      return;
    }
    if (from === this) {
      await this.onTimerStatesChanged();
      return;
    }
    const place = this.placeOf(from);
    if (place !== void 0) {
      switch (place) {
        case "bottom":
        case "indicator": {
          if (!this.knobAnalog) {
            await this.update();
          }
          break;
        }
        case "left":
        case "alternate":
        case "favorit": {
          await this.update();
          break;
        }
        case "mricon": {
          await this.HandleScreensaverStatusIcons();
          break;
        }
        case "time": {
          await this.HandleTime();
          break;
        }
        case "date": {
          await this.HandleDate();
          if (this.knobAnalog) {
            await this.update();
          }
          break;
        }
        case "notify": {
          await this.HandleNotification();
          break;
        }
        case "mainIcon": {
          if (this.isKnob) {
            await this.update();
          }
          break;
        }
      }
    }
  };
  async HandleTime() {
    if (this.basePanel.isOnline === false) {
      return;
    }
    const timer = await this.refreshTimer();
    const timerActive = timer.status !== "off";
    if (timerActive && !this.visibility) {
      return;
    }
    const showTimer = timerActive && !this.timerTappedAway && !this.knobAnalog;
    let text = timer.text;
    if (!showTimer) {
      const message = await this.getData(["time"]);
      if (message === null || !message.options.time[0]) {
        this.log.debug("HandleTime: no message, no time or panel is offline");
        return;
      }
      text = message.options.time[0].split("~")[5];
    }
    let infoIcon = this.infoIcon ? { name: this.infoIcon, user: true } : void 0;
    if (timerActive) {
      const iconName = timer.status === "expired" ? "timer-alert" : timer.status === "paused" ? "timer-pause" : "timer-sand";
      infoIcon = { name: iconName, user: false };
    } else if (infoIcon || this.basePanel.isVirtual) {
    } else if (this.basePanel.info.nspanel.displayVersion === "0.0.0") {
      if (!this.adapter.config.hideDeveloperSymbols) {
        infoIcon = { name: "cog-refresh-outline", user: false };
      }
    } else if (tools.isVersionOlder(this.basePanel.info.nspanel.displayVersion, this.basePanel.info.nspanel.onlineVersion)) {
      infoIcon = { name: "wrench-clock", user: false };
    }
    const icon = infoIcon ? `~${import_icon_mapping.Icons.GetIcon(infoIcon.name)}` : "";
    this.shownInfoIcon = icon ? infoIcon : void 0;
    const colorsChanged = this.visibility && (!!this.clockTimer && (this.colorTimerStatus !== timer.status || this.colorTimerShown !== showTimer) || // e.g. the color of the icon of the user (-1: the page sends color~ when it is drawn)
    this.colorTimeAdd !== -1 && this.colorTimeAdd !== import_Color.Color.rgb_dec565(this.timeAddColor()));
    const payload = `time~${text}${icon}`;
    this.scheduleTimerTick(timer);
    if (colorsChanged && !showTimer) {
      this.sendColors();
    }
    if (!showTimer || payload !== this.lastTimerPayload) {
      this.lastTimerPayload = showTimer ? payload : "";
      this.sendToPanel(payload, false);
    }
    if (colorsChanged && showTimer) {
      this.sendColors();
    }
  }
  async HandleDate() {
    if (this.basePanel.isOnline === false) {
      return;
    }
    const message = await this.getData(["date"]);
    if (message === null || !message.options.date[0]) {
      this.log.debug("HandleDate: no message, no date or panel is offline");
      return;
    }
    this.sendToPanel(`date~${message.options.date[0].split("~")[5]}`, false);
  }
  async HandleScreensaverStatusIcons() {
    if (!this.visibility) {
      return;
    }
    const run = ++this.statusIconsRun;
    if (!await this.waitForCollect() || run !== this.statusIconsRun) {
      return;
    }
    this.restartTriggerThrottle((from) => this.placeOf(from) === "mricon");
    await this.sendStatusIcons();
  }
  /**
   * Reads the status icons and sends `statusUpdate~` when it changed - without a pause, see
   * {@link HandleScreensaverStatusIcons}.
   */
  async sendStatusIcons() {
    if (!this.visibility) {
      return;
    }
    const message = await this.getData(["mricon"]);
    if (message === null) {
      return;
    }
    const mrIcon1 = (message.options.mricon[0] ?? "").split("~");
    const mrIcon2 = (message.options.mricon[1] ?? "").split("~");
    const msgArray = [
      "statusUpdate",
      mrIcon1[2] ?? "",
      mrIcon1[3] ?? "",
      mrIcon2[2] ?? "",
      mrIcon2[3] ?? "",
      this.basePanel.info.nspanel.bigIconLeft ? "1" : "",
      this.basePanel.info.nspanel.bigIconRight ? "1" : ""
    ];
    if (this._clockBlink && this.sendsClockBlink()) {
      msgArray.push("1");
    }
    const msg = tools.getPayloadArrayRemoveTilde(msgArray);
    this.sendIfChanged("statusUpdate", msg);
  }
  /**
   * true when the panel reads the blink flag of the clock (field 7 of `statusUpdate`): a web panel or a TFT
   * {@link SCREENSAVER_CLOCK_BLINK_MIN_VERSION}+ - older TFTs get the message as before.
   */
  sendsClockBlink() {
    return this.basePanel.isVirtual || this.basePanel.meetsVersion(import_screensaver_info_icon.SCREENSAVER_CLOCK_BLINK_MIN_VERSION);
  }
  /** the clock blinks red/white until it is set to false (`cmd.screenSaver.clockBlink`) */
  get clockBlink() {
    return this._clockBlink;
  }
  /**
   * Starts or ends the blinking of the clock: the next `statusUpdate~` carries the flag, also after every
   * `pageType~` of the screensaver (it clears the memory of the sent messages).
   */
  set clockBlink(blink) {
    if (this._clockBlink === blink) {
      return;
    }
    this._clockBlink = blink;
    void this.sendStatusIcons();
  }
  /** font of the text of the user icon in the popup of the info icon */
  get infoTextFont() {
    return this._infoTextFont;
  }
  /**
   * Sets the font of the text of the user icon from `cmd.screenSaver.infoTextFont`.
   *
   * @param value value of the state: 0..5, anything else gives {@link SCREENSAVER_INFO_FONT_DEFAULT}
   * @returns the font used
   */
  setInfoTextFont(value) {
    this._infoTextFont = (0, import_screensaver_info_icon.screensaverInfoFont)(value);
    return this._infoTextFont;
  }
  /**
   * Sets the color of the icon of the user from `cmd.screenSaver.infoColor`: a visible screensaver gets a new
   * `color~` when the color of the shown icon changes.
   *
   * @param value value of the state: `#rrggbb` or an RGB object, anything else gives `Color.fgTimeAdd`
   * @returns the color used as `#rrggbb`, empty for the default color
   */
  setInfoColor(value) {
    this._infoColor = (0, import_screensaver_info_icon.screensaverInfoColor)(value);
    void this.HandleTime();
    return this._infoColor ? import_Color.Color.ConvertRGBtoHex(this._infoColor.r, this._infoColor.g, this._infoColor.b) : "";
  }
  /**
   * A tap on the info icon next to the clock (TFT 6.2.0+ and web panels, `buttonPress2,bInfo,button,<taps>`):
   * - standby brightness 0: the first touch only wakes the display ({@link onIndicatorWakeTap}), nothing else.
   * - an icon of the adapter (timer, development firmware, firmware update): a popup with the small icon and a
   *   translated explanation.
   * - the icon of the user (`cmd.screenSaver.infoIcon`): `buttons.infoIcon` is always written, the popup with the
   *   icon and {@link infoText} opens only when the text is not empty.
   * The popup closes like any notification (cross or timeout) and brings the screensaver back.
   *
   * @param event the event of the panel
   */
  async onInfoIconTap(event) {
    if (this.unload || this.adapter.unload) {
      return;
    }
    if (this.onIndicatorWakeTap(event.opt)) {
      return;
    }
    await this.onNotifyPress(event.opt);
    const icon = this.shownInfoIcon;
    if (!icon) {
      this.log.debug("Tap on the info icon of the screensaver, but no icon is shown");
      return;
    }
    let text = "";
    let font = import_screensaver_info_icon.SCREENSAVER_INFO_FONT_DEFAULT;
    if (icon.user) {
      await this.library.writedp(
        `panels.${this.basePanel.name}.buttons.infoIcon`,
        true,
        Definition.genericStateObjects.panel.panels.buttons.infoIcon
      );
      text = this.infoText;
      font = this._infoTextFont;
    } else {
      const key = import_screensaver_info_icon.SCREENSAVER_INFO_ICON_TEXTS[icon.name];
      text = key ? this.library.getTranslation(key) : "";
    }
    if (!text) {
      return;
    }
    await this.basePanel.statesControler.setInternalState(
      `${this.basePanel.name}/cmd/popupNotificationCustom`,
      JSON.stringify(
        (0, import_screensaver_info_icon.screensaverInfoNotification)({
          icon: icon.name,
          // the color the icon has on the screensaver (color~ field tTimeAdd)
          iconColor: this.timeAddColor(),
          text,
          font,
          model: this.basePanel.info.nspanel.model
        })
      ),
      false
    );
  }
  async HandleNotification() {
    if (this.basePanel.isOnline === false) {
      return;
    }
    const message = await this.getData(["notify"]);
    if (message === null) {
      return;
    }
    const adminList = message.options.notify.map((n) => n.split("~")).filter((n) => n[4] !== "" || n[5] !== "").map((n) => {
      const s = n[5].split("<sp!it>");
      const { heading, text } = (0, import_adminShareConfig.screensaverNotifyLines)({ icon: n[2], headline: s[0], text: n[4] });
      const prio = !isNaN(parseInt(s[1], 10)) ? parseInt(s[1], 10) : 99;
      const buzzer = s[2];
      const blinkValue = parseInt(s[3] ?? "", 10);
      const blink = Number.isInteger(blinkValue) && blinkValue >= 0 ? blinkValue : void 0;
      const id = n[1];
      return { heading, text, prio, id, buzzer, blink };
    }).sort((a, b) => a.prio === b.prio ? 0 : a.prio > b.prio ? 1 : -1);
    const notifyList = (0, import_screensaver_notify_queue.mergeScreensaverNotify)(
      this.notifyQueue.map(import_screensaver_notify_queue.screensaverNotifyQueueCandidate).filter((n) => n.heading !== "" || n.text !== ""),
      adminList
    );
    if (this.customNotification === true) {
      this.clearNotifyContentTimer();
      this.shownNotifyId = "";
      this.#sendNotify(this.customNotification, this.headingNotification, this.textNotification);
    } else if (notifyList.length > 0) {
      const heading = notifyList[0].heading;
      const text = notifyList[0].text;
      if (heading !== "" || text !== "") {
        if (this.activeNotifyId != notifyList[0].id && this.lastSent.get("notify") !== this.notifyPayload(true, heading, text, notifyList[0].blink, notifyList[0].colors) && notifyList[0].buzzer && this.basePanel.dim.dayMode && this.basePanel.isBuzzerAllowed) {
          this.basePanel.sendToTasmota(`${this.basePanel.topic}/cmnd/Buzzer`, notifyList[0].buzzer.trim());
        }
        this.activeNotifyId = notifyList[0].id;
        this.sendConfiguredNotify(notifyList[0].id, heading, text, notifyList[0].blink, notifyList[0].colors);
      }
    } else {
      this.activeNotifyId = "";
      this.clearNotifyContentTimer();
      this.#sendNotify(false);
    }
  }
  /**
   * A notification of the sendTo `screensaverNotify` with an id: into the queue (or out of it), then the
   * notification to show is chosen again.
   *
   * @param details the details of the sendTo
   */
  async setQueuedNotify(details) {
    this.notifyQueue = (0, import_screensaver_notify_queue.applyScreensaverNotify)(this.notifyQueue, details, ++this.notifyQueueSeq);
    await this.HandleNotification();
  }
  /**
   * A tap acknowledged an entry of the queue: it leaves the queue of this panel and of a web clone with the same
   * name, with `global` of all panels.
   *
   * @param entry the acknowledged entry
   */
  async removeQueuedNotify(entry) {
    this.notifyQueue = this.notifyQueue.filter((e) => e.id !== entry.id);
    const names = /* @__PURE__ */ new Set([this.basePanel.name]);
    if (entry.global) {
      for (const panel of this.basePanel.controller.panels) {
        if (!panel.unload) {
          names.add(panel.name);
        }
      }
    }
    for (const name of names) {
      await this.basePanel.statesControler.setInternalState(
        `${name}/cmd/screensaverNotificationCustom`,
        JSON.stringify({ id: entry.id, priority: -1 }),
        false
      );
    }
  }
  async setGlobalNotificationDismiss(id) {
    if (!id) {
      return;
    }
    for (const item of this.pageItems || []) {
      if (item && item.config?.role === "isDismissiblePerEvent") {
        const gId = item.getGlobalDismissibleID();
        if (gId === id && await item.isEnabled()) {
          item.setDismissiblePerEvent();
        }
      }
    }
    await this.HandleNotification();
  }
  /**
   * Reports the id of a dismissed notification to `panels.<name>.screensaverNotify.id` and to the global
   * `screensaverNotify.id`. Written with every dismiss - also when the same id comes again - so scripts see an update.
   *
   * @param id global id of the dismissed notification
   */
  async reportNotifyDismiss(id) {
    const definition = Definition.genericStateObjects.panel.panels.screensaverNotify;
    await this.library.writedp(`panels.${this.basePanel.name}.screensaverNotify.id`, id, definition.id, true, true);
    await this.library.writedp(`screensaverNotify.id`, id, definition.id, true, true);
  }
  /**
   * A tap on the shown notification dismisses it when it can be dismissed.
   *
   * @returns true when the tap did something - it dismissed the notification or nothing is left to show.
   *          A notification that cannot be dismissed stays and the tap goes on to the navigation.
   */
  async deactivateNotify() {
    if (this.activeNotifyId) {
      let dismissed = false;
      const queueId = (0, import_screensaver_notify_queue.screensaverNotifyQueueId)(this.activeNotifyId);
      const id = queueId === void 0 ? this.activeNotifyId.split("?")[1] : void 0;
      if (queueId !== void 0) {
        const entry = this.notifyQueue.find((e) => e.id === queueId);
        if (entry?.acknowledge) {
          dismissed = true;
          await this.removeQueuedNotify(entry);
        }
      } else if (id && !isNaN(parseInt(id, 10))) {
        const item = this.pageItems?.[parseInt(id, 10)];
        if (item && item.config?.role === "isDismissiblePerEvent") {
          item.setDismissiblePerEvent();
          dismissed = true;
          const globalId = item.getGlobalDismissibleID();
          if (globalId) {
            await this.controller.setGlobalNotificationDismiss(globalId);
            await this.reportNotifyDismiss(globalId);
          }
        }
      }
      this.activeNotifyId = "";
      await this.HandleNotification();
      return dismissed || this.activeNotifyId === "";
    }
    return false;
  }
  /**
   * The first tap on a shown timer switches to the clock: no gesture, no notification, no page change. Taps of the
   * same double click that follow are swallowed, see {@link Screensaver.timerTapWindow}. Not on a knob: there the press
   * on the main icon is the way out of the screensaver, a timer must not use it up.
   *
   * @param action action of the event
   * @param opt taps counted by the HMI
   * @returns true when the tap is done
   */
  async onTimerTap(action, opt) {
    this.onTouch(Screensaver.tapCount(opt));
    if (action !== "bExit" || !this.clockTimer || this.isKnob) {
      return false;
    }
    const now = Date.now();
    const timer = await this.refreshTimer();
    if (timer.status !== "off" && !this.timerTappedAway) {
      this.timerTappedAway = true;
      this.lastTimerTap = now;
      await this.HandleTime();
      this.lastSent.delete("notify");
      this.shownNotifyId = "";
      await this.HandleNotification();
      return true;
    }
    if (this.basePanel.screenSaverDoubleClick && now - this.lastTimerTap < Screensaver.timerTapWindow && parseInt(opt) > 1) {
      this.lastTimerTap = now;
      return true;
    }
    return false;
  }
  async onScreensaverTap() {
    const result = await this.deactivateNotify();
    if (result) {
      return true;
    }
    return false;
  }
  /**
   * A tap on a screensaver item (`event,buttonPress2,<page>?<n>,button`) is handled by
   * {@link onButtonEvent} alone: it writes `buttons.indicator-N` and runs the command of the item
   * once. The base implementation would run the command here already - with the option
   * "indicators act as buttons" off that navigates to the main page before the panel reaches
   * `onButtonEvent` of this page (the indicator state was never written), with the option on the
   * command ran twice (a switch was flipped back at once). Everything else (popups) stays as is.
   *
   * @param id item id
   * @param popup popup type
   * @param action button action
   * @param value value of the action
   * @param event the incoming event
   */
  async onPopupRequest(id, popup, action, value, event = null) {
    if (action === "button") {
      return;
    }
    const item = this.pageItems?.[Number(id)];
    if ((popup === "popupShutter" || popup === "popupShutter2") && item?.dataItems?.role === "blind" && !this.isLongPressPopupItem(item)) {
      return;
    }
    await super.onPopupRequest(id, popup, action, value, event);
  }
  async onButtonEvent(event) {
    if (this.isLongPressPopupItem(this.pageItems?.[Number(event.id)])) {
      return;
    }
    if (event.page !== void 0 && event.id && this.pageItems && this.pageItems[event.id]) {
      if (this.blockButtons || this.unload || this.adapter.unload) {
        return;
      }
      if (!this.isKnob) {
        this.blockButtons = this.adapter.setTimeout(() => {
          this.blockButtons = void 0;
        }, 500);
      }
      await this.onNotifyPress(event.opt);
      this.lastUpdateTs = 0;
      await this.releaseTriggerThrottle();
      await this.writeIndicatorButton(this.pageItems[event.id]);
      await this.pageItems[event.id].onCommand(event.action, event.opt);
    }
  }
  /**
   * Writes `buttons.indicator-N` (tap) or `buttons.indicatorLong-N` (long press) for an indicator item (nothing for
   * other items)
   *
   * @param item the pressed item
   * @param state `indicator` for a tap, `indicatorLong` for a long press
   */
  async writeIndicatorButton(item, state = "indicator") {
    if (!item || !this.pageItems) {
      return;
    }
    const indicators = this.pageItems.filter((x) => x && x.config && x.config.modeScr === "indicator");
    for (let a = 0; a < indicators.length; a++) {
      if (indicators[a] === item) {
        await this.library.writedp(
          `panels.${this.basePanel.name}.buttons.${state}-${a + 1}`,
          true,
          Definition.genericStateObjects.panel.panels.buttons[state]
        );
      }
    }
  }
  /**
   * true for an event of an item of this screensaver (`<page>?<n>,button`)
   *
   * @param event the event of the panel
   */
  isIndicatorEvent(event) {
    return event.page !== void 0 && !!event.id && !!this.pageItems?.[Number(event.id)];
  }
  /**
   * true when a tap on the indicator does something itself: an action configured at the item - button, switch,
   * cycle values, page or popup. `confirm` only guards such an action, alone it is none; a state that is merely
   * writable is no action either (a blind never moves). On a knob only the indicators can be keys, whatever a script
   * gives the main icon, the favorit or another item: a press there leaves the screensaver.
   *
   * @param item the indicator item
   */
  isIndicatorKey(item) {
    if (this.isKnob && item?.config?.modeScr !== "indicator") {
      return false;
    }
    const entry = item?.dataItems;
    if (!entry || entry.type !== "button" && entry.type !== "switch") {
      return false;
    }
    const data = entry.data;
    return !!(data.setNavi || data.setValue1?.writeable || data.setValue2?.writeable || entry.type === "button" && data.setValue3?.writeable && data.valueList || data.popup);
  }
  /**
   * A short tap on a tile of the TFT 6.0.8+ (`<page>?<n>,button,<taps>`, the taps counted together with the
   * background): `buttons.indicator-N` is always written, a key runs its command.
   *
   * @param event the event of the panel
   * @returns true when the item is a key and ran its command, false: the caller treats the tap like a touch of the
   *     background
   */
  async onIndicatorTap(event) {
    const item = this.pageItems?.[Number(event.id)];
    if (!item || this.unload || this.adapter.unload) {
      return false;
    }
    await this.writeIndicatorButton(item);
    if (!this.isIndicatorKey(item)) {
      return false;
    }
    await this.onNotifyPress(event.opt);
    this.lastUpdateTs = 0;
    await this.releaseTriggerThrottle();
    await item.onCommand(event.action, event.opt);
    return true;
  }
  /**
   * The page item whose popup a long press of the indicator opens (`longPressPopup`, config-manager
   * getScreensaverIndicatorPopup)
   *
   * @param item the indicator item
   * @returns the page item, undefined when the indicator has none
   */
  longPressPopupItem(item) {
    const index = item?.config?.longPressPopup;
    if (typeof index !== "number" || !this.pageItems) {
      return void 0;
    }
    const popupItem = this.pageItems[index];
    if (!popupItem || popupItem.config?.modeScr) {
      return void 0;
    }
    return popupItem;
  }
  /**
   * true for a page item whose popup a long press of an indicator opens
   *
   * @param item an item of this screensaver
   */
  isLongPressPopupItem(item) {
    return !!item && !!this.pageItems?.some((p) => p !== void 0 && this.longPressPopupItem(p) === item);
  }
  /**
   * Opens the popup of a page item from the screensaver like a card page does: `pageType~<popup>~<name>~<id>~<icon>`
   * - the HMI takes name, id and icon into the popup and asks for its content (`pageOpenDetail`, answered by
   * {@link onPopupRequest}). Back (`bExit`, also after the timeout) shows the screensaver again with a new pageType.
   *
   * @param popupItem the page item of the popup
   * @param opt opt of the event, the taps counted by the HMI
   * @returns false when the item has no popup (then a long press acts like a tap)
   */
  async openIndicatorPopup(popupItem, opt) {
    const payload = await popupItem.getPageItemPayload(true);
    const popup = (0, import_popup_page.itemPopup)(payload, popupItem.id);
    if (!popup) {
      this.log.warn(
        `Screensaver indicator: the page item ${popupItem.id} (type ${payload.split("~", 1)[0]}) has no popup - a long press acts like a tap`
      );
      return false;
    }
    await this.onNotifyPress(opt);
    this.indicatorPopup = popupItem;
    this.sleep = true;
    this.basePanel.lastCard = "";
    this.sendToPanel(popup.payload, false);
    return true;
  }
  /**
   * The popup of a long press is gone (the screensaver is shown again or left): the page item no longer draws it.
   */
  closeIndicatorPopup() {
    if (this.indicatorPopup) {
      this.indicatorPopup.lastPopupType = void 0;
      this.indicatorPopup = void 0;
    }
  }
  /**
   * true when the indicator has a long press of its own (`setNaviLongPress` or `longPress`,
   * config-manager getScreensaverIndicatorLongPress, or a popup: {@link longPressPopupItem})
   *
   * @param item the indicator item
   */
  hasIndicatorLongPress(item) {
    if (this.isKnob && item?.config?.modeScr !== "indicator") {
      return false;
    }
    if (this.longPressPopupItem(item)) {
      return true;
    }
    const entry = item?.dataItems;
    if (!entry || entry.type !== "button" && entry.type !== "switch") {
      return false;
    }
    return !!(entry.data.setNaviLongPress || entry.data.longPress);
  }
  /**
   * The `weatherUpdate` of a message of {@link getData}: favorit, left, bottom, alternate (behind an empty slot) and
   * indicator slots, then the long press mask when the panel reads it ({@link sendsLongPressMask}); for a knob also the
   * picture and the main icon.
   *
   * @param message the places favorit, left, bottom, alternate and indicator; alternate gets its empty slot here
   * @returns the message
   */
  weatherPayload(message) {
    if (message.options.alternate.length > 0) {
      message.options.alternate.unshift(tools.getPayload("", "", "", "", "", ""));
    }
    const arr = [
      ...message.options.favorit || [],
      ...message.options.left || [],
      ...message.options.bottom || [],
      ...message.options.alternate || [],
      ...message.options.indicator || []
    ];
    const knob = this.isKnob ? message.knob : void 0;
    if (knob) {
      const empty = import_knob.KNOB_SCREENSAVER_SLOTS.bottom + import_knob.KNOB_SCREENSAVER_SLOTS.indicator;
      return (0, import_knob_message.fitKnobItems)(
        "weatherUpdate",
        [message.options.favorit[0] ?? "", ...new Array(empty).fill("")],
        ["0", this.knobImageId(message, "large")],
        {
          behind: [message.options.mainIcon[0] ?? ""],
          end: (0, import_knob.knobZenithFields)(knob.zenith, knob.dateWindow)
        }
      );
    }
    if (this.isKnob) {
      return (0, import_knob_message.fitKnobItems)(
        "weatherUpdate",
        arr,
        [String(indicatorLongPressMask(message.indicatorLongPress ?? [])), this.knobImageId(message)],
        { behind: [message.options.mainIcon[0] ?? ""] }
      );
    }
    const msg = tools.getPayload("weatherUpdate", tools.getPayloadArray(arr));
    if (!this.sendsLongPressMask()) {
      return msg;
    }
    let mask = indicatorLongPressMask(message.indicatorLongPress ?? []);
    if (message.indicatorText) {
      mask += indicatorTextBit(message.options.indicator.length);
    }
    return tools.getPayload(msg, String(mask));
  }
  /** the panel is a NSKnob or its browser twin */
  get isKnob() {
    return (0, import_knob.isKnobModel)(this.basePanel?.info?.nspanel?.model);
  }
  /** a knob that shows the analog clock instead of the ring (`knob.screensaver` of the panel) */
  get knobAnalog() {
    return this.isKnob && this.basePanel?.knobSaverKind === "analog";
  }
  /**
   * The picture in the middle of a knob: the one set for the screensaver, otherwise the weather picture of the icon
   * that is shown; the photos of the night follow the moon. An own picture without a file in the size of the analog
   * clock is replaced by the weather picture there, as is a picture from an address or a state that never was there.
   *
   * @param message the places of the screensaver
   * @param size size of the picture: `large` for the analog clock
   * @returns id of the picture, '' = none
   */
  knobImageId(message, size = (0, import_knob.knobImageSizeOf)("ring")) {
    const config = this.config;
    const setting = config && "knobImage" in config ? config.knobImage : void 0;
    if (setting === "none") {
      return "";
    }
    if ((0, import_knob.isKnobImageSourceKind)(setting)) {
      const id = this.knobUserImage?.id;
      return id ?? this.knobWeatherImageId(message, size);
    }
    if (setting && size === "small") {
      return setting;
    }
    const large = config && "knobImageLarge" in config ? config.knobImageLarge : void 0;
    if (setting && (0, import_knob.isKnobLargeImageId)(large)) {
      return large;
    }
    return this.knobWeatherImageId(message, size);
  }
  /**
   * @param message the places of the screensaver
   * @param size size of the picture
   * @returns id of the weather picture of the icon of the favorit, '' = none
   */
  knobWeatherImageId(message, size) {
    const glyph = tools.stripIconFontSuffix(message.options.favorit[0]?.split("~")[2] ?? "");
    const image = (0, import_knob.knobWeatherImage)(glyph);
    return image && this.adapter.knobImages?.weatherImageId(image, size, (0, import_knob.knobFullMoon)(/* @__PURE__ */ new Date())) || "";
  }
  /** the item on top of the screensaver of a knob */
  get knobMainIcon() {
    return this.pageItems?.find((item) => item?.config?.modeScr === "mainIcon");
  }
  /**
   * The value of the main icon for the rim of the analog clock: a number with its range and step or a switch with
   * its colors and texts, by the type of the state. Numbers in the unit that is shown (factor, scale of the item).
   * The step is 0 unless the adapter sets the state itself (`knobRotateSet`) and may write it.
   *
   * @returns the value, undefined for a state that is neither a number nor a boolean or has no value
   */
  async readKnobZenith() {
    const item = this.knobMainIcon;
    const entry = item?.dataItems;
    if (!item || !entry || entry.type !== "text" && entry.type !== "button") {
      return void 0;
    }
    const source = entry.data.entity1;
    const state = source?.value;
    if (!source || !state) {
      return void 0;
    }
    const sets = item.config?.knobRotateSet === true && (source.set?.writeable || state.writeable);
    const type = state.trueType();
    if (type === "boolean") {
      const value2 = await tools.getValueEntryBoolean(source) ?? false;
      const zenith = { kind: "boolean", value: value2, step: sets ? 1 : 0 };
      const on = Number(await tools.getIconEntryColor(entry.data.icon, true, import_Color.Color.HMIOn));
      const off = Number(await tools.getIconEntryColor(entry.data.icon, false, import_Color.Color.HMIOn));
      if (Number.isFinite(on) && Number.isFinite(off)) {
        zenith.colors = { on, off };
      }
      if (entry.data.text1) {
        const text = async (state2) => this.library.getTranslation(await tools.getEntryTextOnOff(entry.data.text1, state2) ?? "");
        const texts = { on: await text(true), off: await text(false) };
        if (texts.on || texts.off) {
          zenith.texts = texts;
        }
      }
      return zenith;
    }
    if (type !== "number") {
      return void 0;
    }
    const value = await tools.getValueEntryNumber(source, true, { ignoreDecimal: true });
    if (value === null || !Number.isFinite(value)) {
      return void 0;
    }
    const factor = await source.factor?.getNumber() ?? 1;
    const scaleMin = source.minScale ? await source.minScale.getNumber() : null;
    const scaleMax = source.maxScale ? await source.maxScale.getNumber() : null;
    const common = state.common;
    const rawStep = typeof common.step === "number" && common.step > 0 ? common.step * Math.abs(factor) : null;
    let min;
    let max;
    let step;
    if (scaleMin !== null && scaleMax !== null && scaleMin !== scaleMax) {
      min = 0;
      max = 100;
      step = rawStep === null ? null : rawStep * 100 / Math.abs(scaleMax - scaleMin);
    } else {
      const ends = [
        (typeof common.min === "number" ? common.min : import_knob.KNOB_ZENITH_RANGE_DEFAULT.min) * factor,
        (typeof common.max === "number" ? common.max : import_knob.KNOB_ZENITH_RANGE_DEFAULT.max) * factor
      ];
      min = Math.min(...ends);
      max = Math.max(...ends);
      step = rawStep;
    }
    if (!(max > min)) {
      return void 0;
    }
    return {
      kind: "number",
      value,
      min,
      max,
      step: sets ? (0, import_knob.knobZenithStep)(min, max, step) : 0,
      unit: await source.unit?.getString() ?? common.unit ?? ""
    };
  }
  /**
   * A knob with the analog clock was turned and tells the value it shows now (`event,rotate,<steps>,<value>`): it is
   * written into the state of the main icon, limited to the range and on the grid of the steps, converted back into
   * the unit of the state. Only while the screensaver is shown, only for a main icon the knob was told to set
   * (step above 0) and only a value other than the one written last. The way back is the normal `weatherUpdate`.
   *
   * @param value second field of the event
   */
  async onKnobRotate(value) {
    if (!this.visibility) {
      this.log.debug(`rotate: value ${value} ignored, the screensaver is not shown`);
      return;
    }
    const zenith = this.knobZenith;
    const target = (0, import_knob.knobZenithTarget)(zenith, value);
    if (target === void 0) {
      this.log.debug(`rotate: value ${value} ignored, the knob does not set the main icon or it is no value`);
      return;
    }
    if (target === this.knobZenithWritten) {
      return;
    }
    const entry = this.knobMainIcon?.dataItems;
    const source = entry && (entry.type === "text" || entry.type === "button") ? entry.data.entity1 : void 0;
    if (!source?.value || !(source.set?.writeable || source.value.writeable)) {
      this.log.debug(`rotate: value ${value} ignored, the state of the main icon cannot be written`);
      return;
    }
    this.knobZenithWritten = target;
    try {
      await tools.setValueEntry(source, target);
    } catch (e) {
      this.log.warn(`rotate: the state of the main icon cannot be written: ${String(e)}`);
    }
  }
  /**
   * true when a long press of the indicator does something: a long press of its own, a popup
   * ({@link hasIndicatorLongPress}) or only `buttons.indicatorLong-N` (`longPressTrigger`). From TFT 6.2.0 on only
   * these indicators start the long press on the panel (long press mask of `weatherUpdate`).
   *
   * @param item the indicator item
   */
  supportsIndicatorLongPress(item) {
    return this.hasIndicatorLongPress(item) || item?.config?.longPressTrigger === true;
  }
  /**
   * true when the indicator shows its value as text below the icon - the same rule as
   * {@link PageItem.screensaverShowsIndicatorText}: option `screensaverShowText` on the page screensaver5
   *
   * @param item the indicator item of the slot
   */
  showsIndicatorText(item) {
    return item?.config?.screensaverShowText === true && this.config?.card === "screensaver5";
  }
  /**
   * true when `weatherUpdate` carries the long press mask: screensaver2 / screensaver5 on a web panel or a TFT
   * {@link INDICATOR_LONG_PRESS_MASK_MIN_VERSION}+ (older TFTs and the other screensavers do not read it)
   */
  sendsLongPressMask() {
    const card = this.config?.card;
    if (card !== "screensaver2" && card !== "screensaver5") {
      return false;
    }
    return this.basePanel.isVirtual || this.basePanel.meetsVersion(INDICATOR_LONG_PRESS_MASK_MIN_VERSION);
  }
  /**
   * A long press on a tile of the TFT 6.0.9+ (`buttonPress3,<page>?<n>,button,<taps>`; TFT 6.0.9 to 6.1.x send it
   * while the finger is still down, the TFT 6.2.0 and the web panel when it is lifted): `buttons.indicatorLong-N` is
   * always written; with `longPressTrigger` that is all; an indicator with a long press of its own runs it
   * ({@link PageItem.onCommandLongPress}) or opens its popup ({@link openIndicatorPopup}) - the short press is not
   * run then.
   *
   * @param event the event of the panel
   * @returns true when the long press of the item ran, false: the caller treats it like a tap
   *     ({@link onIndicatorTap})
   */
  async onIndicatorLongPress(event) {
    const item = this.pageItems?.[Number(event.id)];
    if (!item || this.unload || this.adapter.unload) {
      return false;
    }
    await this.writeIndicatorButton(item, "indicatorLong");
    if (item.config?.longPressTrigger === true) {
      await this.onNotifyPress(event.opt);
      return true;
    }
    const popupItem = this.longPressPopupItem(item);
    if (popupItem) {
      return this.openIndicatorPopup(popupItem, event.opt);
    }
    if (!this.hasIndicatorLongPress(item)) {
      return false;
    }
    await this.onNotifyPress(event.opt);
    this.lastUpdateTs = 0;
    await this.releaseTriggerThrottle();
    await item.onCommandLongPress(event.action, event.opt);
    return true;
  }
  async delete() {
    await super.delete();
    if (this.timeoutRotation) {
      this.adapter.clearTimeout(this.timeoutRotation);
    }
    if (this.updateThrottle) {
      this.adapter.clearTimeout(this.updateThrottle);
    }
    this.clearNotifyContentTimer();
    if (this.blockButtons) {
      this.adapter.clearTimeout(this.blockButtons);
    }
    for (const wait of [...this.collectWaits]) {
      if (wait.timer) {
        this.adapter.clearTimeout(wait.timer);
      }
      wait.resolve();
    }
    this.clearTimerTick();
    this.clockTimerListeners.clear();
    this.timerItem?.removeClockTimerSource(this.onTimerItemChange);
    this.timerItem = void 0;
    this.alexaTimer?.removeListener(this.onTimerItemChange);
    this.alexaTimer = void 0;
    await this.releaseTimerPatterns();
    const userImage = this.knobUserImage;
    this.knobUserImage = void 0;
    if (userImage) {
      await this.adapter.knobImages?.closeUserImage(userImage);
    }
  }
  goLeft() {
  }
  goRight() {
  }
  /**
   * true when the HMI page of this screensaver reads the font suffix `¬<id>` of the icons of a place:
   * screensaver5 (`tiles`) in its indicator fields
   *
   * @param place place of the items
   */
  readsIconFont(place) {
    return this.config?.card === "screensaver5" && place === "indicator";
  }
  get mode() {
    if (!this.config || this.config.card !== "screensaver" && this.config.card !== "screensaver2" && this.config.card !== "screensaver3" && this.config.card !== "screensaver5") {
      return "standard";
    }
    return this.config.mode;
  }
  set mode(mode) {
    if (!this.config || this.config.card !== "screensaver" && this.config.card !== "screensaver2" && this.config.card !== "screensaver3" && this.config.card !== "screensaver5") {
      return;
    }
    if (globals.isScreenSaverMode(mode)) {
      this.config.mode = mode;
    } else {
      globals.exhaustiveCheck(mode);
      this.log.error(`Invalid mode: ${mode}`);
    }
  }
  overwriteModel(mode, init = false) {
    if (mode === Screensaver.mapModeToNumber(this.mode)) {
      return;
    }
    if (this.isKnob) {
      if (!init) {
        this.log.warn(`A NSKnob shows the screensaver 'tiles' only - ${mode} is ignored.`);
      }
      return;
    }
    switch (mode) {
      case 0:
      case 1: {
        this.card = "screensaver";
        if (this.config) {
          this.config.card = "screensaver";
        }
        break;
      }
      case 2: {
        this.card = "screensaver2";
        if (this.config) {
          this.config.card = "screensaver2";
        }
        break;
      }
      case 3: {
        this.card = "screensaver3";
        if (this.config) {
          this.config.card = "screensaver3";
        }
        break;
      }
      case 4: {
        this.card = "screensaver5";
        if (this.config) {
          this.config.card = "screensaver5";
        }
        break;
      }
      default: {
        globals.exhaustiveCheck(mode);
        this.log.error(`Invalid mode: ${mode}`);
        return;
      }
    }
    this.mode = Screensaver.mapNumberToMode(mode);
    if (!init && this.visibility) {
      this.sendType();
      void this.update();
    }
  }
  static mapModeToNumber(mode) {
    const index = globals.arrayOfScreensaverModes.findIndex((x) => x === mode);
    return Math.min(
      Math.max(index, 0),
      globals.arrayOfScreensaverModes.length - 1
    );
  }
  static mapNumberToMode(mode) {
    return globals.arrayOfScreensaverModes[mode];
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  INDICATOR_LONG_PRESS_MASK_MIN_VERSION,
  NOTIFY_BACKGROUND_MIN_VERSION,
  Screensaver,
  indicatorLongPressMask,
  indicatorTextBit,
  indicatorTextSlotCount,
  resolveScreensaverOptions,
  screensaverNotifyPayload
});
//# sourceMappingURL=screensaver.js.map
