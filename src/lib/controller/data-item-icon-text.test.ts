/**
 * `${icon:<name>}` in a constant of a data item (fixed text of the admin or script configuration): replaced once in
 * the constructor by the icon character of the panel; state values are not touched.
 */
import { expect } from 'chai';
import { StatesControler } from './states-controller';
import { Dataitem } from './data-item';
import { Icons } from '../const/icon_mapping';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import type { BaseTriggeredPage } from '../classes/baseClassPage';

/**
 * @param v candidate
 * @returns true if it can stand in for the adapter
 */
function isAdapter(v: unknown): v is NspanelLovelaceUi {
    return typeof v === 'object' && v !== null && 'namespace' in v && 'setTimeout' in v && 'log' in v;
}

/**
 * @param v candidate
 * @returns true if it can stand in for a page
 */
function isPage(v: unknown): v is BaseTriggeredPage {
    return typeof v === 'object' && v !== null && 'onStateTriggerSuperDoNotOverride' in v && 'basePanel' in v;
}

/**
 * @returns adapter, states controller and page for a data item
 */
function env(): { adapter: NspanelLovelaceUi; states: StatesControler; page: BaseTriggeredPage } {
    const noop = (): void => undefined;
    const fake = {
        namespace: 'nspanel-lovelace-ui.0',
        unload: false,
        config: {},
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        setInterval: (): undefined => undefined,
        clearInterval: noop,
        setTimeout: (): undefined => undefined,
        clearTimeout: noop,
    };
    if (!isAdapter(fake)) {
        throw new Error('fake adapter incomplete');
    }
    const page = {
        name: 'page',
        basePanel: { name: 'panel' },
        onStateTriggerSuperDoNotOverride: async (): Promise<boolean> => true,
    };
    if (!isPage(page)) {
        throw new Error('fake page incomplete');
    }
    return { adapter: fake, states: new StatesControler(fake), page };
}

describe('Dataitem - ${icon:name} in constants', () => {
    it('replaces known icons of a string constant once in the constructor, unknown names stay', async () => {
        const { adapter, states, page } = env();
        const water = Icons.iconMap.get('water');
        const item = new Dataitem(
            adapter,
            { type: 'const', constVal: 'Pool ${icon:water} ${icon:nope}' },
            page,
            states,
        );
        expect(item.options).to.deep.include({ type: 'const', constVal: `Pool ${water} \${icon:nope}` });
        expect(await item.getString()).to.equal(`Pool ${water} \${icon:nope}`);
    });

    it('leaves a constant without the expression, a number and a state id alone', () => {
        const { adapter, states, page } = env();
        const plain = new Dataitem(adapter, { type: 'const', constVal: 'Pool' }, page, states);
        const number = new Dataitem(adapter, { type: 'const', constVal: 5 }, page, states);
        const state = new Dataitem(adapter, { type: 'state', dp: '0_userdata.0.${icon:water}' }, page, states);
        expect(plain.options).to.deep.include({ constVal: 'Pool' });
        expect(number.options).to.deep.include({ constVal: 5 });
        expect(state.options).to.deep.include({ dp: '0_userdata.0.${icon:water}' });
    });
});
