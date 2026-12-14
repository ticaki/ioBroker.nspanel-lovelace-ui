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
var screensaver_weather_items_exports = {};
__export(screensaver_weather_items_exports, {
  screensaverWeatherBottomItem: () => screensaverWeatherBottomItem,
  screensaverWeatherFavoritItem: () => screensaverWeatherFavoritItem,
  screensaverWeatherInstanceOf: () => screensaverWeatherInstanceOf,
  screensaverWeatherItemSources: () => screensaverWeatherItemSources
});
module.exports = __toCommonJS(screensaver_weather_items_exports);
var import_adminShareConfig = require("../types/adminShareConfig");
const screensaverWeatherItemSources = {
  accuweather: {
    favorit: { template: "text.accuweather.favorit", dpInit: (i) => `/^accuweather\\.${i}.+/` },
    bottom: {
      sunriseSet: { template: "text.accuweather.sunriseset", dpInit: (i) => `/^accuweather\\.${i}.Daily.+/` },
      forecastDay1: { template: "text.accuweather.bot2values", dpInit: (i) => `/^accuweather\\.${i}.+?d1$/g` },
      forecastDay2: { template: "text.accuweather.bot2values", dpInit: (i) => `/^accuweather\\.${i}.+?d2$/` },
      forecastDay3: { template: "text.accuweather.bot2values", dpInit: (i) => `/^accuweather\\.${i}.+?d3$/` },
      forecastDay4: { template: "text.accuweather.bot2values", dpInit: (i) => `/^accuweather\\.${i}.+?d4$/` },
      forecastDay5: { template: "text.accuweather.bot2values", dpInit: (i) => `/^accuweather\\.${i}.+?d5$/` },
      windSpeed: { template: "text.accuweather.windspeed", dpInit: (i) => `/^accuweather\\.${i}./` },
      windGust: { template: "text.accuweather.windgust", dpInit: (i) => `/^accuweather\\.${i}./` },
      windDirection: { template: "text.accuweather.winddirection", dpInit: (i) => `/^accuweather\\.${i}./` },
      uvIndex: { template: "text.accuweather.uvindex", dpInit: (i) => `/^accuweather\\.${i}./` }
    }
  },
  openweathermap: {
    favorit: { template: "text.openweathermap.favorit", dpInit: (i) => `/^openweathermap\\.${i}.+/` },
    bottom: {
      sunriseSet: {
        template: "text.openweathermap.sunriseset",
        dpInit: (i) => `/^openweathermap\\.${i}\\.forecast\\.current.+/`
      },
      forecastDay1: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day0/`
      },
      forecastDay2: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day1/`
      },
      forecastDay3: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day2/`
      },
      forecastDay4: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day3/`
      },
      forecastDay5: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day4/`
      },
      forecastDay6: {
        template: "text.openweathermap.bot2values",
        dpInit: (i) => `/^openweathermap\\.${i}.+?\\.day5/`
      },
      windSpeed: { template: "text.openweathermap.windspeed", dpInit: (i) => `/^openweathermap\\.${i}./` },
      windGust: { template: "text.openweathermap.windgust", dpInit: (i) => `/^openweathermap\\.${i}./` },
      windDirection: {
        template: "text.openweathermap.winddirection",
        dpInit: (i) => `/^openweathermap\\.${i}./`
      }
    }
  },
  "pirate-weather": {
    favorit: {
      template: "text.pirate-weather.favorit",
      dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.currently\\./`
    },
    bottom: {
      sunriseSet: {
        template: "text.pirate-weather.sunriseset",
        dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.daily\\.00.+/`
      },
      forecastToday: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.00/`
      },
      forecastDay1: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.01/`
      },
      forecastDay2: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.02/`
      },
      forecastDay3: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.03/`
      },
      forecastDay4: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.04/`
      },
      forecastDay5: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.05/`
      },
      forecastDay6: {
        template: "text.pirate-weather.bot2values",
        dpInit: (i) => `/^pirate-weather\\.${i}.+?\\.daily\\.06/`
      },
      windSpeed: {
        template: "text.pirate-weather.windspeed",
        dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.currently./`
      },
      windGust: {
        template: "text.pirate-weather.windgust",
        dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.currently./`
      },
      windDirection: {
        template: "text.pirate-weather.winddirection",
        dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.currently./`
      },
      uvIndex: {
        template: "text.pirate-weather.uvindex",
        dpInit: (i) => `/^pirate-weather\\.${i}\\.weather\\.currently./`
      }
    }
  },
  brightsky: {
    favorit: { template: "text.brightsky.favorit", dpInit: (i) => `/^brightsky\\.${i}\\.current\\./` },
    bottom: {
      sunriseSet: {
        template: "text.brightsky.sunriseset",
        dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.0[01]\\..+/`
      },
      forecastToday: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.00/` },
      forecastDay1: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.01/` },
      forecastDay2: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.02/` },
      forecastDay3: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.03/` },
      forecastDay4: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.04/` },
      forecastDay5: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.05/` },
      forecastDay6: { template: "text.brightsky.bot2values", dpInit: (i) => `/^brightsky\\.${i}\\.daily\\.06/` },
      windSpeed: { template: "text.brightsky.windspeed", dpInit: (i) => `/^brightsky\\.${i}\\.current./` },
      windGust: { template: "text.brightsky.windgust", dpInit: (i) => `/^brightsky\\.${i}\\.current./` },
      windDirection: { template: "text.brightsky.winddirection", dpInit: (i) => `/^brightsky\\.${i}\\.current./` },
      solar: { template: "text.brightsky.solar", dpInit: (i) => `/^brightsky\\.${i}\\.current./` }
    }
  }
};
function screensaverWeatherInstanceOf(entity) {
  var _a;
  const adapter = (0, import_adminShareConfig.screensaverWeatherAdapterOf)(entity);
  if (!adapter || !entity) {
    return void 0;
  }
  return { adapter, instance: (_a = entity.split(".")[1]) != null ? _a : "" };
}
function screensaverWeatherFavoritItem(weather) {
  const source = screensaverWeatherItemSources[weather.adapter].favorit;
  return {
    template: source.template,
    weatherItem: "favorit",
    dpInit: source.dpInit(weather.instance),
    modeScr: "favorit"
  };
}
function screensaverWeatherBottomItem(weather, key) {
  const source = screensaverWeatherItemSources[weather.adapter].bottom[key];
  if (!source) {
    return void 0;
  }
  return {
    weatherItem: key,
    template: source.template,
    dpInit: source.dpInit(weather.instance),
    modeScr: "bottom"
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  screensaverWeatherBottomItem,
  screensaverWeatherFavoritItem,
  screensaverWeatherInstanceOf,
  screensaverWeatherItemSources
});
//# sourceMappingURL=screensaver-weather-items.js.map
