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
var tasmota_wifi_exports = {};
__export(tasmota_wifi_exports, {
  getWifiPowerSaveBacklog: () => getWifiPowerSaveBacklog,
  isValidSleep: () => isValidSleep,
  parseTasmotaWifiSleep: () => parseTasmotaWifiSleep,
  parseWifiPowerSave: () => parseWifiPowerSave
});
module.exports = __toCommonJS(tasmota_wifi_exports);
const SETOPTION_FLAG5_INDEX = 4;
const SETOPTION127_BIT = 13;
function parseWifiPowerSave(setOption) {
  if (!Array.isArray(setOption) || setOption.length <= SETOPTION_FLAG5_INDEX) {
    return void 0;
  }
  const hex = setOption[SETOPTION_FLAG5_INDEX];
  if (typeof hex !== "string" || !/^[0-9a-fA-F]{1,8}$/.test(hex)) {
    return void 0;
  }
  const flag5 = parseInt(hex, 16);
  const noSleep = (flag5 >>> SETOPTION127_BIT & 1) === 1;
  return !noSleep;
}
function parseTasmotaWifiSleep(status) {
  const result = { wifiPowerSave: void 0, sleep: void 0 };
  if (typeof status !== "object" || status === null) {
    return result;
  }
  if ("StatusLOG" in status && typeof status.StatusLOG === "object" && status.StatusLOG !== null) {
    const log = status.StatusLOG;
    if ("SetOption" in log) {
      result.wifiPowerSave = parseWifiPowerSave(log.SetOption);
    }
  }
  if ("StatusPRM" in status && typeof status.StatusPRM === "object" && status.StatusPRM !== null) {
    const prm = status.StatusPRM;
    if ("Sleep" in prm && isValidSleep(prm.Sleep)) {
      result.sleep = prm.Sleep;
    }
  }
  return result;
}
function isValidSleep(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 250;
}
function getWifiPowerSaveBacklog(powerSave, sleep) {
  return `SetOption127 ${powerSave ? 0 : 1}; Sleep ${sleep}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  getWifiPowerSaveBacklog,
  isValidSleep,
  parseTasmotaWifiSleep,
  parseWifiPowerSave
});
//# sourceMappingURL=tasmota-wifi.js.map
