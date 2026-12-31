/**
 * Color arithmetic of the knob: luminance, contrast and the most frequent color of a picture or a page, from which
 * the light in the rim is taken. Same numbers as the firmware.
 */
import type { RGB } from '../protocol/color';
import { clamp } from './motion';

export type { RGB } from '../protocol/color';

/** `#rrggbb` as RGB */
export function hex(value: number): RGB {
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export const COLORS = {
    off: hex(0x8b98a5),
    orange: hex(0xffa94d),
    yellow: hex(0xffd54a),
    blue: hex(0x5bb8ff),
    red: hex(0xff7a66),
    white: hex(0xf2f4f6),
    gray: hex(0xb4bdc6),
    black: hex(0x0c1014),
    /** mean tone of the metal track, ground for the rim and the text on it */
    metal: hex(0x1e2126),
    pureWhite: hex(0xffffff),
} as const;

export function mixColor(a: RGB, b: RGB, k: number): RGB {
    return { r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k };
}

export function sameColor(a: RGB, b: RGB): boolean {
    return a.r === b.r && a.g === b.g && a.b === b.b;
}

export function css(c: RGB, alpha = 1): string {
    return `rgba(${Math.round(clamp(c.r, 0, 255))},${Math.round(clamp(c.g, 0, 255))},${Math.round(clamp(c.b, 0, 255))},${alpha})`;
}

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
    const u = i / 255;
    return u <= 0.040_45 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
});

function linear(v: number): number {
    return LINEAR[Math.round(clamp(v, 0, 255))] ?? 0;
}

/** relative luminance 0..1 */
export function luminance(c: RGB): number {
    return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
}

export function contrast(a: number, b: number): number {
    return a > b ? (a + 0.05) / (b + 0.05) : (b + 0.05) / (a + 0.05);
}

export interface HSL {
    /** degrees */
    h: number;
    s: number;
    l: number;
}

export function toHsl(c: RGB): HSL {
    const [r, g, b] = [c.r / 255, c.g / 255, c.b / 255];
    const hi = Math.max(r, g, b);
    const lo = Math.min(r, g, b);
    const d = hi - lo;
    const l = (hi + lo) / 2;
    let h = 0;
    if (d > 0) {
        h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    return { h: h * 60, s: d > 0 ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}

export function fromHsl(h: number, s: number, l: number): RGB {
    const a = s * Math.min(l, 1 - l);
    const channel = (n: number): number => {
        const k = (((n + h / 30) % 12) + 12) % 12;
        return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return { r: channel(0), g: channel(8), b: channel(4) };
}

/** the pure color of a hue */
export function pureHue(hue: number): RGB {
    return fromHsl(((hue % 360) + 360) % 360, 1, 0.5);
}

/**
 * Same hue, wanted luminance.
 *
 * @param c the color
 * @param wanted luminance 0..1
 * @param saturation factor for the saturation
 */
export function withLuminance(c: RGB, wanted: number, saturation = 1): RGB {
    const { h, s } = toHsl(c);
    const sat = clamp(s * saturation, 0, 1);
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 14; i++) {
        const middle = (lo + hi) / 2;
        if (luminance(fromHsl(h, sat, middle)) < wanted) {
            lo = middle;
        } else {
            hi = middle;
        }
    }
    return fromHsl(h, sat, (lo + hi) / 2);
}

/**
 * Moves the lightness of a color as far as its contrast needs, the hue stays.
 *
 * @param c the color
 * @param ground luminance behind it
 * @param min wanted contrast
 * @param brightGround `true` = the color gets darker instead of brighter
 */
export function ensureContrast(c: RGB, ground: number, min: number, brightGround = false): RGB {
    if (contrast(luminance(c), ground) >= min) {
        return c;
    }
    const target = brightGround ? (ground + 0.05) / min - 0.05 : min * (ground + 0.05) - 0.05;
    return withLuminance(c, clamp(target * (brightGround ? 0.97 : 1.03), 0, 1));
}

const METAL_LUMINANCE = luminance(COLORS.metal);

/** a color that is readable on the metal track */
export function onMetal(c: RGB, min: number): RGB {
    return ensureContrast(c, METAL_LUMINANCE, min);
}

/**
 * The light in the rim: a stronger version of a color.
 *
 * @param c the color of the picture, the page or the popup
 * @param picture the color comes from the picture in the middle, the rim has to stand out from it
 */
export function rimColor(c: RGB, picture = false): RGB {
    const lum = luminance(c);
    const hi = Math.max(c.r, c.g, c.b);
    const sat = (hi - Math.min(c.r, c.g, c.b)) / Math.max(hi, 1);
    const ground = !picture
        ? 0.022
        : lum > 0.38 && sat < 0.26
          ? clamp(lum * 1.15, 0.52, 0.72)
          : Math.min(lum * 0.8, 0.1);
    const { h, s, l } = toHsl(c);
    const strong = fromHsl(h, s < 0.12 ? s : clamp(s * 1.25, 0.4, 1), l);
    return onMetal(ensureContrast(strong, ground, 2.4, ground > 0.179), 3);
}

/** color of the mark in the rim above the selected entry; too similar to the rim it is moved towards white */
export function markColor(item: RGB, rim: RGB): RGB {
    const c = onMetal(item, 2.5);
    const d = Math.hypot(c.r - rim.r, c.g - rim.g, c.b - rim.b);
    return d < 110 ? mixColor(c, COLORS.white, 0.65 * (1 - d / 110) + 0.2) : c;
}

export interface WeightedColor extends RGB {
    w: number;
}

const GRAY_BUCKET = 24;

function hueBucket(c: WeightedColor): { bucket: number; weight: number } {
    const hi = Math.max(c.r, c.g, c.b);
    const s = hi > 0 ? (hi - Math.min(c.r, c.g, c.b)) / hi : 0;
    const colorful = s > 0.14;
    const weight = c.w * (colorful ? 0.6 + 0.4 * s : 0.55) * Math.min(1, hi / 50 + 0.1);
    return { bucket: colorful ? Math.floor(toHsl(c).h / 15) % 24 : GRAY_BUCKET, weight };
}

/** the most frequent color: first the most frequent hue, in it the most frequent lightness */
export function dominantColor(points: readonly WeightedColor[]): RGB {
    const sum = new Float64Array(25);
    const buckets = points.map(hueBucket);
    for (const { bucket, weight } of buckets) {
        sum[bucket] = (sum[bucket] ?? 0) + weight;
    }
    const of = (list: Float64Array, i: number): number => list[i] ?? 0;
    let best = GRAY_BUCKET;
    let top = of(sum, GRAY_BUCKET);
    for (let i = 0; i < 24; i++) {
        const v = of(sum, i) + 0.7 * (of(sum, (i + 23) % 24) + of(sum, (i + 1) % 24));
        if (v > top) {
            top = v;
            best = i;
        }
    }
    const near = (bucket: number): boolean =>
        best === GRAY_BUCKET
            ? bucket === GRAY_BUCKET
            : bucket !== GRAY_BUCKET && (bucket === best || bucket === (best + 23) % 24 || bucket === (best + 1) % 24);
    // lightness in ten steps with an empty one on both sides
    const levels = new Float64Array(12);
    const chosen: { c: WeightedColor; level: number; weight: number }[] = [];
    points.forEach((c, i) => {
        const { bucket, weight } = buckets[i] ?? { bucket: GRAY_BUCKET, weight: 0 };
        if (near(bucket)) {
            const level = clamp(Math.floor(toHsl(c).l * 10), 0, 9) + 1;
            levels[level] = of(levels, level) + weight;
            chosen.push({ c, level, weight });
        }
    });
    const spread = (i: number): number => of(levels, i) + 0.6 * (of(levels, i - 1) + of(levels, i + 1));
    let level = 1;
    for (let i = 1; i < 11; i++) {
        if (spread(i) > spread(level)) {
            level = i;
        }
    }
    const total = { r: 0, g: 0, b: 0 };
    let weight = 0;
    for (const q of chosen) {
        if (Math.abs(q.level - level) <= 1) {
            total.r += q.c.r * q.weight;
            total.g += q.c.g * q.weight;
            total.b += q.c.b * q.weight;
            weight += q.weight;
        }
    }
    return weight > 0 ? { r: total.r / weight, g: total.g / weight, b: total.b / weight } : { r: 91, g: 110, b: 130 };
}
