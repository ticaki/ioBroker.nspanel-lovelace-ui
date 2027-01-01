/**
 * Panel model `knob`: the Sonoff NSKnob (round display 240x240, rotary encoder with button) with its own Tasmota
 * firmware instead of a Nextion display and a Berry driver.
 *
 * The messages and events are those of the NSPanel plus some extensions, which only a knob gets: E1 `knobCfg`, E2 mask
 * of the second functions, E3 two colors per icon, E4 favorit and picture in `weatherUpdate`, E5 event `rotate`,
 * E7 `pageType` at every change of the page (there is no E6).
 *
 * Pure data and guards, shared by the adapter, the admin and the web panel - do not import adapter code here.
 */

// ---------------------------------------------------------------------------------------------------------------
// model and firmware

/** name of the panel model */
export const KNOB_MODEL = 'knob';
export type KnobModel = typeof KNOB_MODEL;

/**
 * Tells the knob from every other panel model.
 *
 * @param model panel model
 * @returns true for `knob`
 */
export function isKnobModel(model: unknown): model is KnobModel {
    return model === KNOB_MODEL;
}

/** tag of the firmware image in the brackets of the Tasmota version, e.g. `16.1.0.1(nsknob)` */
export const KNOB_IMAGE_TAG = 'nsknob';
/** finds {@link KNOB_IMAGE_TAG}; Tasmota may put a commit in front of it: `16.1.0.1(1a2b3c4-nsknob)` */
export const KNOB_IMAGE_TAG_PATTERN = /\([^)]*\bnsknob\b[^)]*\)/i;

/**
 * Whether a Tasmota version belongs to a knob image. The version of the knob firmware itself is not part of it, it
 * comes with `event,startup`.
 *
 * @param version Tasmota version (`StatusFWR.Version`)
 * @returns true if the version carries the tag of the image
 */
export function isKnobTasmotaVersion(version: unknown): boolean {
    return typeof version === 'string' && KNOB_IMAGE_TAG_PATTERN.test(version);
}

// ---------------------------------------------------------------------------------------------------------------
// settings

/** `focus` = the first press focuses, turning selects after it; `direct` = turning selects at once */
export type KnobMode = 'focus' | 'direct';
/** all modes, in the order of the admin */
export const KNOB_MODES: readonly KnobMode[] = ['focus', 'direct'];

/** settings of a knob in the panel table (`native.panels[].knob`) */
export interface KnobPanelConfig {
    mode: KnobMode;
    /** seconds until the focus is dropped, 0 = never */
    focusTimeout: number;
    /** the page stays after the timeout and is only dimmed, the screensaver is opened by hand only */
    manualScreensaver: boolean;
}

/** settings of a panel without `knob`, also the values the knob uses until the first `knobCfg` */
export const KNOB_PANEL_DEFAULTS: Readonly<KnobPanelConfig> = {
    mode: 'focus',
    focusTimeout: 30,
    manualScreensaver: false,
};

/**
 * Type guard for the operating mode.
 *
 * @param value value to check
 * @returns true for one of {@link KNOB_MODES}
 */
export function isKnobMode(value: unknown): value is KnobMode {
    return value === 'focus' || value === 'direct';
}

/**
 * The settings of a panel, every missing or invalid value replaced by {@link KNOB_PANEL_DEFAULTS}.
 *
 * @param config `knob` of the panel table entry
 * @returns complete settings
 */
export function knobPanelConfig(config: Partial<KnobPanelConfig> | null | undefined): KnobPanelConfig {
    const mode = config?.mode;
    const timeout = config?.focusTimeout;
    return {
        mode: isKnobMode(mode) ? mode : KNOB_PANEL_DEFAULTS.mode,
        focusTimeout:
            typeof timeout === 'number' && Number.isFinite(timeout) && timeout >= 0
                ? Math.round(timeout)
                : KNOB_PANEL_DEFAULTS.focusTimeout,
        manualScreensaver: config?.manualScreensaver === true,
    };
}

/** default of `native.knobPort`: the HTTP server the knobs load their pictures from */
export const KNOB_PORT_DEFAULT = 8091;

// ---------------------------------------------------------------------------------------------------------------
// E1: knobCfg~<mode>~<focus>~<imageBase>~<texts>~<screensaver>

/** name of the message with the settings */
export const KNOB_CFG = 'knobCfg';

/** fields of {@link KNOB_CFG}, counted from 1 behind the command; new fields only at the end */
export const KNOB_CFG_FIELDS = {
    /** {@link KNOB_CFG_MODE} */
    mode: 1,
    /** focus timeout in seconds, 0 = never */
    focusTimeout: 2,
    /** start of the picture address with a slash at the end, empty = no pictures */
    imageBase: 3,
    /** {@link KNOB_TEXTS}, separated by {@link KNOB_TEXT_SEPARATOR} */
    texts: 4,
    /** 1 = the screensaver is opened by hand only (`manualScreensaver`), 0 = after the timeout */
    manualScreensaver: 5,
} as const;

/** operating mode as sent in field 1 */
export const KNOB_CFG_MODE: Readonly<Record<KnobMode, '0' | '1'>> = { focus: '0', direct: '1' };

export const KNOB_TEXT_SEPARATOR = '?';

/** texts of the user interface in the order of field 4; new texts only at the end */
export const KNOB_TEXTS = [
    'on',
    'off',
    'close',
    'whiteTone',
    'color',
    'saturation',
    'brightness',
    'notDisplayable',
    'noAnswer',
    'up',
    'stop',
    'down',
    'position',
    'tilt',
    'time',
    'level',
] as const;
export type KnobText = (typeof KNOB_TEXTS)[number];

// ---------------------------------------------------------------------------------------------------------------
// E2: lists (cardGrid, cardGrid2, cardGrid3, cardEntities, cardSchedule)

/** places of a list page; an item more starts the next page */
export const KNOB_MAX_ITEMS = 20;
/** fields of an item: type, id, icon, color, name, value */
export const KNOB_ITEM_FIELDS = 6;
/** first field of the first item of `entityUpd`, counted from 1 behind the command */
export const KNOB_ITEMS_FIRST_FIELD = 14;
/** field with the mask of the second functions, right behind the last place */
export const KNOB_SECOND_FUNCTION_FIELD = KNOB_ITEMS_FIRST_FIELD + KNOB_MAX_ITEMS * KNOB_ITEM_FIELDS;

/**
 * Largest CustomSend payload in bytes (UTF-8) for a knob, also for a web panel of this model: the limit of the NSPanel
 * (MAX_PANEL_PAYLOAD_BYTES, a test keeps both equal).
 */
export const KNOB_MAX_PAYLOAD_BYTES = 1017;

/**
 * Mask of the items with a second function (double click): bit k = item k, empty places count.
 *
 * @param items per place from the first one on: true when the item has a second function
 * @returns the mask, sent as a decimal number
 */
export function knobSecondFunctionMask(items: readonly boolean[]): number {
    let mask = 0;
    for (let k = 0; k < items.length && k < KNOB_MAX_ITEMS; k++) {
        if (items[k]) {
            mask += 2 ** k;
        }
    }
    return mask;
}

/**
 * Reads a bit of the mask of {@link knobSecondFunctionMask}.
 *
 * @param mask the mask
 * @param k place of the item, from 0
 * @returns true if the item has a second function
 */
export function knobHasSecondFunction(mask: number, k: number): boolean {
    return Math.floor(mask / 2 ** k) % 2 === 1;
}

// ---------------------------------------------------------------------------------------------------------------
// E3: two colors in the color field of an item (entityUpd and weatherUpdate, not in popups)

export const KNOB_COLOR_SEPARATOR = ':';

/**
 * The color field of an item with two colors.
 *
 * @param bottom RGB565 color of the lower end
 * @param top RGB565 color of the upper end
 * @returns `<bottom>:<top>`
 */
export function knobTwoColors(bottom: number | string, top: number | string): string {
    return `${bottom}${KNOB_COLOR_SEPARATOR}${top}`;
}

/** color field of an item, `top` only with two colors */
export interface KnobColors {
    bottom: number;
    top?: number;
}

/**
 * Reads the color field of an item.
 *
 * @param field `<color>` or `<bottom>:<top>`, RGB565 as decimal numbers
 * @returns the colors, undefined for an empty or invalid field
 */
export function parseKnobColors(field: string): KnobColors | undefined {
    const match = /^(\d{1,5})(?::(\d{1,5}))?$/.exec(field);
    if (!match) {
        return undefined;
    }
    const bottom = Number(match[1]);
    const top = match[2] === undefined ? undefined : Number(match[2]);
    if (bottom > 0xff_ff || (top !== undefined && top > 0xff_ff)) {
        return undefined;
    }
    return top === undefined ? { bottom } : { bottom, top };
}

// ---------------------------------------------------------------------------------------------------------------
// E8: two targets of a direction in the navigation of a page

/** first fields of the two directions in every `entityUpd`, counted from 1 behind the command: type, id, icon, color */
export const KNOB_NAVIGATION_FIELDS = { left: 2, right: 8 } as const;

/** separates first and second target in the icon and in the color field of the navigation */
export const KNOB_NAVIGATION_SEPARATOR = ':';

/**
 * Icon or color field of a direction with two targets. The first one is the short press (`buttonPress2`), the second one
 * the long press of the NSPanel (`buttonPress3`); the id of the field is the same for both.
 *
 * @param first icon or RGB565 color of the first target
 * @param second icon or RGB565 color of the second target
 * @returns `<first>:<second>`
 */
export function knobNavigationPair(first: string | number, second: string | number): string {
    return `${first}${KNOB_NAVIGATION_SEPARATOR}${second}`;
}

/**
 * Reads an icon or color field of the navigation.
 *
 * @param field content of the field
 * @returns the value of the first and, with two targets, of the second one
 */
export function parseKnobNavigationPair(field: string): { first: string; second?: string } {
    const index = field.indexOf(KNOB_NAVIGATION_SEPARATOR);
    return index < 0 ? { first: field } : { first: field.slice(0, index), second: field.slice(index + 1) };
}

// ---------------------------------------------------------------------------------------------------------------
// popups

/** popups a knob shows, as they are called in its events; `popupLight2` of the adapter is `popupLight` */
export const KNOB_POPUPS = [
    'popupLight',
    'popupShutter',
    'popupShutter2',
    'popupTimer',
    'popupFan',
    'popupSlider',
    'popupNotify',
    'popupNotify3',
] as const;

/**
 * Field 5 of `pageType~<popup>~<name>~<id>~<icon>~page`, only for a knob: the popup is a page of its own (`popupPage`), not
 * a popup on top of another page.
 */
export const KNOB_POPUP_PAGE_MARK = 'page';

// ---------------------------------------------------------------------------------------------------------------
// E4: weatherUpdate of the screensaver `tiles` (page screensaver5)

/** places of the screensaver, same numbers as ScreenSaverConst.tiles */
export const KNOB_SCREENSAVER_SLOTS = { favorit: 1, bottom: 5, indicator: 7, mainIcon: 1 } as const;

/** number of fields of `weatherUpdate`, always all of them */
export const KNOB_WEATHER_FIELD_COUNT = 86;
/** first field of the places and the two single fields of `weatherUpdate`, counted from 1 behind the command */
export const KNOB_WEATHER_FIELDS = {
    favorit: 1,
    bottom: 7,
    indicator: 37,
    /** long press mask: bit N-1 = indicator N, bits from 256 on have no meaning for the knob */
    longPressMask: 79,
    /** id of the picture in the middle, empty = none */
    image: 80,
    /** the item on top of the ring, never with an id; six empty fields = not configured, a clock stands there */
    mainIcon: 81,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// E5: event,rotate,<steps>

/** name of the event */
export const KNOB_ROTATE_METHOD = 'rotate';
/** the knob sends the sum of the steps at most this often */
export const KNOB_ROTATE_INTERVAL_MS = 250;

// ---------------------------------------------------------------------------------------------------------------
// pictures: <imageBase><id>.rgb

/** `imageBase` of a web panel, a route of the web server */
export const KNOB_WEB_IMAGE_BASE = '/knobimg/';
/** longest `imageBase` */
export const KNOB_IMAGE_BASE_MAX_LENGTH = 120;
/** extension of the picture files */
export const KNOB_IMAGE_EXTENSION = '.rgb';
/** allowed picture ids: `w-<name>-<8 hex>` (weather) and `u-<8 hex>` (own), hex = start of the SHA-256 of the file */
export const KNOB_IMAGE_ID_PATTERN = /^[a-z0-9-]{1,40}$/;

/** format of the picture files: header, then the pixels row by row from top left as R, G, B; numbers little endian */
export const KNOB_IMAGE = {
    width: 148,
    height: 132,
    bytesPerPixel: 3,
    headerBytes: 16,
    /** size of every file: 16 + 148 * 132 * 3 */
    fileBytes: 58_624,
    magic: 'KIMG',
    version: 1,
    /** RGB888 */
    format: 1,
} as const;

/** offsets of the header fields in bytes */
export const KNOB_IMAGE_HEADER = {
    /** 4 bytes ASCII */
    magic: 0,
    /** uint8 */
    version: 4,
    /** uint8 */
    format: 5,
    /** uint16 */
    width: 6,
    /** uint16 */
    height: 8,
    /** uint16, always 0 */
    reserved: 10,
    /** uint32, CRC32 (zlib) of the pixels */
    crc32: 12,
} as const;

/** picture of the screensaver: `none` or the id of an own picture; not set = weather picture of the favorit icon */
export type KnobImageSetting = 'none' | `u-${string}`;

/**
 * Type guard for the picture of the screensaver.
 *
 * @param value value to check
 * @returns true for `none` and the id of an own picture (`u-<8 hex>`)
 */
export function isKnobImageSetting(value: unknown): value is KnobImageSetting {
    return typeof value === 'string' && (value === 'none' || /^u-[0-9a-f]{8}$/.test(value));
}

/** the weather pictures of the adapter, file `templates/knob/<name>.rgb` */
export const KNOB_WEATHER_IMAGES = [
    'sonnig',
    'klare-nacht',
    'teilweise-bewoelkt',
    'teilweise-bewoelkt-nacht',
    'bewoelkt',
    'regen',
    'starkregen',
    'schauer',
    'gewitter',
    'gewitter-regen',
    'schnee',
    'schnee-stark',
    'schneeregen',
    'hagel',
    'nebel',
    'dunst',
    'wind',
    'tornado',
    'sonnenuntergang',
] as const;
export type KnobWeatherImage = (typeof KNOB_WEATHER_IMAGES)[number];

/** an icon of the favorit and its weather picture */
export interface KnobWeatherIcon {
    /** MDI name of the icon */
    icon: string;
    /** the character the adapter sends for it (icon_mapping.ts, a test keeps both equal) */
    glyph: string;
    image: KnobWeatherImage;
}

/** weather picture per icon; every other icon has none */
export const KNOB_WEATHER_ICONS: readonly KnobWeatherIcon[] = [
    { icon: 'weather-sunny', glyph: '\uE598', image: 'sonnig' },
    { icon: 'weather-sunny-alert', glyph: '\uEF36', image: 'sonnig' },
    { icon: 'white-balance-sunny', glyph: '\uE5A7', image: 'sonnig' },
    { icon: 'weather-night', glyph: '\uE593', image: 'klare-nacht' },
    { icon: 'moon-waning-crescent', glyph: '\uEF64', image: 'klare-nacht' },
    { icon: 'weather-moonset', glyph: '\uFD14', image: 'klare-nacht' },
    { icon: 'weather-moonset-up', glyph: '\uFD16', image: 'klare-nacht' },
    { icon: 'weather-moonset-down', glyph: '\uFD15', image: 'klare-nacht' },
    { icon: 'weather-partly-cloudy', glyph: '\uE594', image: 'teilweise-bewoelkt' },
    { icon: 'weather-night-partly-cloudy', glyph: '\uEF30', image: 'teilweise-bewoelkt-nacht' },
    { icon: 'weather-cloudy', glyph: '\uE58F', image: 'bewoelkt' },
    { icon: 'weather-cloudy-alert', glyph: '\uEF2E', image: 'bewoelkt' },
    { icon: 'weather-cloudy-arrow-right', glyph: '\uEE6D', image: 'bewoelkt' },
    { icon: 'weather-cloudy-clock', glyph: '\uF8F5', image: 'bewoelkt' },
    { icon: 'weather-sunny-off', glyph: '\uF4E3', image: 'bewoelkt' },
    { icon: 'weather-rainy', glyph: '\uE596', image: 'regen' },
    { icon: 'weather-pouring', glyph: '\uE595', image: 'starkregen' },
    { icon: 'weather-partly-rainy', glyph: '\uEF32', image: 'schauer' },
    { icon: 'weather-lightning', glyph: '\uE592', image: 'gewitter' },
    { icon: 'weather-partly-lightning', glyph: '\uEF31', image: 'gewitter' },
    { icon: 'weather-lightning-rainy', glyph: '\uE67D', image: 'gewitter-regen' },
    { icon: 'weather-snowy', glyph: '\uE597', image: 'schnee' },
    { icon: 'weather-partly-snowy', glyph: '\uEF33', image: 'schnee' },
    { icon: 'snowflake', glyph: '\uE716', image: 'schnee' },
    { icon: 'weather-snowy-heavy', glyph: '\uEF35', image: 'schnee-stark' },
    { icon: 'weather-snowy-rainy', glyph: '\uE67E', image: 'schneeregen' },
    { icon: 'weather-partly-snowy-rainy', glyph: '\uEF34', image: 'schneeregen' },
    { icon: 'weather-hail', glyph: '\uE591', image: 'hagel' },
    { icon: 'weather-fog', glyph: '\uE590', image: 'nebel' },
    { icon: 'weather-hazy', glyph: '\uEF2F', image: 'dunst' },
    { icon: 'weather-dust', glyph: '\uFB59', image: 'dunst' },
    { icon: 'weather-windy', glyph: '\uE59C', image: 'wind' },
    { icon: 'weather-windy-variant', glyph: '\uE59D', image: 'wind' },
    { icon: 'weather-tornado', glyph: '\uEF37', image: 'tornado' },
    { icon: 'weather-hurricane', glyph: '\uE897', image: 'tornado' },
    { icon: 'weather-hurricane-outline', glyph: '\uFC77', image: 'tornado' },
    { icon: 'weather-sunset', glyph: '\uE599', image: 'sonnenuntergang' },
    { icon: 'weather-sunset-up', glyph: '\uE59B', image: 'sonnenuntergang' },
    { icon: 'weather-sunset-down', glyph: '\uE59A', image: 'sonnenuntergang' },
];

const weatherImageByGlyph: ReadonlyMap<string, KnobWeatherImage> = new Map(
    KNOB_WEATHER_ICONS.map(({ glyph, image }): [string, KnobWeatherImage] => [glyph, image]),
);

/**
 * The weather picture of the shown icon. Compares the character, the name of the icon is already converted there.
 *
 * @param glyph icon field of the favorit without font suffix
 * @returns name of the picture, undefined for an icon without one
 */
export function knobWeatherImage(glyph: string): KnobWeatherImage | undefined {
    return weatherImageByGlyph.get(glyph);
}
