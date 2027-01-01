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
var knob_firmware_exports = {};
__export(knob_firmware_exports, {
  KNOB_MIN_PROGRAM_KB: () => KNOB_MIN_PROGRAM_KB,
  KNOB_TASMOTA_TEMPLATE: () => KNOB_TASMOTA_TEMPLATE,
  checkKnobSetup: () => checkKnobSetup,
  describeKnobVersion: () => describeKnobVersion,
  getKnobFirmware: () => getKnobFirmware,
  getKnobUpdateCommand: () => getKnobUpdateCommand,
  installKnobFirmware: () => installKnobFirmware,
  isKnobTarget: () => isKnobTarget,
  knobRequestInit: () => knobRequestInit,
  parseFirmwareVersion: () => parseFirmwareVersion,
  parseImageSize: () => parseImageSize,
  parseProgramSpace: () => parseProgramSpace
});
module.exports = __toCommonJS(knob_firmware_exports);
var import_knob = require("../types/knob");
const STABLE_KEYS = { knob: "tft-knob", tasmota: "tasmota-knob", url: "tasmota-knob-url" };
const BETA_KEYS = { knob: "tft-knob-beta", tasmota: "tasmota-knob-beta", url: "tasmota-knob-beta-url" };
const OTA_URL_MAX_LENGTH = 150;
const KNOB_MIN_PROGRAM_KB = 3800;
const IMAGE_RESERVE_KB = 8;
const IMAGE_MIN_BYTES = 1e6;
const KNOB_TASMOTA_TEMPLATE = '{"NAME":"NSKnob","GPIO":[0,0,0,0,1,0,0,0,0,0,225,224,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0],"FLAG":0,"BASE":1}';
function usableOtaUrl(url) {
  return typeof url === "string" && url.length <= OTA_URL_MAX_LENGTH && /^https?:\/\/[^\s;]+$/i.test(url) ? url : "";
}
function getKnobFirmware(json, beta) {
  const read = (keys) => {
    const text = (key) => {
      const value = json?.[key];
      return typeof value === "string" ? value.trim() : "";
    };
    return { knob: text(keys.knob), tasmota: text(keys.tasmota), url: usableOtaUrl(json?.[keys.url]) };
  };
  if (beta) {
    const firmware = read(BETA_KEYS);
    if (firmware.knob && firmware.tasmota && firmware.url) {
      return firmware;
    }
  }
  return read(STABLE_KEYS);
}
function getKnobUpdateCommand(url) {
  return `OtaUrl ${url}; Upgrade 1`;
}
function knobRequestInit(address) {
  return { headers: { Referer: `http://${address.split(":")[0]}/` } };
}
function parseImageSize(headers) {
  const length = headers.get("content-length");
  if (!length || !/^\d+$/.test(length) || !["", "identity"].includes(headers.get("content-encoding") ?? "")) {
    return void 0;
  }
  return Number(length) >= IMAGE_MIN_BYTES ? Number(length) : void 0;
}
function parseProgramSpace(answer) {
  if (typeof answer !== "object" || answer === null || !("StatusMEM" in answer)) {
    return void 0;
  }
  const mem = answer.StatusMEM;
  if (typeof mem !== "object" || mem === null || !("ProgramSize" in mem) || !("Free" in mem)) {
    return void 0;
  }
  const sum = Number(mem.ProgramSize) + Number(mem.Free);
  return Number.isFinite(sum) ? sum : void 0;
}
function parseFirmwareVersion(answer) {
  if (typeof answer !== "object" || answer === null || !("StatusFWR" in answer)) {
    return "";
  }
  const fwr = answer.StatusFWR;
  return typeof fwr === "object" && fwr !== null && "Version" in fwr && typeof fwr.Version === "string" ? fwr.Version : "";
}
function checkKnobSetup(model, version) {
  const knobImage = (0, import_knob.isKnobTasmotaVersion)(version);
  if ((0, import_knob.isKnobModel)(model)) {
    return knobImage ? void 0 : "sendToKnobImageMissing";
  }
  return knobImage ? "sendToKnobWrongModel" : void 0;
}
function isKnobTarget(message, panels) {
  if (typeof message !== "object" || message === null) {
    return false;
  }
  if ("model" in message && (0, import_knob.isKnobModel)(message.model)) {
    return true;
  }
  const topic = "topic" in message ? message.topic : void 0;
  const ip = "tasmotaIP" in message ? message.tasmotaIP : void 0;
  return (panels ?? []).some(
    (p) => p && (0, import_knob.isKnobModel)(p.model) && (!!topic && p.topic === topic || !!ip && p.ip === ip)
  );
}
async function installKnobFirmware(options) {
  const { firmware, ip, command, log } = options;
  if (!firmware.url) {
    log.warn("NSKnob update: there is no image to install - nothing sent.");
    return "sendToKnobNoImage";
  }
  if (!ip) {
    log.warn("NSKnob update: the ip of the device is not known - nothing sent.");
    return "sendToTasmotaNotReachable";
  }
  let space;
  try {
    space = parseProgramSpace(await command("Status 4"));
  } catch (e) {
    log.debug(`NSKnob update: Status 4 of ${ip} failed: ${String(e)}`);
  }
  if (space === void 0) {
    log.warn(`NSKnob update: no answer to Status 4 from ${ip} - nothing sent.`);
    return "sendToTasmotaNotReachable";
  }
  const size = await options.imageSize(firmware.url);
  if (size === void 0) {
    log.debug(`NSKnob update: size of the image unknown - the partition must have ${KNOB_MIN_PROGRAM_KB} KB.`);
  }
  const needed = size === void 0 ? KNOB_MIN_PROGRAM_KB : Math.ceil(size / 1024) + IMAGE_RESERVE_KB;
  if (space < needed) {
    log.error(
      `NSKnob update: the program partition of ${ip} has only ${space} KB, the image needs ${needed} KB - nothing sent. Install the factory image once over USB.`
    );
    return "sendToKnobFactoryImage";
  }
  log.info(`NSKnob ${ip}: installing firmware ${firmware.knob} (Tasmota ${firmware.tasmota}) from ${firmware.url}`);
  await options.beforeInstall();
  await command(`Backlog ${getKnobUpdateCommand(firmware.url)}`);
  return void 0;
}
const VERSION_PATTERN = /\d+\.\d+\.\d+(?:\.\d+)?/;
function describeKnobVersion(installed, online, texts) {
  const current = VERSION_PATTERN.exec(installed ?? "")?.[0];
  if (!current) {
    return { text: "", differs: false };
  }
  const offered = VERSION_PATTERN.exec(online ?? "")?.[0];
  if (offered) {
    const a = offered.split(".").map(Number);
    const b = current.split(".").map(Number);
    for (let i = 0; i < 4; i++) {
      const diff = (a[i] ?? 0) - (b[i] ?? 0);
      if (diff !== 0) {
        return {
          text: `v${current} (${diff > 0 ? texts.update : texts.downgrade}: v${offered})`,
          differs: true
        };
      }
    }
  }
  return { text: `v${current}`, differs: false };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KNOB_MIN_PROGRAM_KB,
  KNOB_TASMOTA_TEMPLATE,
  checkKnobSetup,
  describeKnobVersion,
  getKnobFirmware,
  getKnobUpdateCommand,
  installKnobFirmware,
  isKnobTarget,
  knobRequestInit,
  parseFirmwareVersion,
  parseImageSize,
  parseProgramSpace
});
//# sourceMappingURL=knob-firmware.js.map
