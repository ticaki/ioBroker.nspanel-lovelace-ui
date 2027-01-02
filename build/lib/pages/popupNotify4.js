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
var popupNotify4_exports = {};
__export(popupNotify4_exports, {
  NOTIFY4_FALLBACK_ICON: () => NOTIFY4_FALLBACK_ICON,
  POPUP_NOTIFY4: () => POPUP_NOTIFY4,
  popupNotify4Message: () => popupNotify4Message,
  usePopupNotify4: () => usePopupNotify4
});
module.exports = __toCommonJS(popupNotify4_exports);
var import_Color = require("../const/Color");
var import_icon_mapping = require("../const/icon_mapping");
var import_tools = require("../const/tools");
var import_knob = require("../types/knob");
const POPUP_NOTIFY4 = "popupNotify4";
const NOTIFY4_FALLBACK_ICON = "information-outline";
const DEFAULT_COLOR1 = import_Color.Color.Red;
const DEFAULT_COLOR2 = { r: 0, g: 0, b: 0 };
function usePopupNotify4(details, model) {
  return details?.signal === true && (0, import_knob.isKnobModel)(model);
}
function popupNotify4Message(id, details) {
  const warnings = [];
  const wanted = typeof details.icon === "string" ? details.icon.trim() : "";
  let icon = wanted;
  if (wanted && !import_icon_mapping.Icons.iconMap.has(wanted)) {
    icon = NOTIFY4_FALLBACK_ICON;
    warnings.push(`popupNotify4: unknown icon '${wanted}' - showing ${NOTIFY4_FALLBACK_ICON}`);
  }
  const payload = (0, import_tools.getPayloadRemoveTilde)(
    "entityUpdateDetail",
    id,
    details.blink === true ? "1" : "0",
    String(import_Color.Color.rgb_dec565(details.color1 ?? DEFAULT_COLOR1)),
    String(import_Color.Color.rgb_dec565(details.color2 ?? DEFAULT_COLOR2)),
    icon ? import_icon_mapping.Icons.GetIcon(icon) : ""
  );
  return { payload, warnings };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  NOTIFY4_FALLBACK_ICON,
  POPUP_NOTIFY4,
  popupNotify4Message,
  usePopupNotify4
});
//# sourceMappingURL=popupNotify4.js.map
