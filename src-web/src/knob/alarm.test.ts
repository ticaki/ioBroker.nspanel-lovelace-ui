/**
 * Alarm and unlock page: reading the message, entering a code in the three ways, what the adapter answers, and that the
 * code does not stay or show anywhere. The rules are the ones of the firmware 0.0.25.
 */
import { describe, expect, it } from 'vitest';
import { ALARM_INPUTS, ALARM_PLACES, ALARM_PLATE, type AlarmInput } from './alarm';
import { Bench, EXAMPLES, example, exampleLine } from './testing';

const TYPE = 'pageType~cardAlarm';
const line = (name = ''): string => exampleLine(name ? `cardAlarm-${name}` : 'cardAlarm', 'entityUpd');
const DOOR = line();
const OLD = line('old');
const OFF = line('disarmed');
const ARMED = line('armed');
const ARMING = line('arming');
const LOCKED = line('locked');
const GRID = exampleLine('cardGrid-6', 'entityUpd');

/** a message with other fields, by their numbers */
function change(message: string, fields: Record<number, string>): string {
    const all = message.split('~');
    for (const [n, text] of Object.entries(fields)) {
        all[Number(n)] = text;
    }
    return all.join('~');
}

/** the page is entered, the wheel starts at 3 */
function open(message = DOOR, input: AlarmInput = 'random'): Bench {
    const b = new Bench();
    b.engine.alarmInput = input;
    b.engine.reset('0.0.25');
    b.send(...example('cardAlarm').slice(0, -1), message).run(4);
    b.took();
    return b;
}

/** turns to a place on the shorter way and rests there */
function to(b: Bench, place: number): Bench {
    const way = (place - b.engine.alarm.place + ALARM_PLACES) % ALARM_PLACES;
    return b.turn(3 * (way > ALARM_PLACES / 2 ? way - ALARM_PLACES : way), 0.04).rest();
}

const tap = (b: Bench): Bench => b.press().run(0.35);

function type(b: Bench, code: string): Bench {
    for (const digit of code) {
        tap(to(b, Number(digit)));
    }
    return b;
}

/** the code of a page by what it sends */
function sent(b: Bench): string | undefined {
    return b
        .took()
        .find(event => event.startsWith('buttonPress2,'))
        ?.split(',')
        .slice(2)
        .join(',');
}

describe('alarm page: the message', () => {
    it('reads the 26 fields of the NSPanel and the ones of the knob', () => {
        const { alarm, card, view, title } = open(OFF).engine.page;
        expect({ card, view, title }).toEqual({ card: 'cardAlarm', view: 'alarm', title: 'Alarmanlage' });
        expect(alarm).toMatchObject({ id: 'alarm', hint: '', keys: true, blinks: false, exact: true, complete: true });
        expect(alarm).toMatchObject({ codeNeeded: true, lockSeconds: 0, result: undefined });
        expect(alarm.actions).toEqual([
            { text: 'Anwesend', action: 'A1' },
            { text: 'Abwesend', action: 'A2' },
            { text: 'Nacht', action: 'A3' },
            { text: 'Urlaub', action: 'A4' },
        ]);
        expect(open(OLD).engine.page.alarm).toMatchObject({ exact: false, complete: false, codeNeeded: undefined });
        expect(open(`${OLD}~~~~~~`).engine.page.alarm).toMatchObject({ exact: true, complete: false });
        expect(open(line('nocode')).engine.page.alarm.codeNeeded).toBe(false);
    });

    it('the lockout: field 30, and only without it the seconds in the text', () => {
        const seconds = (message: string): number => open(message).engine.page.alarm.lockSeconds;
        expect(seconds(LOCKED)).toBe(5);
        expect(seconds(change(LOCKED, { 30: '' }))).toBe(0);
        const old = LOCKED.split('~').slice(0, 27).join('~');
        expect(seconds(old)).toBe(8);
        for (const [text, want] of [
            ['noch 128 s.', 128],
            ['12 min 30 s', 30],
            ['8 Sekunden', 0],
            ['8 sek', 0],
            ['s', 0],
        ] as const) {
            expect(seconds(change(old, { 17: text })), text).toBe(want);
        }
        // where something can be entered there is no lockout, whatever the text says
        expect(seconds(change(OLD, { 17: '8 s' }))).toBe(0);
    });

    it('every state: bolts, whether something can be entered, what is shown', () => {
        for (const [name, bolt, ready] of [
            ['', 0, true],
            ['disarmed', 1, true],
            ['armed', 0, true],
            ['arming', 0.5, false],
            ['pending', 0.5, false],
            ['triggered', 0, false],
            ['triggered-disarm', 0, true],
            ['locked', 0, false],
        ] as const) {
            const b = open(line(name));
            const { alarm } = b.engine;
            expect(alarm, name).toMatchObject({ ready, state: 'input', place: 3 });
            expect(alarm.look, name).toEqual({ bolt, pane: ready ? 0 : 1, dim: ready ? 0 : 0.7, roll: 0 });
            if (!ready) {
                tap(b.turn(9).rest());
                expect(alarm, name).toMatchObject({ place: 3, length: 0, state: 'input' });
                expect(b.took(), name).toEqual([]);
            }
        }
        // the icon of a door always blinks, that says nothing
        const blinks = (message: string): boolean => {
            const b = open(message);
            return Array.from({ length: 70 }, () => b.run(1 / 60).engine.alarm.dark).includes(true);
        };
        expect(blinks(DOOR)).toBe(false);
        expect(blinks(ARMING)).toBe(true);
    });
});

describe('alarm page: entering a code', () => {
    it('a press takes a digit, the plate sends code and action together', () => {
        const b = type(open(), '4711');
        expect(b.engine.alarm.length).toBe(4);
        expect(b.took()).toEqual([]);
        to(b, ALARM_PLATE).press().run(0.2);
        // on the plate the click waits for a second one
        expect(b.took()).toEqual([]);
        b.run(0.15);
        expect(b.took()).toEqual(['buttonPress2,tuer,U1,4711']);
        expect(b.engine.alarm).toMatchObject({ state: 'wait', length: 0, dots: 4 });
    });

    it('at most ten digits, the eleventh is refused', () => {
        const b = type(open(), '0123456789');
        expect(b.engine.alarm.length).toBe(10);
        to(b, 5).press().run(0.05);
        expect(b.engine.alarm.length).toBe(10);
        expect(b.engine.alarm.shake).toBeGreaterThan(0);
        tap(to(b.run(0.5), ALARM_PLATE));
        expect(sent(b)).toBe('U1,0123456789');
    });

    it('a double click deletes the last digit, on the plate as well and without sending', () => {
        const b = type(open(), '472').run(0.3);
        b.double().run(0.02);
        expect(b.engine.alarm.length).toBe(2);
        expect(b.engine.alarm.gone).toBeGreaterThan(0);
        b.run(1);
        // the same digit twice with a pause are two
        type(b, '11');
        expect(b.engine.alarm.length).toBe(4);
        to(b, ALARM_PLATE).double().run(0.6);
        expect(b.took()).toEqual([]);
        expect(b.engine.alarm.length).toBe(3);
        tap(b);
        expect(sent(b)).toBe('U1,471');
        const full = type(open(), '0123456789').run(0.3).double().run(0.5);
        expect(full.engine.alarm.length).toBe(9);
        const none = open().double().run(0.5);
        expect(none.engine.alarm).toMatchObject({ length: 0, state: 'input' });
    });

    it('a long press drops the code and goes one level back', () => {
        const b = type(open(), '93582');
        b.random = 0.85;
        b.hold().run(1);
        expect(b.engine).toMatchObject({ stateName: 'browse' });
        expect(b.engine.alarm).toMatchObject({ length: 0, place: 8 });
        expect(b.took()).toEqual([]);
        b.press().run(1);
        expect(b.engine).toMatchObject({ stateName: 'page', isAlarm: true });
        expect(b.engine.alarm.length).toBe(0);
        // the same with the key "back", and without a code
        type(b, '12').engine.longPressNow();
        b.run(1);
        expect(b.engine.stateName).toBe('browse');
        expect(b.engine.alarm.length).toBe(0);
        b.hold().run(1);
        expect(b.took()).toEqual(['sleepReached,cardAlarm']);
    });

    it('30 s without an input: the code is gone, the roller is closed', () => {
        const b = type(open(), '93582').run(29);
        expect(b.engine.alarm.length).toBe(5);
        b.run(1.5);
        expect(b.engine.alarm.length).toBe(0);
        const c = tap(to(type(open(OFF), '4711'), ALARM_PLATE));
        expect(c.engine.alarm.state).toBe('options');
        c.run(31);
        expect(c.engine.alarm).toMatchObject({ state: 'input', length: 0 });
        expect(c.took()).toEqual([]);
    });

    it('without a code: asked first, the second press sends', () => {
        const b = tap(to(open(), ALARM_PLATE));
        expect(b.engine.alarm.state).toBe('empty');
        expect(b.took()).toEqual([]);
        tap(b);
        expect(b.took()).toEqual(['buttonPress2,tuer,U1,']);
        // 3 s, turning or a double click lead back
        const c = tap(to(open(), ALARM_PLATE)).run(3);
        expect(c.engine.alarm.state).toBe('input');
        tap(c).turn(2).run(0.1);
        expect(c.engine.alarm.state).toBe('input');
        const d = tap(to(open(), ALARM_PLATE)).double().run(0.4);
        expect(d.engine.alarm.state).toBe('input');
        expect(d.took()).toEqual([]);
    });

    it('no code needed (field 31 = 0): the plate is at the top, the first press sends', () => {
        const b = open(line('nocode'));
        expect(b.engine.alarm.place).toBe(ALARM_PLATE);
        tap(b);
        expect(b.took()).toEqual(['buttonPress2,tuer,U1,']);
    });

    it('several actions: a roller with two ends, a long press leads back and the code stays', () => {
        const b = tap(to(type(open(OFF), '4711'), ALARM_PLATE));
        expect(b.engine.alarm).toMatchObject({ state: 'options', action: 0, length: 4 });
        expect(b.took()).toEqual([]);
        b.turn(-4).rest();
        expect(Math.abs(b.engine.alarm.action)).toBe(0);
        b.turn(3).rest();
        expect(b.engine.alarm.action).toBe(1);
        b.hold().run(0.3);
        expect(b.engine).toMatchObject({ stateName: 'page' });
        expect(b.engine.alarm).toMatchObject({ state: 'input', length: 4 });
        tap(b).turn(20).rest();
        expect(b.engine.alarm.action).toBe(3);
        tap(b);
        expect(b.took()).toEqual(['buttonPress2,alarm,A4,4711']);
    });
});

describe('alarm page: the answer', () => {
    const waiting = (message = DOOR): Bench => {
        const b = tap(to(type(open(message), '4711'), ALARM_PLATE));
        b.took();
        expect(b.engine.alarm.state).toBe('wait');
        return b;
    };

    it('field 32: wrong, then the lockout counts down from field 30', () => {
        const b = waiting().send(LOCKED).run(0.1);
        expect(b.engine.alarm).toMatchObject({ state: 'wrong', locked: true });
        b.run(1);
        expect(b.engine.alarm).toMatchObject({ state: 'input', ready: false });
        expect(Math.ceil(b.engine.alarm.rest)).toBe(4);
        // over here, but only the adapter lifts it
        b.run(5);
        expect(b.engine.alarm).toMatchObject({ rest: 0, locked: true, ready: false });
        b.send(DOOR).run(0.5);
        expect(b.engine.alarm).toMatchObject({ locked: false, ready: true, state: 'input' });
    });

    it('field 32: right, a door without a target opens and closes again', () => {
        const b = waiting()
            .send(change(DOOR, { 32: 'ok' }))
            .run(0.5);
        expect(b.engine.alarm).toMatchObject({ state: 'good', opened: true, opening: true });
        b.run(1);
        expect(b.engine.alarm).toMatchObject({ state: 'input', opened: false });
        // the alarm system says what was done
        const c = waiting(ARMED)
            .send(change(OFF, { 32: 'ok' }))
            .run(0.5);
        expect(c.engine.alarm).toMatchObject({ state: 'good', opened: false, sentText: 'Deaktivieren' });
        expect(c.engine.alarm.look.bolt).toBeGreaterThan(0.9);
    });

    it('a message without a result is no answer if the adapter fills the new fields', () => {
        // the lockout of another knob
        const b = waiting()
            .send(change(LOCKED, { 32: '' }))
            .run(0.5);
        expect(b.engine.alarm.state).toBe('wait');
        b.send(change(DOOR, { 32: 'ok' })).run(0.1);
        expect(b.engine.alarm.state).toBe('good');
    });

    it('an older adapter: a lockout means wrong, anything else right', () => {
        const locked = LOCKED.split('~').slice(0, 27).join('~');
        const b = waiting(OLD).send(locked).run(0.1);
        expect(b.engine.alarm).toMatchObject({ state: 'wrong' });
        expect(Math.ceil(b.engine.alarm.rest)).toBe(8);
        // the same message again names the whole time once more, the one here goes on
        b.run(3).send(locked).run(0.02);
        expect(Math.ceil(b.engine.alarm.rest)).toBe(5);
        const c = waiting(OLD).send(OLD).run(0.1);
        expect(c.engine.alarm.state).toBe('good');
    });

    it('no answer after 3 s, a late one still counts', () => {
        const b = waiting().run(3);
        expect(b.engine.alarm.state).toBe('silent');
        b.send(change(DOOR, { 32: 'ok' })).run(0.1);
        expect(b.engine.alarm.state).toBe('good');
        const c = waiting().run(5);
        expect(c.engine.alarm).toMatchObject({ state: 'input', length: 0 });
    });

    it('a door with a target: the next page is acknowledged at once and appears after 1.4 s', () => {
        const b = waiting().send('pageType~cardGrid').run(0.1);
        expect(b.engine.alarm).toMatchObject({ state: 'good', opened: true });
        expect(b.took()).toEqual(['renderCurrentPage,cardGrid']);
        b.send(GRID).run(1);
        expect(b.engine).toMatchObject({ isAlarm: true, changing: true });
        // a long press and a press do nothing, the page is on its way
        b.press().run(0.2);
        expect(b.took()).toEqual([]);
        b.run(0.5);
        expect(b.engine).toMatchObject({ isAlarm: false, stateName: 'page', title: 'Wohnen' });
        // the content comes late: the door stays open until then
        const c = waiting().send('pageType~cardGrid').run(2.5);
        expect(c.engine.alarm.state).toBe('good');
        c.send(GRID).run(0.5);
        expect(c.engine).toMatchObject({ isAlarm: false, title: 'Wohnen' });
        // another page of the same kind
        const d = waiting().send(TYPE, OFF).run(0.5);
        expect(d.engine).toMatchObject({ title: 'Haustür' });
        d.run(1.5);
        expect(d.engine).toMatchObject({ title: 'Alarmanlage', isAlarm: true });
        expect(d.engine.alarm).toMatchObject({ state: 'input', length: 0 });
    });

    it('screensaver and message do not wait, without an input the page changes at once', () => {
        const b = waiting()
            .send(...example('screensaver'))
            .run(0.6);
        expect(b.engine.stateName).toBe('saver');
        const c = waiting()
            .send(...example('popupNotify'))
            .run(0.5);
        expect(c.engine.stateName).toBe('note');
        const d = open().send('pageType~cardGrid', GRID).run(0.5);
        expect(d.engine).toMatchObject({ isAlarm: false, title: 'Wohnen' });
    });

    it('a new state while a code is entered: it stays, a lockout drops it', () => {
        const b = type(open(OFF), '47')
            .send(change(OFF, { 24: '65535' }))
            .run(0.2);
        expect(b.engine.alarm.length).toBe(2);
        // back from a message the adapter sends the page again
        b.send(TYPE, OFF).run(0.2);
        expect(b.engine.alarm.length).toBe(2);
        b.send(change(LOCKED, { 14: 'alarm', 32: '' })).run(0.2);
        expect(b.engine.alarm).toMatchObject({ length: 0, ready: false });
        // a lockout leaves the bolts as they were
        expect(b.engine.alarm.look.bolt).toBe(1);
    });
});

describe('alarm page: the ways to enter a code', () => {
    it('random: every new start is another digit, zero and safe always start at 0', () => {
        expect(ALARM_INPUTS).toEqual(['random', 'zero', 'safe']);
        const b = open();
        for (const [random, place] of [
            [0, 0],
            [0.72, 7],
            [0.9999, 9],
        ] as const) {
            b.random = random;
            b.hold().run(1).press().run(1);
            expect(b.engine.alarm.place).toBe(place);
        }
        expect(open(DOOR, 'zero').engine.alarm.place).toBe(0);
        expect(open(DOOR, 'safe').engine.alarm.place).toBe(0);
        const c = type(open(DOOR, 'zero'), '30');
        tap(to(c, ALARM_PLATE));
        expect(sent(c)).toBe('U1,30');
    });

    it('safe: turning back takes the digit over, the press takes the last one and sends', () => {
        const b = open(DOOR, 'safe');
        // to the left to 3: over the plate, 9, 8, ...
        b.turn(-24, 0.04).run(0.3);
        expect(b.engine.alarm).toMatchObject({ place: 3, length: 0 });
        // one or two steps of trembling do nothing
        b.turn(2, 0.04).turn(-2, 0.04);
        expect(b.engine.alarm.length).toBe(0);
        b.turn(3, 0.04);
        expect(b.engine.alarm.length).toBe(1);
        // to the right to 7, to the left to 2
        b.turn(9, 0.04).run(0.3).turn(-3, 0.04);
        expect(b.engine.alarm.length).toBe(2);
        b.turn(-12, 0.04).rest();
        expect(b.engine.alarm).toMatchObject({ place: 2, length: 2 });
        tap(b);
        expect(b.took()).toEqual(['buttonPress2,tuer,U1,372']);
    });

    it('safe: a place the wheel caught by itself is the turning point, the plate is no digit', () => {
        const b = open(DOOR, 'safe');
        // two steps too far, the wheel catches 5
        b.turn(14, 0.04).run(1.5);
        expect(b.engine.alarm.place).toBe(5);
        b.turn(-3, 0.04);
        expect(b.engine.alarm.length).toBe(1);
        // on to the left to the plate and back: nothing new
        b.turn(-12, 0.04).rest();
        expect(b.engine.alarm.place).toBe(0);
        b.turn(-3, 0.04).rest();
        expect(b.engine.alarm.place).toBe(ALARM_PLATE);
        b.turn(3, 0.04);
        expect(b.engine.alarm.length).toBe(1);
        // a press on the plate only sends
        b.turn(-3, 0.04).rest();
        const { length } = b.engine.alarm;
        b.hold().run(1);
        expect(length).toBe(2);
        const c = open(DOOR, 'safe');
        c.turn(12, 0.04).turn(-15, 0.04).rest();
        expect(c.engine.alarm).toMatchObject({ place: ALARM_PLATE, length: 1 });
        tap(c);
        expect(sent(c)).toBe('U1,4');
    });

    it('safe: the same digit twice is a whole turn on, a code that starts with 0 as well', () => {
        const b = open(DOOR, 'safe');
        b.turn(33, 0.03).run(0.3).turn(-33, 0.03).run(0.3).turn(6, 0.03).rest();
        tap(b);
        expect(sent(b)).toBe('U1,002');
    });

    it('safe: a double click deletes, the direction is free again; the eleventh digit is refused', () => {
        const b = open(DOOR, 'safe');
        b.turn(12, 0.04).turn(-6, 0.04).rest().double().run(0.5);
        expect(b.engine.alarm.length).toBe(0);
        expect(b.took()).toEqual([]);
        // free: the way on to 5 takes nothing over
        b.turn(9, 0.04).rest();
        expect(b.engine.alarm).toMatchObject({ length: 0, place: 5 });
        tap(b);
        expect(sent(b)).toBe('U1,5');
        const c = open(DOOR, 'safe');
        c.turn(6, 0.03);
        for (let i = 0; i < 10; i++) {
            c.turn(i % 2 ? 3 : -3, 0.03);
        }
        c.rest();
        expect(c.engine.alarm.length).toBe(10);
        tap(c);
        expect(c.took()).toEqual([]);
        tap(c);
        expect(sent(c)).toHaveLength('U1,'.length + 10);
    });

    it('another way drops a code that was started', () => {
        const b = type(open(), '47');
        b.engine.alarmInput = 'zero';
        b.run(1);
        expect(b.engine.alarm).toMatchObject({ length: 0, place: 0, input: 'zero' });
    });
});

describe('alarm page: the way knobCfg names (field 8)', () => {
    const cfg = (field: string): string => `knobCfg~0~30~~~0~0~0${field}`;
    function page(...before: string[]): Bench {
        const b = new Bench();
        b.engine.reset('0.0.25');
        b.send(...before, ...example('cardAlarm')).run(4);
        return b;
    }

    it('is the safe without knobCfg, without the field and with 2', () => {
        for (const before of [[], [cfg('')], [cfg('~')], [cfg('~2')]]) {
            expect(page(...before).engine.alarm, before.join()).toMatchObject({ input: 'safe', place: 0 });
        }
        expect(page(cfg('~1')).engine.alarm).toMatchObject({ input: 'zero', place: 0 });
        expect(page(cfg('~0')).engine.alarm.input).toBe('random');
    });

    it('drops a started code only when the way changes', () => {
        const b = page(cfg('~1'));
        type(b, '47');
        b.send(cfg('~1')).run(1);
        expect(b.engine.alarm.length).toBe(2);
        b.send(cfg('~2')).run(1);
        expect(b.engine.alarm).toMatchObject({ input: 'safe', length: 0, place: 0 });
        // a new start of the knob begins with the safe again
        b.send(cfg('~0')).run(1);
        b.engine.reset('0.0.25');
        expect(b.engine.alarm.input).toBe('safe');
    });

    it('does not count once the way was set by hand (`?alarmInput=` of the mock)', () => {
        const b = new Bench();
        b.engine.alarmInput = 'zero';
        b.engine.reset('0.0.25');
        b.send(cfg('~2'), ...example('cardAlarm')).run(4);
        expect(b.engine.alarm.input).toBe('zero');
    });
});

describe('alarm page: page selection, placeholder, secrecy', () => {
    it('has a placeholder of its own and can be passed and entered', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.hold().run(1).turn(2).run(0.1);
        b.send(TYPE).run(0.1);
        expect(b.engine).toMatchObject({ placeholder: 'alarm', loading: true });
        b.send(LOCKED).run(1);
        expect(b.engine).toMatchObject({ stateName: 'browse', isAlarm: true, isNotice: false, title: 'Haustür' });
        // it goes on counting there
        expect(b.engine.alarm.look).toMatchObject({ pane: 1, dim: 0.7 });
        b.send(DOOR).run(0.1);
        expect(b.engine.alarm.look).toEqual({ dim: 0, pane: 0, roll: 0, bolt: 0 });
        b.press().run(1);
        expect(b.engine.stateName).toBe('page');
    });

    it('left alone: screensaver, or the page rests dimmed; the code is gone both times', () => {
        const b = type(open(), '47').send('timeout~5').run(6);
        expect(b.engine.stateName).toBe('saver');
        expect(b.engine.alarm.length).toBe(0);
        const c = type(open().send('knobCfg~0~30~~~1', 'timeout~5'), '47').run(6);
        expect(c.engine).toMatchObject({ stateName: 'page', isAlarm: true, brightness: 19 });
        expect(c.engine.alarm.length).toBe(0);
    });

    it('the code shows nowhere but in its event', () => {
        const b = type(open(), '8406');
        const before = b.engine.signature;
        expect(before).not.toContain('8406');
        // another code of the same length is the same picture
        const c = type(open(), '1936');
        to(b, 2).run(2);
        to(c, 2).run(2);
        expect(c.engine.alarm.signature.replace(/true|false/g, '')).toBe(
            b.engine.alarm.signature.replace(/true|false/g, ''),
        );
        tap(to(b, ALARM_PLATE));
        expect(sent(b)).toBe('U1,8406');
        b.run(0.1);
        expect(b.log).toEqual([]);
        // nothing keeps it after it was sent, also not the stands in front of the last steps
        expect(JSON.stringify(b.engine)).not.toContain('8406');
    });

    it('any operation at any time: only the events of the page, never more than ten digits', () => {
        const pages = [DOOR, OFF, ARMED, ARMING, LOCKED, line('nocode'), line('triggered-disarm'), OLD];
        let seed = 7;
        const random = (n: number): number => {
            seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7f_ff_ff_ff;
            return (seed >>> 8) % n;
        };
        for (const input of ALARM_INPUTS) {
            const b = open(DOOR, input);
            const states = new Set<string>();
            for (let i = 0; i < 12_000; i++) {
                const z = random(100);
                if (z < 50) {
                    b.turn(i % 60 < 30 ? 1 : -1, 1 / 60);
                } else if (z < 60) {
                    b.rest().press();
                } else if (z < 64) {
                    b.double();
                } else if (z === 64) {
                    b.hold();
                } else if (z < 67) {
                    b.send(change(pages[random(pages.length)] ?? DOOR, { 32: ['', 'ok', 'fail'][random(3)] ?? '' }));
                } else if (z === 67) {
                    b.send(TYPE, pages[random(pages.length)] ?? DOOR);
                }
                b.run(random(3) ? 1 / 60 : 0.2);
                states.add(b.engine.alarm.state);
                expect(b.engine.alarm.length).toBeLessThanOrEqual(10);
            }
            expect([...states].sort()).toEqual(['empty', 'good', 'input', 'options', 'silent', 'wait', 'wrong']);
            for (const event of b.took()) {
                expect(event).toMatch(
                    /^(buttonPress2,(tuer|alarm),[UAD]\d,\d{0,10}|buttonPress2,(bSubNext|bSubPrev),button|renderCurrentPage,cardAlarm|sleepReached,cardAlarm|standby,.*|buttonPress2,screensaver,bExit,\d+|rotate,-?\d+)$/,
                );
            }
        }
    });

    it('every example is drawn by this page', () => {
        const names = EXAMPLES.filter(name => name.startsWith('cardAlarm'));
        expect(names).toHaveLength(10);
        for (const name of names) {
            expect(open(exampleLine(name, 'entityUpd')).engine, name).toMatchObject({ isAlarm: true });
        }
    });
});
