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
  KNOB_ACCELERATION_DEFAULT: () => KNOB_ACCELERATION_DEFAULT,
  KNOB_ACCELERATION_MAX: () => KNOB_ACCELERATION_MAX,
  KNOB_ALARM_CODE: () => KNOB_ALARM_CODE,
  KNOB_ALARM_FIELDS: () => KNOB_ALARM_FIELDS,
  KNOB_ALARM_FIELD_COUNT: () => KNOB_ALARM_FIELD_COUNT,
  KNOB_ALARM_INPUTS: () => KNOB_ALARM_INPUTS,
  KNOB_ALARM_INPUT_DEFAULT: () => KNOB_ALARM_INPUT_DEFAULT,
  KNOB_ALARM_MAX_DIGITS: () => KNOB_ALARM_MAX_DIGITS,
  KNOB_CFG: () => KNOB_CFG,
  KNOB_CFG_ALARM_INPUT: () => KNOB_CFG_ALARM_INPUT,
  KNOB_CFG_FIELDS: () => KNOB_CFG_FIELDS,
  KNOB_CFG_FIELD_COUNT: () => KNOB_CFG_FIELD_COUNT,
  KNOB_CFG_MODE: () => KNOB_CFG_MODE,
  KNOB_CFG_SAVER_KIND: () => KNOB_CFG_SAVER_KIND,
  KNOB_CHART_BARS: () => KNOB_CHART_BARS,
  KNOB_CHART_CARDS: () => KNOB_CHART_CARDS,
  KNOB_CHART_CENTER_CHARS: () => KNOB_CHART_CENTER_CHARS,
  KNOB_CHART_CENTER_CHARS_SHORT: () => KNOB_CHART_CENTER_CHARS_SHORT,
  KNOB_CHART_FIELDS: () => KNOB_CHART_FIELDS,
  KNOB_CHART_HOME_SECONDS: () => KNOB_CHART_HOME_SECONDS,
  KNOB_CHART_LABEL_SEPARATOR: () => KNOB_CHART_LABEL_SEPARATOR,
  KNOB_CHART_MAX_BARS: () => KNOB_CHART_MAX_BARS,
  KNOB_CHART_MAX_POINTS: () => KNOB_CHART_MAX_POINTS,
  KNOB_CHART_MAX_TICKS: () => KNOB_CHART_MAX_TICKS,
  KNOB_CHART_RIM_CHARS: () => KNOB_CHART_RIM_CHARS,
  KNOB_CHART_RIM_CHARS_SHORT: () => KNOB_CHART_RIM_CHARS_SHORT,
  KNOB_CHART_RING: () => KNOB_CHART_RING,
  KNOB_CHART_STEPS: () => KNOB_CHART_STEPS,
  KNOB_CHART_STEP_DEGREES: () => KNOB_CHART_STEP_DEGREES,
  KNOB_CHART_STRAIGHT_POINTS: () => KNOB_CHART_STRAIGHT_POINTS,
  KNOB_CHART_TICK_SEPARATOR: () => KNOB_CHART_TICK_SEPARATOR,
  KNOB_CHART_UNIT_CHARS: () => KNOB_CHART_UNIT_CHARS,
  KNOB_COLOR_SEPARATOR: () => KNOB_COLOR_SEPARATOR,
  KNOB_COVER_ICONS: () => KNOB_COVER_ICONS,
  KNOB_COVER_ID_PREFIX: () => KNOB_COVER_ID_PREFIX,
  KNOB_COVER_NOT_ICONS: () => KNOB_COVER_NOT_ICONS,
  KNOB_DAY_MINUTES: () => KNOB_DAY_MINUTES,
  KNOB_DAY_TEXTS: () => KNOB_DAY_TEXTS,
  KNOB_FULL_MOON_MIN: () => KNOB_FULL_MOON_MIN,
  KNOB_IMAGE: () => KNOB_IMAGE,
  KNOB_IMAGE_BASE_MAX_LENGTH: () => KNOB_IMAGE_BASE_MAX_LENGTH,
  KNOB_IMAGE_COVER: () => KNOB_IMAGE_COVER,
  KNOB_IMAGE_EXTENSION: () => KNOB_IMAGE_EXTENSION,
  KNOB_IMAGE_FOLDERS: () => KNOB_IMAGE_FOLDERS,
  KNOB_IMAGE_FORMATS: () => KNOB_IMAGE_FORMATS,
  KNOB_IMAGE_HEADER: () => KNOB_IMAGE_HEADER,
  KNOB_IMAGE_ID_PATTERN: () => KNOB_IMAGE_ID_PATTERN,
  KNOB_IMAGE_ID_SIZE: () => KNOB_IMAGE_ID_SIZE,
  KNOB_IMAGE_LARGE: () => KNOB_IMAGE_LARGE,
  KNOB_IMAGE_SIZES: () => KNOB_IMAGE_SIZES,
  KNOB_IMAGE_TAG: () => KNOB_IMAGE_TAG,
  KNOB_IMAGE_TAG_PATTERN: () => KNOB_IMAGE_TAG_PATTERN,
  KNOB_ITEMS_FIRST_FIELD: () => KNOB_ITEMS_FIRST_FIELD,
  KNOB_ITEM_FIELDS: () => KNOB_ITEM_FIELDS,
  KNOB_LIST_CARDS: () => KNOB_LIST_CARDS,
  KNOB_LIST_END_STEPS: () => KNOB_LIST_END_STEPS,
  KNOB_LIST_FIELD_COUNT: () => KNOB_LIST_FIELD_COUNT,
  KNOB_LIST_KIND: () => KNOB_LIST_KIND,
  KNOB_LIST_KIND_FIELD: () => KNOB_LIST_KIND_FIELD,
  KNOB_LIST_MAX_ENTRIES: () => KNOB_LIST_MAX_ENTRIES,
  KNOB_LIST_NAME_CHARS: () => KNOB_LIST_NAME_CHARS,
  KNOB_LIST_NO_WRAP_ENTRIES: () => KNOB_LIST_NO_WRAP_ENTRIES,
  KNOB_LIST_POSITION_FIELD: () => KNOB_LIST_POSITION_FIELD,
  KNOB_LIST_POSITION_SEPARATOR: () => KNOB_LIST_POSITION_SEPARATOR,
  KNOB_LIST_STEPS: () => KNOB_LIST_STEPS,
  KNOB_LIST_VALUE_CHARS: () => KNOB_LIST_VALUE_CHARS,
  KNOB_MAX_ITEMS: () => KNOB_MAX_ITEMS,
  KNOB_MAX_PAYLOAD_BYTES: () => KNOB_MAX_PAYLOAD_BYTES,
  KNOB_MEDIA_ACTIONS: () => KNOB_MEDIA_ACTIONS,
  KNOB_MEDIA_ARTIST_MAX_CHARS: () => KNOB_MEDIA_ARTIST_MAX_CHARS,
  KNOB_MEDIA_ARTIST_MIN_CHARS: () => KNOB_MEDIA_ARTIST_MIN_CHARS,
  KNOB_MEDIA_COVER_WAIT_MS: () => KNOB_MEDIA_COVER_WAIT_MS,
  KNOB_MEDIA_FIELDS: () => KNOB_MEDIA_FIELDS,
  KNOB_MEDIA_FIELD_COUNT: () => KNOB_MEDIA_FIELD_COUNT,
  KNOB_MEDIA_FIELD_COUNT_OLD: () => KNOB_MEDIA_FIELD_COUNT_OLD,
  KNOB_MEDIA_HOLD_MS: () => KNOB_MEDIA_HOLD_MS,
  KNOB_MEDIA_ICONS: () => KNOB_MEDIA_ICONS,
  KNOB_MEDIA_ICON_NAMES: () => KNOB_MEDIA_ICON_NAMES,
  KNOB_MEDIA_ID: () => KNOB_MEDIA_ID,
  KNOB_MEDIA_ITEMS: () => KNOB_MEDIA_ITEMS,
  KNOB_MEDIA_NO_POWER: () => KNOB_MEDIA_NO_POWER,
  KNOB_MEDIA_POSITION_JUMP_S: () => KNOB_MEDIA_POSITION_JUMP_S,
  KNOB_MEDIA_TITLE_MAX_CHARS: () => KNOB_MEDIA_TITLE_MAX_CHARS,
  KNOB_MEDIA_VOLUME_SHOW_MS: () => KNOB_MEDIA_VOLUME_SHOW_MS,
  KNOB_MODEL: () => KNOB_MODEL,
  KNOB_MODES: () => KNOB_MODES,
  KNOB_NAVIGATION_FIELDS: () => KNOB_NAVIGATION_FIELDS,
  KNOB_NAVIGATION_SEPARATOR: () => KNOB_NAVIGATION_SEPARATOR,
  KNOB_PAGE_FLAGS: () => KNOB_PAGE_FLAGS,
  KNOB_PAGE_GO_DELAY_MS: () => KNOB_PAGE_GO_DELAY_MS,
  KNOB_PAGE_GO_METHOD: () => KNOB_PAGE_GO_METHOD,
  KNOB_PAGE_GO_TIMEOUT_MS: () => KNOB_PAGE_GO_TIMEOUT_MS,
  KNOB_PAGE_LIST: () => KNOB_PAGE_LIST,
  KNOB_PAGE_LIST_ELLIPSE: () => KNOB_PAGE_LIST_ELLIPSE,
  KNOB_PAGE_LIST_ENTRY_FIELDS: () => KNOB_PAGE_LIST_ENTRY_FIELDS,
  KNOB_PAGE_LIST_FIELDS: () => KNOB_PAGE_LIST_FIELDS,
  KNOB_PAGE_LIST_FIRST_FIELD: () => KNOB_PAGE_LIST_FIRST_FIELD,
  KNOB_PAGE_LIST_HEADLINE_BYTES: () => KNOB_PAGE_LIST_HEADLINE_BYTES,
  KNOB_PAGE_LIST_MAX_ENTRIES: () => KNOB_PAGE_LIST_MAX_ENTRIES,
  KNOB_PAGE_LIST_MAX_GENERATION: () => KNOB_PAGE_LIST_MAX_GENERATION,
  KNOB_PAGE_LIST_METHOD: () => KNOB_PAGE_LIST_METHOD,
  KNOB_PAGE_LIST_NO_ENTRY: () => KNOB_PAGE_LIST_NO_ENTRY,
  KNOB_PAGE_LIST_PAIR_SEPARATOR: () => KNOB_PAGE_LIST_PAIR_SEPARATOR,
  KNOB_PAGE_LIST_SCREENSAVER: () => KNOB_PAGE_LIST_SCREENSAVER,
  KNOB_PAGE_LIST_SEPARATOR: () => KNOB_PAGE_LIST_SEPARATOR,
  KNOB_PAGE_TYPE_POSITION_FIELD: () => KNOB_PAGE_TYPE_POSITION_FIELD,
  KNOB_PANEL_DEFAULTS: () => KNOB_PANEL_DEFAULTS,
  KNOB_PIE_MAX_SLICES: () => KNOB_PIE_MAX_SLICES,
  KNOB_PIE_NAME_CHARS: () => KNOB_PIE_NAME_CHARS,
  KNOB_PIE_NAME_CHARS_SHORT: () => KNOB_PIE_NAME_CHARS_SHORT,
  KNOB_PIE_SLICE_FIELDS: () => KNOB_PIE_SLICE_FIELDS,
  KNOB_PIE_SUM_FIELD: () => KNOB_PIE_SUM_FIELD,
  KNOB_PIE_TEXT_CHARS: () => KNOB_PIE_TEXT_CHARS,
  KNOB_PIE_TEXT_CHARS_SHORT: () => KNOB_PIE_TEXT_CHARS_SHORT,
  KNOB_POPUPS: () => KNOB_POPUPS,
  KNOB_PORT_DEFAULT: () => KNOB_PORT_DEFAULT,
  KNOB_ROTATE_INTERVAL_MS: () => KNOB_ROTATE_INTERVAL_MS,
  KNOB_ROTATE_METHOD: () => KNOB_ROTATE_METHOD,
  KNOB_SAVER_KINDS: () => KNOB_SAVER_KINDS,
  KNOB_SCREENSAVER_SLOTS: () => KNOB_SCREENSAVER_SLOTS,
  KNOB_SECOND_FUNCTION_FIELD: () => KNOB_SECOND_FUNCTION_FIELD,
  KNOB_SELECT_ACTIVE_FIELD: () => KNOB_SELECT_ACTIVE_FIELD,
  KNOB_SELECT_ENTRY_CHARS: () => KNOB_SELECT_ENTRY_CHARS,
  KNOB_SELECT_FIELDS: () => KNOB_SELECT_FIELDS,
  KNOB_SELECT_FIELD_COUNT: () => KNOB_SELECT_FIELD_COUNT,
  KNOB_SELECT_POSITION_FIELD: () => KNOB_SELECT_POSITION_FIELD,
  KNOB_SELECT_SEPARATOR: () => KNOB_SELECT_SEPARATOR,
  KNOB_TEXTS: () => KNOB_TEXTS,
  KNOB_TEXT_SEPARATOR: () => KNOB_TEXT_SEPARATOR,
  KNOB_WEATHER_FIELDS: () => KNOB_WEATHER_FIELDS,
  KNOB_WEATHER_FIELD_COUNT: () => KNOB_WEATHER_FIELD_COUNT,
  KNOB_WEATHER_FIELD_COUNT_ANALOG: () => KNOB_WEATHER_FIELD_COUNT_ANALOG,
  KNOB_WEATHER_ICONS: () => KNOB_WEATHER_ICONS,
  KNOB_WEATHER_IMAGES: () => KNOB_WEATHER_IMAGES,
  KNOB_WEATHER_PHOTOS: () => KNOB_WEATHER_PHOTOS,
  KNOB_WEATHER_PHOTO_EXTENSION: () => KNOB_WEATHER_PHOTO_EXTENSION,
  KNOB_WEB_IMAGE_BASE: () => KNOB_WEB_IMAGE_BASE,
  KNOB_WEEK_MINUTES: () => KNOB_WEEK_MINUTES,
  KNOB_ZENITH_HOLD_MS: () => KNOB_ZENITH_HOLD_MS,
  KNOB_ZENITH_RANGE_DEFAULT: () => KNOB_ZENITH_RANGE_DEFAULT,
  KNOB_ZENITH_ROTATES: () => KNOB_ZENITH_ROTATES,
  KNOB_ZENITH_ROTATE_DEFAULT: () => KNOB_ZENITH_ROTATE_DEFAULT,
  clampKnobAcceleration: () => clampKnobAcceleration,
  cutKnobChartText: () => cutKnobChartText,
  cutKnobListText: () => cutKnobListText,
  cutKnobMediaText: () => cutKnobMediaText,
  cutKnobPageHeadline: () => cutKnobPageHeadline,
  isKnobChartCard: () => isKnobChartCard,
  isKnobChartEmpty: () => isKnobChartEmpty,
  isKnobCodeTooLong: () => isKnobCodeTooLong,
  isKnobCoverImageId: () => isKnobCoverImageId,
  isKnobImageSetting: () => isKnobImageSetting,
  isKnobImageSourceKind: () => isKnobImageSourceKind,
  isKnobLargeImageId: () => isKnobLargeImageId,
  isKnobListCard: () => isKnobListCard,
  isKnobMode: () => isKnobMode,
  isKnobModel: () => isKnobModel,
  isKnobOwnImageId: () => isKnobOwnImageId,
  isKnobSaverKind: () => isKnobSaverKind,
  isKnobTasmotaVersion: () => isKnobTasmotaVersion,
  isKnobWeatherPhoto: () => isKnobWeatherPhoto,
  knobAcceleratedSteps: () => knobAcceleratedSteps,
  knobAlarmTail: () => knobAlarmTail,
  knobByteLength: () => knobByteLength,
  knobChartBarBlock: () => knobChartBarBlock,
  knobChartLabel: () => knobChartLabel,
  knobChartNumber: () => knobChartNumber,
  knobChartTail: () => knobChartTail,
  knobChartTime: () => knobChartTime,
  knobCoverImageId: () => knobCoverImageId,
  knobCoverKind: () => knobCoverKind,
  knobDateWindow: () => knobDateWindow,
  knobFullMoon: () => knobFullMoon,
  knobHasSecondFunction: () => knobHasSecondFunction,
  knobImageFormatOfId: () => knobImageFormatOfId,
  knobImageSizeOf: () => knobImageSizeOf,
  knobImageSizeOfId: () => knobImageSizeOfId,
  knobImageUrlWithoutLogin: () => knobImageUrlWithoutLogin,
  knobListPlaceholderColor: () => knobListPlaceholderColor,
  knobListPosition: () => knobListPosition,
  knobMediaExtension: () => knobMediaExtension,
  knobMediaItemAction: () => knobMediaItemAction,
  knobMediaOptionKey: () => knobMediaOptionKey,
  knobMediaOptions: () => knobMediaOptions,
  knobMediaPositionAt: () => knobMediaPositionAt,
  knobMediaRing: () => knobMediaRing,
  knobMediaTime: () => knobMediaTime,
  knobMediaTimes: () => knobMediaTimes,
  knobMoonLit: () => knobMoonLit,
  knobNavigationPair: () => knobNavigationPair,
  knobNumberField: () => knobNumberField,
  knobOwnImageId: () => knobOwnImageId,
  knobPageEntryFields: () => knobPageEntryFields,
  knobPageEntryType: () => knobPageEntryType,
  knobPageGoEvent: () => knobPageGoEvent,
  knobPageListEvent: () => knobPageListEvent,
  knobPageListPayloads: () => knobPageListPayloads,
  knobPageSideField: () => knobPageSideField,
  knobPageTarget: () => knobPageTarget,
  knobPageTypePosition: () => knobPageTypePosition,
  knobPanelConfig: () => knobPanelConfig,
  knobPartKey: () => knobPartKey,
  knobRotateEvent: () => knobRotateEvent,
  knobSecondFunctionMask: () => knobSecondFunctionMask,
  knobTwoColors: () => knobTwoColors,
  knobWeatherImage: () => knobWeatherImage,
  knobWeatherImageId: () => knobWeatherImageId,
  knobWeatherPhoto: () => knobWeatherPhoto,
  knobWeekMinute: () => knobWeekMinute,
  knobZenithFields: () => knobZenithFields,
  knobZenithRotate: () => knobZenithRotate,
  knobZenithStep: () => knobZenithStep,
  knobZenithTarget: () => knobZenithTarget,
  parseKnobAlarmInput: () => parseKnobAlarmInput,
  parseKnobBarChart: () => parseKnobBarChart,
  parseKnobChart: () => parseKnobChart,
  parseKnobChartLabel: () => parseKnobChartLabel,
  parseKnobChartTail: () => parseKnobChartTail,
  parseKnobColors: () => parseKnobColors,
  parseKnobLineChart: () => parseKnobLineChart,
  parseKnobListKind: () => parseKnobListKind,
  parseKnobListPart: () => parseKnobListPart,
  parseKnobListPosition: () => parseKnobListPosition,
  parseKnobMedia: () => parseKnobMedia,
  parseKnobNavigationPair: () => parseKnobNavigationPair,
  parseKnobPageEntryType: () => parseKnobPageEntryType,
  parseKnobPageGo: () => parseKnobPageGo,
  parseKnobPageListPart: () => parseKnobPageListPart,
  parseKnobPageSide: () => parseKnobPageSide,
  parseKnobPageTypePosition: () => parseKnobPageTypePosition,
  parseKnobPieChart: () => parseKnobPieChart,
  parseKnobRotate: () => parseKnobRotate,
  parseKnobSaverKind: () => parseKnobSaverKind,
  parseKnobSelectPart: () => parseKnobSelectPart,
  parseKnobWeatherExtension: () => parseKnobWeatherExtension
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
const KNOB_SAVER_KINDS = ["ring", "analog"];
function isKnobSaverKind(value) {
  return value === "ring" || value === "analog";
}
const KNOB_PANEL_DEFAULTS = {
  mode: "focus",
  focusTimeout: 30,
  manualScreensaver: false,
  screensaver: "ring"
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
    manualScreensaver: config?.manualScreensaver === true,
    screensaver: isKnobSaverKind(config?.screensaver) ? config.screensaver : KNOB_PANEL_DEFAULTS.screensaver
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
  manualScreensaver: 5,
  /** {@link clampKnobAcceleration}: 0 to 100, missing or empty = 0 (firmware 0.0.15) */
  acceleration: 6,
  /** {@link KNOB_CFG_SAVER_KIND}: 0 = ring, 1 = analog clock; missing, empty or unknown = 0 (firmware 0.0.16) */
  saverKind: 7,
  /** {@link KNOB_CFG_ALARM_INPUT}: how a code is entered on the alarm page; missing, empty or unknown = 2 */
  alarmInput: 8
};
const KNOB_CFG_FIELD_COUNT = 8;
const KNOB_CFG_SAVER_KIND = { ring: "0", analog: "1" };
function parseKnobSaverKind(field) {
  return field === KNOB_CFG_SAVER_KIND.analog ? "analog" : "ring";
}
const KNOB_ALARM_INPUTS = ["safe", "random", "zero"];
const KNOB_ALARM_INPUT_DEFAULT = "safe";
const KNOB_CFG_ALARM_INPUT = { random: 0, zero: 1, safe: 2 };
function parseKnobAlarmInput(value) {
  const text = typeof value === "number" || typeof value === "string" ? String(value) : "";
  return KNOB_ALARM_INPUTS.find((input) => String(KNOB_CFG_ALARM_INPUT[input]) === text) ?? KNOB_ALARM_INPUT_DEFAULT;
}
const KNOB_ACCELERATION_DEFAULT = 0;
const KNOB_ACCELERATION_MAX = 100;
function clampKnobAcceleration(value) {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) {
    return KNOB_ACCELERATION_DEFAULT;
  }
  return Math.min(KNOB_ACCELERATION_MAX, Math.max(0, Math.round(n)));
}
function knobAcceleratedSteps(acceleration, dt) {
  const a = clampKnobAcceleration(acceleration);
  if (a <= 0) {
    return 1;
  }
  const v = 1 / Math.max(dt, 2e-3);
  const v0 = 35 - a / 5;
  if (v < v0) {
    return 1;
  }
  return Math.min(2 + Math.floor(a / 10), Math.max(1, Math.floor(1 + a / 50 * Math.pow(v / v0, 1.18))));
}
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
  "noAnswer",
  "up",
  "stop",
  "down",
  "position",
  "tilt",
  "time",
  "level",
  "noTitle",
  "volume",
  "previous",
  "next",
  "pause",
  "play",
  "shuffle",
  "noEntries",
  "noData",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "open",
  "wrong",
  "locked",
  "deleted",
  "delete",
  "options",
  "codeMissing"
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
const KNOB_LIST_CARDS = ["cardEntities", "cardSchedule"];
function isKnobListCard(card) {
  return card === "cardEntities" || card === "cardSchedule";
}
const KNOB_LIST_MAX_ENTRIES = 48;
const KNOB_LIST_POSITION_FIELD = KNOB_SECOND_FUNCTION_FIELD + 1;
const KNOB_LIST_KIND_FIELD = KNOB_SECOND_FUNCTION_FIELD + 2;
const KNOB_LIST_FIELD_COUNT = KNOB_LIST_KIND_FIELD;
const KNOB_LIST_POSITION_SEPARATOR = "?";
const KNOB_LIST_KIND = { roller: "0", ellipse: "1" };
const KNOB_LIST_NAME_CHARS = 48;
const KNOB_LIST_VALUE_CHARS = 32;
const KNOB_LIST_STEPS = 3;
const KNOB_LIST_END_STEPS = 6;
const KNOB_LIST_NO_WRAP_ENTRIES = 3;
const KNOB_SELECT_FIELDS = {
  id: 1,
  /** always empty */
  reserved: 2,
  /** RGB565, accent color of the popup */
  color: 3,
  headline: 4,
  /** the active entry as text - only used when field 7 is missing */
  current: 5,
  /** the entries of this part, separated by {@link KNOB_SELECT_SEPARATOR} */
  entries: 6,
  /** number of the active entry in the whole list, from 0; empty = none */
  active: 7,
  /** `<first>?<total>` like {@link KNOB_LIST_POSITION_FIELD} */
  position: 8
};
const KNOB_SELECT_ACTIVE_FIELD = KNOB_SELECT_FIELDS.active;
const KNOB_SELECT_POSITION_FIELD = KNOB_SELECT_FIELDS.position;
const KNOB_SELECT_FIELD_COUNT = 8;
const KNOB_SELECT_SEPARATOR = "?";
const KNOB_SELECT_ENTRY_CHARS = 48;
function knobListPosition(first, total) {
  return `${Math.max(0, Math.trunc(first))}${KNOB_LIST_POSITION_SEPARATOR}${Math.max(0, Math.trunc(total))}`;
}
function parseKnobListPosition(field) {
  const match = /^(\d{1,6})\?(\d{1,6})$/.exec(field ?? "");
  return match ? { first: Number(match[1]), total: Number(match[2]) } : void 0;
}
function parseKnobListKind(field) {
  return field === KNOB_LIST_KIND.ellipse ? "ellipse" : "roller";
}
function knobListPlaceholderColor(n) {
  const hue = (Math.trunc(n) * 137 % 360 + 360) % 360 / 60;
  const saturation = 0.7;
  const lightness = 0.6;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(hue % 2 - 1));
  const m = lightness - chroma / 2;
  const [r, g, b] = hue < 1 ? [chroma, x, 0] : hue < 2 ? [x, chroma, 0] : hue < 3 ? [0, chroma, x] : hue < 4 ? [0, x, chroma] : hue < 5 ? [x, 0, chroma] : [chroma, 0, x];
  const channel = (value) => Math.round((value + m) * 255);
  return { r: channel(r), g: channel(g), b: channel(b) };
}
function cutKnobListText(text, maxChars) {
  const chars = Array.from(text);
  return chars.length <= maxChars ? text : `${chars.slice(0, Math.max(0, maxChars - 3)).join("").trimEnd()}...`;
}
function parseKnobListPart(fields) {
  const field = (n) => fields[n] ?? "";
  const mask = /^\d{1,7}$/.test(field(KNOB_SECOND_FUNCTION_FIELD)) ? Number(field(KNOB_SECOND_FUNCTION_FIELD)) : 0;
  const places = [];
  for (let k = 0; k < KNOB_MAX_ITEMS; k++) {
    const at = KNOB_ITEMS_FIRST_FIELD + k * KNOB_ITEM_FIELDS;
    if (field(at) === "") {
      break;
    }
    places.push({
      type: field(at),
      id: field(at + 1),
      icon: field(at + 2),
      color: field(at + 3),
      name: field(at + 4),
      value: field(at + 5),
      secondFunction: knobHasSecondFunction(mask, k)
    });
  }
  const part = {
    headline: field(1),
    kind: parseKnobListKind(fields[KNOB_LIST_KIND_FIELD]),
    valid: true,
    first: 0,
    total: 0,
    entries: [],
    dropped: 0
  };
  const raw = field(KNOB_LIST_POSITION_FIELD);
  const position = raw === "" ? { first: 0, total: places.length } : parseKnobListPosition(raw);
  if (!position || position.first >= position.total && (position.total > 0 || position.first > 0)) {
    part.valid = false;
    return part;
  }
  part.first = position.first;
  part.total = Math.min(KNOB_LIST_MAX_ENTRIES, position.total);
  places.forEach((entry, k) => {
    const index = position.first + k;
    if (index < part.total) {
      part.entries.push({ index, entry });
    } else {
      part.dropped++;
    }
  });
  return part;
}
function parseKnobSelectPart(fields) {
  const field = (n) => fields[n] ?? "";
  const plain = (text) => text.replace(/[\r\n]+/g, " ").trim();
  const raw = field(KNOB_SELECT_FIELDS.entries);
  const texts = raw === "" ? [] : raw.split(KNOB_SELECT_SEPARATOR).map(plain);
  const part = {
    id: field(KNOB_SELECT_FIELDS.id),
    color: field(KNOB_SELECT_FIELDS.color),
    headline: field(KNOB_SELECT_FIELDS.headline),
    valid: true,
    first: 0,
    total: 0,
    entries: [],
    dropped: 0
  };
  const rawPosition = field(KNOB_SELECT_FIELDS.position);
  const position = rawPosition === "" ? { first: 0, total: texts.length } : parseKnobListPosition(rawPosition);
  if (fields.length > KNOB_SELECT_FIELDS.active) {
    const active = field(KNOB_SELECT_FIELDS.active);
    if (/^\d{1,6}$/.test(active)) {
      part.active = Number(active);
    }
  } else if (rawPosition === "") {
    const current = plain(field(KNOB_SELECT_FIELDS.current));
    const found = texts.indexOf(current);
    if (current !== "" && found >= 0) {
      part.active = found;
    }
  }
  if (!position || position.first >= position.total && (position.total > 0 || position.first > 0)) {
    part.valid = false;
    return part;
  }
  part.first = position.first;
  part.total = Math.min(KNOB_LIST_MAX_ENTRIES, position.total);
  if (part.active !== void 0 && part.active >= part.total) {
    part.active = void 0;
  }
  texts.forEach((text, k) => {
    const index = position.first + k;
    if (index < part.total) {
      part.entries.push({ index, text });
    } else {
      part.dropped++;
    }
  });
  return part;
}
function knobPartKey(payload) {
  if (payload.startsWith("entityUpd~")) {
    const fields = payload.split("~");
    const position = parseKnobListPosition(fields[KNOB_LIST_POSITION_FIELD]);
    return position && fields.length === KNOB_LIST_FIELD_COUNT + 1 ? `list ${position.first}` : void 0;
  }
  if (payload.startsWith("entityUpdateDetail2~")) {
    const fields = payload.split("~");
    const position = parseKnobListPosition(fields[KNOB_SELECT_FIELDS.position]);
    return position && fields.length === KNOB_SELECT_FIELD_COUNT + 1 ? `select ${fields[KNOB_SELECT_FIELDS.id]} ${position.first}` : void 0;
  }
  return void 0;
}
const KNOB_ALARM_FIELDS = {
  /** seconds until the lockout after a wrong code ends, empty = no lockout */
  lockSeconds: 30,
  /** {@link KNOB_ALARM_CODE}, empty = unknown */
  codeRequired: 31,
  /** {@link KnobAlarmResult} of the last input, only in the first `entityUpd` after it, else empty */
  result: 32
};
const KNOB_ALARM_FIELD_COUNT = 32;
const KNOB_ALARM_MAX_DIGITS = 10;
function isKnobCodeTooLong(code) {
  return code.length > KNOB_ALARM_MAX_DIGITS;
}
const KNOB_ALARM_CODE = { none: "0", required: "1" };
function knobAlarmTail(lockSeconds, codeRequired, result) {
  return [
    "",
    "",
    "",
    lockSeconds === void 0 ? "" : String(lockSeconds),
    codeRequired ? KNOB_ALARM_CODE.required : KNOB_ALARM_CODE.none,
    result ?? ""
  ];
}
const KNOB_CHART_CARDS = ["cardChart", "cardLChart", "cardPChart"];
function isKnobChartCard(card) {
  return KNOB_CHART_CARDS.some((c) => c === card);
}
const KNOB_CHART_FIELDS = {
  /** bars, line: color of the chart as RGB565; pie: empty */
  color: 14,
  /** bars, line: unit; pie: legend mode 0 to 3 */
  text: 15,
  /** bars, line: y ticks in tenths, separated by `:`; pie: the sum as a finished text */
  ticks: 16,
  /** bars: first bar; line: the x ticks, the points follow; pie: first slice */
  values: 17
};
const KNOB_PIE_SUM_FIELD = KNOB_CHART_FIELDS.ticks;
const KNOB_PIE_SLICE_FIELDS = 4;
const KNOB_CHART_MAX_BARS = 60;
const KNOB_CHART_MAX_POINTS = 240;
const KNOB_CHART_MAX_TICKS = 32;
const KNOB_PIE_MAX_SLICES = 8;
const KNOB_CHART_RIM_CHARS = 8;
const KNOB_CHART_CENTER_CHARS = 12;
const KNOB_CHART_UNIT_CHARS = 8;
const KNOB_PIE_NAME_CHARS = 32;
const KNOB_PIE_TEXT_CHARS = 20;
const KNOB_CHART_CENTER_CHARS_SHORT = 8;
const KNOB_CHART_RIM_CHARS_SHORT = 4;
const KNOB_PIE_NAME_CHARS_SHORT = 20;
const KNOB_PIE_TEXT_CHARS_SHORT = 12;
const KNOB_CHART_LABEL_SEPARATOR = "^";
const KNOB_CHART_TICK_SEPARATOR = "+";
const KNOB_CHART_RING = { open: "0", ring: "1" };
const KNOB_CHART_BARS = { inward: "0", outward: "1" };
const KNOB_DAY_MINUTES = 1440;
const KNOB_WEEK_MINUTES = 7 * KNOB_DAY_MINUTES;
const KNOB_DAY_TEXTS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
function knobChartBarBlock(hours) {
  const block = [1, 2, 3, 4, 6, 12, 24].find((b) => Math.ceil(hours / b) <= KNOB_CHART_MAX_BARS);
  return block ?? 24 * Math.ceil(hours / 24 / KNOB_CHART_MAX_BARS);
}
const KNOB_CHART_STEPS = 3;
const KNOB_CHART_STEP_DEGREES = 6;
const KNOB_CHART_STRAIGHT_POINTS = 24;
const KNOB_CHART_HOME_SECONDS = 30;
function cutKnobChartText(text, maxChars) {
  const chars = Array.from(text);
  return chars.length <= maxChars ? text : chars.slice(0, maxChars).join("");
}
function leadingInteger(text) {
  const match = /^\s*[-+]?\d+/.exec(text ?? "");
  return match ? Number.parseInt(match[0], 10) : 0;
}
function knobChartLabel(value, rim = "", center = "") {
  const sep = KNOB_CHART_LABEL_SEPARATOR;
  if (center !== "" && center !== rim) {
    return `${value}${sep}${rim}${sep}${center}`;
  }
  return rim === "" ? `${value}` : `${value}${sep}${rim}`;
}
function parseKnobChartLabel(field) {
  const [value, rim = "", ...rest] = field.split(KNOB_CHART_LABEL_SEPARATOR);
  const center = rest.join(KNOB_CHART_LABEL_SEPARATOR);
  return {
    value: leadingInteger(value),
    rim: cutKnobChartText(rim, KNOB_CHART_RIM_CHARS),
    center: cutKnobChartText(center === "" ? rim : center, KNOB_CHART_CENTER_CHARS)
  };
}
function knobChartTail(ring, second = "") {
  return ["", ring ? KNOB_CHART_RING.ring : KNOB_CHART_RING.open, String(second)];
}
function parseKnobChartTail(fields) {
  return { ring: fields[0] === KNOB_CHART_RING.ring, second: fields[1] ?? "" };
}
function knobWeekMinute(date) {
  return (date.getDay() + 6) % 7 * KNOB_DAY_MINUTES + date.getHours() * 60 + date.getMinutes();
}
function knobChartNumber(tenths) {
  const v = Math.round(Math.abs(tenths));
  const sign = tenths < 0 && v > 0 ? "-" : "";
  return v % 10 === 0 && v >= 100 ? `${sign}${v / 10}` : `${sign}${Math.floor(v / 10)},${v % 10}`;
}
function knobChartTime(time, x, days) {
  const minute = (Math.round(time + x) % KNOB_WEEK_MINUTES + KNOB_WEEK_MINUTES) % KNOB_WEEK_MINUTES;
  const ofDay = minute % KNOB_DAY_MINUTES;
  const clock = `${String(Math.floor(ofDay / 60)).padStart(2, "0")}:${String(ofDay % 60).padStart(2, "0")}`;
  const day = days?.[Math.floor(minute / KNOB_DAY_MINUTES)];
  return day ? `${day} ${clock}` : clock;
}
function chartColor(field) {
  return field !== void 0 && /^\d+$/.test(field) && Number(field) <= 65535 ? Number(field) : void 0;
}
function chartTicks(field) {
  return (field ?? "").split(":").filter((tick) => /^\s*[-+]?\d+/.test(tick)).map(leadingInteger);
}
function valuesEnd(fields, from) {
  const end = fields.indexOf("", from);
  return end < 0 ? fields.length : end;
}
function parseKnobBarChart(fields) {
  const first = KNOB_CHART_FIELDS.values;
  const end = valuesEnd(fields, first);
  const all = fields.slice(first, end);
  const tail = parseKnobChartTail(fields.slice(end + 1));
  return {
    kind: "bar",
    color: chartColor(fields[KNOB_CHART_FIELDS.color]),
    unit: cutKnobChartText(fields[KNOB_CHART_FIELDS.text] ?? "", KNOB_CHART_UNIT_CHARS),
    ticks: chartTicks(fields[KNOB_CHART_FIELDS.ticks]),
    bars: all.slice(-KNOB_CHART_MAX_BARS).map(parseKnobChartLabel),
    ring: tail.ring,
    outward: tail.second === KNOB_CHART_BARS.outward,
    dropped: Math.max(0, all.length - KNOB_CHART_MAX_BARS)
  };
}
function parseKnobLineChart(fields) {
  const first = KNOB_CHART_FIELDS.values + 1;
  const end = valuesEnd(fields, first);
  const points = [];
  let dropped = 0;
  for (const field of fields.slice(first, end)) {
    const match = /^\s*(-?\d+):(-?\d+)/.exec(field);
    if (!match) {
      continue;
    }
    if (points.length < KNOB_CHART_MAX_POINTS) {
      points.push({ x: Number(match[1]), y: Number(match[2]) });
    } else {
      dropped++;
    }
  }
  const marks = (fields[KNOB_CHART_FIELDS.values] ?? "").split(KNOB_CHART_TICK_SEPARATOR).filter((mark) => /^\s*[-+]?\d+/.test(mark));
  const tail = parseKnobChartTail(fields.slice(end + 1));
  const time = /^\d+$/.test(tail.second) ? Number(tail.second) : Number.NaN;
  return {
    kind: "line",
    color: chartColor(fields[KNOB_CHART_FIELDS.color]),
    unit: cutKnobChartText(fields[KNOB_CHART_FIELDS.text] ?? "", KNOB_CHART_UNIT_CHARS),
    ticks: chartTicks(fields[KNOB_CHART_FIELDS.ticks]),
    marks: marks.slice(0, KNOB_CHART_MAX_TICKS).map(parseKnobChartLabel),
    points,
    ring: tail.ring,
    time: time < KNOB_WEEK_MINUTES ? time : void 0,
    dropped
  };
}
function parseKnobPieChart(fields) {
  const slices = [];
  let dropped = 0;
  for (let at = KNOB_CHART_FIELDS.values; at + KNOB_PIE_SLICE_FIELDS <= fields.length; at += KNOB_PIE_SLICE_FIELDS) {
    const [name = "", value = "", text = "", color = ""] = fields.slice(at, at + KNOB_PIE_SLICE_FIELDS);
    if (name === "" && value === "" && text === "" && color === "") {
      break;
    }
    if (slices.length >= KNOB_PIE_MAX_SLICES) {
      dropped++;
      continue;
    }
    slices.push({
      name: cutKnobChartText(name, KNOB_PIE_NAME_CHARS),
      value: Math.max(0, leadingInteger(value)),
      text: cutKnobChartText(text, KNOB_PIE_TEXT_CHARS),
      color: chartColor(color) ?? 65535
    });
  }
  const mode = fields[KNOB_CHART_FIELDS.text];
  return {
    kind: "pie",
    mode: mode === "0" ? 0 : mode === "1" ? 1 : mode === "2" ? 2 : 3,
    sum: cutKnobChartText(fields[KNOB_PIE_SUM_FIELD] ?? "", KNOB_PIE_TEXT_CHARS),
    slices,
    dropped
  };
}
function parseKnobChart(card, fields) {
  switch (card) {
    case "cardChart":
      return parseKnobBarChart(fields);
    case "cardLChart":
      return parseKnobLineChart(fields);
    case "cardPChart":
      return parseKnobPieChart(fields);
    default:
      return void 0;
  }
}
function isKnobChartEmpty(chart) {
  switch (chart.kind) {
    case "bar":
      return chart.bars.length === 0;
    case "line":
      return chart.points.length < 2;
    default:
      return !chart.slices.some((slice) => slice.value > 0);
  }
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
const KNOB_NAVIGATION_FIELDS = { left: 2, right: 8 };
const KNOB_NAVIGATION_SEPARATOR = ":";
function knobNavigationPair(first, second) {
  return `${first}${KNOB_NAVIGATION_SEPARATOR}${second}`;
}
function parseKnobNavigationPair(field) {
  const index = field.indexOf(KNOB_NAVIGATION_SEPARATOR);
  return index < 0 ? { first: field } : { first: field.slice(0, index), second: field.slice(index + 1) };
}
const KNOB_PAGE_LIST = "pageList";
const KNOB_PAGE_LIST_MAX_ENTRIES = 96;
const KNOB_PAGE_LIST_HEADLINE_BYTES = 39;
const KNOB_PAGE_LIST_ENTRY_FIELDS = 5;
const KNOB_PAGE_LIST_FIRST_FIELD = 6;
const KNOB_PAGE_LIST_FIELDS = { generation: 1, position: 2, current: 3, level: 4, ring: 5 };
const KNOB_PAGE_LIST_SEPARATOR = "?";
const KNOB_PAGE_LIST_PAIR_SEPARATOR = KNOB_NAVIGATION_SEPARATOR;
const KNOB_PAGE_LIST_NO_ENTRY = "-";
const KNOB_PAGE_LIST_SCREENSAVER = "screensaver";
const KNOB_PAGE_LIST_ELLIPSE = `${KNOB_PAGE_LIST_SEPARATOR}${KNOB_LIST_KIND.ellipse}`;
const KNOB_PAGE_LIST_MAX_GENERATION = 65535;
const KNOB_PAGE_FLAGS = {
  /** the page is locked (`hidden` while the panel hides pages): asking for it shows "page locked" */
  locked: 1,
  /** the page pages through its own items first: on it the knob sends the relative event of its head */
  pagesItself: 2
};
const KNOB_PAGE_TYPE_POSITION_FIELD = 2;
const KNOB_PAGE_GO_METHOD = "pageGo";
const KNOB_PAGE_LIST_METHOD = "pageList";
const KNOB_PAGE_GO_DELAY_MS = 200;
const KNOB_PAGE_GO_TIMEOUT_MS = 3e3;
const knobUtf8 = new TextEncoder();
function knobByteLength(text) {
  return knobUtf8.encode(text).length;
}
function cutKnobPageHeadline(text) {
  let result = "";
  let bytes = 0;
  for (const char of (text ?? "").replaceAll("~", "-")) {
    bytes += knobByteLength(char);
    if (bytes > KNOB_PAGE_LIST_HEADLINE_BYTES) {
      break;
    }
    result += char;
  }
  return result;
}
function knobPageEntryType(card, ellipse = false) {
  return ellipse && isKnobListCard(card) ? `${card}${KNOB_PAGE_LIST_ELLIPSE}` : card;
}
function parseKnobPageEntryType(type) {
  return type.endsWith(KNOB_PAGE_LIST_ELLIPSE) ? { card: type.slice(0, -KNOB_PAGE_LIST_ELLIPSE.length), ellipse: true } : { card: type, ellipse: false };
}
function knobPageSideField(side) {
  if (!side || side.first.entry === void 0 && side.second?.entry === void 0) {
    return "";
  }
  const target = (t) => t.entry === void 0 ? KNOB_PAGE_LIST_NO_ENTRY : String(t.entry);
  const clean = (text) => text.replaceAll("~", "");
  const { first, second } = side;
  const parts = second ? [
    knobNavigationPair(target(first), target(second)),
    knobNavigationPair(clean(first.icon), clean(second.icon)),
    knobNavigationPair(clean(first.color), clean(second.color))
  ] : [target(first), clean(first.icon), clean(first.color)];
  return parts.join(KNOB_PAGE_LIST_SEPARATOR);
}
function parseKnobPageSide(field) {
  if (!field) {
    return void 0;
  }
  const start = field.indexOf(KNOB_PAGE_LIST_SEPARATOR);
  const end = field.lastIndexOf(KNOB_PAGE_LIST_SEPARATOR);
  if (start < 0 || end === start) {
    return void 0;
  }
  const targets = field.slice(0, start).split(KNOB_PAGE_LIST_PAIR_SEPARATOR);
  const icons = parseKnobNavigationPair(field.slice(start + 1, end));
  const colors = parseKnobNavigationPair(field.slice(end + 1));
  const entry = (text) => {
    if (text === KNOB_PAGE_LIST_NO_ENTRY) {
      return void 0;
    }
    if (!/^\d{1,5}$/.test(text)) {
      return null;
    }
    const n = Number(text);
    return n < KNOB_PAGE_LIST_MAX_ENTRIES ? n : void 0;
  };
  const first = entry(targets[0]);
  if (first === null || targets.length > 2) {
    return void 0;
  }
  const side = { first: { entry: first, icon: icons.first, color: colors.first } };
  if (targets.length === 2) {
    const second = entry(targets[1]);
    if (second === null) {
      return void 0;
    }
    side.second = { entry: second, icon: icons.second ?? icons.first, color: colors.second ?? colors.first };
  }
  return side;
}
function knobPageEntryFields(entry) {
  return [
    cutKnobPageHeadline(entry.headline),
    entry.type.replaceAll("~", ""),
    knobPageSideField(entry.left),
    knobPageSideField(entry.right),
    entry.flags ? String(entry.flags) : ""
  ];
}
function knobPageListPayloads(list, maxBytes = KNOB_MAX_PAYLOAD_BYTES) {
  const total = list.entries.length;
  const head = (first) => [
    KNOB_PAGE_LIST,
    list.generation,
    knobListPosition(first, total),
    list.position,
    list.level,
    list.ring ? "1" : "0"
  ].join("~");
  const payloads = [];
  let current = head(0);
  let bytes = knobByteLength(current);
  let count = 0;
  list.entries.forEach((entry, index) => {
    const text = `~${knobPageEntryFields(entry).join("~")}`;
    const size = knobByteLength(text);
    if (count > 0 && bytes + size > maxBytes) {
      payloads.push(current);
      current = head(index);
      bytes = knobByteLength(current);
      count = 0;
    }
    current += text;
    bytes += size;
    count++;
  });
  payloads.push(current);
  return payloads;
}
function parseKnobPageListPart(fields) {
  const number = (field) => field !== void 0 && /^\d{1,5}$/.test(field) ? Number(field) : void 0;
  const generation = number(fields[KNOB_PAGE_LIST_FIELDS.generation - 1]);
  const place = parseKnobListPosition(fields[KNOB_PAGE_LIST_FIELDS.position - 1]);
  const position = number(fields[KNOB_PAGE_LIST_FIELDS.current - 1]);
  const level = number(fields[KNOB_PAGE_LIST_FIELDS.level - 1]);
  if (generation === void 0 || generation < 1 || generation > KNOB_PAGE_LIST_MAX_GENERATION || !place || position === void 0 || level === void 0 || place.first >= place.total && (place.total > 0 || place.first > 0)) {
    return void 0;
  }
  const part = {
    generation,
    position,
    level,
    ring: fields[KNOB_PAGE_LIST_FIELDS.ring - 1] === "1",
    first: place.first,
    total: place.total,
    entries: [],
    dropped: 0
  };
  const start = KNOB_PAGE_LIST_FIRST_FIELD - 1;
  const count = Math.floor((fields.length - start) / KNOB_PAGE_LIST_ENTRY_FIELDS);
  for (let k = 0; k < count; k++) {
    const at = start + k * KNOB_PAGE_LIST_ENTRY_FIELDS;
    if (place.first + k >= KNOB_PAGE_LIST_MAX_ENTRIES) {
      part.dropped++;
      continue;
    }
    const flags = number(fields[at + 4]) ?? 0;
    const entry = { headline: fields[at], type: fields[at + 1], flags };
    const left = parseKnobPageSide(fields[at + 2]);
    const right = parseKnobPageSide(fields[at + 3]);
    if (left) {
      entry.left = left;
    }
    if (right) {
      entry.right = right;
    }
    part.entries.push(entry);
  }
  return part;
}
function knobPageTypePosition(generation, position) {
  return `${generation}${KNOB_PAGE_LIST_SEPARATOR}${position}`;
}
function parseKnobPageTypePosition(field) {
  const match = /^(\d{1,5})\?(\d{1,5})$/.exec(field ?? "");
  return match && Number(match[1]) > 0 ? { generation: Number(match[1]), position: Number(match[2]) } : void 0;
}
function parseKnobPageGo(generation, position) {
  if (!/^\d{1,5}$/.test(generation ?? "") || !/^\d{1,5}$/.test(position ?? "")) {
    return void 0;
  }
  return { generation: Number(generation), position: Number(position) };
}
function knobPageGoEvent(generation, position) {
  return `event,${KNOB_PAGE_GO_METHOD},${generation},${position}`;
}
function knobPageListEvent(generation) {
  return `event,${KNOB_PAGE_LIST_METHOD},${generation}`;
}
function knobPageTarget(side, second) {
  return side ? second ? side.second ?? side.first : side.first : void 0;
}
const KNOB_POPUPS = [
  "popupLight",
  "popupShutter",
  "popupShutter2",
  "popupTimer",
  "popupFan",
  "popupSlider",
  "popupNotify",
  "popupNotify3",
  "popupNotify4",
  "popupInSel"
];
const KNOB_SCREENSAVER_SLOTS = { favorit: 1, bottom: 5, indicator: 7, mainIcon: 1 };
const KNOB_WEATHER_FIELD_COUNT = 86;
const KNOB_WEATHER_FIELD_COUNT_ANALOG = 96;
const KNOB_WEATHER_FIELDS = {
  favorit: 1,
  bottom: 7,
  indicator: 37,
  /** long press mask: bit N-1 = indicator N, bits from 256 on have no meaning for the knob */
  longPressMask: 79,
  /** id of the picture in the middle, empty = none */
  image: 80,
  /** the item on top of the ring, never with an id; six empty fields = not configured, a clock stands there */
  mainIcon: 81,
  /** always empty, kept for a mask of the items that can be tapped */
  reserved: 87,
  /** {@link KnobZenithKind} of the value of the main icon, empty = no value for the rim */
  zenithKind: 88,
  /** the value as a number with a decimal point, a switch: 1 = on, 0 = off */
  zenithValue: 89,
  /** `number` only */
  zenithMin: 90,
  /** `number` only */
  zenithMax: 91,
  /** amount of one step, a switch: 1; 0 = the knob shows the value and does not set it */
  zenithStep: 92,
  /** `number` only: appended to the value as it is, a space in front of it belongs to the field */
  zenithUnit: 93,
  /** `boolean` only: `<true>:<false>`, RGB565 - always both, whatever the state is */
  zenithColors: 94,
  /** `boolean` only: `<true>?<false>`, empty = the texts on and off of `knobCfg` */
  zenithTexts: 95,
  /** text of the date window of the analog clock, e.g. `Fr 1` */
  dateWindow: 96
};
const KNOB_ZENITH_ROTATES = ["state", "set"];
const KNOB_ZENITH_ROTATE_DEFAULT = "state";
function knobZenithRotate(value) {
  return value === "set" || value === "state" ? value : KNOB_ZENITH_ROTATE_DEFAULT;
}
const KNOB_ZENITH_RANGE_DEFAULT = { min: 0, max: 100 };
function knobNumberField(value) {
  if (!Number.isFinite(value)) {
    return "";
  }
  const text = value.toFixed(6).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
}
function knobZenithStep(min, max, step) {
  if (typeof step === "number" && Number.isFinite(step) && step > 0) {
    return Number(knobNumberField(step));
  }
  return Number(knobNumberField((max - min) / 100));
}
function knobZenithFields(zenith, dateWindow = "") {
  const clean = (text) => text.replaceAll("~", "-");
  const fields = ["", "", "", "", "", "", "", "", "", clean(dateWindow)];
  const at = (field) => field - KNOB_WEATHER_FIELDS.reserved;
  if (zenith?.kind === "number") {
    fields[at(KNOB_WEATHER_FIELDS.zenithKind)] = zenith.kind;
    fields[at(KNOB_WEATHER_FIELDS.zenithValue)] = knobNumberField(zenith.value);
    fields[at(KNOB_WEATHER_FIELDS.zenithMin)] = knobNumberField(zenith.min);
    fields[at(KNOB_WEATHER_FIELDS.zenithMax)] = knobNumberField(zenith.max);
    fields[at(KNOB_WEATHER_FIELDS.zenithStep)] = knobNumberField(Math.max(0, zenith.step));
    fields[at(KNOB_WEATHER_FIELDS.zenithUnit)] = clean(zenith.unit);
  } else if (zenith?.kind === "boolean") {
    fields[at(KNOB_WEATHER_FIELDS.zenithKind)] = zenith.kind;
    fields[at(KNOB_WEATHER_FIELDS.zenithValue)] = zenith.value ? "1" : "0";
    fields[at(KNOB_WEATHER_FIELDS.zenithStep)] = zenith.step ? "1" : "0";
    if (zenith.colors) {
      fields[at(KNOB_WEATHER_FIELDS.zenithColors)] = knobTwoColors(zenith.colors.on, zenith.colors.off);
    }
    if (zenith.texts) {
      const text = (value) => clean(value).replaceAll(KNOB_TEXT_SEPARATOR, " ");
      fields[at(KNOB_WEATHER_FIELDS.zenithTexts)] = `${text(zenith.texts.on)}${KNOB_TEXT_SEPARATOR}${text(zenith.texts.off)}`;
    }
  }
  return fields;
}
function parseKnobWeatherExtension(fields) {
  const field = (n) => fields[n] ?? "";
  const number = (n) => /^-?\d+(\.\d+)?$/.test(field(n)) ? Number(field(n)) : NaN;
  const dateWindow = field(KNOB_WEATHER_FIELDS.dateWindow);
  const kind = field(KNOB_WEATHER_FIELDS.zenithKind);
  const value = number(KNOB_WEATHER_FIELDS.zenithValue);
  const step = number(KNOB_WEATHER_FIELDS.zenithStep);
  if (Number.isNaN(value) || Number.isNaN(step) || step < 0) {
    return { dateWindow };
  }
  if (kind === "number") {
    const min = number(KNOB_WEATHER_FIELDS.zenithMin);
    const max = number(KNOB_WEATHER_FIELDS.zenithMax);
    if (Number.isNaN(min) || Number.isNaN(max) || max <= min) {
      return { dateWindow };
    }
    return {
      dateWindow,
      zenith: { kind, value, min, max, step, unit: field(KNOB_WEATHER_FIELDS.zenithUnit) }
    };
  }
  if (kind === "boolean") {
    const zenith = { kind, value: value !== 0, step: step > 0 ? 1 : 0 };
    const colors = parseKnobColors(field(KNOB_WEATHER_FIELDS.zenithColors));
    if (colors?.top !== void 0) {
      zenith.colors = { on: colors.bottom, off: colors.top };
    }
    const texts = field(KNOB_WEATHER_FIELDS.zenithTexts);
    const separator = texts.indexOf(KNOB_TEXT_SEPARATOR);
    if (separator >= 0) {
      zenith.texts = { on: texts.slice(0, separator), off: texts.slice(separator + 1) };
    }
    return { dateWindow, zenith };
  }
  return { dateWindow };
}
function knobZenithTarget(zenith, value) {
  if (!zenith || !(zenith.step > 0) || !Number.isFinite(value)) {
    return void 0;
  }
  if (zenith.kind === "boolean") {
    return value === 1 ? true : value === 0 ? false : void 0;
  }
  const steps = Math.round((Math.min(zenith.max, Math.max(zenith.min, value)) - zenith.min) / zenith.step);
  return Number(knobNumberField(Math.min(zenith.max, Math.max(zenith.min, zenith.min + steps * zenith.step))));
}
function knobDateWindow(date, language) {
  let weekday;
  try {
    weekday = new Intl.DateTimeFormat(/^zh/i.test(language) ? "en" : language || "en", { weekday: "short" }).format(
      date
    );
  } catch {
    weekday = new Intl.DateTimeFormat("en", { weekday: "short" }).format(date);
  }
  const letters = Array.from(weekday.replace(/[^\p{L}]/gu, "")).slice(0, 2);
  const short = letters.length ? letters[0].toUpperCase() + letters.slice(1).join("") : "";
  return `${short} ${date.getDate()}`.trim();
}
const KNOB_ROTATE_METHOD = "rotate";
const KNOB_ROTATE_INTERVAL_MS = 250;
const KNOB_ZENITH_HOLD_MS = 2500;
function parseKnobRotate(steps, value) {
  if (steps === void 0 || !/^-?\d{1,5}$/.test(steps) || Number(steps) === 0) {
    return void 0;
  }
  const rotate = { steps: Number(steps) };
  if (value !== void 0 && /^-?\d{1,9}(\.\d{1,6})?$/.test(value)) {
    rotate.value = Number(value);
  }
  return rotate;
}
function knobRotateEvent(steps, value) {
  const field = value === void 0 ? "" : `,${typeof value === "boolean" ? value ? "1" : "0" : knobNumberField(value)}`;
  return `event,${KNOB_ROTATE_METHOD},${Math.trunc(steps)}${field}`;
}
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
const KNOB_IMAGE_LARGE = {
  ...KNOB_IMAGE,
  width: 197,
  height: 197,
  /** size of every file: 16 + 197 * 197 * 3 */
  fileBytes: 116443
};
const KNOB_IMAGE_COVER = {
  ...KNOB_IMAGE,
  width: 112,
  height: 112,
  /** size of every file: 16 + 112 * 112 * 3 */
  fileBytes: 37648
};
const KNOB_COVER_ID_PREFIX = "c112-";
function knobCoverImageId(hash) {
  return `${KNOB_COVER_ID_PREFIX}${hash}`;
}
function isKnobCoverImageId(value) {
  return typeof value === "string" && /^c112-[0-9a-f]{8}$/.test(value);
}
const KNOB_IMAGE_SIZES = ["small", "large"];
const KNOB_IMAGE_FORMATS = {
  small: KNOB_IMAGE,
  large: KNOB_IMAGE_LARGE
};
const KNOB_IMAGE_ID_SIZE = { small: "", large: "197" };
const KNOB_IMAGE_FOLDERS = { small: "148", large: "197" };
function knobImageSizeOf(kind) {
  return kind === "analog" ? "large" : "small";
}
function knobWeatherImageId(name, hash, size = "small") {
  return `w${KNOB_IMAGE_ID_SIZE[size]}-${name}-${hash}`;
}
function knobOwnImageId(hash, size = "small") {
  return `u${KNOB_IMAGE_ID_SIZE[size]}-${hash}`;
}
function knobImageSizeOfId(id) {
  const match = /^[wu](197)?-/.exec(id);
  return match ? match[1] ? "large" : "small" : void 0;
}
function knobImageFormatOfId(id) {
  if (isKnobCoverImageId(id)) {
    return KNOB_IMAGE_COVER;
  }
  const size = knobImageSizeOfId(id);
  return size ? KNOB_IMAGE_FORMATS[size] : void 0;
}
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
function isKnobOwnImageId(value) {
  return typeof value === "string" && /^u-[0-9a-f]{8}$/.test(value);
}
function isKnobImageSourceKind(value) {
  return value === "url" || value === "state";
}
function knobImageUrlWithoutLogin(url) {
  return url.replace(/^(\s*https?:\/\/)[^/?#]*@/i, "$1");
}
function isKnobImageSetting(value) {
  return value === "none" || isKnobImageSourceKind(value) || isKnobOwnImageId(value);
}
function isKnobLargeImageId(value) {
  return typeof value === "string" && /^u197-[0-9a-f]{8}$/.test(value);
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
const KNOB_WEATHER_PHOTO_EXTENSION = ".jpg";
const KNOB_WEATHER_PHOTOS = [
  "sonnig",
  "klare-nacht-sichel",
  "klare-nacht-vollmond",
  "teilweise-bewoelkt",
  "wolkig-nacht-sichel",
  "wolkig-nacht-vollmond",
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
  "sturm",
  "sonnenuntergang"
];
const WEATHER_PHOTO_OF = {
  "klare-nacht": ["klare-nacht-sichel", "klare-nacht-vollmond"],
  "teilweise-bewoelkt-nacht": ["wolkig-nacht-sichel", "wolkig-nacht-vollmond"],
  tornado: ["sturm", "sturm"]
};
function isKnobWeatherPhoto(value) {
  return KNOB_WEATHER_PHOTOS.some((name) => name === value);
}
function knobWeatherPhoto(image, fullMoon = false) {
  const other = WEATHER_PHOTO_OF[image];
  if (other) {
    return other[fullMoon ? 1 : 0];
  }
  return isKnobWeatherPhoto(image) ? image : "sonnig";
}
const MOON_MONTH_DAYS = 29.530588853;
const MOON_NEW_MS = Date.UTC(2e3, 0, 6, 18, 14);
const KNOB_FULL_MOON_MIN = 0.5;
function knobMoonLit(date) {
  const months = (date.getTime() - MOON_NEW_MS) / (MOON_MONTH_DAYS * 864e5);
  return (1 - Math.cos(2 * Math.PI * (months - Math.floor(months)))) / 2;
}
function knobFullMoon(date) {
  return knobMoonLit(date) >= KNOB_FULL_MOON_MIN;
}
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
const KNOB_MEDIA_FIELDS = {
  /** id of the card, always `media` */
  id: 14,
  /** title, '' = none */
  title: 15,
  titleColor: 16,
  /** the artist alone, without one the station */
  artist: 17,
  artistColor: 18,
  /** 0 to 100, '' = the player has no volume */
  volume: 19,
  /** icon of the middle option: pause or play */
  playIcon: 20,
  /** color of the on/off button, {@link KNOB_MEDIA_NO_POWER} = there is none */
  power: 21,
  /** icon of shuffle, '' = there is none, {@link KNOB_MEDIA_ICONS}.shuffleOff = off, any other = on */
  shuffle: 22,
  /** six fields, ignored by the knob and sent empty */
  logo: 23,
  /** first field of the five places of the toolbar, {@link KNOB_ITEM_FIELDS} each */
  items: 29,
  /** id of the cover ({@link knobCoverImageId}), '' = none */
  cover: 59,
  /** 1 = playing, 0 = paused or stopped */
  state: 60,
  /** length in whole seconds, '' = unknown (radio, stream) */
  duration: 61,
  /** position in whole seconds at the moment of sending, '' like the duration */
  position: 62
};
const KNOB_MEDIA_FIELD_COUNT = 62;
const KNOB_MEDIA_FIELD_COUNT_OLD = 58;
const KNOB_MEDIA_ITEMS = 5;
const KNOB_MEDIA_NO_POWER = "disable";
const KNOB_MEDIA_ID = "media";
const KNOB_MEDIA_TITLE_MAX_CHARS = 120;
const KNOB_MEDIA_ARTIST_MAX_CHARS = 80;
const KNOB_MEDIA_ARTIST_MIN_CHARS = 20;
const KNOB_MEDIA_POSITION_JUMP_S = 2;
const KNOB_MEDIA_HOLD_MS = 2500;
const KNOB_MEDIA_VOLUME_SHOW_MS = 4e3;
const KNOB_MEDIA_COVER_WAIT_MS = 500;
const KNOB_MEDIA_ICONS = {
  pause: "\uE3E3",
  play: "\uE409",
  next: "\uE4AC",
  previous: "\uE4AD",
  volume: "\uE57D",
  power: "\uE424",
  shuffleOff: "\uE49D",
  music: "\uE759",
  musicOff: "\uE75A"
};
const KNOB_MEDIA_ICON_NAMES = {
  pause: "pause",
  play: "play",
  next: "skip-next",
  previous: "skip-previous",
  volume: "volume-high",
  power: "power",
  shuffleOff: "shuffle-disabled",
  music: "music",
  musicOff: "music-off"
};
const KNOB_MEDIA_ACTIONS = {
  pause: "media-pause",
  next: "media-next",
  previous: "media-back",
  shuffle: "media-shuffle",
  off: "media-OnOff",
  /** with the volume 0 to 100 as a whole number behind it */
  volume: "volumeSlider"
};
function knobMediaItemAction(type) {
  switch (type) {
    case "button":
    case "switch":
    case "text":
    case "light":
    case "light2":
    case "fan":
      return "button";
    case "number":
      return "popupSlider";
    case "timer":
      return "popupTimer";
    case "shutter":
      return "popupShutter";
    case "shutter2":
      return "popupShutter2";
    case "input_sel":
      return "popupInSel";
  }
  return void 0;
}
function knobMediaExtension(media) {
  const time = knobMediaTimes(media.duration, media.position);
  return [
    media.cover !== void 0 && isKnobCoverImageId(media.cover) ? media.cover : "",
    media.playing ? "1" : "0",
    time ? String(time.duration) : "",
    time ? String(time.position) : ""
  ];
}
function knobMediaTimes(duration, position) {
  if (typeof duration !== "number" || typeof position !== "number") {
    return void 0;
  }
  const d = Math.floor(duration);
  const p = Math.floor(position);
  if (!Number.isFinite(d) || !Number.isFinite(p) || d <= 0 || p < 0 || p > d) {
    return void 0;
  }
  return { duration: d, position: p };
}
function parseKnobMedia(fields) {
  const field = (n) => fields[n] ?? "";
  const whole = (n) => /^\d{1,7}$/.test(field(n)) ? Number(field(n)) : void 0;
  const volume = whole(KNOB_MEDIA_FIELDS.volume);
  const items = [];
  for (let slot = 0; slot < KNOB_MEDIA_ITEMS; slot++) {
    const first = KNOB_MEDIA_FIELDS.items + slot * KNOB_ITEM_FIELDS;
    const action = knobMediaItemAction(field(first));
    if (action) {
      items.push({
        slot,
        type: field(first),
        id: field(first + 1),
        icon: field(first + 2),
        color: field(first + 3),
        name: field(first + 4),
        value: field(first + 5),
        action
      });
    }
  }
  const shuffleIcon = field(KNOB_MEDIA_FIELDS.shuffle);
  const cover = field(KNOB_MEDIA_FIELDS.cover);
  const time = knobMediaTimes(whole(KNOB_MEDIA_FIELDS.duration), whole(KNOB_MEDIA_FIELDS.position));
  const media = {
    id: field(KNOB_MEDIA_FIELDS.id),
    title: field(KNOB_MEDIA_FIELDS.title),
    titleColor: field(KNOB_MEDIA_FIELDS.titleColor),
    artist: field(KNOB_MEDIA_FIELDS.artist),
    artistColor: field(KNOB_MEDIA_FIELDS.artistColor),
    playIcon: field(KNOB_MEDIA_FIELDS.playIcon),
    power: field(KNOB_MEDIA_FIELDS.power) !== KNOB_MEDIA_NO_POWER,
    shuffleIcon,
    shuffle: shuffleIcon !== "" && shuffleIcon !== KNOB_MEDIA_ICONS.shuffleOff,
    items,
    cover: isKnobCoverImageId(cover) ? cover : "",
    playing: fields.length > KNOB_MEDIA_FIELDS.state ? field(KNOB_MEDIA_FIELDS.state) === "1" : field(KNOB_MEDIA_FIELDS.playIcon) === KNOB_MEDIA_ICONS.pause
  };
  if (volume !== void 0 && volume <= 100) {
    media.volume = volume;
  }
  if (time) {
    media.duration = time.duration;
    media.position = time.position;
  }
  return media;
}
function knobMediaOptions(media, mode) {
  const options = [{ kind: "pause" }, { kind: "next" }];
  if (mode === "direct" && media.volume !== void 0) {
    options.push({ kind: "volume" });
  }
  for (const item of media.items) {
    options.push({ kind: "item", item });
  }
  if (media.power) {
    options.push({ kind: "off" });
  }
  if (media.shuffleIcon !== "") {
    options.push({ kind: "shuffle" });
  }
  options.push({ kind: "previous" });
  return options;
}
function knobMediaRing(media, mode) {
  const [rest, ...right] = knobMediaOptions(media, mode);
  return [rest, ...right.reverse()];
}
function knobMediaOptionKey(option) {
  return option.kind === "item" ? `item${option.item.slot}` : option.kind;
}
function knobMediaPositionAt(position, duration, playing, elapsedMs) {
  return playing ? Math.min(duration, position + Math.max(0, elapsedMs) / 1e3) : Math.min(duration, position);
}
function knobMediaTime(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor(total % 3600 / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
function cutKnobMediaText(text, maxChars) {
  const chars = Array.from(text);
  return chars.length <= maxChars ? text : chars.slice(0, Math.max(0, maxChars)).join("").trimEnd();
}
const KNOB_COVER_ICONS = [
  { icon: "window-shutter", glyph: "\uF11B", kind: "shutter" },
  { icon: "window-shutter-25", glyph: "\uFD42", kind: "shutter" },
  { icon: "window-shutter-50", glyph: "\uFD43", kind: "shutter" },
  { icon: "window-shutter-75", glyph: "\uFD44", kind: "shutter" },
  { icon: "window-shutter-open", glyph: "\uF11D", kind: "shutter" },
  { icon: "window-shutter-alert", glyph: "\uF11C", kind: "shutter" },
  { icon: "window-shutter-auto", glyph: "\uFBA2", kind: "shutter" },
  { icon: "window-shutter-cog", glyph: "\uFA89", kind: "shutter" },
  { icon: "window-shutter-settings", glyph: "\uFA8A", kind: "shutter" },
  { icon: "roller-shade", glyph: "\uFA6A", kind: "shutter" },
  { icon: "roller-shade-closed", glyph: "\uFA6B", kind: "shutter" },
  { icon: "awning", glyph: "\uFB86", kind: "awning" },
  { icon: "awning-outline", glyph: "\uFB87", kind: "awning" },
  { icon: "umbrella", glyph: "\uE549", kind: "awning" },
  { icon: "umbrella-outline", glyph: "\uE54A", kind: "awning" },
  { icon: "umbrella-closed", glyph: "\uE9AF", kind: "awning" },
  { icon: "umbrella-closed-outline", glyph: "\uF3E1", kind: "awning" },
  { icon: "umbrella-closed-variant", glyph: "\uF3E0", kind: "awning" },
  { icon: "umbrella-beach", glyph: "\uF889", kind: "awning" },
  { icon: "umbrella-beach-outline", glyph: "\uF88A", kind: "awning" },
  { icon: "shield-sun", glyph: "\uF05C", kind: "awning" },
  { icon: "shield-sun-outline", glyph: "\uF05D", kind: "awning" },
  { icon: "garage", glyph: "\uE6D8", kind: "gate" },
  { icon: "garage-open", glyph: "\uE6D9", kind: "gate" },
  { icon: "garage-alert", glyph: "\uE871", kind: "gate" },
  { icon: "garage-lock", glyph: "\uF7FA", kind: "gate" },
  { icon: "garage-variant", glyph: "\uF2D2", kind: "gate" },
  { icon: "garage-open-variant", glyph: "\uF2D3", kind: "gate" },
  { icon: "garage-alert-variant", glyph: "\uF2D4", kind: "gate" },
  { icon: "garage-variant-lock", glyph: "\uF7FB", kind: "gate" },
  { icon: "gate", glyph: "\uE298", kind: "gate" },
  { icon: "gate-open", glyph: "\uF169", kind: "gate" },
  { icon: "gate-alert", glyph: "\uF7F7", kind: "gate" },
  { icon: "gate-arrow-left", glyph: "\uF7F6", kind: "gate" },
  { icon: "gate-arrow-right", glyph: "\uF168", kind: "gate" },
  { icon: "boom-gate", glyph: "\uEE85", kind: "gate" },
  { icon: "boom-gate-outline", glyph: "\uEE8A", kind: "gate" },
  { icon: "boom-gate-up", glyph: "\uF7F8", kind: "gate" },
  { icon: "boom-gate-up-outline", glyph: "\uF7F9", kind: "gate" },
  { icon: "boom-gate-alert", glyph: "\uEE86", kind: "gate" },
  { icon: "boom-gate-alert-outline", glyph: "\uEE87", kind: "gate" },
  { icon: "boom-gate-arrow-up", glyph: "\uEE8B", kind: "gate" },
  { icon: "boom-gate-arrow-up-outline", glyph: "\uEE8C", kind: "gate" },
  { icon: "boom-gate-arrow-down", glyph: "\uEE88", kind: "gate" },
  { icon: "boom-gate-arrow-down-outline", glyph: "\uEE89", kind: "gate" },
  { icon: "blinds", glyph: "\uE0AB", kind: "blinds" },
  { icon: "blinds-open", glyph: "\uF010", kind: "blinds" },
  { icon: "blinds-horizontal", glyph: "\uFA2A", kind: "blinds" },
  { icon: "blinds-horizontal-closed", glyph: "\uFA2B", kind: "blinds" },
  { icon: "blinds-vertical", glyph: "\uFA2C", kind: "blinds" },
  { icon: "blinds-vertical-closed", glyph: "\uFA2D", kind: "blinds" },
  { icon: "curtains", glyph: "\uF845", kind: "curtain" },
  { icon: "curtains-closed", glyph: "\uF846", kind: "curtain" },
  { icon: "window-closed", glyph: "\uE5AD", kind: "window" },
  { icon: "window-closed-variant", glyph: "\uF1DA", kind: "window" },
  { icon: "window-open", glyph: "\uE5B0", kind: "window" },
  { icon: "window-open-variant", glyph: "\uF1DB", kind: "window" },
  { icon: "window-open-hinged-variant", glyph: "\uFD41", kind: "window" },
  { icon: "window-tilt-variant", glyph: "\uFD40", kind: "window" },
  { icon: "door", glyph: "\uE819", kind: "window" },
  { icon: "door-open", glyph: "\uE81B", kind: "window" },
  { icon: "door-closed", glyph: "\uE81A", kind: "window" },
  { icon: "door-closed-lock", glyph: "\uF0AE", kind: "window" },
  { icon: "door-closed-cancel", glyph: "\uFC92", kind: "window" },
  { icon: "door-sliding", glyph: "\uF81D", kind: "window" },
  { icon: "door-sliding-open", glyph: "\uF81F", kind: "window" },
  { icon: "door-sliding-lock", glyph: "\uF81E", kind: "window" }
];
const KNOB_COVER_NOT_ICONS = [
  "car-door",
  "car-door-lock",
  "car-door-lock-open",
  "dock-window",
  "gate-and",
  "gate-buffer",
  "gate-nand",
  "gate-nor",
  "gate-not",
  "gate-or",
  "gate-xnor",
  "gate-xor",
  "train-car-passenger-door",
  "train-car-passenger-door-open",
  "window-close",
  "window-maximize",
  "window-minimize",
  "window-restore"
];
const coverKindByGlyph = new Map(
  KNOB_COVER_ICONS.map(({ glyph, kind }) => [glyph, kind])
);
function knobCoverKind(glyph) {
  return coverKindByGlyph.get(glyph) ?? "shutter";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KNOB_ACCELERATION_DEFAULT,
  KNOB_ACCELERATION_MAX,
  KNOB_ALARM_CODE,
  KNOB_ALARM_FIELDS,
  KNOB_ALARM_FIELD_COUNT,
  KNOB_ALARM_INPUTS,
  KNOB_ALARM_INPUT_DEFAULT,
  KNOB_ALARM_MAX_DIGITS,
  KNOB_CFG,
  KNOB_CFG_ALARM_INPUT,
  KNOB_CFG_FIELDS,
  KNOB_CFG_FIELD_COUNT,
  KNOB_CFG_MODE,
  KNOB_CFG_SAVER_KIND,
  KNOB_CHART_BARS,
  KNOB_CHART_CARDS,
  KNOB_CHART_CENTER_CHARS,
  KNOB_CHART_CENTER_CHARS_SHORT,
  KNOB_CHART_FIELDS,
  KNOB_CHART_HOME_SECONDS,
  KNOB_CHART_LABEL_SEPARATOR,
  KNOB_CHART_MAX_BARS,
  KNOB_CHART_MAX_POINTS,
  KNOB_CHART_MAX_TICKS,
  KNOB_CHART_RIM_CHARS,
  KNOB_CHART_RIM_CHARS_SHORT,
  KNOB_CHART_RING,
  KNOB_CHART_STEPS,
  KNOB_CHART_STEP_DEGREES,
  KNOB_CHART_STRAIGHT_POINTS,
  KNOB_CHART_TICK_SEPARATOR,
  KNOB_CHART_UNIT_CHARS,
  KNOB_COLOR_SEPARATOR,
  KNOB_COVER_ICONS,
  KNOB_COVER_ID_PREFIX,
  KNOB_COVER_NOT_ICONS,
  KNOB_DAY_MINUTES,
  KNOB_DAY_TEXTS,
  KNOB_FULL_MOON_MIN,
  KNOB_IMAGE,
  KNOB_IMAGE_BASE_MAX_LENGTH,
  KNOB_IMAGE_COVER,
  KNOB_IMAGE_EXTENSION,
  KNOB_IMAGE_FOLDERS,
  KNOB_IMAGE_FORMATS,
  KNOB_IMAGE_HEADER,
  KNOB_IMAGE_ID_PATTERN,
  KNOB_IMAGE_ID_SIZE,
  KNOB_IMAGE_LARGE,
  KNOB_IMAGE_SIZES,
  KNOB_IMAGE_TAG,
  KNOB_IMAGE_TAG_PATTERN,
  KNOB_ITEMS_FIRST_FIELD,
  KNOB_ITEM_FIELDS,
  KNOB_LIST_CARDS,
  KNOB_LIST_END_STEPS,
  KNOB_LIST_FIELD_COUNT,
  KNOB_LIST_KIND,
  KNOB_LIST_KIND_FIELD,
  KNOB_LIST_MAX_ENTRIES,
  KNOB_LIST_NAME_CHARS,
  KNOB_LIST_NO_WRAP_ENTRIES,
  KNOB_LIST_POSITION_FIELD,
  KNOB_LIST_POSITION_SEPARATOR,
  KNOB_LIST_STEPS,
  KNOB_LIST_VALUE_CHARS,
  KNOB_MAX_ITEMS,
  KNOB_MAX_PAYLOAD_BYTES,
  KNOB_MEDIA_ACTIONS,
  KNOB_MEDIA_ARTIST_MAX_CHARS,
  KNOB_MEDIA_ARTIST_MIN_CHARS,
  KNOB_MEDIA_COVER_WAIT_MS,
  KNOB_MEDIA_FIELDS,
  KNOB_MEDIA_FIELD_COUNT,
  KNOB_MEDIA_FIELD_COUNT_OLD,
  KNOB_MEDIA_HOLD_MS,
  KNOB_MEDIA_ICONS,
  KNOB_MEDIA_ICON_NAMES,
  KNOB_MEDIA_ID,
  KNOB_MEDIA_ITEMS,
  KNOB_MEDIA_NO_POWER,
  KNOB_MEDIA_POSITION_JUMP_S,
  KNOB_MEDIA_TITLE_MAX_CHARS,
  KNOB_MEDIA_VOLUME_SHOW_MS,
  KNOB_MODEL,
  KNOB_MODES,
  KNOB_NAVIGATION_FIELDS,
  KNOB_NAVIGATION_SEPARATOR,
  KNOB_PAGE_FLAGS,
  KNOB_PAGE_GO_DELAY_MS,
  KNOB_PAGE_GO_METHOD,
  KNOB_PAGE_GO_TIMEOUT_MS,
  KNOB_PAGE_LIST,
  KNOB_PAGE_LIST_ELLIPSE,
  KNOB_PAGE_LIST_ENTRY_FIELDS,
  KNOB_PAGE_LIST_FIELDS,
  KNOB_PAGE_LIST_FIRST_FIELD,
  KNOB_PAGE_LIST_HEADLINE_BYTES,
  KNOB_PAGE_LIST_MAX_ENTRIES,
  KNOB_PAGE_LIST_MAX_GENERATION,
  KNOB_PAGE_LIST_METHOD,
  KNOB_PAGE_LIST_NO_ENTRY,
  KNOB_PAGE_LIST_PAIR_SEPARATOR,
  KNOB_PAGE_LIST_SCREENSAVER,
  KNOB_PAGE_LIST_SEPARATOR,
  KNOB_PAGE_TYPE_POSITION_FIELD,
  KNOB_PANEL_DEFAULTS,
  KNOB_PIE_MAX_SLICES,
  KNOB_PIE_NAME_CHARS,
  KNOB_PIE_NAME_CHARS_SHORT,
  KNOB_PIE_SLICE_FIELDS,
  KNOB_PIE_SUM_FIELD,
  KNOB_PIE_TEXT_CHARS,
  KNOB_PIE_TEXT_CHARS_SHORT,
  KNOB_POPUPS,
  KNOB_PORT_DEFAULT,
  KNOB_ROTATE_INTERVAL_MS,
  KNOB_ROTATE_METHOD,
  KNOB_SAVER_KINDS,
  KNOB_SCREENSAVER_SLOTS,
  KNOB_SECOND_FUNCTION_FIELD,
  KNOB_SELECT_ACTIVE_FIELD,
  KNOB_SELECT_ENTRY_CHARS,
  KNOB_SELECT_FIELDS,
  KNOB_SELECT_FIELD_COUNT,
  KNOB_SELECT_POSITION_FIELD,
  KNOB_SELECT_SEPARATOR,
  KNOB_TEXTS,
  KNOB_TEXT_SEPARATOR,
  KNOB_WEATHER_FIELDS,
  KNOB_WEATHER_FIELD_COUNT,
  KNOB_WEATHER_FIELD_COUNT_ANALOG,
  KNOB_WEATHER_ICONS,
  KNOB_WEATHER_IMAGES,
  KNOB_WEATHER_PHOTOS,
  KNOB_WEATHER_PHOTO_EXTENSION,
  KNOB_WEB_IMAGE_BASE,
  KNOB_WEEK_MINUTES,
  KNOB_ZENITH_HOLD_MS,
  KNOB_ZENITH_RANGE_DEFAULT,
  KNOB_ZENITH_ROTATES,
  KNOB_ZENITH_ROTATE_DEFAULT,
  clampKnobAcceleration,
  cutKnobChartText,
  cutKnobListText,
  cutKnobMediaText,
  cutKnobPageHeadline,
  isKnobChartCard,
  isKnobChartEmpty,
  isKnobCodeTooLong,
  isKnobCoverImageId,
  isKnobImageSetting,
  isKnobImageSourceKind,
  isKnobLargeImageId,
  isKnobListCard,
  isKnobMode,
  isKnobModel,
  isKnobOwnImageId,
  isKnobSaverKind,
  isKnobTasmotaVersion,
  isKnobWeatherPhoto,
  knobAcceleratedSteps,
  knobAlarmTail,
  knobByteLength,
  knobChartBarBlock,
  knobChartLabel,
  knobChartNumber,
  knobChartTail,
  knobChartTime,
  knobCoverImageId,
  knobCoverKind,
  knobDateWindow,
  knobFullMoon,
  knobHasSecondFunction,
  knobImageFormatOfId,
  knobImageSizeOf,
  knobImageSizeOfId,
  knobImageUrlWithoutLogin,
  knobListPlaceholderColor,
  knobListPosition,
  knobMediaExtension,
  knobMediaItemAction,
  knobMediaOptionKey,
  knobMediaOptions,
  knobMediaPositionAt,
  knobMediaRing,
  knobMediaTime,
  knobMediaTimes,
  knobMoonLit,
  knobNavigationPair,
  knobNumberField,
  knobOwnImageId,
  knobPageEntryFields,
  knobPageEntryType,
  knobPageGoEvent,
  knobPageListEvent,
  knobPageListPayloads,
  knobPageSideField,
  knobPageTarget,
  knobPageTypePosition,
  knobPanelConfig,
  knobPartKey,
  knobRotateEvent,
  knobSecondFunctionMask,
  knobTwoColors,
  knobWeatherImage,
  knobWeatherImageId,
  knobWeatherPhoto,
  knobWeekMinute,
  knobZenithFields,
  knobZenithRotate,
  knobZenithStep,
  knobZenithTarget,
  parseKnobAlarmInput,
  parseKnobBarChart,
  parseKnobChart,
  parseKnobChartLabel,
  parseKnobChartTail,
  parseKnobColors,
  parseKnobLineChart,
  parseKnobListKind,
  parseKnobListPart,
  parseKnobListPosition,
  parseKnobMedia,
  parseKnobNavigationPair,
  parseKnobPageEntryType,
  parseKnobPageGo,
  parseKnobPageListPart,
  parseKnobPageSide,
  parseKnobPageTypePosition,
  parseKnobPieChart,
  parseKnobRotate,
  parseKnobSaverKind,
  parseKnobSelectPart,
  parseKnobWeatherExtension
});
//# sourceMappingURL=knob.js.map
