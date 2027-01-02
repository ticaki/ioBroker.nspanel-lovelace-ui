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

/** the smooth parts are calculated with this many pixels per pixel of the display and enlarged from there */
const SMOOTH_SCALE = 2;

export interface Mount {
    /** the metal track, transparent where the field is */
    metal: PixelLayer;
    /**
     * The shape of the track without its own color: how much lighter (`shine`) or darker (`shade`) than its usual tone
     * it is, as opacity. Laid over any color it looks like metal of this color.
     */
    shine: PixelLayer;
    shade: PixelLayer;
    /** opacity of the light in the joint and of the shadow on the field, without a color */
    joint: PixelLayer;
    shadow: PixelLayer;
    /** size of the layer of {@link paintRim} */
    rimSize: number;
    /** pixels of the rim in it: index, angle in degrees (0 = top), distance to the edge of the display */
    rim: { index: Uint32Array; angle: Float32Array; depth: Float32Array };
    /** luminance of the brightest spots the icons pass, ground for their contrast */
    ringLuminance: number;
}

/**
 * RGBA of a square that covers the whole display. Everything here is calculated and then put on a canvas, nothing is
 * ever read back from one: browsers with protection against fingerprinting return colored stripes instead of the
 * picture.
 */
export interface PixelLayer {
    size: number;
    data: Uint8ClampedArray<ArrayBuffer>;
}

/** distance outwards from the shape of the field (a circle with a flat top), negative = inside */
function fieldDistance(x: number, y: number): number {
    const d1 = FIELD_RADIUS - Math.hypot(x, y);
    const d2 = y + FIELD_FLAT;
    const h = clamp(0.5 + (0.5 * (d2 - d1)) / 14, 0, 1);
    return -(d2 + (d1 - d2) * h - 14 * h * (1 - h));
}

/** distance outwards from the edge of what lies in the middle, negative = inside */
type Distance = (x: number, y: number) => number;

function metalHeight(x: number, y: number, distance: Distance): number {
    const a = distance(x, y);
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

function metalColor(x: number, y: number, outer: number, distance: Distance = fieldDistance): RGB {
    const e = 0.6;
    const normal = unit([
        -(metalHeight(x + e, y, distance) - metalHeight(x - e, y, distance)) / (2 * e),
        -(metalHeight(x, y + e, distance) - metalHeight(x, y - e, distance)) / (2 * e),
        1,
    ]);
    const light = 0.34 + lit(normal, LIGHT) + 0.16 * lit(normal, LIGHT2);
    const gloss = 0.62 * lit(normal, HALF) ** 26 + 0.62 * 0.28 * lit(normal, HALF2) ** (26 * 1.4);
    const occlusion = 0.35 + 0.65 * smooth(distance(x, y) / 5) * (0.55 + 0.45 * smooth(outer / 6));
    const channel = (base: number, tint: number): number =>
        clamp((base * light + 255 * gloss * tint * 0.42) * occlusion, 0, 255);
    return { r: channel(25, 0.95), g: channel(27, 0.98), b: channel(31, 1.05) };
}

/** luminance that 97 % of the values stay below */
function brightest(values: number[]): number {
    return values.sort((a, b) => a - b)[Math.floor(values.length * 0.97)] ?? 0.08;
}

/** calls `paint` for every pixel of the round display with its place relative to the middle, in px of the display */
function eachPixel(size: number, paint: (i: number, x: number, y: number, r: number) => void): void {
    const step = SIZE / size;
    for (let i = 0; i < size * size; i++) {
        const x = ((i % size) + 0.5) * step - SIZE / 2;
        const y = (Math.floor(i / size) + 0.5) * step - SIZE / 2;
        const r = Math.hypot(x, y);
        if (r <= 122) {
            paint(i, x, y, r);
        }
    }
}

function newLayer(size: number): PixelLayer {
    return { size, data: new Uint8ClampedArray(4 * size * size) };
}

/**
 * Calculates the fixed parts once.
 *
 * @param size pixels of the canvas per side
 */
export function buildMount(size: number = SIZE): Mount {
    const smoothSize = Math.min(size, SIZE * SMOOTH_SCALE);
    const metal = newLayer(smoothSize);
    const ring: number[] = [];
    const levels: number[] = [];
    const rim: { index: number; angle: number; depth: number }[] = [];
    eachPixel(smoothSize, (i, x, y, r) => {
        const a = fieldDistance(x, y);
        if (a > -1) {
            const c = metalColor(x, y, 120.5 - r);
            metal.data.set([c.r, c.g, c.b, 255 * clamp(a + 0.8, 0, 1)], 4 * i);
            if (a > 6 && r < 112 && i % 7 === 0) {
                ring.push(luminance(c));
                levels.push((c.r + c.g + c.b) / 3);
            }
        }
        const depth = SIZE / 2 - r;
        if (depth >= -2 && depth < 12) {
            rim.push({ index: i, angle: (Math.atan2(x, -y) * 180) / Math.PI, depth });
        }
    });
    const usual = levels.sort((a, b) => a - b)[Math.floor(levels.length / 2)] ?? 33;
    const shine = newLayer(smoothSize);
    const shade = newLayer(smoothSize);
    for (let i = 0; i < metal.data.length; i += 4) {
        const there = metal.data[i + 3] ?? 0;
        if (there > 0) {
            const level = ((metal.data[i] ?? 0) + (metal.data[i + 1] ?? 0) + (metal.data[i + 2] ?? 0)) / 3;
            shine.data[i + 3] = there * Math.max(0, (level - usual) / (255 - usual));
            shade.data[i + 3] = there * Math.max(0, (usual - level) / usual);
        }
    }
    // the joint is a thin line, it gets every pixel of the canvas
    const joint = newLayer(size);
    const shadow = newLayer(size);
    const sharp = size / SIZE;
    eachPixel(size, (i, x, y) => {
        const a = fieldDistance(x, y);
        if (a > -0.8 && a < 8) {
            const light = a < 1.2 ? clamp((a + 0.3) * sharp + 0.5, 0, 1) : 0.42 * (1 - (a - 1.2) / 6.8) ** 2;
            joint.data[4 * i + 3] = 255 * light;
        }
        if (a <= 0.5) {
            const width = 3.2 + 4.2 * clamp((x * LIGHT[0] + y * LIGHT[1]) / 66, 0, 1);
            shadow.data[4 * i + 3] = 150 * clamp(1 + (a - 0.5) / width, 0, 1) ** 1.6;
        }
    });
    return {
        metal,
        shine,
        shade,
        joint,
        shadow,
        rimSize: smoothSize,
        rim: {
            index: Uint32Array.from(rim, q => q.index),
            angle: Float32Array.from(rim, q => q.angle),
            depth: Float32Array.from(rim, q => q.depth),
        },
        ringLuminance: brightest(ring),
    };
}

/** the door of the safe (alarm page), radii in px: its plate and the inner edge of the wheel around it */
export const SAFE = { plate: 57, wheel: 69 } as const;

/** turned steel: fine grooves around the middle, two streaks of light across */
function steelColor(x: number, y: number, r: number, grain: number): RGB {
    const { plate } = SAFE;
    const along = (degrees: number): number => {
        const w = (degrees * Math.PI) / 180;
        return r > 0 ? Math.abs(x * Math.sin(w) - y * Math.cos(w)) / r : 1;
    };
    const towards = r > 0 ? (x * LIGHT[0] + y * LIGHT[1]) / (r * Math.hypot(LIGHT[0], LIGHT[1])) : 0;
    let level = (0.5 + 0.55 * along(-42) ** 7 + 0.16 * along(38) ** 9) * grain;
    if (r > plate - 4.6) {
        // the chamfer catches the light from the upper left
        level = 0.62 + 0.62 * towards;
    } else if (r > plate - 6) {
        level = 0.22;
    }
    return { r: clamp(88 * level, 0, 255), g: clamp(96 * level, 0, 255), b: clamp(106 * level, 0, 255) };
}

/**
 * What stands still on the alarm page: the plate of the door, the dark gap around it and the round track of the wheel.
 *
 * @param size pixels of the canvas per side
 */
export function buildSafe(size: number = SIZE): PixelLayer {
    const layer = newLayer(Math.min(size, SIZE * SMOOTH_SCALE));
    // a groove is a third of a px wide, each one has its own brightness
    let seed = 11;
    const grains = Array.from({ length: 3 * SAFE.plate + 6 }, () => {
        seed = (seed * 48_271) % 2_147_483_647;
        return 0.93 + 0.14 * (seed / 2_147_483_647);
    });
    const gap = { r: 4, g: 5, b: 6 };
    const track: Distance = (x, y) => Math.hypot(x, y) - SAFE.wheel;
    eachPixel(layer.size, (i, x, y, r) => {
        let c: RGB = gap;
        if (r < SAFE.plate + 0.5) {
            const steel = steelColor(x, y, r, grains[Math.floor(3 * r)] ?? 1);
            c = mixColor(gap, steel, Math.min(1, SAFE.plate + 0.5 - r));
        } else if (r > SAFE.wheel - 0.8) {
            c = mixColor(gap, metalColor(x, y, 120.5 - r, track), Math.min(1, r - SAFE.wheel + 0.8));
        }
        layer.data.set([c.r, c.g, c.b, 255], 4 * i);
    });
    return layer;
}

/** where the line of the arch leaves the joint and how it reaches the rim, like the firmware */
const LINE = { radius: FIELD_RADIUS + 0.45, rim: 119, from: 50, to: 80, corner: 14, half: 1.25, points: 48 } as const;
/** rows of the display the arch can reach: it never goes further than 100 degrees */
const ARCH_HEIGHT = 150;

/** the line of the arch that runs on to the rim */
export interface ArchLine {
    /** opacity of the line */
    line: PixelLayer;
    /** opaque where neither metal nor options are: below the line */
    under: PixelLayer;
}

/**
 * The line at the inner edge of the arch that does not fade with the metal. It follows the joint up to 50 degrees
 * beside the top and runs from there between the labels of the options and the content to the rim.
 *
 * @param size pixels of the canvas per side
 * @param variant 1 = a sweep that meets the rim at 80 degrees, 2 = a curve with a radius of 14 px until it is level,
 * then straight
 */
export function buildArchLine(size: number, variant: 1 | 2): ArchLine {
    const { radius, rim, from, to, corner, half, points } = LINE;
    const c = Math.cos((from * Math.PI) / 180);
    const s = Math.sin((from * Math.PI) / 180);
    // the right half, x to the right and y down from the middle
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i <= points; i++) {
        const u = i / points;
        if (variant === 1) {
            const w = ((from + u * (to - from)) * Math.PI) / 180;
            const r = radius + (rim - radius) * smooth(u);
            px.push(r * Math.sin(w));
            py.push(-r * Math.cos(w));
        } else {
            // first half of the points: the curve, second half: straight to the rim
            const v = ((u < 0.5 ? u * 2 : 1) * from * Math.PI) / 180;
            const out = radius + corner - corner * Math.cos(v);
            const side = corner * Math.sin(v);
            const y = -out * c + side * s;
            let x = out * s + side * c;
            if (u > 0.5) {
                x += (u - 0.5) * 2 * (Math.sqrt(rim * rim - y * y) - x);
            }
            px.push(x);
            py.push(y);
        }
    }
    const line = newLayer(size);
    const under = newLayer(size);
    eachPixel(size, (i, mx, y) => {
        if (y >= ARCH_HEIGHT - SIZE / 2) {
            return;
        }
        const x = Math.abs(mx);
        let v: number;
        let below = false;
        if (x * c + y * s <= 0) {
            // before the branch: the joint itself
            const a = fieldDistance(x, y);
            v = clamp(a + 0.8, 0, 1) * clamp(half + 0.45 - a, 0, 1);
        } else {
            let best = Infinity;
            let cross = 0;
            for (let k = 0; k < points; k++) {
                const [ax, ay] = [px[k] ?? 0, py[k] ?? 0];
                const dx = (px[k + 1] ?? 0) - ax;
                const dy = (py[k + 1] ?? 0) - ay;
                const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
                const d = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
                if (d < best) {
                    best = d;
                    cross = dx * (y - ay) - dy * (x - ax);
                }
            }
            v = clamp(half - Math.sqrt(best), 0, 1);
            below = cross > 0;
        }
        line.data[4 * i + 3] = 255 * v;
        under.data[4 * i + 3] = below ? 255 : 0;
    });
    return { line, under };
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

/** progress of the media page in the lower part of the rim, from bottom left over the bottom to bottom right */
export interface RimRun {
    /** 0-1 */
    at: number;
    /** degrees where it starts and how far it runs */
    from: number;
    span: number;
}

/** the rim takes another color on the left between two rows: there the tab of a list runs into it */
export interface RimTab {
    color: RGB;
    alpha: number;
    /** middle of the rows and half their distance in px of the display */
    y: number;
    half: number;
}

/**
 * The light in the rim as a layer of its own, brighter and deeper at a mark.
 *
 * @param mount the parts
 * @param data RGBA of `mount.rimSize` x `mount.rimSize`, every pixel of the rim is written
 * @param color of the light
 * @param mark above the selected entry
 * @param list place in a long list
 * @param progress how far a title has run: the part that is over shines, the rest is dimmed, the head is white
 */
export function paintRim(
    mount: Mount,
    data: Uint8ClampedArray,
    color: RGB,
    mark?: RimMark,
    list?: RimList,
    progress?: RimRun,
    tab?: RimTab,
): void {
    const { index, angle, depth } = mount.rim;
    const dim = mixColor(color, COLORS.metal, 0.72);
    for (let i = 0; i < index.length; i++) {
        const w = angle[i] ?? 0;
        let c = color;
        let full = 1;
        let run = 6;
        if (progress) {
            const { from, span, at } = progress;
            const u = w < 0 ? w + 360 : w;
            if (u > from - span - 2 && u < from + 2) {
                const place = (from - u) / span;
                const inside = section(u, from - span, from);
                const done = clamp(((at - place) * span) / 1.2 + 0.5, 0, 1);
                c = mixColor(c, mixColor(dim, color, done), inside);
                full += (1.4 * done - 0.5 * (1 - done)) * inside;
                const head = clamp((2.2 - Math.abs(at - place) * span) / 1.2 + 0.5, 0, 1) * inside;
                c = mixColor(c, COLORS.white, head);
                full += 1.6 * head;
                run += 1.5 * head;
            }
        }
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
        if (tab && tab.alpha > 0 && w < 0) {
            // only the color changes, with 2.5 px of soft transition at both ends
            const y = 120 - (120 - (depth[i] ?? 0)) * Math.cos((w * Math.PI) / 180);
            const z = clamp((tab.half + 0.5 - Math.abs(y - tab.y)) / 2.5, 0, 1) * tab.alpha;
            if (z > 0) {
                c = mixColor(c, tab.color, z);
            }
        }
        const at = 4 * (index[i] ?? 0);
        data[at] = c.r;
        data[at + 1] = c.g;
        data[at + 2] = c.b;
        data[at + 3] = 255 * clamp(1 + (full - (depth[i] ?? 0)) / run, 0, 1) ** 1.5;
    }
}

/**
 * An arc in the rim around the top, 3 px in full color with a soft end inwards, like the mark above an entry.
 *
 * @param mount the parts
 * @param data RGBA like for {@link paintRim}
 * @param color of the arc
 * @param half half its angle in degrees
 */
export function paintRimArc(mount: Mount, data: Uint8ClampedArray, color: RGB, half: number): void {
    const { index, angle, depth } = mount.rim;
    for (let i = 0; i < index.length; i++) {
        const end = clamp((half - Math.abs(angle[i] ?? 0)) / 1.2 + 0.5, 0, 1);
        const at = 4 * (index[i] ?? 0);
        data[at] = color.r;
        data[at + 1] = color.g;
        data[at + 2] = color.b;
        data[at + 3] = 255 * end * clamp(1 + (3 - (depth[i] ?? 0)) / 6, 0, 1) ** 1.5;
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
    data: Uint8ClampedArray<ArrayBuffer>;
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
 * @param raw RGBA of {@link PICTURE}
 */
export function preparePicture(raw: Uint8ClampedArray): PreparedPicture {
    const points: WeightedColor[] = [];
    for (let y = 0; y < PICTURE.height; y += 2) {
        for (let x = 0; x < PICTURE.width; x += 2) {
            const w = clamp(0.5 - fieldDistance(x + PICTURE.x - 119.5, y + PICTURE.y - 119.5), 0, 1);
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
    const data = new Uint8ClampedArray(raw);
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
