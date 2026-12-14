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
var state_usages_exports = {};
__export(state_usages_exports, {
  SCRIPT_INDEX_TTL: () => SCRIPT_INDEX_TTL,
  ScriptIndex: () => ScriptIndex,
  ScriptIndexCache: () => ScriptIndexCache,
  collectLeaves: () => collectLeaves,
  collectStateUsages: () => collectStateUsages,
  fieldLabel: () => fieldLabel,
  fieldsText: () => fieldsText,
  scriptLine: () => scriptLine,
  scriptRequestOf: () => scriptRequestOf,
  stateUsagePlain: () => stateUsagePlain
});
module.exports = __toCommonJS(state_usages_exports);
var import_adminShareConfig = require("../types/adminShareConfig");
var import_stateUsages = require("../types/stateUsages");
const ACCESS_ORDER = ["read", "write", "trigger"];
const WRITE_ONLY_KEYS = /* @__PURE__ */ new Set([
  "set",
  "setValue1",
  "setValue2",
  "setValue3",
  "up",
  "down",
  "stop",
  "up2",
  "down2",
  "stop2",
  "longPress",
  "setList",
  "setTrue",
  "setFalse",
  "setState",
  "play",
  "pause",
  "forward",
  "backward"
]);
const READ_WRITE_KEYS = /* @__PURE__ */ new Set(["set1", "set2"]);
const FIELD_LABELS = {
  headline: { key: "headline" },
  headlinePrefix: { key: "stateUsage_headlinePrefix" },
  headlineSuffix: { key: "stateUsage_headlineSuffix" },
  dimmer: { key: "Brightness" },
  ct: { key: "Color temperature" },
  hue: { key: "stateUsage_hue" },
  saturation: { key: "stateUsage_saturation" },
  Red: { key: "stateUsage_red" },
  Green: { key: "stateUsage_green" },
  Blue: { key: "stateUsage_blue" },
  White: { key: "White brightness" },
  color: { key: "Color" },
  entityInSel: { key: "stateUsage_selection" },
  valueList: { key: "stateUsage_valueList" },
  valueList2: { key: "stateUsage_valueList" },
  setList: { key: "stateUsage_setList" },
  setValue1: { key: "stateUsage_setValue", arg: "1" },
  setValue2: { key: "stateUsage_setValue", arg: "2" },
  setValue3: { key: "stateUsage_setValue", arg: "3" },
  up: { key: "open" },
  down: { key: "close" },
  stop: { key: "STOP" },
  up2: { key: "stateUsage_tiltOpen" },
  down2: { key: "stateUsage_tiltClose" },
  stop2: { key: "stateUsage_tiltStop" },
  speed: { key: "stateUsage_speed" },
  mode: { key: "stateUsage_mode" },
  enabled: { key: "importField_enabled" },
  longPress: { key: "importField_longPress" },
  switch1: { key: "deviceDetail_switch" },
  text1: { key: "stateUsage_text", arg: "1" },
  text2: { key: "stateUsage_text", arg: "2" },
  text3: { key: "stateUsage_text", arg: "3" },
  mixed1: { key: "stateUsage_display", arg: "1" },
  mixed2: { key: "stateUsage_display", arg: "2" },
  mixed3: { key: "stateUsage_display", arg: "3" },
  mixed4: { key: "stateUsage_display", arg: "4" },
  volume: { key: "deviceDetail_volume" },
  volumeGroup: { key: "stateUsage_groupVolume" },
  useGroupVolume: { key: "stateUsage_groupVolume" },
  power: { key: "stateUsage_onOff" },
  title: { key: "stateUsage_title" },
  artist: { key: "stateUsage_artist" },
  album: { key: "stateUsage_album" },
  duration: { key: "stateUsage_duration" },
  elapsed: { key: "stateUsage_elapsed" },
  station: { key: "stateUsage_station" },
  isPlaying: { key: "stateUsage_playing" },
  mediaState: { key: "stateUsage_playing" },
  play: { key: "stateUsage_play" },
  pause: { key: "stateUsage_pause" },
  forward: { key: "stateUsage_forward" },
  backward: { key: "stateUsage_backward" },
  shuffle: { key: "stateUsage_shuffle" },
  ticks: { key: "stateUsage_ticks" },
  value: { key: "stateUsage_value" },
  set1: { key: "deviceDetail_setpoint" },
  set2: { key: "stateUsage_setpoint2" },
  logo: { key: "stateUsage_logo" },
  setState: { key: "importField_state" },
  homeValueTop: { key: "stateUsage_powerHomeTop" },
  homeValueBot: { key: "stateUsage_powerHomeBottom" },
  leftTop: { key: "stateUsage_powerLeftTop" },
  leftMiddle: { key: "stateUsage_powerLeftMiddle" },
  leftBottom: { key: "stateUsage_powerLeftBottom" },
  rightTop: { key: "stateUsage_powerRightTop" },
  rightMiddle: { key: "stateUsage_powerRightMiddle" },
  rightBottom: { key: "stateUsage_powerRightBottom" }
};
const SCREENSAVER_PLACES = {
  favorit: "importField_favorit",
  alternate: "importField_alternate",
  left: "importField_left",
  bottom: "importField_bottom",
  indicator: "importField_indicator",
  mricon: "stateUsage_statusIcon",
  notify: "importField_notify",
  time: "stateUsage_time",
  date: "stateUsage_date"
};
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function constText(value) {
  if (!isRecord(value) || value.type !== "const" || typeof value.constVal !== "string") {
    return void 0;
  }
  const text = value.constVal.trim();
  return text || void 0;
}
function fieldLabel(path) {
  var _a, _b;
  const keys = path.filter((k) => !k.startsWith("#"));
  const top = (_a = keys[0]) != null ? _a : "";
  const sub = keys[1];
  const entity = /^entity([1-4])$/.exec(top);
  if (entity) {
    const n = entity[1] === "1" ? void 0 : entity[1];
    return sub === "set" ? { key: "stateUsage_set", arg: n } : { key: "stateUsage_value", arg: n };
  }
  if (top === "icon") {
    const on = sub !== "false";
    if (keys.includes("text")) {
      return { key: on ? "stateUsage_iconTextOn" : "stateUsage_iconTextOff" };
    }
    if (keys[keys.length - 1] === "color") {
      return { key: on ? "importField_trueColor" : "importField_falseColor" };
    }
    return { key: on ? "importField_trueIcon" : "importField_falseIcon" };
  }
  if (top === "text") {
    return { key: sub === "false" ? "importField_textOff" : "importField_textOn" };
  }
  if (top === "slices") {
    const pos = path.find((k) => k.startsWith("#"));
    return { key: "stateUsage_slice", arg: pos ? String(Number(pos.slice(1)) + 1) : void 0 };
  }
  return (_b = FIELD_LABELS[top]) != null ? _b : { raw: top };
}
function accessOf(path, type) {
  var _a, _b;
  const keys = path.filter((k) => !k.startsWith("#"));
  const last = (_a = keys[keys.length - 1]) != null ? _a : "";
  const top = (_b = keys[0]) != null ? _b : "";
  if (last === "set" || WRITE_ONLY_KEYS.has(top)) {
    return ["write"];
  }
  const read = type === "state" ? ["read"] : ["read", "trigger"];
  return READ_WRITE_KEYS.has(top) ? [...read, "write"] : read;
}
function idOf(item, namespace, panelName) {
  const type = item.type;
  const dp = item.dp;
  if (typeof dp !== "string" || !dp || type !== "state" && type !== "triggered" && type !== "internal") {
    return void 0;
  }
  if (type !== "internal") {
    return { id: dp, type };
  }
  const cmd = /^(?:[^/]+\/)?cmd\/([\w-]+)$/.exec(dp);
  return cmd ? { id: `${namespace}.panels.${panelName}.cmd.${cmd[1]}`, type: "triggered" } : void 0;
}
function collectLeaves(value, namespace, panelName, path = [], out = [], depth = 0) {
  var _a;
  if (depth > 12) {
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => collectLeaves(v, namespace, panelName, [...path, `#${i}`], out, depth + 1));
    return out;
  }
  if (!isRecord(value)) {
    return out;
  }
  if (typeof value.type === "string") {
    const found = idOf(value, namespace, panelName);
    if (found) {
      out.push({ id: found.id, field: fieldLabel(path), access: accessOf(path, found.type) });
      return out;
    }
    if (value.type === "const" && path[path.length - 1] === "setList" && typeof value.constVal === "string") {
      for (const part of value.constVal.split("|")) {
        const id = (_a = part.split("?")[0]) == null ? void 0 : _a.trim();
        if (id && id.includes(".")) {
          out.push({ id, field: fieldLabel(path), access: ["write"] });
        }
      }
    }
    if (value.type === "const" || value.type === "internalState" || value.type === "internal") {
      return out;
    }
  }
  for (const [key, v] of Object.entries(value)) {
    if (key === "data" || /^#\d+$/.test(key)) {
      collectLeaves(v, namespace, panelName, path, out, depth + 1);
    } else {
      collectLeaves(v, namespace, panelName, [...path, key], out, depth + 1);
    }
  }
  return out;
}
function itemRuntimeLeaves(item) {
  const timer = item.alexaTimer;
  if (!isRecord(timer) || typeof timer.instance !== "string" || typeof timer.serial !== "string") {
    return [];
  }
  const device = `${timer.instance}.Echo-Devices.${timer.serial}`;
  const alarm = timer.show === "alarm";
  const label = { key: alarm ? "stateUsage_alexaAlarm" : "stateUsage_alexaTimer" };
  const out = [
    { id: `${device}.${alarm ? "Alarm" : "Timer"}.*`, field: label, access: ["trigger"], pattern: true }
  ];
  if (!alarm) {
    out.push(
      { id: `${device}.Commands.textCommand`, field: label, access: ["write"] },
      { id: `${device}.Timer.stopTimerId`, field: label, access: ["write"] },
      { id: `${timer.instance}.History.#trigger`, field: label, access: ["write"] }
    );
  }
  return out.map((l) => ({ ...l, runtime: true }));
}
function clockTimerLeaves(config) {
  if (!isRecord(config) || !isRecord(config.clockTimer) || config.clockTimer.enabled === false) {
    return [];
  }
  const timer = config.clockTimer;
  const field = { key: "importField_clockTimer" };
  const out = [];
  if (isRecord(timer.alexa) && typeof timer.alexa.instance === "string" && typeof timer.alexa.serial === "string") {
    out.push({
      id: `${timer.alexa.instance}.Echo-Devices.${timer.alexa.serial}.Timer.*`,
      field,
      access: ["trigger"],
      pattern: true,
      runtime: true
    });
    return out;
  }
  if (typeof timer.itemId === "string" && timer.itemId) {
    return out;
  }
  for (const key of ["activePattern", "dataPattern"]) {
    const value = timer[key];
    if (typeof value === "string" && value.trim()) {
      out.push({ id: value.trim(), field, access: ["trigger"], pattern: true });
    }
  }
  if (out.length) {
    return out;
  }
  for (const key of ["activeState", "dataState"]) {
    const value = timer[key];
    if (typeof value === "string" && value.trim()) {
      out.push({ id: value.trim(), field, access: ["read", "trigger"] });
    }
  }
  return out;
}
function mediaRuntimeLeaves(page) {
  if (page.card !== "cardMedia" || !Array.isArray(page.resolved)) {
    return [];
  }
  const idents = page.resolved.map((item) => isRecord(item) && typeof item.ident === "string" ? item.ident : "").filter((ident) => ident !== "");
  const out = [];
  for (const ident of idents) {
    if (ident.startsWith("squeezeboxrpc.")) {
      out.push(
        { id: `${ident}.Volume`, field: { key: "stateUsage_groupVolume" }, access: ["read", "write"] },
        { id: `${ident}.SyncSlaves`, field: { key: "stateUsage_groupVolume" }, access: ["read"] }
      );
    }
  }
  if (idents.length > 1 && idents[0].startsWith("sonos.")) {
    out.push(
      { id: `${idents[0]}.favorites_list`, field: { key: "stateUsage_favorites" }, access: ["read"] },
      { id: `${idents[0]}.favorites_set`, field: { key: "stateUsage_favorites" }, access: ["write"] }
    );
  }
  return out.map((l) => ({ ...l, runtime: true }));
}
function stateUsagePlain(value, depth = 0, seen = /* @__PURE__ */ new WeakSet()) {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  if (depth > 8 || seen.has(value)) {
    return void 0;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((v) => stateUsagePlain(v, depth + 1, seen));
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    if ("options" in value && isRecord(value.options) && typeof value.options.type === "string") {
      return value.options;
    }
    return void 0;
  }
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = stateUsagePlain(v, depth + 1, seen);
  }
  return out;
}
function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}
function pageLabelOf(page, t) {
  if (page.kind === "screensaver") {
    if (page.origin.kind === "adminScreensaver") {
      return page.origin.name;
    }
    const screensaver = t({ key: "stateUsage_screensaver" });
    return page.origin.kind === "script" ? `${screensaver} (${scriptNameOf(page.origin.scriptId)})` : screensaver;
  }
  const name = page.origin.kind === "admin" ? page.origin.adminPage : page.name;
  const data = isRecord(page.config) ? page.config.data : void 0;
  const headline = isRecord(data) ? constText(data.headline) : void 0;
  return headline && headline !== name && !headline.startsWith("///") ? `${headline} (${name})` : name;
}
function scriptNameOf(scriptId) {
  return scriptId.split(".").slice(3).join(".") || scriptId;
}
function scopeOf(panel, page) {
  const origin = page.origin;
  switch (origin.kind) {
    case "admin":
      return `admin\0${origin.adminPage}`;
    case "adminScreensaver":
      return `screensaver\0${origin.name}`;
    case "script":
      return `script\0${origin.scriptId}\0${page.kind}\0${page.name}`;
    case "global":
    case "generated":
      return `${origin.kind}\0${page.kind}\0${page.name}`;
    default:
      return `panel\0${panel.name}\0${page.kind}\0${page.name}`;
  }
}
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
class ScriptIndex {
  /**
   * @param scripts script id -> source text
   */
  constructor(scripts) {
    this.scripts = scripts;
  }
  lines = /* @__PURE__ */ new Map();
  starts = /* @__PURE__ */ new Map();
  globals = /* @__PURE__ */ new Map();
  globalScripts;
  /**
   * @param scriptId id of the script
   * @returns its lines, undefined for an unknown script
   */
  linesOf(scriptId) {
    let lines = this.lines.get(scriptId);
    if (!lines) {
      const source = this.scripts.get(scriptId);
      if (source === void 0) {
        return void 0;
      }
      lines = source.split(/\r?\n/);
      this.lines.set(scriptId, lines);
    }
    return lines;
  }
  /**
   * @param scriptId id of the script
   * @param pageName `uniqueName` of the page
   * @returns index of the line of the page, -1 when not found
   */
  startOf(scriptId, pageName) {
    var _a, _b;
    const key = `${scriptId}\0${pageName}`;
    let start = this.starts.get(key);
    if (start === void 0) {
      const reg = new RegExp(`uniqueName\\s*:\\s*['"\`]${escapeRegExp(pageName)}['"\`]`);
      start = (_b = (_a = this.linesOf(scriptId)) == null ? void 0 : _a.findIndex((line) => reg.test(line))) != null ? _b : -1;
      this.starts.set(key, start);
    }
    return start;
  }
  /**
   * The line of a page of a panel script - and of its item, when one of its ids is written in the script below the
   * page (before the next page). Like the javascript adapter the line is 1-based.
   *
   * @param scriptId id of the script
   * @param pageName `uniqueName` of the page
   * @param ids ids of the item (the states and their channels), the first one found in the page counts
   * @param occurrence the how manieth item of the page with these ids it is (0 = the first) - two items of the same
   *   channel stand in two lines
   * @returns the line, undefined when the page is not found
   */
  line(scriptId, pageName, ids = [], occurrence = 0) {
    const lines = this.linesOf(scriptId);
    const start = this.startOf(scriptId, pageName);
    if (!lines || start < 0) {
      return void 0;
    }
    if (ids.length > 0) {
      const idRegs = ids.map((id) => new RegExp(`['"\`]${escapeRegExp(id)}['"\`]`));
      let found;
      let seen = 0;
      for (let i = start; i < lines.length; i++) {
        if (i > start && /uniqueName\s*:/.test(lines[i])) {
          break;
        }
        if (idRegs.some((reg) => reg.test(lines[i]))) {
          found = i + 1;
          if (seen++ >= occurrence) {
            break;
          }
        }
      }
      if (found !== void 0) {
        return found;
      }
    }
    return start + 1;
  }
  /**
   * The global script that has the page: a script with a global configuration.
   *
   * @param pageName `uniqueName` of the page
   * @returns its id, undefined when none has the page
   */
  globalScriptOf(pageName) {
    var _a;
    if (this.globals.has(pageName)) {
      return this.globals.get(pageName);
    }
    (_a = this.globalScripts) != null ? _a : this.globalScripts = [...this.scripts].filter(([, source]) => /globalConfig/.test(source)).map(([id]) => id);
    const found = this.globalScripts.find((id) => this.startOf(id, pageName) >= 0);
    this.globals.set(pageName, found);
    return found;
  }
}
const SCRIPT_INDEX_TTL = 6e4;
function scriptRequestOf(panels) {
  if (panels.every((panel) => panel.noScript)) {
    return void 0;
  }
  const ids = /* @__PURE__ */ new Set();
  let folder = false;
  for (const panel of panels) {
    for (const page of panel.pages) {
      if (page.origin.kind === "script") {
        ids.add(page.origin.scriptId);
      } else if (page.origin.kind === "global") {
        folder = true;
      }
    }
  }
  return ids.size > 0 || folder ? { ids, folder } : void 0;
}
class ScriptIndexCache {
  /**
   * @param load reads the sources of the scripts (script id -> source)
   * @param ttl how long the index is used, in ms
   * @param now clock (tests)
   */
  constructor(load, ttl = SCRIPT_INDEX_TTL, now = Date.now) {
    this.load = load;
    this.ttl = ttl;
    this.now = now;
  }
  cached;
  /**
   * @param panels the panels of the request, see {@link scriptRequestOf}
   * @returns the index of the scripts the panels need, from the cache when it is younger than the ttl and has them;
   *   undefined when no script is needed
   */
  async get(panels) {
    const request = scriptRequestOf(panels);
    if (!request) {
      return void 0;
    }
    const now = this.now();
    const cached = this.cached;
    if (cached && now < cached.until && (!request.folder || cached.request.folder) && [...request.ids].every((id) => cached.request.ids.has(id))) {
      return cached.index;
    }
    this.cached = void 0;
    const scripts = await this.load(request);
    const index = new ScriptIndex(scripts);
    if (scripts.size > 0) {
      this.cached = { index, request, until: now + this.ttl };
    }
    return index;
  }
  /** drops the cached index */
  clear() {
    this.cached = void 0;
  }
}
function scriptLine(source, pageName, ids = [], occurrence = 0) {
  return new ScriptIndex(/* @__PURE__ */ new Map([["script", source]])).line("script", pageName, ids, occurrence);
}
function scriptTarget(scriptId, line) {
  const id = encodeURIComponent(scriptId);
  return { link: `#tab-javascript/script/${id}${line !== void 0 ? `/${line}` : ""}`, objectId: scriptId };
}
function targetOf(origin, namespace, item, script) {
  var _a, _b;
  switch (origin.kind) {
    case "admin":
      return {
        link: (0, import_stateUsages.buildConfigDeepLink)(namespace, {
          tab: import_stateUsages.PAGE_CONFIG_TAB,
          page: origin.adminPage,
          index: item == null ? void 0 : item.adminIndex
        })
      };
    case "adminScreensaver": {
      const area = item == null ? void 0 : item.place;
      if ((item == null ? void 0 : item.weather) !== void 0 && item.adminIndex === void 0) {
        return {
          link: (0, import_stateUsages.buildConfigDeepLink)(namespace, {
            tab: import_stateUsages.SCREENSAVER_TAB,
            name: origin.name,
            weather: item.weather
          })
        };
      }
      return {
        link: (0, import_stateUsages.buildConfigDeepLink)(
          namespace,
          (0, import_stateUsages.isDeepLinkScreensaverArea)(area) && (item == null ? void 0 : item.adminIndex) !== void 0 ? { tab: import_stateUsages.SCREENSAVER_TAB, name: origin.name, area, index: item.adminIndex } : { tab: import_stateUsages.SCREENSAVER_TAB, name: origin.name }
        )
      };
    }
    case "script":
      return scriptTarget(
        origin.scriptId,
        (_a = script == null ? void 0 : script.scripts) == null ? void 0 : _a.line(origin.scriptId, script.pageName, script.ids, script.occurrence)
      );
    case "global": {
      const scriptId = (_b = script == null ? void 0 : script.scripts) == null ? void 0 : _b.globalScriptOf(script.pageName);
      return scriptId && (script == null ? void 0 : script.scripts) ? scriptTarget(scriptId, script.scripts.line(scriptId, script.pageName, script.ids, script.occurrence)) : {};
    }
    default:
      return {};
  }
}
function adminIndexOf(item) {
  return typeof item.adminIndex === "number" && Number.isInteger(item.adminIndex) && item.adminIndex >= 0 ? item.adminIndex : void 0;
}
function weatherItemOf(item) {
  return (0, import_stateUsages.isDeepLinkWeatherItem)(item.weatherItem) ? item.weatherItem : void 0;
}
function weatherItemLabel(weather, template) {
  if (weather === "favorit") {
    return { key: "importField_favorit" };
  }
  const adapter = typeof template === "string" ? (0, import_adminShareConfig.screensaverWeatherAdapterOf)(template.split(".")[1]) : void 0;
  const { label, day } = (0, import_adminShareConfig.screensaverWeatherItemLabel)(adapter, weather);
  return day === void 0 ? { key: `screensaver_weather_${label}` } : { key: `screensaver_weather_${label}`, arg: String(day) };
}
function generatedTarget(panel, page, namespace, scripts) {
  for (const other of panel.pages) {
    if (other === page || other.origin.kind === "generated") {
      continue;
    }
    for (const item of other.items) {
      if (!isRecord(item) || !isRecord(item.data) || constText(item.data.setNavi) !== page.name) {
        continue;
      }
      return targetOf(
        other.origin,
        namespace,
        { adminIndex: adminIndexOf(item) },
        { scripts, pageName: other.name }
      );
    }
  }
  const owner = panel.pages.find(
    (other) => other.origin.kind !== "generated" && page.name.startsWith(`device-${other.name}-`)
  );
  return owner ? targetOf(owner.origin, namespace, void 0, { scripts, pageName: owner.name }) : {};
}
function scriptIdsOf(leaves) {
  const states = leaves.filter((l) => !l.pattern && !l.runtime).map((l) => l.id);
  const channels = states.map((id) => id.split(".").slice(0, -1).join(".")).filter((id) => id.split(".").length > 2);
  return [.../* @__PURE__ */ new Set([...channels, ...states])];
}
function collectStateUsages(panels, options) {
  var _a;
  const { namespace } = options;
  const scripts = options.scripts instanceof ScriptIndex ? options.scripts : options.scripts ? new ScriptIndex(options.scripts) : void 0;
  const translateCache = /* @__PURE__ */ new Map();
  const t = (label) => {
    if ("raw" in label) {
      return label.raw;
    }
    let text = translateCache.get(label.key);
    if (text === void 0) {
      text = options.translate(label.key);
      translateCache.set(label.key, text);
    }
    return label.arg !== void 0 ? text.replace("%s", label.arg) : text.replace(/\s*%s/, "").trim();
  };
  const wanted = options.ids ? new Set(options.ids) : void 0;
  const wantedList = (_a = options.ids) != null ? _a : [];
  const isWanted = (leaf) => {
    if (!wanted) {
      return true;
    }
    if (!leaf.pattern) {
      return wanted.has(leaf.id);
    }
    const reg = globToRegExp(leaf.id);
    return wantedList.some((id) => reg.test(id));
  };
  const collected = /* @__PURE__ */ new Map();
  const add = (place, leaves) => {
    for (const leaf of leaves) {
      if (!isWanted(leaf)) {
        continue;
      }
      const key = `${place.key}\0${leaf.pattern ? "p" : "s"}\0${leaf.id}`;
      let entry = collected.get(key);
      if (!entry) {
        entry = {
          id: leaf.id,
          where: place.where,
          fields: [],
          access: /* @__PURE__ */ new Set(),
          pattern: leaf.pattern,
          runtime: !!leaf.runtime,
          active: place.active,
          link: place.target.link,
          objectId: place.target.objectId
        };
        collected.set(key, entry);
      }
      if (!entry.fields.some((f) => t(f) === t(leaf.field))) {
        entry.fields.push(leaf.field);
      }
      leaf.access.forEach((a) => entry.access.add(a));
      entry.runtime = entry.runtime && !!leaf.runtime;
      entry.active = entry.active || place.active;
    }
  };
  for (const panel of panels) {
    for (const page of panel.pages) {
      const pageLabel = pageLabelOf(page, t);
      const pageActive = !page.locked;
      const pageTarget = page.origin.kind === "generated" ? generatedTarget(panel, page, namespace, scripts) : targetOf(page.origin, namespace, void 0, { scripts, pageName: page.name });
      const pageKey = scopeOf(panel, page);
      const pageLeaves = [
        ...collectLeaves(isRecord(page.config) ? page.config.data : void 0, namespace, panel.name),
        ...collectLeaves(
          isRecord(page.config) && isRecord(page.config.logo) ? { logo: page.config.logo.data } : void 0,
          namespace,
          panel.name
        ),
        ...mediaRuntimeLeaves(page),
        ...page.kind === "screensaver" ? clockTimerLeaves(page.config) : []
      ];
      if (page.card === "cardThermo2") {
        const data = isRecord(page.config) ? page.config.data : void 0;
        const circuits = Array.isArray(data) ? data : [];
        circuits.forEach((circuit, i) => {
          const label = t({ key: "stateUsage_circuit", arg: String(i + 1) });
          add(
            {
              key: `${pageKey}\0c${i}`,
              where: [pageLabel, label],
              active: pageActive,
              target: pageTarget
            },
            collectLeaves(circuit, namespace, panel.name)
          );
        });
      } else {
        add({ key: pageKey, where: [pageLabel], active: pageActive, target: pageTarget }, pageLeaves);
      }
      if (page.card === "cardMedia" && Array.isArray(page.resolved)) {
        add(
          { key: pageKey, where: [pageLabel], active: pageActive, target: pageTarget },
          collectLeaves(page.resolved, namespace, panel.name)
        );
      }
      const placeCount = {};
      const idCount = /* @__PURE__ */ new Map();
      page.items.forEach((item, index) => {
        var _a2, _b;
        if (!isRecord(item)) {
          return;
        }
        const adminIndex = adminIndexOf(item);
        const data = isRecord(item.data) ? item.data : void 0;
        const name = data ? constText(data.headline) : void 0;
        let label;
        const place = typeof item.modeScr === "string" ? item.modeScr : void 0;
        const weather = page.kind === "screensaver" ? weatherItemOf(item) : void 0;
        let weatherWhere;
        if (weather !== void 0) {
          weatherWhere = t({ key: "screensaver_weather" });
          label = t(weatherItemLabel(weather, item.template));
        } else if (page.kind === "screensaver" && place) {
          placeCount[place] = ((_a2 = placeCount[place]) != null ? _a2 : 0) + 1;
          const pos = adminIndex !== void 0 ? adminIndex + 1 : placeCount[place];
          const placeKey = SCREENSAVER_PLACES[place];
          label = `${placeKey ? t({ key: placeKey }) : place} ${pos}`;
        } else {
          label = t({
            key: "stateUsage_item",
            arg: String(adminIndex !== void 0 ? adminIndex + 1 : index + 1)
          });
        }
        if (name && weather === void 0) {
          label = `${label}: ${name}`;
        }
        const disabled = data !== void 0 && isRecord(data.enabled) && data.enabled.type === "const" ? data.enabled.constVal === false : false;
        const leaves = [...collectLeaves(data, namespace, panel.name), ...itemRuntimeLeaves(item)];
        const ids = scriptIdsOf(leaves);
        const occurrence = ids[0] !== void 0 ? (_b = idCount.get(ids[0])) != null ? _b : 0 : 0;
        if (ids[0] !== void 0) {
          idCount.set(ids[0], occurrence + 1);
        }
        const target = page.origin.kind === "generated" ? pageTarget : targetOf(
          page.origin,
          namespace,
          { adminIndex, place, weather },
          { scripts, pageName: page.name, ids, occurrence }
        );
        add(
          {
            key: `${pageKey}\0i${index}`,
            where: weatherWhere !== void 0 ? [pageLabel, weatherWhere, label] : [pageLabel, label],
            active: pageActive && !disabled,
            target
          },
          leaves
        );
      });
    }
    for (const button of panel.buttons) {
      const label = t({
        key: button.side === "left" ? "StateObjects.buttons.left" : "StateObjects.buttons.right"
      });
      add(
        {
          key: `button\0${panel.name}\0${button.side}`,
          where: [panel.label, label],
          active: true,
          // the buttons come from the script or the panel table - no link
          target: {}
        },
        [{ id: button.id, field: { raw: label }, access: button.access }]
      );
    }
  }
  return toUsages([...collected.values()], t);
}
const FIELDS_MAX = 4;
const FIELDS_SHOWN = 3;
function fieldsText(fields) {
  if (fields.length === 0) {
    return void 0;
  }
  if (fields.length > FIELDS_MAX) {
    return `${fields.slice(0, FIELDS_SHOWN).join(", ")}, \u2026 (${fields.length})`;
  }
  return fields.join(", ");
}
function toUsages(list, t) {
  return list.map((c) => {
    const where = [...c.where];
    const field = fieldsText(c.fields.map((f) => t(f)));
    if (field !== void 0 && field !== where[where.length - 1]) {
      where.push(field);
    }
    const usage = { id: c.id, where };
    const access = ACCESS_ORDER.filter((a) => c.access.has(a));
    if (access.length) {
      usage.access = access;
    }
    if (c.objectId) {
      usage.objectId = c.objectId;
    }
    if (c.link) {
      usage.link = c.link;
    }
    if (c.pattern) {
      usage.pattern = true;
    }
    if (!c.active) {
      usage.active = false;
    }
    if (c.runtime) {
      usage.runtime = true;
    }
    return usage;
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  SCRIPT_INDEX_TTL,
  ScriptIndex,
  ScriptIndexCache,
  collectLeaves,
  collectStateUsages,
  fieldLabel,
  fieldsText,
  scriptLine,
  scriptRequestOf,
  stateUsagePlain
});
//# sourceMappingURL=state-usages.js.map
