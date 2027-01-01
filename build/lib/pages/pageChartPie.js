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
var pageChartPie_exports = {};
__export(pageChartPie_exports, {
  PCHART_OTHER_KEY: () => PCHART_OTHER_KEY,
  PageChartPie: () => PageChartPie,
  buildPChartPageConfig: () => buildPChartPageConfig,
  isPChartDetailsExternal: () => isPChartDetailsExternal
});
module.exports = __toCommonJS(pageChartPie_exports);
var import_tools = require("../const/tools");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_knob_chart = require("./knob-chart");
var import_pageChart = require("./pageChart");
var import_pie_scale = require("./pie-scale");
const PCHART_OTHER_KEY = "pchart_other";
const PIE_DB_REFRESH_INTERVAL = 5 * 6e4;
function buildPChartPageConfig(entry, stateHeadline) {
  const d = import_adminShareConfig.pchartDefaults;
  const scriptSource = entry.selInstanceDataSource === import_adminShareConfig.PCHART_SOURCE_SCRIPT;
  const rangeKey = (0, import_adminShareConfig.isPChartRangeKey)(entry.rangeKey) ? entry.rangeKey : "current";
  let dbData;
  if (!scriptSource && rangeKey !== "current") {
    dbData = { instance: entry.selInstance || "", rangeKey };
    if (rangeKey === "custom") {
      dbData.hours = entry.rangeHours && entry.rangeHours > 0 ? entry.rangeHours : import_adminShareConfig.PCHART_CUSTOM_HOURS_DEFAULT;
    }
  }
  let slices;
  if (!scriptSource) {
    slices = [];
    (entry.slots ?? []).forEach((slot, index) => {
      if (!slot || !slot.state || slices.length >= import_adminShareConfig.PCHART_MAX_SLICES) {
        return;
      }
      slices.push({
        name: slot.name ? { type: "const", constVal: slot.name } : void 0,
        value: dbData ? { type: "state", dp: slot.state } : { type: "triggered", dp: slot.state },
        unit: slot.unit ? { type: "const", constVal: slot.unit } : void 0,
        color: { type: "const", constVal: slot.color || d.slotColors[index % d.slotColors.length] }
      });
    });
  }
  return {
    card: "cardPChart",
    data: {
      headline: stateHeadline ?? { type: "const", constVal: entry.headline || "Page PChart" },
      legendMode: { type: "const", constVal: (0, import_pie_scale.pieLegendMode)(entry.legendMode ?? d.legendMode) },
      decimals: { type: "const", constVal: entry.decimals ?? d.decimals },
      value: scriptSource ? { type: "triggered", dp: entry.setStateForValues || "" } : void 0,
      slices,
      dbData: dbData ? { type: "const", constVal: JSON.stringify(dbData) } : void 0
    }
  };
}
class PageChartPie extends import_pageChart.PageChart {
  pieItems;
  /** set when the slot values are averaged over a range */
  pieDetails;
  /** true = the page reads the finished text of the script data point */
  scriptSource = false;
  /** name and unit of the slot states (`common.name` / `common.unit`), read once per state */
  sliceMeta = /* @__PURE__ */ new Map();
  /** states (or the instance) a warning was logged for - logged once until a value arrives again */
  warned = /* @__PURE__ */ new Set();
  /**
   * The entityUpd sent last. The panel redraws the whole pie on every entityUpd and is blind for touch
   * meanwhile, so an unchanged payload is not sent again. Reset when the page becomes visible (the
   * panel then shows another page or the screensaver) and on delete.
   */
  lastPayload;
  /** panel model `knob`: sum and slices of the message that is being built */
  knobSlices;
  constructor(config, options) {
    super(config, options);
  }
  headlineItems() {
    return this.pieItems;
  }
  async init() {
    const config = structuredClone(this.config);
    this.scriptSource = !!(config && config.card === "cardPChart" && config.data.value);
    const tempItem = await this.basePanel.statesControler.createDataItems(config, this);
    if (tempItem) {
      tempItem.card = "cardPChart";
      this.log.debug(`init Card: ${this.card}`);
    }
    this.pieItems = tempItem;
    const dbData = this.pieItems?.data?.dbData;
    if (dbData) {
      const details = await dbData.getObject();
      if (isPChartDetailsExternal(details)) {
        this.pieDetails = details;
        this.refreshInterval = PIE_DB_REFRESH_INTERVAL;
      }
    }
    await super.init();
  }
  shouldSend(payload) {
    if (payload === this.lastPayload) {
      return false;
    }
    this.lastPayload = payload;
    return true;
  }
  async onVisibilityChange(val) {
    if (val) {
      this.lastPayload = void 0;
    }
    await super.onVisibilityChange(val);
  }
  async delete() {
    this.lastPayload = void 0;
    await super.delete();
  }
  async getUpdateMessage() {
    this.knobSlices = void 0;
    const message = {
      navigation: this.getNavigation(),
      headline: this.name,
      // field 14 is not read by the panel for this card
      color: "",
      text: String((0, import_pie_scale.pieLegendMode)(import_adminShareConfig.pchartDefaults.legendMode)),
      ticks: [],
      value: ""
    };
    const data = this.pieItems?.data;
    if (!data) {
      return message;
    }
    message.headline = (data.headline && await data.headline.getTranslatedString()) ?? this.name;
    const legendMode = (0, import_pie_scale.pieLegendMode)((data.legendMode && await data.legendMode.getNumber()) ?? null);
    message.text = String(legendMode);
    const otherName = this.library.getTranslation(PCHART_OTHER_KEY);
    if (this.isKnob) {
      const decimals = this.scriptSource ? void 0 : (data.decimals && await data.decimals.getNumber()) ?? import_adminShareConfig.pchartDefaults.decimals;
      const pie = (0, import_knob_chart.knobPie)(await this.getPieSlices(), { legendMode, otherName, decimals });
      message.ticks = [pie.sum];
      message.value = (0, import_pie_scale.pieSlicesToPayload)(pie.slices);
      this.knobSlices = pie;
      return message;
    }
    message.value = (0, import_pie_scale.pieSlicesToPayload)((0, import_pie_scale.finishPieSlices)(await this.getPieSlices(), legendMode, otherName));
    return message;
  }
  /**
   * The entityUpd of a knob: the sum in field 16, behind it the slices; names and value texts are shortened when the
   * message would not fit.
   *
   * @param head command, headline, navigation, the empty field 14 and the legend mode
   */
  getKnobMessage(head) {
    return (0, import_knob_chart.fitKnobPie)(head, this.knobSlices ?? { sum: "", slices: [] });
  }
  /**
   * The slices in legend order with their unscaled numbers, not yet limited to what the panel reads
   * (finishPieSlices sums the rest up). Script source: the parsed text of the data point. Slot source:
   * one slice per configured state, current value or average over the range - the slots are read in
   * parallel (the history keeps a timeout per state); a slot without a value shows 0.
   */
  async getPieSlices() {
    const data = this.pieItems?.data;
    if (!data) {
      return [];
    }
    if (this.scriptSource) {
      const text = data.value ? await data.value.getString() : null;
      return (0, import_pie_scale.parsePieScriptString)(text);
    }
    const decimals = (data.decimals && await data.decimals.getNumber()) ?? import_adminShareConfig.pchartDefaults.decimals;
    const dbAlive = this.pieDetails ? await this.isDbAlive(this.pieDetails.instance) : false;
    const slices = (data.slices ?? []).filter(
      (slice) => !!slice && !!slice.value
    );
    return Promise.all(
      slices.map(async (slice) => {
        const meta = await this.getSliceMeta(slice.value);
        const name = slice.name && await slice.name.getTranslatedString() || meta.name;
        const unit = (slice.unit && await slice.unit.getString()) ?? meta.unit;
        const color = (slice.color && await slice.color.getRGBDec()) ?? (0, import_pie_scale.pieColorToDec)(void 0);
        const value = this.pieDetails ? await this.getSliceAverage(slice.value, this.pieDetails, dbAlive) : await slice.value.getNumber() ?? 0;
        return { name, value, text: (0, import_pie_scale.formatPieValueText)(value, decimals, unit), color, unit };
      })
    );
  }
  /**
   * Average of a slot state over the configured range via getHistory: the window comes from
   * resolveRange (rolling ranges end now, calendar ranges have a fixed start and end). Without a usable
   * value (instance not alive, no rows, timeout) the slice shows 0 and a warning is logged once for that state.
   *
   * @param item value item of the slice (its dp is queried)
   * @param details DB instance and range
   * @param dbAlive result of the alive check of this refresh
   */
  async getSliceAverage(item, details, dbAlive) {
    const dp = dpOf(item);
    if (!dp || !dbAlive) {
      return 0;
    }
    try {
      const { start, end } = (0, import_adminShareConfig.resolveRange)(details.rangeKey, Date.now(), details.hours);
      const rows = await this.getDataFromDBWindow(dp, start, end, details.instance, {
        aggregate: "average",
        count: 1,
        removeBorderValues: true,
        round: 6
      });
      const values = (rows ?? []).map((row) => row && typeof row === "object" && "val" in row && row.val != null ? Number(row.val) : NaN).filter((v) => Number.isFinite(v));
      if (values.length > 0) {
        this.warned.delete(dp);
        return values.reduce((a, b) => a + b, 0) / values.length;
      }
      this.warnOnce(dp, `PageChartPie: ${this.name} - no history value for ${dp} in ${details.instance}`);
    } catch (error) {
      this.warnOnce(dp, `PageChartPie: ${this.name} - history of ${dp} failed: ${String(error)}`);
    }
    return 0;
  }
  /**
   * True if the DB instance runs; logs once if not (the slots then show 0 instead of an error page).
   *
   * @param instance `influxdb.0` or `system.adapter.influxdb.0`
   */
  async isDbAlive(instance) {
    if (!instance) {
      this.warnOnce("instance", `PageChartPie: ${this.name} - a range is set but no DB instance`);
      return false;
    }
    const instanceId = instance.startsWith("system.adapter.") ? instance : `system.adapter.${instance}`;
    const alive = await this.adapter.getForeignStateAsync(`${instanceId}.alive`);
    if (!alive || !alive.val) {
      this.warnOnce("instance", `PageChartPie: ${this.name} - DB instance ${instance} is not alive`);
      return false;
    }
    this.warned.delete("instance");
    return true;
  }
  warnOnce(key, text) {
    if (this.warned.has(key)) {
      return;
    }
    this.warned.add(key);
    this.log.warn(text);
  }
  /**
   * `common.name` (in the adapter language, translated) and `common.unit` of the state behind a value item.
   *
   * @param item value item of the slice
   */
  async getSliceMeta(item) {
    const dp = dpOf(item);
    const cached = this.sliceMeta.get(dp);
    if (cached) {
      return cached;
    }
    const meta = { name: "", unit: "" };
    if (dp) {
      const obj = await this.adapter.getForeignObjectAsync(dp);
      if (obj && obj.common) {
        const name = obj.common.name ? (0, import_tools.getStringFromStringOrTranslated)(this.adapter, obj.common.name) : "";
        meta.name = name ? this.library.getTranslation(name) : "";
        meta.unit = typeof obj.common.unit === "string" ? obj.common.unit : "";
      }
      this.sliceMeta.set(dp, meta);
    }
    return meta;
  }
}
function dpOf(item) {
  return "dp" in item.options && typeof item.options.dp === "string" ? item.options.dp : "";
}
function isPChartDetailsExternal(obj) {
  if (!obj || typeof obj !== "object") {
    return false;
  }
  const o = obj;
  return typeof o.instance === "string" && (0, import_adminShareConfig.isPChartRangeKey)(o.rangeKey) && o.rangeKey !== "current" && (o.hours === void 0 || typeof o.hours === "number");
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PCHART_OTHER_KEY,
  PageChartPie,
  buildPChartPageConfig,
  isPChartDetailsExternal
});
//# sourceMappingURL=pageChartPie.js.map
