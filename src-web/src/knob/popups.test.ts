import { describe, expect, it } from 'vitest';
import type { PopupOption } from './popups';
import { clockMinutes, FanPopup, ShutterPopup, SliderPopup, TimerPopup } from './popups';
import { Bench, example, exampleLine } from './testing';

const GRID = exampleLine('cardGrid-6', 'entityUpd');
/** "select at once", focus never dropped */
const DIRECT = 'knobCfg~1~0~~~0';
const MANUAL = 'knobCfg~0~30~~~1';
/** acceleration of turning a value, focus first */
const accelerated = (a: number): string => `knobCfg~0~30~~~0~${a}`;
const LIGHT_PAGE = ['pageType~popupLight2~Stehlampe~12?0~\uE335', detail('popupPage-light')] as const;
const TIMER_PAGE = ['pageType~popupTimer~Eieruhr~13?0~\uE51A', detail('popupPage-timer')] as const;

function detail(name: string, id?: string): string {
    const line = exampleLine(name, 'entityUpdateDetail');
    return id === undefined ? line : line.replace(/^entityUpdateDetail~[^~]*/, `entityUpdateDetail~${id}`);
}

/** replaces single fields of a message, 1 = the first one behind the command */
function change(line: string, fields: Readonly<Record<number, string | number>>): string {
    const parts = line.split('~');
    for (const [n, value] of Object.entries(fields)) {
        parts[Number(n)] = String(value);
    }
    return parts.join('~');
}

/** a grid whose first entry has a type with a popup, entered */
function grid(type: string, ...before: string[]): Bench {
    const b = new Bench().toPage('cardGrid-6', ...before);
    b.send(GRID.replace('~light2~3?0~', `~${type}~3?0~`)).run(0.1);
    return b;
}

/** opens the popup of the first entry, filled with an example */
function open(type: string, name: string, ...before: string[]): Bench {
    const b = grid(type, ...before);
    if (type === 'fan' || type === 'number') {
        b.double();
    } else {
        b.press();
    }
    b.run(0.2).send(detail(name, '3?0')).run(0.5);
    return b;
}

function keys(b: Bench): string[] {
    return b.engine.popup?.options.map((o: PopupOption) => o.key) ?? [];
}

function top(b: Bench): string | undefined {
    return b.engine.popup?.option?.key;
}

/** turns to an option, 3 steps per place */
function select(b: Bench, key: string): Bench {
    const list = keys(b);
    b.turn(3 * (list.indexOf(key) - list.indexOf(top(b) ?? ''))).run(1.2);
    expect(top(b)).toBe(key);
    return b;
}

describe('knob popups: opening', () => {
    it.each([
        ['shutter', 'popupShutter'],
        ['shutter2', 'popupShutter2'],
        ['timer', 'popupTimer'],
    ])('a click on %s opens %s itself and asks for the content', (type, popup) => {
        const b = grid(type);
        b.press().run(0.1);
        expect(b.took()).toEqual([`pageOpenDetail,${popup},3?0`]);
        expect(b.engine).toMatchObject({ overlay: 'popup', stateName: type.replace('2', '') });
        // no answer: it closes
        b.run(2.5);
        expect(b.took()).toEqual([`buttonPress2,${popup},bExit`]);
        expect(b.engine.stateName).toBe('page');
    });

    it.each([
        ['fan', 'popupFan'],
        ['number', 'popupSlider'],
    ])('%s: a click is a button, a double click opens %s', (type, popup) => {
        const b = grid(type);
        b.press().run(0.2);
        expect(b.took()).toEqual([]);
        b.run(0.2);
        expect(b.took()).toEqual(['buttonPress2,3?0,button']);
        b.double().run(0.1);
        expect(b.took()).toEqual([`pageOpenDetail,${popup},3?0`]);
        // without a bit in the mask there is no popup and nothing to wait for
        const c = grid(type);
        c.send(GRID.replace('~light2~3?0~', `~${type}~3?0~`).replace(/~13$/, '~0')).run(0.1);
        c.press();
        expect(c.took()).toEqual(['buttonPress2,3?0,button']);
    });

    it('a selection opens the selection popup with a click, in a grid too; the adapter may open it as well', () => {
        const b = grid('input_sel');
        b.press().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupInSel,3?0']);
        expect(b.engine).toMatchObject({ overlay: 'popup', stateName: 'select' });
        b.run(0.5).hold();
        expect(b.took()).toEqual(['buttonPress2,popupInSel,bExit']);
        b.send('pageType~cardGrid', GRID.replace('~light2~3?0~', '~input_sel~3?0~')).run(1);
        expect(b.engine.stateName).toBe('page');
        // long press of an indicator: the adapter opens the popup, the knob asks for its content
        b.send('pageType~popupInSel~Szene~3?0~x').run(0.1);
        expect(b.took()).toEqual(['renderCurrentPage,cardGrid', 'pageOpenDetail,popupInSel,3?0']);
        expect(b.engine.stateName).toBe('select');
        // popupThermo still does not exist on a knob
        b.run(0.5).hold().run(0.5);
        b.took();
        b.send('pageType~popupThermo~x~3?0~x').run(0.1);
        expect(b.took()).toEqual(['buttonPress2,popupThermo,bExit']);
    });

    it('a long press closes it, back on the card the selection stays', () => {
        const b = grid('light2').send(GRID.replace('~switch~3?1~', '~shutter~3?1~'));
        b.turn(3).run(1.5);
        b.press().run(0.2).send(detail('popupShutter', '3?1')).run(0.5);
        b.took();
        b.hold().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,popupShutter,bExit']);
        b.send('pageType~cardGrid', GRID).run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', selected: 1 });
    });

    it('closes with bExit after the timeout, also with "screensaver only by hand"', () => {
        for (const cfg of ['knobCfg~0~5~~~0', MANUAL]) {
            const b = open('shutter', 'popupShutter', cfg);
            b.took();
            b.run(21);
            expect(b.took()).toEqual(['buttonPress2,popupShutter,bExit']);
        }
    });

    it('the long press of an indicator: its popup stands above the screensaver', () => {
        const b = new Bench().toSaver();
        b.turn(1).run(0.3);
        b.took();
        b.send('pageType~popupShutter~Rollo~1?10~x').run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupShutter,1?10']);
        b.send(detail('popupShutter', '1?10')).run(0.5);
        expect(b.engine).toMatchObject({ scene: 'saver', stateName: 'shutter', brightness: 100 });
        // also a timer: the number in front of the `?` is the one of the screensaver
        b.send('pageType~popupTimer~Uhr~1?11~x').run(0.1);
        expect(b.engine).toMatchObject({ scene: 'saver', stateName: 'timer', pagePopup: undefined });
    });
});

describe('knob popups: shutter', () => {
    const send = (name: string, fields: Readonly<Record<number, string | number>>): Bench => {
        const b = grid(name === 'popupShutter2' ? 'shutter2' : 'shutter');
        b.press()
            .run(0.1)
            .send(change(detail(name, '3?0'), fields))
            .run(0.5);
        b.took();
        return b;
    };

    it('starts with what it is not, "close" is one place counterclockwise', () => {
        expect(top(send('popupShutter', { 2: 100 }))).toBe('down');
        expect(top(send('popupShutter', { 2: 0 }))).toBe('up');
        expect(top(send('popupShutter', { 2: 51 }))).toBe('down');
        expect(top(send('popupShutter', { 2: 50 }))).toBe('up');
        // popupShutter2 reports the closed part
        expect(top(send('popupShutter2', { 2: 100 }))).toBe('up');
        expect(top(send('popupShutter2', { 2: 0 }))).toBe('down');
        // the shown number does not matter
        expect(top(send('popupShutter2', { 2: 49, 22: 0 }))).toBe('down');
        expect(top(send('popupShutter2', { 2: 50, 22: 0 }))).toBe('up');
        // "down" is missing: "up" takes its place
        expect(top(send('popupShutter', { 2: 100, 11: 'disable' }))).toBe('up');
        expect(top(send('popupShutter', { 2: 0, 9: 'disable' }))).toBe('down');
        const b = send('popupShutter', {});
        expect(keys(b)).toEqual(['down', 'position', 'up', 'stop', 'close']);
        b.turn(-3).run(1.2).press().run(0.2);
        expect(b.took()).toEqual(['buttonPress2,popupShutter,bExit']);
    });

    it('without a position (a lock) the lower button is selected, without it the next one above', () => {
        expect(top(send('popupShutter-nopos', {}))).toBe('down');
        expect(top(send('popupShutter-nopos', { 9: 'disable' }))).toBe('down');
        expect(top(send('popupShutter-nopos', { 10: 'disable' }))).toBe('down');
        // locked or without an icon: stop, then up
        expect(top(send('popupShutter-nopos', { 11: 'disable' }))).toBe('stop');
        expect(top(send('popupShutter-nopos', { 8: '' }))).toBe('stop');
        expect(top(send('popupShutter-nopos', { 10: 'disable', 11: 'disable' }))).toBe('up');
        const b = send('popupShutter-nopos', {});
        expect(keys(b)).toEqual(['down', 'up', 'stop', 'close']);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,3?0,down']);
    });

    it('after a press on "up" or "down" the selection runs to "stop", the second press stops', () => {
        for (const [open, key] of [
            [0, 'up'],
            [100, 'down'],
        ] as const) {
            const b = send('popupShutter', { 2: open });
            b.press().run(0.05);
            expect(b.took()).toEqual([`buttonPress2,3?0,${key}`]);
            // on its way: the press already counts for "stop"
            expect(top(b)).toBe('stop');
            expect(b.engine.popup?.ring.pos).not.toBe(b.engine.popup?.ring.target);
            b.run(1).press().run(0.5);
            expect(b.took()).toEqual(['buttonPress2,3?0,stop']);
            expect(top(b)).toBe('stop');
            expect(b.engine.popup?.level).toBe('options');
        }
        // the shorter way round: from "down" one place back
        const c = send('popupShutter2', { 2: 0 });
        expect(keys(c)).toEqual(['down', 'button1', 'button2', 'position', 'up', 'stop', 'close']);
        c.press().run(0.02);
        const ring = c.engine.popup?.ring ?? { target: 0, pos: 0 };
        expect(ring.target - ring.pos).toBeGreaterThan(-2);
        expect(ring.target - ring.pos).toBeLessThan(-1.5);
        c.run(1);
        expect(top(c)).toBe('stop');
    });

    it('nothing jumps without "stop", after the buttons of the slats and after an additional button', () => {
        const b = send('popupShutter', { 2: 0, 10: 'disable' });
        b.press().run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,up']);
        expect(top(b)).toBe('up');

        const c = select(send('popupShutter-tilt', { 19: 'disable' }), 'tilt');
        c.press().run(0.5);
        select(c, 'tiltOpen').press().run(1);
        expect(c.took()).toEqual(['buttonPress2,3?0,tiltOpen']);
        expect(top(c)).toBe('tiltOpen');
        select(c, 'tiltClose').press().run(1);
        expect(top(c)).toBe('tiltClose');

        const d = select(send('popupShutter2', {}), 'button1');
        d.press().run(1);
        expect(d.took()).toEqual(['buttonPress2,3?0,button1Press']);
        expect(top(d)).toBe('button1');
    });

    it('it drives before anybody touched something: the selection runs to "stop"', () => {
        const moved = change(detail('popupShutter', '3?0'), { 2: 55 });
        const b = send('popupShutter', { 2: 60 });
        expect(top(b)).toBe('down');
        // the same position again says nothing
        b.send(change(detail('popupShutter', '3?0'), { 2: 60 })).run(1);
        expect(top(b)).toBe('down');
        b.send(moved).run(1);
        expect(top(b)).toBe('stop');
        expect(b.engine.popup).toMatchObject({ drives: true });
        expect(b.took()).toEqual([]);

        // turned or pressed before: the selection is the one of the user
        const c = send('popupShutter', { 2: 60 });
        c.turn(3).run(1.2).turn(-3).run(1.2).send(moved).run(1);
        expect(top(c)).toBe('down');
        const d = select(send('popupShutter2', { 2: 40 }), 'button1');
        d.press()
            .run(0.5)
            .send(change(detail('popupShutter2', '3?0'), { 2: 45 }))
            .run(1);
        expect(top(d)).toBe('button1');
        // only the first change: afterwards it stays where it is turned to
        select(b, 'up')
            .send(change(moved, { 2: 50 }))
            .run(1);
        expect(top(b)).toBe('up');
    });

    it('turning only selects, a press sends', () => {
        const b = send('popupShutter', { 2: 0 });
        b.turn(3).run(1.2);
        expect(b.took()).toEqual([]);
        b.turn(-3).run(1.2).press().run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,up']);
        // it drives, then "up" is not released any more: it stays at the top but does nothing
        select(b, 'up')
            .send(change(detail('popupShutter', '3?0'), { 2: 40 }))
            .run(1);
        expect(top(b)).toBe('up');
        b.send(change(detail('popupShutter', '3?0'), { 2: 100, 9: 'disable' })).run(1);
        expect(b.engine.popup?.option).toMatchObject({ key: 'up', enabled: false });
        b.press().run(0.1);
        expect(b.took()).toEqual([]);
    });

    it('a locked option at the top keeps its place and its neighbors, afterwards it is gone', () => {
        const b = send('popupShutter2', { 2: 0 });
        expect(keys(b)).toEqual(['down', 'button1', 'button2', 'position', 'up', 'stop', 'close']);
        select(b, 'up');
        const locked = change(detail('popupShutter2', '3?0'), { 2: 0, 9: 'disable' });
        b.send(locked).run(0.5);
        expect(keys(b)).toEqual(['down', 'button1', 'button2', 'position', 'up', 'stop', 'close']);
        expect(b.engine.popup?.option).toMatchObject({ key: 'up', enabled: false });
        select(b, 'stop').send(locked).run(0.5);
        expect(keys(b)).toEqual(['down', 'button1', 'button2', 'position', 'stop', 'close']);
        // the first one is gone: "close" stays where it was
        b.send(change(locked, { 11: 'disable' })).run(0.5);
        expect(keys(b)).toEqual(['button1', 'button2', 'position', 'stop', 'close']);
        expect(top(b)).toBe('stop');
    });

    it('opened again while it drives it starts with stop', () => {
        const b = send('popupShutter', { 2: 60 });
        b.send(change(detail('popupShutter', '3?0'), { 2: 55 })).run(0.5);
        b.hold().run(0.3);
        b.send('pageType~cardGrid', GRID.replace('~light2~3?0~', '~shutter~3?0~')).run(0.5);
        b.press()
            .run(0.1)
            .send(change(detail('popupShutter', '3?0'), { 2: 52 }))
            .run(0.5);
        expect(top(b)).toBe('stop');
        expect(keys(b)).toEqual(['stop', 'down', 'position', 'up', 'close']);
    });

    it('opened again later another position says nothing, it can be hours old', () => {
        const again = (b: Bench, wait: number, position: number): Bench => {
            b.hold().run(0.3);
            b.send('pageType~cardGrid', GRID.replace('~light2~3?0~', '~shutter~3?0~')).run(wait);
            b.press()
                .run(0.1)
                .send(change(detail('popupShutter', '3?0'), { 2: position }))
                .run(0.5);
            return b;
        };
        const b = again(send('popupShutter', { 2: 60 }), 0.5, 20);
        expect(top(b)).toBe('up');
        expect(b.engine.popup).toMatchObject({ drives: false });
        // 3 s after the last change it stands
        b.send(change(detail('popupShutter', '3?0'), { 2: 25 })).run(0.5);
        expect(b.engine.popup).toMatchObject({ drives: true });
        again(b, 3, 30);
        expect(top(b)).toBe('up');
        expect(b.engine.popup).toMatchObject({ drives: false });
        // it drives, but "stop" is locked: the position decides
        b.send(change(detail('popupShutter', '3?0'), { 2: 35 })).run(0.5);
        b.hold().run(0.3);
        b.send('pageType~cardGrid', GRID.replace('~light2~3?0~', '~shutter~3?0~')).run(0.5);
        b.press()
            .run(0.1)
            .send(change(detail('popupShutter', '3?0'), { 2: 60, 10: 'disable' }))
            .run(0.5);
        expect(top(b)).toBe('down');
    });

    it('the position is a target that only the next click sends, in the sense it came', () => {
        const b = select(send('popupShutter', { 2: 72 }), 'position');
        b.press().run(0.5);
        expect(b.engine.popup).toMatchObject({ level: 'adjust', target: 72 });
        // the arc follows the wheel: 4 steps are 8.9 %, the target is the nearest multiple of five
        b.turn(-4).run(1);
        expect(b.took()).toEqual([]);
        expect(b.engine.popup).toMatchObject({ target: 65 });
        b.press().run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,positionSlider,65']);
        expect(b.engine.popup).toMatchObject({ level: 'options', sent: 65 });
        expect(top(b)).toBe('position');

        // field 2 = 25 closed, shown as 75 open
        const c = select(send('popupShutter2', { 2: 25 }), 'position');
        c.press().run(0.5).turn(2).rest().press().run(0.5);
        expect(c.took()).toEqual(['buttonPress2,3?0,positionSlider,20']);
        // field 22 = 0: the closed part itself is shown
        const d = select(send('popupShutter2', { 2: 25, 22: 0 }), 'position');
        expect(d.engine.popup).toMatchObject({ position: 25, open: 75 });
        d.press().run(0.5).turn(2).rest().press().run(0.5);
        expect(d.took()).toEqual(['buttonPress2,3?0,positionSlider,30']);
    });

    it('a long press or 10 s without a turn drop the target', () => {
        const b = select(send('popupShutter', {}), 'position');
        b.press().run(0.5).turn(4).rest().hold().run(0.2);
        expect(b.engine.popup?.level).toBe('options');
        b.press().run(0.5).turn(4).run(9);
        expect(b.engine.popup?.level).toBe('adjust');
        b.run(1.5);
        expect(b.engine.popup?.level).toBe('options');
        expect(b.took()).toEqual([]);
    });

    it('slats: a value is set like the position, without one the buttons open', () => {
        const b = select(send('popupShutter-tilt', {}), 'tilt');
        b.press().run(0.5).turn(2).rest().press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,tiltSlider,35']);

        const c = select(send('popupShutter-tilt', { 19: 'disable' }), 'tilt');
        c.press().run(0.5);
        expect(keys(c)).toEqual(['tiltStop', 'tiltOpen', 'tiltClose', 'close']);
        select(c, 'tiltOpen').press().run(0.1);
        expect(c.took()).toEqual(['buttonPress2,3?0,tiltOpen']);
        c.hold().run(0.3);
        expect(top(c)).toBe('tilt');
        expect(c.took()).toEqual([]);
        // neither of them: no option
        const d = send('popupShutter-tilt', { 16: 'disable', 17: 'disable', 18: 'disable', 19: 'disable' });
        expect(keys(d)).not.toContain('tilt');
    });

    it('additional buttons act at once, a locked one does not exist', () => {
        const b = send('popupShutter2', {});
        expect(keys(b)).toEqual(['down', 'button1', 'button2', 'position', 'up', 'stop', 'close']);
        select(b, 'button2').press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,3?0,button2Press']);
        expect(b.engine.popup).toBeInstanceOf(ShutterPopup);
    });
});

describe('knob popups: picture of a shutter', () => {
    const AWNING = '\uFB86';
    const shown = (b: Bench): string | undefined =>
        b.engine.popup instanceof ShutterPopup ? b.engine.popup.cover : undefined;
    const part = (b: Bench): number => (b.engine.popup instanceof ShutterPopup ? b.engine.popup.openShown : -1);

    it('the icon of the entry or field 5 decides, never the ones of the additional buttons', () => {
        const b = open('shutter2', 'popupShutter2');
        b.send(change(detail('popupShutter2', '3?0'), { 12: AWNING })).run(0.1);
        expect(shown(b)).toBe('shutter');
        const c = grid('shutter');
        c.press()
            .run(0.1)
            .send(change(detail('popupShutter', '3?0'), { 5: AWNING }))
            .run(0.1);
        expect(shown(c)).toBe('awning');
        // it stays when the closed one has the default icon
        c.send(change(detail('popupShutter', '3?0'), { 5: '\uF11B' })).run(0.1);
        expect(shown(c)).toBe('awning');
        // entry of a grid, indicator; a font suffix does not count
        const d = grid('shutter2');
        d.send(GRID.replace(/~light2~3\?0~./, `~shutter2~3?0~${AWNING}¬1`))
            .run(0.1)
            .press()
            .run(0.1);
        expect(shown(d)).toBe('awning');
        const e = new Bench().toSaver();
        e.send('pageType~popupShutter2~Garage~1?9~\uE6D9').run(0.1);
        expect(shown(e)).toBe('gate');
    });

    it('glides to a new position; without one the locked direction tells where it stands', () => {
        const b = open('shutter', 'popupShutter');
        b.send(change(detail('popupShutter', '3?0'), { 2: 20 })).run(0.1);
        expect(part(b)).toBeGreaterThan(0.25);
        b.run(0.6);
        expect(part(b)).toBeCloseTo(0.2, 1);
        for (const [fields, stands] of [
            [{}, 0.5],
            [{ 9: 'disable' }, 1],
            [{ 11: 'disable' }, 0],
        ] as const) {
            const c = grid('shutter');
            c.press()
                .run(0.1)
                .send(change(detail('popupShutter-nopos', '3?0'), fields))
                .run(0.1);
            expect(part(c)).toBe(stands);
        }
    });
});

describe('knob popups: timer', () => {
    it('a step is a minute, sent 0.5 s after the last one', () => {
        const b = open('timer', 'popupTimer');
        b.took();
        b.turn(3).run(0.3);
        expect(b.took()).toEqual([]);
        b.run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-start,00:8:0']);
        b.turn(-20, 0.01).run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-start,00:0:0']);
    });

    it('press, press starts: the time always goes first', () => {
        const b = open('timer', 'popupTimer');
        b.took();
        b.turn(1).rest().press().run(0.2);
        expect(keys(b)).toEqual(['begin', 'clear', 'time', 'close']);
        b.press().run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-start,00:6:0', 'buttonPress2,3?0,timer-begin']);
        b.send(change(detail('popupTimer-run', '3?0'), { 5: 5, 6: 59 })).run(0.5);
        expect(top(b)).toBe('pause');
        expect(b.engine.popup).toMatchObject({ runs: true, hasValue: false });
    });

    it('the option "time" sets minutes, then seconds', () => {
        const b = open('timer', 'popupTimer');
        b.press().run(0.5);
        b.took();
        select(b, 'time').press().run(0.3).turn(1).rest().press().run(0.02).turn(-15).rest().press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-start,00:6:45']);
        expect(b.engine.popup).toMatchObject({ level: 'options', minutes: 6, seconds: 45 });
        // 0:00 cannot be started, the time is asked for
        const c = open('timer', 'popupTimer');
        c.send(change(detail('popupTimer', '3?0'), { 5: 0 })).run(0.3);
        c.took();
        c.press().run(0.3).press().run(0.3);
        expect(c.engine.popup).toMatchObject({ level: 'adjust', part: 'minutes' });
        expect(c.took()).toEqual([]);
    });

    it('running: turning selects, it stays open as long as messages come', () => {
        const b = open('timer', 'popupTimer-run');
        b.took();
        // the main function first, whatever the order of the fields is
        expect(keys(b)).toEqual(['pause', 'finish', 'clear', 'close']);
        b.turn(6).run(1.2);
        expect(top(b)).toBe('clear');
        for (let s = 59; s > 0; s--) {
            b.send(change(detail('popupTimer-run', '3?0'), { 6: s })).run(1);
        }
        expect(b.engine.stateName).toBe('timer');
        expect(top(b)).toBe('clear');
        expect(b.took()).toEqual([]);
        b.run(21);
        expect(b.took()).toEqual(['buttonPress2,popupTimer,bExit']);
    });

    it('over: only "finish", turning does nothing, the press confirms and closes', () => {
        const b = open('timer', 'popupTimer-run');
        const [, , over = ''] = example('popupTimer-run').filter(l => l.startsWith('entityUpdateDetail'));
        b.send(change(over, { 1: '3?0' }));
        b.took();
        // a press that was meant for "pause" does not hit it
        b.press().run(0.5);
        expect(b.took()).toEqual([]);
        expect(keys(b)).toEqual(['finish']);
        b.turn(6).run(1.2);
        expect(top(b)).toBe('finish');
        b.press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-finish', 'buttonPress2,popupTimer,bExit']);
        expect(b.engine.popup).toBeInstanceOf(TimerPopup);
    });
});

describe('knob popups: "ready at" of a timer', () => {
    const RUN = detail('popupTimer-run', '3?0');
    const left = (b: Bench, minutes: number, seconds: number, fields: Record<number, string | number> = {}): Bench =>
        b.send(change(RUN, { 5: minutes, 6: seconds, ...fields })).run(0.2);
    const end = (b: Bench): number | undefined =>
        b.engine.popup instanceof TimerPopup ? b.engine.popup.finishAt : undefined;
    /** a timer that runs somewhere else, opened with 12:41 left */
    const running = (clock = '17:29'): Bench => {
        const b = grid('timer', `time~${clock}`);
        b.press().run(0.2);
        return left(b, 12, 41);
    };

    it('reads the clock as 24 hours only', () => {
        expect(clockMinutes('17:29')).toBe(1049);
        expect(clockMinutes('7:05')).toBe(425);
        expect(clockMinutes('00:00')).toBe(0);
        for (const clock of ['--:--', '', '5:29 PM', '05:29 AM', '24:00', '12:60', '12:3:4', '1230']) {
            expect(clockMinutes(clock)).toBe(-1);
        }
    });

    it('only after less time was left twice in a row: time of the knob plus the rest, rounded to the minute', () => {
        const b = running();
        expect(end(b)).toBeUndefined();
        left(b, 12, 40);
        expect(end(b)).toBeUndefined();
        // the same time again is no step
        left(b, 12, 40);
        expect(end(b)).toBeUndefined();
        left(b, 12, 39);
        // 17:29 + 12:39 = 17:41:39
        expect(end(b)).toBe(17 * 60 + 42);
        // over midnight
        const c = running('23:55');
        left(c, 12, 40);
        left(c, 12, 39);
        expect(end(c)).toBe(8);
    });

    it('stays while the new end is not more than a minute away', () => {
        const b = running();
        left(b, 12, 40);
        left(b, 12, 35);
        expect(end(b)).toBe(17 * 60 + 42);
        // the clock has no seconds: 17:30 + 12:34 would be 17:43
        b.send('time~17:30');
        left(b, 12, 34);
        expect(end(b)).toBe(17 * 60 + 42);
        // a minute earlier stays as well
        b.send('time~17:28');
        left(b, 12, 33);
        expect(end(b)).toBe(17 * 60 + 42);
        b.send('time~17:32');
        left(b, 12, 32);
        expect(end(b)).toBe(17 * 60 + 45);
    });

    it('never for a stopwatch, an alarm, a timer that can be set or one that is over', () => {
        // counts up
        const b = running();
        left(b, 12, 42);
        left(b, 12, 43);
        left(b, 12, 44);
        expect(end(b)).toBeUndefined();
        // stands
        const c = running();
        left(c, 12, 41);
        left(c, 12, 41);
        expect(end(c)).toBeUndefined();
        // more time again: it starts anew
        const d = running();
        left(d, 12, 40);
        left(d, 12, 39);
        expect(end(d)).toBeDefined();
        left(d, 12, 50);
        expect(end(d)).toBeUndefined();
        left(d, 12, 49);
        expect(end(d)).toBeUndefined();
        left(d, 12, 48);
        expect(end(d)).toBe(17 * 60 + 42);
        // field 7 = 1: it can be set
        left(d, 12, 47, { 7: 1 });
        expect(end(d)).toBeUndefined();
        left(d, 12, 46);
        expect(end(d)).toBeUndefined();
        left(d, 12, 45);
        expect(end(d)).toBeDefined();
        // over
        left(d, 0, 0);
        expect(d.engine.popup).toMatchObject({ over: true, finishAt: undefined });
    });

    it('not without a time of 24 hours', () => {
        for (const clock of ['5:29 PM', '--:--']) {
            const b = running(clock);
            left(b, 12, 40);
            left(b, 12, 39);
            expect(end(b)).toBeUndefined();
            b.send('time~17:29').run(0.1);
            expect(end(b)).toBe(17 * 60 + 42);
            b.send(`time~${clock}`).run(0.1);
            expect(end(b)).toBeUndefined();
        }
    });

    it('at once for a timer that was started here', () => {
        const b = open('timer', 'popupTimer', 'time~17:29');
        expect(end(b)).toBeUndefined();
        b.press().run(0.2).press().run(0.2);
        expect(b.took().at(-1)).toBe('buttonPress2,3?0,timer-begin');
        left(b, 4, 59);
        expect(end(b)).toBe(17 * 60 + 34);
        // paused: it can be set again
        b.send(change(detail('popupTimer', '3?0'), { 5: 4, 6: 50 })).run(0.2);
        expect(end(b)).toBeUndefined();
    });

    it('the countdown is known again when the same timer is opened again', () => {
        const b = running();
        left(b, 12, 40);
        left(b, 12, 39);
        b.hold().run(0.3);
        b.send('pageType~cardGrid', GRID.replace('~light2~3?0~', '~timer~3?0~')).run(0.5);
        b.press().run(0.2);
        left(b, 12, 38);
        expect(end(b)).toBe(17 * 60 + 42);
    });
});

describe('knob popups: fan', () => {
    it('the arc follows the wheel, the level changes half way, below 1 it is off, turning up sends the level first', () => {
        const b = open('fan', 'popupFan');
        b.took();
        // 270 degrees for 3 levels: a level is 15 steps. 7 steps are not yet half a level, the arc runs along
        b.turn(7).run(0.3);
        expect(b.took()).toEqual([]);
        expect(b.engine.popup).toMatchObject({ speed: 2 });
        expect((b.engine.popup as FanPopup).partShown).toBeGreaterThan(0.8);
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,number-set,3']);
        // 0.6 s after the last step the arc glides on to the level
        expect((b.engine.popup as FanPopup).partShown).toBeLessThan(1);
        b.run(1);
        expect((b.engine.popup as FanPopup).partShown).toBe(1);
        b.turn(-8).run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,number-set,2']);
        b.turn(-23).run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,number-set,1', 'buttonPress2,3?0,OnOff,0']);
        b.turn(1).run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,number-set,1', 'buttonPress2,3?0,OnOff,1']);
    });

    it('more than ten levels go in steps of 5', () => {
        const b = open('fan', 'popupFan-100');
        b.took();
        // the first step switches on at 5, the next two are 4.4 of 100: 9.4 is nearer to 10
        b.turn(3).run(0.6);
        expect(b.took().at(0)).toBe('buttonPress2,3?0,number-set,5');
        expect(b.engine.popup).toMatchObject({ speed: 10, on: true, fine: true });
        b.turn(45).run(0.6);
        expect(b.engine.popup).toMatchObject({ speed: 100 });
    });

    it('every mode is an option, the event carries its number', () => {
        const b = open('fan', 'popupFan');
        b.press().run(0.8);
        b.took();
        expect(keys(b)).toEqual(['power', 'mode0', 'mode1', 'mode2', 'close']);
        select(b, 'mode1').press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,3?0,mode-preset_modes,1']);
        expect(b.engine.popup).toMatchObject({ mode: 'Nacht' });
        // the old value that is reported once more does not count
        b.send(detail('popupFan', '3?0')).run(1);
        expect(b.engine.popup).toMatchObject({ mode: 'Nacht' });
        b.run(3);
        expect(b.engine.popup).toMatchObject({ mode: 'Auto' });
    });

    it('press, press switches and is back at the level', () => {
        const b = open('fan', 'popupFan');
        b.took();
        b.press().run(0.2).press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,0']);
        expect(b.engine.popup?.level).toBe('value');
        expect(b.engine.popup).toBeInstanceOf(FanPopup);
    });
});

describe('knob popups: slider', () => {
    it('a single one: the arc follows the wheel on the grid of field +7, a press offers to close', () => {
        const b = open('number', 'popupSlider');
        b.took();
        // 270 degrees for 0 to 100: a step is 2.22
        b.turn(1).run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,positionSlider1,37']);
        b.press().run(0.5);
        expect(keys(b)).toEqual(['close']);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,popupSlider,bExit']);
    });

    it('three: a press selects which one is set, the last value of each is sent', () => {
        const b = open('number', 'popupSlider-3');
        b.took();
        b.turn(3, 0.02).rest().press().run(0.2);
        expect(keys(b)).toEqual(['slider1', 'slider2', 'slider3', 'close']);
        // the second one has a grid of 5 for -50 to 50: two steps are 4.4, nearer to -15 than to -10
        select(b, 'slider2').press().run(0.3).turn(-2).run(0.5);
        expect(b.took()).toEqual([
            'buttonPress2,3?0,positionSlider1,37',
            'buttonPress2,3?0,positionSlider1,42',
            'buttonPress2,3?0,positionSlider2,-15',
        ]);
        b.press().run(0.5);
        expect(top(b)).toBe('slider2');
        b.hold().run(0.2);
        expect(b.engine.popup?.level).toBe('value');
        b.hold().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,popupSlider,bExit']);
    });

    it('sends whole numbers only and stays within its limits', () => {
        const b = grid('number');
        b.double().run(0.1);
        const line = change(detail('popupSlider', '3?0'), { 5: '20.4', 6: 16, 7: 22, 9: '0.5' });
        b.send(line).run(0.5);
        b.took();
        // 16 to 22 on 270 degrees: a level is 7.5 steps
        b.turn(30).run(0.5);
        expect(b.took()).toEqual(['buttonPress2,3?0,positionSlider1,21', 'buttonPress2,3?0,positionSlider1,22']);
        expect(b.engine.popup).toBeInstanceOf(SliderPopup);
    });

    it('"select at once": starts with the options, the value is one of them', () => {
        const b = open('number', 'popupSlider', DIRECT);
        b.took();
        // with two options "close" stands in front
        expect(keys(b)).toEqual(['close', 'slider1']);
        expect(top(b)).toBe('slider1');
        b.press().run(0.3).turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,positionSlider1,37']);
        b.hold().run(0.2);
        expect(b.engine.popup?.level).toBe('options');
        const c = open('fan', 'popupFan', DIRECT);
        expect(keys(c)).toEqual(['power', 'level', 'mode0', 'mode1', 'mode2', 'close']);
    });
});

describe('knob: a popup as a page', () => {
    /** the lamp is the page the panel stands at */
    function lampPage(...before: string[]): Bench {
        const b = new Bench().toPage('cardGrid-6', ...before);
        b.send(...LIGHT_PAGE).run(0.6);
        return b;
    }

    it('the adapter opens it: entered at once, its content is requested like the one of a popup', () => {
        const b = lampPage();
        expect(b.took()).toEqual(['pageOpenDetail,popupLight,12?0']);
        expect(b.engine).toMatchObject({
            stateName: 'light',
            pagePopup: 'light',
            level: 'brightness',
            title: 'Stehlampe',
        });
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,12?0,brightnessSlider,77']);
    });

    it('a long press leads to the page before, shown in the page selection', () => {
        const b = lampPage();
        b.press().run(0.5);
        b.took();
        b.hold().run(0.2);
        expect(b.took()).toEqual([]);
        b.hold().run(0.2);
        expect(b.took()).toEqual(['buttonPress2,popupLight,bExit']);
        // until the other page is there it stays and sends nothing
        b.turn(5).rest().press().run(0.5);
        expect(b.took()).toEqual([]);
        expect(b.engine.stateName).toBe('light');
        b.send('pageType~cardGrid').run(0.2);
        expect(b.engine.stateName).toBe('light');
        b.send(GRID).run(1);
        expect(b.engine).toMatchObject({ stateName: 'browse', title: 'Wohnen', pagePopup: undefined });
        expect(b.took()).toEqual(['renderCurrentPage,cardGrid']);
    });

    it('without an answer it works again after 3 s', () => {
        const b = lampPage();
        b.hold().run(3.2);
        b.took();
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,12?0,brightnessSlider,77']);
        // a jump later on is no answer: entered
        b.send('pageType~cardGrid', GRID).run(1);
        expect(b.engine.stateName).toBe('page');
    });

    it('its content is requested again until it comes', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send(LIGHT_PAGE[0]).run(4.5);
        const ask = 'pageOpenDetail,popupLight,12?0';
        expect(b.took()).toEqual([ask, ask, ask]);
        expect(b.engine.stateName).toBe('light');
        b.send(LIGHT_PAGE[1]).run(5);
        expect(b.took()).toEqual([]);
    });

    it('the timeout leads to the screensaver, with the type of the page', () => {
        const b = lampPage();
        b.took();
        b.run(21);
        expect(b.took()).toEqual(['sleepReached,popupLight2']);
        b.send(...example('screensaver')).run(1);
        expect(b.engine).toMatchObject({ stateName: 'saver', pagePopup: undefined });
    });

    it('"screensaver only by hand": it stays and dims, turning in the dark dims the lamp, a press only wakes', () => {
        const b = lampPage(MANUAL);
        b.press().run(0.5);
        b.took();
        b.run(21);
        expect(b.took()).toEqual(['standby,popupLight2,1,15']);
        expect(b.engine).toMatchObject({ stateName: 'light', level: 'brightness', brightness: 19 });
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['standby,popupLight2,0,80', 'buttonPress2,12?0,brightnessSlider,77']);
        b.run(21);
        b.took();
        b.press().run(0.5);
        expect(b.took()).toEqual(['standby,popupLight2,0,80']);
        expect(b.engine.level).toBe('brightness');
    });

    it('is the first page after the start, asking again until it is filled', () => {
        for (const cfg of ['knobCfg~0~30~~~0', 'knobCfg~1~0~~~1']) {
            const b = new Bench();
            b.engine.reset('0.0.9');
            b.send(cfg, 'timeout~20', LIGHT_PAGE[0]).run(2.5);
            expect(b.took().filter(e => e.startsWith('pageOpenDetail'))).toHaveLength(2);
            expect(b.engine.stateName).toBe('start');
            b.send(LIGHT_PAGE[1]).run(4);
            expect(b.engine).toMatchObject({ stateName: 'light', pagePopup: 'light', level: 'brightness' });
        }
    });

    it('a message stands above it, then it is there again without a new start', () => {
        const b = lampPage();
        b.press().run(0.5);
        b.send('pageType~popupNotify', detail('popupNotify')).run(1);
        // new content while it is covered must not move the buttons
        const at = b.engine.ring.target;
        b.send(change(LIGHT_PAGE[1], { 5: 20, 7: 'disable' })).run(0.2);
        expect(b.engine.stateName).toBe('note');
        expect(b.engine.ring.target).toBe(at);
        b.took();
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
        expect(b.engine.stateName).toBe('light');
        b.send(...LIGHT_PAGE).run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'light', level: 'options', pagePopup: 'light' });
    });

    it('an indicator leads to it from the screensaver; a popup of a grid is replaced', () => {
        const b = new Bench().toSaver();
        b.turn(1)
            .send(...LIGHT_PAGE)
            .run(1);
        expect(b.engine).toMatchObject({ scene: 'page', stateName: 'light', pagePopup: 'light' });
        const c = open('shutter', 'popupShutter');
        c.send(...LIGHT_PAGE).run(1);
        expect(c.engine).toMatchObject({ stateName: 'light', pagePopup: 'light' });
        c.send(...TIMER_PAGE).run(1);
        expect(c.engine).toMatchObject({ stateName: 'timer', pagePopup: 'popup' });
    });

    it('a timer as a page: a running one stays, over it waits for "finish" and the page remains', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send(...TIMER_PAGE).run(1);
        b.took();
        const run = detail('popupTimer-run', '13?0');
        for (let s = 40; s > 0; s--) {
            b.send(change(run, { 6: s })).run(1);
        }
        expect(b.engine.stateName).toBe('timer');
        const [, , over = ''] = example('popupTimer-run').filter(l => l.startsWith('entityUpdateDetail'));
        b.send(change(over, { 1: '13?0' })).run(0.5);
        b.press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,13?0,timer-finish']);
        b.send(TIMER_PAGE[1]).run(21);
        expect(b.took()).toEqual(['sleepReached,popupTimer']);
    });

    it('in the dark turning sets only a timer that stands', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.send(...TIMER_PAGE).run(21);
        b.took();
        b.turn(1).run(0.6);
        expect(b.took()).toEqual(['standby,popupTimer,0,80', 'buttonPress2,13?0,timer-start,00:6:0']);
        b.run(21);
        expect(b.took()).toEqual(['standby,popupTimer,1,15']);
        // one that runs: the step only wakes
        b.send(detail('popupTimer-run', '13?0')).run(0.5);
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['standby,popupTimer,0,80']);
        expect(top(b)).toBe('pause');
    });

    it('like the HMI: every message of a timer starts the timeout again, its end wakes nothing', () => {
        const run = detail('popupTimer-run', '13?0');
        const [, , over = ''] = example('popupTimer-run').filter(l => l.startsWith('entityUpdateDetail'));
        // "screensaver only by hand": a running timer keeps the display bright
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.send(...TIMER_PAGE).run(1);
        b.took();
        for (let s = 40; s > 0; s--) {
            b.send(change(run, { 6: s })).run(1);
        }
        expect(b.took()).toEqual([]);
        // over: the adapter is silent, the time runs out
        b.send(change(over, { 1: '13?0' })).run(19);
        expect(b.took()).toEqual([]);
        b.run(2);
        expect(b.took()).toEqual(['standby,popupTimer,1,15']);
        // a display that is dark stays dark, whatever the timer reports
        b.send(change(run, { 6: 30 })).run(1);
        b.send(change(run, { 6: 29 })).run(1);
        b.send(change(over, { 1: '13?0' })).run(5);
        expect(b.took()).toEqual([]);
        expect(b.engine).toMatchObject({ dimmed: true, stateName: 'timer' });

        // as a popup: a message of a timer that can be set counts as well
        const c = open('timer', 'popupTimer');
        c.took();
        for (let s = 0; s < 3; s++) {
            c.run(15).send(detail('popupTimer', '3?0'));
        }
        expect(c.took()).toEqual([]);
        // the end does not keep it open longer than the timeout
        c.send(change(over, { 1: '3?0' })).run(19);
        expect(c.took()).toEqual([]);
        c.run(2);
        expect(c.took()).toEqual(['buttonPress2,popupTimer,bExit']);
    });
});

describe('knob popups: acceleration of turning a value', () => {
    it('slider: off by default (the arc follows the wheel), with 50 two steps at 30 per second, slowly exactly back', () => {
        const b = open('number', 'popupSlider');
        const value = (): number | undefined => (b.engine.popup as SliderPopup).shown?.value;
        // without acceleration 4 steps are 8.9 of 100, however fast
        b.turn(4, 1 / 30).run(0.5);
        expect(value()).toBe(44);
        b.send(accelerated(50)).run(0.5);
        expect(b.engine.popup).toMatchObject({ level: 'value' });
        expect(value()).toBe(44);
        // with acceleration a step is a level
        b.turn(-4, 1 / 30).run(0.5);
        expect(value()).toBe(44 - 1 - 3 * 2);
        b.turn(7, 0.1).run(0.5);
        expect(value()).toBe(44);
        expect(b.took().at(-1)).toBe('buttonPress2,3?0,positionSlider1,44');
    });

    it('slider: the limits are met exactly', () => {
        const b = grid('number', accelerated(100));
        b.double().run(0.1);
        b.send(change(detail('popupSlider', '3?0'), { 5: 20, 6: 16, 7: 22, 9: 1 })).run(0.5);
        b.took();
        b.turn(4, 1 / 60).run(0.5);
        expect(b.took().at(-1)).toBe('buttonPress2,3?0,positionSlider1,22');
        b.turn(-4, 1 / 60).run(0.5);
        expect(b.took().at(-1)).toBe('buttonPress2,3?0,positionSlider1,16');
    });

    it('fan: switching on is one step, switching off ends the turn', () => {
        const b = open('fan', 'popupFan', accelerated(100));
        expect(b.engine.popup).toMatchObject({ on: true, speed: 2 });
        b.took();
        // 60 steps per second at 100 are 11 steps each: the first one after the pause goes to 1, the next one is "off"
        b.turn(-3, 1 / 60);
        expect(b.engine.popup).toMatchObject({ on: false });
        // still fast: the step that switches on is a single one, the next one reaches the highest level
        b.turn(1, 1 / 60);
        expect(b.engine.popup).toMatchObject({ on: true, speed: 1 });
        b.turn(1, 1 / 60).run(0.5);
        expect(b.engine.popup).toMatchObject({ on: true, speed: 3 });
        // the switch waits 200 ms for the last value: "off" never left
        expect(b.took()).toEqual([
            'buttonPress2,3?0,number-set,1',
            'buttonPress2,3?0,number-set,3',
            'buttonPress2,3?0,OnOff,1',
        ]);
    });

    it('timer: minutes and seconds, the options never', () => {
        const b = open('timer', 'popupTimer', accelerated(50));
        b.took();
        b.turn(3, 1 / 30).run(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,timer-start,00:10:0']);
        b.press().run(0.5);
        const slow = open('timer', 'popupTimer', accelerated(50));
        slow.turn(5, 0.3).run(0.5).press().run(0.5);
        expect(keys(b)).toEqual(keys(slow));
        b.turn(6, 1 / 60).run(1.5);
        slow.turn(6, 0.1).run(1.5);
        expect(top(b)).toBe(top(slow));
    });

    it('shutter: the target stays on the grid of five', () => {
        const b = select(open('shutter', 'popupShutter', accelerated(50)), 'position');
        b.send(change(detail('popupShutter', '3?0'), { 2: 72 })).run(0.3);
        b.press().run(0.5);
        expect(b.engine.popup).toMatchObject({ level: 'adjust', target: 72 });
        b.turn(-3, 1 / 30);
        expect(b.engine.popup).toMatchObject({ target: 70 - 5 * 4 });
        b.run(0.5).turn(12, 1 / 60);
        expect(b.engine.popup).toMatchObject({ target: 100 });
    });
});
