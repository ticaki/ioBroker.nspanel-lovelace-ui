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
var popup_page_exports = {};
__export(popup_page_exports, {
  itemPopup: () => itemPopup,
  popupPageItemOf: () => popupPageItemOf
});
module.exports = __toCommonJS(popup_page_exports);
var import_tools = require("../const/tools");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_type_pageItem = require("../types/type-pageItem");
const POPUP_OF_ITEM_TYPE = {
  light: "popupLight",
  light2: "popupLight2",
  shutter: "popupShutter",
  shutter2: "popupShutter2",
  fan: "popupFan",
  input_sel: "popupInSel",
  timer: "popupTimer"
};
function itemPopup(itemPayload, id, title) {
  const fields = itemPayload.split("~");
  const popup = POPUP_OF_ITEM_TYPE[fields[0]];
  if (!popup) {
    return void 0;
  }
  return {
    type: fields[0],
    popup,
    payload: (0, import_tools.getPayload)("pageType", popup, title || (fields[4] ?? ""), id, fields[2] ?? "")
  };
}
function popupPageItemOf(item) {
  if (!item || item.role === "volume.mute") {
    return void 0;
  }
  if (!(0, import_type_pageItem.isPageItemWithoutTemplate)(item)) {
    return item;
  }
  if ((0, import_adminShareConfig.isPopupPageItemType)(item.type)) {
    return item;
  }
  if (item.type !== "switch" || !item.data.entity1?.set) {
    return void 0;
  }
  const { text, icon, entity1, enabled } = item.data;
  const name = text?.true;
  const headline = name && !("type" in name) ? { headline: name.value, headlinePrefix: name.prefix, headlineSuffix: name.suffix } : { headline: name };
  return { ...item, type: "light", role: "socket", data: { icon, entity1, enabled, ...headline } };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  itemPopup,
  popupPageItemOf
});
//# sourceMappingURL=popup-page.js.map
