/** What the panel model `knob` does differently: see src/lib/types/knob.ts */
import { expect } from 'chai';
import sinon from 'sinon';
import { Page } from '../classes/Page';
import { Icons } from '../const/icon_mapping';
import { Screensaver } from '../pages/screensaver';
import { crcPrefix, panelFrameCrc } from '../tools/crc16';
import type { KnobUserImageOptions } from '../tools/knob-user-image';
import type { NSpanelModel } from '../types/types';
import {
    KNOB_CFG_FIELD_COUNT,
    KNOB_CFG_FIELDS,
    KNOB_TEXTS,
    KNOB_WEATHER_FIELD_COUNT_ANALOG,
    KNOB_WEATHER_FIELDS,
    knobWeatherPhoto,
    parseKnobWeatherExtension,
    type KnobWeatherImage,
    type KnobZenithValue,
} from '../types/knob';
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

    it('hands the value of a rotate event to the screensaver, the steps are written as before', async () => {
        const { panel, written } = setup('knob');
        const values: number[] = [];
        Object.assign(panel, {
            screenSaver: {
                endWakeTapRun: noop,
                onKnobRotate: async (value: number): Promise<void> => Promise.resolve(void values.push(value)),
            },
        });
        for (const fields of ['3,41', '5,100', '-1,20.5', '1,1', '-2,0', '-3', '2,x', '4,']) {
            const event = panel['convertToEvent'](`{"CustomRecv":"event,rotate,${fields}"}`);
            if (event) {
                await panel.HandleIncomingMessage(event);
            }
        }
        expect(written.filter(w => w[0] === 'panels.A0.buttons.rotate').map(w => w[1])).to.deep.equal([
            3, 5, -1, 1, -2, -3, 2, 4,
        ]);
        expect(values).to.deep.equal([41, 100, 20.5, 1, 0]);
        // no steps: nothing at all, also no value
        await panel['onRotate']('0', '41');
        await panel['onRotate']('x', '41');
        expect(values).to.have.length(5);
        // another model never gets there
        const eu = setup('eu');
        Object.assign(eu.panel, { screenSaver: panel.screenSaver });
        await eu.panel['onRotate']('3', '41');
        expect(values).to.have.length(5);
    });

    it('gets its settings, no other model does', () => {
        const { panel, sent } = setup('knob');
        panel['sendKnobCfg']();
        expect(sent).to.have.length(1);
        expect(sent[0]).to.match(
            /^knobCfg~1~5~http:\/\/1\.2\.3\.4:8091\/10\.0\.0\.2\/~An\?Aus\?.*\?Stufe\?Kein Titel\?.*\?Zufall\?Keine Einträge\?Keine Daten\?Mo\?Di\?Mi\?Do\?Fr\?Sa\?So\?Offen\?.*\?Code fehlt~0~0~0~2$/,
        );
        expect(panel.knobSaverKind).to.equal('ring');
        for (const model of OTHER_MODELS) {
            const other = setup(model);
            other.panel['sendKnobCfg']();
            expect(other.sent, model).to.deep.equal([]);
        }
    });

    it('tells the kind of the screensaver in field 7, a panel that is no knob always has the ring', () => {
        const { panel, sent } = setup('knob');
        panel.adapter.config.panels[0].knob = { mode: 'focus', screensaver: 'analog' };
        expect(panel.knobSaverKind).to.equal('analog');
        panel['sendKnobCfg']();
        const fields = sent[0].split('~');
        expect(fields).to.have.length(KNOB_CFG_FIELD_COUNT + 1);
        expect(fields[KNOB_CFG_FIELDS.saverKind]).to.equal('1');
        for (const model of OTHER_MODELS) {
            const other = setup(model);
            other.panel.adapter.config.panels[0].knob = { screensaver: 'analog' };
            expect(other.panel.knobSaverKind, model).to.equal('ring');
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
            expect(fields.slice(5)).to.deep.equal(['0', '50', '0', '2']);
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

    describe('entry of the alarm code', () => {
        const ID = 'panels.A0.cmd.knobAlarmInput';
        function timed(model: NSpanelModel): ReturnType<typeof setup> & { run: () => void; timers: (() => void)[] } {
            const base = setup(model);
            const timers: (() => void)[] = [];
            Object.assign(base.panel.adapter, {
                setTimeout: (callback: () => void): number => timers.push(callback),
                clearTimeout: (): void => void timers.splice(0),
            });
            return { ...base, timers, run: (): void => timers.splice(0).forEach(callback => callback()) };
        }
        const write = (panel: Panel, val: unknown): Promise<void> =>
            panel.onStateChange(ID, { val, ack: false } as never);
        const field = (payload: string): string => payload.split('~')[KNOB_CFG_FIELDS.alarmInput];

        it('is the safe until something else is written', () => {
            const { panel, sent } = setup('knob');
            panel['sendKnobCfg']();
            expect(sent.map(field)).to.deep.equal(['2']);
        });

        it('a written way is confirmed and sent with all fields, without a new page', async () => {
            const { panel, sent, written, run } = timed('knob');
            for (const value of [0, 1, 2]) {
                await write(panel, value);
                run();
            }
            expect(written.map(w => w.slice(0, 2))).to.deep.equal([
                [ID, 0],
                [ID, 1],
                [ID, 2],
            ]);
            expect(sent.map(field)).to.deep.equal(['0', '1', '2']);
            expect(
                sent.every(p => p.startsWith('knobCfg~') && p.split('~').length === KNOB_CFG_FIELD_COUNT + 1),
            ).to.equal(true);
        });

        it('takes the safe for a value that is no way', async () => {
            for (const value of [7, -1, 'x', null]) {
                const { panel, sent, written, run } = timed('knob');
                await write(panel, value);
                run();
                expect(written[0].slice(0, 2), String(value)).to.deep.equal([ID, 2]);
                expect(sent.map(field), String(value)).to.deep.equal(['2']);
            }
        });

        it('ignores a confirmed value and another model', async () => {
            const { panel, sent, written, timers } = timed('knob');
            await panel.onStateChange(ID, { val: 0, ack: true } as never);
            expect([sent, written, timers]).to.deep.equal([[], [], []]);
            for (const model of OTHER_MODELS) {
                const other = timed(model);
                await write(other.panel, 0);
                expect([other.sent, other.written, other.timers], model).to.deep.equal([[], [], []]);
            }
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

    it('a long press opens the list of a selection like every other popup', () => {
        for (const [model, type, opens] of [
            ['knob', 'input_sel', true],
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

describe('lib/pages/screensaver - knob with the analog clock', () => {
    /** what a test needs of a data item */
    type Data = {
        getNumber: () => Promise<number | null>;
        getBoolean: () => Promise<boolean | null>;
        getString: () => Promise<string | null>;
        getRGBDec: () => Promise<string | null>;
        getObject: () => Promise<object | null>;
        trueType: () => string;
        common: object;
        writeable: boolean;
        setState: (value: unknown) => Promise<void>;
        log: { warn: () => void };
    };
    const writes: unknown[] = [];
    const text = (value: unknown): string | null =>
        typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : null;
    const data = (value: unknown, common: object = {}, writeable = true): Data => ({
        getNumber: async () => Promise.resolve(typeof value === 'number' ? value : null),
        getBoolean: async () => Promise.resolve(typeof value === 'boolean' ? value : null),
        getString: async () => Promise.resolve(text(value)),
        getRGBDec: async () => Promise.resolve(text(value)),
        getObject: async () => Promise.resolve(null),
        trueType: () => typeof value,
        common,
        writeable,
        setState: async (written: unknown): Promise<void> => Promise.resolve(void writes.push(written)),
        log: { warn: noop },
    });

    /**
     * A screensaver of a knob with a favorit, a bottom item, an indicator and a main icon.
     *
     * @param options what differs
     * @param options.kind kind of the screensaver of the panel
     * @param options.model panel model
     * @param options.main data of the main icon: entity1, icon, text1
     * @param options.set the adapter sets the state of the main icon itself
     * @param options.payload the main icon as sent, '' = none
     * @param options.config more of the configuration of the screensaver
     * @param options.favorit icon of the favorit as sent
     */
    function saver(
        options: {
            kind?: 'ring' | 'analog';
            model?: NSpanelModel;
            main?: object;
            set?: boolean;
            payload?: string;
            config?: object;
            favorit?: string;
        } = {},
    ): Screensaver {
        const {
            kind = 'analog',
            model = 'knob',
            main,
            set = true,
            payload = 'text~0?4~L~65159~Stehlampe~35%',
            favorit = '\uE594',
        } = options;
        const item = (modeScr: string, n: number, glyph = 'i'): unknown => ({
            id: `0?${n}`,
            config: { modeScr },
            dataItems: { type: 'button', data: modeScr === 'indicator' ? { longPress: {} } : {} },
            isEnabled: async (): Promise<boolean> => Promise.resolve(true),
            getPageItemPayload: async (): Promise<string> => Promise.resolve(`text~0?${n}~${glyph}~${n}~n${n}~v${n}`),
        });
        const s = Object.create(Screensaver.prototype) as Screensaver;
        writes.splice(0);
        Object.assign(s, {
            pageItems: [
                item('favorit', 1, favorit),
                item('bottom', 2),
                item('indicator', 3),
                ...(payload
                    ? [
                          {
                              id: '0?4',
                              config: { modeScr: 'mainIcon', knobRotateSet: set },
                              dataItems: { type: 'text', data: main ?? {} },
                              isEnabled: async (): Promise<boolean> => Promise.resolve(true),
                              getPageItemPayload: async (): Promise<string> => Promise.resolve(payload),
                          },
                      ]
                    : []),
            ],
            card: 'screensaver5',
            config: { card: 'screensaver5', mode: 'tiles', model, ...options.config },
            step: 0,
            visibility: true,
            log: { debug: noop, warn: noop },
            library: { getTranslation: (text: string): string => text, getLocalLanguage: (): string => 'de' },
            adapter: {
                knobImages: {
                    weatherImageId: (name: KnobWeatherImage, size = 'small', fullMoon = false): string =>
                        `w${size === 'large' ? '197' : ''}-${knobWeatherPhoto(name, fullMoon)}-00000000`,
                },
            },
            basePanel: {
                isVirtual: false,
                meetsVersion: (): boolean => true,
                info: { nspanel: { model } },
                knobSaverKind: model === 'knob' ? kind : 'ring',
            },
        });
        return s;
    }

    /**
     * The `weatherUpdate` as update() builds it.
     *
     * @param s the screensaver
     * @returns the fields, the command first
     */
    async function weather(s: Screensaver): Promise<string[]> {
        const analog = s['knobAnalog'];
        const message = await s.getData(
            analog ? ['favorit', 'mainIcon'] : ['left', 'bottom', 'indicator', 'alternate', 'favorit', 'mainIcon'],
        );
        if (!message) {
            return [];
        }
        if (analog) {
            message.knob = {
                zenith: message.options.mainIcon[0] ? await s['readKnobZenith']() : undefined,
                dateWindow: 'Fr 1',
            };
        }
        const payload = s.weatherPayload(message);
        Object.assign(s, { knobZenith: message.knob?.zenith });
        expect(Buffer.byteLength(payload, 'utf8')).to.be.at.most(1017);
        return payload.split('~');
    }
    const number = (value: number, common: object = { min: 0, max: 100, unit: '%' }, writeable = true): object => ({
        entity1: { value: data(value, common, writeable) },
    });
    const toggle = (value: boolean, more: object = {}): object => ({
        entity1: { value: data(value) },
        icon: { true: { color: data(65_159) }, false: { color: data(23_903) } },
        ...more,
    });

    it('a number: 96 fields, nothing at the rim, the large picture, range and step of the datapoint', async () => {
        const fields = await weather(saver({ main: number(35, { min: 0, max: 100, step: 5, unit: '%' }) }));
        expect(fields.length - 1).to.equal(KNOB_WEATHER_FIELD_COUNT_ANALOG);
        expect(fields.slice(1, 7)).to.deep.equal(['', '', '\uE594', '1', 'n1', 'v1']);
        expect(fields.slice(KNOB_WEATHER_FIELDS.bottom, KNOB_WEATHER_FIELDS.longPressMask).join('')).to.equal('');
        expect(fields[KNOB_WEATHER_FIELDS.longPressMask]).to.equal('0');
        expect(fields[KNOB_WEATHER_FIELDS.image]).to.equal('w197-teilweise-bewoelkt-00000000');
        expect(fields.slice(81, 87)).to.deep.equal(['', '', 'L', '65159', 'Stehlampe', '35%']);
        expect(fields.slice(87)).to.deep.equal(['', 'number', '35', '0', '100', '5', '%', '', '', 'Fr 1']);
    });

    it('without common.step one step is 1 % of the range, without a range 0 to 100', async () => {
        expect((await weather(saver({ main: number(35) }))).slice(88, 94)).to.deep.equal([
            'number',
            '35',
            '0',
            '100',
            '1',
            '%',
        ]);
        expect((await weather(saver({ main: number(127, { min: 0, max: 254 }) }))).slice(88, 94)).to.deep.equal([
            'number',
            '127',
            '0',
            '254',
            '2.54',
            '',
        ]);
        expect((await weather(saver({ main: number(21.5, {}) }))).slice(88, 93)).to.deep.equal([
            'number',
            '21.5',
            '0',
            '100',
            '1',
        ]);
    });

    it('numbers in the unit that is shown: factor and scale of the item, its own unit', async () => {
        const scaled = {
            entity1: {
                value: data(127, { min: 0, max: 254, step: 2.54, unit: 'raw' }),
                minScale: data(0),
                maxScale: data(254),
                unit: data(' %'),
            },
        };
        expect((await weather(saver({ main: scaled }))).slice(88, 94)).to.deep.equal([
            'number',
            '50',
            '0',
            '100',
            '1',
            ' %',
        ]);
        const factor = {
            entity1: { value: data(1500, { min: 0, max: 3000, step: 100, unit: 'W' }), factor: data(0.001) },
        };
        expect((await weather(saver({ main: factor }))).slice(88, 94)).to.deep.equal([
            'number',
            '1.5',
            '0',
            '3',
            '0.1',
            'W',
        ]);
    });

    it('a switch: both colors and both texts, whatever the state is', async () => {
        const texts = { text1: { true: { value: data('an') }, false: { value: data('aus') } } };
        for (const value of [false, true]) {
            const fields = await weather(saver({ main: toggle(value, texts) }));
            expect(fields.slice(87), String(value)).to.deep.equal([
                '',
                'boolean',
                value ? '1' : '0',
                '',
                '',
                '1',
                '',
                '65159:23903',
                'an?aus',
                'Fr 1',
            ]);
        }
        // without texts of its own the knob takes those of knobCfg
        expect((await weather(saver({ main: toggle(true) })))[KNOB_WEATHER_FIELDS.zenithTexts]).to.equal('');
        const empty = { text1: { true: { value: data('') }, false: { value: data('') } } };
        expect((await weather(saver({ main: toggle(true, empty) })))[KNOB_WEATHER_FIELDS.zenithTexts]).to.equal('');
    });

    it('step 0 with "rotate state only" and for a state that cannot be written: shown, not set', async () => {
        for (const [name, s] of [
            ['state only', saver({ main: number(35), set: false })],
            ['read only', saver({ main: number(35, { min: 0, max: 100 }, false) })],
            ['switch, state only', saver({ main: toggle(true), set: false })],
        ] as const) {
            const fields = await weather(s);
            expect(fields[KNOB_WEATHER_FIELDS.zenithKind], name).to.match(/^(number|boolean)$/);
            expect(fields[KNOB_WEATHER_FIELDS.zenithStep], name).to.equal('0');
            await s.onKnobRotate(1);
            expect(writes, name).to.deep.equal([]);
        }
    });

    it('a text, a number without a value or an impossible range: nothing for the rim', async () => {
        for (const [name, main] of [
            ['text', { entity1: { value: data('21,5 °C') } }],
            ['no value', { entity1: { value: { ...data(0), getNumber: async () => Promise.resolve(null) } } }],
            ['range', number(5, { min: 10, max: 10 })],
            ['no state', {}],
        ] as const) {
            const fields = await weather(saver({ main }));
            expect(fields.length - 1, name).to.equal(KNOB_WEATHER_FIELD_COUNT_ANALOG);
            expect(fields.slice(81, 87), name).to.deep.equal(['', '', 'L', '65159', 'Stehlampe', '35%']);
            expect(fields.slice(87), name).to.deep.equal(['', '', '', '', '', '', '', '', '', 'Fr 1']);
        }
    });

    it('without a main icon: 96 fields, the fields 81 to 95 empty', async () => {
        const fields = await weather(saver({ payload: '' }));
        expect(fields.length - 1).to.equal(KNOB_WEATHER_FIELD_COUNT_ANALOG);
        expect(fields.slice(81, 96).join('')).to.equal('');
        expect(fields[KNOB_WEATHER_FIELDS.dateWindow]).to.equal('Fr 1');
    });

    it('the ring stays as it is: 86 fields, the items at the rim, the small picture', async () => {
        const fields = await weather(saver({ kind: 'ring', main: number(35) }));
        expect(fields.length - 1).to.equal(86);
        expect(fields.slice(7, 13)).to.deep.equal(['', '', 'i', '2', 'n2', 'v2']);
        expect(fields[KNOB_WEATHER_FIELDS.image]).to.equal('w-teilweise-bewoelkt-00000000');
        expect(fields.slice(81)).to.deep.equal(['', '', 'L', '65159', 'Stehlampe', '35%']);
    });

    it('no other model ever gets a field behind its own ones', async () => {
        for (const model of OTHER_MODELS) {
            const s = saver({ model, main: number(35) });
            expect(s['knobAnalog'], model).to.equal(false);
            const message = await s.getData(['left', 'bottom', 'indicator', 'alternate', 'favorit', 'mainIcon']);
            if (!message) {
                throw new Error('no message');
            }
            const plain = s.weatherPayload(structuredClone(message));
            // even with the data of the clock in the message
            message.knob = { zenith: { kind: 'boolean', value: true, step: 1 }, dateWindow: 'Fr 1' };
            expect(s.weatherPayload(message), model).to.equal(plain);
            expect(plain, model).to.not.contain('Fr 1');
        }
    });

    it('picture: the large own one, without it the weather picture, none stays none', async () => {
        const image = async (config: object): Promise<string> =>
            (await weather(saver({ config })))[KNOB_WEATHER_FIELDS.image];
        expect(await image({ knobImage: 'u-1a2b3c4d', knobImageLarge: 'u197-5e6f7a8b' })).to.equal('u197-5e6f7a8b');
        // uploaded before there was the clock
        expect(await image({ knobImage: 'u-1a2b3c4d' })).to.equal('w197-teilweise-bewoelkt-00000000');
        expect(await image({ knobImage: 'u-1a2b3c4d', knobImageLarge: 'u-1a2b3c4d' })).to.equal(
            'w197-teilweise-bewoelkt-00000000',
        );
        expect(await image({ knobImage: 'none', knobImageLarge: 'u197-5e6f7a8b' })).to.equal('');
        // a large one alone is not chosen
        expect(await image({ knobImageLarge: 'u197-5e6f7a8b' })).to.equal('w197-teilweise-bewoelkt-00000000');
        // the ring never shows the large one
        const ring = await weather(
            saver({ kind: 'ring', config: { knobImage: 'u-1a2b3c4d', knobImageLarge: 'u197-5e6f7a8b' } }),
        );
        expect(ring[KNOB_WEATHER_FIELDS.image]).to.equal('u-1a2b3c4d');
    });

    it('picture from an address or a state: both screensavers, the weather picture only when there is none', async () => {
        for (const kind of ['ring', 'analog'] as const) {
            const opened: KnobUserImageOptions[] = [];
            const active: boolean[] = [];
            let closed = 0;
            const userImage: { id: string | undefined; setActive: (v: boolean) => void } = {
                id: '',
                setActive: v => active.push(v),
            };
            const s = saver({
                kind,
                config: { knobImage: 'state', knobImageSource: '0_userdata.0.picture' },
            });
            const images = s.adapter.knobImages;
            Object.assign(images ?? {}, {
                openUserImage: async (options: KnobUserImageOptions): Promise<object> => {
                    opened.push(options);
                    return Promise.resolve(userImage);
                },
                closeUserImage: async (): Promise<void> => Promise.resolve(void closed++),
            });
            Object.defineProperty(s, 'controller', { value: { statesControler: {} } });
            await s['initKnobUserImage']();
            await s['initKnobUserImage']();
            expect(opened).to.have.length(1);
            expect(opened[0]).to.include({
                kind: 'state',
                source: '0_userdata.0.picture',
                size: kind === 'analog' ? 'large' : 'small',
            });
            expect(active).to.deep.equal([true]);
            const weatherId = `${kind === 'analog' ? 'w197' : 'w'}-teilweise-bewoelkt-00000000`;
            for (const [id, expected] of [
                ['', ''],
                [undefined, weatherId],
                ['u-1a2b3c4d', 'u-1a2b3c4d'],
            ] as const) {
                userImage.id = id;
                expect((await weather(s))[KNOB_WEATHER_FIELDS.image], `${kind} ${id}`).to.equal(expected);
            }
            // the screensaver opens and closes, the page ends
            Object.assign(s, { clearTimerTick: noop, sendType: noop, rotationLoop: async () => Promise.resolve() });
            Object.assign(s, { sendTimeAfterRender: async () => Promise.resolve(), resetLastMessage: noop });
            await s.onVisibilityChange(false);
            await s.onVisibilityChange(true);
            expect(active).to.deep.equal([true, false, true]);
            expect(closed).to.equal(0);
            const end = sinon.stub(Page.prototype, 'delete').resolves();
            try {
                Object.assign(s, { collectWaits: new Set(), clockTimerListeners: new Set(), timerPatterns: [] });
                await s.delete();
                await s.delete();
            } finally {
                end.restore();
            }
            expect(closed).to.equal(1);
        }
    });

    it('picture from an address or a state: no other model and no own state asks for one', async () => {
        for (const [model, config] of [
            ['eu', { knobImage: 'state', knobImageSource: '0_userdata.0.picture' }],
            ['knob', { knobImage: 'state', knobImageSource: 'nspanel-lovelace-ui.0.x' }],
            ['knob', { knobImage: 'state', knobImageSource: '0_userdata.0.*' }],
            ['knob', { knobImage: 'url', knobImageSource: '' }],
            ['knob', { knobImage: 'none' }],
            ['knob', {}],
        ] as const) {
            const s = saver({ model, config });
            let opened = 0;
            Object.assign(s.adapter, { namespace: 'nspanel-lovelace-ui.0' });
            Object.assign(s.adapter.knobImages ?? {}, { openUserImage: () => opened++ });
            await s['initKnobUserImage']();
            expect(opened, JSON.stringify(config)).to.equal(0);
        }
    });

    it('weather photo: the storm for the tornado icon, the night with the moon of the day', async () => {
        const image = async (favorit: string, kind: 'ring' | 'analog' = 'analog'): Promise<string> =>
            (await weather(saver({ favorit, kind })))[KNOB_WEATHER_FIELDS.image];
        const clock = sinon.useFakeTimers({ now: new Date('2027-01-07T20:24Z'), toFake: ['Date'] });
        try {
            // new moon
            expect(await image(Icons.GetIcon('weather-tornado'))).to.equal('w197-sturm-00000000');
            expect(await image(Icons.GetIcon('weather-hurricane'))).to.equal('w197-sturm-00000000');
            expect(await image(Icons.GetIcon('weather-night'))).to.equal('w197-klare-nacht-sichel-00000000');
            expect(await image(Icons.GetIcon('weather-night-partly-cloudy'))).to.equal(
                'w197-wolkig-nacht-sichel-00000000',
            );
            expect(await image(Icons.GetIcon('weather-sunny'))).to.equal('w197-sonnig-00000000');
            // full moon
            clock.setSystemTime(new Date('2027-01-22T12:17Z'));
            expect(await image(Icons.GetIcon('weather-night'))).to.equal('w197-klare-nacht-vollmond-00000000');
            expect(await image(Icons.GetIcon('weather-night-partly-cloudy'))).to.equal(
                'w197-wolkig-nacht-vollmond-00000000',
            );
            expect(await image(Icons.GetIcon('weather-tornado'))).to.equal('w197-sturm-00000000');
            expect(await image(Icons.GetIcon('weather-sunny'))).to.equal('w197-sonnig-00000000');
            // the ring shows the same photos
            expect(await image(Icons.GetIcon('weather-night'), 'ring')).to.equal('w-klare-nacht-vollmond-00000000');
            expect(await image(Icons.GetIcon('weather-tornado'), 'ring')).to.equal('w-sturm-00000000');
            // an icon without a weather has no picture
            expect(await image(Icons.GetIcon('home'))).to.equal('');
        } finally {
            clock.restore();
        }
    });

    it('rotate with a value sets the number: limited, on the grid, the same value only once', async () => {
        const s = saver({ main: number(35, { min: 0, max: 100, step: 5 }) });
        await weather(s);
        for (const value of [40, 40, 42, 250, 100, -3]) {
            await s.onKnobRotate(value);
        }
        expect(writes).to.deep.equal([40, 100, 0]);
    });

    it('rotate with a value sets the number back into the unit of the state', async () => {
        const s = saver({
            main: {
                entity1: { value: data(127, { min: 0, max: 254 }), minScale: data(0), maxScale: data(254) },
            },
        });
        const zenith = parseKnobWeatherExtension(await weather(s)).zenith;
        expect(zenith).to.deep.equal({
            kind: 'number',
            value: 50,
            min: 0,
            max: 100,
            step: 1,
            unit: '',
        } satisfies KnobZenithValue);
        await s.onKnobRotate(60);
        await s.onKnobRotate(100);
        expect(writes).to.deep.equal([152, 254]);
    });

    it('rotate with a value sets the switch: 1 and 0 only', async () => {
        const s = saver({ main: toggle(false) });
        await weather(s);
        for (const value of [1, 1, 0, 2, 0.5, 1]) {
            await s.onKnobRotate(value);
        }
        expect(writes).to.deep.equal([true, false, true]);
    });

    it('nothing is set while the screensaver is not shown, before its first weatherUpdate and on the ring', async () => {
        const hidden = saver({ main: number(35) });
        await weather(hidden);
        Object.assign(hidden, { visibility: false });
        await hidden.onKnobRotate(40);
        const early = saver({ main: number(35) });
        await early.onKnobRotate(40);
        const ring = saver({ kind: 'ring', main: number(35) });
        await weather(ring);
        await ring.onKnobRotate(40);
        expect(writes).to.deep.equal([]);
    });

    it('the clock always shows the time of day, the ring the timer', async () => {
        for (const [kind, expected] of [
            ['analog', 'time~14:05'],
            ['ring', 'time~4:59'],
        ] as const) {
            const sent: string[] = [];
            const s = saver({ kind });
            Object.assign(s, {
                basePanel: { ...s.basePanel, isOnline: true, isVirtual: true },
                refreshTimer: async (): Promise<object> => Promise.resolve({ status: 'running', text: '4:59' }),
                getData: async (): Promise<object> => Promise.resolve({ options: { time: ['~~~~~14:05'] } }),
                scheduleTimerTick: noop,
                sendColors: noop,
                sendToPanel: (payload: string): void => void sent.push(payload),
            });
            await s.HandleTime();
            expect(
                sent.map(p => p.split('~').slice(0, 2).join('~')),
                kind,
            ).to.deep.equal([expected]);
        }
    });
});
