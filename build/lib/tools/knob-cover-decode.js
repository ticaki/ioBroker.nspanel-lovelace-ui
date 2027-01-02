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
  COVER_LIMITS: () => COVER_LIMITS,
  COVER_MAX_PIXELS: () => COVER_MAX_PIXELS,
  COVER_MAX_SIDE: () => COVER_MAX_SIDE,
  USER_PICTURE_LIMITS: () => USER_PICTURE_LIMITS,
  coverInfo: () => coverInfo,
  decodeCover: () => decodeCover,
  decodePicture: () => decodePicture,
  filledPixels: () => filledPixels,
  isCoverSizeAllowed: () => isCoverSizeAllowed,
  jpegOrientation: () => jpegOrientation,
  squareCoverPixels: () => squareCoverPixels,
  uprightPixels: () => uprightPixels
});
module.exports = __toCommonJS(knob_cover_decode_exports);
var jpeg = __toESM(require("jpeg-js"));
var import_pngjs = require("pngjs");
var import_knob = require("../types/knob");
const COVER_MAX_SIDE = 4096;
const COVER_MAX_PIXELS = 8e6;
const COVER_LIMITS = {
  maxSide: COVER_MAX_SIDE,
  maxPixels: COVER_MAX_PIXELS,
  maxMemoryMb: 128
};
const USER_PICTURE_LIMITS = {
  maxSide: 4096,
  maxPixels: 125e5,
  maxMemoryMb: 256
};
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
function isCoverSizeAllowed(info, limits = COVER_LIMITS) {
  return info.width > 0 && info.height > 0 && info.width <= limits.maxSide && info.height <= limits.maxSide && info.width * info.height <= limits.maxPixels;
}
function jpegOrientation(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let at = 2; at + 4 <= data.length && data[at] === 255; at += 2 + view.getUint16(at + 2)) {
    const marker = data[at + 1];
    if (marker === 218 || marker === 217) {
      return 1;
    }
    const end = Math.min(data.length, at + 2 + view.getUint16(at + 2));
    if (marker !== 225 || at + 18 > end || view.getUint32(at + 4) !== 1165519206) {
      continue;
    }
    const tiff = at + 10;
    const little = view.getUint16(tiff) === 18761;
    const entries = tiff + view.getUint32(tiff + 4, little);
    if (entries + 2 > end) {
      return 1;
    }
    const count = view.getUint16(entries, little);
    for (let i = 0; i < count && entries + 14 + i * 12 <= end; i++) {
      const entry = entries + 2 + i * 12;
      if (view.getUint16(entry, little) === 274) {
        const value = view.getUint16(entry + 8, little);
        return value >= 1 && value <= 8 ? value : 1;
      }
    }
    return 1;
  }
  return 1;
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
function filledPixels(rgba, width, height, target) {
  if (width < 1 || height < 1 || rgba.length < width * height * 4) {
    throw new Error("no picture");
  }
  const scale = Math.min(width / target.width, height / target.height);
  const cutWidth = Math.min(width, Math.max(1, Math.round(target.width * scale)));
  const cutHeight = Math.min(height, Math.max(1, Math.round(target.height * scale)));
  const columns = spans(Math.floor((width - cutWidth) / 2), cutWidth, target.width);
  const rows = spans(Math.floor((height - cutHeight) / 2), cutHeight, target.height);
  const out = new Uint8Array(target.width * target.height * 3);
  for (let y = 0; y < target.height; y++) {
    const row = rows[y];
    for (let x = 0; x < target.width; x++) {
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
      const o = (y * target.width + x) * 3;
      out[o] = Math.round(r / sum);
      out[o + 1] = Math.round(g / sum);
      out[o + 2] = Math.round(b / sum);
    }
  }
  return out;
}
function squareCoverPixels(rgba, width, height, size = import_knob.KNOB_IMAGE_COVER.width) {
  return filledPixels(rgba, width, height, { width: size, height: size });
}
function uprightPixels(rgb, target, orientation) {
  if (orientation < 2 || orientation > 8) {
    return rgb;
  }
  const { width, height } = target;
  const swapped = orientation >= 5;
  const storedWidth = swapped ? height : width;
  const out = new Uint8Array(rgb.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const right = width - 1 - x;
      const below = height - 1 - y;
      const column = [0, x, right, right, x, y, y, below, below][orientation];
      const row = [0, y, y, below, below, x, right, right, x][orientation];
      const from = (row * storedWidth + column) * 3;
      out.set(rgb.subarray(from, from + 3), (y * width + x) * 3);
    }
  }
  return out;
}
function decodePicture(data, target, limits = COVER_LIMITS) {
  const info = coverInfo(data);
  if (!info) {
    throw new Error("neither JPEG nor PNG");
  }
  if (!isCoverSizeAllowed(info, limits)) {
    throw new Error(`picture too large: ${info.width} x ${info.height}`);
  }
  if (info.format === "png") {
    const picture2 = import_pngjs.PNG.sync.read(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    return filledPixels(picture2.data, picture2.width, picture2.height, target);
  }
  const picture = jpeg.decode(data, {
    useTArray: true,
    formatAsRGBA: true,
    tolerantDecoding: true,
    maxResolutionInMP: limits.maxPixels / 1e6,
    maxMemoryUsageInMB: limits.maxMemoryMb
  });
  const orientation = jpegOrientation(data);
  const stored = orientation >= 5 ? { width: target.height, height: target.width } : target;
  return uprightPixels(filledPixels(picture.data, picture.width, picture.height, stored), target, orientation);
}
function decodeCover(data) {
  return decodePicture(data, import_knob.KNOB_IMAGE_COVER);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COVER_LIMITS,
  COVER_MAX_PIXELS,
  COVER_MAX_SIDE,
  USER_PICTURE_LIMITS,
  coverInfo,
  decodeCover,
  decodePicture,
  filledPixels,
  isCoverSizeAllowed,
  jpegOrientation,
  squareCoverPixels,
  uprightPixels
});
//# sourceMappingURL=knob-cover-decode.js.map
