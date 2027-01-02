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
var knob_picture_exports = {};
__export(knob_picture_exports, {
  PictureDecoder: () => PictureDecoder,
  PictureFetcher: () => PictureFetcher,
  knobPictureFile: () => knobPictureFile
});
module.exports = __toCommonJS(knob_picture_exports);
var path = __toESM(require("node:path"));
var import_node_worker_threads = require("node:worker_threads");
var import_node_zlib = require("node:zlib");
var import_knob = require("../types/knob");
const WORKER_HEAP_MB = 128;
function knobPictureFile(pixels, format) {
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
class PictureFetcher {
  adapter;
  requests = /* @__PURE__ */ new Set();
  /**
   * @param adapter the adapter instance, for the timer
   */
  constructor(adapter) {
    this.adapter = adapter;
  }
  /**
   * @param url address, http or https
   * @param options limits and headers
   * @param options.timeoutMs the answer must be complete within this time
   * @param options.maxBytes largest content
   * @param options.headers further headers of the request
   * @returns the answer; rejects for anything but a complete 2xx answer within the limits or a 304
   */
  async fetch(url, options) {
    const request = new AbortController();
    this.requests.add(request);
    const timer = this.adapter.setTimeout(() => request.abort(new Error("timeout")), options.timeoutMs);
    try {
      const response = await fetch(url, {
        signal: request.signal,
        headers: { Accept: "image/jpeg,image/png;q=0.9,image/*;q=0.5", ...options.headers }
      });
      const etag = response.headers.get("etag") ?? void 0;
      const lastModified = response.headers.get("last-modified") ?? void 0;
      if (response.status === 304) {
        return { data: void 0, etag, lastModified };
      }
      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (Number(response.headers.get("content-length") ?? 0) > options.maxBytes) {
        throw new Error("too many bytes announced");
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of response.body) {
        bytes += chunk.length;
        if (bytes > options.maxBytes) {
          throw new Error("too many bytes");
        }
        chunks.push(chunk);
      }
      return { data: Buffer.concat(chunks), etag, lastModified };
    } finally {
      this.adapter.clearTimeout(timer);
      this.requests.delete(request);
      request.abort();
    }
  }
  /** Ends all requests */
  stop() {
    for (const request of this.requests) {
      request.abort();
    }
  }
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
class PictureDecoder {
  adapter;
  workers = /* @__PURE__ */ new Set();
  queue = Promise.resolve();
  stopped = false;
  /**
   * @param adapter the adapter instance, for the timer
   */
  constructor(adapter) {
    this.adapter = adapter;
  }
  /**
   * @param job the picture, the size of the result and the limits
   * @param timeoutMs the thread is stopped after this time
   * @returns the points as R, G, B
   */
  decode(job, timeoutMs) {
    const result = this.queue.then(() => {
      if (this.stopped) {
        throw new Error("stopped");
      }
      return this.run(job, timeoutMs);
    });
    this.queue = result.catch(() => void 0);
    return result;
  }
  /** Stops the running threads, nothing is decoded any more */
  stop() {
    this.stopped = true;
    for (const worker of this.workers) {
      void worker.terminate();
    }
  }
  run(job, timeoutMs) {
    return new Promise((resolve, reject) => {
      const extension = path.extname(__filename);
      const worker = new import_node_worker_threads.Worker(path.join(__dirname, `knob-cover-worker${extension}`), {
        workerData: { ...job, data: new Uint8Array(job.data) },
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
      running.timer = this.adapter.setTimeout(() => finish(new Error("decoding took too long")), timeoutMs);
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
  PictureDecoder,
  PictureFetcher,
  knobPictureFile
});
//# sourceMappingURL=knob-picture.js.map
