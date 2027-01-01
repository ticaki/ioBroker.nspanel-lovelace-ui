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
var admin_screensaver_item_exports = {};
__export(admin_screensaver_item_exports, {
  hexToScriptRGB: () => hexToScriptRGB,
  screensaverFallbackIcon: () => screensaverFallbackIcon,
  screensaverItemToScript: () => screensaverItemToScript,
  screensaverRawToScript: () => screensaverRawToScript
});
module.exports = __toCommonJS(admin_screensaver_item_exports);
var import_adminShareConfig = require("../types/adminShareConfig");
var import_Color = require("../const/Color");
var import_page_item_defaults = require("../const/page-item-defaults");
const screensaverFallbackIcon = "help-circle-outline";
function hexToScriptRGB(hex) {
  if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return void 0;
  }
  const rgb = import_Color.Color.ConvertHexToRgb(hex);
  return { red: rgb.r, green: rgb.g, blue: rgb.b };
}
function screensaverItemToScript(item, area, info = {}) {
  if (item.raw) {
    return screensaverRawToScript(item.raw, area);
  }
  if (item.template) {
    const element2 = {
      type: "template",
      template: item.template,
      dpInit: item.state ?? "",
      modeScr: area
    };
    if (item.enabled) {
      element2.enabled = item.enabled;
    }
    if (item.visibleCondition) {
      element2.visibleCondition = item.visibleCondition;
    }
    if (item.readOptions && Object.keys(item.readOptions).length > 0) {
      element2.readOptions = { ...item.readOptions };
    }
    if (area === "indicator" && item.action) {
      setScreensaverIndicatorAction(element2, item.action);
    }
    if (area === "indicator" && item.longPress) {
      setScreensaverIndicatorLongPress(element2, item.longPress);
    }
    setScreensaverIconTextSize(element2, item, area);
    setScreensaverPinned(element2, item, area);
    setScreensaverShowText(element2, item, area);
    setScreensaverKnobFields(element2, item, area);
    return element2;
  }
  let iconOn = item.iconOn || null;
  let iconOff = item.iconOff || null;
  if (!iconOn && !iconOff && !item.iconSelect?.length && (0, import_page_item_defaults.isScreensaverBlindPosition)(info.role ?? "", info.channelRole, info.type)) {
    iconOn = import_page_item_defaults.SHUTTER_POSITION_ICON;
  } else if (!iconOn && !item.iconSelect?.length) {
    const defaults = info.role || info.channelRole ? (0, import_page_item_defaults.getScreensaverItemDefaultsByRole)(info.role ?? "", info.channelRole) : null;
    iconOn = defaults?.iconOn || screensaverFallbackIcon;
    iconOff = iconOff || defaults?.iconOff || null;
  }
  const element = {
    type: "script",
    ScreensaverEntity: item.state,
    // the text below the icon of an indicator (showText): empty = the value, never the name of the state
    ScreensaverEntityText: area === "indicator" && item.showText === true ? item.headline || "" : item.headline || info.name || "",
    ScreensaverEntityIconOn: iconOn,
    ScreensaverEntityIconOff: iconOff,
    ScreensaverEntityOnText: item.textOn ?? null,
    ScreensaverEntityOffText: item.textOff ?? null
  };
  if (item.unit !== void 0) {
    element.ScreensaverEntityUnitText = item.unit;
  }
  if (typeof item.factor === "number") {
    element.ScreensaverEntityFactor = item.factor;
  }
  if (typeof item.decimals === "number") {
    element.ScreensaverEntityDecimalPlaces = item.decimals;
  }
  if (item.dateFormat) {
    element.ScreensaverEntityDateFormat = item.dateFormat;
  }
  const onColor = hexToScriptRGB(item.colorOn);
  if (onColor) {
    element.ScreensaverEntityOnColor = onColor;
  }
  const offColor = hexToScriptRGB(item.colorOff);
  if (offColor) {
    element.ScreensaverEntityOffColor = offColor;
  }
  if (item.colorScale) {
    element.ScreensaverEntityIconColor = item.colorScale;
  } else if (item.colorState) {
    element.ScreensaverEntityIconColor = item.colorState;
  }
  if (item.iconSelect?.length) {
    element.ScreensaverEntityIconSelect = item.iconSelect.map((s) => ({ icon: s.icon, value: s.value }));
  }
  if (item.enabled) {
    element.ScreensaverEntityEnabled = item.enabled;
  }
  if (item.visibleCondition) {
    element.ScreensaverEntityVisibleCondition = item.visibleCondition;
  }
  element.ScreensaverEntityFillIfBelowMin = item.fillIfBelowMin === true;
  if (area === "indicator" && item.action) {
    setScreensaverIndicatorAction(element, item.action);
  }
  if (area === "indicator" && item.longPress) {
    setScreensaverIndicatorLongPress(element, item.longPress);
  }
  setScreensaverIconTextSize(element, item, area);
  setScreensaverPinned(element, item, area);
  setScreensaverShowText(element, item, area);
  setScreensaverKnobFields(element, item, area);
  return element;
}
function setScreensaverPinned(element, item, area) {
  if ((area === "indicator" || area === "bottom") && item.pinned === true) {
    element.ScreensaverEntityPinned = true;
  }
}
function setScreensaverShowText(element, item, area) {
  if (area === "indicator" && item.showText === true) {
    element.ScreensaverEntityShowText = true;
  }
}
function setScreensaverKnobFields(element, item, area) {
  if (area === "mainIcon" && item.knobRotate === "set") {
    element.ScreensaverEntityKnobRotate = "set";
  }
  const onColor2 = hexToScriptRGB(item.colorOn2);
  if (onColor2) {
    element.ScreensaverEntityOnColor2 = onColor2;
  }
  const offColor2 = hexToScriptRGB(item.colorOff2);
  if (offColor2) {
    element.ScreensaverEntityOffColor2 = offColor2;
  }
}
function setScreensaverIconTextSize(element, item, area) {
  if (area === "indicator" && (0, import_adminShareConfig.isHmiTextSize)(item.iconTextSize)) {
    element.ScreensaverEntityIconTextSize = item.iconTextSize;
  }
}
function setScreensaverIndicatorAction(element, action) {
  switch (action.kind) {
    case "button":
      element.ScreensaverEntityButton = action.state || null;
      break;
    case "switch":
      element.ScreensaverEntitySwitch = action.state || null;
      break;
    case "cycle":
      element.ScreensaverEntityCycle = action.state || null;
      element.ScreensaverEntityCycleValues = action.values?.length ? [...action.values] : null;
      break;
    case "navigate":
      element.ScreensaverEntityNaviToPage = action.page || null;
      break;
  }
}
function setScreensaverIndicatorLongPress(element, longPress) {
  switch (longPress.kind) {
    case "button":
      element.ScreensaverEntityLongPressButton = longPress.state || null;
      break;
    case "switch":
      element.ScreensaverEntityLongPressSwitch = longPress.state || null;
      break;
    case "navigate":
      element.ScreensaverEntityLongPressNaviToPage = longPress.page || null;
      break;
    case "popup":
      element.ScreensaverEntityLongPressPopup = true;
      break;
    case "trigger":
      element.ScreensaverEntityLongPressTrigger = true;
      break;
  }
}
function screensaverRawToScript(raw, area) {
  const config = structuredClone(raw.config);
  if (raw.format === "native") {
    return { type: "native", native: { ...config, modeScr: area } };
  }
  if (config.type === "template") {
    config.modeScr = area;
  } else if (config.type === "native" && (0, import_adminShareConfig.isRawItemObject)(config.native)) {
    config.native = { ...config.native, modeScr: area };
  }
  return config;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  hexToScriptRGB,
  screensaverFallbackIcon,
  screensaverItemToScript,
  screensaverRawToScript
});
//# sourceMappingURL=admin-screensaver-item.js.map
