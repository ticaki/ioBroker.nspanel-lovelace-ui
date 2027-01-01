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
var pagePopupItem_exports = {};
__export(pagePopupItem_exports, {
  PagePopupItem: () => PagePopupItem
});
module.exports = __toCommonJS(pagePopupItem_exports);
var import_Page = require("../classes/Page");
var import_knob = require("../types/knob");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_pagePopup = require("./pagePopup");
var import_popup_page = require("./popup-page");
class PagePopupItem extends import_Page.Page {
  items;
  /** the page X leads to, undefined = the start page */
  previousPage;
  /** the popup on the display, '' = none yet */
  popup = "";
  idleTimer;
  /** seconds of the running count, 0 = nothing is counted */
  idleSeconds = 0;
  /** the timer of the item runs: nothing is counted until it stands still */
  timerRuns = false;
  constructor(config, options) {
    super(config, options);
    if (options.config?.card !== "popupPage") {
      throw new Error("Missing config!");
    }
    this.config = options.config;
    this.minUpdateInterval = 1e3;
  }
  async init() {
    const config = structuredClone(this.config);
    if (config?.card !== "popupPage") {
      throw new Error("PagePopupItem: invalid configuration");
    }
    const items = await this.basePanel.statesControler.createDataItems(
      config,
      this
    );
    this.items = { card: "popupPage", data: items.data ?? {} };
    await super.init();
  }
  get isKnob() {
    return (0, import_knob.isKnobModel)(this.basePanel.info?.nspanel?.model);
  }
  /** the page X leads to, undefined = the start page */
  get backPage() {
    return this.previousPage;
  }
  /**
   * Remembers the page shown before. Only a normal page counts: behind another page of this type stands the one it
   * would lead to, after a notification the one below it. The screensaver and a start leave nothing behind.
   *
   * @param p the page shown before
   */
  setLastPage(p) {
    if (p === this) {
      return;
    }
    if (p instanceof import_pagePopup.PagePopup) {
      if (!this.previousPage) {
        const below = p.getLastPage();
        if (below && below !== this && !(below instanceof import_pagePopup.PagePopup)) {
          this.setLastPage(below);
        }
      }
      return;
    }
    this.previousPage = p instanceof PagePopupItem ? p.previousPage : p?.isScreensaver ? void 0 : p;
    if (this.previousPage === this) {
      this.previousPage = void 0;
    }
  }
  /** The page is left for good, not for a notification: the next visit has its own way back. */
  forgetBackPage() {
    this.previousPage = void 0;
  }
  /**
   * @param id id of a `bExit` event
   * @returns true for X of the popup of this page, false for a popup on top of it (the scenes of a lamp)
   */
  isOwnPopup(id) {
    return id === this.popup || this.popup === "popupLight2" && id === "popupLight";
  }
  /**
   * The popup is opened with its content ({@link update}), `pageType~popupPage` does not exist.
   *
   * @param _force see {@link Page.sendType}
   */
  sendType(_force) {
  }
  /**
   * Nothing to do: the item handles its events ({@link Page.onPopupRequest}), and the press that led here ends with this
   * call, too.
   *
   * @param _event the event
   */
  async onButtonEvent(_event) {
  }
  /** Opens the popup on the display. */
  async update() {
    if (!this.visibility || this.unload || this.adapter.unload) {
      return;
    }
    const item = this.pageItems?.[0];
    const payload = item ? await item.getPageItemPayload(true) : "";
    const title = this.items?.card === "popupPage" ? await this.items.data.headline?.getString() : void 0;
    const popup = (0, import_popup_page.itemPopup)(payload, item?.id ?? "", title || void 0);
    if (!this.visibility) {
      return;
    }
    if (!popup || !(0, import_adminShareConfig.isPopupPageItemType)(popup.type)) {
      this.log.error(`Page ${this.name}: the item has neither a light nor a timer popup - nothing shown.`);
      return;
    }
    this.popup = popup.popup;
    this.resetLastMessage();
    this.basePanel.lastCard = "";
    this.basePanel.lastTypePage = this;
    this.sendToPanel(popup.payload, false);
  }
  async onVisibilityChange(val) {
    if (!val) {
      this.stopIdle();
      this.timerRuns = false;
      await super.onVisibilityChange(false);
      return;
    }
    if (!this.pageItems || this.pageItems.length === 0) {
      this.pageItems = await this.createPageItems(this.pageItemConfig?.slice(0, 1));
    }
    await this.update();
    if (!this.isKnob && (this.alwaysOn === "action" || this.alwaysOn === "ignore")) {
      this.basePanel.sendScreensaverTimeout(this.alwaysOn === "ignore" ? this.basePanel.timeout : 0, this);
    }
  }
  /** The item draws its popup itself; before the panel asked for it there is nothing to draw. */
  async onStateTrigger() {
    return Promise.resolve();
  }
  goLeft(_short) {
    void this.basePanel.leavePopupPage(this);
  }
  /**
   * There is no next page, only the long press of a hardware button (home) leads to the start page.
   *
   * @param short short press
   */
  goRight(short) {
    if (!short) {
      void this.basePanel.navigation.setTargetPageByName(this.basePanel.navigation.getCurrentMainPoint());
    }
  }
  /**
   * Counts the time until the screensaver in place of the HMI.
   *
   * @param seconds seconds without an event of the user, 0 = never
   */
  startIdle(seconds) {
    this.stopIdle();
    this.idleSeconds = seconds;
    if (seconds <= 0 || this.timerRuns || this.unload || this.adapter.unload) {
      return;
    }
    this.idleTimer = this.adapter.setTimeout(() => {
      this.idleTimer = void 0;
      if (this.visibility && !this.unload && !this.adapter.unload && this.basePanel.getActivePage() === this) {
        void this.basePanel.showScreensaverNow();
      }
    }, seconds * 1e3);
  }
  /** An event of the user: the time starts again, also in place of the short one after a start. */
  onUserInput() {
    if (this.idleSeconds > 0) {
      this.startIdle(this.basePanel.timeout);
    }
  }
  stopIdle() {
    if (this.idleTimer) {
      this.adapter.clearTimeout(this.idleTimer);
      this.idleTimer = void 0;
    }
    this.idleSeconds = 0;
  }
  /**
   * A running timer keeps the page on the display, the time until the screensaver starts when it stands still.
   *
   * @param item the item
   * @param on true while it runs
   */
  setTimerTick(item, on) {
    super.setTimerTick(item, on);
    if (on === this.timerRuns) {
      return;
    }
    this.timerRuns = on;
    const seconds = this.idleSeconds;
    if (on) {
      this.stopIdle();
      this.idleSeconds = seconds;
    } else if (seconds > 0) {
      this.startIdle(this.basePanel.timeout);
    }
  }
  async delete() {
    this.stopIdle();
    await super.delete();
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PagePopupItem
});
//# sourceMappingURL=pagePopupItem.js.map
