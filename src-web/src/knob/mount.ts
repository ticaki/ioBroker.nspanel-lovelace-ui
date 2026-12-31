/**
 * The mount of the knob pixel by pixel: domed metal track, joint, shadow on the picture and the light in the rim.
 * Same formulas as the firmware. Works on plain RGBA arrays, without a canvas.
 */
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
import { FIELD_FLAT, FIELD_RADIUS } from './text';

/** width and height of the display */
export const SIZE = 240;
/** the picture in the middle field */
export const PICTURE = { x: 46, y: 62, width: 148, height: 132 } as const;

export interface Mount {
    /** RGB of the metal, 3 values per pixel */
    metal: Float32Array;
    /** opacities 0-1 per pixel */
    metalAlpha: Float32Array;
    jointAlpha: Float32Array;
    shadowAlpha: Float32Array;
    fieldAlpha: Float32Array;
    /** pixels of the rim: index, angle in degrees (0 = top), distance to the edge of the display */
    rim: { index: Uint16Array; angle: Float32Array; depth: Float32Array };
    /** luminance of the brightest spots the icons pass, ground for their contrast */
    ringLuminance: number;
}

/** distance outwards from the shape of the field (a circle with a flat top), negative = inside */
function fieldDistance(x: number, y: number): number {
    const d1 = FIELD_RADIUS - Math.hypot(x, y);
    const d2 = y + FIELD_FLAT;
    const h = clamp(0.5 + (0.5 * (d2 - d1)) / 14, 0, 1);
    return -(d2 + (d1 - d2) * h - 14 * h * (1 - h));
}

function metalHeight(x: number, y: number): number {
    const a = fieldDistance(x, y);
    if (a <= 0) {
        return 0;
    }
    const t = a / Math.max(0.01, a + 120.5 - Math.hypot(x, y));
    return t >= 1 ? 0 : 23 * Math.sin(Math.PI * t) ** 0.9;
}

type Vector = readonly [number, number, number];

function unit(v: Vector): Vector {
    const n = Math.hypot(...v);
    return [v[0] / n, v[1] / n, v[2] / n];
}

function lit(a: Vector, b: Vector): number {
    return Math.max(0, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
}

const LIGHT = unit([-0.42, -0.62, 0.66]);
const LIGHT2 = unit([0.6, 0.62, 0.5]);
const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const HALF2 = unit([LIGHT2[0], LIGHT2[1], LIGHT2[2] + 1]);

function metalColor(x: number, y: number, a: number, outer: number): RGB {
    const e = 0.6;
    const normal = unit([
        -(metalHeight(x + e, y) - metalHeight(x - e, y)) / (2 * e),
        -(metalHeight(x, y + e) - metalHeight(x, y - e)) / (2 * e),
        1,
    ]);
    const light = 0.34 + lit(normal, LIGHT) + 0.16 * lit(normal, LIGHT2);
    const gloss = 0.62 * lit(normal, HALF) ** 26 + 0.62 * 0.28 * lit(normal, HALF2) ** (26 * 1.4);
    const occlusion = 0.35 + 0.65 * smooth(a / 5) * (0.55 + 0.45 * smooth(outer / 6));
    const channel = (base: number, tint: number): number =>
        clamp((base * light + 255 * gloss * tint * 0.42) * occlusion, 0, 255);
    return { r: channel(25, 0.95), g: channel(27, 0.98), b: channel(31, 1.05) };
}

/** luminance that 97 % of the values stay below */
function brightest(values: number[]): number {
    return values.sort((a, b) => a - b)[Math.floor(values.length * 0.97)] ?? 0.08;
}

export function buildMount(): Mount {
    const n = SIZE * SIZE;
    const metal = new Float32Array(3 * n);
    const metalAlpha = new Float32Array(n);
    const jointAlpha = new Float32Array(n);
    const shadowAlpha = new Float32Array(n);
    const fieldAlpha = new Float32Array(n);
    const rim: { index: number; angle: number; depth: number }[] = [];
    const ring: number[] = [];
    for (let i = 0; i < n; i++) {
        const x = (i % SIZE) - 119.5;
        const y = Math.floor(i / SIZE) - 119.5;
        const r = Math.hypot(x, y);
        if (r > 122) {
            continue;
        }
        const a = fieldDistance(x, y);
        fieldAlpha[i] = clamp(0.5 - a, 0, 1);
        if (a > -0.8 && a < 8) {
            jointAlpha[i] = a < 1.2 ? clamp(a + 0.8, 0, 1) : 0.42 * (1 - (a - 1.2) / 6.8) ** 2;
        }
        if (a <= 0.5) {
            const width = 3.2 + 4.2 * clamp((x * LIGHT[0] + y * LIGHT[1]) / 66, 0, 1);
            shadowAlpha[i] = (150 / 255) * clamp(1 + (a - 0.5) / width, 0, 1) ** 1.6;
        }
        if (a > -1) {
            const c = metalColor(x, y, a, 120.5 - r);
            metal.set([c.r, c.g, c.b], 3 * i);
            metalAlpha[i] = clamp(a + 0.8, 0, 1);
            if (a > 6 && r < 112 && i % 3 === 0) {
                ring.push(luminance(c));
            }
        }
        const depth = 120 - r;
        if (depth >= -0.8 && depth < 12) {
            rim.push({ index: i, angle: (Math.atan2(x, -y) * 180) / Math.PI, depth });
        }
    }
    return {
        metal,
        metalAlpha,
        jointAlpha,
        shadowAlpha,
        fieldAlpha,
        rim: {
            index: Uint16Array.from(rim, q => q.index),
            angle: Float32Array.from(rim, q => q.angle),
            depth: Float32Array.from(rim, q => q.depth),
        },
        ringLuminance: brightest(ring),
    };
}

/**
 * Field, picture, shadow, metal and joint, everything without the light in the rim.
 *
 * @param mount the parts
 * @param out RGBA of the display
 * @param floor color of the field
 * @param joint color of the light in the joint
 * @param picture RGBA of the picture in the field, undefined = only the floor
 */
export function paintMount(
    mount: Mount,
    out: Uint8ClampedArray,
    floor: RGB,
    joint: RGB,
    picture?: Uint8ClampedArray,
): void {
    const { metal, metalAlpha, jointAlpha, shadowAlpha, fieldAlpha } = mount;
    for (let i = 0; i < SIZE * SIZE; i++) {
        const at = 4 * i;
        const ma = metalAlpha[i] ?? 0;
        let { r, g, b } = COLORS.metal;
        if (ma < 1) {
            const fa = fieldAlpha[i] ?? 0;
            if (fa > 0) {
                let c = floor;
                const x = (i % SIZE) - PICTURE.x;
                const y = Math.floor(i / SIZE) - PICTURE.y;
                if (picture && x >= 0 && x < PICTURE.width && y >= 0 && y < PICTURE.height) {
                    const p = 4 * (y * PICTURE.width + x);
                    c = { r: picture[p] ?? 0, g: picture[p + 1] ?? 0, b: picture[p + 2] ?? 0 };
                }
                r += (c.r - r) * fa;
                g += (c.g - g) * fa;
                b += (c.b - b) * fa;
            }
            const light = 1 - (shadowAlpha[i] ?? 0);
            r *= light;
            g *= light;
            b *= light;
        }
        r += ((metal[3 * i] ?? 0) - r) * ma;
        g += ((metal[3 * i + 1] ?? 0) - g) * ma;
        b += ((metal[3 * i + 2] ?? 0) - b) * ma;
        const ja = jointAlpha[i] ?? 0;
        out[at] = r + (joint.r - r) * ja;
        out[at + 1] = g + (joint.g - g) * ja;
        out[at + 2] = b + (joint.b - b) * ja;
        out[at + 3] = 255;
    }
}

export interface RimMark {
    /** degrees, 0 = top */
    angle: number;
    width: number;
    soft: number;
    color: RGB;
    alpha: number;
}

/** slider at the bottom that shows the place in a long list */
export interface RimList {
    /** 0-1 */
    at: number;
    /** degrees */
    size: number;
    alpha: number;
}

function section(w: number, from: number, to: number): number {
    return clamp((w - from) / 1.2 + 0.5, 0, 1) * clamp((to - w) / 1.2 + 0.5, 0, 1);
}

/**
 * The light in the rim, brighter and deeper at a mark.
 *
 * @param mount the parts
 * @param data RGBA of the display
 * @param color of the light
 * @param mark above the selected entry
 * @param list place in a long list
 */
export function paintRim(mount: Mount, data: Uint8ClampedArray, color: RGB, mark?: RimMark, list?: RimList): void {
    const { index, angle, depth } = mount.rim;
    const dim = mixColor(color, COLORS.metal, 0.72);
    for (let i = 0; i < index.length; i++) {
        const w = angle[i] ?? 0;
        let c = color;
        let full = 1;
        let run = 6;
        if (list && list.alpha > 0) {
            const u = w < 0 ? w + 360 : w;
            if (u > 154 && u < 206) {
                c = mixColor(c, dim, section(u, 156, 204) * list.alpha);
                const middle = 156 + list.size / 2 + list.at * (48 - list.size);
                const z = section(u, middle - list.size / 2, middle + list.size / 2) * list.alpha;
                c = mixColor(c, COLORS.white, z);
                full += 0.8 * z;
            }
        }
        if (mark && mark.alpha > 0) {
            const d = Math.abs(((w - mark.angle + 540) % 360) - 180);
            const z = mark.alpha * smooth((mark.width - d) / mark.soft);
            if (z > 0) {
                c = mixColor(c, mark.color, z);
                full += 2 * z;
                run += 1.5 * z;
            }
        }
        const alpha = clamp(1 + (full - (depth[i] ?? 0)) / run, 0, 1) ** 1.5;
        if (alpha > 0) {
            const at = 4 * (index[i] ?? 0);
            data[at] = (data[at] ?? 0) + (c.r - (data[at] ?? 0)) * alpha;
            data[at + 1] = (data[at + 1] ?? 0) + (c.g - (data[at + 1] ?? 0)) * alpha;
            data[at + 2] = (data[at + 2] ?? 0) + (c.b - (data[at + 2] ?? 0)) * alpha;
        }
    }
}

/**
 * An arc in the rim around the top, 3 px in full color with a soft end inwards, like the mark above an entry.
 *
 * @param mount the parts
 * @param data RGBA of the display
 * @param color of the arc
 * @param half half its angle in degrees
 * @param opacity 0-1
 */
export function paintRimArc(mount: Mount, data: Uint8ClampedArray, color: RGB, half: number, opacity: number): void {
    const { index, angle, depth } = mount.rim;
    for (let i = 0; i < index.length; i++) {
        const end = clamp((half - Math.abs(angle[i] ?? 0)) / 1.2 + 0.5, 0, 1);
        const alpha = opacity * end * clamp(1 + (3 - (depth[i] ?? 0)) / 6, 0, 1) ** 1.5;
        if (alpha > 0) {
            const at = 4 * (index[i] ?? 0);
            data[at] = (data[at] ?? 0) + (color.r - (data[at] ?? 0)) * alpha;
            data[at + 1] = (data[at + 1] ?? 0) + (color.g - (data[at + 1] ?? 0)) * alpha;
            data[at + 2] = (data[at + 2] ?? 0) + (color.b - (data[at + 2] ?? 0)) * alpha;
        }
    }
}

/**
 * A dimmed page: less color, darker, a bit more behind arrows and heading.
 *
 * @param data RGBA of the display, changed in place
 * @param d 0-1
 */
export function dampPage(data: Uint8ClampedArray, d: number): void {
    const gray = Math.min(1, d * 0.9);
    for (let y = 0; y < SIZE; y++) {
        const extra = y < 63 ? 0.5 : y < 92 ? (0.5 * (92 - y)) / 29 : 0;
        const k = 1 - (1 - d) * (1 - extra * Math.min(1, d * 1.4));
        for (let at = 4 * SIZE * y; at < 4 * SIZE * (y + 1); at += 4) {
            const [r, g, b] = [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
            const l = (0.3 * r + 0.59 * g + 0.11 * b) * gray;
            data[at] = (r * (1 - gray) + l) * (1 - k) + 5 * k;
            data[at + 1] = (g * (1 - gray) + l) * (1 - k) + 7 * k;
            data[at + 2] = (b * (1 - gray) + l) * (1 - k) + 10 * k;
        }
    }
}

/** the three lines of text on the picture: clock, value, date */
export interface PictureZone {
    /** a bright place, the text is black */
    dark: boolean;
    luminance: number;
}

export interface PreparedPicture {
    /** RGBA of {@link PICTURE} with a veil where the text needs it */
    data: Uint8ClampedArray;
    /** the most frequent color, light of the rim */
    color: RGB;
    clock: PictureZone;
    value: PictureZone;
    date: PictureZone;
}

const ZONES = [
    { y0: 108, y1: 138, half: 51, contrast: 3 },
    { y0: 142, y1: 154, half: 32, contrast: 4.5 },
    { y0: 159, y1: 169, half: 35, contrast: 4.5 },
] as const;

interface Veil extends PictureZone {
    y0: number;
    y1: number;
    strength: number;
    to: RGB;
}

function pixel(raw: Uint8ClampedArray, x: number, y: number): RGB {
    const at = 4 * (y * PICTURE.width + x);
    return { r: raw[at] ?? 0, g: raw[at + 1] ?? 0, b: raw[at + 2] ?? 0 };
}

function veilOf(raw: Uint8ClampedArray, zone: (typeof ZONES)[number], limit: number): Veil {
    const points: RGB[] = [];
    let sum = 0;
    for (let y = zone.y0; y < zone.y1; y++) {
        for (let x = 120 - zone.half; x < 120 + zone.half; x++) {
            const c = pixel(raw, x - PICTURE.x, y - PICTURE.y);
            sum += luminance(c);
            points.push(c);
        }
    }
    const mean = sum / points.length;
    const dark = mean > limit;
    const ink = luminance(dark ? COLORS.black : COLORS.white);
    const to = withLuminance(COLORS.metal, dark ? 0.8 : 0.008);
    let strength = 0;
    for (; strength < 0.45; strength += 0.03) {
        // the worst 5 % count
        const values = points.map(c => luminance(mixColor(c, to, strength))).sort((a, b) => a - b);
        const worst = values[Math.floor(values.length * (dark ? 0.05 : 0.95))] ?? 0;
        if (contrast(ink, worst) >= zone.contrast) {
            break;
        }
    }
    return { y0: zone.y0, y1: zone.y1, dark, luminance: mean, strength: Math.min(strength, 0.45), to };
}

/**
 * Decides from a picture the light in the rim and the color of the text on it, and puts a veil over the lines whose
 * contrast is too low.
 *
 * @param mount the parts, for the shape of the field
 * @param raw RGBA of {@link PICTURE}
 */
export function preparePicture(mount: Mount, raw: Uint8ClampedArray): PreparedPicture {
    const points: WeightedColor[] = [];
    for (let y = 0; y < PICTURE.height; y += 2) {
        for (let x = 0; x < PICTURE.width; x += 2) {
            const w = mount.fieldAlpha[(y + PICTURE.y) * SIZE + x + PICTURE.x] ?? 0;
            if (w > 0.05) {
                points.push({ ...pixel(raw, x, y), w });
            }
        }
    }
    const clock = veilOf(raw, ZONES[0], 0.25);
    // the threshold favors the color of the clock, so the block looks the same
    const limit = clock.dark ? 0.08 : 0.42;
    const value = veilOf(raw, ZONES[1], limit);
    const date = veilOf(raw, ZONES[2], limit);
    const data = Uint8ClampedArray.from(raw);
    for (let y = 0; y < PICTURE.height; y++) {
        const Y = y + PICTURE.y;
        let k: number;
        let to: RGB;
        if (Y < clock.y1) {
            k = clock.strength * smooth((Y - clock.y0 + 16) / 14);
            ({ to } = clock);
        } else if (Y >= date.y1) {
            k = date.strength;
            ({ to } = date);
        } else {
            const [a, b] = Y < value.y1 ? [clock, value] : [value, date];
            const t = smooth((Y - a.y1) / (b.y0 - a.y1));
            k = a.strength + (b.strength - a.strength) * t;
            to = mixColor(a.to, b.to, t);
        }
        for (let at = 4 * PICTURE.width * y; at < 4 * PICTURE.width * (y + 1); at += 4) {
            data[at] = (data[at] ?? 0) + (to.r - (data[at] ?? 0)) * k;
            data[at + 1] = (data[at + 1] ?? 0) + (to.g - (data[at + 1] ?? 0)) * k;
            data[at + 2] = (data[at + 2] ?? 0) + (to.b - (data[at + 2] ?? 0)) * k;
        }
    }
    return { data, color: dominantColor(points), clock, value, date };
}

/** no picture: a calm surface in a dark tone of the favorit, its icon is drawn above it */
export function neutralPicture(color: RGB): Uint8ClampedArray {
    const top = withLuminance(color, 0.075, 0.75);
    const low = withLuminance(color, 0.02, 0.75);
    const out = new Uint8ClampedArray(4 * PICTURE.width * PICTURE.height);
    for (let y = 0; y < PICTURE.height; y++) {
        const c = mixColor(top, low, smooth(y / (PICTURE.height - 1)));
        for (let x = 0; x < PICTURE.width; x++) {
            out.set([c.r, c.g, c.b, 255], 4 * (y * PICTURE.width + x));
        }
    }
    return out;
}

/** softens a picture in place, 1-2-1 in both directions */
export function softenPage(data: Uint8ClampedArray): void {
    for (const [near, far] of [
        [4, 4 * SIZE],
        [4 * SIZE, 4],
    ] as const) {
        for (let line = 0; line < SIZE; line++) {
            for (let k = 0; k < 3; k++) {
                let at = line * far + k;
                let before = data[at] ?? 0;
                for (let i = 1; i < SIZE - 1; i++) {
                    at += near;
                    const v = data[at] ?? 0;
                    data[at] = (before + 2 * v + (data[at + near] ?? 0)) / 4;
                    before = v;
                }
            }
        }
    }
}
