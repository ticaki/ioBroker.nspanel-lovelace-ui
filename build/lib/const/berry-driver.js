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
var berry_driver_exports = {};
__export(berry_driver_exports, {
  BERRY_DRIVER_WATCHDOG: () => BERRY_DRIVER_WATCHDOG,
  buildRule3: () => buildRule3,
  driverGeneration: () => driverGeneration,
  hasBerryWatchdog: () => hasBerryWatchdog,
  isEmulatorDriverVersion: () => isEmulatorDriverVersion,
  parseDriverVersion: () => parseDriverVersion
});
module.exports = __toCommonJS(berry_driver_exports);
function parseDriverVersion(v) {
  if (typeof v === "number") {
    return Number.isFinite(v) ? Math.trunc(v) : 0;
  }
  if (typeof v === "string") {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}
function isEmulatorDriverVersion(v) {
  return parseDriverVersion(v) < 0;
}
function driverGeneration(v) {
  return Math.abs(parseDriverVersion(v));
}
const BERRY_DRIVER_WATCHDOG = 13;
function hasBerryWatchdog(v) {
  return driverGeneration(v) >= BERRY_DRIVER_WATCHDOG;
}
function buildRule3(topic, detach, berryWatchdog) {
  const parts = [];
  if (!berryWatchdog) {
    parts.push("ON CustomSend DO RuleTimer3 140 ENDON ON Rules#Timer=3 DO CustomSend pageType~pageStartup ENDON");
  }
  if (detach.left) {
    parts.push(`ON Button1#state do Publish ${topic}/tele/RESULT {"CustomRecv":"event,button1"} ENDON`);
  }
  if (detach.right) {
    parts.push(`ON Button2#state do Publish ${topic}/tele/RESULT {"CustomRecv":"event,button2"} ENDON`);
  }
  if (parts.length === 0) {
    return { rule: '""', enable: "0" };
  }
  return { rule: parts.join(" "), enable: "1" };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BERRY_DRIVER_WATCHDOG,
  buildRule3,
  driverGeneration,
  hasBerryWatchdog,
  isEmulatorDriverVersion,
  parseDriverVersion
});
//# sourceMappingURL=berry-driver.js.map
