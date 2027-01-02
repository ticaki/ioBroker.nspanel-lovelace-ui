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
var knob_user_image_exports = {};
__export(knob_user_image_exports, {
  KnobUserImage: () => KnobUserImage,
  USER_IMAGE_DECODE_TIMEOUT_MS: () => USER_IMAGE_DECODE_TIMEOUT_MS,
  USER_IMAGE_FETCH_TIMEOUT_MS: () => USER_IMAGE_FETCH_TIMEOUT_MS,
  USER_IMAGE_MAX_BYTES: () => USER_IMAGE_MAX_BYTES,
  USER_IMAGE_MIN_INTERVAL_MS: () => USER_IMAGE_MIN_INTERVAL_MS,
  userImageSource: () => userImageSource
});
module.exports = __toCommonJS(knob_user_image_exports);
var import_node_crypto = require("node:crypto");
var fs = __toESM(require("node:fs/promises"));
var path = __toESM(require("node:path"));
var import_knob = require("../types/knob");
var import_knob_cover = require("./knob-cover");
var import_knob_cover_decode = require("./knob-cover-decode");
var import_knob_picture = require("./knob-picture");
const USER_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const USER_IMAGE_FETCH_TIMEOUT_MS = 1e4;
const USER_IMAGE_DECODE_TIMEOUT_MS = 15e3;
const USER_IMAGE_MIN_INTERVAL_MS = 5e3;
const KEPT_FILES = 2;
const BASE64_MIN_LENGTH = 1024;
function userImageSource(value) {
  if (typeof value !== "string") {
    return void 0;
  }
  const text = value.trim();
  if (/^https?:\/\/./i.test(text)) {
    return { kind: "url", url: text };
  }
  if (/^data:/i.test(text)) {
    const comma = text.indexOf(",");
    return comma > 0 && /;base64$/i.test(text.slice(0, comma).trimEnd()) ? { kind: "base64", data: text.slice(comma + 1) } : void 0;
  }
  const isPicture = /^(\/9j\/|iVBORw0KGgo)/.test(text);
  if ((isPicture || text.length >= BASE64_MIN_LENGTH) && /^[A-Za-z0-9+/_=\s-]+$/.test(text)) {
    return { kind: "base64", data: text };
  }
  const isPath = path.isAbsolute(text) || /^[\w-]+\.\d+\/./.test(text);
  if (!isPath || text.startsWith("//") || text.includes("\0") || text.split(/[\\/]/).includes("..")) {
    return void 0;
  }
  return { kind: "path", path: text };
}
function urlForLog(url) {
  try {
    const { origin, pathname } = new URL(url);
    return `${origin}${pathname}`.slice(0, 200);
  } catch {
    return "invalid address";
  }
}
function reasonOf(e) {
  if (!(e instanceof Error)) {
    return String(e);
  }
  return e.cause instanceof Error ? `${e.message}: ${e.cause.message}` : e.message;
}
class KnobUserImage {
  adapter;
  tools;
  options;
  /** the newest first */
  files = [];
  /** the first look-up has ended, with or without a picture */
  settled = false;
  /** the screensaver is open */
  active = false;
  stopped = false;
  subscribed = false;
  running = false;
  /** something has to be looked up, `enter` = because the screensaver opened */
  wanted;
  timer;
  /** when the last picture was made */
  lastMade = -Infinity;
  /** SHA-256 of the file the current picture was made from */
  sourceHash = "";
  /**
   * The address asked last, undefined when the value was something else. Only once its content is the current picture
   * with what it said about it, for the next request.
   */
  lastUrl;
  warned = false;
  /**
   * @param adapter the adapter instance
   * @param tools fetching and decoding
   * @param options where the picture comes from and who wants it
   */
  constructor(adapter, tools, options) {
    this.adapter = adapter;
    this.tools = tools;
    this.options = options;
  }
  /**
   * @returns id of the picture to show; '' = the first one is still on its way, undefined = there is none
   */
  get id() {
    return this.files[0]?.id ?? (this.settled ? void 0 : "");
  }
  /**
   * @param id id of a picture
   * @returns its file, undefined when this is none of the last ones
   */
  getFile(id) {
    return this.files.find((entry) => entry.id === id)?.file;
  }
  /** Subscribes the state */
  async start() {
    const { kind, source, states } = this.options;
    if (kind !== "state" || this.stopped || this.subscribed) {
      return;
    }
    this.subscribed = true;
    try {
      await states.subscribePattern(this.pattern, this.onState);
    } catch (e) {
      this.adapter.log.warn(`NSKnob: picture from ${source}: cannot subscribe the state: ${reasonOf(e)}`);
    }
  }
  /**
   * The screensaver was opened or left.
   *
   * @param active true = opened
   */
  setActive(active) {
    if (active === this.active || this.stopped) {
      return;
    }
    this.active = active;
    if (active) {
      this.request(true);
    } else {
      this.wanted = void 0;
      this.clearTimer();
    }
  }
  /** Ends everything, the picture is gone */
  async stop() {
    this.stopped = true;
    this.active = false;
    this.wanted = void 0;
    this.clearTimer();
    this.files = [];
    if (this.subscribed) {
      this.subscribed = false;
      try {
        await this.options.states.unsubscribePattern(this.pattern, this.onState);
      } catch (e) {
        this.adapter.log.debug(`NSKnob: picture from ${this.options.source}: ${reasonOf(e)}`);
      }
    }
  }
  /**
   * The state is subscribed as a pattern: a subscription by its id would end together with the one of a page item that
   * uses the same state.
   */
  get pattern() {
    return `${this.options.source}*`;
  }
  onState = (id, state) => {
    if (id === this.options.source && state) {
      this.request(false);
    }
  };
  clearTimer() {
    if (this.timer) {
      this.adapter.clearTimeout(this.timer);
      this.timer = void 0;
    }
  }
  request(enter) {
    if (this.active) {
      this.wanted = { enter: enter || this.wanted?.enter === true };
      this.next();
    }
  }
  /** Looks up what is wanted, one look-up at a time and not too soon after the last picture */
  next() {
    if (!this.wanted || this.running || this.timer || this.stopped) {
      return;
    }
    const wait = this.lastMade + USER_IMAGE_MIN_INTERVAL_MS - performance.now();
    if (wait > 0) {
      this.timer = this.adapter.setTimeout(() => {
        this.timer = void 0;
        this.next();
      }, wait);
      return;
    }
    const { enter } = this.wanted;
    this.wanted = void 0;
    this.running = true;
    void this.lookUp(enter).finally(() => {
      this.running = false;
      this.next();
    });
  }
  async lookUp(enter) {
    const before = this.id;
    try {
      await this.refresh(enter);
    } catch (e) {
      if (!this.stopped) {
        const text = `NSKnob: no new picture from ${this.sourceForLog()}: ${reasonOf(e)}`;
        if (this.warned) {
          this.adapter.log.debug(text);
        } else {
          this.warned = true;
          this.adapter.log.warn(`${text} - further failures of this source are logged as debug`);
        }
      }
    }
    this.settled = true;
    if (!this.stopped && this.id !== before) {
      this.options.onChange();
    }
  }
  sourceForLog() {
    return this.options.kind === "url" ? urlForLog(this.options.source) : `state ${this.options.source}`;
  }
  /**
   * Reads the source and makes the picture, if it is another one than before.
   *
   * @param enter the screensaver opened - only then an address already known is asked again
   */
  async refresh(enter) {
    const { kind, source } = this.options;
    const value = kind === "url" ? source : (await this.adapter.getForeignStateAsync(source))?.val;
    const empty = value === void 0 || value === null || value === "";
    if (empty && kind === "state") {
      if (!await this.adapter.getForeignObjectAsync(source)) {
        throw new Error("there is no datapoint with this id");
      }
      this.adapter.log.debug(`NSKnob: no new picture from ${this.sourceForLog()}: there is no value`);
      return;
    }
    const found = userImageSource(value);
    if (!found || kind === "url" && found.kind !== "url") {
      throw new Error(empty ? "there is no value" : "the value is no address, no path and no picture in base64");
    }
    if (found.kind === "url" && !enter && found.url === this.lastUrl?.url) {
      return;
    }
    const content = await this.read(found);
    if (content && !this.stopped) {
      await this.make(content.data);
      this.lastUrl = content.url;
    }
  }
  /**
   * @param source where the picture is
   * @returns content of the file, undefined = the same as the last time
   */
  async read(source) {
    switch (source.kind) {
      case "url":
        return this.readUrl(source.url);
      case "base64":
        if (source.data.length > USER_IMAGE_MAX_BYTES * 1.4) {
          throw new Error("too many bytes");
        }
        return { data: Buffer.from(source.data, "base64") };
      case "path":
        return { data: await this.readPath(source.path) };
    }
  }
  async readUrl(address) {
    const known = this.lastUrl?.url === address ? this.lastUrl : void 0;
    this.lastUrl = { url: address };
    const url = new URL(address);
    const headers = {};
    if (known?.etag) {
      headers["If-None-Match"] = known.etag;
    }
    if (known?.lastModified) {
      headers["If-Modified-Since"] = known.lastModified;
    }
    if (url.username || url.password) {
      const login = `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`;
      headers.Authorization = `Basic ${Buffer.from(login).toString("base64")}`;
      url.username = "";
      url.password = "";
    }
    const answer = await this.tools.fetcher.fetch(url.href, {
      timeoutMs: USER_IMAGE_FETCH_TIMEOUT_MS,
      maxBytes: USER_IMAGE_MAX_BYTES,
      headers
    });
    if (!answer.data) {
      this.lastUrl = known;
      return void 0;
    }
    return { data: answer.data, url: { url: address, etag: answer.etag, lastModified: answer.lastModified } };
  }
  /**
   * A file of ioBroker (`/vis.0/main/a.jpg`, `vis.0/main/a.jpg`) or of the host (`/opt/pictures/a.jpg`).
   *
   * @param file the path
   * @returns content of the file
   */
  async readPath(file) {
    const stored = (0, import_knob_cover.coverFileSource)(file.startsWith("/") ? file : `/${file}`);
    if (stored) {
      try {
        const result = await this.adapter.readFileAsync(stored.id, stored.name);
        if (Buffer.isBuffer(result.file)) {
          return result.file;
        }
        throw new Error("the file is no picture");
      } catch (e) {
        if (!path.isAbsolute(file)) {
          throw e;
        }
      }
    }
    const info = await fs.stat(file);
    if (!info.isFile()) {
      throw new Error("the path is no file");
    }
    if (info.size > USER_IMAGE_MAX_BYTES) {
      throw new Error("too many bytes");
    }
    return fs.readFile(file);
  }
  /**
   * Makes the picture of a file, unless the current one was made from the same file.
   *
   * @param data content of the file
   */
  async make(data) {
    if (data.length > USER_IMAGE_MAX_BYTES) {
      throw new Error("too many bytes");
    }
    const hash = (0, import_node_crypto.createHash)("sha256").update(data).digest("hex");
    if (hash === this.sourceHash) {
      return;
    }
    const info = (0, import_knob_cover_decode.coverInfo)(data);
    if (!info) {
      throw new Error("neither JPEG nor PNG");
    }
    if (!(0, import_knob_cover_decode.isCoverSizeAllowed)(info, import_knob_cover_decode.USER_PICTURE_LIMITS)) {
      throw new Error(`picture too large: ${info.width} x ${info.height}`);
    }
    const format = import_knob.KNOB_IMAGE_FORMATS[this.options.size];
    this.lastMade = performance.now();
    const pixels = await this.tools.decoder.decode(
      { data, target: { width: format.width, height: format.height }, limits: import_knob_cover_decode.USER_PICTURE_LIMITS },
      USER_IMAGE_DECODE_TIMEOUT_MS
    );
    if (this.stopped) {
      return;
    }
    const file = (0, import_knob_picture.knobPictureFile)(pixels, format);
    const id = (0, import_knob.knobOwnImageId)((0, import_node_crypto.createHash)("sha256").update(file).digest("hex").slice(0, 8), this.options.size);
    this.files = [{ id, file }, ...this.files.filter((entry) => entry.id !== id)].slice(0, KEPT_FILES);
    this.sourceHash = hash;
    this.lastMade = performance.now();
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KnobUserImage,
  USER_IMAGE_DECODE_TIMEOUT_MS,
  USER_IMAGE_FETCH_TIMEOUT_MS,
  USER_IMAGE_MAX_BYTES,
  USER_IMAGE_MIN_INTERVAL_MS,
  userImageSource
});
//# sourceMappingURL=knob-user-image.js.map
