/**
 * The weather items of the screensaver per weather adapter: the template and the data points (`dpInit`) of the
 * current weather on the favorit place and of the default items of the bottom area. Shared by the two ways a weather
 * item comes into the bottom area (ConfigManager.getScreensaverConfig): appended behind the own items by
 * `weatherAddDefaultItems` of a script, or at its place in the list as a weather item of the admin.
 */
import type { NSPanel } from '../types/NSPanel';
import {
    screensaverWeatherAdapterOf,
    type ScreensaverWeatherAdapter,
    type ScreensaverWeatherItemKey,
} from '../types/adminShareConfig';

/** template and data points of one weather item */
type WeatherItemSource = {
    template: NSPanel.TemplateIdent;
    /** `dpInit` of the item for the instance number */
    dpInit: (instance: string) => string;
};

/**
 * The weather items each adapter offers, in the order `weatherAddDefaultItems` appends them - the keys equal
 * screensaverWeatherItemsOfAdapter of the admin (screensaver-weather-items.test.ts).
 */
export const screensaverWeatherItemSources: Record<
    ScreensaverWeatherAdapter,
    { favorit: WeatherItemSource; bottom: Partial<Record<ScreensaverWeatherItemKey, WeatherItemSource>> }
> = {
    accuweather: {
        favorit: { template: 'text.accuweather.favorit', dpInit: i => `/^accuweather\\.${i}.+/` },
        bottom: {
            sunriseSet: { template: 'text.accuweather.sunriseset', dpInit: i => `/^accuweather\\.${i}.Daily.+/` },
            forecastDay1: { template: 'text.accuweather.bot2values', dpInit: i => `/^accuweather\\.${i}.+?d1$/g` },
            forecastDay2: { template: 'text.accuweather.bot2values', dpInit: i => `/^accuweather\\.${i}.+?d2$/` },
            forecastDay3: { template: 'text.accuweather.bot2values', dpInit: i => `/^accuweather\\.${i}.+?d3$/` },
            forecastDay4: { template: 'text.accuweather.bot2values', dpInit: i => `/^accuweather\\.${i}.+?d4$/` },
            forecastDay5: { template: 'text.accuweather.bot2values', dpInit: i => `/^accuweather\\.${i}.+?d5$/` },
            windSpeed: { template: 'text.accuweather.windspeed', dpInit: i => `/^accuweather\\.${i}./` },
            windGust: { template: 'text.accuweather.windgust', dpInit: i => `/^accuweather\\.${i}./` },
            windDirection: { template: 'text.accuweather.winddirection', dpInit: i => `/^accuweather\\.${i}./` },
            uvIndex: { template: 'text.accuweather.uvindex', dpInit: i => `/^accuweather\\.${i}./` },
        },
    },
    openweathermap: {
        favorit: { template: 'text.openweathermap.favorit', dpInit: i => `/^openweathermap\\.${i}.+/` },
        bottom: {
            sunriseSet: {
                template: 'text.openweathermap.sunriseset',
                dpInit: i => `/^openweathermap\\.${i}\\.forecast\\.current.+/`,
            },
            forecastDay1: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day0/`,
            },
            forecastDay2: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day1/`,
            },
            forecastDay3: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day2/`,
            },
            forecastDay4: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day3/`,
            },
            forecastDay5: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day4/`,
            },
            forecastDay6: {
                template: 'text.openweathermap.bot2values',
                dpInit: i => `/^openweathermap\\.${i}.+?\\.day5/`,
            },
            windSpeed: { template: 'text.openweathermap.windspeed', dpInit: i => `/^openweathermap\\.${i}./` },
            windGust: { template: 'text.openweathermap.windgust', dpInit: i => `/^openweathermap\\.${i}./` },
            windDirection: {
                template: 'text.openweathermap.winddirection',
                dpInit: i => `/^openweathermap\\.${i}./`,
            },
        },
    },
    'pirate-weather': {
        favorit: {
            template: 'text.pirate-weather.favorit',
            dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.currently\\./`,
        },
        bottom: {
            sunriseSet: {
                template: 'text.pirate-weather.sunriseset',
                dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.daily\\.00.+/`,
            },
            forecastToday: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.00/`,
            },
            forecastDay1: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.01/`,
            },
            forecastDay2: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.02/`,
            },
            forecastDay3: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.03/`,
            },
            forecastDay4: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.04/`,
            },
            forecastDay5: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.05/`,
            },
            forecastDay6: {
                template: 'text.pirate-weather.bot2values',
                dpInit: i => `/^pirate-weather\\.${i}.+?\\.daily\\.06/`,
            },
            windSpeed: {
                template: 'text.pirate-weather.windspeed',
                dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.currently./`,
            },
            windGust: {
                template: 'text.pirate-weather.windgust',
                dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.currently./`,
            },
            windDirection: {
                template: 'text.pirate-weather.winddirection',
                dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.currently./`,
            },
            uvIndex: {
                template: 'text.pirate-weather.uvindex',
                dpInit: i => `/^pirate-weather\\.${i}\\.weather\\.currently./`,
            },
        },
    },
    brightsky: {
        favorit: { template: 'text.brightsky.favorit', dpInit: i => `/^brightsky\\.${i}\\.current\\./` },
        bottom: {
            sunriseSet: {
                template: 'text.brightsky.sunriseset',
                dpInit: i => `/^brightsky\\.${i}\\.daily\\.0[01]\\..+/`,
            },
            forecastToday: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.00/` },
            forecastDay1: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.01/` },
            forecastDay2: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.02/` },
            forecastDay3: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.03/` },
            forecastDay4: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.04/` },
            forecastDay5: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.05/` },
            forecastDay6: { template: 'text.brightsky.bot2values', dpInit: i => `/^brightsky\\.${i}\\.daily\\.06/` },
            windSpeed: { template: 'text.brightsky.windspeed', dpInit: i => `/^brightsky\\.${i}\\.current./` },
            windGust: { template: 'text.brightsky.windgust', dpInit: i => `/^brightsky\\.${i}\\.current./` },
            windDirection: { template: 'text.brightsky.winddirection', dpInit: i => `/^brightsky\\.${i}\\.current./` },
            solar: { template: 'text.brightsky.solar', dpInit: i => `/^brightsky\\.${i}\\.current./` },
        },
    },
};

/** the weather instance of a screensaver as adapter and instance number */
export type ScreensaverWeatherInstance = { adapter: ScreensaverWeatherAdapter; instance: string };

/**
 * @param entity weather instance as the config manager holds it (`brightsky.0.` or `brightsky.0`)
 * @returns adapter and instance number, undefined for none or an adapter the screensaver does not know
 */
export function screensaverWeatherInstanceOf(entity: string | undefined): ScreensaverWeatherInstance | undefined {
    const adapter = screensaverWeatherAdapterOf(entity);
    if (!adapter || !entity) {
        return undefined;
    }
    return { adapter, instance: entity.split('.')[1] ?? '' };
}

/**
 * The current weather on the favorit place.
 *
 * @param weather weather instance
 * @returns the page item
 */
export function screensaverWeatherFavoritItem(weather: ScreensaverWeatherInstance): NSPanel.PageItemDataItemsOptions {
    const source = screensaverWeatherItemSources[weather.adapter].favorit;
    return {
        template: source.template,
        weatherItem: 'favorit',
        dpInit: source.dpInit(weather.instance),
        modeScr: 'favorit',
    };
}

/**
 * A weather item of the bottom area.
 *
 * @param weather weather instance
 * @param key the weather item
 * @returns the page item, undefined when the adapter does not offer the item
 */
export function screensaverWeatherBottomItem(
    weather: ScreensaverWeatherInstance,
    key: ScreensaverWeatherItemKey,
): NSPanel.PageItemDataItemsOptions | undefined {
    const source = screensaverWeatherItemSources[weather.adapter].bottom[key];
    if (!source) {
        return undefined;
    }
    return {
        weatherItem: key,
        template: source.template,
        dpInit: source.dpInit(weather.instance),
        modeScr: 'bottom',
    };
}
