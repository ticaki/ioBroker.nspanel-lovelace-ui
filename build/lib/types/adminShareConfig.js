"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var adminShareConfig_exports = {};
__export(adminShareConfig_exports, {
  ADAPTER_NAME: () => ADAPTER_NAME,
  ADMIN_BUTTON_DEFAULT_DELAY: () => ADMIN_BUTTON_DEFAULT_DELAY,
  ADMIN_BUTTON_DELAY_MODES: () => ADMIN_BUTTON_DELAY_MODES,
  ADMIN_BUTTON_MAX_DELAY: () => ADMIN_BUTTON_MAX_DELAY,
  ADMIN_BUTTON_MIN_DELAY: () => ADMIN_BUTTON_MIN_DELAY,
  ADMIN_BUTTON_MODES: () => ADMIN_BUTTON_MODES,
  ADMIN_BUTTON_STATE_MODES: () => ADMIN_BUTTON_STATE_MODES,
  ALL_PANELS_SPECIAL_ID: () => ALL_PANELS_SPECIAL_ID,
  BUTTON_DOUBLE_PRESS_WINDOW_MS: () => BUTTON_DOUBLE_PRESS_WINDOW_MS,
  BUTTON_NAVIGATION_TARGETS: () => BUTTON_NAVIGATION_TARGETS,
  CHANNEL_ROLES_LIST: () => CHANNEL_ROLES_LIST,
  CONVERT_GLOBAL_DECISIONS: () => CONVERT_GLOBAL_DECISIONS,
  CONVERT_GLOBAL_DEFAULT_DECISION: () => CONVERT_GLOBAL_DEFAULT_DECISION,
  HMI_FONTS: () => HMI_FONTS,
  HMI_TEXT_SIZES: () => HMI_TEXT_SIZES,
  PCHART_CUSTOM_HOURS_DEFAULT: () => PCHART_CUSTOM_HOURS_DEFAULT,
  PCHART_MAX_SLICES: () => PCHART_MAX_SLICES,
  PCHART_SOURCE_SCRIPT: () => PCHART_SOURCE_SCRIPT,
  PCHART_SOURCE_SLOTS: () => PCHART_SOURCE_SLOTS,
  SAVE_PANEL_NAVIGATION_COMMAND: () => SAVE_PANEL_NAVIGATION_COMMAND,
  SENDTO_CONVERT_SCRIPT_COMMAND: () => SENDTO_CONVERT_SCRIPT_COMMAND,
  SENDTO_GET_MEDIA_PLAYER_COMMAND: () => SENDTO_GET_MEDIA_PLAYER_COMMAND,
  SENDTO_GET_PAGES_All_COMMAND: () => SENDTO_GET_PAGES_All_COMMAND,
  SENDTO_GET_PAGES_COMMAND: () => SENDTO_GET_PAGES_COMMAND,
  SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND: () => SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND,
  SENDTO_GET_PANELS_COMMAND: () => SENDTO_GET_PANELS_COMMAND,
  SENDTO_GET_PANEL_NAVIGATION_COMMAND: () => SENDTO_GET_PANEL_NAVIGATION_COMMAND,
  SENDTO_GET_WEATHER_ENTITY_COMMAND: () => SENDTO_GET_WEATHER_ENTITY_COMMAND,
  alexaShowsAlarm: () => alexaShowsAlarm,
  assignMissingItemIds: () => assignMissingItemIds,
  chartDefaults: () => chartDefaults,
  checkClockTimerPatterns: () => checkClockTimerPatterns,
  clockTimerChannels: () => clockTimerChannels,
  clockTimerItemChoice: () => clockTimerItemChoice,
  clockTimerSource: () => clockTimerSource,
  clockTimerUsesAlexa: () => clockTimerUsesAlexa,
  clockTimerUsesPageItem: () => clockTimerUsesPageItem,
  clockTimerUsesSlots: () => clockTimerUsesSlots,
  conditionExpressionText: () => conditionExpressionText,
  conditionValueText: () => conditionValueText,
  copyAlexaTimerConfig: () => copyAlexaTimerConfig,
  dropScriptNavigation: () => dropScriptNavigation,
  emptyChannelValueConfig: () => emptyChannelValueConfig,
  emptyChartEntry: () => emptyChartEntry,
  emptyMediaEntry: () => emptyMediaEntry,
  emptyPChartEntry: () => emptyPChartEntry,
  emptyPChartSlot: () => emptyPChartSlot,
  emptyPowerSlot: () => emptyPowerSlot,
  emptyScreensaverEntry: () => emptyScreensaverEntry,
  emptyThermo2Circuit: () => emptyThermo2Circuit,
  emptyThermo2Entry: () => emptyThermo2Entry,
  emptyThermoEntry: () => emptyThermoEntry,
  findAlexaPlaylistState: () => findAlexaPlaylistState,
  findChartEntryForScript: () => findChartEntryForScript,
  findPowerEntryForScript: () => findPowerEntryForScript,
  formatEntryNumber: () => formatEntryNumber,
  hardwarePanelModels: () => hardwarePanelModels,
  headlineFontOf: () => headlineFontOf,
  headlineFonts: () => headlineFonts,
  isAlexaTimerComplete: () => isAlexaTimerComplete,
  isAlexaTimerConfig: () => isAlexaTimerConfig,
  isAsciiOnlyTextSize: () => isAsciiOnlyTextSize,
  isButtonNavigationTarget: () => isButtonNavigationTarget,
  isClockTimerComplete: () => isClockTimerComplete,
  isClockTimerSourceItem: () => isClockTimerSourceItem,
  isCountdownChannel: () => isCountdownChannel,
  isHardwarePanelModel: () => isHardwarePanelModel,
  isHeadlineFont: () => isHeadlineFont,
  isHexColor: () => isHexColor,
  isHmiTextSize: () => isHmiTextSize,
  isIconColorScaleElement: () => isIconColorScaleElement,
  isIconTextSize: () => isIconTextSize,
  isLongPressCard: () => isLongPressCard,
  isMainPageEntry: () => isMainPageEntry,
  isMediaBackend: () => isMediaBackend,
  isMediaHeadlineMode: () => isMediaHeadlineMode,
  isMediaOptInToolbarItem: () => isMediaOptInToolbarItem,
  isMediaToolbarItem: () => isMediaToolbarItem,
  isMediaToolbarItemOn: () => isMediaToolbarItemOn,
  isNameOnlyPopupTitle: () => isNameOnlyPopupTitle,
  isPChartRangeKey: () => isPChartRangeKey,
  isPageLinkEntry: () => isPageLinkEntry,
  isPanelModel: () => isPanelModel,
  isRawItemFormat: () => isRawItemFormat,
  isRawItemObject: () => isRawItemObject,
  isScreensaverPopupChannelRole: () => isScreensaverPopupChannelRole,
  isScriptNavigatedChart: () => isScriptNavigatedChart,
  isScriptNavigatedPower: () => isScriptNavigatedPower,
  isScrollCard: () => isScrollCard,
  isSelectableMediaPlayer: () => isSelectableMediaPlayer,
  isWebPanelModel: () => isWebPanelModel,
  legacyPowerStates: () => legacyPowerStates,
  loadClockTimerChannels: () => loadClockTimerChannels,
  longPressCards: () => longPressCards,
  mainPageName: () => mainPageName,
  mediaBackendFeatures: () => mediaBackendFeatures,
  mediaBackendOf: () => mediaBackendOf,
  mediaBackends: () => mediaBackends,
  mediaListKinds: () => mediaListKinds,
  mediaOptInToolbarItems: () => mediaOptInToolbarItems,
  mediaPlayerDefinitionOf: () => mediaPlayerDefinitionOf,
  mediaPlayerDefinitions: () => mediaPlayerDefinitions,
  mediaPlayerIdOf: () => mediaPlayerIdOf,
  mediaToolbarItemNames: () => mediaToolbarItemNames,
  mediaToolbarOrder: () => mediaToolbarOrder,
  mediaToolbarOrderToStore: () => mediaToolbarOrderToStore,
  mediaVisibleToolbarItems: () => mediaVisibleToolbarItems,
  mediaVolumeDefaults: () => mediaVolumeDefaults,
  menuCardGridColumns: () => menuCardGridColumns,
  menuCardItemLimits: () => menuCardItemLimits,
  migrateLegacyCharts: () => migrateLegacyCharts,
  migrateLegacyPower: () => migrateLegacyPower,
  migrateScreensaverNotify: () => migrateScreensaverNotify,
  nameIsPopupTitleCards: () => nameIsPopupTitleCards,
  navigationErrorPageName: () => navigationErrorPageName,
  newItemId: () => newItemId,
  newScreensaverNotifyId: () => newScreensaverNotifyId,
  normalizeChannelId: () => normalizeChannelId,
  normalizeScreensaverEntry: () => normalizeScreensaverEntry,
  normalizeScrollFields: () => normalizeScrollFields,
  normalizeTrashItems: () => normalizeTrashItems,
  normalizeWeatherEntity: () => normalizeWeatherEntity,
  pageItemRawFormat: () => pageItemRawFormat,
  pageLinkCard: () => pageLinkCard,
  pageLinkProblem: () => pageLinkProblem,
  panelModels: () => panelModels,
  panelStatusColors: () => panelStatusColors,
  panelStatusStates: () => panelStatusStates,
  panelStatusTranslationKeys: () => panelStatusTranslationKeys,
  parseAlexaPlaylistEntry: () => parseAlexaPlaylistEntry,
  parseMediaPlayerDefinitions: () => parseMediaPlayerDefinitions,
  pchartDefaults: () => pchartDefaults,
  pchartRangeKeys: () => pchartRangeKeys,
  rawItemCondition: () => rawItemCondition,
  rawItemFormats: () => rawItemFormats,
  rawItemLabel: () => rawItemLabel,
  requiredScriptDataPoints: () => requiredScriptDataPoints,
  resolvePageLinks: () => resolvePageLinks,
  resolveRange: () => resolveRange,
  reversePanelStatusStates: () => reversePanelStatusStates,
  screensaverAddWeatherItems: () => screensaverAddWeatherItems,
  screensaverAlternateItems: () => screensaverAlternateItems,
  screensaverAreas: () => screensaverAreas,
  screensaverBottomWeatherKeys: () => screensaverBottomWeatherKeys,
  screensaverCardOfMode: () => screensaverCardOfMode,
  screensaverChannelIdOf: () => screensaverChannelIdOf,
  screensaverDateFormats: () => screensaverDateFormats,
  screensaverItemCondition: () => screensaverItemCondition,
  screensaverItemFields: () => screensaverItemFields,
  screensaverItemHasIconFont: () => screensaverItemHasIconFont,
  screensaverItemHasShowText: () => screensaverItemHasShowText,
  screensaverItemSource: () => screensaverItemSource,
  screensaverMaxEntries: () => screensaverMaxEntries,
  screensaverMigrateWeatherItems: () => screensaverMigrateWeatherItems,
  screensaverModes: () => screensaverModes,
  screensaverNotifyDefaultBuzzer: () => screensaverNotifyDefaultBuzzer,
  screensaverNotifyLines: () => screensaverNotifyLines,
  screensaverNotifyOfEntry: () => screensaverNotifyOfEntry,
  screensaverPlaceWeatherItems: () => screensaverPlaceWeatherItems,
  screensaverRemoveWeatherItem: () => screensaverRemoveWeatherItem,
  screensaverSlotLimits: () => screensaverSlotLimits,
  screensaverTargetPage: () => screensaverTargetPage,
  screensaverWeatherAdapterOf: () => screensaverWeatherAdapterOf,
  screensaverWeatherAdapters: () => screensaverWeatherAdapters,
  screensaverWeatherItemInAll: () => screensaverWeatherItemInAll,
  screensaverWeatherItemKeys: () => screensaverWeatherItemKeys,
  screensaverWeatherItemLabel: () => screensaverWeatherItemLabel,
  screensaverWeatherItemsOfAdapter: () => screensaverWeatherItemsOfAdapter,
  screensaverWeatherItemsOn: () => screensaverWeatherItemsOn,
  screensaverWeatherKeyOf: () => screensaverWeatherKeyOf,
  screensaverWeatherOptInKeys: () => screensaverWeatherOptInKeys,
  scrollAutoTimingDefault: () => scrollAutoTimingDefault,
  scrollCards: () => scrollCards,
  scrollHalfCards: () => scrollHalfCards,
  serviceNodeName: () => serviceNodeName,
  servicePageName: () => servicePageName,
  shortStateLabel: () => shortStateLabel,
  stateRefNodeId: () => stateRefNodeId,
  thermo2CircuitLabel: () => thermo2CircuitLabel,
  thermo2CircuitNames: () => thermo2CircuitNames,
  thermo2CircuitUsable: () => thermo2CircuitUsable,
  thermo2Defaults: () => thermo2Defaults,
  thermo2ExpandedCircuits: () => thermo2ExpandedCircuits,
  thermo2MaxCircuits: () => thermo2MaxCircuits,
  thermo2SortOrders: () => thermo2SortOrders,
  thermoChannelRoles: () => thermoChannelRoles,
  toMediaPlayerDefinition: () => toMediaPlayerDefinition,
  trashItemCount: () => trashItemCount,
  trashTemplateLabels: () => trashTemplateLabels,
  webPanelButtonsDefault: () => webPanelButtonsDefault
});
module.exports = __toCommonJS(adminShareConfig_exports);
var import_Color = require("../const/Color");
var import_media_players = __toESM(require("../../../templates/media-players.json"));
const ALL_PANELS_SPECIAL_ID = "///ALL_PANELS_SPECIAL";
const SENDTO_GET_PANEL_NAVIGATION_COMMAND = "getPanelNavigation";
const SAVE_PANEL_NAVIGATION_COMMAND = "savePanelNavigation";
const SENDTO_GET_PANELS_COMMAND = "getPanels";
const SENDTO_GET_PAGES_COMMAND = "getPagesForPanel";
const SENDTO_GET_PAGES_All_COMMAND = "getAllPages";
const SENDTO_GET_WEATHER_ENTITY_COMMAND = "getWeatherEntity";
const SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND = "getPageItemTemplates";
const ADAPTER_NAME = "nspanel-lovelace-ui";
function stateRefNodeId(dp) {
  return `dp:${dp}`;
}
function shortStateLabel(dp) {
  const parts = dp.split(".");
  return parts.length <= 2 ? dp : `\u2026${parts.slice(-2).join(".")}`;
}
const mainPageName = "main";
const serviceNodeName = "///service";
const servicePageName = "///unlock";
const screensaverTargetPage = "///screensaver";
const navigationErrorPageName = "///navigationError";
const headlineFonts = [1, 2];
function isHeadlineFont(value) {
  return value === 1 || value === 2;
}
function headlineFontOf(value) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return isHeadlineFont(n) ? n : void 0;
}
const screensaverModes = ["standard", "alternate", "advanced", "easyview", "tiles"];
const screensaverAreas = ["favorit", "alternate", "left", "bottom", "indicator"];
const panelModels = ["eu", "us-l", "us-p", "web-p", "web-l"];
const hardwarePanelModels = ["eu", "us-l", "us-p"];
function isPanelModel(value) {
  return typeof value === "string" && panelModels.includes(value);
}
function isHardwarePanelModel(value) {
  return typeof value === "string" && hardwarePanelModels.includes(value);
}
function isWebPanelModel(model) {
  return model === "web-p" || model === "web-l";
}
function webPanelButtonsDefault(model) {
  return !isWebPanelModel(model);
}
const screensaverSlotLimits = {
  standard: {
    favorit: { eu: 1 },
    alternate: { eu: 0 },
    left: { eu: 0 },
    bottom: { eu: 4, "web-l": 6, "web-p": 8 },
    indicator: { eu: 0 },
    mricon: { eu: 2 }
  },
  alternate: {
    favorit: { eu: 1 },
    alternate: { eu: 1 },
    left: { eu: 0 },
    bottom: { eu: 3, "web-l": 5, "web-p": 7 },
    indicator: { eu: 0 },
    mricon: { eu: 2 }
  },
  advanced: {
    favorit: { eu: 1 },
    alternate: { eu: 0 },
    left: { eu: 3, "web-l": 3, "web-p": 4 },
    bottom: { eu: 6, "web-l": 8, "web-p": 8 },
    indicator: { eu: 5, "web-l": 8, "web-p": 12 },
    mricon: { eu: 2 }
  },
  easyview: {
    favorit: { eu: 1 },
    alternate: { eu: 0 },
    left: { eu: 0 },
    bottom: { eu: 3, "us-p": 4, "us-l": 3, "web-l": 4, "web-p": 8 },
    indicator: { eu: 0 },
    mricon: { eu: 2 }
  },
  tiles: {
    favorit: { eu: 0 },
    alternate: { eu: 0 },
    left: { eu: 0 },
    bottom: { eu: 5, "us-p": 4, "web-l": 7, "web-p": 8 },
    indicator: { eu: 7, "us-p": 8, "web-l": 11, "web-p": 8 },
    mricon: { eu: 2 }
  }
};
function screensaverMaxEntries(mode, area, model = "eu") {
  var _a;
  const limit = screensaverSlotLimits[mode][area];
  return (_a = limit[model]) != null ? _a : limit.eu;
}
function screensaverCardOfMode(mode) {
  switch (mode) {
    case "advanced":
      return "screensaver2";
    case "easyview":
      return "screensaver3";
    case "tiles":
      return "screensaver5";
    default:
      return "screensaver";
  }
}
const rawItemFormats = ["native", "script"];
function isRawItemFormat(value) {
  return value === "script" || value === "native";
}
function isRawItemObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function pageItemRawFormat(item) {
  return item.nativeFormat === "native" ? "native" : "script";
}
function rawItemLabel(config) {
  if (!isRawItemObject(config)) {
    return "";
  }
  for (const key of ["id", "template", "dpInit", "ScreensaverEntity"]) {
    const value = config[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return isRawItemObject(config.native) ? rawItemLabel(config.native) : "";
}
const RAW_ENABLED_KEYS = ["enabled", "ScreensaverEntityEnabled"];
const RAW_VISIBLE_KEYS = ["visibleCondition", "ScreensaverEntityVisibleCondition"];
const RAW_CONDITION_DEPTH = 10;
const CONDITION_TEXT_MAX = 80;
function shortConditionText(text) {
  return text.length > CONDITION_TEXT_MAX ? `${text.slice(0, CONDITION_TEXT_MAX - 1)}\u2026` : text;
}
function conditionExpressionText(text) {
  const flat = text.trim().replace(/\s+/g, " ");
  const single = /^return\s+([^;]+?)\s*;?$/.exec(flat);
  return shortConditionText(single ? single[1] : flat);
}
function conditionParts(value, depth = 0) {
  const out = { enabled: [], visible: [] };
  if (depth > RAW_CONDITION_DEPTH) {
    return out;
  }
  if (typeof value === "string") {
    if (value.trim()) {
      out.enabled.push(value.trim());
    }
  } else if (typeof value === "number" || value === false) {
    out.enabled.push(String(value));
  } else if (Array.isArray(value)) {
    for (const v of value) {
      const part = conditionParts(v, depth + 1);
      out.enabled.push(...part.enabled);
      out.visible.push(...part.visible);
    }
  } else if (isRawItemObject(value)) {
    if (value.type === "const") {
      if (value.constVal === false) {
        out.enabled.push("false");
      }
      return out;
    }
    const dp = typeof value.dp === "string" && value.dp.trim() ? value.dp.trim() : "";
    const id = typeof value.id === "string" && value.id.trim() ? value.id.trim() : "";
    if (dp || id) {
      out.enabled.push(dp || id);
      if (typeof value.read === "string" && value.read.trim()) {
        out.visible.push(conditionExpressionText(value.read));
      }
    } else if (Object.keys(value).length) {
      out.enabled.push(shortConditionText(JSON.stringify(value)));
    }
  }
  return out;
}
function conditionValueText(value) {
  return conditionParts(value).enabled.join(", ");
}
function rawItemCondition(config) {
  const out = {};
  const visit = (value, depth) => {
    if (depth > RAW_CONDITION_DEPTH || out.enabled !== void 0 && out.visibleCondition !== void 0) {
      return;
    }
    if (Array.isArray(value)) {
      for (const v of value) {
        visit(v, depth + 1);
      }
      return;
    }
    if (!isRawItemObject(value)) {
      return;
    }
    for (const [key, v] of Object.entries(value)) {
      if (out.enabled === void 0 && RAW_ENABLED_KEYS.includes(key)) {
        const part = conditionParts(v);
        if (part.visible.length && out.visibleCondition === void 0) {
          out.visibleCondition = shortConditionText(part.visible.join(", "));
        }
        if (part.enabled.length) {
          out.enabled = part.enabled.join(", ");
          continue;
        }
      }
      if (out.visibleCondition === void 0 && RAW_VISIBLE_KEYS.includes(key)) {
        const text = typeof v === "string" ? v.trim() ? conditionExpressionText(v) : "" : conditionValueText(v);
        if (text) {
          out.visibleCondition = text;
          continue;
        }
      }
      if (typeof v === "object" && v !== null) {
        visit(v, depth + 1);
      }
    }
  };
  visit(config, 0);
  return out.enabled !== void 0 || out.visibleCondition !== void 0 ? out : void 0;
}
function screensaverItemCondition(item) {
  if (!item) {
    return void 0;
  }
  if (item.raw) {
    return rawItemCondition(item.raw.config);
  }
  const out = {};
  const enabled = conditionValueText(item.enabled);
  const visible = conditionValueText(item.visibleCondition);
  if (enabled) {
    out.enabled = enabled;
  }
  if (visible) {
    out.visibleCondition = visible;
  }
  return enabled || visible ? out : void 0;
}
function screensaverItemHasShowText(mode, area) {
  return mode === "tiles" && area === "indicator";
}
function screensaverItemHasIconFont(mode, area) {
  return mode === "tiles" && area === "indicator";
}
function screensaverChannelIdOf(stateId) {
  const parts = stateId.split(".");
  return parts.length > 3 ? parts.slice(0, -1).join(".") : "";
}
const screensaverPopupChannelRoles = /* @__PURE__ */ new Set([
  "light",
  "dimmer",
  "ct",
  "rgb",
  "rgbSingle",
  "hue",
  "blind",
  "lock",
  "level.mode.fan",
  "select",
  "level.timer"
]);
function isScreensaverPopupChannelRole(role) {
  return !!role && screensaverPopupChannelRoles.has(role);
}
function screensaverItemSource(item) {
  return (item == null ? void 0 : item.template) ? "template" : "state";
}
const trashTemplateLabels = {
  "text.trash.next": "screensaver_template_trashNext",
  "text.trash.afterNext": "screensaver_template_trashAfterNext"
};
const screensaverDateFormats = [
  { key: "dateFormatShort", options: { dateStyle: "short" } },
  { key: "dateFormatYearMonthDay", options: { year: "numeric", month: "2-digit", day: "2-digit" } },
  { key: "dateFormatDayShortMonthYear", options: { day: "2-digit", month: "short", year: "numeric" } },
  {
    key: "dateFormatWeekdayShortDate",
    options: { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }
  },
  { key: "timeFormat24", options: { hour: "2-digit", minute: "2-digit", hour12: false } },
  {
    key: "screensaver_item_dateTimeShort",
    options: { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
  },
  { key: "screensaver_item_dateTimeFull", options: { dateStyle: "short", timeStyle: "short" } }
];
function screensaverItemFields(area, showText = false) {
  const value = area !== "indicator" || showText;
  return {
    headline: area === "bottom",
    value,
    text: value,
    action: area === "indicator"
  };
}
const screensaverNotifyDefaultBuzzer = "1,2,3,0xF54";
function isHexColor(value) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}
function formatEntryNumber(value, locale = "de-DE", decimals = null) {
  return getEntryNumberFormat(locale, decimals).format(value);
}
const entryNumberFormats = /* @__PURE__ */ new Map();
function getEntryNumberFormat(locale, decimals) {
  const key = `${locale}|${decimals === null ? "" : decimals}`;
  let format = entryNumberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(
      locale,
      decimals !== null ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false } : { useGrouping: false }
    );
    entryNumberFormats.set(key, format);
  }
  return format;
}
function screensaverNotifyLines(parts) {
  var _a, _b, _c, _d, _e, _f;
  const headline = `${(_a = parts.headlinePrefix) != null ? _a : ""}${(_b = parts.headline) != null ? _b : ""}${(_c = parts.headlineUnit) != null ? _c : ""}`;
  return {
    heading: `${(_d = parts.icon) != null ? _d : ""} ${headline}`.trim(),
    text: parts.text ? `${(_e = parts.textPrefix) != null ? _e : ""}${parts.text}${(_f = parts.textSuffix) != null ? _f : ""}` : ""
  };
}
function newScreensaverNotifyId(existing) {
  const used = new Set(existing.map((n) => n.id));
  let id = "";
  do {
    id = `n${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
  } while (used.has(id));
  return id;
}
function screensaverNotifyOfEntry(entry, list) {
  var _a;
  const ids = new Set(((_a = entry.notify) != null ? _a : []).filter((id) => typeof id === "string"));
  return (list != null ? list : []).filter((n) => n && ids.has(n.id));
}
function migrateScreensaverNotify(entries, list) {
  const out = [...list];
  let changed = false;
  const converted = entries.map((entry) => {
    const raw = Array.isArray(entry.notify) ? entry.notify : [];
    if (raw.every((n) => typeof n === "string")) {
      return entry;
    }
    changed = true;
    const ids = [];
    for (const n of raw) {
      if (typeof n === "string") {
        ids.push(n);
      } else if (n && typeof n === "object" && Array.isArray(n.enabled)) {
        const id = newScreensaverNotifyId(out);
        out.push({ ...n, id });
        ids.push(id);
      }
    }
    return { ...entry, notify: ids.length ? ids : void 0 };
  });
  return { entries: converted, list: out, changed };
}
function isAlexaTimerConfig(value) {
  return isRawItemObject(value) && typeof value.instance === "string" && typeof value.serial === "string" && (value.show === void 0 || value.show === "timer" || value.show === "alarm") && (value.alarmId === void 0 || typeof value.alarmId === "string");
}
function copyAlexaTimerConfig(config) {
  const out = { instance: config.instance, serial: config.serial };
  if (config.show === "alarm") {
    out.show = "alarm";
    if (config.alarmId !== void 0) {
      out.alarmId = config.alarmId;
    }
  }
  return out;
}
function alexaShowsAlarm(config) {
  return config.show === "alarm";
}
function isAlexaTimerComplete(config) {
  return !!config && /^alexa2\.\d+$/.test(config.instance) && /^[^.*\s]+$/.test(config.serial) && !!config.serial.trim() && // a fixed alarm must be picked
  (config.show !== "alarm" || config.alarmId === void 0 || /^[^.*\s]+$/.test(config.alarmId));
}
function clockTimerSource(timer) {
  if (timer.alexa !== void 0) {
    return "alexa";
  }
  return timer.itemId !== void 0 ? "item" : "states";
}
function clockTimerUsesPageItem(timer) {
  return clockTimerSource(timer) === "item";
}
function clockTimerUsesAlexa(timer) {
  return clockTimerSource(timer) === "alexa";
}
function isCountdownChannel(actual, hasStatus) {
  if (!actual) {
    return true;
  }
  if (actual.role === "date" || !hasStatus) {
    return false;
  }
  const unit = typeof actual.unit === "string" ? actual.unit.trim().toLowerCase() : "";
  return ["s", "sec", "ms"].includes(unit) || actual.role === "value.timer" || actual.role === "level.timer";
}
function isItemPage(page) {
  return !!page && typeof page === "object" && "pageItems" in page && Array.isArray(page.pageItems);
}
const ITEM_ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
const ITEM_ID_LENGTH = 6;
function newItemId(used) {
  for (; ; ) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(ITEM_ID_LENGTH * 4)).filter((b) => b < 252);
    if (bytes.length < ITEM_ID_LENGTH) {
      continue;
    }
    const id = `item_${[...bytes.slice(0, ITEM_ID_LENGTH)].map((b) => ITEM_ID_CHARS[b % 36]).join("")}`;
    if (!used.has(id)) {
      return id;
    }
  }
}
function assignMissingItemIds(pages) {
  const used = /* @__PURE__ */ new Set();
  for (const page of pages) {
    if (isItemPage(page)) {
      for (const item of page.pageItems) {
        if (item == null ? void 0 : item.itemId) {
          used.add(item.itemId);
        }
      }
    }
  }
  let changed = false;
  const out = pages.map((page) => {
    if (!isItemPage(page) || !page.pageItems.some((item) => item && !item.itemId)) {
      return page;
    }
    changed = true;
    const pageItems = page.pageItems.map((item) => {
      if (!item || item.itemId) {
        return item;
      }
      const itemId = newItemId(used);
      used.add(itemId);
      return { ...item, itemId };
    });
    return { ...page, pageItems };
  });
  return changed ? out : pages;
}
function timerItemsOf(pages) {
  const out = [];
  for (const page of pages) {
    if (isItemPage(page)) {
      page.pageItems.forEach((item, index) => {
        var _a;
        if (item && (item.role === void 0 || item.role === "level.timer") && item.type !== "custom" && !item.isNavigation && !item.useNative && ((_a = item.channelId) == null ? void 0 : _a.valueStateId)) {
          out.push({ page, item, position: index + 1 });
        }
      });
    }
  }
  return out;
}
function clockTimerChannels(pages) {
  return [...new Set(timerItemsOf(pages).map(({ item }) => item.channelId.valueStateId))];
}
async function loadClockTimerChannels(pages, getObject, lang) {
  var _a, _b;
  const out = {};
  for (const channel of clockTimerChannels(pages)) {
    try {
      const common = (_a = await getObject(channel)) == null ? void 0 : _a.common;
      if ((common == null ? void 0 : common.role) !== "level.timer") {
        out[channel] = { isCountdown: false };
        continue;
      }
      const actual = await getObject(`${channel}.ACTUAL`);
      const status = await getObject(`${channel}.STATUS`);
      const rawName = common.name;
      const names = isRawItemObject(rawName) ? rawName : {};
      const name = typeof rawName === "string" ? rawName : (_b = names[lang]) != null ? _b : names.en;
      out[channel] = {
        isCountdown: isCountdownChannel(actual == null ? void 0 : actual.common, !!status),
        name: typeof name === "string" && name ? name : void 0
      };
    } catch {
      out[channel] = { isCountdown: false };
    }
  }
  return out;
}
function clockTimerItemChoice(pages, panels, channels) {
  const fitting = timerItemsOf(pages).filter(
    ({ page, item }) => {
      var _a, _b;
      return (panels.length === 0 || ((_a = page.navigationAssignment) != null ? _a : []).some((a) => panels.includes(a.topic))) && !item.useScreensaverTimer && ((_b = channels[item.channelId.valueStateId]) == null ? void 0 : _b.isCountdown);
    }
  );
  const nameOf = (item) => {
    var _a;
    return item.name || ((_a = channels[item.channelId.valueStateId]) == null ? void 0 : _a.name) || item.channelId.valueStateId;
  };
  const items = [];
  for (const { page, item, position } of fitting) {
    if (item.itemId) {
      const twin = fitting.some((o) => o.page === page && o.item !== item && nameOf(o.item) === nameOf(item));
      const name = twin ? `${nameOf(item)} (${position})` : nameOf(item);
      items.push({ itemId: item.itemId, label: `${page.headline || page.uniqueName} - ${name}` });
    }
  }
  return { items, waiting: fitting.length - items.length };
}
function isClockTimerSourceItem(screensavers, pages, page, itemId) {
  var _a, _b;
  if (!itemId) {
    return false;
  }
  const topics = ((_b = (_a = pages.find((p) => (p == null ? void 0 : p.uniqueName) === page)) == null ? void 0 : _a.navigationAssignment) != null ? _b : []).map((a) => a.topic);
  return screensavers.some(
    (s) => {
      var _a2, _b2;
      return ((_a2 = s == null ? void 0 : s.clockTimer) == null ? void 0 : _a2.enabled) && s.clockTimer.itemId === itemId && ((_b2 = s.panels) != null ? _b2 : []).some((topic) => topics.includes(topic));
    }
  );
}
function checkClockTimerPatterns(activePattern, dataPattern) {
  const patterns = [activePattern.trim(), dataPattern.trim()];
  if (patterns.some((p) => !p)) {
    return "missing";
  }
  if (patterns.some((p) => p.split("*").length !== 2)) {
    return "wildcard";
  }
  if (patterns.some((p) => !/^[^.*]+\.[^*]*\*/.test(p))) {
    return "prefix";
  }
  return patterns[0] === patterns[1] ? "same" : "ok";
}
function clockTimerUsesSlots(timer) {
  var _a, _b;
  return !!((_a = timer.activePattern) == null ? void 0 : _a.trim()) || !!((_b = timer.dataPattern) == null ? void 0 : _b.trim());
}
function isClockTimerComplete(timer) {
  var _a, _b;
  if (timer.alexa !== void 0) {
    return isAlexaTimerComplete(timer.alexa);
  }
  if (timer.itemId !== void 0) {
    return !!timer.itemId;
  }
  if (clockTimerUsesSlots(timer)) {
    return checkClockTimerPatterns((_a = timer.activePattern) != null ? _a : "", (_b = timer.dataPattern) != null ? _b : "") === "ok";
  }
  return !!timer.activeState.trim() && !!timer.dataState.trim();
}
const screensaverWeatherAdapters = ["accuweather", "openweathermap", "pirate-weather", "brightsky"];
const screensaverWeatherItemKeys = [
  "sunriseSet",
  "forecastToday",
  "forecastDay1",
  "forecastDay2",
  "forecastDay3",
  "forecastDay4",
  "forecastDay5",
  "forecastDay6",
  "windSpeed",
  "windGust",
  "windDirection",
  "uvIndex",
  "solar"
];
const screensaverWeatherOptInKeys = ["forecastToday"];
function screensaverWeatherItemInAll(key) {
  return !screensaverWeatherOptInKeys.includes(key);
}
const weatherDays = ["forecastDay1", "forecastDay2", "forecastDay3", "forecastDay4", "forecastDay5"];
const weatherWind = ["windSpeed", "windGust", "windDirection"];
const screensaverWeatherItemsOfAdapter = {
  accuweather: ["sunriseSet", ...weatherDays, ...weatherWind, "uvIndex"],
  openweathermap: ["sunriseSet", ...weatherDays, "forecastDay6", ...weatherWind],
  "pirate-weather": ["sunriseSet", "forecastToday", ...weatherDays, "forecastDay6", ...weatherWind, "uvIndex"],
  brightsky: ["sunriseSet", "forecastToday", ...weatherDays, "forecastDay6", ...weatherWind, "solar"]
};
const weatherDay1IsToday = ["accuweather", "openweathermap"];
function screensaverWeatherItemLabel(adapter, key) {
  switch (key) {
    case "forecastDay1":
    case "forecastDay2":
    case "forecastDay3":
    case "forecastDay4":
    case "forecastDay5":
    case "forecastDay6": {
      const day = Number(key.slice(-1)) - (adapter && weatherDay1IsToday.includes(adapter) ? 1 : 0);
      return day === 0 ? { label: "forecastToday" } : { label: "forecastDay", day };
    }
    default:
      return { label: key };
  }
}
function screensaverWeatherAdapterOf(entity) {
  const prefix = (entity != null ? entity : "").split(".")[0];
  return screensaverWeatherAdapters.find((a) => a === prefix);
}
function normalizeWeatherEntity(entity) {
  return entity.trim().replace(/\.+$/, "");
}
function screensaverWeatherItemsOn(items, entity) {
  const adapter = screensaverWeatherAdapterOf(entity);
  if (!adapter || !items) {
    return [];
  }
  return screensaverWeatherItemsOfAdapter[adapter].filter((k) => items[k] === true);
}
function isScreensaverItemObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function screensaverAlternateItems(value) {
  if (Array.isArray(value)) {
    return value.map((v) => isScreensaverItemObject(v) ? v : void 0);
  }
  return isScreensaverItemObject(value) ? [value] : [];
}
function normalizeScreensaverEntry(entry) {
  const raw = entry.alternate;
  let out = entry;
  if (raw !== void 0 && !Array.isArray(raw)) {
    out = { ...entry };
    const list = screensaverAlternateItems(raw);
    if (list.length) {
      out.alternate = list;
    } else {
      delete out.alternate;
    }
  }
  return screensaverMigrateWeatherItems(out);
}
function screensaverWeatherKeyOf(item) {
  const key = item == null ? void 0 : item.weather;
  return screensaverWeatherItemKeys.find((k) => k === key);
}
function screensaverBottomWeatherKeys(bottom) {
  const keys = [];
  for (const item of bottom != null ? bottom : []) {
    const key = screensaverWeatherKeyOf(item);
    if (key) {
      keys.push(key);
    }
  }
  return keys;
}
function screensaverAddWeatherItems(bottom, keys) {
  const list = [...bottom != null ? bottom : []];
  const present = new Set(screensaverBottomWeatherKeys(list));
  const add = keys.filter((k, i) => !present.has(k) && keys.indexOf(k) === i);
  if (!add.length) {
    return list;
  }
  while (list.length && !list[list.length - 1]) {
    list.pop();
  }
  return [...list, ...add.map((weather) => ({ state: "", weather }))];
}
function screensaverPlaceWeatherItems(bottom, keys) {
  const list = [...bottom != null ? bottom : []];
  while (list.length && !list[list.length - 1]) {
    list.pop();
  }
  const present = new Set(screensaverBottomWeatherKeys(list));
  const add = keys.filter((k, i) => !present.has(k) && keys.indexOf(k) === i);
  let gap = 0;
  for (const weather of add) {
    while (gap < list.length && list[gap]) {
      gap++;
    }
    list[gap] = { state: "", weather };
  }
  return list;
}
function screensaverRemoveWeatherItem(bottom, key) {
  const list = (bottom != null ? bottom : []).map((item) => screensaverWeatherKeyOf(item) === key ? void 0 : item);
  while (list.length && !list[list.length - 1]) {
    list.pop();
  }
  return list;
}
function screensaverMigrateWeatherItems(entry) {
  if (!("weatherAddDefaultItems" in entry)) {
    return entry;
  }
  const out = { ...entry };
  const chosen = out.weatherAddDefaultItems;
  delete out.weatherAddDefaultItems;
  const keys = chosen && typeof chosen === "object" ? screensaverWeatherItemKeys.filter((k) => chosen[k] === true) : [];
  if (keys.length) {
    out.bottom = screensaverAddWeatherItems(out.bottom, keys);
  }
  return out;
}
function defaultRelayIcon(relay) {
  return {
    entity: relay,
    iconOn: "lightbulb",
    iconOff: "lightbulb-outline",
    onColor: "#fdd835",
    offColor: "#44739e"
  };
}
function emptyScreensaverEntry(name, mode = "standard") {
  return {
    name,
    mode,
    panels: [],
    left: [],
    bottom: [],
    indicator: [],
    mrIcon1: defaultRelayIcon("Relay.1"),
    mrIcon2: defaultRelayIcon("Relay.2"),
    rotationTime: 0,
    screensaverSwipe: false
  };
}
function emptyChannelValueConfig(valueStateId = "") {
  return { valueStateId, unit: "", prefix: "", suffix: "", dateFormat: "" };
}
function normalizeChannelId(raw) {
  var _a;
  if (typeof raw === "string") {
    return emptyChannelValueConfig(raw);
  }
  if (raw !== null && typeof raw === "object" && "valueStateId" in raw) {
    const v = raw;
    return {
      valueStateId: typeof v.valueStateId === "string" ? v.valueStateId : "",
      unit: typeof v.unit === "string" ? v.unit : "",
      prefix: typeof v.prefix === "string" ? v.prefix : "",
      suffix: typeof v.suffix === "string" ? v.suffix : "",
      dateFormat: (_a = v.dateFormat) != null ? _a : ""
    };
  }
  return emptyChannelValueConfig();
}
const HMI_FONTS = {
  0: { px: 24, icons: false, asciiOnly: false, bold: false },
  1: { px: 32, icons: true, asciiOnly: false, bold: false },
  2: { px: 32, icons: false, asciiOnly: false, bold: false },
  3: { px: 48, icons: true, asciiOnly: false, bold: false },
  4: { px: 80, icons: true, asciiOnly: false, bold: true },
  5: { px: 128, icons: false, asciiOnly: true, bold: true }
};
const HMI_TEXT_SIZES = [0, 1, 2, 3, 4, 5];
function isHmiTextSize(n) {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 5;
}
function isIconTextSize(n) {
  if (n === void 0) {
    return true;
  }
  return isHmiTextSize(n) && HMI_FONTS[n].icons;
}
function isAsciiOnlyTextSize(n) {
  return isHmiTextSize(n) && HMI_FONTS[n].asciiOnly;
}
const scrollCards = [
  "cardGrid",
  "cardGrid2",
  "cardGrid3",
  "cardEntities",
  "cardSchedule",
  "cardThermo2",
  "cardMedia"
];
const menuCardItemLimits = {
  cardEntities: { eu: 4, "us-l": 4, "us-p": 5, "web-l": 4, "web-p": 8 },
  cardSchedule: { eu: 6, "us-l": 6, "us-p": 6, "web-l": 6, "web-p": 11 },
  cardGrid: { eu: 6, "us-l": 6, "us-p": 6, "web-l": 8, "web-p": 10 },
  cardGrid2: { eu: 8, "us-l": 8, "us-p": 9, "web-l": 10, "web-p": 15 },
  cardGrid3: { eu: 4, "us-l": 4, "us-p": 4, "web-l": 6, "web-p": 8 },
  cardMedia: { eu: 5, "us-l": 5, "us-p": 5, "web-l": 6, "web-p": 8 },
  cardThermo2: { eu: 9, "us-l": 9, "us-p": 9, "web-l": 9, "web-p": 9 }
};
const menuCardGridColumns = {
  cardGrid: { eu: 3, "us-l": 3, "us-p": 2, "web-l": 4, "web-p": 2 },
  cardGrid2: { eu: 4, "us-l": 4, "us-p": 3, "web-l": 5, "web-p": 3 },
  cardGrid3: { eu: 2, "us-l": 2, "us-p": 2, "web-l": 3, "web-p": 2 }
};
const scrollHalfCards = ["cardGrid", "cardGrid2", "cardGrid3", "cardThermo2"];
const scrollAutoTimingDefault = 15;
function isScrollCard(card) {
  return !!card && scrollCards.includes(card);
}
const longPressCards = ["cardGrid", "cardGrid2", "cardGrid3", "cardEntities"];
function isLongPressCard(card) {
  return !!card && longPressCards.includes(card);
}
const nameIsPopupTitleCards = ["cardThermo2", "cardMedia"];
function isNameOnlyPopupTitle(card) {
  return !!card && nameIsPopupTitleCards.includes(card);
}
function normalizeScrollFields(entry, card) {
  const presentation = entry.scrollPresentation === "arrow" || entry.scrollPresentation === "auto" ? entry.scrollPresentation : "classic";
  const type = entry.scrollType === "half" && scrollHalfCards.includes(card) ? "half" : "page";
  if (presentation !== "auto") {
    return { scrollPresentation: presentation, scrollType: type };
  }
  const timing = typeof entry.scrollAutoTiming === "number" && Number.isFinite(entry.scrollAutoTiming) && entry.scrollAutoTiming > 0 ? entry.scrollAutoTiming : scrollAutoTimingDefault;
  return { scrollPresentation: "auto", scrollType: type, scrollAutoTiming: timing };
}
function emptyPowerSlot() {
  return {
    icon: "",
    iconColor: "",
    state: "",
    valueDecimal: 0,
    valueUnit: "W",
    entityHeadline: "",
    useColorScale: false,
    minColorScale: 0,
    maxColorScale: 1e4,
    bestColorScale: 0,
    minSpeedScale: 0,
    maxSpeedScale: 1e4,
    reverse: false,
    falseIcon: "",
    falseColor: "",
    view: "flow",
    autoUnit: true
  };
}
const chartDefaults = {
  chartColor: "#FFFF00",
  selChartType: "cardChart",
  selInstanceDataSource: 0,
  rangeHours: 24,
  maxXAxisTicks: 2,
  factorCardChart: 1,
  maxXAxisLabels: 4
};
function emptyChartEntry(uniqueName) {
  return {
    card: "cardChart",
    uniqueName,
    headline: uniqueName,
    chartColor: chartDefaults.chartColor,
    txtLabelYAchse: "",
    selChartType: chartDefaults.selChartType,
    selInstanceDataSource: chartDefaults.selInstanceDataSource,
    setStateForTicks: "",
    setStateForValues: "",
    selInstance: "",
    setStateForDB: "",
    rangeHours: chartDefaults.rangeHours,
    maxXAxisTicks: chartDefaults.maxXAxisTicks,
    factorCardChart: chartDefaults.factorCardChart,
    maxXAxisLabels: chartDefaults.maxXAxisLabels,
    hidden: false,
    alwaysOn: "none"
  };
}
const PCHART_MAX_SLICES = 5;
const PCHART_SOURCE_SLOTS = 0;
const PCHART_SOURCE_SCRIPT = 1;
const pchartRangeKeys = [
  "current",
  "h1",
  "d1",
  "w1",
  "m1",
  "custom",
  "today",
  "yesterday",
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "lastMonth"
];
function isPChartRangeKey(value) {
  return typeof value === "string" && pchartRangeKeys.includes(value);
}
const pchartRollingHours = {
  h1: 1,
  d1: 24,
  w1: 24 * 7,
  m1: 24 * 30
};
const PCHART_CUSTOM_HOURS_DEFAULT = 24;
function startOfLocalDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d;
}
function startOfLocalWeek(ts) {
  const d = startOfLocalDay(ts);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return d;
}
function startOfLocalMonth(ts) {
  const d = startOfLocalDay(ts);
  d.setDate(1);
  return d;
}
function resolveRange(key, now, customHours) {
  switch (key) {
    case "current":
      return { start: now, end: now };
    case "h1":
    case "d1":
    case "w1":
    case "m1":
      return { start: now - pchartRollingHours[key] * 36e5, end: now };
    case "custom": {
      const hours = customHours && Number.isFinite(customHours) && customHours > 0 ? customHours : PCHART_CUSTOM_HOURS_DEFAULT;
      return { start: now - hours * 36e5, end: now };
    }
    case "today":
      return { start: startOfLocalDay(now).getTime(), end: now };
    case "yesterday": {
      const end = startOfLocalDay(now);
      const start = new Date(end);
      start.setDate(start.getDate() - 1);
      return { start: start.getTime(), end: end.getTime() };
    }
    case "thisWeek":
      return { start: startOfLocalWeek(now).getTime(), end: now };
    case "lastWeek": {
      const end = startOfLocalWeek(now);
      const start = new Date(end);
      start.setDate(start.getDate() - 7);
      return { start: start.getTime(), end: end.getTime() };
    }
    case "thisMonth":
      return { start: startOfLocalMonth(now).getTime(), end: now };
    case "lastMonth": {
      const end = startOfLocalMonth(now);
      const start = new Date(end);
      start.setMonth(start.getMonth() - 1);
      return { start: start.getTime(), end: end.getTime() };
    }
  }
}
const pchartDefaults = {
  legendMode: 3,
  decimals: 2,
  selInstanceDataSource: PCHART_SOURCE_SLOTS,
  rangeKey: "current",
  rangeHours: PCHART_CUSTOM_HOURS_DEFAULT,
  slotColors: ["#F80000", "#00F800", "#0000F8", "#F8F800", "#00F8F8", "#F800F8"]
};
function emptyPChartSlot(index) {
  return {
    name: "",
    state: "",
    unit: "",
    color: pchartDefaults.slotColors[index % pchartDefaults.slotColors.length]
  };
}
function emptyPChartEntry(uniqueName) {
  return {
    card: "cardPChart",
    uniqueName,
    headline: uniqueName,
    legendMode: pchartDefaults.legendMode,
    decimals: pchartDefaults.decimals,
    selInstanceDataSource: pchartDefaults.selInstanceDataSource,
    slots: Array.from({ length: PCHART_MAX_SLICES }, (_, i) => emptyPChartSlot(i)),
    rangeKey: pchartDefaults.rangeKey,
    rangeHours: pchartDefaults.rangeHours,
    selInstance: "",
    setStateForValues: "",
    hidden: false,
    alwaysOn: "none"
  };
}
function isScriptNavigatedChart(entry) {
  var _a;
  return entry.card === "cardChart" && entry.scriptNavigation === true && !((_a = entry.navigationAssignment) == null ? void 0 : _a.length);
}
function isScriptNavigatedPower(entry) {
  var _a;
  return entry.card === "cardPower" && entry.scriptNavigation === true && !((_a = entry.navigationAssignment) == null ? void 0 : _a.length);
}
function findChartEntryForScript(entries, scriptPageName) {
  var _a;
  const charts = entries.filter((e) => !!e && e.card === "cardChart");
  return (_a = charts.find((e) => {
    var _a2;
    return e.scriptNavigation === true && ((_a2 = e.scriptName) != null ? _a2 : e.uniqueName) === scriptPageName;
  })) != null ? _a : charts.find((e) => e.uniqueName === scriptPageName);
}
function findPowerEntryForScript(entries, scriptPageName) {
  var _a;
  const powers = entries.filter((e) => !!e && e.card === "cardPower");
  return (_a = powers.find((e) => {
    var _a2;
    return e.scriptNavigation === true && ((_a2 = e.scriptName) != null ? _a2 : e.uniqueName) === scriptPageName;
  })) != null ? _a : powers.find((e) => e.uniqueName === scriptPageName);
}
function dropScriptNavigation(entry) {
  var _a;
  if (entry.card !== "cardChart" && entry.card !== "cardPower" || !entry.scriptNavigation || !((_a = entry.navigationAssignment) == null ? void 0 : _a.length)) {
    return entry;
  }
  const copy = { ...entry };
  delete copy.scriptNavigation;
  return copy;
}
function migrateLegacyCharts(rows, entries) {
  var _a, _b, _c, _d, _e, _f;
  const out = [...entries];
  const messages = [];
  let changed = false;
  for (const row of rows != null ? rows : []) {
    const name = typeof (row == null ? void 0 : row.pageName) === "string" ? row.pageName.trim() : "";
    if (!name) {
      continue;
    }
    if (out.some((e) => e.card === "cardChart" && e.scriptName === name)) {
      continue;
    }
    let uniqueName = name;
    for (let i = 1; out.some((e) => e.uniqueName === uniqueName); i++) {
      uniqueName = `${name}_chart${i === 1 ? "" : i}`;
    }
    if (uniqueName !== name) {
      messages.push(
        `Chart page '${name}': the name is already used by another page, migrated as '${uniqueName}'. The script keeps using '${name}'.`
      );
    }
    const d = chartDefaults;
    out.push({
      card: "cardChart",
      uniqueName,
      scriptName: name,
      scriptNavigation: true,
      headline: (_a = row.headline) != null ? _a : "",
      chartColor: row.chart_color || d.chartColor,
      txtLabelYAchse: (_b = row.txtlabelYAchse) != null ? _b : "",
      selChartType: row.selChartType === "cardLChart" ? "cardLChart" : "cardChart",
      selInstanceDataSource: row.selInstanceDataSource === 1 ? 1 : 0,
      setStateForTicks: (_c = row.setStateForTicks) != null ? _c : "",
      setStateForValues: (_d = row.setStateForValues) != null ? _d : "",
      selInstance: (_e = row.selInstance) != null ? _e : "",
      setStateForDB: (_f = row.setStateForDB) != null ? _f : "",
      rangeHours: row.rangeHours || d.rangeHours,
      maxXAxisTicks: row.maxXAxisTicks || d.maxXAxisTicks,
      factorCardChart: row.factorCardChart || d.factorCardChart,
      maxXAxisLabels: row.maxXAxisLabels || d.maxXAxisLabels,
      hidden: !!row.hiddenByTrigger,
      alwaysOn: row.alwaysOnDisplay ? "always" : "none"
    });
    changed = true;
  }
  return { entries: out, messages, changed };
}
function legacyPowerUnit(state, tableUnit, stateUnits) {
  return state && stateUnits[state] || (typeof tableUnit === "string" && tableUnit !== "" ? tableUnit : "W");
}
function legacyPowerContent(row, stateUnits) {
  const str = (key) => {
    const v = row[key];
    return typeof v === "string" ? v : "";
  };
  const num = (key, def) => {
    const v = row[key];
    return typeof v === "number" ? v : def;
  };
  const slot = (i) => {
    const p = `power${i}_`;
    const useScale = row[`_${p}useColorScale`];
    const scale = [row[`${p}minColorScale`], row[`${p}maxColorScale`], row[`${p}bestColorScale`]];
    const state = str(`${p}state`).trim();
    return {
      icon: str(`${p}icon`),
      iconColor: useScale === false ? str(`${p}iconColor`) : "",
      state,
      valueDecimal: num(`${p}valueDecimal`, 0),
      valueUnit: legacyPowerUnit(state, row[`${p}valueUnit`], stateUnits),
      entityHeadline: str(`${p}entityHeadline`),
      useColorScale: useScale === true && scale.every((s) => typeof s === "number"),
      minColorScale: num(`${p}minColorScale`, 0),
      maxColorScale: num(`${p}maxColorScale`, 1e4),
      bestColorScale: num(`${p}bestColorScale`, 0),
      minSpeedScale: num(`${p}minSpeedScale`, 0),
      maxSpeedScale: num(`${p}maxSpeedScale`, 1e4),
      reverse: row[`${p}reverse`] === true
    };
  };
  const topState = str("power7_state").trim();
  const botState = str("power8_state").trim();
  const internal = row.power8_selInternalCalculation === true;
  const supply = row.power8_selPowerSupply;
  return {
    leftTop: slot(1),
    leftMiddle: slot(2),
    leftBottom: slot(3),
    rightTop: slot(4),
    rightMiddle: slot(5),
    rightBottom: slot(6),
    homeTop: {
      state: topState,
      valueDecimal: num("power7_valueDecimal", 0),
      valueUnit: legacyPowerUnit(topState, row.power7_valueUnit, stateUnits)
    },
    homeBot: {
      selInternalCalculation: internal,
      state: botState,
      selPowerSupply: Array.isArray(supply) ? supply.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 6) : [],
      valueDecimal: num("power8_valueDecimal", 0),
      // the internal sum has no state, its unit is the one selected in the table
      valueUnit: legacyPowerUnit(internal ? "" : botState, row.power8_valueUnit, stateUnits)
    }
  };
}
function legacyPowerStates(rows) {
  const ids = /* @__PURE__ */ new Set();
  for (const row of rows != null ? rows : []) {
    for (let i = 1; i <= 8; i++) {
      const v = row == null ? void 0 : row[`power${i}_state`];
      if (typeof v === "string" && v.trim()) {
        ids.add(v.trim());
      }
    }
  }
  return [...ids];
}
function migrateLegacyPower(rows, entries, stateUnits = {}) {
  const out = [...entries];
  const messages = [];
  let changed = false;
  for (const row of rows != null ? rows : []) {
    const name = typeof (row == null ? void 0 : row.pageName) === "string" ? row.pageName.trim() : "";
    if (!name) {
      continue;
    }
    if (out.some((e) => e.card === "cardPower" && e.scriptName === name)) {
      continue;
    }
    let uniqueName = name;
    for (let i = 1; out.some((e) => e.uniqueName === uniqueName); i++) {
      uniqueName = `${name}_power${i === 1 ? "" : i}`;
    }
    if (uniqueName !== name) {
      messages.push(
        `Power page '${name}': the name is already used by another page, migrated as '${uniqueName}'. The script keeps using '${name}'.`
      );
    }
    out.push({
      card: "cardPower",
      uniqueName,
      scriptName: name,
      scriptNavigation: true,
      headline: typeof row.headline === "string" ? row.headline : "",
      ...legacyPowerContent(row, stateUnits),
      hidden: row.hiddenByTrigger === true,
      alwaysOn: row.alwaysOnDisplay === true ? "always" : "none"
    });
    changed = true;
  }
  return { entries: out, messages, changed };
}
const thermo2SortOrders = ["V", "H", "HM", "VM", "HB", "VB"];
const thermo2MaxCircuits = 8;
const thermo2Defaults = {
  minValue: 15,
  maxValue: 28,
  stepValue: 0.5,
  unit: "\xB0C",
  unit2: "%",
  icon: "thermometer",
  icon2: "water-percent",
  onColor: "#00ff00",
  onColor2: "#ff00ff",
  iconHeatCycleOnColor: "#00ff00",
  iconHeatCycleOffColor: "#888888",
  iconHeatCycleOnColor2: "#0000ff",
  iconHeatCycleOffColor2: "#50508c",
  modeList: ["OFF", "AUTO", "COOL", "HEAT", "ECO", "FAN_ONLY", "DRY"]
};
function emptyThermo2Circuit() {
  return { source: "alias", channelId: "", name: "" };
}
function emptyThermo2Entry(uniqueName) {
  return {
    card: "cardThermo2",
    uniqueName,
    thermoItems: [],
    pageItems: [],
    sortOrder: "V",
    hidden: false,
    alwaysOn: "none"
  };
}
function thermo2CircuitUsable(circuit) {
  var _a, _b, _c;
  if (circuit.source === "states") {
    return !!((_a = circuit.setState) != null ? _a : "").trim() && !!((_b = circuit.actualState) != null ? _b : "").trim();
  }
  return !!((_c = circuit.channelId) != null ? _c : "").trim();
}
function thermo2CircuitLabel(circuit, cooling, objectNames) {
  var _a, _b, _c;
  if (cooling) {
    return ((_a = circuit.name2) != null ? _a : "").trim() || "COOLING";
  }
  const id = circuit.source === "states" ? "" : ((_b = circuit.channelId) != null ? _b : "").trim();
  return ((_c = circuit.name) != null ? _c : "").trim() || id && objectNames[id] || "HEATING";
}
function thermo2ExpandedCircuits(thermoItems, roles, objectNames) {
  const out = [];
  thermoItems.forEach((circuit, stored) => {
    var _a;
    if (!circuit || !thermo2CircuitUsable(circuit)) {
      return;
    }
    out.push({ stored, cooling: false, label: thermo2CircuitLabel(circuit, false, objectNames) });
    if (circuit.source !== "states" && roles[((_a = circuit.channelId) != null ? _a : "").trim()] === "airCondition") {
      out.push({ stored, cooling: true, label: thermo2CircuitLabel(circuit, true, objectNames) });
    }
  });
  return out;
}
function thermo2CircuitNames(entry, roles, objectNames) {
  var _a;
  return thermo2ExpandedCircuits((_a = entry.thermoItems) != null ? _a : [], roles, objectNames).map((c, i) => `${i + 1}: ${c.label}`);
}
const thermoChannelRoles = ["thermostat", "airCondition"];
function emptyThermoEntry(uniqueName) {
  return {
    card: "cardThermo",
    uniqueName,
    headline: "",
    channelId: "",
    hidden: false,
    alwaysOn: "none"
  };
}
function isMediaHeadlineMode(value) {
  return value === "title" || value === "device";
}
const mediaBackends = ["alexa2", "sonos", "spotify-premium", "mpd", "squeezeboxrpc"];
const mediaToolbarItemNames = [
  "reminder",
  "online",
  "speakerList",
  "favoriteList",
  "playList",
  "equalizer",
  "clock",
  "volumePresets",
  "trackList",
  "repeat",
  "crossfade",
  "timer",
  "moveMusic"
];
function isMediaToolbarItem(value) {
  return typeof value === "string" && mediaToolbarItemNames.some((item) => item === value);
}
function mediaToolbarOrder(order, items) {
  const out = [];
  if (Array.isArray(order)) {
    for (const entry of order) {
      if (isMediaToolbarItem(entry) && items.includes(entry) && !out.includes(entry)) {
        out.push(entry);
      }
    }
  }
  return [...out, ...items.filter((item) => !out.includes(item))];
}
function mediaToolbarOrderToStore(order, items) {
  const sorted = mediaToolbarOrder(order, items);
  return sorted.every((item, i) => item === items[i]) ? void 0 : sorted;
}
const mediaOptInToolbarItems = ["timer", "moveMusic"];
function isMediaOptInToolbarItem(item) {
  return item === "timer" || item === "moveMusic";
}
function isMediaToolbarItemOn(item, config) {
  return isMediaOptInToolbarItem(item) ? (config == null ? void 0 : config.enabled) === true : (config == null ? void 0 : config.enabled) !== false;
}
const mediaListKinds = ["speakerList", "playList", "favoriteList"];
const mediaBackendFeatures = {
  alexa2: {
    items: [
      "reminder",
      "online",
      "speakerList",
      "moveMusic",
      "playList",
      "equalizer",
      "clock",
      "volumePresets",
      "repeat",
      "timer"
    ],
    colorOn: [
      "online",
      "speakerList",
      "moveMusic",
      "playList",
      "equalizer",
      "clock",
      "volumePresets",
      "repeat",
      "timer"
    ],
    colorOff: ["reminder", "online", "speakerList", "moveMusic", "repeat"],
    titleColor: false
  },
  sonos: {
    items: [
      "online",
      "speakerList",
      "favoriteList",
      "playList",
      "clock",
      "volumePresets",
      "trackList",
      "repeat",
      "crossfade"
    ],
    colorOn: ["online", "speakerList", "favoriteList", "playList", "clock", "volumePresets", "repeat", "crossfade"],
    colorOff: ["online", "speakerList", "repeat", "crossfade"],
    titleColor: false
  },
  "spotify-premium": {
    items: ["online", "speakerList", "playList", "trackList", "clock", "volumePresets", "repeat"],
    colorOn: ["online", "speakerList", "playList", "clock", "volumePresets", "repeat"],
    colorOff: ["online", "speakerList", "repeat"],
    titleColor: false
  },
  mpd: {
    items: ["online", "repeat", "clock", "volumePresets", "crossfade"],
    colorOn: ["online", "repeat", "clock", "volumePresets"],
    colorOff: ["online", "repeat"],
    titleColor: false
  },
  squeezeboxrpc: {
    items: ["online", "speakerList", "favoriteList", "playList", "clock", "volumePresets", "trackList", "repeat"],
    colorOn: ["online", "speakerList", "favoriteList", "playList", "clock", "volumePresets", "repeat"],
    colorOff: ["online", "speakerList", "repeat"],
    titleColor: true
  }
};
function mediaBackendOf(id) {
  const name = (id != null ? id : "").trim().split(".")[0];
  return mediaBackends.includes(name) ? name : void 0;
}
function parseAlexaPlaylistEntry(entry) {
  const sep = entry.indexOf(".");
  if (sep < 0) {
    return void 0;
  }
  const state = entry.slice(0, sep).trim();
  const label = entry.slice(sep + 1).trim();
  return state && label ? { state, label } : void 0;
}
function findAlexaPlaylistState(stateIds, token) {
  var _a;
  return (_a = stateIds.find((s) => s.split(".").pop() === token)) != null ? _a : stateIds.find((s) => s.includes(token));
}
const mediaPlayerObjectTypes = ["device", "channel", "folder", "state"];
function isMediaPlayerObjectType(value) {
  return typeof value === "string" && mediaPlayerObjectTypes.includes(value);
}
function isMediaBackend(value) {
  return typeof value === "string" && mediaBackends.includes(value);
}
function toMediaPlayerDefinition(value) {
  if (!value || typeof value !== "object") {
    return void 0;
  }
  const entry = { ...value };
  const backend = entry.backend;
  if (!isMediaBackend(backend)) {
    return void 0;
  }
  if (entry.kind === "instance") {
    return { backend, kind: "instance" };
  }
  const { folder, objectType } = entry;
  if (entry.kind === "node" && typeof folder === "string" && folder && !folder.includes(".")) {
    return isMediaPlayerObjectType(objectType) ? { backend, kind: "node", folder, objectType } : void 0;
  }
  return void 0;
}
function parseMediaPlayerDefinitions(json) {
  const list = json && typeof json === "object" && "players" in json ? json.players : void 0;
  const result = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const def = toMediaPlayerDefinition(raw);
    if (def && !result.some((d) => d.backend === def.backend)) {
      result.push(def);
    }
  }
  return result;
}
const mediaPlayerDefinitions = parseMediaPlayerDefinitions(import_media_players.default);
function mediaPlayerDefinitionOf(backend) {
  return backend ? mediaPlayerDefinitions.find((d) => d.backend === backend) : void 0;
}
function isSelectableMediaPlayer(id, type) {
  const parts = id.trim().split(".");
  const def = mediaPlayerDefinitionOf(mediaBackendOf(id));
  if (!def || parts.length < 2 || !/^\d+$/.test(parts[1])) {
    return false;
  }
  if (def.kind === "instance") {
    return parts.slice(2).every((part) => part !== "");
  }
  return parts.length === 4 && parts[2] === def.folder && parts[3] !== "" && (type === void 0 || type === def.objectType);
}
function mediaPlayerIdOf(id) {
  const def = mediaPlayerDefinitionOf(mediaBackendOf(id));
  if ((def == null ? void 0 : def.kind) === "instance") {
    return id.trim().split(".").slice(0, 2).join(".");
  }
  return id;
}
const mediaVolumeDefaults = { minValue: 0, maxValue: 100 };
const SENDTO_GET_MEDIA_PLAYER_COMMAND = "getMediaPlayer";
function emptyMediaEntry(uniqueName) {
  return {
    card: "cardMedia",
    uniqueName,
    mediaId: "",
    pageItems: [],
    hidden: false,
    alwaysOn: "none"
  };
}
function mediaVisibleToolbarItems(entry, backend) {
  return mediaToolbarOrder(entry.toolbarOrder, mediaBackendFeatures[backend].items).filter(
    (item) => {
      var _a, _b;
      return item === "volumePresets" ? ((_a = entry.volumePresets) != null ? _a : []).length > 0 : isMediaToolbarItemOn(item, (_b = entry.toolbar) == null ? void 0 : _b[item]);
    }
  );
}
const trashItemCount = 6;
const trashItemColors = ["#3c3fff", "#fffd77", "#d2d2d2", "#de8900", "#d2d2d2", "#d2d2d2"];
function normalizeTrashItems(items) {
  const stored = Array.isArray(items) ? items : [];
  return Array.from({ length: trashItemCount }, (_, i) => {
    var _a, _b, _c, _d;
    const item = stored.length > i ? stored[i] : {};
    return {
      textTrash: (_a = item.textTrash) != null ? _a : "",
      customTrash: (_b = item.customTrash) != null ? _b : "",
      iconColor: (_c = item.iconColor) != null ? _c : trashItemColors[i],
      icon: (_d = item.icon) != null ? _d : ""
    };
  });
}
const pageLinkCard = "pageLink";
function isPageLinkEntry(entry) {
  return !!entry && entry.card === pageLinkCard;
}
function pageLinkProblem(link, entries) {
  const target = link.target ? entries.find((e) => e && e.uniqueName === link.target) : void 0;
  if (!target) {
    return "missing";
  }
  return isPageLinkEntry(target) ? "link" : void 0;
}
function resolvePageLinks(entries) {
  const result = [];
  const unresolved = [];
  for (const entry of entries) {
    if (!entry) {
      continue;
    }
    if (!isPageLinkEntry(entry)) {
      result.push(entry);
      continue;
    }
    const target = entries.find((e) => e && e.uniqueName === entry.target);
    if (!target || isPageLinkEntry(target)) {
      unresolved.push({
        uniqueName: entry.uniqueName,
        target: entry.target,
        problem: target ? "link" : "missing"
      });
      continue;
    }
    const copy = structuredClone(target);
    copy.uniqueName = entry.uniqueName;
    copy.headline = entry.headline || target.headline || target.uniqueName;
    copy.hidden = entry.hidden;
    copy.alwaysOn = entry.alwaysOn;
    copy.navigationAssignment = entry.navigationAssignment ? structuredClone(entry.navigationAssignment) : void 0;
    copy.isMainPage = !!entry.isMainPage;
    if (isHeadlineFont(entry.headlineFont)) {
      copy.headlineFont = entry.headlineFont;
    }
    if (copy.card === "cardThermo2" && entry.defaultCircuit !== void 0) {
      copy.defaultCircuit = entry.defaultCircuit;
    }
    if (copy.card === "cardChart" || copy.card === "cardPower") {
      copy.scriptNavigation = false;
      delete copy.scriptName;
    }
    result.push(copy);
  }
  return { entries: result, unresolved };
}
function isMainPageEntry(entry) {
  return "isMainPage" in entry && !!entry.isMainPage;
}
const panelStatusStates = {
  0: "offline",
  // Panel ist offline, keine belegbare Verbindung zum Adapter
  1: "initializing",
  // Panel Objekt initialisiert. Nur im Startup / Skriptübertragung
  2: "connecting",
  // Panel baut mqtt-Verbindung auf. Nur im Startup / Skriptübertragung
  3: "connected",
  // Panel hat mqtt-Verbindung aufgebaut, aber noch kein Online-Status. Nur im Startup / Skriptübertragung
  4: "online",
  // Panel TFT hat sich gemeldet und ist online
  5: "flashing",
  // Panel wird geflasht
  6: "error",
  // Panel hat einen Fehler gemeldet (z.B. Verbindungsfehler, Fehler beim Flashen, etc.)
  7: "setup",
  // Panel befindet sich im Einrichtungsmodus
  8: "deactivated"
  // Panel ist per cmd.activated deaktiviert
};
const panelStatusColors = {
  offline: "#9E9E9E",
  initializing: "#9E9E9E",
  connecting: "#03A9F4",
  connected: "#2196F3",
  online: "#4CAF50",
  flashing: "#FFC107",
  setup: "#d99800",
  error: "#F44336",
  // Violett: der einzige Status, den der Anwender selbst setzt - hebt sich von allen anderen ab
  deactivated: "#AB47BC"
};
const panelStatusTranslationKeys = {
  offline: "Panel_status_offline",
  initializing: "Panel_status_initializing",
  connecting: "Panel_status_connecting",
  connected: "Panel_status_connected",
  online: "Panel_status_online",
  flashing: "Panel_status_flashing",
  setup: "Panel_status_setup",
  error: "Panel_status_error",
  deactivated: "Panel_status_deactivated"
};
function reversePanelStatusStates(value) {
  const reversed = {};
  for (const key in panelStatusStates) {
    if (Object.prototype.hasOwnProperty.call(panelStatusStates, key)) {
      const value2 = panelStatusStates[key];
      reversed[value2] = parseInt(key, 10);
    }
  }
  return reversed[value];
}
const requiredScriptDataPoints = {
  airCondition: {
    name: "airCondition",
    description: "Not everything for every card",
    data: {
      ACTUAL: {
        role: "value.temperature",
        type: "number",
        required: false,
        writeable: false,
        trigger: true
      },
      SET: { role: "level.temperature", type: "number", useKey: true, required: true, writeable: true },
      SET2: { role: "level.temperature", type: "number", useKey: true, required: false, writeable: true },
      BOOST: {
        role: ["switch.mode.boost", "switch.boost"],
        type: "boolean",
        required: false,
        writeable: true,
        trigger: true
      },
      ERROR: { role: "indicator.error", type: "boolean", required: false, writeable: false, trigger: true },
      HUMIDITY: { role: "value.humidity", type: "number", required: false, writeable: false, trigger: true },
      MAINTAIN: {
        role: "indicator.maintenance",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true
      },
      MODE: {
        role: "value.mode.airconditioner",
        type: ["number", "string"],
        required: false,
        writeable: false,
        trigger: true,
        description: `0: OFF, 1: AUTO, 2: COOL, 3: HEAT, 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.  (alternative type: 'string' for direct display) iif missed pick ModeSet -`
      },
      MODESET: {
        role: "level.mode.airconditioner",
        type: ["number"],
        required: false,
        writeable: true,
        trigger: true,
        description: `0: OFF, 1: COOL, 2: HEAT, 3: AUTO,//soweit eingebaut 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.`
      },
      POWER: {
        role: "switch",
        type: "boolean",
        required: false,
        writeable: true,
        description: "use MODE for on/off"
      },
      SPEED: { role: "level.mode.fan", type: "number", required: false, writeable: true, trigger: true },
      SWING: { role: "level.mode.swing", type: "number", required: false, writeable: true, trigger: true },
      SWING2: { role: "switch.mode.swing", type: "boolean", required: false, writeable: true, trigger: true },
      UNREACH: {
        role: "indicator.maintenance.unreach",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: ""
      }
    }
  },
  battery: {
    updatedVersion: true,
    name: "battery",
    description: "Hausakku / Speicher: Symbol nach Ladestand, Farbe nach Laden / Entladen",
    data: {
      ACTUAL: {
        role: "value.battery",
        type: "number",
        required: true,
        writeable: false,
        trigger: true,
        description: "Ladestand in %"
      },
      POWER: {
        role: "value.power",
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        description: "Lade-/Entladeleistung: negativ = laden, positiv = entladen, 0 = weder noch. Liefert das Ger\xE4t es andersherum, im Alias umdrehen."
      }
    }
  },
  blind: {
    updatedVersion: true,
    name: "blind",
    description: "",
    data: {
      ACTUAL: {
        role: ["value.blind", "level.blind"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "level.blind", type: "number", required: true, writeable: true },
      CLOSE: { role: "button.close.blind", type: "boolean", required: true, writeable: true },
      OPEN: { role: "button.open.blind", type: "boolean", required: true, writeable: true },
      STOP: { role: "button.stop.blind", type: "boolean", required: true, writeable: true },
      TILT_ACTUAL: {
        role: ["level.tilt", "value.tilt"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true
      },
      TILT_SET: { role: "level.tilt", type: "number", required: false, writeable: true },
      TILT_CLOSE: { role: "button.close.tilt", type: "boolean", required: false, writeable: true },
      TILT_OPEN: { role: "button.open.tilt", type: "boolean", required: false, writeable: true },
      TILT_STOP: { role: "button.stop.tilt", type: "boolean", required: false, writeable: true }
    }
  },
  button: {
    updatedVersion: true,
    name: "button",
    description: "Switch",
    data: {
      SET: { role: "button", type: "boolean", required: true, writeable: true }
    }
  },
  ct: {
    updatedVersion: true,
    name: "ct",
    description: "f\xFCr Lampen die das wei\xDFe Licht zwischen kalt und warm \xE4ndern k\xF6nnen",
    data: {
      DIMMER: { role: "level.dimmer", type: "number", required: true, trigger: true, writeable: true },
      ON: { role: "switch.light", type: "boolean", required: true, writeable: true },
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "ON"
      },
      TEMPERATURE: {
        role: "level.color.temperature",
        type: "number",
        required: true,
        writeable: true,
        trigger: true
      }
    }
  },
  dimmer: {
    updatedVersion: true,
    name: "dimmer",
    description: "Licht ein- / ausschalten und dimmen",
    data: {
      SET: { role: "level.dimmer", type: "number", required: true, writeable: true },
      ACTUAL: {
        role: ["value.dimmer", "level.dimmer"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      ON_SET: { role: "switch.light", type: "boolean", required: true, writeable: true },
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "ON_SET"
      }
    }
  },
  door: {
    name: "door",
    description: "",
    data: {
      ACTUAL: { role: "sensor.door", type: "boolean", required: true, writeable: false, trigger: true },
      BUTTONTEXT: { role: ["state", "text"], type: "string", required: false, writeable: false, trigger: true }
    }
  },
  gate: {
    name: "gate",
    description: "",
    data: {
      ACTUAL: {
        role: ["value.blind", "sensor.gate", "value.gate"],
        type: ["number", "boolean"],
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "switch.gate", type: "boolean", required: true, writeable: true, trigger: true },
      STOP: { role: "button.stop", type: "boolean", required: false, writeable: true, trigger: true }
    }
  },
  hue: {
    updatedVersion: true,
    name: "hue",
    description: "",
    data: {
      DIMMER: { role: "level.dimmer", type: "number", required: true, trigger: true, writeable: true },
      ON: { role: "switch.light", type: "boolean", required: true, writeable: true },
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "ON"
      },
      TEMPERATURE: {
        role: "level.color.temperature",
        type: "number",
        required: false,
        writeable: true,
        trigger: true
      },
      HUE: { role: "level.color.hue", type: "number", required: true, writeable: true, trigger: true }
    }
  },
  humidity: {
    updatedVersion: true,
    name: "humidity",
    description: "",
    data: { ACTUAL: { role: "value.humidity", type: "number", required: true, writeable: false, trigger: true } }
  },
  info: {
    updatedVersion: true,
    name: "info",
    description: "Universal Datenpunkt f\xFCr diverse Anwendungen",
    data: {
      ACTUAL: {
        role: "state",
        type: ["string", "number", "boolean", "mixed"],
        required: true,
        writeable: false,
        useKey: true,
        trigger: true
      },
      COLORDEC: {
        role: "value.rgb",
        type: "number",
        required: false,
        writeable: false,
        useKey: true,
        trigger: true
      },
      BUTTONTEXT: {
        role: ["text"],
        type: "string",
        required: false,
        writeable: false,
        useKey: true,
        trigger: true
      },
      USERICON: { role: "state", type: "string", required: false, writeable: false, useKey: true, trigger: true }
    }
  },
  light: {
    updatedVersion: true,
    name: "light",
    description: "ein Lichtschalter",
    data: {
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: true,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "switch.light", type: "boolean", required: true, writeable: true },
      BUTTONTEXT: { role: "text", type: "string", required: false, writeable: false, trigger: true }
    }
  },
  lock: {
    name: "lock",
    description: "T\xFCrschloss",
    data: {
      ACTUAL: {
        role: ["state", "sensor.lock"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      OPEN: { role: "button", type: "boolean", required: false, writeable: true },
      SET: { role: "switch.lock", type: "boolean", required: true, writeable: true }
    }
  },
  media: {
    updatedVersion: true,
    name: "media",
    description: "Medienwiedergabe (Play, Pause, Stop, Next, Previous)",
    data: {
      STATE: {
        role: "media.state",
        type: "boolean",
        required: true,
        writeable: false,
        trigger: true,
        description: "True if playing, false if paused/stopped. If the media device supports more states, use read funtion to convert it to true/false."
      }
    }
  },
  motion: {
    updatedVersion: true,
    name: "motion",
    description: "Status of the motion sensor or presence detector (motion or presence detected)",
    data: { ACTUAL: { role: "sensor.motion", type: "boolean", required: true, writeable: false, trigger: true } }
  },
  rgb: {
    updatedVersion: true,
    name: "rgb",
    description: "Farblicht mit einzelnen Farbkan\xE4len",
    data: {
      RED: { role: "level.color.red", type: "number", required: true, writeable: true, trigger: true },
      GREEN: { role: "level.color.green", type: "number", required: true, writeable: true, trigger: true },
      BLUE: { role: "level.color.blue", type: "number", required: true, writeable: true, trigger: true },
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true
      },
      ON: { role: "switch.light", type: "boolean", required: true, writeable: true },
      DIMMER: { role: "level.dimmer", type: "number", required: false, writeable: true, trigger: true },
      TEMPERATURE: {
        role: "level.color.temperature",
        type: "number",
        required: false,
        writeable: true,
        trigger: true
      }
    }
  },
  rgbSingle: {
    updatedVersion: true,
    name: "rgbSingle",
    description: "Farblicht ohne Farbkan\xE4le",
    data: {
      RGB: { role: "level.color.rgb", type: "string", required: true, writeable: true, trigger: true },
      ON: { role: "switch.light", type: "boolean", required: true, writeable: true },
      DIMMER: { role: "level.dimmer", type: "number", required: false, writeable: true, trigger: true },
      TEMPERATURE: {
        role: "level.color.temperature",
        type: "number",
        required: false,
        writeable: true,
        trigger: true
      },
      ON_ACTUAL: {
        role: ["sensor.light", "switch.light"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "ON"
      }
    }
  },
  select: {
    updatedVersion: true,
    name: "select",
    description: "Auswahlbox",
    data: {
      ACTUAL: {
        role: ["value.mode.select"],
        type: ["number", "string"],
        required: true,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: {
        role: "level.mode.select",
        type: ["number", "string"],
        required: true,
        writeable: true,
        trigger: true
      }
    }
  },
  slider: {
    updatedVersion: true,
    name: "slider",
    description: "Slider to set a numerical value",
    data: {
      SET: { role: "level", type: "number", required: true, writeable: true, useKey: true },
      ACTUAL: {
        role: ["value", "level"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET",
        useKey: true
      },
      SET2: { role: "level", type: "number", required: false, writeable: true, useKey: true },
      ACTUAL2: {
        role: ["value", "level"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET2",
        useKey: true
      },
      SET3: { role: "level", type: "number", required: false, writeable: true, useKey: true },
      ACTUAL3: {
        role: ["value", "level"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET3",
        useKey: true
      }
    }
  },
  socket: {
    updatedVersion: true,
    name: "socket",
    description: "Steckdosen, Schalter, Relais, usw. alles was man mit true/false steuern kann",
    data: {
      ACTUAL: {
        role: "sensor.switch",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "switch", type: "boolean", required: true, writeable: true },
      BUTTONTEXT: { role: ["state", "text"], type: "string", required: false, writeable: false, trigger: true }
    }
  },
  temperature: {
    updatedVersion: true,
    name: "temperature",
    description: "",
    data: {
      ACTUAL: { role: "value.temperature", type: "number", required: true, writeable: false, trigger: true }
    }
  },
  thermostat: {
    name: "thermostat",
    description: "",
    data: {
      ACTUAL: {
        role: "value.temperature",
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "level.temperature", type: "number", required: true, writeable: true },
      MODE: {
        role: "value.mode.thermostat",
        type: ["number", "string"],
        required: false,
        writeable: false,
        trigger: true,
        description: `0: OFF, 1: AUTO, 2: COOL, 3: HEAT, 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.  (alternative type: 'string' for direct display) iif missed pick ModeSet -`
      },
      MODESET: {
        role: "level.mode.thermostat",
        type: ["number"],
        required: false,
        writeable: true,
        trigger: true,
        description: `0: OFF, 1: COOL, 2: HEAT, 3: AUTO,//soweit eingebaut 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.`
      },
      BOOST: {
        role: ["switch.mode.boost", "switch.boost"],
        type: "boolean",
        required: false,
        writeable: true,
        trigger: true
      },
      ERROR: {
        role: "indicator.error",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      },
      LOWBAT: {
        role: "indicator.maintenance.lowbat",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: ""
      },
      UNREACH: {
        role: "indicator.maintenance.unreach",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: ""
      },
      HUMIDITY: { role: "value.humidity", type: "number", required: false, writeable: false, trigger: true },
      MAINTAIN: {
        role: "indicator.maintenance",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      },
      PARTY: {
        role: "switch.mode.party",
        type: "boolean",
        required: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      },
      POWER: { role: "switch.power", type: "boolean", required: false, writeable: true, trigger: true },
      VACATION: {
        role: "state",
        type: "boolean",
        useKey: true,
        required: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      },
      WINDOWOPEN: {
        role: ["sensor.window"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true
      },
      WORKING: {
        role: "indicator.working",
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      },
      USERICON: {
        role: "state",
        type: "string",
        useKey: true,
        required: false,
        writeable: false,
        trigger: true,
        description: "Not supported in cardThermo2"
      }
    }
  },
  timeTable: {
    updatedVersion: true,
    name: "timeTable",
    description: "Time table for the Departure (Fahrplan Adapter)",
    data: {
      noNeed: {
        role: "state",
        type: "string",
        required: false,
        description: "Just use the template for this - ask TT-Tom :)"
      }
    }
  },
  volume: {
    updatedVersion: true,
    name: "volume",
    description: "",
    data: {
      ACTUAL: {
        role: ["value.volume", "level.volume"],
        type: "number",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      SET: { role: "level.volume", type: "number", required: true, writeable: true },
      MUTE: { role: "media.mute", type: "boolean", required: false, writeable: true, trigger: true }
    }
  },
  warning: {
    name: "warning",
    description: "",
    data: {
      INFO: { role: "weather.title", type: "string", required: true, writeable: false, trigger: true },
      LEVEL: { role: "value.warning", type: "number", required: true, writeable: false, trigger: true },
      TITLE: { role: "weather.title.short", type: "string", required: true, writeable: false, trigger: true }
    }
  },
  window: {
    updatedVersion: true,
    name: "window",
    description: "",
    data: {
      ACTUAL: { role: "sensor.window", type: "boolean", required: true, writeable: false, trigger: true },
      BUTTONTEXT: { role: ["state", "text"], type: "string", required: false, writeable: false }
    }
  },
  "level.mode.fan": {
    name: "fan",
    description: "",
    data: {
      ACTUAL: {
        role: ["sensor.switch", "state"],
        type: "boolean",
        required: false,
        writeable: false,
        trigger: true,
        alternate: "SET"
      },
      MODE: { role: "level.mode.fan", type: "number", required: false, writeable: true, trigger: true },
      SET: { role: "switch", type: "boolean", required: true, writeable: true },
      SPEED: { role: "level.speed", type: "number", required: true, writeable: true, trigger: true }
    }
  },
  "level.timer": {
    name: "level.timer",
    description: "Ein countdown Timer (intern/extern) oder eine Uhrzeit (extern)",
    data: {
      ACTUAL: {
        role: ["value.timer", "level.timer", "date"],
        type: "number",
        required: false,
        trigger: true,
        writeable: false,
        description: "Wird angezeigt. Timer: Restzeit in Sekunden (Einheit `ms`: Millisekunden), Liste HH:MM:SS. Wecker (Rolle `date`): Zeitstempel in ms, Anzeige HH:MM. Ohne ACTUAL z\xE4hlt der Adapter selbst. Einzelheiten: [Timer-Popup](popupTimer)"
      },
      SET: {
        role: ["level.timer", "date"],
        type: "number",
        required: false,
        writeable: true,
        description: "Ziel f\xFCr eine im Popup eingestellte Zeit, gleiche Einheit wie ACTUAL; Wecker: n\xE4chster Zeitpunkt der Uhrzeit als Zeitstempel in ms. Beim internen Timer stellt ein Wert von au\xDFen die Zeit, 0 bricht ab."
      },
      STATE: {
        role: "button",
        type: "boolean",
        required: false,
        writeable: true,
        description: "Wird `true`, wenn ein interner Timer abl\xE4uft und wenn **Fertig** gedr\xFCckt wird \u2013 nie bei Abbrechen oder L\xF6schen."
      },
      STATUS: {
        role: "level.mode",
        type: "number",
        required: false,
        trigger: true,
        writeable: true,
        description: "0: aus, 1: Pause, 2: l\xE4uft. Bei externem Timer und Wecker n\xF6tig f\xFCr Start, Pause und An/Aus; beim internen Timer auch von au\xDFen (2 startet, 1 pausiert, 0 bricht ab), der Adapter spiegelt seinen Zustand hinein."
      }
    }
  },
  "sensor.alarm.flood": {
    name: "sensor.alarm.flood",
    description: "Sensor f\xFCr Hochwasser",
    data: {
      ACTUAL: { role: "sensor.alarm.flood", type: "boolean", required: true, writeable: false, trigger: true }
    }
  },
  "value.humidity": {
    updatedVersion: true,
    name: "humidity",
    description: "",
    data: { ACTUAL: { role: "value.humidity", type: "number", required: true, writeable: false, trigger: true } }
  },
  "value.temperature": {
    updatedVersion: true,
    name: "value.temperature",
    description: "",
    data: {
      ACTUAL: { role: "value.temperature", type: "number", required: true, writeable: false, trigger: true }
    }
  }
};
const CHANNEL_ROLES_LIST = Object.keys(requiredScriptDataPoints);
function isIconColorScaleElement(x) {
  if (typeof x !== "object" || x === null) {
    return false;
  }
  const v = x;
  if (!Number.isFinite(v.val_min)) {
    return false;
  }
  if (!Number.isFinite(v.val_max)) {
    return false;
  }
  if (v.val_best != null && !Number.isFinite(v.val_best)) {
    return false;
  }
  if (v.log10 != null && v.log10 !== "max" && v.log10 !== "min") {
    return false;
  }
  if (v.mode != null && v.mode !== "mixed" && v.mode !== "hue" && v.mode !== "cie" && v.mode !== "triGrad" && v.mode !== "triGradAnchor" && v.mode !== "quadriGrad" && v.mode !== "quadriGradAnchor") {
    return false;
  }
  if (v.color_best != null && !import_Color.Color.isRGB(v.color_best) && !import_Color.Color.isScriptRGB(v.color_best)) {
    return false;
  }
  return true;
}
const BUTTON_NAVIGATION_TARGETS = ["next", "prev", "home", "parent"];
function isButtonNavigationTarget(value) {
  return typeof value === "string" && BUTTON_NAVIGATION_TARGETS.some((t) => t === value);
}
const ADMIN_BUTTON_MODES = [
  "page",
  "navigation",
  "screensaver",
  "switch",
  "button",
  "buttonOnDelayOff",
  "buttonOffDelayOn",
  "buttonDelayOn",
  "buttonDelayOff"
];
const ADMIN_BUTTON_STATE_MODES = [
  "switch",
  "button",
  "buttonOnDelayOff",
  "buttonOffDelayOn",
  "buttonDelayOn",
  "buttonDelayOff"
];
const ADMIN_BUTTON_DELAY_MODES = [
  "buttonOnDelayOff",
  "buttonOffDelayOn",
  "buttonDelayOn",
  "buttonDelayOff"
];
const ADMIN_BUTTON_DEFAULT_DELAY = 0.25;
const ADMIN_BUTTON_MIN_DELAY = 1e-3;
const ADMIN_BUTTON_MAX_DELAY = 2147483;
const BUTTON_DOUBLE_PRESS_WINDOW_MS = 500;
const SENDTO_CONVERT_SCRIPT_COMMAND = "convertScriptToAdmin";
const CONVERT_GLOBAL_DECISIONS = ["keepAdmin", "takeScript", "skip"];
const CONVERT_GLOBAL_DEFAULT_DECISION = "keepAdmin";
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ADAPTER_NAME,
  ADMIN_BUTTON_DEFAULT_DELAY,
  ADMIN_BUTTON_DELAY_MODES,
  ADMIN_BUTTON_MAX_DELAY,
  ADMIN_BUTTON_MIN_DELAY,
  ADMIN_BUTTON_MODES,
  ADMIN_BUTTON_STATE_MODES,
  ALL_PANELS_SPECIAL_ID,
  BUTTON_DOUBLE_PRESS_WINDOW_MS,
  BUTTON_NAVIGATION_TARGETS,
  CHANNEL_ROLES_LIST,
  CONVERT_GLOBAL_DECISIONS,
  CONVERT_GLOBAL_DEFAULT_DECISION,
  HMI_FONTS,
  HMI_TEXT_SIZES,
  PCHART_CUSTOM_HOURS_DEFAULT,
  PCHART_MAX_SLICES,
  PCHART_SOURCE_SCRIPT,
  PCHART_SOURCE_SLOTS,
  SAVE_PANEL_NAVIGATION_COMMAND,
  SENDTO_CONVERT_SCRIPT_COMMAND,
  SENDTO_GET_MEDIA_PLAYER_COMMAND,
  SENDTO_GET_PAGES_All_COMMAND,
  SENDTO_GET_PAGES_COMMAND,
  SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND,
  SENDTO_GET_PANELS_COMMAND,
  SENDTO_GET_PANEL_NAVIGATION_COMMAND,
  SENDTO_GET_WEATHER_ENTITY_COMMAND,
  alexaShowsAlarm,
  assignMissingItemIds,
  chartDefaults,
  checkClockTimerPatterns,
  clockTimerChannels,
  clockTimerItemChoice,
  clockTimerSource,
  clockTimerUsesAlexa,
  clockTimerUsesPageItem,
  clockTimerUsesSlots,
  conditionExpressionText,
  conditionValueText,
  copyAlexaTimerConfig,
  dropScriptNavigation,
  emptyChannelValueConfig,
  emptyChartEntry,
  emptyMediaEntry,
  emptyPChartEntry,
  emptyPChartSlot,
  emptyPowerSlot,
  emptyScreensaverEntry,
  emptyThermo2Circuit,
  emptyThermo2Entry,
  emptyThermoEntry,
  findAlexaPlaylistState,
  findChartEntryForScript,
  findPowerEntryForScript,
  formatEntryNumber,
  hardwarePanelModels,
  headlineFontOf,
  headlineFonts,
  isAlexaTimerComplete,
  isAlexaTimerConfig,
  isAsciiOnlyTextSize,
  isButtonNavigationTarget,
  isClockTimerComplete,
  isClockTimerSourceItem,
  isCountdownChannel,
  isHardwarePanelModel,
  isHeadlineFont,
  isHexColor,
  isHmiTextSize,
  isIconColorScaleElement,
  isIconTextSize,
  isLongPressCard,
  isMainPageEntry,
  isMediaBackend,
  isMediaHeadlineMode,
  isMediaOptInToolbarItem,
  isMediaToolbarItem,
  isMediaToolbarItemOn,
  isNameOnlyPopupTitle,
  isPChartRangeKey,
  isPageLinkEntry,
  isPanelModel,
  isRawItemFormat,
  isRawItemObject,
  isScreensaverPopupChannelRole,
  isScriptNavigatedChart,
  isScriptNavigatedPower,
  isScrollCard,
  isSelectableMediaPlayer,
  isWebPanelModel,
  legacyPowerStates,
  loadClockTimerChannels,
  longPressCards,
  mainPageName,
  mediaBackendFeatures,
  mediaBackendOf,
  mediaBackends,
  mediaListKinds,
  mediaOptInToolbarItems,
  mediaPlayerDefinitionOf,
  mediaPlayerDefinitions,
  mediaPlayerIdOf,
  mediaToolbarItemNames,
  mediaToolbarOrder,
  mediaToolbarOrderToStore,
  mediaVisibleToolbarItems,
  mediaVolumeDefaults,
  menuCardGridColumns,
  menuCardItemLimits,
  migrateLegacyCharts,
  migrateLegacyPower,
  migrateScreensaverNotify,
  nameIsPopupTitleCards,
  navigationErrorPageName,
  newItemId,
  newScreensaverNotifyId,
  normalizeChannelId,
  normalizeScreensaverEntry,
  normalizeScrollFields,
  normalizeTrashItems,
  normalizeWeatherEntity,
  pageItemRawFormat,
  pageLinkCard,
  pageLinkProblem,
  panelModels,
  panelStatusColors,
  panelStatusStates,
  panelStatusTranslationKeys,
  parseAlexaPlaylistEntry,
  parseMediaPlayerDefinitions,
  pchartDefaults,
  pchartRangeKeys,
  rawItemCondition,
  rawItemFormats,
  rawItemLabel,
  requiredScriptDataPoints,
  resolvePageLinks,
  resolveRange,
  reversePanelStatusStates,
  screensaverAddWeatherItems,
  screensaverAlternateItems,
  screensaverAreas,
  screensaverBottomWeatherKeys,
  screensaverCardOfMode,
  screensaverChannelIdOf,
  screensaverDateFormats,
  screensaverItemCondition,
  screensaverItemFields,
  screensaverItemHasIconFont,
  screensaverItemHasShowText,
  screensaverItemSource,
  screensaverMaxEntries,
  screensaverMigrateWeatherItems,
  screensaverModes,
  screensaverNotifyDefaultBuzzer,
  screensaverNotifyLines,
  screensaverNotifyOfEntry,
  screensaverPlaceWeatherItems,
  screensaverRemoveWeatherItem,
  screensaverSlotLimits,
  screensaverTargetPage,
  screensaverWeatherAdapterOf,
  screensaverWeatherAdapters,
  screensaverWeatherItemInAll,
  screensaverWeatherItemKeys,
  screensaverWeatherItemLabel,
  screensaverWeatherItemsOfAdapter,
  screensaverWeatherItemsOn,
  screensaverWeatherKeyOf,
  screensaverWeatherOptInKeys,
  scrollAutoTimingDefault,
  scrollCards,
  scrollHalfCards,
  serviceNodeName,
  servicePageName,
  shortStateLabel,
  stateRefNodeId,
  thermo2CircuitLabel,
  thermo2CircuitNames,
  thermo2CircuitUsable,
  thermo2Defaults,
  thermo2ExpandedCircuits,
  thermo2MaxCircuits,
  thermo2SortOrders,
  thermoChannelRoles,
  toMediaPlayerDefinition,
  trashItemCount,
  trashTemplateLabels,
  webPanelButtonsDefault
});
//# sourceMappingURL=adminShareConfig.js.map
