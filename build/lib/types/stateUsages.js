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
var stateUsages_exports = {};
__export(stateUsages_exports, {
  DEEP_LINK_SCREENSAVER_AREAS: () => DEEP_LINK_SCREENSAVER_AREAS,
  DEEP_LINK_WEATHER_SEGMENT: () => DEEP_LINK_WEATHER_SEGMENT,
  PAGE_CONFIG_TAB: () => PAGE_CONFIG_TAB,
  SCREENSAVER_TAB: () => SCREENSAVER_TAB,
  SENDTO_GET_STATE_USAGES_COMMAND: () => SENDTO_GET_STATE_USAGES_COMMAND,
  STATE_USAGES_STARTING_ERROR: () => STATE_USAGES_STARTING_ERROR,
  buildConfigDeepLink: () => buildConfigDeepLink,
  isDeepLinkScreensaverArea: () => isDeepLinkScreensaverArea,
  isDeepLinkWeatherItem: () => isDeepLinkWeatherItem,
  parseConfigDeepLink: () => parseConfigDeepLink,
  stripConfigDeepLink: () => stripConfigDeepLink,
  toStateUsagesRequest: () => toStateUsagesRequest
});
module.exports = __toCommonJS(stateUsages_exports);
var import_adminShareConfig = require("./adminShareConfig");
const SENDTO_GET_STATE_USAGES_COMMAND = "getStateUsages";
const STATE_USAGES_STARTING_ERROR = "The instance is still starting";
function toStateUsagesRequest(value) {
  const out = {};
  if (typeof value !== "object" || value === null) {
    return out;
  }
  if ("ids" in value && Array.isArray(value.ids)) {
    out.ids = value.ids.filter((id) => typeof id === "string" && id !== "");
  }
  if ("lang" in value && typeof value.lang === "string" && value.lang) {
    out.lang = value.lang;
  }
  return out;
}
const PAGE_CONFIG_TAB = "_pageConfig";
const SCREENSAVER_TAB = "_screensaver";
const DEEP_LINK_SCREENSAVER_AREAS = ["mainIcon", "favorit", "alternate", "left", "bottom", "indicator"];
function isDeepLinkScreensaverArea(value) {
  return typeof value === "string" && DEEP_LINK_SCREENSAVER_AREAS.some((area) => area === value);
}
const DEEP_LINK_WEATHER_SEGMENT = "weather";
function isDeepLinkWeatherItem(value) {
  return value === "favorit" || import_adminShareConfig.screensaverWeatherItemKeys.some((key) => key === value);
}
function buildConfigDeepLink(instance, link) {
  const base = `#tab-instances/config/system.adapter.${instance}/${link.tab}`;
  if (link.tab === PAGE_CONFIG_TAB) {
    const item2 = link.index !== void 0 ? `/${link.index}` : "";
    return `${base}/${encodeURIComponent(link.page)}${item2}`;
  }
  const item = link.weather !== void 0 ? `/${DEEP_LINK_WEATHER_SEGMENT}/${link.weather}` : link.area !== void 0 && link.index !== void 0 ? `/${link.area}/${link.index}` : "";
  return `${base}/${encodeURIComponent(link.name)}${item}`;
}
function toIndex(text) {
  if (text === void 0 || !/^\d+$/.test(text)) {
    return void 0;
  }
  return Number(text);
}
function decodeSegment(text) {
  if (!text) {
    return void 0;
  }
  try {
    return decodeURIComponent(text) || void 0;
  } catch {
    return void 0;
  }
}
function parseConfigDeepLink(hash) {
  const parts = hash.replace(/^#/, "").split("/");
  if (parts.length < 5 || parts[1] !== "config") {
    return void 0;
  }
  const name = decodeSegment(parts[4]);
  if (!name) {
    return void 0;
  }
  if (parts[3] === PAGE_CONFIG_TAB) {
    const index = toIndex(parts[5]);
    return index !== void 0 ? { tab: PAGE_CONFIG_TAB, page: name, index } : { tab: PAGE_CONFIG_TAB, page: name };
  }
  if (parts[3] === SCREENSAVER_TAB) {
    const area = parts[5];
    if (area === DEEP_LINK_WEATHER_SEGMENT && isDeepLinkWeatherItem(parts[6])) {
      return { tab: SCREENSAVER_TAB, name, weather: parts[6] };
    }
    const index = toIndex(parts[6]);
    if (isDeepLinkScreensaverArea(area) && index !== void 0) {
      return { tab: SCREENSAVER_TAB, name, area, index };
    }
    return { tab: SCREENSAVER_TAB, name };
  }
  return void 0;
}
function stripConfigDeepLink(hash) {
  const parts = hash.replace(/^#/, "").split("/");
  return `#${parts.slice(0, 4).join("/")}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DEEP_LINK_SCREENSAVER_AREAS,
  DEEP_LINK_WEATHER_SEGMENT,
  PAGE_CONFIG_TAB,
  SCREENSAVER_TAB,
  SENDTO_GET_STATE_USAGES_COMMAND,
  STATE_USAGES_STARTING_ERROR,
  buildConfigDeepLink,
  isDeepLinkScreensaverArea,
  isDeepLinkWeatherItem,
  parseConfigDeepLink,
  stripConfigDeepLink,
  toStateUsagesRequest
});
//# sourceMappingURL=stateUsages.js.map
