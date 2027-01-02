/**
 * Panel model `knob`: the Sonoff NSKnob (round display 240x240, rotary encoder with button) with its own Tasmota
 * firmware instead of a Nextion display and a Berry driver.
 *
 * The messages and events are those of the NSPanel plus some extensions, which only a knob gets: E1 `knobCfg`, E2 mask
 * of the second functions, E3 two colors per icon, E4 favorit and picture in `weatherUpdate`, E5 event `rotate`,
 * E7 `pageType` at every change of the page (there is no E6). The second screensaver `analog` (a clock with hands) adds
 * field 7 of `knobCfg`, the fields 87 to 96 of `weatherUpdate`, a second field of `rotate` and a second picture size.
 * The media page (`cardMedia`) adds the fields 59 to 62 of its `entityUpd`, the texts 17 to 23 of `knobCfg` and a third
 * picture size for the cover. The list pages (`cardEntities`, `cardSchedule`) add the fields 135 and 136 of their
 * `entityUpd` and come in several messages, the selection popup (`popupInSel`) adds the fields 7 and 8 of
 * `entityUpdateDetail2`, text 24 of `knobCfg` belongs to them. The chart pages (`cardChart`, `cardLChart`, `cardPChart`)
 * add a label for the middle to every bar and x tick, two fields behind the values of bars and line, the sum of the
 * pie in field 16 and the texts 25 to 32 of `knobCfg`. The alarm and unlock page (`cardAlarm`) adds the fields 27 to 32
 * of its `entityUpd` and the texts 33 to 39 of `knobCfg`. E9: the pages of a level as a list (`pageList`) the knob pages
 * through itself, field 2 of the `pageType` of a card and the events `pageGo` and `pageList`.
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

/**
 * How the knob draws its screensaver (page `screensaver5` either way): `ring` = the items around the picture,
 * `analog` = a clock with hands over the picture, the rim shows and sets the value of the main icon (firmware 0.0.16)
 */
export type KnobSaverKind = 'ring' | 'analog';
/** all kinds, in the order of the admin */
export const KNOB_SAVER_KINDS: readonly KnobSaverKind[] = ['ring', 'analog'];

/**
 * Type guard for the kind of the screensaver.
 *
 * @param value value to check
 * @returns true for one of {@link KNOB_SAVER_KINDS}
 */
export function isKnobSaverKind(value: unknown): value is KnobSaverKind {
    return value === 'ring' || value === 'analog';
}

/** settings of a knob in the panel table (`native.panels[].knob`) */
export interface KnobPanelConfig {
    mode: KnobMode;
    /** seconds until the focus is dropped, 0 = never */
    focusTimeout: number;
    /** the page stays after the timeout and is only dimmed, the screensaver is opened by hand only */
    manualScreensaver: boolean;
    /** kind of the screensaver; it belongs to the panel, not to the screensaver entry: other panels may share that */
    screensaver: KnobSaverKind;
}

/** settings of a panel without `knob`, also the values the knob uses until the first `knobCfg` */
export const KNOB_PANEL_DEFAULTS: Readonly<KnobPanelConfig> = {
    mode: 'focus',
    focusTimeout: 30,
    manualScreensaver: false,
    screensaver: 'ring',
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
        screensaver: isKnobSaverKind(config?.screensaver) ? config.screensaver : KNOB_PANEL_DEFAULTS.screensaver,
    };
}

/** default of `native.knobPort`: the HTTP server the knobs load their pictures from */
export const KNOB_PORT_DEFAULT = 8091;

// ---------------------------------------------------------------------------------------------------------------
// E1: knobCfg~<mode>~<focus>~<imageBase>~<texts>~<screensaver>~<acceleration>~<saverKind>~<alarmInput>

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
    /** {@link clampKnobAcceleration}: 0 to 100, missing or empty = 0 (firmware 0.0.15) */
    acceleration: 6,
    /** {@link KNOB_CFG_SAVER_KIND}: 0 = ring, 1 = analog clock; missing, empty or unknown = 0 (firmware 0.0.16) */
    saverKind: 7,
    /** {@link KNOB_CFG_ALARM_INPUT}: how a code is entered on the alarm page; missing, empty or unknown = 2 */
    alarmInput: 8,
} as const;

/** number of fields the adapter sends - always all of them: the knob takes a missing field for its default */
export const KNOB_CFG_FIELD_COUNT = 8;

/** kind of the screensaver as sent in field 7 */
export const KNOB_CFG_SAVER_KIND: Readonly<Record<KnobSaverKind, '0' | '1'>> = { ring: '0', analog: '1' };

/**
 * Reads field 7 of {@link KNOB_CFG}.
 *
 * @param field content of the field, undefined when it is missing
 * @returns `analog` for `1`, `ring` for everything else
 */
export function parseKnobSaverKind(field: string | undefined): KnobSaverKind {
    return field === KNOB_CFG_SAVER_KIND.analog ? 'analog' : 'ring';
}

/**
 * How a code is entered on the alarm and unlock page (`cardAlarm`): `safe` = like a real safe, changing the direction
 * takes the digit over and the press takes the last one and sends; `random` = a press takes each digit over, the wheel
 * starts at a random digit; `zero` = the same, it starts at 0.
 */
export type KnobAlarmInput = 'safe' | 'random' | 'zero';
/** all ways, in the order of the admin */
export const KNOB_ALARM_INPUTS: readonly KnobAlarmInput[] = ['safe', 'random', 'zero'];
/** used without a setting, also by the knob when field 8 is missing */
export const KNOB_ALARM_INPUT_DEFAULT: KnobAlarmInput = 'safe';
/** the way as sent in field 8 and as stored in the state `cmd.knobAlarmInput` (the numbers of `NluiKnobAlarmInput`) */
export const KNOB_CFG_ALARM_INPUT: Readonly<Record<KnobAlarmInput, 0 | 1 | 2>> = { random: 0, zero: 1, safe: 2 };

/**
 * Reads field 8 of {@link KNOB_CFG} or the value of the state `cmd.knobAlarmInput`.
 *
 * @param value content of the field or value of the state, undefined when it is missing
 * @returns the way of the number, {@link KNOB_ALARM_INPUT_DEFAULT} for everything else
 */
export function parseKnobAlarmInput(value: unknown): KnobAlarmInput {
    const text = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
    return KNOB_ALARM_INPUTS.find(input => String(KNOB_CFG_ALARM_INPUT[input]) === text) ?? KNOB_ALARM_INPUT_DEFAULT;
}

/** no acceleration: every step of the encoder is one step of the value */
export const KNOB_ACCELERATION_DEFAULT = 0;
export const KNOB_ACCELERATION_MAX = 100;

/**
 * The acceleration as the knob takes it.
 *
 * @param value value of the state or of the field
 * @returns whole number from 0 to {@link KNOB_ACCELERATION_MAX}, {@link KNOB_ACCELERATION_DEFAULT} for no number
 */
export function clampKnobAcceleration(value: unknown): number {
    const n =
        typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!Number.isFinite(n)) {
        return KNOB_ACCELERATION_DEFAULT;
    }
    return Math.min(KNOB_ACCELERATION_MAX, Math.max(0, Math.round(n)));
}

/**
 * How many steps of a value one step of the encoder is - the curve of the firmware (`accelerated()`), only where
 * turning sets a value, never where it selects. v = steps per second, at most 500. Below v0 = 35 - a/5 always 1,
 * above it floor(1 + a/50 * (v/v0)^1.18), at most 2 + a div 10.
 *
 * @param acceleration setting of the user, 0 to 100
 * @param dt seconds since the step before
 * @returns 1 or more
 */
export function knobAcceleratedSteps(acceleration: number, dt: number): number {
    const a = clampKnobAcceleration(acceleration);
    if (a <= 0) {
        return 1;
    }
    const v = 1 / Math.max(dt, 0.002);
    const v0 = 35 - a / 5;
    if (v < v0) {
        return 1;
    }
    return Math.min(2 + Math.floor(a / 10), Math.max(1, Math.floor(1 + (a / 50) * Math.pow(v / v0, 1.18))));
}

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
    'noTitle',
    'volume',
    'previous',
    'next',
    'pause',
    'play',
    'shuffle',
    'noEntries',
    'noData',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'open',
    'wrong',
    'locked',
    'deleted',
    'delete',
    'options',
    'codeMissing',
] as const;
export type KnobText = (typeof KNOB_TEXTS)[number];

// ---------------------------------------------------------------------------------------------------------------
// E2: menu pages (cardGrid, cardGrid2, cardGrid3, cardEntities, cardSchedule)

/** places of one message of a menu page; a grid with an item more starts the next page, a list the next part */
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
// L1 to L7: the list pages (cardEntities, cardSchedule) and the selection popup (popupInSel)
//
// entityUpd~<headline>~<left, 6>~<right, 6>~<20 places of 6>~<mask>~<first>?<total>~<kind>
// entityUpdateDetail2~<id>~~<color>~<headline>~<current text>~<entries>~<active>~<first>?<total>
//
// A list may come in several messages, the parts. Every part is a whole message and stands for itself: it tells which
// entries it carries and how long the list is. The knob keeps a store of <total> entries and overwrites what a part
// brings; an entry no part has brought yet is unknown. There is no part number and no end mark.

/** the cards a knob shows as a list (roller or ellipse), every other menu card is a ring */
export const KNOB_LIST_CARDS = ['cardEntities', 'cardSchedule'] as const;
export type KnobListCard = (typeof KNOB_LIST_CARDS)[number];

/**
 * Type guard for the list cards.
 *
 * @param card name of a card
 * @returns true for one of {@link KNOB_LIST_CARDS}
 */
export function isKnobListCard(card: unknown): card is KnobListCard {
    return card === 'cardEntities' || card === 'cardSchedule';
}

/** longest list of a page and of the selection popup; adapter and admin cut behind it, the knob drops the rest */
export const KNOB_LIST_MAX_ENTRIES = 48;
/** field of a list `entityUpd` with `<first>?<total>`, counted from 1 behind the command */
export const KNOB_LIST_POSITION_FIELD = KNOB_SECOND_FUNCTION_FIELD + 1;
/** field of a list `entityUpd` with {@link KNOB_LIST_KIND} */
export const KNOB_LIST_KIND_FIELD = KNOB_SECOND_FUNCTION_FIELD + 2;
/** number of fields of a list `entityUpd`, every part has all of them */
export const KNOB_LIST_FIELD_COUNT = KNOB_LIST_KIND_FIELD;
/** separates `<first>` and `<total>` */
export const KNOB_LIST_POSITION_SEPARATOR = '?';
/** how a list is drawn: `roller` like a combination lock, `ellipse` with the entries on the rim */
export type KnobListKind = 'roller' | 'ellipse';
/** kind of the list as sent in field 136; missing, empty or unknown = roller */
export const KNOB_LIST_KIND: Readonly<Record<KnobListKind, '0' | '1'>> = { roller: '0', ellipse: '1' };
/** longest name (field +4) of an entry in characters, a longer one ends with `...` */
export const KNOB_LIST_NAME_CHARS = 48;
/** longest value text (field +5) of an entry in characters, a longer one ends with `...` */
export const KNOB_LIST_VALUE_CHARS = 32;
/** steps of the encoder per entry, on the page and in the popup; never accelerated */
export const KNOB_LIST_STEPS = 3;
/** steps of the encoder over the end of a list: the resistance of the roller, the gap of the ellipse */
export const KNOB_LIST_END_STEPS = 6;
/** a roller with up to this many entries never jumps over its end, it only gives way */
export const KNOB_LIST_NO_WRAP_ENTRIES = 3;

/** fields of `entityUpdateDetail2` of `popupInSel`, counted from 1 behind the command; 7 and 8 only a knob gets */
export const KNOB_SELECT_FIELDS = {
    id: 1,
    /** always empty */
    reserved: 2,
    /** RGB565, accent color of the popup */
    color: 3,
    headline: 4,
    /** the active entry as text - only used when field 7 is missing */
    current: 5,
    /** the entries of this part, separated by {@link KNOB_SELECT_SEPARATOR} */
    entries: 6,
    /** number of the active entry in the whole list, from 0; empty = none */
    active: 7,
    /** `<first>?<total>` like {@link KNOB_LIST_POSITION_FIELD} */
    position: 8,
} as const;
export const KNOB_SELECT_ACTIVE_FIELD = KNOB_SELECT_FIELDS.active;
export const KNOB_SELECT_POSITION_FIELD = KNOB_SELECT_FIELDS.position;
/** number of fields of `entityUpdateDetail2` for a knob, every part has all of them */
export const KNOB_SELECT_FIELD_COUNT = 8;
/** separates the entries in field 6 */
export const KNOB_SELECT_SEPARATOR = '?';
/** longest entry of the selection popup in characters, a longer one ends with `...` */
export const KNOB_SELECT_ENTRY_CHARS = 48;

/**
 * Field 135 of a list `entityUpd` and field 8 of `entityUpdateDetail2`.
 *
 * @param first number of the first entry of this part in the whole list, from 0
 * @param total number of all entries of the list
 * @returns `<first>?<total>`
 */
export function knobListPosition(first: number, total: number): string {
    return `${Math.max(0, Math.trunc(first))}${KNOB_LIST_POSITION_SEPARATOR}${Math.max(0, Math.trunc(total))}`;
}

/** what `<first>?<total>` says */
export interface KnobListPosition {
    first: number;
    /** as sent, not limited to {@link KNOB_LIST_MAX_ENTRIES} */
    total: number;
}

/**
 * Reads `<first>?<total>`.
 *
 * @param field content of the field, undefined when it is missing
 * @returns both numbers, undefined for a missing, empty or invalid field
 */
export function parseKnobListPosition(field: string | undefined): KnobListPosition | undefined {
    const match = /^(\d{1,6})\?(\d{1,6})$/.exec(field ?? '');
    return match ? { first: Number(match[1]), total: Number(match[2]) } : undefined;
}

/**
 * Reads field 136 of a list `entityUpd`.
 *
 * @param field content of the field, undefined when it is missing
 * @returns `ellipse` for `1`, `roller` for everything else
 */
export function parseKnobListKind(field: string | undefined): KnobListKind {
    return field === KNOB_LIST_KIND.ellipse ? 'ellipse' : 'roller';
}

/**
 * The color of an entry the knob does not know yet, on the rim of the ellipse: made from its number, so it is fixed per
 * place and the same in the firmware and in the browser. HSL with hue = n * 137 mod 360 degrees (the golden angle),
 * saturation 70 %, lightness 60 %, each channel rounded to a whole number.
 *
 * @param n number of the entry in the whole list, from 0
 * @returns red, green and blue, 0 to 255
 */
export function knobListPlaceholderColor(n: number): {
    r: number;
    g: number;
    b: number;
} {
    const hue = ((((Math.trunc(n) * 137) % 360) + 360) % 360) / 60;
    const saturation = 0.7;
    const lightness = 0.6;
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const x = chroma * (1 - Math.abs((hue % 2) - 1));
    const m = lightness - chroma / 2;
    const [r, g, b] =
        hue < 1
            ? [chroma, x, 0]
            : hue < 2
              ? [x, chroma, 0]
              : hue < 3
                ? [0, chroma, x]
                : hue < 4
                  ? [0, x, chroma]
                  : hue < 5
                    ? [x, 0, chroma]
                    : [chroma, 0, x];
    const channel = (value: number): number => Math.round((value + m) * 255);
    return { r: channel(r), g: channel(g), b: channel(b) };
}

/**
 * Shortens a name, a value or an entry of a list to a number of characters.
 *
 * @param text the text
 * @param maxChars longest text, the dots included
 * @returns the text, or its beginning with `...`
 */
export function cutKnobListText(text: string, maxChars: number): string {
    const chars = Array.from(text);
    return chars.length <= maxChars
        ? text
        : `${chars
              .slice(0, Math.max(0, maxChars - 3))
              .join('')
              .trimEnd()}...`;
}

/** an entry of a list page: the six fields of a place and its bit of the mask */
export interface KnobListEntry {
    type: string;
    id: string;
    icon: string;
    /** color field as sent, may hold two colors ({@link parseKnobColors}) */
    color: string;
    name: string;
    value: string;
    /** a double click does something else than two clicks */
    secondFunction: boolean;
}

/** what one `entityUpd` of a list page says */
export interface KnobListPart {
    headline: string;
    kind: KnobListKind;
    /**
     * false = field 135 is there and wrong (no numbers, or `<first>` not below `<total>` of a list with entries): only
     * headline, navigation and kind count, the store stays as it is
     */
    valid: boolean;
    /** number of the first entry of this part, 0 for an invalid part */
    first: number;
    /** length of the whole list, at most {@link KNOB_LIST_MAX_ENTRIES}; 0 for an invalid part */
    total: number;
    /** the entries of this part with their number in the whole list; what lies behind the end is dropped */
    entries: { index: number; entry: KnobListEntry }[];
    /** entries dropped because their number is not below `<total>` or {@link KNOB_LIST_MAX_ENTRIES} */
    dropped: number;
}

/**
 * Reads an `entityUpd` of a list page the way the firmware does. The places are filled from the front without a gap:
 * the first place without a type ends the part. Without field 135 the message is the whole list.
 *
 * @param fields the message split at `~`, the command first - field n is `fields[n]`
 * @returns what the message says
 */
export function parseKnobListPart(fields: readonly string[]): KnobListPart {
    const field = (n: number): string => fields[n] ?? '';
    const mask = /^\d{1,7}$/.test(field(KNOB_SECOND_FUNCTION_FIELD)) ? Number(field(KNOB_SECOND_FUNCTION_FIELD)) : 0;
    const places: KnobListEntry[] = [];
    for (let k = 0; k < KNOB_MAX_ITEMS; k++) {
        const at = KNOB_ITEMS_FIRST_FIELD + k * KNOB_ITEM_FIELDS;
        if (field(at) === '') {
            break;
        }
        places.push({
            type: field(at),
            id: field(at + 1),
            icon: field(at + 2),
            color: field(at + 3),
            name: field(at + 4),
            value: field(at + 5),
            secondFunction: knobHasSecondFunction(mask, k),
        });
    }
    const part: KnobListPart = {
        headline: field(1),
        kind: parseKnobListKind(fields[KNOB_LIST_KIND_FIELD]),
        valid: true,
        first: 0,
        total: 0,
        entries: [],
        dropped: 0,
    };
    const raw = field(KNOB_LIST_POSITION_FIELD);
    const position = raw === '' ? { first: 0, total: places.length } : parseKnobListPosition(raw);
    if (!position || (position.first >= position.total && (position.total > 0 || position.first > 0))) {
        part.valid = false;
        return part;
    }
    part.first = position.first;
    part.total = Math.min(KNOB_LIST_MAX_ENTRIES, position.total);
    places.forEach((entry, k) => {
        const index = position.first + k;
        if (index < part.total) {
            part.entries.push({ index, entry });
        } else {
            part.dropped++;
        }
    });
    return part;
}

/** what one `entityUpdateDetail2` of the selection popup says */
export interface KnobSelectPart {
    id: string;
    /** color field as sent */
    color: string;
    headline: string;
    /** number of the active entry in the whole list, undefined = none */
    active?: number;
    /** false = field 8 is there and wrong: only the head counts */
    valid: boolean;
    first: number;
    /** length of the whole list, at most {@link KNOB_LIST_MAX_ENTRIES} */
    total: number;
    /** the entries of this part with their number in the whole list */
    entries: { index: number; text: string }[];
    dropped: number;
}

/**
 * Reads an `entityUpdateDetail2` of the selection popup the way the firmware does. Without field 8 the message is the
 * whole list, without field 7 the first entry with the text of field 5 is the active one. A line break at the end of a
 * text (the form of the NSPanel) is dropped.
 *
 * @param fields the message split at `~`, the command first - field n is `fields[n]`
 * @returns what the message says
 */
export function parseKnobSelectPart(fields: readonly string[]): KnobSelectPart {
    const field = (n: number): string => fields[n] ?? '';
    const plain = (text: string): string => text.replace(/[\r\n]+/g, ' ').trim();
    const raw = field(KNOB_SELECT_FIELDS.entries);
    const texts = raw === '' ? [] : raw.split(KNOB_SELECT_SEPARATOR).map(plain);
    const part: KnobSelectPart = {
        id: field(KNOB_SELECT_FIELDS.id),
        color: field(KNOB_SELECT_FIELDS.color),
        headline: field(KNOB_SELECT_FIELDS.headline),
        valid: true,
        first: 0,
        total: 0,
        entries: [],
        dropped: 0,
    };
    const rawPosition = field(KNOB_SELECT_FIELDS.position);
    const position = rawPosition === '' ? { first: 0, total: texts.length } : parseKnobListPosition(rawPosition);
    if (fields.length > KNOB_SELECT_FIELDS.active) {
        const active = field(KNOB_SELECT_FIELDS.active);
        if (/^\d{1,6}$/.test(active)) {
            part.active = Number(active);
        }
    } else if (rawPosition === '') {
        const current = plain(field(KNOB_SELECT_FIELDS.current));
        const found = texts.indexOf(current);
        if (current !== '' && found >= 0) {
            part.active = found;
        }
    }
    if (!position || (position.first >= position.total && (position.total > 0 || position.first > 0))) {
        part.valid = false;
        return part;
    }
    part.first = position.first;
    part.total = Math.min(KNOB_LIST_MAX_ENTRIES, position.total);
    if (part.active !== undefined && part.active >= part.total) {
        part.active = undefined;
    }
    texts.forEach((text, k) => {
        const index = position.first + k;
        if (index < part.total) {
            part.entries.push({ index, text });
        } else {
            part.dropped++;
        }
    });
    return part;
}

/**
 * What tells the parts of a list from each other in the send queue of the adapter: a waiting part is only replaced by a
 * new one with the same key. A message that is no part of a list has none.
 *
 * @param payload a message
 * @returns the key, undefined for every message without a valid position field
 */
export function knobPartKey(payload: string): string | undefined {
    if (payload.startsWith('entityUpd~')) {
        const fields = payload.split('~');
        const position = parseKnobListPosition(fields[KNOB_LIST_POSITION_FIELD]);
        return position && fields.length === KNOB_LIST_FIELD_COUNT + 1 ? `list ${position.first}` : undefined;
    }
    if (payload.startsWith('entityUpdateDetail2~')) {
        const fields = payload.split('~');
        const position = parseKnobListPosition(fields[KNOB_SELECT_FIELDS.position]);
        return position && fields.length === KNOB_SELECT_FIELD_COUNT + 1
            ? `select ${fields[KNOB_SELECT_FIELDS.id]} ${position.first}`
            : undefined;
    }
    return undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// alarm and unlock page (cardAlarm): fields 1 to 26 as on the NSPanel, behind them 27 to 32

/** fields of the `entityUpd` of `cardAlarm` only a knob gets, counted from 1 behind the command */
export const KNOB_ALARM_FIELDS = {
    /** seconds until the lockout after a wrong code ends, empty = no lockout */
    lockSeconds: 30,
    /** {@link KNOB_ALARM_CODE}, empty = unknown */
    codeRequired: 31,
    /** {@link KnobAlarmResult} of the last input, only in the first `entityUpd` after it, else empty */
    result: 32,
} as const;
/** number of fields of the `entityUpd` of `cardAlarm`; 27 to 29 belong to a button of the HMI and stay empty */
export const KNOB_ALARM_FIELD_COUNT = 32;
/** digits of the longest code that can be entered with the wheel */
export const KNOB_ALARM_MAX_DIGITS = 10;

/**
 * @param code code of an alarm or unlock page
 * @returns true if it cannot be entered on a knob
 */
export function isKnobCodeTooLong(code: string): boolean {
    return code.length > KNOB_ALARM_MAX_DIGITS;
}

/** field "code required": the length of the code is never sent */
export const KNOB_ALARM_CODE = { none: '0', required: '1' } as const;
/** result of an input: the code was right or not needed (`ok`), or it was rejected (`fail`) */
export type KnobAlarmResult = 'ok' | 'fail';

/**
 * The fields 27 to 32 of the `entityUpd` of `cardAlarm`.
 *
 * @param lockSeconds seconds until the lockout ends, undefined = no lockout
 * @param codeRequired whether an action needs the code
 * @param result result of the input this message answers, undefined = it answers none
 * @returns the six fields
 */
export function knobAlarmTail(
    lockSeconds: number | undefined,
    codeRequired: boolean,
    result: KnobAlarmResult | undefined,
): string[] {
    return [
        '',
        '',
        '',
        lockSeconds === undefined ? '' : String(lockSeconds),
        codeRequired ? KNOB_ALARM_CODE.required : KNOB_ALARM_CODE.none,
        result ?? '',
    ];
}

// ---------------------------------------------------------------------------------------------------------------
// chart pages (cardChart, cardLChart, cardPChart): always one message per chart
//
//   bars  entityUpd~<head, fields 1-13>~<color>~<unit>~<y ticks>~<value>^<rim>^<center>~ … ~~<ring>~<direction>
//   line  entityUpd~<head>~<color>~<unit>~<y ticks>~<x>^<rim>^<center>+ … ~<x>:<y>~ … ~~<ring>~<time>
//   pie   entityUpd~<head>~~<legend mode>~<sum>~<name>~<number>~<value text>~<color>~ …
//
// All numbers of bars and line are integers in tenths. An empty field ends the values, the two fields behind it are
// new; a message without them is an open row, bars inwards, no time.

/** the cards the knob draws as a chart */
export const KNOB_CHART_CARDS = ['cardChart', 'cardLChart', 'cardPChart'] as const;
export type KnobChartCard = (typeof KNOB_CHART_CARDS)[number];

/**
 * A card the knob draws as a chart.
 *
 * @param card page type
 * @returns true for `cardChart`, `cardLChart` and `cardPChart`
 */
export function isKnobChartCard(card: unknown): card is KnobChartCard {
    return KNOB_CHART_CARDS.some(c => c === card);
}

/** fields of the `entityUpd` of a chart, counted from 1 behind the command */
export const KNOB_CHART_FIELDS = {
    /** bars, line: color of the chart as RGB565; pie: empty */
    color: 14,
    /** bars, line: unit; pie: legend mode 0 to 3 */
    text: 15,
    /** bars, line: y ticks in tenths, separated by `:`; pie: the sum as a finished text */
    ticks: 16,
    /** bars: first bar; line: the x ticks, the points follow; pie: first slice */
    values: 17,
} as const;
/** pie: field with the sum */
export const KNOB_PIE_SUM_FIELD = KNOB_CHART_FIELDS.ticks;
/** pie: fields of a slice: name, number, value text, color */
export const KNOB_PIE_SLICE_FIELDS = 4;

/** the knob keeps the last 60 bars, the first 240 points, 32 x ticks and 8 slices */
export const KNOB_CHART_MAX_BARS = 60;
export const KNOB_CHART_MAX_POINTS = 240;
export const KNOB_CHART_MAX_TICKS = 32;
export const KNOB_PIE_MAX_SLICES = 8;
/** longest texts in characters: label at the rim, label in the middle, unit, name of a slice, value text and sum */
export const KNOB_CHART_RIM_CHARS = 8;
export const KNOB_CHART_CENTER_CHARS = 12;
export const KNOB_CHART_UNIT_CHARS = 8;
export const KNOB_PIE_NAME_CHARS = 32;
export const KNOB_PIE_TEXT_CHARS = 20;
/** what the adapter shortens the texts to when a message is too long */
export const KNOB_CHART_CENTER_CHARS_SHORT = 8;
export const KNOB_CHART_RIM_CHARS_SHORT = 4;
export const KNOB_PIE_NAME_CHARS_SHORT = 20;
export const KNOB_PIE_TEXT_CHARS_SHORT = 12;

/** separates value, label at the rim and label in the middle of a bar or an x tick */
export const KNOB_CHART_LABEL_SEPARATOR = '^';
/** separates the x ticks of a line */
export const KNOB_CHART_TICK_SEPARATOR = '+';
/** field "ring": the last value joins the first one, between them only the seam; open = one place stays free */
export const KNOB_CHART_RING = { open: '0', ring: '1' } as const;
/** field "direction" of the bars: from the rim to the middle (default) or from the middle to the rim */
export const KNOB_CHART_BARS = { inward: '0', outward: '1' } as const;
/** minutes of a day and of a week, field "time" of a line is below the second one */
export const KNOB_DAY_MINUTES = 1440;
export const KNOB_WEEK_MINUTES = 7 * KNOB_DAY_MINUTES;
/** the texts of `knobCfg` with the short names of the days, Monday first like field "time" */
export const KNOB_DAY_TEXTS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

/**
 * Hours per bar of a rolling window: 1 up to 60 hours, above the smallest of 2, 3, 4, 6, 12 and 24 hours that gives at
 * most {@link KNOB_CHART_MAX_BARS} bars, for more than 60 days as many whole days as needed. The adapter joins the
 * hours of the history to such blocks for a knob.
 *
 * @param hours length of the window in hours
 * @returns hours per bar
 */
export function knobChartBarBlock(hours: number): number {
    const block = [1, 2, 3, 4, 6, 12, 24].find(b => Math.ceil(hours / b) <= KNOB_CHART_MAX_BARS);
    return block ?? 24 * Math.ceil(hours / 24 / KNOB_CHART_MAX_BARS);
}

/** steps of the encoder per bar and per slice: they are selected like the entries of a menu */
export const KNOB_CHART_STEPS = 3;
/** degrees a line turns per step of the encoder: it follows the wheel by the same angle */
export const KNOB_CHART_STEP_DEGREES = 6;
/** a line is drawn straight with its points up to this many points, above as a smooth curve */
export const KNOB_CHART_STRAIGHT_POINTS = 24;
/** seconds without an input until a chart is back at rest */
export const KNOB_CHART_HOME_SECONDS = 30;

/**
 * The first characters of a text, cut hard like the knob does.
 *
 * @param text the text
 * @param maxChars longest text
 * @returns the text or its beginning
 */
export function cutKnobChartText(text: string, maxChars: number): string {
    const chars = Array.from(text);
    return chars.length <= maxChars ? text : chars.slice(0, maxChars).join('');
}

/**
 * The whole number a field starts with, 0 without one.
 *
 * @param text the field
 */
function leadingInteger(text: string | undefined): number {
    const match = /^\s*[-+]?\d+/.exec(text ?? '');
    return match ? Number.parseInt(match[0], 10) : 0;
}

/**
 * A bar or an x tick with its labels: `<value>`, `<value>^<rim>` or `<value>^<rim>^<center>`.
 *
 * @param value value of the bar in tenths or position of the tick
 * @param rim label at the rim, empty = none
 * @param center label in the middle while the place is selected; empty or the same as `rim` = the one of the rim
 * @returns the field
 */
export function knobChartLabel(value: number | string, rim: string = '', center: string = ''): string {
    const sep = KNOB_CHART_LABEL_SEPARATOR;
    if (center !== '' && center !== rim) {
        return `${value}${sep}${rim}${sep}${center}`;
    }
    return rim === '' ? `${value}` : `${value}${sep}${rim}`;
}

/** a bar or an x tick as the knob reads it */
export interface KnobChartLabel {
    /** value in tenths or position, 0 without a number */
    value: number;
    /** label at the rim, at most {@link KNOB_CHART_RIM_CHARS} characters */
    rim: string;
    /** label in the middle, the one of the rim without an own one; at most {@link KNOB_CHART_CENTER_CHARS} characters */
    center: string;
}

/**
 * Reads a bar or an x tick.
 *
 * @param field `<value>^<rim>^<center>`, the labels are optional
 * @returns value and labels
 */
export function parseKnobChartLabel(field: string): KnobChartLabel {
    const [value, rim = '', ...rest] = field.split(KNOB_CHART_LABEL_SEPARATOR);
    const center = rest.join(KNOB_CHART_LABEL_SEPARATOR);
    return {
        value: leadingInteger(value),
        rim: cutKnobChartText(rim, KNOB_CHART_RIM_CHARS),
        center: cutKnobChartText(center === '' ? rim : center, KNOB_CHART_CENTER_CHARS),
    };
}

/**
 * The fields behind the values of bars and line: the empty field that ends the values, "ring" and the second one.
 *
 * @param ring the row is a circle
 * @param second bars: {@link KNOB_CHART_BARS}; line: minute of the week at x = 0, empty = x is no time
 * @returns three fields
 */
export function knobChartTail(ring: boolean, second: string | number = ''): string[] {
    return ['', ring ? KNOB_CHART_RING.ring : KNOB_CHART_RING.open, String(second)];
}

/**
 * Reads the fields behind the empty field that ends the values.
 *
 * @param fields the fields behind the empty one, none = a message without them
 * @returns ring and the second field as it came
 */
export function parseKnobChartTail(fields: readonly string[]): {
    ring: boolean;
    second: string;
} {
    return { ring: fields[0] === KNOB_CHART_RING.ring, second: fields[1] ?? '' };
}

/**
 * Minute of the week in local time, Monday 00:00 = 0: field "time" of a line.
 *
 * @param date the moment at x = 0
 * @returns 0 to 10079
 */
export function knobWeekMinute(date: Date): number {
    return ((date.getDay() + 6) % 7) * KNOB_DAY_MINUTES + date.getHours() * 60 + date.getMinutes();
}

/**
 * A number of bars and line as the knob shows it: tenths with a comma, from 10 on without a zero behind it - `21` is
 * `2,1`, `20` is `2,0`, `120` is `12`, `126` is `12,6`.
 *
 * @param tenths the value times ten
 * @returns the text
 */
export function knobChartNumber(tenths: number): string {
    const v = Math.round(Math.abs(tenths));
    const sign = tenths < 0 && v > 0 ? '-' : '';
    return v % 10 === 0 && v >= 100 ? `${sign}${v / 10}` : `${sign}${Math.floor(v / 10)},${v % 10}`;
}

/**
 * The label of a place of a line with a time: `HH:MM`, in a window of more than a day with the day in front of it.
 *
 * @param time field "time": minute of the week at x = 0
 * @param x minutes since then
 * @param days short names of the days, Monday first; undefined = without the day
 * @returns `18:00` or `Mi 18:00`
 */
export function knobChartTime(time: number, x: number, days?: readonly string[]): string {
    const minute = ((Math.round(time + x) % KNOB_WEEK_MINUTES) + KNOB_WEEK_MINUTES) % KNOB_WEEK_MINUTES;
    const ofDay = minute % KNOB_DAY_MINUTES;
    const clock = `${String(Math.floor(ofDay / 60)).padStart(2, '0')}:${String(ofDay % 60).padStart(2, '0')}`;
    const day = days?.[Math.floor(minute / KNOB_DAY_MINUTES)];
    return day ? `${day} ${clock}` : clock;
}

/** what the charts of bars and line share */
interface KnobChartBase {
    /** color of the chart as RGB565, undefined = none or unreadable */
    color: number | undefined;
    /** unit next to the value in the middle */
    unit: string;
    /** y ticks in tenths as they came */
    ticks: number[];
    /** the last value joins the first one */
    ring: boolean;
    /** values the knob did not keep because there were too many */
    dropped: number;
}

/** `entityUpd` of `cardChart` */
export interface KnobBarChart extends KnobChartBase {
    kind: 'bar';
    /** oldest first, at most {@link KNOB_CHART_MAX_BARS} */
    bars: KnobChartLabel[];
    /** the bars grow from the middle to the rim */
    outward: boolean;
}

/** `entityUpd` of `cardLChart` */
export interface KnobLineChart extends KnobChartBase {
    kind: 'line';
    /** x ticks, `value` = their x; at most {@link KNOB_CHART_MAX_TICKS} */
    marks: KnobChartLabel[];
    /** ascending in x, y in tenths; at most {@link KNOB_CHART_MAX_POINTS} */
    points: { x: number; y: number }[];
    /** minute of the week at x = 0, x counts minutes; undefined = x is no time */
    time: number | undefined;
}

/** a slice of `cardPChart` */
export interface KnobPieSlice {
    name: string;
    /** size of the slice, a whole number of 0 or more */
    value: number;
    /** finished value text */
    text: string;
    /** RGB565 */
    color: number;
}

/** `entityUpd` of `cardPChart` */
export interface KnobPieChart {
    kind: 'pie';
    /** legend mode: 0 name, 1 name and value, 2 name and percent, 3 all of them */
    mode: 0 | 1 | 2 | 3;
    /** the sum as a finished text, empty = none */
    sum: string;
    /** at most {@link KNOB_PIE_MAX_SLICES} */
    slices: KnobPieSlice[];
    dropped: number;
}

export type KnobChart = KnobBarChart | KnobLineChart | KnobPieChart;

function chartColor(field: string | undefined): number | undefined {
    return field !== undefined && /^\d+$/.test(field) && Number(field) <= 65_535 ? Number(field) : undefined;
}

function chartTicks(field: string | undefined): number[] {
    return (field ?? '')
        .split(':')
        .filter(tick => /^\s*[-+]?\d+/.test(tick))
        .map(leadingInteger);
}

/**
 * Index of the empty field that ends the values, the length without one.
 *
 * @param fields the message
 * @param from first field of the values
 */
function valuesEnd(fields: readonly string[], from: number): number {
    const end = fields.indexOf('', from);
    return end < 0 ? fields.length : end;
}

/**
 * Reads the `entityUpd` of `cardChart`: the bars up to the empty field, behind it "ring" and "direction". Of more than
 * {@link KNOB_CHART_MAX_BARS} bars the last ones stay.
 *
 * @param fields the message split at `~`, the command first
 * @returns the chart; without bars it is empty
 */
export function parseKnobBarChart(fields: readonly string[]): KnobBarChart {
    const first = KNOB_CHART_FIELDS.values;
    const end = valuesEnd(fields, first);
    const all = fields.slice(first, end);
    const tail = parseKnobChartTail(fields.slice(end + 1));
    return {
        kind: 'bar',
        color: chartColor(fields[KNOB_CHART_FIELDS.color]),
        unit: cutKnobChartText(fields[KNOB_CHART_FIELDS.text] ?? '', KNOB_CHART_UNIT_CHARS),
        ticks: chartTicks(fields[KNOB_CHART_FIELDS.ticks]),
        bars: all.slice(-KNOB_CHART_MAX_BARS).map(parseKnobChartLabel),
        ring: tail.ring,
        outward: tail.second === KNOB_CHART_BARS.outward,
        dropped: Math.max(0, all.length - KNOB_CHART_MAX_BARS),
    };
}

/**
 * Reads the `entityUpd` of `cardLChart`: the x ticks, the points up to the empty field, behind it "ring" and "time".
 * Of more than {@link KNOB_CHART_MAX_POINTS} points and {@link KNOB_CHART_MAX_TICKS} ticks the first ones stay.
 *
 * @param fields the message split at `~`, the command first
 * @returns the chart; with less than two points it is empty
 */
export function parseKnobLineChart(fields: readonly string[]): KnobLineChart {
    const first = KNOB_CHART_FIELDS.values + 1;
    const end = valuesEnd(fields, first);
    const points: { x: number; y: number }[] = [];
    let dropped = 0;
    for (const field of fields.slice(first, end)) {
        const match = /^\s*(-?\d+):(-?\d+)/.exec(field);
        if (!match) {
            continue;
        }
        if (points.length < KNOB_CHART_MAX_POINTS) {
            points.push({ x: Number(match[1]), y: Number(match[2]) });
        } else {
            dropped++;
        }
    }
    const marks = (fields[KNOB_CHART_FIELDS.values] ?? '')
        .split(KNOB_CHART_TICK_SEPARATOR)
        .filter(mark => /^\s*[-+]?\d+/.test(mark));
    const tail = parseKnobChartTail(fields.slice(end + 1));
    const time = /^\d+$/.test(tail.second) ? Number(tail.second) : Number.NaN;
    return {
        kind: 'line',
        color: chartColor(fields[KNOB_CHART_FIELDS.color]),
        unit: cutKnobChartText(fields[KNOB_CHART_FIELDS.text] ?? '', KNOB_CHART_UNIT_CHARS),
        ticks: chartTicks(fields[KNOB_CHART_FIELDS.ticks]),
        marks: marks.slice(0, KNOB_CHART_MAX_TICKS).map(parseKnobChartLabel),
        points,
        ring: tail.ring,
        time: time < KNOB_WEEK_MINUTES ? time : undefined,
        dropped,
    };
}

/**
 * Reads the `entityUpd` of `cardPChart`: legend mode, sum and four fields per slice. Of more than
 * {@link KNOB_PIE_MAX_SLICES} slices the first ones stay.
 *
 * @param fields the message split at `~`, the command first
 * @returns the chart; without a slice or with all numbers 0 it is empty
 */
export function parseKnobPieChart(fields: readonly string[]): KnobPieChart {
    const slices: KnobPieSlice[] = [];
    let dropped = 0;
    for (let at = KNOB_CHART_FIELDS.values; at + KNOB_PIE_SLICE_FIELDS <= fields.length; at += KNOB_PIE_SLICE_FIELDS) {
        const [name = '', value = '', text = '', color = ''] = fields.slice(at, at + KNOB_PIE_SLICE_FIELDS);
        if (name === '' && value === '' && text === '' && color === '') {
            break;
        }
        if (slices.length >= KNOB_PIE_MAX_SLICES) {
            dropped++;
            continue;
        }
        slices.push({
            name: cutKnobChartText(name, KNOB_PIE_NAME_CHARS),
            value: Math.max(0, leadingInteger(value)),
            text: cutKnobChartText(text, KNOB_PIE_TEXT_CHARS),
            color: chartColor(color) ?? 65_535,
        });
    }
    const mode = fields[KNOB_CHART_FIELDS.text];
    return {
        kind: 'pie',
        mode: mode === '0' ? 0 : mode === '1' ? 1 : mode === '2' ? 2 : 3,
        sum: cutKnobChartText(fields[KNOB_PIE_SUM_FIELD] ?? '', KNOB_PIE_TEXT_CHARS),
        slices,
        dropped,
    };
}

/**
 * Reads the `entityUpd` of a chart page.
 *
 * @param card page type
 * @param fields the message split at `~`, the command first
 * @returns the chart, undefined for any other card
 */
export function parseKnobChart(card: string, fields: readonly string[]): KnobChart | undefined {
    switch (card) {
        case 'cardChart':
            return parseKnobBarChart(fields);
        case 'cardLChart':
            return parseKnobLineChart(fields);
        case 'cardPChart':
            return parseKnobPieChart(fields);
        default:
            return undefined;
    }
}

/**
 * A chart without anything to draw: no bar, less than two points, no slice or only slices of 0.
 *
 * @param chart the chart
 * @returns true when the knob shows text 25 instead
 */
export function isKnobChartEmpty(chart: KnobChart): boolean {
    switch (chart.kind) {
        case 'bar':
            return chart.bars.length === 0;
        case 'line':
            return chart.points.length < 2;
        default:
            return !chart.slices.some(slice => slice.value > 0);
    }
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
export function parseKnobNavigationPair(field: string): {
    first: string;
    second?: string;
} {
    const index = field.indexOf(KNOB_NAVIGATION_SEPARATOR);
    return index < 0 ? { first: field } : { first: field.slice(0, index), second: field.slice(index + 1) };
}

// ---------------------------------------------------------------------------------------------------------------
// E9: the pages of the level as a list, the knob pages through it itself
//
//   pageList~<generation>~<first>?<total>~<position>~<level>~<ring>~<entry>~<entry>…
//   entry  <headline>~<page type>~<left>~<right>~<flags>
//   side   <target>?<icon>?<color>, with two targets <target1>:<target2>?<icon1>:<icon2>?<color1>:<color2>, empty = none
//
//   pageType~<card>~<generation>?<position>          the page is an entry of the list
//   event,pageGo,<generation>,<position>             show this entry
//   event,pageList,<generation>                      send the list

/** name of the message with the pages of the level */
export const KNOB_PAGE_LIST = 'pageList';
/**
 * upper limit of a level with its extra entries: more is a configuration error, the adapter cuts the list there and
 * the knob keeps no more
 */
export const KNOB_PAGE_LIST_MAX_ENTRIES = 96;
/** longest headline of an entry in UTF-8 bytes, cut at a character */
export const KNOB_PAGE_LIST_HEADLINE_BYTES = 39;
/** fields of one entry: headline, page type, left, right, flags */
export const KNOB_PAGE_LIST_ENTRY_FIELDS = 5;
/** first field of the first entry, counted from 1 behind the command */
export const KNOB_PAGE_LIST_FIRST_FIELD = 6;
/** fields of the head of every part, counted from 1 behind the command */
export const KNOB_PAGE_LIST_FIELDS = { generation: 1, position: 2, current: 3, level: 4, ring: 5 } as const;
/** separates target, icon and color of a direction, `<first>?<total>` and `<generation>?<position>` */
export const KNOB_PAGE_LIST_SEPARATOR = '?';
/** separates the first and the second target of a direction, in each of its three parts */
export const KNOB_PAGE_LIST_PAIR_SEPARATOR = KNOB_NAVIGATION_SEPARATOR;
/** no target in this slot of a direction, e.g. `-:3` or `3:-`; a direction without any target is an empty field */
export const KNOB_PAGE_LIST_NO_ENTRY = '-';
/** page type of the screensaver as a target */
export const KNOB_PAGE_LIST_SCREENSAVER = 'screensaver';
/** a list page shown as ellipse carries this behind its page type: `cardEntities?1` */
export const KNOB_PAGE_LIST_ELLIPSE = `${KNOB_PAGE_LIST_SEPARATOR}${KNOB_LIST_KIND.ellipse}`;
/** highest generation, the next one is 1 again; 0 is never sent and means "none" in `event,pageList,0` */
export const KNOB_PAGE_LIST_MAX_GENERATION = 65_535;
/** bits of the flags of an entry */
export const KNOB_PAGE_FLAGS = {
    /** the page is locked (`hidden` while the panel hides pages): asking for it shows "page locked" */
    locked: 1,
    /** the page pages through its own items first: on it the knob sends the relative event of its head */
    pagesItself: 2,
} as const;
/** field of `pageType~<card>~<generation>?<position>`, counted from 1 behind the command */
export const KNOB_PAGE_TYPE_POSITION_FIELD = 2;
/** event: show the page of an entry */
export const KNOB_PAGE_GO_METHOD = 'pageGo';
/** event: send the list */
export const KNOB_PAGE_LIST_METHOD = 'pageList';
/** the selection rests this long before the knob asks for its page (ms) */
export const KNOB_PAGE_GO_DELAY_MS = 200;
/** without an answer the request counts as lost after this time (ms) */
export const KNOB_PAGE_GO_TIMEOUT_MS = 3000;

/** one target of a direction */
export interface KnobPageTarget {
    /** number of the entry it leads to, undefined = no target (`-`) */
    entry: number | undefined;
    /** icon of the arrow, as in the navigation of the page */
    icon: string;
    /** RGB565 color of the arrow, as sent */
    color: string;
}

/** a direction of an entry */
export interface KnobPageSide {
    /** first assignment */
    first: KnobPageTarget;
    /** second assignment (double click), missing = the first one holds for both */
    second?: KnobPageTarget;
}

/** an entry of the page list */
export interface KnobPageEntry {
    /** as field 1 of the content of the page, at most {@link KNOB_PAGE_LIST_HEADLINE_BYTES} bytes */
    headline: string;
    /** the name of `pageType`, a list as ellipse with {@link KNOB_PAGE_LIST_ELLIPSE} behind it, or `screensaver` */
    type: string;
    /** missing = no target; always missing on an extra entry */
    left?: KnobPageSide;
    right?: KnobPageSide;
    /** bits of {@link KNOB_PAGE_FLAGS} */
    flags: number;
}

/** the head every part of a list carries */
export interface KnobPageListHead {
    /** 1 to {@link KNOB_PAGE_LIST_MAX_GENERATION} */
    generation: number;
    /** entry the navigation of the adapter stands on */
    position: number;
    /** number of the entries of the level, they come first in paging order; the extra entries follow */
    level: number;
    /** the level closes to a ring - for the display only, paging follows the targets */
    ring: boolean;
}

/** a whole page list */
export interface KnobPageList extends KnobPageListHead {
    entries: KnobPageEntry[];
}

/** one message of a page list */
export interface KnobPageListPart extends KnobPageListHead {
    /** number of the first entry of this part */
    first: number;
    /** number of all entries of the list as sent, not limited */
    total: number;
    /** the entries of this part that have room in the list */
    entries: KnobPageEntry[];
    /** entries beyond {@link KNOB_PAGE_LIST_MAX_ENTRIES}, not kept */
    dropped: number;
}

const knobUtf8 = new TextEncoder();

/**
 * @param text any text
 * @returns its length in UTF-8 bytes
 */
export function knobByteLength(text: string): number {
    return knobUtf8.encode(text).length;
}

/**
 * The headline of an entry: as in the title line of the page, without `~` and at most
 * {@link KNOB_PAGE_LIST_HEADLINE_BYTES} bytes, cut at a character and without dots.
 *
 * @param text the headline of the page, not shortened
 * @returns the field
 */
export function cutKnobPageHeadline(text: string | undefined): string {
    let result = '';
    let bytes = 0;
    for (const char of (text ?? '').replaceAll('~', '-')) {
        bytes += knobByteLength(char);
        if (bytes > KNOB_PAGE_LIST_HEADLINE_BYTES) {
            break;
        }
        result += char;
    }
    return result;
}

/**
 * @param card the card of the page
 * @param ellipse a list page the knob shows as ellipse
 * @returns the page type of an entry
 */
export function knobPageEntryType(card: string, ellipse: boolean = false): string {
    return ellipse && isKnobListCard(card) ? `${card}${KNOB_PAGE_LIST_ELLIPSE}` : card;
}

/**
 * @param type page type of an entry
 * @returns the card (or `screensaver`) and whether a list is shown as ellipse
 */
export function parseKnobPageEntryType(type: string): {
    card: string;
    ellipse: boolean;
} {
    return type.endsWith(KNOB_PAGE_LIST_ELLIPSE)
        ? { card: type.slice(0, -KNOB_PAGE_LIST_ELLIPSE.length), ellipse: true }
        : { card: type, ellipse: false };
}

/**
 * The field of a direction.
 *
 * @param side the targets, undefined = none
 * @returns `<target>?<icon>?<color>`, with two targets each part as `<first>:<second>`, empty without a target
 */
export function knobPageSideField(side: KnobPageSide | undefined): string {
    if (!side || (side.first.entry === undefined && side.second?.entry === undefined)) {
        return '';
    }
    const target = (t: KnobPageTarget): string => (t.entry === undefined ? KNOB_PAGE_LIST_NO_ENTRY : String(t.entry));
    const clean = (text: string): string => text.replaceAll('~', '');
    const { first, second } = side;
    const parts = second
        ? [
              knobNavigationPair(target(first), target(second)),
              knobNavigationPair(clean(first.icon), clean(second.icon)),
              knobNavigationPair(clean(first.color), clean(second.color)),
          ]
        : [target(first), clean(first.icon), clean(first.color)];
    return parts.join(KNOB_PAGE_LIST_SEPARATOR);
}

/**
 * Reads the field of a direction.
 *
 * @param field content of the field
 * @returns the targets, undefined for an empty or invalid field. A target beyond the limit counts as `-` = no target
 */
export function parseKnobPageSide(field: string | undefined): KnobPageSide | undefined {
    if (!field) {
        return undefined;
    }
    const start = field.indexOf(KNOB_PAGE_LIST_SEPARATOR);
    const end = field.lastIndexOf(KNOB_PAGE_LIST_SEPARATOR);
    if (start < 0 || end === start) {
        return undefined;
    }
    const targets = field.slice(0, start).split(KNOB_PAGE_LIST_PAIR_SEPARATOR);
    const icons = parseKnobNavigationPair(field.slice(start + 1, end));
    const colors = parseKnobNavigationPair(field.slice(end + 1));
    const entry = (text: string): number | undefined | null => {
        if (text === KNOB_PAGE_LIST_NO_ENTRY) {
            return undefined;
        }
        if (!/^\d{1,5}$/.test(text)) {
            return null;
        }
        const n = Number(text);
        return n < KNOB_PAGE_LIST_MAX_ENTRIES ? n : undefined;
    };
    const first = entry(targets[0]);
    if (first === null || targets.length > 2) {
        return undefined;
    }
    const side: KnobPageSide = { first: { entry: first, icon: icons.first, color: colors.first } };
    if (targets.length === 2) {
        const second = entry(targets[1]);
        if (second === null) {
            return undefined;
        }
        side.second = { entry: second, icon: icons.second ?? icons.first, color: colors.second ?? colors.first };
    }
    return side;
}

/**
 * The five fields of an entry.
 *
 * @param entry the entry
 * @returns headline, page type, left, right, flags (empty = 0)
 */
export function knobPageEntryFields(entry: KnobPageEntry): string[] {
    return [
        cutKnobPageHeadline(entry.headline),
        entry.type.replaceAll('~', ''),
        knobPageSideField(entry.left),
        knobPageSideField(entry.right),
        entry.flags ? String(entry.flags) : '',
    ];
}

/**
 * The messages of a page list: every part has the whole head and whole entries and is filled by bytes.
 *
 * @param list the list
 * @param maxBytes longest message in UTF-8 bytes
 * @returns the parts in order, one message also for an empty list
 */
export function knobPageListPayloads(list: KnobPageList, maxBytes: number = KNOB_MAX_PAYLOAD_BYTES): string[] {
    const total = list.entries.length;
    const head = (first: number): string =>
        [
            KNOB_PAGE_LIST,
            list.generation,
            knobListPosition(first, total),
            list.position,
            list.level,
            list.ring ? '1' : '0',
        ].join('~');
    const payloads: string[] = [];
    let current = head(0);
    let bytes = knobByteLength(current);
    let count = 0;
    list.entries.forEach((entry, index) => {
        const text = `~${knobPageEntryFields(entry).join('~')}`;
        const size = knobByteLength(text);
        if (count > 0 && bytes + size > maxBytes) {
            payloads.push(current);
            current = head(index);
            bytes = knobByteLength(current);
            count = 0;
        }
        current += text;
        bytes += size;
        count++;
    });
    payloads.push(current);
    return payloads;
}

/**
 * Reads one message of a page list.
 *
 * @param fields the fields behind the command, fields[0] is field 1
 * @returns the part, undefined for an invalid head (generation 0, no position field, a first entry beyond the total)
 */
export function parseKnobPageListPart(fields: readonly string[]): KnobPageListPart | undefined {
    const number = (field: string | undefined): number | undefined =>
        field !== undefined && /^\d{1,5}$/.test(field) ? Number(field) : undefined;
    const generation = number(fields[KNOB_PAGE_LIST_FIELDS.generation - 1]);
    const place = parseKnobListPosition(fields[KNOB_PAGE_LIST_FIELDS.position - 1]);
    const position = number(fields[KNOB_PAGE_LIST_FIELDS.current - 1]);
    const level = number(fields[KNOB_PAGE_LIST_FIELDS.level - 1]);
    if (
        generation === undefined ||
        generation < 1 ||
        generation > KNOB_PAGE_LIST_MAX_GENERATION ||
        !place ||
        position === undefined ||
        level === undefined ||
        (place.first >= place.total && (place.total > 0 || place.first > 0))
    ) {
        return undefined;
    }
    const part: KnobPageListPart = {
        generation,
        position,
        level,
        ring: fields[KNOB_PAGE_LIST_FIELDS.ring - 1] === '1',
        first: place.first,
        total: place.total,
        entries: [],
        dropped: 0,
    };
    const start = KNOB_PAGE_LIST_FIRST_FIELD - 1;
    const count = Math.floor((fields.length - start) / KNOB_PAGE_LIST_ENTRY_FIELDS);
    for (let k = 0; k < count; k++) {
        const at = start + k * KNOB_PAGE_LIST_ENTRY_FIELDS;
        if (place.first + k >= KNOB_PAGE_LIST_MAX_ENTRIES) {
            part.dropped++;
            continue;
        }
        const flags = number(fields[at + 4]) ?? 0;
        const entry: KnobPageEntry = { headline: fields[at], type: fields[at + 1], flags };
        const left = parseKnobPageSide(fields[at + 2]);
        const right = parseKnobPageSide(fields[at + 3]);
        if (left) {
            entry.left = left;
        }
        if (right) {
            entry.right = right;
        }
        part.entries.push(entry);
    }
    return part;
}

/**
 * Field 2 of the `pageType` of a page that is an entry of the list.
 *
 * @param generation generation of the list
 * @param position number of the entry
 * @returns `<generation>?<position>`
 */
export function knobPageTypePosition(generation: number, position: number): string {
    return `${generation}${KNOB_PAGE_LIST_SEPARATOR}${position}`;
}

/**
 * Reads field 2 of `pageType`.
 *
 * @param field content of the field, undefined when it is missing
 * @returns generation and entry, undefined for a page that is no entry of a list
 */
export function parseKnobPageTypePosition(
    field: string | undefined,
): { generation: number; position: number } | undefined {
    const match = /^(\d{1,5})\?(\d{1,5})$/.exec(field ?? '');
    return match && Number(match[1]) > 0 ? { generation: Number(match[1]), position: Number(match[2]) } : undefined;
}

/** an event `pageGo` */
export interface KnobPageGo {
    generation: number;
    position: number;
}

/**
 * Reads the fields of `event,pageGo,<generation>,<position>`.
 *
 * @param generation first field
 * @param position second field
 * @returns the event, undefined when a field is invalid
 */
export function parseKnobPageGo(generation: string | undefined, position: string | undefined): KnobPageGo | undefined {
    if (!/^\d{1,5}$/.test(generation ?? '') || !/^\d{1,5}$/.test(position ?? '')) {
        return undefined;
    }
    return { generation: Number(generation), position: Number(position) };
}

/**
 * The event as the knob sends it in `CustomRecv`.
 *
 * @param generation generation of the list the knob holds
 * @param position number of the entry
 * @returns `event,pageGo,<generation>,<position>`
 */
export function knobPageGoEvent(generation: number, position: number): string {
    return `event,${KNOB_PAGE_GO_METHOD},${generation},${position}`;
}

/**
 * The event as the knob sends it in `CustomRecv`.
 *
 * @param generation generation of the list the knob holds, 0 = none
 * @returns `event,pageList,<generation>`
 */
export function knobPageListEvent(generation: number): string {
    return `event,${KNOB_PAGE_LIST_METHOD},${generation}`;
}

/**
 * The target of a direction for an assignment, by the rule of the navigation: without a second target the first one
 * holds for both.
 *
 * @param side the direction of an entry
 * @param second the second assignment is chosen
 * @returns the target, undefined without one
 */
export function knobPageTarget(side: KnobPageSide | undefined, second: boolean): KnobPageTarget | undefined {
    return side ? (second ? (side.second ?? side.first) : side.first) : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// popups

/**
 * Popups a knob shows, as they are called in its events; `popupLight2` of the adapter is `popupLight`. What the knob opens
 * itself is a popup, what the adapter opens with `pageType~popup…~<name>~<page>?<n>~<icon>` is a page - unless `<page>` is
 * the one of the indicators in `weatherUpdate`: then it is the popup of a long press on the screensaver.
 */
export const KNOB_POPUPS = [
    'popupLight',
    'popupShutter',
    'popupShutter2',
    'popupTimer',
    'popupFan',
    'popupSlider',
    'popupNotify',
    'popupNotify3',
    'popupNotify4',
    'popupInSel',
] as const;

// ---------------------------------------------------------------------------------------------------------------
// E4: weatherUpdate of the screensaver `tiles` (page screensaver5)

/** places of the screensaver, same numbers as ScreenSaverConst.tiles */
export const KNOB_SCREENSAVER_SLOTS = { favorit: 1, bottom: 5, indicator: 7, mainIcon: 1 } as const;

/** number of fields of `weatherUpdate` of the ring, always all of them */
export const KNOB_WEATHER_FIELD_COUNT = 86;
/**
 * number of fields of `weatherUpdate` with the value of the main icon and the date window: always for the analog clock,
 * never for a NSPanel
 */
export const KNOB_WEATHER_FIELD_COUNT_ANALOG = 96;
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
    /** always empty, kept for a mask of the items that can be tapped */
    reserved: 87,
    /** {@link KnobZenithKind} of the value of the main icon, empty = no value for the rim */
    zenithKind: 88,
    /** the value as a number with a decimal point, a switch: 1 = on, 0 = off */
    zenithValue: 89,
    /** `number` only */
    zenithMin: 90,
    /** `number` only */
    zenithMax: 91,
    /** amount of one step, a switch: 1; 0 = the knob shows the value and does not set it */
    zenithStep: 92,
    /** `number` only: appended to the value as it is, a space in front of it belongs to the field */
    zenithUnit: 93,
    /** `boolean` only: `<true>:<false>`, RGB565 - always both, whatever the state is */
    zenithColors: 94,
    /** `boolean` only: `<true>?<false>`, empty = the texts on and off of `knobCfg` */
    zenithTexts: 95,
    /** text of the date window of the analog clock, e.g. `Fr 1` */
    dateWindow: 96,
} as const;

/** what the rim of the analog clock shows for the main icon: a value arc or the two arcs of a switch */
export type KnobZenithKind = 'number' | 'boolean';

/**
 * What turning does with the main icon of the analog clock: `state` = the knob reports the steps in `buttons.rotate`
 * only (a script of the user acts on it), `set` = the adapter writes the datapoint of the main icon itself. On the ring
 * there is no such choice: turning moves the ring, the main icon is the way out of the screensaver.
 */
export type KnobZenithRotate = 'state' | 'set';
/** all choices, in the order of the admin */
export const KNOB_ZENITH_ROTATES: readonly KnobZenithRotate[] = ['state', 'set'];
export const KNOB_ZENITH_ROTATE_DEFAULT: KnobZenithRotate = 'state';

/**
 * The choice of an item, a missing or invalid one replaced by {@link KNOB_ZENITH_ROTATE_DEFAULT}.
 *
 * @param value `knobRotate` of the item
 * @returns the choice
 */
export function knobZenithRotate(value: unknown): KnobZenithRotate {
    return value === 'set' || value === 'state' ? value : KNOB_ZENITH_ROTATE_DEFAULT;
}

/** the value of the main icon for the rim, numbers in the unit that is shown */
export type KnobZenithValue =
    | {
          kind: 'number';
          value: number;
          min: number;
          max: number;
          /** amount of one step, 0 = the knob does not set the value itself */
          step: number;
          /** appended to the value as it is */
          unit: string;
      }
    | {
          kind: 'boolean';
          value: boolean;
          /** 1 = the knob sets the value itself, 0 = it only shows it */
          step: 0 | 1;
          /** RGB565 colors of the two states, undefined = the color of the icon and the default of the knob */
          colors?: { on: number; off: number };
          /** texts of the two states, undefined = the texts on and off of `knobCfg` */
          texts?: { on: string; off: string };
      };

/** without `common.min` / `common.max` a number runs from 0 to 100 */
export const KNOB_ZENITH_RANGE_DEFAULT = { min: 0, max: 100 } as const;

/**
 * A number as it stands in a field: decimal point, at most 6 decimals, no exponent.
 *
 * @param value the number
 * @returns the text, '' for no number
 */
export function knobNumberField(value: number): string {
    if (!Number.isFinite(value)) {
        return '';
    }
    const text = value.toFixed(6).replace(/\.?0+$/, '');
    return text === '-0' ? '0' : text;
}

/**
 * The amount of one step: the one of the datapoint, without one 1 % of the range.
 *
 * @param min lower end of the range
 * @param max upper end of the range
 * @param step `common.step` in the unit of the range
 * @returns the step, always more than 0 for a range with max > min
 */
export function knobZenithStep(min: number, max: number, step?: number | null): number {
    if (typeof step === 'number' && Number.isFinite(step) && step > 0) {
        return Number(knobNumberField(step));
    }
    return Number(knobNumberField((max - min) / 100));
}

/**
 * The fields 87 to 96 of `weatherUpdate`. Texts lose the separators of the message.
 *
 * @param zenith value of the main icon, undefined = nothing for the rim
 * @param dateWindow text of the date window, '' = none (ring)
 * @returns 10 fields
 */
export function knobZenithFields(zenith: KnobZenithValue | undefined, dateWindow: string = ''): string[] {
    const clean = (text: string): string => text.replaceAll('~', '-');
    const fields = ['', '', '', '', '', '', '', '', '', clean(dateWindow)];
    const at = (field: number): number => field - KNOB_WEATHER_FIELDS.reserved;
    if (zenith?.kind === 'number') {
        fields[at(KNOB_WEATHER_FIELDS.zenithKind)] = zenith.kind;
        fields[at(KNOB_WEATHER_FIELDS.zenithValue)] = knobNumberField(zenith.value);
        fields[at(KNOB_WEATHER_FIELDS.zenithMin)] = knobNumberField(zenith.min);
        fields[at(KNOB_WEATHER_FIELDS.zenithMax)] = knobNumberField(zenith.max);
        fields[at(KNOB_WEATHER_FIELDS.zenithStep)] = knobNumberField(Math.max(0, zenith.step));
        fields[at(KNOB_WEATHER_FIELDS.zenithUnit)] = clean(zenith.unit);
    } else if (zenith?.kind === 'boolean') {
        fields[at(KNOB_WEATHER_FIELDS.zenithKind)] = zenith.kind;
        fields[at(KNOB_WEATHER_FIELDS.zenithValue)] = zenith.value ? '1' : '0';
        fields[at(KNOB_WEATHER_FIELDS.zenithStep)] = zenith.step ? '1' : '0';
        if (zenith.colors) {
            fields[at(KNOB_WEATHER_FIELDS.zenithColors)] = knobTwoColors(zenith.colors.on, zenith.colors.off);
        }
        if (zenith.texts) {
            const text = (value: string): string => clean(value).replaceAll(KNOB_TEXT_SEPARATOR, ' ');
            fields[at(KNOB_WEATHER_FIELDS.zenithTexts)] =
                `${text(zenith.texts.on)}${KNOB_TEXT_SEPARATOR}${text(zenith.texts.off)}`;
        }
    }
    return fields;
}

/** what the fields 87 to 96 of a `weatherUpdate` say */
export interface KnobWeatherExtension {
    /** value of the main icon, undefined = nothing for the rim (also for invalid fields) */
    zenith?: KnobZenithValue;
    /** text of the date window, '' = none */
    dateWindow: string;
}

/**
 * Reads the fields 87 to 96 of `weatherUpdate` the way the firmware does: missing fields are empty, an invalid value
 * (no number, maximum not above the minimum, a negative step) is no value.
 *
 * @param fields the message split at `~`, the command first - field n is `fields[n]`
 * @returns value of the main icon and the date window
 */
export function parseKnobWeatherExtension(fields: readonly string[]): KnobWeatherExtension {
    const field = (n: number): string => fields[n] ?? '';
    const number = (n: number): number => (/^-?\d+(\.\d+)?$/.test(field(n)) ? Number(field(n)) : NaN);
    const dateWindow = field(KNOB_WEATHER_FIELDS.dateWindow);
    const kind = field(KNOB_WEATHER_FIELDS.zenithKind);
    const value = number(KNOB_WEATHER_FIELDS.zenithValue);
    const step = number(KNOB_WEATHER_FIELDS.zenithStep);
    if (Number.isNaN(value) || Number.isNaN(step) || step < 0) {
        return { dateWindow };
    }
    if (kind === 'number') {
        const min = number(KNOB_WEATHER_FIELDS.zenithMin);
        const max = number(KNOB_WEATHER_FIELDS.zenithMax);
        if (Number.isNaN(min) || Number.isNaN(max) || max <= min) {
            return { dateWindow };
        }
        return {
            dateWindow,
            zenith: { kind, value, min, max, step, unit: field(KNOB_WEATHER_FIELDS.zenithUnit) },
        };
    }
    if (kind === 'boolean') {
        const zenith: KnobZenithValue = { kind, value: value !== 0, step: step > 0 ? 1 : 0 };
        const colors = parseKnobColors(field(KNOB_WEATHER_FIELDS.zenithColors));
        if (colors?.top !== undefined) {
            zenith.colors = { on: colors.bottom, off: colors.top };
        }
        const texts = field(KNOB_WEATHER_FIELDS.zenithTexts);
        const separator = texts.indexOf(KNOB_TEXT_SEPARATOR);
        if (separator >= 0) {
            zenith.texts = { on: texts.slice(0, separator), off: texts.slice(separator + 1) };
        }
        return { dateWindow, zenith };
    }
    return { dateWindow };
}

/**
 * The value a knob reported with `rotate`, as the adapter writes it: a number limited to the range and on the grid of
 * the steps (minimum + k * step), a switch only for 1 and 0.
 *
 * @param zenith what the knob was told about the main icon
 * @param value second field of the event
 * @returns the value to write, undefined for a value that is none or a main icon the knob must not set
 */
export function knobZenithTarget(zenith: KnobZenithValue | undefined, value: number): number | boolean | undefined {
    if (!zenith || !(zenith.step > 0) || !Number.isFinite(value)) {
        return undefined;
    }
    if (zenith.kind === 'boolean') {
        return value === 1 ? true : value === 0 ? false : undefined;
    }
    const steps = Math.round((Math.min(zenith.max, Math.max(zenith.min, value)) - zenith.min) / zenith.step);
    return Number(knobNumberField(Math.min(zenith.max, Math.max(zenith.min, zenith.min + steps * zenith.step))));
}

/**
 * The text of the date window of the analog clock: the first two letters of the short weekday in the language of the
 * panel, the first one a capital, and the day of the month - `Fr 1`, `Mo 10`. Chinese in the English form, the knob
 * has no Chinese characters.
 *
 * @param date the day, in local time
 * @param language language of the panel, e.g. `de` or `zh-cn`
 * @returns the text
 */
export function knobDateWindow(date: Date, language: string): string {
    let weekday: string;
    try {
        weekday = new Intl.DateTimeFormat(/^zh/i.test(language) ? 'en' : language || 'en', { weekday: 'short' }).format(
            date,
        );
    } catch {
        weekday = new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date);
    }
    const letters = Array.from(weekday.replace(/[^\p{L}]/gu, '')).slice(0, 2);
    const short = letters.length ? letters[0].toUpperCase() + letters.slice(1).join('') : '';
    return `${short} ${date.getDate()}`.trim();
}

// ---------------------------------------------------------------------------------------------------------------
// E5: event,rotate,<steps>[,<value>]

/** name of the event */
export const KNOB_ROTATE_METHOD = 'rotate';
/** the knob sends the sum of the steps at most this often; with a value the first step goes out at once */
export const KNOB_ROTATE_INTERVAL_MS = 250;
/** after a step of its own the knob shows its local value this long and ignores the one of `weatherUpdate` */
export const KNOB_ZENITH_HOLD_MS = 2500;

/** an event `rotate` */
export interface KnobRotate {
    /** sum of the steps since the last event, right = positive, never 0 */
    steps: number;
    /** the value the knob shows after these steps - only when it sets the value of the main icon itself */
    value?: number;
}

/**
 * Reads the fields of `event,rotate,<steps>[,<value>]`.
 *
 * @param steps first field
 * @param value second field, missing or empty = none
 * @returns the event, undefined without steps; a value that is no number is left out
 */
export function parseKnobRotate(steps: string | undefined, value?: string): KnobRotate | undefined {
    if (steps === undefined || !/^-?\d{1,5}$/.test(steps) || Number(steps) === 0) {
        return undefined;
    }
    const rotate: KnobRotate = { steps: Number(steps) };
    if (value !== undefined && /^-?\d{1,9}(\.\d{1,6})?$/.test(value)) {
        rotate.value = Number(value);
    }
    return rotate;
}

/**
 * The event as the knob sends it in `CustomRecv`.
 *
 * @param steps sum of the steps, right = positive
 * @param value the value the knob shows now, undefined = it does not set one
 * @returns `event,rotate,<steps>[,<value>]`
 */
export function knobRotateEvent(steps: number, value?: number | boolean): string {
    const field =
        value === undefined ? '' : `,${typeof value === 'boolean' ? (value ? '1' : '0') : knobNumberField(value)}`;
    return `event,${KNOB_ROTATE_METHOD},${Math.trunc(steps)}${field}`;
}

// ---------------------------------------------------------------------------------------------------------------
// pictures: <imageBase><id>.rgb

/** `imageBase` of a web panel, a route of the web server */
export const KNOB_WEB_IMAGE_BASE = '/knobimg/';
/** longest `imageBase` */
export const KNOB_IMAGE_BASE_MAX_LENGTH = 120;
/** extension of the picture files */
export const KNOB_IMAGE_EXTENSION = '.rgb';
/**
 * allowed picture ids: `w-<name>-<8 hex>` (weather) and `u-<8 hex>` (own), hex = start of the SHA-256 of the file; the
 * large pictures of the analog clock `w197-<name>-<8 hex>` and `u197-<8 hex>`; the covers of the media page
 * `c112-<8 hex>`
 */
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

/** the picture of the analog clock: the same format in 197 x 197 */
export const KNOB_IMAGE_LARGE = {
    ...KNOB_IMAGE,
    width: 197,
    height: 197,
    /** size of every file: 16 + 197 * 197 * 3 */
    fileBytes: 116_443,
} as const;

/**
 * the cover of the media page: the same format in 112 x 112, made by the adapter for every title and kept in memory
 * only. Round makes it the knob.
 */
export const KNOB_IMAGE_COVER = {
    ...KNOB_IMAGE,
    width: 112,
    height: 112,
    /** size of every file: 16 + 112 * 112 * 3 */
    fileBytes: 37_648,
} as const;

/** what a cover id starts with */
export const KNOB_COVER_ID_PREFIX = 'c112-';

/**
 * The id of a cover.
 *
 * @param hash first 8 hex characters of the SHA-256 of the file
 * @returns `c112-<hash>`
 */
export function knobCoverImageId(hash: string): string {
    return `${KNOB_COVER_ID_PREFIX}${hash}`;
}

/**
 * Type guard for the id of a cover.
 *
 * @param value value to check
 * @returns true for `c112-<8 hex>`
 */
export function isKnobCoverImageId(value: unknown): value is `c112-${string}` {
    return typeof value === 'string' && /^c112-[0-9a-f]{8}$/.test(value);
}

/** `small` = 148 x 132 for the ring, `large` = 197 x 197 for the analog clock */
export type KnobImageSize = 'small' | 'large';
export const KNOB_IMAGE_SIZES: readonly KnobImageSize[] = ['small', 'large'];
/** format of the screensaver pictures per size; the cover of the media page is {@link KNOB_IMAGE_COVER} */
export const KNOB_IMAGE_FORMATS: Readonly<Record<KnobImageSize, typeof KNOB_IMAGE | typeof KNOB_IMAGE_LARGE>> = {
    small: KNOB_IMAGE,
    large: KNOB_IMAGE_LARGE,
};
/** what stands behind `w` and `u` in the id of a picture */
export const KNOB_IMAGE_ID_SIZE: Readonly<Record<KnobImageSize, string>> = { small: '', large: '197' };
/** sub folder of `templates/knob` with the weather photos in this size */
export const KNOB_IMAGE_FOLDERS: Readonly<Record<KnobImageSize, string>> = { small: '148', large: '197' };

/**
 * The picture size a screensaver shows.
 *
 * @param kind kind of the screensaver
 * @returns `large` for the analog clock
 */
export function knobImageSizeOf(kind: KnobSaverKind): KnobImageSize {
    return kind === 'analog' ? 'large' : 'small';
}

/**
 * The id of a weather picture.
 *
 * @param name name of the picture
 * @param hash first 8 hex characters of the SHA-256 of the file
 * @param size size of the picture
 * @returns `w-<name>-<hash>` or `w197-<name>-<hash>`
 */
export function knobWeatherImageId(name: KnobWeatherPhoto, hash: string, size: KnobImageSize = 'small'): string {
    return `w${KNOB_IMAGE_ID_SIZE[size]}-${name}-${hash}`;
}

/**
 * The id of an own picture.
 *
 * @param hash first 8 hex characters of the SHA-256 of the file
 * @param size size of the picture
 * @returns `u-<hash>` or `u197-<hash>`
 */
export function knobOwnImageId(hash: string, size: KnobImageSize = 'small'): string {
    return `u${KNOB_IMAGE_ID_SIZE[size]}-${hash}`;
}

/**
 * The size a picture id stands for.
 *
 * @param id id of a picture
 * @returns the size, undefined for anything that is no id of a weather or an own picture
 */
export function knobImageSizeOfId(id: string): KnobImageSize | undefined {
    const match = /^[wu](197)?-/.exec(id);
    return match ? (match[1] ? 'large' : 'small') : undefined;
}

/** the picture formats a knob takes; which one a file must have says the start of its id */
export type KnobImageFormat = typeof KNOB_IMAGE | typeof KNOB_IMAGE_LARGE | typeof KNOB_IMAGE_COVER;

/**
 * The format of the file behind a picture id.
 *
 * @param id id of a picture
 * @returns the format, undefined for anything that is no id of a weather picture, an own picture or a cover
 */
export function knobImageFormatOfId(id: string): KnobImageFormat | undefined {
    if (isKnobCoverImageId(id)) {
        return KNOB_IMAGE_COVER;
    }
    const size = knobImageSizeOfId(id);
    return size ? KNOB_IMAGE_FORMATS[size] : undefined;
}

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

/** id of an own picture that was uploaded in the admin, in the size of the ring */
export type KnobOwnImageId = `u-${string}`;

/** where a picture that may change comes from: a fixed address or a state (`ScreensaverEntry.knobImageSource`) */
export type KnobImageSourceKind = 'url' | 'state';

/**
 * picture of the screensaver: `none`, the id of an uploaded picture, or `url` / `state` = the adapter fetches it from
 * `ScreensaverEntry.knobImageSource`; not set = weather picture of the favorit icon
 */
export type KnobImageSetting = 'none' | KnobImageSourceKind | KnobOwnImageId;

/**
 * Type guard for the id of an uploaded picture.
 *
 * @param value value to check
 * @returns true for `u-<8 hex>`
 */
export function isKnobOwnImageId(value: unknown): value is KnobOwnImageId {
    return typeof value === 'string' && /^u-[0-9a-f]{8}$/.test(value);
}

/**
 * Type guard for a picture the adapter fetches.
 *
 * @param value value to check
 * @returns true for `url` and `state`
 */
export function isKnobImageSourceKind(value: unknown): value is KnobImageSourceKind {
    return value === 'url' || value === 'state';
}

/**
 * An address as it may leave the instance (export, dump): name and password in front of the host are cut off.
 *
 * @param url address of a picture
 * @returns the address without them
 */
export function knobImageUrlWithoutLogin(url: string): string {
    return url.replace(/^(\s*https?:\/\/)[^/?#]*@/i, '$1');
}

/**
 * Type guard for the picture of the screensaver.
 *
 * @param value value to check
 * @returns true for `none`, `url`, `state` and the id of an own picture (`u-<8 hex>`)
 */
export function isKnobImageSetting(value: unknown): value is KnobImageSetting {
    return value === 'none' || isKnobImageSourceKind(value) || isKnobOwnImageId(value);
}

/** id of an own picture in the size of the analog clock (`ScreensaverEntry.knobImageLarge`) */
export type KnobLargeImageId = `u197-${string}`;

/**
 * Type guard for the id of an own large picture.
 *
 * @param value value to check
 * @returns true for `u197-<8 hex>`
 */
export function isKnobLargeImageId(value: unknown): value is KnobLargeImageId {
    return typeof value === 'string' && /^u197-[0-9a-f]{8}$/.test(value);
}

/** the kinds of weather an icon stands for, {@link knobWeatherPhoto} gives the photo of one */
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

/** extension of the weather photos in the package, the adapter decodes them into the format of the knob */
export const KNOB_WEATHER_PHOTO_EXTENSION = '.jpg';
/**
 * the weather photos, files `templates/knob/197/<name>.jpg` (analog clock) and `templates/knob/148/<name>.jpg` (ring, a
 * part of the same photo). The storm stands for the
 * tornado icon (the adapter shows it for dangerous wind as well), the two night pictures exist with a crescent and with
 * a full moon.
 */
export const KNOB_WEATHER_PHOTOS = [
    'sonnig',
    'klare-nacht-sichel',
    'klare-nacht-vollmond',
    'teilweise-bewoelkt',
    'wolkig-nacht-sichel',
    'wolkig-nacht-vollmond',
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
    'sturm',
    'sonnenuntergang',
] as const;
export type KnobWeatherPhoto = (typeof KNOB_WEATHER_PHOTOS)[number];

/** the weather whose photo has another name, per moon: [crescent, full moon] */
const WEATHER_PHOTO_OF: Partial<Record<KnobWeatherImage, readonly [KnobWeatherPhoto, KnobWeatherPhoto]>> = {
    'klare-nacht': ['klare-nacht-sichel', 'klare-nacht-vollmond'],
    'teilweise-bewoelkt-nacht': ['wolkig-nacht-sichel', 'wolkig-nacht-vollmond'],
    tornado: ['sturm', 'sturm'],
};

/**
 * Type guard for the name of a weather photo.
 *
 * @param value value to check
 * @returns true for a name of {@link KNOB_WEATHER_PHOTOS}
 */
export function isKnobWeatherPhoto(value: unknown): value is KnobWeatherPhoto {
    return KNOB_WEATHER_PHOTOS.some(name => name === value);
}

/**
 * The photo of a weather.
 *
 * @param image the weather
 * @param fullMoon the night pictures with the full moon instead of the crescent
 * @returns name of the photo
 */
export function knobWeatherPhoto(image: KnobWeatherImage, fullMoon: boolean = false): KnobWeatherPhoto {
    const other = WEATHER_PHOTO_OF[image];
    if (other) {
        return other[fullMoon ? 1 : 0];
    }
    return isKnobWeatherPhoto(image) ? image : 'sonnig';
}

/** length of a synodic month in days */
const MOON_MONTH_DAYS = 29.530588853;
/** a new moon: 2000-01-06 18:14 UTC */
const MOON_NEW_MS = Date.UTC(2000, 0, 6, 18, 14);
/** from this lit part of the moon on the night pictures show the full moon */
export const KNOB_FULL_MOON_MIN = 0.5;

/**
 * The lit part of the moon, from the mean length of the month alone. Up to half a day beside the real moon, enough to
 * choose a picture.
 *
 * @param date the time
 * @returns 0 = new moon to 1 = full moon
 */
export function knobMoonLit(date: Date): number {
    const months = (date.getTime() - MOON_NEW_MS) / (MOON_MONTH_DAYS * 86_400_000);
    return (1 - Math.cos(2 * Math.PI * (months - Math.floor(months)))) / 2;
}

/**
 * Whether the night pictures show the full moon: in the half of the month around it.
 *
 * @param date the time
 * @returns true from the first to the last quarter
 */
export function knobFullMoon(date: Date): boolean {
    return knobMoonLit(date) >= KNOB_FULL_MOON_MIN;
}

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

// ---------------------------------------------------------------------------------------------------------------
// media player: `entityUpd` of `cardMedia` - the fields of the NSPanel with other content in some of them and four more

/**
 * fields of `entityUpd` of the media page, counted from 1 behind the command. 1 to 58 are those of the NSPanel; for a
 * knob the headline (1) is not scrolled, title (15) and artist (17) come whole and without anything appended, the logo
 * (23 to 28) is empty. 59 to 62 only a knob gets.
 */
export const KNOB_MEDIA_FIELDS = {
    /** id of the card, always `media` */
    id: 14,
    /** title, '' = none */
    title: 15,
    titleColor: 16,
    /** the artist alone, without one the station */
    artist: 17,
    artistColor: 18,
    /** 0 to 100, '' = the player has no volume */
    volume: 19,
    /** icon of the middle option: pause or play */
    playIcon: 20,
    /** color of the on/off button, {@link KNOB_MEDIA_NO_POWER} = there is none */
    power: 21,
    /** icon of shuffle, '' = there is none, {@link KNOB_MEDIA_ICONS}.shuffleOff = off, any other = on */
    shuffle: 22,
    /** six fields, ignored by the knob and sent empty */
    logo: 23,
    /** first field of the five places of the toolbar, {@link KNOB_ITEM_FIELDS} each */
    items: 29,
    /** id of the cover ({@link knobCoverImageId}), '' = none */
    cover: 59,
    /** 1 = playing, 0 = paused or stopped */
    state: 60,
    /** length in whole seconds, '' = unknown (radio, stream) */
    duration: 61,
    /** position in whole seconds at the moment of sending, '' like the duration */
    position: 62,
} as const;

/** number of fields of `entityUpd` of the media page, a knob always gets all of them */
export const KNOB_MEDIA_FIELD_COUNT = 62;
/** number of fields of the NSPanel - what an older adapter sends to a knob */
export const KNOB_MEDIA_FIELD_COUNT_OLD = 58;
/** places of the toolbar */
export const KNOB_MEDIA_ITEMS = 5;
/** field 21 of a player without on/off */
export const KNOB_MEDIA_NO_POWER = 'disable';
/** field 14 and the id of every event of the page */
export const KNOB_MEDIA_ID = 'media';

/** longest title and artist in characters, cut without dots: the knob cuts hard at the edge of its line anyway */
export const KNOB_MEDIA_TITLE_MAX_CHARS = 120;
export const KNOB_MEDIA_ARTIST_MAX_CHARS = 80;
/** a message that is still too long shortens the artist down to this, then the title */
export const KNOB_MEDIA_ARTIST_MIN_CHARS = 20;

/** the adapter sends the position again when it differs this many seconds from what the knob counts */
export const KNOB_MEDIA_POSITION_JUMP_S = 2;
/** after an input of its own the knob ignores volume (field 19) or state (fields 20 and 60) of the adapter this long */
export const KNOB_MEDIA_HOLD_MS = 2500;
/** the volume display closes this long after the last step */
export const KNOB_MEDIA_VOLUME_SHOW_MS = 4000;
/** the adapter holds a message back at most this long for the cover of a new title */
export const KNOB_MEDIA_COVER_WAIT_MS = 500;

/** icons the knob draws itself or compares (icon_mapping.ts, a test keeps both equal) */
export const KNOB_MEDIA_ICONS = {
    pause: '\uE3E3',
    play: '\uE409',
    next: '\uE4AC',
    previous: '\uE4AD',
    volume: '\uE57D',
    power: '\uE424',
    shuffleOff: '\uE49D',
    music: '\uE759',
    musicOff: '\uE75A',
} as const;

/** MDI names of {@link KNOB_MEDIA_ICONS} */
export const KNOB_MEDIA_ICON_NAMES: Readonly<Record<keyof typeof KNOB_MEDIA_ICONS, string>> = {
    pause: 'pause',
    play: 'play',
    next: 'skip-next',
    previous: 'skip-previous',
    volume: 'volume-high',
    power: 'power',
    shuffleOff: 'shuffle-disabled',
    music: 'music',
    musicOff: 'music-off',
};

/** what the knob sends in `event,buttonPress2,media,<action>[,<value>]` - the events of the NSPanel */
export const KNOB_MEDIA_ACTIONS = {
    pause: 'media-pause',
    next: 'media-next',
    previous: 'media-back',
    shuffle: 'media-shuffle',
    off: 'media-OnOff',
    /** with the volume 0 to 100 as a whole number behind it */
    volume: 'volumeSlider',
} as const;

/** what a click on a place of the toolbar does: a press or a popup the knob opens itself */
export type KnobMediaItemAction =
    | 'button'
    | 'popupSlider'
    | 'popupTimer'
    | 'popupShutter'
    | 'popupShutter2'
    | 'popupInSel';

/**
 * What a click on a place of the toolbar does, by its type.
 *
 * @param type field +0 of the place
 * @returns the action, undefined for a place the knob does not offer
 */
export function knobMediaItemAction(type: string): KnobMediaItemAction | undefined {
    switch (type) {
        case 'button':
        case 'switch':
        case 'text':
        case 'light':
        case 'light2':
        case 'fan':
            return 'button';
        case 'number':
            return 'popupSlider';
        case 'timer':
            return 'popupTimer';
        case 'shutter':
            return 'popupShutter';
        case 'shutter2':
            return 'popupShutter2';
        case 'input_sel':
            return 'popupInSel';
    }
    return undefined;
}

/** a place of the toolbar */
export interface KnobMediaItem {
    /** place in the message, from 0 */
    slot: number;
    type: string;
    id: string;
    icon: string;
    /** color field as sent, may hold two colors ({@link parseKnobColors}) */
    color: string;
    name: string;
    value: string;
    action: KnobMediaItemAction;
}

/** what an `entityUpd` of the media page says */
export interface KnobMedia {
    id: string;
    title: string;
    titleColor: string;
    artist: string;
    artistColor: string;
    /** 0 to 100, undefined = the player has no volume */
    volume?: number;
    playIcon: string;
    /** the player can be switched off */
    power: boolean;
    /** icon of shuffle, '' = there is none */
    shuffleIcon: string;
    /** shuffle is on; false without shuffle */
    shuffle: boolean;
    /** the places a knob offers, in the order of the message */
    items: KnobMediaItem[];
    /** id of the cover, '' = none */
    cover: string;
    playing: boolean;
    /** seconds, undefined = unknown - then there is no position either */
    duration?: number;
    /** seconds at the moment the message was sent */
    position?: number;
}

/**
 * The fields 59 to 62 of `entityUpd` of the media page.
 *
 * @param media what to say
 * @param media.cover id of the cover, anything that is none is left out
 * @param media.playing true while it plays
 * @param media.duration length in seconds
 * @param media.position position in seconds; without a valid pair of both, both fields stay empty
 * @returns 4 fields
 */
export function knobMediaExtension(media: {
    cover?: string;
    playing: boolean;
    duration?: number | null;
    position?: number | null;
}): [string, string, string, string] {
    const time = knobMediaTimes(media.duration, media.position);
    return [
        media.cover !== undefined && isKnobCoverImageId(media.cover) ? media.cover : '',
        media.playing ? '1' : '0',
        time ? String(time.duration) : '',
        time ? String(time.position) : '',
    ];
}

/**
 * Duration and position as whole seconds the way a knob takes them: both or none.
 *
 * @param duration length in seconds
 * @param position position in seconds
 * @returns both, undefined for no number, a duration of 0 or a position behind the end
 */
export function knobMediaTimes(
    duration: number | null | undefined,
    position: number | null | undefined,
): { duration: number; position: number } | undefined {
    if (typeof duration !== 'number' || typeof position !== 'number') {
        return undefined;
    }
    const d = Math.floor(duration);
    const p = Math.floor(position);
    if (!Number.isFinite(d) || !Number.isFinite(p) || d <= 0 || p < 0 || p > d) {
        return undefined;
    }
    return { duration: d, position: p };
}

/**
 * Reads an `entityUpd` of the media page the way the firmware does: missing fields are empty, a message without the
 * fields 59 to 62 (older adapter) has no cover and no times and takes the state from the icon in field 20.
 *
 * @param fields the message split at `~`, the command first - field n is `fields[n]`
 * @returns what the message says
 */
export function parseKnobMedia(fields: readonly string[]): KnobMedia {
    const field = (n: number): string => fields[n] ?? '';
    const whole = (n: number): number | undefined => (/^\d{1,7}$/.test(field(n)) ? Number(field(n)) : undefined);
    const volume = whole(KNOB_MEDIA_FIELDS.volume);
    const items: KnobMediaItem[] = [];
    for (let slot = 0; slot < KNOB_MEDIA_ITEMS; slot++) {
        const first = KNOB_MEDIA_FIELDS.items + slot * KNOB_ITEM_FIELDS;
        const action = knobMediaItemAction(field(first));
        if (action) {
            items.push({
                slot,
                type: field(first),
                id: field(first + 1),
                icon: field(first + 2),
                color: field(first + 3),
                name: field(first + 4),
                value: field(first + 5),
                action,
            });
        }
    }
    const shuffleIcon = field(KNOB_MEDIA_FIELDS.shuffle);
    const cover = field(KNOB_MEDIA_FIELDS.cover);
    const time = knobMediaTimes(whole(KNOB_MEDIA_FIELDS.duration), whole(KNOB_MEDIA_FIELDS.position));
    const media: KnobMedia = {
        id: field(KNOB_MEDIA_FIELDS.id),
        title: field(KNOB_MEDIA_FIELDS.title),
        titleColor: field(KNOB_MEDIA_FIELDS.titleColor),
        artist: field(KNOB_MEDIA_FIELDS.artist),
        artistColor: field(KNOB_MEDIA_FIELDS.artistColor),
        playIcon: field(KNOB_MEDIA_FIELDS.playIcon),
        power: field(KNOB_MEDIA_FIELDS.power) !== KNOB_MEDIA_NO_POWER,
        shuffleIcon,
        shuffle: shuffleIcon !== '' && shuffleIcon !== KNOB_MEDIA_ICONS.shuffleOff,
        items,
        cover: isKnobCoverImageId(cover) ? cover : '',
        playing:
            fields.length > KNOB_MEDIA_FIELDS.state
                ? field(KNOB_MEDIA_FIELDS.state) === '1'
                : field(KNOB_MEDIA_FIELDS.playIcon) === KNOB_MEDIA_ICONS.pause,
    };
    if (volume !== undefined && volume <= 100) {
        media.volume = volume;
    }
    if (time) {
        media.duration = time.duration;
        media.position = time.position;
    }
    return media;
}

/** an option in the arch of the media page */
export type KnobMediaOption =
    | { kind: 'pause' | 'next' | 'previous' | 'volume' | 'off' | 'shuffle' }
    | { kind: 'item'; item: KnobMediaItem };

/**
 * The options of the media page as they lie on the arch, from the rest position (the first one) to the right, going
 * round: pause/play, next, [volume], the places, off, shuffle, previous. At rest previous stands left and next right.
 *
 * @param media what the page says
 * @param mode operating mode: `direct` has no unfocused state, so the volume is an option right of next
 * @returns the options, never less than three
 */
export function knobMediaOptions(media: KnobMedia, mode: KnobMode): KnobMediaOption[] {
    const options: KnobMediaOption[] = [{ kind: 'pause' }, { kind: 'next' }];
    if (mode === 'direct' && media.volume !== undefined) {
        options.push({ kind: 'volume' });
    }
    for (const item of media.items) {
        options.push({ kind: 'item', item });
    }
    if (media.power) {
        options.push({ kind: 'off' });
    }
    if (media.shuffleIcon !== '') {
        options.push({ kind: 'shuffle' });
    }
    options.push({ kind: 'previous' });
    return options;
}

/**
 * The options in the order of the ring of the knob: like every ring it counts its places to the left, a step to the
 * right brings the left neighbour up. Place 0 is pause/play, place 1 previous, the last one next.
 *
 * @param media what the page says
 * @param mode operating mode
 * @returns the options by the place in the ring
 */
export function knobMediaRing(media: KnobMedia, mode: KnobMode): KnobMediaOption[] {
    const [rest, ...right] = knobMediaOptions(media, mode);
    return [rest, ...right.reverse()];
}

/**
 * A name for an option that stays the same from message to message: the selection stays on it.
 *
 * @param option the option
 * @returns `pause`, `next`, ... or `item<place>`
 */
export function knobMediaOptionKey(option: KnobMediaOption): string {
    return option.kind === 'item' ? `item${option.item.slot}` : option.kind;
}

/**
 * The position a knob shows some time after a message: it counts on by itself while it plays, up to the end.
 *
 * @param position position of the message in seconds
 * @param duration length in seconds
 * @param playing state of the message
 * @param elapsedMs time since the message
 * @returns the position in seconds, not rounded
 */
export function knobMediaPositionAt(position: number, duration: number, playing: boolean, elapsedMs: number): number {
    return playing ? Math.min(duration, position + Math.max(0, elapsedMs) / 1000) : Math.min(duration, position);
}

/**
 * A time the way the knob shows it: `m:ss`, from an hour on `h:mm:ss` (formatHMS of the adapter).
 *
 * @param seconds the time
 * @returns the text
 */
export function knobMediaTime(seconds: number): string {
    const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * Cuts a title or an artist to a number of characters - at a character, without dots.
 *
 * @param text the text
 * @param maxChars longest text
 * @returns the text or its beginning
 */
export function cutKnobMediaText(text: string, maxChars: number): string {
    const chars = Array.from(text);
    return chars.length <= maxChars ? text : chars.slice(0, Math.max(0, maxChars)).join('').trimEnd();
}

// ---------------------------------------------------------------------------------------------------------------
// what moves behind a popup of a blind

/** kinds of a cover; a knob draws shutter, awning and gate, the others like a shutter for now */
export type KnobCoverKind = 'shutter' | 'awning' | 'gate' | 'blinds' | 'curtain' | 'window';

/** an icon of a blind and what it stands for */
export interface KnobCoverIcon {
    /** MDI name of the icon */
    icon: string;
    /** the character the adapter sends for it (icon_mapping.ts, a test keeps both equal) */
    glyph: string;
    kind: KnobCoverKind;
}

/**
 * Kind of a cover per icon - the knob tells it by the icon of the item (field +2 in a grid, field 4 of `pageType`, field 5
 * of `popupShutter`) alone. Never by the icons of the buttons. Every other icon is a shutter.
 */
export const KNOB_COVER_ICONS: readonly KnobCoverIcon[] = [
    { icon: 'window-shutter', glyph: '\uF11B', kind: 'shutter' },
    { icon: 'window-shutter-25', glyph: '\uFD42', kind: 'shutter' },
    { icon: 'window-shutter-50', glyph: '\uFD43', kind: 'shutter' },
    { icon: 'window-shutter-75', glyph: '\uFD44', kind: 'shutter' },
    { icon: 'window-shutter-open', glyph: '\uF11D', kind: 'shutter' },
    { icon: 'window-shutter-alert', glyph: '\uF11C', kind: 'shutter' },
    { icon: 'window-shutter-auto', glyph: '\uFBA2', kind: 'shutter' },
    { icon: 'window-shutter-cog', glyph: '\uFA89', kind: 'shutter' },
    { icon: 'window-shutter-settings', glyph: '\uFA8A', kind: 'shutter' },
    { icon: 'roller-shade', glyph: '\uFA6A', kind: 'shutter' },
    { icon: 'roller-shade-closed', glyph: '\uFA6B', kind: 'shutter' },
    { icon: 'awning', glyph: '\uFB86', kind: 'awning' },
    { icon: 'awning-outline', glyph: '\uFB87', kind: 'awning' },
    { icon: 'umbrella', glyph: '\uE549', kind: 'awning' },
    { icon: 'umbrella-outline', glyph: '\uE54A', kind: 'awning' },
    { icon: 'umbrella-closed', glyph: '\uE9AF', kind: 'awning' },
    { icon: 'umbrella-closed-outline', glyph: '\uF3E1', kind: 'awning' },
    { icon: 'umbrella-closed-variant', glyph: '\uF3E0', kind: 'awning' },
    { icon: 'umbrella-beach', glyph: '\uF889', kind: 'awning' },
    { icon: 'umbrella-beach-outline', glyph: '\uF88A', kind: 'awning' },
    { icon: 'shield-sun', glyph: '\uF05C', kind: 'awning' },
    { icon: 'shield-sun-outline', glyph: '\uF05D', kind: 'awning' },
    { icon: 'garage', glyph: '\uE6D8', kind: 'gate' },
    { icon: 'garage-open', glyph: '\uE6D9', kind: 'gate' },
    { icon: 'garage-alert', glyph: '\uE871', kind: 'gate' },
    { icon: 'garage-lock', glyph: '\uF7FA', kind: 'gate' },
    { icon: 'garage-variant', glyph: '\uF2D2', kind: 'gate' },
    { icon: 'garage-open-variant', glyph: '\uF2D3', kind: 'gate' },
    { icon: 'garage-alert-variant', glyph: '\uF2D4', kind: 'gate' },
    { icon: 'garage-variant-lock', glyph: '\uF7FB', kind: 'gate' },
    { icon: 'gate', glyph: '\uE298', kind: 'gate' },
    { icon: 'gate-open', glyph: '\uF169', kind: 'gate' },
    { icon: 'gate-alert', glyph: '\uF7F7', kind: 'gate' },
    { icon: 'gate-arrow-left', glyph: '\uF7F6', kind: 'gate' },
    { icon: 'gate-arrow-right', glyph: '\uF168', kind: 'gate' },
    { icon: 'boom-gate', glyph: '\uEE85', kind: 'gate' },
    { icon: 'boom-gate-outline', glyph: '\uEE8A', kind: 'gate' },
    { icon: 'boom-gate-up', glyph: '\uF7F8', kind: 'gate' },
    { icon: 'boom-gate-up-outline', glyph: '\uF7F9', kind: 'gate' },
    { icon: 'boom-gate-alert', glyph: '\uEE86', kind: 'gate' },
    { icon: 'boom-gate-alert-outline', glyph: '\uEE87', kind: 'gate' },
    { icon: 'boom-gate-arrow-up', glyph: '\uEE8B', kind: 'gate' },
    { icon: 'boom-gate-arrow-up-outline', glyph: '\uEE8C', kind: 'gate' },
    { icon: 'boom-gate-arrow-down', glyph: '\uEE88', kind: 'gate' },
    { icon: 'boom-gate-arrow-down-outline', glyph: '\uEE89', kind: 'gate' },
    { icon: 'blinds', glyph: '\uE0AB', kind: 'blinds' },
    { icon: 'blinds-open', glyph: '\uF010', kind: 'blinds' },
    { icon: 'blinds-horizontal', glyph: '\uFA2A', kind: 'blinds' },
    { icon: 'blinds-horizontal-closed', glyph: '\uFA2B', kind: 'blinds' },
    { icon: 'blinds-vertical', glyph: '\uFA2C', kind: 'blinds' },
    { icon: 'blinds-vertical-closed', glyph: '\uFA2D', kind: 'blinds' },
    { icon: 'curtains', glyph: '\uF845', kind: 'curtain' },
    { icon: 'curtains-closed', glyph: '\uF846', kind: 'curtain' },
    { icon: 'window-closed', glyph: '\uE5AD', kind: 'window' },
    { icon: 'window-closed-variant', glyph: '\uF1DA', kind: 'window' },
    { icon: 'window-open', glyph: '\uE5B0', kind: 'window' },
    { icon: 'window-open-variant', glyph: '\uF1DB', kind: 'window' },
    { icon: 'window-open-hinged-variant', glyph: '\uFD41', kind: 'window' },
    { icon: 'window-tilt-variant', glyph: '\uFD40', kind: 'window' },
    { icon: 'door', glyph: '\uE819', kind: 'window' },
    { icon: 'door-open', glyph: '\uE81B', kind: 'window' },
    { icon: 'door-closed', glyph: '\uE81A', kind: 'window' },
    { icon: 'door-closed-lock', glyph: '\uF0AE', kind: 'window' },
    { icon: 'door-closed-cancel', glyph: '\uFC92', kind: 'window' },
    { icon: 'door-sliding', glyph: '\uF81D', kind: 'window' },
    { icon: 'door-sliding-open', glyph: '\uF81F', kind: 'window' },
    { icon: 'door-sliding-lock', glyph: '\uF81E', kind: 'window' },
];

/**
 * Icons whose name sounds like a cover and that are none. A test looks for the words in the names of all icons: a new icon
 * belongs here or in {@link KNOB_COVER_ICONS}.
 */
export const KNOB_COVER_NOT_ICONS: readonly string[] = [
    'car-door',
    'car-door-lock',
    'car-door-lock-open',
    'dock-window',
    'gate-and',
    'gate-buffer',
    'gate-nand',
    'gate-nor',
    'gate-not',
    'gate-or',
    'gate-xnor',
    'gate-xor',
    'train-car-passenger-door',
    'train-car-passenger-door-open',
    'window-close',
    'window-maximize',
    'window-minimize',
    'window-restore',
];

const coverKindByGlyph: ReadonlyMap<string, KnobCoverKind> = new Map(
    KNOB_COVER_ICONS.map(({ glyph, kind }): [string, KnobCoverKind] => [glyph, kind]),
);

/**
 * What the icon of a blind stands for.
 *
 * @param glyph icon field as sent, without font suffix
 * @returns the kind, `shutter` for an empty field and every other icon
 */
export function knobCoverKind(glyph: string): KnobCoverKind {
    return coverKindByGlyph.get(glyph) ?? 'shutter';
}
