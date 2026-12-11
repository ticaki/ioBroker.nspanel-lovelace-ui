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
var icon_text_exports = {};
__export(icon_text_exports, {
  ICON_EXPRESSION_START: () => ICON_EXPRESSION_START,
  replaceIconExpressions: () => replaceIconExpressions
});
module.exports = __toCommonJS(icon_text_exports);
const ICON_EXPRESSION_START = "${icon:";
const ICON_EXPRESSION = /\$\{icon:([^${}]*)\}/g;
function replaceIconExpressions(text, lookup, cursor) {
  if (!text.includes(ICON_EXPRESSION_START)) {
    return { text, cursor };
  }
  let out = "";
  let last = 0;
  let newCursor = cursor;
  for (const match of text.matchAll(ICON_EXPRESSION)) {
    const start = match.index;
    const glyph = lookup(match[1].trim().toLowerCase());
    if (glyph === void 0) {
      continue;
    }
    const end = start + match[0].length;
    out += text.slice(last, start) + glyph;
    last = end;
    if (cursor !== void 0 && newCursor !== void 0 && cursor > start) {
      newCursor = cursor >= end ? newCursor - (match[0].length - glyph.length) : out.length;
    }
  }
  if (last === 0) {
    return { text, cursor };
  }
  return { text: out + text.slice(last), cursor: newCursor };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ICON_EXPRESSION_START,
  replaceIconExpressions
});
//# sourceMappingURL=icon-text.js.map
