/**
 * QR page of the knob (`cardQR`): the code, its size on the round display and how the values of the entries are set.
 * Pure calculation, drawn by `qrDrawing.ts`.
 */
import QRCode from 'qrcode';
import type { QRModules } from '../cards/cardQR/qr';

/** radius of the bright ground inside of its rim: the corners of the code stay one module away from it */
const GROUND_RADIUS = 118;

const cache = new Map<string, QRModules | undefined>();

/**
 * The code of a text as the knob draws it: bytes only, the smallest version with error correction L. Where M fits into
 * the same version, M is taken.
 *
 * @param text the text, field 14
 * @returns undefined for an empty text and for one that does not fit into a code
 */
export function knobQrModules(text: string): QRModules | undefined {
    if (text === '') {
        return undefined;
    }
    if (!cache.has(text)) {
        cache.clear();
        cache.set(text, encode(text));
    }
    return cache.get(text);
}

function encode(text: string): QRModules | undefined {
    const segments = [{ data: new TextEncoder().encode(text), mode: 'byte' as const }];
    try {
        let code = QRCode.create(segments, { errorCorrectionLevel: 'L' });
        try {
            code = QRCode.create(segments, { errorCorrectionLevel: 'M', version: code.version });
        } catch {
            // M needs a bigger version
        }
        const { size, data } = code.modules;
        return { size, get: (row, col) => data[row * size + col] === 1 };
    } catch {
        return undefined;
    }
}

/**
 * The largest whole size of a module in px with which the corners of the code stay one module away from the rim.
 *
 * @param modules modules per side
 */
export function qrModuleSize(modules: number): number {
    return Math.max(1, Math.floor(GROUND_RADIUS / (modules / Math.SQRT2 + 1)));
}

/** where the code stands: size of a module, side of the code and its upper left corner, px */
export interface QrBox {
    module: number;
    side: number;
    at: number;
}

/** @param modules modules per side */
export function qrBox(modules: number): QrBox {
    const module = qrModuleSize(modules);
    const side = modules * module;
    return { module, side, at: Math.round(120 - side / 2) };
}

/** fonts of the curved headline, the largest one that holds the whole text is taken */
const TITLE_FONTS = [18, 16, 14, 12] as const;
export interface QrTitle {
    size: (typeof TITLE_FONTS)[number];
    /** middle of the letters to the middle of the display */
    radius: number;
    text: string;
}

/**
 * The headline around the top between rim and code. It never touches the code: what does not fit in the smallest font
 * is cut hard.
 *
 * @param text headline
 * @param box the code
 * @param width width of a text in a font
 */
export function qrTitle(text: string, box: QrBox, width: (text: string, size: QrTitle['size']) => number): QrTitle {
    const room = box.at - 2 * box.module;
    const radius = 120 - Math.min(18, Math.max(13, room / 2));
    /** px along the circle above the upper corners of the code */
    const length = (size: number): number => {
        const free = 2 * Math.acos(Math.min(1, box.side / 2 / (radius - size / 2 - 1)));
        return Math.min(free, ((size >= 16 ? 78 : 96) * Math.PI) / 180) * radius;
    };
    const size = TITLE_FONTS.find(s => width(text, s) <= length(s));
    if (size !== undefined) {
        return { size, radius, text };
    }
    const chars = Array.from(text);
    while (chars.length && width(chars.join(''), 12) > length(12)) {
        chars.pop();
    }
    return { size: 12, radius, text: chars.join('') };
}

// ---------------------------------------------------------------------------------------------------------------
// values of the entries

/** width of a character of the monospaced font as part of its size */
export const MONO_ADVANCE = 0.602;
/** characters of a group of a password and the gap between two groups in px */
export const QR_GROUP = { length: 4, gap: 5 } as const;

/** a step of the font: size, characters per line, height of a line, how many lines */
interface ValueStep {
    size: number;
    chars: number;
    height: number;
    lines: number;
}
const VALUE_STEPS: readonly [ValueStep, ...ValueStep[]] = [
    { size: 14, chars: 20, height: 17, lines: 6 },
    { size: 28, chars: 12, height: 30, lines: 1 },
    { size: 24, chars: 12, height: 30, lines: 2 },
    { size: 22, chars: 12, height: 26, lines: 3 },
    { size: 18, chars: 16, height: 21, lines: 4 },
];

export interface QrValue {
    size: number;
    height: number;
    lines: string[][];
    /** the lines have a gap behind every fourth character */
    grouped: boolean;
}

/** lines of the same length, for a password */
function evenLines(chars: readonly string[], length: number): string[][] {
    const lines: string[][] = [];
    for (let i = 0; i < chars.length; i += length) {
        lines.push(chars.slice(i, i + length));
    }
    return lines;
}

/** lines broken at blanks, a word that is longer than a line goes on in the next one; the blank at the break is gone */
function wordLines(text: string, length: number): { lines: string[][]; split: boolean } {
    const lines: string[][] = [[]];
    let split = false;
    for (const part of text.match(/^\s+|\S+\s*/g) ?? []) {
        const word = Array.from(part);
        let line = lines.at(-1) ?? [];
        if (line.length && line.length + Array.from(part.trimEnd()).length > length) {
            line = [];
            lines.push(line);
        }
        line.push(...word);
        while ((lines.at(-1)?.length ?? 0) > length) {
            const rest = lines.at(-1)?.splice(length) ?? [];
            if (rest.join('') === ' ' && !text.endsWith(part)) {
                // only the blank stands out, the next word starts a line anyway
                lines.push([]);
                break;
            }
            split = true;
            lines.push(rest);
        }
    }
    const last = lines.length - 1;
    return {
        lines: lines.map((line, i) => (i < last && line.at(-1) === ' ' ? line.slice(0, -1) : line)),
        split,
    };
}

/**
 * A value in the largest step that holds all of it. A password stands in groups of four, everything else is broken at
 * blanks - if possible so that no word is torn apart. Only a text above the smallest step is cut.
 *
 * @param text the value, every character counts
 * @param password groups of four
 */
export function qrValue(text: string, password: boolean): QrValue {
    const [smallest, ...steps] = VALUE_STEPS;
    let fallback: QrValue | undefined;
    for (const step of [...steps, smallest]) {
        const { lines, split } = password
            ? { lines: evenLines(Array.from(text), step.chars), split: false }
            : wordLines(text, step.chars);
        if (lines.length > step.lines) {
            continue;
        }
        const value = { size: step.size, height: step.height, lines, grouped: password };
        if (!split) {
            return value;
        }
        fallback ??= value;
    }
    return (
        fallback ?? {
            size: smallest.size,
            height: smallest.height,
            lines: (password
                ? evenLines(Array.from(text), smallest.chars)
                : wordLines(text, smallest.chars).lines
            ).slice(0, smallest.lines),
            grouped: password,
        }
    );
}

/** what a character is, each kind has its own color */
export function qrCharKind(char: string): 'blank' | 'digit' | 'letter' | 'sign' {
    return char === ' ' ? 'blank' : /\d/.test(char) ? 'digit' : /\p{L}/u.test(char) ? 'letter' : 'sign';
}
