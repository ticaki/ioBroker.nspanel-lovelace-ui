/**
 * Steps in the last 300 ms in front of a press do not count, wherever the wheel turns something (`slip.ts`, like the
 * firmware 0.0.25): the selection and a value that is not sent yet go back to where they were.
 */
import { describe, expect, it } from 'vitest';
import { ringState } from './motion';
import { FanPopup, ShutterPopup, SliderPopup, TimerPopup } from './popups';
import { ringBack, sameTurn, SLIP_TIME, SlipGuard } from './slip';
import { Bench, example, exampleLine } from './testing';

const GRID = exampleLine('cardGrid-6', 'entityUpd');
const DETAIL = (name: string): string =>
    exampleLine(name, 'entityUpdateDetail').replace(/^entityUpdateDetail~[^~]*/, 'entityUpdateDetail~3?0');

/** steps that slip: one per picture, the press follows at once */
const slip = (b: Bench, steps: number): Bench => b.turn(steps, 1 / 60);

/** the popup of an entry of this type, with the content of an example */
function popup(type: string, name: string): Bench {
    const b = new Bench().toPage('cardGrid-6');
    b.send(GRID.replace('~light2~3?0~', `~${type}~3?0~`)).run(0.1);
    if (type === 'timer' || type === 'shutter') {
        b.press();
    } else {
        b.double();
    }
    b.run(0.2).send(DETAIL(name)).run(0.6);
    b.took();
    return b;
}

describe('steps in front of a press: the rule', () => {
    it('the oldest stand of the last 300 ms counts, of the same view and with nothing sent since', () => {
        const guard = new SlipGuard();
        const back: string[] = [];
        const keep = (name: string, view = 'a'): void =>
            guard.keep(1, view, () => undone => {
                back.push(`${name} ${undone}`);
                return name === 'dark';
            });
        expect(guard.take('a')).toBe(false);
        keep('old');
        guard.tick(0.2);
        keep('young');
        guard.tick(0.05);
        keep('last');
        guard.tick(0.06);
        // the first one is 0.31 s ago
        guard.take('a');
        expect(back.splice(0)).toEqual(['young 2']);
        // all stands are used up
        guard.take('a');
        expect(back).toEqual([]);
        keep('before', 'b');
        guard.tick(0.01);
        keep('here');
        guard.take('a');
        expect(back.splice(0)).toEqual(['here 1']);
        keep('unsent');
        guard.tick(0.01);
        guard.valueSent();
        guard.take('a');
        expect(back).toEqual([]);
        keep('dark');
        expect(guard.take('a')).toBe(true);
        keep('over');
        guard.tick(SLIP_TIME);
        back.length = 0;
        guard.take('a');
        expect(back).toEqual([]);
    });

    it('a ring goes back in the turn it is in now', () => {
        expect(sameTurn(5, -0.4, 6)).toBe(-1);
        expect(sameTurn(5, -0.4, 0)).toBe(5);
        const ring = ringBack({ ...ringState(0.2), speed: 3 }, ringState(5), 6);
        expect(ring).toMatchObject({ target: -1, pos: 0.2, speed: 3 });
        // a long way is skipped
        expect(ringBack(ringState(0), ringState(11), 0)).toMatchObject({ target: 11, pos: 11 });
    });
});

describe('steps in front of a press: pages', () => {
    it('grid: the press counts for the entry before, after a rest for every step', () => {
        const b = new Bench().toPage('cardGrid-20');
        b.turn(12, 0.04).run(1.5);
        expect(b.engine.selected).toBe(4);
        for (const steps of [3, 1, -7]) {
            slip(b, steps).press().run(0.5);
            expect(b.took(), String(steps)).toEqual(['buttonPress2,4?4,button']);
            expect(b.engine.selected).toBe(4);
        }
        b.turn(3, 0.04).rest().hold().run(1);
        b.press().run(1);
        // over the end: no long way back
        b.turn(-3, 0.04).run(1.5);
        expect(b.engine.selected).toBe(19);
        slip(b, 3).press();
        expect(b.engine.selected).toBe(19);
        expect(Math.abs(b.engine.ring.target - b.engine.ring.pos)).toBeLessThan(2);
    });

    it('only the young steps are dropped; a double and a long press as well', () => {
        const b = new Bench().toPage('cardGrid-20');
        b.turn(3, 0.2).run(0.1);
        slip(b, 1).press().run(0.5);
        expect(b.engine.selected).toBe(1);
        b.took();
        const c = new Bench().toPage('cardGrid-6');
        slip(c, 3).double().run(0.5);
        expect(c.took()).toEqual(['pageOpenDetail,popupLight,3?0']);
        // two steps with the button down still cancel the press, one does not
        const d = new Bench().toPage('cardGrid-20');
        d.engine.key(true);
        d.turn(2, 0.05).engine.key(false);
        expect(d.run(0.5).took()).toEqual([]);
        const e = new Bench().toPage('cardGrid-20');
        e.engine.key(true);
        e.turn(1, 0.05).engine.key(false);
        expect(e.run(0.5).took()).toEqual(['buttonPress2,4?0,button']);
    });

    it('thermostat: a target that waits for its time is taken back', () => {
        const b = new Bench().toPage('cardThermo2');
        const { heatSet } = b.engine;
        slip(b, 3);
        expect(b.engine.heatSet).not.toBe(heatSet);
        b.press().run(1.5);
        expect(b.engine).toMatchObject({ heatSet, heatFocus: true });
        expect(b.took()).toEqual([]);
    });

    it('media page: what is sent stays, the rest goes back; in the selection the option before', () => {
        const b = new Bench().toPage('cardMedia');
        const before = b.engine.deck.volume ?? 0;
        slip(b, 3).press().run(0.6);
        expect(b.engine.deck.volume).toBe(before + 5);
        expect(b.took()).toEqual([`buttonPress2,media,volumeSlider,${before + 5}`]);
        expect(b.engine.deck.level).toBe('select');
        b.run(1);
        slip(b, 3).press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,media,media-pause']);
    });

    it('lists: the entry before, a stretched end, the jump to the other end, the gap of the ellipse', () => {
        const b = new Bench().toPage('cardEntities');
        b.turn(24, 0.02).run(1.5);
        slip(b, 3).press();
        expect(b.engine.listSelected).toBe(8);
        const end = new Bench().toPage('cardEntities');
        end.turn(33, 0.02).run(1.5);
        slip(end, 4);
        expect(end.engine.roll.pulled).toBe(4);
        end.engine.key(true);
        expect(end.engine.roll.pulled).toBe(0);
        expect(end.engine.listSelected).toBe(11);
        end.engine.cancelKey();
        end.run(1);
        slip(end, 6).run(0.1);
        expect(end.engine.roll.jump).toBeDefined();
        end.engine.key(true);
        expect(end.engine.roll.jump).toBeUndefined();
        expect(end.engine.listSelected).toBe(11);
        const gap = new Bench().toPage('cardEntities-ellipse');
        slip(gap, -3).press().run(0.4);
        expect(gap.engine.listSelected).toBe(0);
    });

    it('charts: back to the place before, a pie to its overview - the press then opens the first slice', () => {
        for (const name of ['cardChart', 'cardLChart']) {
            const b = new Bench().toPage(name);
            b.turn(9, 0.04).run(1.5);
            const { selected } = b.engine.charts;
            slip(b, 6).engine.key(true);
            b.run(0.3);
            expect(b.engine.charts.selected, name).toBe(selected);
        }
        const pie = new Bench().toPage('cardPChart');
        slip(pie, 1);
        expect(pie.engine.charts.selecting).toBe(true);
        pie.engine.key(true);
        expect(pie.engine.charts.selecting).toBe(false);
        pie.engine.key(false);
        pie.run(0.6);
        expect(pie.engine.charts).toMatchObject({ selecting: true, selected: 0 });
    });

    it('QR page: the entry before', () => {
        const b = new Bench().toPage('cardQR-switch');
        b.press().run(0.5);
        slip(b, 3).press().run(0.5);
        // the network: a press leads back to the code, the switch stays
        expect(b.engine.qrInfo).toBe(false);
        expect(b.took()).toEqual([]);
    });

    it('alarm page: the digit before, also one that turning back has just taken over', () => {
        const b = new Bench();
        // a press takes a digit over, the wheel starts at 3
        b.engine.alarmInput = 'random';
        b.toPage('cardAlarm');
        slip(b, 3);
        expect(b.engine.alarm.place).toBe(4);
        b.press().run(0.4);
        expect(b.engine.alarm).toMatchObject({ place: 3, length: 1 });
        const c = new Bench();
        c.engine.alarmInput = 'safe';
        c.toPage('cardAlarm');
        c.turn(12, 0.04).rest();
        slip(c, -3);
        expect(c.engine.alarm.length).toBe(1);
        c.engine.key(true);
        expect(c.engine.alarm).toMatchObject({ place: 4, length: 0 });
        c.engine.key(false);
        c.run(0.4);
        expect(c.took()).toEqual(['buttonPress2,tuer,U1,4']);
        // the roller with the actions
        const d = new Bench();
        d.engine.alarmInput = 'random';
        d.toPage('cardAlarm-disarmed');
        d.turn(-12, 0.04).rest().press().run(0.5);
        expect(d.engine.alarm.place).toBe(10);
        expect(d.engine.alarm.state).toBe('options');
        slip(d, 3).press().run(0.4);
        // without a code it is asked first
        expect(d.engine.alarm.state).toBe('empty');
        d.press().run(0.4);
        expect(d.took()).toEqual(['buttonPress2,alarm,A1,']);
    });

    it('page selection without a list: the step is out already', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.hold().run(1);
        slip(b, 2).press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        expect(b.engine.loading).toBe(true);
    });

    it('a dimmed page: a step together with a press only wakes', () => {
        const dark = (): Bench => {
            const b = new Bench().toPage('cardThermo2', 'knobCfg~0~30~~~1');
            b.send('timeout~5').run(6);
            b.took();
            return b;
        };
        const b = dark();
        const { heatSet } = b.engine;
        slip(b, 1).press().run(1.5);
        expect(b.took()).toEqual(['standby,cardThermo2,0,80']);
        expect(b.engine).toMatchObject({ heatSet, heatFocus: false, brightness: 100 });
        // a step that was meant, then a press
        const c = dark().turn(1).rest().press().run(0.2);
        expect(c.engine.heatFocus).toBe(true);
    });
});

describe('steps in front of a press: popups and messages', () => {
    it('light: what is out stays, a brightness that waits goes back', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.double().run(0.2).send(DETAIL('popupLight')).run(0.6);
        b.took();
        b.turn(1, 1 / 60);
        const sent = b.engine.lamp.value;
        expect(b.took()).toEqual([`buttonPress2,3?0,brightnessSlider,${sent}`]);
        slip(b, 3);
        expect(b.engine.lamp.value).toBeGreaterThan(sent);
        b.press().run(0.6);
        expect(b.engine).toMatchObject({ level: 'options' });
        expect(b.engine.lamp.value).toBe(sent);
        expect(b.took()).toEqual([]);
        // an option: the one before
        const option = b.engine.lampOption;
        slip(b, 3);
        expect(b.engine.lampOption).not.toBe(option);
        b.engine.key(true);
        expect(b.engine.lampOption).toBe(option);
    });

    it('shutter: the target before', () => {
        const b = popup('shutter', 'popupShutter');
        while (b.engine.popup?.option?.key !== 'position') {
            b.turn(3).run(1.1);
        }
        b.press().run(0.5).turn(-4, 0.05).rest();
        const { popup: shutter } = b.engine;
        const target = shutter instanceof ShutterPopup ? shutter.target : -1;
        slip(b, -5);
        expect(shutter).not.toMatchObject({ target });
        b.press().run(0.4);
        expect(b.took()).toEqual([`buttonPress2,3?0,positionSlider,${target}`]);
    });

    it('timer: the minutes wait 0.5 s, they go back and nothing is sent', () => {
        const b = popup('timer', 'popupTimer');
        slip(b, 3);
        expect(b.engine.popup).toMatchObject({ minutes: 8 });
        b.press().run(1);
        expect(b.engine.popup).toBeInstanceOf(TimerPopup);
        expect(b.engine.popup).toMatchObject({ minutes: 5, level: 'options' });
        expect(b.took()).toEqual([]);
    });

    it('fan and slider: only the value that is out stays', () => {
        const fan = popup('fan', 'popupFan-100');
        slip(fan, 1);
        const level = fan.engine.popup instanceof FanPopup ? fan.engine.popup.speed : -1;
        slip(fan, 6);
        expect(fan.engine.popup).not.toMatchObject({ speed: level });
        fan.press().run(0.5);
        expect(fan.engine.popup).toMatchObject({ speed: level, level: 'options' });
        const slider = popup('number', 'popupSlider');
        slip(slider, 1);
        const value = slider.engine.popup instanceof SliderPopup ? slider.engine.popup.sliders[0]?.value : -1;
        expect(slider.took()).toEqual([`buttonPress2,3?0,positionSlider1,${value}`]);
        slip(slider, 3).press().run(0.5);
        expect(slider.engine.popup).toMatchObject({ sliders: [{ value }] });
        expect(slider.took()).toEqual([]);
    });

    it('a popup that got its content after the step keeps it', () => {
        const b = new Bench().toPage('cardGrid-6');
        for (let i = 0; i < 2; i++) {
            b.double().run(0.3);
            slip(b, 1).send(DETAIL('popupLight')).run(0.05).press().run(0.3);
            expect(b.engine.lamp.ready).toBe(true);
            b.hold().run(0.3);
            if (b.engine.overlay !== 'none') {
                b.hold().run(0.5);
            }
            expect(b.engine.overlay).toBe('none');
        }
    });

    it('message: the button before', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send(...example('popupNotify')).run(1);
        b.took();
        slip(b, -3).press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
    });
});

describe('steps in front of a press: screensavers', () => {
    it('ring: the entry before, and the steps are not reported', () => {
        const b = new Bench().toSaver();
        b.press().run(0.1);
        b.turn(6, 0.05).run(1.5);
        b.took();
        const id = b.engine.items[2]?.id;
        slip(b, 3).press().run(0.1);
        expect(b.engine.selected).toBe(2);
        expect(b.took().filter(e => e.startsWith('rotate'))).toEqual([]);
        expect(id).toBeDefined();
    });

    it('analog clock: back to the reported value, the rest is not reported', () => {
        const b = new Bench();
        b.engine.reset('0.0.25');
        b.send(exampleLine('cfg-analog', 'knobCfg'), ...example('screensaver-analog-number')).run(4);
        b.took();
        slip(b, 1);
        const [first] = b.took();
        const { dialText } = b.engine;
        expect(first).toMatch(/^rotate,1,/);
        slip(b, 3);
        expect(b.engine.dialText).not.toBe(dialText);
        b.press();
        expect(b.engine.dialText).toBe(dialText);
        expect(b.run(0.5).took()).toEqual(['buttonPress2,screensaver,bExit,2']);
    });
});
