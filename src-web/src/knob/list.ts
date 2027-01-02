/**
 * Lists on the knob: the list pages (`cardEntities`, `cardSchedule`) and the selection popup. Dimensions of both
 * drawings, the roller and the mirrored ellipse, and the motion: three steps of the encoder per entry without
 * acceleration, catching after a rest like the ring, and the end of the list - the roller stretches and jumps over
 * after six steps, the ellipse runs through a gap of six steps. Without DOM and clock, like the engine.
 */
import {
    KNOB_LIST_END_STEPS,
    KNOB_LIST_NO_WRAP_ENTRIES,
    KNOB_LIST_STEPS,
    type KnobListKind,
} from '../../../src/lib/types/knob';
import type { RGB } from './colors';
import { marqueeOffset, marqueeTurn } from './media';
import { clamp, ringParam, ringSnap, type RingState, ringState, ringStep, ringTick } from './motion';
import { ringBack } from './slip';

/** half the width of a circle with radius `r` around the middle for a block: its middle `y`, half its height `h` */
export function chord(y: number, h: number, r: number): number {
    const q = r * r - (Math.abs(y - 120) + h) ** 2;
    return q > 0 ? Math.sqrt(q) : 0;
}

/** what both drawings share: an entry at full size */
export const LIST = {
    /** texts stay within this radius */
    textRadius: 106,
    /** height of a place: two lines of the name, one of the value, 2 px of air */
    place: 62,
    nameLine: 19,
    valueLine: 22,
    icon: 34,
    iconGap: 7,
    value: 18,
    /** seconds the list has to rest until the last line of the name of the selected entry scrolls */
    scrollRest: 2,
} as const;

/** the headline: a rectangle with round ends above the list */
export const LIST_HEAD = { y: 33, height: 18, line: 1.5, air: 9, radius: 109 } as const;

const ROLLER_Y = 126;
const ROLLER_RIGHT = 208;

/** the roller: the selected entry stands in a capsule, the others roll past it */
export const ROLLER = {
    /** middle of the selected entry */
    y: ROLLER_Y,
    /** texts end here, behind them stands the position mark */
    right: ROLLER_RIGHT,
    /** width of the text of an entry with three lines, the names are wrapped for it */
    field: ROLLER_RIGHT - (120 - chord(ROLLER_Y, 30, LIST.textRadius) + 1) - (LIST.icon + LIST.iconGap),
    capsule: { left: 15, right: 215, top: 94, bottom: 158, radius: 18 },
    /** distance on the unrolled list in px to: place on the display, size, opacity */
    way: [
        [0, 0],
        [62, 58],
        [124, 96],
        [186, 116],
        [248, 127],
    ],
    size: [
        [0, 1],
        [62, 0.72],
        [124, 0.5],
        [186, 0.36],
    ],
    alpha: [
        [0, 1],
        [62, 0.8],
        [124, 0.45],
        [186, 0.12],
        [220, 0],
    ],
    /** position mark at the right rim, degrees around 3 o'clock */
    mark: { radius: 109, from: -26, to: 26, track: 2, runner: 3, least: 6 },
    /** the end of the list: px it gives way, growth of the distances, places the entry of the other end peeks in at */
    pull: { shift: 16, stretch: 0.25, peek: 1.6, grow: 7 },
} as const;

const ELLIPSE_ICON_X = 32;

/** the mirrored ellipse, variant 3c: the selected entry at 9 o'clock, the others on the rim */
export const ELLIPSE = {
    y: 120,
    /** middle of the icon of the selected entry and radius of the track of the three big entries */
    iconX: ELLIPSE_ICON_X,
    track: 120 - ELLIPSE_ICON_X,
    /** px a neighbour stands above or below, its size */
    neighbour: 55,
    small: 0.7,
    /** the ones after next: angle from 9 o'clock, radius, size of the icon */
    next: { angle: 58, radius: 99, icon: 14 },
    /** the pieces in the rim */
    rim: { radius: 107.75, width: 3.5, part: 0.62, longest: 16 },
    /** right end of a line: the circle with this radius, at most `right` */
    textRadius: 100.5,
    right: 216,
    textX: ELLIPSE_ICON_X + LIST.icon / 2 + LIST.iconGap,
    /** the field of the selected entry: a tab that is open to the left */
    tab: { right: 221, radius: 14 },
} as const;

/** a piecewise linear table */
export function table(points: readonly (readonly [number, number])[], x: number): number {
    const first = points[0] ?? [0, 0];
    if (x <= first[0]) {
        return first[1];
    }
    for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1] ?? first;
        const [x1, y1] = points[i] ?? first;
        if (x <= x1) {
            return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        }
    }
    return points.at(-1)?.[1] ?? first[1];
}

/** width of the text of an entry at full size, the names are wrapped for it once */
export function listField(kind: KnobListKind): number {
    if (kind === 'roller') {
        return ROLLER.field;
    }
    const { y, textRadius, right, textX } = ELLIPSE;
    const top = 120 + chord(y - LIST.place / 2 + LIST.nameLine / 2, 8, textRadius) - 1;
    const bottom = 120 + chord(y + LIST.place / 2 - LIST.valueLine / 2, 9, textRadius) - 1;
    return Math.min(right, top, bottom) - textX;
}

/** an entry as it is drawn */
export interface ListRow {
    /** character of the icon font or a short text; empty = none */
    icon: string;
    color: RGB;
    /** color of the upper end of the icon, only with two colors */
    top?: RGB;
    name: string;
    /** the line below the name, empty = none */
    value: string;
    /** selection popup: instead of an icon a check mark for the active entry, a circle for the others */
    active?: boolean;
}

/** everything a picture of a list depends on */
export interface ListScene {
    kind: KnobListKind;
    /** every place of the list, undefined = not known yet */
    rows: readonly (ListRow | undefined)[];
    /** where the list stands, in entries */
    pos: number;
    /** roller: part of the resistance at the end, -1 to 1, the sign is the direction */
    pull: number;
    /** roller: the list jumps to its other end, `t` 0 to 1 */
    jump: { t: number; dir: 1 | -1 } | undefined;
    /** number of the selected entry, undefined in the gap of the ellipse and in an empty list */
    selected: number | undefined;
    /** px the last line of the name of the selected entry has scrolled */
    scroll: number;
    accent: RGB;
    field: RGB;
    /** roller: it jumps to the other end; false for a short list, which only gives way */
    wraps: boolean;
    /** the text of an empty list */
    empty: string;
    /** 1 to 0: the selected entry was just triggered, the line around it flashes white */
    press: number;
}

/**
 * Where a list stands and how it moves. Both drawings use the same steps; they differ at the end of the list only.
 */
export class ListRoll {
    kind: KnobListKind = 'roller';
    ring: RingState = ringState();
    /** length of the list the positions belong to */
    private total = 0;
    /** roller: steps beyond the end, the sign is the direction */
    private steps = 0;
    private stepsIdle = 0;
    /** roller: part of the resistance as it is drawn, -1 to 1 */
    pull = 0;
    /** roller: on its way to the other end */
    jump: { t: number; dir: 1 | -1 } | undefined;
    /** ellipse: the entry the list caught last, the way back out of the gap depends on it */
    private from = 0;
    /** seconds the list rests, the scrolling text runs with it */
    rest = 0;

    /**
     * A list that is shown from now on.
     *
     * @param kind how it is drawn
     * @param total its length
     * @param at the entry it stands at
     */
    start(kind: KnobListKind, total: number, at = 0): void {
        this.kind = kind;
        this.total = Math.max(0, total);
        const place = clamp(Math.round(at), 0, Math.max(0, this.total - 1));
        this.ring = ringState(place);
        this.from = place;
        this.release();
        this.jump = undefined;
        this.rest = 0;
    }

    /** places of a turn of the ellipse: the entries and the gap */
    private get round(): number {
        return this.total + 1;
    }

    private turn(v: number): number {
        const m = this.round;
        return ((v % m) + m) % m;
    }

    /** where the list stands, in the ellipse within one turn */
    get pos(): number {
        return this.kind === 'ellipse' ? this.turn(this.ring.pos) : this.ring.pos;
    }

    /** steps of resistance at the end of the roller, 0 = none */
    get pulled(): number {
        return this.steps;
    }

    /** the number of the selected entry; undefined in the gap of the ellipse and in an empty list */
    get selected(): number | undefined {
        if (this.total <= 0) {
            return undefined;
        }
        if (this.jump) {
            // on its way to the other end
            return undefined;
        }
        if (this.kind === 'ellipse') {
            // while the picture stands in the gap nothing is selected, also when it already runs back
            const place = this.turn(ringSnap(this.ring));
            const seen = this.turn(Math.round(this.ring.pos));
            return place < this.total && seen < this.total ? place : undefined;
        }
        return clamp(ringSnap(this.ring), 0, this.total - 1);
    }

    /**
     * Nothing moves and the list stands at a whole entry: the clock of the scrolling text runs. A list that stands
     * between two entries first has to catch one.
     */
    get still(): boolean {
        const { ring } = this;
        return (
            this.selected !== undefined &&
            ring.pos === ring.target &&
            Math.abs(ring.target - Math.round(ring.target)) < 0.001 &&
            this.steps === 0 &&
            this.pull === 0
        );
    }

    /** the same picture = the same text */
    get signature(): string {
        const r = (v: number): number => Math.round(v * 1000);
        const { ring, jump } = this;
        return [this.kind, this.total, r(ring.pos), r(ring.target), r(this.pull), jump ? r(jump.t) : ''].join(',');
    }

    /** the resistance at the end of the roller is gone */
    release(): void {
        this.steps = 0;
        this.stepsIdle = 0;
        this.pull = 0;
    }

    /**
     * The list got another kind or length. The selected number stays; when it lies behind the new end the list glides
     * to the last entry.
     *
     * @param kind how it is drawn
     * @param total the new length
     */
    fit(kind: KnobListKind, total: number): void {
        const length = Math.max(0, total);
        if (kind === this.kind && length === this.total) {
            return;
        }
        const last = Math.max(0, length - 1);
        const { ring } = this;
        const before = this.selected ?? this.from;
        const pos = this.pos;
        this.kind = kind;
        this.total = length;
        ring.pos = clamp(pos, 0, length);
        ring.target = Math.min(before, last);
        ring.settling = true;
        this.from = ring.target;
        this.release();
        this.jump = undefined;
    }

    /**
     * One step of the encoder.
     *
     * @param dir 1 = right, to the next entry
     * @param dt seconds since the step before
     */
    step(dir: 1 | -1, dt: number): void {
        this.rest = 0;
        if (this.total <= 0 || this.jump) {
            return;
        }
        const { ring } = this;
        const param = ringParam();
        if (this.kind === 'ellipse') {
            ringStep(ring, param, dir, dt);
            return;
        }
        if (this.steps !== 0 && Math.sign(this.steps) !== dir) {
            // turning back takes the resistance out first
            this.steps += dir;
            this.stepsIdle = 0;
            return;
        }
        const target = ring.target + dir / KNOB_LIST_STEPS;
        if (target > this.total - 1 + 1e-6 || target < -1e-6) {
            this.steps += dir;
            this.stepsIdle = 0;
            if (this.total <= KNOB_LIST_NO_WRAP_ENTRIES) {
                // everything is to be seen anyway: it only gives way
                this.steps = clamp(this.steps, -2, 2);
            } else if (Math.abs(this.steps) >= KNOB_LIST_END_STEPS) {
                this.jump = { t: 0, dir };
                this.steps = 0;
            }
            return;
        }
        ringStep(ring, param, dir, dt);
    }

    /** the button goes down: the list stands at the entry a click will hit */
    hold(): void {
        if (this.selected !== undefined && !this.jump) {
            this.ring.target = ringSnap(this.ring);
            this.ring.settling = true;
        }
    }

    /** everything turning changes, see `slip.ts`: also a pulled end and a jump to the other one go back */
    stand(): () => void {
        const { steps, stepsIdle, from } = this;
        const ring = { ...this.ring };
        const jump = this.jump && { ...this.jump };
        return () => {
            this.ring = ringBack(this.ring, ring, this.kind === 'ellipse' ? this.round : 0);
            this.steps = steps;
            this.stepsIdle = stepsIdle;
            this.from = from;
            this.jump = jump;
        };
    }

    /** slowly back to the first entry */
    home(): void {
        const { ring } = this;
        if (this.kind === 'ellipse') {
            // the short way round
            ring.pos = this.turn(ring.pos);
            if (ring.pos > this.round / 2) {
                ring.pos -= this.round;
            }
        }
        ring.target = 0;
        ring.settling = true;
        ring.tauHome = 0.18;
        this.from = 0;
        this.release();
    }

    /**
     * One frame.
     *
     * @param dt seconds since the last one
     * @param quiet the list is shown, bright, nothing lies above it and the selected entry has arrived: the time of
     *   rest counts
     */
    tick(dt: number, quiet: boolean): void {
        const { ring } = this;
        ringTick(ring, ringParam(), dt);
        if (this.kind === 'ellipse') {
            const turns = Math.floor(ring.target / this.round) * this.round;
            ring.target -= turns;
            ring.pos -= turns;
            const n = this.total;
            const at = this.turn(ringSnap(ring));
            if (ring.settling && n > 0 && at === n) {
                // nothing catches in the gap: back to the entry the list caught last; from one in the middle (turned
                // through fast) the one the way came from
                const back = this.from === n - 1 ? true : this.from === 0 ? false : ring.dir > 0;
                ring.target = back ? n - 1 : n + 1;
            } else if (at < n && ring.pos === ring.target) {
                this.from = at;
            }
        }
        if (this.steps !== 0) {
            this.stepsIdle += dt;
            if (this.stepsIdle > 0.6) {
                this.steps = 0;
            }
        }
        const to = this.steps / KNOB_LIST_END_STEPS;
        this.pull += (to - this.pull) * (1 - Math.exp(-dt / (this.steps === 0 ? 0.09 : 0.05)));
        if (Math.abs(this.pull) < 0.004 && this.steps === 0) {
            this.pull = 0;
        }
        if (this.jump) {
            this.jump.t += dt / 0.18;
            if (this.jump.t >= 1) {
                const place = this.jump.dir > 0 ? 0 : Math.max(0, this.total - 1);
                this.ring = ringState(place);
                this.from = place;
                this.jump = undefined;
                this.release();
            }
        }
        this.rest = quiet && this.still ? this.rest + dt : 0;
    }

    /**
     * Where the last line of the name of the selected entry stands: 2 s at its start - the first rest of the list -,
     * with 24 px/s to its end, 2 s there, softly back.
     *
     * @param over px the line is wider than its field
     * @returns px it is moved to the left
     */
    scroll(over: number): number {
        const turn = marqueeTurn(over);
        return turn > 0 ? marqueeOffset(this.rest % turn, over) : 0;
    }
}
