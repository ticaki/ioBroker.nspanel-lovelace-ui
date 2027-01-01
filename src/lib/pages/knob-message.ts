/**
 * Messages of the panel model `knob`, as far as they differ from those of the NSPanel (src/lib/types/knob.ts): the mask
 * of the second functions, the second color of an icon, the settings, the media page and the shortening to the size of
 * one message.
 */
import {
    clampKnobAcceleration,
    cutKnobMediaText,
    KNOB_CFG,
    KNOB_CFG_MODE,
    KNOB_CFG_SAVER_KIND,
    KNOB_COLOR_SEPARATOR,
    KNOB_ITEM_FIELDS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_MEDIA_ARTIST_MAX_CHARS,
    KNOB_MEDIA_ARTIST_MIN_CHARS,
    KNOB_MEDIA_ID,
    KNOB_MEDIA_ITEMS,
    KNOB_MEDIA_TITLE_MAX_CHARS,
    KNOB_TEXT_SEPARATOR,
    KNOB_TEXTS,
    type KnobPanelConfig,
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
    // a knob cannot show the list of a selection, a click only tells so
    if (!type || !traits || type === 'input_sel') {
        return false;
    }
    return traits.longPress || (SECOND_FUNCTION_TYPES.has(type) && traits.role !== 'volume.mute');
}

/**
 * The settings of a knob: `knobCfg~<mode>~<focus>~<imageBase>~<texts>~<screensaver>~<acceleration>~<saverKind>`.
 * Always all fields, also when only one changed: the knob takes a missing one for its default.
 *
 * @param config settings of the panel
 * @param imageBase start of the picture address, '' = no pictures
 * @param texts texts of the user interface
 * @param acceleration acceleration of turning a value, 0 to 100
 * @returns the message
 */
export function knobCfgPayload(
    config: KnobPanelConfig,
    imageBase: string,
    texts: Readonly<Record<KnobText, string>>,
    acceleration: number,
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
 * logo empty, a place with a selection list left empty. A message that is too long is shortened only as far as needed:
 * first the places like in every list ({@link fitKnobItems}), then the artist down to
 * {@link KNOB_MEDIA_ARTIST_MIN_CHARS} characters, then the title - both without dots. Headline, navigation and the
 * fields 59 to 62 are never shortened; what is still too long then is dropped by the send queue.
 *
 * @param message the parts of the message
 * @param maxBytes largest message in bytes
 * @returns the message
 */
export function fitKnobMedia(message: KnobMediaMessage, maxBytes: number = KNOB_MAX_PAYLOAD_BYTES): string {
    const items = Array.from({ length: KNOB_MEDIA_ITEMS }, (_unused, k) => {
        const item = message.items[k] ?? '';
        return item.startsWith('input_sel~') ? '' : item;
    });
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
