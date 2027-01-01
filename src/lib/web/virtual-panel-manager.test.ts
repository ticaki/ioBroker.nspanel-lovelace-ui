import { expect } from 'chai';
import versions from '../../../json/version.json';
import type { Controller } from '../controller/controller';
import { Panel as PanelClass } from '../controller/panel';
import type { Panel, panelConfigPartial } from '../controller/panel';
import type { PanelChannel } from '../classes/panel-channel';
import {
    VirtualPanelManager,
    type WebClient,
    legacyWebPanelTree,
    removeLegacyWebPanelTrees,
} from './virtual-panel-manager';
import type { ServerFrame } from './web-protocol';

const REAL_TOPIC = 'emu_topic';
const REAL_ID = 'D4_8A_FC_9F_64_60';
const WEB_TOPIC = 'webtest';
const WEB_ID = 'web_0123456789ab';

type FakePanel = {
    name: string;
    friendlyName: string;
    topic: string;
    isVirtual: boolean;
    isClone: boolean;
    webExtensionsAllowed: boolean;
    unload: boolean;
    isOnline: boolean;
    info: { nspanel: { model: string } };
    panelSend: { resetMessageDB: () => void };
    queueResets: number;
    channel: PanelChannel;
    acks: number;
    received: string[];
    sent: string[];
};

type Timer = { fn: () => void; ms: number; cleared: boolean };

function fakeAdapter(panels: any[]): any {
    const noop = (): void => undefined;
    const logs: string[] = [];
    const timers: Timer[] = [];
    return {
        logs,
        timers,
        log: {
            silly: noop,
            debug: noop,
            info: (m: string) => logs.push(`info:${m}`),
            warn: (m: string) => logs.push(`warn:${m}`),
            error: (m: string) => logs.push(`error:${m}`),
        },
        config: { debugLogMqtt: false, useBetaTFT: false, panels },
        unload: false,
        namespace: 'nspanel-lovelace-ui.0',
        library: { cleandp: (s: string) => s, cleanUpTree: async () => undefined },
        setTimeout: (fn: () => void, ms: number) => {
            const t: Timer = { fn, ms, cleared: false };
            timers.push(t);
            return t;
        },
        clearTimeout: (t: Timer) => {
            t.cleared = true;
        },
    };
}

/**
 * A controller that creates fake panels which, like the real Panel, subscribe to tele/# and stat/# of their channel.
 *
 * @param adapter the fake adapter (its panel table is used for id lookups)
 * @param realPanels configurations the controller knows (what getPanelConfig returns)
 */
function fakeController(adapter: any, realPanels: Partial<panelConfigPartial>[]): any {
    const ctrl: any = {
        panels: [] as FakePanel[],
        virtualPanelManager: undefined,
        globalPanelInfo: { availableTftFirmwareVersion: { tft: '5.1.1' }, availableTasmotaFirmwareVersion: '' },
        getPanelConfig: (topicOrId: string) => {
            const topic = adapter.config.panels.find((p: any) => p.id === topicOrId)?.topic ?? topicOrId;
            return realPanels.find(p => p.topic === topic);
        },
        createPanel: async (config: Partial<panelConfigPartial>, channel: PanelChannel): Promise<FakePanel> => {
            const panel: FakePanel = {
                name: config.name!,
                friendlyName: config.friendlyName ?? config.name!,
                topic: config.topic!,
                isVirtual: config.kind === 'web',
                isClone: config.kind === 'web' && !!config.sourceTopic,
                get webExtensionsAllowed(): boolean {
                    return config.kind === 'web' && adapter.config.webAllowExtensions === true;
                },
                unload: false,
                isOnline: true,
                info: { nspanel: { model: config.model ?? 'eu' } },
                panelSend: {
                    resetMessageDB: (): void => {
                        panel.queueResets++;
                    },
                },
                queueResets: 0,
                channel,
                acks: 0,
                received: [],
                sent: [],
            };
            await channel.subscribe(`${panel.topic}/tele/#`, async (_t, message) => {
                panel.received.push(JSON.parse(message).CustomRecv);
            });
            await channel.subscribe(`${panel.topic}/stat/#`, async () => {
                panel.acks++;
            });
            ctrl.panels.push(panel);
            return panel;
        },
        addVirtualPanel: async (config: Partial<panelConfigPartial>, channel: PanelChannel) =>
            ctrl.createPanel(config, channel),
        removePanel: async (panel: FakePanel) => {
            ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== panel);
            panel.unload = true;
        },
    };
    return ctrl;
}

function client(): WebClient & { frames: ServerFrame[]; closed: string[] } {
    const c = {
        frames: [] as ServerFrame[],
        closed: [] as string[],
        send: (frame: ServerFrame): void => {
            c.frames.push(frame);
        },
        close: (reason: string): void => {
            c.closed.push(reason);
        },
    };
    return c;
}

/**
 * Collect the debug lines of the fake adapter (the other levels are in `adapter.logs`).
 *
 * @param adapter the fake adapter
 * @returns the lines, filled from now on
 */
function captureDebug(adapter: any): string[] {
    const lines: string[] = [];
    adapter.log.debug = (m: string): void => void lines.push(m);
    return lines;
}

function setup(): { adapter: any; ctrl: any; manager: VirtualPanelManager; real: FakePanel } {
    const adapter = fakeAdapter([
        { name: 'emu', topic: REAL_TOPIC, id: REAL_ID, ip: '1.2.3.4', model: 'eu' },
        { name: 'Webtest', topic: WEB_TOPIC, id: WEB_ID, ip: '', model: 'eu', kind: 'web' },
    ]);
    const realConfig: Partial<panelConfigPartial> = { topic: REAL_TOPIC, name: REAL_ID, pages: [], navigation: [] };
    const ctrl = fakeController(adapter, [realConfig, { topic: WEB_TOPIC, name: WEB_ID }]);
    const manager = new VirtualPanelManager(adapter, ctrl as Controller);
    const real: FakePanel = {
        name: REAL_ID,
        friendlyName: 'emu',
        topic: REAL_TOPIC,
        isVirtual: false,
        isClone: false,
        webExtensionsAllowed: false,
        unload: false,
        isOnline: true,
        info: { nspanel: { model: 'eu' } },
        panelSend: { resetMessageDB: (): void => undefined },
        queueResets: 0,
        channel: {} as PanelChannel,
        acks: 0,
        received: [],
        sent: [],
    };
    ctrl.panels.push(real);
    return { adapter, ctrl, manager, real };
}

describe('lib/web/virtual-panel-manager - clones', () => {
    it('creates one clone per endpoint, shared by every browser, with the tree of the hardware panel', async () => {
        const { ctrl, manager } = setup();
        const a = client();
        const b = client();
        const entryA = await manager.attach(REAL_TOPIC, a);
        const entryB = await manager.attach(REAL_ID, b);
        expect(entryA).to.not.equal(undefined);
        expect(entryB).to.equal(entryA);
        const clones = ctrl.panels.filter((p: FakePanel) => p.isVirtual);
        expect(clones.length).to.equal(1);
        expect(clones[0].name).to.equal(REAL_ID);
        expect(clones[0].friendlyName).to.equal('emu (Web)');
        expect(clones[0].topic).to.equal(`${REAL_TOPIC}/web`);
        expect(clones[0].isClone).to.equal(true);
        expect(a.frames[0]).to.deep.equal({
            t: 'hello',
            model: 'eu',
            topic: REAL_TOPIC,
            name: REAL_ID,
            friendlyName: 'emu (Web)',
            tftVersion: '5.1.1',
            kind: 'clone',
            buttons: true,
            extensions: false,
        });
        expect(b.frames[0]).to.deep.equal(a.frames[0]);
        expect(manager.listPanels()).to.deep.equal([
            { topic: REAL_TOPIC, id: REAL_ID, name: 'emu', model: 'eu', kind: 'tasmota', clients: 2 },
            { topic: WEB_TOPIC, id: WEB_ID, name: 'Webtest', model: 'eu', kind: 'web', clients: 0 },
        ]);
    });

    it('broadcasts cmd with a running seq and buzzer to all browsers, acks once per seq', async () => {
        const { ctrl, manager } = setup();
        const a = client();
        const b = client();
        const entry = (await manager.attach(REAL_TOPIC, a))!;
        await manager.attach(REAL_TOPIC, b);
        const clone: FakePanel = ctrl.panels.find((p: FakePanel) => p.isVirtual);
        await entry.channel.publish(`${REAL_TOPIC}/web/cmnd/CustomSend`, 'pageType~screensaver');
        await entry.channel.publish(`${REAL_TOPIC}/web/cmnd/CustomSend`, 'time~12:00');
        await entry.channel.publish(`${REAL_TOPIC}/web/cmnd/Buzzer`, '1,1,1');
        expect(a.frames.slice(1)).to.deep.equal([
            { t: 'cmd', p: 'pageType~screensaver', seq: 1 },
            { t: 'cmd', p: 'time~12:00', seq: 2 },
            { t: 'buzzer', p: '1,1,1' },
        ]);
        expect(b.frames.slice(1)).to.deep.equal(a.frames.slice(1));
        // both browsers ack seq 1 - the panel gets one Done
        await manager.onClientFrame(entry, { t: 'ack', seq: 1 });
        await manager.onClientFrame(entry, { t: 'ack', seq: 1 });
        expect(clone.acks).to.equal(1);
        // unknown seq is ignored, ack without seq is passed on
        await manager.onClientFrame(entry, { t: 'ack', seq: 99 });
        expect(clone.acks).to.equal(1);
        await manager.onClientFrame(entry, { t: 'ack' });
        expect(clone.acks).to.equal(2);
        await manager.onClientFrame(entry, { t: 'ack', seq: 2 });
        expect(clone.acks).to.equal(3);
        // recv of every browser is injected
        await manager.onClientFrame(entry, { t: 'recv', p: 'event,startup,55,eu,5.1.1' });
        await manager.onClientFrame(entry, { t: 'recv', p: 'event,buttonPress2,x,bExit' });
        expect(clone.received).to.deep.equal(['event,startup,55,eu,5.1.1', 'event,buttonPress2,x,bExit']);
    });

    it('tells the channel whether a browser is connected', async () => {
        const { manager } = setup();
        const a = client();
        const b = client();
        const entry = (await manager.attach(REAL_TOPIC, a))!;
        expect(entry.channel.hasReceiver()).to.equal(true);
        await manager.attach(REAL_TOPIC, b);
        manager.detach(entry, a);
        expect(entry.channel.hasReceiver()).to.equal(true);
        manager.detach(entry, b);
        expect(entry.channel.hasReceiver()).to.equal(false);
    });

    it('keeps the clone after the last browser left and removes it when the grace period is over', async () => {
        const { adapter, ctrl, manager } = setup();
        const a = client();
        const b = client();
        const entry = (await manager.attach(REAL_TOPIC, a))!;
        await manager.attach(REAL_TOPIC, b);
        const clone: FakePanel = ctrl.panels.find((p: FakePanel) => p.isVirtual);
        manager.detach(entry, a);
        expect(adapter.timers.length).to.equal(0);
        expect(clone.isOnline).to.equal(true);
        manager.detach(entry, b);
        // no browser left: the panel is offline like a switched off display, the clone is kept for a day
        expect(clone.isOnline).to.equal(false);
        expect(adapter.timers.length).to.equal(1);
        expect(adapter.timers[0].ms).to.equal(24 * 60 * 60 * 1000);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(1);
        // a browser comes back in time - the timer is cancelled and the same clone is used
        const c = client();
        const again = await manager.attach(REAL_TOPIC, c);
        expect(again).to.equal(entry);
        expect(adapter.timers[0].cleared).to.equal(true);
        // the first browser after a pause gets a fresh send queue (first attach, then this one)
        expect(clone.queueResets).to.equal(2);
        manager.detach(entry, c);
        expect(adapter.timers.length).to.equal(2);
        adapter.timers[1].fn();
        await new Promise(resolve => setImmediate(resolve));
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(0);
        expect(manager.listPanels()[0].clients).to.equal(0);
    });

    it('removes the clone with its hardware panel and closes the browsers without bye', async () => {
        const { ctrl, manager } = setup();
        const a = client();
        const entry = (await manager.attach(REAL_TOPIC, a))!;
        await manager.removeClonesOf(REAL_TOPIC);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(0);
        expect(a.closed).to.deep.equal(['panel removed']);
        expect(a.frames.some(f => f.t === 'bye')).to.equal(false);
        // frames after the removal go nowhere
        await entry.channel.publish(`${REAL_TOPIC}/web/cmnd/CustomSend`, 'x');
        expect(a.frames.filter(f => f.t === 'cmd').length).to.equal(0);
    });

    it('closes a browser without bye while the hardware panel is not running, says bye for unknown panels', async () => {
        const { ctrl, manager, real } = setup();
        ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);
        const a = client();
        expect(await manager.attach(REAL_TOPIC, a)).to.equal(undefined);
        expect(a.closed).to.deep.equal(['panel not running']);
        expect(a.frames).to.deep.equal([]);
        const b = client();
        expect(await manager.attach('nothing', b)).to.equal(undefined);
        expect(b.frames).to.deep.equal([{ t: 'bye', reason: 'unknown panel' }]);
        expect(manager.hasPanel('nothing')).to.equal(false);
        expect(manager.hasPanel(REAL_TOPIC)).to.equal(true);
        expect(manager.hasPanel(WEB_ID)).to.equal(true);
    });

    it('reports a hardware panel that is not running once per topic, again after a browser could connect', async () => {
        const { adapter, ctrl, manager, real } = setup();
        const debug = captureDebug(adapter);
        const line = `[WebPanels] Panel ${REAL_TOPIC} is not running - browser closed`;
        ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);

        const retries = [client(), client(), client()];
        for (const c of retries) {
            expect(await manager.attach(REAL_TOPIC, c)).to.equal(undefined);
            expect(c.closed).to.deep.equal(['panel not running']);
        }
        expect(debug.filter(l => l === line).length).to.equal(1);

        ctrl.panels.push(real);
        expect(await manager.attach(REAL_TOPIC, client())).to.not.equal(undefined);

        ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);
        await manager.attach(REAL_TOPIC, client());
        await manager.attach(REAL_TOPIC, client());
        expect(debug.filter(l => l === line).length).to.equal(2);
    });

    it('removes a clone again whose hardware panel was removed while it was created', async () => {
        const { ctrl, manager, real } = setup();
        const create = ctrl.createPanel;
        // the hardware panel is removed while addVirtualPanel waits (the clone is not in panels yet), as
        // controller.removePanel does it: out of panels, then removeClonesOf
        ctrl.addVirtualPanel = async (config: Partial<panelConfigPartial>, channel: PanelChannel) => {
            ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);
            await manager.removeClonesOf(REAL_TOPIC);
            return create(config, channel);
        };
        const a = client();
        expect(await manager.attach(REAL_TOPIC, a)).to.equal(undefined);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(0);
        expect(a.closed).to.deep.equal(['panel not running']);
        expect(a.frames).to.deep.equal([]);
        expect(manager.listPanels()[0].clients).to.equal(0);

        // the hardware panel is back: the next browser gets a fresh clone
        ctrl.addVirtualPanel = async (config: Partial<panelConfigPartial>, channel: PanelChannel) =>
            create(config, channel);
        ctrl.panels.push(real);
        const b = client();
        expect(await manager.attach(REAL_TOPIC, b)).to.not.equal(undefined);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(1);
    });

    it('removes a clone and its entry when the hardware panel is gone after the clone was created', async () => {
        const { ctrl, manager, real } = setup();
        const create = ctrl.createPanel;
        ctrl.addVirtualPanel = async (config: Partial<panelConfigPartial>, channel: PanelChannel) => {
            ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);
            return create(config, channel);
        };
        const a = client();
        expect(await manager.attach(REAL_TOPIC, a)).to.equal(undefined);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(0);
        expect(a.closed).to.deep.equal(['panel not running']);
        expect(manager.listPanels()[0].clients).to.equal(0);
    });

    it('says goodbye to everyone on deleteAll', async () => {
        const { ctrl, manager } = setup();
        const a = client();
        await manager.attach(REAL_TOPIC, a);
        await manager.deleteAll();
        expect(a.frames[a.frames.length - 1]).to.deep.equal({ t: 'bye', reason: 'shutdown' });
        expect(a.closed).to.deep.equal(['shutdown']);
        expect(ctrl.panels.filter((p: FakePanel) => p.isVirtual).length).to.equal(0);
    });
});

describe('lib/web/virtual-panel-manager - standalone web panels', () => {
    it('hands the controller a channel and connects browsers to the panel built with it', async () => {
        const { adapter, ctrl, manager } = setup();
        const channel = manager.channelFor(WEB_TOPIC);
        expect(manager.channelFor(WEB_TOPIC)).to.equal(channel);
        // nobody can connect before the controller created the panel
        const early = client();
        expect(await manager.attach(WEB_TOPIC, early)).to.equal(undefined);
        expect(early.closed).to.deep.equal(['panel not running']);
        const panel: FakePanel = await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web', model: 'us-p' },
            channel,
        );
        const a = client();
        const entry = (await manager.attach(WEB_ID, a))!;
        expect(entry.kind).to.equal('web');
        expect(entry.channel).to.equal(channel);
        expect(a.frames[0]).to.deep.equal({
            t: 'hello',
            model: 'us-p',
            topic: WEB_TOPIC,
            name: WEB_ID,
            friendlyName: 'Webtest',
            tftVersion: '1.0.0',
            kind: 'web',
            buttons: true,
            extensions: false,
        });
        await channel.publish(`${WEB_TOPIC}/cmnd/CustomSend`, 'pageType~pageStartup');
        expect(a.frames[1]).to.deep.equal({ t: 'cmd', p: 'pageType~pageStartup', seq: 1 });
        await manager.onClientFrame(entry, { t: 'ack', seq: 1 });
        expect(panel.acks).to.equal(1);
        // no grace timer for a standalone panel - it lives with the adapter, offline without a browser
        manager.detach(entry, a);
        expect(panel.isOnline).to.equal(false);
        expect(adapter.timers.length).to.equal(0);
        expect(manager.channelFor(WEB_TOPIC)).to.equal(channel);
        // a clone removal does not touch it
        await manager.removeClonesOf(WEB_TOPIC);
        expect(manager.channelFor(WEB_TOPIC)).to.equal(channel);
    });
});

describe('lib/web/virtual-panel-manager - virtual hardware buttons in hello', () => {
    it('hides them for a web model, unless the option webButtons of the panel table shows them', async () => {
        const { adapter, ctrl, manager } = setup();
        const channel = manager.channelFor(WEB_TOPIC);
        await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web', model: 'web-p' },
            channel,
        );
        const a = client();
        await manager.attach(WEB_TOPIC, a);
        expect(a.frames[0]).to.include({ t: 'hello', model: 'web-p', buttons: false, tftVersion: '1.0.0' });

        adapter.config.panels.find((p: { topic: string }) => p.topic === WEB_TOPIC).webButtons = true;
        const b = client();
        await manager.attach(WEB_TOPIC, b);
        expect(b.frames[0]).to.include({ t: 'hello', buttons: true });
    });
});

describe('lib/web/virtual-panel-manager - display version in hello', () => {
    const versionOf = async (model: 'knob' | 'eu' | 'us-p', online: Record<string, string>): Promise<unknown> => {
        const { ctrl, manager } = setup();
        ctrl.globalPanelInfo.availableTftFirmwareVersion = online;
        await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web', model },
            manager.channelFor(WEB_TOPIC),
        );
        const browser = client();
        await manager.attach(WEB_TOPIC, browser);
        return browser.frames[0].t === 'hello' ? browser.frames[0].tftVersion : undefined;
    };

    it('knob: the file of the package stands in for the online one that does not know it', async () => {
        const files: Record<string, string>[] = [{}, { tft: '6.4.0' }];
        for (const online of files) {
            expect(await versionOf('knob', online)).to.equal(versions['tft-knob']);
        }
        expect(await versionOf('knob', { 'tft-knob': '0.1.0' })).to.equal('0.1.0');
    });

    it('the other models as before', async () => {
        expect(await versionOf('eu', { tft: '5.1.1' })).to.equal('5.1.1');
        for (const model of ['eu', 'us-p'] as const) {
            expect(await versionOf(model, {}), model).to.equal('1.0.0');
        }
    });
});

describe('lib/web/virtual-panel-manager - web panel extensions in hello', () => {
    it('sends the instance option webAllowExtensions as the panel decides it', async () => {
        const { adapter, ctrl, manager } = setup();
        const channel = manager.channelFor(WEB_TOPIC);
        await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web', model: 'eu' },
            channel,
        );
        const a = client();
        await manager.attach(WEB_TOPIC, a);
        expect(a.frames[0]).to.include({ t: 'hello', extensions: false });

        adapter.config.webAllowExtensions = true;
        const b = client();
        await manager.attach(WEB_TOPIC, b);
        expect(b.frames[0]).to.include({ t: 'hello', extensions: true });
    });
});

describe('lib/web/virtual-panel-manager - build id in hello', () => {
    it('sends the build id of the served bundle, nothing when it is unknown', async () => {
        const { ctrl, manager } = setup();
        const channel = manager.channelFor(WEB_TOPIC);
        await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web', model: 'web-p' },
            channel,
        );
        const a = client();
        await manager.attach(WEB_TOPIC, a);
        expect(a.frames[0]).to.include({ t: 'hello' });
        expect(a.frames[0]).to.not.have.property('build');

        manager.webBuild = () => 'abc123';
        const b = client();
        await manager.attach(WEB_TOPIC, b);
        expect(b.frames[0]).to.include({ t: 'hello', build: 'abc123' });

        manager.webBuild = () => undefined;
        const c = client();
        await manager.attach(WEB_TOPIC, c);
        expect(c.frames[0]).to.not.have.property('build');
    });
});

describe('lib/web/virtual-panel-manager - standalone web panel that is not running', () => {
    it('is reported once per topic, independent of other topics, again after a browser could connect', async () => {
        const { adapter, ctrl, manager, real } = setup();
        const debug = captureDebug(adapter);
        const line = `[WebPanels] Web panel ${WEB_TOPIC} is not running - browser closed`;
        const channel = manager.channelFor(WEB_TOPIC);

        const retries = [client(), client()];
        for (const c of retries) {
            expect(await manager.attach(WEB_TOPIC, c)).to.equal(undefined);
            expect(c.closed).to.deep.equal(['panel not running']);
        }
        expect(debug.filter(l => l === line).length).to.equal(1);

        // another topic has its own mark
        ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== real);
        await manager.attach(REAL_TOPIC, client());
        expect(debug.filter(l => l.includes(`Panel ${REAL_TOPIC} is not running`)).length).to.equal(1);
        expect(debug.filter(l => l === line).length).to.equal(1);

        const panel: FakePanel = await ctrl.createPanel(
            { name: WEB_ID, friendlyName: 'Webtest', topic: WEB_TOPIC, kind: 'web' },
            channel,
        );
        expect(await manager.attach(WEB_TOPIC, client())).to.not.equal(undefined);

        ctrl.panels = ctrl.panels.filter((p: FakePanel) => p !== panel);
        await manager.attach(WEB_TOPIC, client());
        await manager.attach(WEB_TOPIC, client());
        expect(debug.filter(l => l === line).length).to.equal(2);
    });
});

describe('lib/controller/panel - going offline', () => {
    function panelOf(kind: string | undefined): { panel: Panel; logged: string[] } {
        const logged: string[] = [];
        const noop = (): void => undefined;
        const panel = Object.create(PanelClass.prototype) as Panel;
        Object.assign(panel, {
            name: 'p',
            options: { kind },
            info: { tasmota: { safeboot: false } },
            _isOnline: true,
            _activePage: undefined,
            log: {
                debug: noop,
                info: (m: string): void => void logged.push(`info:${m}`),
                warn: (m: string): void => void logged.push(`warn:${m}`),
                error: (m: string): void => void logged.push(`error:${m}`),
            },
            library: { writedp: async (): Promise<void> => undefined },
            restartLoops: noop,
            setStatus: async (): Promise<void> => undefined,
        });
        return { panel, logged };
    }

    it('a hardware panel warns', () => {
        const { panel, logged } = panelOf(undefined);
        panel.isOnline = false;
        expect(panel.isOnline).to.equal(false);
        expect(logged).to.deep.equal(['warn:is offline!']);
    });

    it('a web panel stays silent, the rest is the same', () => {
        const { panel, logged } = panelOf('web');
        panel.isOnline = false;
        expect(panel.isOnline).to.equal(false);
        expect(logged).to.deep.equal([]);
    });
});

describe('lib/web/virtual-panel-manager - removeLegacyWebPanelTrees', () => {
    it('recognises the trees of former web panels', () => {
        expect(legacyWebPanelTree('panels.D4_8A_FC_9F_64_60_web')).to.equal('panels.D4_8A_FC_9F_64_60_web');
        expect(legacyWebPanelTree('panels.D4_8A_FC_9F_64_60_web2.info.isOnline')).to.equal(
            'panels.D4_8A_FC_9F_64_60_web2',
        );
        expect(legacyWebPanelTree('panels.D4_8A_FC_9F_64_60_web9.cmd.dim.active')).to.equal(
            'panels.D4_8A_FC_9F_64_60_web9',
        );
        expect(legacyWebPanelTree('panels.D4_8A_FC_9F_64_60_web10')).to.equal(undefined);
        expect(legacyWebPanelTree('panels.D4_8A_FC_9F_64_60.info.isOnline')).to.equal(undefined);
        expect(legacyWebPanelTree('panels.web_0123456789ab.info.isOnline')).to.equal(undefined);
        expect(legacyWebPanelTree('panels.webpanel')).to.equal(undefined);
    });

    it('removes each tree once, also when only states of it are left', async () => {
        const adapter = fakeAdapter([]);
        const deleted: string[] = [];
        const cleaned: string[][] = [];
        adapter.library.cleanUpTree = async (_hold: string[], filter: string[]) => {
            cleaned.push(filter);
        };
        adapter.getObjectListAsync = async () => ({
            rows: [
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60.info.isOnline' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60_web' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60_web.info.isOnline' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60_web2.cmd.dim.active' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60_web9' },
                { id: 'nspanel-lovelace-ui.0.panels.D4_8A_FC_9F_64_60_web10' },
                { id: 'nspanel-lovelace-ui.0.panels.web_0123456789ab' },
                { id: 'nspanel-lovelace-ui.0.panels.webpanel' },
            ],
        });
        adapter.delObjectAsync = async (id: string) => {
            deleted.push(id);
        };
        const count = await removeLegacyWebPanelTrees(adapter);
        expect(count).to.equal(3);
        expect(deleted).to.deep.equal([
            'panels.D4_8A_FC_9F_64_60_web',
            'panels.D4_8A_FC_9F_64_60_web2',
            'panels.D4_8A_FC_9F_64_60_web9',
        ]);
        expect(cleaned).to.deep.equal([
            ['panels.D4_8A_FC_9F_64_60_web.'],
            ['panels.D4_8A_FC_9F_64_60_web2.'],
            ['panels.D4_8A_FC_9F_64_60_web9.'],
        ]);
        expect(adapter.logs.some((l: string) => l.startsWith('info:') && l.includes('3'))).to.equal(true);
    });

    it('does nothing when there is nothing to remove', async () => {
        const adapter = fakeAdapter([]);
        adapter.getObjectListAsync = async () => ({ rows: [{ id: 'nspanel-lovelace-ui.0.panels.A' }] });
        adapter.delObjectAsync = async () => {
            throw new Error('must not be called');
        };
        expect(await removeLegacyWebPanelTrees(adapter)).to.equal(0);
        expect(adapter.logs).to.deep.equal([]);
    });
});

// keep the Panel type referenced for the fake (documentation of what the manager relies on)
export type _PanelShape = Pick<
    Panel,
    'name' | 'friendlyName' | 'topic' | 'isVirtual' | 'isClone' | 'isOnline' | 'info'
>;
