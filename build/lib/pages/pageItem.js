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
var pageItem_exports = {};
__export(pageItem_exports, {
  PageItem: () => PageItem,
  SCREENSAVER_INDICATOR_TEXT_MAX_BYTES: () => SCREENSAVER_INDICATOR_TEXT_MAX_BYTES,
  timerIconText: () => timerIconText
});
module.exports = __toCommonJS(pageItem_exports);
var import_Color = require("../const/Color");
var typePageItem = __toESM(require("../types/type-pageItem"));
var tools = __toESM(require("../const/tools"));
var import_icon_mapping = require("../const/icon_mapping");
var import_headline_font = require("../const/headline-font");
var import_room_icon = require("../const/room-icon");
var import_page_item_defaults = require("../const/page-item-defaults");
var import_screensaver_cycle = require("../const/screensaver-cycle");
var import_data_item = require("../controller/data-item");
var import_function_and_const = require("../types/function-and-const");
var import_baseClassPage = require("../classes/baseClassPage");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_deviceDetails = require("../types/deviceDetails");
var import_deviceDetails2 = require("../types/deviceDetails");
var import_device_details = require("./device-details");
var import_device_page = require("./device-page");
var import_screensaver_timer = require("./screensaver-timer");
var import_alexa_alarm = require("../classes/alexa-alarm");
const panelsWarnedAboutClockTimer = /* @__PURE__ */ new WeakSet();
function isAlexaSpeaker(x) {
  return !!x && typeof x === "object" && "id" in x && typeof x.id === "string" && "name" in x && typeof x.name === "string";
}
function hasMoveMusic(page) {
  return !!page && typeof page === "object" && "moveMusic" in page && typeof page.moveMusic === "boolean";
}
function getMediaDeviceIdent(parent) {
  if (!parent || typeof parent !== "object") {
    return void 0;
  }
  const getIdent = (x) => !!x && typeof x === "object" && "ident" in x && typeof x.ident === "string" && x.ident ? x.ident : void 0;
  const current = "currentItem" in parent ? getIdent(parent.currentItem) : void 0;
  if (current) {
    return current;
  }
  return "items" in parent && Array.isArray(parent.items) ? getIdent(parent.items[0]) : void 0;
}
const MEDIA_TIMER_TEXT_SIZE = 1;
const SCREENSAVER_INDICATOR_TEXT_MAX_BYTES = 14;
const TILE_SMALL_FROM_MINUTES = 100;
const TIMER_ICON_TIMEOUT = "timerIconText";
function timerIconText(selection) {
  return (selection == null ? void 0 : selection.status) === "running" ? (0, import_screensaver_timer.timerText)(selection.remainingMs) : void 0;
}
function echoDeviceOf(ident) {
  const parts = (ident != null ? ident : "").split(".");
  if (parts.length !== 4 || parts[2] !== "Echo-Devices" || !parts[0] || !parts[1] || !parts[3]) {
    return void 0;
  }
  return { instance: `${parts[0]}.${parts[1]}`, serial: parts[3] };
}
class PageItem extends import_baseClassPage.BaseTriggeredPage {
  defaultOnColor = import_Color.Color.White;
  defaultOffColor = import_Color.Color.Blue;
  config;
  dataItems;
  id;
  lastPopupType = void 0;
  parent;
  tempData = void 0;
  // use this to save some data while object is active
  confirmClick = "lock";
  timeouts = {};
  /** the screensaver this item listens to (`useScreensaverTimer`) */
  clockTimerSaver;
  /** the Echo device this item shows (`alexaTimer`), see {@link getAlexaTimerAccess} */
  alexaTimer;
  /** the alarms of the Echo device this item shows (`alexaTimer.show` alarm), see {@link getAlexaAlarmView} */
  alexaAlarms;
  /** the log was told once that the fixed alarm does not exist */
  alexaAlarmMissingWarned = false;
  /** index of the value a button with a value list wrote last, see {@link writeNextCycleValue} */
  cycleLastIndex;
  /** the screensaver uses this item as the source of its timer */
  clockSourceListeners = /* @__PURE__ */ new Set();
  constructor(config, options) {
    super({
      name: config.name,
      adapter: config.adapter,
      panel: config.panel,
      dpInit: config.dpInit
    });
    this.id = config.id;
    this.config = options;
    if (!config || !config.parent) {
      throw new Error(`PageItem ${this.id} has no parent page`);
    }
    this.parent = config && config.parent;
    this.name = `${this.parent.name}.${this.id}`;
    this.sleep = false;
    this.enums = options && "enums" in options && options.enums ? options.enums : "";
  }
  static async getPageItem(config, options) {
    if (options === void 0) {
      return void 0;
    }
    if (config.panel.persistentPageItems[config.id]) {
      return config.panel.persistentPageItems[config.id];
    }
    const p = new PageItem(config, options);
    await p.init();
    return p;
  }
  async init() {
    var _a, _b, _c, _d, _e, _f;
    if (!this.config) {
      return;
    }
    const config = structuredClone(this.config);
    const tempItem = await this.parent.basePanel.statesControler.createDataItems(
      config.data,
      this,
      {},
      "data",
      config.readOptions
    );
    this.dataItems = { ...config, data: tempItem };
    this.canBeHidden = !!((_a = this.dataItems.data) == null ? void 0 : _a.enabled);
    if (this.dataItems.data && "enabled" in this.dataItems.data && this.dataItems.data.enabled) {
      this.canBeHidden = true;
    }
    switch (this.dataItems.type) {
      case "number":
      case "button":
      case "switch":
      case "shutter2":
      case "empty":
      case "input_sel":
      case "light":
      case "light2":
      case "text":
      case "fan": {
        break;
      }
      case "shutter": {
        const data = this.dataItems.data;
        this.tempData = [];
        this.tempData[0] = data.up && data.up.writeable;
        this.tempData[1] = data.stop && data.stop.writeable;
        this.tempData[2] = data.down && data.down.writeable;
        this.tempData[3] = data.up2 && data.up2.writeable;
        this.tempData[4] = data.stop2 && data.stop2.writeable;
        this.tempData[5] = data.down2 && data.down2.writeable;
        const list = await this.getListCommands(data.setList);
        if (list) {
          for (let a = 0; a < 6; a++) {
            const test = list && list[a] && list[a].id && await this.parent.basePanel.statesControler.getObjectAsync(list[a].id);
            if (test && test.common && test.common.write) {
              this.tempData[a] = true;
            }
          }
        }
        if (data.entity1 && data.entity1.value) {
          if (data.entity1.value.type === "number" && data.entity1.minScale && data.entity1.maxScale && data.entity1.value && data.entity1.value.writeable || data.entity1.value.type === "boolean" && data.entity1.value && data.entity1.value.writeable) {
            this.tempData[1] = true;
            this.tempData[3] = true;
          }
        }
        if (data.entity2 && data.entity2.value) {
          if (data.entity2.value.type === "number" && data.entity2.minScale && data.entity2.maxScale && data.entity2.value && data.entity2.value.writeable) {
            this.tempData[3] = true;
            this.tempData[5] = true;
          }
        }
        break;
      }
      case "timer": {
        if (this.dataItems.role === "timer" && this.tempData === void 0) {
          if (((_b = this.dataItems.alexaTimer) == null ? void 0 : _b.show) === "alarm") {
            this.tempData = { role: "alexa-alarm" };
            break;
          }
          if (this.dataItems.alexaTimer) {
            this.tempData = { role: "alexa-timer", editSeconds: 0 };
            break;
          }
          if (this.dataItems.useScreensaverTimer) {
            this.tempData = { role: "ss-timer", editSeconds: 0 };
            break;
          }
          const actualCommon = (_d = (_c = this.dataItems.data.entity1) == null ? void 0 : _c.value) == null ? void 0 : _d.common;
          if (actualCommon == null ? void 0 : actualCommon.role) {
            if (actualCommon.role !== "date" && (0, import_screensaver_timer.isCountdownCommon)(actualCommon)) {
              this.tempData = { status: "pause", role: "ex-timer" };
              break;
            }
            this.tempData = { status: "pause", role: "ex-alarm" };
            break;
          }
          this.tempData = { status: "stop", value: 0, role: "timer" };
          if (!this.parent.basePanel.persistentPageItems[this.id]) {
            this.parent.basePanel.persistentPageItems[this.id] = this;
          }
        }
        break;
      }
    }
    if (["screensaver", "screensaver2", "screensaver3", "screensaver5", "popupNotify", "popupNotify2"].indexOf(
      this.parent.card
    ) !== -1) {
      if (!this.parent.basePanel.persistentPageItems[this.id]) {
        if (this.config.modeScr) {
          switch (this.config.modeScr) {
            case "left":
            case "bottom":
            case "indicator":
            case "alternate":
            case "favorit":
              break;
            case "mricon":
              break;
            case "time":
            case "date":
              this.neverDeactivateTrigger = true;
              break;
          }
        }
        this.parent.basePanel.persistentPageItems[this.id] = this;
        await this.controller.statesControler.activateTrigger(this);
      }
    }
    if (this.config.role === "alexa-speaker") {
      const id = (_e = this.parent.items[0].ident) != null ? _e : "";
      const arr = id.split(".").slice(0, 3);
      const str = arr.join(".");
      const devices = str && arr.length === 3 ? await this.adapter.getObjectViewAsync("system", "device", {
        startkey: `${str}.`,
        endkey: `${str}${String.fromCharCode(65533)}`
      }) : { rows: [] };
      this.tempData = [];
      if (devices && devices.rows && devices.rows.length > 0) {
        if (this.dataItems && this.dataItems.type === "input_sel") {
          const data = this.dataItems.data;
          let filter = await ((_f = data == null ? void 0 : data.valueList) == null ? void 0 : _f.getObject()) || null;
          filter = Array.isArray(filter) && filter.length > 0 ? filter : null;
          for (const instance of devices.rows) {
            if (instance && instance.value && instance.id && instance.id.split(".").length === 4) {
              if (await this.adapter.getForeignObjectAsync(`${instance.id}.Player`)) {
                const name = typeof instance.value.common.name === "object" ? instance.value.common.name.en : instance.value.common.name;
                if (!filter || filter.includes(name)) {
                  this.log.debug(`Alexa device: ${name} deviceId: ${instance.id}`);
                  this.tempData.push({
                    id: instance.id,
                    name
                  });
                }
              }
            }
          }
        }
        this.log.debug(`Alexa devices found: ${this.tempData.length} frosm ${devices.rows.length}`);
      }
    } else if (this.config.role === "alexa-playlist" && this.dataItems && this.dataItems.type === "input_sel" && this.parent.card === "cardMedia") {
      const states = await this.getAlexaPlaylistStates();
      if (states) {
        this.tempData = states;
      }
    }
  }
  /**
   * Reads the Music-Provider state ids of the currently selected Echo device
   * (currentItem of the media page, otherwise its first item).
   *
   * @returns the state ids, undefined if there is no device or no states
   */
  async getAlexaPlaylistStates() {
    const ident = getMediaDeviceIdent(this.parent);
    if (!ident) {
      return void 0;
    }
    const states = await this.adapter.getForeignStatesAsync(`${ident}.Music-Provider.*`);
    return states ? Object.keys(states) : void 0;
  }
  /**
   * Icon colour of a light. On and off colour decide on their own: a colour the user set for `icon.true` /
   * `icon.false` is used, a theme default (or no colour) keeps the automatic - lamp colour (hue), colour
   * temperature (ct) or the theme colour. The on/off state decides on or off, the dimmer only dims the on
   * colour perceptually (Color.dimPerceptual, minimum 30).
   *
   * @param item data of the light
   * @param v on/off state, null without one - then the dimmer (> 0) decides, without dimmer the lamp is on
   * @param dimmer brightness, null without dimmer
   * @param colorMode colour mode of the lamp
   * @param rgb colour of the lamp, null without one
   * @returns the icon colour as decimal RGB565 string
   */
  async getLightIconColor(item, v, dimmer, colorMode, rgb) {
    var _a, _b, _c, _d, _e;
    const isOn = v != null ? v : dimmer != null ? dimmer > 0 : true;
    if (!isOn) {
      const offColor = (_b = (_a = item.icon) == null ? void 0 : _a.false) == null ? void 0 : _b.color;
      const userOff = offColor && !offColor.isThemeDefault ? await offColor.getRGBValue() : null;
      return userOff ? String(import_Color.Color.rgb_dec565(userOff)) : await tools.getIconEntryColor(item.icon, false, import_Color.Color.Yellow);
    }
    const onColor = (_d = (_c = item.icon) == null ? void 0 : _c.true) == null ? void 0 : _d.color;
    const userOn = onColor && !onColor.isThemeDefault ? await onColor.getRGBValue() : null;
    if (userOn) {
      return String(import_Color.Color.rgb_dec565(dimmer != null ? import_Color.Color.dimPerceptual(userOn, dimmer) : userOn));
    }
    if (colorMode === "hue" && rgb) {
      return String(import_Color.Color.rgb_dec565(dimmer != null ? import_Color.Color.dimPerceptual(rgb, dimmer) : rgb));
    }
    if (colorMode === "ct") {
      const ct = await tools.getTemperaturColorFromValue(item.ct, dimmer != null ? dimmer : 100, "perceptual");
      if (ct) {
        return ct;
      }
    }
    if (dimmer != null) {
      const base = (_e = onColor && await onColor.getRGBValue()) != null ? _e : import_Color.Color.Yellow;
      return String(import_Color.Color.rgb_dec565(import_Color.Color.dimPerceptual(base, dimmer)));
    }
    return await tools.getIconEntryColor(item.icon, true, import_Color.Color.Yellow);
  }
  /**
   * true when the screensaver shows the name (displayName) of this item. The HMIs and the web panel ignore it for
   * indicators (screensaver2/5) and for favorit/left of screensaver2 - the payload leaves it empty there, so a
   * change of it does not resend anything. Other pages and screensaver kinds: always true.
   *
   * @returns false when the name of this item is not shown
   */
  screensaverShowsName() {
    var _a;
    const place = (_a = this.config) == null ? void 0 : _a.modeScr;
    if (place === "indicator") {
      return false;
    }
    if ((place === "favorit" || place === "left") && this.parent.card === "screensaver2") {
      return false;
    }
    return true;
  }
  /**
   * true when the screensaver shows the value (optionalValue) of this item. The HMIs and the web panel ignore it
   * for indicators (screensaver2/5). Icon and color still follow the value. Other places and pages: always true.
   *
   * @returns false when the value of this item is not shown
   */
  screensaverShowsValue() {
    var _a;
    if (((_a = this.config) == null ? void 0 : _a.modeScr) === "indicator") {
      return this.screensaverShowsIndicatorText();
    }
    return true;
  }
  /**
   * true when this indicator shows its value as text below the icon (ScreensaverEntityShowText): only the
   * screensaver `tiles` (HMI page screensaver5) has this layout - screensaver2 would not draw the value, so it stays
   * empty there like without the option. The value is built like the one of a bottom item, also for a button
   * indicator, and the value text of the role `combined` goes into the value field instead of the icon field.
   *
   * @returns true for an indicator with the option on screensaver5
   */
  screensaverShowsIndicatorText() {
    var _a;
    return ((_a = this.config) == null ? void 0 : _a.modeScr) === "indicator" && this.config.screensaverShowText === true && this.parent.card === "screensaver5";
  }
  /**
   * Icon and texts of the templates `text.espresense.*`: the device is the object above the state of entity1
   * (`espresense.<n>.devices.<id>.presense`), entity2 is the name of the room as it is shown, entity3 the id of its
   * room enum, entity4 the full name of the room. The first text is the name of the device, the additional one the
   * room - the other way round for espresense.device outside of the screensaver area bottom. `text` / `text1` of a
   * config replace the first / additional text. Names are shown as they are, only the text for "not at home" is
   * translated.
   *
   * @param role room: icon of the room, device: icon of the device
   * @param item data items of the page item
   * @returns `text` is the first text, `text1` the additional one, `icon` counts at home only
   */
  async getEspresenseContent(role, item) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const roomId = (_c = await ((_b = (_a = item.entity3) == null ? void 0 : _a.value) == null ? void 0 : _b.getString())) != null ? _c : "";
    const home = !!await tools.getValueEntryBoolean(item.entity1) && roomId !== import_room_icon.ESPRESENSE_NOT_HOME;
    const stateId = (_f = (_e = (_d = item.entity1) == null ? void 0 : _d.value) == null ? void 0 : _e.options.dp) != null ? _f : "";
    const deviceId = stateId.slice(0, Math.max(stateId.lastIndexOf("."), 0));
    const deviceName = deviceId ? await (0, import_deviceDetails.deviceDetailsDeviceName)(
      deviceId,
      await this.controller.statesControler.getObjectAsync(deviceId),
      (id) => this.controller.statesControler.getStateVal(id),
      this.library.getLocalLanguage()
    ) : "";
    const roomName = home ? (_i = await ((_h = (_g = item.entity2) == null ? void 0 : _g.value) == null ? void 0 : _h.getString())) != null ? _i : "" : this.library.getTranslation("espresenseNotHome");
    const deviceFirst = role === "espresense.room" || ((_j = this.config) == null ? void 0 : _j.modeScr) === "bottom";
    const textOf = async (text, showsDevice) => {
      var _a2;
      if (!text) {
        return showsDevice ? deviceName : roomName;
      }
      if (!showsDevice && !(home ? text.true : text.false)) {
        return roomName;
      }
      const value = (_a2 = await tools.getEntryTextOnOff(text, home)) != null ? _a2 : "";
      return home ? value : this.library.getTranslation(value);
    };
    return {
      home,
      icon: role === "espresense.room" ? (0, import_room_icon.getRoomIcon)(roomId, await ((_l = (_k = item.entity4) == null ? void 0 : _k.value) == null ? void 0 : _l.getString())) : (0, import_room_icon.getEspresenseDeviceIcon)((_m = deviceId.split(".").pop()) != null ? _m : "", deviceName),
      text: await textOf(item.text, deviceFirst),
      text1: await textOf(item.text1, !deviceFirst)
    };
  }
  async getPageItemPayload(skipEnabledCheck = false) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J, _K, _L, _M, _N, _O, _P, _Q, _R, _S, _T, _U, _V, _W, _X, _Y, _Z, __, _$, _aa, _ba, _ca, _da;
    await this.controller.statesControler.activateTrigger(this);
    this.lastPopupType = void 0;
    if (this.dataItems && this.config) {
      this.visibility = false;
      this.triggerParent = true;
      const entry = this.dataItems;
      const message = {};
      message.intNameEntity = this.id;
      if (!skipEnabledCheck && !await this.isEnabled()) {
        return "";
      }
      switch (entry.type) {
        case "light":
        case "light2": {
          const item = entry.data;
          if (this.config.role === "volume.mute") {
            message.type = "light";
          } else {
            message.type = ((0, import_function_and_const.isCardGridType)(this.parent.card) || (0, import_function_and_const.isCardDeviceType)(this.parent.card)) && (this.config.role === "light" || this.config.role === "socket") ? "switch" : this.parent.basePanel.overrideLightPopup ? this.parent.basePanel.lightPopupV2 && this.parent.basePanel.meetsVersion("4.7.5") ? "light2" : "light" : entry.type;
          }
          const v = await tools.getValueEntryBoolean(item.entity1);
          const dimmer = (_a = item.dimmer && item.dimmer.value && await item.dimmer.value.getNumber()) != null ? _a : null;
          if (this.config.role === "volume.mute") {
            message.icon = await tools.getIconEntryValue(item.icon, !!v, "volume-high");
            message.optionalValue = v ? "1" : "0";
            message.iconColor = await tools.getIconEntryColor(item.icon, !!v, import_Color.Color.on, import_Color.Color.off);
          } else {
            let rgb = (_c = (_b = await tools.getRGBfromRGBThree(item)) != null ? _b : item.color && item.color.true && await item.color.true.getRGBValue()) != null ? _c : null;
            const nhue = (_d = item.hue && await item.hue.getNumber()) != null ? _d : null;
            if (rgb === null && nhue) {
              rgb = (_e = import_Color.Color.hsv2RGB(nhue, 1, 1)) != null ? _e : null;
            }
            message.icon = await tools.getIconEntryValue(item.icon, v, "", "");
            let colorMode = !item.colorMode ? "none" : await item.colorMode.getBoolean() ? "hue" : "ct";
            if (colorMode === "none") {
              const ctState = item.ct && item.ct.value && await item.ct.value.getState();
              const colorState = (_j = (_i = (_h = (_g = (_f = item.Red && await item.Red.getState()) != null ? _f : item.Green && await item.Green.getState()) != null ? _g : item.Blue && await item.Blue.getState()) != null ? _h : item.color && item.color.true && await item.color.true.getState()) != null ? _i : item.hue && await item.hue.getState()) != null ? _j : null;
              if (ctState && colorState) {
                if (ctState.ts > colorState.ts) {
                  colorMode = "ct";
                } else {
                  colorMode = "hue";
                }
              } else if (ctState) {
                colorMode = "ct";
              } else if (colorState) {
                colorMode = "hue";
              }
            }
            message.iconColor = await this.getLightIconColor(item, v, dimmer, colorMode, rgb);
            if (v) {
              message.optionalValue = "1";
            } else {
              message.optionalValue = "0";
            }
          }
          message.displayName = await tools.getHeadlineText(
            item,
            (_k = message.displayName) != null ? _k : "",
            (text) => this.library.getTranslation(text)
          );
          return tools.getItemMesssage(message);
          break;
        }
        case "shutter": {
          const item = entry.data;
          message.type = "shutter";
          let value = await tools.getValueEntryNumber(item.entity1);
          if (value === null) {
            value = await tools.getValueEntryBoolean(item.entity1);
          } else {
            value = !this.adapter.config.shutterClosedIsZero ? 100 - value : value;
          }
          if (value === null) {
            this.log.warn(`Entity ${this.config.role} has no value! No Actual or Set`);
            break;
          }
          message.icon = await tools.getIconEntryValue(item.icon, value, "window-open");
          message.iconColor = await tools.getIconEntryColor(item.icon, value, import_Color.Color.White);
          const optionalValue = item.valueList ? await item.valueList.getObject() : [
            "arrow-up",
            //up
            "stop",
            //stop
            "arrow-down"
            //down
          ];
          let optionalValueC = Array.isArray(optionalValue) && optionalValue.every((a) => typeof a === "string") ? [...optionalValue] : ["", "", ""];
          optionalValueC = optionalValueC.splice(0, 3).map((a) => a ? import_icon_mapping.Icons.GetIcon(a) : a);
          optionalValueC.forEach((a, i) => {
            if (a) {
              optionalValueC[i + 3] = this.tempData[i] ? "enable" : "disable";
            } else {
              optionalValueC[i] = "";
              optionalValueC[i + 3] = "disable";
            }
          });
          const isOpen = typeof value === "boolean" ? value : value === 100;
          const isClosed = typeof value === "boolean" ? !value : value === 0;
          optionalValueC[3] = isOpen ? "disable" : optionalValueC[3];
          optionalValueC[5] = isClosed ? "disable" : optionalValueC[5];
          message.optionalValue = optionalValueC.join("|");
          message.displayName = await tools.getHeadlineText(
            item,
            (_l = message.displayName) != null ? _l : "",
            (text) => this.library.getTranslation(text)
          );
          return tools.getItemMesssage(message);
        }
        case "shutter2": {
          const item = entry.data;
          message.type = "shutter2";
          let value = await tools.getValueEntryNumber(item.entity1);
          if (value === null) {
            value = await tools.getValueEntryBoolean(item.entity1);
          } else {
            value = !this.adapter.config.shutterClosedIsZero ? 100 - value : value;
          }
          if (value === null) {
            this.log.warn(`Entity ${this.config.role} has no value! No Actual or Set`);
            break;
          }
          message.icon = await tools.getIconEntryValue(item.icon, value, "window-open");
          message.iconColor = await tools.getIconEntryColor(item.icon, value, import_Color.Color.White);
          const optionalValue = [
            (item == null ? void 0 : item.up) ? "arrow-up" : "",
            //up
            (item == null ? void 0 : item.stop) ? "stop" : "",
            //stop
            (item == null ? void 0 : item.down) ? "arrow-down" : ""
            //down
          ];
          let optionalValueC = Array.isArray(optionalValue) && optionalValue.every((a) => typeof a === "string") ? [...optionalValue] : ["", "", ""];
          optionalValueC = optionalValueC.splice(0, 3).map((a) => a ? import_icon_mapping.Icons.GetIcon(a) : a);
          optionalValueC.forEach((a, i) => {
            if (a) {
              optionalValueC[i + 3] = optionalValueC[i] ? "enable" : "disable";
            } else {
              optionalValueC[i] = "";
              optionalValueC[i + 3] = "disable";
            }
          });
          const isOpen = typeof value === "boolean" ? value : value === 100;
          const isClosed = typeof value === "boolean" ? !value : value === 0;
          optionalValueC[3] = isOpen ? "disable" : optionalValueC[3];
          optionalValueC[5] = isClosed ? "disable" : optionalValueC[5];
          message.optionalValue = optionalValueC.join("|");
          message.displayName = await tools.getHeadlineText(
            item,
            (_m = message.displayName) != null ? _m : "",
            (text) => this.library.getTranslation(text)
          );
          return tools.getItemMesssage(message);
        }
        case "number": {
          if (entry.type === "number") {
            const item = entry.data;
            message.type = "number";
            const number = (_n = await tools.getValueEntryNumber(item.entity1, false)) != null ? _n : 0;
            const value = (_o = item.switch1 && await item.switch1.getBoolean()) != null ? _o : null;
            message.displayName = this.library.getTranslation(
              (_p = await tools.getEntryTextOnOff(item.text, true)) != null ? _p : ""
            );
            message.icon = entry.role === "textNotIcon" ? (_q = await tools.getIconEntryValue(item.icon, value, "", null, true)) != null ? _q : "" : (_r = await tools.getIconEntryValue(item.icon, value !== true, "")) != null ? _r : "";
            message.iconColor = (_s = await tools.getIconEntryColor(item.icon, value !== true, import_Color.Color.HMIOn)) != null ? _s : "";
            let min = item.entity1 && item.entity1.value && item.entity1.value.common.min;
            let max = item.entity1 && item.entity1.value && item.entity1.value.common.max;
            min = (_u = (_t = item.minValue1 && await item.minValue1.getNumber()) != null ? _t : min) != null ? _u : 0;
            max = (_w = (_v = item.maxValue1 && await item.maxValue1.getNumber()) != null ? _v : max) != null ? _w : 100;
            return tools.getPayloadRemoveTilde(
              message.type,
              message.intNameEntity,
              message.icon,
              message.iconColor,
              message.displayName,
              `${number}|${min}|${max}`
            );
          }
          break;
        }
        /**
         * entity1 is value to calculate color
         * entity2 is display value
         */
        case "text":
        case "button":
        case "switch": {
          if (entry.type === "text" || entry.type === "button" || entry.type === "switch") {
            const item = entry.data;
            let value = await tools.getValueEntryNumber(item.entity1, true);
            if (value === null) {
              value = await tools.getValueEntryBoolean(item.entity1);
            }
            if (value === null) {
              value = true;
            }
            if (entry.role === "alexa-move-music") {
              value = hasMoveMusic(this.parent) ? this.parent.moveMusic : true;
            }
            const espresense = entry.role === "espresense.room" || entry.role === "espresense.device" ? await this.getEspresenseContent(entry.role, item) : void 0;
            if (espresense) {
              value = espresense.home;
            }
            const showIcon = entry.role === "2values" ? true : value;
            const showsName = this.screensaverShowsName();
            const showsValue = this.screensaverShowsValue();
            const valueAsText = this.screensaverShowsIndicatorText();
            if (showsName) {
              if (espresense) {
                message.displayName = espresense.text;
              } else if (entry.role === "text.states") {
                const key = value ? "true" : "false";
                const dataitem = ((_x = item.text) == null ? void 0 : _x[key]) ? (0, import_data_item.isDataItem)(item.text[key]) ? item.text[key] : item.text[key].value : null;
                const states = dataitem ? await dataitem.getCommonStates() : null;
                if (states && dataitem) {
                  const v = await dataitem.getString();
                  if (v != null && states[v]) {
                    message.displayName = (_y = this.library.getTranslation(states[v])) != null ? _y : "";
                  }
                }
              } else {
                message.displayName = this.library.getTranslation(
                  (_z = await tools.getEntryTextOnOff(item.text, !!showIcon)) != null ? _z : ""
                );
              }
            }
            if (espresense) {
              message.optionalValue = showsName ? espresense.text1 : espresense.text;
            } else if (entry.type === "switch" && !valueAsText) {
              message.optionalValue = (value != null ? value : true) ? "1" : "0";
            } else if (entry.type === "button" && !valueAsText) {
              message.optionalValue = (value != null ? value : true) ? "1" : "0";
              if ((0, import_function_and_const.isCardEntitiesType)(this.parent.card)) {
                message.optionalValue = (_A = this.library.getTranslation(await tools.getEntryTextOnOff(item.text1, !!value))) != null ? _A : message.optionalValue;
              }
            } else {
              switch (entry.role) {
                case "2values": {
                  message.optionalValue = ``;
                  const val1 = await tools.getValueEntryNumber(item.entity1);
                  const val2 = await tools.getValueEntryNumber(item.entity2);
                  const unit1 = item.entity1 && item.entity1.unit && await item.entity1.unit.getString();
                  const unit2 = item.entity2 && item.entity2.unit && await item.entity2.unit.getString();
                  if (val1 !== null && val2 !== null) {
                    message.optionalValue = String(val1) + (unit1 != null ? unit1 : "") + String(val2) + (unit2 != null ? unit2 : "");
                    if (typeof value === "number") {
                      value = (val1 + val2) / 2;
                    }
                  }
                  break;
                }
                case "4values": {
                  let val = await tools.getValueEntryString(item.entity1);
                  value = true;
                  if (val === null) {
                    value = false;
                    val = await tools.getValueEntryString(item.entity2);
                    if (val === null) {
                      value = true;
                      val = await tools.getValueEntryString(item.entity3);
                      if (val === null) {
                        value = false;
                        val = await tools.getValueEntryString(item.entity4);
                      }
                    }
                  }
                  if (val) {
                    message.optionalValue = this.library.getTranslation(val);
                  } else {
                    message.optionalValue = "";
                  }
                  break;
                }
                case import_deviceDetails2.DEVICE_PAGE_PROGRESS_ROLE: {
                  const progress = (_B = item.entity2) == null ? void 0 : _B.value;
                  message.optionalValue = String(
                    (0, import_deviceDetails2.devicePageProgressPercent)(
                      progress ? await progress.getNumber() : null,
                      progress == null ? void 0 : progress.common.min,
                      progress == null ? void 0 : progress.common.max
                    )
                  );
                  break;
                }
                default: {
                  const optionalValue = (_D = (_C = await tools.getValueEntryString(item.entity2)) != null ? _C : await tools.getEntryTextOnOff(item.text1, value)) != null ? _D : "";
                  message.optionalValue = entry.role === "textRawValue" ? optionalValue : this.library.getTranslation(optionalValue);
                }
              }
            }
            message.icon = await tools.getIconEntryValue(item.icon, showIcon, "home");
            switch (entry.role) {
              case "textNotIcon": {
                message.icon = (_E = await tools.getIconEntryValue(item.icon, showIcon, "", null, true)) != null ? _E : "";
                break;
              }
              case "iconNotText": {
                message.icon = (_F = await tools.getIconEntryValue(item.icon, showIcon, "", null, false)) != null ? _F : "";
                break;
              }
              case "battery": {
                const val = (_G = await tools.getValueEntryBoolean(item.entity3)) != null ? _G : false;
                message.icon = (_H = await tools.getIconEntryValue(item.icon, val, "", "", false)) != null ? _H : "";
                break;
              }
              case "battery.power": {
                const power = await tools.getValueEntryNumber(item.entity3);
                message.icon = (_I = await tools.getIconEntryValue(
                  item.icon,
                  power !== null && power < 0,
                  "",
                  "",
                  false
                )) != null ? _I : "";
                message.iconColor = await tools.getBatteryPowerColor(item.icon, power);
                break;
              }
              case "espresense.room":
              case "espresense.device": {
                message.icon = await tools.getIconEntryValue(
                  item.icon,
                  !!value,
                  (_J = espresense == null ? void 0 : espresense.icon) != null ? _J : ""
                );
                break;
              }
              case "combined": {
                message.icon = (_K = await tools.getIconEntryValue(item.icon, showIcon, "", null, false)) != null ? _K : "";
                const iconText = (_L = await tools.getIconEntryValue(item.icon, showIcon, "", null, true)) != null ? _L : "";
                if (valueAsText) {
                  message.optionalValue = iconText;
                } else {
                  message.icon += iconText;
                }
                break;
              }
              default: {
                const positionIcon = typeof showIcon === "number" && await ((_O = (_N = (_M = item.icon) == null ? void 0 : _M.true) == null ? void 0 : _N.value) == null ? void 0 : _O.getString()) === import_page_item_defaults.SHUTTER_POSITION_ICON;
                message.icon = (_Q = await tools.getIconEntryValue(
                  item.icon,
                  positionIcon ? showIcon : !!showIcon,
                  "",
                  null,
                  (_P = !(0, import_function_and_const.isCardEntitiesType)(this.parent.card) && !this.parent.card.startsWith("screens")) != null ? _P : false
                )) != null ? _Q : "";
              }
            }
            const additionalId = entry.data.additionalId ? await entry.data.additionalId.getString() : "";
            (_R = message.iconColor) != null ? _R : message.iconColor = await tools.getIconEntryColor(item.icon, value != null ? value : true, import_Color.Color.HMIOn);
            if (entry.type === "button" && entry.data.confirm) {
              if (this.confirmClick === "unlock") {
                const newValue = (_S = await entry.data.confirm.getObject()) != null ? _S : await entry.data.confirm.getString();
                if (newValue) {
                  const text = typeof newValue === "object" ? newValue.text : newValue;
                  if ((0, import_function_and_const.isCardEntitiesType)(this.parent.card)) {
                    if (text) {
                      message.optionalValue = text;
                    }
                  } else if ((0, import_function_and_const.isCardGridType)(this.parent.card)) {
                    if (typeof newValue === "string" && text) {
                      message.icon = import_icon_mapping.Icons.GetIcon(text);
                    } else {
                      if (typeof newValue === "object") {
                        if (newValue.icon) {
                          message.icon = import_icon_mapping.Icons.GetIcon(newValue.icon);
                        }
                        if (newValue.color) {
                          let color = import_Color.Color.White;
                          if (import_Color.Color.isRGB(newValue.color)) {
                            color = newValue.color;
                          } else if (import_Color.Color.isHex(newValue.color)) {
                            color = import_Color.Color.ConvertHexToRgb(newValue.color);
                          }
                          message.iconColor = String(import_Color.Color.rgb_dec565(color));
                        }
                      }
                    }
                  }
                }
                this.confirmClick = Date.now();
              } else {
                this.confirmClick = "lock";
              }
            }
            if (valueAsText && !espresense) {
              const own = (_T = await tools.getEntryTextOnOff(item.text, true)) != null ? _T : "";
              if (own !== "") {
                message.optionalValue = own;
              }
            }
            return tools.getPayloadRemoveTilde(
              entry.type,
              message.intNameEntity + additionalId,
              message.icon,
              message.iconColor,
              showsName ? (_U = message.displayName) != null ? _U : "" : "",
              !showsValue ? "" : valueAsText ? (0, import_headline_font.cutToUtf8Bytes)(message.optionalValue, SCREENSAVER_INDICATOR_TEXT_MAX_BYTES) : message.optionalValue
            );
          }
          break;
        }
        case "input_sel": {
          const item = entry.data;
          message.type = "input_sel";
          let value = (_V = await tools.getValueEntryNumber(item.entityInSel)) != null ? _V : await tools.getValueEntryBoolean(item.entityInSel);
          if (entry.role === "alexa-speaker") {
            value = this.parent.currentItem === this.parent.items[0];
          }
          message.icon = await tools.getIconEntryValue(item.icon, !!(value != null ? value : true), "gesture-tap-button");
          message.iconColor = (_W = await tools.getIconEntryColor(item.icon, !!(value != null ? value : true), import_Color.Color.HMIOff)) != null ? _W : import_Color.Color.HMIOn;
          message.displayName = await tools.getHeadlineText(
            item,
            (_X = message.displayName) != null ? _X : "",
            (text) => this.library.getTranslation(text)
          );
          message.optionalValue = this.library.getTranslation(
            (_Y = await tools.getEntryTextOnOff(item.text, !!(value != null ? value : true), true)) != null ? _Y : "PRESS"
          );
          return tools.getItemMesssage(message);
          break;
        }
        case "fan":
          {
            if (entry.type === "fan") {
              const item = entry.data;
              message.type = "fan";
              const value = (_Z = await tools.getValueEntryBoolean(item.entity1)) != null ? _Z : null;
              message.displayName = await tools.getHeadlineText(
                item,
                (__ = message.displayName) != null ? __ : "",
                (text) => this.library.getTranslation(text)
              );
              message.icon = (_$ = await tools.getIconEntryValue(item.icon, value, "")) != null ? _$ : "";
              message.iconColor = (_aa = await tools.getIconEntryColor(item.icon, value, import_Color.Color.HMIOn)) != null ? _aa : "";
              return tools.getPayloadRemoveTilde(
                message.type,
                message.intNameEntity,
                message.icon,
                message.iconColor,
                message.displayName,
                value ? "1" : "0"
              );
            }
          }
          break;
        /**
         * 3 Funktionen
         * 1. Countdown
         * 2. Wecker stellen
         * 3. Countdown anzeigen
         */
        case "timer": {
          if (entry.type === "timer") {
            const item = entry.data;
            message.type = "timer";
            const { opt, on } = await this.getTimerListValue(item);
            const s = ((_ba = this.tempData) == null ? void 0 : _ba.role) !== "ss-timer" && item.setValue2 && await item.setValue2.getNumber();
            const v = typeof s === "number" ? s > 1 : on;
            {
              message.iconColor = await tools.getIconEntryColor(item.icon, v, import_Color.Color.White);
              message.icon = await tools.getIconEntryValue(item.icon, v, "gesture-tap-button");
              if (entry.useValue) {
                const text = await this.drawTimerIconText(item);
                if (text !== void 0) {
                  message.icon = text + await this.timerIconTextSuffix(entry, text);
                }
              }
              message.optionalValue = this.library.getTranslation(
                (_ca = await tools.getEntryTextOnOff(item.text, on)) != null ? _ca : opt
              );
              message.displayName = await tools.getHeadlineText(
                item,
                (_da = message.displayName) != null ? _da : "",
                (text) => this.library.getTranslation(text)
              );
              return tools.getPayloadRemoveTilde(
                message.type,
                message.intNameEntity,
                message.icon,
                message.iconColor,
                message.displayName,
                message.optionalValue
              );
            }
          }
          break;
        }
        case "empty":
          {
            return tools.getPayloadRemoveTilde("", "delete", "", "", "", "");
          }
          break;
      }
    }
    this.log.warn(
      `Something went wrong on ${this.id} type: ${this.config && this.config.type} role: ${this.dataItems && this.dataItems.role} dataitems.type: ${this.dataItems && this.dataItems.type}!`
    );
    return "~~~~~";
  }
  getDetailPayload(message) {
    var _a;
    this.triggerParent = false;
    if (!message.type) {
      return "";
    }
    switch (message.type) {
      case "2Sliders": {
        let result = {
          type: "2Sliders",
          icon: "",
          entityName: "test",
          slidersColor: "disable",
          buttonState: "disable",
          slider1Pos: "disable",
          slider2Pos: "disable",
          hueMode: false,
          hue_translation: "",
          slider2Translation: "",
          slider1Translation: "",
          popup: false
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          (_a = result.icon) != null ? _a : "",
          result.slidersColor,
          result.buttonState === "disable" ? "disable" : result.buttonState ? "1" : "0",
          String(result.slider1Pos),
          String(result.slider2Pos),
          result.hueMode ? "enable" : "disable",
          result.hue_translation,
          result.slider2Translation,
          result.slider1Translation,
          result.popup ? "enable" : "disable"
        );
        break;
      }
      case "insel": {
        let result = {
          type: "insel",
          entityName: "",
          headline: "",
          textColor: String(import_Color.Color.rgb_dec565(import_Color.Color.White)),
          currentState: "",
          list: ""
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail2",
          result.entityName,
          "",
          result.textColor,
          result.headline,
          result.currentState,
          result.list
        );
        break;
      }
      case "popupThermo": {
        let result = {
          type: "popupThermo",
          entityName: "",
          headline: "",
          currentState: "",
          list: ""
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          result.headline,
          result.entityName,
          result.currentState,
          result.list
        );
        break;
      }
      case "popupFan": {
        let result = {
          type: "popupFan",
          entityName: "",
          icon: "",
          iconColor: "",
          buttonstate: "",
          slider1: "",
          slider1Max: "",
          speedText: "",
          mode: "",
          modeList: ""
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          result.icon,
          result.iconColor,
          result.buttonstate,
          result.slider1,
          result.slider1Max,
          result.speedText,
          result.mode,
          result.modeList
        );
        break;
      }
      case "popupTimer": {
        let result = {
          type: "popupTimer",
          entityName: "",
          iconColor: "",
          minutes: "",
          seconds: "",
          editable: "0",
          action1: "",
          action2: "",
          action3: "",
          text1: "",
          text2: "",
          text3: ""
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          "",
          result.iconColor,
          result.entityName,
          result.minutes,
          result.seconds,
          result.editable,
          result.action1,
          result.action2,
          result.action3,
          result.text1,
          result.text2,
          result.text3
        );
        break;
      }
      case "popupShutter": {
        let result = {
          type: "popupShutter",
          entityName: "",
          pos1: "",
          text2: "",
          pos1text: "",
          icon: "",
          iconL1: "",
          iconM1: "",
          iconR1: "",
          statusL1: "disable",
          statusM1: "disable",
          statusR1: "disable",
          pos2text: "",
          iconL2: "",
          iconM2: "",
          iconR2: "",
          statusL2: "disable",
          statusM2: "disable",
          statusR2: "disable",
          pos2: "disable"
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          result.pos1,
          result.text2,
          result.pos1text,
          result.icon,
          result.iconL1,
          result.iconM1,
          result.iconR1,
          result.statusL1,
          result.statusM1,
          result.statusR1,
          result.pos2text,
          result.iconL2,
          result.iconM2,
          result.iconR2,
          result.statusL2,
          result.statusM2,
          result.statusR2,
          result.pos2
        );
      }
      case "popupShutter2": {
        let result = {
          type: "popupShutter2",
          entityName: "",
          pos1: "",
          text2: "",
          pos1text: "",
          icon: "",
          iconT1: "",
          iconM1: "",
          iconB1: "",
          statusT1: "disable",
          statusM1: "disable",
          statusB1: "disable",
          iconT2: "",
          iconT2Color: "",
          iconT2Enable: "disable",
          iconM2: "",
          iconM2Color: "",
          iconM2Enable: "disable",
          iconB2: "",
          iconB2Color: "",
          iconB2Enable: "disable",
          shutterTyp: "shutter",
          shutterClosedIsZero: this.adapter.config.shutterClosedIsZero ? "1" : "0"
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          result.pos1,
          result.text2,
          result.pos1text,
          result.icon,
          result.iconT1,
          result.iconM1,
          result.iconB1,
          result.statusT1,
          result.statusM1,
          result.statusB1,
          result.iconT2,
          result.iconT2Color,
          result.iconT2Enable,
          result.iconM2,
          result.iconM2Color,
          result.iconM2Enable,
          result.iconB2,
          result.iconB2Color,
          result.iconB2Enable,
          result.shutterTyp,
          result.shutterClosedIsZero
        );
      }
      case "popupSlider": {
        let result = {
          type: "popupSlider",
          entityName: "",
          tSlider1: "",
          tIconS1M: "",
          tIconS1P: "",
          hSlider1CurVal: "",
          hSlider1MinVal: "",
          hSlider1MaxVal: "",
          hSlider1ZeroVal: "",
          hSlider1Step: "",
          hSlider1Visibility: "disable",
          tSlider2: "",
          tIconS2M: "",
          tIconS2P: "",
          hSlider2CurVal: "",
          hSlider2MinVal: "",
          hSlider2MaxVal: "",
          hSlider2ZeroVal: "",
          hSlider2Step: "",
          hSlider2Visibility: "disable",
          tSlider3: "",
          tIconS3M: "",
          tIconS3P: "",
          hSlider3CurVal: "",
          hSlider3MinVal: "",
          hSlider3MaxVal: "",
          hSlider3ZeroVal: "",
          hSlider3Step: "",
          hSlider3Visibility: "disable"
        };
        result = {
          ...result,
          ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== void 0))
        };
        return tools.getPayloadRemoveTilde(
          "entityUpdateDetail",
          result.entityName,
          result.tSlider1,
          result.tIconS1M,
          result.tIconS1P,
          result.hSlider1CurVal,
          result.hSlider1MinVal,
          result.hSlider1MaxVal,
          result.hSlider1ZeroVal,
          result.hSlider1Step,
          result.hSlider1Visibility,
          result.tSlider2,
          result.tIconS2M,
          result.tIconS2P,
          result.hSlider2CurVal,
          result.hSlider2MinVal,
          result.hSlider2MaxVal,
          result.hSlider2ZeroVal,
          result.hSlider2Step,
          result.hSlider2Visibility,
          result.tSlider3,
          result.tIconS3M,
          result.tIconS3P,
          result.hSlider3CurVal,
          result.hSlider3MinVal,
          result.hSlider3MaxVal,
          result.hSlider3ZeroVal,
          result.hSlider3Step,
          result.hSlider3Visibility
        );
      }
    }
    return "";
  }
  async isEnabled() {
    var _a, _b, _c;
    if (this.config && this.dataItems) {
      const entry = this.dataItems;
      if ((_a = entry.data) == null ? void 0 : _a.enabled) {
        if (((_b = this.config) == null ? void 0 : _b.role) === "isDismissiblePerEvent") {
          if ((_c = this.tempData) == null ? void 0 : _c.isDismissiblePerEvent) {
            return false;
          }
        }
        const val = await tools.getEnabled(entry.data.enabled);
        return val != null ? val : true;
      }
    }
    return true;
  }
  async onStateChange(_dp, _state) {
    var _a, _b, _c, _d;
    if (((_a = this.tempData) == null ? void 0 : _a.role) === "timer") {
      await this.onInternalTimerState(_dp, _state.new.val);
    }
    this.notifyClockSource();
    if (_state.old.val !== _state.new.val) {
      if (((_b = this.config) == null ? void 0 : _b.role) === "isDismissiblePerEvent") {
        if ((_d = (_c = this.dataItems) == null ? void 0 : _c.data) == null ? void 0 : _d.enabled) {
          if (Array.isArray(this.dataItems.data.enabled)) {
            let found = false;
            for (const en of this.dataItems.data.enabled) {
              if (en && "dp" in en.options && en.options.dp === _dp) {
                found = true;
              }
            }
            if (found) {
              const val = await tools.getEnabled(this.dataItems.data.enabled);
              if (!val) {
                this.tempData = { ...this.tempData, isDismissiblePerEvent: false };
              }
            }
          } else {
            const en = this.dataItems.data.enabled;
            if ("dp" in en.options && en.options.dp === _dp) {
              const val = await tools.getEnabled(en);
              if (!val) {
                this.tempData = { ...this.tempData, isDismissiblePerEvent: false };
              }
            }
          }
        }
      }
    }
  }
  getGlobalDismissibleID() {
    var _a, _b;
    if (((_a = this.config) == null ? void 0 : _a.role) === "isDismissiblePerEvent") {
      return ((_b = this.config) == null ? void 0 : _b.dismissibleIDGlobal) || null;
    }
    return null;
  }
  setDismissiblePerEvent() {
    var _a;
    if (((_a = this.config) == null ? void 0 : _a.role) === "isDismissiblePerEvent") {
      this.tempData = { ...this.tempData, isDismissiblePerEvent: true };
    }
  }
  /**
   * @returns true when this item uses the timer of the screensaver
   */
  get usesScreensaverTimer() {
    var _a;
    return ((_a = this.tempData) == null ? void 0 : _a.role) === "ss-timer";
  }
  /**
   * Only a real countdown can be the source of the screensaver: counted here, or outside with a STATUS.
   *
   * @returns true when it is one
   */
  isCountdownSource() {
    var _a, _b, _c, _d;
    return ((_a = this.tempData) == null ? void 0 : _a.role) === "timer" || ((_b = this.tempData) == null ? void 0 : _b.role) === "ex-timer" && ((_c = this.dataItems) == null ? void 0 : _c.type) === "timer" && !!((_d = this.dataItems.data) == null ? void 0 : _d.setValue2);
  }
  /**
   * Keeps this item while its page is not shown and reports its changes.
   *
   * @param listener called on every change, must not throw
   */
  async useAsClockTimerSource(listener) {
    this.clockSourceListeners.add(listener);
    this.parent.basePanel.persistentPageItems[this.id] = this;
    await this.controller.statesControler.activateTrigger(this);
  }
  /**
   * @param listener as given to {@link useAsClockTimerSource}
   */
  removeClockTimerSource(listener) {
    this.clockSourceListeners.delete(listener);
  }
  notifyClockSource() {
    this.clockSourceListeners.forEach((listener) => listener());
  }
  /**
   * @returns the countdown for the screensaver
   */
  async getCountdownView() {
    var _a, _b, _c, _d, _e, _f;
    const data = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? this.dataItems.data : void 0;
    if (((_b = this.tempData) == null ? void 0 : _b.role) === "timer") {
      const seconds2 = this.internalSeconds();
      const base = { remainingMs: seconds2 * 1e3, canStart: true, canStop: true };
      switch (this.tempData.status) {
        case "run":
          return { ...base, status: "running", endTs: this.tempData.endTs };
        case "expired":
          return { ...base, status: "expired" };
        default:
          return { ...base, status: this.tempData.status === "pause" && seconds2 > 0 ? "paused" : "off" };
      }
    }
    const status = (data == null ? void 0 : data.setValue2) ? await data.setValue2.getNumber() : null;
    const seconds = data ? (0, import_screensaver_timer.timerSecondsOf)(await this.getTimerActual(data), (_d = (_c = data.entity1) == null ? void 0 : _c.value) == null ? void 0 : _d.common.unit) : 0;
    const view = {
      remainingMs: seconds * 1e3,
      canStart: !!((_e = data == null ? void 0 : data.setValue2) == null ? void 0 : _e.writeable) && !!data && !!this.getTimerWriteState(data),
      canStop: !!((_f = data == null ? void 0 : data.setValue2) == null ? void 0 : _f.writeable)
    };
    if (status === 2) {
      return { ...view, status: seconds > 0 ? "running" : "expired" };
    }
    return { ...view, status: status === 1 && seconds > 0 ? "paused" : "off" };
  }
  /**
   * @param seconds duration
   * @returns true when the item was told to start
   */
  async startAsClockTimerSource(seconds) {
    const view = await this.getCountdownView();
    if (seconds <= 0 || view.status !== "off" || !view.canStart) {
      return false;
    }
    await this.onCommand("timer-start", (0, import_screensaver_timer.timerClockText)(seconds));
    await this.onCommand("timer-begin", "");
    return true;
  }
  /**
   * @returns true when the item was told to stop
   */
  async stopAsClockTimerSource() {
    const view = await this.getCountdownView();
    if (view.status === "off" || !view.canStop) {
      return false;
    }
    await this.onCommand(view.status === "expired" ? "timer-finish" : "timer-clear", "");
    return true;
  }
  /**
   * The internal timer is up and listens to its SET and STATUS, also while its page was never shown. It does not
   * count after a restart: a STATUS left over from before is corrected.
   */
  async activateControlledTimer() {
    await this.controller.statesControler.activateTrigger(this);
    await this.mirrorInternalStatus();
  }
  /**
   * @returns the STATUS that fits the internal timer: 2 also while expired - the external timer says the same with
   * ACTUAL 0 at STATUS 2, and it stays so until finish
   */
  internalStatusValue() {
    var _a;
    switch ((_a = this.tempData) == null ? void 0 : _a.status) {
      case "run":
      case "expired":
        return 2;
      case "pause":
        return this.tempData.value > 0 ? 1 : 0;
      default:
        return 0;
    }
  }
  /**
   * Writes STATUS only when it differs. The state of the timer is changed before, so the echo of this write is the
   * value {@link onInternalStatus} expects and does nothing.
   */
  async mirrorInternalStatus() {
    var _a, _b;
    const status = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? (_b = this.dataItems.data) == null ? void 0 : _b.setValue2 : void 0;
    if ((status == null ? void 0 : status.writeable) && await status.getNumber() !== this.internalStatusValue()) {
      await status.setState(this.internalStatusValue());
    }
  }
  /**
   * After every change of the internal timer: STATUS, source of the screensaver and popup follow.
   */
  async onInternalTimerChanged() {
    await this.mirrorInternalStatus();
    this.notifyClockSource();
    await this.drawTimer();
  }
  /**
   * Something other than the time changed: at once the popup or the line of the list, whichever is visible.
   */
  async drawTimer() {
    if (this.lastPopupType) {
      await this.onStateTrigger();
    } else if (!this.parent.sleep && this.parent.getVisibility()) {
      await this.parent.onStateTriggerSuperDoNotOverride("timer", this);
    }
  }
  /**
   * One second of the ticker of the page.
   *
   * @returns true when the line of the list has to show more than a new time
   */
  async onTimerTick() {
    var _a, _b, _c, _d;
    let changed = false;
    if (((_a = this.tempData) == null ? void 0 : _a.role) === "ss-timer") {
      const access = await ((_b = this.parent.basePanel.screenSaver) == null ? void 0 : _b.getClockTimerAccess());
      changed = (access == null ? void 0 : access.selection.status) !== this.tempData.lastStatus;
    } else if (((_c = this.tempData) == null ? void 0 : _c.role) === "alexa-timer") {
      const before = this.tempData.lastStatus;
      changed = ((_d = await this.getAlexaTimerAccess()) == null ? void 0 : _d.selection.status) !== before;
    }
    if (this.lastPopupType) {
      await this.onStateTrigger();
      return false;
    }
    return changed;
  }
  /**
   * Starts or continues the internal timer; with no time left it starts from SET. Nothing to count: nothing happens,
   * the first tick would report a finished timer.
   */
  async startInternalTimer() {
    var _a, _b;
    const data = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? this.dataItems.data : void 0;
    if (!(this.tempData.value > 0) && ((_b = data == null ? void 0 : data.entity1) == null ? void 0 : _b.set)) {
      this.tempData.value = (0, import_screensaver_timer.timerSecondsOf)(await data.entity1.set.getNumber(), data.entity1.set.common.unit);
    }
    if (!(this.tempData.value > 0)) {
      await this.mirrorInternalStatus();
      return;
    }
    this.tempData.status = "run";
    this.tempData.endTs = Date.now() + this.tempData.value * 1e3;
    this.scheduleInternalEnd();
    await this.onInternalTimerChanged();
  }
  /**
   * @returns the time of the internal timer: while it runs out of its end - as every other view of this timer does
   */
  internalSeconds() {
    var _a, _b;
    if (((_a = this.tempData) == null ? void 0 : _a.status) === "run" && this.tempData.endTs) {
      return Math.max(0, Math.ceil((this.tempData.endTs - Date.now()) / 1e3));
    }
    return Number((_b = this.tempData) == null ? void 0 : _b.value) || 0;
  }
  clearInternalEnd() {
    if (this.timeouts.internalEnd) {
      this.adapter.clearTimeout(this.timeouts.internalEnd);
      this.timeouts.internalEnd = void 0;
    }
  }
  /**
   * The end of the internal timer, also while nothing of it is visible: no counting in between.
   */
  scheduleInternalEnd() {
    this.clearInternalEnd();
    const wait = Math.min(this.tempData.endTs - Date.now(), 864e5);
    this.timeouts.internalEnd = this.adapter.setTimeout(
      () => {
        this.timeouts.internalEnd = void 0;
        this.onInternalEnd().catch((err) => this.log.warn(`${this.name}: timer: ${String(err)}`));
      },
      Math.max(0, wait)
    );
  }
  async onInternalEnd() {
    var _a;
    if (this.unload || ((_a = this.tempData) == null ? void 0 : _a.status) !== "run") {
      return;
    }
    if (this.internalSeconds() > 0) {
      this.scheduleInternalEnd();
      return;
    }
    this.tempData.value = 0;
    this.tempData.status = "expired";
    if (this.dataItems && this.dataItems.type == "timer" && this.dataItems.data) {
      this.dataItems.data.setValue1 && await this.dataItems.data.setValue1.setStateTrue();
    }
    await this.onInternalTimerChanged();
  }
  /**
   * A state of the channel of an internal timer changed.
   *
   * @param dp state id
   * @param val new value
   */
  async onInternalTimerState(dp, val) {
    var _a, _b, _c, _d;
    const data = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? this.dataItems.data : void 0;
    const isState = (item) => !!item && "dp" in item.options && item.options.dp === dp;
    if (isState(data == null ? void 0 : data.setValue2)) {
      await this.onInternalStatus(Number(val));
    } else if (isState((_b = data == null ? void 0 : data.entity1) == null ? void 0 : _b.set)) {
      await this.onInternalSet(val, (_d = (_c = data == null ? void 0 : data.entity1) == null ? void 0 : _c.set) == null ? void 0 : _d.common.unit);
    }
  }
  /**
   * STATUS from outside: 2 starts or continues, 1 pauses, 0 cancels. The value of this timer already: nothing to do
   * (that also is the echo of an own write). What can not be done is answered with the value that is true.
   *
   * @param value new value
   */
  async onInternalStatus(value) {
    if (value === this.internalStatusValue()) {
      return;
    }
    if (value === 2) {
      await this.onCommand("timer-begin", "");
    } else if (value === 1 && this.tempData.status === "run") {
      await this.onCommand("timer-pause", "");
    } else if (value === 0) {
      await this.onCommand("timer-clear", "");
    } else {
      await this.mirrorInternalStatus();
    }
  }
  /**
   * SET from outside: sets the time, a running timer goes on with it, a standing one does not start. 0 cancels.
   *
   * @param val new value
   * @param unit common.unit of SET
   */
  async onInternalSet(val, unit) {
    if (this.tempData.ownSet !== void 0 && this.tempData.ownSet === val) {
      this.tempData.ownSet = void 0;
      return;
    }
    this.tempData.ownSet = void 0;
    const seconds = (0, import_screensaver_timer.timerSecondsOf)(typeof val === "number" ? val : Number(val), unit);
    if (seconds <= 0) {
      await this.onCommand("timer-clear", "");
      return;
    }
    this.tempData.value = seconds;
    if (this.tempData.status === "run") {
      this.tempData.endTs = Date.now() + seconds * 1e3;
      this.scheduleInternalEnd();
    } else if (this.tempData.status === "expired") {
      this.tempData.status = "stop";
    }
    await this.onInternalTimerChanged();
  }
  /**
   * The timer of the screensaver of this panel; changes of its states update this item from now on.
   *
   * @returns undefined when there is none, the panel is told once
   */
  async getScreensaverTimer() {
    var _a, _b;
    const panel = this.parent.basePanel;
    const saver = panel.screenSaver;
    if (saver !== this.clockTimerSaver) {
      (_a = this.clockTimerSaver) == null ? void 0 : _a.removeClockTimerListener(this.onClockTimerChange);
      saver == null ? void 0 : saver.addClockTimerListener(this.onClockTimerChange);
      this.clockTimerSaver = saver;
    }
    const access = await (saver == null ? void 0 : saver.getClockTimerAccess());
    if (!access && !panelsWarnedAboutClockTimer.has(panel)) {
      panelsWarnedAboutClockTimer.add(panel);
      this.log.warn(
        `${this.name}: 'use the timer of the screensaver' is set, but the screensaver of panel '${panel.friendlyName || panel.name}' has no complete timer. The item stays without buttons.`
      );
    }
    this.tempData.lastStatus = access == null ? void 0 : access.selection.status;
    this.parent.setTimerTick(this, (_b = access == null ? void 0 : access.ticking) != null ? _b : false);
    return access;
  }
  onClockTimerChange = () => {
    this.refreshClockTimer().catch((err) => this.log.warn(`${this.name}: timer: ${String(err)}`));
  };
  /**
   * The timer of the Echo device of this item, in the form the timer of the screensaver has; changes of the device
   * update this item from now on.
   *
   * @returns undefined without a device
   */
  async getAlexaTimerAccess() {
    var _a;
    const config = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? this.dataItems.alexaTimer : void 0;
    if (!config) {
      return void 0;
    }
    const timer = await this.useAlexaTimer(config);
    const view = timer.getView();
    const now = Date.now();
    const memory = /* @__PURE__ */ new Map([["alexa", (0, import_screensaver_timer.stepTimerItem)(void 0, view).memory]]);
    const selection = (0, import_screensaver_timer.selectTimer)(memory, now);
    const access = {
      selection,
      ticking: (0, import_screensaver_timer.nextTimerWakeMs)(memory, selection, false, now) !== void 0,
      canStart: view.status === "off" && view.canStart,
      canStop: view.status !== "off" && view.canStop
    };
    this.tempData.lastStatus = selection.status;
    this.parent.setTimerTick(this, access.ticking);
    return access;
  }
  /**
   * The timer of the Echo device of this item ({@link alexaTimer}), changes of the device update this item from now on.
   * With `followMedia` the device is the one the media page currently controls: after a change the listener moves
   * from the timer of the old device to the one of the new device.
   *
   * @param config `alexaTimer` of the item
   * @returns the timer, its states are read
   */
  async useAlexaTimer(config) {
    const device = config.followMedia && echoDeviceOf(getMediaDeviceIdent(this.parent)) || config;
    if (this.alexaTimer && this.alexaTimer.deviceId !== `${device.instance}.Echo-Devices.${device.serial}`) {
      this.alexaTimer.removeListener(this.onClockTimerChange);
      this.alexaTimer = void 0;
      this.scheduleTimerIconRedraw(void 0);
    }
    if (!this.alexaTimer) {
      this.alexaTimer = this.controller.alexaTimers.get(device);
      this.alexaTimer.addListener(this.onClockTimerChange);
    }
    const timer = this.alexaTimer;
    await timer.ready;
    return timer;
  }
  /**
   * The remaining time a timer item with `useValue` shows instead of its icon, see {@link timerIconText}. The page
   * is sent as a whole only, so it is not redrawn by the ticker of the page each second but once the shown text
   * changes ({@link scheduleTimerIconRedraw}); an open popup keeps the ticker.
   *
   * @param item data of the item
   * @returns the text, undefined = icon
   */
  async drawTimerIconText(item) {
    var _a, _b, _c, _d;
    let selection;
    let timed = true;
    switch ((_a = this.tempData) == null ? void 0 : _a.role) {
      case "alexa-timer":
      case "ss-timer": {
        selection = (_b = await this.getSharedTimerAccess()) == null ? void 0 : _b.selection;
        break;
      }
      case "timer": {
        const endTs = Number(this.tempData.endTs) || 0;
        selection = this.tempData.status === "run" && endTs > 0 ? { status: "running", remainingMs: endTs - Date.now() } : void 0;
        break;
      }
      case "ex-timer": {
        timed = false;
        const seconds = (0, import_screensaver_timer.timerSecondsOf)(await this.getTimerActual(item), (_d = (_c = item.entity1) == null ? void 0 : _c.value) == null ? void 0 : _d.common.unit);
        const status = item.setValue2 ? await item.setValue2.getNumber() : null;
        selection = seconds > 0 && (typeof status !== "number" || status === 2) ? { status: "running", remainingMs: seconds * 1e3 } : void 0;
        break;
      }
    }
    const text = timerIconText(selection);
    this.parent.setTimerTick(this, false);
    this.scheduleTimerIconRedraw(
      text !== void 0 && timed && selection ? (0, import_screensaver_timer.nextTextChangeMs)(Math.max(1, selection.remainingMs)) : void 0
    );
    return text;
  }
  /**
   * The font of the remaining time in the icon field - decided only here. The toolbar item of a media page takes that
   * of the clock. On the tiles the font of the item, as items with value instead of icon (textNotIcon) show their
   * value (the text size of the admin, without one the font of the HMI) - but from `100.0` on (5 characters, also
   * `1000` and more) the tile is too narrow for it, then the font of the clock as well.
   *
   * @param entry the timer item
   * @param text the shown remaining time ({@link timerIconText})
   * @returns `¬<font>`, or '' for the font of the HMI
   */
  async timerIconTextSuffix(entry, text) {
    var _a, _b;
    const small = ((_a = entry.alexaTimer) == null ? void 0 : _a.followMedia) || Number(text) >= TILE_SMALL_FROM_MINUTES;
    const size = small ? MEDIA_TIMER_TEXT_SIZE : ((_b = entry.data.icon) == null ? void 0 : _b.textSize) ? await entry.data.icon.textSize.getNumber() : null;
    return size != null ? `\xAC${size}` : "";
  }
  /**
   * Next redraw of the page for the remaining time a timer item shows instead of its icon; replaces the one waiting
   * so far. The page draws the item again, which schedules the next one.
   *
   * @param waitMs ms until the shown text changes, undefined = no redraw (no running timer, popup open, device change)
   */
  scheduleTimerIconRedraw(waitMs) {
    const waiting = this.timeouts[TIMER_ICON_TIMEOUT];
    if (waiting) {
      this.adapter.clearTimeout(waiting);
      this.timeouts[TIMER_ICON_TIMEOUT] = void 0;
    }
    if (waitMs === void 0 || this.unload) {
      return;
    }
    this.timeouts[TIMER_ICON_TIMEOUT] = this.adapter.setTimeout(() => {
      this.timeouts[TIMER_ICON_TIMEOUT] = void 0;
      if (this.unload || this.adapter.unload || this.lastPopupType || this.parent.sleep || !this.parent.getVisibility()) {
        return;
      }
      void this.parent.onStateTriggerSuperDoNotOverride("timer", this).catch((err) => this.log.warn(`${this.name}: timer: ${String(err)}`));
    }, waitMs + 1);
  }
  /**
   * The alarm of the Echo device of this item in the form of the alarm clock mode (`ex-alarm`); changes of the alarms
   * update this item from now on. A fixed alarm that does not exist is told once in the log.
   *
   * @returns the alarm, its time and what the popup may do
   */
  async getAlexaAlarmView() {
    var _a, _b, _c;
    const none = { entry: void 0, hour: 0, minute: 0, status: void 0, canStatus: false, canSet: false };
    const config = ((_a = this.dataItems) == null ? void 0 : _a.type) === "timer" ? this.dataItems.alexaTimer : void 0;
    if (!config) {
      return none;
    }
    if (!this.alexaAlarms) {
      this.alexaAlarms = this.controller.alexaTimers.getAlarms(config);
      this.alexaAlarms.addListener(this.onClockTimerChange);
      await this.alexaAlarms.ready;
    }
    const selection = this.alexaAlarms.select(config.alarmId);
    if (selection.missing && !this.alexaAlarmMissingWarned) {
      this.alexaAlarmMissingWarned = true;
      this.log.warn(
        `${this.name}: the Alexa alarm '${(_b = config.alarmId) != null ? _b : ""}' of ${this.alexaAlarms.prefix}* does not exist (any more) - the item stays without buttons.`
      );
    }
    const entry = selection.entry;
    if (!entry) {
      return none;
    }
    const fixed = config.alarmId !== void 0;
    const past = (0, import_alexa_alarm.isPastSingleAlarm)(entry, Date.now());
    const clock = (_c = (0, import_alexa_alarm.alarmClockTime)(entry)) != null ? _c : { hour: 0, minute: 0 };
    return {
      entry,
      ...clock,
      status: entry.enabled ? 2 : 0,
      canStatus: entry.enabled || fixed && !past,
      canSet: fixed && !entry.enabled && !past
    };
  }
  /**
   * @returns the timer an item of the screensaver or of an Echo device shows, undefined for other timers
   */
  async getSharedTimerAccess() {
    var _a;
    return ((_a = this.tempData) == null ? void 0 : _a.role) === "alexa-timer" ? this.getAlexaTimerAccess() : this.getScreensaverTimer();
  }
  /**
   * Draws the popup or the line of the list again, whichever is visible.
   */
  async refreshClockTimer() {
    if (!this.unload && !this.adapter.unload) {
      await this.drawTimer();
    }
  }
  /**
   * @param item data of the item
   * @returns where a time set in the popup goes: SET, without a writeable SET a writeable ACTUAL
   */
  getTimerWriteState(item) {
    var _a, _b;
    const entity = item.entity1;
    return ((_a = entity == null ? void 0 : entity.set) == null ? void 0 : _a.writeable) ? entity.set : ((_b = entity == null ? void 0 : entity.value) == null ? void 0 : _b.writeable) ? entity.value : void 0;
  }
  /**
   * @param item data of the item
   * @returns the value of ACTUAL, 0 without it
   */
  async getTimerActual(item) {
    var _a;
    return (_a = item.entity1 && item.entity1.value && await tools.getValueEntryNumber(item.entity1)) != null ? _a : 0;
  }
  /**
   * @param item data of the item
   * @returns the text of the list and whether the timer counts as on
   */
  async getTimerListValue(item) {
    var _a, _b, _c, _d, _e;
    switch ((_a = this.tempData) == null ? void 0 : _a.role) {
      case "alexa-timer":
      case "ss-timer": {
        const selection = (_b = await this.getSharedTimerAccess()) == null ? void 0 : _b.selection;
        return {
          opt: (0, import_screensaver_timer.timerClockText)(Math.ceil(((_c = selection == null ? void 0 : selection.remainingMs) != null ? _c : 0) / 1e3)),
          on: !!selection && selection.status !== "off"
        };
      }
      case "timer": {
        const seconds = this.internalSeconds();
        this.parent.setTimerTick(this, this.tempData.status === "run");
        return { opt: (0, import_screensaver_timer.timerClockText)(seconds), on: seconds > 0 || this.tempData.status === "expired" };
      }
      case "ex-timer": {
        const seconds = (0, import_screensaver_timer.timerSecondsOf)(await this.getTimerActual(item), (_e = (_d = item.entity1) == null ? void 0 : _d.value) == null ? void 0 : _e.common.unit);
        return { opt: (0, import_screensaver_timer.timerClockText)(seconds), on: seconds > 0 };
      }
      case "ex-alarm": {
        const value = await this.getTimerActual(item);
        const { hour, minute } = (0, import_screensaver_timer.alarmClockOf)(value);
        return {
          opt: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
          on: value > 0
        };
      }
      case "alexa-alarm": {
        const { entry, hour, minute } = await this.getAlexaAlarmView();
        return {
          opt: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
          on: !!(entry == null ? void 0 : entry.enabled)
        };
      }
      default: {
        return { opt: "", on: await this.getTimerActual(item) !== 0 };
      }
    }
  }
  /**
   * @param item data of the item
   * @returns what the popup of a timer shows
   */
  async getTimerPopupState(item) {
    var _a, _b, _c, _d, _e, _f;
    const none = { editable: false, buttons: [void 0, void 0, void 0] };
    const statusValue = item.setValue2 ? (_a = await item.setValue2.getNumber()) != null ? _a : 0 : void 0;
    const external = {
      status: statusValue,
      canStatus: !!((_b = item.setValue2) == null ? void 0 : _b.writeable),
      canSet: !!this.getTimerWriteState(item)
    };
    const role = (_c = this.tempData) == null ? void 0 : _c.role;
    switch (role) {
      case "alexa-timer":
      case "ss-timer": {
        const access = await this.getSharedTimerAccess();
        if (!access) {
          return { on: false, ...(0, import_screensaver_timer.timerPopupFields)(0), ...none };
        }
        const running = access.selection.status !== "off";
        const seconds = running ? Math.ceil(access.selection.remainingMs / 1e3) : Number(this.tempData.editSeconds) || 0;
        return {
          on: running,
          ...(0, import_screensaver_timer.timerPopupFields)(seconds),
          ...(0, import_screensaver_timer.timerPopupButtons)({
            mode: "ss-timer",
            status: access.selection.status,
            canStart: access.canStart,
            canStop: access.canStop
          })
        };
      }
      case "timer": {
        const seconds = this.internalSeconds();
        this.parent.setTimerTick(this, this.tempData.status === "run");
        return {
          on: this.tempData.status === "run" || this.tempData.status === "expired",
          ...(0, import_screensaver_timer.timerPopupFields)(seconds),
          ...(0, import_screensaver_timer.timerPopupButtons)({ mode: "timer", status: this.tempData.status, seconds })
        };
      }
      case "ex-timer": {
        const seconds = (0, import_screensaver_timer.timerSecondsOf)(await this.getTimerActual(item), (_e = (_d = item.entity1) == null ? void 0 : _d.value) == null ? void 0 : _e.common.unit);
        return {
          on: seconds > 0,
          ...(0, import_screensaver_timer.timerPopupFields)(seconds),
          ...(0, import_screensaver_timer.timerPopupButtons)({ mode: "ex-timer", ...external, seconds })
        };
      }
      case "ex-alarm": {
        const value = await this.getTimerActual(item);
        const { hour, minute } = (0, import_screensaver_timer.alarmClockOf)(value);
        return {
          on: value > 0,
          minutes: String(hour),
          seconds: String(minute),
          ...(0, import_screensaver_timer.timerPopupButtons)({ mode: "ex-alarm", ...external })
        };
      }
      case "alexa-alarm": {
        const view = await this.getAlexaAlarmView();
        return {
          on: !!((_f = view.entry) == null ? void 0 : _f.enabled),
          minutes: String(view.hour),
          seconds: String(view.minute),
          ...(0, import_screensaver_timer.timerPopupButtons)({
            mode: "ex-alarm",
            status: view.status,
            canStatus: view.canStatus,
            canSet: view.canSet
          })
        };
      }
      default: {
        return { on: false, ...(0, import_screensaver_timer.timerPopupFields)(0), ...none };
      }
    }
  }
  async GeneratePopup(mode) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J, _K, _L, _M, _N, _O, _P, _Q, _R, _S, _T, _U, _V, _W, _X, _Y, _Z, __, _$, _aa, _ba, _ca, _da, _ea, _fa, _ga, _ha, _ia, _ja, _ka, _la, _ma, _na, _oa, _pa;
    if (!this.config || !this.dataItems) {
      return null;
    }
    const entry = this.dataItems;
    let message = {};
    message.entityName = this.id;
    if (!this.lastPopupType && (((_a = this.tempData) == null ? void 0 : _a.role) === "ss-timer" || ((_b = this.tempData) == null ? void 0 : _b.role) === "alexa-timer")) {
      this.tempData.editSeconds = 0;
    }
    if (!this.lastPopupType && ((_c = this.tempData) == null ? void 0 : _c.role) === "alexa-alarm") {
      await this.getAlexaAlarmView();
      await ((_d = this.alexaAlarms) == null ? void 0 : _d.refresh());
    }
    this.visibility = true;
    this.lastPopupType = mode;
    if (entry.type === "timer") {
      this.scheduleTimerIconRedraw(void 0);
    }
    switch (mode) {
      case "popupLightNew":
      case "popupLight": {
        switch (this.config.role) {
          case "light":
          case "socket":
          case "dimmer":
          case "hue":
          case "ct":
          case "rgbThree":
          case "rgbSingle":
          case "rgb.hex":
          case "volume.mute":
          default: {
            message.type = "2Sliders";
            if (message.type !== "2Sliders" || entry.type !== "light") {
              return null;
            }
            const item = entry.data;
            message.buttonState = (_e = await tools.getValueEntryBoolean(item.entity1)) != null ? _e : "disable";
            const dimmer = item.dimmer && item.dimmer.value && await item.dimmer.value.getNumber();
            if (dimmer != null && item.dimmer) {
              if (item.dimmer.minScale != void 0 && item.dimmer.maxScale) {
                message.slider1Pos = Math.trunc(
                  import_Color.Color.scale(
                    dimmer,
                    await item.dimmer.minScale.getNumber(),
                    await item.dimmer.maxScale.getNumber(),
                    0,
                    100
                  )
                );
              } else if (((_g = (_f = item.dimmer.value) == null ? void 0 : _f.common) == null ? void 0 : _g.min) !== void 0 && ((_i = (_h = item.dimmer.value) == null ? void 0 : _h.common) == null ? void 0 : _i.max)) {
                message.slider1Pos = Math.trunc(
                  import_Color.Color.scale(
                    dimmer,
                    item.dimmer.value.common.min,
                    item.dimmer.value.common.max,
                    0,
                    100
                  )
                );
              } else {
                message.slider1Pos = dimmer;
              }
            }
            if (message.buttonState !== "disable") {
              message.icon = await tools.getIconEntryValue(item.icon, message.buttonState, "", "");
            }
            if (this.config.role !== "volume.mute") {
              message.slidersColor = (_k = await tools.getIconEntryColor(
                item.icon,
                message.slider1Pos === void 0 || message.slider1Pos === "disable" ? null : (_j = message.slider1Pos) != null ? _j : message.buttonState === true,
                import_Color.Color.White
              )) != null ? _k : "disable";
              let rgb = null;
              switch (this.config.role) {
                case "socket":
                case "light":
                case "dimmer":
                case "ct":
                  break;
                case "hue": {
                  const nhue = (_l = item.hue && await item.hue.getNumber()) != null ? _l : null;
                  if (nhue != null) {
                    rgb = (_m = import_Color.Color.hsv2RGB(nhue, 1, 1)) != null ? _m : null;
                  }
                  break;
                }
                case "rgbThree": {
                  rgb = (_n = await tools.getRGBfromRGBThree(item)) != null ? _n : null;
                  break;
                }
                case "rgbSingle": {
                  rgb = (_o = item.color && item.color.true && await item.color.true.getRGBValue()) != null ? _o : null;
                  break;
                }
                case "rgb.hex": {
                  rgb = (_p = item.color && item.color.true && await item.color.true.getRGBValue()) != null ? _p : null;
                  break;
                }
              }
              message.slider2Pos = "disable";
              if (item.White) {
                const val = await tools.getScaledNumber(item.White);
                message.slider2Pos = val != null ? val : "disable";
              } else if (item.ct && item.ct.value) {
                const ct = await tools.getSliderCTFromValue(item.ct);
                if (ct !== null) {
                  message.slider2Pos = parseInt(ct);
                }
              }
              let colorMode = !item.colorMode ? "none" : await item.colorMode.getBoolean() ? "hue" : "ct";
              if (colorMode === "none") {
                const ctState = item.ct && item.ct.value && await item.ct.value.getState();
                const colorState = (_u = (_t = (_s = (_r = (_q = item.Red && await item.Red.getState()) != null ? _q : item.Green && await item.Green.getState()) != null ? _r : item.Blue && await item.Blue.getState()) != null ? _s : item.color && item.color.true && await item.color.true.getState()) != null ? _t : item.hue && await item.hue.getState()) != null ? _u : null;
                if (ctState && colorState) {
                  if (ctState.ts > colorState.ts) {
                    colorMode = "ct";
                  } else {
                    colorMode = "hue";
                  }
                } else if (ctState) {
                  colorMode = "ct";
                } else if (colorState) {
                  colorMode = "hue";
                }
              }
              message.hueMode = rgb !== null;
              if (rgb !== null && colorMode === "hue") {
                message.slidersColor = await tools.GetIconColor(
                  rgb,
                  message.slider1Pos !== "disable" && message.slider1Pos != null ? message.slider1Pos > 30 ? message.slider1Pos : 30 : message.buttonState !== "disable" && message.buttonState !== false
                );
              }
              if (message.slider2Pos !== "disable" && colorMode === "ct") {
                message.slidersColor = (_v = await tools.getTemperaturColorFromValue(item.ct, dimmer != null ? dimmer : 100)) != null ? _v : "";
              }
              message.popup = !!((_w = item.entityInSel) == null ? void 0 : _w.value);
              message.slider2Translation = (_x = item.text2 && item.text2.true && await item.text2.true.getString()) != null ? _x : void 0;
              message.hue_translation = (_y = item.text3 && item.text3.true && await item.text3.true.getString()) != null ? _y : void 0;
            } else {
              message.slider2Pos = "disable";
              message.slidersColor = (_z = await tools.getIconEntryColor(
                item.icon,
                message.buttonState !== false,
                import_Color.Color.White
              )) != null ? _z : "disable";
            }
            message.slider1Translation = (_A = item.text1 && item.text1.true && await item.text1.true.getString()) != null ? _A : void 0;
            if (message.slider1Translation !== void 0) {
              message.slider1Translation = this.library.getTranslation(message.slider1Translation);
            }
            if (message.slider2Translation !== void 0) {
              message.slider2Translation = this.library.getTranslation(message.slider2Translation);
            }
            if (message.hue_translation !== void 0) {
              message.hue_translation = this.library.getTranslation(message.hue_translation);
            }
            break;
          }
        }
        break;
      }
      case "popupFan": {
        if (entry.type === "fan") {
          const item = entry.data;
          message.type = "popupFan";
          if (message.type !== "popupFan") {
            break;
          }
          const value = (_B = await tools.getValueEntryBoolean(item.entity1)) != null ? _B : null;
          message.icon = (_C = await tools.getIconEntryValue(item.icon, value, "")) != null ? _C : "";
          message.iconColor = (_D = await tools.getIconEntryColor(item.icon, value, import_Color.Color.HMIOn)) != null ? _D : "";
          message.slider1 = String((_E = await tools.getScaledNumber(item.speed)) != null ? _E : "");
          message.slider1Max = String(
            (_F = item.speed && item.speed.maxScale && await item.speed.maxScale.getNumber()) != null ? _F : "100"
          );
          message.buttonstate = value ? "1" : "0";
          message.speedText = this.library.getTranslation(
            (_G = await tools.getEntryTextOnOff(item.text, value)) != null ? _G : ""
          );
          const sList = item.entityInSel && await this.getListFromStates(
            item.entityInSel,
            item.valueList,
            entry.role,
            "valueList2" in item ? item.valueList2 : void 0
          );
          if (sList !== void 0 && sList.list !== void 0 && sList.value !== void 0 && sList.states !== void 0) {
            if (sList.list.length > 0) {
              sList.list = sList.list.slice(0, 48);
              message.modeList = Array.isArray(sList.list) ? sList.list.map((a) => tools.formatInSelText(a.replace("?", ""))).join("?") : "";
              message.mode = tools.formatInSelText(this.library.getTranslation(sList.value));
            }
          } else {
            let list = (_I = (_H = item.valueList && await item.valueList.getObject()) != null ? _H : item.valueList && await item.valueList.getString()) != null ? _I : "";
            if (list !== null) {
              if (typeof list === "string") {
                list = list.split("?");
              }
              if (Array.isArray(list)) {
                list = list.slice(0, 48);
              }
            } else {
              list = [];
            }
            list = list.map(
              (a) => tools.formatInSelText(this.library.getTranslation(a))
            );
            message.modeList = list.map((a) => a.replace("?", "")).join("?");
            if (message.modeList && message.modeList.length > 900) {
              message.modeList = message.modeList.slice(0, 900);
              this.log.warn("Value list has more as 900 chars!");
            }
            const n = (_J = await tools.getValueEntryNumber(item.entityInSel)) != null ? _J : 0;
            if (Array.isArray(list) && n != null && n < list.length) {
              message.mode = list[n];
            }
          }
        }
        break;
      }
      case "popupThermo":
      case "popupInSel": {
        if (entry.type !== "input_sel" && entry.type !== "light" && entry.type !== "light2") {
          break;
        }
        const item = entry.data;
        message.type = "insel";
        if (!(message.type === "insel")) {
          return null;
        }
        let value = (_K = await tools.getValueEntryNumber(item.entityInSel)) != null ? _K : await tools.getValueEntryBoolean(item.entityInSel);
        if (entry.role === "alexa-speaker") {
          value = this.parent.currentItem === this.parent.items[0];
        }
        message.textColor = (_L = await tools.getIconEntryColor(item.icon, !!(value != null ? value : true), import_Color.Color.HMIOff)) != null ? _L : import_Color.Color.HMIOn;
        message.currentState = mode === "popupThermo" ? this.library.getTranslation((_M = item.headline && await item.headline.getString()) != null ? _M : "") : "entity2" in item ? (_N = await tools.getValueEntryString(item.entity2)) != null ? _N : "" : "";
        message.headline = await tools.getHeadlineText(
          item,
          "",
          (text) => this.library.getTranslation(text)
        );
        const sList = item.entityInSel && await this.getListFromStates(
          item.entityInSel,
          item.valueList,
          entry.role,
          "valueList2" in item ? item.valueList2 : void 0
        );
        if (sList !== void 0 && sList.list !== void 0 && sList.value !== void 0) {
          if (sList.list.length > 0) {
            sList.list.splice(48);
            message.list = Array.isArray(sList.list) ? sList.list.map((a) => tools.formatInSelText(a.replace("?", ""))).join("?") : "";
            message.currentState = tools.formatInSelText(this.library.getTranslation(sList.value));
            if (mode !== "popupThermo") {
              break;
            }
            message = { ...message, type: "popupThermo" };
            if (message.type === "popupThermo") {
              message.headline = this.library.getTranslation(
                (_P = (_O = await tools.getEntryTextOnOff(item.headline, true)) != null ? _O : message.headline) != null ? _P : ""
              );
            }
            break;
          }
        }
        let list = (_R = (_Q = item.valueList && await item.valueList.getObject()) != null ? _Q : item.valueList && await item.valueList.getString()) != null ? _R : [
          "1",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "10",
          "11",
          "12",
          "13"
        ];
        if (list !== null) {
          if (typeof list === "string") {
            list = list.split("?");
          }
          if (Array.isArray(list)) {
            list.splice(48);
          }
        } else {
          list = [];
        }
        list = list.map((a) => tools.formatInSelText(this.library.getTranslation(a)));
        message.list = list.map((a) => a.replace("?", "")).join("?");
        if (message.list && message.list.length > 900) {
          message.list = message.list.slice(0, 900);
          this.log.warn("Value list has more as 900 chars!");
        }
        const n = (_S = await tools.getValueEntryNumber(item.entityInSel)) != null ? _S : 0;
        if (Array.isArray(list) && n != null && n < list.length) {
          message.currentState = list[n];
        }
        if (mode !== "popupThermo") {
          break;
        }
        message = { ...message, type: "popupThermo" };
        if (message.type === "popupThermo") {
          message.headline = this.library.getTranslation(
            (_U = (_T = await tools.getEntryTextOnOff(item.headline, true)) != null ? _T : message.headline) != null ? _U : ""
          );
        }
        break;
      }
      case "popupNotify":
        break;
      case "popupShutter": {
        if (entry.type !== "shutter") {
          break;
        }
        const item = entry.data;
        message.type = "popupShutter";
        if (!(message.type === "popupShutter")) {
          break;
        }
        let pos1 = (_V = await tools.getValueEntryNumber(item.entity1)) != null ? _V : "disable";
        if (pos1 === "disable") {
          pos1 = (_W = await tools.getValueEntryBoolean(item.entity1)) != null ? _W : "disable";
        }
        message.text2 = (_X = await tools.getEntryTextOnOff(item.text, typeof pos1 === "boolean" ? pos1 : true)) != null ? _X : "";
        message.text2 = this.library.getTranslation(message.text2);
        let pos2 = (_Y = await tools.getValueEntryNumber(item.entity2)) != null ? _Y : "disable";
        if (pos1 !== "disable") {
          pos1 = !this.adapter.config.shutterClosedIsZero && typeof pos1 === "number" ? 100 - pos1 : pos1;
          message.icon = (_Z = await tools.getIconEntryValue(item.icon, pos1, "")) != null ? _Z : "";
        } else if (typeof pos2 !== "string") {
          pos2 = !this.adapter.config.shutterClosedIsZero && typeof pos2 === "number" ? 100 - pos2 : pos2;
          message.icon = (__ = await tools.getIconEntryValue(item.icon, pos2, "")) != null ? __ : "";
        }
        const optionalValue = item.valueList ? await item.valueList.getObject() : [
          "arrow-up",
          //up
          "stop",
          //stop
          "arrow-down",
          //down
          "arrow-top-right",
          //t-up
          "stop",
          //t-stop
          "arrow-bottom-left"
          //t-down
        ];
        const arr = [pos1, pos2];
        for (let index = 0; index < arr.length; index++) {
          const pos = arr[index];
          if (pos == "disable") {
            continue;
          }
          const i = index * 3;
          let optionalValueC = Array.isArray(optionalValue) && optionalValue.every((a) => typeof a === "string") ? [...optionalValue] : ["", "", ""];
          optionalValueC = optionalValueC.splice(i, 3).map((a) => a ? import_icon_mapping.Icons.GetIcon(a) : a);
          optionalValueC.forEach((a, i2) => {
            if (a) {
              optionalValueC[i2 + 3] = this.tempData[i2] ? "enable" : "disable";
            } else {
              optionalValueC[i2] = "";
              optionalValueC[i2 + 3] = "disable";
            }
          });
          if (index === 0) {
            message.pos1 = typeof pos === "boolean" ? "disable" : String(pos);
            message.pos1text = (_$ = await tools.getEntryTextOnOff(item.text1, true)) != null ? _$ : "";
            message.pos1text = this.library.getTranslation(message.pos1text);
            message.iconL1 = optionalValueC[0];
            message.iconM1 = optionalValueC[1];
            message.iconR1 = optionalValueC[2];
            message.statusL1 = (typeof pos === "boolean" ? pos : pos === 100) ? "disable" : optionalValueC[3];
            message.statusM1 = (typeof pos === "boolean" ? false : pos === "disabled") ? "disable" : optionalValueC[4];
            message.statusR1 = (typeof pos === "boolean" ? !pos : pos === 0) ? "disable" : optionalValueC[5];
          } else {
            message.pos2 = typeof pos === "boolean" ? "disable" : String(pos);
            message.pos2text = (_aa = await tools.getEntryTextOnOff(item.text2, true)) != null ? _aa : "";
            message.pos2text = this.library.getTranslation(message.pos2text);
            message.iconL2 = optionalValueC[0];
            message.iconM2 = optionalValueC[1];
            message.iconR2 = optionalValueC[2];
            message.statusL2 = pos === 0 ? "disable" : optionalValueC[3];
            message.statusM2 = optionalValueC[4];
            message.statusR2 = pos === 100 ? "disable" : optionalValueC[5];
          }
        }
        break;
      }
      case "popupShutter2": {
        if (entry.type !== "shutter2") {
          break;
        }
        const item = entry.data;
        message.type = "popupShutter2";
        if (!(message.type === "popupShutter2")) {
          break;
        }
        let pos1 = await tools.getValueEntryNumber(item.entity1);
        if (pos1 == null) {
          pos1 = await tools.getValueEntryBoolean(item.entity1);
        }
        message.pos1 = pos1 == null || typeof pos1 === "boolean" ? "disable" : this.adapter.config.shutterClosedIsZero && typeof pos1 === "number" ? (100 - pos1).toFixed() : pos1.toFixed();
        message.text2 = (_ba = await tools.getEntryTextOnOff(item.text, typeof pos1 === "boolean" ? pos1 : true)) != null ? _ba : "";
        message.text2 = this.library.getTranslation(message.text2);
        message.iconT1 = import_icon_mapping.Icons.GetIcon("arrow-up");
        message.iconM1 = import_icon_mapping.Icons.GetIcon("stop");
        message.iconB1 = import_icon_mapping.Icons.GetIcon("arrow-down");
        message.statusT1 = (item == null ? void 0 : item.up) ? "enable" : "disable";
        message.statusM1 = (item == null ? void 0 : item.stop) ? "enable" : "disable";
        message.statusB1 = (item == null ? void 0 : item.down) ? "enable" : "disable";
        message.pos1text = this.library.getTranslation(message.pos1text);
        if (item.entity2) {
          let val = await tools.getValueEntryNumber(item.entity2);
          if (val === null || val === void 0) {
            val = await tools.getValueEntryBoolean(item.entity2);
          }
          message.iconT2 = (_ca = await tools.getIconEntryValue(item.icon2, val != null ? val : true, "window-open")) != null ? _ca : "";
          message.iconT2Color = (_da = await tools.getIconEntryColor(item.icon2, pos1, import_Color.Color.White)) != null ? _da : "";
          message.iconT2Enable = "enable";
        }
        if (item.entity3) {
          let val = await tools.getValueEntryNumber(item.entity3);
          if (val === null || val === void 0) {
            val = await tools.getValueEntryBoolean(item.entity3);
          }
          if (val === null || val === void 0) {
            val = true;
          }
          message.iconM2 = (_ea = await tools.getIconEntryValue(item.icon3, val, "window-open")) != null ? _ea : "";
          message.iconM2Color = (_fa = await tools.getIconEntryColor(item.icon3, val, import_Color.Color.White)) != null ? _fa : "";
          message.iconM2Enable = "enable";
        }
        if (item.entity4) {
          let val = await tools.getValueEntryNumber(item.entity4);
          if (val === null || val === void 0) {
            val = await tools.getValueEntryBoolean(item.entity4);
          }
          message.iconB2 = (_ga = await tools.getIconEntryValue(item.icon4, val, "window-open")) != null ? _ga : "";
          message.iconB2Color = (_ha = await tools.getIconEntryColor(item.icon4, val, import_Color.Color.White)) != null ? _ha : "";
          message.iconB2Enable = "enable";
        }
        break;
      }
      case "popupTimer": {
        if (entry.type !== "timer") {
          break;
        }
        const item = entry.data;
        message.type = "popupTimer";
        if (!(message.type === "popupTimer")) {
          break;
        }
        if (this.tempData) {
          const popup = await this.getTimerPopupState(item);
          message.iconColor = await tools.GetIconColor(item.icon, popup.on);
          message.minutes = popup.minutes;
          message.seconds = popup.seconds;
          message.editable = popup.editable ? "1" : "0";
          const [first, second, third] = popup.buttons;
          message.action1 = (_ia = first == null ? void 0 : first.action) != null ? _ia : "";
          message.action2 = (_ja = second == null ? void 0 : second.action) != null ? _ja : "";
          message.action3 = (_ka = third == null ? void 0 : third.action) != null ? _ka : "";
          message.text1 = first ? this.library.getTranslation(first.text) : "";
          message.text2 = second ? this.library.getTranslation(second.text) : "";
          message.text3 = third ? this.library.getTranslation(third.text) : "";
        }
        break;
      }
      case "popupSlider": {
        if (entry.type !== "number") {
          break;
        }
        const item = entry.data;
        message.type = "popupSlider";
        if (!(message.type === "popupSlider")) {
          break;
        }
        for (let a = 1; a <= 3; a++) {
          const b = ["1", "2", "3"][a - 1];
          const entity = item[`entity${b}`];
          if (!entity || !entity.value) {
            continue;
          }
          let v = await tools.getScaledNumber(entity);
          message[`hSlider${b}CurVal`] = String(v != null ? v : "");
          message[`hSlider${b}Visibility`] = "enable";
          const heading = item[`heading${b}`];
          if (heading) {
            message[`tSlider${b}`] = this.library.getTranslation((_la = await heading.getString()) != null ? _la : "");
          }
          message[`tIconS${b}M`] = import_icon_mapping.Icons.GetIcon("minus-box");
          message[`tIconS${b}P`] = import_icon_mapping.Icons.GetIcon("plus-box");
          const minValue = item[`minValue${b}`];
          let min = 0;
          if (minValue) {
            min = (_ma = await minValue.getNumber()) != null ? _ma : 0;
          } else if (entity && entity.value && entity.value.common.min != void 0) {
            min = entity.value.common.min;
          }
          message[`hSlider${b}MinVal`] = String(min);
          const maxValue = item[`maxValue${b}`];
          let max = 100;
          if (maxValue) {
            max = (_na = await maxValue.getNumber()) != null ? _na : 100;
          } else if (entity && entity.value && entity.value.common.max != void 0) {
            max = entity.value.common.max;
          }
          message[`hSlider${b}MaxVal`] = String(max);
          v = v != null ? import_Color.Color.scale(v, 0, 100, min, max) : v;
          message[`hSlider${b}CurVal`] = String(v != null ? v : "");
          const steps = item[`steps${b}`];
          message[`hSlider${b}Step`] = "1";
          if (steps) {
            message[`hSlider${b}Step`] = String((_oa = await steps.getNumber()) != null ? _oa : "1");
          } else if (entity && entity.value && entity.value.common.step != void 0) {
            message[`hSlider${b}Step`] = String(entity.value.common.step);
          }
          const zero = item[`zero${b}`];
          if (zero) {
            message[`hSlider${b}ZeroVal`] = String((_pa = await zero.getNumber()) != null ? _pa : "");
          }
        }
        break;
      }
      default: {
        const _exhaustiveCheck = mode;
        return _exhaustiveCheck;
      }
    }
    return this.getDetailPayload(message);
  }
  getLogname() {
    return this.parent ? `${this.parent.name}.${this.id}` : this.id;
  }
  async delete() {
    var _a, _b, _c, _d;
    this.unload = true;
    this.parent.setTimerTick(this, false);
    if (this.parent.basePanel != null && this.parent.basePanel.persistentPageItems != null) {
      if (this.parent.basePanel.persistentPageItems[this.id]) {
        if (!this.parent.basePanel.unload) {
          if (((_a = this.tempData) == null ? void 0 : _a.role) === "timer" || this.clockSourceListeners.size > 0) {
            this.unload = false;
          }
          return;
        }
        delete this.parent.basePanel.persistentPageItems[this.id];
      }
    }
    for (const key of Object.keys(this.timeouts)) {
      if (this.timeouts[key] == void 0) {
        continue;
      }
      this.adapter.clearTimeout(this.timeouts[key]);
    }
    this.clearInternalEnd();
    (_b = this.clockTimerSaver) == null ? void 0 : _b.removeClockTimerListener(this.onClockTimerChange);
    this.clockTimerSaver = void 0;
    (_c = this.alexaTimer) == null ? void 0 : _c.removeListener(this.onClockTimerChange);
    this.alexaTimer = void 0;
    (_d = this.alexaAlarms) == null ? void 0 : _d.removeListener(this.onClockTimerChange);
    this.alexaAlarms = void 0;
    this.visibility = false;
    this.unload = true;
    await this.controller.statesControler.deactivateTrigger(this);
    await this.controller.statesControler.deletePageLoop();
    await super.delete();
  }
  async onCommandLongPress(action, value) {
    var _a, _b;
    if (value === void 0 || this.dataItems === void 0) {
      return false;
    }
    if (action === "button" && ((_a = this.config) == null ? void 0 : _a.deviceDetails)) {
      const details = this.config.deviceDetails;
      if (details.longPress === "devicePage") {
        await this.openDeviceOf(details);
      } else {
        await this.openDeviceDetails(details);
      }
      return true;
    }
    const entry = this.dataItems;
    if (action.startsWith("mode-")) {
      action = "mode";
    }
    let done = false;
    switch (action) {
      case "button": {
        if (entry.type === "button" || entry.type === "switch") {
          this.log.debug(`Button ${this.id} was long pressed!`);
          const item = entry.data;
          const value2 = (_b = item.setNaviLongPress && await item.setNaviLongPress.getString()) != null ? _b : null;
          if (value2 !== null) {
            await this.parent.basePanel.navigation.setTargetPageByName(value2);
            done = true;
          }
          if (item.longPress) {
            const mode = item.longPressMode ? await item.longPressMode.getString() : null;
            const push = mode === "push" || mode !== "toggle" && entry.type === "button";
            if (push) {
              await item.longPress.setStateTrue();
            } else {
              await item.longPress.setStateFlip();
            }
            done = true;
          }
        }
      }
    }
    return done;
  }
  /**
   * Opens the device page of a device item (its long press `devicePage`, its short tap `devicePage`): the device
   * page when the item has one and the panel can show it, else the detail page. The device page is a page of the panel (built at the start
   * like every other page): the navigation opens it, back leads to the page of the item (its parent).
   *
   * @param details the device part of the item
   */
  async openDeviceOf(details) {
    var _a;
    const name = (_a = this.config) == null ? void 0 : _a.devicePageName;
    const navigation = this.parent.basePanel.navigation;
    if (details.devicePage && name && this.panelHasDevicePage() && navigation.hasTarget(name)) {
      await navigation.setTargetPageByName(name);
    } else {
      await this.openDeviceDetails(details);
    }
  }
  /**
   * Opens the detail page of the device of this item (doc/ideas/device-details/README.md): a cardEntities page
   * generated from the ticked states, below the page of the item (`directChildPage`, back leads here again). A
   * detail page opened before by an item of the page is replaced - after the new one is shown, never while it is
   * active. Of two long presses that overlap (two items, a quick double press) only the last one opens its page.
   *
   * The info item of a device page opens it the same way: below the device page.
   *
   * @param details the device part of the item
   */
  async openDeviceDetails(details) {
    const parent = this.parent;
    const panel = parent.basePanel;
    const run = (0, import_device_details.beginDeviceDetailsRun)(panel);
    const { headline, rows } = await (0, import_device_details.deviceDetailRows)(
      details,
      (id2) => panel.statesControler.getObjectAsync(id2),
      (id2) => panel.statesControler.getStateVal(id2),
      (key) => this.library.getTranslation(key),
      this.library.getLocalLanguage(),
      panel.info.nspanel.model
    );
    if (!(0, import_device_details.isLatestDeviceDetailsRun)(panel, run) || panel.getActivePage() !== parent) {
      return;
    }
    if (rows.length === 0) {
      this.log.warn(`Device details of ${details.deviceId}: none of the chosen states exists (any more)!`);
    }
    const id = `${import_device_details.DEVICE_DETAIL_PAGE_PREFIX}${parent.id}`;
    await this.showGeneratedPage(
      run,
      { id, name: `${parent.name}-details`, adapter: this.adapter, panel, card: "cardEntities" },
      (0, import_device_details.deviceDetailPageConfig)(id, headline, parent.alwaysOn, rows)
    );
  }
  /**
   * @returns true if the panel of this item can show the device page (cardDevice1..3), else the detail page opens
   */
  panelHasDevicePage() {
    var _a;
    const panel = this.parent.basePanel;
    return (0, import_device_page.supportsCardDevice)({
      model: panel.info.nspanel.model,
      isVirtual: panel.isVirtual,
      displayVersion: (_a = panel.info.nspanel.displayVersion) != null ? _a : ""
    });
  }
  /**
   * Creates the generated detail page below the page of this item and shows it. The child page opened before is
   * deleted after the new one is shown, never while it is active.
   *
   * @param run the number of this opening (beginDeviceDetailsRun)
   * @param pageInterface the page
   * @param pageConfig its configuration
   */
  async showGeneratedPage(run, pageInterface, pageConfig) {
    const parent = this.parent;
    const panel = parent.basePanel;
    const page = panel.newPage(pageInterface, pageConfig);
    if (!page) {
      return;
    }
    await page.init();
    if (!(0, import_device_details.isLatestDeviceDetailsRun)(panel, run) || panel.getActivePage() !== parent || this.adapter.unload) {
      await page.delete();
      return;
    }
    const old = parent.directChildPage;
    parent.directChildPage = page;
    page.directParentPage = parent;
    await panel.setActivePage(page);
    if (old && old !== page && old !== panel.getActivePage()) {
      old.directParentPage = void 0;
      await old.delete();
    }
  }
  /**
   * @returns the target page of the short tap (`setNavi`) of an element of a device page, '' = none
   */
  async devicePageTargetOf() {
    var _a, _b;
    const data = (_a = this.dataItems) == null ? void 0 : _a.data;
    if (!(0, import_function_and_const.isCardDeviceType)(this.parent.card) || !data || !("setNavi" in data) || !data.setNavi) {
      return "";
    }
    return (_b = await data.setNavi.getString()) != null ? _b : "";
  }
  /**
   * The tap on an element of a device page that navigates (`setNavi`): the normal way of a navigation item - the
   * navigation of the panel opens the page and takes its position, so the arrows of the target page are those of
   * its node. Nothing else happens (the state of the slot is not switched). A target that is no node of this panel
   * does nothing and is reported once per panel and target.
   *
   * @param target name of the target page
   */
  async navigateFromDevicePage(target) {
    const panel = this.parent.basePanel;
    if (!panel.navigation.hasTarget(target)) {
      if ((0, import_device_page.reportMissingDevicePageTarget)(panel, target)) {
        this.log.warn(
          `Device page ${this.parent.name}: the target page "${target}" of element ${this.id} is not assigned to panel ${panel.name} - the tap does nothing!`
        );
      }
      return;
    }
    await panel.navigation.setTargetPageByName(target);
  }
  /**
   * A tap (`button`) on a row of the detail page of a device: a button (`read: false`) is written with true; anything
   * else does nothing - a switch (`OnOff`) and a number (`number-set`) use the normal events of cardEntities.
   */
  async onDeviceDetailTap() {
    var _a, _b;
    const entry = this.dataItems;
    if ((entry == null ? void 0 : entry.type) === "button") {
      const set = (_a = entry.data.entity1) == null ? void 0 : _a.set;
      if (set == null ? void 0 : set.writeable) {
        await set.setStateTrue();
        return;
      }
      const value = (_b = entry.data.entity1) == null ? void 0 : _b.value;
      if (value == null ? void 0 : value.writeable) {
        await value.setStateFlip();
      }
    }
  }
  /**
   * A button with a value list (screensaver indicator): writes the next value of the list to the state, also when
   * the list has one value only or the value is already set.
   *
   * @param target state to write
   * @param list the values, a JSON array of texts
   * @returns true when the press was handled, false when the item is no such button
   */
  async writeNextCycleValue(target, list) {
    if (!(target == null ? void 0 : target.writeable) || !list) {
      return false;
    }
    const raw = await list.getObject();
    if (!Array.isArray(raw) || raw.length === 0) {
      return false;
    }
    const values = raw.map((v) => String(v));
    const type = target.trueType();
    const current = await target.getState();
    const index = (0, import_screensaver_cycle.nextCycleIndex)(values, current == null ? void 0 : current.val, type, this.cycleLastIndex);
    const value = (0, import_screensaver_cycle.cycleValueToState)(values[index], type);
    if (value === null) {
      this.log.warn(`Button ${this.id}: the value "${values[index]}" does not fit the state type ${type}!`);
      return true;
    }
    await target.setState(value);
    this.cycleLastIndex = index;
    return true;
  }
  async onCommand(action, value) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J, _K, _L, _M, _N, _O, _P, _Q, _R, _S, _T, _U, _V, _W, _X, _Y, _Z, __, _$, _aa, _ba, _ca, _da, _ea, _fa, _ga, _ha, _ia, _ja, _ka;
    if (value === void 0 || this.dataItems === void 0) {
      return false;
    }
    const entry = this.dataItems;
    const eventValue = value;
    if (action.startsWith("mode-")) {
      action = "mode";
    }
    switch (action) {
      case "mode-preset_modes":
      case "mode":
        {
          if (entry.data && !("entityInSel" in entry.data)) {
            break;
          }
          await this.setListCommand(entry, value);
        }
        break;
      case "button": {
        const devicePageTarget = await this.devicePageTargetOf();
        if (devicePageTarget) {
          await this.navigateFromDevicePage(devicePageTarget);
          break;
        }
        if (entry.role === import_deviceDetails2.DEVICE_DETAIL_ROW_ROLE) {
          await this.onDeviceDetailTap();
          break;
        }
        if (((_c = (_b = (_a = this.config) == null ? void 0 : _a.deviceDetails) == null ? void 0 : _b.devicePage) == null ? void 0 : _c.shortPress) === "devicePage") {
          await this.openDeviceOf(this.config.deviceDetails);
          break;
        }
        if (entry.role === import_deviceDetails2.DEVICE_PAGE_INFO_ROLE) {
          if ((_d = this.config) == null ? void 0 : _d.deviceDetails) {
            await this.openDeviceDetails(this.config.deviceDetails);
          }
          break;
        }
        if (this.parent.isScreensaver && !this.parent.isIndicatorKey(this)) {
          if (eventValue === "") {
            this.parent.basePanel.navigation.resetPosition();
            await this.parent.basePanel.navigation.setCurrentPage();
          }
          break;
        }
        if (entry.type === "button" || entry.type === "switch") {
          this.log.debug(`Button ${this.id} was pressed!`);
          if (entry.type === "button" && await this.writeNextCycleValue(entry.data.setValue3, entry.data.valueList)) {
            break;
          }
          if (entry.role === "indicator") {
            if (this.parent.card === "cardThermo") {
              this.log.debug(`Button indicator ${this.id} was pressed!`);
              await this.parent.update();
            }
            break;
          }
          if (entry.role === "alexa-move-music") {
            if (hasMoveMusic(this.parent)) {
              this.parent.moveMusic = !this.parent.moveMusic;
              this.log.debug(
                `${this.parent.name}: move music with the speaker: ${this.parent.moveMusic}`
              );
              await this.parent.update();
            }
            break;
          }
          if (entry.role === "repeatValue") {
            const v = await ((_f = (_e = entry.data.entity1) == null ? void 0 : _e.value) == null ? void 0 : _f.getString());
            if (v != null && ((_h = (_g = entry.data.entity1) == null ? void 0 : _g.set) == null ? void 0 : _h.writeable)) {
              await entry.data.entity1.set.setState(v);
            } else if (v != null && ((_j = (_i = entry.data.entity1) == null ? void 0 : _i.value) == null ? void 0 : _j.writeable)) {
              await entry.data.entity1.value.setState(v);
            }
            break;
          }
          if (entry.role === "SonosSpeaker" || entry.role === "SqueezeboxSpeaker") {
            if (!this.parent || !(((_k = this.parent.config) == null ? void 0 : _k.card) === "cardMedia")) {
              break;
            }
            if (this.parent.directChildPage) {
              this.log.debug(
                `Button with role:selectGrid id:${this.id} show Page:${this.parent.directChildPage.id}`
              );
              await this.parent.basePanel.setActivePage(this.parent.directChildPage);
            } else if (this.parent.config) {
              this.log.debug(`Create temp page for Button with role:selectGrid id:${this.id}`);
              const list = await ((_m = (_l = entry.data.entity3) == null ? void 0 : _l.value) == null ? void 0 : _m.getObject());
              const tempConfig = {
                id: `temp253451_${this.parent.id}`,
                name: `sub_${this.parent.name}`,
                adapter: this.adapter,
                panel: this.parent.basePanel,
                card: list == null || !Array.isArray(list) || list.length == 0 || list.length > 4 && list.length <= 6 || list.length > 8 && list.length <= 12 ? "cardGrid" : list.length <= 4 ? "cardGrid3" : "cardGrid2"
              };
              const pageConfig = {
                uniqueID: `temp253451_${this.parent.id}`,
                alwaysOn: this.parent.alwaysOn,
                items: void 0,
                dpInit: this.parent.config.ident,
                // important a string not regexp
                config: {
                  card: "cardGrid2",
                  cardRole: entry.role,
                  options: {
                    cardRoleList: list
                  },
                  data: {
                    headline: {
                      type: "const",
                      constVal: "speakerList"
                    }
                  }
                },
                pageItems: []
              };
              this.parent.directChildPage = this.parent.basePanel.newPage(tempConfig, pageConfig);
              if (this.parent.directChildPage) {
                this.parent.directChildPage.directParentPage = this.parent;
                await this.parent.directChildPage.init();
                await this.parent.basePanel.setActivePage(this.parent.directChildPage);
              }
            }
            break;
          }
          const item = entry.data;
          if (item.confirm) {
            if (this.confirmClick === "lock") {
              this.confirmClick = "unlock";
              await this.parent.update();
              this.timeouts.confirmTimeout = this.adapter.setTimeout(() => {
                this.confirmClick = "lock";
                void this.parent.update();
              }, 3e3);
              return true;
            } else if (this.confirmClick === "unlock" || this.confirmClick - 300 > Date.now()) {
              return true;
            }
            if (this.timeouts.confirmTimeout) {
              this.adapter.clearTimeout(this.timeouts.confirmTimeout);
            }
            this.confirmClick = "lock";
            await this.parent.update();
          }
          if (item.popup) {
            const test = (_n = item.popup.isActive && await item.popup.isActive.getBoolean()) != null ? _n : true;
            if (test && item.popup.getMessage && item.popup.setMessage) {
              const message = await item.popup.getMessage.getString();
              const headline = (_o = item.popup.getHeadline && await item.popup.getHeadline.getString()) != null ? _o : "";
              if (message) {
                await item.popup.setMessage.setState(
                  JSON.stringify({ headline, message })
                );
              }
            }
            break;
          }
          let value2 = (_p = item.setNavi && await item.setNavi.getString()) != null ? _p : null;
          let nav = false;
          if (value2 !== null) {
            await this.parent.basePanel.navigation.setTargetPageByName(value2);
            nav = true;
          }
          const implicit = !this.parent.isScreensaver;
          if (implicit && item.entity1 && item.entity1.set && item.entity1.set.writeable) {
            if (((_q = this.config) == null ? void 0 : _q.deviceDetails) && item.entity1.set.common.read === false) {
              await item.entity1.set.setStateTrue();
            } else {
              await item.entity1.set.setStateFlip();
            }
            break;
          }
          if (implicit && item.setTrue && item.setFalse && item.setTrue.writeable && item.setFalse.writeable) {
            value2 = (_s = item.entity1 && await ((_r = item.entity1.value) == null ? void 0 : _r.getBoolean())) != null ? _s : false;
            if (value2) {
              await item.setFalse.setStateTrue();
            } else {
              await item.setTrue.setStateTrue();
            }
            break;
          }
          if (item.setValue1 && item.setValue1.writeable) {
            await item.setValue1.setStateFlip();
            break;
          }
          if (item.setValue2 && item.setValue2.writeable) {
            await item.setValue2.setStateTrue();
            break;
          }
          if (nav || !implicit || entry.role === "blind") {
            break;
          }
          if ((_u = (_t = item.entity1) == null ? void 0 : _t.value) == null ? void 0 : _u.writeable) {
            await item.entity1.value.setStateFlip();
            break;
          }
        } else if (entry.type === "light" || entry.type === "light2") {
          if (entry.role === "volume.mute") {
            const value2 = (_w = ((_v = entry.data.entity1) == null ? void 0 : _v.value) && await entry.data.entity1.value.getBoolean()) != null ? _w : null;
            if (value2) {
              await ((_x = entry.data.setValue2) == null ? void 0 : _x.setStateTrue());
            } else {
              await ((_y = entry.data.setValue1) == null ? void 0 : _y.setStateTrue());
            }
            break;
          }
          const item = entry.data;
          item.entity1 && item.entity1.set && await item.entity1.set.setStateFlip();
          item.setValue1 && await item.setValue1.setStateFlip();
        } else if (entry.type === "number") {
          const item = entry.data;
          if (item && item.switch1 && item.switch1.writeable) {
            await item.switch1.setStateFlip();
          }
        } else if (entry.type === "fan") {
          const item = entry.data;
          if ((_z = item.entity1) == null ? void 0 : _z.set) {
            await item.entity1.set.setStateFlip();
          } else if ((_B = (_A = item.entity1) == null ? void 0 : _A.value) == null ? void 0 : _B.writeable) {
            await item.entity1.value.setStateFlip();
          }
        }
        break;
      }
      case "brightnessSlider": {
        if (entry.type === "light" || entry.type === "light2") {
          const item = entry.data;
          if (this.timeouts.brightnessSlider) {
            this.adapter.clearTimeout(this.timeouts.brightnessSlider);
          }
          if (this.unload || this.adapter.unload) {
            break;
          }
          this.timeouts.brightnessSlider = this.adapter.setTimeout(
            async (item2, value2) => {
              var _a2, _b2, _c2, _d2;
              if (((_b2 = (_a2 = item2 == null ? void 0 : item2.dimmer) == null ? void 0 : _a2.value) == null ? void 0 : _b2.writeable) || ((_d2 = (_c2 = item2 == null ? void 0 : item2.dimmer) == null ? void 0 : _c2.set) == null ? void 0 : _d2.writeable)) {
                await tools.setScaledNumber(item2.dimmer, parseInt(value2));
              } else {
                this.log.warn("Dimmer is not writeable!");
              }
            },
            150,
            item,
            value
          );
        }
        break;
      }
      case "button1Press":
      case "button2Press":
      case "button3Press": {
        if (entry.type === "shutter2") {
          const item = entry.data;
          let entity = item.entity4;
          if (action === "button1Press") {
            entity = item.entity2;
          } else if (action === "button2Press") {
            entity = item.entity3;
          }
          if (entity && entity.set && entity.set.writeable) {
            if (!Array.isArray(entity.set.options.role) && ((_C = entity.set.options.role) == null ? void 0 : _C.startsWith("button"))) {
              await entity.set.setStateTrue();
            } else if (!Array.isArray(entity.set.options.role) && ((_D = entity.set.options.role) == null ? void 0 : _D.startsWith("switch"))) {
              await entity.set.setStateFlip();
            }
          }
        }
        break;
      }
      case "colorTempSlider": {
        if (entry.type === "light" || entry.type === "light2") {
          const item = entry.data;
          if (this.timeouts.colorTempSlider) {
            this.adapter.clearTimeout(this.timeouts.colorTempSlider);
          }
          if (this.unload || this.adapter.unload) {
            break;
          }
          this.timeouts.colorTempSlider = this.adapter.setTimeout(
            async (item2, value2) => {
              if (item2 && item2.White && item2.White.value) {
                await tools.setScaledNumber(item2.White, parseInt(value2));
              }
              if (item2 && item2.ct && item2.ct.value && item2.ct.value.writeable) {
                const ct = await tools.getSliderCTFromValue(item2.ct);
                if (ct !== null && String(ct) != value2) {
                  await tools.setSliderCTFromValue(item2.ct, parseInt(value2));
                }
              } else {
                this.log.warn(
                  `ct ${item2.ct && item2.ct.value ? item2.ct.value.options.dp : ""} is not writeable!`
                );
              }
            },
            150,
            item,
            value
          );
        }
        break;
      }
      case "OnOff": {
        if (entry.type === "light" || entry.type === "light2" || entry.type === "button" || entry.type === "switch" || entry.type === "fan") {
          if (entry.type === "light" && entry.role === "volume.mute") {
            if (value !== "1") {
              await ((_E = entry.data.setValue2) == null ? void 0 : _E.setStateTrue());
            } else {
              await ((_F = entry.data.setValue1) == null ? void 0 : _F.setStateTrue());
            }
            break;
          }
          const item = entry.data;
          if (item && item.entity1) {
            await tools.setValueEntry(item.entity1, value === "1");
          } else {
            this.log.warn("entity1 is not writeable!");
          }
        }
        break;
      }
      case "colorWheel": {
        if (entry.type === "light" || entry.type === "light2") {
          const item = entry.data;
          if (item && this.config) {
            switch (this.config.role) {
              case "socket":
              case "light":
              case "dimmer":
              case "ct":
                break;
              case "hue":
                await tools.setHuefromRGB(item, import_Color.Color.resultToRgb(value));
                break;
              case "rgbThree": {
                const rgb = import_Color.Color.resultToRgb(value);
                await tools.setRGBThreefromRGB(item, rgb);
                break;
              }
              case "rgbSingle": {
                const rgb = import_Color.Color.resultToRgb(value);
                if (import_Color.Color.isRGB(rgb) && ((_G = item == null ? void 0 : item.color) == null ? void 0 : _G.true) && item.color.true.options.role !== "level.color.rgb") {
                  await item.color.true.setState(JSON.stringify(rgb));
                  break;
                }
              }
              // eslint-disable-next-line no-fallthrough
              case "rgb.hex": {
                const rgb = import_Color.Color.resultToRgb(value);
                if (import_Color.Color.isRGB(rgb)) {
                  item.color && item.color.true && await item.color.true.setState(import_Color.Color.ConvertRGBtoHex(rgb.r, rgb.g, rgb.b));
                }
                break;
              }
            }
          } else {
            this.log.warn("color value is not writeable!");
          }
        }
        break;
      }
      case "tiltOpen": {
        if (entry.type !== "shutter") {
          break;
        }
        if (entry.data.up2 && entry.data.up2.writeable) {
          await entry.data.up2.setStateTrue();
          break;
        }
      }
      // eslint-disable-next-line no-fallthrough
      case "tiltClose": {
        if (entry.type !== "shutter") {
          break;
        }
        if (action === "tiltClose" && entry.data.down2 && entry.data.down2.writeable) {
          await entry.data.down2.setStateTrue();
          break;
        }
      }
      // eslint-disable-next-line no-fallthrough
      case "tiltStop": {
        if (entry.type !== "shutter") {
          break;
        }
        if (action === "tiltStop" && entry.data.stop2 && entry.data.stop2.writeable) {
          await entry.data.stop2.setStateTrue();
          break;
        }
        const items = entry.data;
        const list = await this.getListCommands(items.setList);
        if (list !== null && list.length > 2) {
          switch (action) {
            case "tiltOpen": {
              await this.adapter.setForeignStateAsync(list[0].id, list[0].value);
              break;
            }
            case "tiltStop": {
              await this.adapter.setForeignStateAsync(list[1].id, list[1].value);
              break;
            }
            case "tiltClose": {
              await this.adapter.setForeignStateAsync(list[2].id, list[2].value);
              break;
            }
          }
        } else {
          if (items.entity2 && items.entity2.value) {
            if (items.entity2.value.type === "number" && items.entity2.minScale && items.entity2.maxScale) {
              switch (action) {
                case "tiltOpen": {
                  if (tools.ifValueEntryIs(items.entity2, "number")) {
                    const value2 = await items.entity2.maxScale.getNumber();
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity2, value2);
                    }
                  }
                  break;
                }
                case "tiltStop": {
                  if (tools.ifValueEntryIs(items.entity2, "number")) {
                    const value2 = await tools.getValueEntryNumber(items.entity2);
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity2, value2);
                    }
                  }
                  break;
                }
                case "tiltClose": {
                  if (tools.ifValueEntryIs(items.entity2, "number")) {
                    const value2 = await items.entity2.minScale.getNumber();
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity2, value2);
                    }
                  }
                  break;
                }
              }
            } else if (items.entity2.value.type === "boolean") {
              if (action !== "tiltStop") {
                await items.entity2.value.setStateFlip();
              }
            }
          }
        }
        break;
      }
      case "up": {
        if (entry.type !== "shutter" && entry.type !== "shutter2") {
          break;
        }
        if (entry.data.up && entry.data.up.writeable) {
          await entry.data.up.setStateTrue();
          break;
        }
      }
      // eslint-disable-next-line no-fallthrough
      case "stop": {
        if (entry.type !== "shutter" && entry.type !== "shutter2") {
          break;
        }
        if (action === "stop" && entry.data.stop && entry.data.stop.writeable) {
          await entry.data.stop.setStateTrue();
          break;
        }
      }
      // eslint-disable-next-line no-fallthrough
      case "down": {
        if (entry.type === "shutter" || entry.type === "shutter2") {
          if (action === "down" && entry.data.down && entry.data.down.writeable) {
            await entry.data.down.setStateTrue();
            break;
          }
          if (entry.type === "shutter") {
            const items2 = entry.data;
            const list = await this.getListCommands(items2.setList);
            if (list !== null && list.length > 2) {
              switch (action) {
                case "up": {
                  await this.adapter.setForeignStateAsync(list[0].id, list[0].value);
                  break;
                }
                case "stop": {
                  await this.adapter.setForeignStateAsync(list[1].id, list[1].value);
                  break;
                }
                case "down": {
                  await this.adapter.setForeignStateAsync(list[2].id, list[2].value);
                  break;
                }
              }
            }
          }
          const items = entry.data;
          if (items.entity1 && items.entity1.value && items.entity1.minScale && items.entity1.maxScale) {
            if (items.entity1.value.type === "number") {
              switch (action) {
                case "up": {
                  if (tools.ifValueEntryIs(items.entity1, "number")) {
                    const value2 = await items.entity1.maxScale.getNumber();
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity1, value2);
                    }
                  }
                  break;
                }
                case "stop": {
                  if (tools.ifValueEntryIs(items.entity1, "number")) {
                    const value2 = await tools.getValueEntryNumber(items.entity1);
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity1, value2);
                    }
                  }
                  break;
                }
                case "down": {
                  if (tools.ifValueEntryIs(items.entity1, "number")) {
                    const value2 = await items.entity1.minScale.getNumber();
                    if (value2 !== null) {
                      await tools.setValueEntry(items.entity1, value2);
                    }
                  }
                  break;
                }
              }
            } else if (items.entity1.value.type === "boolean") {
              if (action !== "stop") {
                await items.entity1.value.setStateFlip();
              }
            }
          }
        }
        break;
      }
      /**
       * 100 is right 0 left
       */
      case "positionSlider": {
        if (entry.type === "shutter") {
          const items = entry.data;
          if (tools.ifValueEntryIs(items.entity1, "number")) {
            let v = parseInt(value.trim());
            v = !this.adapter.config.shutterClosedIsZero ? 100 - v : v;
            await tools.setValueEntry(items.entity1, v);
          }
        } else if (entry.type === "shutter2") {
          const items = entry.data;
          if (tools.ifValueEntryIs(items.entity1, "number")) {
            let v = parseInt(value.trim());
            v = this.adapter.config.shutterClosedIsZero ? 100 - v : v;
            await tools.setValueEntry(items.entity1, v);
          }
        }
        break;
      }
      /**
       * zu 100% geschlossen zu 0% geschlossen
       */
      case "tiltSlider": {
        if (entry.type === "shutter") {
          const items = entry.data;
          if (tools.ifValueEntryIs(items.entity2, "number")) {
            let v = parseInt(value.trim());
            v = !this.adapter.config.shutterClosedIsZero ? 100 - v : v;
            await tools.setValueEntry(items.entity2, v);
          }
        }
        break;
      }
      case "positionSlider1":
      case "positionSlider2":
      case "positionSlider3": {
        if (entry.type !== "number") {
          break;
        }
        const item = entry.data;
        for (let a = 1; a <= 3; a++) {
          const b = ["1", "2", "3"][a - 1];
          if (action === `positionSlider${b}` && item[`entity${b}`]) {
            const entity = item[`entity${b}`];
            if (entity) {
              {
                let v = parseInt(value.trim());
                const minValue = item[`minValue${b}`];
                let min = 0;
                if (minValue) {
                  min = (_H = await minValue.getNumber()) != null ? _H : 0;
                } else if (entity && entity.value && entity.value.common.min != void 0) {
                  min = entity.value.common.min;
                }
                const maxValue = item[`maxValue${b}`];
                let max = 100;
                if (maxValue) {
                  max = (_I = await maxValue.getNumber()) != null ? _I : 100;
                } else if (entity && entity.value && entity.value.common.max != void 0) {
                  max = entity.value.common.max;
                }
                v = v != null ? import_Color.Color.scale(v, min, max, 0, 100) : v;
                await tools.setScaledNumber(entity, Math.round(v));
              }
            }
          }
        }
        break;
      }
      case "number-set": {
        if (this.timeouts["number-set"]) {
          this.adapter.clearTimeout(this.timeouts["number-set"]);
        }
        if (this.unload || this.adapter.unload) {
          break;
        }
        if (entry.type === "number") {
          this.timeouts["number-set"] = this.adapter.setTimeout(
            async (value2) => {
              await tools.setValueEntry(entry.data.entity1, parseInt(value2), false);
            },
            150,
            value
          );
        } else if (entry.type === "fan") {
          this.timeouts["number-set"] = this.adapter.setTimeout(
            async (value2) => {
              await tools.setValueEntry(entry.data.speed, parseInt(value2), false);
            },
            150,
            value
          );
        }
        break;
      }
      case "timer-begin": {
        if (((_J = this.tempData) == null ? void 0 : _J.role) === "ss-timer") {
          await ((_K = this.parent.basePanel.screenSaver) == null ? void 0 : _K.startClockTimer(this.tempData.editSeconds));
          break;
        }
        if (((_L = this.tempData) == null ? void 0 : _L.role) === "alexa-alarm") {
          const view = await this.getAlexaAlarmView();
          if (view.entry && view.status === 0 && view.canStatus) {
            await ((_M = this.alexaAlarms) == null ? void 0 : _M.setEnabled(view.entry.id, true));
          }
          break;
        }
        if (((_N = this.tempData) == null ? void 0 : _N.role) === "alexa-timer") {
          if ((_O = await this.getAlexaTimerAccess()) == null ? void 0 : _O.canStart) {
            await ((_P = this.alexaTimer) == null ? void 0 : _P.start(Number(this.tempData.editSeconds) || 0));
          }
          break;
        }
        if (((_Q = this.tempData) == null ? void 0 : _Q.role) === "timer") {
          await this.startInternalTimer();
          break;
        }
        if (this.dataItems && this.dataItems.type == "timer" && this.dataItems.data) {
          this.dataItems.data.setValue2 && await this.dataItems.data.setValue2.setState(2);
        }
        break;
      }
      case "timer-start": {
        const input = (0, import_screensaver_timer.parseTimerInput)(value);
        if (!input || !this.tempData) {
          break;
        }
        const seconds = input[0] * 3600 + input[1] * 60 + input[2];
        const data = ((_R = this.dataItems) == null ? void 0 : _R.type) === "timer" ? this.dataItems.data : void 0;
        const set = data && this.getTimerWriteState(data);
        switch (this.tempData.role) {
          case "alexa-timer":
          case "ss-timer": {
            this.tempData.editSeconds = seconds;
            if (this.visibility) {
              await this.onStateTrigger();
            }
            break;
          }
          case "ex-alarm": {
            await (set == null ? void 0 : set.setState((0, import_screensaver_timer.nextAlarmTs)(input[1], input[2], Date.now())));
            break;
          }
          case "alexa-alarm": {
            const view = await this.getAlexaAlarmView();
            if (view.entry && view.canSet) {
              await ((_S = this.alexaAlarms) == null ? void 0 : _S.setTime(view.entry.id, input[1], input[2]));
            }
            break;
          }
          case "ex-timer": {
            await (set == null ? void 0 : set.setState((0, import_screensaver_timer.timerValueOf)(seconds, set.common.unit)));
            break;
          }
          case "timer": {
            this.clearInternalEnd();
            this.tempData.value = seconds;
            this.tempData.status = "stop";
            if (set) {
              const raw = (0, import_screensaver_timer.timerValueOf)(seconds, set.common.unit);
              this.tempData.ownSet = raw;
              await set.setState(raw);
            }
            await this.onInternalTimerChanged();
            break;
          }
        }
        break;
      }
      case "timer-finish":
      case "timer-clear": {
        if (((_T = this.tempData) == null ? void 0 : _T.role) === "ss-timer") {
          await ((_U = this.parent.basePanel.screenSaver) == null ? void 0 : _U.stopClockTimer());
          break;
        }
        if (((_V = this.tempData) == null ? void 0 : _V.role) === "alexa-timer") {
          const config = ((_W = this.dataItems) == null ? void 0 : _W.type) === "timer" ? this.dataItems.alexaTimer : void 0;
          if (config == null ? void 0 : config.followMedia) {
            await this.useAlexaTimer(config);
          }
          await ((_X = this.alexaTimer) == null ? void 0 : _X.stop());
          break;
        }
        if (((_Y = this.tempData) == null ? void 0 : _Y.role) === "alexa-alarm") {
          break;
        }
        const data = ((_Z = this.dataItems) == null ? void 0 : _Z.type) === "timer" ? this.dataItems.data : void 0;
        const reported = ((__ = this.tempData) == null ? void 0 : __.status) === "expired";
        if (((_$ = this.tempData) == null ? void 0 : _$.role) !== "timer") {
          await ((_aa = data == null ? void 0 : data.setValue2) == null ? void 0 : _aa.setState(0));
        }
        switch ((_ba = this.tempData) == null ? void 0 : _ba.role) {
          case "ex-timer": {
            const set = (_ca = data == null ? void 0 : data.entity1) == null ? void 0 : _ca.set;
            const actual = (_da = data == null ? void 0 : data.entity1) == null ? void 0 : _da.value;
            if (set == null ? void 0 : set.writeable) {
              await set.setState(0);
            }
            if (actual == null ? void 0 : actual.writeable) {
              await actual.setState(0);
            }
            break;
          }
          case "timer": {
            this.clearInternalEnd();
            this.tempData.value = 0;
            this.tempData.status = "stop";
            break;
          }
        }
        if (action === "timer-finish" && !reported) {
          await ((_ea = data == null ? void 0 : data.setValue1) == null ? void 0 : _ea.setStateTrue());
        }
        if (((_fa = this.tempData) == null ? void 0 : _fa.role) === "timer") {
          await this.onInternalTimerChanged();
        } else {
          this.notifyClockSource();
        }
        break;
      }
      case "timer-pause": {
        if (((_ga = this.tempData) == null ? void 0 : _ga.role) === "ss-timer" || ((_ha = this.tempData) == null ? void 0 : _ha.role) === "alexa-timer") {
          break;
        }
        if (((_ia = this.tempData) == null ? void 0 : _ia.role) === "alexa-alarm") {
          const view = await this.getAlexaAlarmView();
          if (view.entry && view.status === 2 && view.canStatus) {
            await ((_ja = this.alexaAlarms) == null ? void 0 : _ja.setEnabled(view.entry.id, false));
          }
          break;
        }
        if (((_ka = this.tempData) == null ? void 0 : _ka.role) === "timer") {
          this.clearInternalEnd();
          this.tempData.value = this.internalSeconds();
          this.tempData.status = "pause";
          await this.onInternalTimerChanged();
          break;
        }
        if (this.dataItems && this.dataItems.type == "timer" && this.dataItems.data) {
          this.dataItems.data.setValue2 && await this.dataItems.data.setValue2.setState(1);
        }
        break;
      }
      default: {
        return false;
      }
    }
    return true;
  }
  async onStateTrigger(id = "", from) {
    if (this.lastPopupType) {
      if (this.lastPopupType === "popupThermo") {
        await this.parent.onPopupRequest(this.id, "popupThermo", "", "", null);
        return;
      }
      const msg = await this.GeneratePopup(this.lastPopupType);
      if (msg) {
        this.sendToPanel(msg, false);
      }
    }
    if (from && this.parent.basePanel.isOnline && this.parent === this.parent.basePanel.screenSaver && this.parent.basePanel.screenSaver) {
      await this.parent.basePanel.screenSaver.onStateTrigger(id, from);
    }
  }
  async getListCommands(setList) {
    if (!setList) {
      return null;
    }
    let list = await setList.getObject();
    if (list === null) {
      const temp = await setList.getString();
      if (temp === null) {
        return null;
      }
      list = temp.split("|").map((a) => {
        const t = a.split("?");
        return typePageItem.islistCommandUnion(t[2]) ? { id: t[0], value: t[1], command: t[2] } : { id: t[0], value: t[1] };
      });
    }
    return list;
  }
  /**
   * Die Setzliste besteht aus 1 Arrays in Stringform mit trenner | und einem json mit trenner ? { id: t[0], value: t[1] }
   * oder { id: t[0], value: t[1], command: t[2]} command bitte in der funktion nachsehen. Hier sind meist nicht alle beschrieben
   *
   * Standardnutzung, NSPanelauswahl von z.B. Eintrag 2 benutzt das Element 2 aus diesem Array und setzt die ID auf den Wert value
   * 'flip': Liest den State mit ID ein, negiert den Wert und schreibt ihn wieder zurück. string, number, boolean möglich.
   */
  async setListCommand(entry, value) {
    var _a, _b, _c;
    const item = entry.data;
    if (!item || !("entityInSel" in item)) {
      return false;
    }
    const sList = item.entityInSel && await this.getListFromStates(
      item.entityInSel,
      item.valueList,
      entry.role,
      "valueList2" in item ? item.valueList2 : void 0
    );
    if (sList) {
      if ((entry.role === "spotify-speaker" || entry.role === "spotify-playlist" || entry.role === "spotify-tracklist") && sList.list !== void 0 && sList.list[parseInt(value)] !== void 0 && sList.states !== void 0 && sList.states[parseInt(value)] !== void 0 && item.entityInSel && item.entityInSel.set) {
        const v2 = parseInt(value);
        const index = sList.states[v2] || -1;
        if (index !== -1) {
          await item.entityInSel.set.setState(sList.states[v2]);
        }
      } else if (entry.role === "alexa-speaker" && sList.list !== void 0 && sList.list[parseInt(value)] !== void 0 && item.entityInSel && item.entityInSel.set) {
        const v2 = parseInt(value);
        const speaker = Array.isArray(this.tempData) ? this.tempData[v2] : void 0;
        const moveMusic = hasMoveMusic(this.parent) ? this.parent.moveMusic : true;
        if (moveMusic && ((_a = this.parent.currentItem) == null ? void 0 : _a.ident) && await this.parent.isPlaying()) {
          await this.adapter.setForeignStateAsync(
            `${this.parent.currentItem.ident}.Commands.textCommand`,
            `Schiebe Musik auf ${sList.list[v2]}`
          );
        }
        if (isAlexaSpeaker(speaker) && speaker.id && this.parent.card == "cardMedia") {
          await this.parent.updateCurrentPlayer(speaker.id, speaker.name);
        }
        const msg = await this.GeneratePopup("popupInSel");
        if (msg) {
          this.sendToPanel(msg, false);
        }
        return true;
      } else if (entry.role === "alexa-playlist" && sList.list !== void 0 && sList.list[parseInt(value)] !== void 0 && sList.states && sList.states[parseInt(value)] !== void 0 && this.tempData.length > 0) {
        const v2 = parseInt(value);
        if (((_b = this.dataItems) == null ? void 0 : _b.type) === "input_sel" && this.dataItems.data.valueList) {
          const dp = sList.states[v2];
          if (dp) {
            await this.adapter.setForeignStateAsync(dp, sList.list[v2], false);
          }
        }
      } else if (sList.states !== void 0 && sList.states[parseInt(value)] !== void 0 && item.entityInSel && item.entityInSel.value) {
        const target = item.entityInSel.set && item.entityInSel.set.writeable ? item.entityInSel.set : item.entityInSel.value;
        if (((_c = target.common) == null ? void 0 : _c.type) === "number") {
          await target.setState(parseInt(sList.states[parseInt(value)]));
        } else {
          await target.setState(sList.states[parseInt(value)]);
        }
        return true;
      }
    }
    if (!item.setList) {
      if (item.entityInSel) {
        let list2 = item.valueList && await item.valueList.getObject() || item.valueList && await item.valueList.getString() || [
          "1",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "10",
          "11",
          "12",
          "13"
        ];
        if (list2 !== null) {
          if (typeof list2 === "string") {
            list2 = list2.split("?");
          }
          if (Array.isArray(list2)) {
            list2.splice(48);
          }
        } else {
          list2 = [];
        }
        if (Array.isArray(list2) && list2.length > parseInt(value)) {
          if (item.entityInSel.set && item.entityInSel.set.writeable) {
            await item.entityInSel.set.setState(value);
          } else if (item.entityInSel.value && item.entityInSel.value.writeable) {
            await item.entityInSel.value.setState(value);
          }
          return true;
        }
      }
      return false;
    }
    const list = await this.getListCommands(item.setList);
    const v = value;
    if (list && list[v]) {
      try {
        const obj = await this.parent.basePanel.statesControler.getObjectAsync(list[v].id);
        if (!obj || !obj.common || obj.type !== "state") {
          throw new Error("Dont get obj!");
        }
        const type = obj.common.type;
        let newValue = null;
        switch (list[v].command) {
          case "flip": {
            const state = await this.adapter.getForeignStateAsync(list[v].id);
            if (state) {
              switch (typeof state.val) {
                case "string": {
                  switch (state.val) {
                    case "ON": {
                      newValue = "OFF";
                      break;
                    }
                    case "OFF": {
                      newValue = "ON";
                      break;
                    }
                    case "TRUE": {
                      newValue = "FALSE";
                      break;
                    }
                    case "FALSE": {
                      newValue = "TRUE";
                      break;
                    }
                    case "START": {
                      newValue = "STOP";
                      break;
                    }
                    case "STOP": {
                      newValue = "START";
                      break;
                    }
                    case "0": {
                      newValue = "1";
                      break;
                    }
                    case "1": {
                      newValue = "0";
                      break;
                    }
                  }
                  break;
                }
                case "number":
                case "bigint": {
                  newValue = state.val === 1 ? 0 : 1;
                  break;
                }
                case "boolean": {
                  newValue = !state.val;
                  break;
                }
                case "symbol":
                case "undefined":
                case "object":
                case "function":
                  return false;
              }
            }
            break;
          }
          case void 0: {
            newValue = this.adapter.library.convertToType(list[v].value, type);
          }
        }
        if (newValue !== null) {
          await this.adapter.setForeignStateAsync(
            list[v].id,
            newValue,
            list[v].id.startsWith(this.adapter.namespace)
          );
          return true;
        }
        this.log.error(`Try to set a null value to ${list[v].id}!`);
      } catch {
        this.log.error(`Id ${list[v].id} is not valid!`);
      }
    }
    return false;
  }
  /**
   * Requests the saved playlists of a squeezeboxrpc instance from the Logitech Media Server.
   *
   * @param inst - adapter instance, e.g. `squeezeboxrpc.0`
   * @returns list of playlists with id and name, empty on error
   */
  async getSqueezeboxPlaylists(inst) {
    const result = [];
    let response;
    try {
      response = await this.adapter.sendToAsync(
        inst,
        "cmdGeneral",
        { playerid: "", cmdArray: ["playlists", "0", "999", "tags:u"] },
        { timeout: 3e3 }
      );
    } catch (e) {
      this.log.warn(`Squeezebox playlists from ${inst} failed: ${String(e)}`);
      return result;
    }
    const getLoop = (data) => {
      if (!data || typeof data !== "object") {
        return void 0;
      }
      if ("playlists_loop" in data) {
        return data.playlists_loop;
      }
      if ("result" in data) {
        return getLoop(data.result);
      }
      return void 0;
    };
    const loop = getLoop(response);
    if (!Array.isArray(loop)) {
      this.log.debug(`Squeezebox playlists from ${inst}: no playlists in response ${JSON.stringify(response)}`);
      return result;
    }
    for (const entry of loop) {
      if (entry && typeof entry === "object" && "id" in entry && "playlist" in entry) {
        const name = typeof entry.playlist === "string" ? entry.playlist : "";
        if (name && entry.id != null) {
          result.push({ id: String(entry.id), name });
        }
      }
    }
    return result;
  }
  async getListFromStates(entityInSel, valueList, role, valueList2 = void 0) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const list = {};
    if (entityInSel && entityInSel.value) {
      if (role === "alexa-speaker") {
        if (entityInSel.value.options.dp) {
          list.list = [];
          list.states = [];
          for (const a in this.tempData) {
            list.list.push(this.tempData[a].name);
            list.states.push(this.tempData[a].name);
          }
          const dp = ((_a = this.parent.currentItem) == null ? void 0 : _a.ident) || ((_b = entityInSel == null ? void 0 : entityInSel.value) == null ? void 0 : _b.options.dp) || "";
          const index = this.tempData.findIndex((a) => dp.includes(a.id));
          if (index !== -1 && !list.value) {
            list.value = this.tempData[index].name;
          }
        }
      } else if (role === "alexa-playlist") {
        this.log.debug(`Get Alexa Playlist start`);
        const freshStates = await this.getAlexaPlaylistStates();
        if (freshStates) {
          this.tempData = freshStates;
        }
        if (((_c = this.dataItems) == null ? void 0 : _c.type) === "input_sel" && this.dataItems.data.valueList) {
          const raw = await this.dataItems.data.valueList.getObject();
          if (!Array.isArray(raw) || !raw.every((v) => typeof v === "string")) {
            this.log.error("Alexa playlist: valueList must be string[].");
          } else {
            const source = (_d = this.tempData) != null ? _d : [];
            const listOut = [];
            const statesOut = [];
            for (const entry of raw) {
              const sep = entry.indexOf(".");
              if (sep <= 0 || sep >= entry.length - 1) {
                this.log.warn(`Alexa playlist entry "${entry}" is invalid (expected "state.label").`);
                continue;
              }
              const stateToken = entry.slice(0, sep).trim();
              const label = entry.slice(sep + 1).trim();
              const matchedState = (0, import_adminShareConfig.findAlexaPlaylistState)(source, stateToken);
              if (!matchedState) {
                this.log.warn(
                  `Alexa playlist: no matching state for token "${stateToken}" source "${source.join(", ")}".`
                );
                continue;
              }
              listOut.push(label);
              statesOut.push(matchedState);
            }
            list.list = listOut;
            list.states = statesOut;
            list.value = "";
          }
        }
        this.log.debug(`Alexa Playlist list: finish`);
      } else if (role === "squeezebox-favorites") {
        const dp = "dp" in entityInSel.value.options ? entityInSel.value.options.dp : "";
        const inst = (dp || "").split(".").slice(0, 2).join(".");
        if (inst) {
          const filterRaw = valueList ? await valueList.getObject() : null;
          const filter = Array.isArray(filterRaw) && filterRaw.length > 0 ? filterRaw.filter((f) => typeof f === "string") : null;
          const states = await this.adapter.getForeignStatesAsync(`${inst}.Favorites.*`);
          const favorites = {};
          for (const id in states) {
            const parts = id.split(".");
            if (parts.length !== 5) {
              continue;
            }
            const key = parts[3];
            const prop = parts[4];
            const val = (_e = states[id]) == null ? void 0 : _e.val;
            favorites[key] = (_f = favorites[key]) != null ? _f : {};
            if (prop === "Name" && typeof val === "string") {
              favorites[key].name = val;
            } else if (prop === "id" && val != null) {
              favorites[key].id = String(val);
            } else if (prop === "isaudio") {
              favorites[key].isaudio = val === 1 || val === "1" || val === true;
            }
          }
          list.list = [];
          list.states = [];
          for (const fav of Object.values(favorites)) {
            if (!fav.isaudio || !fav.name || !fav.id) {
              continue;
            }
            if (filter && !filter.includes(fav.name)) {
              continue;
            }
            list.list.push(fav.name);
            list.states.push(fav.id);
          }
          list.value = "";
        }
      } else if (role === "squeezebox-playlist") {
        const dp = "dp" in entityInSel.value.options ? entityInSel.value.options.dp : "";
        const inst = (dp || "").split(".").slice(0, 2).join(".");
        if (inst) {
          const filterRaw = valueList ? await valueList.getObject() : null;
          const filter = Array.isArray(filterRaw) && filterRaw.length > 0 ? filterRaw.filter((f) => typeof f === "string") : null;
          list.list = [];
          list.states = [];
          list.value = "";
          for (const playlist of await this.getSqueezeboxPlaylists(inst)) {
            if (filter && !filter.includes(playlist.name)) {
              continue;
            }
            list.list.push(playlist.name);
            list.states.push(playlist.id);
          }
        }
      } else if (role === "spotify-speaker" || role === "spotify-playlist") {
        if (entityInSel.value.options.dp) {
          const o = await entityInSel.value.getCommonStates();
          const v = await entityInSel.value.getString();
          const al = await (valueList == null ? void 0 : valueList.getObject());
          if (o) {
            list.list = [];
            list.states = [];
            list.value = "";
            for (const a in o) {
              const str = String(o[a]).replace(/\r?\n/g, "").trim();
              const allow = !Array.isArray(al) || al.length === 0 || al.includes(str);
              if (allow) {
                list.list.push(str);
                list.states.push(a);
                if (a === v && !list.value) {
                  list.value = str;
                }
              }
            }
          }
        }
      } else if (role === "spotify-tracklist") {
        if (valueList2) {
          const arr = await valueList2.getObject();
          if (arr) {
            list.list = [];
            list.states = [];
            const v = await entityInSel.value.getString();
            for (let a = 0; a < arr.length; a++) {
              if (arr[a].id === v && !list.value) {
                list.value = `${arr[a].title}`;
              }
              list.list.push(`${arr[a].title}`);
              list.states.push(String(a + 1));
            }
            const value = await entityInSel.value.getNumber();
            if (value && !Number.isNaN(value) && !list.value) {
              list.value = list.list[value - 1];
            }
          }
        }
      } else if (["string", "number"].indexOf((_g = entityInSel.value.type) != null ? _g : "") !== -1 && (await entityInSel.value.getCommonStates() || valueList2 != null)) {
        let states = null;
        const value = await tools.getValueEntryString(entityInSel);
        switch (role) {
          /*case 'spotify-tracklist': {
              if (valueList) {
                  const val = (await valueList.getObject()) as NSPanel.spotifyPlaylist | null;
                  if (val) {
                      states = {};
                      for (let a = 0; a < val.length; a++) {
                          states[a + 1] = val[a].title;
                      }
                      list.value = value ?? undefined;
                  }
              }
              break;
          }*/
          case "2valuesIsValue": {
            if (!valueList || !valueList2) {
              this.log.error("2values requires both valueList and valueList2!");
              states = [];
              break;
            }
            const filter = await valueList.getObject() || [];
            let fulllist = await valueList2.getObject() || [];
            const isStringArray = (x) => Array.isArray(x) && x.every((v) => typeof v === "string");
            if (!isStringArray(filter) || !isStringArray(fulllist)) {
              this.log.error("2values: valueList/valueList2 must be string[]!");
              states = [];
              break;
            }
            list.value = value != null ? value : "";
            if (filter.length > 0) {
              fulllist = fulllist.filter((v) => filter.includes(v));
            }
            states = fulllist;
            break;
          }
          default: {
            states = await entityInSel.value.getCommonStates();
          }
        }
        if (value !== null && states) {
          list.list = [];
          list.states = [];
          if (Array.isArray(states)) {
            for (let a = 0; a < states.length; a++) {
              list.list.push(this.library.getTranslation(String(states[a])));
              if (role === "2valuesIsValue") {
                list.states.push(String(states[a]));
              } else {
                list.states.push(String(a));
              }
            }
            if (!list.value && role !== "2valuesIsValue") {
              list.value = states[parseInt(value)] || void 0;
            }
          } else {
            for (const a in states) {
              list.list.push(this.library.getTranslation(String(states[a])));
              list.states.push(String(a));
              if (!list.value) {
                list.value = states[value];
              }
            }
          }
        }
      } else if (["string", "number"].indexOf((_h = entityInSel.value.type) != null ? _h : "") !== -1 && valueList) {
        list.list = [];
        list.states = [];
        const v = await (valueList == null ? void 0 : valueList.getObject());
        if (v && Array.isArray(v) && v.every((ve) => typeof ve === "string")) {
          const value = await tools.getValueEntryString(entityInSel);
          for (let a = 0; a < v.length; a++) {
            const arr = v[a].split("?");
            if (arr.length >= 2) {
              list.list.push(this.library.getTranslation(arr[0]));
              list.states.push(String(arr[1]));
              if (!list.value && value !== null && String(arr[1]) === value) {
                list.value = arr[0];
              }
            } else {
              list.list.push(this.library.getTranslation(v[a]));
              list.states.push(String(a));
              if (!list.value && value !== null && String(a) === value) {
                list.value = v[a];
              }
            }
          }
        }
        if (!list.value) {
          list.value = await tools.getValueEntryString(entityInSel) || void 0;
        }
      }
    } else {
      list.list = [];
      list.states = [];
      const v = await (valueList == null ? void 0 : valueList.getObject());
      if (v && Array.isArray(v) && v.every((ve) => typeof ve === "string")) {
        for (let a = 0; a < v.length; a++) {
          const arr = v[a].split("?");
          if (arr.length >= 2) {
            list.list.push(this.library.getTranslation(arr[0]));
            list.states.push(String(arr[1]));
          } else {
            list.list.push(this.library.getTranslation(v[a]));
            list.states.push(String(a));
          }
        }
      }
    }
    return list;
  }
  static isPageItemTextDataItems(F) {
    return F && typeof F === "object" && "type" in F && F.type === "text";
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PageItem,
  SCREENSAVER_INDICATOR_TEXT_MAX_BYTES,
  timerIconText
});
//# sourceMappingURL=pageItem.js.map
