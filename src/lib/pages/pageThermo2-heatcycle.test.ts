/**
 * Internal states of pages on several panels with the same name: the web clone of a hardware panel has the name of
 * the hardware panel (topic `<topic>/web`). The heating circuit buttons of cardThermo2 and the internal sum of
 * cardPower are keyed by the topic, so each panel selects its own circuit. A later registration of an internal
 * state with a callback replaces the callback of the earlier one.
 */
import { expect } from 'chai';
import * as sinon from 'sinon';
import { StatesControler } from '../controller/states-controller';
import { Page } from '../classes/Page';
import { PageThermo2 } from './pageThermo2';
import { PagePower } from './pagePower';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

const HW_TOPIC = 'nspanel/kueche';
const CLONE_TOPIC = 'nspanel/kueche/web';

/**
 * @param v candidate
 * @returns true if it can stand in for the adapter
 */
function isAdapter(v: unknown): v is NspanelLovelaceUi {
    return typeof v === 'object' && v !== null && 'namespace' in v && 'setTimeout' in v && 'log' in v;
}

/**
 * @returns a fake adapter with what the states controller and the pages use
 */
function fakeAdapter(): NspanelLovelaceUi {
    const noop = (): void => undefined;
    const fake = {
        namespace: 'nspanel-lovelace-ui.0',
        unload: false,
        language: 'en',
        controller: {},
        library: { getTranslation: (s: string): string => s },
        config: {},
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        setInterval: (): undefined => undefined,
        clearInterval: noop,
        setTimeout: (): undefined => undefined,
        clearTimeout: noop,
        unsubscribeForeignStatesAsync: async (): Promise<void> => undefined,
    };
    if (!isAdapter(fake)) {
        throw new Error('fake adapter incomplete');
    }
    return fake;
}

/**
 * @param states the shared states controller
 * @param topic topic of the panel
 * @returns a panel with the name of the hardware panel
 */
function fakePanel(states: StatesControler, topic: string): any {
    return {
        name: 'kueche',
        topic,
        statesControler: states,
        info: { nspanel: { model: 'eu' } },
        isOnline: true,
        persistentPageItems: {},
        panelSend: { addMessage: (): void => undefined },
        navigation: { buildNavigationString: (): string => '' },
        lastCard: '',
    };
}

/**
 * A cardThermo2 page with two heating circuits, initialised on the panel.
 *
 * @param adapter fake adapter
 * @param panel fake panel
 * @returns the page and how often it was updated
 */
async function thermoPage(adapter: NspanelLovelaceUi, panel: any): Promise<{ page: PageThermo2; updates: number[] }> {
    const page = new PageThermo2({ card: 'cardThermo2', panel, id: '1', name: 'heizung', adapter }, {
        uniqueID: 'heizung',
        config: { card: 'cardThermo2', data: [{}, {}] },
    } as any);
    const updates: number[] = [];
    sinon.stub(page, 'update').callsFake(async () => {
        updates.push(page.index);
    });
    await page.init();
    return { page, updates };
}

describe('lib/pages/pageThermo2 - heating circuits on the hardware panel and its web clone', () => {
    let states: StatesControler;
    let adapter: NspanelLovelaceUi;

    beforeEach(() => {
        adapter = fakeAdapter();
        states = new StatesControler(adapter);
        sinon.stub(states, 'createDataItems').callsFake(async (config: any) => ({
            card: 'cardThermo2',
            data: config.data,
        }));
        sinon.stub(Page.prototype, 'init').resolves();
    });
    afterEach(() => sinon.restore());

    it('each panel has its own internal states, keyed by the topic', async () => {
        const hw = await thermoPage(adapter, fakePanel(states, HW_TOPIC));
        const clone = await thermoPage(adapter, fakePanel(states, CLONE_TOPIC));

        for (const topic of [HW_TOPIC, CLONE_TOPIC]) {
            expect(states.existsState(`///${topic}/heizung/0`), topic).to.equal(true);
            expect(states.existsState(`///${topic}/heizung/1`), topic).to.equal(true);
        }
        const dps = (page: PageThermo2): unknown[] =>
            (page.pageItemConfig ?? []).map(c => (c?.data as any)?.setValue2?.dp);
        expect(dps(hw.page)).to.deep.equal([`///${HW_TOPIC}/heizung/0`, `///${HW_TOPIC}/heizung/1`]);
        expect(dps(clone.page)).to.deep.equal([`///${CLONE_TOPIC}/heizung/0`, `///${CLONE_TOPIC}/heizung/1`]);
    });

    it('a press on the clone selects the circuit of the clone, the hardware panel keeps its circuit', async () => {
        const hw = await thermoPage(adapter, fakePanel(states, HW_TOPIC));
        const clone = await thermoPage(adapter, fakePanel(states, CLONE_TOPIC));

        // what the button does on a press (StatesControler.setState of an internal data item)
        await states.setInternalState(`///${CLONE_TOPIC}/heizung/1`, true, false);
        expect(clone.page.index).to.equal(1);
        expect(clone.updates).to.deep.equal([1]);
        expect(hw.page.index).to.equal(0);
        expect(hw.updates).to.deep.equal([]);

        await states.setInternalState(`///${HW_TOPIC}/heizung/1`, true, false);
        expect(hw.page.index).to.equal(1);
        await states.setInternalState(`///${CLONE_TOPIC}/heizung/0`, true, false);
        expect(clone.page.index).to.equal(0);
        expect(hw.page.index).to.equal(1);
    });

    it('a page created anew on the same panel gets the presses, not the removed one', async () => {
        const old = await thermoPage(adapter, fakePanel(states, CLONE_TOPIC));
        const renewed = await thermoPage(adapter, fakePanel(states, CLONE_TOPIC));

        await states.setInternalState(`///${CLONE_TOPIC}/heizung/1`, true, false);
        expect(renewed.page.index).to.equal(1);
        expect(old.page.index).to.equal(0);
    });
});

describe('lib/pages/pagePower - internal sum per panel', () => {
    let states: StatesControler;
    let adapter: NspanelLovelaceUi;
    let configs: any[];

    beforeEach(() => {
        adapter = fakeAdapter();
        states = new StatesControler(adapter);
        configs = [];
        sinon.stub(states, 'createDataItems').callsFake(async (config: any) => {
            configs.push(config);
            return { card: 'cardPower', data: {} };
        });
        sinon.stub(Page.prototype, 'init').resolves();
    });
    afterEach(() => sinon.restore());

    /**
     * @param topic topic of the panel
     * @returns the initialised page
     */
    const powerPage = async (topic: string): Promise<PagePower> => {
        const page = new PagePower(
            { card: 'cardPower', panel: fakePanel(states, topic), id: '1', name: 'energie', adapter },
            {
                uniqueID: 'energie',
                config: {
                    card: 'cardPower',
                    index: 0,
                    data: { homeValueBot: { value: { type: 'internal', dp: '///energie/powerSum' } } },
                },
            } as any,
        );
        await page.init();
        return page;
    };

    it('the sum of the page config uses the state of the panel', async () => {
        const hw = await powerPage(HW_TOPIC);
        const clone = await powerPage(CLONE_TOPIC);

        expect(states.existsState(`///${HW_TOPIC}/energie/powerSum`)).to.equal(true);
        expect(states.existsState(`///${CLONE_TOPIC}/energie/powerSum`)).to.equal(true);
        expect(states.existsState('///energie/powerSum')).to.equal(false);
        expect(configs.map(c => c.data.homeValueBot.value.dp)).to.deep.equal([
            `///${HW_TOPIC}/energie/powerSum`,
            `///${CLONE_TOPIC}/energie/powerSum`,
        ]);
        // the page config itself stays untouched
        expect((hw.config as any).data.homeValueBot.value.dp).to.equal('///energie/powerSum');

        expect(await hw.onInternalCommand(`///${CLONE_TOPIC}/energie/powerSum`, undefined)).to.equal(null);
        expect(await clone.onInternalCommand(`///${HW_TOPIC}/energie/powerSum`, undefined)).to.equal(null);
    });

    it('deleting the page removes its internal state', async () => {
        sinon.stub(Page.prototype, 'delete').resolves();
        const clone = await powerPage(CLONE_TOPIC);
        await clone.delete();
        expect(states.existsState(`///${CLONE_TOPIC}/energie/powerSum`)).to.equal(false);
    });
});

describe('lib/controller/states-controller - registration of an internal state', () => {
    it('a later registration with a callback replaces the callback, one without keeps it', async () => {
        const states = new StatesControler(fakeAdapter());
        const calls: string[] = [];
        const common: ioBroker.StateCommon = { name: 'x', type: 'boolean', role: 'button', read: true, write: true };
        await states.setInternalState('///x', false, false, common, async () => {
            calls.push('first');
            return true;
        });
        await states.setInternalState('///x', false, false, common, async () => {
            calls.push('second');
            return true;
        });
        calls.length = 0;
        await states.setInternalState('///x', true, false);
        expect(calls).to.deep.equal(['second']);

        await states.setInternalState('///x', false, false, common);
        calls.length = 0;
        await states.setInternalState('///x', true, false);
        expect(calls).to.deep.equal(['second']);
    });
});
