/**
 * Default heating circuit of cardThermo2 (`config.defaultCircuit`): selected when the page becomes visible after it
 * was hidden, ignored when invalid; without it the circuit chosen last stays.
 */
import { expect } from 'chai';
import * as sinon from 'sinon';
import { StatesControler } from '../controller/states-controller';
import { Page } from '../classes/Page';
import { PageThermo2 } from './pageThermo2';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

const TOPIC = 'nspanel/flur';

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
        library: { getTranslation: (s: string): string => s, writedp: async (): Promise<void> => undefined },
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
 * @param states the states controller
 * @returns a fake panel
 */
function fakePanel(states: StatesControler): any {
    return {
        name: 'flur',
        friendlyName: 'flur',
        topic: TOPIC,
        statesControler: states,
        info: { nspanel: { model: 'eu', currentPage: '' } },
        isOnline: true,
        persistentPageItems: {},
        panelSend: { addMessage: (): void => undefined },
        navigation: { buildNavigationString: (): string => '' },
        sendScreensaverTimeout: (): void => undefined,
        timeout: 15,
        lastCard: '',
    };
}

describe('lib/pages/pageThermo2 - default heating circuit', () => {
    let states: StatesControler;
    let adapter: NspanelLovelaceUi;

    beforeEach(() => {
        adapter = fakeAdapter();
        states = new StatesControler(adapter);
        // setVisibility activates the triggers of the page at the controller
        Object.assign(adapter.controller as object, { statesControler: states });
        sinon.stub(states, 'createDataItems').callsFake(async (config: any) => ({
            card: 'cardThermo2',
            data: config.data,
        }));
        sinon.stub(Page.prototype, 'init').resolves();
        // a stand-in page item (PageMenu.init needs its arrow item)
        sinon.stub(Page.prototype, 'createPageItems').callsFake(async () => [{ delete: async () => undefined } as any]);
        sinon.stub(Page.prototype, 'sendType').returns(undefined);
    });
    afterEach(() => sinon.restore());

    /**
     * A cardThermo2 page with three heating circuits, initialised on the panel.
     *
     * @param defaultCircuit default circuit of the page config
     * @returns the page and the circuit of each update
     */
    async function thermoPage(defaultCircuit: number | undefined): Promise<{ page: PageThermo2; updates: number[] }> {
        const page = new PageThermo2(
            { card: 'cardThermo2', panel: fakePanel(states), id: '1', name: 'heizung', adapter },
            {
                uniqueID: 'heizung',
                config: { card: 'cardThermo2', data: [{}, {}, {}], filterType: 0, defaultCircuit },
            } as any,
        );
        const updates: number[] = [];
        sinon.stub(page, 'update').callsFake(async () => {
            updates.push(page.index);
        });
        await page.init();
        return { page, updates };
    }

    it('selects the default circuit before the first update when the page becomes visible', async () => {
        const { page, updates } = await thermoPage(2);
        expect(page.index).to.equal(0);
        await page.setVisibility(true);
        expect(page.index).to.equal(2);
        expect(updates[0]).to.equal(2);
        expect((page.config as any).filterType).to.equal(2);
        // the heating circuit buttons follow the index
        expect((await states.getState(`///${TOPIC}/heizung/2`))?.val).to.equal(true);
        expect((await states.getState(`///${TOPIC}/heizung/0`))?.val).to.equal(false);
    });

    it('selects the default again after the page was hidden, not when a closed popup shows it again', async () => {
        const { page } = await thermoPage(1);
        await page.setVisibility(true);
        await states.setInternalState(`///${TOPIC}/heizung/2`, true, false);
        expect(page.index).to.equal(2);
        // closing a popup: setVisibility(true) on the visible page
        await page.setVisibility(true);
        expect(page.index).to.equal(2);
        await page.setVisibility(false);
        await page.setVisibility(true);
        expect(page.index).to.equal(1);
    });

    it('ignores an index outside the circuits', async () => {
        for (const invalid of [3, -1, 1.5]) {
            const { page } = await thermoPage(invalid);
            await page.setVisibility(true);
            expect(page.index, String(invalid)).to.equal(0);
            await states.setInternalState(`///${TOPIC}/heizung/1`, true, false);
            await page.setVisibility(false);
            await page.setVisibility(true);
            expect(page.index, String(invalid)).to.equal(1);
        }
    });

    it('without a default the circuit chosen last stays', async () => {
        const { page } = await thermoPage(undefined);
        await page.setVisibility(true);
        expect(page.index).to.equal(0);
        await states.setInternalState(`///${TOPIC}/heizung/2`, true, false);
        await page.setVisibility(false);
        await page.setVisibility(true);
        expect(page.index).to.equal(2);
    });
});
