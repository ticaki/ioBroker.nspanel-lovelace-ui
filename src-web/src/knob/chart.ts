/**
 * Chart pages of the knob (`cardChart`, `cardLChart`, `cardPChart`): where everything lies on the circle, what is
 * selected and how the chart turns. Pure calculation and state, drawn by `chartDrawing.ts`.
 *
 * All three charts turn with the wheel, selected is what stands at the top: the small bump at the rim of the field in
 * the middle points to it, the middle shows its value and label.
 * - Bars and slices are selected like the entries of a menu: three steps of the encoder per bar or slice, the chart
 *   runs along and catches the next one after a rest.
 * - A line follows the wheel by the same angle (6 degrees per step) and catches softly on its grid.
 * Angles are degrees, 0 = top, clockwise. Time runs clockwise, so turning right leads to older values.
 */
import {
    isKnobChartEmpty,
    KNOB_CHART_HOME_SECONDS,
    KNOB_CHART_STEP_DEGREES,
    KNOB_CHART_STRAIGHT_POINTS,
    KNOB_DAY_MINUTES,
    type KnobBarChart,
    type KnobChart,
    type KnobLineChart,
    type KnobPieChart,
    knobChartNumber,
    knobChartTime,
} from '../../../src/lib/types/knob';
import { clamp, ringParam, type RingState, ringState, ringStep, ringTick, smooth } from './motion';
import { ringBack, sameTurn } from './slip';

/** bars and line: radius of the field in the middle, of the drawing area and of the labels at the rim */
export const CHART = {
    field: 43,
    inner: 52,
    outer: 95,
    text: 105.5,
    /** a bar is a wedge of this part of its place, at most `maxWedge` degrees */
    share: 0.76,
    maxWedge: 20,
    /** free place of an open line with more than 24 points */
    gap: 30,
} as const;

/** pie: radius of the field in the middle and of the slices, px between two slices, smallest angle of a slice */
export const PIE = { field: 55, inner: 57, outer: 111, gap: 2, minAngle: 5 } as const;

/** the bump of the field in the middle: width of its foot on the circle, height, rounding of tip and foot */
export const BUMP = { width: 14, height: 7, tip: 2, foot: 2 } as const;

/** seconds: new values of bars and line fade in, a pie opens, its slices glide, the bump grows */
export const CHART_TIMES = { fade: 0.35, open: 0.55, glide: 0.5, bump: 0.15, home: 0.12 } as const;

export function mod(a: number, n: number): number {
    return ((a % n) + n) % n;
}

/** an angle as -180 to 180 */
export function norm180(angle: number): number {
    return mod(angle + 180, 360) - 180;
}

// ---------------------------------------------------------------------------------------------------------------
// scale

/**
 * Ticks the knob computes itself: from the tick below the smallest value (0 without negative values) to the one above
 * the largest, in steps of 1, 2 or 5 times a power of ten that give at most four steps.
 *
 * @param values values in tenths
 */
export function ownTicks(values: readonly number[]): number[] {
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    let step = 1;
    let decade = 1;
    const steps = (): number => Math.ceil(max / step) - Math.floor(min / step);
    for (let m = 0; steps() > 4;) {
        m = (m + 1) % 3;
        if (m === 0) {
            decade *= 10;
        }
        step = m === 1 ? decade * 2 : m === 2 ? decade * 5 : decade;
    }
    const lo = Math.floor(min / step) * step;
    const hi = Math.max(Math.ceil(max / step) * step, lo + step);
    const ticks: number[] = [];
    for (let tick = lo; tick <= hi; tick += step) {
        ticks.push(tick);
    }
    return ticks;
}

/**
 * The ticks of a line: the ones of the message; when they are unusable (less than two, not ascending) or a value lies
 * outside, the knob computes them from the tick below the minimum to the one above the maximum.
 *
 * @param chart the line
 */
export function lineTicks(chart: KnobLineChart): number[] {
    const { ticks } = chart;
    const values = chart.points.map(p => p.y);
    const ascending = ticks.every((tick, i) => i === 0 || tick > (ticks[i - 1] ?? tick));
    const lo = ticks[0] ?? 0;
    const hi = ticks.at(-1) ?? 0;
    if (ticks.length >= 2 && ascending && values.every(v => v >= lo && v <= hi)) {
        return ticks;
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (!Number.isFinite(min)) {
        return [0, 10];
    }
    // like the bars, from the tick below the minimum to the one above the maximum
    const own = ownTicks([0, max - min]);
    const step = (own[1] ?? 1) - (own[0] ?? 0);
    const from = Math.floor(min / step) * step;
    const to = Math.max(Math.ceil(max / step) * step, from + step);
    const result: number[] = [];
    for (let tick = from; tick <= to; tick += step) {
        result.push(tick);
    }
    return result;
}

/**
 * The ticks that get a circle: closer than 8 px every second one is left out, counted from the bottom, the top one
 * stays.
 *
 * @param ticks all ticks
 */
export function gridTicks(ticks: readonly number[]): number[] {
    const steps = ticks.length - 1;
    if (steps < 1 || (CHART.outer - CHART.inner) / steps >= 8) {
        return [...ticks];
    }
    return ticks.filter((_, i) => i % 2 === 0 || i === steps);
}

// ---------------------------------------------------------------------------------------------------------------
// bars

export interface BarLayout {
    /** number of bars */
    count: number;
    /** places on the circle: one more than bars in an open row */
    places: number;
    /** degrees per place */
    slot: number;
    /** degrees of a wedge */
    wedge: number;
    /** angle of the seam: between the last and the first bar, in an open row in the middle of the free place */
    seam: number;
    ticks: number[];
}

export function barLayout(chart: KnobBarChart): BarLayout {
    const count = chart.bars.length;
    const places = chart.ring ? count : count + 1;
    const slot = 360 / Math.max(1, places);
    return {
        count,
        places,
        slot,
        wedge: Math.min(slot * CHART.share, CHART.maxWedge),
        seam: chart.ring ? 0 : (count + 0.5) * slot,
        ticks: ownTicks(chart.bars.map(bar => bar.value)),
    };
}

/** the angle of the middle of a bar, also for a place between two bars */
export function barAngle(layout: BarLayout, index: number): number {
    return (index + 0.5) * layout.slot;
}

/**
 * Radius of a value: bars inwards run from the outer circle to the middle, bars outwards and a line the other way.
 *
 * @param ticks the scale
 * @param value the value
 * @param inward from the rim to the middle
 */
export function valueRadius(ticks: readonly number[], value: number, inward: boolean): number {
    const lo = ticks[0] ?? 0;
    const hi = ticks.at(-1) ?? 1;
    const part = hi > lo ? clamp((value - lo) / (hi - lo), 0, 1) : 0;
    const way = part * (CHART.outer - CHART.inner);
    return inward ? CHART.outer - way : CHART.inner + way;
}

// ---------------------------------------------------------------------------------------------------------------
// line

export interface LineStop {
    x: number;
    angle: number;
}

export interface LineLayout {
    x0: number;
    x1: number;
    /** degrees the curve takes */
    span: number;
    /** degrees of the free place of an open row, 0 in a ring */
    gap: number;
    seam: number;
    ticks: number[];
    /** straight connections with the points drawn; otherwise a smooth curve */
    straight: boolean;
    /** the places the line catches on, ascending */
    stops: LineStop[];
    /** the window is longer than a day: the label of a place carries the day */
    days: boolean;
}

/** steps of the grid of a line with a time, in minutes */
const GRID_STEPS = [5, 10, 15, 30, 60, 120, 180, 360, 720, 1440];

export function lineLayout(chart: KnobLineChart): LineLayout {
    const { points, marks, time } = chart;
    const first = points[0]?.x ?? 0;
    const x0 = Math.min(first, marks[0]?.value ?? first);
    const x1 = Math.max(points.at(-1)?.x ?? 0, x0 + 1);
    const gap = chart.ring ? 0 : points.length <= KNOB_CHART_STRAIGHT_POINTS ? 360 / (points.length + 1) : CHART.gap;
    const span = 360 - gap;
    const angle = (x: number): number => ((x - x0) / (x1 - x0)) * span;
    const end = { x: x1, angle: span };
    // no place closer than 3 degrees to the new end, in a ring from both sides: the old end lies on the same angle
    const near = (at: number): boolean => Math.abs(chart.ring ? norm180(at - span) : at - span) < 3;
    const stops: LineStop[] = [];
    const add = (x: number): void => {
        if (!near(angle(x))) {
            stops.push({ x, angle: angle(x) });
        }
    };
    if (time !== undefined) {
        // the smallest step that is at least 6 degrees wide, on round times
        const step = GRID_STEPS.find(s => (s / (x1 - x0)) * span >= KNOB_CHART_STEP_DEGREES) ?? KNOB_DAY_MINUTES;
        for (let x = first + mod(-(time + first), step); x <= x1; x += step) {
            add(x);
        }
    } else if (points.length <= 60) {
        // every point
        points.slice(0, -1).forEach(p => add(p.x));
    } else {
        // 60 places spread evenly, the old and the new end among them
        for (let i = 0; i < 59; i++) {
            add(first + Math.round(((x1 - first) * i) / 59));
        }
    }
    // the new end
    stops.push(end);
    return {
        x0,
        x1,
        span,
        gap,
        seam: chart.ring ? 0 : span + gap / 2,
        ticks: lineTicks(chart),
        straight: points.length <= KNOB_CHART_STRAIGHT_POINTS,
        stops,
        days: time !== undefined && x1 - first > KNOB_DAY_MINUTES,
    };
}

export function lineAngle(layout: LineLayout, x: number): number {
    return ((x - layout.x0) / (layout.x1 - layout.x0)) * layout.span;
}

export interface Pchip {
    /** value in segment `i` at `t` from 0 to 1 */
    at(i: number, t: number): number;
}

/**
 * Monotone cubic interpolation (PCHIP after Fritsch and Carlson): runs through every point, is flat at peaks and
 * valleys and stays between the values of two neighbours. At the ends a one-sided slope (three points, limited).
 *
 * @param xs ascending
 * @param ys values
 */
export function pchip(xs: readonly number[], ys: readonly number[]): Pchip {
    const n = xs.length;
    const h: number[] = [];
    const d: number[] = [];
    const m: number[] = [];
    const y = (i: number): number => ys[i] ?? 0;
    for (let i = 0; i < n - 1; i++) {
        const width = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
        h.push(width);
        d.push((y(i + 1) - y(i)) / (width || 1));
    }
    const at = (list: readonly number[], i: number): number => list[i] ?? 0;
    if (n < 3) {
        for (let i = 0; i < n; i++) {
            m.push(n < 2 ? 0 : at(d, 0));
        }
    } else {
        const end = (h0: number, h1: number, d0: number, d1: number): number => {
            let slope = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
            if (slope * d0 <= 0) {
                slope = 0;
            } else if (d0 * d1 <= 0 && Math.abs(slope) > 3 * Math.abs(d0)) {
                slope = 3 * d0;
            }
            return slope;
        };
        m[0] = end(at(h, 0), at(h, 1), at(d, 0), at(d, 1));
        for (let i = 1; i < n - 1; i++) {
            if (at(d, i - 1) * at(d, i) <= 0) {
                m[i] = 0;
            } else {
                const w1 = 2 * at(h, i) + at(h, i - 1);
                const w2 = at(h, i) + 2 * at(h, i - 1);
                m[i] = (w1 + w2) / (w1 / at(d, i - 1) + w2 / at(d, i));
            }
        }
        m[n - 1] = end(at(h, n - 2), at(h, n - 3), at(d, n - 2), at(d, n - 3));
    }
    return {
        at(i, t): number {
            const t2 = t * t;
            const t3 = t2 * t;
            return (
                (2 * t3 - 3 * t2 + 1) * y(i) +
                (t3 - 2 * t2 + t) * at(h, i) * at(m, i) +
                (3 * t2 - 2 * t3) * y(i + 1) +
                (t3 - t2) * at(h, i) * at(m, i + 1)
            );
        },
    };
}

/** where an x lies between the points of a line */
export function lineSegment(chart: KnobLineChart, x: number): { index: number; t: number } {
    const { points } = chart;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (a && b && x <= b.x) {
            return { index: i - 1, t: clamp((x - a.x) / (b.x - a.x || 1), 0, 1) };
        }
    }
    return { index: Math.max(0, points.length - 2), t: 1 };
}

/**
 * The value of the drawn line at an x in tenths: linear between the points of a straight line, on the curve of a
 * smooth one.
 *
 * @param chart the line
 * @param layout its layout
 * @param x where
 * @param curve the interpolation of a smooth line
 */
export function lineValue(chart: KnobLineChart, layout: LineLayout, x: number, curve?: Pchip): number {
    const { index, t } = lineSegment(chart, x);
    const a = chart.points[index]?.y ?? 0;
    const b = chart.points[index + 1]?.y ?? a;
    return layout.straight || !curve ? a + (b - a) * t : curve.at(index, t);
}

/** the interpolation of a smooth line over x */
export function lineCurve(chart: KnobLineChart): Pchip {
    return pchip(
        chart.points.map(p => p.x),
        chart.points.map(p => p.y),
    );
}

// ---------------------------------------------------------------------------------------------------------------
// pie

/**
 * The angles of the slices, clockwise from the seam: their part of the sum; a slice with an area below 5 degrees is
 * widened to 5 degrees, the ones from 5 degrees on give way in proportion. A slice of 0 has no area.
 *
 * @param values sizes of the slices
 * @returns `[from, to]` per slice, empty when the sum is 0
 */
export function pieAngles(values: readonly number[]): [number, number][] {
    const sum = values.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
        return [];
    }
    const raw = values.map(v => (360 * v) / sum);
    let small = 0;
    let rest = 0;
    for (const w of raw) {
        if (w > 0.01 && w < PIE.minAngle) {
            small += PIE.minAngle - w;
        } else if (w >= PIE.minAngle) {
            rest += w;
        }
    }
    let at = 0;
    return raw.map(w => {
        const size = w > 0.01 && w < PIE.minAngle ? PIE.minAngle : w >= PIE.minAngle ? w - (small * w) / rest : 0;
        const from = at;
        at += size;
        return [from, at];
    });
}

/** the real percentage of a slice: rounded, `<1 %` and `>99 %` at the ends */
export function piePercent(values: readonly number[], index: number): string {
    const sum = values.reduce((a, b) => a + b, 0);
    const p = sum > 0 ? (100 * (values[index] ?? 0)) / sum : 0;
    return p > 0 && p < 1 ? '<1 %' : p > 99 && p < 100 ? '>99 %' : `${Math.round(p)} %`;
}

/** the slice whose middle stands at the top at a whole position: turning right brings the left one up */
export function pieSliceAt(pos: number, count: number): number {
    return mod(-Math.floor(pos + 0.5), Math.max(1, count));
}

/**
 * Degrees the pie is turned at a position: a whole position = the middle of a slice at the top, a half one = the seam
 * between two slices.
 *
 * @param angles angles of the slices
 * @param pos position
 */
export function pieRotation(angles: readonly [number, number][], pos: number): number {
    const n = angles.length;
    if (n === 0) {
        return 0;
    }
    const of = (i: number): [number, number] => angles[i] ?? [0, 0];
    const k = Math.floor(pos);
    const f = pos - k;
    const i = mod(-k, n);
    const turns = Math.floor((k + n - 1) / n) * 360;
    const middle = -(of(i)[0] + of(i)[1]) / 2 + turns;
    const seam = -of(i)[0] + turns;
    const next = of(mod(-(k + 1), n));
    const half = (next[1] - next[0]) / 2;
    return f < 0.5 ? middle + (seam - middle) * 2 * f : seam + half * (2 * f - 1);
}

/** position of the overview: the seam at the top */
export const PIE_REST = 0.5;

// ---------------------------------------------------------------------------------------------------------------
// state

/** what is drawn: the chart at rest or as it moves */
export interface ChartPose {
    /** bars, line: the angle of the chart that stands at the top; pie: degrees the pie is turned */
    rotation: number;
    /** selected bar, place of the line or slice; -1 = none (overview of a pie, empty chart) */
    selected: number;
    /** pie: 0 = overview, 1 = a slice is selected */
    choice: number;
    /** pie: 0 = the slices start to grow, 1 = open */
    open: number;
    /** pie: the sizes of the slices as they glide */
    values: readonly number[];
    /** pie: places per second, the labels vanish while it turns fast */
    speed: number;
}

/** what the middle of bars and line shows */
export interface ChartCenter {
    value: string;
    label: string;
    min: string;
    max: string;
}

/** motion of a line: degrees instead of places */
interface AngleState {
    target: number;
    pos: number;
    period: number;
    since: number;
    settling: boolean;
    tauHome: number;
    /** where the wheel stands: the steps count from here, not from the place the line caught */
    wheel: number;
    /** the line stands on the place of its grid that is nearest to the wheel */
    caught: boolean;
}

function angleState(at: number): AngleState {
    return { target: at, pos: at, period: 0.25, since: 10, settling: true, tauHome: 0, wheel: at, caught: true };
}

/**
 * The chart of a page and where it stands.
 */
export class ChartDeck {
    /** the chart that is shown */
    chart: KnobChart | undefined;
    /** counts the charts that were shown, layouts are kept per number */
    serial = 0;
    /** counts the messages that were held back */
    heldCount = 0;
    /** the chart as it was left for the page selection: the bright page shows it while the dimmed one comes */
    private left: ChartPose | undefined;
    /** bars, pie: position in places */
    ring: RingState = ringState();
    /** line: angle at the top */
    private line: AngleState = angleState(0);
    /** pie: a slice is selected */
    selecting = false;
    private choice = 0;
    private open = 1;
    private glide = 1;
    private from: number[] = [];
    private shown: number[] = [];
    /** seconds since the last input */
    private idle = 0;
    private fadeDue = false;
    /** labels at the rim that are turned round at the bottom, by their key */
    readonly flips = new Map<string, boolean>();
    private bars: BarLayout | undefined;
    private lines: LineLayout | undefined;
    private curve: Pchip | undefined;

    get empty(): boolean {
        return !this.chart || isKnobChartEmpty(this.chart);
    }

    /** layout of the bars that are shown */
    get barLayout(): BarLayout | undefined {
        return this.bars;
    }

    get lineLayout(): LineLayout | undefined {
        return this.lines;
    }

    get lineCurve(): Pchip | undefined {
        return this.curve;
    }

    /** everything the picture depends on */
    get signature(): string {
        const r = (v: number): number => Math.round(v * 1000);
        return [
            this.serial,
            r(this.ring.pos),
            r(this.line.pos),
            r(this.choice),
            r(this.open),
            r(this.glide),
            r(this.ring.speed),
            this.selecting,
        ].join(',');
    }

    /** a new page: the chart at rest, a pie opens */
    show(chart: KnobChart | undefined): void {
        this.take(chart);
        this.left = undefined;
        this.idle = 0;
        this.selecting = false;
        this.choice = 0;
        this.glide = 1;
        this.open = chart?.kind === 'pie' ? 0 : 1;
        this.ring = ringState(chart?.kind === 'pie' ? PIE_REST : 0);
        this.line = angleState(this.lines?.span ?? 0);
        this.fadeDue = false;
    }

    private take(chart: KnobChart | undefined): void {
        this.chart = chart;
        this.serial++;
        this.flips.clear();
        const usable = chart && !isKnobChartEmpty(chart);
        this.bars = usable && chart.kind === 'bar' ? barLayout(chart) : undefined;
        this.lines = usable && chart.kind === 'line' ? lineLayout(chart) : undefined;
        this.curve = usable && chart.kind === 'line' && !this.lines?.straight ? lineCurve(chart) : undefined;
        if (chart?.kind === 'pie') {
            this.shown = chart.slices.map(slice => slice.value);
            this.from = [...this.shown];
        }
    }

    /**
     * Do new values have to wait? Bars and line outside of their rest position: every value would jump under the
     * bump. The message is held back, only the last one, and shown when the chart is back at rest. A pie never waits,
     * its slices glide.
     *
     * @param chart the new chart
     * @param free the page selection or something above the page is shown: nothing is held back there
     */
    holds(chart: KnobChart | undefined, free: boolean): boolean {
        const now = this.chart;
        const waits = !free && !!chart && !!now && now.kind !== 'pie' && !this.empty && !this.atRest;
        if (waits) {
            this.heldCount++;
        }
        return waits;
    }

    /**
     * New values for the page that is shown. Bars and line stand at rest with them and fade in. Pie: the slices glide,
     * the selected one stays at the top; another number of slices is a new chart.
     *
     * @param chart the new chart
     * @param stay bars, line: the chart stays turned as it is (something lies above the page)
     */
    update(chart: KnobChart | undefined, stay = false): void {
        const now = this.chart;
        if (!chart || !now || chart.kind !== now.kind || this.empty || isKnobChartEmpty(chart)) {
            this.show(chart);
            return;
        }
        if (chart.kind === 'pie' && now.kind === 'pie') {
            if (chart.slices.length !== now.slices.length) {
                this.show(chart);
                return;
            }
            const from = [...this.shown];
            this.take(chart);
            this.from = from;
            this.shown = from;
            this.glide = 0;
            return;
        }
        const turned = this.line.pos - (this.lines?.span ?? 0);
        this.take(chart);
        if (stay) {
            // the same angle beside the new end
            const at = (this.lines?.span ?? 0) + turned;
            this.line = { ...this.line, pos: at, target: at, wheel: at, caught: true, settling: true };
        } else {
            this.toRest();
        }
        this.fadeDue = true;
    }

    /** bars, line: the newest place at the top, whatever the new layout is */
    private toRest(): void {
        this.line = angleState(this.lines?.span ?? 0);
        this.ring.pos = 0;
        this.ring.target = 0;
        this.ring.settling = true;
    }

    /** true once after new values of bars or line were taken over: the picture before fades into the new one */
    takeFade(): boolean {
        const due = this.fadeDue;
        this.fadeDue = false;
        return due;
    }

    /** bars, line: the newest place stands at the top; pie: the overview */
    get atRest(): boolean {
        const { chart } = this;
        if (!chart || this.empty) {
            return true;
        }
        if (chart.kind === 'line') {
            const l = this.line;
            return l.pos === l.target && Math.abs(norm180(l.target - (this.lines?.span ?? 0))) < 0.001;
        }
        const { ring } = this;
        if (chart.kind === 'pie') {
            return this.pieHome;
        }
        const places = this.bars?.places ?? 1;
        return ring.pos === ring.target && Math.abs(ring.target - places * Math.round(ring.target / places)) < 0.001;
    }

    /** pie: the overview stands, nothing is on its way */
    private get pieHome(): boolean {
        return !this.selecting && this.ring.pos === this.ring.target;
    }

    // ---- input ---------------------------------------------------------------------------------------------------

    /**
     * One step of the encoder.
     *
     * @param dir 1 = right: the chart turns clockwise, older values come to the top
     * @param dt seconds since the step before
     */
    step(dir: 1 | -1, dt: number): void {
        const { chart } = this;
        if (!chart || this.empty) {
            return;
        }
        this.idle = 0;
        if (chart.kind === 'line') {
            // by the same angle: 6 degrees per step, counted from where the wheel stands, not from the caught place
            const l = this.line;
            l.period = dt > 0.25 ? 0.25 : 0.5 * (l.period + clamp(dt, 0.002, 0.25));
            l.since = 0;
            l.settling = false;
            l.tauHome = 0;
            if (l.caught) {
                l.target = l.wheel;
                l.caught = false;
            }
            l.target -= dir * KNOB_CHART_STEP_DEGREES;
            l.wheel = l.target;
            return;
        }
        if (chart.kind === 'pie') {
            if (this.pieHome) {
                // the first step brings the neighbour under the bump: right the slice left of the seam, left the first
                this.selecting = true;
                this.ring.target = Math.floor(this.ring.target) + (dir > 0 ? 1 : 0);
                this.ring.dir = dir;
                this.ring.since = 0;
                this.ring.settling = true;
                this.ring.tauHome = 0;
                return;
            }
            if (!this.selecting) {
                // on its way back to the overview: the slice that is nearest to the top counts again
                this.selecting = true;
                this.ring.target = Math.floor(this.ring.pos + 0.5);
                this.ring.tauHome = 0;
            }
        }
        ringStep(this.ring, ringParam(), dir, dt);
    }

    /**
     * A click stays on the device. Bars, line: back to rest. Pie: from the overview to the first slice, from a slice
     * back to the overview.
     */
    click(): void {
        const { chart } = this;
        if (!chart || this.empty) {
            return;
        }
        this.idle = 0;
        if (chart.kind === 'pie' && !this.selecting) {
            const n = chart.slices.length;
            this.selecting = true;
            this.ring.target = n * Math.round(this.ring.pos / n);
            this.ring.settling = true;
            this.ring.tauHome = 0;
            return;
        }
        this.home();
    }

    /** everything turning changes, see `slip.ts` */
    stand(): () => void {
        const { selecting } = this;
        const ring = { ...this.ring };
        const line = { ...this.line };
        return () => {
            const { chart } = this;
            this.ring = ringBack(
                this.ring,
                ring,
                chart?.kind === 'pie' ? chart.slices.length : (this.bars?.places ?? 0),
            );
            const { pos } = this.line;
            const target = sameTurn(line.target, pos, 360);
            this.line = { ...line, pos, target, wheel: line.wheel + target - line.target };
            this.selecting = selecting;
        };
    }

    /** glides to rest on the shorter way */
    home(): void {
        const { chart, ring } = this;
        if (!chart || this.empty || this.atRest) {
            return;
        }
        if (chart.kind === 'line') {
            const l = this.line;
            l.target = l.pos + norm180((this.lines?.span ?? 0) - l.pos);
            l.wheel = l.target;
            l.caught = true;
            l.settling = true;
            l.tauHome = CHART_TIMES.home;
            return;
        }
        if (chart.kind === 'pie') {
            if (!this.selecting) {
                // already on its way
                return;
            }
            const n = chart.slices.length;
            this.selecting = false;
            ring.target = PIE_REST + n * Math.round((ring.pos - PIE_REST) / n);
        } else {
            const places = this.bars?.places ?? 1;
            ring.target = places * Math.round(ring.pos / places);
        }
        ring.settling = true;
        ring.tauHome = CHART_TIMES.home;
    }

    /** at rest at once, without a way: the page behind the page selection */
    rest(): void {
        this.home();
        this.ring.pos = this.ring.target;
        this.ring.speed = 0;
        this.line.pos = this.line.target;
        this.choice = 0;
        this.left = undefined;
    }

    /**
     * The page is left for the page selection: the chart rests there at once. How it was left is kept, the bright page
     * shows it while the dimmed one comes.
     */
    leave(): void {
        const pose = this.pose(true);
        this.rest();
        this.left = pose;
    }

    /** the page stands completely behind the page selection: entered again the chart is at rest */
    forget(): void {
        this.left = undefined;
    }

    // ---- time ----------------------------------------------------------------------------------------------------

    /**
     * One frame.
     *
     * @param dt seconds since the last one
     * @param active the page is entered and nothing lies above it: the seconds without an input count
     */
    tick(dt: number, active: boolean): void {
        const { chart } = this;
        if (!chart) {
            return;
        }
        this.open = Math.min(1, this.open + dt / CHART_TIMES.open);
        this.choice = clamp(this.choice + ((this.selecting ? 1 : -1) * dt) / CHART_TIMES.bump, 0, 1);
        if (this.glide < 1 && chart.kind === 'pie') {
            this.glide = Math.min(1, this.glide + dt / CHART_TIMES.glide);
            const k = smooth(this.glide);
            this.shown = chart.slices.map((slice, i) => {
                const from = this.from[i] ?? slice.value;
                return from + (slice.value - from) * k;
            });
        }
        if (this.empty) {
            return;
        }
        this.idle = active ? this.idle + dt : 0;
        if (this.idle >= KNOB_CHART_HOME_SECONDS) {
            this.idle = 0;
            if (!this.atRest) {
                this.home();
            }
        }
        if (chart.kind === 'line') {
            this.tickLine(dt);
        } else {
            const { ring } = this;
            ringTick(ring, ringParam(), dt);
            const places = chart.kind === 'bar' ? (this.bars?.places ?? 1) : chart.slices.length;
            if (chart.kind === 'bar' && ring.settling && ring.tauHome <= 0 && this.isGap(ring.target)) {
                // nothing catches in the free place of an open row: on to the end in the direction of turning
                ring.target += ring.dir >= 0 ? 1 : -1;
            }
            if (ring.settling && ring.pos === ring.target) {
                // keeps the numbers small
                const turns = Math.floor(ring.target / places) * places;
                ring.target -= turns;
                ring.pos -= turns;
            }
        }
    }

    private tickLine(dt: number): void {
        const l = this.line;
        l.since += dt;
        if (!l.settling && l.since > clamp(1.5 * l.period, 0.12, 0.25)) {
            l.settling = true;
        }
        if (l.settling && !l.caught) {
            // it stands: softly on to the place of the grid that is nearest to the wheel
            l.caught = true;
            l.target = this.catchAngle(l.wheel);
        }
        const tau = l.tauHome > 0 ? l.tauHome : clamp(0.35 * Math.max(l.since, l.period), 0.008, 0.055);
        const error = l.target - l.pos;
        const way = error * (1 - Math.exp(-dt / tau));
        if (Math.abs(error - way) < 0.004 * KNOB_CHART_STEP_DEGREES) {
            l.pos = l.target;
            if (l.settling) {
                // keeps the numbers small
                const turns = Math.floor(l.pos / 360) * 360;
                l.pos -= turns;
                l.target -= turns;
                l.wheel -= turns;
            }
        } else {
            l.pos += way;
        }
    }

    // ---- what is selected ----------------------------------------------------------------------------------------

    /** the place of an open row of bars that stays free */
    private isGap(pos: number): boolean {
        const layout = this.bars;
        return (
            !!layout &&
            layout.places > layout.count &&
            mod(Math.floor(layout.count - 1 - pos + 0.5), layout.places) === layout.count
        );
    }

    /** the angle of the nearest place of a line, near `angle` */
    private catchAngle(angle: number): number {
        const stop = this.lineStopAt(angle);
        return stop ? angle + norm180(stop.angle - angle) : angle;
    }

    /** the place of a line that is nearest to an angle */
    private lineStopAt(angle: number): (LineStop & { index: number }) | undefined {
        let best: (LineStop & { index: number }) | undefined;
        let distance = Infinity;
        (this.lines?.stops ?? []).forEach((stop, index) => {
            const d = Math.abs(norm180(stop.angle - angle));
            if (d < distance) {
                distance = d;
                best = { ...stop, index };
            }
        });
        return best;
    }

    /** bars: the bar at the top, in the free place the nearer end */
    private barAt(pos: number): number {
        const layout = this.bars;
        if (!layout || layout.count === 0) {
            return -1;
        }
        const x = layout.count - 1 - pos;
        const whole = Math.floor(x + 0.5);
        const place = mod(whole, layout.places);
        if (place < layout.count) {
            return place;
        }
        return x - whole <= 0 ? layout.count - 1 : 0;
    }

    /** number of the selected bar, place of the line or slice as it is shown right now, -1 = none */
    get selected(): number {
        return this.pose(true).selected;
    }

    /** the x of the selected place of a line */
    get lineX(): number | undefined {
        return this.lines?.stops[this.selected]?.x;
    }

    /**
     * What is drawn.
     *
     * @param live as it moves; false = the chart at rest
     * @param left the chart as it was left for the page selection, if that is still kept; otherwise at rest
     */
    pose(live: boolean, left = false): ChartPose {
        const { chart } = this;
        const none: ChartPose = { rotation: 0, selected: -1, choice: 0, open: 1, values: [], speed: 0 };
        if (left && !live && this.left) {
            return this.left;
        }
        if (!chart || this.empty) {
            return none;
        }
        if (chart.kind === 'line') {
            const home = this.lines?.span ?? 0;
            const angle = live ? this.line.pos : home;
            return { ...none, rotation: angle, selected: this.lineStopAt(angle)?.index ?? -1 };
        }
        if (chart.kind === 'bar') {
            const layout = this.bars;
            const pos = live ? this.ring.pos : 0;
            return {
                ...none,
                rotation: layout ? barAngle(layout, layout.count - 1 - pos) : 0,
                selected: this.barAt(pos),
            };
        }
        const pos = live ? this.ring.pos : PIE_REST;
        const choice = live ? smooth(this.choice) : 0;
        const values = live ? this.shown : chart.slices.map(slice => slice.value);
        return {
            rotation: pieRotation(pieAngles(values), pos),
            selected: choice > 0 ? pieSliceAt(pos, chart.slices.length) : -1,
            choice,
            open: live ? this.open : 1,
            values,
            speed: live ? this.ring.speed : 0,
        };
    }

    /**
     * What the middle of bars and line shows for a selected place.
     *
     * @param selected number of the bar or of the place of the line
     * @param days short names of the days, Monday first
     */
    center(selected: number, days: readonly string[]): ChartCenter {
        const { chart } = this;
        const none = { value: '', label: '', min: '', max: '' };
        if (!chart || this.empty || chart.kind === 'pie') {
            return none;
        }
        if (chart.kind === 'bar') {
            const values = chart.bars.map(bar => bar.value);
            const bar = chart.bars[selected];
            return {
                value: bar ? knobChartNumber(bar.value) : '',
                label: bar?.center ?? '',
                min: knobChartNumber(Math.min(...values)),
                max: knobChartNumber(Math.max(...values)),
            };
        }
        const layout = this.lines;
        const stop = layout?.stops[selected];
        const values = chart.points.map(p => p.y);
        const range = { min: knobChartNumber(Math.min(...values)), max: knobChartNumber(Math.max(...values)) };
        if (!layout || !stop) {
            return { ...none, ...range };
        }
        const mark = chart.marks.find(m => m.value === stop.x);
        return {
            value: knobChartNumber(Math.round(lineValue(chart, layout, stop.x, this.curve))),
            label:
                chart.time !== undefined
                    ? knobChartTime(chart.time, stop.x, layout.days ? days : undefined)
                    : (mark?.center ?? ''),
            ...range,
        };
    }
}

export type { KnobBarChart, KnobChart, KnobLineChart, KnobPieChart };
