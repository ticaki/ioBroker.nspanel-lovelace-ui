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
var admin_exports = {};
__export(admin_exports, {
  AdminConfiguration: () => AdminConfiguration,
  ITEM_MESSAGE_REPEAT_MS: () => ITEM_MESSAGE_REPEAT_MS,
  adminScreensaverMessage: () => adminScreensaverMessage,
  alarmButtonData: () => alarmButtonData,
  buildMediaScriptPage: () => buildMediaScriptPage,
  buildThermo2ScriptPage: () => buildThermo2ScriptPage,
  buildThermoScriptPage: () => buildThermoScriptPage,
  dataForcardTrash: () => dataForcardTrash,
  isNewItemMessage: () => isNewItemMessage,
  navigationTargetProblem: () => navigationTargetProblem,
  panelLabel: () => panelLabel,
  qrUsesPassword: () => qrUsesPassword
});
module.exports = __toCommonJS(admin_exports);
var import_config_manager = require("../classes/config-manager");
var import_admin_screensaver = require("./admin-screensaver");
var import_Color = require("../const/Color");
var import_default_pages = require("../const/default-pages");
var import_pageThermo2 = require("../pages/pageThermo2");
var import_pageMedia = require("../pages/pageMedia");
var import_library = require("../controller/library");
var import_system_templates = require("../templates/system-templates");
var ShareConfig = __toESM(require("../types/adminShareConfig"));
var import_adminShareConfig = require("../types/adminShareConfig");
var import_function_and_const = require("../types/function-and-const");
var import_credentials = require("../credentials");
var import_pageChart = require("../pages/pageChart");
var import_pageChartPie = require("../pages/pageChartPie");
var import_pagePower = require("../pages/pagePower");
var import_navigation_overrides = require("./navigation-overrides");
const systemNavigationNodeNames = new Set(
  import_system_templates.systemNavigation.filter((node) => node != null).map((node) => node.name)
);
function resolveNavigationTarget(name) {
  return name === ShareConfig.servicePageName ? ShareConfig.serviceNodeName : name;
}
function belongsToPanel(option, page) {
  var _a;
  return option.navigation.some((b) => b && b.name === page.uniqueID) || (0, import_admin_screensaver.isScreensaverPage)(page) || !!((_a = option.generatedPageIds) == null ? void 0 : _a.includes(page.uniqueID));
}
function navigationTargetProblem(option, target) {
  if (target === void 0 || systemNavigationNodeNames.has(target) || target === ShareConfig.screensaverTargetPage) {
    return void 0;
  }
  const node = option.navigation.find((b) => (b == null ? void 0 : b.name) === target);
  if (!node) {
    return "not found";
  }
  if (!option.pages.some((p) => p && p.uniqueID === node.page)) {
    return "has no page (script page dropped or admin page missing)";
  }
  return void 0;
}
function panelLabel(option) {
  return option.friendlyName || option.name;
}
function adminScreensaverMessage(entry, option) {
  const replacesScript = option.withoutScript !== true && option.pages.some((p) => (0, import_admin_screensaver.isScreensaverPage)(p));
  return `Screensaver '${entry.name}' (${entry.mode}) from the admin configuration ${replacesScript ? "replaces the script screensaver of" : "is used by"} panel '${panelLabel(option)}'`;
}
function shallowDescribe(value) {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return `Array(${value.length})`;
  }
  if (typeof value === "object") {
    const obj = value;
    const keys = Object.keys(obj);
    const entries = keys.map((k) => {
      const v = obj[k];
      if (Array.isArray(v)) {
        return `${k}: Array(${v.length})`;
      }
      if (v !== null && typeof v === "object") {
        return `${k}: {${Object.keys(v).join(", ")}}`;
      }
      return `${k}: ${JSON.stringify(v)}`;
    });
    return `{ ${entries.join(", ")} }`;
  }
  return JSON.stringify(value);
}
const ITEM_MESSAGE_REPEAT_MS = 6e4;
const loggedItemMessages = /* @__PURE__ */ new Map();
function isNewItemMessage(text, now, logged = loggedItemMessages) {
  for (const [key, time] of logged) {
    if (now - time >= ITEM_MESSAGE_REPEAT_MS) {
      logged.delete(key);
    }
  }
  if (logged.has(text)) {
    return false;
  }
  logged.set(text, now);
  return true;
}
class AdminConfiguration extends import_library.BaseClass {
  pageConfig = [];
  /** shared by everything a run of {@link processentrys} builds, deleted at its end */
  manager;
  getManager() {
    var _a;
    (_a = this.manager) != null ? _a : this.manager = new import_config_manager.ConfigManager(this.adapter);
    return this.manager;
  }
  /**
   * The headline of an admin page as a state: like the heading of a script page, the id of an existing
   * state is read from the state when the page is drawn.
   *
   * @param headline Headline of the admin entry (text or state id).
   * @returns The state data item, undefined if the headline is no id of an existing state.
   */
  async stateHeadline(headline) {
    if (!headline) {
      return void 0;
    }
    const item = await this.getManager().getFieldAsDataItemConfig(headline);
    return item.type === "state" ? item : void 0;
  }
  /**
   * The headline data item of an admin page: an existing state is read (see {@link stateHeadline}),
   * anything else is fixed text, an empty headline takes the fallback of the card.
   *
   * @param headline Headline of the admin entry (text or state id).
   * @param fallback Text without a headline.
   * @returns The data item of the headline.
   */
  async headlineDataItem(headline, fallback) {
    var _a;
    return (_a = await this.stateHeadline(headline)) != null ? _a : { type: "const", constVal: headline || fallback };
  }
  /**
   * Logs the messages of the conversion of a page item that nobody logged yet (e.g. a slot of a device page that
   * was left out) as warnings with page and item - once, also when the page is assigned to several panels.
   *
   * @param page unique name of the page
   * @param index index of the item on the page
   * @param messages the messages, undefined = none
   */
  logItemMessages(page, index, messages) {
    for (const message of messages != null ? messages : []) {
      const text = `Page '${page}', page item ${index}: ${message}`;
      if (isNewItemMessage(text, Date.now())) {
        this.log.warn(text);
      }
    }
  }
  constructor(adapter) {
    super(adapter, "AdminConfiguration");
    this.adapter = adapter;
    const resolved = ShareConfig.resolvePageLinks(this.adapter.config.pageConfig || []);
    for (const link of resolved.unresolved) {
      this.log.warn(
        link.problem === "link" ? `Page link '${link.uniqueName}' points to the page link '${link.target}', links of links are not supported - skipping!` : `Page link '${link.uniqueName}': target page '${link.target}' does not exist - skipping!`
      );
    }
    this.pageConfig = resolved.entries;
  }
  /**
   * Translation of a key with a hard fallback.
   *
   * `getTranslation` hands back the key itself when it is missing, which would put a token like
   * `unlock_button_default_arm` onto the panel. The fallback keeps that off the display.
   *
   * @param key Translation key of `admin/i18n`.
   * @param fallback Text to use when the key is unknown.
   * @returns Translated text or the fallback.
   */
  translateWithFallback(key, fallback) {
    var _a, _b;
    const translate = (_b = (_a = this.library) == null ? void 0 : _a.getTranslation) == null ? void 0 : _b.bind(this.library);
    const text = translate ? translate(key) : "";
    return text && text !== key ? text : fallback;
  }
  /**
   * Process configurable pages from adapter config and build navigation entries.
   * Orchestrates page creation (phase 1) and deferred navigation chain resolution (phase 2).
   *
   * @param option - Panel configuration partial containing pages and navigation arrays
   */
  async processentrys(option) {
    var _a, _b;
    try {
      const pendingNavs = await this.createPagesFromConfig(option);
      this.applyPendingNavigations(option, pendingNavs);
      await this.processScreensaver(option);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? (_a = error.stack) != null ? _a : "no stack" : "no stack";
      this.log.error(
        `[processentrys] Failed to process panel "${(_b = option.name) != null ? _b : shallowDescribe(option)}": ${msg}
Option: ${shallowDescribe(option)}
Stack: ${stack}`
      );
    } finally {
      const manager = this.manager;
      this.manager = void 0;
      await (manager == null ? void 0 : manager.delete());
    }
    return option;
  }
  /**
   * Replaces the screensaver of the script with the one configured in the admin tab "Screensaver"
   * when an entry lists the topic of the panel. The entry is turned into the script form and handed
   * to `ConfigManager.getScreensaverConfig()`, so items, templates and weather are resolved exactly
   * like on the script path; version, rotation time, swipe, indicator buttons and the clock / date
   * formats of the entry are applied afterwards. Without an entry nothing changes.
   *
   * @param option - Panel configuration partial (pages of the script already inside)
   */
  async processScreensaver(option) {
    var _a, _b, _c, _d, _e;
    const topic = (_a = option.sourceTopic) != null ? _a : option.topic;
    const { entry, others } = (0, import_admin_screensaver.findScreensaverEntry)(this.adapter.config.screensaverConfig, topic);
    if (!entry) {
      return;
    }
    if (others.length > 0) {
      this.log.warn(
        `Panel '${panelLabel(option)}' (${option.topic}) is listed in several screensavers (${[entry.name, ...others].join(", ")}) - '${entry.name}' is used`
      );
    }
    const lang = this.adapter.language || "en";
    const states = {};
    for (const id of (0, import_admin_screensaver.screensaverStateIds)(entry)) {
      try {
        const obj = await this.adapter.getForeignObjectAsync(id);
        const channelId = (0, import_adminShareConfig.screensaverChannelIdOf)(id);
        const channel = channelId ? await this.adapter.getForeignObjectAsync(channelId) : null;
        states[id] = {
          name: (0, import_admin_screensaver.objectNameOf)(obj, lang),
          role: typeof ((_b = obj == null ? void 0 : obj.common) == null ? void 0 : _b.role) === "string" ? obj.common.role : "",
          type: (obj == null ? void 0 : obj.type) === "state" && typeof ((_c = obj.common) == null ? void 0 : _c.type) === "string" ? obj.common.type : "",
          channelRole: ((channel == null ? void 0 : channel.type) === "channel" || (channel == null ? void 0 : channel.type) === "device") && typeof ((_d = channel.common) == null ? void 0 : _d.role) === "string" ? channel.common.role : ""
        };
      } catch {
        states[id] = {};
      }
    }
    const result = await this.getManager().getScreensaverConfig(
      (0, import_admin_screensaver.buildScreensaverScriptConfig)(entry, topic, states, (_e = this.adapter.config.screensaverNotify) != null ? _e : []),
      [],
      {
        weatherEntityFixed: entry.weatherEntity !== void 0
      }
    );
    for (const msg of result.messages) {
      this.log.debug(`Screensaver '${entry.name}': ${msg}`);
    }
    const page = result.configArray;
    (0, import_admin_screensaver.applyScreensaverEntry)(page, entry);
    const message = adminScreensaverMessage(entry, option);
    option.pages = option.pages.filter((p) => !(0, import_admin_screensaver.isScreensaverPage)(p));
    option.pages.push(page);
    this.log.info(message);
  }
  /**
   * Builds the runtime page of a cardThermo2 entry.
   *
   * The entry is turned into the script form and handed to the code the script configuration
   * uses (`PageThermo2.getPage`), so alias resolution, mode list and the generated mode /
   * automatic / manual buttons are identical on both paths. The page items of the entry are
   * appended afterwards with their heat-circuit filter; trailing empty slots are dropped, inner
   * ones become placeholders like on the menu pages.
   *
   * @param entry Thermo2 entry as stored by the PageConfig editor.
   * @param alwaysOn Validated always-on mode of the entry.
   * @param generated Receives the pages generated from the page items (`media-<id>`, device pages).
   * @returns The page for the panel configuration; without a usable circuit it has no data.
   */
  async buildThermo2Page(entry, alwaysOn, generated) {
    var _a, _b, _c;
    let gridItem = {
      uniqueID: entry.uniqueName,
      hidden: !!entry.hidden,
      alwaysOn,
      dpInit: "",
      config: {
        card: "cardThermo2",
        scrollType: "page",
        scrollPresentation: "classic",
        data: { headline: { type: "const", constVal: entry.headline || entry.uniqueName } },
        index: 0
      },
      pageItems: []
    };
    applyScrollFields(gridItem, entry);
    const messages = [];
    ({ gridItem } = await import_pageThermo2.PageThermo2.getPage(
      this.getManager(),
      buildThermo2ScriptPage(entry),
      gridItem,
      messages
    ));
    for (const msg of messages) {
      this.log.debug(`cardThermo2 '${entry.uniqueName}': ${msg}`);
    }
    if (((_a = gridItem.config) == null ? void 0 : _a.card) === "cardThermo2" && typeof entry.defaultCircuit === "number" && Number.isInteger(entry.defaultCircuit) && entry.defaultCircuit >= 0) {
      gridItem.config.defaultCircuit = entry.defaultCircuit;
    }
    const items = (_b = entry.pageItems) != null ? _b : [];
    const lastFilled = items.reduceRight((acc, v, i) => acc === -1 && v != null ? i : acc, -1);
    for (let index = 0; index <= lastFilled; index++) {
      const stored = items[index];
      const item = stored ? { ...stored, channelId: ShareConfig.normalizeChannelId(stored.channelId) } : { channelId: ShareConfig.emptyChannelValueConfig("empty") };
      const result = await this.adapter.convertAdminPageItemToPageItemConfig(
        item,
        { card: "cardThermo2", uniqueName: entry.uniqueName, alwaysOn },
        [],
        this.getManager()
      );
      this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
      if (!result.error && result.pageItem) {
        gridItem.pageItems = (_c = gridItem.pageItems) != null ? _c : [];
        gridItem.pageItems.push({ ...result.pageItem, adminIndex: index });
        if (result.pageConfig) {
          generated.push(result.pageConfig);
        }
      } else if (result.error) {
        this.log.warn(`Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`);
      }
    }
    this.log.debug(`Generated cardThermo2 page for '${entry.uniqueName}'`);
    return gridItem;
  }
  /**
   * Builds the runtime page of a cardThermo entry (classic thermostat page).
   *
   * The entry is turned into the script form and handed to the code the script configuration
   * uses (`ConfigManager.getPageThermo`), which checks the role of the channel, searches its
   * states and generates the buttons at the bottom from them - the page is identical on both
   * paths. The card has no page items of its own.
   *
   * @param entry Thermo entry as stored by the PageConfig editor.
   * @param alwaysOn Validated always-on mode of the entry.
   * @returns The page for the panel configuration; with an unusable channel it has no data.
   */
  async buildThermoPage(entry, alwaysOn) {
    let gridItem = {
      uniqueID: entry.uniqueName,
      hidden: !!entry.hidden,
      alwaysOn,
      dpInit: "",
      config: {
        card: "cardThermo",
        data: { headline: await this.headlineDataItem(entry.headline, entry.uniqueName) }
      },
      pageItems: []
    };
    let messages = [];
    ({ gridItem, messages } = await this.getManager().getPageThermo(
      buildThermoScriptPage(entry),
      gridItem,
      messages
    ));
    for (const msg of messages) {
      this.log.debug(`cardThermo '${entry.uniqueName}': ${msg}`);
    }
    this.log.debug(`Generated cardThermo page for '${entry.uniqueName}'`);
    return gridItem;
  }
  /**
   * Builds the runtime page of a cardMedia entry.
   *
   * Same path as cardThermo2: the entry is turned into the script form and handed to
   * `PageMedia.getPage`, which picks the backend and adds the standard items. The own page items
   * of the entry are appended afterwards, so they follow the standard items in the bar.
   *
   * @param entry Media entry as stored by the PageConfig editor.
   * @param alwaysOn Validated always-on mode of the entry.
   * @param generated Receives the pages generated from the page items (`media-<id>`, device pages).
   * @returns The page for the panel configuration; with an unusable player it has no items.
   */
  async buildMediaPage(entry, alwaysOn, generated) {
    var _a, _b;
    let gridItem = {
      uniqueID: entry.uniqueName,
      hidden: !!entry.hidden,
      alwaysOn,
      dpInit: "",
      config: {
        card: "cardMedia",
        scrollType: "page",
        scrollPresentation: "classic",
        data: { headline: { type: "const", constVal: entry.headline || entry.uniqueName } },
        index: 0
      },
      pageItems: []
    };
    applyScrollFields(gridItem, entry);
    const messages = [];
    ({ gridItem } = await import_pageMedia.PageMedia.getPage(this.getManager(), buildMediaScriptPage(entry), gridItem, messages));
    for (const msg of messages) {
      this.log.debug(`cardMedia '${entry.uniqueName}': ${msg}`);
    }
    const items = (_a = entry.pageItems) != null ? _a : [];
    const lastFilled = items.reduceRight((acc, v, i) => acc === -1 && v != null ? i : acc, -1);
    for (let index = 0; index <= lastFilled; index++) {
      const stored = items[index];
      const item = stored ? { ...stored, channelId: ShareConfig.normalizeChannelId(stored.channelId) } : { channelId: ShareConfig.emptyChannelValueConfig("empty") };
      const result = await this.adapter.convertAdminPageItemToPageItemConfig(
        item,
        { card: "cardMedia", uniqueName: entry.uniqueName, alwaysOn },
        [],
        this.getManager()
      );
      this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
      if (!result.error && result.pageItem) {
        gridItem.pageItems = (_b = gridItem.pageItems) != null ? _b : [];
        gridItem.pageItems.push({ ...result.pageItem, adminIndex: index });
        if (result.pageConfig) {
          generated.push(result.pageConfig);
        }
      } else if (result.error) {
        this.log.warn(`Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`);
      }
    }
    this.log.debug(`Generated cardMedia page for '${entry.uniqueName}'`);
    return gridItem;
  }
  /**
   * Phase 1: create all pages from admin config, push stub navigation entries, and collect
   * pending prev/next chain assignments for deferred resolution.
   * home/parent links are applied immediately since they carry no chain dependency.
   *
   * @param option - Panel configuration partial
   */
  async createPagesFromConfig(option) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
    const entries = this.pageConfig;
    const pendingNavs = [];
    const mainAliases = new Set(
      entries.filter((e) => ShareConfig.isMainPageEntry(e) && e.uniqueName !== import_default_pages.mainPageName).map((e) => e.uniqueName)
    );
    const resolveTarget = (target) => target !== void 0 && mainAliases.has(target) ? import_default_pages.mainPageName : target;
    for (const entry of entries) {
      if (!entry.navigationAssignment || !entry.card) {
        continue;
      }
      const allPanelsAssignment = entry.navigationAssignment.find(
        (a) => a.topic === ShareConfig.ALL_PANELS_SPECIAL_ID
      );
      const panelTopic = (_a = option.sourceTopic) != null ? _a : option.topic;
      const panelAssignment = entry.navigationAssignment.find((a) => a.topic === panelTopic);
      let navAssign;
      if (panelAssignment) {
        if (!panelAssignment.navigation && allPanelsAssignment) {
          continue;
        }
        navAssign = panelAssignment;
      } else if (allPanelsAssignment) {
        navAssign = allPanelsAssignment;
      } else {
        continue;
      }
      let newPage;
      const generatedPages = [];
      switch (entry.card) {
        case "cardAlarm": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: {
              card: "cardAlarm",
              data: {
                alarmType: { type: "const", constVal: entry.alarmType || "unlock" },
                headline: await this.headlineDataItem(entry.headline, "Unlock"),
                ...alarmButtonData(entry, {
                  arm: this.translateWithFallback("unlock_button_default_arm", "Arm"),
                  disarm: this.translateWithFallback("unlock_button_default_disarm", "Disarm")
                }),
                pin: entry.pin != null ? { type: "const", constVal: String(entry.pin) } : void 0,
                approved: { type: "const", constVal: !!entry.approved },
                global: { type: "const", constVal: !!entry.global },
                setNavi: entry.setNavi ? { type: "const", constVal: entry.setNavi } : void 0
              }
            },
            pageItems: []
          };
          break;
        }
        case "cardQR": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          const qrPassword = qrUsesPassword(entry) ? await (0, import_credentials.resolveSecret)(this.adapter, entry.qrCredentialId, entry.qrPass) : void 0;
          if ((qrPassword == null ? void 0 : qrPassword.source) === "credential") {
            this.log.debug(
              `QR page '${entry.uniqueName}': password taken from credential "${qrPassword.name}"`
            );
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: {
              card: "cardQR",
              data: {
                headline: await this.headlineDataItem(entry.headline, "Page QR"),
                selType: { type: "const", constVal: entry.selType || 0 },
                ssidUrlTel: { type: "const", constVal: entry.ssidUrlTel || "" },
                wlantype: { type: "const", constVal: entry.wlantype || "WPA2" },
                wlanhidden: { type: "const", constVal: !!entry.wlanhidden || false },
                password: { type: "const", constVal: (_b = qrPassword == null ? void 0 : qrPassword.secret) != null ? _b : "" },
                pwdhidden: { type: "const", constVal: !!entry.pwdhidden || false },
                setState: entry.setState ? { type: "triggered", dp: entry.setState } : void 0
              }
            },
            pageItems: []
          };
          break;
        }
        case "cardTrash": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = dataForcardTrash(entry, await this.stateHeadline(entry.headline));
          this.log.debug(`Generated trash 1page for '${entry.uniqueName}'`);
          break;
        }
        case "cardChart": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: (0, import_pageChart.buildChartPageConfig)(entry, await this.stateHeadline(entry.headline)),
            pageItems: []
          };
          break;
        }
        case "cardPChart": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: (0, import_pageChartPie.buildPChartPageConfig)(entry, await this.stateHeadline(entry.headline)),
            pageItems: []
          };
          break;
        }
        case "cardPower": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = (0, import_pagePower.buildPowerPage)(
            entry,
            this.adapter,
            entry.uniqueName,
            await this.stateHeadline(entry.headline)
          );
          this.log.debug(`Generated cardPower page for '${entry.uniqueName}'`);
          break;
        }
        case "cardThermo2": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = await this.buildThermo2Page(entry, entry.alwaysOn, generatedPages);
          break;
        }
        case "cardThermo": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = await this.buildThermoPage(entry, entry.alwaysOn);
          break;
        }
        case "cardMedia": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = await this.buildMediaPage(entry, entry.alwaysOn, generatedPages);
          break;
        }
        case "cardGrid":
        case "cardGrid2":
        case "cardGrid3": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: {
              card: entry.card,
              data: {
                headline: await this.headlineDataItem(entry.headline, entry.uniqueName)
              }
            },
            pageItems: []
          };
          applyScrollFields(newPage, entry);
          if (entry.pageItems) {
            let start = false;
            for (let index = entry.pageItems.length - 1; index >= 0; index--) {
              let item = entry.pageItems[index];
              if (!item && !start) {
                continue;
              }
              start = true;
              if (!item) {
                item = { channelId: ShareConfig.emptyChannelValueConfig("empty") };
              } else {
                item = { ...item, channelId: ShareConfig.normalizeChannelId(item.channelId) };
              }
              const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                item,
                { card: entry.card, uniqueName: entry.uniqueName, alwaysOn: entry.alwaysOn },
                [],
                this.getManager()
              );
              this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
              if (!result.error && result.pageItem) {
                newPage.pageItems = (_c = newPage.pageItems) != null ? _c : [];
                newPage.pageItems.unshift({ ...result.pageItem, adminIndex: index });
                if (result.pageConfig) {
                  generatedPages.unshift(result.pageConfig);
                }
              } else if (result.error) {
                this.log.warn(
                  `Error processing1 page item ${index} for page '${entry.uniqueName}': ${result.error}`
                );
              }
            }
          }
          break;
        }
        case "cardEntities":
        case "cardSchedule": {
          if (!isAlwaysOnMode(entry.alwaysOn)) {
            entry.alwaysOn = "none";
          }
          newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: "",
            config: {
              card: entry.card,
              data: {
                headline: await this.headlineDataItem(entry.headline, entry.uniqueName)
              }
            },
            pageItems: []
          };
          applyScrollFields(newPage, entry);
          if (entry.pageItems) {
            let start = false;
            for (let index = entry.pageItems.length - 1; index >= 0; index--) {
              let item = entry.pageItems[index];
              if (!item && !start) {
                continue;
              }
              start = true;
              if (!item) {
                item = { channelId: ShareConfig.emptyChannelValueConfig("empty") };
              } else {
                item = { ...item, channelId: ShareConfig.normalizeChannelId(item.channelId) };
              }
              const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                item,
                { card: entry.card, uniqueName: entry.uniqueName, alwaysOn: entry.alwaysOn },
                [],
                this.getManager()
              );
              this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
              if (!result.error && result.pageItem) {
                newPage.pageItems = (_d = newPage.pageItems) != null ? _d : [];
                newPage.pageItems.unshift({ ...result.pageItem, adminIndex: index });
                if (result.pageConfig) {
                  generatedPages.unshift(result.pageConfig);
                }
              } else if (result.error) {
                this.log.warn(
                  `Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`
                );
              }
            }
          }
          break;
        }
        default: {
          const unknown = entry;
          this.log.warn(
            `Unsupported card type '${unknown.card}' for page '${unknown.uniqueName}', skipping!`
          );
          continue;
        }
      }
      if (ShareConfig.isHeadlineFont(entry.headlineFont)) {
        newPage.headlineFont = entry.headlineFont;
      }
      if (ShareConfig.isMainPageEntry(entry)) {
        newPage.uniqueID = import_default_pages.mainPageName;
      }
      let overrideExisting = this.adapter.config.adminOverridesScriptPages || newPage.uniqueID === import_default_pages.mainPageName;
      let replacesGlobal = false;
      if (!overrideExisting && panelAssignment !== void 0 && ((_e = option.globalPageIds) == null ? void 0 : _e.includes(newPage.uniqueID)) && !((_f = option.generatedPageIds) == null ? void 0 : _f.includes(newPage.uniqueID)) && option.pages.some((a) => a.uniqueID === newPage.uniqueID)) {
        overrideExisting = true;
        replacesGlobal = true;
        this.log.debug(
          `Page '${newPage.uniqueID}' of the global script configuration is replaced by the admin page assigned to this panel.`
        );
      }
      let replacedIndex = -1;
      let replacedNav;
      if (!overrideExisting) {
        const existing = option.pages.find((a) => a.uniqueID === newPage.uniqueID);
        if (existing) {
          if (belongsToPanel(option, existing)) {
            this.log.warn(`Page with name ${newPage.uniqueID} already exists, skipping!`);
            continue;
          }
          this.log.debug(
            `Page '${newPage.uniqueID}' of another panel's script is replaced by the admin page configured for this panel.`
          );
          option.pages = option.pages.filter((a) => a.uniqueID !== newPage.uniqueID);
        }
      } else {
        const pageCount = option.pages.length;
        option.pages = option.pages.filter((a) => a.uniqueID !== newPage.uniqueID);
        if (option.pages.length !== pageCount) {
          this.log.debug(`Page '${newPage.uniqueID}' is overridden by the admin configuration.`);
        }
        replacedIndex = option.navigation.findIndex((b) => b && b.name === newPage.uniqueID);
        if (replacedIndex !== -1) {
          replacedNav = replacesGlobal ? void 0 : (_g = option.navigation[replacedIndex]) != null ? _g : void 0;
          option.navigation.splice(replacedIndex, 1);
        }
      }
      option.pages.push(newPage);
      await this.addGeneratedPages(option, newPage.uniqueID, generatedPages);
      const navigationEntry = {
        name: newPage.uniqueID,
        page: newPage.uniqueID,
        right: { single: (_h = replacedNav == null ? void 0 : replacedNav.right) == null ? void 0 : _h.single, double: (_i = replacedNav == null ? void 0 : replacedNav.right) == null ? void 0 : _i.double },
        left: { single: (_j = replacedNav == null ? void 0 : replacedNav.left) == null ? void 0 : _j.single, double: (_k = replacedNav == null ? void 0 : replacedNav.left) == null ? void 0 : _k.double }
      };
      if (replacedIndex !== -1) {
        option.navigation.splice(replacedIndex, 0, navigationEntry);
      } else {
        option.navigation.push(navigationEntry);
      }
      const navigation = navAssign.navigation;
      if (!navigation) {
        continue;
      }
      if (ShareConfig.isMainPageEntry(entry) || newPage.uniqueID === import_default_pages.mainPageName) {
        if (navigation.prev || navigation.next || navigation.parent || navigation.home) {
          if (ShareConfig.isMainPageEntry(entry)) {
            this.log.debug(
              `Page '${entry.uniqueName}' is the start page - its own navigation links are ignored.`
            );
          } else {
            this.log.warn(
              `Page '${entry.uniqueName}' is named like the start page but not flagged as start page - it is treated as the start page, its own navigation links are ignored. Flag it as start page in the admin.`
            );
          }
        }
        continue;
      }
      const nav = {
        ...navigation,
        prev: resolveNavigationTarget(resolveTarget(navigation.prev)),
        next: resolveNavigationTarget(resolveTarget(navigation.next)),
        home: resolveNavigationTarget(resolveTarget(navigation.home)),
        parent: resolveNavigationTarget(resolveTarget(navigation.parent))
      };
      if (nav.home === newPage.uniqueID) {
        this.log.warn(`Page '${newPage.uniqueID}' has a home link to itself! Removed!`);
        nav.home = void 0;
      }
      if (nav.parent === newPage.uniqueID) {
        this.log.warn(`Page '${newPage.uniqueID}' has a parent link to itself! Removed!`);
        nav.parent = void 0;
      }
      if (!nav.prev && !nav.next && !nav.home && !nav.parent && newPage.uniqueID !== import_default_pages.mainPageName) {
        nav.home = import_default_pages.mainPageName;
      }
      if (nav.home) {
        navigationEntry.right.double = nav.home;
      }
      if (nav.parent) {
        navigationEntry.left.double = nav.parent;
      }
      if (nav.prev !== void 0 || nav.next !== void 0) {
        pendingNavs.push({
          pageId: newPage.uniqueID,
          prev: nav.prev,
          next: nav.next
        });
      }
    }
    return pendingNavs;
  }
  /**
   * Adds the pages generated from the page items of an admin page (`media-<id>` behind a media item,
   * the device page of a device item) exactly like the script path does: `ConfigManager.getPageConfig` builds each of them as a sub page
   * with the admin page as parent (navigation node with the parent on a double press), and the page is
   * recorded as generated - its navigation is read-only in the admin. An existing page of the same name
   * that belongs to this panel is kept (the first one wins, like the deduplication of the script path),
   * one merged in from the script of another panel gives way.
   *
   * @param option Panel configuration partial.
   * @param parent Published id of the admin page the items belong to.
   * @param generated Pages handed back by `convertAdminPageItemToPageItemConfig`.
   */
  async addGeneratedPages(option, parent, generated) {
    var _a;
    const subPages = [];
    for (const page of generated) {
      const id = page.uniqueName;
      if (subPages.some((p) => p.uniqueName === id)) {
        continue;
      }
      const existing = option.pages.find((a) => a.uniqueID === id);
      if (existing) {
        if ((_a = option.generatedPageIds) == null ? void 0 : _a.includes(id)) {
          this.log.debug(`Generated page '${id}' of page '${parent}' already exists - kept the first one`);
          continue;
        }
        if (belongsToPanel(option, existing)) {
          this.log.warn(
            `Page '${id}' generated by a page item of page '${parent}' already exists, skipping!`
          );
          continue;
        }
        option.pages = option.pages.filter((a) => a.uniqueID !== id);
      }
      page.parent = parent;
      subPages.push(page);
    }
    if (subPages.length === 0) {
      return;
    }
    const { panelConfig } = await this.getManager().getPageConfig(
      { pages: [], subPages },
      { pages: [], navigation: [] },
      []
    );
    for (const page of panelConfig.pages) {
      option.pages.push(page);
      (0, import_navigation_overrides.recordGeneratedPage)(option, page.uniqueID);
    }
    option.navigation.push(...panelConfig.navigation);
  }
  /**
   * Phase 2: wire prev/next navigation by building full chains and splicing
   * them into the existing navigation, preserving existing connections.
   *
   * Algorithm:
   * 1. Apply each page's own left/right pointers from its explicit prev/next.
   * 2. Group all pages by their declared `prev` target.
   * 3. Find root insertion points (prevTarget is NOT a pending page) and build
   *    full chains by recursively following sub-groups.
   * 4. Splice each full chain after its prevTarget: if prevTarget had an existing
   *    right pointer, it is moved to the end of the chain (preserving the topology).
   * 5. Handle remaining groups (prevTarget is a pending page not reached from any root).
   * 6. For pages that only declare `next` (no prev), splice before next target,
   *    inheriting the target's old left pointer.
   * 7. Between admin pages an explicit `next` wins over the `prev` of its target: the target leads
   *    back to the page that names it. A `prev` only fills an empty `next` of its target.
   *
   * @param option - Panel configuration partial
   * @param pendingNavs - Pending navigation entries collected in phase 1
   */
  applyPendingNavigations(option, pendingNavs) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
    if (!pendingNavs.length) {
      return;
    }
    const pendingMap = /* @__PURE__ */ new Map();
    for (const p of pendingNavs) {
      pendingMap.set(p.pageId, p);
    }
    const chainRoot = (pageId) => {
      const seen = /* @__PURE__ */ new Set();
      let current = pendingMap.get(pageId);
      while (current && current.prev !== void 0 && !seen.has(current.pageId)) {
        seen.add(current.pageId);
        if (!pendingMap.has(current.prev)) {
          return current.prev;
        }
        current = pendingMap.get(current.prev);
      }
      return void 0;
    };
    for (const pending of pendingNavs) {
      const pageEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === pending.pageId);
      if (!pageEntry) {
        continue;
      }
      if (pending.prev !== void 0) {
        pageEntry.left = { ...(_a = pageEntry.left) != null ? _a : {}, single: pending.prev };
      }
      if (pending.next !== void 0) {
        pageEntry.right = { ...(_b = pageEntry.right) != null ? _b : {}, single: pending.next };
        if (pending.prev !== void 0 && !pendingMap.has(pending.next)) {
          const nextEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === pending.next);
          const current = (_c = nextEntry == null ? void 0 : nextEntry.left) == null ? void 0 : _c.single;
          if (nextEntry && (current === void 0 || current.startsWith("///") || systemNavigationNodeNames.has(current) || current === chainRoot(pending.pageId))) {
            nextEntry.left = { ...(_d = nextEntry.left) != null ? _d : {}, single: pending.pageId };
          }
        }
      }
    }
    const byPrev = /* @__PURE__ */ new Map();
    for (const pending of pendingNavs) {
      if (pending.prev !== void 0 && pending.prev !== ShareConfig.screensaverTargetPage) {
        const list = (_e = byPrev.get(pending.prev)) != null ? _e : [];
        list.push(pending.pageId);
        byPrev.set(pending.prev, list);
      }
    }
    const processedGroups = /* @__PURE__ */ new Set();
    for (const [prevTarget] of byPrev) {
      if (pendingMap.has(prevTarget)) {
        continue;
      }
      const fullChain = this.buildFullChain(prevTarget, byPrev, pendingMap, processedGroups);
      if (fullChain.length) {
        this.spliceChainAfter(prevTarget, fullChain, pendingMap, option);
      }
    }
    const remaining = [...byPrev.keys()];
    const isChainStart = (pageId) => {
      var _a2;
      return ((_a2 = pendingMap.get(pageId)) == null ? void 0 : _a2.prev) === void 0;
    };
    for (const prevTarget of [
      ...remaining.filter(isChainStart),
      ...remaining.filter((pageId) => !isChainStart(pageId))
    ]) {
      if (processedGroups.has(prevTarget)) {
        continue;
      }
      const fullChain = this.buildFullChain(prevTarget, byPrev, pendingMap, processedGroups);
      if (fullChain.length) {
        this.spliceChainAfter(prevTarget, fullChain, pendingMap, option);
      }
    }
    for (const pending of pendingNavs) {
      if (pending.next === void 0 || pending.prev !== void 0) {
        continue;
      }
      const nextEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === pending.next);
      if (!nextEntry) {
        continue;
      }
      const pageEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === pending.pageId);
      if (!pageEntry) {
        continue;
      }
      const oldLeft = (_f = nextEntry.left) == null ? void 0 : _f.single;
      if (oldLeft !== void 0 && oldLeft !== pending.pageId && ((_g = pendingMap.get(oldLeft)) == null ? void 0 : _g.next) === pending.next) {
        continue;
      }
      nextEntry.left = { ...(_h = nextEntry.left) != null ? _h : {}, single: pending.pageId };
      if (oldLeft !== void 0 && oldLeft !== pending.pageId && !((_i = pageEntry.left) == null ? void 0 : _i.single)) {
        pageEntry.left = { ...(_j = pageEntry.left) != null ? _j : {}, single: oldLeft };
        const oldLeftEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === oldLeft);
        if (((_k = oldLeftEntry == null ? void 0 : oldLeftEntry.right) == null ? void 0 : _k.single) === pending.next) {
          oldLeftEntry.right = { ...(_l = oldLeftEntry.right) != null ? _l : {}, single: pending.pageId };
        }
      }
    }
    for (const pending of pendingNavs) {
      if (pending.next === void 0 || pending.next === pending.pageId || !pendingMap.has(pending.next)) {
        continue;
      }
      const nextEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === pending.next);
      if (!nextEntry) {
        continue;
      }
      const current = (_m = nextEntry.left) == null ? void 0 : _m.single;
      if (current === void 0 || ((_n = pendingMap.get(current)) == null ? void 0 : _n.next) !== pending.next) {
        nextEntry.left = { ...(_o = nextEntry.left) != null ? _o : {}, single: pending.pageId };
      }
    }
    for (const pending of pendingNavs) {
      for (const side of ["prev", "next"]) {
        const target = pending[side];
        const problem = navigationTargetProblem(option, target);
        if (target !== void 0 && problem) {
          this.log.warn(
            `Navigation unresolved for '${pending.pageId}': ${side} page '${target}' ${problem}.`
          );
        }
      }
    }
  }
  /**
   * Splice a chain of pages after prevTarget, preserving existing connections.
   * If prevTarget.right was already set, the old target is moved to the end
   * of the chain (provided the last element has no explicit next declaration).
   *
   * @param prevTarget - Name of the page to insert after
   * @param fullChain - Ordered list of page IDs to insert
   * @param pendingMap - Lookup map from pageId to PendingNavEntry
   * @param option - Panel configuration partial
   */
  spliceChainAfter(prevTarget, fullChain, pendingMap, option) {
    var _a, _b, _c, _d, _e, _f, _g;
    const prevEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === prevTarget);
    const oldRight = (_a = prevEntry == null ? void 0 : prevEntry.right) == null ? void 0 : _a.single;
    const rootPending = pendingMap.get(prevTarget);
    const rootHasExternalNext = (rootPending == null ? void 0 : rootPending.next) !== void 0 && rootPending.next !== fullChain[0];
    if (prevEntry && !rootHasExternalNext) {
      prevEntry.right = { ...(_b = prevEntry.right) != null ? _b : {}, single: fullChain[0] };
    }
    const firstEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === fullChain[0]);
    if (firstEntry) {
      firstEntry.left = { ...(_c = firstEntry.left) != null ? _c : {}, single: prevTarget };
    }
    for (let i = 1; i < fullChain.length; i++) {
      const curr = option.navigation.find((b) => (b == null ? void 0 : b.name) === fullChain[i]);
      const prev = option.navigation.find((b) => (b == null ? void 0 : b.name) === fullChain[i - 1]);
      if (curr) {
        curr.left = { ...(_d = curr.left) != null ? _d : {}, single: fullChain[i - 1] };
      }
      if (prev) {
        const prevPending = pendingMap.get(fullChain[i - 1]);
        const hasExternalNext = (prevPending == null ? void 0 : prevPending.next) !== void 0 && prevPending.next !== fullChain[i];
        if (!hasExternalNext) {
          prev.right = { ...(_e = prev.right) != null ? _e : {}, single: fullChain[i] };
        }
      }
    }
    if (oldRight !== void 0 && !rootHasExternalNext && !fullChain.includes(oldRight)) {
      const lastId = fullChain[fullChain.length - 1];
      const lastPending = pendingMap.get(lastId);
      const lastEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === lastId);
      if (lastEntry && !(lastPending == null ? void 0 : lastPending.next)) {
        lastEntry.right = { ...(_f = lastEntry.right) != null ? _f : {}, single: oldRight };
        const oldRightEntry = option.navigation.find((b) => (b == null ? void 0 : b.name) === oldRight);
        if (oldRightEntry) {
          oldRightEntry.left = { ...(_g = oldRightEntry.left) != null ? _g : {}, single: lastId };
        }
      }
    }
  }
  /**
   * Recursively build a complete chain starting from pages grouped by prevTarget,
   * following sub-groups where a chain member is itself the prevTarget of another group.
   *
   * @param prevTarget - The prevTarget whose group to process
   * @param byPrev - Mapping from prevTarget to list of page IDs
   * @param pendingMap - Lookup map from pageId to PendingNavEntry
   * @param processedGroups - Set of already processed prevTargets (prevents cycles)
   */
  buildFullChain(prevTarget, byPrev, pendingMap, processedGroups) {
    var _a;
    const pageIds = byPrev.get(prevTarget);
    if (!pageIds || processedGroups.has(prevTarget)) {
      return [];
    }
    processedGroups.add(prevTarget);
    const groupChain = this.buildChainFromGroup(pageIds, pendingMap, (_a = pendingMap.get(prevTarget)) == null ? void 0 : _a.next);
    const result = [];
    for (const pageId of groupChain) {
      result.push(pageId);
      if (byPrev.has(pageId) && !processedGroups.has(pageId)) {
        const subChain = this.buildFullChain(pageId, byPrev, pendingMap, processedGroups);
        result.push(...subChain);
      }
    }
    return result;
  }
  /**
   * Build an ordered chain from a group of pages that share the same `prev` target.
   * Pages connected via intra-group `next` pointers are ordered first;
   * remaining pages are appended in their original definition order.
   *
   * @param pageIds - Page IDs in the group (definition order)
   * @param pendingMap - Lookup map from pageId to PendingNavEntry
   * @param preferredStart - Page the chain starts with when it is part of the group: the explicit
   * `next` of the page the group hangs behind
   */
  buildChainFromGroup(pageIds, pendingMap, preferredStart) {
    const pageSet = new Set(pageIds);
    const nextInGroup = /* @__PURE__ */ new Map();
    for (const id of pageIds) {
      const p = pendingMap.get(id);
      if ((p == null ? void 0 : p.next) !== void 0 && pageSet.has(p.next)) {
        nextInGroup.set(id, p.next);
      }
    }
    const hasIncoming = new Set(nextInGroup.values());
    const starts = pageIds.filter((id) => !hasIncoming.has(id) && id !== preferredStart);
    if (preferredStart !== void 0 && pageSet.has(preferredStart)) {
      starts.unshift(preferredStart);
    }
    const result = [];
    const visited = /* @__PURE__ */ new Set();
    for (const start of starts) {
      let curr = start;
      while (curr !== void 0 && pageSet.has(curr) && !visited.has(curr)) {
        visited.add(curr);
        result.push(curr);
        curr = nextInGroup.get(curr);
      }
    }
    for (const id of pageIds) {
      if (!visited.has(id)) {
        result.push(id);
      }
    }
    return result;
  }
}
function thermo2Limit(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : void 0;
}
function thermo2Text(value) {
  const text = typeof value === "string" ? value.trim() : "";
  return text || void 0;
}
function thermo2Icon(value) {
  return thermo2Text(value);
}
function thermo2Rgb(value) {
  const text = thermo2Text(value);
  if (!text || !/^#[0-9a-f]{6}$/i.test(text)) {
    return void 0;
  }
  const c = import_Color.Color.ConvertHexToRgb(text);
  return { red: c.r, green: c.g, blue: c.b };
}
function buildThermo2ScriptPage(entry) {
  var _a, _b;
  const thermoItems = [];
  for (const circuit of (_a = entry.thermoItems) != null ? _a : []) {
    if (!circuit) {
      continue;
    }
    const modeList = Array.isArray(circuit.modeList) ? circuit.modeList.map((m) => typeof m === "string" ? m.trim() : "").filter((m) => !!m) : [];
    const common = {
      name: thermo2Text(circuit.name),
      minValue: thermo2Limit(circuit.minValue),
      maxValue: thermo2Limit(circuit.maxValue),
      stepValue: thermo2Limit(circuit.stepValue),
      icon: thermo2Icon(circuit.icon),
      onColor: thermo2Rgb(circuit.onColor),
      unit: (_b = thermo2Text(circuit.unit)) != null ? _b : "",
      icon2: thermo2Icon(circuit.icon2),
      onColor2: thermo2Rgb(circuit.onColor2),
      unit2: thermo2Text(circuit.unit2),
      iconHeatCycle: thermo2Icon(circuit.iconHeatCycle),
      iconHeatCycleOnColor: thermo2Rgb(circuit.iconHeatCycleOnColor),
      iconHeatCycleOffColor: thermo2Rgb(circuit.iconHeatCycleOffColor),
      modeList: modeList.length ? modeList : void 0,
      power: ""
    };
    if (circuit.source === "states") {
      const set = thermo2Text(circuit.setState);
      const actual = thermo2Text(circuit.actualState);
      if (!set || !actual) {
        continue;
      }
      thermoItems.push({
        ...common,
        set,
        thermoId1: actual,
        thermoId2: thermo2Text(circuit.humidityState),
        modeId: thermo2Text(circuit.modeState)
      });
      continue;
    }
    const id = thermo2Text(circuit.channelId);
    if (!id) {
      continue;
    }
    thermoItems.push({
      ...common,
      id,
      name2: thermo2Text(circuit.name2),
      iconHeatCycle2: thermo2Icon(circuit.iconHeatCycle2),
      iconHeatCycleOnColor2: thermo2Rgb(circuit.iconHeatCycleOnColor2),
      iconHeatCycleOffColor2: thermo2Rgb(circuit.iconHeatCycleOffColor2)
    });
  }
  const sortOrder = ShareConfig.thermo2SortOrders.includes(entry.sortOrder) ? entry.sortOrder : void 0;
  return {
    type: "cardThermo2",
    uniqueName: entry.uniqueName,
    heading: "",
    thermoItems,
    items: [],
    sortOrder
  };
}
function thermoLimit(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function buildThermoScriptPage(entry) {
  var _a;
  return {
    type: "cardThermo",
    uniqueName: entry.uniqueName,
    heading: entry.headline || entry.uniqueName,
    items: [
      {
        id: (_a = thermo2Text(entry.channelId)) != null ? _a : "",
        unit: thermo2Text(entry.unit),
        minValue: thermoLimit(entry.minValue),
        maxValue: thermoLimit(entry.maxValue),
        stepValue: thermoLimit(entry.stepValue)
      }
    ]
  };
}
function mediaVolume(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
function mediaList(list) {
  if (!Array.isArray(list)) {
    return void 0;
  }
  const names = [...new Set(list.map((n) => typeof n === "string" ? n.trim() : "").filter((n) => !!n))];
  return names.length ? names : void 0;
}
function buildMediaScriptPage(entry) {
  var _a, _b;
  let minValue = mediaVolume(entry.minValue);
  let maxValue = mediaVolume(entry.maxValue);
  if (minValue !== void 0 && maxValue !== void 0 && minValue > maxValue) {
    [minValue, maxValue] = [maxValue, minValue];
  }
  const low = minValue != null ? minValue : ShareConfig.mediaVolumeDefaults.minValue;
  const high = maxValue != null ? maxValue : ShareConfig.mediaVolumeDefaults.maxValue;
  const deactivateDefaultItems = {};
  const itemsColorOn = {};
  const itemsColorOff = {};
  const activateDefaultItems = {};
  for (const [key, config] of Object.entries((_a = entry.toolbar) != null ? _a : {})) {
    if (!config) {
      continue;
    }
    const item = key;
    if (ShareConfig.isMediaOptInToolbarItem(item)) {
      if (config.enabled === true) {
        activateDefaultItems[item] = true;
      }
    } else if (config.enabled === false && item !== "volumePresets") {
      deactivateDefaultItems[item] = true;
    }
    const on = thermo2Rgb(config.colorOn);
    if (on) {
      itemsColorOn[item] = on;
    }
    const off = thermo2Rgb(config.colorOff);
    if (off && item !== "volumePresets" && item !== "timer") {
      itemsColorOff[item] = off;
    }
  }
  const volumePresets = (Array.isArray(entry.volumePresets) ? entry.volumePresets : []).filter((p) => p && thermo2Text(p.name) && typeof p.value === "number" && Number.isFinite(p.value)).map((p) => `${thermo2Text(p.name)}?${Math.round(Math.min(high, Math.max(low, p.value)))}`);
  const backend = ShareConfig.mediaBackendOf(entry.mediaId);
  const itemsOrder = backend ? ShareConfig.mediaToolbarOrderToStore(entry.toolbarOrder, ShareConfig.mediaBackendFeatures[backend].items) : void 0;
  const media = {
    id: (_b = thermo2Text(entry.mediaId)) != null ? _b : "",
    name: thermo2Text(entry.name),
    headlineMode: entry.headlineMode === "device" ? "device" : void 0,
    minValue,
    maxValue,
    colorMediaIcon: thermo2Rgb(entry.colorMediaIcon),
    colorMediaArtist: thermo2Rgb(entry.colorMediaArtist),
    colorMediaTitle: thermo2Rgb(entry.colorMediaTitle),
    speakerList: mediaList(entry.speakerList),
    // only an explicit false is written, missing = default (move the music)
    speakerMoveMusic: backend === "alexa2" && entry.speakerMoveMusic === false ? false : void 0,
    playList: mediaList(entry.playList),
    favoriteList: mediaList(entry.favoriteList),
    volumePresets: volumePresets.length ? volumePresets : void 0,
    deactivateDefaultItems: Object.keys(deactivateDefaultItems).length ? deactivateDefaultItems : void 0,
    itemsColorOn: Object.keys(itemsColorOn).length ? itemsColorOn : void 0,
    itemsColorOff: Object.keys(itemsColorOff).length ? itemsColorOff : void 0,
    activateDefaultItems: Object.keys(activateDefaultItems).length ? activateDefaultItems : void 0,
    itemsOrder
  };
  for (const key of Object.keys(media)) {
    if (media[key] === void 0) {
      delete media[key];
    }
  }
  return {
    type: "cardMedia",
    uniqueName: entry.uniqueName,
    heading: "",
    media,
    items: []
  };
}
function applyScrollFields(page, entry) {
  const config = page.config;
  if (!config || !ShareConfig.isScrollCard(config.card) || !(0, import_function_and_const.isPageMenuConfig)(config)) {
    return;
  }
  const scroll = ShareConfig.normalizeScrollFields(entry, config.card);
  config.scrollType = scroll.scrollType;
  config.scrollPresentation = scroll.scrollPresentation;
  if (scroll.scrollPresentation === "auto" && config.scrollPresentation === "auto") {
    config.scrollAutoTiming = scroll.scrollAutoTiming;
  }
}
function isAlwaysOnMode(F) {
  const R = F;
  switch (R) {
    case "always":
    case "none":
    case "ignore":
    case "action":
      return true;
    default:
      (0, import_function_and_const.exhaustiveCheck)(R);
      return false;
  }
}
function alarmButtonData(entry, defaults) {
  var _a;
  const text = (value) => value ? { type: "const", constVal: value } : void 0;
  const isAlarm = ((_a = entry.alarmType) != null ? _a : "unlock") === "alarm";
  const armText = isAlarm ? entry.button1 || (defaults == null ? void 0 : defaults.arm) : entry.button1;
  const disarmText = isAlarm ? entry.button5 || (defaults == null ? void 0 : defaults.disarm) : entry.button5;
  return {
    button1: text(armText),
    button2: text(entry.button2),
    button3: text(entry.button3),
    button4: text(entry.button4),
    button5: text(disarmText),
    button6: text(entry.button6),
    button7: text(entry.button7),
    button8: text(entry.button8)
  };
}
function qrUsesPassword(entry) {
  var _a, _b;
  return ((_a = entry.selType) != null ? _a : 0) === 1 && ((_b = entry.wlantype) != null ? _b : "WPA") !== "nopass";
}
function dataForcardTrash(entry, stateHeadline) {
  let newPage;
  if (!(entry.countItems >= 1 && entry.countItems <= 6)) {
    entry.countItems = 6;
  }
  const pageItems = Array.from({ length: entry.countItems }, (_, i) => {
    const trashRead = (result) => ({
      type: "internal",
      dp: `///pageTrash_${entry.uniqueName}`,
      read: `const entry = Array.isArray(val) ? val[${i}] : undefined; return ${result};`
    });
    return {
      id: `pageItem${i}`,
      role: "text.list",
      type: "text",
      data: {
        enabled: trashRead("!!entry"),
        icon: {
          true: {
            value: trashRead("entry?.icon ?? null"),
            color: trashRead("entry?.color ?? null")
          }
        },
        entity1: {
          value: { type: "const", constVal: true }
        },
        text: {
          true: trashRead("entry?.text ?? null"),
          false: void 0
        },
        text1: {
          true: trashRead("entry?.text1 ?? null"),
          false: void 0
        }
      }
    };
  });
  if (entry.countItems < 6) {
    newPage = {
      uniqueID: entry.uniqueName,
      hidden: !!entry.hidden,
      alwaysOn: entry.alwaysOn,
      dpInit: "",
      template: "entities.waste-calendar",
      config: {
        card: "cardEntities",
        data: {
          headline: stateHeadline != null ? stateHeadline : { type: "const", constVal: entry.headline || "Trash" }
        }
      },
      pageItems
    };
  } else {
    newPage = {
      uniqueID: entry.uniqueName,
      hidden: !!entry.hidden,
      alwaysOn: entry.alwaysOn,
      dpInit: "",
      template: "entities.waste-calendar",
      config: {
        card: "cardSchedule",
        data: {
          headline: stateHeadline != null ? stateHeadline : { type: "const", constVal: entry.headline || "Trash" }
        }
      },
      pageItems
    };
  }
  return newPage;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  AdminConfiguration,
  ITEM_MESSAGE_REPEAT_MS,
  adminScreensaverMessage,
  alarmButtonData,
  buildMediaScriptPage,
  buildThermo2ScriptPage,
  buildThermoScriptPage,
  dataForcardTrash,
  isNewItemMessage,
  navigationTargetProblem,
  panelLabel,
  qrUsesPassword
});
//# sourceMappingURL=admin.js.map
