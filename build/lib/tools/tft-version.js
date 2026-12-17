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
var tft_version_exports = {};
__export(tft_version_exports, {
  parseDisplayStartup: () => parseDisplayStartup,
  shouldFlashTft: () => shouldFlashTft
});
module.exports = __toCommonJS(tft_version_exports);
var import_tools = require("../const/tools");
const VERSION_PATTERN = /^\d+\.\d+\.\d+/;
function parseDisplayStartup(message) {
  var _a, _b;
  let payload;
  try {
    payload = JSON.parse(message);
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null || !("CustomRecv" in payload)) {
    return null;
  }
  const recv = payload.CustomRecv;
  if (typeof recv !== "string") {
    return null;
  }
  const parts = recv.split(",");
  if (parts[0] !== "event" || parts[1] !== "startup") {
    return null;
  }
  return { model: ((_a = parts[3]) != null ? _a : "").trim(), version: ((_b = parts[4]) != null ? _b : "").trim() };
}
function shouldFlashTft(display, target) {
  if (!display || display.model !== target.model) {
    return true;
  }
  if (!VERSION_PATTERN.test(display.version) || !VERSION_PATTERN.test(target.version)) {
    return true;
  }
  return !(0, import_tools.isVersionGreaterOrEqual)(display.version, target.version);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  parseDisplayStartup,
  shouldFlashTft
});
//# sourceMappingURL=tft-version.js.map
