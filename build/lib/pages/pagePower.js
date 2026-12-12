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
var pagePower_exports = {};
__export(pagePower_exports, {
  MAX_POWER_SPEED: () => MAX_POWER_SPEED,
  POWER_VALUE_TILE_MASK_MIN_VERSION: () => POWER_VALUE_TILE_MASK_MIN_VERSION,
  PagePower: () => PagePower,
  buildPowerPage: () => buildPowerPage,
  buildPowerSlotData: () => buildPowerSlotData,
  getPowerSpeed: () => getPowerSpeed,
  powerSpeedFromValue: () => powerSpeedFromValue,
  powerValueTileMask: () => powerValueTileMask
});
module.exports = __toCommonJS(pagePower_exports);
var import_Page = require("../classes/Page");
var import_Color = require("../const/Color");
var import_tools = require("../const/tools");
var import_adminShareConfig = require("../types/adminShareConfig");
const POWER_VALUE_TILE_MASK_MIN_VERSION = "6.4.0";
function powerValueTileMask(valueOnly) {
  let mask = 0;
  for (let i = 0; i < valueOnly.length; i++) {
    if (valueOnly[i]) {
      mask += 2 ** i;
    }
  }
  return mask;
}
const PagePowerMessageDefault = {
  event: "entityUpd",
  headline: "Power Grid",
  navigation: "button~bSubPrev~~~~~button~bSubNext~~~~",
  homeValueTop: "",
  homeIcon: "",
  homeColor: "",
  homeName: "",
  homeValueBot: "",
  leftTop: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  },
  leftMiddle: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  },
  leftBottom: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  },
  rightTop: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  },
  rightMiddle: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  },
  rightBottom: {
    icon: "",
    iconColor: "",
    value: "",
    speed: 0,
    name: ""
  }
};
const MAX_POWER_SPEED = 120;
function powerSpeedFromValue(value, min, max) {
  const amount = Math.abs(value);
  let percent;
  if (min === null || max === null) {
    percent = amount;
  } else {
    const high = Math.max(Math.abs(min), Math.abs(max));
    const low = min > 0 && max > 0 ? Math.min(Math.abs(min), Math.abs(max)) : 0;
    percent = high > low ? import_Color.Color.scale(amount, low, high, 0, 100) : amount > low ? 100 : 0;
  }
  percent = Math.min(MAX_POWER_SPEED, Math.max(0, Math.round(percent)));
  return value < 0 ? -percent : percent;
}
async function getPowerSpeed(i) {
  var _a;
  if (!i) {
    return null;
  }
  const raw = i.value && await i.value.getNumber();
  if (raw == null) {
    return null;
  }
  const value = raw * ((_a = i.factor && await i.factor.getNumber()) != null ? _a : 1);
  const min = i.minScale ? await i.minScale.getNumber() : null;
  const max = i.maxScale ? await i.maxScale.getNumber() : null;
  let speed = powerSpeedFromValue(value, min, max);
  if (i.negate && await i.negate.getBoolean()) {
    speed = -speed;
  }
  return speed;
}
class PagePower extends import_Page.Page {
  //items: pages.PageBaseConfig['items'];
  items;
  index = 0;
  autoUnit = [];
  constructor(config, options) {
    super(config, options);
    if (options.config && options.config.card == "cardPower") {
      this.config = options.config;
      this.index = this.config.index;
    }
    this.minUpdateInterval = 2e3;
  }
  /**
   * Internal state of the internal sum. Keyed by the topic of the panel instance: the internal states
   * are shared by all panels, and the same page can exist on several panels (e.g. a hardware panel and
   * its web clone, which has the same name).
   *
   * @returns `///<topic>/<page>/powerSum`
   */
  get powerSumId() {
    return `///${this.basePanel.topic}/${this.name}/powerSum`;
  }
  async init() {
    var _a, _b;
    await this.basePanel.statesControler.setInternalState(
      this.powerSumId,
      0,
      true,
      { name: "", type: "number", role: "", read: true, write: true },
      this.onInternalCommand
    );
    const config = structuredClone(this.config);
    const tempConfig = this.enums || this.dpInit ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, void 0, this.enums) : config;
    const sumValue = (_b = (_a = tempConfig.data) == null ? void 0 : _a.homeValueBot) == null ? void 0 : _b.value;
    if (sumValue && sumValue.type === "internal" && sumValue.dp === `///${this.name}/powerSum`) {
      sumValue.dp = this.powerSumId;
    }
    const tempItem = await this.basePanel.statesControler.createDataItems(
      tempConfig,
      this
    );
    this.items = tempItem;
    this.items.card = "cardPower";
    await super.init();
  }
  onInternalCommand = async (id, _state) => {
    if (id === this.powerSumId) {
      const items = this.items;
      if (!items || items.card !== "cardPower") {
        return null;
      }
      const data = items.data;
      const l1 = await this.getElementSum(data.leftTop, 0);
      const l2 = await this.getElementSum(data.leftMiddle, 0);
      const l3 = await this.getElementSum(data.leftBottom, 0);
      const r1 = await this.getElementSum(data.rightTop, 0);
      const r2 = await this.getElementSum(data.rightMiddle, 0);
      const r3 = await this.getElementSum(data.rightBottom, 0);
      let gesamt = 0;
      let angepasst = [];
      if (this.adapter.config.pagePowerdata[this.index].power8_selInternalCalculation) {
        const negativValue = this.adapter.config.pagePowerdata[this.index].power8_selPowerSupply;
        const werte = [l1, l2, l3, r1, r2, r3];
        if (Array.isArray(negativValue) && negativValue.length > 0) {
          angepasst = werte.map((wert, index) => negativValue.includes(index + 1) ? wert : 0);
        } else {
          angepasst = werte;
        }
        gesamt = angepasst.reduce((summe, wert) => summe + wert, 0);
        this.log.debug(`Angepasste Summe: ${gesamt}`);
        return String(gesamt);
      }
    }
    return null;
  };
  /**
   * Removes the internal state of the sum (callback {@link onInternalCommand}) - a new page of the
   * same panel registers it again.
   */
  async delete() {
    await this.basePanel.statesControler.deletePageLoop(this.onInternalCommand);
    await super.delete();
  }
  /**
   * Page config of a script page `cardPower` from a migrated entry of the page config
   * (deprecated transition after the migration of the table "Page Power"): the entry delivers the
   * content, the script the navigation. The page keeps the script name as id, so prev/next in the
   * script still match even if the migration renamed the entry.
   *
   * @param configManager the running ConfigManager
   * @param entry power entry of the page config
   * @param gridItem page base to extend
   * @param page the script page definition
   */
  static getPowerPageConfigFromEntry(configManager, entry, gridItem, page) {
    const { config } = buildPowerPage(entry, configManager.adapter, page.uniqueName);
    return {
      ...gridItem,
      uniqueID: page.uniqueName,
      alwaysOn: gridItem.alwaysOn === "always" || entry.alwaysOn === "always" ? "always" : "none",
      hidden: !!(gridItem.hidden || entry.hidden),
      ...config ? { config } : {},
      pageItems: []
    };
  }
  async update() {
    var _a, _b, _c, _d;
    if (!this.visibility) {
      return;
    }
    await super.update();
    const message = {};
    let valueMask = 0;
    const config = this.adapter.config.pagePowerdata[this.index];
    if (this.items && config != null) {
      const items = this.items;
      message.headline = this.library.getTranslation(
        (_b = (_a = items.data.headline && await items.data.headline.getString()) != null ? _a : config.headline) != null ? _b : ""
      );
      message.navigation = this.getNavigation();
      const data = items.data;
      message.homeIcon = await (0, import_tools.getIconEntryValue)(data.homeIcon, true, "");
      message.homeColor = await (0, import_tools.getIconEntryColor)(data.homeIcon, true, import_Color.Color.White);
      message.homeValueTop = (_c = await (0, import_tools.getValueEntryString)(data.homeValueTop)) != null ? _c : "";
      message.homeValueBot = (_d = await (0, import_tools.getValueEntryString)(data.homeValueBot)) != null ? _d : "";
      message.leftTop = await this.getElementUpdate(data.leftTop, 0);
      message.leftMiddle = await this.getElementUpdate(data.leftMiddle, 1);
      message.leftBottom = await this.getElementUpdate(data.leftBottom, 2);
      message.rightTop = await this.getElementUpdate(data.rightTop, 3);
      message.rightMiddle = await this.getElementUpdate(data.rightMiddle, 4);
      message.rightBottom = await this.getElementUpdate(data.rightBottom, 5);
      if (this.sendsValueTileMask()) {
        const slots = [
          data.leftTop,
          data.leftMiddle,
          data.leftBottom,
          data.rightTop,
          data.rightMiddle,
          data.rightBottom
        ];
        valueMask = powerValueTileMask(await Promise.all(slots.map((slot) => this.isValueTile(slot))));
      }
    }
    this.sendToPanel(this.getMessage(message, valueMask), false);
  }
  /**
   * Whether the panel reads the bit mask of the value tiles (field 70): the web panel always, a TFT from
   * {@link POWER_VALUE_TILE_MASK_MIN_VERSION} on.
   */
  sendsValueTileMask() {
    return this.basePanel.isVirtual || this.basePanel.meetsVersion(POWER_VALUE_TILE_MASK_MIN_VERSION);
  }
  /**
   * Whether a tile shows icon and value only.
   *
   * @param item the data items of the tile
   */
  async isValueTile(item) {
    return !!((item == null ? void 0 : item.valueOnly) && await item.valueOnly.getBoolean());
  }
  async getElementSum(item, num) {
    if (item === void 0) {
      return num;
    }
    if (item.valueOnly && await item.valueOnly.getBoolean()) {
      return num;
    }
    const value = await (0, import_tools.getValueEntryNumber)(item.value);
    return value !== null ? value + num : num;
  }
  /**
   * What the color of a tile is computed from. With a color scale the number runs along the scale. Without one
   * the two colors are meant as "positive" and "negative" (docs: switch point 0, color Min empty = color Max) -
   * a number would make the scale function return color Max for every value but 0, so the sign decides.
   *
   * @param value the value of the tile
   * @param hasScale true when the tile has a color scale
   * @returns the number for the scale, else the sign as boolean (true = positive or 0)
   */
  static colorInput(value, hasScale) {
    return hasScale ? value : value >= 0;
  }
  async getElementUpdate(item, index) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    if (item === void 0) {
      return void 0;
    }
    const message = {};
    const value = await (0, import_tools.getValueEntryNumber)(item.value);
    if (value === null) {
      return void 0;
    }
    const valueOnly = await this.isValueTile(item);
    message.icon = (_a = await (0, import_tools.getIconEntryValue)(item.icon, value >= 0, "")) != null ? _a : void 0;
    message.iconColor = (_c = await (0, import_tools.getIconEntryColor)(item.icon, PagePower.colorInput(value, !!((_b = item.icon) == null ? void 0 : _b.scale)), import_Color.Color.White)) != null ? _c : void 0;
    message.name = (_d = await (0, import_tools.getEntryTextOnOff)(item.text, value >= 0)) != null ? _d : void 0;
    message.speed = (_e = await getPowerSpeed(item.speed)) != null ? _e : void 0;
    if ((_g = await ((_f = item.autoUnit) == null ? void 0 : _f.getBoolean())) != null ? _g : true) {
      if (this.autoUnit[index] === void 0) {
        const unitEntry = await ((_h = item.targetUnit) == null ? void 0 : _h.getNumber());
        if (unitEntry != null) {
          this.autoUnit[index] = unitEntry;
        }
      }
      const {
        value: newValue,
        unit,
        endFactor
      } = await (0, import_tools.getValueAutoUnit)(item.value, null, 6, null, this.autoUnit[index]);
      this.autoUnit[index] = endFactor || 0;
      message.value = `${newValue}${unit ? ` ${unit}` : ""}`;
      this.log.debug(`getElementUpdate ${value} ${newValue} ${unit} ${endFactor}`);
    } else {
      message.value = (_i = await (0, import_tools.getValueEntryString)(item.value)) != null ? _i : "";
    }
    if (valueOnly && this.sendsValueTileMask() && this.portraitValueTile()) {
      message.value = message.value.replace(/ (?=[^ ]*$)/, "\r\n");
    }
    return message;
  }
  /** portrait models draw the value of a value tile in the narrow column of the icon (us-p, web-p) */
  portraitValueTile() {
    const model = this.basePanel.info.nspanel.model;
    return model === "us-p" || model === "web-p";
  }
  /**
   * The entityUpd payload; the mask of the value tiles (field 70) is appended only when a bit is set, so the
   * payload of a page without value tiles stays the one every TFT knows.
   *
   * @param message the message
   * @param valueMask bit mask of the value tiles ({@link powerValueTileMask}), 0 = not appended
   */
  getMessage(message, valueMask = 0) {
    let result = PagePowerMessageDefault;
    result = (0, import_tools.deepAssign)(result, message);
    const payload = (0, import_tools.getPayload)(
      (0, import_tools.getPayloadRemoveTilde)("entityUpd", this.shortHeadline(result.headline)),
      result.navigation,
      (0, import_tools.getPayloadRemoveTilde)(
        "",
        "",
        result.homeIcon,
        result.homeColor,
        result.homeName,
        result.homeValueBot,
        "",
        "",
        "",
        "",
        "",
        "",
        result.homeValueTop,
        ""
      ),
      (0, import_tools.getPayload)(
        this.getMessageItem(result.leftTop),
        this.getMessageItem(result.leftMiddle),
        this.getMessageItem(result.leftBottom),
        this.getMessageItem(result.rightTop),
        this.getMessageItem(result.rightMiddle),
        this.getMessageItem(result.rightBottom)
      )
    );
    return valueMask > 0 ? (0, import_tools.getPayload)(payload, String(valueMask)) : payload;
  }
  getMessageItem(i) {
    var _a, _b, _c, _d, _e;
    if (!i) {
      return (0, import_tools.getPayloadRemoveTilde)("", "", "", "", "", "", "");
    }
    this.log.debug(`${i.icon} ${i.iconColor} ${i.name}  ${i.value} ${String(i.speed)}`);
    return (0, import_tools.getPayloadRemoveTilde)(
      "",
      "",
      (_a = i.icon) != null ? _a : "",
      (_b = i.iconColor) != null ? _b : "",
      (_c = i.name) != null ? _c : "",
      (_d = i.value) != null ? _d : "",
      String((_e = i.speed) != null ? _e : "")
    );
  }
  async onStateTrigger() {
    await this.update();
  }
  onVisibilityChange(val) {
    if (val) {
      this.autoUnit = [];
    }
    return super.onVisibilityChange(val);
  }
  async onButtonEvent(_event) {
  }
}
function mapPowerTargetUnit(unit) {
  switch (unit) {
    case "kW":
      return 1;
    case "MW":
      return 2;
    case "W":
      return 0;
    default:
      return void 0;
  }
}
function buildPowerSlotData(slot) {
  var _a, _b, _c, _d, _e, _f;
  const s = slot != null ? slot : {};
  const stateId = (s.state || "").trim();
  const fullScale = (0, import_adminShareConfig.isIconColorScaleElement)(s.scale) ? s.scale : void 0;
  const useColorScale = fullScale !== void 0 || !!s.useColorScale;
  const iconColor = fullScale ? s.iconColor || "" : useColorScale ? "" : s.iconColor || "";
  const falseIcon = s.falseIcon || "";
  const falseColor = s.falseColor || "";
  const unitSuffix = s.valueUnit ? ` ${s.valueUnit}` : "";
  const valueOnly = s.view === "value";
  const autoUnit = s.autoUnit !== false;
  const icon = {
    true: {
      value: { type: "const", constVal: s.icon || "" },
      color: { type: "const", constVal: iconColor }
    },
    // icon / color of a negative value (the runtime asks for value >= 0); missing parts fall back to `true`
    false: falseIcon || falseColor ? {
      value: { type: "const", constVal: falseIcon },
      color: { type: "const", constVal: falseColor }
    } : void 0
  };
  if (fullScale) {
    icon.scale = { type: "const", constVal: { ...fullScale } };
  } else if (useColorScale) {
    icon.scale = {
      type: "const",
      constVal: {
        val_min: (_a = s.minColorScale) != null ? _a : 0,
        val_max: (_b = s.maxColorScale) != null ? _b : 1e4,
        val_best: (_c = s.bestColorScale) != null ? _c : 0,
        mode: "triGrad"
      }
    };
  }
  const value = stateId ? {
    value: { type: "triggered", dp: stateId },
    decimal: { type: "const", constVal: (_d = s.valueDecimal) != null ? _d : 0 },
    unit: { type: "const", constVal: unitSuffix }
  } : void 0;
  const speed = stateId && !valueOnly ? {
    value: { type: "triggered", dp: stateId },
    minScale: { type: "const", constVal: (_e = s.minSpeedScale) != null ? _e : 0 },
    maxScale: { type: "const", constVal: (_f = s.maxSpeedScale) != null ? _f : 1e4 },
    negate: { type: "const", constVal: !!s.reverse }
  } : void 0;
  const targetUnit = autoUnit ? mapPowerTargetUnit(s.valueUnit) : void 0;
  return {
    icon,
    value,
    speed,
    text: { true: { type: "const", constVal: valueOnly ? "" : s.entityHeadline || "" } },
    targetUnit: targetUnit ? { type: "const", constVal: targetUnit } : void 0,
    valueOnly: { type: "const", constVal: valueOnly },
    autoUnit: { type: "const", constVal: autoUnit }
  };
}
function buildPowerPage(entry, adapter, pageName = entry.uniqueName, stateHeadline) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E;
  const cfg = adapter.config || {};
  if (!Array.isArray(cfg.pagePowerdata)) {
    cfg.pagePowerdata = [];
  }
  const slotMap = [
    [1, entry.leftTop],
    [2, entry.leftMiddle],
    [3, entry.leftBottom],
    [4, entry.rightTop],
    [5, entry.rightMiddle],
    [6, entry.rightBottom]
  ];
  const synth = {
    pageName,
    headline: entry.headline || "",
    alwaysOnDisplay: entry.alwaysOn === "always",
    hiddenByTrigger: !!entry.hidden,
    power7_state: ((_a = entry.homeTop) == null ? void 0 : _a.state) || "",
    power7_valueDecimal: (_c = (_b = entry.homeTop) == null ? void 0 : _b.valueDecimal) != null ? _c : 0,
    power7_valueUnit: ((_d = entry.homeTop) == null ? void 0 : _d.valueUnit) || "W",
    power8_state: ((_e = entry.homeBot) == null ? void 0 : _e.state) || "",
    power8_valueDecimal: (_g = (_f = entry.homeBot) == null ? void 0 : _f.valueDecimal) != null ? _g : 0,
    power8_valueUnit: ((_h = entry.homeBot) == null ? void 0 : _h.valueUnit) || "W",
    power8_selInternalCalculation: !!((_i = entry.homeBot) == null ? void 0 : _i.selInternalCalculation),
    power8_selPowerSupply: Array.isArray((_j = entry.homeBot) == null ? void 0 : _j.selPowerSupply) ? entry.homeBot.selPowerSupply : []
  };
  for (const [i, s] of slotMap) {
    const cur = s != null ? s : {};
    synth[`power${i}_state`] = cur.state || "";
    synth[`power${i}_icon`] = cur.icon || "";
    synth[`power${i}_iconColor`] = cur.iconColor || "";
    synth[`power${i}_valueDecimal`] = (_k = cur.valueDecimal) != null ? _k : 0;
    synth[`power${i}_valueUnit`] = cur.valueUnit || "W";
    synth[`power${i}_entityHeadline`] = cur.entityHeadline || "";
    const fullScale = (0, import_adminShareConfig.isIconColorScaleElement)(cur.scale) ? cur.scale : void 0;
    synth[`_power${i}_useColorScale`] = fullScale !== void 0 || !!cur.useColorScale;
    synth[`power${i}_minColorScale`] = (_m = (_l = fullScale == null ? void 0 : fullScale.val_min) != null ? _l : cur.minColorScale) != null ? _m : 0;
    synth[`power${i}_maxColorScale`] = (_o = (_n = fullScale == null ? void 0 : fullScale.val_max) != null ? _n : cur.maxColorScale) != null ? _o : 1e4;
    synth[`power${i}_bestColorScale`] = (_q = (_p = fullScale == null ? void 0 : fullScale.val_best) != null ? _p : cur.bestColorScale) != null ? _q : 0;
    synth[`power${i}_minSpeedScale`] = (_r = cur.minSpeedScale) != null ? _r : 0;
    synth[`power${i}_maxSpeedScale`] = (_s = cur.maxSpeedScale) != null ? _s : 1e4;
    synth[`power${i}_reverse`] = !!cur.reverse;
    synth[`power${i}_view`] = cur.view === "value" ? "value" : "flow";
    synth[`power${i}_autoUnit`] = cur.autoUnit !== false;
  }
  const existingIdx = cfg.pagePowerdata.findIndex((p) => p && typeof p === "object" && p.pageName === pageName);
  let index;
  if (existingIdx >= 0) {
    cfg.pagePowerdata[existingIdx] = synth;
    index = existingIdx;
  } else {
    index = cfg.pagePowerdata.length;
    cfg.pagePowerdata.push(synth);
  }
  const homeBotInternal = !!((_t = entry.homeBot) == null ? void 0 : _t.selInternalCalculation);
  const homeBotState = (((_u = entry.homeBot) == null ? void 0 : _u.state) || "").trim();
  const homeBotUnitSuffix = ((_v = entry.homeBot) == null ? void 0 : _v.valueUnit) ? ` ${entry.homeBot.valueUnit}` : "";
  const homeValueBot = homeBotInternal ? {
    value: { type: "internal", dp: `///${pageName}/powerSum` },
    decimal: { type: "const", constVal: (_x = (_w = entry.homeBot) == null ? void 0 : _w.valueDecimal) != null ? _x : 0 },
    unit: { type: "const", constVal: homeBotUnitSuffix }
  } : homeBotState ? {
    value: { type: "triggered", dp: homeBotState },
    decimal: { type: "const", constVal: (_z = (_y = entry.homeBot) == null ? void 0 : _y.valueDecimal) != null ? _z : 0 },
    unit: { type: "const", constVal: homeBotUnitSuffix }
  } : void 0;
  const homeTopState = (((_A = entry.homeTop) == null ? void 0 : _A.state) || "").trim();
  const homeTopUnitSuffix = ((_B = entry.homeTop) == null ? void 0 : _B.valueUnit) ? ` ${entry.homeTop.valueUnit}` : "";
  const homeValueTop = homeTopState ? {
    value: { type: "triggered", dp: homeTopState },
    decimal: { type: "const", constVal: (_D = (_C = entry.homeTop) == null ? void 0 : _C.valueDecimal) != null ? _D : 0 },
    unit: { type: "const", constVal: homeTopUnitSuffix }
  } : void 0;
  return {
    uniqueID: pageName,
    hidden: !!entry.hidden,
    alwaysOn: (_E = entry.alwaysOn) != null ? _E : "none",
    dpInit: "",
    config: {
      card: "cardPower",
      index,
      data: {
        headline: stateHeadline != null ? stateHeadline : { type: "const", constVal: entry.headline || entry.uniqueName },
        homeIcon: { true: { value: { type: "const", constVal: "home" } }, false: void 0 },
        homeValueTop,
        homeValueBot,
        leftTop: buildPowerSlotData(entry.leftTop),
        leftMiddle: buildPowerSlotData(entry.leftMiddle),
        leftBottom: buildPowerSlotData(entry.leftBottom),
        rightTop: buildPowerSlotData(entry.rightTop),
        rightMiddle: buildPowerSlotData(entry.rightMiddle),
        rightBottom: buildPowerSlotData(entry.rightBottom)
      }
    },
    pageItems: []
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  MAX_POWER_SPEED,
  POWER_VALUE_TILE_MASK_MIN_VERSION,
  PagePower,
  buildPowerPage,
  buildPowerSlotData,
  getPowerSpeed,
  powerSpeedFromValue,
  powerValueTileMask
});
//# sourceMappingURL=pagePower.js.map
