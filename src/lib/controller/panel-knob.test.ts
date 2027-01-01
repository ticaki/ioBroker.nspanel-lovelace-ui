/** What the panel model `knob` does differently: see src/lib/types/knob.ts */
import { expect } from 'chai';
import { Page } from '../classes/Page';
import { Screensaver } from '../pages/screensaver';
import { crcPrefix, panelFrameCrc } from '../tools/crc16';
import type { NSpanelModel } from '../types/types';
import { KNOB_CFG_FIELD_COUNT, KNOB_CFG_FIELDS, KNOB_TEXTS } from '../types/knob';
import { KNOB_CFG_DELAY, Panel } from './panel';
import { PanelSend } from './panel-message';

const noop = (): void => undefined;
const OTHER_MODELS: readonly NSpanelModel[] = ['eu', 'us-l', 'us-p', 'web-l', 'web-p'];

function setup(model: NSpanelModel): { panel: Panel; written: unknown[][]; sent: string[]; tasmota: string[] } {
    const written: unknown[][] = [];
    const sent: string[] = [];
    const tasmota: string[] = [];
    const panel = Object.create(Panel.prototype) as Panel;
    Object.assign(panel, {
        name: 'A0',
        topic: 'knob',
        _initDone: true,
        _isOnline: true,
        _standby: true,
        options: {},
        screenSaver: { endWakeTapRun: noop },
        info: { nspanel: { model, displayVersion: '0.0.9' }, tasmota: { net: { IPAddress: '' } } },
        detach: { left: false, right: false },
        library: {
            writedp: async (...args: unknown[]): Promise<void> => {
                written.push(args);
                return Promise.resolve();
            },
            readdb: (): null => null,
            getLocalLanguage: (): string => 'de',
        },
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        sendToPanel: (payload: string): void => void sent.push(payload),
        sendToTasmota: (topic: string, payload: string): void => void tasmota.push(`${topic} ${payload}`),
        adapter: {
            config: { panels: [{ topic: 'knob', ip: '10.0.0.2', knob: { mode: 'direct', focusTimeout: 5 } }] },
            knobImages: { baseUrl: (ip: string): string => `http://1.2.3.4:8091/${ip}/` },
        },
    });
    return { panel, written, sent, tasmota };
}

describe('lib/controller/panel - knob', () => {
    it('has everything that is tied to a TFT version', () => {
        expect(setup('knob').panel.meetsVersion('6.4.0')).to.equal(true);
        for (const model of OTHER_MODELS) {
            expect(setup(model).panel.meetsVersion('6.4.0'), model).to.equal(false);
        }
    });

    it('writes every rotate event, also the same value again', async () => {
        const { panel, written } = setup('knob');
        for (const steps of ['-3', '-3', '2']) {
            const event = panel['convertToEvent'](`{"CustomRecv":"event,rotate,${steps}"}`);
            expect(event?.method).to.equal('rotate');
            if (event) {
                await panel.HandleIncomingMessage(event);
            }
        }
        expect(written.filter(w => w[0] === 'panels.A0.buttons.rotate')).to.deep.equal([
            ['panels.A0.buttons.rotate', -3, null, true, true],
            ['panels.A0.buttons.rotate', -3, null, true, true],
            ['panels.A0.buttons.rotate', 2, null, true, true],
        ]);
        // the first one woke the display
        expect(written[0].slice(0, 2)).to.deep.equal(['panels.A0.info.standby', false]);
    });

    it('ignores a rotate event without a number and on another model', async () => {
        for (const [model, field] of [
            ['knob', 'x'],
            ['knob', '0'],
            ['eu', '3'],
        ] as const) {
            const { panel, written } = setup(model);
            await panel['onRotate'](field);
            expect(written, `${model} ${field}`).to.deep.equal([]);
        }
    });

    it('gets its settings, no other model does', () => {
        const { panel, sent } = setup('knob');
        panel['sendKnobCfg']();
        expect(sent).to.have.length(1);
        expect(sent[0]).to.match(/^knobCfg~1~5~http:\/\/1\.2\.3\.4:8091\/10\.0\.0\.2\/~An\?Aus\?.*\?Stufe~0~0$/);
        for (const model of OTHER_MODELS) {
            const other = setup(model);
            other.panel['sendKnobCfg']();
            expect(other.sent, model).to.deep.equal([]);
        }
    });

    describe('acceleration of turning a value', () => {
        const ID = 'panels.A0.cmd.knobAcceleration';
        // a panel whose timers run when the test says so
        function timed(model: NSpanelModel): ReturnType<typeof setup> & { run: () => void; timers: (() => void)[] } {
            const base = setup(model);
            const timers: (() => void)[] = [];
            Object.assign(base.panel.adapter, {
                setTimeout: (callback: () => void, ms: number): number => {
                    expect(ms).to.equal(KNOB_CFG_DELAY);
                    timers.push(callback);
                    return timers.length;
                },
                clearTimeout: (): void => void timers.splice(0),
            });
            return { ...base, timers, run: (): void => timers.splice(0).forEach(callback => callback()) };
        }
        const write = (panel: Panel, val: unknown): Promise<void> =>
            panel.onStateChange(ID, { val, ack: false } as never);

        it('a written value is confirmed and sent with all fields, without a new page', async () => {
            const { panel, sent, written, run } = timed('knob');
            await write(panel, 50);
            expect(written.map(w => w.slice(0, 2))).to.deep.equal([[ID, 50]]);
            expect(sent, 'not before the delay').to.deep.equal([]);
            run();
            expect(sent).to.have.length(1);
            const fields = sent[0].split('~');
            expect(fields).to.have.length(KNOB_CFG_FIELD_COUNT + 1);
            expect(fields.slice(0, 4)).to.deep.equal(['knobCfg', '1', '5', 'http://1.2.3.4:8091/10.0.0.2/']);
            expect(fields[KNOB_CFG_FIELDS.texts].split('?')).to.have.length(KNOB_TEXTS.length);
            expect(fields.slice(5)).to.deep.equal(['0', '50']);
        });

        it('a dragged slider sends once, the last value', async () => {
            const { panel, sent, written, timers, run } = timed('knob');
            for (const value of [10, 11, 12, 40, 73]) {
                await write(panel, value);
            }
            expect(written.map(w => w[1])).to.deep.equal([10, 11, 12, 40, 73]);
            expect(timers).to.have.length(1);
            run();
            expect(sent.map(p => p.split('~')[KNOB_CFG_FIELDS.acceleration])).to.deep.equal(['73']);
            await write(panel, 0);
            run();
            expect(sent.map(p => p.split('~')[KNOB_CFG_FIELDS.acceleration])).to.deep.equal(['73', '0']);
        });

        it('limits the value', async () => {
            for (const [value, expected] of [
                [250, 100],
                [-5, 0],
                [33.4, 33],
                ['x', 0],
                [null, 0],
            ] as const) {
                const { panel, sent, written, run } = timed('knob');
                await write(panel, value);
                run();
                expect(written[0].slice(0, 2), String(value)).to.deep.equal([ID, expected]);
                expect(sent[0].split('~')[KNOB_CFG_FIELDS.acceleration], String(value)).to.equal(String(expected));
            }
        });

        it('ignores a confirmed value, another panel and another model', async () => {
            const { panel, sent, written, timers } = timed('knob');
            await panel.onStateChange(ID, { val: 50, ack: true } as never);
            await panel.onStateChange('panels.B1.cmd.knobAcceleration', { val: 50, ack: false } as never);
            expect([sent, written, timers]).to.deep.equal([[], [], []]);
            for (const model of OTHER_MODELS) {
                const other = timed(model);
                await write(other.panel, 50);
                expect([other.sent, other.written, other.timers], model).to.deep.equal([[], [], []]);
            }
        });

        it('sends nothing to a knob that is offline or gone, the start brings the value', async () => {
            const offline = timed('knob');
            await write(offline.panel, 60);
            Object.assign(offline.panel, { _isOnline: false });
            offline.run();
            expect(offline.sent).to.deep.equal([]);
            offline.panel['sendKnobCfg']();
            expect(offline.sent[0].split('~')[KNOB_CFG_FIELDS.acceleration]).to.equal('60');
            const gone = timed('knob');
            await write(gone.panel, 60);
            Object.assign(gone.panel, { unload: true });
            gone.run();
            expect(gone.sent).to.deep.equal([]);
        });
    });

    it('its browser twin loads the pictures from the web server', () => {
        const { panel, sent } = setup('knob');
        panel.options.kind = 'web';
        panel['sendKnobCfg']();
        expect(sent[0]).to.match(/^knobCfg~1~5~\/knobimg\/~/);
    });

    it('the state of the standby follows the messages of a dimmed page', async () => {
        const { panel, written } = setup('knob');
        for (const value of ['0', '1', '0']) {
            const event = panel['convertToEvent'](`{"CustomRecv":"event,standby,cardGrid,${value},0"}`);
            if (event) {
                await panel.HandleIncomingMessage(event);
            }
        }
        expect(written.map(w => w.slice(0, 2))).to.deep.equal([
            ['panels.A0.info.standby', false],
            ['panels.A0.info.standby', true],
            ['panels.A0.info.standby', false],
        ]);
    });

    it('Rule3 stays untouched', () => {
        const knob = setup('knob');
        knob.panel.sendRules();
        expect(knob.tasmota).to.deep.equal([]);
        const eu = setup('eu');
        eu.panel.sendRules();
        expect(eu.tasmota).to.have.length(2);
    });
});

describe('lib/controller/panel-message - knob', () => {
    function send(
        payload: string,
        nspanel: { model: string; berryDriverVersion?: number },
        isVirtual = false,
    ): { published: string[]; errors: string[] } {
        const published: string[] = [];
        const errors: string[] = [];
        const adapter = {
            log: { silly: noop, debug: noop, info: noop, warn: noop, error: (m: string) => errors.push(m) },
            config: {},
            setTimeout: (): number => 1,
            clearTimeout: noop,
        };
        const channel = {
            subscribe: async (): Promise<void> => Promise.resolve(),
            publish: async (_topic: string, p: string): Promise<void> => {
                published.push(p);
                return Promise.resolve();
            },
        };
        const panelSend = new PanelSend(adapter as never, {
            name: 'test',
            channel: channel as never,
            topic: 'knob',
            panel: { isOnline: true, isVirtual, info: { nspanel } } as never,
        });
        panelSend.addMessage(payload, false);
        return { published, errors };
    }

    it('gets the crc without a Berry driver, its browser twin gets the plain message', () => {
        expect(send('time~12:26', { model: 'knob' }).published).to.deep.equal([
            `${crcPrefix(panelFrameCrc('time~12:26'))}time~12:26`,
        ]);
        expect(send('time~12:26', { model: 'knob' }, true).published).to.deep.equal(['time~12:26']);
        expect(send('time~12:26', { model: 'eu', berryDriverVersion: 11 }).published).to.deep.equal(['time~12:26']);
    });

    it('drops a message over 1017 bytes also in the browser, only for this model', () => {
        const long = `entityUpd~${'x'.repeat(1008)}`;
        expect(send(long, { model: 'knob' }, true).published).to.deep.equal([]);
        expect(send(long, { model: 'knob' }, true).errors).to.have.length(1);
        expect(send(long, { model: 'web-p' }, true).published).to.deep.equal([long]);
    });
});

describe('lib/classes/Page - pageType of another page of the same card', () => {
    /**
     * Two pages with the real sendType on one panel.
     *
     * @param model panel model
     * @param isScreensaver pages of the screensaver instead of a grid
     */
    function pages(model: NSpanelModel, isScreensaver = false): { a: Page; b: Page; sent: string[] } {
        const sent: string[] = [];
        const basePanel = { name: 'p', lastCard: '', info: { nspanel: { model } } };
        const page = (): Page => {
            const p = Object.create(Page.prototype) as Page;
            Object.assign(p, {
                card: isScreensaver ? 'screensaver5' : 'cardGrid',
                isScreensaver,
                lastCardCounter: 0,
                basePanel,
                log: { debug: noop },
                sendToPanel: (payload: string): void => void sent.push(payload),
            });
            return p;
        };
        return { a: page(), b: page(), sent };
    }

    it('knob: every other page, but only once per page', () => {
        const { a, b, sent } = pages('knob');
        a.sendType();
        a.sendType();
        b.sendType();
        a.sendType();
        expect(sent).to.deep.equal(new Array<string>(3).fill('pageType~cardGrid'));
    });

    it('the screensaver and every other model: as before', () => {
        const saver = pages('knob', true);
        saver.a.sendType();
        saver.b.sendType();
        expect(saver.sent).to.have.length(1);
        for (const model of OTHER_MODELS) {
            const { a, b, sent } = pages(model);
            a.sendType();
            b.sendType();
            a.sendType();
            expect(sent, model).to.have.length(1);
        }
    });
});

describe('lib/pages/screensaver - knob', () => {
    /**
     * The weatherUpdate of a screensaver `tiles` with a favorit, one bottom item and one indicator with a long press.
     *
     * @param model panel model
     * @param icon icon of the favorit
     * @param knobImage picture set for the screensaver
     * @param mainIcon the screensaver has a main icon
     */
    async function weather(model: NSpanelModel, icon: string, knobImage?: string, mainIcon = true): Promise<string[]> {
        const item = (modeScr: string, n: number, glyph = 'i'): unknown => ({
            id: `0?${n}`,
            config: { modeScr },
            dataItems: { type: 'button', data: modeScr === 'indicator' ? { longPress: {} } : {} },
            isEnabled: async (): Promise<boolean> => Promise.resolve(true),
            getPageItemPayload: async (): Promise<string> => Promise.resolve(`text~0?${n}~${glyph}~${n}~n${n}~v${n}`),
        });
        const saver = Object.create(Screensaver.prototype) as Screensaver;
        Object.assign(saver, {
            pageItems: [
                item('favorit', 1, icon),
                item('bottom', 2),
                item('indicator', 3),
                ...(mainIcon ? [item('mainIcon', 4)] : []),
            ],
            card: 'screensaver5',
            config: { card: 'screensaver5', mode: 'tiles', model, knobImage },
            step: 0,
            adapter: { knobImages: { weatherImageId: (name: string): string => `w-${name}-00000000` } },
            basePanel: { isVirtual: false, meetsVersion: (): boolean => true, info: { nspanel: { model } } },
        });
        const message = await saver.getData(['left', 'bottom', 'indicator', 'alternate', 'favorit', 'mainIcon']);
        return message ? saver.weatherPayload(message).split('~') : [];
    }

    it('favorit in front, mask, picture and main icon behind the indicators', async () => {
        const fields = await weather('knob', '\uE598');
        expect(fields).to.have.length(87);
        expect(fields.slice(1, 7)).to.deep.equal(['', '', '\uE598', '1', 'n1', 'v1']);
        expect(fields.slice(7, 13)).to.deep.equal(['', '', 'i', '2', 'n2', 'v2']);
        expect(fields.slice(37, 43)).to.deep.equal(['', '0?3', 'i', '3', 'n3', 'v3']);
        expect(fields[79]).to.equal('1');
        expect(fields[80]).to.equal('w-sonnig-00000000');
        // never with an id
        expect(fields.slice(81)).to.deep.equal(['', '', 'i', '4', 'n4', 'v4']);
    });

    it('without a main icon its fields are empty, another model never gets it', async () => {
        const fields = await weather('knob', '\uE598', undefined, false);
        expect(fields).to.have.length(87);
        expect(fields.slice(81)).to.deep.equal(['', '', '', '', '', '']);
        expect(await weather('eu', '\uE598')).to.deep.equal(await weather('eu', '\uE598', undefined, false));
    });

    it('a long press never opens the list of a selection, on another model it does', () => {
        for (const [model, type, opens] of [
            ['knob', 'input_sel', false],
            ['knob', 'light', true],
            ['eu', 'input_sel', true],
        ] as const) {
            const indicator = { config: { modeScr: 'indicator', longPressPopup: 1 }, dataItems: { type: 'text' } };
            const saver = Object.create(Screensaver.prototype) as Screensaver;
            Object.assign(saver, {
                pageItems: [indicator, { config: { type } }],
                basePanel: { info: { nspanel: { model } } },
            });
            expect(saver.supportsIndicatorLongPress(indicator as never), `${model} ${type}`).to.equal(opens);
        }
    });

    it('own picture, no picture, no weather icon', async () => {
        expect((await weather('knob', '\uE598', 'u-1a2b3c4d'))[80]).to.equal('u-1a2b3c4d');
        expect((await weather('knob', '\uE598', 'none'))[80]).to.equal('');
        expect((await weather('knob', 'x'))[80]).to.equal('');
    });

    it('only an indicator can be pressed, whatever a script configures', () => {
        for (const [model, favorit] of [
            ['knob', false],
            ['eu', true],
        ] as const) {
            const saver = Object.create(Screensaver.prototype) as Screensaver;
            Object.assign(saver, { basePanel: { info: { nspanel: { model } } } });
            const item = (modeScr: string): Parameters<Screensaver['isIndicatorKey']>[0] =>
                ({ config: { modeScr }, dataItems: { type: 'button', data: { setNavi: {}, longPress: {} } } }) as never;
            expect(saver.isIndicatorKey(item('favorit')), model).to.equal(favorit);
            expect(saver.isIndicatorKey(item('mainIcon')), model).to.equal(favorit);
            expect(saver.hasIndicatorLongPress(item('favorit')), model).to.equal(favorit);
            expect(saver.isIndicatorKey(item('indicator')), model).to.equal(true);
            expect(saver.hasIndicatorLongPress(item('indicator')), model).to.equal(true);
        }
    });

    it('a timer in the clock does not use up the press, on another model it does', async () => {
        for (const [model, used] of [
            ['knob', false],
            ['eu', true],
        ] as const) {
            const saver = Object.create(Screensaver.prototype) as Screensaver;
            Object.assign(saver, {
                clockTimer: {},
                lastSent: new Map(),
                basePanel: { info: { nspanel: { model } } },
                refreshTimer: async (): Promise<object> => Promise.resolve({ status: 'running' }),
                HandleTime: async (): Promise<void> => Promise.resolve(),
                HandleNotification: async (): Promise<void> => Promise.resolve(),
            });
            expect(await saver.onTimerTap('bExit', '2'), model).to.equal(used);
        }
    });

    it('eu: no favorit and no picture', async () => {
        const fields = await weather('eu', '\uE598');
        expect(fields).to.have.length(74);
        expect(fields.slice(1, 7)).to.deep.equal(['', '', 'i', '2', 'n2', 'v2']);
    });
});
