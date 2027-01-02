/**
 * The HTTP API of Tasmota (SetOption128) at the panel: state `cmd.httpApi`, the switch on the service page and asking
 * for the state when that page is opened.
 */
import { expect } from 'chai';
import { Panel } from './panel';
import { systemOptionPageName, systemPages, withoutHttpApiItem } from '../templates/system-templates';

const noop = (): void => undefined;

function setup(kind: 'web' | 'mqtt' = 'mqtt'): { panel: any; sent: string[]; states: string[]; canceled: string[] } {
    const sent: string[] = [];
    const states: string[] = [];
    const canceled: string[] = [];
    const panel: any = Object.create(Panel.prototype);
    Object.assign(panel, {
        name: 'AA',
        topic: 'nspanel/hall',
        options: { kind },
        info: { nspanel: { berryDriverVersion: 13 } },
        controller: { panels: [] },
        log: { debug: noop, info: noop, warn: noop, error: noop },
        adapter: {
            config: {},
            httpApi: {
                cancel: async (id: string): Promise<void> => {
                    canceled.push(id);
                    return Promise.resolve();
                },
            },
        },
        library: {
            writedp: async (id: string, val: unknown): Promise<void> => {
                states.push(`${id}=${String(val)}`);
                return Promise.resolve();
            },
        },
        statesControler: {
            setInternalState: async (id: string, val: unknown, ack: boolean): Promise<void> => {
                states.push(`${id}=${String(val)} ${ack}`);
                return Promise.resolve();
            },
        },
        sendToTasmota: (topic: string, payload: string): void => {
            sent.push(`${topic} ${payload}`.trim());
        },
    });
    return { panel, sent, states, canceled };
}

const itemsOf = (pages: typeof systemPages): string[] =>
    (pages.find(p => p.uniqueID === systemOptionPageName)?.pageItems ?? []).map(i => JSON.stringify(i));

describe('lib/controller/panel - HTTP API of Tasmota', () => {
    it('the state of the device goes to the datapoint and to the switch', async () => {
        const f = setup();
        await f.panel.onHttpApi(true);
        expect(f.states).to.deep.equal(['panels.AA.cmd.httpApi=true', 'AA/cmd/httpApi=true true']);
        expect(await f.panel.handleInternalCommand('AA/cmd/httpApi', undefined)).to.equal(true);
        await f.panel.onHttpApi(undefined);
        expect(f.states).to.have.length(2);
    });

    it('datapoint and service page switch over MQTT, the answer writes the state', async () => {
        const f = setup();
        await f.panel.onStateChange('panels.AA.cmd.httpApi', { val: true, ack: false });
        await f.panel.handleInternalCommand('AA/cmd/httpApi', { val: false, ack: false });
        expect(f.sent).to.deep.equal(['nspanel/hall/cmnd/SetOption128 1', 'nspanel/hall/cmnd/SetOption128 0']);
        expect(f.canceled).to.deep.equal(['AA', 'AA']);
        expect(f.states).to.deep.equal([]);
    });

    it('opening the service page asks the device, a web clone through its hardware panel', () => {
        const f = setup();
        f.panel.refreshHttpApi({ name: '///NetworkOption' });
        expect(f.sent).to.deep.equal([]);
        f.panel.refreshHttpApi({ name: systemOptionPageName });
        expect(f.sent).to.deep.equal(['nspanel/hall/cmnd/SetOption128']);
        const clone = setup('web');
        clone.panel.options.sourceTopic = 'nspanel/hall';
        clone.panel.controller.panels = [clone.panel, f.panel];
        clone.panel.refreshHttpApi({ name: systemOptionPageName });
        expect(clone.sent).to.deep.equal([]);
        expect(f.sent).to.have.length(2);
    });

    it('a web panel without hardware has neither state nor switch', async () => {
        const f = setup('web');
        await f.panel.onHttpApi(true);
        await f.panel.switchHttpApi(true);
        f.panel.refreshHttpApi({ name: systemOptionPageName });
        expect([...f.states, ...f.sent]).to.deep.equal([]);
        const all = itemsOf(systemPages);
        const pages = structuredClone(systemPages);
        withoutHttpApiItem(pages);
        expect(all.filter(i => i.includes('cmd/httpApi'))).to.have.length(1);
        expect(itemsOf(pages)).to.deep.equal(all.filter(i => !i.includes('cmd/httpApi')));
    });
});
