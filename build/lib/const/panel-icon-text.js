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
var panel_icon_text_exports = {};
__export(panel_icon_text_exports, {
  hasIconExpression: () => hasIconExpression,
  panelIconGlyph: () => panelIconGlyph,
  removePanelIcons: () => removePanelIcons,
  resolvePanelIcons: () => resolvePanelIcons
});
module.exports = __toCommonJS(panel_icon_text_exports);
var import_icon_mapping = require("./icon_mapping");
var import_icon_text = require("./icon-text");
function panelIconGlyph(name) {
  if (name.startsWith("logo-")) {
    return void 0;
  }
  return import_icon_mapping.Icons.iconMap.get(name);
}
function hasIconExpression(text) {
  return text.includes(import_icon_text.ICON_EXPRESSION_START);
}
function resolvePanelIcons(text) {
  if (!hasIconExpression(text)) {
    return text;
  }
  return (0, import_icon_text.replaceIconExpressions)(text, panelIconGlyph).text;
}
function removePanelIcons(text) {
  const removed = [];
  if (!hasIconExpression(text)) {
    return { text, removed };
  }
  const result = (0, import_icon_text.replaceIconExpressions)(text, (name) => {
    if (panelIconGlyph(name) === void 0) {
      return void 0;
    }
    removed.push(name);
    return "";
  });
  return { text: result.text, removed };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  hasIconExpression,
  panelIconGlyph,
  removePanelIcons,
  resolvePanelIcons
});
//# sourceMappingURL=panel-icon-text.js.map
