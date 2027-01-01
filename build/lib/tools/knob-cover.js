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
var path = __toESM(require("node:path"));
var import_node_worker_threads = require("node:worker_threads");
var import_node_zlib = require("node:zlib");
var import_knob = require("../types/knob");
var import_knob_cover_decode = require("./knob-cover-decode");
const KNOB_COVER_MEMORY = 20;
const SOURCE_MEMORY = 200;
const COVER_MAX_BYTES = 5 * 1024 * 1024;
const COVER_FETCH_TIMEOUT_MS = 5e3;
const COVER_DECODE_TIMEOUT_MS = 4e3;
const WORKER_HEAP_MB = 128;
function knobCoverFile(pixels) {
  const format = import_knob.KNOB_IMAGE_COVER;
  if (pixels.length !== format.fileBytes - format.headerBytes) {
    throw new Error(`wrong number of pixels: ${pixels.length}`);
  }
  const file = Buffer.alloc(format.fileBytes);
  file.write(format.magic, import_knob.KNOB_IMAGE_HEADER.magic, "latin1");
  file.writeUInt8(format.version, import_knob.KNOB_IMAGE_HEADER.version);
  file.writeUInt8(format.format, import_knob.KNOB_IMAGE_HEADER.format);
  file.writeUInt16LE(format.width, import_knob.KNOB_IMAGE_HEADER.width);
  file.writeUInt16LE(format.height, import_knob.KNOB_IMAGE_HEADER.height);
  file.writeUInt32LE((0, import_node_zlib.crc32)(pixels), import_knob.KNOB_IMAGE_HEADER.crc32);
  file.set(pixels, format.headerBytes);
  return file;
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
function pixelsOf(message) {
  if (typeof message === "object" && message !== null) {
    if ("pixels" in message && message.pixels instanceof Uint8Array) {
      return message.pixels;
    }
    if ("error" in message) {
      throw new Error(String(message.error));
    }
  }
  throw new Error("no answer of the decoder");
}
class KnobCovers {
  adapter;
  options;
  /** id -> file, the oldest first */
  files = /* @__PURE__ */ new Map();
  /** source -> id, '' = no cover; the oldest first */
  sources = /* @__PURE__ */ new Map();
  loading = /* @__PURE__ */ new Map();
  /** one picture is decoded at a time */
  queue = Promise.resolve();
  workers = /* @__PURE__ */ new Set();
  requests = /* @__PURE__ */ new Set();
  stopped = false;
  /**
   * @param adapter the adapter instance
   * @param options replacements for tests
   */
  constructor(adapter, options = {}) {
    this.adapter = adapter;
    this.options = options;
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
    for (const request of this.requests) {
      request.abort();
    }
    for (const worker of this.workers) {
      void worker.terminate();
    }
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
    const job = this.queue.then(() => decode(data));
    this.queue = job.catch(() => void 0);
    const file = knobCoverFile(await job);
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
    const request = new AbortController();
    this.requests.add(request);
    const timer = this.adapter.setTimeout(
      () => request.abort(new Error("timeout")),
      this.options.fetchTimeoutMs ?? COVER_FETCH_TIMEOUT_MS
    );
    try {
      const response = await fetch(url, {
        signal: request.signal,
        headers: { Accept: "image/jpeg,image/png;q=0.9,image/*;q=0.5" }
      });
      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (Number(response.headers.get("content-length") ?? 0) > COVER_MAX_BYTES) {
        throw new Error("too many bytes announced");
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of response.body) {
        bytes += chunk.length;
        if (bytes > COVER_MAX_BYTES) {
          throw new Error("too many bytes");
        }
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    } finally {
      this.adapter.clearTimeout(timer);
      this.requests.delete(request);
      request.abort();
    }
  }
  /**
   * Decodes in a worker thread of its own that is stopped after {@link COVER_DECODE_TIMEOUT_MS}.
   *
   * @param data content of a JPEG or PNG file
   * @returns 112 x 112 points as R, G, B
   */
  decode(data) {
    return new Promise((resolve, reject) => {
      const extension = path.extname(__filename);
      const worker = new import_node_worker_threads.Worker(path.join(__dirname, `knob-cover-worker${extension}`), {
        workerData: new Uint8Array(data),
        resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB },
        // the unit tests run the TypeScript sources
        execArgv: extension === ".ts" ? ["--require", "tsx/cjs"] : [],
        stdout: true,
        stderr: true
      });
      this.workers.add(worker);
      let done = false;
      const running = {};
      const finish = (result) => {
        if (done) {
          return;
        }
        done = true;
        this.adapter.clearTimeout(running.timer);
        this.workers.delete(worker);
        void worker.terminate();
        if (result instanceof Error) {
          reject(result);
        } else {
          resolve(result);
        }
      };
      running.timer = this.adapter.setTimeout(
        () => finish(new Error("decoding took too long")),
        this.options.decodeTimeoutMs ?? COVER_DECODE_TIMEOUT_MS
      );
      worker.once("message", (message) => {
        try {
          finish(pixelsOf(message));
        } catch (e) {
          finish(e instanceof Error ? e : new Error(String(e)));
        }
      });
      worker.once("error", (e) => finish(e instanceof Error ? e : new Error(String(e))));
      worker.once("exit", (code) => finish(new Error(`decoder ended with code ${code}`)));
    });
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
