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
var tools_exports = {};
__export(tools_exports, {
  GetIconColor: () => GetIconColor,
  POPUP_TEXT_SIZE_DEFAULT: () => POPUP_TEXT_SIZE_DEFAULT,
  alignText: () => alignText,
  buildScrollingText: () => buildScrollingText,
  compareVersions: () => compareVersions,
  deepAssign: () => deepAssign,
  default: () => tools_default,
  dropIconFontWithoutGlyphs: () => dropIconFontWithoutGlyphs,
  formatHMS: () => formatHMS,
  formatInSelText: () => formatInSelText,
  getBatteryPowerColor: () => getBatteryPowerColor,
  getDecfromHue: () => getDecfromHue,
  getDecfromRGBThree: () => getDecfromRGBThree,
  getEnabled: () => getEnabled,
  getEnabledNumber: () => getEnabledNumber,
  getEntryColor: () => getEntryColor,
  getEntryTextOnOff: () => getEntryTextOnOff,
  getHeadlineText: () => getHeadlineText,
  getIconEntryColor: () => getIconEntryColor,
  getIconEntryValue: () => getIconEntryValue,
  getInternalDefaults: () => getInternalDefaults,
  getItemMesssage: () => getItemMesssage,
  getPayload: () => getPayload,
  getPayloadArray: () => getPayloadArray,
  getPayloadArrayRemoveTilde: () => getPayloadArrayRemoveTilde,
  getPayloadRemoveTilde: () => getPayloadRemoveTilde,
  getRGBFromValue: () => getRGBFromValue,
  getRGBfromRGBThree: () => getRGBfromRGBThree,
  getRegExp: () => getRegExp,
  getScaledNumber: () => getScaledNumber,
  getSliderCTFromValue: () => getSliderCTFromValue,
  getStringFromStringOrTranslated: () => getStringFromStringOrTranslated,
  getTasmotaVersionFromJson: () => getTasmotaVersionFromJson,
  getTemperaturColorFromValue: () => getTemperaturColorFromValue,
  getTranslation: () => getTranslation,
  getValueAutoUnit: () => getValueAutoUnit,
  getValueEntryBoolean: () => getValueEntryBoolean,
  getValueEntryNumber: () => getValueEntryNumber,
  getValueEntryString: () => getValueEntryString,
  getVersionAsNumber: () => getVersionAsNumber,
  headlineMaxChars: () => headlineMaxChars,
  ifValueEntryIs: () => ifValueEntryIs,
  insertLinebreak: () => insertLinebreak,
  isPortraitModel: () => isPortraitModel,
  isValidDate: () => isValidDate,
  isVersionGreaterOrEqual: () => isVersionGreaterOrEqual,
  isVersionOlder: () => isVersionOlder,
  isWebModel: () => isWebModel,
  menuMaxItems: () => menuMaxItems,
  messageItemDefault: () => messageItemDefault,
  notifyLines: () => notifyLines,
  popupTextSize: () => popupTextSize,
  setHuefromRGB: () => setHuefromRGB,
  setRGBThreefromRGB: () => setRGBThreefromRGB,
  setScaledNumber: () => setScaledNumber,
  setSliderCTFromValue: () => setSliderCTFromValue,
  setTriggeredToState: () => setTriggeredToState,
  setValueEntry: () => setValueEntry,
  shortenHeadline: () => shortenHeadline,
  siPrefixes: () => siPrefixes,
  stripIconFontSuffix: () => stripIconFontSuffix,
  toPanelLineBreaks: () => toPanelLineBreaks,
  webButtonsVisible: () => webButtonsVisible,
  withSizeSuffix: () => withSizeSuffix
});
module.exports = __toCommonJS(tools_exports);
var import_data_item = require("../controller/data-item");
var import_Color = require("../const/Color");
var import_icon_mapping = require("./icon_mapping");
var globals = __toESM(require("../types/function-and-const"));
var import_adminShareConfig = require("../types/adminShareConfig");
var import_page_item_defaults = require("./page-item-defaults");
var import_text_width = require("./text-width");
const messageItemDefault = {
  type: "input_sel",
  intNameEntity: "",
  icon: "",
  iconColor: "",
  displayName: "",
  optionalValue: ""
};
function ifValueEntryIs(i, type) {
  if (i && i.value && i.value.type) {
    return i.value.type === type;
  }
  return false;
}
async function setValueEntry(i, value, sca = true) {
  var _a;
  if (!i || !i.value) {
    return;
  }
  let res = value;
  if (typeof value === "number") {
    res = value / ((_a = i.factor && await i.factor.getNumber()) != null ? _a : 1);
    if (sca && i.minScale !== void 0 && i.maxScale !== void 0) {
      const min = await i.minScale.getNumber();
      const max = await i.maxScale.getNumber();
      if (min !== null && max !== null) {
        res = Math.round(import_Color.Color.scale(res, 0, 100, min, max));
      }
    }
  }
  if (i.set && i.set.writeable) {
    await i.set.setState(res);
  } else if (i.value.writeable) {
    await i.value.setState(res);
  } else if (i.set || i.value) {
    const t = i.set || i.value;
    t.log.warn(`${t.name || "???"} is not writeable`);
  }
}
async function getValueEntryNumber(i, s = true, options) {
  var _a, _b;
  if (!i) {
    return null;
  }
  const nval = i.value && await i.value.getNumber();
  if (nval !== null && nval !== void 0) {
    let res = nval * ((_a = i.factor && await i.factor.getNumber()) != null ? _a : 1);
    if (s && i.minScale !== void 0 && i.maxScale !== void 0) {
      const min = await i.minScale.getNumber();
      const max = await i.maxScale.getNumber();
      if (min !== null && max !== null) {
        res = import_Color.Color.scale(res, min, max, 0, 100);
      }
    }
    const d = (_b = "decimal" in i && i.decimal && await i.decimal.getNumber()) != null ? _b : null;
    if (!(options == null ? void 0 : options.ignoreDecimal) && d !== null && d !== false) {
      res = Math.round(res * 10 ** d) / 10 ** d;
    }
    if ("negate" in i && i.negate) {
      const reverse = await i.negate.getBoolean();
      if (reverse != null && reverse) {
        res = -res;
      }
    }
    return res;
  }
  return null;
}
function getScaledNumberRaw(n, min, max, oldValue = null) {
  if (min !== null && max !== null) {
    if (oldValue === null) {
      n = Math.round(import_Color.Color.scale(n, min, max, 0, 100));
    } else {
      n = import_Color.Color.scale(n, min, max, 0, 100);
      {
        n = Math.round(n);
      }
    }
  }
  return n;
}
async function getScaledNumber(i) {
  var _a;
  if (!i) {
    return null;
  }
  let value = i.value && await i.value.getNumber();
  if (value != null) {
    value = value * ((_a = i.factor && await i.factor.getNumber()) != null ? _a : 1);
    if (i.minScale !== void 0 && i.maxScale !== void 0) {
      const min = await i.minScale.getNumber();
      const max = await i.maxScale.getNumber();
      value = getScaledNumberRaw(value, min, max);
    }
    if ("negate" in i && i.negate) {
      const reverse = await i.negate.getBoolean();
      if (reverse != null && reverse) {
        value = -value;
      }
    }
    return value;
  }
  return null;
}
async function getTemperaturColorFromValue(i, dimmer = 100, dim = "linear") {
  if (!i) {
    return null;
  }
  const nval = i.value && await i.value.getNumber();
  const mode = i.mode && await i.mode.getString();
  let kelvin = 3500;
  if (nval !== null && nval !== void 0) {
    if (mode === "mired") {
      kelvin = 10 ** 6 / nval;
    } else {
      kelvin = nval;
    }
    let r = import_Color.Color.kelvinToRGB[Math.trunc(kelvin / 100) * 100];
    if (r) {
      r = dim === "perceptual" ? import_Color.Color.dimPerceptual(r, dimmer) : import_Color.Color.brightness(r, import_Color.Color.scale(dimmer, 0, 100, 0.3, 1));
    }
    return r ? String(import_Color.Color.rgb_dec565(r)) : null;
  }
  return null;
}
const CT_DEFAULT_RANGE = { kelvin: { min: 2200, max: 6500 }, mired: { min: 153, max: 500 } };
async function getSliderCTRange(i) {
  var _a;
  const mired = i.mode !== void 0 && await i.mode.getString() === "mired";
  let range = mired ? CT_DEFAULT_RANGE.mired : CT_DEFAULT_RANGE.kelvin;
  const minScale = i.minScale !== void 0 ? await i.minScale.getNumber() : null;
  const maxScale = i.maxScale !== void 0 ? await i.maxScale.getNumber() : null;
  const common = (_a = i.value) == null ? void 0 : _a.common;
  if (minScale !== null && maxScale !== null) {
    range = { min: minScale, max: maxScale };
  } else if (common && typeof common.min === "number" && typeof common.max === "number") {
    range = { min: common.min, max: common.max };
  }
  return mired ? { cold: range.min, warm: range.max } : { cold: range.max, warm: range.min };
}
async function getSliderCTFromValue(i) {
  if (!i || !i.value) {
    return null;
  }
  const nval = await i.value.getNumber();
  if (nval === null || nval === void 0) {
    return null;
  }
  const { cold, warm } = await getSliderCTRange(i);
  const r = Math.round(import_Color.Color.scale(nval, cold, warm, 0, 100));
  if (!Number.isFinite(r)) {
    return null;
  }
  return String(Math.max(0, Math.min(100, r)));
}
async function setSliderCTFromValue(i, value) {
  if (!i || !i.value || !Number.isFinite(value)) {
    return;
  }
  const { cold, warm } = await getSliderCTRange(i);
  const slider = Math.max(0, Math.min(100, value));
  await i.value.setState(Math.round(import_Color.Color.scale(slider, 0, 100, cold, warm)));
}
async function setScaledNumber(i, value) {
  var _a, _b, _c, _d, _e, _f;
  if (!i || !i.set && !i.value) {
    return;
  }
  if (i.minScale !== void 0 && i.maxScale !== void 0) {
    value = import_Color.Color.scale(value, 0, 100, (_a = await i.minScale.getNumber()) != null ? _a : 0, (_b = await i.maxScale.getNumber()) != null ? _b : 100);
  }
  if ((_c = i.set) == null ? void 0 : _c.options.scale) {
    const scale = i.set.options.scale;
    value = import_Color.Color.scale(value, 0, 100, scale.min, (_d = scale.max) != null ? _d : 100);
  }
  if ((_e = i.set) == null ? void 0 : _e.writeable) {
    await i.set.setState(value);
  } else if ((_f = i.value) == null ? void 0 : _f.writeable) {
    await i.value.setState(value);
  }
}
function stripIconFontSuffix(text) {
  return text.replace(/¬\d+$/, "");
}
const ICON_GLYPHS = /^[\uE000-\uFDFF]+$/;
function dropIconFontWithoutGlyphs(text) {
  const m = /^(.+)¬(\d+)$/s.exec(text);
  if (!m || (0, import_adminShareConfig.isIconTextSize)(Number(m[2])) || !ICON_GLYPHS.test(m[1])) {
    return text;
  }
  return m[1];
}
function withSizeSuffix(value, sizeSuffix) {
  return /¬\d+$/.test(value) ? value : value + sizeSuffix;
}
async function getIconEntryValue(i, on, def, defOff = null, getText = false) {
  var _a, _b;
  if (i === void 0) {
    return "";
  }
  on = on != null ? on : true;
  if (!i) {
    return import_icon_mapping.Icons.GetIcon(on ? def : defOff || def);
  }
  const textSize = i.textSize && await i.textSize.getNumber();
  const sizeSuffix = textSize != null ? `\xAC${textSize}` : "";
  const text = getText ? i.true && i.true.text && await getValueEntryString(i.true.text) || null : null;
  if (text !== null) {
    const textFalse = i.false && i.false.text && await getValueEntryString(i.false.text) || null;
    const conditions = ((_b = (_a = i.true) == null ? void 0 : _a.text) == null ? void 0 : _b.useValueConditions) ? await i.true.text.useValueConditions.getString() : null;
    let useValue = true;
    if (conditions) {
      try {
        useValue = !!new Function("val", `return ${conditions}`)(on);
      } catch (e) {
        console.warn("Error evaluating useValueConditions:", e);
      }
      if (!useValue) {
        on = !!on;
      }
    }
    if (useValue) {
      if (typeof on === "number" && textFalse !== null) {
        const scale = i.scale && await i.scale.getObject();
        if (globals.isPartialColorScaleElement(scale)) {
          if (scale.val_min && scale.val_min >= on || scale.val_max && scale.val_max <= on) {
            return withSizeSuffix(text, sizeSuffix);
          }
          textFalse;
        }
      }
      if (!on) {
        return withSizeSuffix(textFalse || text, sizeSuffix);
      }
      return withSizeSuffix(text, sizeSuffix);
    }
  }
  const icon = i.true && i.true.value && await i.true.value.getString() || null;
  if (icon === import_page_item_defaults.SHUTTER_POSITION_ICON) {
    const name = typeof on === "number" ? (0, import_page_item_defaults.getShutterIconByPosition)(on) : on ? import_page_item_defaults.pageItemDefaults.blind.iconOn : import_page_item_defaults.pageItemDefaults.blind.iconOff;
    return withSizeSuffix(import_icon_mapping.Icons.GetIcon(name), sizeSuffix);
  }
  const scaleM = i.scale && await i.scale.getObject();
  if (typeof on === "boolean") {
    const scale = globals.isPartialIconSelectScaleElement(scaleM) ? scaleM : { valIcon_min: 0, valIcon_max: 1 };
    if (scale.valIcon_min === 1 && scale.valIcon_max === 0) {
      on = !on;
    }
    if (scale.valIcon_best !== void 0 && scale.valIcon_best == 0) {
      on = !on;
    }
    if (!on) {
      return withSizeSuffix(
        import_icon_mapping.Icons.GetIcon(i.false && i.false.value && await i.false.value.getString() || defOff || icon || def),
        sizeSuffix
      );
    }
  } else if (typeof on === "number") {
    const scale = globals.isPartialIconSelectScaleElement(scaleM) ? scaleM : { valIcon_min: 0, valIcon_max: 1 };
    const swap = scale.valIcon_min > scale.valIcon_max;
    const min = swap ? scale.valIcon_max : scale.valIcon_min;
    const max = swap ? scale.valIcon_min : scale.valIcon_max;
    if (min < on && max > on) {
      return withSizeSuffix(
        import_icon_mapping.Icons.GetIcon(i.unstable && i.unstable.value && await i.unstable.value.getString() || icon || def),
        sizeSuffix
      );
    } else if (!swap && max > on || swap && min < on) {
      return withSizeSuffix(
        import_icon_mapping.Icons.GetIcon(i.false && i.false.value && await i.false.value.getString() || defOff || icon || def),
        sizeSuffix
      );
    }
  }
  return withSizeSuffix(import_icon_mapping.Icons.GetIcon(icon != null ? icon : def), sizeSuffix);
}
async function getIconEntryColor(i, value, def, defOff = null) {
  var _a, _b, _c;
  value = value != null ? value : true;
  if (typeof def === "number") {
    def = import_Color.Color.decToRgb(def);
  } else if (typeof def === "string") {
    def = import_Color.Color.decToRgb(parseInt(def));
  }
  if (typeof defOff === "number") {
    defOff = import_Color.Color.decToRgb(defOff);
  } else if (defOff === null) {
    defOff = null;
  } else if (typeof defOff === "string") {
    defOff = import_Color.Color.decToRgb(parseInt(defOff));
  }
  if (!i) {
    return String(import_Color.Color.rgb_dec565(def));
  }
  if (typeof value === "boolean") {
    const color = i.true && i.true.color && await i.true.color.getRGBDec();
    const scale = i.scale && await i.scale.getObject();
    if (scale) {
      if (globals.isIconColorScaleElement(scale)) {
        if (scale.val_min === 1 && scale.val_max === 0) {
          value = !value;
        }
        if (scale.val_best !== void 0 && scale.val_best == 0) {
          value = !value;
        }
      }
    }
    if (!value) {
      return (_c = (_b = (_a = i.false && i.false.color && await i.false.color.getRGBDec()) != null ? _a : defOff && String(import_Color.Color.rgb_dec565(defOff))) != null ? _b : color) != null ? _c : String(import_Color.Color.rgb_dec565(def));
    }
    return color != null ? color : String(import_Color.Color.rgb_dec565(def));
  } else if (typeof value === "number") {
    const rawCto = i.true && i.true.color && await i.true.color.getRGBValue();
    const rawCfrom = i.false && i.false.color && await i.false.color.getRGBValue();
    const scale = i.scale && await i.scale.getObject();
    return String(
      import_Color.Color.rgb_dec565(
        import_Color.Color.computeNumberScaleColor(
          value,
          rawCto || void 0,
          rawCfrom || void 0,
          scale || void 0,
          def
        )
      )
    );
  }
  return String(import_Color.Color.rgb_dec565(def));
}
async function getBatteryPowerColor(i, power) {
  const entry = power !== null && power < 0 ? i == null ? void 0 : i.true : power !== null && power > 0 ? i == null ? void 0 : i.false : i == null ? void 0 : i.unstable;
  const color = (entry == null ? void 0 : entry.color) && await entry.color.getRGBDec();
  return color || String(import_Color.Color.rgb_dec565(import_Color.Color.isRGB(import_Color.Color.neutral) ? import_Color.Color.neutral : import_Color.Color.HMIOn));
}
function getRGBFromValue(val, role) {
  if (val != null) {
    if (typeof val === "string") {
      try {
        const value = JSON.parse(val);
        if (import_Color.Color.isRGB(value)) {
          return value;
        }
      } catch {
        let value = val;
        if (typeof value === "string") {
          value = value.trim();
          if (value.startsWith("#")) {
            const v = import_Color.Color.ConvertWithColordtoRgb(value);
            if (import_Color.Color.isRGB(v)) {
              return v;
            }
          } else if (role === "level.color.name" || role === "level.color.rgb") {
            return import_Color.Color.ConvertWithColordtoRgb(value);
          }
        }
      }
    } else if (typeof val === "object") {
      if (import_Color.Color.isRGB(val)) {
        return val;
      }
    } else if (typeof val === "number") {
      return import_Color.Color.decToRgb(val);
    }
  }
  return void 0;
}
async function GetIconColor(item, value, min = null, max = null, offColor = null) {
  var _a, _b;
  if (item === void 0) {
    return "";
  }
  if (import_Color.Color.isRGB(item)) {
    const onColor2 = item;
    if (typeof value === "number") {
      let val = typeof value === "number" ? value : 0;
      const maxValue = max != null ? max : 100;
      const minValue = min != null ? min : 0;
      val = val > maxValue ? maxValue : val;
      val = val < minValue ? minValue : val;
      return String(
        import_Color.Color.rgb_dec565(
          !offColor ? import_Color.Color.darken(onColor2 ? onColor2 : import_Color.Color.HMIOn, import_Color.Color.scale(val, maxValue, minValue, 0, 1)) : import_Color.Color.Interpolate(
            offColor,
            onColor2 ? onColor2 : import_Color.Color.HMIOn,
            import_Color.Color.scale(val, maxValue, minValue, 0, 1)
          )
        )
      );
    }
    if (value) {
      return String(import_Color.Color.rgb_dec565(onColor2 ? onColor2 : import_Color.Color.HMIOn));
    }
    return String(import_Color.Color.rgb_dec565(offColor ? offColor : import_Color.Color.HMIOff));
  }
  const onColor = item.true && item.true.color && await item.true.color.getRGBValue();
  offColor = item.false && item.false.color && await item.false.color.getRGBValue() || null;
  if (typeof value === "number") {
    let val = typeof value === "number" ? value : 0;
    const maxValue = (_a = item.maxBri && await item.maxBri.getNumber() || max) != null ? _a : 100;
    const minValue = (_b = item.minBri && await item.minBri.getNumber() || min) != null ? _b : 0;
    val = val > maxValue ? maxValue : val;
    val = val < minValue ? minValue : val;
    return String(
      import_Color.Color.rgb_dec565(
        !offColor ? import_Color.Color.darken(onColor ? onColor : import_Color.Color.HMIOn, import_Color.Color.scale(val, maxValue, minValue, 0, 1)) : import_Color.Color.Interpolate(
          offColor,
          onColor ? onColor : import_Color.Color.HMIOn,
          import_Color.Color.scale(val, maxValue, minValue, 0, 1)
        )
      )
    );
  }
  if (value) {
    return String(import_Color.Color.rgb_dec565(onColor ? onColor : import_Color.Color.HMIOn));
  }
  return String(import_Color.Color.rgb_dec565(offColor ? offColor : import_Color.Color.HMIOff));
}
async function getEntryColor(i, value, def) {
  var _a, _b;
  if (i === void 0) {
    return "";
  }
  if (typeof def === "number") {
    def = String(def);
  } else if (typeof def !== "string") {
    def = String(import_Color.Color.rgb_dec565(def));
  }
  if (!i) {
    return def;
  }
  const color = i.true && await i.true.getRGBDec();
  if (!value) {
    return (_b = (_a = i.false && await i.false.getRGBDec()) != null ? _a : color) != null ? _b : def;
  }
  return color != null ? color : def;
}
async function getEntryTextOnOff(i, on, useCommon = false) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
  if (!i) {
    return null;
  }
  if (typeof on === "number") {
    on = on > 0;
  }
  let value = "";
  let v = null;
  if (!(0, import_data_item.isDataItem)(i)) {
    if ((0, import_data_item.isDataItem)(i.true)) {
      v = (_a = i.true && await i.true.getString()) != null ? _a : null;
      if (useCommon) {
        const states = (_b = i.true && i.true.common && i.true.common.states) != null ? _b : null;
        if (states && v !== null && typeof states === "object") {
          if (!Array.isArray(states)) {
            v = (_c = states[v]) != null ? _c : v;
          } else if (!isNaN(Number(v))) {
            v = (_d = states[Number(v)]) != null ? _d : v;
          }
        }
      }
      value = v != null ? v : "";
    } else {
      value = (_e = i.true && i.true.prefix && await i.true.prefix.getString()) != null ? _e : "";
      v = (_f = i.true && i.true.value && await i.true.value.getString()) != null ? _f : null;
      value += v != null ? v : "";
      value += (_g = i.true && i.true.suffix && await i.true.suffix.getString()) != null ? _g : "";
    }
    if (!(on != null ? on : true)) {
      let value2 = "";
      let v2 = null;
      if ((0, import_data_item.isDataItem)(i.false)) {
        v2 = (_h = i.false && await i.false.getString()) != null ? _h : null;
        if (useCommon) {
          const states = (_i = i.false && i.false.common && i.false.common.states) != null ? _i : null;
          if (states && v2 !== null && typeof states === "object") {
            if (!Array.isArray(states)) {
              v2 = (_j = states[v2]) != null ? _j : v2;
            } else if (!isNaN(Number(v2))) {
              v2 = (_k = states[Number(v2)]) != null ? _k : v2;
            }
          }
        }
        value2 = v2 != null ? v2 : "";
      } else {
        value2 = (_l = i.false && i.false.prefix && await i.false.prefix.getString()) != null ? _l : "";
        v2 = (_m = i.false && i.false.value && await i.false.value.getString()) != null ? _m : null;
        value2 += v2 != null ? v2 : "";
        value2 += (_n = i.false && i.false.suffix && await i.false.suffix.getString()) != null ? _n : "";
      }
      return v2 == null ? v == null ? null : value : value2;
    }
    return v == null ? null : value;
  }
  return (_o = await i.getString()) != null ? _o : null;
}
async function getHeadlineText(item, fallback, translate) {
  var _a, _b, _c;
  const name = (_a = item.headline && await item.headline.getString()) != null ? _a : fallback;
  const prefix = (_b = item.headlinePrefix && await item.headlinePrefix.getString()) != null ? _b : "";
  const suffix = (_c = item.headlineSuffix && await item.headlineSuffix.getString()) != null ? _c : "";
  return `${prefix}${translate(name)}${suffix}`;
}
async function getEnabled(items) {
  if (!items) {
    return null;
  }
  if (Array.isArray(items)) {
    const tasts = [];
    for (const item of items) {
      if (item) {
        tasts.push(item.getBoolean());
      }
    }
    const results = await Promise.all(tasts);
    return results.every((r) => r);
  }
  return await items.getBoolean();
}
async function getEnabledNumber(items) {
  if (!items) {
    return null;
  }
  if (Array.isArray(items)) {
    const tasts = [];
    for (const item of items) {
      if (item) {
        tasts.push(item.getNumber());
      }
    }
    const n = await Promise.all(tasts);
    return n.reduce((a, b) => a === null ? b : a + (b != null ? b : 0), null);
  }
  return await items.getNumber();
}
async function getValueEntryBoolean(i) {
  if (!i) {
    return null;
  }
  const nval = i.value && await i.value.getBoolean();
  if (nval !== void 0) {
    return nval;
  }
  return null;
}
async function getValueEntryString(i, v = null) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
  if (!i || !i.value) {
    return null;
  }
  const nval = v !== null ? v : await getValueEntryNumber(i);
  const format = (_a = i.dateFormat && await i.dateFormat.getObject()) != null ? _a : null;
  const unit = (_d = (_c = await ((_b = i.unit) == null ? void 0 : _b.getString())) != null ? _c : i.value.common.unit) != null ? _d : "";
  const prefix = (_f = await ((_e = i.prefix) == null ? void 0 : _e.getString())) != null ? _f : "";
  const suffix = (_h = await ((_g = i.suffix) == null ? void 0 : _g.getString())) != null ? _h : "";
  if (nval !== null && nval !== void 0) {
    let res2 = "";
    if (globals.isValueDateFormat(format)) {
      if (nval < 0) {
        return null;
      }
      const temp = new Date(nval);
      if (isValidDate(temp)) {
        res2 = temp.toLocaleString(format.local, format.format);
      }
    } else {
      const d = (_i = "decimal" in i && i.decimal && await i.decimal.getNumber()) != null ? _i : null;
      res2 = (0, import_adminShareConfig.formatEntryNumber)(nval, (_j = format && format.local) != null ? _j : "de-DE", d !== null && d !== false ? d : null);
    }
    res2 = prefix + res2 + unit + suffix;
    return res2;
  }
  let res = await i.value.getString();
  if (res != null) {
    if (globals.isValueDateFormat(format)) {
      const temp = new Date(res);
      if (isValidDate(temp)) {
        res = temp.toLocaleString(format.local, format.format);
      }
    }
    res = prefix + res + unit + suffix;
  }
  return res;
}
function alignText(text, size, align) {
  if (text.length >= size) {
    return text;
  }
  let text2 = "";
  const diff = size - text.length;
  if (align === "left") {
    text2 = text + " ".repeat(diff);
  } else if (align === "right") {
    text2 = " ".repeat(diff) + text;
  } else if (align === "center") {
    const right = Math.floor(diff / 2);
    const left = diff - right;
    text2 = " ".repeat(left) + text + " ".repeat(right);
  }
  return text2;
}
const siPrefixes = [
  // Unterhalb von 0
  { prefix: "f", name: "femto", factor: -5 },
  { prefix: "p", name: "pico", factor: -4 },
  { prefix: "n", name: "nano", factor: -3 },
  { prefix: "\u03BC", name: "micro", factor: -2 },
  { prefix: "m", name: "milli", factor: -1 },
  // Oberhalb von 0
  { prefix: "k", name: "kilo", factor: 1 },
  { prefix: "M", name: "mega", factor: 2 },
  { prefix: "G", name: "giga", factor: 3 },
  { prefix: "T", name: "tera", factor: 4 },
  { prefix: "P", name: "peta", factor: 5 }
];
async function getValueAutoUnit(i, v, space, unit = null, startFactor = null, minFactor = 0) {
  var _a, _b, _c;
  if (!i || !i.value) {
    return {};
  }
  if (v != null && unit == null || v == null && unit != null) {
    throw new Error("v and unit must be both null or both not null");
  }
  let value = v != null ? v : await getValueEntryNumber(i, void 0, { ignoreDecimal: true });
  const cUnit = ((_b = (_a = i.unit && await i.unit.getString()) != null ? _a : i.value.common.unit) != null ? _b : "").trim();
  const decimal = (_c = "decimal" in i && i.decimal && await i.decimal.getNumber()) != null ? _c : null;
  const fits = false;
  if (minFactor === void 0 || minFactor === null) {
    minFactor = 0;
    for (const p of siPrefixes) {
      if (cUnit.startsWith(p.prefix)) {
        minFactor = p.factor;
        break;
      }
    }
  }
  let res = "";
  let unitFactor = startFactor == null || startFactor < minFactor ? minFactor : startFactor;
  if (value !== null && value !== void 0) {
    const isNegativ = value < 0;
    value = Math.abs(value);
    let factor = 0;
    if (unit == null && cUnit !== null) {
      for (const p of siPrefixes) {
        if (cUnit.startsWith(p.prefix)) {
          unit = cUnit.substring(p.prefix.length);
          factor = p.factor;
          break;
        }
      }
      if (unit === null) {
        unit = cUnit;
      }
    }
    value *= 10 ** (3 * factor);
    let tempValue = value / 10 ** (3 * unitFactor);
    let d = decimal != null && decimal !== false ? decimal : 1;
    const calSpace = space - (d ? d + 1 : 0);
    d = calSpace > 3 ? d : d - (3 - calSpace);
    d = d < 0 ? 0 : d;
    let endlessCouter = 0;
    while (!fits) {
      if (unitFactor > 5 || unitFactor < minFactor || endlessCouter++ > 10) {
        res = unitFactor < minFactor ? (value / 10 ** (3 * ++unitFactor)).toFixed(d) : "error";
        break;
      }
      tempValue = Math.round(tempValue * 10 ** d) / 10 ** d;
      if (Math.round(tempValue * 10 ** d) === 0 || tempValue < 1 * 10 ** (Math.floor(calSpace / 2) - 1)) {
        tempValue = value / 10 ** (3 * --unitFactor);
        continue;
      }
      res = tempValue.toFixed(d);
      if (res.length > space) {
        if (tempValue >= 10 ** calSpace) {
          tempValue = value / 10 ** (3 * ++unitFactor);
          continue;
        }
      } else {
        break;
      }
    }
    res = isNegativ ? `-${res}` : res;
  }
  const index = siPrefixes.findIndex((a) => a.factor === unitFactor);
  unit = index !== -1 ? siPrefixes[index].prefix + unit : unit;
  return { value: res, unit, endFactor: unitFactor };
}
function getTranslation(library, key1, key2) {
  let result = key2 != null ? key2 : key1;
  if (key2 !== void 0) {
    result = library.getLocalTranslation(key1, key2);
  }
  result = library.getTranslation(result || key1);
  return result;
}
const getRGBfromRGBThree = async (item) => {
  var _a, _b, _c;
  if (!item) {
    return import_Color.Color.White;
  }
  const red = (_a = item.Red && await item.Red.getNumber()) != null ? _a : -1;
  const green = (_b = item.Green && await item.Green.getNumber()) != null ? _b : -1;
  const blue = (_c = item.Blue && await item.Blue.getNumber()) != null ? _c : -1;
  if (red === -1 || blue === -1 || green === -1) {
    return null;
  }
  return { r: red, g: green, b: blue };
};
const getDecfromRGBThree = async (item) => {
  const rgb = await getRGBfromRGBThree(item);
  if (!rgb) {
    return null;
  }
  return String(import_Color.Color.rgb_dec565(rgb));
};
const setRGBThreefromRGB = async (item, c) => {
  if (!item || !item.Red || !item.Green || !item.Blue) {
    return;
  }
  await item.Red.setState(c.r);
  await item.Green.setState(c.g);
  await item.Blue.setState(c.b);
};
const getDecfromHue = async (item) => {
  var _a;
  if (!item || !item.hue) {
    return null;
  }
  const hue = await item.hue.getNumber();
  let saturation = Math.abs((_a = item.saturation && await item.saturation.getNumber()) != null ? _a : 1);
  if (saturation > 1) {
    saturation = 1;
  }
  if (hue === null) {
    return null;
  }
  const arr = import_Color.Color.hsv2rgb(hue, saturation, 1);
  return String(import_Color.Color.rgb_dec565({ r: arr[0], g: arr[1], b: arr[2] }));
};
const setHuefromRGB = async (item, c) => {
  if (!item || !item.hue || !import_Color.Color.isRGB(c)) {
    return;
  }
  if (!item.hue.writeable) {
    return;
  }
  const hue = import_Color.Color.getHue(c.r, c.g, c.b);
  await item.hue.setState(hue);
};
function formatInSelText(text) {
  if (text === null || text === void 0) {
    return "error";
  }
  const words = Array.isArray(text) ? text : text.replaceAll("?", " ").replaceAll("__", "_").replaceAll("_", " ").split(/\s+/);
  if (words.every((word) => word === "")) {
    return "";
  }
  const MAX_LINE = 12;
  const MAX_LINE2 = 12;
  const TRUNCATE = 9;
  const line1 = [];
  let len1 = 0;
  for (const word of words) {
    if (len1 + word.length + (line1.length ? 1 : 0) > MAX_LINE) {
      break;
    }
    line1.push(word);
    len1 += word.length + 1;
  }
  const line2Words = words.slice(line1.length);
  let line2 = line2Words.join(" ");
  if (line2.length > MAX_LINE2) {
    line2 = `${line2.substring(0, TRUNCATE)}...`;
  }
  return line1.length > 0 ? `${line1.join(" ")}\r
${line2.trim()}` : line2.trim();
}
function getItemMesssage(msg) {
  var _a, _b, _c, _d, _e, _f;
  if (!msg || !msg.intNameEntity || !msg.type) {
    return "~~~~~";
  }
  const id = [];
  if (msg.mainId) {
    id.push(msg.mainId);
  }
  if (msg.subId) {
    id.push(msg.subId);
  }
  if (msg.intNameEntity) {
    id.push(msg.intNameEntity);
  }
  return getPayloadRemoveTilde(
    (_a = msg.type) != null ? _a : messageItemDefault.type,
    (_b = id.join("?")) != null ? _b : messageItemDefault.intNameEntity,
    (_c = msg.icon) != null ? _c : messageItemDefault.icon,
    (_d = msg.iconColor) != null ? _d : messageItemDefault.iconColor,
    (_e = msg.displayName) != null ? _e : messageItemDefault.displayName.replaceAll("~", "-"),
    (_f = msg.optionalValue) != null ? _f : messageItemDefault.optionalValue.replaceAll("~", "-")
  );
}
function getPayloadArrayRemoveTilde(s) {
  return s.map((i) => String(i).replaceAll("~", "-")).join("~");
}
function toPanelLineBreaks(text) {
  return text.replace(/\r?\n|\/r\/n/g, "\r\n");
}
function getPayloadRemoveTilde(...s) {
  return s.map((i) => i.replaceAll("~", "-")).join("~");
}
function getPayloadArray(s) {
  return s.join("~");
}
function getPayload(...s) {
  return s.join("~");
}
const isPlainObject = (v) => Object.prototype.toString.call(v) === "[object Object]";
const nn = (v) => v === null ? void 0 : v;
function isAtomicDataItem(o) {
  if (!isPlainObject(o)) {
    return false;
  }
  const mode = o.mode;
  const type = o.type;
  if (mode === "auto") {
    const hasQualifier = "regexp" in o || "role" in o || "commonType" in o;
    return !!hasQualifier;
  }
  if (type === "const") {
    return "constVal" in o;
  }
  if (type === "state" || type === "triggered") {
    return typeof o.dp === "string";
  }
  return false;
}
function deepAssign(def, source, level = 0) {
  if (level > 20) {
    throw new Error("Max level reached! Possible circular structure.");
  }
  def = nn(def);
  source = nn(source);
  if (source === void 0) {
    return cloneJson(def);
  }
  if (isPlainObject(def) && isPlainObject(source)) {
    if (isAtomicDataItem(source) || isAtomicDataItem(def)) {
      return cloneJson(source != null ? source : def);
    }
    const out = {};
    const keys = /* @__PURE__ */ new Set([...Object.keys(def), ...Object.keys(source)]);
    for (const k of keys) {
      const dv = nn(def[k]);
      const sv = nn(source[k]);
      if (sv === void 0) {
        out[k] = cloneJson(dv);
      } else if (isPlainObject(dv) && isPlainObject(sv)) {
        out[k] = deepAssign(dv, sv, level + 1);
      } else if (Array.isArray(dv) && Array.isArray(sv)) {
        out[k] = cloneJson(sv);
      } else {
        out[k] = cloneJson(sv);
      }
    }
    return out;
  }
  return cloneJson(source);
}
function cloneJson(v) {
  v = nn(v);
  if (v instanceof RegExp) {
    return new RegExp(v.source, v.flags);
  }
  if (Array.isArray(v)) {
    return v.map(cloneJson);
  }
  if (isPlainObject(v)) {
    const o = {};
    for (const k of Object.keys(v)) {
      o[k] = cloneJson(v[k]);
    }
    return o;
  }
  return v;
}
function getInternalDefaults(type, role, write = true) {
  return {
    name: "",
    type,
    role,
    read: true,
    write
  };
}
function setTriggeredToState(theObject, exclude) {
  if (theObject instanceof Array) {
    for (let i = 0; i < theObject.length; i++) {
      setTriggeredToState(theObject[i], exclude);
    }
  } else {
    for (const prop in theObject) {
      if (exclude.indexOf(prop) !== -1) {
        continue;
      }
      if (prop == "type") {
        if (theObject[prop] === "triggered") {
          theObject[prop] = "state";
        }
      }
      if (theObject[prop] instanceof Object || theObject[prop] instanceof Array) {
        setTriggeredToState(theObject[prop], exclude);
      }
    }
  }
}
function getRegExp(input, options) {
  if (!input) {
    return null;
  }
  if (input.startsWith("/") && input.lastIndexOf("/") > 0 && input.endsWith("/")) {
    const last = input.lastIndexOf("/");
    const pattern2 = input.slice(1, last);
    const flags = input.slice(last + 1);
    return new RegExp(pattern2, flags || void 0);
  }
  if (input.startsWith("/")) {
    console.warn(`getRegExp: string starts with '/' but not closed -> treating as literal string.`);
    input = input.slice(1);
  }
  let pattern = escapeRegex(input);
  if (!(options == null ? void 0 : options.startsWith)) {
    pattern = `.*?${pattern}`;
  } else {
    pattern = `^${pattern}`;
  }
  if (!(options == null ? void 0 : options.endsWith)) {
    pattern = `${pattern}.*?`;
  } else {
    pattern = `${pattern}$`;
  }
  return new RegExp(pattern);
}
function escapeRegex(s) {
  return s.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}
function insertLinebreak(text, lineLength) {
  if (lineLength <= 0 || !text) {
    return text;
  }
  const result = [];
  const lines = text.split("\n");
  for (const line of lines) {
    if (line.length <= lineLength) {
      result.push(line);
      continue;
    }
    let start = 0;
    const len = line.length;
    while (start < len) {
      const end = Math.min(start + lineLength, len);
      if (end === len) {
        result.push(line.slice(start));
        break;
      }
      const breakPos = line.lastIndexOf(" ", end);
      if (breakPos <= start) {
        result.push(line.slice(start, end));
        start = end;
      } else {
        result.push(line.slice(start, breakPos));
        start = breakPos + 1;
      }
    }
  }
  return result.join("\n");
}
function isValidDate(d) {
  if (!d) {
    return false;
  }
  return d instanceof Date && !isNaN(d.getTime());
}
function getVersionAsNumber(version) {
  return version.split(".").map((item, i) => parseInt(item) * Math.pow(1e3, 2 - i)).reduce((a, b) => a + b);
}
function isVersionGreaterOrEqual(a, b) {
  const aNum = getVersionAsNumber(a);
  const bNum = getVersionAsNumber(b);
  return aNum >= bNum;
}
function compareVersions(a, b) {
  const parse = (v) => {
    const m = typeof v === "string" ? v.match(/(\d+)\.(\d+)\.(\d+)/) : null;
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) {
    return null;
  }
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) {
      return pa[i] - pb[i];
    }
  }
  return 0;
}
function isVersionOlder(installed, available) {
  const cmp = compareVersions(installed, available);
  return cmp !== null && cmp < 0;
}
function buildScrollingText(title, options = {}) {
  var _a;
  const {
    maxSize = 35,
    prefix = "",
    suffix = "",
    sep = " ",
    rightFixed,
    gap = "      ",
    pos = 0,
    anchorRatio = 0.38
  } = options;
  const right = (_a = rightFixed != null ? rightFixed : suffix) != null ? _a : "";
  const useSep = right.length > 0 ? sep : "";
  const leftAvailable = maxSize - prefix.length - useSep.length - right.length;
  if (leftAvailable <= 0) {
    const fixed = `${prefix}${useSep}${right}`;
    return { text: fixed.slice(-maxSize), nextPos: pos };
  }
  if (title.length <= leftAvailable) {
    const extra = leftAvailable - title.length;
    const leftPad = Math.floor(extra / 2);
    const rightPad = extra - leftPad;
    const left2 = " ".repeat(leftPad) + title + " ".repeat(rightPad);
    return { text: `${prefix}${left2}${useSep}${right}`, nextPos: pos };
  }
  const cycle = gap + title + gap;
  const cycleLen = cycle.length;
  const doubled = cycle + cycle;
  const titleStart = gap.length;
  const anchor = Math.max(0, Math.min(1, anchorRatio));
  const viewAnchor = Math.floor(leftAvailable * anchor);
  const baseOff = (titleStart - viewAnchor + cycleLen) % cycleLen;
  const posNorm = (pos + baseOff) % cycleLen;
  const left = doubled.substr(posNorm, leftAvailable);
  const full = `${prefix}${left}${useSep}${right}`;
  const nextPos = (pos + 1) % cycleLen;
  return { text: full, nextPos };
}
function formatHMS(ms) {
  if (!Number.isFinite(ms) || ms < 0) {
    ms = 0;
  }
  const totalSeconds = Math.floor(ms / 1e3);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  const minutesStr = String(minutes);
  const secondsStr = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${minutesStr.padStart(2, "0")}:${secondsStr}`;
  }
  return `${minutesStr}:${secondsStr}`;
}
function getStringFromStringOrTranslated(adapter, input, def) {
  if (typeof input === "string") {
    return input;
  }
  if (adapter.language && input[adapter.language]) {
    return input[adapter.language];
  }
  if (input.en) {
    return input.en;
  }
  return def != null ? def : ``;
}
var tools_default = formatHMS;
function getTasmotaVersionFromJson(json, beta) {
  if (!json) {
    return "";
  }
  if (beta) {
    const b = json["tasmota-beta"];
    if (typeof b === "string" && b.trim()) {
      return b.trim();
    }
  }
  const v = json.tasmota;
  return typeof v === "string" ? v.trim() : "";
}
function isPortraitModel(model) {
  return model === "us-p" || model === "web-p";
}
function isWebModel(model) {
  return model === "web-p" || model === "web-l";
}
const MENU_MAX_ITEMS = {
  cardEntities: { eu: 4, "us-l": 4, "us-p": 5, "web-l": 4, "web-p": 8 },
  cardSchedule: { eu: 6, "us-l": 6, "us-p": 6, "web-l": 6, "web-p": 11 },
  cardGrid: { eu: 6, "us-l": 6, "us-p": 6, "web-l": 8, "web-p": 10 },
  cardGrid2: { eu: 8, "us-l": 8, "us-p": 9, "web-l": 10, "web-p": 15 },
  cardGrid3: { eu: 4, "us-l": 4, "us-p": 4, "web-l": 6, "web-p": 8 },
  cardMedia: { eu: 5, "us-l": 5, "us-p": 5, "web-l": 6, "web-p": 8 },
  cardThermo2: { eu: 9, "us-l": 9, "us-p": 9, "web-l": 9, "web-p": 9 }
};
function menuMaxItems(card, model) {
  return MENU_MAX_ITEMS[card][model];
}
const NOTIFY_LINES = {
  eu: [7, 5, 5, 4, 2, 1, 4, 4, 1],
  "us-l": [7, 5, 5, 4, 2, 1, 4, 4, 1],
  "us-p": [7, 5, 5, 4, 2, 1, 4, 4, 1],
  "web-l": [7, 5, 5, 4, 2, 1, 4, 4, 1],
  "web-p": [20, 15, 15, 10, 6, 3, 10, 10, 3]
};
function notifyLines(textSize, model) {
  var _a;
  const lines = NOTIFY_LINES[model];
  return (_a = lines[textSize]) != null ? _a : lines[0];
}
const POPUP_TEXT_SIZE_DEFAULT = 3;
function isPopupTextSize(n) {
  return n === 0 || n === 1 || n === 2 || n === 3 || n === 4 || n === 5 || n === 8;
}
function popupTextSize(textSize) {
  let n = Number.NaN;
  if (typeof textSize === "number") {
    n = textSize;
  } else if (typeof textSize === "string") {
    if (textSize.trim() === "") {
      return void 0;
    }
    n = Number(textSize);
  } else if (textSize == null) {
    return void 0;
  }
  return isPopupTextSize(n) ? n : POPUP_TEXT_SIZE_DEFAULT;
}
function webButtonsVisible(model, webButtons) {
  return webButtons != null ? webButtons : !isWebModel(model);
}
const HEADLINE_MAX_CHARS = {
  eu: 28,
  "us-l": 28,
  "us-p": 13,
  "web-p": 16,
  "web-l": 45
};
function headlineMaxChars(model) {
  return HEADLINE_MAX_CHARS[model];
}
function shortenHeadline(text, model, maxBytes) {
  if (!text) {
    return "";
  }
  const max = headlineMaxChars(model);
  const chars = Array.from(text);
  const fitsBytes = (s) => maxBytes === void 0 || Buffer.byteLength(s, "utf8") <= maxBytes;
  if (chars.length <= max && fitsBytes(text)) {
    return text;
  }
  let n = Math.min(chars.length, max - import_text_width.ELLIPSIS.length);
  while (n > 0 && !fitsBytes(`${chars.slice(0, n).join("")}${import_text_width.ELLIPSIS}`)) {
    n--;
  }
  return `${chars.slice(0, n).join("")}${import_text_width.ELLIPSIS}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  GetIconColor,
  POPUP_TEXT_SIZE_DEFAULT,
  alignText,
  buildScrollingText,
  compareVersions,
  deepAssign,
  dropIconFontWithoutGlyphs,
  formatHMS,
  formatInSelText,
  getBatteryPowerColor,
  getDecfromHue,
  getDecfromRGBThree,
  getEnabled,
  getEnabledNumber,
  getEntryColor,
  getEntryTextOnOff,
  getHeadlineText,
  getIconEntryColor,
  getIconEntryValue,
  getInternalDefaults,
  getItemMesssage,
  getPayload,
  getPayloadArray,
  getPayloadArrayRemoveTilde,
  getPayloadRemoveTilde,
  getRGBFromValue,
  getRGBfromRGBThree,
  getRegExp,
  getScaledNumber,
  getSliderCTFromValue,
  getStringFromStringOrTranslated,
  getTasmotaVersionFromJson,
  getTemperaturColorFromValue,
  getTranslation,
  getValueAutoUnit,
  getValueEntryBoolean,
  getValueEntryNumber,
  getValueEntryString,
  getVersionAsNumber,
  headlineMaxChars,
  ifValueEntryIs,
  insertLinebreak,
  isPortraitModel,
  isValidDate,
  isVersionGreaterOrEqual,
  isVersionOlder,
  isWebModel,
  menuMaxItems,
  messageItemDefault,
  notifyLines,
  popupTextSize,
  setHuefromRGB,
  setRGBThreefromRGB,
  setScaledNumber,
  setSliderCTFromValue,
  setTriggeredToState,
  setValueEntry,
  shortenHeadline,
  siPrefixes,
  stripIconFontSuffix,
  toPanelLineBreaks,
  webButtonsVisible,
  withSizeSuffix
});
//# sourceMappingURL=tools.js.map
