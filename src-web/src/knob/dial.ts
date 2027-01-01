/**
 * The analog clock, the second screensaver of the knob: the weather picture in full size minus a rim of 14 px, above it
 * a clock without a second hand. The rim shows and sets exactly one value, the one of the main icon. Here is everything
 * of it that is calculated: the ground pixel by pixel, the colors taken from the picture, the place of the date window
 * and the temperature beside the hands. Same numbers as the firmware (`nlui_ui.h`, "Analoguhr"). Works on plain RGBA
 * arrays: the contrast is measured in the pixels of the loaded file, nothing is ever read back from a canvas.
 */
import { KNOB_IMAGE_LARGE } from '../../../src/lib/types/knob';
import {
    COLORS,
    contrast,
    dominantColor,
    luminance,
    mixColor,
    type RGB,
    type WeightedColor,
    withLuminance,
} from './colors';
import { clamp, smooth } from './motion';
import { type PixelLayer, SIZE } from './mount';

/** sizes of the clock in px of the display, angles in degrees from 12 o'clock clockwise */
export const DIAL = {
    /** the picture and its upper left corner */
    size: KNOB_IMAGE_LARGE.width,
    x: 21,
    y: 21,
    /** the picture is a circle of this radius, its outer `fade` px run into the color of the rim */
    radius: 98.5,
    fade: 4,
    /** outer end of the rim and the middle of its track */
    rimOut: 112.5,
    rimRadius: 105,
    /** a number: track and value arc */
    valueFrom: 14,
    valueTo: 346,
    /** a switch: the piece on the right ("on"), the one on the left is its mirror */
    switchFrom: 30,
    switchTo: 150,
    /** half the width of the track and of the light in it */
    trackHalf: 5,
    valueHalf: 4,
    /** seconds of the cross-fade of a switch and the time the panel stays after the last step */
    switchTime: 0.35,
    panelTime: 1.5,
} as const;

/** length, half width and how far the hands reach back over the middle */
export const HANDS = {
    hour: { length: 46, half: 2.5 },
    minute: { length: 72, half: 1.75 },
    back: 8,
} as const;

/** middle and half height of the two fields beside the hands */
export const DIAL_FIELDS = {
    temperature: { x: 64, half: 7.2, max: 84 },
    window: { x: 168, halfWidth: 24, half: 9, max: 46 },
} as const;

/** the mean luminance above which the text on a picture is black */
const BRIGHT = 0.179;

/** what the clock is drawn on: the large picture or, without one, a calm surface in the tone of the favorit */
export interface DialPicture {
    /** RGBA of 197 x 197, undefined = no picture */
    raw: Uint8ClampedArray | undefined;
    top: RGB;
    low: RGB;
}

/**
 * @param raw RGBA of the large picture, undefined = none
 * @param favorit color of the favorit, undefined = there is none
 */
export function dialPicture(raw: Uint8ClampedArray | undefined, favorit: RGB | undefined): DialPicture {
    const tone = favorit ?? { r: 0x6f, g: 0x8f, b: 0xb0 };
    const size = 4 * DIAL.size * DIAL.size;
    return {
        raw: raw?.length === size ? raw : undefined,
        top: withLuminance(tone, 0.075, 0.75),
        low: withLuminance(tone, 0.02, 0.75),
    };
}

/** the pixel below the clock at a place of the display */
function dialPixel(p: DialPicture, x: number, y: number): RGB {
    if (p.raw) {
        const at =
            4 *
            (clamp(Math.round(y) - DIAL.y, 0, DIAL.size - 1) * DIAL.size +
                clamp(Math.round(x) - DIAL.x, 0, DIAL.size - 1));
        return { r: p.raw[at] ?? 0, g: p.raw[at + 1] ?? 0, b: p.raw[at + 2] ?? 0 };
    }
    return mixColor(p.top, p.low, smooth((y - DIAL.y) / (DIAL.size - 1)));
}

/** the same between the pixels, for a canvas with more of them than the display */
function dialSample(p: DialPicture, x: number, y: number): RGB {
    const { raw } = p;
    if (!raw) {
        return dialPixel(p, x, y);
    }
    const last = DIAL.size - 1;
    const u = clamp(x - DIAL.x, 0, last);
    const v = clamp(y - DIAL.y, 0, last);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(last, x0 + 1);
    const y1 = Math.min(last, y0 + 1);
    const fx = u - x0;
    const fy = v - y0;
    const channel = (k: number): number => {
        const a = (raw[4 * (y0 * DIAL.size + x0) + k] ?? 0) * (1 - fx) + (raw[4 * (y0 * DIAL.size + x1) + k] ?? 0) * fx;
        const b = (raw[4 * (y1 * DIAL.size + x0) + k] ?? 0) * (1 - fx) + (raw[4 * (y1 * DIAL.size + x1) + k] ?? 0) * fx;
        return a + (b - a) * fy;
    };
    return { r: channel(0), g: channel(1), b: channel(2) };
}

/** the colors a picture decides */
export interface DialTones {
    /** the most frequent color of the picture, light of the edge */
    color: RGB;
    /** the rim: bright for a bright gray picture, dark for everything else */
    rim: RGB;
    rimLuminance: number;
    rimBright: boolean;
    /** a bright picture: hands, marks and date window are dark */
    darkHands: boolean;
}

/**
 * Once per picture: the most frequent color, from it the color of the rim (the same arithmetic as for the ring), and
 * the color of hands, marks and date window from the mean luminance of the square of 124 x 124 px around the middle.
 */
export function measureDial(p: DialPicture): DialTones {
    const points: WeightedColor[] = [];
    for (let y = DIAL.y; y < DIAL.y + DIAL.size; y += 2) {
        for (let x = DIAL.x; x < DIAL.x + DIAL.size; x += 2) {
            if ((x - 119.5) ** 2 + (y - 119.5) ** 2 < DIAL.radius ** 2) {
                points.push({ ...dialPixel(p, x, y), w: 1 });
            }
        }
    }
    const color = dominantColor(points);
    const lum = luminance(color);
    const hi = Math.max(color.r, color.g, color.b);
    const sat = (hi - Math.min(color.r, color.g, color.b)) / Math.max(hi, 1);
    const rim = withLuminance(
        color,
        lum > 0.38 && sat < 0.26 ? clamp(lum * 1.15, 0.52, 0.72) : Math.min(lum * 0.8, 0.1),
    );
    const rimLuminance = luminance(rim);
    let sum = 0;
    let count = 0;
    for (let y = 58; y < 182; y += 2) {
        for (let x = 58; x < 182; x += 2) {
            sum += luminance(dialPixel(p, x, y));
            count++;
        }
    }
    return { color, rim, rimLuminance, rimBright: rimLuminance > 0.3, darkHands: sum / count > BRIGHT };
}

/**
 * The ground of the clock: the picture in its circle, the rim up to radius 112.5 with the shadow of the bezel, outside
 * of it the bezel in the tone of the rim. The light of the edge comes above it like on every page.
 *
 * @param size pixels per side
 * @param p the picture
 * @param tones its colors
 */
export function paintDial(size: number, p: DialPicture, tones: DialTones): PixelLayer {
    const data = new Uint8ClampedArray(4 * size * size);
    const step = SIZE / size;
    const G = tones.rim;
    const metal = tones.rimBright
        ? mixColor(G, { r: 60, g: 66, b: 72 }, 0.55)
        : mixColor(G, { r: 255, g: 255, b: 255 }, 0.16);
    const gain = tones.rimBright ? 1 : 1.6;
    const inner = DIAL.radius - DIAL.fade;
    for (let i = 0; i < size * size; i++) {
        const px = ((i % size) + 0.5) * step - 0.5;
        const py = (Math.floor(i / size) + 0.5) * step - 0.5;
        const X = px - 119.5;
        const Y = py - 119.5;
        const r = Math.hypot(X, Y);
        let c: RGB;
        if (r > 122) {
            continue;
        }
        if (r < inner) {
            c = dialSample(p, px, py);
        } else if (r < DIAL.rimOut) {
            const s = r > 107 ? 1 - (0.4 * (r - 107) ** 2) / 5.5 ** 2 : 1;
            c = { r: G.r * s, g: G.g * s, b: G.b * s };
            if (r < DIAL.radius + 0.5) {
                c = mixColor(c, dialSample(p, px, py), smooth((DIAL.radius - r) / DIAL.fade));
            }
        } else {
            const t = Math.min(1, (r - DIAL.rimOut) / 8);
            const e = ((X / r) * 0.52 + (Y / r) * 0.78) * Math.cos(Math.PI * t);
            const up = Math.max(0, e);
            const down = Math.max(0, -e);
            const light = (0.5 + 0.75 * up + 0.25 * Math.sin(Math.PI * t)) * gain;
            const gloss = up ** 6 * 150 + down ** 8 * 30;
            c = { r: metal.r * light + gloss, g: metal.g * light + gloss, b: metal.b * light + gloss };
        }
        data[4 * i] = c.r;
        data[4 * i + 1] = c.g;
        data[4 * i + 2] = c.b;
        data[4 * i + 3] = 255;
    }
    return { size, data };
}

/**
 * Hour and minute of `time~`: the first number is the hour, the number behind the first `:` the minute, everything
 * else is ignored. For the hands only the hour modulo 12 counts.
 *
 * @returns undefined for a text that cannot be read, the hands stay where they are
 */
export function readClock(text: string): { hour: number; minute: number } | undefined {
    const match = /^\s*(\d+)[^:]*:\s*(\d+)/.exec(text);
    if (!match) {
        return undefined;
    }
    const minute = Number(match[2]);
    return minute < 60 ? { hour: Number(match[1]) % 12, minute } : undefined;
}

/**
 * Makes way for the hands: a field on the line through the middle moves up or down, just as far as it takes to stand
 * free. First for the minute hand, then for the hour hand.
 *
 * @param cx middle of the field
 * @param halfWidth half its width
 * @param halfHeight half its height
 * @param hour 0-11, below 0 = there are no hands yet
 * @param minute 0-59
 * @returns the middle of the field, 120 where no hand is in the way
 */
export function dodge(cx: number, halfWidth: number, halfHeight: number, hour: number, minute: number): number {
    if (hour < 0) {
        return 120;
    }
    const hands = [
        { angle: minute * 6, ...HANDS.minute },
        { angle: (hour + minute / 60) * 30, ...HANDS.hour },
    ];
    let y = 120;
    for (const hand of hands) {
        const w = (hand.angle * Math.PI) / 180;
        // as exact as the firmware (float): a hand exactly on the line of the fields lies neither above nor below it
        const sx = Math.fround(Math.sin(w));
        const dx = cx - 120;
        if (sx * dx <= 0 || hand.length * Math.abs(sx) < Math.abs(dx) - halfWidth) {
            continue;
        }
        const hy = Math.fround(120 - Math.cos(w) * Math.min(hand.length, dx / sx));
        const room = halfHeight + hand.half + 4;
        if (Math.abs(hy - y) < room) {
            y = hy < y ? hy + room : hy - room;
        }
    }
    return Math.round(y);
}

/** how a text is written directly on the picture */
export interface PictureInk {
    /** the ground is bright, the text is black */
    bright: boolean;
    color: RGB;
    /** a soft veil below the text: its strength, 0 = none, and its tone */
    veil: number;
    veilColor: RGB;
}

/**
 * The contrast guard of a text on the picture: black or white by the mean luminance below it. Where the worst 5 % of
 * the ground do not reach a contrast of 4.5, a veil in the tone of the picture comes below the text, in steps of 3 % up
 * to 45 %.
 *
 * @param ground RGBA of the whole display (240 x 240) with nothing drawn on the picture yet
 * @param cx middle of the text
 * @param cy middle of the text
 * @param width width of the text
 * @param size size of the font
 * @param tone most frequent color of the picture
 */
export function pictureInk(
    ground: Uint8ClampedArray,
    cx: number,
    cy: number,
    width: number,
    size: number,
    tone: RGB,
): PictureInk {
    const x0 = clamp(cx - Math.trunc(width / 2) - 1, 0, SIZE - 2);
    const y0 = clamp(Math.floor(cy - size * 0.45), 0, SIZE - 2);
    const x1 = clamp(x0 + width + 2, x0 + 1, SIZE);
    const y1 = clamp(y0 + Math.ceil(size * 0.9), y0 + 1, SIZE);
    const histogram = new Uint32Array(256);
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
            const at = 4 * (y * SIZE + x);
            const l = luminance({ r: ground[at] ?? 0, g: ground[at + 1] ?? 0, b: ground[at + 2] ?? 0 });
            sum += l;
            histogram[clamp(Math.trunc(l * 255), 0, 255)]++;
            count++;
        }
    }
    const bright = sum / count > BRIGHT;
    // the worst 5 %: on a bright ground the darkest ones, on a dark ground the brightest
    let seen = 0;
    let level = bright ? 0 : 255;
    const worst = (): boolean => (seen += histogram[level] ?? 0) <= Math.trunc(count / 20);
    if (bright) {
        while (level < 255 && worst()) {
            level++;
        }
    } else {
        while (level > 0 && worst()) {
            level--;
        }
    }
    const color = bright ? COLORS.black : COLORS.white;
    const veilColor = mixColor(tone, bright ? COLORS.pureWhite : { r: 0, g: 0, b: 0 }, 0.85);
    const ink = luminance(color);
    const below = level / 255;
    const veiled = luminance(veilColor);
    let veil = 0;
    if (contrast(ink, below) < 4.5) {
        while (veil < 0.45 && contrast(ink, below + (veiled - below) * veil) < 4.5) {
            veil += 0.03;
        }
    }
    return { bright, color, veil, veilColor };
}
