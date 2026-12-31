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
var knob_exports = {};
__export(knob_exports, {
  KNOB_CFG: () => KNOB_CFG,
  KNOB_CFG_FIELDS: () => KNOB_CFG_FIELDS,
  KNOB_CFG_MODE: () => KNOB_CFG_MODE,
  KNOB_COLOR_SEPARATOR: () => KNOB_COLOR_SEPARATOR,
  KNOB_IMAGE: () => KNOB_IMAGE,
  KNOB_IMAGE_BASE_MAX_LENGTH: () => KNOB_IMAGE_BASE_MAX_LENGTH,
  KNOB_IMAGE_EXTENSION: () => KNOB_IMAGE_EXTENSION,
  KNOB_IMAGE_HEADER: () => KNOB_IMAGE_HEADER,
  KNOB_IMAGE_ID_PATTERN: () => KNOB_IMAGE_ID_PATTERN,
  KNOB_IMAGE_TAG: () => KNOB_IMAGE_TAG,
  KNOB_IMAGE_TAG_PATTERN: () => KNOB_IMAGE_TAG_PATTERN,
  KNOB_ITEMS_FIRST_FIELD: () => KNOB_ITEMS_FIRST_FIELD,
  KNOB_ITEM_FIELDS: () => KNOB_ITEM_FIELDS,
  KNOB_MAX_ITEMS: () => KNOB_MAX_ITEMS,
  KNOB_MAX_PAYLOAD_BYTES: () => KNOB_MAX_PAYLOAD_BYTES,
  KNOB_MODEL: () => KNOB_MODEL,
  KNOB_MODES: () => KNOB_MODES,
  KNOB_PANEL_DEFAULTS: () => KNOB_PANEL_DEFAULTS,
  KNOB_PORT_DEFAULT: () => KNOB_PORT_DEFAULT,
  KNOB_ROTATE_INTERVAL_MS: () => KNOB_ROTATE_INTERVAL_MS,
  KNOB_ROTATE_METHOD: () => KNOB_ROTATE_METHOD,
  KNOB_SCREENSAVER_SLOTS: () => KNOB_SCREENSAVER_SLOTS,
  KNOB_SECOND_FUNCTION_FIELD: () => KNOB_SECOND_FUNCTION_FIELD,
  KNOB_TEXTS: () => KNOB_TEXTS,
  KNOB_TEXT_SEPARATOR: () => KNOB_TEXT_SEPARATOR,
  KNOB_WEATHER_FIELDS: () => KNOB_WEATHER_FIELDS,
  KNOB_WEATHER_ICONS: () => KNOB_WEATHER_ICONS,
  KNOB_WEATHER_IMAGES: () => KNOB_WEATHER_IMAGES,
  KNOB_WEB_IMAGE_BASE: () => KNOB_WEB_IMAGE_BASE,
  isKnobImageSetting: () => isKnobImageSetting,
  isKnobMode: () => isKnobMode,
  isKnobModel: () => isKnobModel,
  isKnobTasmotaVersion: () => isKnobTasmotaVersion,
  knobHasSecondFunction: () => knobHasSecondFunction,
  knobPanelConfig: () => knobPanelConfig,
  knobSecondFunctionMask: () => knobSecondFunctionMask,
  knobTwoColors: () => knobTwoColors,
  knobWeatherImage: () => knobWeatherImage,
  parseKnobColors: () => parseKnobColors
});
module.exports = __toCommonJS(knob_exports);
const KNOB_MODEL = "knob";
function isKnobModel(model) {
  return model === KNOB_MODEL;
}
const KNOB_IMAGE_TAG = "nsknob";
const KNOB_IMAGE_TAG_PATTERN = /\([^)]*\bnsknob\b[^)]*\)/i;
function isKnobTasmotaVersion(version) {
  return typeof version === "string" && KNOB_IMAGE_TAG_PATTERN.test(version);
}
const KNOB_MODES = ["focus", "direct"];
const KNOB_PANEL_DEFAULTS = {
  mode: "focus",
  focusTimeout: 30,
  manualScreensaver: false
};
function isKnobMode(value) {
  return value === "focus" || value === "direct";
}
function knobPanelConfig(config) {
  const mode = config?.mode;
  const timeout = config?.focusTimeout;
  return {
    mode: isKnobMode(mode) ? mode : KNOB_PANEL_DEFAULTS.mode,
    focusTimeout: typeof timeout === "number" && Number.isFinite(timeout) && timeout >= 0 ? Math.round(timeout) : KNOB_PANEL_DEFAULTS.focusTimeout,
    manualScreensaver: config?.manualScreensaver === true
  };
}
const KNOB_PORT_DEFAULT = 8091;
const KNOB_CFG = "knobCfg";
const KNOB_CFG_FIELDS = {
  /** {@link KNOB_CFG_MODE} */
  mode: 1,
  /** focus timeout in seconds, 0 = never */
  focusTimeout: 2,
  /** start of the picture address with a slash at the end, empty = no pictures */
  imageBase: 3,
  /** {@link KNOB_TEXTS}, separated by {@link KNOB_TEXT_SEPARATOR} */
  texts: 4,
  /** 1 = the screensaver is opened by hand only (`manualScreensaver`), 0 = after the timeout */
  manualScreensaver: 5
};
const KNOB_CFG_MODE = { focus: "0", direct: "1" };
const KNOB_TEXT_SEPARATOR = "?";
const KNOB_TEXTS = [
  "on",
  "off",
  "close",
  "whiteTone",
  "color",
  "saturation",
  "brightness",
  "notDisplayable",
  "noAnswer"
];
const KNOB_MAX_ITEMS = 20;
const KNOB_ITEM_FIELDS = 6;
const KNOB_ITEMS_FIRST_FIELD = 14;
const KNOB_SECOND_FUNCTION_FIELD = KNOB_ITEMS_FIRST_FIELD + KNOB_MAX_ITEMS * KNOB_ITEM_FIELDS;
const KNOB_MAX_PAYLOAD_BYTES = 1017;
function knobSecondFunctionMask(items) {
  let mask = 0;
  for (let k = 0; k < items.length && k < KNOB_MAX_ITEMS; k++) {
    if (items[k]) {
      mask += 2 ** k;
    }
  }
  return mask;
}
function knobHasSecondFunction(mask, k) {
  return Math.floor(mask / 2 ** k) % 2 === 1;
}
const KNOB_COLOR_SEPARATOR = ":";
function knobTwoColors(bottom, top) {
  return `${bottom}${KNOB_COLOR_SEPARATOR}${top}`;
}
function parseKnobColors(field) {
  const match = /^(\d{1,5})(?::(\d{1,5}))?$/.exec(field);
  if (!match) {
    return void 0;
  }
  const bottom = Number(match[1]);
  const top = match[2] === void 0 ? void 0 : Number(match[2]);
  if (bottom > 65535 || top !== void 0 && top > 65535) {
    return void 0;
  }
  return top === void 0 ? { bottom } : { bottom, top };
}
const KNOB_SCREENSAVER_SLOTS = { favorit: 1, bottom: 5, indicator: 7 };
const KNOB_WEATHER_FIELDS = {
  favorit: 1,
  bottom: 7,
  indicator: 37,
  /** long press mask: bit N-1 = indicator N, bits from 256 on have no meaning for the knob */
  longPressMask: 79,
  /** id of the picture in the middle, empty = none */
  image: 80
};
const KNOB_ROTATE_METHOD = "rotate";
const KNOB_ROTATE_INTERVAL_MS = 250;
const KNOB_WEB_IMAGE_BASE = "/knobimg/";
const KNOB_IMAGE_BASE_MAX_LENGTH = 120;
const KNOB_IMAGE_EXTENSION = ".rgb";
const KNOB_IMAGE_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
const KNOB_IMAGE = {
  width: 148,
  height: 132,
  bytesPerPixel: 3,
  headerBytes: 16,
  /** size of every file: 16 + 148 * 132 * 3 */
  fileBytes: 58624,
  magic: "KIMG",
  version: 1,
  /** RGB888 */
  format: 1
};
const KNOB_IMAGE_HEADER = {
  /** 4 bytes ASCII */
  magic: 0,
  /** uint8 */
  version: 4,
  /** uint8 */
  format: 5,
  /** uint16 */
  width: 6,
  /** uint16 */
  height: 8,
  /** uint16, always 0 */
  reserved: 10,
  /** uint32, CRC32 (zlib) of the pixels */
  crc32: 12
};
function isKnobImageSetting(value) {
  return typeof value === "string" && (value === "none" || /^u-[0-9a-f]{8}$/.test(value));
}
const KNOB_WEATHER_IMAGES = [
  "sonnig",
  "klare-nacht",
  "teilweise-bewoelkt",
  "teilweise-bewoelkt-nacht",
  "bewoelkt",
  "regen",
  "starkregen",
  "schauer",
  "gewitter",
  "gewitter-regen",
  "schnee",
  "schnee-stark",
  "schneeregen",
  "hagel",
  "nebel",
  "dunst",
  "wind",
  "tornado",
  "sonnenuntergang"
];
const KNOB_WEATHER_ICONS = [
  { icon: "weather-sunny", glyph: "\uE598", image: "sonnig" },
  { icon: "weather-sunny-alert", glyph: "\uEF36", image: "sonnig" },
  { icon: "white-balance-sunny", glyph: "\uE5A7", image: "sonnig" },
  { icon: "weather-night", glyph: "\uE593", image: "klare-nacht" },
  { icon: "moon-waning-crescent", glyph: "\uEF64", image: "klare-nacht" },
  { icon: "weather-moonset", glyph: "\uFD14", image: "klare-nacht" },
  { icon: "weather-moonset-up", glyph: "\uFD16", image: "klare-nacht" },
  { icon: "weather-moonset-down", glyph: "\uFD15", image: "klare-nacht" },
  { icon: "weather-partly-cloudy", glyph: "\uE594", image: "teilweise-bewoelkt" },
  { icon: "weather-night-partly-cloudy", glyph: "\uEF30", image: "teilweise-bewoelkt-nacht" },
  { icon: "weather-cloudy", glyph: "\uE58F", image: "bewoelkt" },
  { icon: "weather-cloudy-alert", glyph: "\uEF2E", image: "bewoelkt" },
  { icon: "weather-cloudy-arrow-right", glyph: "\uEE6D", image: "bewoelkt" },
  { icon: "weather-cloudy-clock", glyph: "\uF8F5", image: "bewoelkt" },
  { icon: "weather-sunny-off", glyph: "\uF4E3", image: "bewoelkt" },
  { icon: "weather-rainy", glyph: "\uE596", image: "regen" },
  { icon: "weather-pouring", glyph: "\uE595", image: "starkregen" },
  { icon: "weather-partly-rainy", glyph: "\uEF32", image: "schauer" },
  { icon: "weather-lightning", glyph: "\uE592", image: "gewitter" },
  { icon: "weather-partly-lightning", glyph: "\uEF31", image: "gewitter" },
  { icon: "weather-lightning-rainy", glyph: "\uE67D", image: "gewitter-regen" },
  { icon: "weather-snowy", glyph: "\uE597", image: "schnee" },
  { icon: "weather-partly-snowy", glyph: "\uEF33", image: "schnee" },
  { icon: "snowflake", glyph: "\uE716", image: "schnee" },
  { icon: "weather-snowy-heavy", glyph: "\uEF35", image: "schnee-stark" },
  { icon: "weather-snowy-rainy", glyph: "\uE67E", image: "schneeregen" },
  { icon: "weather-partly-snowy-rainy", glyph: "\uEF34", image: "schneeregen" },
  { icon: "weather-hail", glyph: "\uE591", image: "hagel" },
  { icon: "weather-fog", glyph: "\uE590", image: "nebel" },
  { icon: "weather-hazy", glyph: "\uEF2F", image: "dunst" },
  { icon: "weather-dust", glyph: "\uFB59", image: "dunst" },
  { icon: "weather-windy", glyph: "\uE59C", image: "wind" },
  { icon: "weather-windy-variant", glyph: "\uE59D", image: "wind" },
  { icon: "weather-tornado", glyph: "\uEF37", image: "tornado" },
  { icon: "weather-hurricane", glyph: "\uE897", image: "tornado" },
  { icon: "weather-hurricane-outline", glyph: "\uFC77", image: "tornado" },
  { icon: "weather-sunset", glyph: "\uE599", image: "sonnenuntergang" },
  { icon: "weather-sunset-up", glyph: "\uE59B", image: "sonnenuntergang" },
  { icon: "weather-sunset-down", glyph: "\uE59A", image: "sonnenuntergang" }
];
const weatherImageByGlyph = new Map(
  KNOB_WEATHER_ICONS.map(({ glyph, image }) => [glyph, image])
);
function knobWeatherImage(glyph) {
  return weatherImageByGlyph.get(glyph);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KNOB_CFG,
  KNOB_CFG_FIELDS,
  KNOB_CFG_MODE,
  KNOB_COLOR_SEPARATOR,
  KNOB_IMAGE,
  KNOB_IMAGE_BASE_MAX_LENGTH,
  KNOB_IMAGE_EXTENSION,
  KNOB_IMAGE_HEADER,
  KNOB_IMAGE_ID_PATTERN,
  KNOB_IMAGE_TAG,
  KNOB_IMAGE_TAG_PATTERN,
  KNOB_ITEMS_FIRST_FIELD,
  KNOB_ITEM_FIELDS,
  KNOB_MAX_ITEMS,
  KNOB_MAX_PAYLOAD_BYTES,
  KNOB_MODEL,
  KNOB_MODES,
  KNOB_PANEL_DEFAULTS,
  KNOB_PORT_DEFAULT,
  KNOB_ROTATE_INTERVAL_MS,
  KNOB_ROTATE_METHOD,
  KNOB_SCREENSAVER_SLOTS,
  KNOB_SECOND_FUNCTION_FIELD,
  KNOB_TEXTS,
  KNOB_TEXT_SEPARATOR,
  KNOB_WEATHER_FIELDS,
  KNOB_WEATHER_ICONS,
  KNOB_WEATHER_IMAGES,
  KNOB_WEB_IMAGE_BASE,
  isKnobImageSetting,
  isKnobMode,
  isKnobModel,
  isKnobTasmotaVersion,
  knobHasSecondFunction,
  knobPanelConfig,
  knobSecondFunctionMask,
  knobTwoColors,
  knobWeatherImage,
  parseKnobColors
});
//# sourceMappingURL=knob.js.map
