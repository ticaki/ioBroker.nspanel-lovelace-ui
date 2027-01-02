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
var navigation_exports = {};
__export(navigation_exports, {
  HEADLINE_READ_INTERVAL: () => HEADLINE_READ_INTERVAL,
  Navigation: () => Navigation,
  PAGE_SWITCH_MAX_WAIT_MS: () => PAGE_SWITCH_MAX_WAIT_MS,
  SCREENSAVER_NAV_INDEX: () => SCREENSAVER_NAV_INDEX,
  isNavigationItemConfig: () => isNavigationItemConfig,
  isNavigationItemConfigArray: () => isNavigationItemConfigArray
});
module.exports = __toCommonJS(navigation_exports);
var import_node_async_hooks = require("node:async_hooks");
var import_library = require("../controller/library");
var import_Color = require("../const/Color");
var import_icon_mapping = require("../const/icon_mapping");
var import_tools = require("../const/tools");
var import_definition = require("../const/definition");
var import_default_pages = require("../const/default-pages");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_knob = require("../types/knob");
var import_navigation_locked = require("./navigation-locked");
const PAGE_SWITCH_MAX_WAIT_MS = 1e4;
const SCREENSAVER_NAV_INDEX = -2;
const SCREENSAVER_NAV_ICON = "power-sleep";
function isNavigationItemConfigArray(a) {
  if (!a) {
    return false;
  }
  for (const n of a) {
    if (!isNavigationItemConfig(n)) {
      return false;
    }
  }
  return true;
}
function isNavigationItemConfig(a) {
  if (a === void 0) {
    return false;
  }
  if (a === null) {
    return true;
  }
  if (typeof a !== "object" || !a.name || typeof a.name !== "string") {
    return false;
  }
  if (a.left && typeof a.left !== "object") {
    return false;
  }
  if (a.right && typeof a.right !== "object") {
    return false;
  }
  if (!a.page || typeof a.page !== "string") {
    return false;
  }
  if (a.right && (a.right.single && typeof a.right.single !== "string" || a.right.double && typeof a.right.double !== "string")) {
    return false;
  }
  if (a.left && (a.left.single && typeof a.left.single !== "string" || a.left.double && typeof a.left.double !== "string")) {
    return false;
  }
  return true;
}
const HEADLINE_READ_INTERVAL = 6e5;
class Navigation extends import_library.BaseClass {
  panel;
  database = [];
  navigationConfig;
  mainPage = import_default_pages.mainPageName;
  _currentItem = 0;
  /** object definition of `cmd.goToNavigationPoint` of this panel, built with its states on the first write */
  navigationPointObject;
  infityCounter = 0;
  /** links to a node without page that were already reported (`<origin>\u0000<target>`) - one warning per start */
  reportedMissingTargets = /* @__PURE__ */ new Set();
  /** panel model `knob`: the headlines of the pages, for the page list */
  pageHeadlines = /* @__PURE__ */ new Map();
  /** panel model `knob`: the page list sent last, undefined = none since the start of the knob */
  sentPageList;
  /** generation of the page list sent last, 0 = none yet */
  pageListGeneration = 0;
  pageListCutReported = false;
  headlineInterval;
  get currentItem() {
    return this._currentItem;
  }
  set currentItem(value) {
    const c = this.navigationConfig[value];
    if (c) {
      if (!this.navigationPointObject) {
        const obj = structuredClone(import_definition.genericStateObjects.panel.panels.cmd.goToNavigationPoint);
        obj.common.states = this.buildCommonStates();
        this.navigationPointObject = obj;
      }
      this.library.writedp(`panels.${this.panel.name}.cmd.goToNavigationPoint`, c.name, this.navigationPointObject).catch((e) => {
        this.log.error(`Cannot write navigation position: ${e instanceof Error ? e.message : String(e)}`);
      });
    }
    this._currentItem = value;
  }
  constructor(config) {
    super(config.adapter, `${config.panel.friendlyName}-navigation`);
    this.panel = config.panel;
    this.navigationConfig = structuredClone(config.navigationConfig).filter(
      (a) => a != null
    );
  }
  async init() {
    this.database = [];
    this.sentPageList = void 0;
    this.pageHeadlines.clear();
    let serviceLeft = "";
    let serviceRight = "";
    let serviceID = null;
    this.navigationConfig.sort((a, b) => {
      if (a.name === b.name) {
        return 0;
      }
      if (a.name === import_default_pages.mainPageName) {
        return -1;
      }
      if (b.name === import_default_pages.mainPageName) {
        return 1;
      }
      return a.name.localeCompare(b.name);
    });
    const effectiveMain = this.getMainNodeName();
    if (this.mainPage === import_default_pages.mainPageName && effectiveMain !== import_default_pages.mainPageName) {
      this.mainPage = effectiveMain;
    }
    for (let a = 0; a < this.navigationConfig.length; a++) {
      const c = this.navigationConfig[a];
      if (!c) {
        continue;
      }
      if (c.left?.single === "///service") {
        serviceRight = c.name;
      }
      if (c.right?.single === "///service") {
        serviceLeft = c.name;
      }
      if (c.name === "///service") {
        if (serviceID !== null) {
          this.log.warn(`Multiple "///service" nodes detected (at least at indices ${serviceID} and ${a}).`);
        }
        serviceID = a;
      }
      const pageID = this.panel.getPagebyUniqueID(c.page);
      if (pageID !== null) {
        this.database[a] = { page: pageID, left: {}, right: {}, index: a };
      }
    }
    if (serviceID !== null) {
      const c = this.navigationConfig[serviceID];
      if (c) {
        c.left = { single: serviceLeft || import_default_pages.mainPageName };
        if (serviceRight) {
          c.right = { single: serviceRight };
        } else {
          delete c.right;
        }
      }
    }
    for (let a = 0; a < this.database.length; a++) {
      const c = this.navigationConfig[a];
      const i = this.database[a];
      if (!c || !i) {
        continue;
      }
      for (const nk of ["left", "right"]) {
        const r = c[nk];
        if (!r) {
          continue;
        }
        for (const nk2 of ["single", "double"]) {
          const r2 = r[nk2];
          if (!r2) {
            continue;
          }
          if (r2 === import_adminShareConfig.screensaverTargetPage) {
            i[nk][nk2] = SCREENSAVER_NAV_INDEX;
            continue;
          }
          let found = this.navigationConfig.find((entry) => entry && entry.name === r2);
          if (!found && r2 === import_default_pages.mainPageName && effectiveMain !== import_default_pages.mainPageName) {
            found = this.navigationConfig.find((entry) => entry && entry.name === effectiveMain);
          }
          if (found) {
            const idx = this.navigationConfig.indexOf(found);
            i[nk][nk2] = idx;
            if (!this.database[idx]) {
              this.reportMissingTarget(c.name, found.name);
            }
          } else {
            this.log.warn(`Didn't find a navigation node with name "${r2}".`);
          }
        }
      }
    }
    const db = this.getDatabase();
    const names = [];
    if (db) {
      for (const p of db) {
        if (p?.page) {
          names.push(p.page.name);
        }
      }
      const o = await this.adapter.getObjectAsync(`panels.${this.panel.name}`);
      if (!o) {
        this.log.error(`Panel object not found: panels.${this.panel.name}`);
        return;
      }
      if (!o.native) {
        o.native = {};
      }
      o.native.navigationNodes = names;
      await this.adapter.setObject(`panels.${this.panel.name}`, o);
    }
  }
  // -----------------------------------------------------------------------------------------------------------
  // page switches run one after the other
  /** the page switch that is running; what it calls itself belongs to it and does not wait */
  switchContext = new import_node_async_hooks.AsyncLocalStorage();
  runningSwitch;
  /** the page switch asked for last, undefined when it is done: nothing to wait for */
  lastSwitch;
  /** ends with the page switch asked for last */
  switchQueue = Promise.resolve();
  /** number of the page switch asked for last */
  switchRequested = 0;
  /** a page that was not shown because a newer switch followed; shown after all if that one shows nothing */
  skippedPage;
  /** ends the waiting of the switches in the queue */
  switchWaits = /* @__PURE__ */ new Set();
  /**
   * Every page switch of the navigation goes through here. They run strictly one after the other: a new one waits
   * until the running one is done (its page is registered, its content sent), otherwise two quick steps overlap in
   * `panel.setActivePage`. A switch that is running calls other switches directly (e.g. the skip of a locked page).
   * A failing switch does not stop the ones behind it.
   *
   * @param label what is asked for, for the log
   * @param run the switch
   * @returns when the switch is done
   */
  async queuePageSwitch(label, run) {
    const own = this.switchContext.getStore();
    if (own && own === this.runningSwitch) {
      await run();
      return;
    }
    const current = { nr: ++this.switchRequested, label };
    const before = this.lastSwitch;
    const previous = this.switchQueue;
    this.lastSwitch = current;
    let done = () => void 0;
    this.switchQueue = new Promise((resolve) => done = resolve);
    try {
      if (before) {
        const start = Date.now();
        const inTime = await this.waitForPageSwitch(previous);
        if (this.unload) {
          return;
        }
        const text = `Page switch #${current.nr} (${label}) waited ${Date.now() - start} ms for #${before.nr} (${before.label})`;
        if (inTime) {
          this.log.debug(`${text}.`);
        } else {
          this.log.warn(`${text} and goes on without its end.`);
        }
      }
      this.runningSwitch = current;
      await this.switchContext.run(current, async () => {
        await run();
        if (this.skippedPage && !this.isSuperseded(current)) {
          await this.showSkippedPage();
        }
      });
    } finally {
      if (this.runningSwitch === current) {
        this.runningSwitch = void 0;
      }
      if (this.lastSwitch === current) {
        this.lastSwitch = void 0;
      }
      done();
    }
  }
  /**
   * Waits for the end of the page switch before, at most {@link PAGE_SWITCH_MAX_WAIT_MS}.
   *
   * @param previous ends with the page switch before
   * @returns false if the time ran out
   */
  async waitForPageSwitch(previous) {
    return new Promise((resolve) => {
      const wait = { release: () => void 0 };
      const finish = (inTime) => {
        this.switchWaits.delete(wait.release);
        if (wait.timer !== void 0) {
          this.adapter.clearTimeout(wait.timer);
          wait.timer = void 0;
        }
        resolve(inTime);
      };
      wait.release = () => finish(false);
      wait.timer = this.adapter.setTimeout(wait.release, PAGE_SWITCH_MAX_WAIT_MS);
      this.switchWaits.add(wait.release);
      void previous.then(() => finish(true));
    });
  }
  /**
   * @param current a page switch, not given = the running one
   * @returns true if a newer page switch was asked for meanwhile
   */
  isSuperseded(current = this.switchContext.getStore()) {
    return current !== void 0 && current.nr < this.switchRequested;
  }
  /** Shows the page a superseded switch left out, if no page was shown since. */
  async showSkippedPage() {
    const skipped = this.skippedPage;
    this.skippedPage = void 0;
    if (skipped) {
      await this.panel.setActivePage(skipped.page);
    }
  }
  /**
   * Makes the page of a node the active one. If a newer page switch is already asked for, the page is left out: it
   * is neither registered nor sent, only the position moved on. A node with actions of its own is always shown.
   *
   * @param item the node
   */
  async activateItem(item) {
    const current = this.switchContext.getStore();
    if (current && this.isSuperseded(current) && !this.navigationConfig[item.index]?.optional) {
      this.log.debug(
        `Page switch #${current.nr} to "${item.page.name}" skipped, #${this.switchRequested} followed.`
      );
      this.skippedPage = { page: item.page, nr: current.nr };
      return;
    }
    this.skippedPage = void 0;
    await this.panel.setActivePage(item.page);
    await this.optionalActions(item);
  }
  async setPageByIndex(index, d) {
    await this.queuePageSwitch(
      `node ${this.navigationConfig[index ?? -1]?.name ?? index}`,
      () => this.switchToIndex(index, d)
    );
  }
  async switchToIndex(index, d) {
    if (index === SCREENSAVER_NAV_INDEX) {
      this.infityCounter = 0;
      this.skippedPage = void 0;
      await this.panel.activateScreensaver();
      return;
    }
    if (index !== -1 && index !== void 0) {
      const item = this.database[index];
      if (!item && this.navigationConfig[index]) {
        this.infityCounter = 0;
        await this.showNavigationError(index);
        return;
      }
      if (item) {
        if (this.panel.hideCards && item.page.hidden && !d) {
          await this.showSkippedPage();
          await this.showLockedPage(item.page.name);
          return;
        }
        this.currentItem = index;
        if (this.panel.hideCards && item.page.hidden && d) {
          this.infityCounter++;
          if (this.infityCounter > 10) {
            this.log.error(
              `Infinite loop detected in navigation: hidden - ${item.page.id} - ${item.page.name} - set navigation to main page.`
            );
            await this.setTargetPageByName(this.mainPage);
            this.infityCounter = 0;
            return;
          }
          await this.go(d, true);
          return;
        }
        this.infityCounter = 0;
        await this.activateItem(item);
      }
    }
  }
  getDatabase() {
    return this.database;
  }
  /**
   * A targeted navigation to a locked page (`hidden` while the panel hides pages): the page stays closed,
   * the panel shows the notification "page locked" instead.
   *
   * @param name Name of the locked page.
   */
  async showLockedPage(name) {
    this.log.debug(`Navigation to "${name}" is locked (hidden + hideCards).`);
    const text = this.library.getTranslation(import_navigation_locked.LOCKED_PAGE_TEXT_KEY);
    await this.panel.statesControler.setInternalState(
      `${this.panel.name}/cmd/popupNotificationCustom`,
      JSON.stringify((0, import_navigation_locked.lockedPageNotification)(text, this.panel.info.nspanel.model)),
      false
    );
  }
  /**
   * Logs a link to a node without page once per origin and target.
   *
   * @param origin Name of the node the link belongs to.
   * @param target Name of the node without page.
   */
  reportMissingTarget(origin, target) {
    const key = `${origin}\0${target}`;
    if (this.reportedMissingTargets.has(key)) {
      return;
    }
    this.reportedMissingTargets.add(key);
    this.log.warn(
      `Navigation of page "${origin}": target "${target}" has no page (script page dropped or admin page missing).`
    );
  }
  /**
   * Shows the system page {@link navigationErrorPageName} for a link to a node without page: it names the
   * missing target and the page the link came from, its back arrow leads to that page. Without the system
   * page (or when the link comes from the system page itself) nothing happens but the warning.
   *
   * @param targetIndex Index of the node without page.
   */
  async showNavigationError(targetIndex) {
    const target = this.navigationConfig[targetIndex]?.name ?? String(targetIndex);
    const errorIndex = this.navigationConfig.findIndex((a) => a && a.name === import_adminShareConfig.navigationErrorPageName);
    const errorItem = errorIndex === -1 ? void 0 : this.database[errorIndex];
    const originIndex = this.currentItem;
    const origin = this.navigationConfig[originIndex]?.name ?? "";
    this.reportMissingTarget(origin, target);
    if (!errorItem) {
      this.log.debug(`Navigation target "${target}" has no page and there is no system page to show it.`);
      return;
    }
    if (originIndex !== errorIndex && this.database[originIndex]) {
      errorItem.left = { single: originIndex };
      await this.panel.statesControler.setInternalState(
        `${this.panel.name}/info/navigationErrorOrigin`,
        origin,
        false
      );
    }
    await this.panel.statesControler.setInternalState(
      `${this.panel.name}/info/navigationErrorTarget`,
      target,
      false
    );
    this.currentItem = errorIndex;
    this.skippedPage = void 0;
    await this.panel.setActivePage(errorItem.page);
  }
  /**
   * @param n name of a navigation target
   * @returns true when {@link setTargetPageByName} finds it: a node of this panel or the screensaver
   */
  hasTarget(n) {
    return n === import_adminShareConfig.screensaverTargetPage || this.navigationConfig.some((a) => a && a.name === n);
  }
  async setTargetPageByName(n) {
    await this.queuePageSwitch(`target ${n}`, () => this.switchToName(n));
  }
  async switchToName(n) {
    if (n === import_adminShareConfig.screensaverTargetPage) {
      this.skippedPage = void 0;
      await this.panel.activateScreensaver();
      return;
    }
    const index = this.navigationConfig.findIndex((a) => a && a.name === n);
    if (index !== -1) {
      await this.setPageByIndex(index);
    } else {
      this.log.warn(`Dont find navigation target for ${n}`);
    }
  }
  setMainPageByName(n) {
    const index = this.navigationConfig.findIndex((a) => a && a.name === n);
    if (index !== -1 && this.database[index]) {
      this.mainPage = this.navigationConfig[index].name;
    } else {
      this.log.warn(`Dont find navigation main page for ${n}`);
    }
  }
  buildCommonStates() {
    const result = {};
    const clone = structuredClone(this.navigationConfig);
    clone.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      if (!(bName.startsWith("///") && aName.startsWith("///"))) {
        if (bName.startsWith("///")) {
          return -1;
        }
        if (aName.startsWith("///")) {
          return 1;
        }
      }
      if (aName > bName) {
        return 1;
      }
      if (aName < bName) {
        return -1;
      }
      return 0;
    });
    for (const n of clone) {
      if (n) {
        result[n.name] = n.name;
      }
    }
    return result;
  }
  goLeft(short) {
    void this.go("left", short);
  }
  goRight(short) {
    void this.go("right", short);
  }
  /**
   * A step in a direction. The target is read when the step is at the turn: two quick steps lead two nodes on.
   *
   * @param d direction
   * @param single the simple target also when there is one for the long press
   * @returns when the page switch is done
   */
  async go(d, single = false) {
    try {
      await this.queuePageSwitch(`${single ? "step" : "long step"} ${d}`, () => this.step(d, single));
    } catch (e) {
      this.log.error(`Navigation ${d} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  async step(d, single) {
    const i = this.database[this.currentItem];
    if (!i) {
      this.log.warn(`No navigation item found for current index ${this.currentItem}`);
      return;
    }
    if (!i[d]) {
      this.log.debug(`No navigation direction ${d} found for current index ${this.currentItem}`);
      return;
    }
    if (i[d].double !== void 0 && i[d].single !== void 0 && !single) {
      const index = i[d].double;
      await this.setPageByIndex(index, d);
    } else {
      if (i[d].single !== void 0) {
        const index = i[d].single;
        await this.setPageByIndex(index, d);
        this.log.debug(`Navigation single click with target ${i[d].single} done.`);
        return;
      } else if (i[d].double !== void 0) {
        const index = i[d].double;
        await this.setPageByIndex(index, d);
        this.log.debug(`Navigation single click (use double target) with target ${i[d].double} done.`);
        return;
      }
      this.log.debug("Navigation single click - failed.");
    }
  }
  async optionalActions(item) {
    if (!item) {
      return;
    }
    const nItem = this.navigationConfig[item.index];
    if (!nItem) {
      return;
    }
    if (nItem.optional === "notifications") {
      if (this.panel.controller.systemNotification.getCount() !== 0) {
        await this.panel.statesControler.setInternalState(
          `${this.panel.name}/cmd/NotificationNext`,
          true,
          false
        );
      }
    }
  }
  /**
   * Icon and color field of a direction with a double target. The NSPanel shows only this one; a knob gets the single
   * target in front of it when there are both, it switches between them with a double click.
   *
   * @param single the single target, undefined when there is none
   * @param double icon and color of the double target
   * @param arrow icon and color of a direction with the single target only
   * @returns the two fields
   */
  doubleTarget(single, double, arrow) {
    const icon = import_icon_mapping.Icons.GetIcon(double.icon);
    const color = import_Color.Color.rgb_dec565(double.color);
    if (single === void 0 || !(0, import_knob.isKnobModel)(this.panel?.info?.nspanel?.model)) {
      return { icon, color: String(color) };
    }
    const first = import_icon_mapping.Icons.GetIcon(single === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : arrow.icon);
    return {
      icon: (0, import_knob.knobNavigationPair)(first, icon),
      color: (0, import_knob.knobNavigationPair)(import_Color.Color.rgb_dec565(arrow.color), color)
    };
  }
  /**
   * The navigation fields of a page: per direction type, id, icon, color and two empty fields.
   *
   * @param side only this direction, not given = both
   * @param index node of the navigation, not given = the node the navigation stands on
   * @returns the fields, joined with `~`
   */
  buildNavigationString(side, index = this.currentItem) {
    const item = this.database[index];
    if (!item) {
      return "";
    }
    let navigationString = "";
    if (!side || side === "left") {
      if (item.left.single !== void 0 && item.left.double === void 0) {
        navigationString = (0, import_tools.getPayloadRemoveTilde)(
          "button",
          "bSubPrev",
          item.left.single === SCREENSAVER_NAV_INDEX ? import_icon_mapping.Icons.GetIcon(SCREENSAVER_NAV_ICON) : item.left.double === void 0 ? import_icon_mapping.Icons.GetIcon("arrow-left-bold") : import_icon_mapping.Icons.GetIcon("arrow-top-left-bold-outline"),
          item.left.double === void 0 ? String(import_Color.Color.rgb_dec565(import_Color.Color.navLeft)) : String(import_Color.Color.rgb_dec565(import_Color.Color.navDownLeft)),
          "",
          ""
        );
      } else if (item.left.double !== void 0) {
        const double = {
          icon: item.left.double === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : "arrow-up-bold",
          color: import_Color.Color.navParent
        };
        const { icon, color } = this.doubleTarget(item.left.single, double, {
          icon: "arrow-left-bold",
          color: import_Color.Color.navLeft
        });
        navigationString = (0, import_tools.getPayloadRemoveTilde)("button", "bUp", icon, color, "", "");
      } else {
        navigationString = (0, import_tools.getPayload)("", "", "", "", "", "");
      }
    }
    let navigationString2 = "";
    if (!side || side === "right") {
      if (item.right.single !== void 0 && item.right.double === void 0) {
        navigationString2 = (0, import_tools.getPayloadRemoveTilde)(
          "button",
          "bSubNext",
          item.right.single === SCREENSAVER_NAV_INDEX ? import_icon_mapping.Icons.GetIcon(SCREENSAVER_NAV_ICON) : item.right.double === void 0 ? import_icon_mapping.Icons.GetIcon("arrow-right-bold") : import_icon_mapping.Icons.GetIcon("arrow-top-right-bold-outline"),
          item.right.double === void 0 ? String(import_Color.Color.rgb_dec565(import_Color.Color.navRight)) : String(import_Color.Color.rgb_dec565(import_Color.Color.navDownRight)),
          "",
          ""
        );
      } else if (item.right.double !== void 0) {
        const double = {
          icon: item.right.double === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : "home",
          color: import_Color.Color.navHome
        };
        const { icon, color } = this.doubleTarget(item.right.single, double, {
          icon: "arrow-right-bold",
          color: import_Color.Color.navRight
        });
        navigationString2 = (0, import_tools.getPayloadRemoveTilde)("button", "bHome", icon, color, "", "");
      } else {
        navigationString2 = (0, import_tools.getPayload)("", "", "", "", "", "");
      }
    }
    if (side === "left") {
      return navigationString;
    } else if (side === "right") {
      return navigationString2;
    }
    return (0, import_tools.getPayload)(navigationString, navigationString2);
  }
  resetPosition(force = false) {
    if (!force && this.adapter.config.rememberLastSite === true) {
      return;
    }
    const index = this.navigationConfig.findIndex((a) => a && a.name === this.mainPage);
    if (index !== -1 && this.database[index]) {
      this.currentItem = index;
    }
  }
  getCurrentMainPoint() {
    const index = this.navigationConfig.findIndex((a) => a && a.name === this.mainPage);
    if (index === -1) {
      return this.getMainNodeName();
    }
    const item = this.navigationConfig[index];
    return item ? item.name : this.getMainNodeName();
  }
  /**
   * @returns name and page of the node that acts as start page, undefined when it has no page
   */
  getMainNode() {
    const name = this.getMainNodeName();
    const page = this.database[this.navigationConfig.findIndex((a) => a.name === name)]?.page;
    return page ? { name, page } : void 0;
  }
  /**
   * Shows a page and moves the position onto its node, so its arrows lead on from there. A page without a node of its
   * own (generated below another page) is only shown.
   *
   * @param page the page
   */
  async showPage(page) {
    await this.queuePageSwitch(`page ${page.name}`, async () => {
      const index = this.database.findIndex((item) => item?.page === page);
      if (index !== -1) {
        this.currentItem = index;
      }
      this.skippedPage = void 0;
      await this.panel.setActivePage(page);
    });
  }
  /**
   * Name of the node that acts as start page.
   *
   * Prefers the node named {@link mainPageName}; if the configuration has none, the first
   * regular (non service) node is used so that links to the start page stay resolvable.
   *
   * @returns Name of the start page node.
   */
  getMainNodeName() {
    if (this.navigationConfig.some((a) => a && a.name === import_default_pages.mainPageName)) {
      return import_default_pages.mainPageName;
    }
    const first = this.navigationConfig.find((a) => a && !a.name.startsWith("///"));
    return first ? first.name : import_default_pages.mainPageName;
  }
  getCurrentMainPage() {
    const index = this.navigationConfig.findIndex((a) => a && a.name === this.mainPage);
    if (index === -1 || this.database[index] == null) {
      if (this.database[0]?.page == null) {
        return void 0;
      }
      return this.database[0]?.page;
    }
    return this.database[index]?.page;
  }
  getCurrentPage() {
    const page = this.database[this.currentItem];
    if (page == null) {
      const index = this.database.findIndex((a) => a && a.page !== null);
      if (index === -1) {
        this.log.error("No valid page found in navigation database.");
        return void 0;
      }
      return this.database[index].page;
    }
    return page.page;
  }
  async setCurrentPage() {
    let page = this.database[this.currentItem];
    if (page == null) {
      const index = this.database.findIndex((a) => a && a.page !== null);
      if (index === -1) {
        this.log.error("No valid page found in navigation database.");
        return;
      }
      page = this.database[index];
    }
    if (page) {
      await this.setPageByIndex(page.index);
    }
  }
  // -----------------------------------------------------------------------------------------------------------
  // panel model `knob`: the pages of the level as a list (`pageList`), the knob pages through it itself
  get isKnob() {
    return (0, import_knob.isKnobModel)(this.panel?.info?.nspanel?.model);
  }
  /**
   * The level of a node: all nodes reached from it with the simple targets (next / prev) alone. Forwards until there
   * is no target, the screensaver, a node without page or a node already taken, then from the first one backwards
   * with the same ends.
   *
   * @param start node to start from, it has a page
   * @returns the nodes in paging order, a ring from the start page on
   */
  collectLevel(start) {
    const level = [start];
    const walk = (from, d) => {
      const target = this.database[from]?.[d].single;
      return target === void 0 || target === SCREENSAVER_NAV_INDEX || !this.database[target] || level.includes(target) ? void 0 : target;
    };
    for (let next = walk(start, "right"); next !== void 0; next = walk(next, "right")) {
      level.push(next);
    }
    for (let prev = walk(level[0], "left"); prev !== void 0; prev = walk(level[0], "left")) {
      level.unshift(prev);
    }
    if (level.length > 1 && this.isRing(level)) {
      const main = this.navigationConfig.findIndex((a) => a && a.name === this.mainPage);
      const first = level.includes(main) ? level.indexOf(main) : level.indexOf(Math.min(...level));
      return [...level.slice(first), ...level.slice(0, first)];
    }
    return level;
  }
  /**
   * @param level nodes of a level in paging order
   * @returns true when the level closes: next of the last one is the first one and prev of the first one the last one
   */
  isRing(level) {
    const first = level[0];
    const last = level[level.length - 1];
    return this.database[last]?.right.single === first && this.database[first]?.left.single === last;
  }
  /**
   * The targets of a direction, by the rule of {@link go}: the first assignment is the simple target or, without
   * one, the double one; a second assignment exists only with both.
   *
   * @param index node
   * @param d direction
   * @returns the nodes, undefined without a target
   */
  targetsOf(index, d) {
    const links = this.database[index]?.[d];
    if (!links) {
      return void 0;
    }
    if (links.single !== void 0) {
      return links.double !== void 0 ? { first: links.single, second: links.double } : { first: links.single };
    }
    return links.double !== void 0 ? { first: links.double } : void 0;
  }
  /**
   * @param nodes nodes of the level that become entries
   * @param level all nodes of the level
   * @returns the targets of these nodes outside the level, every node once, in the order they are met
   */
  extraNodesOf(nodes, level) {
    const extra = [];
    for (const node of nodes) {
      for (const d of ["left", "right"]) {
        const targets = this.targetsOf(node, d);
        for (const target of targets ? [targets.first, targets.second] : []) {
          if (target !== void 0 && !level.has(target) && !extra.includes(target)) {
            extra.push(target);
          }
        }
      }
    }
    return extra;
  }
  /**
   * The entries of a level: its nodes in paging order, behind them the targets outside of it. More than
   * {@link KNOB_PAGE_LIST_MAX_ENTRIES} is a configuration error: it is reported once and the list is cut there.
   *
   * @param level all nodes of the level in paging order
   * @param current node the navigation stands on
   * @returns the nodes that become entries and how many of them are nodes of the level
   */
  entryNodesOf(level, current) {
    const nodes = [...level, ...this.extraNodesOf(level, new Set(level))];
    if (nodes.length > import_knob.KNOB_PAGE_LIST_MAX_ENTRIES && !this.pageListCutReported) {
      this.pageListCutReported = true;
      this.log.error(
        `Panel "${this.panel.friendlyName}": the level of page "${this.navigationConfig[current]?.name}" has ${level.length} pages (${nodes.length} with the targets outside of it), a knob takes at most ${import_knob.KNOB_PAGE_LIST_MAX_ENTRIES}. Split the level, the pages beyond the limit are cut off.`
      );
    }
    return {
      nodes: nodes.slice(0, import_knob.KNOB_PAGE_LIST_MAX_ENTRIES),
      level: Math.min(level.length, import_knob.KNOB_PAGE_LIST_MAX_ENTRIES)
    };
  }
  /**
   * @param page a page
   * @returns the flags of its entry in the page list
   */
  pageFlags(page) {
    return (this.panel.hideCards && page.hidden ? import_knob.KNOB_PAGE_FLAGS.locked : 0) | (page.knobPagesItself() ? import_knob.KNOB_PAGE_FLAGS.pagesItself : 0);
  }
  /**
   * @param index node of the navigation or {@link SCREENSAVER_NAV_INDEX}
   * @returns headline, page type and flags of its entry; a node without page is the system page that names it
   */
  pageEntryOf(index) {
    if (index === SCREENSAVER_NAV_INDEX) {
      return { headline: "", type: import_knob.KNOB_PAGE_LIST_SCREENSAVER, flags: 0 };
    }
    const page = this.database[index]?.page ?? this.database[this.navigationConfig.findIndex((a) => a && a.name === import_adminShareConfig.navigationErrorPageName)]?.page;
    if (!page) {
      return { headline: this.navigationConfig[index]?.name ?? "", type: "", flags: 0 };
    }
    return {
      headline: this.pageHeadlines.get(page)?.text ?? "",
      type: page.getKnobPageType(),
      flags: this.pageFlags(page)
    };
  }
  /**
   * @param index node of the level
   * @param d direction
   * @param entryOf number of the entry of a node, undefined for a node that is no entry
   * @returns the field of this direction: targets, icons and colors as the page shows them
   */
  pageSideOf(index, d, entryOf) {
    const targets = this.targetsOf(index, d);
    if (!targets || entryOf(targets.first) === void 0 && (targets.second === void 0 || entryOf(targets.second) === void 0)) {
      return void 0;
    }
    const fields = this.buildNavigationString(d, index).split("~");
    const icons = (0, import_knob.parseKnobNavigationPair)(fields[2] ?? "");
    const colors = (0, import_knob.parseKnobNavigationPair)(fields[3] ?? "");
    const first = { entry: entryOf(targets.first), icon: icons.first, color: colors.first };
    if (targets.second === void 0) {
      return { first };
    }
    return {
      first,
      second: {
        entry: entryOf(targets.second),
        icon: icons.second ?? icons.first,
        color: colors.second ?? colors.first
      }
    };
  }
  /**
   * @param list nodes of the entries and of the level
   * @param list.nodes nodes of the entries
   * @param list.levelNodes all nodes of the level
   * @param current node the navigation stands on
   * @param otherwise position when `current` is no node of the level and no entry
   * @returns the entry of `current`; a page of the level that is cut off has none, that is the number of entries
   */
  static pagePosition(list, current, otherwise) {
    const entry = list.nodes.indexOf(current);
    if (entry !== -1) {
      return entry;
    }
    return list.levelNodes.includes(current) ? list.nodes.length : otherwise;
  }
  /**
   * @param levelNodes all nodes of the level in paging order
   * @param current node the navigation stands on
   * @param otherwise entry to name when `current` is none
   * @returns the list
   */
  buildPageList(levelNodes, current, otherwise = 0) {
    const { nodes, level } = this.entryNodesOf(levelNodes, current);
    const entryOf = (node) => {
      const entry = nodes.indexOf(node);
      return entry === -1 ? void 0 : entry;
    };
    const entries = nodes.map((node, entry) => {
      const base = this.pageEntryOf(node);
      if (entry >= level) {
        return base;
      }
      const left = this.pageSideOf(node, "left", entryOf);
      const right = this.pageSideOf(node, "right", entryOf);
      return { ...base, ...left ? { left } : {}, ...right ? { right } : {} };
    });
    return {
      position: Navigation.pagePosition({ nodes, levelNodes }, current, otherwise),
      level,
      ring: this.isRing(nodes.slice(0, level)),
      entries,
      nodes,
      levelNodes: [...levelNodes]
    };
  }
  /**
   * Panel model `knob`: headline and page type of all pages of the level the navigation stands on, with the targets
   * of both directions and both assignments. Level = all nodes reached from the current page with next / prev alone;
   * targets outside of it (page above, start page, screensaver) follow as extra entries. The headlines are the ones
   * the adapter knows ({@link readPageHeadlines}, {@link onHeadlineShown}), no page is shown for it.
   *
   * @returns the list, undefined while the navigation stands on a node without page
   */
  getHeadlinesAndTypes() {
    const current = this.currentItem;
    if (!this.database[current]) {
      return void 0;
    }
    return this.buildPageList(this.collectLevel(current), current);
  }
  /**
   * @param list a list
   * @returns its entries as one text: two lists with the same text have the same content
   */
  static pageListContent(list) {
    return [list.level, list.ring ? 1 : 0, ...list.entries.map((entry) => (0, import_knob.knobPageEntryFields)(entry).join("~"))].join(
      "~"
    );
  }
  /**
   * Sends a page list to the knob, every part as a message of its own.
   *
   * @param list the list
   * @param generation its generation
   */
  sendPageList(list, generation) {
    this.sentPageList = { ...list, generation, content: Navigation.pageListContent(list) };
    const payloads = (0, import_knob.knobPageListPayloads)({ ...list, generation });
    this.log.debug(
      `Page list ${generation}: ${list.entries.length} entries (${list.level} of the level) in ${payloads.length} message(s), position ${list.position}.`
    );
    for (const payload of payloads) {
      this.panel.panelSend.addMessage(payload, false);
    }
  }
  /**
   * Sends the list of the level the navigation stands on, with a new generation.
   *
   * @returns the list, undefined when there is none
   */
  sendNewPageList() {
    const list = this.getHeadlinesAndTypes();
    if (!list) {
      return void 0;
    }
    this.pageListGeneration = this.pageListGeneration >= import_knob.KNOB_PAGE_LIST_MAX_GENERATION ? 1 : this.pageListGeneration + 1;
    this.sendPageList(list, this.pageListGeneration);
    return this.sentPageList;
  }
  /**
   * The list the knob has, built again with what the adapter knows now.
   *
   * @param sent the list sent last
   * @returns the same level and the same entries with their present content
   */
  rebuildPageList(sent) {
    return this.buildPageList(sent.levelNodes, this.currentItem, sent.position);
  }
  /**
   * Something an entry shows may have changed (headline, lock, flags, a target): when the list the knob has differs
   * from what the adapter knows now, it goes out again with a new generation. Nothing happens before the first list.
   */
  refreshPageList() {
    const sent = this.sentPageList;
    if (!this.isKnob || !sent) {
      return;
    }
    const list = this.rebuildPageList(sent);
    if (Navigation.pageListContent(list) === sent.content) {
      return;
    }
    this.pageListGeneration = this.pageListGeneration >= import_knob.KNOB_PAGE_LIST_MAX_GENERATION ? 1 : this.pageListGeneration + 1;
    this.sendPageList(list, this.pageListGeneration);
  }
  /**
   * Panel model `knob`: field 2 of the `pageType` of a card. A page that is the page of the node the navigation
   * stands on gets generation and entry of the page list; when the node is not in the level of the list sent last
   * (another level, the first page after a start), the list of its level goes out first. Every other page (generated
   * below another page, shown without its node) gets no field and no list.
   *
   * @param page the page whose `pageType` is sent
   * @returns `<generation>?<position>`, empty for a page without an entry and for every other panel model
   */
  knobPageTypeField(page) {
    if (!this.isKnob || this.database[this.currentItem]?.page !== page) {
      return "";
    }
    let sent = this.sentPageList;
    if (sent && sent.levelNodes.includes(this.currentItem)) {
      this.refreshPageList();
      sent = this.sentPageList;
    } else {
      sent = this.sendNewPageList();
    }
    if (!sent) {
      return "";
    }
    const position = sent.nodes.indexOf(this.currentItem);
    return position === -1 || position >= sent.level ? "" : (0, import_knob.knobPageTypePosition)(sent.generation, position);
  }
  /**
   * The knob asks for the list (`event,pageList,<generation>`), or it named a generation it does not have: the list
   * sent last goes out again, with the entry the navigation stands on now. Without one the list of the level is sent.
   */
  resendPageList() {
    if (!this.isKnob) {
      return;
    }
    const sent = this.sentPageList;
    if (!sent) {
      this.sendNewPageList();
      return;
    }
    const position = Navigation.pagePosition(sent, this.currentItem, sent.position);
    this.sendPageList({ ...sent, position }, sent.generation);
  }
  /**
   * The knob asks for a page of its list (`event,pageGo,<generation>,<position>`): the navigation jumps to the node
   * of the entry, no page between is shown. With another generation than the one of the list sent last, or an entry
   * beyond it, the navigation stays where it is and the list goes out again.
   *
   * @param go the event, undefined for invalid fields
   */
  async onPageGo(go) {
    if (!this.isKnob) {
      return;
    }
    const sent = this.sentPageList;
    const node = go && sent && go.generation === sent.generation ? sent.nodes[go.position] : void 0;
    if (node === void 0) {
      this.log.debug(
        `pageGo ${go ? `${go.generation}/${go.position}` : "(invalid)"} does not fit page list ${sent?.generation ?? "none"} - send the list again.`
      );
      this.resendPageList();
      return;
    }
    await this.setPageByIndex(node);
  }
  /**
   * A page sends its content with this headline (panel model `knob`). The list goes out again at once when the flags of
   * its entry changed, or a headline that is no state (text of another device, translation). The value of a state is
   * only kept: the entry follows with the next reading ({@link HEADLINE_READ_INTERVAL}).
   *
   * @param page the page
   * @param headline its headline as shown, before it is shortened for the title line
   */
  onHeadlineShown(page, headline) {
    if (!this.isKnob) {
      return;
    }
    const text = (0, import_knob.cutKnobPageHeadline)(headline);
    const flags = this.pageFlags(page);
    const known = this.pageHeadlines.get(page);
    if (known && (known.fromState || known.read === void 0)) {
      known.shown = text;
      if (known.flags !== flags) {
        known.flags = flags;
        this.refreshPageList();
      }
      return;
    }
    if (known && known.text === text && known.flags === flags) {
      return;
    }
    this.pageHeadlines.set(page, {
      text,
      shown: void 0,
      read: known?.read,
      fromState: known?.fromState ?? false,
      flags
    });
    this.refreshPageList();
  }
  /**
   * Reads the headlines of the pages of the navigation without showing them. A headline a page has shown since stays
   * until its data item says something new.
   *
   * @param onlyStates only the headlines that come from a state
   */
  async readPageHeadlines(onlyStates = false) {
    for (const item of [...this.database]) {
      const page = item?.page;
      const known = page ? this.pageHeadlines.get(page) : void 0;
      if (!page || onlyStates && known && known.read !== void 0 && !known.fromState) {
        continue;
      }
      let read;
      try {
        read = await page.readListHeadline();
      } catch (e) {
        this.log.debug(`Cannot read the headline of page "${page.name}": ${String(e)}`);
        continue;
      }
      if (known && known.read === void 0) {
        known.text = known.shown ?? known.text;
        known.shown = void 0;
        known.read = read.text;
        known.fromState = read.fromState;
      } else if (!known || known.read !== read.text) {
        this.pageHeadlines.set(page, {
          text: (0, import_knob.cutKnobPageHeadline)(read.text),
          shown: void 0,
          read: read.text,
          fromState: read.fromState,
          flags: this.pageFlags(page)
        });
      } else {
        known.text = known.shown ?? known.text;
        known.shown = void 0;
        known.fromState = read.fromState;
      }
    }
  }
  /**
   * Start of a knob: it has no page list any more. Reads the headlines of all pages, so the first `pageType` can send
   * the list, and from now on the ones from a state every {@link HEADLINE_READ_INTERVAL}. Nothing for any other
   * panel model.
   */
  async preparePageList() {
    if (!this.isKnob) {
      return;
    }
    this.sentPageList = void 0;
    await this.readPageHeadlines();
    if (this.headlineInterval === void 0 && !this.unload && !this.adapter.unload) {
      this.headlineInterval = this.adapter.setInterval(() => {
        void this.readPageHeadlines(true).then(() => this.refreshPageList());
      }, HEADLINE_READ_INTERVAL);
    }
  }
  async delete() {
    await super.delete();
    for (const release of [...this.switchWaits]) {
      release();
    }
    this.skippedPage = void 0;
    if (this.headlineInterval !== void 0) {
      this.adapter.clearInterval(this.headlineInterval);
      this.headlineInterval = void 0;
    }
    this.pageHeadlines.clear();
    this.sentPageList = void 0;
    this.navigationConfig = [];
    this.database = [];
    this.panel = {};
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  HEADLINE_READ_INTERVAL,
  Navigation,
  PAGE_SWITCH_MAX_WAIT_MS,
  SCREENSAVER_NAV_INDEX,
  isNavigationItemConfig,
  isNavigationItemConfigArray
});
//# sourceMappingURL=navigation.js.map
