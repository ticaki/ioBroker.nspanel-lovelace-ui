/** The light or the timer popup of an item as a page: way back, own count of the timeout, hardware buttons */
import { expect } from 'chai';
import { Panel } from '../controller/panel';
import type { NSpanelModel } from '../types/types';
import { PagePopup } from './pagePopup';
import { PagePopupItem } from './pagePopupItem';
import { itemPopup, popupPageItemOf } from './popup-page';

const noop = (): void => undefined;
const log = { silly: noop, debug: noop, info: noop, warn: noop, error: noop };

interface FakePage {
    name: string;
    hidden?: boolean;
    isScreensaver?: boolean;
}

interface Timer {
    fn: () => void;
    ms: number;
    cleared: boolean;
}

interface Scene {
    panel: Panel;
    page: PagePopupItem;
    grid: FakePage;
    main: FakePage;
    saver: FakePage;
    /** what the navigation and the panel were told to show */
    shown: string[];
    sent: string[];
    /** ms of the count that runs, undefined = none */
    counting: () => number | undefined;
    /** the time is over */
    expire: () => void;
}

/**
 * @param model panel model
 * @param mainIsPopup the page is the start page `main` itself
 */
function scene(model: NSpanelModel = 'eu', mainIsPopup = false): Scene {
    const shown: string[] = [];
    const sent: string[] = [];
    const timers: Timer[] = [];
    const adapter = {
        unload: false,
        setTimeout: (fn: () => void, ms: number): Timer => {
            const timer = { fn, ms, cleared: false };
            timers.push(timer);
            return timer;
        },
        clearTimeout: (timer: Timer): void => {
            timer.cleared = true;
        },
        setInterval: (): number => 1,
        clearInterval: noop,
        config: { debugLogMqtt: false },
    };
    const grid: FakePage = { name: 'grid' };
    const main: FakePage = { name: 'main' };
    const saver: FakePage = { name: 'saver', isScreensaver: true };
    const panel = Object.create(Panel.prototype) as Panel;
    const page = Object.create(PagePopupItem.prototype) as PagePopupItem;
    Object.assign(page, {
        name: 'lamp',
        card: 'popupPage',
        popup: 'popupLight2',
        visibility: true,
        idleSeconds: 0,
        timerRuns: false,
        timerTickItems: new Set(),
        log,
        adapter,
        basePanel: panel,
    });
    Object.assign(panel, {
        name: 'A0',
        timeout: 20,
        _isOnline: true,
        hideCards: false,
        info: { nspanel: { model } },
        pages: [page, grid, main, saver],
        screenSaver: saver,
        _activePage: page,
        log,
        adapter,
        sendToPanel: (payload: string): void => void sent.push(payload),
        showScreensaverNow: async (): Promise<void> => {
            shown.push('screensaver');
            return Promise.resolve();
        },
        navigation: {
            getMainNode: () => ({ name: 'main', page: mainIsPopup ? page : main }),
            getCurrentMainPoint: () => 'start',
            showPage: async (p: FakePage): Promise<void> => {
                shown.push(p.name);
                return Promise.resolve();
            },
            setTargetPageByName: async (name: string): Promise<void> => {
                shown.push(`target ${name}`);
                return Promise.resolve();
            },
            goLeft: () => void shown.push('navigation left'),
            goRight: () => void shown.push('navigation right'),
        },
    });
    const running = (): Timer | undefined => timers.findLast(t => !t.cleared);
    return {
        panel,
        page,
        grid,
        main,
        saver,
        shown,
        sent,
        counting: () => running()?.ms,
        expire: () => {
            const timer = running();
            if (timer) {
                timer.cleared = true;
                timer.fn();
            }
        },
    };
}

/** @param below page the notification lies on */
function notification(below: unknown): PagePopup {
    const popup = Object.create(PagePopup.prototype) as PagePopup;
    return Object.assign(popup, { lastpage: below ? [below] : [] });
}

describe('lib/pages/popup-page', () => {
    it('opens the popup by the type of the item, the title replaces its name', () => {
        expect(itemPopup('light2~12?0~I~65535~Lamp~1', '12?0')).to.deep.equal({
            type: 'light2',
            popup: 'popupLight2',
            payload: 'pageType~popupLight2~Lamp~12?0~I',
        });
        expect(itemPopup('timer~3?0~I~65535~Egg~5:00', '3?0', 'Kitchen')?.payload).to.equal(
            'pageType~popupTimer~Kitchen~3?0~I',
        );
        expect(itemPopup('switch~1?0~I~65535~TV~1', '1?0')).to.equal(undefined);
        expect(itemPopup('', '1?0')).to.equal(undefined);
    });

    it('takes lights and timers, turns a switch into a light and refuses the rest', () => {
        const dp = { type: 'triggered', dp: 'a.0.b' } as const;
        const light = { type: 'light', role: 'dimmer', data: { entity1: { value: dp } } } as const;
        expect(popupPageItemOf(light)).to.equal(light);
        expect(popupPageItemOf({ ...light, role: 'volume.mute' })).to.equal(undefined);
        expect(popupPageItemOf({ type: 'shutter', role: 'blind', data: {} })).to.equal(undefined);
        expect(popupPageItemOf(undefined)).to.equal(undefined);
        const name = { type: 'const', constVal: 'Plug' } as const;
        const plug = {
            type: 'switch',
            role: '',
            data: { entity1: { value: dp, set: dp }, text: { true: name } },
        } as const;
        expect(popupPageItemOf(plug)).to.deep.include({ type: 'light', role: 'socket' });
        expect(popupPageItemOf(plug)).to.have.nested.property('data.headline', name);
        const affixed = {
            ...plug,
            data: { ...plug.data, text: { true: { value: name, prefix: name, suffix: undefined } } },
        };
        expect(popupPageItemOf(affixed)).to.have.nested.property('data.headlinePrefix', name);
        // nothing to switch
        expect(popupPageItemOf({ ...plug, data: { entity1: { value: dp } } })).to.equal(undefined);
    });
});

describe('lib/pages/pagePopupItem - way back', () => {
    it('X leads to the page shown before', async () => {
        const s = scene();
        s.page.setLastPage(s.grid as never);
        await s.panel.leavePopupPage(s.page);
        expect(s.shown).to.deep.equal(['grid']);
    });

    it('without one to the start page main, from there to the screensaver', async () => {
        const s = scene();
        for (const before of [undefined, s.saver]) {
            s.page.setLastPage(before as never);
            await s.panel.leavePopupPage(s.page);
        }
        expect(s.shown).to.deep.equal(['target main', 'target main']);
        const main = scene('eu', true);
        main.page.setLastPage(undefined);
        await main.panel.leavePopupPage(main.page);
        expect(main.shown).to.deep.equal(['screensaver']);
    });

    it('a locked page and one that is gone do not count', async () => {
        const s = scene();
        s.page.setLastPage(s.grid as never);
        s.grid.hidden = true;
        await s.panel.leavePopupPage(s.page);
        Object.assign(s.panel, { hideCards: true });
        await s.panel.leavePopupPage(s.page);
        s.page.setLastPage({ name: 'deleted' } as never);
        await s.panel.leavePopupPage(s.page);
        expect(s.shown).to.deep.equal(['grid', 'target main', 'target main']);
    });

    it('another page of this type hands its own way back on, never a loop', () => {
        const a = scene();
        const b = scene();
        a.page.setLastPage(a.grid as never);
        b.page.setLastPage(a.page);
        expect(b.page.backPage).to.equal(a.grid);
        // and back again
        a.page.forgetBackPage();
        a.page.setLastPage(b.page);
        expect(a.page.backPage).to.equal(a.grid);
    });

    it('a notification does not count: the page comes back with its way, or takes the page below it', () => {
        const s = scene();
        s.page.setLastPage(s.grid as never);
        s.page.setLastPage(notification(undefined));
        expect(s.page.backPage).to.equal(s.grid);
        s.page.forgetBackPage();
        s.page.setLastPage(notification(s.main));
        expect(s.page.backPage).to.equal(s.main);
        s.page.forgetBackPage();
        s.page.setLastPage(notification(s.page));
        expect(s.page.backPage).to.equal(undefined);
    });

    it('bExit: X of the own popup leaves, the one of a popup on top shows the page again', async () => {
        const s = scene();
        let again = 0;
        Object.assign(s.panel, {
            setActivePage: async (v: unknown): Promise<void> => {
                expect(v).to.equal(true);
                again++;
                return Promise.resolve();
            },
        });
        s.page.setLastPage(s.grid as never);
        for (const id of ['popupInSel', 'popupLight']) {
            const event = s.panel['convertToEvent'](`{"CustomRecv":"event,buttonPress2,${id},bExit"}`);
            if (event) {
                await s.panel.HandleIncomingMessage(event);
            }
        }
        expect(again).to.equal(1);
        expect(s.shown).to.deep.equal(['grid']);
        expect(s.page.isOwnPopup('popupLight2')).to.equal(true);
        expect(s.page.isOwnPopup('popupTimer')).to.equal(false);
    });
});

describe('lib/pages/pagePopupItem - timeout', () => {
    it('the timeout of the HMI is off, the page counts and shows the screensaver', () => {
        const s = scene();
        s.panel.sendScreensaverTimeout(20, s.page);
        expect(s.sent).to.deep.equal(['timeout~0']);
        expect(s.counting()).to.equal(20_000);
        s.expire();
        expect(s.shown).to.deep.equal(['screensaver']);
    });

    it('every other page and a knob get the timeout itself', () => {
        const s = scene();
        s.panel.sendScreensaverTimeout(20, s.grid as never);
        expect(s.sent).to.deep.equal(['timeout~20']);
        const knob = scene('knob');
        knob.panel.sendScreensaverTimeout(20, knob.page);
        expect(knob.sent).to.deep.equal(['timeout~20']);
        expect(knob.counting()).to.equal(undefined);
    });

    it('an event of the user starts it again, also in place of the 2 s after a start', async () => {
        const s = scene();
        // without a page it is the one shown
        s.panel.sendScreensaverTimeout(2);
        expect(s.counting()).to.equal(2000);
        Object.assign(s.page, {
            onPopupRequest: async () => Promise.resolve(),
            onButtonEvent: async () => Promise.resolve(),
        });
        Object.assign(s.panel, { lastSendTypeDate: 0, blockTouchEventsForMs: 0 });
        const event = s.panel['convertToEvent']('{"CustomRecv":"event,buttonPress2,12?0,OnOff,1"}');
        if (event) {
            await s.panel.HandleIncomingMessage(event);
        }
        expect(s.counting()).to.equal(20_000);
    });

    it('always on: nothing is counted, a touch does not change that', () => {
        const s = scene();
        s.panel.sendScreensaverTimeout(0, s.page);
        s.page.onUserInput();
        expect(s.counting()).to.equal(undefined);
        expect(s.sent).to.deep.equal(['timeout~0']);
    });

    it('a running timer holds the page, the time starts when it stands still', () => {
        const s = scene();
        const item = {} as never;
        s.panel.sendScreensaverTimeout(20, s.page);
        s.page.setTimerTick(item, true);
        expect(s.counting()).to.equal(undefined);
        s.page.onUserInput();
        expect(s.counting()).to.equal(undefined);
        s.page.setTimerTick(item, false);
        expect(s.counting()).to.equal(20_000);
        // drawn again while it stands: the time goes on
        s.expire();
        s.page.setTimerTick(item, false);
        expect(s.counting()).to.equal(undefined);
        expect(s.shown).to.deep.equal(['screensaver']);
    });
});

describe('lib/pages/pagePopupItem - hardware button in mode navigation', () => {
    for (const [target, expected] of [
        ['prev', ['grid']],
        ['parent', ['grid']],
        ['home', ['target start']],
        ['next', []],
    ] as const) {
        it(`${target}: ${expected.join() || 'nothing'}`, async () => {
            const s = scene();
            s.page.setLastPage(s.grid as never);
            Object.assign(s.page, { sleep: true });
            await s.panel.navigateByButton(target);
            await new Promise(resolve => setImmediate(resolve));
            expect(s.shown).to.deep.equal(expected);
        });
    }
});
