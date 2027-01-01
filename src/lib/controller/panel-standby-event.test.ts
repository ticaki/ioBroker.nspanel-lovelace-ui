/**
 * TFT 6.4.0 reports when a screensaver reaches its standby brightness: `event,standby,<page>,1,<brightness>`
 * (HMI/tools/screensaver_standby_event.py, the web panel sends it as well). The adapter mirrors it in
 * `panels.<name>.info.standby` and writes the state on a change only.
 */
import { expect } from 'chai';
import { Panel } from './panel';

function setup(stored?: boolean): { panel: Panel; logs: string[]; written: [string, unknown][] } {
    const logs: string[] = [];
    const written: [string, unknown][] = [];
    const noop = (): void => undefined;
    const panel = Object.create(Panel.prototype) as Panel;
    Object.assign(panel, {
        name: 'test',
        _initDone: true,
        _isOnline: true,
        options: {},
        screenSaver: {},
        info: { nspanel: { model: 'eu' } },
        panelSend: { onDisplayAck: noop },
        library: {
            writedp: async (id: string, val: unknown): Promise<void> => {
                written.push([id, val]);
            },
            readdb: (): { val: boolean } | null => (stored === undefined ? null : { val: stored }),
        },
        log: {
            silly: noop,
            debug: noop,
            info: noop,
            warn: (m: string): void => {
                logs.push(`warn: ${m}`);
            },
            error: (m: string): void => {
                logs.push(`error: ${m}`);
            },
        },
        adapter: { config: { debugLogMqtt: false } },
    });
    return { panel, logs, written };
}

describe('lib/controller/panel - standby event of TFT 6.4.0', () => {
    it('parses event,standby,<page>,1,<brightness> without an error log', () => {
        const f = setup();
        const event = f.panel['convertToEvent']('{"CustomRecv":"event,standby,screensaver5,1,15"}');
        expect(event).to.not.equal(null);
        expect(event?.method).to.equal('standby');
        expect(event?.id).to.equal('screensaver5');
        expect(event?.action).to.equal('1');
        expect(event?.opt).to.equal('15');
        expect(f.logs).to.deep.equal([]);
    });

    it('parses a dark display (brightness 0) as well', () => {
        const f = setup();
        const event = f.panel['convertToEvent']('{"CustomRecv":"event,standby,screensaver,1,0"}');
        expect(event?.id).to.equal('screensaver');
        expect(event?.opt).to.equal('0');
    });

    it('writes info.standby once per transition', async () => {
        const f = setup();
        const event = f.panel['convertToEvent']('{"CustomRecv":"event,standby,screensaver2,1,20"}');
        expect(event).to.not.equal(null);
        if (!event) {
            return;
        }
        await f.panel.HandleIncomingMessage(event);
        // the dimmode command makes the display repeat the message - the state is not written again
        await f.panel.HandleIncomingMessage(event);
        expect(f.written).to.deep.equal([['panels.test.info.standby', true]]);
        await f.panel['setStandby'](false);
        await f.panel['setStandby'](false);
        expect(f.written).to.deep.equal([
            ['panels.test.info.standby', true],
            ['panels.test.info.standby', false],
        ]);
        expect(f.logs).to.deep.equal([]);
    });

    it('takes back a true left behind by the last run of the adapter', async () => {
        const f = setup(true);
        await f.panel['restoreStandby']();
        expect(f.written).to.deep.equal([['panels.test.info.standby', false]]);
    });

    it('a tap or long press of an indicator wakes the display: info.standby turns false', async () => {
        for (const msg of [
            'event,buttonPress2,30?0,button,1',
            'event,buttonPress2,30?0,button,2',
            'event,buttonPress3,30?0,button,1',
        ]) {
            const f = setup();
            const calls: string[] = [];
            const screenSaver = {
                isIndicatorEvent: (): boolean => true,
                onIndicatorWakeTap: (): boolean => false,
                onIndicatorLongPress: async (): Promise<boolean> => {
                    calls.push('long');
                    return Promise.resolve(true);
                },
                onIndicatorTap: async (): Promise<boolean> => {
                    calls.push('tap');
                    return Promise.resolve(true);
                },
            };
            Object.assign(f.panel, { screenSaver, _activePage: screenSaver, _standby: true, lastSendTypeDate: 0 });
            const event = f.panel['convertToEvent'](JSON.stringify({ CustomRecv: msg }));
            expect(event?.page, msg).to.equal(30);
            if (!event) {
                return;
            }
            await f.panel.HandleIncomingMessage(event);
            expect(f.written, msg).to.deep.equal([['panels.test.info.standby', false]]);
            expect(calls, msg).to.deep.equal([msg.includes('buttonPress3') ? 'long' : 'tap']);
        }
    });

    it('an event of a normal page leaves info.standby alone', async () => {
        const f = setup();
        const noop = async (): Promise<void> => Promise.resolve();
        const page = { card: 'cardGrid', onPopupRequest: noop, onButtonEvent: noop };
        Object.assign(f.panel, { _activePage: page, _standby: true, lastSendTypeDate: 0 });
        const event = f.panel['convertToEvent']('{"CustomRecv":"event,buttonPress2,3?1?entity1,button"}');
        if (!event) {
            expect.fail('no event');
            return;
        }
        await f.panel.HandleIncomingMessage(event);
        expect(f.written).to.deep.equal([]);
    });

    it('writes nothing at the start when the state is false or does not exist yet', async () => {
        const f = setup(false);
        await f.panel['restoreStandby']();
        const g = setup();
        await g.panel['restoreStandby']();
        expect(f.written).to.deep.equal([]);
        expect(g.written).to.deep.equal([]);
    });
});
