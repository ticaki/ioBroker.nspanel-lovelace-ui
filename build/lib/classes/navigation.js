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
  Navigation: () => Navigation,
  SCREENSAVER_NAV_INDEX: () => SCREENSAVER_NAV_INDEX,
  isNavigationItemConfig: () => isNavigationItemConfig,
  isNavigationItemConfigArray: () => isNavigationItemConfigArray
});
module.exports = __toCommonJS(navigation_exports);
var import_library = require("../controller/library");
var import_Color = require("../const/Color");
var import_icon_mapping = require("../const/icon_mapping");
var import_tools = require("../const/tools");
var import_definition = require("../const/definition");
var import_default_pages = require("../const/default-pages");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_knob = require("../types/knob");
var import_navigation_locked = require("./navigation-locked");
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
  async setPageByIndex(index, d) {
    if (index === SCREENSAVER_NAV_INDEX) {
      this.infityCounter = 0;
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
          this.go(d, true);
          return;
        }
        this.infityCounter = 0;
        await this.panel.setActivePage(item.page);
        await this.optionalActions(item);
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
    if (n === import_adminShareConfig.screensaverTargetPage) {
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
    this.go("left", short);
  }
  goRight(short) {
    this.go("right", short);
  }
  go(d, single = false) {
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
      void this.setPageByIndex(index, d);
    } else {
      if (i[d].single !== void 0) {
        const index = i[d].single;
        void this.setPageByIndex(index, d);
        this.log.debug(`Navigation single click with target ${i[d].single} done.`);
        return;
      } else if (i[d].double !== void 0) {
        const index = i[d].double;
        void this.setPageByIndex(index, d);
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
  buildNavigationString(side) {
    const item = this.database[this.currentItem];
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
    const index = this.database.findIndex((item) => item?.page === page);
    if (index !== -1) {
      this.currentItem = index;
    }
    await this.panel.setActivePage(page);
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
  async delete() {
    await super.delete();
    this.navigationConfig = [];
    this.database = [];
    this.panel = {};
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Navigation,
  SCREENSAVER_NAV_INDEX,
  isNavigationItemConfig,
  isNavigationItemConfigArray
});
//# sourceMappingURL=navigation.js.map
