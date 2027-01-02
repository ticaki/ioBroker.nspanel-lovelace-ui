import { expect } from 'chai';
import {
    HttpApiControl,
    HttpApiOffError,
    parseHttpApiAnswer,
    parseHttpApiStatus,
    type HttpApiTarget,
} from './http-api';

const TARGET: HttpApiTarget = { id: 'AA', topic: 'nspanel/hall', referer: false };

/** A Tasmota behind a broker: answers `SetOption128` at once, unless it is offline */
class Device {
    on: boolean;
    online = true;
    allowed = true;
    pending = false;
    readonly sent: string[] = [];
    private listeners: { topic: string; listener: (topic: string, message: string) => Promise<boolean> }[] = [];
    readonly control: HttpApiControl;

    constructor(on: boolean) {
        this.on = on;
        const noop = (): void => {};
        this.control = new HttpApiControl({
            allowed: () => this.allowed,
            publish: async (topic, payload) => {
                this.sent.push(`${topic} ${payload}`.trim());
                if (this.online && topic === 'nspanel/hall/cmnd/SetOption128') {
                    this.on = payload === '' ? this.on : payload === '1';
                    await this.receive('no json');
                    await this.receive('{"CustomSend":"Done"}');
                    await this.receive(JSON.stringify({ SetOption128: this.on ? 'ON' : 'OFF' }));
                }
            },
            subscribe: async (topic, listener) => {
                this.listeners.push({ topic, listener });
                return Promise.resolve();
            },
            unsubscribe: listener => {
                this.listeners = this.listeners.filter(l => l.listener !== listener);
            },
            // the timeout of an answer is over at once
            timer: callback => {
                const timeout = setTimeout(callback, 5);
                return () => clearTimeout(timeout);
            },
            isRestorePending: () => this.pending,
            setRestorePending: async (_id, pending) => {
                this.pending = pending;
                return Promise.resolve();
            },
            log: { debug: noop, info: noop, warn: noop },
        });
    }

    get listening(): number {
        return this.listeners.length;
    }

    private async receive(message: string): Promise<void> {
        for (const entry of [...this.listeners]) {
            if (entry.topic === 'nspanel/hall/stat/RESULT' && (await entry.listener(entry.topic, message))) {
                this.listeners = this.listeners.filter(l => l !== entry);
            }
        }
    }
}

const failure = async (run: Promise<unknown>): Promise<unknown> => {
    try {
        await run;
    } catch (e) {
        return e;
    }
    return undefined;
};

describe('lib/tools/http-api', () => {
    it('reads the option from Status 0: bit 14 of the fifth element', () => {
        const status = (hex: string): unknown => ({ StatusLOG: { SetOption: ['0', '0', '0', '0', hex, '0'] } });
        expect(parseHttpApiStatus(status('00004000'))).to.equal(true);
        expect(parseHttpApiStatus(status('FFFFBFFF'))).to.equal(false);
        expect(parseHttpApiStatus({ StatusLOG: {} })).to.equal(undefined);
        expect(parseHttpApiStatus(null)).to.equal(undefined);
    });

    it('reads the answer to the command', () => {
        expect(parseHttpApiAnswer({ SetOption128: 'ON' })).to.equal(true);
        expect(parseHttpApiAnswer({ SetOption128: 'OFF' })).to.equal(false);
        expect(parseHttpApiAnswer({ SetOption127: 'ON' })).to.equal(undefined);
        expect(parseHttpApiAnswer('ON')).to.equal(undefined);
    });

    it('on: the process runs, nothing is switched', async () => {
        const d = new Device(true);
        expect(await d.control.run(TARGET, async () => Promise.resolve(7))).to.equal(7);
        expect(d.sent).to.deep.equal(['nspanel/hall/cmnd/SetOption128']);
        expect(d.listening).to.equal(0);
    });

    it('off: on while the process runs, off again afterwards', async () => {
        const d = new Device(false);
        const during = await d.control.run(TARGET, async () => Promise.resolve([d.on, d.pending]));
        expect(during).to.deep.equal([true, true]);
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });

    it('off again also when the process fails, its error comes through', async () => {
        const d = new Device(false);
        const e = await failure(d.control.run(TARGET, async () => Promise.reject(new Error('fetch failed'))));
        expect(e).to.be.instanceOf(Error).with.property('message', 'fetch failed');
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });

    it('not allowed and off: the process does not run', async () => {
        const d = new Device(false);
        d.allowed = false;
        let ran = false;
        const work = async (): Promise<void> => {
            ran = true;
            return Promise.resolve();
        };
        expect(await failure(d.control.run(TARGET, work))).to.be.instanceOf(HttpApiOffError);
        expect(await failure(d.control.run({ ...TARGET, referer: true }, work))).to.be.instanceOf(HttpApiOffError);
        expect([ran, d.on, d.pending]).to.deep.equal([false, false, false]);
        d.on = true;
        await d.control.run(TARGET, work);
        expect([ran, d.on]).to.deep.equal([true, true]);
    });

    it('a knob is reached with its Referer, a new device is not known: nothing is sent', async () => {
        const d = new Device(false);
        await d.control.run({ ...TARGET, referer: true }, async () => Promise.resolve());
        await d.control.run(undefined, async () => Promise.resolve());
        expect(d.sent).to.deep.equal([]);
    });

    it('no answer over MQTT: the process runs as it is', async () => {
        const d = new Device(false);
        d.online = false;
        d.allowed = false;
        expect(await d.control.run(TARGET, async () => Promise.resolve('sent'))).to.equal('sent');
        expect([d.pending, d.listening]).to.deep.equal([false, 0]);
    });

    it('a restart: switched off at once and checked again when the panel is back', async () => {
        const d = new Device(false);
        await d.control.run(TARGET, async () => Promise.resolve(), { restarts: true });
        expect([d.on, d.pending]).to.deep.equal([false, true]);
        // the restart lost it
        d.on = true;
        await d.control.onPanelReport('AA', 'nspanel/hall');
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });

    it('the panel is gone when the process ends: switched off when it reports back', async () => {
        const d = new Device(false);
        await d.control.run(TARGET, async () => {
            d.online = false;
            return Promise.resolve();
        });
        expect([d.on, d.pending]).to.deep.equal([true, true]);
        d.online = true;
        await d.control.onPanelReport('AA', 'nspanel/hall', true);
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });

    it('a report does not disturb a running process, and a panel nobody switched stays on', async () => {
        const d = new Device(false);
        const during = await d.control.run(TARGET, async () => {
            await d.control.onPanelReport('AA', 'nspanel/hall', true);
            return d.on;
        });
        expect(during).to.equal(true);
        d.on = true;
        await d.control.onPanelReport('AA', 'nspanel/hall', true);
        expect(d.on).to.equal(true);
    });

    it('two processes at once: off after the last one', async () => {
        const d = new Device(false);
        let finish: () => void = () => {};
        const long = d.control.run(
            TARGET,
            async () =>
                await new Promise<void>(resolve => {
                    finish = resolve;
                }),
        );
        await d.control.run(TARGET, async () => Promise.resolve());
        expect(d.on).to.equal(true);
        finish();
        await long;
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });

    it('the user switches it on meanwhile: it stays on', async () => {
        const d = new Device(false);
        await d.control.run(TARGET, async () => await d.control.cancel('AA'));
        expect([d.on, d.pending]).to.deep.equal([true, false]);
    });

    it('factory reset: nothing to restore, after a failed one it is', async () => {
        const d = new Device(false);
        await d.control.run(TARGET, async () => Promise.resolve(), { forget: true });
        expect([d.sent.at(-1), d.pending]).to.deep.equal(['nspanel/hall/cmnd/SetOption128 1', false]);
        d.on = false;
        await failure(d.control.run(TARGET, async () => Promise.reject(new Error('x')), { forget: true }));
        expect([d.on, d.pending]).to.deep.equal([false, false]);
    });
});
