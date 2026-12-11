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
var headline_font_exports = {};
__export(headline_font_exports, {
  FONT_SUFFIX_MARK: () => FONT_SUFFIX_MARK,
  HEADLINE_FONT_TEXT_MAX_BYTES: () => HEADLINE_FONT_TEXT_MAX_BYTES,
  cutToUtf8Bytes: () => cutToUtf8Bytes,
  withHeadlineFont: () => withHeadlineFont
});
module.exports = __toCommonJS(headline_font_exports);
const HEADLINE_FONT_TEXT_MAX_BYTES = 39;
const FONT_SUFFIX_MARK = "\xAC";
function cutToUtf8Bytes(text, maxBytes) {
  if (Buffer.byteLength(text, "utf8") <= maxBytes) {
    return text;
  }
  let bytes = 0;
  let out = "";
  for (const ch of text) {
    const b = Buffer.byteLength(ch, "utf8");
    if (bytes + b > maxBytes) {
      break;
    }
    bytes += b;
    out += ch;
  }
  return out;
}
function withHeadlineFont(text, font) {
  if (font === void 0 || text === "") {
    return text;
  }
  return `${cutToUtf8Bytes(text, HEADLINE_FONT_TEXT_MAX_BYTES)}${FONT_SUFFIX_MARK}${font}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  FONT_SUFFIX_MARK,
  HEADLINE_FONT_TEXT_MAX_BYTES,
  cutToUtf8Bytes,
  withHeadlineFont
});
//# sourceMappingURL=headline-font.js.map
