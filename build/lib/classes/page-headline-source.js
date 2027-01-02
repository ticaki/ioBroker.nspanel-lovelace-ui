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
var page_headline_source_exports = {};
__export(page_headline_source_exports, {
  findHeadlineSource: () => findHeadlineSource,
  hasStateHeadline: () => hasStateHeadline
});
module.exports = __toCommonJS(page_headline_source_exports);
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function isHeadlineSource(value) {
  return isRecord(value) && typeof value.getString === "function" && isRecord(value.options) && typeof value.options.type === "string";
}
function findHeadlineSource(items) {
  const first = Array.isArray(items) ? items[0] : items;
  if (!isRecord(first)) {
    return void 0;
  }
  const data = Array.isArray(first.data) ? first.data[0] : first.data;
  return isRecord(data) && isHeadlineSource(data.headline) ? data.headline : void 0;
}
function hasStateHeadline(items) {
  return (Array.isArray(items) ? items : [items]).some(
    (item) => isRecord(item) && (Array.isArray(item.data) ? item.data : [item.data]).some(
      (data) => isRecord(data) && isHeadlineSource(data.headline) && data.headline.options.type !== "const"
    )
  );
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  findHeadlineSource,
  hasStateHeadline
});
//# sourceMappingURL=page-headline-source.js.map
