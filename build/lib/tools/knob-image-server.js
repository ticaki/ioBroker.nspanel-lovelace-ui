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
var knob_image_server_exports = {};
__export(knob_image_server_exports, {
  KNOB_IMAGE_FOLDER: () => KNOB_IMAGE_FOLDER,
  KnobImageServer: () => KnobImageServer,
  isKnobImageFile: () => isKnobImageFile,
  ownAddressFor: () => ownAddressFor,
  sendKnobImage: () => sendKnobImage
});
module.exports = __toCommonJS(knob_image_server_exports);
var import_node_crypto = require("node:crypto");
var fs = __toESM(require("node:fs"));
var http = __toESM(require("node:http"));
var os = __toESM(require("node:os"));
var path = __toESM(require("node:path"));
var import_knob = require("../types/knob");
var import_knob_cover = require("./knob-cover");
var import_knob_photo = require("./knob-photo");
var import_knob_picture = require("./knob-picture");
var import_knob_user_image = require("./knob-user-image");
var import_tft_server = require("./tft-server");
var import_used_resources = require("./used-resources");
const KNOB_IMAGE_FOLDER = "knob";
const KEY_LENGTH = 16;
function isKnobImageFile(data, size = "small") {
  const format = size === "cover" ? import_knob.KNOB_IMAGE_COVER : import_knob.KNOB_IMAGE_FORMATS[size];
  return data.length === format.fileBytes && data.toString("latin1", 0, import_knob.KNOB_IMAGE.magic.length) === format.magic && data.readUInt8(import_knob.KNOB_IMAGE_HEADER.version) === format.version && data.readUInt8(import_knob.KNOB_IMAGE_HEADER.format) === format.format && data.readUInt16LE(import_knob.KNOB_IMAGE_HEADER.width) === format.width && data.readUInt16LE(import_knob.KNOB_IMAGE_HEADER.height) === format.height;
}
function ownAddressFor(deviceIp, interfaces = os.networkInterfaces()) {
  if (!(0, import_tft_server.isUsableServerIp)(deviceIp)) {
    return void 0;
  }
  const toNumber = (ip) => ip.split(".").reduce((sum, part) => sum * 256 + Number(part), 0);
  const network = (ip, netmask) => (toNumber(ip) & toNumber(netmask)) >>> 0;
  for (const addresses of Object.values(interfaces)) {
    for (const { address, netmask, family, internal } of addresses ?? []) {
      if (family === "IPv4" && !internal && network(address, netmask) === network(deviceIp, netmask)) {
        return address;
      }
    }
  }
  return void 0;
}
function sendKnobImage(req, res, image) {
  res.writeHead(200, {
    "Content-Type": "application/octet-stream",
    "Content-Length": image.length,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(req.method === "HEAD" ? void 0 : image);
}
class KnobImageServer {
  adapter;
  options;
  /** path in front of every picture, only who knows it gets one */
  key;
  /** id -> weather picture */
  weather = /* @__PURE__ */ new Map();
  weatherIds = {
    small: /* @__PURE__ */ new Map(),
    large: /* @__PURE__ */ new Map()
  };
  /** the covers of the media pages, made while a knob shows one */
  covers;
  /** the pictures of the user that may change, one per screensaver that shows one */
  userImages = /* @__PURE__ */ new Set();
  fetcher;
  decoder;
  server;
  port = 0;
  /**
   * @param adapter the adapter instance
   * @param options settings
   */
  constructor(adapter, options) {
    this.adapter = adapter;
    this.options = options;
    this.covers = new import_knob_cover.KnobCovers(adapter);
    this.fetcher = new import_knob_picture.PictureFetcher(adapter);
    this.decoder = new import_knob_picture.PictureDecoder(adapter);
    this.key = (0, import_node_crypto.createHmac)("sha256", options.secret).update("knob-images").digest("hex").slice(0, KEY_LENGTH);
    for (const size of import_knob.KNOB_IMAGE_SIZES) {
      const folder = path.join(options.templatePath, import_knob.KNOB_IMAGE_FOLDERS[size]);
      for (const name of import_knob.KNOB_WEATHER_PHOTOS) {
        try {
          const file = fs.readFileSync(path.join(folder, `${name}${import_knob.KNOB_WEATHER_PHOTO_EXTENSION}`));
          const data = (0, import_knob_photo.knobPhotoFile)(file, size);
          const hash = (0, import_node_crypto.createHash)("sha256").update(data).digest("hex").slice(0, 8);
          const id = (0, import_knob.knobWeatherImageId)(name, hash, size);
          this.weather.set(id, data);
          this.weatherIds[size].set(name, id);
        } catch (e) {
          adapter.log.warn(`NSKnob: weather picture ${name} (${size}) cannot be read: ${String(e)}`);
        }
      }
    }
  }
  /**
   * @param name the weather
   * @param size size of the photo: `small` for the ring, `large` for the analog clock
   * @param fullMoon the photos of the night with the full moon instead of the crescent
   * @returns its id, undefined if the picture is missing
   */
  weatherImageId(name, size = "small", fullMoon = false) {
    return this.weatherIds[size].get((0, import_knob.knobWeatherPhoto)(name, fullMoon));
  }
  /**
   * A picture of the user that may change, for one screensaver. End it with {@link closeUserImage}.
   *
   * @param options where it comes from and who wants it
   * @returns the picture, its state is subscribed
   */
  async openUserImage(options) {
    const image = new import_knob_user_image.KnobUserImage(this.adapter, { fetcher: this.fetcher, decoder: this.decoder }, options);
    this.userImages.add(image);
    await image.start();
    return image;
  }
  /**
   * @param image a picture of {@link openUserImage}, its state is unsubscribed
   */
  async closeUserImage(image) {
    this.userImages.delete(image);
    await image.stop();
  }
  /**
   * A picture by the last part of its address.
   *
   * @param name `<id>.rgb`
   * @returns the picture, undefined for anything else
   */
  async getFile(name) {
    if (!name.endsWith(import_knob.KNOB_IMAGE_EXTENSION)) {
      return void 0;
    }
    const id = name.slice(0, -import_knob.KNOB_IMAGE_EXTENSION.length);
    if (!import_knob.KNOB_IMAGE_ID_PATTERN.test(id)) {
      return void 0;
    }
    if ((0, import_knob.isKnobCoverImageId)(id)) {
      return this.covers.getFile(id);
    }
    const weather = this.weather.get(id);
    const large = (0, import_knob.isKnobLargeImageId)(id);
    if (weather || !(large || (0, import_knob.isKnobOwnImageId)(id))) {
      return weather;
    }
    for (const image of this.userImages) {
      const file = image.getFile(id);
      if (file) {
        return file;
      }
    }
    try {
      const { file } = await this.adapter.readFileAsync(
        this.adapter.namespace,
        `${KNOB_IMAGE_FOLDER}/${id}${import_knob.KNOB_IMAGE_EXTENSION}`
      );
      return Buffer.isBuffer(file) && isKnobImageFile(file, large ? "large" : "small") ? file : void 0;
    } catch {
      return void 0;
    }
  }
  /**
   * Starts the server for the devices. Without it the knobs work without pictures.
   *
   * @param port the port
   * @returns true if the server is up
   */
  async start(port) {
    if (this.server) {
      return true;
    }
    const server = http.createServer((req, res) => {
      void this.onRequest(req, res);
    });
    try {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, () => {
          server.off("error", reject);
          resolve();
        });
      });
    } catch (e) {
      this.adapter.log.error(
        `NSKnob: the pictures cannot be served on port ${port}: ${String(e)} - the knobs show none. Choose another port in the instance settings.`
      );
      return false;
    }
    server.on("error", (e) => this.adapter.log.error(`NSKnob: picture server: ${e.message}`));
    this.server = server;
    const address = server.address();
    this.port = address && typeof address === "object" ? address.port : port;
    void (0, import_used_resources.registerUsedResource)(this.adapter, "tcpPort", { port: this.port });
    this.adapter.log.info(`NSKnob: pictures available on port ${this.port}`);
    return true;
  }
  /**
   * Start of the address a device loads its pictures from.
   *
   * @param deviceIp ip of the device
   * @returns the address with a slash at the end, '' without server or without a usable address of this host
   */
  baseUrl(deviceIp) {
    if (!this.server) {
      return "";
    }
    const own = ownAddressFor(deviceIp);
    const ip = [this.options.host?.trim(), this.options.serverIp?.trim(), own].find(import_tft_server.isUsableServerIp);
    if (!ip) {
      this.adapter.log.warn(
        `NSKnob ${deviceIp ?? ""}: no address of the ioBroker is known in its network - it shows no pictures. Set the address in the instance settings.`
      );
      return "";
    }
    return `http://${ip}:${this.port}/${this.key}/`;
  }
  async onRequest(req, res) {
    try {
      const [, key = "", name = "", ...rest] = (req.url ?? "").split("?", 1)[0].split("/");
      const given = Buffer.from(key);
      const expected = Buffer.from(this.key);
      const allowed = (req.method === "GET" || req.method === "HEAD") && rest.length === 0 && given.length === expected.length && (0, import_node_crypto.timingSafeEqual)(given, expected);
      const image = allowed ? await this.getFile(name) : void 0;
      if (image) {
        sendKnobImage(req, res, image);
        return;
      }
    } catch (e) {
      this.adapter.log.debug(`NSKnob: picture request failed: ${String(e)}`);
    }
    if (!res.headersSent) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    }
    res.end();
  }
  /** Stops the server */
  async stop() {
    this.covers.stop();
    this.fetcher.stop();
    this.decoder.stop();
    for (const image of [...this.userImages]) {
      await this.closeUserImage(image);
    }
    const server = this.server;
    this.server = void 0;
    if (server) {
      await new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KNOB_IMAGE_FOLDER,
  KnobImageServer,
  isKnobImageFile,
  ownAddressFor,
  sendKnobImage
});
//# sourceMappingURL=knob-image-server.js.map
