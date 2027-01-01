import { describe, expect, it } from 'vitest';
import { KNOB_MEDIA_FIELDS } from '../../../src/lib/types/knob';
import { FOLLOW_SPAN, followHolds, followPos, followRest, followTurn, newFollow, SNAP_REST } from './follow';
import { FanPopup, ShutterPopup, SliderPopup } from './popups';
import { Bench, exampleLine, MEDIA_PAGE } from './testing';

const GRID = exampleLine('cardGrid-6', 'entityUpd');
const LIGHT = exampleLine('popupLight', 'entityUpdateDetail');
const THERMO = exampleLine('cardThermo2', 'entityUpd');
const ANALOG = exampleLine('cfg-analog', 'knobCfg');
const NUMBER = exampleLine('screensaver-analog-number', 'weatherUpdate');
/** acceleration 50: a step is a level again */
const ACCELERATED = 'knobCfg~0~30~~~0~50';
const ACCELERATED_ANALOG = 'knobCfg~0~30~~~0~50~1';

/** replaces single fields of a message, 1 = the first one behind the command */
function change(line: string, fields: Readonly<Record<number, string | number>>): string {
    const parts = line.split('~');
    for (const [n, value] of Object.entries(fields)) {
        parts[Number(n)] = String(value);
    }
    return parts.join('~');
}

describe('follow: the rule', () => {
    /** the table of the interface document 4.10: span, range, grid, value of a step, coarse */
    const table: [string, number, number, number, number, number, boolean][] = [
        ['brightness', FOLLOW_SPAN.arc, 0, 100, 1, 100 / 45, false],
        ['saturation', FOLLOW_SPAN.arc, 0, 1, 0.01, 1 / 45, false],
        ['volume', FOLLOW_SPAN.volume, 0, 100, 1, 5, false],
        ['slider -10 to 10', FOLLOW_SPAN.arc, -10, 10, 1, 20 / 45, true],
        ['slider 0 to 100 in tens', FOLLOW_SPAN.arc, 0, 100, 10, 100 / 45, true],
        ['fan with 3 levels', FOLLOW_SPAN.arc, 0, 3, 1, 3 / 45, true],
        ['heating 15 to 30 in halves', FOLLOW_SPAN.heat, 150, 300, 5, 150 / 42, false],
        ['position', FOLLOW_SPAN.arc, 0, 100, 5, 100 / 45, true],
        ['analog clock', FOLLOW_SPAN.dial, 0, 100, 1, 600 / 332, false],
    ];

    it.each(table)('%s: a turn by the span is the whole range', (_name, span, low, high, raster, each, coarse) => {
        const f = newFollow();
        let value = low;
        const steps = Math.ceil(span / 6 - 1e-9);
        for (let i = 0; i < steps; i++) {
            if (i === steps - 1) {
                // one step less does not reach the end
                expect(f.pos).toBeLessThan(high);
            }
            value = followTurn(f, 1, value, low, high, span, raster);
        }
        expect(value).toBe(high);
        expect(f.coarse).toBe(coarse);
        expect(f.tol).toBeCloseTo(coarse ? 0 : Math.max(each, raster), 9);
        // half the span is half the range
        const g = newFollow();
        value = low;
        for (let i = 0; i < Math.round(span / 12); i++) {
            value = followTurn(g, 1, value, low, high, span, raster);
        }
        expect(Math.abs(g.pos - (low + high) / 2)).toBeLessThanOrEqual(each / 2 + 1e-9);
    });

    it.each(table)('%s: there and back is exactly the value before', (_name, span, low, high, raster) => {
        const start = low + Math.round((0.4 * (high - low)) / raster) * raster;
        const f = newFollow();
        let value = start;
        for (const dir of [1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1] as const) {
            value = followTurn(f, dir, value, low, high, span, raster);
        }
        expect(value).toBeCloseTo(start, 9);
        expect(f.pos).toBeCloseTo(start, 9);
    });

    it('the ends are met exactly, the place stops there', () => {
        const f = newFollow();
        expect(followTurn(f, 1, 99, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(100);
        expect(f.pos).toBe(100);
        expect(followTurn(f, 1, 100, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(100);
        expect(f.pos).toBe(100);
        expect(followTurn(f, -1, 100, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(98);
        expect(f.pos).toBeCloseTo(100 - 100 / 45, 9);
        const g = newFollow();
        expect(followTurn(g, -1, 1, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(0);
        expect(g.pos).toBe(0);
    });

    it('a report within the tolerance leaves the place alone, a bigger difference counts', () => {
        const f = newFollow();
        // 35 + 3 * 2.22 = 41.67, shown and sent is 42
        let value = 35;
        for (let i = 0; i < 3; i++) {
            value = followTurn(f, 1, value, 0, 100, FOLLOW_SPAN.arc, 1);
        }
        expect(value).toBe(42);
        expect(f.tol).toBeCloseTo(100 / 45, 9);
        for (const reported of [42, 41, 43, 40, 44]) {
            expect(followHolds(f, reported)).toBe(true);
            expect(followPos(f, reported)).toBeCloseTo(35 + 300 / 45, 9);
        }
        for (const reported of [39, 45, 60]) {
            expect(followHolds(f, reported)).toBe(false);
            expect(followPos(f, reported)).toBe(reported);
        }
        // the next step after a report within the tolerance goes on from the place
        expect(followTurn(f, 1, 41, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(44);
        // after another value it starts there
        expect(followTurn(f, 1, 60, 0, 100, FOLLOW_SPAN.arc, 1)).toBe(62);
        expect(f.pos).toBeCloseTo(60 + 100 / 45, 9);
    });

    it('a coarse grid: the value changes half way, the place glides on to the level after 0.6 s, no tolerance', () => {
        const f = newFollow();
        // a fan with three levels: 15 steps per level
        let value = 1;
        for (let i = 0; i < 7; i++) {
            value = followTurn(f, 1, value, 0, 3, FOLLOW_SPAN.arc, 1);
        }
        expect(value).toBe(1);
        expect(f.pos).toBeCloseTo(1 + 7 / 15, 9);
        value = followTurn(f, 1, value, 0, 3, FOLLOW_SPAN.arc, 1);
        expect(value).toBe(2);
        followRest(f, SNAP_REST - 0.01);
        expect(f.pos).toBeCloseTo(1 + 8 / 15, 9);
        followRest(f, 0.02);
        expect(f.pos).toBe(2);
        expect(followHolds(f, 2)).toBe(true);
        expect(followHolds(f, 3)).toBe(false);
        expect(followHolds(f, 1)).toBe(false);
        // a fine grid never glides
        const g = newFollow();
        followTurn(g, 1, 35, 0, 100, FOLLOW_SPAN.arc, 1);
        followRest(g, 5);
        expect(g.pos).toBeCloseTo(35 + 100 / 45, 9);
    });
});

/** a display whose value turning sets */
interface Display {
    name: string;
    /** the display is shown, turning sets the value; `cfg` is sent in front of everything else */
    open: (cfg: string | undefined) => Bench;
    value: (b: Bench) => number;
    /** what is drawn: the part of the range, 0 to 1 */
    shown: (b: Bench) => number;
    /** the adapter reports a value */
    report?: (b: Bench, value: number) => void;
    low: number;
    high: number;
    start: number;
    span: number;
    raster: number;
    /** the value of a step with the turn acceleration */
    level: number;
    /** `knobCfg` with the acceleration 50 */
    fast?: string;
    /** turning down to the minimum switches off: the way down is not tested */
    off?: boolean;
    /** what three steps against an end send, nothing by default */
    stopped?: (dir: 1 | -1) => string[];
}

/** the light popup of the first entry of the grid */
function light(cfg: string | undefined): Bench {
    const b = new Bench().toPage('cardGrid-6', ...(cfg === undefined ? [] : [cfg]));
    b.double().run(0.3).send(LIGHT).run(0.5);
    return b;
}

/** a popup of the first entry of the grid */
function popup(type: string, name: string, cfg: string | undefined, fields: Record<number, string | number>): Bench {
    const b = new Bench().toPage('cardGrid-6', ...(cfg === undefined ? [] : [cfg]));
    b.send(GRID.replace('~light2~3?0~', `~${type}~3?0~`)).run(0.1);
    if (type === 'shutter') {
        b.press();
    } else {
        b.double();
    }
    b.run(0.2)
        .send(change(exampleLine(name, 'entityUpdateDetail'), { 1: '3?0', ...fields }))
        .run(0.5);
    return b;
}

function slider(b: Bench): SliderPopup {
    const p = b.engine.popup;
    if (!(p instanceof SliderPopup)) {
        throw new Error('no slider');
    }
    return p;
}

function sliderDisplay(name: string, fields: Record<number, number>, start: number, raster: number): Display {
    const low = fields[6] ?? 0;
    const high = fields[7] ?? 100;
    return {
        name,
        open: cfg => popup('number', 'popupSlider', cfg, fields),
        value: b => slider(b).sliders[0]?.value ?? NaN,
        shown: b => slider(b).sliders[0]?.shown ?? NaN,
        report: (b, value) =>
            b.send(change(exampleLine('popupSlider', 'entityUpdateDetail'), { 1: '3?0', ...fields, 5: value })),
        low,
        high,
        start,
        span: FOLLOW_SPAN.arc,
        raster,
        level: raster,
    };
}

const DISPLAYS: Display[] = [
    {
        name: 'light: brightness',
        open: light,
        value: b => (b.engine.lamp.on ? b.engine.lamp.value : 0),
        shown: b => b.engine.lampShown,
        report: (b, value) => b.send(LIGHT.replace('~1~75~', `~1~${value}~`)),
        low: 0,
        high: 100,
        start: 75,
        span: FOLLOW_SPAN.arc,
        raster: 1,
        level: 1,
        off: true,
    },
    {
        name: 'light: tone of white',
        open: cfg => {
            const b = light(cfg);
            // options: switch, white, color, close
            b.press().run(0.8).turn(3).run(1.5).press().run(0.5);
            expect(b.engine).toMatchObject({ level: 'adjust', adjust: 'white' });
            return b;
        },
        value: b => b.engine.lamp.warm,
        shown: b => b.engine.whiteShown,
        report: (b, value) => b.send(LIGHT.replace('~1~75~42~', `~1~75~${value}~`)),
        low: 0,
        high: 100,
        start: 42,
        span: FOLLOW_SPAN.arc,
        raster: 1,
        level: 1,
    },
    {
        name: 'light: saturation',
        open: cfg => {
            const b = light(cfg);
            b.press().run(0.8).turn(6).run(1.5).press().run(0.5).press().run(0.5);
            expect(b.engine).toMatchObject({ level: 'adjust', adjust: 'saturation' });
            // down to 40 %, the start of this display
            const steps = Math.round((b.engine.lamp.saturation - 0.4) * 45);
            b.turn(-steps).run(1);
            return b;
        },
        value: b => Math.round(b.engine.lamp.saturation * 100),
        shown: b => b.engine.saturationShown,
        low: 0,
        high: 100,
        start: NaN,
        span: FOLLOW_SPAN.arc,
        raster: 1,
        level: 1,
    },
    {
        name: 'media page: volume',
        open: cfg => new Bench().toPage('cardMedia', ...(cfg === undefined ? [] : [cfg])),
        value: b => b.engine.deck.volume ?? NaN,
        shown: b => b.engine.deck.volumeShown,
        report: (b, value) => b.send(change(MEDIA_PAGE, { [KNOB_MEDIA_FIELDS.volume]: value })),
        low: 0,
        high: 100,
        start: 35,
        span: FOLLOW_SPAN.volume,
        raster: 1,
        level: 1,
    },
    sliderDisplay('slider 0 to 100', { 5: 35, 6: 0, 7: 100, 9: 1 }, 35, 1),
    sliderDisplay('slider -10 to 10, a coarse grid', { 5: 2, 6: -10, 7: 10, 9: 1 }, 2, 1),
    sliderDisplay('slider 0 to 100 in tens, a coarse grid', { 5: 40, 6: 0, 7: 100, 9: 10 }, 40, 10),
    {
        name: 'fan with 3 levels',
        open: cfg => popup('fan', 'popupFan', cfg, {}),
        value: b => (b.engine.popup instanceof FanPopup && b.engine.popup.on ? b.engine.popup.speed : 0),
        shown: b => (b.engine.popup instanceof FanPopup ? b.engine.popup.partShown : NaN),
        report: (b, value) => b.send(change(exampleLine('popupFan', 'entityUpdateDetail'), { 1: '3?0', 5: value })),
        low: 0,
        high: 3,
        start: 2,
        span: FOLLOW_SPAN.arc,
        raster: 1,
        level: 1,
        off: true,
    },
    {
        name: 'thermostat: target',
        open: cfg => new Bench().toPage('cardThermo2', ...(cfg === undefined ? [] : [cfg])),
        value: b => b.engine.heatSet,
        shown: b => b.engine.heatShown,
        report: (b, value) => b.send(THERMO.replace('bad~215', `bad~${value}`)),
        low: 150,
        high: 300,
        start: 215,
        span: FOLLOW_SPAN.heat,
        raster: 5,
        level: 5,
    },
    {
        name: 'shutter: position',
        open: cfg => {
            const b = popup('shutter', 'popupShutter', cfg, { 2: 40 });
            const keys = b.engine.popup?.options.map(o => o.key) ?? [];
            const at = keys.indexOf(b.engine.popup?.option?.key ?? '');
            b.turn(3 * (keys.indexOf('position') - at))
                .run(1.2)
                .press()
                .run(0.5);
            expect(b.engine.popup).toMatchObject({ level: 'adjust', target: 40 });
            return b;
        },
        value: b => (b.engine.popup instanceof ShutterPopup ? b.engine.popup.target : NaN),
        shown: b => (b.engine.popup instanceof ShutterPopup ? b.engine.popup.targetShown : NaN),
        low: 0,
        high: 100,
        start: 40,
        span: FOLLOW_SPAN.arc,
        raster: 5,
        level: 5,
    },
    {
        name: 'analog clock: value of the main icon',
        open: cfg => {
            const b = new Bench();
            b.engine.reset('0.0.21');
            b.send(cfg ?? ANALOG, ...['pageType~screensaver5', NUMBER]).run(4);
            b.took();
            expect(b.engine.analog).toBe(true);
            return b;
        },
        value: b => Number.parseFloat(b.engine.dialText),
        shown: b => b.engine.dialShown,
        report: (b, value) => b.send(change(NUMBER, { 86: `${value} %`, 89: value })),
        low: 0,
        high: 100,
        start: 35,
        span: FOLLOW_SPAN.dial,
        raster: 1,
        level: 1,
        fast: ACCELERATED_ANALOG,
        // no value any more, only the rotate state
        stopped: dir => [`rotate,${3 * dir}`],
    },
];

/** the biggest distance of what is drawn from a part of the range while time goes on */
function drift(b: Bench, d: Display, part: number, seconds: number): number {
    let most = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
        b.run(1 / 60);
        most = Math.max(most, Math.abs(d.shown(b) - part));
    }
    return most;
}

describe.each(DISPLAYS)('follow: $name', d => {
    const range = d.high - d.low;
    const each = (range * 6) / d.span;
    const coarse = d.raster >= 2 * each;
    const part = (value: number): number => (value - d.low) / range;
    const whole = Math.ceil(d.span / 6 - 1e-9);

    it('a turn by the span is the whole range, the ends are met exactly and nothing is sent there', () => {
        const b = d.open(undefined);
        b.turn(whole, 0.02).run(1.2);
        expect(d.value(b)).toBe(d.high);
        expect(d.shown(b)).toBeCloseTo(1, 6);
        b.took();
        b.turn(3, 0.02).run(1.2);
        expect(b.took()).toEqual(d.stopped?.(1) ?? []);
        expect(d.value(b)).toBe(d.high);
        if (d.off) {
            return;
        }
        // one step less than the span does not reach the other end
        b.turn(-(whole - 1), 0.02);
        if (!coarse) {
            expect(d.value(b)).toBeGreaterThan(d.low);
        }
        expect(d.shown(b)).toBeGreaterThan(0);
        b.turn(-1, 0.02).run(1.2);
        expect(d.value(b)).toBe(d.low);
        expect(d.shown(b)).toBeCloseTo(0, 6);
        b.took();
        b.turn(-3, 0.02).run(1.2);
        expect(b.took()).toEqual(d.stopped?.(-1) ?? []);
        expect(d.value(b)).toBe(d.low);
    });

    it('the display turns by the same angle as the wheel, there and back is exactly the value before', () => {
        const b = d.open(undefined);
        const start = d.value(b);
        const before = d.shown(b);
        expect(before).toBeCloseTo(part(start), 6);
        b.turn(4, 0.02).run(0.5);
        // 4 steps are 24 degrees of the span, whatever the grid is
        expect(d.shown(b)).toBeCloseTo(before + 24 / d.span, 3);
        const value = d.low + Math.floor((start + 4 * each - d.low) / d.raster + 0.5) * d.raster;
        expect(d.value(b)).toBeCloseTo(value, 6);
        b.turn(-4, 0.02).run(1.2);
        expect(d.value(b)).toBe(start);
        expect(d.shown(b)).toBeCloseTo(before, 6);
    });

    it('a coarse grid glides on to its level 0.6 s after the last step, a fine one stays', () => {
        const b = d.open(undefined);
        const start = d.value(b);
        b.turn(1, 0.02).run(0.4);
        expect(d.shown(b)).toBeCloseTo(part(start + each), 3);
        b.run(1);
        expect(d.shown(b)).toBeCloseTo(part(coarse ? d.value(b) : start + each), 6);
    });

    it('with the turn acceleration a step is a level and the display stands on the value', () => {
        const b = d.open(d.fast ?? ACCELERATED);
        const start = d.value(b);
        b.turn(1, 0.3).run(0.5);
        expect(d.value(b)).toBe(start + d.level);
        expect(d.shown(b)).toBeCloseTo(part(start + d.level), 6);
        b.turn(-1, 0.3).run(0.5);
        expect(d.value(b)).toBe(start);
        expect(d.shown(b)).toBeCloseTo(part(start), 6);
    });

    const { report } = d;
    if (!report) {
        return;
    }

    it('the own value comes back, first the old one: the display does not move', () => {
        const b = d.open(undefined);
        const start = d.value(b);
        b.turn(3, 0.02).run(0.8);
        const own = d.value(b);
        const place = coarse ? part(own) : part(start + 3 * each);
        expect(drift(b, d, place, 0.2)).toBeLessThan(1e-6);
        // in the hold time nothing counts: the old value, then the own one
        report(b, start);
        expect(drift(b, d, place, 0.5)).toBeLessThan(1e-6);
        expect(d.value(b)).toBe(own);
        report(b, own);
        expect(drift(b, d, place, 4)).toBeLessThan(1e-6);
        expect(d.value(b)).toBe(own);
    });

    it('a device that rounds a level up or down: the display stays on a fine grid, the number shows the report', () => {
        for (const beside of [d.raster, -d.raster]) {
            const b = d.open(undefined);
            const start = d.value(b);
            b.turn(3, 0.02).run(0.8);
            const own = d.value(b);
            const place = coarse ? part(own) : part(start + 3 * each);
            report(b, own + beside);
            b.run(4);
            expect(d.value(b)).toBe(own + beside);
            if (coarse) {
                // a level beside it is another state there
                expect(d.shown(b)).toBeCloseTo(part(own + beside), 6);
            } else {
                expect(d.shown(b)).toBeCloseTo(place, 6);
                // the next step goes on from the place
                b.turn(1, 0.02).run(0.5);
                expect(d.shown(b)).toBeCloseTo(part(start + 4 * each), 6);
            }
        }
    });

    it('a clearly different value counts: the display glides there', () => {
        const b = d.open(undefined);
        const start = d.value(b);
        b.turn(3, 0.02).run(0.8);
        const far = start - Math.round((0.2 * range) / d.raster) * d.raster;
        report(b, far);
        b.run(2.7);
        expect(d.value(b)).toBe(far);
        expect(d.shown(b)).toBeCloseTo(part(far), 2);
        // another one after the hold time: it is not there at once
        const next = far + Math.max(d.raster, Math.round((0.1 * range) / d.raster) * d.raster);
        report(b, next);
        const before = d.shown(b);
        let first: number | undefined;
        for (let t = 0; t < 3; t += 1 / 60) {
            b.run(1 / 60);
            if (first === undefined && Math.abs(d.shown(b) - before) > 1e-6) {
                first = d.shown(b);
            }
        }
        expect(first).toBeDefined();
        expect(Math.abs((first ?? 0) - before)).toBeLessThan(0.8 * Math.abs(part(next) - before));
        expect(d.value(b)).toBe(next);
        expect(d.shown(b)).toBeCloseTo(part(next), 6);
    });
});
