/**
 * Messages of the panel model `knob`, as far as they differ from those of the NSPanel (src/lib/types/knob.ts): the mask
 * of the second functions, the second color of an icon, the settings, the media page and the shortening to the size of
 * one message.
 */
import {
    clampKnobAcceleration,
    cutKnobListText,
    cutKnobMediaText,
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_CFG,
    KNOB_CFG_ALARM_INPUT,
    KNOB_CFG_MODE,
    KNOB_CFG_SAVER_KIND,
    KNOB_COLOR_SEPARATOR,
    KNOB_ITEM_FIELDS,
    KNOB_LIST_KIND,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_LIST_NAME_CHARS,
    KNOB_LIST_VALUE_CHARS,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_MEDIA_ARTIST_MAX_CHARS,
    KNOB_MEDIA_ARTIST_MIN_CHARS,
    KNOB_MEDIA_ID,
    KNOB_MEDIA_ITEMS,
    KNOB_MEDIA_TITLE_MAX_CHARS,
    KNOB_SELECT_ENTRY_CHARS,
    KNOB_SELECT_SEPARATOR,
    KNOB_TEXT_SEPARATOR,
    KNOB_TEXTS,
    knobListPosition,
    knobSecondFunctionMask,
    type KnobListKind,
    type KnobPanelConfig,
    type KnobAlarmInput,
    type KnobText,
} from '../types/knob';

/** What a shortened text ends with */
const DOTS = '...';
/** A name or value is never shortened to less than one character and the dots */
const MIN_CHARS = DOTS.length + 1;

const NAME = 4;
const VALUE = 5;
const COLOR = 3;

const byteLength = (text: string): number => Buffer.byteLength(text, 'utf8');

/**
 * Shortens a text to a number of characters.
 *
 * @param text the text
 * @param maxChars longest text, the dots included
 * @returns the text, or its beginning with `...`
 */
function cutChars(text: string, maxChars: number): string {
    const chars = Array.from(text);
    return chars.length <= maxChars
        ? text
        : `${chars
              .slice(0, maxChars - DOTS.length)
              .join('')
              .trimEnd()}${DOTS}`;
}

/**
 * Whether the value of an item is a text that may be shortened: not the state of a switch (1 / 0) and no value with
 * sub fields (`42|0|100` of a number).
 *
 * @param value value field of an item
 * @returns true for a text
 */
function isTextValue(value: string): boolean {
    return value !== '1' && value !== '0' && !value.includes('|');
}

/**
 * Builds a message with items and shortens it to the size of one message, only as far as needed: first the names of
 * the items (the longest first), then their values, then the second colors are left out. The number of fields never
 * changes. A message that is still too long is given back as short as possible - the send queue drops it.
 *
 * @param head everything in front of the first item, without a separator at the end
 * @param items items with 6 fields each, '' = empty place
 * @param tail fields behind the last item
 * @param options more about the message
 * @param options.behind items behind the tail, shortened together with the others
 * @param options.end fields behind everything else, never shortened (value of the main icon, date window)
 * @param options.maxBytes largest message in bytes
 * @returns the message
 */
export function fitKnobItems(
    head: string,
    items: readonly string[],
    tail: readonly string[] = [],
    options: { behind?: readonly string[]; end?: readonly string[]; maxBytes?: number } = {},
): string {
    const { behind = [], end = [], maxBytes = KNOB_MAX_PAYLOAD_BYTES } = options;
    const empty = '~'.repeat(KNOB_ITEM_FIELDS - 1);
    let fields = [...items, ...behind].map(item => (item || empty).split('~'));
    const build = (): string => {
        const places = fields.map(f => f.join('~'));
        return [head, ...places.slice(0, items.length), ...tail, ...places.slice(items.length), ...end].join('~');
    };
    const fits = (): boolean => byteLength(build()) <= maxBytes;

    for (const [index, allowed] of [
        [NAME, (): boolean => true],
        [VALUE, isTextValue],
    ] as const) {
        if (fits()) {
            return build();
        }
        const original = fields;
        const shortenable = (f: string[]): boolean => f.length === KNOB_ITEM_FIELDS && allowed(f[index]);
        const longest = Math.max(0, ...original.filter(shortenable).map(f => Array.from(f[index]).length));
        for (let max = longest - 1; max >= MIN_CHARS && !fits(); max--) {
            fields = original.map(f => (shortenable(f) ? f.with(index, cutChars(f[index], max)) : f));
        }
    }
    if (!fits()) {
        fields = fields.map(f =>
            f.length === KNOB_ITEM_FIELDS ? f.with(COLOR, f[COLOR].split(KNOB_COLOR_SEPARATOR)[0]) : f,
        );
    }
    return build();
}

/**
 * Shortens one text of a message to the size of one message.
 *
 * @param build builds the message with the text
 * @param text the text
 * @param maxBytes largest message in bytes
 * @returns the message, the text ends with `...` when it was shortened
 */
export function fitKnobText(
    build: (text: string) => string,
    text: string,
    maxBytes: number = KNOB_MAX_PAYLOAD_BYTES,
): string {
    const message = build(text);
    if (byteLength(message) <= maxBytes) {
        return message;
    }
    const room = maxBytes - byteLength(build('')) - DOTS.length;
    let cut = '';
    let bytes = 0;
    for (const char of text) {
        bytes += byteLength(char);
        if (bytes > room) {
            break;
        }
        cut += char;
    }
    return build(`${cut.trimEnd()}${DOTS}`);
}

/** What decides about the second function of an item, see {@link hasKnobSecondFunction} */
export interface KnobItemTraits {
    /** role of the item */
    role?: string;
    /** the item has a long press of its own: a state, a page or the details of a device */
    longPress: boolean;
}

/** Types of an item that have a popup behind a second press */
const SECOND_FUNCTION_TYPES: ReadonlySet<string> = new Set(['light', 'light2', 'fan', 'number']);

/**
 * Whether a double click on an item does something else than two clicks. Only there the knob waits for a second click.
 *
 * @param payload the item as sent
 * @param traits what the payload does not tell
 * @returns true when the item has a second function
 */
export function hasKnobSecondFunction(payload: string, traits: KnobItemTraits | undefined): boolean {
    const type = payload.split('~', 1)[0];
    // a click on a selection opens its popup already
    if (!type || !traits || type === 'input_sel') {
        return false;
    }
    return traits.longPress || (SECOND_FUNCTION_TYPES.has(type) && traits.role !== 'volume.mute');
}

/**
 * The settings of a knob: `knobCfg~<mode>~<focus>~<imageBase>~<texts>~<screensaver>~<acceleration>~<saverKind>~<alarmInput>`.
 * Always all fields, also when only one changed: the knob takes a missing one for its default.
 *
 * @param config settings of the panel
 * @param imageBase start of the picture address, '' = no pictures
 * @param texts texts of the user interface
 * @param acceleration acceleration of turning a value, 0 to 100
 * @param alarmInput how a code is entered on the alarm page
 * @returns the message
 */
export function knobCfgPayload(
    config: KnobPanelConfig,
    imageBase: string,
    texts: Readonly<Record<KnobText, string>>,
    acceleration: number,
    alarmInput: KnobAlarmInput,
): string {
    return [
        KNOB_CFG,
        KNOB_CFG_MODE[config.mode],
        String(config.focusTimeout),
        imageBase,
        KNOB_TEXTS.map(key => texts[key]).join(KNOB_TEXT_SEPARATOR),
        config.manualScreensaver ? '1' : '0',
        String(clampKnobAcceleration(acceleration)),
        KNOB_CFG_SAVER_KIND[config.screensaver] ?? KNOB_CFG_SAVER_KIND.ring,
        String(KNOB_CFG_ALARM_INPUT[alarmInput] ?? KNOB_CFG_ALARM_INPUT[KNOB_ALARM_INPUT_DEFAULT]),
    ].join('~');
}

/** the parts of the `entityUpd` of the media page of a knob; no text may contain `~` */
export interface KnobMediaMessage {
    headline: string;
    /** the 12 fields of both directions */
    navigation: string;
    title: string;
    titleColor: string;
    artist: string;
    artistColor: string;
    /** 0 to 100, '' = no volume */
    volume: string;
    /** character of the icon pause or play */
    playIcon: string;
    /** color of the on/off button or `disable` */
    power: string;
    /** character of the icon of shuffle, '' = none */
    shuffle: string;
    /** the places of the toolbar, 6 fields each, '' = empty place */
    items: readonly string[];
    /** the fields 59 to 62 (knobMediaExtension) */
    extension: readonly string[];
}

/**
 * The `entityUpd` of the media page of a knob, always with 62 fields: title and artist whole up to their limits, the
 * logo empty. A message that is too long is shortened only as far as needed:
 * first the places like in every list ({@link fitKnobItems}), then the artist down to
 * {@link KNOB_MEDIA_ARTIST_MIN_CHARS} characters, then the title - both without dots. Headline, navigation and the
 * fields 59 to 62 are never shortened; what is still too long then is dropped by the send queue.
 *
 * @param message the parts of the message
 * @param maxBytes largest message in bytes
 * @returns the message
 */
export function fitKnobMedia(message: KnobMediaMessage, maxBytes: number = KNOB_MAX_PAYLOAD_BYTES): string {
    const items = Array.from({ length: KNOB_MEDIA_ITEMS }, (_unused, k) => message.items[k] ?? '');
    const build = (title: string, artist: string): string =>
        fitKnobItems(
            [
                'entityUpd',
                message.headline,
                message.navigation,
                KNOB_MEDIA_ID,
                title,
                message.titleColor,
                artist,
                message.artistColor,
                message.volume,
                message.playIcon,
                message.power,
                message.shuffle,
                // the logo: six fields the knob ignores
                '~'.repeat(KNOB_ITEM_FIELDS - 1),
            ].join('~'),
            items,
            message.extension,
            { maxBytes },
        );
    let title = cutKnobMediaText(message.title, KNOB_MEDIA_TITLE_MAX_CHARS);
    let artist = cutKnobMediaText(message.artist, KNOB_MEDIA_ARTIST_MAX_CHARS);
    let result = build(title, artist);
    for (const [text, min, set] of [
        [artist, KNOB_MEDIA_ARTIST_MIN_CHARS, (value: string): string => (artist = value)],
        [title, 0, (value: string): string => (title = value)],
    ] as const) {
        const chars = Array.from(text);
        let over = byteLength(result) - maxBytes;
        if (over <= 0) {
            break;
        }
        while (over > 0 && chars.length > min) {
            over -= byteLength(chars.pop() ?? '');
        }
        set(chars.join('').trimEnd());
        result = build(title, artist);
    }
    return result;
}

/** one message of a list that comes in several messages */
export interface KnobMessagePart {
    /** number of the first entry of the part in the whole list */
    first: number;
    payload: string;
}

/** a list in its parts */
export interface KnobSplit {
    /** the messages in the order they are sent */
    parts: KnobMessagePart[];
    /** number of entries per part, ascending by `first` - hand it in again to keep the parts as they are */
    layout: number[];
    /** entries of the list after leaving out the empty ones and cutting at {@link KNOB_LIST_MAX_ENTRIES} */
    total: number;
}

/**
 * Whether a layout can be kept: it covers exactly the entries and no part is empty or larger than allowed.
 *
 * @param layout number of entries per part
 * @param total number of entries
 * @param maxPerPart most entries of a part
 * @returns true for a layout that fits the list
 */
function isLayoutOf(layout: readonly number[] | undefined, total: number, maxPerPart: number): layout is number[] {
    return (
        !!layout &&
        layout.length > 0 &&
        layout.every(count => Number.isInteger(count) && count >= (total === 0 ? 0 : 1) && count <= maxPerPart) &&
        layout.reduce((sum, count) => sum + count, 0) === total &&
        (total > 0 || layout.length === 1)
    );
}

/**
 * Fills parts from the front: into every part as many entries as fit into one message.
 *
 * @param total number of entries
 * @param maxPerPart most entries of a part
 * @param fits whether the part with the entries `first` to `first + count - 1` fits into one message
 * @returns number of entries per part; a list without entries has one empty part
 */
function fillParts(total: number, maxPerPart: number, fits: (first: number, count: number) => boolean): number[] {
    const layout: number[] = [];
    for (let first = 0; first < total;) {
        let count = 1;
        while (first + count < total && count < maxPerPart && fits(first, count + 1)) {
            count++;
        }
        layout.push(count);
        first += count;
    }
    return layout.length ? layout : [0];
}

/**
 * The `entityUpd` messages of a list page of a knob (`cardEntities`, `cardSchedule`): all entries, spread over as many
 * messages as needed. Every part has the layout of the grid - head, 20 places, the mask of the second functions of its
 * places in field 134 - and behind it `<first>?<total>` in field 135 and the kind in field 136.
 *
 * Empty items are left out, what lies behind {@link KNOB_LIST_MAX_ENTRIES} is cut off, names are shortened to
 * {@link KNOB_LIST_NAME_CHARS} and value texts to {@link KNOB_LIST_VALUE_CHARS} characters. Every part takes as many
 * entries as fit into one message, at most {@link KNOB_MAX_ITEMS}. A layout handed in is kept as long as it covers the
 * entries and every part still fits: then a changed value changes exactly one part.
 *
 * @param head command, headline and navigation, without a separator at the end
 * @param items the entries with 6 fields each, '' = none
 * @param secondFunctions per item: it has a second function
 * @param kind how the knob draws the list
 * @param options more about the list
 * @param options.layout number of entries per part of the last call
 * @param options.maxBytes largest message in bytes
 * @returns the parts, ascending
 */
export function splitKnobList(
    head: string,
    items: readonly string[],
    secondFunctions: readonly boolean[],
    kind: KnobListKind,
    options: { layout?: readonly number[]; maxBytes?: number } = {},
): KnobSplit {
    const { maxBytes = KNOB_MAX_PAYLOAD_BYTES } = options;
    const entries: { payload: string; second: boolean }[] = [];
    items.forEach((item, i) => {
        if (item === '' || item.split('~', 1)[0] === '' || entries.length >= KNOB_LIST_MAX_ENTRIES) {
            return;
        }
        const fields = item.split('~');
        if (fields.length === KNOB_ITEM_FIELDS) {
            fields[NAME] = cutKnobListText(fields[NAME], KNOB_LIST_NAME_CHARS);
            if (isTextValue(fields[VALUE])) {
                fields[VALUE] = cutKnobListText(fields[VALUE], KNOB_LIST_VALUE_CHARS);
            }
        }
        entries.push({ payload: fields.join('~'), second: secondFunctions[i] === true });
    });
    const total = entries.length;
    const empty = '~'.repeat(KNOB_ITEM_FIELDS - 1);
    const fields = (first: number, count: number): { places: string[]; tail: string[] } => {
        const part = entries.slice(first, first + count);
        return {
            places: Array.from({ length: KNOB_MAX_ITEMS }, (_unused, k) => part[k]?.payload ?? ''),
            tail: [
                String(knobSecondFunctionMask(part.map(entry => entry.second))),
                knobListPosition(first, total),
                KNOB_LIST_KIND[kind],
            ],
        };
    };
    // shortening is only the net for a single entry that is too long for a message of its own
    const build = (first: number, count: number): string => {
        const { places, tail } = fields(first, count);
        return fitKnobItems(head, places, tail, { maxBytes });
    };
    const fits = (first: number, count: number): boolean => {
        const { places, tail } = fields(first, count);
        return byteLength([head, ...places.map(place => place || empty), ...tail].join('~')) <= maxBytes;
    };
    let layout: number[] | undefined;
    if (isLayoutOf(options.layout, total, KNOB_MAX_ITEMS)) {
        let first = 0;
        const kept = options.layout.every(count => {
            const ok = fits(first, count);
            first += count;
            return ok;
        });
        layout = kept ? [...options.layout] : undefined;
    }
    layout ??= fillParts(total, KNOB_MAX_ITEMS, fits);
    const parts: KnobMessagePart[] = [];
    let first = 0;
    for (const count of layout) {
        parts.push({ first, payload: build(first, count) });
        first += count;
    }
    return { parts, layout, total };
}

/**
 * An entry, the headline or the current text of the selection popup of a knob: one line, without the separators of the
 * message, at most {@link KNOB_SELECT_ENTRY_CHARS} characters. The knob wraps the text itself.
 *
 * @param text the text
 * @returns the text as it is sent
 */
export function knobSelectText(text: string | null | undefined): string {
    const plain = (text ?? '')
        .replaceAll(KNOB_SELECT_SEPARATOR, ' ')
        .replaceAll('~', '-')
        .replaceAll('_', ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return cutKnobListText(plain, KNOB_SELECT_ENTRY_CHARS);
}

/** the head of `entityUpdateDetail2` of the selection popup */
export interface KnobSelectHead {
    id: string;
    /** RGB565 color */
    color: string;
    headline: string;
    /** field 5, the active entry as text; not given = the text of the active entry of the list */
    current?: string;
}

/**
 * The `entityUpdateDetail2` messages of the selection popup of a knob: all entries (at most
 * {@link KNOB_LIST_MAX_ENTRIES}), spread over as many messages as needed, every one with the whole head, the number of
 * the active entry in field 7 and `<first>?<total>` in field 8. The part with the active entry comes first, the popup
 * opens there; the others follow ascending.
 *
 * @param head id, color and headline
 * @param texts the entries
 * @param active number of the active entry, undefined or out of range = none
 * @param options more about the list
 * @param options.layout number of entries per part of the last call
 * @param options.maxBytes largest message in bytes
 * @returns the parts in the order they are sent; `layout` counts ascending by `first`
 */
export function splitKnobSelection(
    head: KnobSelectHead,
    texts: readonly string[],
    active: number | undefined,
    options: { layout?: readonly number[]; maxBytes?: number } = {},
): KnobSplit {
    const { maxBytes = KNOB_MAX_PAYLOAD_BYTES } = options;
    const entries = texts.slice(0, KNOB_LIST_MAX_ENTRIES).map(knobSelectText);
    const total = entries.length;
    const activeIndex =
        active !== undefined && Number.isInteger(active) && active >= 0 && active < total ? active : undefined;
    const build = (first: number, count: number): string =>
        [
            'entityUpdateDetail2',
            head.id,
            '',
            head.color,
            knobSelectText(head.headline),
            head.current !== undefined
                ? knobSelectText(head.current)
                : activeIndex === undefined
                  ? ''
                  : entries[activeIndex],
            entries.slice(first, first + count).join(KNOB_SELECT_SEPARATOR),
            activeIndex === undefined ? '' : String(activeIndex),
            knobListPosition(first, total),
        ].join('~');
    const fits = (first: number, count: number): boolean => byteLength(build(first, count)) <= maxBytes;
    let layout: number[] | undefined;
    if (isLayoutOf(options.layout, total, KNOB_LIST_MAX_ENTRIES)) {
        let first = 0;
        const kept = options.layout.every(count => {
            const ok = fits(first, count);
            first += count;
            return ok;
        });
        layout = kept ? [...options.layout] : undefined;
    }
    layout ??= fillParts(total, KNOB_LIST_MAX_ENTRIES, fits);
    const parts: KnobMessagePart[] = [];
    let first = 0;
    for (const count of layout) {
        parts.push({ first, payload: build(first, count) });
        first += count;
    }
    const lead = parts.findIndex(
        (part, i) => activeIndex !== undefined && activeIndex >= part.first && activeIndex < part.first + layout[i],
    );
    if (lead > 0) {
        parts.unshift(...parts.splice(lead, 1));
    }
    return { parts, layout, total };
}
