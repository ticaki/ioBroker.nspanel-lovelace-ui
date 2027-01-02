import { expect } from 'chai';
import sinon from 'sinon';
import { Page } from '../classes/Page';
import { PageAlarm } from './pageAlarm';
import { Controller } from '../controller/controller';
import { knobTexts } from '../const/knob-texts';
import { KNOB_ALARM_FIELD_COUNT, KNOB_ALARM_FIELDS, KNOB_TEXTS } from '../types/knob';

/**
 * On the first start of a new alarm/unlock page the status object did not exist yet when the data
 * items were created. The triggered status data item was dropped ("has a invalid state object!") and
 * external writes to the status state were ignored until the next restart.
 */

const NS = 'nspanel-lovelace-ui.0';
const PATH = 'panels.panel1.alarm.alarm1';

type Write = { dp: string; val: unknown; type: string | undefined };

function createPage(writes: Write[], objects: Set<string>, existingStatus?: number): { page: any; checked: string[] } {
    const checked: string[] = [];
    const library = {
        writedp: async (dp: string, val: unknown, obj: { type?: string } | null): Promise<void> => {
            writes.push({ dp, val, type: obj?.type });
            if (obj) {
                objects.add(`${NS}.${dp}`);
            }
            return Promise.resolve();
        },
        readdb: (dp: string): { val: number } | undefined =>
            dp === `${PATH}.status` && existingStatus !== undefined ? { val: existingStatus } : undefined,
    };
    const statesControler = {
        createDataItems: async (config: any): Promise<any> => {
            // emulate Dataitem.isValidAndInit: triggered items without object are dropped
            const data: Record<string, unknown> = {};
            for (const [key, opt] of Object.entries<any>(config.data)) {
                if (opt?.type === 'triggered') {
                    checked.push(opt.dp);
                    if (!objects.has(opt.dp)) {
                        continue;
                    }
                }
                data[key] = opt;
            }
            return Promise.resolve({ ...config, data });
        },
    };
    const page: any = Object.create(PageAlarm.prototype);
    Object.assign(page, {
        config: { card: 'cardAlarm', data: {} },
        adapter: { namespace: NS, config: {} },
        library,
        basePanel: { name: 'panel1', statesControler },
        pathToStates: PATH,
        approveId: `${PATH}.approve`,
        statusState: `${PATH}.status`,
        status: 'armed',
        alarmType: 'alarm',
        useStates: false,
        isGlobal: false,
    });
    return { page, checked };
}

describe('lib/pages/pageAlarm - init', () => {
    afterEach(() => {
        sinon.restore();
    });

    beforeEach(() => {
        sinon.stub(Page.prototype, 'init').resolves();
    });

    it('creates the status object before the data items on a new page', async () => {
        const writes: Write[] = [];
        const { page, checked } = createPage(writes, new Set());

        await page.init();

        expect(checked).to.include(`${NS}.${PATH}.status`);
        expect(page.items.data.statusState, 'status data item must survive').to.deep.equal({
            type: 'triggered',
            dp: `${NS}.${PATH}.status`,
        });
        const firstStatus = writes.findIndex(w => w.dp === `${PATH}.status`);
        expect(writes[firstStatus]).to.deep.equal({ dp: `${PATH}.status`, val: undefined, type: 'state' });
        // channels exist before the status state
        for (const channel of ['panels.panel1.alarm', 'alarm', PATH]) {
            const idx = writes.findIndex(w => w.dp === channel);
            expect(idx, channel).to.be.greaterThan(-1).and.lessThan(firstStatus);
        }
    });

    it('keeps an existing status value', async () => {
        const writes: Write[] = [];
        // 0 = 'disarmed'
        const { page } = createPage(writes, new Set([`${NS}.${PATH}.status`, `${NS}.${PATH}.approve`]), 0);

        await page.init();

        expect(page.status).to.equal('disarmed');
        const statusWrites = writes.filter(w => w.dp === `${PATH}.status`).map(w => w.val);
        expect(statusWrites).to.deep.equal([undefined, 0]);
    });

    it('a knob: one warning with the name of the page if the PIN has more than 10 digits, never the PIN itself', async () => {
        const warnings = async (model: string, pin: string, pw1 = ''): Promise<string[]> => {
            const { page } = createPage([], new Set());
            const warns: string[] = [];
            const create = page.basePanel.statesControler.createDataItems;
            page.basePanel.statesControler.createDataItems = async (config: any): Promise<any> => {
                const items = await create(config);
                return { ...items, data: { ...items.data, pin: { getString: async () => Promise.resolve(pin) } } };
            };
            page.basePanel.info = { nspanel: { model } };
            page.adapter.config = { pw1 };
            page.name = 'door';
            page.log = { warn: (msg: string): void => void warns.push(msg) };
            await page.init();
            return warns;
        };
        for (const [pin, pw1] of [
            ['12345678901', ''],
            ['-1', '12345678901'],
        ]) {
            const warns = await warnings('knob', pin, pw1);
            expect(warns).to.have.length(1);
            expect(warns[0]).to.include('door').and.not.include('12345678901');
            expect(await warnings('eu', pin, pw1)).to.deep.equal([]);
        }
        expect(await warnings('knob', '1234567890', '12345678901')).to.deep.equal([]);
        expect(await warnings('knob', '-1', '1234567890')).to.deep.equal([]);
        expect(await warnings('knob', '0')).to.deep.equal([]);
    });
});

/**
 * The PIN lockout after a wrong PIN was only shown on the display. Events injected via MQTT/console
 * (`event,buttonPress2,<page>,A1,<pin>`) went straight through the PIN check, so PINs could be tried
 * without waiting. Now every attempt during the lockout is rejected and extends it.
 */
type Timer = { cb: () => void; ms: number; cleared: boolean };

const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * @param timers - collects the started timers
 * @returns adapter with timer functions like js-controller
 */
function createFakeAdapter(timers: Timer[]): any {
    return {
        namespace: NS,
        config: {},
        unload: false,
        setTimeout: (cb: () => void, ms: number): Timer => {
            // like adapter.setTimeout of js-controller: throws above a 32-bit signed int
            if (ms > MAX_TIMEOUT_MS) {
                throw new Error(`Timeout (${ms}) is larger than a 32-bit signed integer`);
            }
            const t: Timer = { cb, ms, cleared: false };
            timers.push(t);
            return t;
        },
        clearTimeout: (t: Timer | undefined): void => {
            if (t) {
                t.cleared = true;
            }
        },
    };
}

function createLockPage(
    alarmType: 'alarm' | 'unlock',
    status: string,
    timers: Timer[] = [],
): {
    page: any;
    timers: Timer[];
    sent: string[];
    warns: string[];
    debugs: string[];
} {
    const sent: string[] = [];
    const warns: string[] = [];
    const debugs: string[] = [];
    const adapter = createFakeAdapter(timers);
    const page: any = Object.create(PageAlarm.prototype);
    Object.assign(page, {
        config: { card: 'cardAlarm', data: {} },
        items: { card: 'cardAlarm', data: {} },
        adapter,
        library: { getTranslation: (key: string): string => key },
        log: {
            warn: (msg: string): void => {
                warns.push(msg);
            },
            debug: (msg: string): void => {
                debugs.push(msg);
            },
        },
        basePanel: { name: 'panel1' },
        pathToStates: PATH,
        status,
        alarmType,
        useStates: false,
        isGlobal: false,
        pin: '1234',
        visibility: true,
        unload: false,
        sendToPanel: (msg: string): void => {
            sent.push(msg);
        },
        getNavigation: (): string => '',
        shortHeadline: (h: string): string => h,
        name: 'alarm1',
        id: 'alarm1',
    });
    return { page, timers, sent, warns, debugs };
}

function activeTimers(timers: Timer[]): Timer[] {
    return timers.filter(t => !t.cleared);
}

/**
 * fire a timer like the runtime would and wait for the async update
 *
 * @param t - the timer to fire
 */
async function fire(t: Timer): Promise<void> {
    t.cleared = true;
    t.cb();
    await new Promise(resolve => setImmediate(resolve));
}

describe('lib/pages/pageAlarm - PIN lockout', () => {
    beforeEach(() => {
        sinon.stub(Page.prototype, 'update').resolves();
    });
    afterEach(() => {
        sinon.restore();
    });

    it('rejects the correct PIN during the lockout and doubles the wait', async () => {
        const { page, timers, sent, warns } = createLockPage('alarm', 'disarmed');

        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(page.pinLock.failCount).to.equal(1);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([2000]);
        expect(sent.at(-1)).to.include('locked_for').and.include(' 2 s');

        await page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(page.status, 'correct PIN must not arm during the lockout').to.equal('disarmed');
        expect(page.pinLock.failCount).to.equal(2);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([4000]);
        expect(sent.at(-1)).to.include('locked_for').and.include(' 4 s');
        expect(warns.at(-1)).to.equal('PIN attempt during lockout rejected. try 2! Delay next attempt by 4 seconds');
        for (const w of warns) {
            expect(w).to.not.include('1234');
            expect(w).to.not.include('0000');
        }
    });

    it('doubles the wait on every quick attempt and keeps only one timer', async () => {
        const { page, timers } = createLockPage('alarm', 'armed');

        const expected: number[] = [];
        for (let i = 1; i <= 6; i++) {
            // first a wrong PIN, then wrong and correct PINs mixed - all within the lockout
            await page.onButtonEvent({ action: i % 2 ? 'D1' : 'D2', opt: i % 2 ? '9' : '1234' });
            expected.push(2 ** i * 1000);
            expect(activeTimers(timers), `attempt ${i}`).to.have.length(1);
        }
        expect(timers.map(t => t.ms)).to.deep.equal(expected);
        expect(page.pinLock.failCount).to.equal(6);
        expect(page.status).to.equal('armed');
    });

    it('accepts the correct PIN after the lockout has expired', async () => {
        const { page, timers, sent } = createLockPage('alarm', 'disarmed');

        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(page.pinLock.failCount).to.equal(2);
        await fire(activeTimers(timers)[0]);
        expect(page.pinLock.locked).to.equal(false);
        expect(sent.at(-1)).to.not.include('locked_for');

        await page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(page.pinLock.failCount).to.equal(0);
        expect(page.status).to.equal('armed');
    });

    it('lifts the lockout in the adapter before the panel gets the free numpad', async () => {
        const { page, timers } = createLockPage('alarm', 'disarmed');
        const lockAtSend: boolean[] = [];
        const numpadAtSend: boolean[] = [];
        page.sendToPanel = (msg: string): void => {
            lockAtSend.push(page.pinLock.locked);
            numpadAtSend.push(msg.includes('~enable~'));
        };

        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(numpadAtSend.at(-1), 'numpad disabled during the lockout').to.equal(false);

        // timer expires: the message that frees the numpad must see no lockout in the adapter
        await fire(activeTimers(timers)[0]);
        expect(numpadAtSend.at(-1), 'numpad enabled after the lockout').to.equal(true);
        expect(lockAtSend.at(-1)).to.equal(false);

        // a correct PIN right after that message is accepted
        await page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(page.pinLock.failCount).to.equal(0);
        expect(page.status).to.equal('armed');
    });

    it('caps the timer at the largest setTimeout value and shows that wait', async () => {
        const { page, timers, sent, warns } = createLockPage('alarm', 'disarmed');
        page.pinLock.failCount = 40;

        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(page.pinLock.failCount).to.equal(41);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([MAX_TIMEOUT_MS]);
        expect(sent.at(-1)).to.include(' 2147483 s');
        expect(warns.at(-1)).to.equal('Wrong pin entered. try 41! Delay next attempt by 2147483 seconds');

        // still rejected during the capped lockout
        await page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(page.pinLock.failCount).to.equal(42);
        expect(page.status).to.equal('disarmed');
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([MAX_TIMEOUT_MS]);
    });

    it('keeps the last uncapped wait below the limit', async () => {
        const { page, timers } = createLockPage('alarm', 'disarmed');
        page.pinLock.failCount = 20;

        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([2 ** 21 * 1000]);
        await page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([MAX_TIMEOUT_MS]);
    });

    it('protects the unlock page (U1) the same way', async () => {
        const { page, timers, sent, warns } = createLockPage('unlock', 'armed');
        const setStatus = sinon.spy(page, 'setStatus');

        await page.onButtonEvent({ action: 'U1', opt: '0000' });
        expect(page.pinLock.failCount).to.equal(1);
        expect(sent.at(-1)).to.include('locked_for').and.include(' 2 s');

        await page.onButtonEvent({ action: 'U1', opt: '1234' });
        expect(setStatus.called, 'correct PIN must not unlock during the lockout').to.equal(false);
        expect(page.pinLock.failCount).to.equal(2);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([4000]);
        expect(sent.at(-1)).to.include(' 4 s');
        expect(warns.at(-1)).to.include('PIN attempt during lockout rejected. try 2!');

        await fire(activeTimers(timers)[0]);
        await page.onButtonEvent({ action: 'U1', opt: '1234' });
        expect(setStatus.called).to.equal(true);
        expect(page.pinLock.failCount).to.equal(0);
    });

    it('never logs the PIN on a successful entry', async () => {
        for (const [type, status, action] of [
            ['alarm', 'disarmed', 'A1'],
            ['alarm', 'armed', 'D1'],
            ['unlock', 'armed', 'U1'],
        ] as const) {
            const { page, warns, debugs } = createLockPage(type, status);

            await page.onButtonEvent({ action, opt: '1234' });
            expect(page.pinLock.failCount).to.equal(0);
            expect(debugs, action).to.include(`Alarm event ${action}`);
            for (const msg of [...debugs, ...warns]) {
                expect(msg, action).to.not.include('1234');
            }
        }
    });

    it('still aborts on triggered before the lockout check', async () => {
        const { page, timers } = createLockPage('alarm', 'triggered');

        await page.onButtonEvent({ action: 'D1', opt: '0000' });
        expect(page.pinLock.failCount).to.equal(0);
        expect(timers).to.have.length(0);
    });
});

/**
 * Status 5 (triggeredDisarmable): set from outside like 4, the page looks like armed (button5–8 with D1–D4,
 * numpad on), only icon and flashing as 4 - disarming with the PIN works like armed, the lockout stays.
 */
describe('lib/pages/pageAlarm - status 5 triggered, disarmable', () => {
    beforeEach(() => {
        sinon.stub(Page.prototype, 'update').resolves();
    });
    afterEach(() => {
        sinon.restore();
    });

    function text(value: string): { getTranslatedString: () => Promise<string> } {
        return { getTranslatedString: async (): Promise<string> => Promise.resolve(value) };
    }

    function createStatusPage(
        status: string,
        approved = false,
        alarmType: 'alarm' | 'unlock' = 'alarm',
    ): ReturnType<typeof createLockPage> {
        const p = createLockPage(alarmType, status);
        p.page.items.data = {
            button5: text('Disarm'),
            button6: text('Night'),
            approved: { getBoolean: async (): Promise<boolean> => Promise.resolve(approved) },
        };
        p.page.setMode = async (): Promise<void> => Promise.resolve();
        return p;
    }

    /**
     * @param msg panel message
     * @returns the last 12 fields: button1, status1 … status4, icon, color, numpad, flashing
     */
    function fields(msg: string): string[] {
        const parts = msg.split('~');
        return parts.slice(-12);
    }

    it('shows the buttons of armed with the icon and flashing of triggered', async () => {
        const five = createStatusPage('triggeredDisarmable');
        await five.page.update();
        const armed = createStatusPage('armed');
        await armed.page.update();
        const four = createStatusPage('triggered');
        await four.page.update();

        const f5 = fields(five.sent.at(-1)!);
        const fArmed = fields(armed.sent.at(-1)!);
        const f4 = fields(four.sent.at(-1)!);
        expect(f5.slice(0, 8)).to.deep.equal(['Disarm', 'D1', 'Night', 'D2', '', '', '', '']);
        expect(f5.slice(0, 8)).to.deep.equal(fArmed.slice(0, 8));
        // icon and color like 4, numpad like armed, flashing like 4
        expect(f5.slice(8, 10)).to.deep.equal(f4.slice(8, 10));
        expect(f5.slice(8, 10)).to.not.deep.equal(fArmed.slice(8, 10));
        expect(f5[10]).to.equal('enable');
        expect(f5[11]).to.equal('enable');
        expect(fArmed[11]).to.equal('disable');
        // 4 unchanged: own text, no buttons
        expect(f4.slice(0, 4)).to.deep.equal(['triggered', '', '', '']);
    });

    it('PIN + D1 disarms: without approval to 0, with approval to 3 (pending)', async () => {
        const free = createStatusPage('triggeredDisarmable');
        await free.page.onButtonEvent({ action: 'D1', opt: '1234' });
        expect(free.page.status).to.equal('disarmed');

        const approval = createStatusPage('triggeredDisarmable', true);
        await approval.page.onButtonEvent({ action: 'D1', opt: '1234' });
        expect(approval.page.status).to.equal('pending');
    });

    it('a wrong PIN locks like armed and the lockout is shown', async () => {
        const { page, timers, sent } = createStatusPage('triggeredDisarmable');

        await page.onButtonEvent({ action: 'D1', opt: '0000' });
        expect(page.status).to.equal('triggeredDisarmable');
        expect(page.pinLock.failCount).to.equal(1);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([2000]);
        expect(sent.at(-1)).to.include('locked_for').and.include(' 2 s');

        await page.onButtonEvent({ action: 'D1', opt: '1234' });
        expect(page.status, 'correct PIN must not disarm during the lockout').to.equal('triggeredDisarmable');
        expect(page.pinLock.failCount).to.equal(2);
    });

    it('status 4 stays locked: correct PIN + D1 changes nothing', async () => {
        const { page, timers } = createStatusPage('triggered');

        await page.onButtonEvent({ action: 'D1', opt: '1234' });
        expect(page.status).to.equal('triggered');
        expect(page.pinLock.failCount).to.equal(0);
        expect(timers).to.have.length(0);
    });

    it('an unlock page treats 5 like 4', async () => {
        const five = createStatusPage('triggeredDisarmable', false, 'unlock');
        await five.page.update();
        const four = createStatusPage('triggered', false, 'unlock');
        await four.page.update();
        expect(five.sent.at(-1)).to.equal(four.sent.at(-1));

        await five.page.onButtonEvent({ action: 'U1', opt: '1234' });
        expect(five.page.status).to.equal('triggeredDisarmable');
    });

    it('takes 5 from the status state, values outside the list still become disarmed', async () => {
        const { page } = createStatusPage('armed');
        page.items.data.statusState = { options: { dp: `${NS}.${PATH}.status` } };
        page.delayUpdate = (): void => undefined;

        await page.onStateChange(`${NS}.${PATH}.status`, { old: {}, new: { val: 5, ack: false } });
        expect(page.status).to.equal('triggeredDisarmable');
        await page.onStateChange(`${NS}.${PATH}.status`, { old: {}, new: { val: 6, ack: false } });
        expect(page.status).to.equal('disarmed');
    });
});

/**
 * Invalid numbers in the status state (not a whole number 0..5) became undefined when read and
 * silently disarmed on a change. Now both give 'disarmed' with one warning per new invalid value,
 * and the state itself is not overwritten.
 */
describe('lib/pages/pageAlarm - invalid status values', () => {
    const ID = `${NS}.${PATH}.status`;

    function createReadPage(): ReturnType<typeof createLockPage> & {
        setVal: (v: number) => void;
        writes: { dp: string; val: unknown }[];
    } {
        const p = createLockPage('alarm', 'armed');
        let val = 0;
        const writes: { dp: string; val: unknown }[] = [];
        p.page.useStates = true;
        p.page.library = {
            getTranslation: (key: string): string => key,
            readdb: (dp: string): { val: number } | undefined => (dp === `${PATH}.status` ? { val } : undefined),
            writedp: async (dp: string, v: unknown): Promise<void> => {
                writes.push({ dp, val: v });
                return Promise.resolve();
            },
        };
        p.page.items.data = { statusState: { options: { dp: ID } } };
        p.page.delayUpdate = (): void => undefined;
        return {
            ...p,
            setVal: (v: number): void => {
                val = v;
            },
            writes,
        };
    }

    for (const bad of [7, -1, 2.5]) {
        it(`reading ${bad} gives disarmed with exactly one warning`, async () => {
            const { page, warns, setVal, writes } = createReadPage();
            setVal(bad);
            expect(await page.getStatus()).to.equal('disarmed');
            expect(await page.getStatus()).to.equal('disarmed');
            expect(await page.getStatus()).to.equal('disarmed');
            expect(warns).to.deep.equal([`alarm page alarm1: invalid status ${bad} in ${ID}, using 0 (disarmed)`]);
            expect(writes).to.deep.equal([]);
        });

        it(`a change to ${bad} gives disarmed with exactly one warning and keeps the state`, async () => {
            const { page, warns, setVal, writes } = createReadPage();
            setVal(bad);
            await page.onStateChange(ID, { old: {}, new: { val: bad, ack: false } });
            expect(page.status).to.equal('disarmed');
            // the following reads of the unchanged value do not warn again
            expect(await page.getStatus()).to.equal('disarmed');
            expect(warns).to.deep.equal([`alarm page alarm1: invalid status ${bad} in ${ID}, using 0 (disarmed)`]);
            expect(writes).to.deep.equal([]);
        });
    }

    it('warns again for a new invalid value, NaN only once', async () => {
        const { page, warns, setVal } = createReadPage();
        setVal(7);
        await page.getStatus();
        setVal(NaN);
        await page.getStatus();
        await page.getStatus();
        setVal(1);
        expect(await page.getStatus()).to.equal('armed');
        setVal(7);
        await page.getStatus();
        expect(warns).to.have.length(3);
    });

    it('valid values 0-5 give their status without a warning', async () => {
        const expected = ['disarmed', 'armed', 'arming', 'pending', 'triggered', 'triggeredDisarmable'];
        const { page, warns, setVal, writes } = createReadPage();
        for (let v = 0; v <= 5; v++) {
            setVal(v);
            expect(await page.getStatus()).to.equal(expected[v]);
            await page.onStateChange(ID, { old: {}, new: { val: v, ack: false } });
            expect(page.status).to.equal(expected[v]);
        }
        expect(warns).to.deep.equal([]);
        expect(writes.map(w => w.val)).to.deep.equal([0, 1, 2, 3, 4, 5]);
    });
});

/**
 * A page with shared status (isGlobal) on several panels shares one PIN lockout: one counter,
 * one wait time, one timer, no matter which panel the attempt comes from.
 */
describe('lib/pages/pageAlarm - shared PIN lockout', () => {
    beforeEach(() => {
        sinon.stub(Page.prototype, 'update').resolves();
    });
    afterEach(() => {
        sinon.restore();
    });

    function createPanels(isGlobal: boolean): {
        a: ReturnType<typeof createLockPage>;
        b: ReturnType<typeof createLockPage>;
        timers: Timer[];
        controller: any;
    } {
        const timers: Timer[] = [];
        const controller: any = Object.create(Controller.prototype);
        const a = createLockPage('alarm', 'disarmed', timers);
        const b = createLockPage('alarm', 'disarmed', timers);
        Object.assign(controller, {
            adapter: createFakeAdapter(timers),
            globalPinLocks: new Map(),
            panels: [a, b].map(p => ({
                getPagebyUniqueID: (name: string): unknown => (name === p.page.name ? p.page : null),
            })),
        });
        for (const [i, p] of [a, b].entries()) {
            p.page.isGlobal = isGlobal;
            p.page.basePanel = { name: `panel${i + 1}`, controller };
        }
        return { a, b, timers, controller };
    }

    it('a wrong PIN on panel A locks panel B too', async () => {
        const { a, b, timers } = createPanels(true);

        await a.page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(a.sent.at(-1)).to.include('locked_for').and.include(' 2 s');
        expect(b.sent.at(-1), 'panel B shows the lockout').to.include('locked_for').and.include(' 2 s');

        // correct PIN on panel B during the lockout: rejected, shared counter rises
        await b.page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(b.page.status).to.equal('disarmed');
        expect(a.page.pinLock).to.equal(b.page.pinLock);
        expect(b.page.pinLock.failCount).to.equal(2);
        expect(activeTimers(timers).map(t => t.ms)).to.deep.equal([4000]);
        expect(a.sent.at(-1)).to.include(' 4 s');
        expect(b.sent.at(-1)).to.include(' 4 s');
        expect(b.warns.at(-1)).to.equal('PIN attempt during lockout rejected. try 2! Delay next attempt by 4 seconds');
    });

    it('the expiry frees both panels, lockout lifted before the panel message', async () => {
        const { a, b, timers } = createPanels(true);
        const lockAtSend: boolean[] = [];
        for (const p of [a, b]) {
            p.page.sendToPanel = (msg: string): void => {
                p.sent.push(msg);
                lockAtSend.push(p.page.pinLock.locked);
            };
        }

        await a.page.onButtonEvent({ action: 'A1', opt: '0000' });
        lockAtSend.length = 0;
        a.sent.length = 0;
        b.sent.length = 0;
        await fire(activeTimers(timers)[0]);

        expect(a.sent).to.have.length(1);
        expect(b.sent).to.have.length(1);
        for (const msg of [...a.sent, ...b.sent]) {
            expect(msg).to.not.include('locked_for');
            expect(msg).to.include('~enable~');
        }
        expect(lockAtSend).to.deep.equal([false, false]);

        await b.page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(b.page.status).to.equal('armed');
        expect(a.page.pinLock.failCount).to.equal(0);
    });

    it('keeps pages without shared status separate', async () => {
        const { a, b, timers } = createPanels(false);

        await a.page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(b.sent, 'panel B gets no lockout message').to.have.length(0);
        expect(a.page.pinLock).to.not.equal(b.page.pinLock);

        await b.page.onButtonEvent({ action: 'A1', opt: '1234' });
        expect(b.page.status).to.equal('armed');
        expect(b.page.pinLock.failCount).to.equal(0);
        expect(a.page.pinLock.failCount).to.equal(1);
        expect(a.page.pinLock.locked).to.equal(true);
        expect(b.page.pinLock.locked).to.equal(false);
        expect(activeTimers(timers).filter(t => t.ms === 2000)).to.have.length(1);
    });

    it('deleting one page keeps the shared lockout, the controller clears it', async () => {
        const { a, b, timers, controller } = createPanels(true);
        sinon.stub(Page.prototype, 'delete').resolves();

        await a.page.onButtonEvent({ action: 'A1', opt: '0000' });
        await a.page.delete();
        expect(b.page.pinLock.locked).to.equal(true);
        expect(activeTimers(timers)).to.have.length(1);

        controller.panels = [];
        await controller.delete();
        expect(controller.globalPinLocks.size).to.equal(0);
        expect(activeTimers(timers)).to.have.length(0);
    });
});

/**
 * NSKnob: the same message as for the NSPanel plus the fields 27 to 32 - the seconds left of the lockout, whether a code
 * is needed and the result of the last input.
 */
describe('lib/pages/pageAlarm - model knob', () => {
    const NAV = 'button~bSubPrev~~65535~~~button~bSubNext~~65535~~';
    let clock: sinon.SinonFakeTimers;
    beforeEach(() => {
        // only the clock: the timers of the page are collected by the fake adapter
        clock = sinon.useFakeTimers({ now: 1_000_000, toFake: ['Date'] });
        sinon.stub(Page.prototype, 'update').resolves();
    });
    afterEach(() => {
        clock.restore();
        sinon.restore();
    });

    const text = (val: string): { getTranslatedString: () => Promise<string>; getString: () => Promise<string> } => ({
        getTranslatedString: async () => Promise.resolve(val),
        getString: async () => Promise.resolve(val),
    });

    function createModelPage(
        model: string,
        alarmType: 'alarm' | 'unlock',
        status: string,
        data: Record<string, unknown> = {},
    ): ReturnType<typeof createLockPage> {
        const result = createLockPage(alarmType, status);
        Object.assign(result.page, {
            basePanel: { name: 'panel1', info: { nspanel: { model } } },
            getNavigation: (): string => NAV,
            items: {
                card: 'cardAlarm',
                data: { headline: text('Haus'), button1: text('Anwesend'), button5: text('Aus'), ...data },
            },
        });
        return result;
    }

    /**
     * @param message an entityUpd
     * @returns its fields, field 1 is the headline
     */
    const fieldsOf = (message: string | undefined): string[] => (message ?? '').split('~');
    const tail = (message: string | undefined): string[] => fieldsOf(message).slice(27);

    const STATES = [
        ['unlock', 'armed'],
        ['unlock', 'triggered'],
        ['alarm', 'disarmed'],
        ['alarm', 'armed'],
        ['alarm', 'arming'],
        ['alarm', 'pending'],
        ['alarm', 'triggered'],
        ['alarm', 'triggeredDisarmable'],
    ] as const;

    it('fields 1 to 26 are those of the NSPanel in every state, behind them code needed and nothing else', async () => {
        for (const [type, status] of STATES) {
            const knob = createModelPage('knob', type, status);
            const eu = createModelPage('eu', type, status);
            await knob.page.update();
            await eu.page.update();
            const f = fieldsOf(knob.sent[0]);
            expect(f.length - 1, `${type} ${status}`).to.equal(KNOB_ALARM_FIELD_COUNT);
            expect(f.slice(0, 27).join('~'), `${type} ${status}`).to.equal(eu.sent[0]);
            expect(f.slice(27), `${type} ${status}`).to.deep.equal(['', '', '', '', '1', '']);
            expect(f[14], `${type} ${status}`).to.equal('alarm1');
        }
    });

    it('every other model gets exactly the message of before, also after an input', async () => {
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p']) {
            const { page, sent, timers } = createModelPage(model, 'unlock', 'armed');
            await page.update();
            const icon = fieldsOf(sent[0])[23];
            expect(sent[0], model).to.equal(
                `entityUpd~Haus~${NAV}~alarm1~unlock~U1~~~~~~~${icon}~${fieldsOf(sent[0])[24]}~enable~enable`,
            );
            await page.onButtonEvent({ action: 'U1', opt: '1234' });
            // a door without a target: no answer, as before
            expect(sent, model).to.have.length(1);
            expect(timers, model).to.have.length(0);
            await page.onButtonEvent({ action: 'U1', opt: '0000' });
            expect(fieldsOf(sent[1]), model).to.have.length(27);
        }
    });

    it('field 31 is 0 without a code', async () => {
        const { page, sent } = createModelPage('knob', 'alarm', 'disarmed');
        page.pin = '';
        await page.update();
        expect(tail(sent[0])).to.deep.equal(['', '', '', '', '0', '']);
    });

    it('PIN 0 is no code on a knob: field 31 is 0 and an input without a code is accepted', async () => {
        for (const [type, action] of [
            ['alarm', 'A1'],
            ['unlock', 'U1'],
        ] as const) {
            const { page, sent, timers, warns } = createModelPage(
                'knob',
                type,
                type === 'alarm' ? 'disarmed' : 'armed',
            );
            page.pin = '0';
            await page.update();
            expect(tail(sent[0]), type).to.deep.equal(['', '', '', '', '0', '']);
            await page.onButtonEvent({ action, opt: '' });
            expect(page.pinLock.failCount, type).to.equal(0);
            expect(warns, type).to.deep.equal([]);
            await fire(activeTimers(timers)[0]);
            expect(tail(sent[1]), type).to.deep.equal(['', '', '', '', '0', 'ok']);
        }
    });

    it('only exactly 0 is no code on a knob', async () => {
        for (const pin of ['00', '10', '1234']) {
            const { page, sent } = createModelPage('knob', 'alarm', 'disarmed');
            page.pin = pin;
            await page.onButtonEvent({ action: 'A1', opt: '' });
            expect(tail(sent.at(-1)), pin).to.deep.equal(['', '', '', '2', '1', 'fail']);
        }
    });

    it('PIN 0 stays a PIN on every other model: nothing entered is wrong, 0 is right', async () => {
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p']) {
            const wrong = createModelPage(model, 'alarm', 'disarmed');
            wrong.page.pin = '0';
            await wrong.page.onButtonEvent({ action: 'A1', opt: '' });
            expect(wrong.page.status, model).to.equal('disarmed');
            expect(wrong.page.pinLock.failCount, model).to.equal(1);
            const right = createModelPage(model, 'alarm', 'disarmed');
            right.page.pin = '0';
            await right.page.onButtonEvent({ action: 'A1', opt: '0' });
            expect(right.page.status, model).to.equal('armed');
            expect(right.page.pinLock.failCount, model).to.equal(0);
        }
    });

    it('a wrong code: fail once, the seconds count down and end with the lockout', async () => {
        for (const type of ['alarm', 'unlock'] as const) {
            const { page, sent, timers } = createModelPage('knob', type, 'armed');
            const action = type === 'alarm' ? 'D1' : 'U1';
            await page.onButtonEvent({ action, opt: '0000' });
            expect(tail(sent.at(-1)), type).to.deep.equal(['', '', '', '2', '1', 'fail']);
            // an attempt during the lockout doubles it
            await page.onButtonEvent({ action, opt: '1234' });
            expect(tail(sent.at(-1)), type).to.deep.equal(['', '', '', '4', '1', 'fail']);
            clock.tick(1500);
            await page.update();
            expect(tail(sent.at(-1)), type).to.deep.equal(['', '', '', '3', '1', '']);
            // the text for the HMI stays the whole time
            expect(fieldsOf(sent.at(-1))[17], type).to.equal(' 4 s');
            clock.tick(2499);
            await page.update();
            expect(tail(sent.at(-1))[3], type).to.equal('1');
            clock.tick(1);
            await fire(activeTimers(timers)[0]);
            expect(tail(sent.at(-1)), type).to.deep.equal(['', '', '', '', '1', '']);
        }
    });

    it('the right code: ok once, with the new status', async () => {
        for (const [status, action, text1] of [
            ['disarmed', 'A1', 'Aus'],
            ['armed', 'D1', 'Anwesend'],
            ['triggeredDisarmable', 'D1', 'Anwesend'],
        ]) {
            const { page, sent, timers } = createModelPage('knob', 'alarm', status);
            await page.onButtonEvent({ action, opt: '1234' });
            expect(activeTimers(timers), status).to.have.length(1);
            await fire(activeTimers(timers)[0]);
            expect(sent, status).to.have.length(1);
            expect(fieldsOf(sent[0])[15], status).to.equal(text1);
            expect(tail(sent[0]), status).to.deep.equal(['', '', '', '', '1', 'ok']);
            await page.update();
            expect(tail(sent[1])[5], status).to.equal('');
        }
    });

    it('with a confirmation from outside: ok together with arming', async () => {
        const approved = { getBoolean: async (): Promise<boolean> => Promise.resolve(true) };
        const { page, sent, timers } = createModelPage('knob', 'alarm', 'disarmed', { approved });
        await page.onButtonEvent({ action: 'A1', opt: '1234' });
        await fire(activeTimers(timers)[0]);
        expect(fieldsOf(sent[0])[15]).to.equal('arming');
        expect(tail(sent[0])).to.deep.equal(['', '', '', '', '1', 'ok']);
    });

    it('a door without a target answers ok as well', async () => {
        const { page, sent, timers } = createModelPage('knob', 'unlock', 'armed');
        await page.onButtonEvent({ action: 'U1', opt: '1234' });
        await fire(activeTimers(timers)[0]);
        expect(sent).to.have.length(1);
        expect(fieldsOf(sent[0])[16]).to.equal('U1');
        expect(fieldsOf(sent[0])[KNOB_ALARM_FIELDS.result]).to.equal('ok');
    });

    it('a door with a target: the next page is the answer, the door has no old result when it is shown again', async () => {
        sinon.stub(Page.prototype as any, 'onVisibilityChange').resolves();
        const { page, sent, timers } = createModelPage('knob', 'unlock', 'armed', { setNavi: text('flur') });
        const targets: string[] = [];
        page.basePanel.navigation = {
            setTargetPageByName: async (name: string): Promise<void> => {
                targets.push(name);
                page.visibility = false;
                await page.onVisibilityChange(false);
            },
        };
        await page.onButtonEvent({ action: 'U1', opt: '1234' });
        expect(targets).to.deep.equal(['flur']);
        expect(timers).to.have.length(0);
        page.visibility = true;
        await page.onVisibilityChange(true);
        await page.update();
        expect(sent).to.have.length(1);
        expect(tail(sent[0])).to.deep.equal(['', '', '', '', '1', '']);
    });

    it('shared status: both knobs show the lockout, only the one with the input the result', async () => {
        const a = createModelPage('knob', 'alarm', 'disarmed');
        const b = createModelPage('knob', 'alarm', 'disarmed');
        const controller: any = Object.create(Controller.prototype);
        Object.assign(controller, {
            adapter: createFakeAdapter([]),
            globalPinLocks: new Map(),
            panels: [a, b].map(p => ({ getPagebyUniqueID: (): unknown => p.page })),
        });
        for (const p of [a, b]) {
            p.page.isGlobal = true;
            p.page.basePanel.controller = controller;
        }
        await a.page.onButtonEvent({ action: 'A1', opt: '0000' });
        expect(tail(a.sent.at(-1))).to.deep.equal(['', '', '', '2', '1', 'fail']);
        expect(tail(b.sent.at(-1))).to.deep.equal(['', '', '', '2', '1', '']);
    });

    it('the page list and pageType name the page cardAlarm', () => {
        const { page } = createModelPage('knob', 'unlock', 'armed');
        page.card = 'cardAlarm';
        expect(page.getKnobPageType()).to.equal('cardAlarm');
        page.basePanel.navigation = { knobPageTypeField: (): string => '7?2' };
        expect(page.getPageTypePayload()).to.equal('pageType~cardAlarm~7?2');
    });

    it('the texts 33 to 39 of knobCfg', () => {
        expect(KNOB_TEXTS.slice(32).map(key => knobTexts('de')[key])).to.deep.equal([
            'Offen',
            'Falsch',
            'gesperrt',
            'gelöscht',
            'Löschen',
            'Optionen',
            'Code fehlt',
        ]);
        expect(KNOB_TEXTS[8]).to.equal('noAnswer');
    });
});
