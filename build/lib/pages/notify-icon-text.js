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
var notify_icon_text_exports = {};
__export(notify_icon_text_exports, {
  NOTIFY_ICON_FIELDS: () => NOTIFY_ICON_FIELDS,
  POPUP_NOTIFY3_BUTTON_FONTS: () => POPUP_NOTIFY3_BUTTON_FONTS,
  POPUP_NOTIFY_FONTS: () => POPUP_NOTIFY_FONTS,
  POPUP_NOTIFY_TEXT_FONT_NO_SIZE: () => POPUP_NOTIFY_TEXT_FONT_NO_SIZE,
  fontDrawsIcons: () => fontDrawsIcons,
  notifyFieldFont: () => notifyFieldFont,
  removedNotifyIconsWarning: () => removedNotifyIconsWarning,
  resolveNotifyIcons: () => resolveNotifyIcons
});
module.exports = __toCommonJS(notify_icon_text_exports);
var import_panel_icon_text = require("../const/panel-icon-text");
var import_text_width = require("../const/text-width");
var import_tools = require("../const/tools");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_popupNotify3 = require("./popupNotify3");
const POPUP_NOTIFY_FONTS = {
  eu: { headline: 2, button: 2 },
  "us-l": { headline: 1, button: 1 },
  "us-p": { headline: 2, button: 2 }
};
const POPUP_NOTIFY3_BUTTON_FONTS = {
  eu: 4,
  "us-l": 4,
  "us-p": 3
};
const POPUP_NOTIFY_TEXT_FONT_NO_SIZE = 0;
const NOTIFY_ICON_FIELDS = [
  "headline",
  "text",
  "buttonLeft",
  "buttonMid",
  "buttonRight"
];
function fontDrawsIcons(font) {
  return (0, import_adminShareConfig.isHmiTextSize)(font) && import_adminShareConfig.HMI_FONTS[font].icons;
}
function notifyFieldFont(field, details, model, notify3) {
  var _a;
  const fontModel = (0, import_text_width.fontWidthModel)(model);
  if (notify3) {
    switch (field) {
      case "text":
        return (0, import_popupNotify3.notify3Font)(details.textSize);
      case "buttonLeft":
      case "buttonRight":
        return POPUP_NOTIFY3_BUTTON_FONTS[fontModel];
      default:
        return void 0;
    }
  }
  switch (field) {
    case "headline":
      return (0, import_adminShareConfig.isHeadlineFont)(details.headlineFont) ? details.headlineFont : POPUP_NOTIFY_FONTS[fontModel].headline;
    case "text":
      return (_a = (0, import_tools.popupTextSize)(details.textSize)) != null ? _a : POPUP_NOTIFY_TEXT_FONT_NO_SIZE;
    default:
      return POPUP_NOTIFY_FONTS[fontModel].button;
  }
}
function resolveNotifyIcons(details, model, notify3) {
  const result = { ...details };
  const removed = [];
  for (const field of NOTIFY_ICON_FIELDS) {
    const value = result[field];
    if (typeof value !== "string" || !(0, import_panel_icon_text.hasIconExpression)(value)) {
      continue;
    }
    const font = notifyFieldFont(field, details, model, notify3);
    if (font === void 0 || fontDrawsIcons(font)) {
      result[field] = (0, import_panel_icon_text.resolvePanelIcons)(value);
      continue;
    }
    const cut = (0, import_panel_icon_text.removePanelIcons)(value);
    result[field] = cut.text;
    if (cut.removed.length > 0) {
      removed.push({ field, font, names: cut.removed });
    }
  }
  return { details: result, removed };
}
function removedNotifyIconsWarning(panel, model, id, removed) {
  const icons = removed.names.map((n) => `\${icon:${n}}`).join(", ");
  return `Panel ${panel}: notification '${id != null ? id : ""}' - the font ${removed.font} of field ${removed.field} draws no icons on model ${model}, removed ${icons}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  NOTIFY_ICON_FIELDS,
  POPUP_NOTIFY3_BUTTON_FONTS,
  POPUP_NOTIFY_FONTS,
  POPUP_NOTIFY_TEXT_FONT_NO_SIZE,
  fontDrawsIcons,
  notifyFieldFont,
  removedNotifyIconsWarning,
  resolveNotifyIcons
});
//# sourceMappingURL=notify-icon-text.js.map
