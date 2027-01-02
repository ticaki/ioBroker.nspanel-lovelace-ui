import { expect } from 'chai';
import { Panel } from './panel';
import type * as Types from '../types/types';
import { Icons } from '../const/icon_mapping';
import { DoublePressDetector } from './double-press';

/**
 * `cmd.pagePopup.activate` collects the popup details from the state database. The test drives the
 * handler on a prototype-based Panel with a stubbed readdb and catches the details on their way to the
 * internal state `cmd/popupNotificationCustom` - no adapter, no constructor side effects.
 *
 * @param db state values by id, a missing key stands for a state readdb does not know yet
 * @returns the panel and the details handed to the internal state
 */
function withDb(db: Record<string, { val: unknown } | undefined>): {
    panel: Panel;
    details: Record<string, unknown>[];
    writes: string[];
} {
    const details: Record<string, unknown>[] = [];
    const writes: string[] = [];
    const panel = Object.create(Panel.prototype) as Panel;
    Object.assign(panel, {
        name: 'NSPanel1',
        options: { kind: 'tasmota' },
        library: {
            readdb: (id: string): { val: unknown } | undefined => db[id],
            writedp: async (id: string, val: unknown, _obj: unknown, ack = true): Promise<void> => {
                writes.push(`${id} ${String(val)} ${String(ack)}`);
                return Promise.resolve();
            },
        },
        statesControler: {
            setInternalState: async (_id: string, val: string): Promise<void> => {
                details.push(JSON.parse(val));
                return Promise.resolve();
            },
        },
        controller: { panels: [] },
        buttonsDouble: { left: null, right: null },
        doublePress: new DoublePressDetector<string, number>(
            { setTimeout: (): number => 0, clearTimeout: (): void => undefined },
            (): void => undefined,
        ),
    });
    return { panel, details, writes };
}

describe('Panel.onStateChange - cmd.pagePopup.activate', () => {
    const activate = (panel: Panel, val: boolean = true): Promise<void> => {
        const state: Types.nsPanelState = { val, ack: false, ts: 0, lc: 0, from: '', q: 0 };
        return panel.onStateChange('panels.NSPanel1.cmd.pagePopup.activate', state);
    };

    it('falls back to text size 3 when the textSize state is not known yet', async () => {
        const { panel, details } = withDb({});
        await activate(panel);
        expect(details).to.have.length(1);
        expect(details[0].textSize).to.equal('3');
    });

    it('keeps the configured text size', async () => {
        const { panel, details } = withDb({ 'panels.NSPanel1.cmd.pagePopup.textSize': { val: 5 } });
        await activate(panel);
        expect(details[0].textSize).to.equal('5');
    });

    it('takes headlineFont 1 / 2 from its state, empty or 0 is standard', async () => {
        const cases: [unknown, number | undefined][] = [
            [1, 1],
            [2, 2],
            ['2', 2],
            [0, undefined],
            [null, undefined],
        ];
        for (const [val, expected] of cases) {
            const { panel, details } = withDb({ 'panels.NSPanel1.cmd.pagePopup.headlineFont': { val } });
            await activate(panel);
            expect(details[0].headlineFont, String(val)).to.equal(expected);
        }
        const { panel, details } = withDb({});
        await activate(panel);
        expect(details[0]).to.not.have.property('headlineFont');
    });

    it('takes the fields of popupNotify4 from their states, empty colors stay open', async () => {
        const base = 'panels.NSPanel1.cmd.pagePopup.';
        const { panel, details } = withDb({
            [`${base}signal`]: { val: true },
            [`${base}blink`]: { val: true },
            [`${base}color1`]: { val: '#ff0000' },
            [`${base}color2`]: { val: '' },
        });
        await activate(panel);
        expect(details[0]).to.include({ signal: true, blink: true });
        expect(details[0].color1).to.include({ r: 255, g: 0, b: 0 });
        expect(details[0]).to.not.have.property('color2');
        const old = withDb({});
        await activate(old.panel);
        expect(old.details[0]).to.include({ signal: false, blink: false });
    });

    it('fires on every write without ack and resets the button to false with ack', async () => {
        for (const val of [true, false]) {
            const { panel, details, writes } = withDb({});
            await activate(panel, val);
            expect(details).to.have.length(1);
            expect(writes).to.deep.equal(['panels.NSPanel1.cmd.pagePopup.activate false true']);
        }
    });
});

describe('Panel.onStateChange - cmd.buttons.left/right', () => {
    for (const side of ['left', 'right'] as const) {
        it(`${side}: fires on every write without ack and resets the button to false with ack`, async () => {
            for (const val of [true, false]) {
                const { panel, writes } = withDb({});
                const state: Types.nsPanelState = { val, ack: false, ts: 0, lc: 0, from: '', q: 0 };
                await panel.onStateChange(`panels.NSPanel1.cmd.buttons.${side}`, state);
                expect(writes).to.deep.equal([
                    `panels.NSPanel1.buttons.${side} true true`,
                    `panels.NSPanel1.cmd.buttons.${side} false true`,
                ]);
            }
        });
    }
});

describe('Panel.onDetachButtonEvent - web clone of a hardware panel', () => {
    type Mode = 'button' | 'switch' | 'buttonOnDelayOff' | 'buttonOffDelayOn' | 'buttonDelayOn' | 'buttonDelayOff';
    const stateModes: Mode[] = [
        'button',
        'switch',
        'buttonOnDelayOff',
        'buttonOffDelayOn',
        'buttonDelayOn',
        'buttonDelayOff',
    ];

    /**
     * @param clone a web clone (kind web with sourceTopic) or the hardware panel
     * @param left the configuration of the left button
     * @param leftDouble the double press of the left button, null = none
     * @returns the panel and what it did, in order
     */
    function button(
        clone: boolean,
        left: Record<string, unknown>,
        leftDouble: { action: Record<string, unknown> | null } | null = null,
    ): { panel: Panel; calls: string[]; pressTimers: (() => void)[] } {
        const calls: string[] = [];
        const panel = Object.create(Panel.prototype) as Panel;
        const timers: (() => Promise<void>)[] = [];
        // timers of the double press detection, run by the test; a cleared one becomes a no-op
        const pressTimers: (() => void)[] = [];
        const onTimeout: (key: string) => void = Reflect.get(Panel.prototype, 'onSinglePressTimeout');
        const doublePress = new DoublePressDetector<string, number>(
            {
                setTimeout: (fn: () => void): number => pressTimers.push(fn) - 1,
                clearTimeout: (handle: number): void => {
                    pressTimers[handle] = (): void => undefined;
                },
            },
            key => onTimeout.call(panel, key),
        );
        Object.assign(panel, {
            name: 'NSPanel1',
            options: clone ? { kind: 'web', sourceTopic: 'nspanel1' } : { kind: 'tasmota' },
            buttons: { left, right: null },
            buttonsDouble: { left: leftDouble, right: null },
            doublePress,
            unload: false,
            buttonBackFlipTimeout: { left: undefined, right: undefined },
            log: { error: (m: string): void => void calls.push(`error:${m}`) },
            adapter: {
                unload: false,
                setTimeout: (fn: (...args: unknown[]) => Promise<void>, _ms: number, ...args: unknown[]): number => {
                    timers.push(() => fn(...args));
                    calls.push('timer');
                    return timers.length;
                },
                clearTimeout: (): void => undefined,
            },
            library: {
                writedp: async (id: string, val: unknown): Promise<void> => {
                    calls.push(`write:${id}=${String(val)}`);
                    return Promise.resolve();
                },
            },
            navigation: {
                setTargetPageByName: async (page: string): Promise<void> => {
                    calls.push(`page:${page}`);
                    return Promise.resolve();
                },
            },
            navigateByButton: async (target: string): Promise<void> => {
                calls.push(`navigate:${target}`);
                return Promise.resolve();
            },
        });
        return { panel, calls, pressTimers };
    }
    const state = (calls: string[]): Record<string, unknown> => ({
        setStateTrue: async (): Promise<void> => void calls.push('setStateTrue'),
        setStateFlip: async (): Promise<void> => void calls.push('setStateFlip'),
        setState: async (val: unknown): Promise<void> => void calls.push(`setState:${String(val)}`),
    });
    const press = (panel: Panel): Promise<void> => {
        const s: Types.nsPanelState = { val: true, ack: false, ts: 0, lc: 0, from: '', q: 0 };
        return panel.onStateChange('panels.NSPanel1.cmd.buttons.left', s);
    };

    for (const mode of stateModes) {
        it(`${mode}: cmd.buttons.left switches the state only in the hardware panel`, async () => {
            const hw = button(false, { mode, state: {} });
            Object.assign(hw.panel.buttons!.left!, { state: state(hw.calls) });
            await press(hw.panel);
            expect(hw.calls[0]).to.equal('write:panels.NSPanel1.buttons.left=true');
            expect(hw.calls.some(c => c.startsWith('setState') || c === 'timer')).to.equal(true);

            const web = button(true, { mode, state: {} });
            Object.assign(web.panel.buttons!.left!, { state: state(web.calls) });
            await press(web.panel);
            // only the reset of the command state - no action, no status state buttons.left
            expect(web.calls).to.deep.equal(['write:panels.NSPanel1.cmd.buttons.left=false']);
        });
    }

    it('switch: a press in the browser (event button1) still switches the state in the clone', async () => {
        const web = button(true, { mode: 'switch', state: {} });
        Object.assign(web.panel.buttons!.left!, { state: state(web.calls) });
        await web.panel.onDetachButtonEvent('left');
        expect(web.calls).to.deep.equal(['write:panels.NSPanel1.buttons.left=true', 'setStateFlip']);
    });

    it('page: the clone and the hardware panel both change their own page', async () => {
        for (const clone of [false, true]) {
            const p = button(clone, { mode: 'page', page: 'kitchen' });
            await press(p.panel);
            expect(p.calls).to.include('page:kitchen');
        }
    });

    it('navigation: the clone and the hardware panel both navigate', async () => {
        for (const clone of [false, true]) {
            const p = button(clone, { mode: 'navigation', target: 'next' });
            await press(p.panel);
            expect(p.calls).to.include('navigate:next');
        }
    });

    /** lets the single press started by a timer finish */
    const settle = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

    it('double press configured: one press acts as single press only after the timer', async () => {
        const p = button(false, { mode: 'page', page: 'kitchen' }, { action: { mode: 'page', page: 'bath' } });
        await p.panel.onDetachButtonEvent('left');
        expect(p.calls).to.deep.equal([]);
        expect(p.pressTimers).to.have.length(1);
        p.pressTimers[0]();
        await settle();
        expect(p.calls).to.deep.equal(['write:panels.NSPanel1.buttons.left=true', 'page:kitchen']);
    });

    it('double press configured: two presses run only the double press', async () => {
        const p = button(false, { mode: 'page', page: 'kitchen' }, { action: { mode: 'page', page: 'bath' } });
        await p.panel.onDetachButtonEvent('left');
        await p.panel.onDetachButtonEvent('left');
        expect(p.calls).to.deep.equal(['write:panels.NSPanel1.buttons.leftDouble=true', 'page:bath']);
        p.pressTimers.forEach(fn => fn());
        await settle();
        expect(p.calls).to.have.length(2);
    });

    it('double press "only datapoint": two presses write only buttons.leftDouble', async () => {
        const p = button(false, { mode: 'page', page: 'kitchen' }, { action: null });
        await p.panel.onDetachButtonEvent('left');
        await p.panel.onDetachButtonEvent('left');
        expect(p.calls).to.deep.equal(['write:panels.NSPanel1.buttons.leftDouble=true']);
    });

    it('no double press configured: a press acts at once, no timer', async () => {
        const p = button(false, { mode: 'page', page: 'kitchen' });
        await p.panel.onDetachButtonEvent('left');
        expect(p.calls).to.deep.equal(['write:panels.NSPanel1.buttons.left=true', 'page:kitchen']);
        expect(p.pressTimers).to.have.length(0);
    });

    it('double press through cmd.buttons.left: the clone follows only with its own display', async () => {
        const hw = button(false, { mode: 'page', page: 'kitchen' }, { action: { mode: 'switch', state: {} } });
        Object.assign(hw.panel.buttonsDouble.left!.action!, { state: state(hw.calls) });
        await press(hw.panel);
        await press(hw.panel);
        expect(hw.calls).to.include('write:panels.NSPanel1.buttons.leftDouble=true');
        expect(hw.calls).to.include('setStateFlip');
        expect(hw.calls).to.not.include('page:kitchen');

        const web = button(true, { mode: 'page', page: 'kitchen' }, { action: { mode: 'switch', state: {} } });
        Object.assign(web.panel.buttonsDouble.left!.action!, { state: state(web.calls) });
        await press(web.panel);
        await press(web.panel);
        expect(web.calls).to.deep.equal([
            'write:panels.NSPanel1.cmd.buttons.left=false',
            'write:panels.NSPanel1.cmd.buttons.left=false',
        ]);

        const webPage = button(true, { mode: 'switch', state: {} }, { action: { mode: 'page', page: 'bath' } });
        await press(webPage.panel);
        await press(webPage.panel);
        expect(webPage.calls).to.include('page:bath');
    });
});

describe('Panel.setBigIcon - cmd/bigIconLeft/Right in a web clone', () => {
    /**
     * @param clone a web clone (kind web with sourceTopic) or the hardware panel
     * @returns the panel and what it did, in order
     */
    function bigIcon(clone: boolean): { panel: Panel; calls: string[] } {
        const calls: string[] = [];
        const panel = Object.create(Panel.prototype) as Panel;
        Object.assign(panel, {
            name: 'NSPanel1',
            options: clone ? { kind: 'web', sourceTopic: 'nspanel1' } : { kind: 'tasmota' },
            info: {
                nspanel: { bigIconLeft: false, bigIconRight: false, model: 'eu', displayVersion: '6.2.0' },
                tasmota: {},
                internal: {},
            },
            adapter: { config: { useBetaTFT: false } },
            controller: {
                panels: [],
                globalPanelInfo: { availableTasmotaFirmwareVersion: '', availableTftFirmwareVersion: {} },
            },
            screenSaver: {
                HandleScreensaverStatusIcons: async (): Promise<void> => void calls.push('statusIcons'),
            },
            library: {
                writeFromJson: async (id: string): Promise<void> => void calls.push(`writeFromJson:${id}`),
            },
        });
        return { panel, calls };
    }
    // onInternalCommand is an instance field (set in the constructor) - its case calls setBigIcon
    const command = (panel: Panel, side: 'Left' | 'Right'): Promise<void> => panel.setBigIcon(side, true);

    for (const side of ['Left', 'Right'] as const) {
        it(`bigIcon${side}: the clone sets it and redraws but does not write info.*`, async () => {
            const web = bigIcon(true);
            await command(web.panel, side);
            expect(web.panel.info.nspanel[`bigIcon${side}`]).to.equal(true);
            expect(web.calls).to.deep.equal(['statusIcons']);
        });

        it(`bigIcon${side}: the hardware panel writes info.*`, async () => {
            const hw = bigIcon(false);
            await command(hw.panel, side);
            expect(hw.panel.info.nspanel[`bigIcon${side}`]).to.equal(true);
            expect(hw.calls).to.deep.equal(['statusIcons', 'writeFromJson:panels.NSPanel1.info']);
        });
    }
});

describe('Panel - heading of the screensaver notification (Schlagzeile)', () => {
    const water = Icons.iconMap.get('water');

    /**
     * @param db state values by id
     * @returns a panel without constructor with a screensaver
     */
    function panelWithSaver(db: Record<string, { val: unknown }> = {}): {
        panel: Panel;
        saver: Record<string, unknown>;
    } {
        const saver: Record<string, unknown> = { headingNotification: '', sendNotify: (): void => undefined };
        const panel = Object.create(Panel.prototype) as Panel;
        Object.assign(panel, {
            name: 'NSPanel1',
            options: { kind: 'tasmota' },
            screenSaver: saver,
            controller: { panels: [] },
            library: {
                readdb: (id: string): { val: unknown } | undefined => db[id],
                writedp: async (): Promise<void> => Promise.resolve(),
            },
        });
        return { panel, saver };
    }

    it('state / sendTo (internal cmd/screensaverHeadingNotification): ${icon:name} resolved once when set', async () => {
        const { panel, saver } = panelWithSaver();
        const state: Types.nsPanelState = { val: 'Pool ${icon:water}', ack: false, ts: 0, lc: 0, from: '', q: 0 };
        await panel.handleInternalCommand('NSPanel1/cmd/screensaverHeadingNotification', state);
        expect(saver.headingNotification).to.equal(`Pool ${water}`);
    });

    it('a heading without the expression stays as it is', async () => {
        const { panel, saver } = panelWithSaver();
        const state: Types.nsPanelState = { val: 'Pool ${icon:nope}', ack: false, ts: 0, lc: 0, from: '', q: 0 };
        await panel.handleInternalCommand('NSPanel1/cmd/screensaverHeadingNotification', state);
        expect(saver.headingNotification).to.equal('Pool ${icon:nope}');
    });
});
