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
var pageChart_exports = {};
__export(pageChart_exports, {
  PageChart: () => PageChart,
  buildChartPageConfig: () => buildChartPageConfig,
  isChartDetailsExternal: () => isChartDetailsExternal
});
module.exports = __toCommonJS(pageChart_exports);
var import_Page = require("../classes/Page");
var import_Color = require("../const/Color");
var import_tools = require("../const/tools");
var import_adminShareConfig = require("../types/adminShareConfig");
var import_knob = require("../types/knob");
var import_knob_chart = require("./knob-chart");
const PageChartMessageDefault = {
  event: "entityUpd",
  headline: "Page Chart",
  navigation: "button~bSubPrev~~~~~button~bSubNext~~~~",
  color: "",
  //Balkenfarbe
  text: "",
  //Bezeichnung y Achse
  ticks: [],
  //Werte y Achse
  value: ""
  //Werte x Achse
};
function buildChartPageConfig(entry, stateHeadline) {
  const d = import_adminShareConfig.chartDefaults;
  const dbData = entry.selInstanceDataSource === 1 ? {
    instance: entry.selInstance || "",
    state: entry.setStateForDB || "",
    hours: entry.rangeHours ?? d.rangeHours,
    maxTicks: entry.maxXAxisTicks ?? d.maxXAxisTicks,
    factor: entry.factorCardChart ?? d.factorCardChart,
    maxLabels: entry.maxXAxisLabels ?? d.maxXAxisLabels
  } : void 0;
  const card = entry.selChartType || d.selChartType;
  return {
    card,
    ...entry.knobBarsOutward === true && card === "cardChart" ? { knobBarsOutward: true } : {},
    data: {
      headline: stateHeadline ?? { type: "const", constVal: entry.headline || "Page Chart" },
      text: { type: "const", constVal: entry.txtLabelYAchse || "" },
      color: { true: { color: { type: "const", constVal: entry.chartColor || d.chartColor } } },
      ticks: { type: "triggered", dp: entry.setStateForTicks || "" },
      value: { type: "triggered", dp: entry.setStateForValues || entry.setStateForDB || "" },
      dbData: dbData ? { type: "const", constVal: JSON.stringify(dbData) } : void 0
    }
  };
}
const chartCards = ["cardChart", "cardLChart", "cardPChart"];
class PageChart extends import_Page.Page {
  items;
  dbDetails;
  /** running getHistory timeouts, one per state id (the pie chart queries several states) */
  chartTimeouts = /* @__PURE__ */ new Map();
  /** last history result per state id, returned while a query for the same state is still running */
  oldDatabaseData = /* @__PURE__ */ new Map();
  /** panel model `knob`: what the last chart data said about ring and time (fields behind the values) */
  knobRing = false;
  knobTime;
  /** panel model `knob`: the warning about more than 60 bars was logged */
  knobBarsWarned = false;
  constructor(config, options) {
    if (!chartCards.includes(config.card)) {
      throw new Error("PageChart: invalid config card");
    }
    super(config, options);
    if (options.config && chartCards.includes(options.config.card)) {
      this.config = options.config;
    } else {
      throw new Error("Missing config!");
    }
    this.minUpdateInterval = 6e4;
  }
  async init() {
    if (this.items && this.items.data && this.items.data.dbData) {
      const dbDetails = await this.items.data.dbData.getObject();
      if (isChartDetailsExternal(dbDetails)) {
        this.dbDetails = dbDetails;
      }
    }
    await super.init();
  }
  async update() {
    if (!this.visibility) {
      return;
    }
    await super.update();
    const message = await this.getUpdateMessage();
    if (!this.visibility) {
      return;
    }
    if (message.value) {
      this.log.debug(`Value: ${message.value}`);
    }
    if (message.ticks) {
      this.log.debug(`Ticks: ${message.ticks.join(",")}`);
    }
    const payload = this.getMessage(message);
    if (!this.shouldSend(payload)) {
      this.log.debug(`Payload unchanged, not sent: ${this.name}`);
      return;
    }
    this.sendType(true);
    this.sendToPanel(payload, false);
  }
  /**
   * Whether the finished payload is sent. The base sends every update; the pie chart skips a payload
   * that equals the last one sent, because the panel redraws the whole pie on every entityUpd.
   *
   * @param _payload the entityUpd as it would be sent
   */
  shouldSend(_payload) {
    return true;
  }
  /**
   * The fields of the next entityUpd: bar and line chart read ticks and values via getChartData,
   * the pie chart overrides this with its slices.
   */
  async getUpdateMessage() {
    const message = {};
    message.navigation = this.getNavigation();
    message.headline = `Error`;
    message.ticks = ["~"];
    message.value = "~";
    if (this.items) {
      const items = this.items;
      const { valuesChart, ticksChart, factor, ring, time } = await this.getChartData();
      this.knobRing = ring === true;
      this.knobTime = time;
      message.headline = (items.data.headline && await items.data.headline.getTranslatedString()) ?? this.name;
      message.color = await (0, import_tools.getIconEntryColor)(items.data.color, true, import_Color.Color.White);
      const text = (items.data.text && await items.data.text.getString()) ?? "";
      message.text = factor && factor > 1 ? `${text} x${factor}`.trim() : text;
      message.value = valuesChart;
      message.ticks = ticksChart;
    }
    return message;
  }
  /**
   * Script page `type: 'cardChart' | 'cardLChart'` that refers to a chart entry of the page config
   * (deprecated transition after the migration of the table "Page Chart"): the entry delivers the
   * content, the script the navigation. The page keeps the script name as id, so prev/next in the
   * script still match even if the migration renamed the entry.
   *
   * @param configManager the running ConfigManager
   * @param entry chart entry of the page config
   * @param gridItem page base to extend
   * @param page the script page definition
   */
  static async getChartPageConfigFromEntry(configManager, entry, gridItem, page) {
    const config = buildChartPageConfig(entry);
    if (page.heading) {
      config.data.headline = await configManager.getFieldAsDataItemConfig(page.heading);
    }
    return {
      ...gridItem,
      uniqueID: page.uniqueName,
      alwaysOn: page.alwaysOnDisplay ? "always" : entry.alwaysOn ?? "none",
      hidden: !!(page.hiddenByTrigger || entry.hidden),
      config,
      pageItems: []
    };
  }
  // Überschreiben der getChartData-Methode
  async getChartData(ticksChart = ["~"], valuesChart = "~") {
    if (this.items) {
      const items = this.items;
      const tempTicks = (items.data.ticks && await items.data.ticks.getObject()) ?? [];
      const tempValues = (items.data.value && await items.data.value.getString()) ?? "";
      if (tempTicks && Array.isArray(tempTicks) && tempTicks.length > 0) {
        ticksChart = tempTicks;
      }
      if (tempValues && typeof tempValues === "string" && tempValues.length > 0) {
        valuesChart = tempValues;
      }
    }
    this.log.debug(`Data from States (oldScriptVersion)`);
    return { ticksChart, valuesChart };
  }
  async getChartDataDB(ticksChart = ["~"], valuesChart = "~") {
    this.log.warn("getChartDataDB not implemented in base PageChart class");
    return { ticksChart, valuesChart };
  }
  /**
   * Reads history values via `getHistory` of a history/sql/influxdb instance over the last hours.
   *
   * @param _id state id to read
   * @param _rangeHours time window in hours, ending now
   * @param _instance db instance, `influxdb.0` or `system.adapter.influxdb.0`
   * @param query what the chart type needs from the history, see getDataFromDBWindow; `limit` defaults to `count`
   */
  async getDataFromDB(_id, _rangeHours, _instance, query) {
    const end = Date.now();
    return this.getDataFromDBWindow(_id, end - _rangeHours * 60 * 60 * 1e3, end, _instance, {
      ...query,
      limit: query.limit ?? query.count
    });
  }
  /**
   * Reads history values via `getHistory` of a history/sql/influxdb instance over an explicit window
   * (pie chart: calendar ranges with a fixed start and end).
   *
   * @param _id state id to read
   * @param start start of the window in milliseconds
   * @param end end of the window in milliseconds
   * @param _instance db instance, `influxdb.0` or `system.adapter.influxdb.0`
   * @param query what the chart type needs from the history
   * @param query.aggregate 'average' (one value per interval) or 'none' (raw values)
   * @param query.count number of intervals (bar: hours, line: fine grid)
   * @param query.limit do not return more entries than this, left out = no limit
   * @param query.removeBorderValues true = no extra points before start and after end (pie: one average only)
   * @param query.round digits after the decimal point, default 1
   */
  async getDataFromDBWindow(_id, start, end, _instance, query) {
    if (!_instance) {
      return null;
    }
    const instanceId = _instance.startsWith("system.adapter.") ? _instance : `system.adapter.${_instance}`;
    const alive = await this.adapter.getForeignStateAsync(`${instanceId}.alive`);
    if (!alive || !alive.val) {
      this.log.warn(`PageChart: ${this.name} - DB instance ${_instance} is not alive`);
      return null;
    }
    if (this.unload || this.adapter.unload) {
      return null;
    }
    return new Promise((resolve, reject) => {
      if (this.chartTimeouts.has(_id)) {
        resolve(this.oldDatabaseData.get(_id) ?? null);
        return;
      }
      const timeout = this.adapter.setTimeout(() => {
        this.chartTimeouts.delete(_id);
        if (this.unload || this.adapter.unload) {
          resolve(null);
          return;
        }
        reject(
          new Error(`PageChart: ${this.name} - DB: ${_instance} - Timeout getting history for state ${_id}`)
        );
      }, 15e3);
      if (timeout) {
        this.chartTimeouts.set(_id, timeout);
      }
      try {
        this.adapter.sendTo(
          _instance,
          "getHistory",
          {
            id: _id,
            options: {
              start,
              end,
              /** number of intervals for 'average' (one value per interval, spread over start..end) */
              count: query.count,
              /** do not return more entries than limit (not sent for an aggregated single value) */
              ...query.limit !== void 0 ? { limit: query.limit } : {},
              /** if null values should be included (false), replaced by last not null value (true) or replaced with 0 (0) */
              ignoreNull: true,
              aggregate: query.aggregate,
              /** round result to number of digits after decimal point */
              round: query.round ?? 1,
              ...query.removeBorderValues ? { removeBorderValues: true } : {}
            }
          },
          (result) => {
            const timeout2 = this.chartTimeouts.get(_id);
            if (timeout2) {
              this.adapter.clearTimeout(timeout2);
            }
            this.chartTimeouts.delete(_id);
            if (this.unload || this.adapter.unload) {
              resolve(null);
              return;
            }
            if (result && "result" in result) {
              if (Array.isArray(result.result)) {
                this.log.debug(`Data points retrieved from DB: ${result.result.length}`);
                this.log.debug(`Data points: ${JSON.stringify(result.result)}`);
                for (let i = 0; i < result.result.length; i++) {
                  this.log.debug(
                    `Value: ${result.result[i].val}, ISO-Timestring: ${new Date(result.result[i].ts).toISOString()}`
                  );
                }
                this.oldDatabaseData.set(_id, result.result);
                resolve(result.result);
                return;
              }
            }
            reject(new Error("No data found"));
            return;
          }
        );
      } catch (error) {
        reject(new Error(`Error in getDataFromDB: ${error}`));
      }
    });
  }
  /** the panel is a knob: it gets the charts in its own form (src/lib/types/knob.ts, "chart pages") */
  get isKnob() {
    return (0, import_knob.isKnobModel)(this.basePanel?.info?.nspanel?.model);
  }
  getMessage(_message) {
    let result = PageChartMessageDefault;
    result = { ...result, ..._message };
    const head = ["entityUpd", this.shortHeadline(result.headline), result.navigation, result.color, result.text];
    if (this.isKnob) {
      return this.getKnobMessage(head, result);
    }
    return (0, import_tools.getPayload)(...head, result.ticks.join(":"), result.value);
  }
  /**
   * The entityUpd of a knob; the base builds the bar chart: every bar with its labels, behind the bars the empty
   * field, "ring" and "direction". More than 60 bars of a script data point: the last 60, logged once.
   *
   * @param head command, headline, navigation, color and unit
   * @param message the fields of the page
   */
  getKnobMessage(head, message) {
    const outward = this.config?.card === "cardChart" && this.config.knobBarsOutward === true;
    const { payload, dropped } = (0, import_knob_chart.knobBarsPayload)(
      [...head, (0, import_knob_chart.knobChartTicks)(message.ticks)],
      message.value,
      this.knobRing,
      outward
    );
    if (dropped > 0 && !this.knobBarsWarned) {
      this.knobBarsWarned = true;
      this.log.warn(
        `PageChart: ${this.name} - ${dropped} bars too many for the knob, it shows the last ones only`
      );
    }
    return payload;
  }
  async onVisibilityChange(val) {
    if (val) {
      await this.update();
    }
  }
  async onStateTrigger(_id) {
    if (this.unload || this.adapter.unload) {
      return;
    }
    this.adapter.setTimeout(() => this.update(), 50);
  }
  async onButtonEvent(_event) {
  }
  async delete() {
    for (const timeout of this.chartTimeouts.values()) {
      this.adapter.clearTimeout(timeout);
    }
    this.chartTimeouts.clear();
    await super.delete();
  }
}
function isChartDetailsExternal(obj) {
  if (!obj || typeof obj !== "object") {
    return false;
  }
  const o = obj;
  return typeof o.instance === "string" && o.instance !== "" && typeof o.state === "string" && o.state !== "";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PageChart,
  buildChartPageConfig,
  isChartDetailsExternal
});
//# sourceMappingURL=pageChart.js.map
