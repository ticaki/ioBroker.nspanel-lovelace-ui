/**
 * Shortened `weatherUpdate` of screensaver2/screensaver5 (TFT SCREENSAVER_PARTIAL_UPDATE_MIN_VERSION+,
 * `HMI/tools/weather_partial_update.py`): a slot that did not change since the last `weatherUpdate` goes out as `-`
 * and 5 empty fields, the HMI skips it. Only when the display acknowledged the last `weatherUpdate` itself and nothing
 * happened since then that may have reset the page - everything else goes out complete.
 */
import { expect } from 'chai';
import sinon from 'sinon';
import { PanelSend } from '../controller/panel-message';
import { panelFrameCrc } from '../tools/crc16';
import {
    partialWeatherPayload,
    Screensaver,
    SCREENSAVER_PARTIAL_UPDATE_MIN_VERSION,
    UNCHANGED_SLOT,
} from './screensaver';

const TOPIC = 'tasmota/test';
const noop = (): void => undefined;

// a slot as getData normalises it: the type field empty
const slot = (n: number, value: string): string => `~0?${n}~i${n}~${n}~n${n}~${value}`;
// weatherUpdate with 3 slots and the long press mask
const wu = (a: string, b: string, c: string, mask = '0'): string =>
    ['weatherUpdate', slot(1, a), slot(2, b), slot(3, c), mask].join('~');
const SKIP = `${UNCHANGED_SLOT}~~~~~`;

describe('lib/pages/screensaver - partialWeatherPayload', () => {
    it('marks the unchanged slots, keeps the changed ones and the mask', () => {
        expect(partialWeatherPayload(wu('1', '2', '3'), wu('1', '20', '3', '4'))).to.equal(
            ['weatherUpdate', SKIP, slot(2, '20'), SKIP, '4'].join('~'),
        );
    });

    it('sends it complete when every slot changed, the slot count differs or a type field is not empty', () => {
        expect(partialWeatherPayload(wu('1', '2', '3'), wu('4', '5', '6'))).to.equal(undefined);
        expect(partialWeatherPayload(wu('1', '2', '3'), `${wu('1', '2', '3')}~${slot(4, 'x')}`)).to.equal(undefined);
        const typed = wu('1', '2', '3').replace('weatherUpdate~~', 'weatherUpdate~text~');
        expect(partialWeatherPayload(typed, typed.replace('~3~0', '~4~0'))).to.equal(undefined);
        expect(partialWeatherPayload('color~1~2', 'color~1~3')).to.equal(undefined);
    });

    it('marks all slots when only the mask changed', () => {
        expect(partialWeatherPayload(wu('1', '2', '3'), wu('1', '2', '3', '1'))).to.equal(
            ['weatherUpdate', SKIP, SKIP, SKIP, '1'].join('~'),
        );
    });
});

type Fixture = {
    saver: Screensaver;
    send: PanelSend;
    published: string[];
    /** hands a complete weatherUpdate to the screensaver (sendWeather) */
    weather: (payload: string) => void;
    /** a message of the screensaver as sendToPanel sends it */
    other: (payload: string, ackForType?: boolean) => void;
    /** the display acknowledges the head of the queue with event,ack,<crc> */
    ack: () => Promise<void>;
    /** last published weatherUpdate */
    lastWeather: () => string | undefined;
};

function setup(
    card: 'screensaver' | 'screensaver2' | 'screensaver3' | 'screensaver5' = 'screensaver2',
    panel: { isVirtual?: boolean; version?: string } = { version: SCREENSAVER_PARTIAL_UPDATE_MIN_VERSION },
): Fixture {
    const published: string[] = [];
    const adapter: any = {
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        config: { debugLogMqtt: false, additionalLog: false },
        unload: false,
        setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
        clearTimeout: (t: ReturnType<typeof setTimeout>) => clearTimeout(t),
    };
    const channel: any = {
        subscribe: async (): Promise<void> => undefined,
        unsubscribe: noop,
        publish: async (_topic: string, payload: string): Promise<void> => {
            published.push(payload);
        },
    };
    const send = new PanelSend(adapter, { name: 'test', channel, topic: TOPIC, panel: { isOnline: true } as any });
    send.displayAck = true;
    const saver = Object.create(Screensaver.prototype) as Screensaver;
    const s: any = saver;
    Object.assign(saver, {
        card,
        config: { card },
        unload: false,
        name: '#scr',
        log: adapter.log,
        adapter,
        lastSent: new Map(),
        activeNotification: false,
        notifyHidden: false,
        indicatorPopup: undefined,
        sleep: false,
        basePanel: {
            isVirtual: panel.isVirtual === true,
            meetsVersion: (v: string): boolean =>
                panel.version !== undefined && panel.version.localeCompare(v, undefined, { numeric: true }) >= 0,
            panelSend: send,
        },
        sendToPanel: (payload: string, ackForType: boolean): void => s.sendToPanelClass(payload, ackForType),
    });
    return {
        saver,
        send,
        published,
        weather: (payload: string): void => s.sendWeather(payload),
        other: (payload: string, ackForType = false): void => s.sendToPanel(payload, ackForType),
        ack: async (): Promise<void> => {
            await Promise.resolve();
            const head = published.at(-1);
            if (head !== undefined) {
                send.onDisplayAck(head.startsWith('pageType~') ? 'renderCurrentPage' : 'ack', panelFrameCrc(head));
            }
            await Promise.resolve();
        },
        lastWeather: (): string | undefined => published.filter(p => p.startsWith('weatherUpdate~')).at(-1),
    };
}

describe('lib/pages/screensaver - shortened weatherUpdate', () => {
    let clock: sinon.SinonFakeTimers;
    let f: Fixture;

    beforeEach(() => {
        clock = sinon.useFakeTimers();
    });
    afterEach(async () => {
        await f.send.delete();
        clock.restore();
    });

    // first weatherUpdate (complete) and its display ack
    async function start(fixture: Fixture): Promise<void> {
        f = fixture;
        f.weather(wu('1', '2', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '2', '3'));
        await f.ack();
        await clock.tickAsync(20);
    }

    it('one changed slot: only that slot, the others marked, the memory keeps the complete message', async () => {
        await start(setup('screensaver2'));
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(['weatherUpdate', SKIP, slot(2, '20'), SKIP, '0'].join('~'));
        expect((f.saver as any).lastSent.get('weatherUpdate')).to.equal(wu('1', '20', '3'));
        // the shortened one is acknowledged: the next one is shortened against the complete state
        await f.ack();
        f.weather(wu('10', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(['weatherUpdate', slot(1, '10'), SKIP, SKIP, '0'].join('~'));
    });

    it('screensaver5 is shortened too, time/date/statusUpdate in between do not matter', async () => {
        await start(setup('screensaver5'));
        for (const payload of ['time~12:00', 'statusUpdate~a~1~b~2', 'date~Monday']) {
            f.other(payload);
            await clock.tickAsync(20);
            await f.ack();
        }
        f.weather(wu('1', '2', '30'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(['weatherUpdate', SKIP, SKIP, slot(3, '30'), '0'].join('~'));
    });

    it('complete when the last weatherUpdate is not acknowledged by the display yet', async () => {
        f = setup('screensaver2');
        f.weather(wu('1', '2', '3'));
        await clock.tickAsync(20);
        f.weather(wu('1', '20', '3'));
        expect((f.saver as any).partialWeather(wu('1', '20', '30'))).to.equal(undefined);
    });

    it("complete when only Tasmota's Done came (no display ack within the timeout)", async () => {
        f = setup('screensaver2');
        f.weather(wu('1', '2', '3'));
        await clock.tickAsync(20);
        await f.send.onMessage(`${TOPIC}/stat/RESULT`, '{"CustomSend":"Done"}');
        await clock.tickAsync(600);
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
    });

    for (const [name, payload, ackForType] of [
        ['color~', 'color~1~2~3', false],
        ['a popup (indicator long press)', 'pageType~popupLight~Name~0?1~i', true],
        ['the pageType of the screensaver', 'pageType~screensaver2~~1?2?3?4', true],
        ['a notification', 'notify~Head~Text~1~2', false],
        ['dimmode', 'dimmode~10~100~0~65535', false],
    ] as const) {
        it(`complete after ${name}`, async () => {
            await start(setup('screensaver2'));
            f.other(payload, ackForType);
            await clock.tickAsync(20);
            await f.ack();
            await clock.tickAsync(20);
            f.weather(wu('1', '20', '3'));
            await clock.tickAsync(20);
            expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
        });
    }

    it('complete after a message another part of the adapter queued directly (e.g. a popup of the panel)', async () => {
        await start(setup('screensaver2'));
        f.send.addMessage('pageType~popupNotify', true);
        await clock.tickAsync(20);
        await f.ack();
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
    });

    it('complete when another message was queued behind the last weatherUpdate before its ack', async () => {
        f = setup('screensaver2');
        f.weather(wu('1', '2', '3'));
        await clock.tickAsync(20);
        f.send.addMessage('color~1~2', false);
        await f.ack();
        await clock.tickAsync(20);
        await f.ack();
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
    });

    it('complete after a page loaded by the display (renderCurrentPage)', async () => {
        await start(setup('screensaver2'));
        f.send.onDisplayAck('renderCurrentPage', 0);
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
    });

    it('complete after a reconnect (queue cleared) and after a restart of the display (startup)', async () => {
        await start(setup('screensaver2'));
        f.send.resetMessageDB();
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
        await f.ack();
        f.send.displayAck = false;
        f.send.displayAck = true;
        f.weather(wu('1', '20', '30'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '30'));
    });

    it('complete after a weatherUpdate the HMI dropped behind a notification, also once it is tapped away', async () => {
        await start(setup('screensaver2'));
        Object.assign(f.saver, { activeNotification: true, notifyHidden: false });
        f.weather(wu('1', '20', '3'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
        await f.ack();
        // a touch cleared the notification on the HMI - no message to the panel
        Object.assign(f.saver, { notifyHidden: true });
        f.weather(wu('1', '20', '30'));
        await clock.tickAsync(20);
        expect(f.lastWeather()).to.equal(wu('1', '20', '30'));
    });

    for (const [name, card, panel] of [
        ['an older TFT (6.3.0)', 'screensaver2', { version: '6.3.0' }],
        ['a web panel', 'screensaver2', { isVirtual: true, version: '99.0.0' }],
        ['screensaver (standard/alternate)', 'screensaver', undefined],
        ['screensaver3 (easyview)', 'screensaver3', undefined],
    ] as const) {
        it(`always complete for ${name}`, async () => {
            f = setup(card, panel);
            f.weather(wu('1', '2', '3'));
            await clock.tickAsync(20);
            await f.ack();
            f.weather(wu('1', '20', '3'));
            await clock.tickAsync(20);
            expect(f.lastWeather()).to.equal(wu('1', '20', '3'));
        });
    }
});
