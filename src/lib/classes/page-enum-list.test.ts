/**
 * List items of room enums in Page.init: the items of a list take the ids of their states from the object cache - no
 * search by pattern per item (getDataItemsFromAuto / getFilteredObjects), names through getObjectAsync.
 */
import { expect } from 'chai';
import * as sinon from 'sinon';
import { StatesControler } from '../controller/states-controller';
import { Page } from './Page';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

/**
 * @param v candidate
 * @returns true if it can stand in for the adapter
 */
function isAdapter(v: unknown): v is NspanelLovelaceUi {
    return typeof v === 'object' && v !== null && 'namespace' in v && 'setTimeout' in v && 'log' in v;
}

/**
 * @returns a fake adapter with what the states controller and the page use
 */
function fakeAdapter(): NspanelLovelaceUi {
    const noop = (): void => undefined;
    const fake = {
        namespace: 'nspanel-lovelace-ui.0',
        unload: false,
        language: 'de',
        controller: {},
        library: {
            getTranslation: (s: string): string => s,
            getLocalLanguage: (): string => 'de',
            writedp: async (): Promise<void> => undefined,
        },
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
    return fake;
}

const state = (role: string, type: 'number' | 'boolean'): ioBroker.Object => ({
    _id: '',
    type: 'state',
    common: { name: 's', role, type, read: true, write: false },
    native: {},
});

describe('lib/classes/Page - list items of room enums', () => {
    afterEach(() => sinon.restore());

    it('creates the items from the cache without a search per item, names by getObjectAsync', async () => {
        const adapter = fakeAdapter();
        const states = new StatesControler(adapter);
        const data: Record<string, ioBroker.Object> = {
            'zigbee.0.d1.battery': state('value.battery', 'number'),
            'zigbee.0.d2.battery': state('value.battery', 'number'),
        };
        const room: ioBroker.EnumObject = {
            _id: 'enum.rooms.bad',
            type: 'enum',
            common: { name: 'Bad', members: ['zigbee.0.d1', 'zigbee.0.d2'] },
            native: {},
        };
        sinon.stub(states, 'getAllObjectsAndEnums').resolves({ data, enums: { 'enum.rooms.bad': room } });
        const objects: Record<string, ioBroker.Object> = {
            'zigbee.0.d1': { _id: 'zigbee.0.d1', type: 'device', common: { name: 'Fenster' }, native: {} },
            'zigbee.0.d2': { _id: 'zigbee.0.d2', type: 'device', common: { name: 'Tür' }, native: {} },
        };
        const getObject = sinon.stub(states, 'getObjectAsync').callsFake(async (id: string) => objects[id] ?? null);
        const auto = sinon.spy(states, 'getDataItemsFromAuto');
        const filtered = sinon.spy(states, 'getFilteredObjects');
        const panel = {
            name: 'p',
            friendlyName: 'p',
            topic: 'nspanel/p',
            statesControler: states,
            info: { nspanel: { model: 'eu', currentPage: '' } },
            persistentPageItems: {},
        };
        const page = new Page(
            { card: 'cardGrid', panel: panel as any, id: '1', name: 'akkus', adapter } as any,
            {
                uniqueID: 'akkus',
                pageItems: [
                    {
                        type: 'text',
                        role: '',
                        dpInit: '',
                        enums: ['enum.rooms.bad'],
                        list: { kind: 'battery' },
                        data: {},
                    },
                ],
            } as any,
        );
        await page.init();
        const config = page.pageItemConfig ?? [];
        expect(config).to.have.length(2);
        const items = JSON.parse(JSON.stringify(config));
        expect(items.map((i: any) => i.data.text.true.constVal)).to.deep.equal(['Fenster', 'Tür']);
        expect(items.map((i: any) => i.data.entity1.value.dp)).to.deep.equal([
            'zigbee.0.d1.battery',
            'zigbee.0.d2.battery',
        ]);
        expect(auto.called).to.equal(false);
        expect(filtered.called).to.equal(false);
        expect(getObject.called).to.equal(true);
    });
});
