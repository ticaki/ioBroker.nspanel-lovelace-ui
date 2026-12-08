/**
 * TFT 6.3.0 reports when a screensaver reaches its standby brightness: `event,standby,<page>,1,<brightness>`
 * (HMI/tools/screensaver_standby_event.py, the web panel sends it as well). The adapter mirrors it in
 * `panels.<name>.info.standby` and writes the state on a change only.
 */
import { expect } from 'chai';
import { Panel } from './panel';

function setup(): { panel: Panel; logs: string[]; written: [string, unknown][] } {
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
        panelSend: { onDisplayAck: noop },
        library: {
            writedp: async (id: string, val: unknown): Promise<void> => {
                written.push([id, val]);
            },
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

describe('lib/controller/panel - standby event of TFT 6.3.0', () => {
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
});
