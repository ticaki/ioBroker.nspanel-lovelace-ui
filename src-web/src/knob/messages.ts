/**
 * Messages of the adapter for the knob: the fields of the NSPanel messages plus the extensions of
 * `src/lib/types/knob.ts` (two colors, mask of the second functions, favorit and picture, `knobCfg`).
 * Pure functions, the state is kept by the {@link KnobEngine}.
 */
import {
    clampKnobAcceleration,
    KNOB_ACCELERATION_DEFAULT,
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_ALARM_CODE,
    KNOB_ALARM_FIELDS,
    isKnobMode,
    KNOB_CFG_FIELDS,
    KNOB_CFG_MODE,
    KNOB_IMAGE_BASE_MAX_LENGTH,
    KNOB_IMAGE_ID_PATTERN,
    isKnobChartCard,
    isKnobListCard,
    KNOB_ITEM_FIELDS,
    KNOB_ITEMS_FIRST_FIELD,
    KNOB_MAX_ITEMS,
    KNOB_MODES,
    KNOB_NAVIGATION_FIELDS,
    KNOB_SCREENSAVER_SLOTS,
    KNOB_SECOND_FUNCTION_FIELD,
    KNOB_TEXT_SEPARATOR,
    KNOB_TEXTS,
    KNOB_WEATHER_FIELDS,
    knobHasSecondFunction,
    type KnobAlarmResult,
    type KnobChart,
    type KnobListEntry,
    type KnobListKind,
    type KnobMedia,
    type KnobMode,
    knobNumberField,
    type KnobAlarmInput,
    type KnobSaverKind,
    type KnobText,
    type KnobZenithValue,
    parseKnobChart,
    parseKnobColors,
    parseKnobListPart,
    parseKnobMedia,
    parseKnobAlarmInput,
    parseKnobSaverKind,
    parseKnobSelectPart,
    parseKnobWeatherExtension,
} from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import { field, toNumber } from '../protocol/split';
import { COLORS, mixColor, type RGB } from './colors';
import { type KnobNavigation, parseKnobNavigation } from './navigation';
import type { ListPart } from './listStore';
import type { KnobPopupName } from './popups';

/** what an entry does, the types of the protocol grouped by behaviour */
export type KnobItemKind = 'text' | 'light' | 'switch' | 'button' | 'fan' | 'number' | 'shutter' | 'select' | 'timer';

/** the popup of an entry besides the one of a light */
const POPUPS: Readonly<Record<string, KnobPopupName>> = {
    fan: 'popupFan',
    input_sel: 'popupInSel',
    number: 'popupSlider',
    shutter: 'popupShutter',
    shutter2: 'popupShutter2',
    timer: 'popupTimer',
};

const KINDS: Readonly<Record<string, KnobItemKind>> = {
    light: 'light',
    light2: 'light',
    switch: 'switch',
    button: 'button',
    fan: 'fan',
    number: 'number',
    shutter: 'shutter',
    shutter2: 'shutter',
    input_sel: 'select',
    timer: 'timer',
};

export interface KnobItem {
    kind: KnobItemKind;
    id: string;
    /** icon character or, as on the NSPanel, a short text instead of it */
    icon: string;
    /** color, with two colors the one of the lower end */
    color: RGB;
    /** color of the upper end, only with two colors */
    top?: RGB;
    name: string;
    value: string;
    /** a double click does something else than a click */
    second: boolean;
    /** the popup it opens, besides the one of a light */
    popup?: KnobPopupName;
}

/** what the knob draws for a card */
export type KnobView = 'ring' | 'list' | 'thermo' | 'media' | 'chart' | 'qr' | 'alarm' | 'notice';

/** what one `entityUpd` of a list page says about the list, the entries as the knob draws them */
export interface KnobListContent extends ListPart<KnobItem> {
    /** roller or ellipse, field 136 */
    kind: KnobListKind;
}

/** blurred picture that stands for a page until its content arrives, order of `assets/placeholders.webp` */
export type KnobPlaceholder =
    | 'grid'
    | 'thermo'
    | 'media'
    | 'chart'
    | 'shutter'
    | 'unknown'
    | 'list'
    | 'ellipse'
    | 'bar'
    | 'line'
    | 'alarm';
/** the pictures in the order of the firmware; `chart` is the pie, `alarm` the safe */
export const KNOB_PLACEHOLDERS: readonly KnobPlaceholder[] = [
    'grid',
    'thermo',
    'media',
    'chart',
    'shutter',
    'unknown',
    'list',
    'ellipse',
    'bar',
    'line',
    'alarm',
];

export interface KnobHeatLine {
    icon: string;
    color: RGB;
    /** measured value in tenths, undefined without a value */
    tenths: number | undefined;
    text: string;
}

export interface KnobHeat {
    id: string;
    /** tenths of a degree */
    set: number;
    low: number;
    high: number;
    step: number;
    unit: string;
    mode: string;
    off: boolean;
    lines: readonly [KnobHeatLine, KnobHeatLine];
}

/** `entityUpd` of `cardQR` */
export interface KnobQr {
    /** text of the code */
    text: string;
    /** the entry that is the password, undefined = there is none */
    password: KnobItem | undefined;
}

/** `entityUpd` of `cardAlarm`, alarm and unlock: fields 14 to 26 as on the NSPanel, 30 to 32 only for a knob */
export interface KnobAlarm {
    /** goes back in every event */
    id: string;
    /** what the code can do, `U1` = open the door, `A…` = arm, `D…` = disarm */
    actions: readonly { text: string; action: string }[];
    /** the first text without an action */
    hint: string;
    /** character of the icon font, empty = none */
    icon: string;
    color: RGB;
    /** digits can be entered (field 25) */
    keys: boolean;
    /** the icon blinks (field 26) */
    blinks: boolean;
    /** field 30 exists, the lockout does not have to be read from the text */
    exact: boolean;
    /** the adapter fills the fields 30 to 32 */
    complete: boolean;
    /** seconds of the lockout, 0 = none */
    lockSeconds: number;
    /** undefined = unknown */
    codeNeeded: boolean | undefined;
    /** result of the last input, undefined = the message names none */
    result: KnobAlarmResult | undefined;
}

export const EMPTY_ALARM: KnobAlarm = {
    id: '',
    actions: [],
    hint: '',
    icon: '',
    color: COLORS.white,
    keys: false,
    blinks: false,
    exact: false,
    complete: false,
    lockSeconds: 0,
    codeNeeded: undefined,
    result: undefined,
};

export interface KnobPage {
    card: string;
    view: KnobView;
    title: string;
    left: KnobNavigation;
    right: KnobNavigation;
    /** without the empty places */
    items: readonly KnobItem[];
    heat: KnobHeat;
    /** the media page: fields 14 to 62 */
    media: KnobMedia;
    /** a list page: the part of the list this message carries, the store is kept by the engine */
    list: KnobListContent | undefined;
    /** a chart page: bars, line or pie */
    chart: KnobChart | undefined;
    /** a QR page, `items` are its entries */
    qr: KnobQr | undefined;
    /** the alarm or unlock page */
    alarm: KnobAlarm;
}

export interface KnobSaver {
    /** only in the middle: picture and value */
    favorit: KnobItem | undefined;
    /** place 0 of the ring, undefined = not configured */
    mainIcon: KnobItem | undefined;
    items: readonly KnobItem[];
    /** id of the picture, empty = none */
    picture: string;
    /** analog clock: the value of the main icon for the rim, undefined = none */
    zenith: KnobZenithValue | undefined;
    /** analog clock: decimals of the step, the ones of a value set here */
    stepDecimals: number;
    /** analog clock: text of the date window, empty = none */
    dateWindow: string;
}

/** `entityUpdateDetail` of popupLight */
export interface KnobLightDetail {
    id: string;
    color: RGB | undefined;
    /** undefined = no switch */
    on: boolean | undefined;
    /** 0-100, undefined = no dimmer */
    brightness: number | undefined;
    /** 0 cold - 100 warm, undefined = no color temperature */
    white: number | undefined;
    /** the color can be set */
    tint: boolean;
}

export interface KnobNoteButton {
    text: string;
    /** the big message has an icon instead of a text */
    icon: string;
    color: RGB;
    /** the action is `button<number>`: 1 left, 2 middle, 3 right */
    number: number;
}

/**
 * Looks of a message: `text` = like the headline, `icon` = the same with the icon above, `large` = popupNotify3, a big
 * icon in the middle and one curved line of text at a time, `signal` = popupNotify4, the whole display in one color.
 */
export type KnobNoteLook = 'text' | 'icon' | 'large' | 'signal';

/** `entityUpdateDetail` of popupNotify, popupNotify3 and popupNotify4 */
export interface KnobNote {
    id: string;
    look: KnobNoteLook;
    heading: string;
    headingColor: RGB;
    buttons: readonly KnobNoteButton[];
    text: string;
    textColor: RGB;
    /** 0 = stays until it is answered */
    seconds: number;
    icon: string;
    color: RGB;
    /** the icon blinks between `color` and this one */
    color2: RGB | undefined;
    /** `signal` only: the colors of the whole display, they take turns every second; one = no change */
    grounds?: readonly [RGB, ...RGB[]];
}

/** `notify` on the screensaver */
export interface KnobNews {
    heading: string;
    text: string;
    headingColor: RGB;
    textColor: RGB;
    ground: RGB;
    /** the rim blinks */
    ground2: RGB | undefined;
}

export interface KnobSettings {
    mode: KnobMode;
    /** the timeout never leads to the screensaver, it only dims the page */
    manualScreensaver: boolean;
    /** seconds, 0 = never */
    focusTimeout: number;
    /** fast turning sets a value in bigger steps: 0 = never, up to 100 */
    acceleration: number;
    /** the screensaver the adapter wants, the engine takes it over between two screensavers */
    saverKind: KnobSaverKind;
    /** how a code is entered on the alarm page */
    alarmInput: KnobAlarmInput;
    /** start of the picture addresses, empty = no pictures */
    imageBase: string;
    texts: Readonly<Record<KnobText, string>>;
}

/** used until the adapter sends `knobCfg`, the texts are the ones of the firmware */
export const KNOB_SETTINGS_DEFAULT: KnobSettings = {
    mode: 'focus',
    manualScreensaver: false,
    focusTimeout: 30,
    acceleration: KNOB_ACCELERATION_DEFAULT,
    saverKind: 'ring',
    alarmInput: KNOB_ALARM_INPUT_DEFAULT,
    imageBase: '',
    texts: {
        on: 'On',
        off: 'Off',
        close: 'Close',
        whiteTone: 'White',
        color: 'Color',
        saturation: 'Saturation',
        brightness: 'Brightness',
        notDisplayable: 'Not available here',
        noAnswer: 'No answer',
        up: 'Up',
        stop: 'Stop',
        down: 'Down',
        position: 'Position',
        tilt: 'Slats',
        time: 'Time',
        level: 'Level',
        noTitle: 'No title',
        volume: 'Volume',
        previous: 'Previous',
        next: 'Next',
        pause: 'Pause',
        play: 'Play',
        shuffle: 'Shuffle',
        noEntries: 'No entries',
        noData: 'No data',
        monday: 'Mo',
        tuesday: 'Tu',
        wednesday: 'We',
        thursday: 'Th',
        friday: 'Fr',
        saturday: 'Sa',
        sunday: 'Su',
        open: 'Open',
        wrong: 'Wrong',
        locked: 'locked',
        deleted: 'deleted',
        delete: 'Delete',
        options: 'Options',
        codeMissing: 'Code missing',
    },
};

/**
 * A single character of the icon font of the adapter. A longer text or an ordinary character in an icon field is
 * drawn as text.
 *
 * @param text the icon field
 */
export function isIconGlyph(text: string): boolean {
    return /^[\uE000-\uFDFF]$/u.test(text);
}

/** cuts the font suffix `¬<n>`, line breaks become blanks */
export function cleanText(text: string): string {
    return text
        .replace(/¬\d$/, '')
        .replace(/[\r\n ]+/g, ' ')
        .trimEnd();
}

function color(text: string, fallback = 65_535): RGB {
    return color565ToRgb(toNumber(text, fallback));
}

/**
 * The fields of a message by the numbers of the interface document: 1 is the first field behind the command.
 */
class Fields {
    constructor(private readonly args: readonly string[]) {}
    text(n: number): string {
        return field(this.args, n - 1);
    }
    clean(n: number): string {
        return cleanText(this.text(n));
    }
    number(n: number, fallback = 0): number {
        return toNumber(this.args[n - 1], fallback);
    }
    has(n: number): boolean {
        const text = this.text(n);
        return text !== '' && text !== 'disable';
    }
}

function isEmptyPlace(f: Fields, at: number): boolean {
    const [type, id, icon] = [f.text(at), f.text(at + 1), f.text(at + 2)];
    return (type === '' && id === '' && icon === '') || type === 'delete' || id === 'delete';
}

function readItem(f: Fields, at: number, second = false): KnobItem {
    const colors = parseKnobColors(f.text(at + 3));
    const item: KnobItem = {
        kind: KINDS[f.text(at)] ?? 'text',
        id: f.text(at + 1),
        icon: f.clean(at + 2),
        color: colors ? color565ToRgb(colors.bottom) : COLORS.white,
        name: f.clean(at + 4),
        value: f.clean(at + 5),
        second,
    };
    if (colors?.top !== undefined) {
        item.top = color565ToRgb(colors.top);
    }
    const popup = POPUPS[f.text(at)];
    if (popup) {
        item.popup = popup;
    }
    return item;
}

/** one color for the text and the light that belong to an entry */
export function accentColor(item: KnobItem): RGB {
    return item.top ? mixColor(item.color, item.top, 0.5) : item.color;
}

/** switched on: the value is `1` */
export function isOn(item: KnobItem): boolean {
    return item.value === '1';
}

/** entries whose value is only on or off */
export function isToggle(item: KnobItem): boolean {
    return item.kind === 'light' || item.kind === 'switch' || item.kind === 'fan';
}

/**
 * What stands below the name of an entry of a list: `On` or `Off` for what is switched, the value of a number, nothing
 * for a shutter, otherwise the text as it came. Empty = the entry has no second line.
 *
 * @param item the entry
 * @param on text for a switched on entry
 * @param off text for a switched off one
 */
export function listValue(item: KnobItem, on: string, off: string): string {
    if (isToggle(item)) {
        return item.value === '' ? '' : isOn(item) ? on : off;
    }
    if (item.kind === 'shutter') {
        return '';
    }
    return item.kind === 'number' ? (item.value.split('|')[0] ?? '') : item.value;
}

/** the ring shows these cards, nothing tells them apart */
function isRingCard(card: string): boolean {
    return card.startsWith('cardGrid');
}

/** an entry of a list page as the knob keeps it */
function listItem(entry: KnobListEntry): KnobItem {
    const colors = parseKnobColors(entry.color);
    const item: KnobItem = {
        kind: KINDS[entry.type] ?? 'text',
        id: entry.id,
        icon: cleanText(entry.icon),
        color: colors ? color565ToRgb(colors.bottom) : COLORS.white,
        name: cleanText(entry.name),
        value: cleanText(entry.value),
        second: entry.secondFunction,
    };
    if (colors?.top !== undefined) {
        item.top = color565ToRgb(colors.top);
    }
    const popup = POPUPS[entry.type];
    if (popup) {
        item.popup = popup;
    }
    return item;
}

/**
 * The list of an `entityUpd` of `cardEntities` and `cardSchedule`: 20 places like the grid, the mask in field 134,
 * behind it the position `<first>?<total>` (field 135) and the kind (field 136).
 *
 * @param args fields behind `entityUpd`
 */
function readList(args: readonly string[]): KnobListContent {
    const part = parseKnobListPart(['entityUpd', ...args]);
    return {
        kind: part.kind,
        valid: part.valid,
        total: part.total,
        entries: part.entries.map(({ index, entry }) => ({ index, value: listItem(entry) })),
    };
}

/** `entityUpdateDetail2` of the selection popup: one part of its list */
export interface KnobSelection extends ListPart<string> {
    id: string;
    /** accent color of the popup */
    color: RGB;
    headline: string;
    /** number of the active entry in the whole list, undefined = none */
    active: number | undefined;
}

/**
 * `entityUpdateDetail2` of `popupInSel`: id, color, headline, the entries of this part, the number of the active entry
 * (field 7) and the position `<first>?<total>` (field 8).
 *
 * @param args fields behind `entityUpdateDetail2`
 */
export function parseSelection(args: readonly string[]): KnobSelection {
    const part = parseKnobSelectPart(['entityUpdateDetail2', ...args]);
    return {
        id: part.id,
        color: color(part.color),
        headline: cleanText(part.headline),
        active: part.active,
        valid: part.valid,
        total: part.total,
        entries: part.entries.map(({ index, text }) => ({ index, value: cleanText(text) })),
    };
}

/**
 * The stand-in of a page type, as the firmware chooses it (`placeholderOf()` in `nlui_model.h`).
 *
 * @param card name of the card as in `pageType`
 * @param ellipse a list that is drawn as an ellipse; only the page list knows that before the content is there
 * @returns the picture; `unknown` for everything the knob has no picture for (`cardPower`, `cardQR`, the
 *          screensaver as a target)
 */
export function placeholderOf(card: string, ellipse = false): KnobPlaceholder {
    if (isKnobListCard(card)) {
        return ellipse ? 'ellipse' : 'list';
    }
    if (isRingCard(card)) {
        return 'grid';
    }
    if (card.startsWith('cardThermo')) {
        return 'thermo';
    }
    if (card === 'cardMedia') {
        return 'media';
    }
    if (card === 'cardAlarm') {
        return 'alarm';
    }
    if (card === 'cardChart') {
        return 'bar';
    }
    if (card === 'cardLChart') {
        return 'line';
    }
    return isKnobChartCard(card) ? 'chart' : 'unknown';
}

/** tenths as `21,5`, always with a comma like the device */
export function tenthsText(tenths: number): string {
    const v = Math.abs(tenths);
    return `${tenths < 0 ? '-' : ''}${Math.floor(v / 10)},${v % 10}`;
}

function readHeatLine(f: Fields, at: number): KnobHeatLine {
    // three places: icon, value times ten, unit - each of them in the icon field
    const colors = parseKnobColors(f.text(at + 3));
    const icon = f.text(at + 2);
    const value = Number.parseFloat(f.text(at + 8));
    const unit = f.clean(at + 14);
    const line: KnobHeatLine = {
        icon: isIconGlyph(icon) ? icon : '',
        color: colors ? color565ToRgb(colors.bottom) : COLORS.white,
        tenths: undefined,
        text: '',
    };
    if (Number.isFinite(value)) {
        const tenths = Math.round(value);
        line.tenths = tenths;
        const number = tenths % 10 === 0 && unit.startsWith('%') ? String(tenths / 10) : tenthsText(tenths);
        line.text = unit ? `${number} ${unit}` : number;
    }
    return line;
}

function readHeat(f: Fields): KnobHeat {
    const low = f.number(16);
    return {
        id: f.text(14),
        set: Math.round(f.number(15)),
        low,
        high: Math.max(low + 1, f.number(17, 300)),
        step: Math.max(1, Math.round(f.number(18, 5))),
        unit: f.clean(19),
        mode: f.clean(59),
        off: f.text(62) === '0',
        lines: [readHeatLine(f, 21), readHeatLine(f, 39)],
    };
}

/** text of the code of cardQR, behind it its two entries: always the text, then the password or the switch */
const QR_TEXT_FIELD = 14;
const QR_ITEM_FIELDS = [15, 21] as const;

/**
 * Entries and code of `cardQR`. An entry without name and value is none (free text, network without a password), a
 * hidden password has a name only - the same as on the HMI.
 */
function readQr(f: Fields): { qr: KnobQr; items: KnobItem[] } {
    const items: KnobItem[] = [];
    let password: KnobItem | undefined;
    for (const at of QR_ITEM_FIELDS) {
        const type = f.text(at);
        if (type === '' || type === 'disabled' || type === 'delete') {
            continue;
        }
        // blanks belong to the name of a network and to a password
        const item = { ...readItem(f, at), value: f.text(at + 5) };
        if (item.kind !== 'switch' && item.name === '' && item.value === '') {
            continue;
        }
        if (at === QR_ITEM_FIELDS[1] && item.kind !== 'switch') {
            password = item;
        }
        items.push(item);
    }
    return { qr: { text: f.text(QR_TEXT_FIELD), password }, items };
}

/** fields of `cardAlarm`: four pairs of text and action from 15 on */
const ALARM_FIELDS = { id: 14, actions: 15, pairs: 4, icon: 23, color: 24, keys: 25, blinks: 26 } as const;

/** the seconds in a text like `8 s`, 0 = there are none */
function secondsIn(text: string): number {
    return Number(/(?<!\d)(\d{1,6}) *s(?![\p{L}\d])/u.exec(text)?.[1] ?? 0);
}

function readAlarm(f: Fields, count: number): KnobAlarm {
    const { id, actions: first, pairs, icon, color: colorField, keys, blinks } = ALARM_FIELDS;
    const { lockSeconds, codeRequired, result } = KNOB_ALARM_FIELDS;
    const all = Array.from({ length: pairs }, (_, i) => ({
        text: f.clean(first + 2 * i).trimStart(),
        action: f.text(first + 1 + 2 * i),
    })).filter(({ text }) => text !== '');
    const actions = all.filter(({ action }) => action !== '');
    const hints = all.filter(({ action }) => action === '').map(({ text }) => text);
    const exact = count >= lockSeconds;
    const open = f.text(keys) !== 'disable';
    // an older adapter names the lockout in the text only; where something can be entered there is none
    const told = actions.length || open ? 0 : (hints.map(secondsIn).find(seconds => seconds > 0) ?? 0);
    const answer = f.text(result);
    const need = f.text(codeRequired);
    return {
        id: f.text(id),
        actions,
        hint: hints[0] ?? '',
        icon: isIconGlyph(f.text(icon)) ? f.text(icon) : '',
        color: f.text(colorField) === '' ? COLORS.white : color(f.text(colorField)),
        keys: open,
        blinks: f.text(blinks) === 'enable',
        exact,
        complete: [lockSeconds, codeRequired, result].some(n => f.text(n) !== ''),
        lockSeconds: exact ? Math.max(0, Math.trunc(f.number(lockSeconds))) : told,
        codeNeeded: need === KNOB_ALARM_CODE.required ? true : need === KNOB_ALARM_CODE.none ? false : undefined,
        result: answer === 'ok' || answer === 'fail' ? answer : undefined,
    };
}

/** first field and number of the entries of cardThermo2 */
const HEAT_ITEMS_FIRST_FIELD = 63;
const HEAT_MAX_ITEMS = 9;

/**
 * `entityUpd` of any card.
 *
 * @param card page type of the card
 * @param args fields behind `entityUpd`
 */
export function parsePage(card: string, args: readonly string[]): KnobPage {
    const f = new Fields(args);
    const view: KnobView = isRingCard(card)
        ? 'ring'
        : isKnobListCard(card)
          ? 'list'
          : card === 'cardThermo2'
            ? 'thermo'
            : card === 'cardMedia'
              ? 'media'
              : isKnobChartCard(card)
                ? 'chart'
                : card === 'cardQR'
                  ? 'qr'
                  : card === 'cardAlarm'
                    ? 'alarm'
                    : 'notice';
    const qr = view === 'qr' ? readQr(f) : undefined;
    const items: KnobItem[] = qr?.items ?? [];
    if (view === 'ring' || view === 'thermo') {
        const ring = view === 'ring';
        const first = ring ? KNOB_ITEMS_FIRST_FIELD : HEAT_ITEMS_FIRST_FIELD;
        const mask = ring ? f.number(KNOB_SECOND_FUNCTION_FIELD) : 0;
        for (let k = 0; k < (ring ? KNOB_MAX_ITEMS : HEAT_MAX_ITEMS); k++) {
            const at = first + KNOB_ITEM_FIELDS * k;
            if (!isEmptyPlace(f, at)) {
                const item = readItem(f, at);
                // cardThermo2 has no mask
                item.second = ring
                    ? knobHasSecondFunction(mask, k)
                    : item.kind === 'light' || item.kind === 'fan' || item.kind === 'number';
                items.push(item);
            }
        }
    }
    return {
        card,
        view,
        title: f.clean(1),
        left: parseKnobNavigation(args, KNOB_NAVIGATION_FIELDS.left - 1),
        right: parseKnobNavigation(args, KNOB_NAVIGATION_FIELDS.right - 1),
        items,
        heat: readHeat(f),
        media: parseKnobMedia(['entityUpd', ...args].map((text, n) => (n === 15 || n === 17 ? cleanText(text) : text))),
        list: view === 'list' ? readList(args) : undefined,
        chart:
            view === 'chart'
                ? parseKnobChart(
                      card,
                      ['entityUpd', ...args].map((t, n) => (n >= 15 ? cleanText(t) : t)),
                  )
                : undefined,
        qr: qr?.qr,
        alarm: view === 'alarm' ? readAlarm(f, args.length) : EMPTY_ALARM,
    };
}

export const EMPTY_PAGE: KnobPage = parsePage('', []);
export const EMPTY_SAVER: KnobSaver = {
    favorit: undefined,
    mainIcon: undefined,
    items: [],
    picture: '',
    zenith: undefined,
    stepDecimals: 0,
    dateWindow: '',
};

/** decimals of a number as it stands in a field, without zeros at the end */
function decimalsOf(value: number): number {
    const text = knobNumberField(value);
    const point = text.indexOf('.');
    return point < 0 ? 0 : text.length - point - 1;
}

/** the value of the main icon like the firmware keeps it: a number always inside of its range */
function readZenith(zenith: KnobZenithValue | undefined): KnobZenithValue | undefined {
    return zenith?.kind === 'number'
        ? { ...zenith, value: Math.min(zenith.max, Math.max(zenith.min, zenith.value)) }
        : zenith;
}

/**
 * `weatherUpdate` of the screensaver `tiles`: favorit, 5 entries, 7 indicators, mask, id of the picture, main icon. For
 * the analog clock behind them the value of the main icon and the date window (fields 88 to 96).
 */
export function parseSaver(args: readonly string[]): KnobSaver {
    const f = new Fields(args);
    const mask = f.number(KNOB_WEATHER_FIELDS.longPressMask);
    const items: KnobItem[] = [];
    const read = (first: number, places: number, second: (k: number) => boolean): void => {
        for (let k = 0; k < places; k++) {
            const at = first + KNOB_ITEM_FIELDS * k;
            if (!isEmptyPlace(f, at)) {
                items.push(readItem(f, at, second(k)));
            }
        }
    };
    read(KNOB_WEATHER_FIELDS.bottom, KNOB_SCREENSAVER_SLOTS.bottom, () => false);
    read(KNOB_WEATHER_FIELDS.indicator, KNOB_SCREENSAVER_SLOTS.indicator, k => knobHasSecondFunction(mask, k));
    const picture = f.text(KNOB_WEATHER_FIELDS.image);
    const { zenith, dateWindow } = parseKnobWeatherExtension(['weatherUpdate', ...args]);
    return {
        favorit: isEmptyPlace(f, KNOB_WEATHER_FIELDS.favorit) ? undefined : readItem(f, KNOB_WEATHER_FIELDS.favorit),
        mainIcon: isEmptyPlace(f, KNOB_WEATHER_FIELDS.mainIcon) ? undefined : readItem(f, KNOB_WEATHER_FIELDS.mainIcon),
        items,
        picture: KNOB_IMAGE_ID_PATTERN.test(picture) ? picture : '',
        zenith: readZenith(zenith),
        stepDecimals: zenith ? decimalsOf(zenith.step) : 0,
        dateWindow: cleanText(dateWindow),
    };
}

/** `entityUpdateDetail` of popupLight */
export function parseLight(args: readonly string[]): KnobLightDetail {
    const f = new Fields(args);
    return {
        id: f.text(1),
        color: f.has(3) ? color(f.text(3)) : undefined,
        on: f.text(4) === 'disable' ? undefined : f.text(4) === '1',
        brightness: f.has(5) ? Math.max(0, Math.min(100, Math.round(f.number(5)))) : undefined,
        white: f.has(6) ? Math.max(0, Math.min(100, Math.round(f.number(6)))) : undefined,
        tint: f.text(7) === 'enable',
    };
}

/** `entityUpdateDetail` of popupNotify, a button without a text does not exist */
export function parseNote(args: readonly string[]): KnobNote {
    const f = new Fields(args);
    // an unknown name of an icon comes as plain text, that is a message without one
    const icon = /^[\uE000-\uFDFF]/.exec(f.text(14))?.[0] ?? '';
    return {
        id: f.text(1),
        look: icon === '' ? 'text' : 'icon',
        heading: f.clean(2),
        headingColor: color(f.text(3)),
        buttons: [1, 2, 3]
            .map(number => ({
                text: f.clean(2 + 2 * number),
                icon: '',
                color: color(f.text(3 + 2 * number)),
                number,
            }))
            .filter(button => button.text !== ''),
        text: f.clean(10),
        textColor: color(f.text(11)),
        seconds: Math.max(0, f.number(12)),
        icon,
        color: color(f.text(15)),
        color2: f.text(16) === '' ? undefined : color(f.text(16)),
    };
}

/** `entityUpdateDetail` of popupNotify3: no heading, a left and a right button with an icon each, never a middle one */
export function parseLargeNote(args: readonly string[]): KnobNote {
    const f = new Fields(args);
    const iconColor = color(f.text(3));
    return {
        id: f.text(1),
        look: 'large',
        heading: '',
        headingColor: iconColor,
        buttons: [
            { text: '', icon: f.text(7), color: color(f.text(8)), number: 1 },
            { text: '', icon: f.text(9), color: color(f.text(10)), number: 3 },
        ].filter(button => button.icon !== ''),
        text: f.clean(4),
        textColor: color(f.text(5)),
        seconds: Math.max(0, f.number(11)),
        icon: isIconGlyph(f.text(2)) ? f.text(2) : '',
        color: iconColor,
        color2: f.text(12) === '' ? undefined : color(f.text(12)),
    };
}

/** `entityUpdateDetail` of popupNotify4: two colors and an icon, a short press is the right button */
export function parseSignal(args: readonly string[]): KnobNote {
    const f = new Fields(args);
    const color1 = color(f.text(3));
    const color2 = color(f.text(4));
    const icon = isIconGlyph(f.text(5)) ? f.text(5) : '';
    return {
        id: f.text(1),
        look: 'signal',
        heading: '',
        headingColor: color1,
        buttons: [{ text: '', icon: '', color: color1, number: 3 }],
        text: '',
        textColor: color2,
        seconds: 0,
        icon,
        color: color2,
        color2: undefined,
        grounds: f.text(2) === '1' ? [color1, icon ? { r: 0, g: 0, b: 0 } : color2] : [color1],
    };
}

/** `notify`, undefined = both texts are empty, the headline is removed */
export function parseNews(args: readonly string[]): KnobNews | undefined {
    const f = new Fields(args);
    if (f.text(1) === '' && f.text(2) === '') {
        return undefined;
    }
    return {
        heading: f.clean(1),
        text: f.clean(2),
        headingColor: color(f.text(3)),
        textColor: color(f.text(4)),
        ground: color(f.text(5), 0),
        ground2: f.text(6) === '' ? undefined : color(f.text(6)),
    };
}

/**
 * `knobCfg`; a missing or empty field keeps its value, only an empty picture address means "no pictures" and a
 * missing acceleration "none", a missing kind of the screensaver the ring and a missing way to enter a code the safe.
 *
 * @param args fields behind `knobCfg`
 * @param prev the settings so far
 */
export function parseSettings(args: readonly string[], prev: KnobSettings): KnobSettings {
    const f = new Fields(args);
    const mode = KNOB_MODES.find(m => KNOB_CFG_MODE[m] === f.text(KNOB_CFG_FIELDS.mode));
    const texts = { ...prev.texts };
    f.text(KNOB_CFG_FIELDS.texts)
        .split(KNOB_TEXT_SEPARATOR)
        .forEach((text, i) => {
            const key = KNOB_TEXTS[i];
            if (key && text !== '') {
                texts[key] = cleanText(text);
            }
        });
    const base = f.text(KNOB_CFG_FIELDS.imageBase);
    return {
        mode: isKnobMode(mode) ? mode : prev.mode,
        manualScreensaver:
            f.text(KNOB_CFG_FIELDS.manualScreensaver) === ''
                ? prev.manualScreensaver
                : f.text(KNOB_CFG_FIELDS.manualScreensaver) === '1',
        focusTimeout: Math.max(0, f.number(KNOB_CFG_FIELDS.focusTimeout, prev.focusTimeout)),
        acceleration: clampKnobAcceleration(f.text(KNOB_CFG_FIELDS.acceleration)),
        saverKind: parseKnobSaverKind(args[KNOB_CFG_FIELDS.saverKind - 1]),
        alarmInput: parseKnobAlarmInput(args[KNOB_CFG_FIELDS.alarmInput - 1]),
        imageBase:
            args.length < KNOB_CFG_FIELDS.imageBase
                ? prev.imageBase
                : base.length <= KNOB_IMAGE_BASE_MAX_LENGTH
                  ? base
                  : '',
        texts,
    };
}
