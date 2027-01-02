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
var knob_cover_exports = {};
__export(knob_cover_exports, {
  COVER_DECODE_TIMEOUT_MS: () => COVER_DECODE_TIMEOUT_MS,
  COVER_FETCH_TIMEOUT_MS: () => COVER_FETCH_TIMEOUT_MS,
  COVER_MAX_BYTES: () => COVER_MAX_BYTES,
  KNOB_COVER_MEMORY: () => KNOB_COVER_MEMORY,
  KnobCovers: () => KnobCovers,
  coverFileSource: () => coverFileSource,
  knobCoverFile: () => knobCoverFile
});
module.exports = __toCommonJS(knob_cover_exports);
var import_node_crypto = require("node:crypto");
var import_knob = require("../types/knob");
var import_knob_cover_decode = require("./knob-cover-decode");
var import_knob_picture = require("./knob-picture");
const KNOB_COVER_MEMORY = 20;
const SOURCE_MEMORY = 200;
const COVER_MAX_BYTES = 5 * 1024 * 1024;
const COVER_FETCH_TIMEOUT_MS = 5e3;
const COVER_DECODE_TIMEOUT_MS = 4e3;
function knobCoverFile(pixels) {
  return (0, import_knob_picture.knobPictureFile)(pixels, import_knob.KNOB_IMAGE_COVER);
}
function coverFileSource(source) {
  if (!source.startsWith("/") || source.startsWith("//")) {
    return void 0;
  }
  const [id, ...rest] = source.split(/[?#]/, 1)[0].slice(1).split("/");
  const name = rest.join("/");
  if (!/^[\w-]+(\.\d+)?$/.test(id) || name === "" || rest.some((part) => part === "" || part === "." || part === "..")) {
    return void 0;
  }
  return { id, name };
}
class KnobCovers {
  adapter;
  options;
  /** id -> file, the oldest first */
  files = /* @__PURE__ */ new Map();
  /** source -> id, '' = no cover; the oldest first */
  sources = /* @__PURE__ */ new Map();
  loading = /* @__PURE__ */ new Map();
  fetcher;
  decoder;
  stopped = false;
  /**
   * @param adapter the adapter instance
   * @param options replacements for tests
   */
  constructor(adapter, options = {}) {
    this.adapter = adapter;
    this.options = options;
    this.fetcher = new import_knob_picture.PictureFetcher(adapter);
    this.decoder = new import_knob_picture.PictureDecoder(adapter);
  }
  /**
   * What is known about a source without loading anything.
   *
   * @param source address or file of a cover
   * @returns the id of its picture, '' when it has none, undefined when it has to be loaded
   */
  known(source) {
    const id = this.sources.get(source);
    if (id === void 0 || id === "") {
      return id;
    }
    const file = this.files.get(id);
    if (!file) {
      this.sources.delete(source);
      return void 0;
    }
    this.files.delete(id);
    this.files.set(id, file);
    return id;
  }
  /**
   * Loads the cover of a source, every source only once.
   *
   * @param source address (http, https) or ioBroker file (`/<adapter>/<path>`) of a cover
   * @returns the id of its picture, '' when it has none - never rejects
   */
  load(source) {
    const known = this.known(source);
    if (known !== void 0) {
      return Promise.resolve(known);
    }
    let loading = this.loading.get(source);
    if (!loading) {
      loading = this.make(source).catch((e) => {
        this.adapter.log.debug(`NSKnob: no cover from ${source.slice(0, 200)}: ${String(e)}`);
        return "";
      }).then((id) => {
        this.loading.delete(source);
        if (!this.stopped) {
          this.sources.delete(source);
          this.sources.set(source, id);
          while (this.sources.size > SOURCE_MEMORY) {
            this.sources.delete(this.sources.keys().next().value ?? "");
          }
        }
        return id;
      });
      this.loading.set(source, loading);
    }
    return loading;
  }
  /**
   * @param id id of a cover
   * @returns its file, undefined when it is not in memory (any more)
   */
  getFile(id) {
    return this.files.get(id);
  }
  /** Stops everything that is still loading, nothing is kept */
  stop() {
    this.stopped = true;
    this.fetcher.stop();
    this.decoder.stop();
    this.files.clear();
    this.sources.clear();
  }
  async make(source) {
    if (this.stopped) {
      throw new Error("stopped");
    }
    const data = await this.read(source);
    if (data.length > COVER_MAX_BYTES) {
      throw new Error(`${data.length} bytes are too many`);
    }
    const info = (0, import_knob_cover_decode.coverInfo)(data);
    if (!info) {
      throw new Error("neither JPEG nor PNG");
    }
    if (!(0, import_knob_cover_decode.isCoverSizeAllowed)(info)) {
      throw new Error(`picture too large: ${info.width} x ${info.height}`);
    }
    const decode = this.options.decode ?? ((picture) => this.decode(picture));
    const file = knobCoverFile(await decode(data));
    const id = (0, import_knob.knobCoverImageId)((0, import_node_crypto.createHash)("sha256").update(file).digest("hex").slice(0, 8));
    if (this.stopped) {
      throw new Error("stopped");
    }
    this.files.delete(id);
    this.files.set(id, file);
    while (this.files.size > KNOB_COVER_MEMORY) {
      this.files.delete(this.files.keys().next().value ?? "");
    }
    return id;
  }
  async read(source) {
    if (/^https?:\/\//i.test(source)) {
      return (this.options.fetchUrl ?? ((url) => this.fetchUrl(url)))(source);
    }
    const file = coverFileSource(source);
    if (!file) {
      throw new Error("neither an address nor an ioBroker file");
    }
    const result = await this.adapter.readFileAsync(file.id, file.name);
    if (!Buffer.isBuffer(result.file)) {
      throw new Error("the file is no picture");
    }
    return result.file;
  }
  async fetchUrl(url) {
    const { data } = await this.fetcher.fetch(url, {
      timeoutMs: this.options.fetchTimeoutMs ?? COVER_FETCH_TIMEOUT_MS,
      maxBytes: COVER_MAX_BYTES
    });
    if (!data) {
      throw new Error("HTTP 304");
    }
    return data;
  }
  /**
   * Decodes in a worker thread that is stopped after {@link COVER_DECODE_TIMEOUT_MS}.
   *
   * @param data content of a JPEG or PNG file
   * @returns 112 x 112 points as R, G, B
   */
  decode(data) {
    const { width, height } = import_knob.KNOB_IMAGE_COVER;
    return this.decoder.decode(
      { data, target: { width, height }, limits: import_knob_cover_decode.COVER_LIMITS },
      this.options.decodeTimeoutMs ?? COVER_DECODE_TIMEOUT_MS
    );
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COVER_DECODE_TIMEOUT_MS,
  COVER_FETCH_TIMEOUT_MS,
  COVER_MAX_BYTES,
  KNOB_COVER_MEMORY,
  KnobCovers,
  coverFileSource,
  knobCoverFile
});
//# sourceMappingURL=knob-cover.js.map
