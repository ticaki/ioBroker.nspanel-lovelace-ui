/**
 * A press on the screensaver of a knob (interface document 5.5): Panel.HandleIncomingMessage with the real decisions of
 * the screensaver. Standby brightness 0: the first press only wakes. From 1 on the double click option decides whether
 * it takes an additional press to wake the display. Every other model keeps its behavior.
 */
import { expect } from 'chai';
import { Screensaver } from '../pages/screensaver';
import type { NSpanelModel } from '../types/types';
import { Panel } from './panel';

interface Scene {
    /** sends an event without the leading `event,` and tells what it did */
    send: (event: string) => Promise<string[]>;
    /** a headline stands on the display */
    headline: (dismissible?: boolean) => void;
}

const KEY = 'buttonPress2,0?1,button,';
const PLAIN = 'buttonPress2,0?2,button,';
const FAVORIT = 'buttonPress2,screensaver,bExit,';

function scene(standby: number, doubleClick: boolean, model: NSpanelModel = 'knob'): Scene {
    const calls: string[] = [];
    const noop = (): void => undefined;
    const log = { silly: noop, debug: noop, info: noop, warn: noop, error: noop };
    const library = {
        writedp: async (id: string, val: unknown): Promise<void> => {
            const button = /\.buttons\.(.+)$/.exec(id);
            if (button) {
                calls.push(`${button[1]}=${String(val)}`);
            }
            return Promise.resolve();
        },
    };
    const indicator = (id: string, writeable: boolean): unknown => ({
        id,
        config: { modeScr: 'indicator', type: 'button' },
        dataItems: { type: 'button', role: '', data: writeable ? { setValue1: { writeable } } : {} },
        onCommand: async (): Promise<boolean> => {
            calls.push('action');
            return Promise.resolve(true);
        },
        onCommandLongPress: async (): Promise<boolean> => Promise.resolve(false),
    });
    const headline = {
        config: { role: '' },
        setDismissiblePerEvent: (): void => void calls.push('dismissed'),
        getGlobalDismissibleID: (): null => null,
    };
    const panel = Object.create(Panel.prototype) as Panel;
    const saver = Object.create(Screensaver.prototype) as Screensaver;
    Object.assign(saver, {
        pageItems: [undefined, indicator('0?1', true), indicator('0?2', false), headline],
        unload: false,
        sleep: false,
        card: 'screensaver5',
        id: '0',
        lastSent: new Map(),
        activeNotification: false,
        activeNotifyId: '',
        notifyHidden: false,
        wakeTapRun: false,
        weatherDropped: false,
        colorsDropped: false,
        log,
        adapter: { unload: false, setTimeout: (): number => 1, clearTimeout: noop },
        library,
        basePanel: panel,
        // a headline that needs no confirmation still stands after a press
        HandleNotification: async (): Promise<void> => {
            if (headline.config.role === '' && Reflect.get(saver, 'activeNotification') === true) {
                Object.assign(saver, { activeNotifyId: '0?3' });
            }
            return Promise.resolve();
        },
    });
    Object.assign(panel, {
        name: 'A0',
        _isOnline: true,
        _standby: true,
        screenSaver: saver,
        _activePage: saver,
        screenSaverDoubleClick: doubleClick,
        dim: { dayMode: true, standby, nightStandby: 50 },
        info: { nspanel: { model } },
        lastSendTypeDate: 0,
        blockTouchEventsForMs: 0,
        blockScreensaverTouchEventsForMs: 0,
        pages: [saver],
        options: {},
        log,
        library,
        adapter: { config: { debugLogMqtt: false } },
        navigation: {
            resetPosition: noop,
            setCurrentPage: async (): Promise<void> => {
                calls.push('leave');
                return Promise.resolve();
            },
        },
    });
    return {
        send: async (text: string): Promise<string[]> => {
            const event = panel['convertToEvent'](`{"CustomRecv":"event,${text}"}`);
            expect(event, text).to.not.equal(null);
            if (event) {
                await panel.HandleIncomingMessage(event);
            }
            return calls.splice(0);
        },
        headline: (dismissible = true): void => {
            headline.config.role = dismissible ? 'isDismissiblePerEvent' : '';
            Object.assign(saver, { activeNotification: true, activeNotifyId: '0?3', notifyHidden: false });
        },
    };
}

const ALL = [
    [0, true],
    [0, false],
    [1, true],
    [1, false],
] as const;

describe('lib/controller/panel - press on the screensaver of a knob', () => {
    for (const [standby, doubleClick] of ALL) {
        const wakes = standby === 0 || doubleClick;
        describe(`standby brightness ${standby}, double click ${doubleClick ? 'on' : 'off'}`, () => {
            it(`the first press ${wakes ? 'only wakes' : 'acts'}`, async () => {
                const s = scene(standby, doubleClick);
                expect(await s.send(`${KEY}1`)).to.deep.equal(wakes ? [] : ['indicator-1=true', 'action']);
                expect(await s.send(`${PLAIN}1`)).to.deep.equal(wakes ? [] : ['indicator-2=true', 'leave']);
                expect(await s.send(`${FAVORIT}1`)).to.deep.equal(wakes ? [] : ['leave']);
                // the second function of an indicator
                expect(await s.send(`${KEY.replace('2', '3')}1`)).to.deep.equal(
                    wakes ? [] : ['indicatorLong-1=true', 'indicator-1=true', 'action'],
                );
            });

            it('the next one always acts', async () => {
                const s = scene(standby, doubleClick);
                await s.send(`${FAVORIT}1`);
                expect(await s.send(`${KEY}2`)).to.deep.equal(['indicator-1=true', 'action']);
                expect(await s.send(`${PLAIN}3`)).to.deep.equal(['indicator-2=true', 'leave']);
                expect(await s.send(`${FAVORIT}4`)).to.deep.equal(['leave']);
            });

            it('turning wakes as well: the press after it has the number 2 and acts', async () => {
                for (const [event, expected] of [
                    [KEY, ['indicator-1=true', 'action']],
                    [PLAIN, ['indicator-2=true', 'leave']],
                    [FAVORIT, ['leave']],
                ] as const) {
                    const s = scene(standby, doubleClick);
                    expect(await s.send('rotate,1')).to.deep.equal(['rotate=1']);
                    expect(await s.send(`${event}2`), event).to.deep.equal(expected);
                }
            });
        });
    }

    it('a headline on the dark display: woken, taken away, left', async () => {
        for (const doubleClick of [true, false]) {
            const s = scene(0, doubleClick);
            s.headline();
            expect(await s.send(`${FAVORIT}1`)).to.deep.equal([]);
            expect(await s.send(`${FAVORIT}2`)).to.deep.equal(['dismissed']);
            expect(await s.send(`${FAVORIT}3`)).to.deep.equal(['leave']);
        }
    });

    it('a headline on the dimmed display: the first press takes it away, the second one leaves', async () => {
        const on = scene(1, true);
        on.headline();
        expect(await on.send(`${FAVORIT}1`)).to.deep.equal(['dismissed']);
        expect(await on.send(`${FAVORIT}2`)).to.deep.equal(['leave']);
    });

    it('turning ends the presses that began with a headline on the dark display', async () => {
        const s = scene(0, true);
        s.headline();
        expect(await s.send(`${FAVORIT}1`)).to.deep.equal([]);
        expect(await s.send(`${FAVORIT}2`)).to.deep.equal(['dismissed']);
        // dark again, then turned: without the reset the press would only take a headline away that is long gone
        await s.send('rotate,-2');
        expect(await s.send(`${FAVORIT}2`)).to.deep.equal(['leave']);
    });

    it('dimming ends them as well: a later headline is not taken for the one of before', async () => {
        const press = async (model: NSpanelModel): Promise<string[]> => {
            const s = scene(0, true, model);
            s.headline(false);
            expect(await s.send(`${FAVORIT}1`)).to.deep.equal([]);
            await s.send(`${FAVORIT}2`);
            // dark again, the next headline comes, the display is woken by turning its text: no rotate event
            await s.send('standby,screensaver5,1,0');
            s.headline(false);
            return await s.send(`${FAVORIT}2`);
        };
        expect(await press('knob')).to.deep.equal(['leave']);
        expect(await press('eu')).to.deep.equal([]);
    });

    it('every other model as before: the option is only for leaving, without a headline it also leaves the dark one', async () => {
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p'] as const) {
            expect(await scene(1, true, model).send(`${KEY}1`), model).to.deep.equal(['indicator-1=true', 'action']);
            expect(await scene(1, true, model).send(`${FAVORIT}1`), model).to.deep.equal([]);
            expect(await scene(0, false, model).send(`${FAVORIT}1`), model).to.deep.equal(['leave']);
            expect(await scene(0, false, model).send(`${KEY}1`), model).to.deep.equal([]);
        }
    });
});
