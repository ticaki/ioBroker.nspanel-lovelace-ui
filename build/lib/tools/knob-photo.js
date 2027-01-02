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
var knob_photo_exports = {};
__export(knob_photo_exports, {
  knobPhotoFile: () => knobPhotoFile
});
module.exports = __toCommonJS(knob_photo_exports);
var jpeg = __toESM(require("jpeg-js"));
var import_node_zlib = require("node:zlib");
var import_knob = require("../types/knob");
function knobPhotoFile(file, size) {
  const format = import_knob.KNOB_IMAGE_FORMATS[size];
  const picture = jpeg.decode(file, { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 16 });
  const pixels = Buffer.from(picture.data.buffer, picture.data.byteOffset, picture.data.byteLength);
  if (picture.width !== format.width || picture.height !== format.height || pixels.length !== format.fileBytes - format.headerBytes) {
    throw new Error(`not a picture of ${format.width} x ${format.height}`);
  }
  const header = Buffer.alloc(format.headerBytes);
  header.write(format.magic, import_knob.KNOB_IMAGE_HEADER.magic, "latin1");
  header.writeUInt8(format.version, import_knob.KNOB_IMAGE_HEADER.version);
  header.writeUInt8(format.format, import_knob.KNOB_IMAGE_HEADER.format);
  header.writeUInt16LE(format.width, import_knob.KNOB_IMAGE_HEADER.width);
  header.writeUInt16LE(format.height, import_knob.KNOB_IMAGE_HEADER.height);
  header.writeUInt32LE((0, import_node_zlib.crc32)(pixels), import_knob.KNOB_IMAGE_HEADER.crc32);
  return Buffer.concat([header, pixels]);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  knobPhotoFile
});
//# sourceMappingURL=knob-photo.js.map
