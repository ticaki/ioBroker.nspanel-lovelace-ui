/**
 * Draws the chart pages of the knob: bars, line and pie around a field in the middle whose bump points to what is
 * selected at the top. Dimensions and angles: `chart.ts`. Nothing is read back from a canvas.
 */
import type { KnobBarChart, KnobLineChart, KnobPieChart } from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import {
    barAngle,
    BUMP,
    CHART,
    type ChartDeck,
    type ChartPose,
    gridTicks,
    lineAngle,
    lineSegment,
    lineValue,
    mod,
    norm180,
    PIE,
    pieAngles,
    piePercent,
    valueRadius,
} from './chart';
import { COLORS, css, ensureContrast, hex, luminance, mixColor, type RGB, withLuminance } from './colors';
import { clamp, labelAlpha, smooth } from './motion';
import type { RimMark } from './mount';
import { cssFont } from './text';

type Context = CanvasRenderingContext2D;

/** color of a chart without a usable one and accent of the pie page */
const DEFAULT_COLOR = hex(0x7f9cc0);
const PIE_ACCENT = hex(0x7ca8d0);
const GRID = 'rgba(190,226,236,0.30)';
const GRID_BASE = 'rgba(190,226,236,0.50)';
const SHADOW = 'rgba(0,0,0,0.55)';
const WHITE = COLORS.white;
const GRAY = COLORS.gray;

/** what the page gives to the drawing */
export interface ChartLook {
    /** color of the chart, readable on the field */
    accent: RGB;
    field: RGB;
    title: string;
    /** text of an empty chart */
    noData: string;
    /** short names of the days, Monday first */
    days: readonly string[];
    /** 1 = there, 0 = gone in the change of the scene */
    seen: number;
}

/**
 * The color a chart page glows in: the one of the message for bars and line, a fixed blue for the pie.
 *
 * @param deck the chart
 */
export function chartColor(deck: ChartDeck): RGB {
    const { chart } = deck;
    if (!chart || chart.kind === 'pie') {
        return PIE_ACCENT;
    }
    return chart.color === undefined ? DEFAULT_COLOR : color565ToRgb(chart.color);
}

function rad(degrees: number): number {
    return ((degrees - 90) * Math.PI) / 180;
}

function polar(degrees: number, radius: number): [number, number] {
    const w = (degrees * Math.PI) / 180;
    return [120 + radius * Math.sin(w), 120 - radius * Math.cos(w)];
}

const lighter = (c: RGB, k: number): RGB => mixColor(c, COLORS.pureWhite, k);
const darker = (c: RGB, k: number): RGB => ({ r: c.r * k, g: c.g * k, b: c.b * k });

/** usable width of a line in a circle whose top and bottom lie `top` and `bottom` px from the middle */
function chordWidth(radius: number, top: number, bottom: number): number {
    const far = Math.max(Math.abs(top), Math.abs(bottom));
    return 2 * Math.sqrt(Math.max(0, radius * radius - far * far)) - 4;
}

function widthOf(g: Context, text: string, px: number, weight: 12 | 14 = 14): number {
    g.font = cssFont(weight, px);
    return g.measureText(text).width;
}

/**
 * One straight line with a soft shadow. What does not fit is cut hard.
 *
 * @param g where to draw
 * @param text the text
 * @param x left end, middle or right end
 * @param cy middle of the line
 * @param px size
 * @param color of the text
 * @param options `align` l, m or r; `max` width in px; `alpha`; `weight` 12 = medium, 14 = semi bold
 */
function line(
    g: Context,
    text: string,
    x: number,
    cy: number,
    px: number,
    color: RGB,
    options: { align?: 'l' | 'm' | 'r'; max?: number; alpha?: number; weight?: 12 | 14 } = {},
): number {
    const { align = 'm', max = 0, alpha = 1, weight = 14 } = options;
    if (text === '' || alpha <= 0.02) {
        return 0;
    }
    g.save();
    g.font = cssFont(weight, px);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const width = Math.ceil(g.measureText(text).width);
    const shown = max > 0 ? Math.min(width, Math.floor(max)) : width;
    const y = Math.round(cy + 0.357 * px);
    const x0 = Math.round(align === 'l' ? x : align === 'r' ? x - shown : x - shown / 2);
    if (shown < width) {
        g.beginPath();
        g.rect(x0, 0, shown, 240);
        g.clip();
    }
    g.globalAlpha = alpha;
    g.fillStyle = SHADOW;
    g.fillText(text, x0 + 1, y + 1);
    g.fillStyle = css(color);
    g.fillText(text, x0, y);
    g.restore();
    return shown;
}

/**
 * A line on a circle, character by character. `flip` = the feet of the letters point outwards, for the lower half.
 *
 * @param g where to draw
 * @param text the text
 * @param angle its middle
 * @param radius of the middle of the line
 * @param px size
 * @param color of the text
 * @param options `flip`, `alpha`, `weight`, `shadow`
 */
function arcLine(
    g: Context,
    text: string,
    angle: number,
    radius: number,
    px: number,
    color: RGB,
    options: { flip?: boolean; alpha?: number; weight?: 12 | 14; shadow?: boolean } = {},
): void {
    const { flip = false, alpha = 1, weight = 14, shadow = true } = options;
    if (text === '' || alpha <= 0.02) {
        return;
    }
    g.save();
    g.font = cssFont(weight, px);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const total = g.measureText(text).width;
    const down = 0.357 * px;
    let run = -total / 2;
    for (const char of text) {
        const width = g.measureText(char).width;
        const middle = run + width / 2;
        const at = angle + (((flip ? -1 : 1) * middle) / radius) * (180 / Math.PI);
        const [x, y] = polar(at, radius);
        run += width;
        g.save();
        g.translate(x, y);
        g.rotate((at * Math.PI) / 180 + (flip ? Math.PI : 0));
        g.globalAlpha = alpha;
        if (shadow) {
            g.fillStyle = SHADOW;
            g.fillText(char, 0.7, down + 1);
        }
        g.fillStyle = css(color);
        g.fillText(char, 0, down);
        g.restore();
    }
    g.restore();
}

/**
 * Whether a label on the circle is turned round: below the horizontal, with a hysteresis - round from 96 degrees on,
 * back below 84.
 *
 * @param flips what was decided before, by key
 * @param key of the label
 * @param angle where it stands
 * @param live false = decided anew, nothing is remembered
 */
function flipped(flips: Map<string, boolean>, key: string, angle: number, live: boolean): boolean {
    const a = Math.abs(norm180(angle));
    if (!live) {
        return a > 90;
    }
    const before = flips.get(key);
    const now = a > 96 ? true : a < 84 ? false : (before ?? a > 90);
    flips.set(key, now);
    return now;
}

/** a ring segment from angle `from` to `to` between two radii */
function wedge(g: Context, from: number, to: number, inner: number, outer: number): void {
    g.beginPath();
    g.arc(120, 120, outer, rad(from), rad(to));
    g.arc(120, 120, inner, rad(to), rad(from), true);
    g.closePath();
}

function circle(g: Context, radius: number, style: string): void {
    g.strokeStyle = style;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(120, 120, radius, 0, 2 * Math.PI);
    g.stroke();
}

function ray(g: Context, angle: number, from: number, to: number, style: string, width: number): void {
    const a = polar(angle, from);
    const b = polar(angle, to);
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
}

/** the seam: a dashed line between the last and the first value and a notch at the rim */
function seam(g: Context, angle: number): void {
    for (let r = CHART.inner + 1; r < CHART.outer - 1; r += 5) {
        ray(g, angle, r, r + 2.5, 'rgba(255,255,255,0.92)', 1.5);
    }
    ray(g, angle, CHART.outer + 1, CHART.outer + 5, '#fff', 2);
}

/**
 * The path of the field in the middle: a circle whose rim bulges to a small tip at the top.
 *
 * @param g where to draw
 * @param radius of the circle
 * @param height of the bump, below 0.3 px a plain circle
 */
function fieldPath(g: Context, radius: number, height: number): void {
    g.beginPath();
    if (height < 0.3) {
        g.arc(120, 120, radius, 0, 2 * Math.PI);
        return;
    }
    const at = (w: number, r: number): [number, number] => [120 + r * Math.sin(w), 120 - r * Math.cos(w)];
    const a = Math.asin(BUMP.width / 2 / radius);
    const d = 3 / radius;
    g.arc(120, 120, radius, -Math.PI / 2 + a + d, 1.5 * Math.PI - a - d);
    const sag = radius - radius * Math.cos(a);
    const phi = Math.atan2(BUMP.width / 2, Math.max(0.5, height + sag));
    const tip = Math.min(BUMP.tip, height * 0.6);
    const extra = tip * (1 / Math.sin(phi) - 1);
    const foot = Math.min(BUMP.foot, height * 0.6);
    const f1 = at(-a, radius);
    const f2 = at(a, radius);
    const top = at(0, radius + height + extra);
    const end = at(a + d, radius);
    g.arcTo(f1[0], f1[1], top[0], top[1], foot);
    g.arcTo(top[0], top[1], f2[0], f2[1], tip);
    g.arcTo(f2[0], f2[1], end[0], end[1], foot);
    g.lineTo(end[0], end[1]);
    g.closePath();
}

/** a small triangle in front of minimum and maximum */
function triangle(g: Context, x: number, y: number, up: boolean, color: RGB): void {
    g.fillStyle = css(color);
    g.beginPath();
    g.moveTo(x - 3, y + (up ? 2.5 : -2.5));
    g.lineTo(x + 3, y + (up ? 2.5 : -2.5));
    g.lineTo(x, y + (up ? -3 : 3));
    g.closePath();
    g.fill();
}

// ---------------------------------------------------------------------------------------------------------------
// bars and line

/** labels at the rim that do not touch one that was set before, per chart */
const keptLabels = new WeakMap<ChartDeck, { serial: number; kept: Set<number> }>();

/**
 * The labels at the rim that are shown: they are set in the order of the message, one that touches an earlier one up
 * to 2 degrees is left out. Calculated once per chart, never while it turns.
 *
 * @param g for the widths
 * @param deck the chart
 * @param labels text and angle in the chart
 */
function keptOf(g: Context, deck: ChartDeck, labels: readonly { text: string; angle: number }[]): Set<number> {
    const known = keptLabels.get(deck);
    if (known?.serial === deck.serial) {
        return known.kept;
    }
    const kept = new Set<number>();
    const set: { angle: number; half: number }[] = [];
    labels.forEach((label, i) => {
        if (label.text === '') {
            return;
        }
        const half = ((widthOf(g, label.text, 11) / 2 / CHART.text) * 180) / Math.PI;
        if (set.some(q => Math.abs(norm180(label.angle - q.angle)) < half + q.half + 2)) {
            return;
        }
        set.push({ angle: label.angle, half });
        kept.add(i);
    });
    keptLabels.set(deck, { serial: deck.serial, kept });
    return kept;
}

/** the field in the middle of bars and line with headline, value, label, minimum and maximum */
function drawCenter(g: Context, deck: ChartDeck, pose: ChartPose, look: ChartLook, unit: string): void {
    const empty = deck.empty;
    fieldPath(g, CHART.field, empty ? 0 : BUMP.height);
    g.fillStyle = 'rgba(4,16,20,0.88)';
    g.fill();
    g.strokeStyle = css(look.accent);
    g.lineWidth = 1.5;
    g.lineJoin = 'round';
    g.stroke();
    if (empty) {
        // like the firmware: the headline at its usual place, the text gray in the middle
        line(g, look.title, 120, 91, 11, GRAY, { max: chordWidth(CHART.field, -34, -24) });
        line(g, look.noData, 120, 120, 14, GRAY, { max: 80 });
        return;
    }
    const center = deck.center(pose.selected, look.days);
    line(g, look.title, 120, 91, 11, GRAY, { max: chordWidth(CHART.field, -34, -24) });
    // value and unit together in 72 px: 24 px, when it is tight 20, 18, never below 16
    const room = chordWidth(CHART.field, -20, -3);
    const unitWidth = unit === '' ? 0 : widthOf(g, unit, 11) + 3;
    const size = [24, 20, 18].find(px => widthOf(g, center.value, px) + unitWidth <= room) ?? 16;
    const valueWidth = Math.min(widthOf(g, center.value, size), room - unitWidth);
    const left = 120 - (valueWidth + unitWidth) / 2;
    line(g, center.value, left, 109, size, WHITE, { align: 'l', max: valueWidth });
    line(g, unit, left + valueWidth + unitWidth, 109 + size * 0.357 - 4, 11, GRAY, { align: 'r' });
    line(g, center.label, 120, 128, 14, WHITE, { max: chordWidth(CHART.field, 2, 14) });
    const wMin = widthOf(g, center.min, 11);
    const wMax = widthOf(g, center.max, 11);
    const all = wMin + wMax + 2 * 8 + 5;
    if (all <= chordWidth(CHART.field, 20, 30) + 1) {
        const x0 = 120 - all / 2;
        triangle(g, x0 + 3, 145, false, GRAY);
        line(g, center.min, x0 + 8, 145, 11, GRAY, { align: 'l' });
        triangle(g, x0 + 8 + wMin + 5 + 3, 145, true, GRAY);
        line(g, center.max, x0 + 8 + wMin + 5 + 8, 145, 11, GRAY, { align: 'l' });
    }
}

/** labels at the rim, they turn with the chart */
function drawRimLabels(
    g: Context,
    deck: ChartDeck,
    labels: readonly { text: string; angle: number; selected: boolean }[],
    rotation: number,
    live: boolean,
): void {
    const kept = keptOf(g, deck, labels);
    labels.forEach((label, i) => {
        if (!kept.has(i)) {
            return;
        }
        const at = label.angle - rotation;
        arcLine(g, label.text, at, CHART.text, 11, label.selected ? WHITE : GRAY, {
            flip: flipped(deck.flips, `r${i}`, at, live),
        });
    });
}

function drawBars(
    g: Context,
    deck: ChartDeck,
    chart: KnobBarChart,
    pose: ChartPose,
    look: ChartLook,
    live: boolean,
): void {
    const layout = deck.barLayout;
    if (!layout) {
        return;
    }
    const color = look.accent;
    const inward = !chart.outward;
    const { ticks } = layout;
    const radius = (value: number): number => valueRadius(ticks, value, inward);
    const base = radius(clamp(0, ticks[0] ?? 0, ticks.at(-1) ?? 0));
    for (const tick of gridTicks(ticks)) {
        circle(g, radius(tick), tick === 0 ? GRID_BASE : GRID);
    }
    const half = layout.wedge / 2;
    chart.bars.forEach((bar, i) => {
        const middle = barAngle(layout, i) - pose.rotation;
        const selected = i === pose.selected;
        let end = radius(bar.value);
        if (Math.abs(end - base) < 2) {
            // at least 2 px long, in the direction the bar grows
            const grows = (bar.value < 0 ? -1 : 1) * (inward ? -1 : 1);
            end = clamp(base + 2 * grows, CHART.inner, CHART.outer);
            if (Math.abs(end - base) < 2) {
                end = base - 2 * grows;
            }
        }
        const lo = Math.min(base, end);
        const hi = Math.max(base, end);
        if (selected) {
            // a glow: the wedge a bit wider and longer at its end
            wedge(g, middle - half - 1.2, middle + half + 1.2, end < base ? lo - 2 : lo, end < base ? hi : hi + 2);
            g.fillStyle = css(lighter(color, 0.5), 0.28);
            g.fill();
        }
        wedge(g, middle - half, middle + half, lo, hi);
        const shade = g.createRadialGradient(120, 120, CHART.inner, 120, 120, CHART.outer);
        const stops: [number, number] = inward
            ? selected
                ? [0.8, 0.35]
                : [0.9, 0.55]
            : selected
              ? [0.35, 0.75]
              : [0.55, 0.86];
        const tone = (k: number): string => css(selected ? lighter(color, k) : darker(color, k));
        shade.addColorStop(0, tone(stops[0]));
        shade.addColorStop(1, tone(stops[1]));
        g.fillStyle = shade;
        g.fill();
        // a bright cap at the end of the bar
        g.strokeStyle = selected ? '#ffffff' : css(color);
        g.lineWidth = 1.5;
        g.lineCap = 'butt';
        g.beginPath();
        g.arc(120, 120, end + (end < base ? 0.75 : -0.75), rad(middle - half), rad(middle + half));
        g.stroke();
    });
    seam(g, layout.seam - pose.rotation);
    drawRimLabels(
        g,
        deck,
        chart.bars.map((bar, i) => ({ text: bar.rim, angle: barAngle(layout, i), selected: i === pose.selected })),
        pose.rotation,
        live,
    );
    drawCenter(g, deck, pose, look, chart.unit);
}

function drawLine(
    g: Context,
    deck: ChartDeck,
    chart: KnobLineChart,
    pose: ChartPose,
    look: ChartLook,
    live: boolean,
): void {
    const layout = deck.lineLayout;
    if (!layout) {
        return;
    }
    const color = look.accent;
    const { ticks } = layout;
    const radius = (value: number): number => valueRadius(ticks, value, false);
    gridTicks(ticks).forEach((tick, i) => circle(g, radius(tick), i === 0 ? GRID_BASE : GRID));
    const angleOf = (x: number): number => lineAngle(layout, x) - pose.rotation;
    const points = chart.points.map(p => ({ angle: angleOf(p.x), radius: radius(p.y) }));
    const spots = points.map(p => polar(p.angle, p.radius));
    const curve = deck.lineCurve;
    const trace = (): void => {
        const first = spots[0] ?? [120, 120];
        g.moveTo(first[0], first[1]);
        for (let i = 0; i < points.length - 1; i++) {
            const a = points[i];
            const b = points[i + 1];
            const spot = spots[i + 1];
            if (!a || !b || !spot) {
                continue;
            }
            if (layout.straight || !curve) {
                g.lineTo(spot[0], spot[1]);
                continue;
            }
            // the radius over the angle, one support point per degree
            const steps = Math.max(1, Math.ceil(Math.abs(b.angle - a.angle)));
            for (let k = 1; k <= steps; k++) {
                const [x, y] = polar(a.angle + ((b.angle - a.angle) * k) / steps, radius(curve.at(i, k / steps)));
                g.lineTo(x, y);
            }
        }
    };
    const from = points[0]?.angle ?? 0;
    const to = points.at(-1)?.angle ?? 0;
    // the area between curve and base circle; back on the base circle, never across the seam
    g.beginPath();
    trace();
    for (let w = to; w > from; w -= 2) {
        const [x, y] = polar(w, CHART.inner);
        g.lineTo(x, y);
    }
    const [bx, by] = polar(from, CHART.inner);
    g.lineTo(bx, by);
    g.closePath();
    const area = g.createRadialGradient(120, 120, CHART.inner, 120, 120, CHART.outer);
    area.addColorStop(0, css(color, 0.1));
    area.addColorStop(1, css(color, 0.42));
    g.fillStyle = area;
    g.fill();
    g.beginPath();
    trace();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 3.5;
    g.stroke();
    const ink = css(lighter(color, 0.15));
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.stroke();
    if (layout.straight) {
        g.fillStyle = ink;
        for (const [x, y] of spots) {
            g.beginPath();
            g.arc(x, y, 2.2, 0, 2 * Math.PI);
            g.fill();
        }
    }
    const marks = chart.marks.filter(mark => mark.value <= layout.x1);
    for (const mark of marks) {
        ray(g, angleOf(mark.value), CHART.outer + 0.5, CHART.outer + 2.5, css(GRAY), 1);
    }
    seam(g, layout.seam - pose.rotation);
    // the selected place: a white point on the curve
    const stop = layout.stops[pose.selected];
    if (stop) {
        let spot = polar(stop.angle - pose.rotation, radius(lineValue(chart, layout, stop.x, curve)));
        if (layout.straight) {
            const { index, t } = lineSegment(chart, stop.x);
            const a = spots[index];
            const b = spots[index + 1] ?? a;
            if (a && b) {
                spot = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            }
        }
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(spot[0], spot[1], 3, 0, 2 * Math.PI);
        g.fill();
        g.strokeStyle = css(darker(color, 0.5));
        g.lineWidth = 1;
        g.stroke();
    }
    drawRimLabels(
        g,
        deck,
        marks.map(mark => ({ text: mark.rim, angle: lineAngle(layout, mark.value), selected: mark.value === stop?.x })),
        pose.rotation,
        live,
    );
    drawCenter(g, deck, pose, look, chart.unit);
}

// ---------------------------------------------------------------------------------------------------------------
// pie

/** light on the slices: they are curved like a tube, lit from the top left */
const LIGHT = { height: 11, ambient: 0.34, diffuse: 1, gloss: 0.62, power: 26, part: 0.5 };

function unit3(v: readonly [number, number, number]): [number, number, number] {
    const n = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / n, v[1] / n, v[2] / n];
}

const L1 = unit3([-0.42, -0.62, 0.66]);
const L2 = unit3([0.6, 0.62, 0.5]);
const H1 = unit3([L1[0], L1[1], L1[2] + 1]);
const H2 = unit3([L2[0], L2[1], L2[2] + 1]);
const FLAT = LIGHT.ambient + LIGHT.diffuse * L1[2] + 0.16 * L2[2];
const GLOSS_FLAT = LIGHT.gloss * H1[2] ** LIGHT.power;

/** the pixels of the ring of the slices for a layer of `size` px: angle, radius in px of the display, direction */
interface PieTable {
    size: number;
    index: Int32Array;
    angle: Float32Array;
    radius: Float32Array;
    sin: Float32Array;
    cos: Float32Array;
    layer: HTMLCanvasElement;
    image: ImageData;
}

let pieTable: PieTable | undefined;

function pieTableOf(size: number): PieTable | undefined {
    if (pieTable?.size === size) {
        return pieTable;
    }
    const layer = document.createElement('canvas');
    layer.width = size;
    layer.height = size;
    const scale = 240 / size;
    const index: number[] = [];
    const angle: number[] = [];
    const radius: number[] = [];
    const sin: number[] = [];
    const cos: number[] = [];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = (x + 0.5) * scale - 120;
            const dy = (y + 0.5) * scale - 120;
            const r = Math.hypot(dx, dy) || 1;
            if (r > PIE.outer + 1 || r < PIE.inner - 1) {
                continue;
            }
            index.push(y * size + x);
            angle.push(mod((Math.atan2(dx, -dy) * 180) / Math.PI, 360));
            radius.push(r);
            sin.push(dx / r);
            cos.push(-dy / r);
        }
    }
    pieTable = {
        size,
        index: Int32Array.from(index),
        angle: Float32Array.from(angle),
        radius: Float32Array.from(radius),
        sin: Float32Array.from(sin),
        cos: Float32Array.from(cos),
        layer,
        image: new ImageData(size, size),
    };
    return pieTable;
}

/** a slice in its colors: full, dimmed while another one is selected, and whether black text is readable on it */
interface SliceTone {
    full: RGB;
    dimmed: RGB;
    bright: boolean;
}

/**
 * The color of a slice: it avoids the luminance 0.125 to 0.285, where neither black nor white text is readable with
 * gloss and shadow, and is never darker than 0.055. Dimmed it is grayer with the same lightness.
 *
 * @param color the color of the message
 */
export function sliceTone(color: RGB): SliceTone {
    let c = color;
    let lum = luminance(c);
    if (lum > 0.125 && lum < 0.285) {
        c = withLuminance(c, lum < 0.179 ? 0.125 : 0.285);
    } else if (lum < 0.055) {
        c = withLuminance(c, 0.055);
    }
    lum = luminance(c);
    const gray = 255 * (lum <= 0.003_130_8 ? 12.92 * lum : 1.055 * lum ** (1 / 2.4) - 0.055);
    return { full: c, dimmed: mixColor(c, { r: gray, g: gray, b: gray }, 0.42), bright: lum > 0.179 };
}

/** what stands in a slice: 0 = nothing, 1 = the percentage, 2 = the first word and the percentage, 3 = name and percentage */
interface SliceLabel {
    level: 0 | 1 | 2 | 3;
    name: string;
    percent: string;
    /** radius of a single line */
    single: number;
}

const ARC = { inner: 73, outer: 89, single: 80 } as const;
const pieLabels = new WeakMap<ChartDeck, { serial: number; labels: SliceLabel[] }>();

/**
 * The label of every slice: the first level that fits its arc. Calculated once per chart, never while it turns.
 *
 * @param g for the widths
 * @param deck the chart
 * @param chart the pie
 */
function labelsOf(g: Context, deck: ChartDeck, chart: KnobPieChart): SliceLabel[] {
    const known = pieLabels.get(deck);
    if (known?.serial === deck.serial) {
        return known.labels;
    }
    const values = chart.slices.map(slice => slice.value);
    const angles = pieAngles(values);
    const percents = chart.mode >= 2;
    const room = (width: number, radius: number): number => ((width * Math.PI) / 180) * radius - PIE.gap - 6;
    const labels = chart.slices.map((slice, i): SliceLabel => {
        const none: SliceLabel = { level: 0, name: '', percent: '', single: ARC.single };
        const [from, to] = angles[i] ?? [0, 0];
        const width = to - from;
        if (width < 0.05) {
            return none;
        }
        const fits = (text: string, radius: number): boolean => widthOf(g, text, 12, 12) <= room(width, radius);
        const word = slice.name.split(' ')[0] ?? '';
        if (!percents) {
            // legend modes without percentages: only the name
            for (const name of word !== slice.name && word.length > 2 ? [slice.name, word] : [slice.name]) {
                if (name !== '' && fits(name, ARC.single)) {
                    return { ...none, level: 3, name };
                }
            }
            return none;
        }
        const percent = piePercent(values, i);
        const both = (name: string): boolean => fits(name, ARC.outer) && fits(percent, ARC.inner);
        if (slice.name !== '' && both(slice.name)) {
            return { ...none, level: 3, name: slice.name, percent };
        }
        if (word !== slice.name && word.length > 2 && both(word)) {
            return { ...none, level: 2, name: word, percent };
        }
        for (const single of [ARC.single, ARC.outer + 3]) {
            if (fits(percent, single)) {
                return { ...none, level: 1, percent, single };
            }
        }
        return none;
    });
    pieLabels.set(deck, { serial: deck.serial, labels });
    return labels;
}

/** how much a slice is the selected one: 1 at the top, 0 from one place away */
function pullOf(index: number, pos: number, count: number): number {
    let d = mod(-index, count) - pos;
    d -= count * Math.round(d / count);
    return smooth(1 - Math.abs(d));
}

/** the slices: one pass over the pixels of their ring */
function drawSlices(
    g: Context,
    tones: readonly RGB[],
    angles: readonly [number, number][],
    rotation: number,
    open: number,
): void {
    const table = pieTableOf(Math.min(480, Math.max(240, g.canvas.width)));
    const pen = table?.layer.getContext('2d');
    if (!table || !pen) {
        return;
    }
    const data = table.image.data;
    data.fill(0);
    const grow = smooth(open);
    const visible = angles.filter(a => a[1] - a[0] > 0.05).length;
    const width = PIE.outer - PIE.inner;
    const edge = table.size / 240;
    for (let i = 0; i < table.index.length; i++) {
        const r = table.radius[i] ?? 0;
        const w = mod((table.angle[i] ?? 0) - rotation, 360);
        let j = -1;
        for (let q = 0; q < angles.length; q++) {
            const a = angles[q];
            if (a && w >= a[0] * grow && w < a[1] * grow) {
                j = q;
                break;
            }
        }
        const a = angles[j];
        const tone = tones[j];
        if (!a || !tone) {
            continue;
        }
        let cover = Math.min(PIE.outer - r, r - PIE.inner) * edge + 0.5;
        if (visible > 1 || grow < 1) {
            const m = Math.min(w - a[0] * grow, a[1] * grow - w);
            cover = Math.min(cover, ((m < 90 ? r * Math.sin((m * Math.PI) / 180) : r) - PIE.gap / 2) * edge + 0.5);
        }
        if (cover <= 0) {
            continue;
        }
        // curved like a tube: height h * sin(pi * t) ^ 0.9 across the slice
        const t = clamp((r - PIE.inner) / width, 0.02, 0.98);
        const slope = (-LIGHT.height * 0.9 * Math.sin(Math.PI * t) ** -0.1 * Math.cos(Math.PI * t) * Math.PI) / width;
        const nl = 1 / Math.hypot(slope, 1);
        const nx = slope * (table.sin[i] ?? 0) * nl;
        const ny = -slope * (table.cos[i] ?? 0) * nl;
        const p1 = Math.max(0, nx * L1[0] + ny * L1[1] + nl * L1[2]);
        const p2 = Math.max(0, nx * L2[0] + ny * L2[1] + nl * L2[2]);
        const q1 = Math.max(0, nx * H1[0] + ny * H1[1] + nl * H1[2]);
        const q2 = Math.max(0, nx * H2[0] + ny * H2[1] + nl * H2[2]);
        const f = 1 + LIGHT.part * ((LIGHT.ambient + LIGHT.diffuse * p1 + 0.16 * p2) / FLAT - 1);
        const gloss = LIGHT.gloss * q1 ** LIGHT.power + LIGHT.gloss * 0.28 * q2 ** (LIGHT.power * 1.4) - GLOSS_FLAT;
        const s = 255 * LIGHT.part * 0.42 * Math.max(0, gloss);
        const at = 4 * (table.index[i] ?? 0);
        data[at] = tone.r * f + s;
        data[at + 1] = tone.g * f + s;
        data[at + 2] = tone.b * f + s;
        data[at + 3] = 255 * Math.min(1, cover);
    }
    pen.putImageData(table.image, 0, 0);
    g.drawImage(table.layer, 0, 0, 240, 240);
}

/** a name in at most two lines: 14 px, then 12 px; what does not fit then is cut */
function wrapName(g: Context, name: string, max: number): { px: 12 | 14; lines: string[] } {
    for (const px of [14, 12] as const) {
        if (widthOf(g, name, px) <= max) {
            return { px, lines: [name] };
        }
        const words = name.split(' ');
        let first = '';
        while (words.length && widthOf(g, `${first} ${words[0] ?? ''}`.trim(), px) <= max) {
            first = `${first} ${words.shift() ?? ''}`.trim();
        }
        if (first !== '' && words.length && (widthOf(g, words.join(' '), px) <= max || px === 12)) {
            return { px, lines: [first, words.join(' ')] };
        }
    }
    return { px: 12, lines: [name] };
}

/** usable width of a line in the field of the pie */
function pieChord(y: number, half: number): number {
    const r = PIE.field - 3;
    return 2 * Math.floor(Math.sqrt(Math.max(0, r * r - (Math.abs(y - 119.5) + half) ** 2)));
}

function drawPie(
    g: Context,
    deck: ChartDeck,
    chart: KnobPieChart,
    pose: ChartPose,
    look: ChartLook,
): RimMark | undefined {
    const groove = mixColor(look.field, { r: 0, g: 0, b: 0 }, 0.62);
    g.fillStyle = css(groove);
    g.fillRect(0, 0, 240, 240);
    const empty = deck.empty;
    const count = chart.slices.length;
    const angles = empty ? [] : pieAngles(pose.values);
    const tones = chart.slices.map(slice => sliceTone(color565ToRgb(slice.color)));
    const selected = pose.selected;
    const pos = deck.ring.pos;
    if (!empty) {
        const shown = tones.map((tone, i) =>
            mixColor(tone.dimmed, tone.full, clamp(1 - pose.choice + pullOf(i, pos, count) * pose.choice, 0, 1)),
        );
        drawSlices(g, shown, angles, pose.rotation, pose.open);
        const labels = labelsOf(g, deck, chart);
        const final = pieAngles(chart.slices.map(slice => slice.value));
        const base = smooth((pose.open - 0.88) / 0.12) * labelAlpha(pose.speed);
        chart.slices.forEach((_, i) => {
            const label = labels[i];
            const [from, to] = angles[i] ?? [0, 0];
            const [endFrom, endTo] = final[i] ?? [0, 0];
            if (!label || label.level === 0) {
                return;
            }
            const middle = norm180((from + to) / 2 + pose.rotation);
            // a slice that still grows shows its text from 70 % of its size on
            const alpha = base * smooth(((to - from) / Math.max(1, endTo - endFrom) - 0.7) / 0.25);
            const flip = flipped(deck.flips, `s${i}`, middle, true);
            const ink = tones[i]?.bright ? COLORS.black : WHITE;
            const options = { flip, alpha, weight: 12 as const, shadow: false };
            if (label.name !== '' && label.percent !== '') {
                arcLine(g, label.name, middle, ARC.outer + 4.3, 12, ink, options);
                arcLine(g, label.percent, middle, ARC.inner + 4.3, 12, ink, options);
            } else {
                arcLine(g, label.name || label.percent, middle, label.single + 4.3, 12, ink, options);
            }
        });
    }
    // the field in the middle: its line and the tip take the color of the selected slice
    const fieldLum = luminance(look.field);
    const tone = tones[selected]?.full;
    const k = tone ? pose.choice : 0;
    const rim = tone ? mixColor(look.accent, ensureContrast(tone, fieldLum, 3), k) : look.accent;
    fieldPath(g, PIE.field, empty ? 0 : BUMP.height * pose.choice);
    g.lineJoin = 'round';
    g.strokeStyle = css(groove);
    g.lineWidth = 5;
    g.stroke();
    const ground = g.createRadialGradient(100, 92, 4, 120, 120, 70);
    ground.addColorStop(0, css(lighter(look.field, 0.06)));
    ground.addColorStop(1, css(darker(look.field, 0.78)));
    g.fillStyle = ground;
    g.fill();
    g.strokeStyle = css(rim);
    g.lineWidth = 1.5;
    g.stroke();

    const overview = empty ? 1 : 1 - pose.choice;
    const title = wrapName(g, look.title, pieChord(98, 5));
    title.lines.forEach((text, n) =>
        line(g, text, 120, 97 + 14 * n - (title.lines.length > 1 ? 9 : 0), 12, GRAY, {
            alpha: overview,
            max: pieChord(97, 5),
            weight: 12,
        }),
    );
    if (empty) {
        line(g, look.noData, 120, 124, 14, GRAY, { max: pieChord(124, 6) });
        return undefined;
    }
    const blank = chart.sum.indexOf(' ');
    const number = blank < 0 ? chart.sum : chart.sum.slice(0, blank);
    line(g, number, 120, 123, 24, WHITE, { alpha: overview, max: pieChord(123, 9) });
    line(g, blank < 0 ? '' : chart.sum.slice(blank + 1), 120, 145, 12, GRAY, {
        alpha: overview,
        max: pieChord(145, 5),
        weight: 12,
    });
    const slice = chart.slices[selected];
    if (!slice || !tone) {
        return undefined;
    }
    const alpha = pose.choice;
    const percents = chart.mode >= 2;
    const withText = chart.mode === 1 || chart.mode === 3;
    // what is big: the percentage, in the mode without percentages the value text
    const big = percents
        ? piePercent(
              chart.slices.map(s => s.value),
              selected,
          )
        : chart.mode === 1
          ? slice.text
          : '';
    const small = percents && withText ? slice.text : '';
    const name = wrapName(g, slice.name, pieChord(121, slice.name.includes(' ') ? 13 : 6));
    const two = name.lines.length > 1;
    const up = big === '' ? 12 : 0;
    const bigY = (two ? 91 : 97) + up;
    const bigSize = [24, 20, 18].find(px => widthOf(g, big, px) <= pieChord(bigY, 9)) ?? 16;
    line(g, big, 120, bigY, bigSize, ensureContrast(tone, fieldLum, 4.5), { alpha, max: pieChord(bigY, 9) });
    name.lines.forEach((text, n) => {
        const y = (two ? 113 : 122) + 16 * n - up;
        line(g, text, 120, y, name.px, WHITE, { alpha, max: pieChord(y, 5) });
    });
    const smallY = two ? 149 : 144;
    line(g, small, 120, smallY, 12, GRAY, { alpha, max: pieChord(smallY, 5), weight: 12 });
    // the light in the rim is wider at the top and takes the color of the slice
    return {
        angle: 0,
        width: 26,
        soft: 16,
        color: ensureContrast(tone, luminance(COLORS.metal), 2.5),
        alpha: pose.choice,
    };
}

// ---------------------------------------------------------------------------------------------------------------

/**
 * A chart page inside of the visible circle: ground, chart and the field in the middle. The rim is drawn by the page.
 *
 * @param g where to draw, clipped to the circle by the caller
 * @param deck the chart
 * @param look colors and texts
 * @param live as it moves; false = the chart at rest, behind the page selection
 * @param left not live: the chart as it was left for the page selection, as long as that is kept
 * @returns the mark in the rim above a selected slice
 */
export function drawChart(
    g: Context,
    deck: ChartDeck,
    look: ChartLook,
    live: boolean,
    left = false,
): RimMark | undefined {
    const { chart } = deck;
    const pose = deck.pose(live, left);
    let mark: RimMark | undefined;
    g.save();
    if (chart?.kind === 'pie') {
        mark = drawPie(g, deck, chart, pose, look);
    } else {
        // the field with a soft light from the top left
        g.fillStyle = css(look.field);
        g.fillRect(0, 0, 240, 240);
        const light = g.createRadialGradient(82, 68, 0, 82, 68, 150);
        light.addColorStop(0, css(lighter(look.field, 0.1)));
        light.addColorStop(1, css(look.field, 0));
        g.fillStyle = light;
        g.fillRect(0, 0, 240, 240);
        if (!chart || deck.empty) {
            for (let i = 0; i < 4; i++) {
                circle(g, CHART.inner + ((CHART.outer - CHART.inner) * i) / 3, i === 0 ? GRID_BASE : GRID);
            }
            drawCenter(g, deck, pose, look, '');
        } else if (chart.kind === 'bar') {
            drawBars(g, deck, chart, pose, look, live);
        } else {
            drawLine(g, deck, chart, pose, look, live);
        }
    }
    if (look.seen < 1) {
        // the change of the scene: the content comes and goes as a whole
        g.fillStyle = css(look.field, 1 - look.seen);
        g.fillRect(0, 0, 240, 240);
    }
    g.restore();
    return live ? mark : undefined;
}
