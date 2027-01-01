/**
 * "The display follows the wheel": wherever turning sets a value and an arc, a scale or a ring shows it, the display
 * turns as far as the wheel. Port of `followTurn()`, `followPos()`, `followHolds()` and `followRest()` of the firmware
 * (`nlui_ui.h`), the numbers are the same.
 *
 * One step of the encoder is 6 degrees (60 steps per turn). It moves the value by `range * 6 / span`, `span` being the
 * angle the display takes for the whole range. Kept is the unrounded place {@link Follow.pos}, it is what the display
 * shows. The number that is shown and sent is the nearest value on the grid, at the ends exactly minimum and maximum.
 *
 * What the adapter reports afterwards leaves the place alone as long as it is at most {@link Follow.tol} beside the
 * value that was set here: the own value that comes back and devices that round a little differently. Only a bigger
 * difference counts, the display glides there. With a coarse grid (a level is two steps or more) the display glides on
 * to the level {@link SNAP_REST} seconds after the last step, and only exactly the own value keeps the place.
 *
 * Nothing of this counts for menus and while the turn acceleration is on (`knobCfg` field 6 above 0): there a step is
 * a level.
 */

/** steps of the encoder per turn and the degrees of one step */
export const TURN_STEPS = 60;
export const STEP_DEGREES = 360 / TURN_STEPS;
/** seconds after the last step until the display of a coarse grid glides on to the level */
export const SNAP_REST = 0.6;

/** degrees the displays take for their whole range */
export const FOLLOW_SPAN = {
    /** light, slider, fan, position and slats */
    arc: 270,
    /** target temperature of the thermostat */
    heat: 252,
    /** volume scale of the media page */
    volume: 120,
    /** value arc of the analog clock */
    dial: 332,
} as const;

/** the place of one display */
export interface Follow {
    /** the unrounded place */
    pos: number;
    /** the value on the grid that was set here last */
    value: number;
    /** a reported value at most this far from {@link value} leaves the place alone */
    tol: number;
    /** seconds since the last step */
    rest: number;
    /** the place counts */
    on: boolean;
    /** a level of the grid is two steps or more */
    coarse: boolean;
}

export function newFollow(): Follow {
    return { pos: 0, value: 0, tol: 0, rest: 0, on: false, coarse: false };
}

/**
 * The value of one step.
 *
 * @param low minimum
 * @param high maximum
 * @param span degrees of the display for the whole range
 */
export function followEach(low: number, high: number, span: number): number {
    return ((high - low) * STEP_DEGREES) / span;
}

/**
 * The tolerance of a grid: 0 for a coarse one, otherwise the bigger one of a step of the wheel and a level.
 *
 * @param each value of one step
 * @param raster level of the grid
 */
export function followTolerance(each: number, raster: number): number {
    return raster >= 2 * each ? 0 : Math.max(each, raster);
}

/**
 * The place still counts for the value that is valid now.
 *
 * @param f the place
 * @param now the value that counts: the own one or the one the adapter reported
 */
export function followHolds(f: Follow, now: number): boolean {
    return f.on && Math.abs(now - f.value) <= f.tol * 1.000001 + 1e-6 * (1 + Math.abs(now));
}

/**
 * What the display shows.
 *
 * @param f the place
 * @param now the value that counts
 */
export function followPos(f: Follow, now: number): number {
    return followHolds(f, now) ? f.pos : now;
}

/**
 * One step of the encoder.
 *
 * @param f the place, changed
 * @param dir 1 = right, up
 * @param now the value that counts
 * @param low minimum
 * @param high maximum
 * @param span degrees of the display for `low` to `high`
 * @param raster level of the grid
 * @returns the new value on the grid
 */
export function followTurn(
    f: Follow,
    dir: 1 | -1,
    now: number,
    low: number,
    high: number,
    span: number,
    raster: number,
): number {
    if (high <= low || span <= 0) {
        return now;
    }
    const grid = raster > 0 ? raster : 1;
    const each = followEach(low, high, span);
    if (!followHolds(f, now)) {
        f.pos = Math.min(high, Math.max(low, now));
    }
    f.pos += dir * each;
    let value = low + Math.floor((f.pos - low) / grid + 0.5) * grid;
    if (f.pos <= low) {
        f.pos = low;
        value = low;
    } else if (f.pos >= high) {
        f.pos = high;
        value = high;
    }
    value = Math.min(high, Math.max(low, value));
    f.value = value;
    f.rest = 0;
    f.on = true;
    f.coarse = grid >= 2 * each;
    f.tol = followTolerance(each, grid);
    return value;
}

/**
 * The adapter reported a value that counts now. One outside of the tolerance ends the place for good: a later report
 * that happens to lie near the old own value must not bring the old place back. (The firmware 0.0.21 keeps the place
 * there, its analog clock drops it like this.)
 *
 * @param f the place, changed
 * @param now the reported value
 */
export function followReport(f: Follow, now: number): void {
    if (f.on && !followHolds(f, now)) {
        f.on = false;
    }
}

/**
 * Time goes on: a coarse grid glides on to its level.
 *
 * @param f the place, changed
 * @param dt seconds
 */
export function followRest(f: Follow, dt: number): void {
    if (f.on && f.coarse) {
        f.rest += dt;
        if (f.rest > SNAP_REST) {
            f.pos = f.value;
        }
    }
}
