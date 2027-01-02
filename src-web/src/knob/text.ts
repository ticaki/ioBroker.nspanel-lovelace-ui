/**
 * Fonts, wrapping and splitting of the texts on the round display. The widths come from a {@link TextMeasure}, so all
 * of it runs without a canvas in the tests.
 */
import { clamp, smooth } from './motion';

/** font sizes of the firmware, 12 px is medium, the others are semi-bold */
export type FontSize = 12 | 14 | 16 | 18 | 20 | 22 | 24 | 40 | 56 | 64;

/** width of a text in px */
export type TextMeasure = (text: string, size: FontSize) => number;

const FAMILY = "'Noto Sans', 'Roboto', 'Helvetica Neue', Arial, sans-serif";

/** css font of a size, `px` for a text on its way between two sizes */
export function cssFont(size: FontSize, px: number = size): string {
    return `${size === 12 ? 500 : 600} ${px}px ${FAMILY}`;
}

/** css font of the values of the QR page: every character has the same width, `1 l I 0 O` are told apart */
export function monoFont(px: number): string {
    return `700 ${px}px 'DejaVu Sans Mono', monospace`;
}

/** radius of the picture in the middle, its flat top above the middle */
export const FIELD_RADIUS = 66;
export const FIELD_FLAT = 52;

/** width of the field in the middle for a line `y` px below the middle of the display, `h` = half its height */
export function fieldWidth(y: number, h: number): number {
    const q = Math.abs(y) + h;
    return 2 * Math.floor(Math.sqrt(Math.max(0, (FIELD_RADIUS - 5) ** 2 - q * q)));
}

/** width of a circle with radius `r` around the middle at the height `y` of the display */
export function circleWidth(y: number, h: number, r: number): number {
    const q = Math.abs(y - 120) + h;
    return 2 * Math.floor(Math.sqrt(Math.max(0, r * r - q * q)));
}

/**
 * How many characters of a text fit into a line. Broken only between words, a word that is too long alone is cut
 * with `split`.
 *
 * @param measure widths of texts
 * @param size the font
 * @param text the rest of the text, without blanks at the start
 * @param width of the line
 * @param split cuts a word that is too long, otherwise it stands out
 */
export function lineLength(
    measure: TextMeasure,
    size: FontSize,
    text: string,
    width: number,
    split: boolean,
): { length: number; cut: boolean } {
    let fit = 0;
    for (const match of text.matchAll(/ *[^ ]+/g)) {
        const end = match.index + match[0].length;
        if (measure(text.slice(0, end), size) > width) {
            break;
        }
        fit = end;
    }
    if (fit > 0) {
        return { length: fit, cut: false };
    }
    const word = /^[^ ]*/.exec(text)?.[0] ?? '';
    if (!split) {
        return { length: word.length, cut: false };
    }
    const dash = measure('-', size);
    let length = 0;
    for (const char of word) {
        if (measure(word.slice(0, length + char.length), size) + dash > width && length > 0) {
            break;
        }
        length += char.length;
    }
    return { length, cut: true };
}

/**
 * Lines of a text, each with its own width.
 *
 * @param measure widths of texts
 * @param size the font
 * @param text the text
 * @param max most lines, the rest is cut
 * @param width width of the line `i`
 * @param split cuts words that are too long
 */
export function wrapText(
    measure: TextMeasure,
    size: FontSize,
    text: string,
    max: number,
    width: (i: number) => number,
    split: boolean,
): string[] {
    const lines: string[] = [];
    let rest = text.trimStart();
    while (rest && lines.length < max) {
        const { length } = lineLength(measure, size, rest, width(lines.length), split);
        lines.push(rest.slice(0, length));
        rest = rest.slice(length).trimStart();
    }
    return lines;
}

/** radius of the curved text of a message and the part of the circle it may use, in degrees */
export const MESSAGE_RADIUS = 93;
const MESSAGE_ARC = 160;
export const MESSAGE_FONT: FontSize = 16;
/** most sections of a message or a headline */
const MAX_PAGES = 40;

function curvedSections(measure: TextMeasure, text: string, part: number): { sections: string[]; cut: boolean } {
    const width = Math.floor(((MESSAGE_RADIUS * MESSAGE_ARC * Math.PI) / 180) * part);
    const sections: string[] = [];
    let rest = text.trim();
    let cut = false;
    while (rest && sections.length < MAX_PAGES) {
        const line = lineLength(measure, MESSAGE_FONT, rest, width, true);
        cut ||= line.cut;
        sections.push(rest.slice(0, line.length));
        rest = rest.slice(line.length).trimStart();
    }
    return { sections, cut: cut || rest !== '' };
}

/**
 * Text of a message, one curved line per section. The sections get about the same length: the narrowest version with
 * the same number of sections, so no single word is left for the last one.
 *
 * @param measure widths of texts
 * @param text the text
 */
export function messageSections(measure: TextMeasure, text: string): string[] {
    const full = curvedSections(measure, text, 1).sections;
    if (full.length > 1) {
        for (let part = 0.4; part < 0.99; part += 0.04) {
            const { sections, cut } = curvedSections(measure, text, part);
            if (!cut && sections.length === full.length) {
                return sections;
            }
        }
    }
    return full.length ? full : [''];
}

export interface PlacedLine {
    text: string;
    /** middle of the line on the display */
    y: number;
}

/** a page of the headline on the screensaver, the heading stays on every one */
export interface NewsPage {
    size: FontSize;
    heading: PlacedLine[];
    lines: PlacedLine[];
    /** characters of the text on this page, the time it stands depends on it */
    length: number;
}

/** where the block of heading and text stands */
export interface NewsFrame {
    top: number;
    height: number;
    /** width of a line around `y`, `h` = half its height */
    width: (y: number, h: number) => number;
}

const NEWS_LINE = 21;
const NEWS_RADIUS = 109;
/** the headline: a small clock above it */
const NEWS_FRAME: NewsFrame = { top: 56, height: 148, width: (y, h) => circleWidth(y, h, NEWS_RADIUS) };

/**
 * The block of a message that looks like a headline: its buttons are pieces of the ring at the bottom, next to them
 * there is only the circle inside of the ring.
 *
 * @param icon an icon stands above the heading
 */
export function noteFrame(icon: boolean): NewsFrame {
    const top = icon ? 66 : 32;
    return { top, height: 180 - top, width: (y, h) => circleWidth(y, h, y + h > 156 ? 72 : NEWS_RADIUS) };
}

const NEWS_FONTS: readonly { size: FontSize; height: number }[] = [
    { size: 24, height: 27 },
    { size: 20, height: 23 },
    { size: 16, height: 20 },
];

interface NewsTry extends NewsPage {
    /** nothing of the text is left and no word was cut */
    complete: boolean;
}

/** the block is centered, so the width of every line depends on how many there are */
function tryNews(
    measure: TextMeasure,
    heading: string,
    text: string,
    font: { size: FontSize; height: number },
    headingLines: number,
    textLines: number,
    force: boolean,
    frame: NewsFrame,
): NewsTry | undefined {
    const height = headingLines * font.height + 4 + textLines * NEWS_LINE;
    if (height > frame.height) {
        return undefined;
    }
    const top = frame.top + (frame.height - height) / 2;
    const page: NewsTry = { size: font.size, heading: [], lines: [], length: 0, complete: false };
    let cut = false;
    let rest = heading.trimStart();
    for (let i = 0; i < headingLines && rest; i++) {
        const y = top + font.height / 2 + i * font.height;
        const line = lineLength(measure, font.size, rest, frame.width(y, font.size * 0.4), true);
        cut ||= line.cut;
        page.heading.push({ text: rest.slice(0, line.length), y: Math.round(y) });
        rest = rest.slice(line.length).trimStart();
    }
    if (!force && (rest || cut || (heading !== '' && page.heading.length < headingLines))) {
        return undefined;
    }
    rest = text.trimStart();
    for (let i = 0; i < textLines && rest; i++) {
        const y = top + headingLines * font.height + 4 + i * NEWS_LINE + 10;
        const line = lineLength(measure, 16, rest, frame.width(y, 7), true);
        page.lines.push({ text: rest.slice(0, line.length), y: Math.round(y) });
        rest = rest.slice(line.length).trimStart();
    }
    page.length = text.length - rest.length;
    page.complete = rest === '';
    return page;
}

function newsPage(measure: TextMeasure, heading: string, text: string, frame: NewsFrame): NewsPage {
    for (const force of [false, true]) {
        let best: NewsTry | undefined;
        for (const font of NEWS_FONTS) {
            for (const headingLines of [1, 2]) {
                for (let textLines = 1; textLines <= 6; textLines++) {
                    const page = tryNews(measure, heading, text, font, headingLines, textLines, force, frame);
                    if (page?.complete) {
                        return page;
                    }
                    // several pages: take the fullest one, a smaller heading only if it is worth it
                    if (page && (!best || page.length > best.length + (page.size === best.size ? 0 : 40))) {
                        best = page;
                    }
                }
            }
        }
        if (best) {
            return best;
        }
    }
    return { size: 16, heading: [], lines: [], length: text.length };
}

/**
 * Pages of a headline, wrapped into the circle. The heading takes the biggest font it fits into without cutting a
 * word.
 *
 * @param measure widths of texts
 * @param heading the heading
 * @param text the text
 * @param frame where the block stands
 */
export function newsPages(
    measure: TextMeasure,
    heading: string,
    text: string,
    frame: NewsFrame = NEWS_FRAME,
): NewsPage[] {
    const pages: NewsPage[] = [];
    let rest = text.trim();
    do {
        const page = newsPage(measure, heading, rest, frame);
        pages.push(page);
        rest = rest.slice(Math.max(1, page.length)).trimStart();
    } while (rest && pages.length < MAX_PAGES);
    return pages;
}

/**
 * Does an entry of the ring (icon of 24 px, its text below it) lie under a line of the headline, on any of its pages?
 * Such entries are left out of the dimmed ring below a headline, or an icon would stand right beside the heading.
 *
 * @param measure widths of texts
 * @param pages the pages of the headline
 * @param cx middle of the icon
 * @param cy middle of the icon
 */
export function underNews(measure: TextMeasure, pages: readonly NewsPage[], cx: number, cy: number): boolean {
    const hit = (y: number, width: number, reach: number): boolean =>
        Math.abs(y - (cy + 4)) < reach + 22 && Math.abs(cx - 120) - 30 < width / 2 + 6;
    return pages.some(
        page =>
            page.heading.some(line => hit(line.y, measure(line.text, page.size), page.size / 2)) ||
            page.lines.some(line => hit(line.y, measure(line.text, 16), 8)),
    );
}

/** opacity of a label that is only wanted near a whole place */
export function labelBig(d: number): number {
    return smooth((0.5 - Math.abs(d)) / 0.14);
}

export function labelSmall(d: number): number {
    return smooth((Math.abs(d) - 0.36) / 0.12);
}

/**
 * Opacity of the texts of a place while the ring stands between two places: small beside the place at the top, big
 * on it. The two versions of the same word are never there at once, first one fades out completely, then the other
 * one comes (the change is at 0.42 places beside the middle). {@link labelBig} and {@link labelSmall} still carry the
 * height of the icon.
 *
 * @param d distance to the place at the top in places
 */
export function labelParts(d: number): { small: number; big: number } {
    const a = Math.abs(d);
    return { big: smooth((0.42 - a) / 0.1), small: smooth((a - 0.42) / 0.08) };
}

/** a small label at the ring: the middle of its icon, the middle of its line and its opacity */
export interface RingLabel {
    text: string;
    cx: number;
    cy: number;
    alpha: number;
}

/** what is drawn of a {@link RingLabel}: from `x0` to `x1`, nothing if both are the same */
export interface RingField {
    x0: number;
    x1: number;
}

/** labels closer than this are on the same line, each ends this far from the middle between the two icons */
const LABEL_ROW = 13;
const LABEL_GAP = 2;

/**
 * Fields of the small labels at the ring. A label has its line between the field in the middle and the rim, below
 * the field the whole line. Against every other label at the same height it ends 2 px before the middle between the
 * two icons. A text that is too long is cut at the end of its field.
 *
 * @param measure width of a text
 * @param labels all visible labels of the ring
 * @param saver on the screensaver: a wide text stands in the middle at the top
 */
export function ringFields(measure: TextMeasure, labels: readonly RingLabel[], saver: boolean): RingField[] {
    return labels.map((label, i) => {
        const h = 0.36 * 12 + 1;
        const y0 = label.cy - 120 - h;
        const y1 = label.cy - 120 + h;
        const outer = Math.sqrt(Math.max(0, 115 * 115 - Math.max(y0 * y0, y1 * y1)));
        const near = y0 > 0 ? y0 : y1 < 0 ? y1 : 0;
        const field = FIELD_RADIUS + 3;
        const inner = y1 < -FIELD_FLAT - 2 || Math.abs(near) >= field ? -outer : Math.sqrt(field * field - near * near);
        let a = label.cx < 120 ? 120 - outer : 120 + inner;
        let b = label.cx < 120 ? 120 - inner : 120 + outer;
        labels.forEach((other, k) => {
            if (k === i || Math.abs(other.cy - label.cy) >= LABEL_ROW || other.cx === label.cx) {
                return;
            }
            const mid = (other.cx + label.cx) / 2;
            if (other.cx > label.cx) {
                b = Math.min(b, mid - LABEL_GAP);
            } else {
                a = Math.max(a, mid + LABEL_GAP);
            }
        });
        const width = Math.min(measure(label.text, 12), Math.trunc(b - a), saver ? 56 : 66);
        if (width <= 0) {
            return { x0: 0, x1: 0 };
        }
        const lo = a + width / 2;
        const x0 = Math.round(clamp(label.cx, lo, Math.max(lo, b - width / 2)) - width / 2);
        return { x0, x1: x0 + width };
    });
}

// ---- lists: roller, ellipse and selection popup ------------------------------------------------------------------

/** the one font of a name in a list */
export const LIST_NAME_FONT: FontSize = 16;

/** the name of an entry of a list as it stands in its field */
export interface ListName {
    /** one or two lines */
    lines: string[];
    /** px the last line is wider than the field: it is cut hard and scrolls while its entry is selected */
    over: number;
}

/**
 * Wraps the name of an entry of a list, always in one size: a name that fits stands in one line; otherwise as many
 * words as fit stand in the first line and the whole rest in the second one; a first word that does not fit alone is
 * not wrapped at all. So only the last line can be too long.
 *
 * @param measure widths of texts
 * @param name the name
 * @param field width of the field in px
 */
export function listName(measure: TextMeasure, name: string, field: number): ListName {
    // widths are whole px, rounded up: a line may be that one px wider than its field
    const over = (line: string): number => Math.max(0, measure(line, LIST_NAME_FONT) - Math.ceil(field));
    if (over(name) === 0) {
        return { lines: [name], over: 0 };
    }
    const words = name.split(' ');
    let first = words[0] ?? '';
    let taken = 1;
    if (over(first) > 0) {
        return { lines: [name], over: over(name) };
    }
    while (taken < words.length && over(`${first} ${words[taken]}`) === 0) {
        first += ` ${words[taken++]}`;
    }
    const rest = words.slice(taken).join(' ').trimStart();
    return rest === '' ? { lines: [first], over: 0 } : { lines: [first, rest], over: over(rest) };
}
