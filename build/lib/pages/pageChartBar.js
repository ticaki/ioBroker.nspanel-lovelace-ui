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
var pageChartBar_exports = {};
__export(pageChartBar_exports, {
  PageChartBar: () => PageChartBar
});
module.exports = __toCommonJS(pageChartBar_exports);
var import_knob_texts = require("../const/knob-texts");
var import_knob = require("../types/knob");
var import_knob_chart = require("./knob-chart");
var import_pageChart = require("./pageChart");
class PageChartBar extends import_pageChart.PageChart {
  constructor(config, options) {
    super(config, options);
  }
  /**
   * Initialisiert die Balkendiagramm-Seite
   * - Verarbeitet die Konfiguration (Auto-Modus über Enums oder dpInit)
   * - Erstellt die Datenelemente
   * - Prüft ob DB-Details vorhanden sind und setzt ggf. die DB-Datenabruf-Methode
   */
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
  /**
   * Holt Diagrammdaten aus der Datenbank und bereitet sie für die Darstellung auf
   * Überschreibt die Standard-Methode aus PageChart für den Fall, dass DB-Details konfiguriert sind
   *
   * @param ticksChart - Array für die Y-Achsen-Beschriftung (Standard: ['~'])
   * @param valuesChart - String mit den Diagrammwerten (Standard: '~')
   * @returns Objekt mit ticksChart (Y-Achsen-Ticks) und valuesChart (Datenpunkte mit optionalen Zeitangaben)
   */
  async getChartDataDB(ticksChart = ["~"], valuesChart = "~") {
    if (this.dbDetails) {
      const items = this.dbDetails;
      const rangeHours = items.hours || 24;
      const stateValue = items.state || "";
      const instance = items.instance || "";
      const maxXAxisLabels = items.maxLabels || 4;
      const factor = items.factor || 1;
      const tempScale = [];
      try {
        const dbDaten = await this.getDataFromDB(stateValue, rangeHours, instance, {
          aggregate: "average",
          count: rangeHours
        });
        if (this.isKnob && dbDaten && Array.isArray(dbDaten) && dbDaten.length > 0) {
          const texts = (0, import_knob_texts.knobTexts)(this.library.getLocalLanguage());
          const knob = (0, import_knob_chart.knobBarsFromHistory)((0, import_knob_chart.historyRows)(dbDaten), Date.now(), {
            hours: rangeHours,
            maxLabels: maxXAxisLabels,
            factor,
            days: import_knob.KNOB_DAY_TEXTS.map((day) => texts[day])
          });
          this.log.debug(`Knob: ${knob.bars.length} bars of ${knob.block} h`);
          return { ticksChart: knob.ticks, valuesChart: knob.bars.join("~"), ring: true };
        }
        if (dbDaten && Array.isArray(dbDaten) && dbDaten.length > 0) {
          this.log.debug(`Data from DB: ${JSON.stringify(dbDaten)}`);
          valuesChart = "";
          for (let i = 0; i < rangeHours; i++) {
            const deltaHour = rangeHours - i;
            const targetDate = new Date(Date.now() - deltaHour * 3600 * 1e3);
            for (let j = 0, targetValue = 0; j < dbDaten.length; j++) {
              const valueDate = new Date(dbDaten[j].ts);
              const value = Math.round(dbDaten[j].val / factor * 10);
              tempScale.push(value);
              if (valueDate > targetDate) {
                if (targetDate.getHours() % maxXAxisLabels == 0) {
                  valuesChart += `${targetValue}^${targetDate.getHours()}:00~`;
                } else {
                  valuesChart += `${targetValue}~`;
                }
                break;
              } else {
                targetValue = value;
              }
            }
          }
          valuesChart = valuesChart.substring(0, valuesChart.length - 1);
          const max = Math.max(...tempScale);
          const min = 0;
          const fixInterval = max > 50 ? 10 : max > 20 ? 5 : 2;
          const interval = Math.max(Number(((max - min) / 5).toFixed()), fixInterval);
          this.log.debug(`Scale Min: ${min}, Max: ${max} Interval: ${interval}`);
          const tempTickChart = [];
          let currentTick = min;
          while (currentTick < max + interval) {
            tempTickChart.push(String(currentTick));
            currentTick += interval;
          }
          tempTickChart.push(String(currentTick));
          ticksChart = tempTickChart;
        } else {
          this.log.warn(`No data found for state ${stateValue} in the last ${rangeHours} hours`);
        }
      } catch (error) {
        this.log.error(`Error fetching data from DB: ${error}`);
      }
    }
    return { ticksChart, valuesChart };
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PageChartBar
});
//# sourceMappingURL=pageChartBar.js.map
