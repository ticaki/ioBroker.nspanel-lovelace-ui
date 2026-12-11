import type { ParseContext } from '../CardContract';
import { ENTITY_FIELDS, field, parseEntityList, toNumber } from '../../protocol/split';
import type { Entity6, PanelModel } from '../../protocol/types';
import { nextionFont, splitFontSuffix } from '../../protocol/fonts';

/**
 * The five layouts of the screensaver (`tiles` = pageType `screensaver5`). `standard` and `alternate` share the pageType
 * `screensaver` and are told apart by the number of entities of the `weatherUpdate`
 * (the adapter sends 5 for standard and 6 for alternate, see `Screensaver.update()`).
 */
export type ScreensaverLayout = 'standard' | 'alternate' | 'advanced' | 'easyview' | 'tiles';

/**
 * `color~background~tTime~timeAMPM~tDate~tMainText~tForecast1..4~tForecast1Val..4Val~bar~tMainTextAlt2~tTimeAdd`
 * - every field a RGB565 number, `undefined` when the field was missing (the text colour of
 * `dimmode` is used then).
 */
export interface ScreensaverColors {
    background: number | undefined;
    time: number | undefined;
    timeAmPm: number | undefined;
    date: number | undefined;
    mainText: number | undefined;
    forecast: (number | undefined)[];
    forecastVal: (number | undefined)[];
    bar: number | undefined;
    mainTextAlt2: number | undefined;
    timeAdd: number | undefined;
}

/** One of the two MR icons of `statusUpdate` */
export interface StatusIcon {
    /** glyph, may also contain plain text (e.g. `<glyph> 19.0°`) */
    icon: string;
    /** RGB565 */
    color: number;
    /** `1` in the font field: draw the icon larger */
    big: boolean;
}

export interface ScreensaverNotify {
    heading: string;
    text: string;
    /** field 3, RGB565 colour of the heading, `undefined` = not sent (the colour of the main text is used) */
    headColor?: number;
    /** field 4, RGB565 colour of the text, `undefined` = not sent (the colour of the main text is used) */
    textColor?: number;
    /** field 5, RGB565 background of the notification area, `undefined` = not sent (the page shows through) */
    background?: number;
    /** field 6, RGB565 second background: with field 5 both alternate every second, `undefined` = no blinking */
    blink?: number;
}

export interface ScreensaverModel {
    /** entities of the last `weatherUpdate`, in the order the adapter sends them */
    entities: Entity6[];
    /**
     * long press mask of the last `weatherUpdate` (screensaver2/screensaver5): bit (N-1) set = indicator N has a long
     * press, only these start it ({@link parseLongPressMask})
     */
    longPressMask: number;
    colors: ScreensaverColors | undefined;
    status: [StatusIcon, StatusIcon];
    /** field 7 of `statusUpdate` is `1`: the clock blinks red/white until the field is gone ({@link parseClockBlink}) */
    clockBlink: boolean;
    /** `undefined` = no notification shown */
    notify: ScreensaverNotify | undefined;
}

/** The entities of a `weatherUpdate` sorted into the areas of the screensaver */
export interface ScreensaverAreas {
    layout: ScreensaverLayout;
    favorit: Entity6 | undefined;
    left: Entity6[];
    bottom: Entity6[];
    alternate: Entity6 | undefined;
    indicator: Entity6[];
}

/** Number of entities per area of one layout */
export interface AreaSize {
    favorit: number;
    left: number;
    bottom: number;
    alternate: number;
    indicator: number;
}

/** Number of entities per area and layout on the eu panel (`ScreenSaverConst` of the adapter, key `eu`) */
export const AREA_SIZES: Record<ScreensaverLayout, AreaSize> = {
    standard: { favorit: 1, left: 0, bottom: 4, alternate: 0, indicator: 0 },
    alternate: { favorit: 1, left: 0, bottom: 3, alternate: 1, indicator: 0 },
    advanced: { favorit: 1, left: 3, bottom: 6, alternate: 0, indicator: 5 },
    easyview: { favorit: 1, left: 0, bottom: 3, alternate: 0, indicator: 0 },
    tiles: { favorit: 0, left: 0, bottom: 5, alternate: 0, indicator: 7 },
};

/**
 * The places that differ from {@link AREA_SIZES} per model - the same numbers as the other keys of
 * `ScreenSaverConst` in `src/lib/const/definition.ts` (see `doc/web-panel/SMARTPHONE.md`).
 */
const MODEL_AREA_SIZES: Partial<Record<PanelModel, Partial<Record<ScreensaverLayout, Partial<AreaSize>>>>> = {
    'us-p': {
        easyview: { bottom: 4 },
        tiles: { bottom: 4, indicator: 8 },
    },
    'web-l': {
        standard: { bottom: 6 },
        alternate: { bottom: 5 },
        advanced: { bottom: 8, indicator: 8, left: 3 },
        easyview: { bottom: 4 },
        tiles: { bottom: 7, indicator: 11 },
    },
    'web-p': {
        standard: { bottom: 8 },
        alternate: { bottom: 7 },
        advanced: { bottom: 8, indicator: 12, left: 4 },
        easyview: { bottom: 8 },
        tiles: { bottom: 8, indicator: 8 },
    },
};

/**
 * Number of entities per area of the layout on the given model.
 *
 * @param layout the screensaver layout
 * @param model the panel model
 */
export function areaSizes(layout: ScreensaverLayout, model: PanelModel): AreaSize {
    return { ...AREA_SIZES[layout], ...MODEL_AREA_SIZES[model]?.[layout] };
}

/**
 * Number of entities from which on a `weatherUpdate` of the pageType `screensaver` is the alternate
 * layout: the alternate layout sends favorit + bottom + an empty entity + the alternate entity
 * (eu: 1 + 3 + 2 = 6), the standard layout only favorit + bottom (eu: 1 + 4 = 5).
 *
 * @param model the panel model
 */
export function alternateEntityCount(model: PanelModel): number {
    const alt = areaSizes('alternate', model);
    return alt.favorit + alt.bottom + 1 + alt.alternate;
}

export function emptyStatusIcon(): StatusIcon {
    return { icon: '', color: 65535, big: false };
}

export function initial(): ScreensaverModel {
    return {
        entities: [],
        longPressMask: 0,
        colors: undefined,
        status: [emptyStatusIcon(), emptyStatusIcon()],
        clockBlink: false,
        notify: undefined,
    };
}

/** The real display ignores `entityUpd` on the screensaver, so does this module */
export function parseEntityUpd(_args: string[], prev: ScreensaverModel, _ctx: ParseContext): ScreensaverModel {
    return prev;
}

/** `weatherUpdate~[entity]~[entity]~…[~mask]` - the entities, without the long press mask behind them */
export function parseWeatherUpdate(args: string[]): Entity6[] {
    return parseEntityList(args.slice(0, args.length - (args.length % ENTITY_FIELDS)), 0);
}

/**
 * The long press mask behind the last entity of `weatherUpdate` (screensaver2/screensaver5, like the TFT 6.2.0):
 * decimal, bit (N-1) for indicator N. Missing or empty: 0 - no indicator starts a long press.
 *
 * @param args the fields after `weatherUpdate`
 */
export function parseLongPressMask(args: string[]): number {
    if (args.length % ENTITY_FIELDS !== 1) {
        return 0;
    }
    const mask = toNumber(args[args.length - 1], 0);
    return Number.isInteger(mask) && mask > 0 ? mask : 0;
}

/**
 * The bit of the long press mask that switches the indicators of the tiles layout (screensaver5) to icon on top + text
 * below (`Screensaver.indicatorTextBit` of the adapter): bit 8 (256) behind the 8 indicator bits of the HMIs, on a
 * model with more indicators (web-l: 11) the first bit behind theirs.
 *
 * @param indicators number of indicator slots of the model
 */
export function indicatorTextBit(indicators: number): number {
    return 2 ** Math.max(8, indicators);
}

/**
 * true when the long press mask asks for the text layout of the indicators ({@link indicatorTextBit}) - the adapter
 * sets the bit as soon as one indicator of the text slots shows a text, also when the text is empty right now.
 *
 * @param mask the long press mask of the last `weatherUpdate`
 * @param indicators number of indicator slots of the model
 */
export function indicatorTextLayout(mask: number, indicators: number): boolean {
    const bit = indicatorTextBit(indicators);
    return Math.floor(mask / bit) % 2 === 1;
}

/**
 * Which colour of the bottom values (`color~` 10..13, {@link ScreensaverColors.forecastVal}) the text below an
 * indicator takes, like the HMI (`f<n>Txt.pco = e<m>Val.pco`, HMI/tools/screensaver5_indicator_text.py): landscape
 * f1..f5 -> e1..e5Val, e5Val shares colour 13 with e4Val (web-l: the further top row indicators as well); portrait
 * f1..f4 and f5..f8 -> e1..e4Val of the same column.
 *
 * @param index 0-based index of the indicator
 * @param portrait portrait model (us-p, web-p, 4 columns)
 * @returns index into `forecastVal` (0..3)
 */
export function indicatorTextColorIndex(index: number, portrait: boolean): number {
    return portrait ? index % 4 : Math.min(index, 3);
}

/**
 * A colour field of `color~…`: number or `undefined` when missing or not numeric.
 *
 * @param fields the args of `color`
 * @param index index of the field
 */
function colorField(fields: readonly string[], index: number): number | undefined {
    const raw = fields[index];
    if (raw === undefined || raw === '') {
        return undefined;
    }
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
}

/** `color~background~tTime~timeAMPM~tDate~tMainText~tForecast1~…~tForecast4Val~bar~tMainTextAlt2~tTimeAdd` */
export function parseColor(args: string[]): ScreensaverColors {
    return {
        background: colorField(args, 0),
        time: colorField(args, 1),
        timeAmPm: colorField(args, 2),
        date: colorField(args, 3),
        mainText: colorField(args, 4),
        forecast: [colorField(args, 5), colorField(args, 6), colorField(args, 7), colorField(args, 8)],
        forecastVal: [colorField(args, 9), colorField(args, 10), colorField(args, 11), colorField(args, 12)],
        bar: colorField(args, 13),
        mainTextAlt2: colorField(args, 14),
        timeAdd: colorField(args, 15),
    };
}

/** `statusUpdate~icon1~icon1Color~icon2~icon2Color~icon1Font~icon2Font[~clockBlink]` (font `1` = big icon) */
export function parseStatusUpdate(args: string[]): [StatusIcon, StatusIcon] {
    return [
        { icon: field(args, 0), color: toNumber(args[1], 65535), big: field(args, 4) === '1' },
        { icon: field(args, 2), color: toNumber(args[3], 65535), big: field(args, 5) === '1' },
    ];
}

/**
 * Field 7 of `statusUpdate` (behind the font fields, TFT 6.2.0 and web panels): `1` lets the clock blink red/white,
 * anything else (empty, `0`, missing) ends it.
 *
 * @param args the fields after `statusUpdate`
 */
export function parseClockBlink(args: string[]): boolean {
    return field(args, 6) === '1';
}

/**
 * `notify~heading~text~headColor~textColor~background` (colours RGB565, an empty or missing field is not set); heading
 * and text empty = clear the notification. Line breaks of the text (`\r\n`) are kept.
 */
export function parseNotify(args: string[]): ScreensaverNotify | undefined {
    const heading = field(args, 0);
    const text = field(args, 1).replace(/\r\n?/g, '\n');
    if (heading === '' && text === '') {
        return undefined;
    }
    const result: ScreensaverNotify = { heading, text };
    const headColor = colorField(args, 2);
    const textColor = colorField(args, 3);
    const background = colorField(args, 4);
    const blink = colorField(args, 5);
    if (headColor !== undefined) {
        result.headColor = headColor;
    }
    if (textColor !== undefined) {
        result.textColor = textColor;
    }
    if (background !== undefined) {
        result.background = background;
        // the HMI reads field 6 only with field 5
        if (blink !== undefined) {
            result.blink = blink;
        }
    }
    return result;
}

export function handleCommand(
    cmd: string,
    args: string[],
    prev: ScreensaverModel,
    _ctx: ParseContext,
): ScreensaverModel | undefined {
    switch (cmd) {
        case 'weatherUpdate':
            return { ...prev, entities: parseWeatherUpdate(args), longPressMask: parseLongPressMask(args) };
        case 'color':
            return { ...prev, colors: parseColor(args) };
        case 'statusUpdate':
            return { ...prev, status: parseStatusUpdate(args), clockBlink: parseClockBlink(args) };
        case 'notify':
            return { ...prev, notify: parseNotify(args) };
        default:
            return undefined;
    }
}

/**
 * The layout of the page: `screensaver2` = advanced, `screensaver3` = easyview, `screensaver5` = tiles, `screensaver`
 * = alternate when the `weatherUpdate` carried 6 entities, standard otherwise.
 *
 * The number of entities depends on the model (see {@link alternateEntityCount}).
 *
 * @param pageType the active pageType
 * @param entities the entities of the last `weatherUpdate`
 * @param model the panel model, `eu` when omitted
 */
export function layoutOf(pageType: string, entities: readonly Entity6[], model: PanelModel = 'eu'): ScreensaverLayout {
    switch (pageType) {
        case 'screensaver2':
            return 'advanced';
        case 'screensaver3':
            return 'easyview';
        case 'screensaver5':
            return 'tiles';
        default:
            return entities.length >= alternateEntityCount(model) ? 'alternate' : 'standard';
    }
}

/**
 * Number of bottom entities of the layout on the given model (e.g. EasyView: 3 on eu, 4 on `us-p`).
 *
 * @param layout the screensaver layout
 * @param model the panel model
 */
export function bottomCount(layout: ScreensaverLayout, model: PanelModel): number {
    return areaSizes(layout, model).bottom;
}

/**
 * Sorts the entities of a `weatherUpdate` into the areas. The adapter concatenates
 * favorit, left, bottom, alternate (with a leading empty entity) and indicator.
 *
 * @param pageType the active pageType
 * @param entities the entities of the last `weatherUpdate`
 * @param model the panel model: the number of entities per area depends on it ({@link areaSizes})
 */
export function splitAreas(pageType: string, entities: readonly Entity6[], model: PanelModel): ScreensaverAreas {
    const layout = layoutOf(pageType, entities, model);
    const sizes = areaSizes(layout, model);
    let i = 0;
    const take = (n: number): Entity6[] => {
        const slice = entities.slice(i, i + n);
        i += n;
        return slice;
    };
    const favorit = take(sizes.favorit)[0];
    const left = take(sizes.left);
    const bottomEntities = take(sizes.bottom);
    // alternate: one empty entity in front of the alternate entity
    const alternate = sizes.alternate > 0 ? take(1 + sizes.alternate)[1] : undefined;
    const indicator = take(sizes.indicator);
    return { layout, favorit, left, bottom: bottomEntities, alternate, indicator };
}

/** `true` when the entity shows nothing (no icon, no name, no value) */
/**
 * Size of an indicator icon of the tiles layout (screensaver5): an icon with `¬<n>` (admin field "icon font") is
 * drawn in that font, scaled from the size the card uses for the font of the HMI field. Without suffix the size
 * stays. The bottom icons of the HMI have no font code.
 *
 * @param icon the icon field as the adapter sends it
 * @param size size of the icon in the font of the HMI field
 * @param fieldFont font of the HMI field (indicators 4)
 */
export function tilesIconSize(icon: string, size: number, fieldFont: number): number {
    const { font } = splitFontSuffix(icon);
    if (font === undefined || font === fieldFont) {
        return size;
    }
    return Math.round((size * nextionFont(font, fieldFont).iconSize) / nextionFont(fieldFont, fieldFont).iconSize);
}

export function isBlankEntity(entity: Entity6 | undefined): boolean {
    return !entity || (entity.icon === '' && entity.displayName === '' && entity.optionalValue === '');
}

/** Splits `HH:MM` / `HH:MM PM` into the time and the optional AM/PM suffix */
export function splitTime(time: string): { time: string; ampm: string } {
    const idx = time.indexOf(' ');
    if (idx === -1) {
        return { time, ampm: '' };
    }
    return { time: time.slice(0, idx), ampm: time.slice(idx + 1).trim() };
}
