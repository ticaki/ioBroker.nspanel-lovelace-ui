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
var admin_page_item_exports = {};
__export(admin_page_item_exports, {
  adminPageItemToScriptItem: () => adminPageItemToScriptItem
});
module.exports = __toCommonJS(admin_page_item_exports);
var import_Color = require("../const/Color");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_deviceDetails = require("../types/deviceDetails");
var import_enumList = require("../types/enumList");
function hexToScriptColor(color, onInvalidColor) {
  if (!color) {
    return void 0;
  }
  try {
    const c = import_Color.Color.ConvertHexToRgb(color);
    return { red: c.r, green: c.g, blue: c.b };
  } catch {
    onInvalidColor(color);
    return void 0;
  }
}
function deviceWithoutShortPressItem(preItem, type) {
  let color = import_Color.Color.activated;
  if (preItem.trueColor) {
    try {
      color = import_Color.Color.ConvertHexToRgb(preItem.trueColor);
    } catch {
    }
  }
  return {
    native: {
      type,
      role: "",
      itemId: preItem.itemId,
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: preItem.trueIcon || "devices" },
            color: { type: "const", constVal: color }
          }
        },
        text: { true: { type: "const", constVal: preItem.name ?? "" } },
        // cardEntities shows the text of a button at the right
        ...type === "button" ? { text1: { true: { type: "const", constVal: "press" } } } : {}
      }
    }
  };
}
function adminPageItemToScriptItem(preItem, onInvalidColor = () => void 0) {
  let item = void 0;
  const deviceTap = !preItem.useNative && preItem.device ? (0, import_deviceDetails.deviceShortPressOf)(preItem.device) : void 0;
  if (deviceTap === "none" || deviceTap === "devicePage" && !preItem.device?.devicePage) {
    return withHeatCircuit(deviceWithoutShortPressItem(preItem, "text"), preItem);
  }
  if (deviceTap === "devicePage") {
    return withHeatCircuit(deviceWithoutShortPressItem(preItem, "button"), preItem);
  }
  if (!preItem.useNative && (0, import_enumList.isEnumListAdminConfig)(preItem.enumList)) {
    return withHeatCircuit(enumListScriptItem(preItem, preItem.enumList, onInvalidColor), preItem);
  }
  if (preItem.useNative) {
    const raw = (0, import_adminShareConfig.isRawItemObject)(preItem.native) ? structuredClone(preItem.native) : void 0;
    if (raw) {
      item = (0, import_adminShareConfig.pageItemRawFormat)(preItem) === "native" ? { native: raw } : (
        // script format: not validated here, the config manager checks it like a script item
        raw
      );
    }
  } else if (preItem.isNavigation) {
    item = {
      navigate: true,
      targetPage: preItem.targetPage ?? "",
      type: null,
      id: preItem.channelId.valueStateId
    };
  } else {
    item = {
      type: null,
      id: preItem.channelId.valueStateId,
      // role button: pressed and then changes to targetPage (without navigate)
      targetPage: preItem.type !== "custom" && preItem.targetPage ? preItem.targetPage : void 0
    };
  }
  if (!item) {
    return void 0;
  }
  if (preItem.itemId) {
    if (!("native" in item)) {
      item.itemId = item.itemId || preItem.itemId;
    } else if ((0, import_adminShareConfig.isRawItemObject)(item.native)) {
      item.native.itemId = item.native.itemId || preItem.itemId;
    }
  }
  if (!preItem.useNative && !("native" in item)) {
    item.type = preItem.type === "custom" ? "custom" : null;
    item.icon = preItem.trueIcon || void 0;
    item.icon2 = preItem.falseIcon || void 0;
    item.onColor = hexToScriptColor(preItem.trueColor, onInvalidColor);
    item.offColor = hexToScriptColor(preItem.falseColor, onInvalidColor);
    setKnobColors(item, preItem, onInvalidColor);
    item.longPress = preItem.longPress || void 0;
    item.targetPageLongPress = preItem.targetPageLongPress || void 0;
    item.name = preItem.name || void 0;
    if ((0, import_adminShareConfig.isIconColorScaleElement)(preItem.scale)) {
      item.colorScale = { ...preItem.scale };
    }
    if (item.type !== "custom") {
      item.fontSize = preItem.textSize || preItem.textSize == 0 ? Number(preItem.textSize) : void 0;
      if (preItem.valueEntry) {
        if (!item.name) {
          item.name = preItem.valueEntry.valueStateId || void 0;
        }
        item.suffixName = preItem.valueEntry.suffix ? preItem.valueEntry.suffix : void 0;
        item.prefixName = preItem.valueEntry.prefix ? preItem.valueEntry.prefix : void 0;
      }
      item.prefixValue = preItem.channelId?.prefix ? preItem.channelId.prefix : void 0;
      item.suffixValue = preItem.channelId?.suffix ? preItem.channelId.suffix : void 0;
      item.unit = preItem.channelId?.unit ? preItem.channelId.unit : void 0;
      item.useValue = preItem.useValue;
      item.inSel_Alias = preItem.inSel_Alias || void 0;
      item.modeList = preItem.modeList?.length ? preItem.modeList : void 0;
      item.useValueConditions = preItem.useValueConditions ? preItem.useValueConditions : void 0;
      item.minValue = typeof preItem.minValue === "number" ? preItem.minValue : void 0;
      item.maxValue = typeof preItem.maxValue === "number" ? preItem.maxValue : void 0;
      item.secondRow = preItem.secondRow ? preItem.secondRow : void 0;
      item.useScreensaverTimer = preItem.useScreensaverTimer === true ? true : void 0;
      item.alexaTimer = (0, import_adminShareConfig.isAlexaTimerConfig)(preItem.alexaTimer) ? (0, import_adminShareConfig.copyAlexaTimerConfig)(preItem.alexaTimer) : void 0;
      item.minValueBrightness = preItem.minValueBrightness ? preItem.minValueBrightness : void 0;
      item.maxValueBrightness = preItem.maxValueBrightness ? preItem.maxValueBrightness : void 0;
      item.minValueColorTemp = preItem.minValueColorTemp ? preItem.minValueColorTemp : void 0;
      item.maxValueColorTemp = preItem.maxValueColorTemp ? preItem.maxValueColorTemp : void 0;
      item.colormode = preItem.colormode === true ? "xy" : void 0;
    }
  }
  return withHeatCircuit(item, preItem);
}
function enumListScriptItem(preItem, enumList, onInvalidColor) {
  const item = {
    type: null,
    id: "",
    itemId: preItem.itemId || void 0,
    enums: [...enumList.enums],
    list: (0, import_enumList.copyEnumListConfig)(enumList),
    onColor: hexToScriptColor(preItem.trueColor, onInvalidColor),
    offColor: hexToScriptColor(preItem.falseColor, onInvalidColor),
    colorScale: (0, import_adminShareConfig.isIconColorScaleElement)(preItem.scale) ? { ...preItem.scale } : void 0
  };
  setItemIcons(item, preItem);
  setKnobColors(item, preItem, onInvalidColor);
  return item;
}
function setKnobColors(item, preItem, onInvalidColor) {
  if ("native" in item) {
    return;
  }
  const onColor2 = hexToScriptColor(preItem.trueColor2, onInvalidColor);
  if (onColor2) {
    item.onColor2 = onColor2;
  }
  const offColor2 = hexToScriptColor(preItem.falseColor2, onInvalidColor);
  if (offColor2) {
    item.offColor2 = offColor2;
  }
}
function setItemIcons(item, preItem) {
  if ("native" in item) {
    return;
  }
  item.icon = preItem.trueIcon || void 0;
  item.icon2 = preItem.falseIcon || void 0;
}
function withHeatCircuit(item, preItem) {
  if (typeof preItem.filter === "number") {
    item.filter = preItem.filter;
  }
  return item;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  adminPageItemToScriptItem
});
//# sourceMappingURL=admin-page-item.js.map
