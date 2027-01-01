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
var pageChartLine_exports = {};
__export(pageChartLine_exports, {
  LINE_CHART_MAX_MESSAGE_BYTES: () => LINE_CHART_MAX_MESSAGE_BYTES,
  PageChartLine: () => PageChartLine
});
module.exports = __toCommonJS(pageChartLine_exports);
var import_pageChart = require("./pageChart");
var import_chart_scale = require("./chart-scale");
var import_chart_thin = require("./chart-thin");
var import_knob_texts = require("../const/knob-texts");
var import_knob = require("../types/knob");
var import_knob_chart = require("./knob-chart");
const LINE_CHART_MAX_MESSAGE_BYTES = 1e3;
const POINT_PATTERN = /^(-?\d+):(-?\d+)$/;
class PageChartLine extends import_pageChart.PageChart {
  constructor(config, options) {
    super(config, options);
  }
  async init() {
    const config = structuredClone(this.config);
    const tempConfig = this.enums || this.dpInit ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, void 0, this.enums) : config;
    const tempItem = await this.basePanel.statesControler.createDataItems(
      tempConfig,
      this
    );
    if (tempItem) {
      tempItem.card = this.card;
      this.log.debug(`init Card: ${this.card}`);
    }
    this.items = tempItem;
    if (this.items && this.items.data && this.items.data.dbData) {
      const dbDetails = await this.items.data.dbData.getObject();
      if ((0, import_pageChart.isChartDetailsExternal)(dbDetails)) {
        this.dbDetails = dbDetails;
        this.getChartData = this.getChartDataDB;
      }
    }
    await super.init();
  }
  // Eventuelles überschreiben der getChartData-Methode
  async getChartDataDB(ticksChart = ["~"], valuesChart = "~") {
    let factor = 1;
    if (this.dbDetails) {
      const items = this.dbDetails;
      const hoursRangeFromNow = items.hours || 24;
      const stateValue = items.state || "";
      const instance = items.instance || "";
      const maxXAxisLabels = items.maxLabels || 4;
      const maxXAxisTicks = items.maxTicks || 2;
      const xAxisTicksInterval = maxXAxisTicks > 0 ? maxXAxisTicks * 60 : 60;
      const xAxisLabelInterval = maxXAxisLabels > 0 ? maxXAxisLabels * 60 : 120;
      const maxX = hoursRangeFromNow * 60;
      try {
        const dbDaten = await this.getDataFromDB(stateValue, hoursRangeFromNow, instance, {
          aggregate: "average",
          count: Math.min(hoursRangeFromNow * 12, 500)
        });
        if (this.isKnob && dbDaten && Array.isArray(dbDaten) && dbDaten.length > 0) {
          const end = /* @__PURE__ */ new Date();
          end.setSeconds(0, 0);
          const texts = (0, import_knob_texts.knobTexts)(this.library.getLocalLanguage());
          const knob = (0, import_knob_chart.knobLineFromHistory)((0, import_knob_chart.historyRows)(dbDaten), end.getTime(), {
            hours: hoursRangeFromNow,
            maxTicks: maxXAxisTicks,
            maxLabels: maxXAxisLabels,
            days: import_knob.KNOB_DAY_TEXTS.map((day) => texts[day])
          });
          return { ticksChart: knob.ticks, valuesChart: knob.values, factor: 1, ring: true, time: knob.time };
        }
        if (dbDaten && Array.isArray(dbDaten) && dbDaten.length > 0) {
          const date = /* @__PURE__ */ new Date();
          date.setSeconds(0, 0);
          const ts = Math.round(date.getTime() / 1e3);
          const tsStart = ts - hoursRangeFromNow * 3600;
          const points = [];
          for (const entry of dbDaten) {
            if (entry.val == null) {
              continue;
            }
            const pos = Math.round((entry.ts / 1e3 - tsStart) / 60);
            if (pos >= 0 && pos <= maxX) {
              points.push({ pos, value: Math.round(Number(entry.val) * 10) });
            }
          }
          const scale = (0, import_chart_scale.buildLineScale)(points.map((p) => p.value));
          factor = scale.factor;
          const coordinates = points.map((p, i) => `${p.pos}:${scale.values[i]}`).join("~");
          const ticksAndLabelsList = [];
          for (let x = tsStart, i = 0; x < ts; x += xAxisTicksInterval * 60, i += xAxisTicksInterval) {
            if (i % xAxisLabelInterval) {
              ticksAndLabelsList.push(i);
            } else {
              const currentDate = new Date(x * 1e3);
              const hours = `0${currentDate.getHours()}`;
              const minutes = `0${currentDate.getMinutes()}`;
              const formattedTime = `${hours.slice(-2)}:${minutes.slice(-2)}`;
              ticksAndLabelsList.push(`${String(i)}^${formattedTime}`);
            }
          }
          const lastTickTs = ts - 50 * 60;
          const lastTickDate = new Date(lastTickTs * 1e3);
          ticksAndLabelsList.push(
            `${String(maxX - 50)}^${lastTickDate.getHours().toString().padStart(2, "0")}:${lastTickDate.getMinutes().toString().padStart(2, "0")}`
          );
          const ticksAndLabels = ticksAndLabelsList.join("+");
          valuesChart = `${ticksAndLabels}~${coordinates}`;
          this.log.debug(`Ticks & Label: ${ticksAndLabels}`);
          this.log.debug(`Coordinates: ${coordinates}`);
          if (scale.ticks.length > 0) {
            this.log.debug(
              `Scale: factor ${factor}, ticks ${scale.ticks[0]} \u2026 ${scale.ticks[scale.ticks.length - 1]} (${scale.ticks.length})`
            );
            ticksChart = scale.ticks.map(String);
          }
        } else {
          this.log.warn(`No data found for state ${stateValue} in the last ${hoursRangeFromNow} hours`);
        }
      } catch (error) {
        this.log.error(`Error fetching data from DB: ${error}`);
      }
    }
    return { ticksChart, valuesChart, factor };
  }
  /**
   * Builds the entityUpd; if it is larger than LINE_CHART_MAX_MESSAGE_BYTES, points of the line are removed
   * until it fits (see chart-thin.ts). The value string is `<x ticks>~x:y~x:y…`.
   *
   * @param message fields of the entityUpd
   */
  getMessage(message) {
    const payload = super.getMessage(message);
    if (this.isKnob) {
      return payload;
    }
    const bytesBefore = Buffer.byteLength(payload, "utf8");
    if (bytesBefore <= LINE_CHART_MAX_MESSAGE_BYTES || typeof message.value !== "string") {
      return payload;
    }
    const parts = message.value.split("~");
    const head = parts[0];
    const points = [];
    for (const part of parts.slice(1)) {
      const match = POINT_PATTERN.exec(part);
      if (!match) {
        return payload;
      }
      points.push({ x: Number(match[1]), y: Number(match[2]) });
    }
    const headBytes = Buffer.byteLength(super.getMessage({ ...message, value: head }), "utf8");
    const thinned = (0, import_chart_thin.thinLinePoints)(points, LINE_CHART_MAX_MESSAGE_BYTES - headBytes);
    const value = [head, ...thinned.map((p) => `${p.x}:${p.y}`)].join("~");
    const result = super.getMessage({ ...message, value });
    this.log.debug(
      `Line chart thinned out: ${points.length} -> ${thinned.length} points, ${bytesBefore} -> ${Buffer.byteLength(result, "utf8")} bytes`
    );
    return result;
  }
  /**
   * The entityUpd of a knob: x ticks and points, behind them the empty field, "ring" and "time". The points are
   * thinned out until all of it fits into one message of the knob.
   *
   * @param head command, headline, navigation, color and unit
   * @param message the fields of the page
   */
  getKnobMessage(head, message) {
    const { payload, points, sent } = (0, import_knob_chart.knobLinePayload)(
      [...head, (0, import_knob_chart.knobChartTicks)(message.ticks)],
      message.value,
      this.knobRing,
      this.knobTime
    );
    if (sent < points) {
      this.log.debug(`Line chart thinned out for the knob: ${points} -> ${sent} points`);
    }
    return payload;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  LINE_CHART_MAX_MESSAGE_BYTES,
  PageChartLine
});
//# sourceMappingURL=pageChartLine.js.map
