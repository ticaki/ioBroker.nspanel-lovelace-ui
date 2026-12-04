/**
 * The circuit index of cardThermo2 (`defaultCircuit`, `filter` of the page items, editor tabs) counts the
 * circuits like the panel: an airCondition channel is heating and cooling, unusable circuits are skipped.
 * `thermo2ExpandedCircuits` (editor tabs and default circuit selection) must give the same list as the
 * `data` that `PageThermo2.getPage` builds.
 */
import { expect } from 'chai';
import { PageThermo2 } from './pageThermo2';
import { buildThermo2ScriptPage } from '../configuration/admin';
import {
    emptyThermo2Entry,
    thermo2CircuitNames,
    thermo2ExpandedCircuits,
    type Thermo2Entry,
} from '../types/adminShareConfig';

const ROLES: Record<string, string | null> = {
    'alias.0.Klima': 'airCondition',
    'alias.0.Kueche': 'thermostat',
};
const NAMES: Record<string, string> = { 'alias.0.Klima': 'Klimagerät', 'alias.0.Kueche': 'Küche' };

/**
 * Minimal config manager for `PageThermo2.getPage` with an airCondition and a thermostat channel.
 *
 * @returns An object usable as ConfigManager for getPage().
 */
function fakeConfigManager(): any {
    const noop = (): void => undefined;
    const channel = (role: string): any => ({
        SET: { type: 'state', dp: `${role}.SET` },
        SET2: { type: 'state', dp: `${role}.SET2` },
        ACTUAL: { type: 'state', dp: `${role}.ACTUAL` },
    });
    return {
        adapter: {
            language: 'de',
            config: { defaultValueCardThermo: false },
            log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
            getForeignObjectAsync: async (id: string): Promise<any> => ({
                _id: id,
                common: { role: ROLES[id] ?? 'thermostat', name: NAMES[id] ?? id, type: 'number' },
                native: {},
            }),
        },
        existsState: async (): Promise<boolean> => true,
        existsAndWriteableState: async (): Promise<boolean> => true,
        getIconColor: async (): Promise<any> => ({ type: 'const', constVal: { r: 0, g: 255, b: 0 } }),
        searchDatapointsForItems: async (_dp: unknown, role: string): Promise<any> => ({ [role]: channel(role) }),
    };
}

/**
 * airCondition first, then two unusable circuits, a states circuit and a thermostat without own name.
 *
 * @returns The admin entry.
 */
function entry(): Thermo2Entry {
    return {
        ...emptyThermo2Entry('heizung'),
        thermoItems: [
            { source: 'alias', channelId: 'alias.0.Klima', name: 'Wohnzimmer', name2: 'Wohnzimmer kühlen' },
            { source: 'alias', channelId: '', name: 'ohne Kanal' },
            { source: 'states', channelId: '', name: 'ohne Ist', setState: '0_userdata.0.set' },
            {
                source: 'states',
                channelId: '',
                name: 'Bad',
                setState: '0_userdata.0.bad.set',
                actualState: '0_userdata.0.bad.actual',
            },
            { source: 'alias', channelId: 'alias.0.Kueche', name: '' },
        ],
    };
}

describe('lib/pages/pageThermo2 - circuit index of editor tabs and panel', () => {
    it('counts an airCondition twice and skips unusable circuits', () => {
        expect(thermo2ExpandedCircuits(entry().thermoItems, ROLES, NAMES)).to.deep.equal([
            { stored: 0, cooling: false, label: 'Wohnzimmer' },
            { stored: 0, cooling: true, label: 'Wohnzimmer kühlen' },
            { stored: 3, cooling: false, label: 'Bad' },
            { stored: 4, cooling: false, label: 'Küche' },
        ]);
    });

    it('labels the circuits like the editor tabs', () => {
        expect(thermo2CircuitNames(entry(), ROLES, NAMES)).to.deep.equal([
            '1: Wohnzimmer',
            '2: Wohnzimmer kühlen',
            '3: Bad',
            '4: Küche',
        ]);
        // a channel whose role is not known (yet) counts as thermostat, without names the panel defaults
        const bare: Thermo2Entry = {
            ...entry(),
            thermoItems: [
                { source: 'alias', channelId: 'alias.0.Klima' },
                { source: 'alias', channelId: 'alias.0.Kueche' },
            ],
        };
        expect(thermo2CircuitNames(bare, {}, {})).to.deep.equal(['1: HEATING', '2: HEATING']);
        expect(thermo2CircuitNames(bare, ROLES, {})).to.deep.equal(['1: HEATING', '2: COOLING', '3: HEATING']);
    });

    it('gives the index of the circuit in the data the panel is built from', async () => {
        const gridItem: any = { config: { card: 'cardThermo2' } };
        const { gridItem: result } = await PageThermo2.getPage(
            fakeConfigManager(),
            buildThermo2ScriptPage(entry()),
            gridItem,
            [],
        );
        const headlines = (result.config as any).data.map((d: any) => d.headline.constVal);
        const expanded = thermo2ExpandedCircuits(entry().thermoItems, ROLES, NAMES);
        expect(headlines).to.deep.equal(expanded.map(c => c.label));
        // the kitchen is stored at 4 in thermoItems, but the panel shows it as circuit 3 (0-based)
        const kitchen = expanded.findIndex(c => c.stored === 4);
        expect(kitchen).to.equal(3);
        expect(headlines[kitchen]).to.equal('Küche');
    });
});
