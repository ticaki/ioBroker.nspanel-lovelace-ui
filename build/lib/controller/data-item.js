"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __typeError = (msg) => {
  throw TypeError(msg);
};
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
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
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
var __privateGet = (obj, member, getter) => (__accessCheck(obj, member, "read from private field"), getter ? getter.call(obj) : member.get(obj));
var __privateAdd = (obj, member, value) => member.has(obj) ? __typeError("Cannot add the same private member more than once") : member instanceof WeakSet ? member.add(obj) : member.set(obj, value);
var __privateSet = (obj, member, value, setter) => (__accessCheck(obj, member, "write to private field"), setter ? setter.call(obj, value) : member.set(obj, value), value);
var data_item_exports = {};
__export(data_item_exports, {
  DISPLAY_COMMON_KEYS: () => DISPLAY_COMMON_KEYS,
  Dataitem: () => Dataitem,
  PANEL_CMD_FORWARD: () => PANEL_CMD_FORWARD,
  isDataItem: () => isDataItem
});
module.exports = __toCommonJS(data_item_exports);
var import_Color = require("../const/Color");
var import_library = require("./library");
var import_function_and_const = require("../types/function-and-const");
var import_common_states = require("../const/common-states");
var import_panel_icon_text = require("../const/panel-icon-text");
var _compiledReadFn, _compiledWriteFn, _frozenCommon, _liveCommon, _mergedCommon, _tokenWarned;
const statesMissingWarned = /* @__PURE__ */ new Set();
function hasStatesValue(states) {
  if (Array.isArray(states)) {
    return states.length > 0;
  }
  if (typeof states === "string") {
    return states !== "";
  }
  return !!states && typeof states === "object" && Object.keys(states).length > 0;
}
const DISPLAY_COMMON_KEYS = ["states", "unit", "min", "max", "step", "name"];
const PANEL_CMD_FORWARD = ["power1", "power2", "TasmotaRestart"];
function isPanelCmdForward(v) {
  return PANEL_CMD_FORWARD.some((cmd) => cmd === v);
}
const _Dataitem = class _Dataitem extends import_library.BaseClass {
  /**
   * Call isValidAndInit() after constructor and check return value - if false, this object is not configured correctly.
   *
   * @param adapter this of adapter
   * @param options {NSPanel.DataItemsOptions}
   * @param parent {BaseTriggeredPage}
   * @param db {StatesControler}
   */
  constructor(adapter, options, parent, db) {
    super(adapter, options.name || "");
    __privateAdd(this, _compiledReadFn);
    __privateAdd(this, _compiledWriteFn);
    __publicField(this, "options");
    //private obj: ioBroker.Object | null | undefined;
    __publicField(this, "stateDB");
    __publicField(this, "type");
    __publicField(this, "parent");
    /** common as checked in isValidAndInit - the structure fields of {@link common} come from here */
    __privateAdd(this, _frozenCommon, {});
    /** last common of the datapoint the states controller handed out, source of the display fields */
    __privateAdd(this, _liveCommon);
    /** frozen structure plus live display fields, rebuilt when the states controller has a new common */
    __privateAdd(this, _mergedCommon);
    /** a token of `commonStates` could not be resolved when writing - warned once */
    __privateAdd(this, _tokenWarned, false);
    __publicField(this, "_writeable", false);
    /**
     * The constant was a theme placeholder (`default.color.from.start.<name>`) - a standard colour, not one the user
     * set. The placeholder itself is replaced by the theme colour in the constructor.
     */
    __publicField(this, "isThemeDefault");
    this.options = options;
    this.stateDB = db;
    this.parent = parent;
    this.isThemeDefault = import_Color.Color.isThemePlaceholder(options.type === "const" ? options.constVal : void 0);
    switch (this.options.type) {
      case "const": {
        if (this.options.constVal === "///timeString") {
          this.options = {
            type: "internal",
            dp: "///timeString"
          };
        } else if (typeof this.options.constVal === "string" && (0, import_panel_icon_text.hasIconExpression)(this.options.constVal)) {
          this.options.constVal = (0, import_panel_icon_text.resolvePanelIcons)(this.options.constVal);
        }
        break;
      }
      case "state":
      case "triggered": {
        const forwarded = this.forwardPanelCmd(this.options);
        if (forwarded) {
          this.options = forwarded;
        }
        break;
      }
    }
    switch (this.options.type) {
      case "const":
        this.options.constVal = import_Color.Color.getColorFromDefaultOrReturn(this.options.constVal);
        this.setTypeFromValue(this.options.constVal);
        break;
      case "state":
      case "triggered":
        this.type = this.options.forceType ? this.options.forceType : void 0;
        break;
      case "internalState":
      case "internal": {
        if (!this.options.dp.startsWith("///")) {
          this.options.dp = `${this.parent.basePanel.name}/${this.options.dp}`;
        }
        this.type = void 0;
      }
    }
  }
  /**
   * A state of this panel from {@link PANEL_CMD_FORWARD} becomes the internal state `cmd/<name>` - states of
   * other panels stay as they are.
   *
   * @param options state or triggered options
   * @returns the internal options or null if the state is not forwarded
   */
  forwardPanelCmd(options) {
    var _a, _b;
    const panelName = (_b = (_a = this.parent) == null ? void 0 : _a.basePanel) == null ? void 0 : _b.name;
    if (typeof panelName !== "string" || !panelName || typeof options.dp !== "string") {
      return null;
    }
    const prefix = `${this.adapter.namespace}.panels.${panelName}.cmd.`;
    if (!options.dp.startsWith(prefix)) {
      return null;
    }
    const cmd = options.dp.slice(prefix.length);
    if (!isPanelCmdForward(cmd)) {
      return null;
    }
    const result = { type: "internal", dp: `cmd/${cmd}` };
    if (options.name !== void 0) {
      result.name = options.name;
    }
    if (options.scale !== void 0) {
      result.scale = options.scale;
    }
    if (options.constants !== void 0) {
      result.constants = options.constants;
    }
    if (options.read !== void 0) {
      result.read = options.read;
    }
    if (options.write !== void 0) {
      result.write = options.write;
    }
    if (options.type === "triggered" && options.change !== void 0) {
      result.change = options.change;
    }
    return result;
  }
  /**
   * Creates a Dataitem and initialises it in one step.
   * Returns `null` when the configuration is invalid or initialisation fails.
   * Cleans up (marks the instance as unloaded) on failure so that the trigger
   * housekeeping in StatesController's deletePageLoop can reclaim any resources.
   *
   * @param adapter this of adapter
   * @param options {NSPanel.DataItemsOptions}
   * @param parent {BaseTriggeredPage}
   * @param db {StatesControler}
   * @returns initialised Dataitem or null
   */
  static async create(adapter, options, parent, db) {
    const item = new _Dataitem(adapter, options, parent, db);
    if (await item.isValidAndInit()) {
      return item;
    }
    await item.delete();
    return null;
  }
  get writeable() {
    return this._writeable;
  }
  set writeable(b) {
    this._writeable = b;
    __privateSet(this, _frozenCommon, { ...__privateGet(this, _frozenCommon), write: b });
    __privateSet(this, _mergedCommon, void 0);
  }
  /**
   * common of the datapoint. Structure fields (role, type, write, ...) stay as they were checked in
   * isValidAndInit, the display fields ({@link DISPLAY_COMMON_KEYS}) follow the current object, which the states
   * controller keeps up to date.
   *
   * @returns the common - do not change it
   */
  get common() {
    var _a;
    if ((this.options.type === "state" || this.options.type === "triggered") && this.options.dp && typeof ((_a = this.stateDB) == null ? void 0 : _a.getLiveCommon) === "function") {
      const live = this.stateDB.getLiveCommon(this.options.dp);
      if (live && live !== __privateGet(this, _liveCommon)) {
        __privateSet(this, _liveCommon, live);
        __privateSet(this, _mergedCommon, void 0);
      }
    }
    if (!__privateGet(this, _liveCommon)) {
      return __privateGet(this, _frozenCommon);
    }
    if (!__privateGet(this, _mergedCommon)) {
      const merged = { ...__privateGet(this, _frozenCommon) };
      for (const key of DISPLAY_COMMON_KEYS) {
        if (__privateGet(this, _liveCommon)[key] !== void 0) {
          Object.assign(merged, { [key]: __privateGet(this, _liveCommon)[key] });
        } else {
          delete merged[key];
        }
      }
      __privateSet(this, _mergedCommon, merged);
    }
    return __privateGet(this, _mergedCommon);
  }
  set common(common) {
    __privateSet(this, _frozenCommon, common);
    __privateSet(this, _liveCommon, void 0);
    __privateSet(this, _mergedCommon, void 0);
  }
  /**
   * Init and check dp is valid
   *
   * @returns if false value is not valid
   */
  async isValidAndInit() {
    switch (this.options.type) {
      case "const":
        return !(this.options.constVal === void 0 || this.options.constVal === null);
      case "state":
      case "internal":
      case "internalState":
      case "triggered": {
        if (!this.options.dp) {
          return false;
        }
        this.options.dp = this.options.dp.replace(
          "${this.namespace}",
          `${this.adapter.namespace}.panels.${this.parent.basePanel.name}`
        );
        const obj = await this.stateDB.getObjectAsync(this.options.dp);
        if (!obj || obj.type != "state" || !obj.common) {
          this.log.warn(`801: ${this.options.dp} has a invalid state object!`);
          return false;
        }
        this.type = this.type || obj.common.type;
        this.options.role = obj.common.role;
        this._writeable = !!obj.common.write;
        this.common = this.options.type === "state" || this.options.type === "triggered" ? { ...obj.common } : obj.common;
        if (this.options.type == "triggered") {
          await this.stateDB.setTrigger(this.options.dp, this.parent, false, void 0, this.options.change);
        } else if (this.options.type == "internal") {
          await this.stateDB.setTrigger(this.options.dp, this.parent, true, void 0, this.options.change);
        } else if (this.options.type == "internalState") {
          await this.stateDB.setTrigger(this.options.dp, this.parent, true, false);
        }
        try {
          await this.stateDB.getState(this.options.dp);
          return true;
        } catch (e) {
          this.log.error(`Error 1001: ${typeof e === "string" ? e.replaceAll("Error: ", "") : e}`);
          return false;
        }
      }
    }
    return false;
  }
  async getRawState() {
    try {
      switch (this.options.type) {
        case "const":
          return { val: this.options.constVal, ack: true, ts: Date.now(), lc: Date.now(), from: "" };
        case "state":
        case "triggered":
          if (!this.options.dp) {
            throw new Error(`Error 1002 type is ${this.options.type} but dp is undefined`);
          }
          return await this.stateDB.getState(this.options.dp);
        case "internalState":
        case "internal": {
          return await this.stateDB.getState(this.options.dp);
        }
      }
    } catch (e) {
      this.log.error(`Error 1003: ${e.replaceAll("Error: ", "")}`);
    }
    return null;
  }
  trueType() {
    var _a;
    return "dp" in this.options ? (_a = this.stateDB.getType(this.options.dp)) != null ? _a : this.type : this.type;
  }
  async getCommonStates() {
    return "dp" in this.options ? this.stateDB.getCommonStates(this.options.dp) : null;
  }
  /**
   * @returns the option commonStates of a state or triggered data item
   */
  getCommonStatesOption() {
    return this.options.type === "state" || this.options.type === "triggered" ? this.options.commonStates : void 0;
  }
  /**
   * The list a token of the option commonStates is resolved against: the current common.states of the datapoint.
   * The default list only stands in for a datapoint that had no list of its own when the page was built - a
   * foreign datapoint whose list is gone (null, empty) since then gets none: guessing with the default list would
   * write a wrong value into the foreign device.
   *
   * @param option the token option
   * @param option.defaultStates used when the datapoint has no common.states
   * @returns the list, or undefined when the list of the datapoint is gone
   */
  tokenStates(option) {
    const live = this.common.states;
    if (hasStatesValue(live)) {
      return live;
    }
    return hasStatesValue(__privateGet(this, _frozenCommon).states) ? void 0 : option.defaultStates;
  }
  /**
   * The value a token of the option commonStates stands for in the current common.states.
   *
   * @param option the token option
   * @param option.token the token, e.g. 'COOL'
   * @param option.defaultStates used when the datapoint had no common.states from the start
   * @returns the value or undefined if the token is unknown or the list of the datapoint is gone
   */
  resolveToken(option) {
    const states = this.tokenStates(option);
    return states === void 0 ? void 0 : (0, import_common_states.resolveStatesToken)(option.token, states, __privateGet(this, _frozenCommon).type);
  }
  /**
   * Applies the option commonStates to a raw value (before `read`).
   *
   * @param option the option
   * @param val the raw value
   * @returns the resolved value
   */
  applyCommonStates(option, val) {
    switch (option.mode) {
      case "text":
        return (0, import_common_states.resolveStatesText)(this.common.states || option.defaultStates, val, !!option.keepValue);
      case "list":
        return (0, import_common_states.statesList)(this.common.states, option.part);
      case "token": {
        const resolved = this.resolveToken(option);
        return resolved !== void 0 && (0, import_common_states.matchesStatesToken)(val, resolved);
      }
    }
    return val;
  }
  async getState() {
    const commonStates = this.getCommonStatesOption();
    let state = (commonStates == null ? void 0 : commonStates.mode) === "list" ? (
      // only common.states counts, the value of the state is not needed
      { val: null, ack: true, ts: Date.now(), lc: Date.now(), from: "" }
    ) : await this.getRawState();
    if (state) {
      state = { ...state };
      if (typeof state.val === "object" && state.val !== null) {
        state.val = structuredClone(state.val);
      }
      if (commonStates) {
        state.val = this.applyCommonStates(commonStates, state.val);
      }
      if (this.options.type !== "const" && this.options.read) {
        try {
          if (typeof this.options.read === "string") {
            if (!__privateGet(this, _compiledReadFn)) {
              __privateSet(this, _compiledReadFn, new Function(
                "val",
                "Color",
                "language",
                "lc",
                "options",
                this.options.read
              ));
            }
            state.val = __privateGet(this, _compiledReadFn).call(this, state.val, import_Color.Color, this.adapter.language ? this.adapter.language : "en", state.lc, this.options.constants);
          } else {
            state.val = this.options.read(state.val);
          }
        } catch (e) {
          this.log.error(
            `Read for dp: ${this.options.dp} is invalid! read: ${String(this.options.read)} Error: ${String(e)}`
          );
        }
      }
    }
    return state;
  }
  async getObject() {
    const state = await this.getState();
    if ((state == null ? void 0 : state.val) != null) {
      if (typeof state.val === "string") {
        try {
          const value = JSON.parse(state.val);
          return value;
        } catch {
          let value = state.val;
          if (typeof value === "string") {
            value = value.trim();
            if (value.startsWith("#")) {
              const v = import_Color.Color.ConvertWithColordtoRgb(value);
              if (import_Color.Color.isRGB(v)) {
                return v;
              }
            } else if (this.options.role === "level.color.name" || this.options.role === "level.color.rgb") {
              return import_Color.Color.ConvertWithColordtoRgb(value);
            }
          }
        }
      } else if (typeof state.val === "object") {
        return state.val;
      } else if (typeof state.val === "number") {
        return import_Color.Color.decToRgb(state.val);
      }
    }
    return null;
  }
  async getRGBDec() {
    const value = await this.getRGBValue();
    if (value) {
      return String(import_Color.Color.rgb_dec565(value));
    }
    return null;
  }
  async getRGBValue() {
    const value = await this.getObject();
    if (value) {
      if (import_Color.Color.isRGB(value)) {
        return value;
      }
      if (typeof value == "object" && "red" in value && "blue" in value && "green" in value) {
        return { r: Number(value.red), g: Number(value.green), b: Number(value.blue) };
      }
    }
    return null;
  }
  async getIconScale() {
    const value = await this.getObject();
    if (value) {
      if ((0, import_function_and_const.isIconColorScaleElement)(value)) {
        return value;
      }
    }
    return null;
  }
  async getTranslatedString() {
    const val = await this.getString();
    if (val !== null) {
      return this.library.getTranslation(val);
    }
    return null;
  }
  /**
   * Returns the state's value as a string, or `null` if no meaningful value exists.
   *
   * Null semantics:
   * - Returns `null` when the underlying state is missing, or `state.val === null`.
   * - For `state` / `triggered` with `substring` set, returns `null` if `state` is missing
   *   or `state.val === null`. (No slicing is attempted in that case.)
   *
   * Notes:
   * - Any non-null value is coerced with `String(...)`.
   * - This method does NOT distinguish "state exists but empty string" — an empty string
   *   is a valid (non-null) return value.
   */
  async getString() {
    const state = await this.getState();
    try {
      switch (this.options.type) {
        case "const":
          return state && state.val !== null ? typeof state.val === "object" ? JSON.stringify(state.val) : String(state.val) : null;
        case "state":
        case "triggered":
          if (this.options.substring) {
            const args = this.options.substring;
            return state && state.val !== null ? typeof state.val === "object" ? JSON.stringify(state.val) : String(state.val).substring(args[0], args[1]) : null;
          }
          return state && state.val !== null ? typeof state.val === "object" ? JSON.stringify(state.val) : String(state.val) : null;
        case "internalState":
        case "internal":
          return state && state.val !== null ? String(state.val) : null;
      }
    } catch {
      this.log.error(`Error in getString for ${this.options.dp}`);
    }
    return null;
  }
  /**
   * Returns the state's value as a number (scaled when configured), or `null` if not numeric.
   *
   * Null semantics:
   * - Returns `null` when the state is missing, or when `state.val` cannot be interpreted
   *   as a finite number (e.g., undefined, '', non-numeric text).
   *
   * Notes:
   * - Accepts numeric strings ("42", "3.14") and numbers.
   * - When `options.scale` is present, maps the raw value to 0..100 via Color.scale and truncates.
   * - Returns 0 as a valid number when the parsed value is zero; only non-parsable values yield `null`.
   */
  async getNumber() {
    const result = await this.getState();
    if (result && (typeof result.val === "number" || typeof result.val === "string" && result.val && !isNaN(Number(result.val)))) {
      let val = parseFloat(String(result.val));
      if (this.options.scale !== void 0) {
        val = Math.trunc(import_Color.Color.scale(val, this.options.scale.min, this.options.scale.max, 0, 100));
      }
      return val;
    }
    return null;
  }
  /**
   * Returns the state's value as a boolean, or `null` if the datapoint does not exist.
   *
   * Boolean mapping:
   * - String values "ok", "on", "yes", "true", "online" (case-insensitive) => true
   * - Any other present value uses JS truthiness via `!!state.val`
   *
   * Null vs false semantics:
   * - If `getState()` returns an object, a boolean is always produced (true/false).
   * - If `getState()` returns null:
   *   - If the referenced object exists and is of type "state" (via getObjectAsync), returns **false**
   *     (i.e., "state exists but currently has no value" -> treat as off/false).
   *   - If the object does not exist or is not a "state", returns **null**
   *     (i.e., "no such datapoint" -> unknown / not applicable).
   *
   * Use cases:
   * - `false` means the datapoint exists and evaluates to a falsy state.
   * - `null` means "cannot decide": the datapoint is missing or not a state.
   */
  async getBoolean() {
    const result = await this.getState();
    if (result) {
      if (typeof result.val === "string") {
        switch (result.val.toLowerCase()) {
          case "ok":
          case "on":
          case "yes":
          case "true":
          case "online":
            return true;
        }
      }
      return !!result.val;
    }
    const o = this.options.dp && await this.parent.basePanel.statesControler.getObjectAsync(this.options.dp);
    if (o && o.type === "state") {
      return false;
    }
    return null;
  }
  setTypeFromValue(val) {
    switch (typeof val) {
      case "string":
        this.type = "string";
        break;
      case "number":
      case "bigint":
        this.type = "number";
        break;
      case "boolean":
        this.type = "boolean";
        break;
      case "undefined":
        this.type = void 0;
        break;
      case "symbol":
      case "object":
      case "function":
        this.type = "object";
    }
  }
  async setStateTrue() {
    await this.setState(true);
  }
  async setStateFalse() {
    await this.setState(false);
  }
  /**
   * Flip this 'ON'/'OFF', 0/1 or true/false. Depend on this.type
   */
  async setStateFlip() {
    const value = await this.getBoolean();
    this.log.debug(String(value));
    switch (this.type) {
      case "boolean":
        await this.setState(!value);
        break;
      case "number":
        await this.setState(value ? 0 : 1);
        break;
      case "string":
        await this.setState(value ? "OFF" : "ON");
        break;
    }
  }
  /**
   * Set a internal, const or external State
   *
   * @param val number | boolean | string | null
   * @returns void
   */
  async setState(val) {
    if (val === void 0) {
      return;
    }
    if (this.options.type === "const") {
      this.options.constVal = val;
    } else {
      const commonStates = this.getCommonStatesOption();
      try {
        if ((commonStates == null ? void 0 : commonStates.mode) === "token") {
          if (this.tokenStates(commonStates) === void 0) {
            const dp = "dp" in this.options ? this.options.dp : this.name;
            if (!statesMissingWarned.has(dp)) {
              statesMissingWarned.add(dp);
              this.log.warn(
                `${dp}: the common.states of the datapoint are missing - '${commonStates.token}' is not written`
              );
            }
            return;
          }
          const resolved = this.resolveToken(commonStates);
          if (resolved === void 0) {
            if (!__privateGet(this, _tokenWarned)) {
              __privateSet(this, _tokenWarned, true);
              this.log.warn(
                `${this.options.dp}: '${commonStates.token}' is no longer in common.states - nothing is written`
              );
            }
            return;
          }
          val = resolved;
        } else if (this.options.write) {
          if (typeof this.options.write === "string") {
            if (!__privateGet(this, _compiledWriteFn)) {
              __privateSet(this, _compiledWriteFn, new Function("val", "Color", this.options.write));
            }
            val = __privateGet(this, _compiledWriteFn).call(this, val, import_Color.Color);
          } else {
            val = this.options.write(val);
          }
        }
      } catch (e) {
        this.log.error(
          `Write for dp: ${this.options.dp} is invalid! write: ${String(this.options.write)} Error: ${String(e)}`
        );
      }
      await this.stateDB.setState(this, val, this._writeable);
    }
  }
};
_compiledReadFn = new WeakMap();
_compiledWriteFn = new WeakMap();
_frozenCommon = new WeakMap();
_liveCommon = new WeakMap();
_mergedCommon = new WeakMap();
_tokenWarned = new WeakMap();
let Dataitem = _Dataitem;
function isDataItem(F) {
  if (F instanceof Dataitem) {
    return true;
  }
  return false;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DISPLAY_COMMON_KEYS,
  Dataitem,
  PANEL_CMD_FORWARD,
  isDataItem
});
//# sourceMappingURL=data-item.js.map
