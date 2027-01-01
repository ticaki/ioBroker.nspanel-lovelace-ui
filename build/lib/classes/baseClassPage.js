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
var baseClassPage_exports = {};
__export(baseClassPage_exports, {
  BaseClassPage: () => BaseClassPage,
  BaseTriggeredPage: () => BaseTriggeredPage
});
module.exports = __toCommonJS(baseClassPage_exports);
var import_library = require("../controller/library");
var import_definition = require("../const/definition");
class BaseTriggeredPage extends import_library.BaseClass {
  updateTimeout;
  /** triggers that arrived while updateTimeout was running: source -> last dp */
  pendingTriggers = /* @__PURE__ */ new Map();
  /**
   * true: onStateTrigger depends on the source of a trigger (e.g. screensaver - time, date, notify),
   * so a throttled trigger is replayed once per source. false: only the last trigger is replayed.
   */
  replayTriggerPerSource = false;
  minUpdateInterval;
  visibility = false;
  alwaysOn;
  alwaysOnState;
  lastMessage = "";
  basePanel;
  filterDuplicateMessages = true;
  neverDeactivateTrigger = false;
  sleep = false;
  parent = void 0;
  canBeHidden = false;
  triggerParent = false;
  dpInit = "";
  blockUpdateUntilTime = null;
  enums = "";
  device = "";
  sendToPanel = (payload, ackForType, force, opt) => {
    if (this.filterDuplicateMessages && payload == this.lastMessage) {
      return;
    }
    this.lastMessage = payload;
    this.sendToPanelClass(payload, ackForType, force, opt);
  };
  resetLastMessage() {
    this.lastMessage = "";
  }
  /**
   * One message of a list that goes out in several messages, the parts (panel model `knob`). Whoever sends parts
   * compares them itself, each with the part it sent last for the same entries: the filter of sendToPanel knows one
   * message only and would take the second of two parts for new every time. The part counts as the last message all
   * the same, so whatever is sent after it is never taken for a repetition.
   *
   * @param payload the part
   */
  sendPartToPanel(payload) {
    this.lastMessage = payload;
    this.sendToPanelClass(payload, false);
  }
  /**
   * Sends the content of a popup ({@link PageItem.generatePopupMessages}).
   *
   * @param popup the messages of the popup
   */
  sendPopupToPanel(popup) {
    for (const payload of popup.messages) {
      if (popup.parts) {
        this.sendPartToPanel(payload);
      } else {
        this.sendToPanel(payload, false);
      }
    }
  }
  /**
   * @param payload a message
   * @returns true when sendToPanel would drop it: the same as the last message and the duplicate filter is on
   */
  isLastMessage(payload) {
    return this.filterDuplicateMessages && payload == this.lastMessage;
  }
  constructor(card, alwaysOn = "none") {
    super(card.adapter, card.name);
    this.minUpdateInterval = 1e3;
    if (!this.adapter.controller) {
      throw new Error("No controller! bye bye");
    }
    this.alwaysOn = alwaysOn;
    this.basePanel = card.panel;
  }
  sendToPanelClass(payload, ackForType, force, opt) {
    this.basePanel.panelSend.addMessage(payload, ackForType, force, opt);
  }
  get controller() {
    return this.adapter.controller;
  }
  async reset() {
  }
  async onStateChange(_dp, _state) {
    return;
  }
  onStateTriggerSuperDoNotOverride = async (dp, from) => {
    if (this.unload || this.adapter.unload || !this.basePanel.isOnline) {
      return false;
    }
    if (!this.visibility && !(this.neverDeactivateTrigger || this.canBeHidden && this.parent?.visibility || from.neverDeactivateTrigger)) {
      this.log.debug(`[${this.basePanel.friendlyName} ${this.name}] Page not visible, ignore trigger!`);
      return false;
    }
    if (this.sleep && !this.neverDeactivateTrigger) {
      return false;
    }
    if (this.blockUpdateUntilTime) {
      if (this.blockUpdateUntilTime.getTime() > (/* @__PURE__ */ new Date()).getTime()) {
        if (this.updateTimeout) {
          this.adapter.clearTimeout(this.updateTimeout);
        }
        this.updateTimeout = this.adapter.setTimeout(
          async () => {
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.updateTimeout = void 0;
            await this.runPendingTriggers();
          },
          this.blockUpdateUntilTime.getTime() - (/* @__PURE__ */ new Date()).getTime() + 20
        );
      }
      this.blockUpdateUntilTime = null;
    }
    if (this.updateTimeout) {
      if (!this.replayTriggerPerSource) {
        this.pendingTriggers.clear();
      }
      this.pendingTriggers.delete(from);
      this.pendingTriggers.set(from, dp);
      return false;
    }
    this.startThrottleTimer();
    if (this.alwaysOnState) {
      this.adapter.clearTimeout(this.alwaysOnState);
    }
    if (this.alwaysOn === "action") {
      if (this.unload || this.adapter.unload) {
        return false;
      }
      this.alwaysOnState = this.adapter.setTimeout(
        () => {
          this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
        },
        this.basePanel.timeout * 1e3 || 5e3
      );
    }
    await this.onStateTrigger(dp, from);
    return true;
  };
  /**
   * Starts the throttle: for minUpdateInterval triggers wait in pendingTriggers, then they run.
   */
  startThrottleTimer() {
    if (this.minUpdateInterval > 0) {
      this.updateTimeout = this.adapter.setTimeout(async () => {
        if (this.unload || this.adapter.unload) {
          return;
        }
        this.updateTimeout = void 0;
        if (this.pendingTriggers.size > 0) {
          if (this.alwaysOnState) {
            this.adapter.clearTimeout(this.alwaysOnState);
          }
          if (this.alwaysOn === "action") {
            if (this.unload || this.adapter.unload) {
              return;
            }
            this.alwaysOnState = this.adapter.setTimeout(
              () => {
                this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
              },
              this.basePanel.timeout * 1e3 || 5e3
            );
          }
          await this.runPendingTriggers();
        }
      }, this.minUpdateInterval);
    }
  }
  /**
   * Starts the throttle again for the full minUpdateInterval and drops the waiting triggers the caller is
   * about to handle anyway - the other ones stay.
   *
   * @param isDone true for a source whose waiting trigger is handled by the caller
   */
  restartTriggerThrottle(isDone) {
    if (this.unload || this.adapter.unload) {
      return;
    }
    for (const from of [...this.pendingTriggers.keys()]) {
      if (isDone(from)) {
        this.pendingTriggers.delete(from);
      }
    }
    if (this.updateTimeout) {
      this.adapter.clearTimeout(this.updateTimeout);
      this.updateTimeout = void 0;
    }
    this.startThrottleTimer();
  }
  async runPendingTriggers() {
    const pending = [...this.pendingTriggers];
    this.pendingTriggers.clear();
    for (const [from, dp] of pending) {
      if (this.unload || this.adapter.unload) {
        return;
      }
      await this.onStateTrigger(dp, from);
    }
  }
  /**
   * Ends the pause between two triggers: what waited runs now, the next trigger comes through at once.
   */
  async releaseTriggerThrottle() {
    if (!this.updateTimeout) {
      return;
    }
    this.adapter.clearTimeout(this.updateTimeout);
    this.updateTimeout = void 0;
    await this.runPendingTriggers();
  }
  async onStateTrigger(_dp, _from) {
    this.adapter.log.warn(
      `<- instance of [${Object.getPrototypeOf(this)}] is triggert but dont react or call super.onStateTrigger()`
    );
  }
  stopTriggerTimeout() {
    if (this.updateTimeout) {
      this.adapter.clearTimeout(this.updateTimeout);
      this.updateTimeout = void 0;
    }
    this.pendingTriggers.clear();
  }
  async delete() {
    this.unload = true;
    await this.setVisibility(false);
    if (this.alwaysOnState) {
      this.adapter.clearTimeout(this.alwaysOnState);
    }
    this.stopTriggerTimeout();
    await super.delete();
  }
  getVisibility = () => {
    return this.visibility;
  };
  setVisibility = async (v) => {
    if (v !== this.visibility) {
      this.visibility = v;
      if (this.visibility) {
        if (this.unload || this.adapter.unload) {
          return;
        }
        this.log.debug(`[${this.basePanel.friendlyName}] Switch page to visible!`);
        this.resetLastMessage();
        this.controller && await this.controller.statesControler.activateTrigger(this);
        this.basePanel.info.nspanel.currentPage = this.name;
        void this.library.writedp(
          `panels.${this.basePanel.name}.info.nspanel.currentPage`,
          this.name,
          import_definition.genericStateObjects.panel.panels.info.nspanel.currentPage
        );
      } else {
        if (this.alwaysOnState) {
          this.adapter.clearTimeout(this.alwaysOnState);
        }
        this.log.debug(`[${this.basePanel.friendlyName}] Switch page to invisible!`);
        if (!this.neverDeactivateTrigger) {
          this.stopTriggerTimeout();
          this.controller && await this.controller.statesControler.deactivateTrigger(this);
        }
      }
      if (this.unload || this.adapter.unload) {
        return;
      }
      await this.onVisibilityChange(v);
      if (this.visibility) {
        if (this.alwaysOn != "ignore") {
          if (this.alwaysOn != "none") {
            if (this.alwaysOn === "action") {
              if (this.unload || this.adapter.unload) {
                return;
              }
              this.alwaysOnState = this.adapter.setTimeout(
                async () => {
                  this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
                },
                this.basePanel.timeout * 2 * 1e3 || 5e3
              );
            } else {
              this.basePanel.sendScreensaverTimeout(0, this);
            }
          } else {
            this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
          }
        }
      }
    } else {
      this.visibility = v;
      if (this.unload || this.adapter.unload) {
        return;
      }
      if (this.visibility) {
        await this.onVisibilityChange(v);
      }
    }
  };
  /**
   * Event when visibility is on Change.
   *
   * @param val true/false
   */
  async onVisibilityChange(val) {
    val;
    this.adapter.log.warn(
      `<- instance of [${this.name}] not react on onVisibilityChange(), or call super.onVisibilityChange()`
    );
  }
}
class BaseClassPage extends BaseTriggeredPage {
  pageItemConfig;
  pageItems;
  constructor(card, alwaysOn = "none", pageItemsConfig) {
    super(card, alwaysOn);
    this.pageItemConfig = pageItemsConfig;
  }
  async getEnabledPageItems() {
    if (this.pageItems) {
      const pageItems = [];
      for (let a = 0; a < this.pageItems.length; a++) {
        if (this.pageItems[a] == null) {
          continue;
        }
        if (await this.pageItems[a].isEnabled()) {
          pageItems.push(this.pageItems[a]);
        }
      }
      return pageItems;
    }
    return this.pageItems;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BaseClassPage,
  BaseTriggeredPage
});
//# sourceMappingURL=baseClassPage.js.map
