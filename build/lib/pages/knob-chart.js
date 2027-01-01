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
var knob_chart_exports = {};
__export(knob_chart_exports, {
  fitKnobBars: () => fitKnobBars,
  fitKnobPie: () => fitKnobPie,
  formatKnobPieValue: () => formatKnobPieValue,
  historyRows: () => historyRows,
  knobBarsFromHistory: () => knobBarsFromHistory,
  knobBarsOf: () => knobBarsOf,
  knobBarsPayload: () => knobBarsPayload,
  knobChartTicks: () => knobChartTicks,
  knobLineFromHistory: () => knobLineFromHistory,
  knobLinePayload: () => knobLinePayload,
  knobPie: () => knobPie
});
module.exports = __toCommonJS(knob_chart_exports);
var import_knob = require("../types/knob");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_chart_scale = require("./chart-scale");
var import_chart_thin = require("./chart-thin");
var import_pie_scale = require("./pie-scale");
const byteLength = (text) => Buffer.byteLength(text, "utf8");
const HOUR_MS = 36e5;
function historyRows(rows) {
  const result = [];
  for (const row of rows) {
    if (row && typeof row === "object" && "ts" in row && typeof row.ts === "number") {
      const val = "val" in row && row.val != null ? Number(row.val) : null;
      result.push({ ts: row.ts, val: val !== null && Number.isFinite(val) ? val : null });
    }
  }
  return result;
}
function knobChartTicks(ticks) {
  return ticks.map((tick) => String(tick).trim()).filter((tick) => /^-?\d+$/.test(tick)).join(":");
}
function knobBarsFromHistory(rows, now, options) {
  const { hours, maxLabels, factor, days } = options;
  const scaled = rows.filter((row) => row.val !== null).map((row) => ({ ts: row.ts, value: Math.round(row.val / factor * 10) }));
  const perHour = [];
  let at = 0;
  let last = 0;
  for (let i = 0; i < hours; i++) {
    const begin = now - (hours - i) * HOUR_MS;
    while (at < scaled.length && scaled[at].ts <= begin) {
      last = scaled[at].value;
      at++;
    }
    perHour.push(last);
  }
  const block = (0, import_knob.knobChartBarBlock)(hours);
  const bars = [];
  for (let end = hours; end > 0; end -= block) {
    const first = Math.max(0, end - block);
    const part = perHour.slice(first, end);
    const value = Math.round(part.reduce((a, b) => a + b, 0) / part.length);
    const begin = new Date(now - (hours - first) * HOUR_MS);
    const hour = begin.getHours();
    const clock = `${hour}:00`;
    let rim = "";
    let center = clock;
    if (hours <= 24) {
      rim = hour % maxLabels === 0 ? clock : "";
    } else {
      const day = days[(begin.getDay() + 6) % 7] ?? "";
      const date = `${begin.getDate()}.${begin.getMonth() + 1}.`;
      center = block < 24 ? `${day} ${clock}`.trim() : `${day} ${date}`.trim();
      rim = block < 24 ? hour < block ? day : "" : begin.getDay() === 1 ? date : "";
    }
    bars.unshift((0, import_knob.knobChartLabel)(value, rim, center));
  }
  const max = Math.max(0, ...scaled.map((row) => row.value));
  const fixInterval = max > 50 ? 10 : max > 20 ? 5 : 2;
  const interval = Math.max(Number((max / 5).toFixed()), fixInterval);
  const ticks = [];
  let tick = 0;
  while (tick < max + interval) {
    ticks.push(String(tick));
    tick += interval;
  }
  ticks.push(String(tick));
  return { bars, ticks, block };
}
function knobBarsOf(values) {
  const fields = values === "" || values === "~" ? [] : values.split("~");
  const bars = fields.map((field) => (0, import_knob.parseKnobChartLabel)(field.trim()));
  return { bars: bars.slice(-import_knob.KNOB_CHART_MAX_BARS), dropped: Math.max(0, bars.length - import_knob.KNOB_CHART_MAX_BARS) };
}
function fitKnobBars(head, bars, tail, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const build = (list2) => [...head, ...list2.map((bar) => (0, import_knob.knobChartLabel)(bar.value, bar.rim, bar.center)), ...tail].join("~");
  const cut = (list2, rim, center) => list2.map((bar) => ({
    value: bar.value,
    rim: (0, import_knob.cutKnobChartText)(bar.rim, rim).trimEnd(),
    center: (0, import_knob.cutKnobChartText)(bar.center, center).trimEnd()
  }));
  const steps = [
    (list2) => cut(list2, import_knob.KNOB_CHART_RIM_CHARS, import_knob.KNOB_CHART_CENTER_CHARS_SHORT),
    (list2) => cut(list2, import_knob.KNOB_CHART_RIM_CHARS_SHORT, import_knob.KNOB_CHART_CENTER_CHARS_SHORT),
    (list2) => list2.map((bar) => bar.rim === "" ? bar : { ...bar, center: bar.rim }),
    (list2) => thinRim(list2, 2),
    (list2) => thinRim(list2, 2),
    (list2) => list2.map((bar) => ({ ...bar, center: bar.rim })),
    (list2) => list2.map((bar) => ({ value: bar.value, rim: "", center: "" }))
  ];
  let list = cut(bars, import_knob.KNOB_CHART_RIM_CHARS, import_knob.KNOB_CHART_CENTER_CHARS);
  let payload = build(list);
  for (const step of steps) {
    if (byteLength(payload) <= maxBytes) {
      break;
    }
    list = step(list);
    payload = build(list);
  }
  return payload;
}
function thinRim(list, keep) {
  let count = 0;
  return list.map((bar) => {
    if (bar.rim === "") {
      return bar;
    }
    const stays = count++ % keep === 0;
    return stays ? bar : { value: bar.value, rim: "", center: bar.center === "" ? bar.rim : bar.center };
  });
}
function knobBarsPayload(head, values, ring, outward, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const { bars, dropped } = knobBarsOf(values);
  const tail = (0, import_knob.knobChartTail)(ring, outward ? import_knob.KNOB_CHART_BARS.outward : import_knob.KNOB_CHART_BARS.inward);
  return { payload: fitKnobBars(head, bars, tail, maxBytes), dropped };
}
const POINT_PATTERN = /^(-?\d+):(-?\d+)$/;
function knobLineFromHistory(rows, end, options) {
  const { hours, days } = options;
  const maxTicks = Math.max(1, Math.round(options.maxTicks));
  const maxLabels = Math.max(1, Math.round(options.maxLabels));
  const start = end - hours * HOUR_MS;
  const maxX = hours * 60;
  const points = [];
  for (const row of rows) {
    if (row.val === null) {
      continue;
    }
    const x = Math.round((row.ts - start) / 6e4);
    if (x >= 0 && x <= maxX) {
      points.push({ x, y: Math.round(row.val * 10) });
    }
  }
  const scale = (0, import_chart_scale.buildKnobLineScale)(points.map((p) => p.y));
  const marks = [];
  const long = hours > 24;
  const every = long ? Math.max(1, Math.ceil(hours / 24 / import_knob.KNOB_CHART_MAX_TICKS)) : 1;
  let midnights = 0;
  const first = new Date(start);
  first.setMinutes(0, 0, 0);
  for (let t = first.getTime(); t <= end; t += HOUR_MS) {
    if (t < start) {
      continue;
    }
    const date = new Date(t);
    const hour = date.getHours();
    const x = Math.round((t - start) / 6e4);
    if (!long) {
      if (hour % maxTicks === 0) {
        const clock = `${String(hour).padStart(2, "0")}:00`;
        marks.push(hour % maxLabels === 0 ? (0, import_knob.knobChartLabel)(x, clock) : String(x));
      }
    } else if (hour === 0) {
      if (midnights++ % every === 0) {
        marks.push((0, import_knob.knobChartLabel)(x, days[(date.getDay() + 6) % 7] ?? ""));
      }
    } else if (hours <= 96 && hour % 6 === 0) {
      marks.push(String(x));
    }
  }
  return {
    ticks: scale.ticks.map(String),
    values: [marks.join(import_knob.KNOB_CHART_TICK_SEPARATOR), ...points.map((p) => `${p.x}:${p.y}`)].join("~"),
    time: (0, import_knob.knobWeekMinute)(new Date(start))
  };
}
function knobLinePayload(head, values, ring, time, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const [marks = "", ...rest] = values === "~" ? [] : values.split("~");
  const fields = rest.map((field) => field.trim()).filter((field) => field !== "");
  const tail = (0, import_knob.knobChartTail)(ring, time ?? "");
  const build = (list) => [...head, marks, ...list, ...tail].join("~");
  const payload = build(fields);
  if (byteLength(payload) <= maxBytes) {
    return { payload, points: fields.length, sent: fields.length };
  }
  const points = [];
  for (const field of fields) {
    const match = POINT_PATTERN.exec(field);
    if (!match) {
      return { payload, points: fields.length, sent: fields.length };
    }
    points.push({ x: Number(match[1]), y: Number(match[2]) });
  }
  const thinned = (0, import_chart_thin.thinLinePoints)(points, maxBytes - byteLength(build([])));
  return {
    payload: build(thinned.map((p) => `${p.x}:${p.y}`)),
    points: points.length,
    sent: thinned.length
  };
}
const VALUE_TEXT_PATTERN = /^\s*-?\d+(?:([.,])(\d+))?\s*(.*)$/;
function formatKnobPieValue(value, decimals, unit, comma = true) {
  const text = (0, import_pie_scale.formatPieValueText)(value, decimals, unit);
  const point = text.indexOf(".");
  const blank = text.indexOf(" ");
  return comma && point >= 0 && (blank < 0 || point < blank) ? `${text.slice(0, point)},${text.slice(point + 1)}` : text;
}
function pieCommon(slices, decimals) {
  if (slices.length === 0) {
    return void 0;
  }
  if (decimals !== void 0) {
    const unit2 = (0, import_pie_scale.sanitizePieText)(slices[0].unit);
    return slices.every((s) => (0, import_pie_scale.sanitizePieText)(s.unit) === unit2) ? { unit: unit2, decimals, comma: true } : void 0;
  }
  let unit;
  let most = 0;
  let point = false;
  for (const slice of slices) {
    const match = VALUE_TEXT_PATTERN.exec(slice.text);
    if (!match || unit !== void 0 && match[3].trim() !== unit) {
      return void 0;
    }
    unit = match[3].trim();
    most = Math.max(most, match[2]?.length ?? 0);
    point ||= match[1] === ".";
  }
  return { unit: unit ?? "", decimals: most, comma: !point };
}
function knobPie(slices, options) {
  const { legendMode, otherName, decimals } = options;
  const common = pieCommon(slices, decimals);
  const positive = (value) => Number.isFinite(value) && value > 0 ? value : 0;
  const format = (value) => common ? formatKnobPieValue(value, common.decimals, common.unit, common.comma) : "";
  let list = slices.map((slice) => ({
    ...slice,
    text: decimals === void 0 ? slice.text : formatKnobPieValue(slice.value, decimals, slice.unit)
  }));
  if (list.length > import_adminShareConfig.PCHART_MAX_SLICES) {
    const rest = list.slice(import_adminShareConfig.PCHART_MAX_SLICES - 1);
    const sum = rest.reduce((a, s) => a + positive(s.value), 0);
    list = list.slice(0, import_adminShareConfig.PCHART_MAX_SLICES - 1);
    list.push({ name: otherName, value: sum, text: format(sum), color: rest[0].color });
  }
  const values = (0, import_pie_scale.scalePieValues)(list.map((s) => s.value));
  const total = slices.reduce((a, s) => a + positive(s.value), 0);
  return {
    sum: common && (legendMode === 1 || legendMode === 3) ? (0, import_knob.cutKnobChartText)(format(total), import_knob.KNOB_PIE_TEXT_CHARS) : "",
    slices: list.map((s, i) => ({
      name: (0, import_knob.cutKnobListText)((0, import_pie_scale.sanitizePieText)(s.name), import_knob.KNOB_PIE_NAME_CHARS),
      value: values[i],
      text: (0, import_knob.cutKnobChartText)((0, import_pie_scale.sanitizePieText)(s.text), import_knob.KNOB_PIE_TEXT_CHARS).trimEnd(),
      color: s.color
    }))
  };
}
function fitKnobPie(head, pie, maxBytes = import_knob.KNOB_MAX_PAYLOAD_BYTES) {
  const build = (slices2) => [...head, pie.sum, ...slices2.map((s) => `${s.name}~${s.value}~${s.text}~${s.color}`)].join("~");
  let slices = pie.slices;
  let payload = build(slices);
  if (byteLength(payload) > maxBytes) {
    slices = slices.map((s) => ({ ...s, name: (0, import_knob.cutKnobListText)(s.name, import_knob.KNOB_PIE_NAME_CHARS_SHORT) }));
    payload = build(slices);
  }
  if (byteLength(payload) > maxBytes) {
    slices = slices.map((s) => ({ ...s, text: (0, import_knob.cutKnobChartText)(s.text, import_knob.KNOB_PIE_TEXT_CHARS_SHORT).trimEnd() }));
    payload = build(slices);
  }
  return payload;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  fitKnobBars,
  fitKnobPie,
  formatKnobPieValue,
  historyRows,
  knobBarsFromHistory,
  knobBarsOf,
  knobBarsPayload,
  knobChartTicks,
  knobLineFromHistory,
  knobLinePayload,
  knobPie
});
//# sourceMappingURL=knob-chart.js.map
