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
var double_press_exports = {};
__export(double_press_exports, {
  DoublePressDetector: () => DoublePressDetector
});
module.exports = __toCommonJS(double_press_exports);
var import_adminShareConfig = require("../types/adminShareConfig");
class DoublePressDetector {
  /**
   * @param timers timer functions
   * @param onTimeout called with the key when the first press was not followed by a second one in time
   * @param windowMs time a second press may follow the first one
   */
  constructor(timers, onTimeout, windowMs = import_adminShareConfig.BUTTON_DOUBLE_PRESS_WINDOW_MS) {
    this.timers = timers;
    this.onTimeout = onTimeout;
    this.windowMs = windowMs;
  }
  timers;
  onTimeout;
  windowMs;
  pending = /* @__PURE__ */ new Map();
  /**
   * A press arrived.
   *
   * @param key button and source of the press
   * @param waitForDouble a double press is configured for this button
   * @returns 'single' / 'double' when the press is decided now, null when it waits for a second press
   * (the single press then comes through `onTimeout`)
   */
  press(key, waitForDouble) {
    const handle = this.pending.get(key);
    if (handle !== void 0) {
      this.timers.clearTimeout(handle);
      this.pending.delete(key);
      if (waitForDouble) {
        return "double";
      }
    }
    if (!waitForDouble) {
      return "single";
    }
    this.pending.set(
      key,
      this.timers.setTimeout(() => {
        this.pending.delete(key);
        this.onTimeout(key);
      }, this.windowMs)
    );
    return null;
  }
  /** Drops every waiting press without reporting it (unload, panel deleted). */
  clear() {
    for (const handle of this.pending.values()) {
      this.timers.clearTimeout(handle);
    }
    this.pending.clear();
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DoublePressDetector
});
//# sourceMappingURL=double-press.js.map
