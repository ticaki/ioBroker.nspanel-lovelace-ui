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
var pagePopup_exports = {};
__export(pagePopup_exports, {
  PagePopup: () => PagePopup,
  isCardPopupDataItems: () => isCardPopupDataItems
});
module.exports = __toCommonJS(pagePopup_exports);
var import_Page = require("../classes/Page");
var import_Color = require("../const/Color");
var import_icon_mapping = require("../const/icon_mapping");
var import_tools = require("../const/tools");
var import_popupNotify3 = require("./popupNotify3");
var import_notify_icon_text = require("./notify-icon-text");
var import_headline_font = require("../const/headline-font");
var import_adminShareConfig = require("../types/adminShareConfig");
class PagePopup extends import_Page.Page {
  config;
  lastpage = [];
  step = 0;
  rotationTimeout;
  detailsArray = [];
  reminderTimeout;
  debouceUpdateTimeout;
  /** warnings of popupNotify3 already logged (update runs again and again for the same entry) */
  notify3Warnings = /* @__PURE__ */ new Set();
  tempItem;
  items;
  constructor(config, options) {
    super(config, options);
    this.config = options.config;
    if (options.items && isCardPopupDataItems(options.items)) {
      this.items = options.items;
    }
    this.minUpdateInterval = 0;
    this.neverDeactivateTrigger = true;
  }
  async init() {
    var _a;
    const config = structuredClone(this.config);
    const tempConfig = this.enums || this.dpInit ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, void 0, this.enums) : config;
    (0, import_tools.setTriggeredToState)(tempConfig, ["entity1", "optionalValue"]);
    const tempItem = await this.basePanel.statesControler.createDataItems(
      tempConfig,
      this
    );
    this.items = tempItem;
    if (!((_a = this.items) == null ? void 0 : _a.data)) {
      throw new Error(`PopupNotification page ${this.name} has no data items configured`);
    }
    this.items.card = this.card;
    await super.init();
    await this.basePanel.statesControler.activateTrigger(this);
  }
  setLastPage(p) {
    if (p !== this) {
      if (p !== void 0) {
        this.lastpage.push(p);
      } else {
        this.lastpage = [];
      }
    }
  }
  removeLastPage(_p) {
    this.lastpage = this.lastpage.filter((a) => a !== _p);
    this.lastpage.forEach((a) => a.removeLastPage(_p));
  }
  /**
   *
   * @returns Build the view for nspanel.
   */
  async update() {
    var _a;
    const message = {};
    const items = this.items;
    if (!items || !this.visibility) {
      return;
    }
    await super.update();
    const details = this.detailsArray[0];
    if (!details) {
      this.detailsArray = [];
      const page = this.getLastPage();
      if (page) {
        await this.basePanel.setActivePage(page);
        this.removeLastPage(page);
      }
      return;
    }
    if (details.buzzer) {
      if (this.basePanel.isBuzzerAllowed) {
        this.basePanel.sendToTasmota(
          `${this.basePanel.topic}/cmnd/Buzzer`,
          details.buzzer === true ? "1,2,3,0xF54" : details.buzzer
        );
      }
      details.buzzer = false;
    }
    const hmiPage = this.hmiPageFor(details, true);
    if (this.basePanel.lastCard !== hmiPage) {
      this.sendType();
    }
    if (hmiPage === import_popupNotify3.POPUP_NOTIFY3) {
      if (this.rotationTimeout) {
        this.adapter.clearTimeout(this.rotationTimeout);
        this.rotationTimeout = void 0;
      }
      const { payload, warnings } = (0, import_popupNotify3.popupNotify3Message)({
        id: this.id,
        details,
        queueLength: this.detailsArray.length,
        timeout: details.alwaysOn ? 0 : this.basePanel.timeout,
        target: this.notify3Target()
      });
      this.warnOnce(warnings);
      this.sendToPanel(payload, false);
      return;
    }
    const convertToDec = (rgb, def) => {
      return String(rgb ? import_Color.Color.rgb_dec565(rgb) : def ? import_Color.Color.rgb_dec565(def) : "");
    };
    this.log.debug("update notification page!");
    message.headline = (0, import_headline_font.withHeadlineFont)(
      (_a = details.headline) != null ? _a : "",
      (0, import_adminShareConfig.isHeadlineFont)(details.headlineFont) ? details.headlineFont : void 0
    );
    message.hColor = convertToDec(details.colorHeadline, import_Color.Color.Yellow);
    const blText = details.buttonLeft || (this.detailsArray.length > 1 ? "Next" : "");
    message.blText = this.library.getTranslation(blText);
    message.blColor = blText ? convertToDec(details.colorButtonLeft, import_Color.Color.Yellow) : "";
    message.bmText = this.library.getTranslation(details.buttonMid);
    message.bmColor = details.buttonMid ? convertToDec(details.colorButtonMid, import_Color.Color.Red) : "";
    message.brText = this.library.getTranslation(details.buttonRight);
    message.brColor = details.buttonRight ? convertToDec(details.colorButtonRight, import_Color.Color.Green) : "";
    message.text = details.text;
    message.textColor = convertToDec(details.colorText, import_Color.Color.White);
    message.timeout = details.alwaysOn ? 0 : this.basePanel.timeout;
    if (message.text) {
      message.text = message.text.replaceAll("\n", "\r\n").replaceAll("/r/n", "\r\n");
    }
    const textSize = (0, import_tools.popupTextSize)(details.textSize);
    const maxLineCount = (0, import_tools.notifyLines)(textSize != null ? textSize : Number.NaN, this.basePanel.info.nspanel.model);
    let lines = 0;
    if (message.text && (lines = message.text.split("\r\n").length) > maxLineCount) {
      let test = 0;
      let counter = 0;
      let pos = 0;
      this.step = this.step % (lines + 1);
      const currentPos = this.step;
      const text = `${message.text}\r
${message.text}`;
      message.text = "";
      while (test++ < 100) {
        const pos2 = text.indexOf("\r\n", pos) + 2;
        if (pos2 == -1) {
          message.text += text.slice(pos);
          break;
        }
        if (counter >= currentPos) {
          message.text = message.text + text.slice(pos, pos2);
        }
        counter++;
        if (counter >= currentPos + maxLineCount) {
          break;
        }
        pos = pos2;
      }
      if (!this.rotationTimeout) {
        if (this.unload || this.adapter.unload) {
          return;
        }
        this.rotationTimeout = this.adapter.setTimeout(this.rotation, 3e3);
      }
    }
    message.fontSet = textSize !== void 0 ? String(textSize) : "";
    if (!import_icon_mapping.Icons.GetIcon(this.detailsArray[0].icon || "")) {
      this.sendToPanel(this.getMessage(message), false);
      return;
    }
    message.icon = import_icon_mapping.Icons.GetIcon(details.icon || "");
    message.iconColor = convertToDec(details.iconColor, import_Color.Color.White);
    if (details.iconBlinkColor) {
      message.iconBlinkColor = String(import_Color.Color.rgb_dec565(details.iconBlinkColor));
    }
    this.sendToPanel(this.getMessage(message), false);
  }
  /**
   * @returns model, web/hardware and TFT version of the panel - what decides about popupNotify3
   */
  notify3Target() {
    return {
      model: this.basePanel.info.nspanel.model,
      isVirtual: this.basePanel.isVirtual,
      allowWebExtensions: this.basePanel.webExtensionsAllowed,
      displayVersion: this.basePanel.info.nspanel.displayVersion
    };
  }
  /**
   * The HMI page for an entry: popupNotify3 for an entry with icon when the panel has it, else popupNotify.
   *
   * @param details the entry, undefined = classic
   * @param log log why an entry with icon stays classic (once per reason)
   */
  hmiPageFor(details, log = false) {
    const choice = (0, import_popupNotify3.usePopupNotify3)(details, this.notify3Target());
    if (log && choice.warning) {
      this.warnOnce([choice.warning]);
    }
    return choice.use ? import_popupNotify3.POPUP_NOTIFY3 : "popupNotify";
  }
  warnOnce(warnings) {
    for (const warning of warnings) {
      if (!this.notify3Warnings.has(warning)) {
        this.notify3Warnings.add(warning);
        this.log.warn(warning);
      }
    }
  }
  /**
   * `pageType~popupNotify3` for an entry shown there, `pageType~popupNotify` otherwise.
   *
   * @returns the pageType message of the first entry
   */
  getPageTypePayload() {
    return `pageType~${this.hmiPageFor(this.detailsArray[0])}`;
  }
  /**
   * Loads the HMI page of the first entry. popupNotify as every page; popupNotify3 is not a card of its own, so
   * `lastCard` holds the HMI page name and a change between the two pages always loads the page.
   *
   * @param force load the page even if the panel shows it already
   */
  sendType(force) {
    const hmiPage = this.hmiPageFor(this.detailsArray[0]);
    if (hmiPage === "popupNotify") {
      super.sendType(force);
      return;
    }
    if (force || this.basePanel.lastCard !== hmiPage) {
      this.basePanel.lastSendTypeDate = Date.now();
      this.resetLastMessage();
      this.sendToPanel(this.getPageTypePayload(), false);
    }
    this.basePanel.lastCard = hmiPage;
  }
  getMessage(message) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n;
    const fields = [
      "entityUpdateDetail",
      this.id,
      (_a = message.headline) != null ? _a : "",
      (_b = message.hColor) != null ? _b : "",
      (_c = message.blText) != null ? _c : "",
      (_d = message.blColor) != null ? _d : "",
      (_e = message.bmText) != null ? _e : "",
      (_f = message.bmColor) != null ? _f : "",
      (_g = message.brText) != null ? _g : "",
      (_h = message.brColor) != null ? _h : "",
      (_i = message.text) != null ? _i : "",
      (_j = message.textColor) != null ? _j : "",
      String((_k = message.timeout) != null ? _k : 0),
      (_l = message.fontSet) != null ? _l : "0",
      (_m = message.icon) != null ? _m : "",
      (_n = message.iconColor) != null ? _n : ""
    ];
    if (message.iconBlinkColor) {
      fields.push(message.iconBlinkColor);
    }
    return (0, import_tools.getPayloadRemoveTilde)(...fields);
  }
  getMessage2(message) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n;
    return (0, import_tools.getPayloadRemoveTilde)(
      "entityUpdateDetail",
      this.id,
      (_a = message.headline) != null ? _a : "",
      (_b = message.hColor) != null ? _b : "",
      (_c = message.blText) != null ? _c : "",
      (_d = message.blColor) != null ? _d : "",
      (_e = message.bmText) != null ? _e : "",
      (_f = message.bmColor) != null ? _f : "",
      (_g = message.brText) != null ? _g : "",
      (_h = message.brColor) != null ? _h : "",
      (_i = message.text) != null ? _i : "",
      (_j = message.textColor) != null ? _j : "",
      String((_k = message.timeout) != null ? _k : 0),
      (_l = message.fontSet) != null ? _l : "0",
      (_m = message.icon) != null ? _m : "",
      (_n = message.iconColor) != null ? _n : ""
    );
  }
  /**
   * Rotate text in view
   *
   * @returns void
   */
  rotation = async () => {
    if (!this.visibility) {
      this.rotationTimeout = void 0;
      return;
    }
    this.step++;
    await this.update();
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.rotationTimeout = this.adapter.setTimeout(this.rotation, 1500);
  };
  async delete() {
    await super.delete();
    if (this.rotationTimeout) {
      this.adapter.clearTimeout(this.rotationTimeout);
    }
    this.rotationTimeout = void 0;
    if (this.reminderTimeout) {
      this.adapter.clearTimeout(this.reminderTimeout);
    }
    this.reminderTimeout = void 0;
    if (this.debouceUpdateTimeout) {
      this.adapter.clearTimeout(this.debouceUpdateTimeout);
    }
    this.debouceUpdateTimeout = void 0;
  }
  async onStateTrigger(_dp) {
    var _a, _b, _c, _d;
    if (!((_b = (_a = this.items) == null ? void 0 : _a.data.details) == null ? void 0 : _b.options.dp) || !_dp.endsWith(this.items.data.details.options.dp)) {
      return;
    }
    this.step = 0;
    if (this.rotationTimeout) {
      this.adapter.clearTimeout(this.rotationTimeout);
    }
    this.rotationTimeout = void 0;
    this.log.debug(`state triggerd ${_dp}`);
    const detailsArr = await ((_d = (_c = this.items) == null ? void 0 : _c.data.details) == null ? void 0 : _d.getObject());
    if (detailsArr && Array.isArray(detailsArr)) {
      this.detailsArray = [];
    }
    for (const details of Array.isArray(detailsArr) ? detailsArr : detailsArr ? [detailsArr] : []) {
      if (details) {
        const index = this.detailsArray.findIndex((d) => d.id === details.id);
        if (details.id && (details.priority == void 0 || details.priority <= 0)) {
          const id = details.id;
          if (id && details.priority != void 0 && details.priority <= -100) {
            this.detailsArray = this.detailsArray.filter((d) => {
              var _a2;
              return !((_a2 = d.id) == null ? void 0 : _a2.startsWith(id));
            });
            this.log.debug(`remove notification id start with ${details.id}`);
          } else {
            this.detailsArray = this.detailsArray.filter((d) => d.id !== details.id);
            this.log.debug(`remove notification id ${details.id}`);
          }
          if (this.detailsArray.length > 0) {
            if (!this.reminderTimeout) {
              this.debouceUpdate();
            }
            return;
          }
          details.id = "";
        }
        if (!details.id) {
          this.log.debug("clear all notifications");
          if (this.reminderTimeout) {
            this.adapter.clearTimeout(this.reminderTimeout);
          }
          this.reminderTimeout = void 0;
          this.detailsArray = [];
          if (this.visibility) {
            this.debouceUpdate();
          }
          return;
        }
        if (details.type === "acknowledge") {
          details.buttonRight = details.buttonRight || "ok";
        }
        const entry = this.resolveIcons(details);
        if (index !== -1) {
          this.log.debug(`update notification id ${details.id}`);
          this.detailsArray[index] = { ...entry, priority: entry.priority || 50 };
        } else {
          this.log.debug(`add notification id ${details.id}`);
          this.detailsArray.unshift({ ...entry, priority: entry.priority || 50 });
        }
        this.detailsArray.sort((a, b) => a.priority - b.priority);
        this.detailsArray.splice(10);
        const index2 = this.detailsArray.findIndex((d) => d.id === details.id);
        if (index2 == 0) {
          this.log.debug(`notification id ${details.id} is first in queue, updating view`);
          if (this.reminderTimeout) {
            this.adapter.clearTimeout(this.reminderTimeout);
          }
          this.reminderTimeout = void 0;
          this.debouceUpdate();
        } else {
          this.log.debug(`notification id ${details.id} not first in queue (${index2}), not updating view`);
        }
      }
    }
  }
  /**
   * `${icon:<name>}` in headline, text and button texts of a new entry: resolved once here, removed with a
   * warning from a field whose font draws no icons on the model of this panel.
   *
   * @param details the new entry
   * @returns the entry with the icons
   */
  resolveIcons(details) {
    const model = this.basePanel.info.nspanel.model;
    const { details: resolved, removed } = (0, import_notify_icon_text.resolveNotifyIcons)(
      details,
      model,
      this.hmiPageFor(details) === import_popupNotify3.POPUP_NOTIFY3
    );
    for (const r of removed) {
      this.log.warn((0, import_notify_icon_text.removedNotifyIconsWarning)(this.basePanel.name, model, details.id, r));
    }
    return resolved;
  }
  showPopup() {
    if (this.detailsArray.length > 0) {
      if (this.reminderTimeout) {
        this.adapter.clearTimeout(this.reminderTimeout);
      }
      this.reminderTimeout = void 0;
      this.debouceUpdate();
      return true;
    }
    return false;
  }
  debouceUpdate(goLastPage) {
    if (this.debouceUpdateTimeout) {
      this.adapter.clearTimeout(this.debouceUpdateTimeout);
    }
    if (this.unload || this.adapter.unload) {
      return;
    }
    if (goLastPage || this.detailsArray.length === 0) {
      const page = this.getLastPage();
      if (!page) {
        return;
      }
      this.basePanel.log.debug(`Popup notify '${this.name}' going back to last page '${page == null ? void 0 : page.name}'`);
      this.removeLastPage(page);
      void this.basePanel.setActivePage(page);
      return;
    }
    this.debouceUpdateTimeout = this.adapter.setTimeout(async () => {
      try {
        if (this.basePanel.getActivePage() !== this) {
          await this.basePanel.setActivePage(this);
        } else {
          await this.update();
        }
      } catch {
      }
    }, 200);
  }
  /**
   * Handle button events for the notify popup.
   *
   * Behavior:
   * - Only processes events when this page is a `popupNotify` (HMI page popupNotify or popupNotify3 - same events,
   *   popupNotify3 sends no button2).
   * - Reacts to `action === "notifyAction"`.
   *   - If `setValue2` exists: writes `true` to `setValue1` on "yes", otherwise to `setValue2`.
   *   - Else: writes boolean to `setValue1` based on `opt === "yes"`.
   * - Evaluates optional `closingBehaviour`:
   *   - "none"  → keep popup open
   *   - "both"  → close always
   *   - "yes" / "no" → close only if it matches `opt`
   * - When closing, returns to the last page (stack) or the current navigation page.
   *
   * Side effects:
   * - May write states via Dataitem setters.
   * - May change the active page on the panel.
   *
   * @param _event Incoming event from the panel (must contain `action`, may contain `opt`).
   * @returns Promise that resolves when the event has been handled.
   */
  async onButtonEvent(_event) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
    this.log.debug(`Popup notify button event: ${JSON.stringify(_event)}`);
    if (_event.action !== "notifyAction") {
      return;
    }
    this.step = 0;
    if (this.rotationTimeout) {
      this.adapter.clearTimeout(this.rotationTimeout);
    }
    this.rotationTimeout = void 0;
    switch (_event.opt) {
      case "button3":
        {
          const entry = this.detailsArray.shift();
          if (((_a = this.items) == null ? void 0 : _a.data.setStateID) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateID.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_b = this.items) == null ? void 0 : _b.data.setGlobalID)) {
              await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
            }
          }
          if (((_c = this.items) == null ? void 0 : _c.data.setStateYes) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateYes.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_d = this.items) == null ? void 0 : _d.data.setGlobalYes)) {
              await this.items.data.setGlobalYes.setState(`${entry.id}`);
            }
          }
          if (entry == null ? void 0 : entry.global) {
            await this.removeGlobalNotifications(entry);
          }
          this.log.debug(
            `Popup notify '${this.name}' button3 pressed, remaining entries: ${this.detailsArray.length}`
          );
          this.debouceUpdate();
        }
        break;
      case "button2":
        {
          const entry = this.detailsArray.shift();
          if (((_e = this.items) == null ? void 0 : _e.data.setStateID) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateID.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_f = this.items) == null ? void 0 : _f.data.setGlobalID)) {
              await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
            }
          }
          if (((_g = this.items) == null ? void 0 : _g.data.setStateMid) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateMid.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_h = this.items) == null ? void 0 : _h.data.setGlobalMid)) {
              await this.items.data.setGlobalMid.setState(`${entry.id}`);
            }
          }
          this.log.debug(
            `Popup notify '${this.name}' button2 pressed, remaining entries: ${this.detailsArray.length}`
          );
          this.debouceUpdate(true);
        }
        break;
      case "button1":
        {
          const entry = this.detailsArray.shift();
          if (entry && entry.type !== "information") {
            this.detailsArray.push(entry);
          } else if (entry) {
            await this.removeGlobalNotifications(entry);
          }
          if (((_i = this.items) == null ? void 0 : _i.data.setStateID) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateID.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_j = this.items) == null ? void 0 : _j.data.setGlobalID)) {
              await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
            }
          }
          if (((_k = this.items) == null ? void 0 : _k.data.setStateNo) && (entry == null ? void 0 : entry.id) != null) {
            await this.items.data.setStateNo.setState(entry.id);
            if ((entry == null ? void 0 : entry.global) && ((_l = this.items) == null ? void 0 : _l.data.setGlobalNo)) {
              await this.items.data.setGlobalNo.setState(`${entry.id}`);
            }
          }
          this.log.debug(
            `Popup notify '${this.name}' button1 pressed, remaining entries: ${this.detailsArray.length}`
          );
          this.debouceUpdate();
        }
        break;
    }
  }
  async removeGlobalNotifications(entry) {
    if (entry == null ? void 0 : entry.global) {
      const names = /* @__PURE__ */ new Set();
      for (const panel of this.basePanel.controller.panels) {
        if (panel.unload || panel.name === this.basePanel.name) {
          continue;
        }
        names.add(panel.name);
      }
      for (const name of names) {
        await this.basePanel.statesControler.setInternalState(
          `${name}/cmd/popupNotificationCustom`,
          JSON.stringify({ id: entry.id, priority: -1 }),
          false
        );
      }
    }
  }
  startReminder() {
    var _a, _b, _c, _d;
    if (this.reminderTimeout) {
      this.adapter.clearTimeout(this.reminderTimeout);
    }
    if (((_b = (_a = this.detailsArray) == null ? void 0 : _a[0]) == null ? void 0 : _b.type) === "information") {
      this.detailsArray.shift();
      if (this.detailsArray.length === 0) {
        return;
      }
    }
    const remind = ((_c = this.detailsArray[0]) == null ? void 0 : _c.alwaysOn) && ((_d = this.detailsArray[0]) == null ? void 0 : _d.type) === "acknowledge";
    if (remind) {
      this.reminderTimeout = this.adapter.setTimeout(() => {
        this.debouceUpdate();
      }, 3e5);
    }
  }
  async onVisibilityChange(val) {
    if (val) {
      if (!this.pageItems || this.pageItems.length === 0) {
        this.pageItems = await this.createPageItems(this.pageItemConfig);
      }
      this.sendType();
      await this.update();
    }
  }
  getLastPage() {
    return this.lastpage.length > 0 ? this.lastpage[this.lastpage.length - 1] : void 0;
  }
}
function isCardPopupDataItems(obj) {
  return obj && obj.card === "popupNotify";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PagePopup,
  isCardPopupDataItems
});
//# sourceMappingURL=pagePopup.js.map
