/**
 * Motion model of the ring, the menus and the values of the knob: the picture follows the finger, runs out
 * softly and catches the next place after a rest. Port of `ringmotion.h` of the firmware, the numbers are the
 * same.
 *
 * The unit of a position is one place of the ring. {@link ringStep} is called per step of the encoder,
 * {@link ringTick} once per frame.
 */

export interface RingParam {
    /** encoder steps per place */
    stepsPerUnit: number;
    /** lag as part of the time between two steps */
    follow: number;
    /** time constants in seconds: fast turning, slow turning, running out to the place */
    tauMin: number;
    tauMax: number;
    tauSettle: number;
    /** seconds without a step until the ring catches a place */
    stillMin: number;
    stillMax: number;
    /** places the picture gives way at the end of a bounded list */
    bump: number;
    /** `false` = endless, `true` = stops at `lo` and `hi` */
    bounded: boolean;
    lo: number;
    hi: number;
}

export interface RingState {
    /** where the wheel is */
    target: number;
    /** where the picture is */
    pos: number;
    /** seconds per step, smoothed */
    period: number;
    /** seconds since the last step */
    since: number;
    /** places per second of the picture, smoothed */
    speed: number;
    /** > 0: slow way back to the first place */
    tauHome: number;
    dir: 1 | -1;
    /** the place is chosen, the ring runs out to it */
    settling: boolean;
}

export function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
}

/** smooth step from 0 to 1 */
export function smooth(x: number): number {
    const v = clamp(x, 0, 1);
    return v * v * (3 - 2 * v);
}

export function ringState(pos = 0): RingState {
    return { target: pos, pos, period: 0.25, since: 10, speed: 0, tauHome: 0, dir: 1, settling: true };
}

/** encoder steps (about 60 per turn) per place and page */
export const STEPS = { place: 3, page: 2 } as const;
/** seconds without a step until the ring catches a place and a started page change is dropped */
export const CATCH = 1;

/**
 * The ring of the knob.
 *
 * @param last last place of a list with two ends, undefined = endless
 */
export function ringParam(last?: number): RingParam {
    return {
        stepsPerUnit: STEPS.place,
        follow: 0.35,
        tauMin: 0.008,
        tauMax: 0.055,
        tauSettle: 0.12,
        stillMin: CATCH,
        stillMax: CATCH,
        bump: 0.12,
        bounded: last !== undefined,
        lo: 0,
        hi: last ?? 0,
    };
}

/** the nearest place, exactly between two the one in the direction of turning */
export function ringSnap(s: RingState): number {
    return s.dir >= 0 ? Math.floor(s.target + 0.501) : Math.ceil(s.target - 0.501);
}

/**
 * One step of the encoder.
 *
 * @param s the state, changed in place
 * @param p the parameters
 * @param dir direction, 1 = right
 * @param dt seconds since the step before
 */
export function ringStep(s: RingState, p: RingParam, dir: 1 | -1, dt: number): void {
    s.period = dt > 0.25 ? 0.25 : 0.5 * (s.period + clamp(dt, 0.002, 0.25));
    s.since = 0;
    s.dir = dir;
    s.settling = false;
    s.tauHome = 0;
    let target = s.target + dir / p.stepsPerUnit;
    if (p.bounded) {
        const inside = clamp(target, p.lo, p.hi);
        if (inside !== target) {
            s.pos = clamp(s.pos + p.bump * dir, p.lo - p.bump, p.hi + p.bump);
        }
        target = inside;
    }
    s.target = target;
}

/**
 * One frame.
 *
 * @param s the state, changed in place
 * @param p the parameters
 * @param dt seconds since the last frame
 */
export function ringTick(s: RingState, p: RingParam, dt: number): void {
    s.since += dt;
    if (!s.settling && s.since > clamp(1.5 * s.period, p.stillMin, p.stillMax)) {
        s.target = ringSnap(s);
        s.settling = true;
    }
    let tau = clamp(p.follow * Math.max(s.since, s.period), p.tauMin, p.tauMax);
    if (s.settling && p.stepsPerUnit > 1) {
        tau = p.tauSettle;
    }
    if (s.tauHome > 0) {
        tau = s.tauHome;
    }
    const error = s.target - s.pos;
    let way = error * (1 - Math.exp(-dt / tau));
    if (Math.abs(error - way) < 0.004) {
        way = error;
        s.pos = s.target;
    } else {
        s.pos += way;
    }
    const speed = dt > 0 ? Math.abs(way) / dt : 0;
    s.speed += (speed - s.speed) * (1 - Math.exp(-dt / 0.08));
    if (s.speed < 0.05) {
        s.speed = 0;
    }
}

/** keeps the numbers of an endless ring with `n` places small */
export function ringWrap(s: RingState, n: number): void {
    const turns = Math.floor(s.target / n) * n;
    s.target -= turns;
    s.pos -= turns;
}

/** the index of the place a press counts for: the one the ring runs out to */
export function ringSelected(s: RingState, n: number): number {
    return ((ringSnap(s) % n) + n) % n;
}

/**
 * How places are laid out: `closed` = all of them on the circle, `open` = more than fit, small previews and a gap
 * at the bottom, `window` = three places at the top.
 */
export type RingMode = 'closed' | 'open' | 'window';

export interface RingLayout {
    /** places of the ring, more entries open it */
    places: number;
    radius: number;
    radiusTop: number;
    icon: number;
    iconTop: number;
    iconPreview: number;
}

export interface RingPlace {
    /** degrees, 0 = top, clockwise */
    angle: number;
    /** middle of the ring to the middle of the block of icon and text */
    radius: number;
    /** 1 = highlighted at the top */
    focus: number;
    /** opacity of the icon, the small and the big label */
    alpha: number;
    small: number;
    big: number;
    /** size of the icon in px, a multiple of 4 */
    icon: number;
}

/**
 * Look of an entry, only from its distance to the place at the top.
 *
 * @param l the layout
 * @param mode how the places are laid out
 * @param n number of entries
 * @param d distance in places, > 0 = left of the top (turning right brings the next entry up)
 */
export function ringPlace(l: RingLayout, mode: RingMode, n: number, d: number): RingPlace {
    const a = Math.abs(d);
    const half = Math.floor(l.places / 2);
    const focus = smooth(1 - a);
    let angle: number;
    let out = 0;
    let size = l.icon;
    let alpha = 1;
    let small = smooth((a - 0.45) / 0.35);
    if (mode === 'closed') {
        angle = (a * 360) / n;
    } else if (mode === 'open') {
        // first place at a1, the preview at 151 degrees, slowed down in between: 0 / 44 / 85.5 / 122 / 151 with 8 places
        const a1 = half > 2.5 ? (half > 3.5 ? 44 : 60) : 85;
        const b = (a1 * half - 151) / (half * half * half - half);
        angle = a * (a1 + b - b * a * a);
        const t = smooth(a - half + 1);
        size += (l.iconPreview - l.icon) * t;
        alpha = 1 - 0.45 * t;
        small *= smooth((half - 0.5 - a) / 0.4);
        out = clamp((a - half) / 0.7, 0, 1);
    } else {
        angle = a * 44;
        out = clamp((a - 1) / 0.7, 0, 1);
        size += (l.iconPreview - l.icon) * out;
        small *= smooth(1 - 1.6 * out);
    }
    alpha *= smooth(1 - out);
    size += (l.iconTop - l.icon) * focus;
    return {
        angle: d < 0 ? angle : -angle,
        radius: l.radius + (l.radiusTop - l.radius) * focus + (mode === 'window' ? -8 : 30) * out * out,
        focus,
        alpha,
        small,
        big: smooth((0.45 - a) / 0.35),
        icon: 4 * Math.floor(size / 4 + 0.5),
    };
}

/** the ring of the pages and of the screensaver, more than {@link CLOSED_MAX} entries open it */
export const RING: RingLayout = { places: 8, radius: 94, radiusTop: 86, icon: 24, iconTop: 36, iconPreview: 16 };
export const CLOSED_MAX = 8;

/** an entry that is to be seen at the ring and its distance to the place at the top */
export interface RingSpot {
    index: number;
    d: number;
}

/**
 * The entries to be seen while the ring stands at `pos`, the one at the top last: it lies above its neighbours.
 *
 * @param n number of entries
 * @param pos position of the ring in places
 */
export function ringSpots(n: number, pos: number): RingSpot[] {
    const spots: RingSpot[] = [];
    if (n <= CLOSED_MAX) {
        for (let index = 0; index < n; index++) {
            const d = index - pos;
            spots.push({ index, d: d - n * Math.ceil(d / n - 0.5) });
        }
    } else {
        for (let k = Math.ceil(pos - 4.7); k <= pos + 4.7; k++) {
            spots.push({ index: ((k % n) + n) % n, d: k - pos });
        }
    }
    return spots.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
}

/** opacity of the text in the middle: it changes half way between two places and is invisible there */
export function centerAlpha(pos: number): number {
    return smooth((0.5 - Math.abs(pos - Math.floor(pos + 0.5))) / 0.3);
}

/** labels vanish while the ring turns too fast to read them */
export function labelAlpha(speed: number): number {
    return 1 - smooth((speed - 5) / 4);
}
