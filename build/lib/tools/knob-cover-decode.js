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
var knob_cover_decode_exports = {};
__export(knob_cover_decode_exports, {
  COVER_MAX_PIXELS: () => COVER_MAX_PIXELS,
  COVER_MAX_SIDE: () => COVER_MAX_SIDE,
  coverInfo: () => coverInfo,
  decodeCover: () => decodeCover,
  isCoverSizeAllowed: () => isCoverSizeAllowed,
  squareCoverPixels: () => squareCoverPixels
});
module.exports = __toCommonJS(knob_cover_decode_exports);
var jpeg = __toESM(require("jpeg-js"));
var import_pngjs = require("pngjs");
var import_knob = require("../types/knob");
const COVER_MAX_SIDE = 4096;
const COVER_MAX_PIXELS = 8e6;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
function isSizeMarker(marker) {
  return marker >= 192 && marker <= 207 && marker !== 196 && marker !== 200 && marker !== 204;
}
function coverInfo(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length >= 24 && PNG_SIGNATURE.every((byte, i) => data[i] === byte)) {
    if (view.getUint32(12) !== 1229472850) {
      return void 0;
    }
    return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (data.length >= 4 && data[0] === 255 && data[1] === 216) {
    let at = 2;
    while (at + 9 <= data.length) {
      if (data[at] !== 255) {
        return void 0;
      }
      const marker = data[at + 1];
      if (marker === 255) {
        at++;
        continue;
      }
      if (marker === 216 || marker === 1 || marker >= 208 && marker <= 215) {
        at += 2;
        continue;
      }
      const length = view.getUint16(at + 2);
      if (length < 2) {
        return void 0;
      }
      if (isSizeMarker(marker)) {
        return { format: "jpeg", height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
      }
      if (marker === 218 || marker === 217) {
        return void 0;
      }
      at += 2 + length;
    }
  }
  return void 0;
}
function isCoverSizeAllowed(info) {
  return info.width > 0 && info.height > 0 && info.width <= COVER_MAX_SIDE && info.height <= COVER_MAX_SIDE && info.width * info.height <= COVER_MAX_PIXELS;
}
function spans(from, length, size) {
  const scale = length / size;
  const result = [];
  for (let i = 0; i < size; i++) {
    const start = from + i * scale;
    const end = from + (i + 1) * scale;
    const first = Math.floor(start);
    const last = Math.min(from + length - 1, Math.ceil(end) - 1);
    const weights = [];
    for (let s = first; s <= last; s++) {
      weights.push(Math.max(0, Math.min(end, s + 1) - Math.max(start, s)));
    }
    result.push({ first, weights: weights.some((w) => w > 0) ? weights : [1] });
  }
  return result;
}
function squareCoverPixels(rgba, width, height, size = import_knob.KNOB_IMAGE_COVER.width) {
  if (width < 1 || height < 1 || rgba.length < width * height * 4) {
    throw new Error("no picture");
  }
  const side = Math.min(width, height);
  const columns = spans(Math.floor((width - side) / 2), side, size);
  const rows = spans(Math.floor((height - side) / 2), side, size);
  const out = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const row = rows[y];
    for (let x = 0; x < size; x++) {
      const column = columns[x];
      let r = 0;
      let g = 0;
      let b = 0;
      let sum = 0;
      for (let j = 0; j < row.weights.length; j++) {
        const line = (row.first + j) * width;
        for (let i = 0; i < column.weights.length; i++) {
          const at = (line + column.first + i) * 4;
          const weight = row.weights[j] * column.weights[i];
          const alpha = rgba[at + 3] / 255 * weight;
          r += rgba[at] * alpha;
          g += rgba[at + 1] * alpha;
          b += rgba[at + 2] * alpha;
          sum += weight;
        }
      }
      const o = (y * size + x) * 3;
      out[o] = Math.round(r / sum);
      out[o + 1] = Math.round(g / sum);
      out[o + 2] = Math.round(b / sum);
    }
  }
  return out;
}
function decodeCover(data) {
  const info = coverInfo(data);
  if (!info) {
    throw new Error("neither JPEG nor PNG");
  }
  if (!isCoverSizeAllowed(info)) {
    throw new Error(`picture too large: ${info.width} x ${info.height}`);
  }
  if (info.format === "png") {
    const picture2 = import_pngjs.PNG.sync.read(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    return squareCoverPixels(picture2.data, picture2.width, picture2.height);
  }
  const picture = jpeg.decode(data, {
    useTArray: true,
    formatAsRGBA: true,
    tolerantDecoding: true,
    maxResolutionInMP: COVER_MAX_PIXELS / 1e6,
    maxMemoryUsageInMB: 128
  });
  return squareCoverPixels(picture.data, picture.width, picture.height);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COVER_MAX_PIXELS,
  COVER_MAX_SIDE,
  coverInfo,
  decodeCover,
  isCoverSizeAllowed,
  squareCoverPixels
});
//# sourceMappingURL=knob-cover-decode.js.map
