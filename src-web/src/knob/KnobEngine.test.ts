import { describe, expect, it } from 'vitest';
import { knobPageListPayloads } from '../../../src/lib/types/knob';
import { colorWheelValue } from './KnobEngine';
import { tenthsText } from './messages';
import { Bench, example, exampleLine, EXAMPLES, LARGE_NOTE, WEATHER_MAIN } from './testing';

const GRID = exampleLine('cardGrid-6', 'entityUpd');
const LIGHT = exampleLine('popupLight', 'entityUpdateDetail');
const NOTE = ['pageType~popupNotify', exampleLine('popupNotify', 'entityUpdateDetail')] as const;
const CFG = exampleLine('cfg', 'knobCfg');
const LONG_NOTE = exampleLine('popupNotify-long', 'entityUpdateDetail');
/** another page of the adapter with entries of its own */
const OTHER = GRID.replace('Wohnen', 'Küche').replaceAll('~3?', '~4?');
/** "select at once", focus never dropped, automatic screensaver */
const DIRECT = 'knobCfg~1~0~~~0';
/** acceleration 50 */
const ACCELERATED = 'knobCfg~0~30~~~0~50';
/** the grid with two targets on the left: previous page and page above */
const DOUBLE = GRID.replace(/bSubPrev~.~65535~/, 'bUp~\uE730:\uE736~65504:65535~');

/** the light popup of the first entry, filled by the adapter */
function openLight(b: Bench, detail = LIGHT): Bench {
    b.double().run(0.3).send(detail).run(0.5);
    return b;
}

describe('KnobEngine: start', () => {
    it('reports model and version, the start screen stays until there is content', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        expect(b.took()).toEqual(['startup,1,knob,0.0.9']);
        expect(example('startup')).toEqual(['event,startup,1,knob,0.0.9']);
        b.run(20);
        expect(b.engine.stateName).toBe('start');
        expect(b.engine.startPhase).toBe(2);
        b.press().run(0.5);
        expect(b.engine.infoFade).toBe(1);
        expect(b.took()).toEqual([]);
    });

    it('shows three texts of 0.75 s, then what the adapter sent last', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        b.send(...example('screensaver')).run(0.1);
        const seen: number[] = [];
        for (let i = 0; i < 3; i++) {
            seen.push(b.engine.ready);
            b.run(0.75);
        }
        expect(seen).toEqual([0, 1, 2]);
        b.run(0.2);
        expect(b.engine.stateName).toBe('saver');
    });

    it('acknowledges every command with its number, also unknown ones, and pages with renderCurrentPage', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        b.took();
        ['timeout~20', 'nonsense~1', 'pageType~cardGrid', GRID, 'pageType~screensaver5'].forEach((m, i) =>
            b.engine.dispatch(m, i),
        );
        // `Done` at once, the page only when its picture is drawn
        expect(b.acks).toEqual([0, 1, 2, 3, 4]);
        expect(b.took()).toEqual(['standby,screensaver5,1,20']);
        b.engine.drawn();
        expect(b.took()).toEqual(['renderCurrentPage,cardGrid', 'renderCurrentPage,screensaver5']);
        expect(b.log).toEqual(['nonsense not handled']);
    });

    it('a browser in the background draws nothing and reports a page after 300 ms all the same', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.drawing = false;
        b.send('pageType~cardGrid').run(0.25);
        expect(b.took()).toEqual([]);
        b.run(0.1);
        expect(b.took()).toEqual(['renderCurrentPage,cardGrid']);
    });

    it('speaks German, English only if the texts of the adapter are', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        expect(b.engine.language).toBe('de');
        b.send(CFG);
        expect(b.engine.language).toBe('de');
        b.send('knobCfg~0~30~~On?Off?Close?White?Color?Saturation?Brightness?Not available here?No answer');
        expect(b.engine.language).toBe('en');
        b.send('knobCfg~0~30~~');
        expect(b.engine.language).toBe('en');
    });

    it('pageStartup leads back to the start screen and is answered every time', () => {
        const b = new Bench().toSaver();
        b.send('pageType~pageStartup').run(0.1);
        expect(b.engine.stateName).toBe('start');
        b.send('pageType~pageStartup');
        expect(b.took()).toEqual(['startup,1,knob,0.0.9', 'startup,1,knob,0.0.9']);
    });

    it('takes every example without an error', () => {
        for (const name of EXAMPLES.filter(n => !['events', 'pageList-events', 'rotate', 'startup'].includes(n))) {
            const b = new Bench();
            b.engine.reset('0.0.9');
            b.send(...example(name)).run(4);
            expect(b.log, name).toEqual([]);
        }
    });
});

describe('KnobEngine: screensaver', () => {
    it('starts at the main icon and turns 3 steps per entry', () => {
        const b = new Bench().toSaver();
        b.send(WEATHER_MAIN);
        expect(b.engine.items[0]).toMatchObject({ name: 'Haus', value: '20,8°C' });
        expect(b.engine.items).toHaveLength(13);
        expect(b.engine.selected).toBe(0);
        b.turn(3).run(1.5);
        expect(b.engine.items[b.engine.selected]?.name).toBe('Außen');
        b.turn(1).run(1.5);
        expect(b.engine.selected).toBe(1);
        b.run(10);
        expect(b.engine.selected).toBe(0);
    });

    it('sends the sum of the steps at most every 250 ms, right is positive', () => {
        const b = new Bench().toSaver();
        b.turn(12, 0.05).run(0.5);
        const events = b.took();
        expect(events.length).toBeLessThanOrEqual(3);
        expect(events.every(e => /^rotate,\d+$/.test(e))).toBe(true);
        expect(events.reduce((sum, e) => sum + Number(e.split(',')[1]), 0)).toBe(12);
        b.turn(-3, 0.01).run(1);
        expect(b.took()).toEqual(['rotate,-3']);
        // back and forth cancels out, 0 is never sent
        b.turn(1, 0.01).turn(-1, 0.01).run(1);
        expect(b.took()).toEqual([]);
    });

    it('every press is sent with its count, 1 = the display was still dimmed; the adapter decides', () => {
        const b = new Bench().toSaver();
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
        expect(b.engine).toMatchObject({ stateName: 'saver', brightness: 100 });
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        b.send('pageType~cardGrid').run(0.3);
        expect(b.engine).toMatchObject({ stateName: 'browse', loading: true, placeholder: 'grid' });
        b.send(GRID).run(1);
        expect(b.engine).toMatchObject({ stateName: 'browse', loading: false, title: 'Wohnen' });
    });

    it('counts a turn that wakes as the first one, a long press only brightens and counts', () => {
        const b = new Bench().toSaver();
        b.turn(3).run(1.5);
        b.took();
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        const c = new Bench().toSaver();
        c.hold().run(0.5);
        expect(c.took()).toEqual([]);
        expect(c.engine.brightness).toBe(100);
        c.press();
        expect(c.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        // dimmed again it starts from the beginning, with the main icon at the top
        c.turn(6).run(22);
        expect(c.engine.selected).toBe(0);
        c.took();
        c.press();
        expect(c.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
    });

    it('a press on an indicator goes to the adapter and the screensaver stays', () => {
        const b = new Bench().toSaver();
        // main icon, 5 entries, then indicator 1
        b.turn(18).run(1.5);
        b.took();
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,1?8,button,2']);
        b.run(0.5).press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,1?8,button,3']);
        expect(b.engine.stateName).toBe('saver');
        // one without an action leaves: the page starts in the page selection
        b.send('pageType~cardGrid').run(0.2).send(GRID).run(1);
        expect(b.engine.stateName).toBe('browse');
    });

    it('a double click counts only where the mask has a bit', () => {
        const b = new Bench().toSaver();
        b.turn(24).run(1.5);
        b.took();
        expect(b.engine.items[b.engine.selected]?.id).toBe('1?10');
        b.press().run(0.2);
        expect(b.took()).toEqual([]);
        b.run(0.2);
        expect(b.took()).toEqual(['buttonPress2,1?10,button,2']);
        b.double().run(0.5);
        expect(b.took()).toEqual(['buttonPress3,1?10,button,4']);
    });

    it('stays when the adapter sends the screensaver again while it is being left', () => {
        const b = new Bench().toSaver();
        b.turn(1).rest().press().run(0.1);
        b.send('pageType~cardGrid').run(0.02);
        b.send(...example('screensaver')).run(1);
        expect(b.engine).toMatchObject({ stateName: 'saver', loading: false });
    });

    it('a jump from the adapter enters the page', () => {
        const b = new Bench().toSaver();
        b.send('pageType~cardGrid', GRID).run(1);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.enter).toBe(0);
    });

    it('is dimmed until it is touched and again after the timeout', () => {
        const b = new Bench().toSaver();
        expect(b.engine.brightness).toBe(19);
        b.turn(1);
        expect(b.engine.brightness).toBe(100);
        b.run(19);
        expect(b.engine.brightness).toBe(100);
        b.took();
        b.run(2);
        expect(b.engine.brightness).toBe(19);
        expect(b.took()).toEqual(['standby,screensaver5,1,15']);
        b.send('dimmode~30~80~0~65535');
        expect(b.took()).toEqual(['standby,screensaver5,1,30']);
    });

    it('a dark display: the press that wakes is sent as the first one, a turn wakes as well', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535');
        b.took();
        expect(b.engine.brightness).toBe(0);
        b.press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
        expect(b.engine.brightness).toBe(100);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
    });

    it('goes on without a favorit and a main icon, there is always a way out', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        const fields = exampleLine('screensaver', 'weatherUpdate').split('~');
        fields.fill('', 1, 7).fill('', 81);
        b.send('pageType~screensaver5', fields.join('~')).run(4);
        expect(b.engine.items).toHaveLength(13);
        b.took();
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
    });

    it('a dark display: a long press wakes, counts and sends nothing, the next press already leaves', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535', exampleLine('notify', 'notify')).run(1);
        b.took();
        b.hold().run(0.5);
        expect(b.took()).toEqual([]);
        expect(b.engine).toMatchObject({ stateName: 'news', brightness: 100 });
        b.press().run(0.6);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        expect(b.engine.stateName).toBe('saver');
    });

    it('a step that slips right before the button closes is none: the press wakes and is the first one', () => {
        for (const standby of [0, 15]) {
            const b = new Bench().toSaver();
            b.send(`dimmode~${standby}~80~0~65535`);
            b.took();
            b.turn(1, 0.02).press().run(0.5);
            expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
            // one that was meant wakes, the press is the second one
            const c = new Bench().toSaver();
            c.send(`dimmode~${standby}~80~0~65535`);
            c.took();
            c.turn(1, 0.02).rest().press().run(0.5);
            expect(c.took()).toEqual(['rotate,1', 'buttonPress2,screensaver,bExit,2']);
        }
        // one that slips while the button is down changes nothing
        const b = new Bench().toSaver();
        b.engine.key(true);
        b.turn(1, 0.02);
        b.engine.key(false);
        b.run(0.5);
        expect(b.took().filter(e => e.startsWith('buttonPress2'))).toEqual(['buttonPress2,screensaver,bExit,1']);
    });

    it('blinks the clock on field 7 of statusUpdate', () => {
        const b = new Bench().toSaver();
        b.send('statusUpdate~~~~~~~1').run(0.1);
        expect(b.engine.clockRed).toBe(true);
        b.run(0.5);
        expect(b.engine.clockRed).toBe(false);
        b.run(0.5).send('statusUpdate~~~~~~').run(0.02);
        expect(b.engine.clockRed).toBe(false);
    });
});

describe('KnobEngine: headline', () => {
    it('is shown on the screensaver, a press removes it without triggering an entry', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        b.send(...example('notify')).run(4.5);
        b.took();
        expect(b.engine.stateName).toBe('news');
        b.turn(6).run(0.5);
        expect(b.took()).toEqual([]);
        b.press().run(0.6);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        expect(b.engine.stateName).toBe('saver');
    });

    it('goes when the adapter sends empty texts', () => {
        const b = new Bench();
        b.engine.reset('0.0.9');
        b.send(...example('notify'))
            .run(4.5)
            .send('notify~~')
            .run(0.6);
        expect(b.engine.stateName).toBe('saver');
    });

    it('on a dark display the press that wakes leaves the headline', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535', exampleLine('notify', 'notify')).run(1);
        b.took();
        b.press().run(0.6);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,1']);
        expect(b.engine.stateName).toBe('news');
        b.press().run(0.6);
        expect(b.took()).toEqual(['buttonPress2,screensaver,bExit,2']);
        expect(b.engine.stateName).toBe('saver');
    });

    it('turning wakes, pages the text and sends nothing', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535', exampleLine('notify', 'notify')).run(1);
        b.took();
        b.turn(1);
        expect(b.took()).toEqual([]);
        expect(b.engine.brightness).toBe(100);
    });
});

describe('KnobEngine: page selection', () => {
    /** page selection of a grid */
    function selection(content = GRID, ...before: string[]): Bench {
        const b = new Bench().toPage('cardGrid-6', ...before);
        b.send(content).hold().run(1);
        expect(b.took()).toEqual([]);
        expect(b.engine.stateName).toBe('browse');
        return b;
    }

    it('browses with the second step, a single one is dropped after a second', () => {
        const b = selection();
        b.turn(1).run(1.2).turn(1).run(1.2);
        expect(b.took()).toEqual([]);
        b.turn(2);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        const c = selection();
        c.turn(-2);
        expect(c.took()).toEqual(['buttonPress2,bSubPrev,button']);
    });

    it('has only one request on its way and counts the other steps', () => {
        const b = selection();
        b.turn(8, 0.02);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        // one page back again: two are left
        b.turn(-2, 0.02);
        b.send('pageType~cardGrid', OTHER).run(0.1);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button', 'renderCurrentPage,cardGrid']);
        b.send('pageType~cardGrid', OTHER).run(0.1);
        b.send('pageType~cardGrid', OTHER).run(1);
        expect(b.took().filter(e => e.startsWith('buttonPress2'))).toEqual(['buttonPress2,bSubNext,button']);
        expect(b.engine.loading).toBe(false);
    });

    it('shows the placeholder of the type and remembers a press until the content is there', () => {
        const b = selection();
        b.turn(2).run(0.05);
        expect(b.engine.placeholder).toBeUndefined();
        b.send('pageType~cardThermo2').run(0.05);
        expect(b.engine.placeholder).toBe('thermo');
        b.press().run(0.4);
        b.took();
        b.send(exampleLine('cardThermo2', 'entityUpd')).run(1);
        expect(b.engine.stateName).toBe('page');
        expect(b.engine.isThermo).toBe(true);
        expect(b.took()).toEqual([]);
    });

    it('keeps the old page when no answer comes for 3 s, but waits once the type is there', () => {
        const b = selection();
        b.turn(2).run(2.8);
        expect(b.engine.loading).toBe(true);
        b.run(0.5);
        expect(b.engine).toMatchObject({ loading: false, title: 'Wohnen', hintText: 'noAnswer' });
        b.took();
        b.turn(2);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        b.send('pageType~cardGrid').run(5);
        expect(b.engine.loading).toBe(true);
        b.send(OTHER).run(0.5);
        expect(b.engine.title).toBe('Küche');
        expect(b.engine.stateName).toBe('browse');
    });

    it('does nothing without a target', () => {
        const b = new Bench().toPage('cardGrid-gap');
        b.hold().run(1);
        b.turn(2).run(0.2);
        expect(b.took()).toEqual([]);
        expect(b.engine.canBrowse(1)).toBe(false);
        b.turn(-2);
        expect(b.took()).toEqual(['buttonPress2,bUp,button']);
    });

    it('a long press always goes to the screensaver', () => {
        for (const content of [GRID, DOUBLE, exampleLine('cardGrid-gap', 'entityUpd')]) {
            const b = selection(content);
            b.hold();
            expect(b.took()).toEqual(['sleepReached,cardGrid']);
        }
    });

    it('a card the knob cannot show can only be passed', () => {
        const b = selection();
        b.turn(2).send('pageType~cardPower', GRID.replace('Wohnen', 'Energie')).run(1);
        b.took();
        expect(b.engine).toMatchObject({ isNotice: true, title: 'Energie' });
        b.press().run(0.5);
        expect(b.engine.stateName).toBe('browse');
        b.turn(2);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        // reached by a jump it is shown there as well, never entered
        const c = new Bench().toPage('cardGrid-6');
        c.send('pageType~cardThermo', GRID).run(1);
        expect(c.engine).toMatchObject({ isNotice: true, stateName: 'browse' });
    });

    it('without a second target a click enters at once', () => {
        const b = selection();
        expect(b.engine.hasSecondTarget).toBe(false);
        b.press();
        expect(b.engine.stateName).toBe('page');
    });

    it('two targets: a double click switches, turning takes the one that counts', () => {
        const b = selection(DOUBLE);
        expect(b.engine.hasSecondTarget).toBe(true);
        b.double().run(0.3);
        expect(b.engine).toMatchObject({ second: true, stateName: 'browse', secondFade: 1 });
        // the other direction has one target and keeps it
        b.turn(2);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);

        const c = selection(DOUBLE);
        c.double().run(0.3).turn(-2);
        expect(c.took()).toEqual(['buttonPress3,bUp,button']);
        // after the page change the first ones count again
        c.send('pageType~cardGrid', DOUBLE).run(0.5);
        expect(c.engine.second).toBe(false);
        c.took();
        c.turn(-2);
        expect(c.took()).toEqual(['buttonPress2,bUp,button']);
    });

    it('two targets: a second double click, entering and the focus timeout bring the first ones back', () => {
        const b = selection(DOUBLE, 'knobCfg~0~5~~');
        b.double().run(0.3).double().run(0.3);
        expect(b.engine.second).toBe(false);
        b.double().run(4.5);
        expect(b.engine.second).toBe(true);
        b.run(1);
        expect(b.engine.second).toBe(false);
        b.double().run(0.3);
        // the click waits here for a second one
        b.press().run(0.2);
        expect(b.engine.stateName).toBe('browse');
        b.run(0.2);
        expect(b.engine).toMatchObject({ stateName: 'page', second: false });
    });

    it('two targets: switching drops a started step, an update of the page keeps the choice', () => {
        const b = selection(DOUBLE);
        b.turn(-1).rest().double().turn(-1).run(0.1);
        expect(b.took()).toEqual([]);
        b.send(DOUBLE.replace('Decke', 'Lampe')).run(0.1);
        expect(b.engine.second).toBe(true);
        b.send(GRID).run(0.1);
        expect(b.engine).toMatchObject({ second: false, hasSecondTarget: false });
    });
});

describe('KnobEngine: grid', () => {
    it('starts entered after a jump and turns 3 steps per entry', () => {
        const b = new Bench().toPage('cardGrid-6');
        expect(b.engine.stateName).toBe('page');
        b.turn(3).run(1.5);
        expect(b.engine.selected).toBe(1);
        b.turn(-6).run(1.5);
        expect(b.engine.selected).toBe(5);
        expect(b.took()).toEqual([]);
    });

    it('sends a click at once where a second one means nothing', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(3).run(1.5);
        b.press();
        expect(b.took()).toEqual(['buttonPress2,3?1,button']);
        // two clicks are two clicks
        b.double();
        expect(b.took()).toEqual(['buttonPress2,3?1,button', 'buttonPress2,3?1,button']);
    });

    it('waits 300 ms where the mask has a bit, the double click replaces the click', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(9).run(1.5);
        b.press().run(0.25);
        expect(b.took()).toEqual([]);
        b.run(0.1);
        expect(b.took()).toEqual(['buttonPress2,3?3,button']);
        b.double().run(0.5);
        expect(b.took()).toEqual(['buttonPress3,3?3,button']);
    });

    it('one step slips while pressing, the second one is a turn', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(3).run(1.5);
        b.engine.key(true);
        b.turn(1);
        b.engine.key(false);
        expect(b.took()).toEqual(['buttonPress2,3?1,button']);
        b.run(1.5);
        b.engine.key(true);
        b.turn(2);
        b.engine.key(false);
        expect(b.took()).toEqual([]);
    });

    it('no event about an entry between pageType and content', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(3).run(1.5).send('pageType~cardGrid').run(0.02);
        b.took();
        for (let i = 0; i < 5; i++) {
            b.press().run(0.05);
        }
        expect(b.took()).toEqual([]);
        b.send(OTHER).run(1);
        b.press().run(0.4);
        expect(b.took()).toEqual(['buttonPress2,4?0,button']);
    });

    it('an update keeps the selection at its entry', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(15).run(1.5);
        b.send(GRID.replace('~21,5°C', '~22,0°C')).run(0.1);
        expect(b.engine.items[b.engine.selected]).toMatchObject({ id: '3?5', value: '22,0°C' });
        expect(b.engine.stateName).toBe('page');
    });

    it('asks for the screensaver after the timeout', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.run(21);
        expect(b.took()).toEqual(['sleepReached,cardGrid']);
        expect(b.engine.stateName).toBe('saver');
    });

    it('timeout 0 = never', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send('timeout~0').run(200);
        expect(b.engine.stateName).toBe('page');
    });
});

describe('KnobEngine: thermostat', () => {
    it('turning sets the target, sent 0.8 s after the last step', () => {
        const b = new Bench().toPage('cardThermo2');
        // the arc follows the wheel: 252 degrees for 15 to 30 degrees, a step is 0.36 degrees on the grid of 0.5
        b.turn(3, 0.1);
        expect(b.engine.heatSet).toBe(225);
        b.run(0.6);
        expect(b.took()).toEqual([]);
        b.run(0.3);
        expect(b.took()).toEqual(['buttonPress2,bad,tempUpd,225']);
        // an old value that comes after it does not win
        b.send(exampleLine('cardThermo2', 'entityUpd')).run(0.1);
        expect(b.engine.heatSet).toBe(225);
        b.run(2.6);
        expect(b.engine.heatSet).toBe(215);
    });

    it('brings an odd value onto the grid and stays within the limits', () => {
        const b = new Bench().toPage('cardThermo2');
        b.send(exampleLine('cardThermo2', 'entityUpd').replace('bad~215', 'bad~213'));
        b.turn(1);
        expect(b.engine.heatSet).toBe(215);
        b.turn(-20);
        expect(b.engine.heatSet).toBe(150);
    });

    it('a press focuses the entries, a long one gives the target back', () => {
        const b = new Bench().toPage('cardThermo2');
        b.press().run(0.5);
        expect(b.engine.heatFocus).toBe(true);
        b.turn(6).run(1.5).press();
        expect(b.took()).toEqual(['buttonPress2,bad?2,button']);
        b.run(0.5).hold();
        expect(b.engine).toMatchObject({ heatFocus: false, stateName: 'page' });
        b.run(0.5).hold();
        expect(b.engine.stateName).toBe('browse');
    });

    it('drops the focus after the time of knobCfg', () => {
        const b = new Bench().toPage('cardThermo2', 'knobCfg~0~5~~');
        b.press().run(4.8);
        expect(b.engine.heatFocus).toBe(true);
        b.run(0.5);
        expect(b.engine.heatFocus).toBe(false);
        const c = new Bench().toPage('cardThermo2', 'knobCfg~0~0~~');
        c.press().run(19);
        expect(c.engine.heatFocus).toBe(true);
    });

    it('"select at once": starts focused, the target is the first entry', () => {
        const b = new Bench().toPage('cardThermo2', DIRECT);
        expect(b.engine.heatFocus).toBe(true);
        expect(b.engine.items).toHaveLength(9);
        expect(b.engine.items[0]?.name).toBe(`${tenthsText(215)} °C`);
        b.press().run(0.3).turn(1);
        expect(b.engine).toMatchObject({ heatFocus: false, heatSet: 220 });
        b.run(1);
        expect(b.took()).toEqual(['buttonPress2,bad,tempUpd,220']);
        b.press().run(0.3).turn(3).run(1.5).press();
        expect(b.took()).toEqual(['buttonPress2,bad?0,button']);
        b.run(0.5).hold();
        expect(b.engine.stateName).toBe('browse');
    });

    it('with acceleration fast turning takes several steps of the grid, selecting never', () => {
        const b = new Bench().toPage('cardThermo2', ACCELERATED);
        b.turn(3, 1 / 30);
        expect(b.engine.heatSet).toBe(215 + 5 * (1 + 2 + 2));
        b.run(1.5).turn(-5, 0.1);
        expect(b.engine.heatSet).toBe(215);
        // the ring of the entries: one step is one step
        b.run(1.5).press().run(0.3);
        expect(b.engine.heatFocus).toBe(true);
        const slow = new Bench().toPage('cardThermo2', ACCELERATED);
        slow.press().run(0.3);
        b.turn(6, 1 / 60).run(1.5);
        slow.turn(6, 0.1).run(1.5);
        expect(b.engine.selected).toBe(slow.engine.selected);
    });

    it('switched off turning changes nothing', () => {
        const b = new Bench().toPage('cardThermo2-off');
        b.turn(5).run(1.5);
        expect(b.took()).toEqual([]);
        expect(b.engine.heatSet).toBe(215);
    });

    it('sends the last target before leaving the page', () => {
        const b = new Bench().toPage('cardThermo2');
        b.turn(1).rest().hold().run(0.05).turn(2);
        expect(b.took()).toEqual(['buttonPress2,bad,tempUpd,220', 'buttonPress2,bSubNext,button']);
    });
});

describe('KnobEngine: light popup', () => {
    it('opens with a double click and asks for its content', () => {
        const b = new Bench().toPage('cardGrid-6', CFG);
        b.double().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupLight,3?0']);
        expect(b.engine).toMatchObject({ stateName: 'light', level: 'brightness', lamp: { ready: false, on: true } });
        b.send(LIGHT).run(0.3);
        expect(b.engine.lamp).toMatchObject({ ready: true, value: 75, warm: 42, canColor: true, canWhite: true });
    });

    it('closes itself when no content comes', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.double().run(2.5);
        expect(b.took()).toEqual(['pageOpenDetail,popupLight,3?0', 'buttonPress2,popupLight,bExit']);
        expect(b.engine.stateName).toBe('page');
    });

    it('turning sets the brightness: at once, at most every 250 ms, the last value always', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.took();
        b.turn(10, 0.05);
        const during = b.took();
        // the ring follows the wheel: 270 degrees for 0 to 100 %, a step is 2.22 %
        expect(during[0]).toBe('buttonPress2,3?0,brightnessSlider,77');
        expect(during.length).toBeLessThanOrEqual(3);
        b.run(0.5);
        expect([...during, ...b.took()].at(-1)).toBe('buttonPress2,3?0,brightnessSlider,97');
    });

    it('without acceleration every step is 6 degrees of the ring, however fast', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.turn(-4, 1 / 60);
        // 4 steps of 2.22 %
        expect(b.engine.lamp.value).toBe(66);
    });

    it('with acceleration fast turning takes bigger steps, the first step after a pause counts once', () => {
        const b = openLight(new Bench().toPage('cardGrid-6', ACCELERATED));
        // 60 steps per second at 50: three at once
        b.turn(-4, 1 / 60);
        expect(b.engine.lamp.value).toBe(75 - 1 - 3 * 3);
        b.run(0.5).turn(10, 0.1);
        expect(b.engine.lamp.value).toBe(75);
    });

    it('knobCfg while the popup is open only brings the values', () => {
        const b = openLight(new Bench().toPage('cardGrid-6', CFG));
        b.turn(-4, 1 / 60).run(0.5);
        b.took();
        b.send(ACCELERATED).run(0.2);
        expect(b.took()).toEqual([]);
        expect(b.engine).toMatchObject({ stateName: 'light', level: 'brightness', lamp: { ready: true, value: 66 } });
        b.run(0.3).turn(-3, 1 / 30);
        // 30 steps per second at 50: two at once, a step is a level
        expect(b.engine.lamp.value).toBe(66 - 1 - 2 * 2);
        // without the field it is off again: the ring follows the wheel, 4 steps of 2.22 %
        b.run(0.5)
            .send(CFG.split('~').slice(0, 6).join('~'))
            .turn(4, 1 / 60);
        expect(b.engine.lamp.value).toBe(70);
    });

    it('below 1 % it is off, turning up starts at 1 %: value first, then the switch', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'), LIGHT.replace('~1~75~', '~1~2~'));
        b.took();
        b.turn(-2).run(0.6);
        // a step is 2.22 %: the first one already leads below 1 %
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,0']);
        expect(b.engine.lamp.on).toBe(false);
        b.turn(-1).run(0.4);
        expect(b.took()).toEqual([]);
        b.turn(1);
        expect(b.took()).toEqual(['buttonPress2,3?0,brightnessSlider,1']);
        b.run(0.1);
        expect(b.took()).toEqual([]);
        b.run(0.2);
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,1']);
    });

    it('options: switch, white, color, close', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.took();
        b.press().run(0.8);
        expect(b.engine.lampOptions).toEqual(['power', 'white', 'color', 'close']);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,0']);
        expect(b.engine.level).toBe('options');
        b.press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,1']);
        b.turn(3).run(1.5).press().run(0.3);
        expect(b.engine).toMatchObject({ level: 'adjust', adjust: 'white' });
        b.turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,colorTempSlider,44']);
        b.press().run(0.3).turn(9).run(1.5).press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupLight,bExit']);
        expect(b.engine.stateName).toBe('page');
    });

    it('press, press switches and is back at the brightness', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.took();
        b.press().run(0.35).press().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,OnOff,0']);
        expect(b.engine.level).toBe('brightness');
    });

    it('the color wheel turns with the knob, a click goes on to the saturation', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'), LIGHT.replace('~64000~', '~63488~'));
        b.press().run(0.8).turn(6).run(1.5).press().run(0.3);
        b.took();
        expect(b.engine).toMatchObject({ adjust: 'hue', lamp: { hue: 0, saturation: 1 } });
        b.turn(20).run(0.5);
        expect(b.took().at(-1)).toBe(`buttonPress2,3?0,colorWheel,${colorWheelValue(120, 1)}`);
        // with acceleration the wheel still goes 6 degrees per step of the value: 1 + 2 + 2 steps
        b.send(ACCELERATED)
            .run(0.5)
            .turn(3, 1 / 30)
            .run(0.5);
        expect(b.took().at(-1)).toBe(`buttonPress2,3?0,colorWheel,${colorWheelValue(150, 1)}`);
        b.send(DIRECT.replace('~1~0~', '~0~30~'))
            .run(0.5)
            .turn(-5, 1 / 60)
            .run(0.5);
        expect(b.took().at(-1)).toBe(`buttonPress2,3?0,colorWheel,${colorWheelValue(120, 1)}`);
        b.press().run(0.3).turn(-10).run(0.5);
        expect(b.engine).toMatchObject({ adjust: 'saturation' });
        // the ring of the saturation follows the wheel: 270 degrees for 0 to 100 %, 10 steps are 22.2 %
        expect(b.took().at(-1)).toBe(`buttonPress2,3?0,colorWheel,${colorWheelValue(120, 0.78)}`);
        b.press().run(0.3);
        expect(b.engine.level).toBe('options');
        expect(colorWheelValue(0, 1)).toBe('159|80|160');
    });

    it('a long press goes back level by level', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.press().run(0.8).turn(3).run(1.5).press().run(0.3);
        b.took();
        const levels: string[] = [];
        for (let i = 0; i < 2; i++) {
            b.hold().run(0.3);
            levels.push(b.engine.level);
        }
        expect(levels).toEqual(['options', 'brightness']);
        expect(b.took()).toEqual([]);
        b.hold().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,popupLight,bExit']);
    });

    it('an old report after an own change waits, the last one counts later', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.turn(5).run(0.5);
        b.send(LIGHT).run(0.5);
        expect(b.engine.lamp.value).toBe(86);
        b.send(LIGHT.replace('~1~75~', '~1~79~')).run(2.5);
        expect(b.engine.lamp.value).toBe(79);
    });

    it('a lamp that only dims or only switches', () => {
        const dimmer = openLight(
            new Bench().toPage('cardGrid-6'),
            exampleLine('popupLight-dimmer', 'entityUpdateDetail').replace('3?2', '3?0'),
        );
        expect(dimmer.engine.lamp).toMatchObject({ on: false, value: 20, canColor: false, canWhite: false });
        dimmer.press().run(0.3);
        expect(dimmer.engine.lampOptions).toEqual(['power', 'close']);
        const plain = openLight(
            new Bench().toPage('cardGrid-6'),
            'entityUpdateDetail~3?0~~33808~1~disable~disable~disable~~~~disable',
        );
        expect(plain.engine.level).toBe('options');
        plain.took();
        plain.hold().run(0.3);
        expect(plain.took()).toEqual(['buttonPress2,popupLight,bExit']);
    });

    it('"select at once": starts with the options, the brightness is the first one', () => {
        const b = openLight(new Bench().toPage('cardGrid-6', DIRECT));
        expect(b.engine.level).toBe('options');
        expect(b.engine.lampOption).toBe('brightness');
        b.took();
        b.press().run(0.3).turn(1).run(0.3);
        expect(b.took()).toEqual(['buttonPress2,3?0,brightnessSlider,77']);
        b.hold().run(0.3);
        expect(b.engine.level).toBe('options');
        b.hold().run(0.3);
        expect(b.took()).toEqual(['buttonPress2,popupLight,bExit']);
    });

    it('closes with bExit after the timeout, back on the card level and selection stay', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.turn(6).run(1.5).double().run(0.3);
        b.send(LIGHT.replace('3?0', '3?2')).run(20.5);
        expect(b.took().at(-1)).toBe('buttonPress2,popupLight,bExit');
        b.send('pageType~cardGrid', GRID).run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', selected: 2 });
    });

    it('goes without bExit when the adapter shows something else', () => {
        const b = openLight(new Bench().toPage('cardGrid-6'));
        b.took();
        b.send('pageType~cardThermo2', exampleLine('cardThermo2', 'entityUpd')).run(1);
        expect(b.took()).toEqual(['renderCurrentPage,cardThermo2']);
        expect(b.engine).toMatchObject({ stateName: 'page', isThermo: true });
    });

    it('is opened by the adapter for the long press of an indicator: name, then id', () => {
        const b = new Bench().toSaver();
        b.send('pageType~popupLight~Licht~1?10~').run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupLight,1?10']);
        expect(b.engine).toMatchObject({ stateName: 'light', lamp: { id: '1?10', name: 'Licht' }, brightness: 100 });
    });
});

describe('KnobEngine: message', () => {
    it('starts at the right button, turning selects, a press answers', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send(...NOTE).run(0.2);
        expect(b.engine.stateName).toBe('note');
        // it came unasked: a press on its way does not hit it
        b.press().run(0.6);
        expect(b.took()).toEqual([]);
        expect(b.engine.stateName).toBe('note');
        b.turn(-3).run(1.5).press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button1']);
        b.send('pageType~cardGrid', GRID).run(0.5);
        expect(b.engine.stateName).toBe('page');
        b.took();
        b.send(...NOTE)
            .run(0.7)
            .press();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
    });

    it('three buttons, the middle one is button2; a long press closes', () => {
        const b = new Bench().toPage('cardGrid-6');
        const long = ['pageType~popupNotify', LONG_NOTE];
        b.send(...long).run(0.7);
        b.turn(-3).run(1.5).press().run(0.5);
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button2']);
        b.send(...long)
            .run(0.7)
            .hold();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,bExit']);
    });

    it('the look like a headline: pages change by themselves or by turning beyond the buttons', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send('pageType~popupNotify', LONG_NOTE).run(3.8);
        expect(b.engine.textPages).toBeGreaterThan(1);
        expect(b.engine.textPage).toBe(0);
        b.turn(3);
        expect(b.engine.textPage).toBe(1);
        expect(b.engine.ring.target).toBe(2);
        b.run(12);
        expect(b.engine.textPage).not.toBe(1);
    });

    it('the big message: a curved line for 3 s, only button1 and button3, an exit of its own', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send('pageType~popupNotify3', LARGE_NOTE).run(2.8);
        expect(b.engine.textPages).toBe(b.engine.noteSections.length);
        expect(b.engine.textPages).toBeGreaterThan(3);
        expect(b.engine.textPage).toBe(0);
        b.run(0.4);
        expect(b.engine.textPage).toBe(1);
        b.turn(3);
        expect(b.engine.textPage).toBe(2);
        b.turn(-3).run(1.5).press();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button1']);
        b.send('pageType~popupNotify3', LARGE_NOTE).run(0.7).press();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
        b.send('pageType~popupNotify3', LARGE_NOTE).run(0.7).hold();
        expect(b.took()).toEqual(['buttonPress2,popupNotify3,bExit']);
    });

    it('the next message of the other kind takes its place', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send(...NOTE).run(0.7);
        const { overlaySerial } = b.engine;
        b.press().send('pageType~popupNotify3', LARGE_NOTE).run(0.1);
        expect(b.engine).toMatchObject({ stateName: 'note', closing: false, overlaySerial, note: { look: 'large' } });
        // it is a new one: a hasty press does not hit it
        b.took();
        b.press().run(1);
        expect(b.took()).toEqual([]);
    });

    it('without a button there is one that closes it', () => {
        const text = 'entityUpdateDetail~popupNotify~Hallo~65535~~~~~~~Text~65535~0~3~~65535';
        const large = 'entityUpdateDetail~popupNotify~\uE58B~63488~Text~65535~3~~~~~0';
        for (const [page, message, look] of [
            ['popupNotify', text, 'text'],
            ['popupNotify3', large, 'large'],
        ] as const) {
            const b = new Bench().toPage('cardGrid-6', CFG);
            b.send(`pageType~${page}`, message).run(0.7);
            expect(b.engine.note?.look).toBe(look);
            expect(b.engine.noteButtons.map(q => q.text)).toEqual(['Schließen']);
            b.press();
            expect(b.took()).toEqual([`buttonPress2,${page},bExit`]);
        }
    });

    it('closes after the seconds of the adapter, 0 = stays', () => {
        const b = new Bench().toPage('cardGrid-6');
        b.send('pageType~popupNotify', LONG_NOTE).run(59);
        expect(b.engine.stateName).toBe('note');
        b.run(1.5);
        expect(b.took()).toEqual(['buttonPress2,popupNotify,bExit']);
        const c = new Bench().toPage('cardGrid-6');
        c.send(...NOTE).run(300);
        expect(c.engine.stateName).toBe('note');
        expect(c.took()).toEqual([]);
    });

    it('a signal: two colors, turning does nothing, a press is button3, no timeout', () => {
        const SIGNAL = ['pageType~popupNotify4', exampleLine('popupNotify4', 'entityUpdateDetail')] as const;
        const b = new Bench().toPage('cardGrid-6');
        b.send(...SIGNAL).run(0.2);
        expect(b.engine).toMatchObject({ stateName: 'note', note: { look: 'signal' }, textPages: 1, brightness: 100 });
        // a press on its way does not hit it
        b.press().run(0.6);
        expect(b.took()).toEqual([]);
        b.turn(-5).turn(5).run(300);
        expect(b.took()).toEqual([]);
        expect(b.engine.stateName).toBe('note');
        b.press();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
        b.run(0.5);
        expect(b.engine.stateName).toBe('page');
        // the next one in the queue: a long press closes it without an answer, like every message
        b.send(...SIGNAL)
            .run(0.7)
            .hold();
        expect(b.took()).toEqual(['buttonPress2,popupNotify4,bExit']);
        b.run(0.5);
        expect(b.engine.stateName).toBe('page');
    });

    it('a signal is bright on a dark screensaver', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535').run(0.1);
        expect(b.engine.brightness).toBe(0);
        b.send('pageType~popupNotify4', exampleLine('popupNotify4-noicon', 'entityUpdateDetail')).run(0.7);
        expect(b.engine.brightness).toBe(100);
    });

    it('is bright and can be answered on a dark screensaver', () => {
        const b = new Bench().toSaver();
        b.send('dimmode~0~80~0~65535', ...NOTE).run(0.7);
        b.took();
        expect(b.engine.brightness).toBe(100);
        b.press();
        expect(b.took()).toEqual(['buttonPress2,popupNotify,notifyAction,button3']);
    });
});

describe('KnobEngine: screensaver only by hand', () => {
    const MANUAL = 'knobCfg~0~30~~~1';
    const NEWS = exampleLine('notify', 'notify');

    it('dims the page after the timeout and stays on it', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.turn(6).run(19);
        expect(b.engine.brightness).toBe(100);
        b.run(2.5);
        expect(b.engine).toMatchObject({ stateName: 'page', brightness: 19, selected: 0 });
        expect(b.took()).toEqual(['standby,cardGrid,1,15']);
        b.run(100);
        expect(b.took()).toEqual([]);
        // an update does not wake, a new dimmode counts at once
        b.send(GRID, 'dimmode~0~80~0~65535').run(0.1);
        expect(b.engine.brightness).toBe(0);
        expect(b.took()).toEqual(['standby,cardGrid,1,0']);
    });

    it('turning works from the first step on and wakes', () => {
        const b = new Bench().toPage('cardThermo2', MANUAL);
        b.press().run(22);
        expect(b.engine).toMatchObject({ heatFocus: false, brightness: 19 });
        b.took();
        b.turn(1).run(1);
        expect(b.took()).toEqual(['standby,cardThermo2,0,80', 'buttonPress2,bad,tempUpd,220']);
        expect(b.engine.brightness).toBe(100);
    });

    it('a press only wakes, a double click and a long press as well', () => {
        for (const gesture of [
            (b: Bench): Bench => b.press(),
            (b: Bench): Bench => b.double(),
            (b: Bench): Bench => b.hold(),
        ]) {
            const b = new Bench().toPage('cardGrid-6', MANUAL).run(21);
            b.took();
            gesture(b).run(0.5);
            expect(b.took()).toEqual(['standby,cardGrid,0,80']);
            expect(b.engine).toMatchObject({ stateName: 'page', brightness: 100 });
            b.press().run(0.4);
            expect(b.took()).toEqual(['buttonPress2,3?0,button']);
        }
        const b = new Bench().toPage('cardGrid-6', MANUAL).run(21);
        b.took();
        b.engine.longPressNow();
        expect(b.took()).toEqual(['standby,cardGrid,0,80']);
        expect(b.engine.stateName).toBe('page');
    });

    it('wakes when the button goes down, not when it is let go', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL).run(21);
        b.engine.key(true);
        expect(b.engine.brightness).toBe(100);
        b.engine.key(false);
    });

    it('enters the page it stands at in the page selection', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.hold().run(22);
        expect(b.engine.stateName).toBe('page');
        b.took();
        b.turn(3).run(1.5);
        expect(b.took()).toEqual(['standby,cardGrid,0,80']);
        expect(b.engine.selected).toBe(1);
    });

    it('goes to the screensaver only by hand', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.hold().run(1).hold();
        expect(b.took()).toEqual(['sleepReached,cardGrid']);
        expect(b.engine.stateName).toBe('saver');
    });

    it('timeout 0 of a page: no dimming', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL);
        b.send('timeout~0').run(300);
        expect(b.engine.brightness).toBe(100);
    });

    it('a new page and a message wake', () => {
        const b = new Bench().toPage('cardGrid-6', MANUAL).run(21);
        b.took();
        b.send('pageType~cardGrid2', OTHER).run(0.5);
        expect(b.took()).toEqual(['standby,cardGrid,0,80', 'renderCurrentPage,cardGrid2']);
        expect(b.engine.brightness).toBe(100);
        const c = new Bench().toPage('cardGrid-6', MANUAL).run(21);
        c.send(...NOTE).run(0.7);
        expect(c.engine).toMatchObject({ stateName: 'note', brightness: 100 });
    });

    it('starts entered and unfocused, also with "select at once"', () => {
        const b = new Bench().toPage('cardThermo2', 'knobCfg~1~0~~~1');
        expect(b.engine).toMatchObject({ stateName: 'page', heatFocus: false });
    });

    it('the light popup closes like without the option, only a page stays', () => {
        const b = openLight(new Bench().toPage('cardGrid-6', MANUAL));
        b.took();
        b.run(21);
        expect(b.took()).toEqual(['buttonPress2,popupLight,bExit']);
    });

    it('a page ignores headlines, with the option as well as without it', () => {
        for (const b of [new Bench().toPage('cardGrid-6'), new Bench().toPage('cardGrid-6', MANUAL)]) {
            b.send(NEWS).run(1);
            expect(b.engine.stateName).toBe('page');
            // and it does not come later on the screensaver, the adapter sends it there again
            b.send(...example('screensaver')).run(2);
            expect(b.engine.stateName).toBe('saver');
        }
    });
});

describe('KnobEngine: only events of the protocol', () => {
    /** section 5 of the interface document */
    const ALLOWED = [
        /^startup,1,knob,[\d.]+$/,
        /^renderCurrentPage,(card|screensaver)\w+$/,
        /^standby,(screensaver5,1|(card\w+|popupLight2|popupTimer),[01]),\d+$/,
        /^sleepReached,(card\w+|popupLight2|popupTimer)$/,
        // the second field: the value of the main icon the knob set itself (analog clock)
        /^rotate,-?[1-9]\d*(,-?\d+(\.\d+)?)?$/,
        /^buttonPress2,screensaver,bExit,\d+$/,
        /^buttonPress[23],1\?\d+,button,\d+$/,
        /^buttonPress[23],(bSubNext|bSubPrev|bUp|bHome),button$/,
        /^buttonPress[23],\w+\?\d+,button$/,
        /^pageOpenDetail,popup(Light|Shutter2?|Timer|Fan|Slider|InSel),\w+\?\d+$/,
        // selection popup: the number of the entry in the whole list
        /^buttonPress2,\w+\?\d+,mode-insel,\d+$/,
        /^buttonPress2,\w+\?\d+,(brightnessSlider|colorTempSlider),\d+$/,
        /^buttonPress2,\w+\?\d+,colorWheel,\d+\|\d+\|160$/,
        /^buttonPress2,\w+\?\d+,OnOff,[01]$/,
        /^buttonPress2,\w+\?\d+,(up|stop|down|tiltOpen|tiltStop|tiltClose|button[123]Press)$/,
        /^buttonPress2,\w+\?\d+,(positionSlider|tiltSlider),\d+$/,
        /^buttonPress2,\w+\?\d+,timer-(begin|pause|clear|finish|start,00:\d+:\d+)$/,
        /^buttonPress2,\w+\?\d+,(number-set|mode-preset_modes),\d+$/,
        /^buttonPress2,\w+\?\d+,positionSlider[123],-?\d+$/,
        /^buttonPress2,bad,tempUpd,\d+$/,
        /^buttonPress2,popupNotify,notifyAction,button[123]$/,
        /^buttonPress2,popup(Notify3?|Light|Shutter2?|Timer|Fan|Slider|InSel),bExit$/,
        // media page: the events of the NSPanel, the places of its toolbar have plain numbers as ids
        /^buttonPress2,media,(volumeSlider,\d+|media-(pause|next|back|shuffle|OnOff))$/,
        /^buttonPress2,\d+,button$/,
        /^pageOpenDetail,popup(Slider|Timer|Shutter2?|InSel),\d+$/,
        /^buttonPress2,\d+,mode-insel,\d+$/,
        // page list: the page of an entry, the list itself
        /^pageGo,\d+,\d+$/,
        /^pageList,\d+$/,
    ];

    it('knows every event of the examples', () => {
        // `renderCurrentPage` and `ack` with a checksum are the acknowledge of the device, the browser has its own
        const lines = [...example('events'), ...example('pageList-events'), ...example('rotate'), ...example('startup')]
            .map(line => line.replace(/^event,/, ''))
            .filter(line => !/^(ack|renderCurrentPage),\d+$/.test(line));
        expect(lines.length).toBeGreaterThan(20);
        expect(lines.filter(line => !ALLOWED.some(rule => rule.test(line)))).toEqual([]);
    });

    it.each([
        ['automatic screensaver', CFG, false],
        ['screensaver only by hand', 'knobCfg~0~5~~~1', false],
        ['with a page list', CFG, true],
        ['with a page list, screensaver only by hand', 'knobCfg~0~5~~~1', true],
    ])('any operation at any time, %s: nothing else is sent, nothing hits another page', (_name, cfg, listed) => {
        // an adapter that answers late: three pages, screensaver, popups, now and then a message
        const types = ['shutter', 'shutter2', 'timer', 'fan', 'number', 'light2'];
        const popups = OTHER.split('~');
        // one entry with each popup, all with a second function
        types.forEach((type, k) => popups.splice(14 + 6 * k, 1, type));
        // and a seventh one with a selection
        popups.splice(14 + 6 * types.length, 6, 'input_sel', '4?6', '', '65535', 'Quelle', 'TV');
        const pages = [
            DOUBLE,
            exampleLine('cardThermo2', 'entityUpd'),
            popups.join('~').replace(/~\d+$/, '~63'),
            'pageType~popupLight2~Stehlampe~12?0~',
            'pageType~popupTimer~Eieruhr~13?0~',
        ];
        const prefix = ['3?', 'bad', '4?', '12?', '13?'];
        const contents: Readonly<Record<string, string>> = {
            popupLight: LIGHT,
            popupShutter: exampleLine('popupShutter-tilt', 'entityUpdateDetail'),
            popupShutter2: exampleLine('popupShutter2', 'entityUpdateDetail'),
            popupTimer: exampleLine('popupTimer', 'entityUpdateDetail'),
            popupFan: exampleLine('popupFan', 'entityUpdateDetail'),
            popupSlider: exampleLine('popupSlider-3', 'entityUpdateDetail'),
            popupInSel: exampleLine('popupInSel', 'entityUpdateDetail2'),
        };
        let seed = 7;
        const random = (n: number): number => {
            // a small generator (mulberry32), the same operations in every run
            seed = (seed + 0x6d_2b_79_f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4_294_967_296) * n);
        };
        const b = new Bench().toSaver(cfg);
        // the three pages as a ring; the second target on the left of the first page is no target (`-`)
        const side = (entry: number | undefined): { entry: number | undefined; icon: string; color: string } => ({
            entry,
            icon: '',
            color: '65535',
        });
        const pageList = knobPageListPayloads({
            generation: 5,
            position: 0,
            level: 3,
            ring: true,
            entries: [
                {
                    headline: 'Wohnen',
                    type: 'cardGrid',
                    flags: 0,
                    left: { first: side(2), second: side(undefined) },
                    right: { first: side(1) },
                },
                {
                    headline: 'Bad',
                    type: 'cardThermo2',
                    flags: 0,
                    left: { first: side(0) },
                    right: { first: side(2), second: side(0) },
                },
                { headline: 'Küche', type: 'cardGrid', flags: 0, left: { first: side(1) }, right: { first: side(0) } },
            ],
        });
        if (listed) {
            b.send(...pageList);
        }
        let going = false;
        const queue: { at: number; message: string }[] = [];
        let now = 0;
        let at = 0;
        let saver = true;
        const reply = (...messages: string[]): void => {
            const last = queue.at(-1)?.at ?? now;
            messages.forEach((message, i) => queue.push({ at: last + 0.03 + 0.1 * i + random(10) / 100, message }));
        };
        const card = (): string[] =>
            at > 2
                ? [pages[at] ?? '']
                : [`pageType~${at === 1 ? 'cardThermo2' : 'cardGrid'}${listed ? `~5?${at}` : ''}`, pages[at] ?? GRID];
        const wrong: string[] = [];
        const answer = (event: string): void => {
            if (!ALLOWED.some(rule => rule.test(event))) {
                wrong.push(event);
            }
            const [method = '', id = '', action = ''] = event.split(',');
            // an event about an entry must belong to the page the adapter is at
            if (/^([34]\?|1[23]\?|bad)/.test(id) && !saver && !id.startsWith(prefix[at] ?? '')) {
                wrong.push(`${event} on page ${at}`);
            }
            if (!listed && (method === 'pageGo' || method === 'pageList')) {
                wrong.push(`${event} without a list`);
            }
            if (method === 'pageGo') {
                // only one request on its way, and only for the list the knob got
                if (going || id !== '5') {
                    wrong.push(`${event}${going ? ' while a request is on its way' : ''}`);
                }
                going = true;
                saver = false;
                at = Number(action);
                reply(...card());
            } else if (method === 'pageList') {
                reply(...pageList);
            } else if (method === 'sleepReached') {
                going = false;
                saver = true;
                reply(...example('screensaver').slice(2));
            } else if (action === 'bExit' && (id !== 'screensaver' || (saver && b.engine.stateName !== 'news'))) {
                saver = false;
                // the way out of a popup page leads to the grid before it
                at = at > 2 && /^popup(Light|Timer)$/.test(id) ? 2 : at;
                reply(...card());
            } else if (id === 'bSubNext' || id === 'bSubPrev' || id === 'bUp') {
                at = (at + (id === 'bSubNext' ? 1 : 2)) % 3;
                reply(...card());
            } else if (method === 'pageOpenDetail') {
                const line = contents[id] ?? '';
                reply(line.replace(/^(entityUpdateDetail2?)~[^~]*/, `$1~${event.split(',')[2] ?? ''}`));
            } else if (action === 'notifyAction') {
                reply(...card());
            }
        };
        const names = new Set<string>();
        for (let i = 0; i < 30_000; i++) {
            const z = random(100);
            if (z < 40) {
                b.turn(random(2) ? 1 : -1, 1 / 60);
                now += 1 / 60;
            } else if (z < 50) {
                if (random(2)) {
                    // steps right in front of a press do not count
                    b.rest();
                    now += 0.35;
                }
                b.engine.key(true);
            } else if (z < 62) {
                b.engine.key(false);
            } else if (z < 65) {
                b.double();
                now += 0.18;
            } else if (z === 66 && random(30) === 0 && queue.length === 0 && !saver) {
                b.send(...(random(2) ? NOTE : ['pageType~popupNotify3', LARGE_NOTE]));
            } else if (z === 68 && random(40) === 0 && queue.length === 0 && !saver) {
                // a jump to one of the popup pages
                at = 3 + random(2);
                b.send(...card());
            } else if (z === 67 && random(4) === 0) {
                b.send(exampleLine('notify', 'notify'));
            }
            const dt = random(4) ? 1 / 60 : 0.15;
            b.run(dt);
            now += dt;
            b.took().forEach(answer);
            while (queue[0] && queue[0].at <= now) {
                const message = queue.shift()?.message ?? '';
                if (message.startsWith('pageType~card')) {
                    going = false;
                }
                b.send(message);
            }
            names.add(b.engine.stateName);
        }
        expect(wrong).toEqual([]);
        expect([...names]).toEqual(
            expect.arrayContaining([
                ...['browse', 'fan', 'light', 'note', 'page', 'saver', 'select', 'shutter', 'slider', 'timer'],
            ]),
        );
    });
});
