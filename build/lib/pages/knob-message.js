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
var knob_message_exports = {};
__export(knob_message_exports, {
  fitKnobItems: () => fitKnobItems,
  fitKnobMedia: () => fitKnobMedia,
  fitKnobText: () => fitKnobText,
  hasKnobSecondFunction: () => hasKnobSecondFunction,
  knobCfgPayload: () => knobCfgPayload,
  knobSelectText: () => knobSelectText,
  splitKnobList: () => splitKnobList,
  splitKnobSelection: () => splitKnobSelection
});
module.exports = __toCommonJS(knob_message_exports);
var import_knob = require("../types/knob");
const DOTS = "...";
const MIN_CHARS = DOTS.length + 1;
const NAME = 4;
const VALUE = 5;
const COLOR = 3;
const byteLength = (text) => Buffer.byteLength(text, "utf8");
function cutChars(text, maxChars) {
  const chars = Array.from(text);
  return chars.length <= maxChars ? text : `${chars.slice(0, maxChars - DOTS.length).join("").trimEnd()}${DOTS}`;
}
function isTextValue(value) {
  return value !== "1" && value !== "0" && !value.includes("|");
}
function fitKnobItems(head, items, tail = [], options = {}) {
  const { behind = [], end = [], maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES } = options;
  const empty = "~".repeat(import_knob.KNOB_ITEM_FIELDS - 1);
  let fields = [...items, ...behind].map((item) => (item || empty).split("~"));
  const build = () => {
    const places = fields.map((f) => f.join("~"));
    return [head, ...places.slice(0, items.length), ...tail, ...places.slice(items.length), ...end].join("~");
  };
  const fits = () => byteLength(build()) <= maxBytes;
  for (const [index, allowed] of [
    [NAME, () => true],
    [VALUE, isTextValue]
  ]) {
    if (fits()) {
      return build();
    }
    const original = fields;
    const shortenable = (f) => f.length === import_knob.KNOB_ITEM_FIELDS && allowed(f[index]);
    const longest = Math.max(0, ...original.filter(shortenable).map((f) => Array.from(f[index]).length));
    for (let max = longest - 1; max >= MIN_CHARS && !fits(); max--) {
      fields = original.map((f) => shortenable(f) ? f.with(index, cutChars(f[index], max)) : f);
    }
  }
  if (!fits()) {
    fields = fields.map(
      (f) => f.length === import_knob.KNOB_ITEM_FIELDS ? f.with(COLOR, f[COLOR].split(import_knob.KNOB_COLOR_SEPARATOR)[0]) : f
    );
  }
  return build();
}
function fitKnobText(build, text, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const message = build(text);
  if (byteLength(message) <= maxBytes) {
    return message;
  }
  const room = maxBytes - byteLength(build("")) - DOTS.length;
  let cut = "";
  let bytes = 0;
  for (const char of text) {
    bytes += byteLength(char);
    if (bytes > room) {
      break;
    }
    cut += char;
  }
  return build(`${cut.trimEnd()}${DOTS}`);
}
const SECOND_FUNCTION_TYPES = /* @__PURE__ */ new Set(["light", "light2", "fan", "number"]);
function hasKnobSecondFunction(payload, traits) {
  const type = payload.split("~", 1)[0];
  if (!type || !traits || type === "input_sel") {
    return false;
  }
  return traits.longPress || SECOND_FUNCTION_TYPES.has(type) && traits.role !== "volume.mute";
}
function knobCfgPayload(config, imageBase, texts, acceleration, alarmInput) {
  return [
    import_knob.KNOB_CFG,
    import_knob.KNOB_CFG_MODE[config.mode],
    String(config.focusTimeout),
    imageBase,
    import_knob.KNOB_TEXTS.map((key) => texts[key]).join(import_knob.KNOB_TEXT_SEPARATOR),
    config.manualScreensaver ? "1" : "0",
    String((0, import_knob.clampKnobAcceleration)(acceleration)),
    import_knob.KNOB_CFG_SAVER_KIND[config.screensaver] ?? import_knob.KNOB_CFG_SAVER_KIND.ring,
    String(import_knob.KNOB_CFG_ALARM_INPUT[alarmInput] ?? import_knob.KNOB_CFG_ALARM_INPUT[import_knob.KNOB_ALARM_INPUT_DEFAULT])
  ].join("~");
}
function fitKnobMedia(message, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const items = Array.from({ length: import_knob.KNOB_MEDIA_ITEMS }, (_unused, k) => message.items[k] ?? "");
  const build = (title2, artist2) => fitKnobItems(
    [
      "entityUpd",
      message.headline,
      message.navigation,
      import_knob.KNOB_MEDIA_ID,
      title2,
      message.titleColor,
      artist2,
      message.artistColor,
      message.volume,
      message.playIcon,
      message.power,
      message.shuffle,
      // the logo: six fields the knob ignores
      "~".repeat(import_knob.KNOB_ITEM_FIELDS - 1)
    ].join("~"),
    items,
    message.extension,
    { maxBytes }
  );
  let title = (0, import_knob.cutKnobMediaText)(message.title, import_knob.KNOB_MEDIA_TITLE_MAX_CHARS);
  let artist = (0, import_knob.cutKnobMediaText)(message.artist, import_knob.KNOB_MEDIA_ARTIST_MAX_CHARS);
  let result = build(title, artist);
  for (const [text, min, set] of [
    [artist, import_knob.KNOB_MEDIA_ARTIST_MIN_CHARS, (value) => artist = value],
    [title, 0, (value) => title = value]
  ]) {
    const chars = Array.from(text);
    let over = byteLength(result) - maxBytes;
    if (over <= 0) {
      break;
    }
    while (over > 0 && chars.length > min) {
      over -= byteLength(chars.pop() ?? "");
    }
    set(chars.join("").trimEnd());
    result = build(title, artist);
  }
  return result;
}
function isLayoutOf(layout, total, maxPerPart) {
  return !!layout && layout.length > 0 && layout.every((count) => Number.isInteger(count) && count >= (total === 0 ? 0 : 1) && count <= maxPerPart) && layout.reduce((sum, count) => sum + count, 0) === total && (total > 0 || layout.length === 1);
}
function fillParts(total, maxPerPart, fits) {
  const layout = [];
  for (let first = 0; first < total; ) {
    let count = 1;
    while (first + count < total && count < maxPerPart && fits(first, count + 1)) {
      count++;
    }
    layout.push(count);
    first += count;
  }
  return layout.length ? layout : [0];
}
function splitKnobList(head, items, secondFunctions, kind, options = {}) {
  const { maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES } = options;
  const entries = [];
  items.forEach((item, i) => {
    if (item === "" || item.split("~", 1)[0] === "" || entries.length >= import_knob.KNOB_LIST_MAX_ENTRIES) {
      return;
    }
    const fields2 = item.split("~");
    if (fields2.length === import_knob.KNOB_ITEM_FIELDS) {
      fields2[NAME] = (0, import_knob.cutKnobListText)(fields2[NAME], import_knob.KNOB_LIST_NAME_CHARS);
      if (isTextValue(fields2[VALUE])) {
        fields2[VALUE] = (0, import_knob.cutKnobListText)(fields2[VALUE], import_knob.KNOB_LIST_VALUE_CHARS);
      }
    }
    entries.push({ payload: fields2.join("~"), second: secondFunctions[i] === true });
  });
  const total = entries.length;
  const empty = "~".repeat(import_knob.KNOB_ITEM_FIELDS - 1);
  const fields = (first2, count) => {
    const part = entries.slice(first2, first2 + count);
    return {
      places: Array.from({ length: import_knob.KNOB_MAX_ITEMS }, (_unused, k) => part[k]?.payload ?? ""),
      tail: [
        String((0, import_knob.knobSecondFunctionMask)(part.map((entry) => entry.second))),
        (0, import_knob.knobListPosition)(first2, total),
        import_knob.KNOB_LIST_KIND[kind]
      ]
    };
  };
  const build = (first2, count) => {
    const { places, tail } = fields(first2, count);
    return fitKnobItems(head, places, tail, { maxBytes });
  };
  const fits = (first2, count) => {
    const { places, tail } = fields(first2, count);
    return byteLength([head, ...places.map((place) => place || empty), ...tail].join("~")) <= maxBytes;
  };
  let layout;
  if (isLayoutOf(options.layout, total, import_knob.KNOB_MAX_ITEMS)) {
    let first2 = 0;
    const kept = options.layout.every((count) => {
      const ok = fits(first2, count);
      first2 += count;
      return ok;
    });
    layout = kept ? [...options.layout] : void 0;
  }
  layout ??= fillParts(total, import_knob.KNOB_MAX_ITEMS, fits);
  const parts = [];
  let first = 0;
  for (const count of layout) {
    parts.push({ first, payload: build(first, count) });
    first += count;
  }
  return { parts, layout, total };
}
function knobSelectText(text) {
  const plain = (text ?? "").replaceAll(import_knob.KNOB_SELECT_SEPARATOR, " ").replaceAll("~", "-").replaceAll("_", " ").replace(/\s+/g, " ").trim();
  return (0, import_knob.cutKnobListText)(plain, import_knob.KNOB_SELECT_ENTRY_CHARS);
}
function splitKnobSelection(head, texts, active, options = {}) {
  const { maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES } = options;
  const entries = texts.slice(0, import_knob.KNOB_LIST_MAX_ENTRIES).map(knobSelectText);
  const total = entries.length;
  const activeIndex = active !== void 0 && Number.isInteger(active) && active >= 0 && active < total ? active : void 0;
  const build = (first2, count) => [
    "entityUpdateDetail2",
    head.id,
    "",
    head.color,
    knobSelectText(head.headline),
    head.current !== void 0 ? knobSelectText(head.current) : activeIndex === void 0 ? "" : entries[activeIndex],
    entries.slice(first2, first2 + count).join(import_knob.KNOB_SELECT_SEPARATOR),
    activeIndex === void 0 ? "" : String(activeIndex),
    (0, import_knob.knobListPosition)(first2, total)
  ].join("~");
  const fits = (first2, count) => byteLength(build(first2, count)) <= maxBytes;
  let layout;
  if (isLayoutOf(options.layout, total, import_knob.KNOB_LIST_MAX_ENTRIES)) {
    let first2 = 0;
    const kept = options.layout.every((count) => {
      const ok = fits(first2, count);
      first2 += count;
      return ok;
    });
    layout = kept ? [...options.layout] : void 0;
  }
  layout ??= fillParts(total, import_knob.KNOB_LIST_MAX_ENTRIES, fits);
  const parts = [];
  let first = 0;
  for (const count of layout) {
    parts.push({ first, payload: build(first, count) });
    first += count;
  }
  const lead = parts.findIndex(
    (part, i) => activeIndex !== void 0 && activeIndex >= part.first && activeIndex < part.first + layout[i]
  );
  if (lead > 0) {
    parts.unshift(...parts.splice(lead, 1));
  }
  return { parts, layout, total };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  fitKnobItems,
  fitKnobMedia,
  fitKnobText,
  hasKnobSecondFunction,
  knobCfgPayload,
  knobSelectText,
  splitKnobList,
  splitKnobSelection
});
//# sourceMappingURL=knob-message.js.map
