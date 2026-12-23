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
var tasmota_ble_exports = {};
__export(tasmota_ble_exports, {
  BLE_RESUME_COMMAND: () => BLE_RESUME_COMMAND,
  BLE_RESUME_PAYLOAD: () => BLE_RESUME_PAYLOAD,
  compareTasmotaVersion: () => compareTasmotaVersion,
  describeTasmotaVersion: () => describeTasmotaVersion,
  getBleUrlFromJson: () => getBleUrlFromJson,
  getBleVersionFromJson: () => getBleVersionFromJson,
  getTasmotaUpdateBacklog: () => getTasmotaUpdateBacklog,
  getTftFlashBacklog: () => getTftFlashBacklog,
  getTftFlashPayloads: () => getTftFlashPayloads,
  isBleImageVersion: () => isBleImageVersion,
  parseStatusFirmwareVersion: () => parseStatusFirmwareVersion,
  parseTasmotaVersion: () => parseTasmotaVersion,
  selectTasmotaOnlineVersion: () => selectTasmotaOnlineVersion
});
module.exports = __toCommonJS(tasmota_ble_exports);
var import_tools = require("../const/tools");
const BLE_VERSION_KEY = "tasmota-ble";
const BLE_URL_KEY = "tasmota-ble-url";
const BLE_PAUSE_MAX_SECONDS = 1800;
const BLE_RESUME_COMMAND = "NluiBlePause";
const BLE_RESUME_PAYLOAD = "0";
function isBleImageVersion(version) {
  return !!version && /\([^)]*\bnspanel-ble\b[^)]*\)/i.test(version);
}
function parseTasmotaVersion(version) {
  var _a, _b;
  return (_b = (_a = /^\d+\.\d+\.\d+(?:\.\d+)?/.exec(version.trim())) == null ? void 0 : _a[0]) != null ? _b : "";
}
function compareTasmotaVersion(a, b) {
  var _a, _b;
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const diff = ((_a = pa[i]) != null ? _a : 0) - ((_b = pb[i]) != null ? _b : 0);
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  return 0;
}
function getBleVersionFromJson(json) {
  const version = json == null ? void 0 : json[BLE_VERSION_KEY];
  return typeof version === "string" ? parseTasmotaVersion(version) : "";
}
function getBleUrlFromJson(json) {
  const url = json == null ? void 0 : json[BLE_URL_KEY];
  return typeof url === "string" && /^https?:\/\/[^\s;]+$/i.test(url) ? url : "";
}
function selectTasmotaOnlineVersion(firmware, online) {
  return isBleImageVersion(firmware) ? online.ble : online.tasmota;
}
function describeTasmotaVersion(firmware, online, texts) {
  const ble = isBleImageVersion(firmware);
  const parse = (version) => {
    var _a, _b;
    return ble ? parseTasmotaVersion(version != null ? version : "") : (_b = (_a = /\d+\.\d+\.\d+/.exec(version != null ? version : "")) == null ? void 0 : _a[0]) != null ? _b : "";
  };
  const current = parse(firmware);
  if (!current) {
    return { text: "", hint: "none" };
  }
  const text = `v${current}${ble ? " (BLE)" : ""}`;
  const offered = parse(online);
  const cmp = offered ? compareTasmotaVersion(offered, current) : 0;
  if (cmp === 0) {
    return { text, hint: "none" };
  }
  return cmp > 0 ? { text: `${text} (${texts.update}: v${offered})`, hint: "newer" } : { text: `${text} (${texts.downgrade}: v${offered})`, hint: "older" };
}
function getTasmotaUpdateBacklog(firmware, json, language, beta) {
  if (isBleImageVersion(firmware)) {
    const url = getBleUrlFromJson(json);
    return url ? { cmnd: `OtaUrl ${url}; Upgrade 1` } : { error: "tasmotaBleNoUpdate" };
  }
  const version = (0, import_tools.getTasmotaVersionFromJson)(json, beta);
  return version ? {
    cmnd: `OtaUrl http://ota.tasmota.com/tasmota32/release-${version}/tasmota32-${language.toUpperCase()}.bin; Upgrade 1`
  } : { error: "noVersion" };
}
function getTftFlashBacklog(flash, ble) {
  return ble ? `NluiBlePause ${BLE_PAUSE_MAX_SECONDS}; ${flash}` : flash;
}
function getTftFlashPayloads(flash, ble) {
  const backlog = getTftFlashBacklog(flash, ble);
  return ble ? [backlog] : [backlog, ""];
}
function parseStatusFirmwareVersion(answer) {
  if (typeof answer !== "object" || answer === null || !("StatusFWR" in answer)) {
    return "";
  }
  const fwr = answer.StatusFWR;
  return typeof fwr === "object" && fwr !== null && "Version" in fwr && typeof fwr.Version === "string" ? fwr.Version : "";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BLE_RESUME_COMMAND,
  BLE_RESUME_PAYLOAD,
  compareTasmotaVersion,
  describeTasmotaVersion,
  getBleUrlFromJson,
  getBleVersionFromJson,
  getTasmotaUpdateBacklog,
  getTftFlashBacklog,
  getTftFlashPayloads,
  isBleImageVersion,
  parseStatusFirmwareVersion,
  parseTasmotaVersion,
  selectTasmotaOnlineVersion
});
//# sourceMappingURL=tasmota-ble.js.map
