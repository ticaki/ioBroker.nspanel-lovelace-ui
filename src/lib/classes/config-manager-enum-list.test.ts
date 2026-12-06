/**
 * ConfigManager.getPageItemConfig for the list item of room enums (getEnumListItemConfig): errors, default icons,
 * own icons, colors and color scale.
 */
import { expect } from 'chai';
import { StatesControler } from '../controller/states-controller';
import { ConfigManager } from './config-manager';
import type { NSPanel } from '../types/NSPanel';

/**
 * @returns a fake adapter with what the config manager reads for a list item
 */
function fakeAdapter(): any {
    const noop = (): void => undefined;
    return {
        namespace: 'nspanel-lovelace-ui.0',
        language: 'de',
        unload: false,
        library: { getLocalLanguage: (): string => 'de' },
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        config: { panels: [{ topic: 'panel/a', name: 'a' }], testCase: false },
        setInterval: (): number => 1,
        clearInterval: noop,
        setTimeout: (): number => 1,
        clearTimeout: noop,
        getForeignObjectAsync: async (): Promise<null> => null,
        getForeignObjectsAsync: async (): Promise<Record<string, never>> => ({}),
        getEnumsAsync: async (): Promise<Record<string, Record<string, never>>> => ({
            'enum.rooms': {},
            'enum.functions': {},
        }),
        getForeignStateAsync: async (): Promise<null> => null,
        getForeignStatesAsync: async (): Promise<Record<string, never>> => ({}),
        getStateAsync: async (): Promise<null> => null,
        getObjectViewAsync: async (): Promise<{ rows: never[] }> => ({ rows: [] }),
        setForeignObjectAsync: async (): Promise<void> => undefined,
        setObjectNotExistsAsync: async (): Promise<void> => undefined,
        subscribeForeignStatesAsync: async (): Promise<void> => undefined,
        unsubscribeForeignStatesAsync: async (): Promise<void> => undefined,
    };
}

const GRID = { type: 'cardGrid', uniqueName: 'test-grid', heading: 'Test', items: [] };

/**
 * @param item the script item
 * @returns the runtime item or the error message
 */
async function convert(item: Record<string, unknown>): Promise<{ item?: any; error?: string }> {
    StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
    const manager = new ConfigManager(fakeAdapter(), true);
    try {
        const r = await manager.getPageItemConfig(
            structuredClone(item) as unknown as ScriptConfig.PageItem,
            structuredClone(GRID) as unknown as ScriptConfig.PageType,
            [],
        );
        const config: NSPanel.PageItemDataItemsOptions | undefined = r.itemConfig;
        return { item: JSON.parse(JSON.stringify(config)) };
    } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
    } finally {
        await manager.delete();
        StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
    }
}

describe('ConfigManager - list item of room enums', () => {
    it('errors: invalid list, number / boolean without roles', async () => {
        expect((await convert({ id: '', enums: ['enum.rooms.a'], list: { kind: 'x' } })).error).to.equal(
            'List item: invalid list configuration!',
        );
        expect((await convert({ id: '', enums: ['enum.rooms.a'], list: { kind: 'number' } })).error).to.equal(
            'List item: no roles for a number list!',
        );
        expect(
            (await convert({ id: '', enums: ['enum.rooms.a'], list: { kind: 'boolean', roles: [] } })).error,
        ).to.equal('List item: no roles for a boolean list!');
    });

    it('rooms are no must: without enums no room restriction, allRooms is handed on, old configs stay', async () => {
        const none = await convert({ id: '', list: { kind: 'battery' } });
        expect(none.error).to.equal(undefined);
        expect(none.item.enums).to.equal(undefined);
        expect(none.item.list).to.deep.equal({ kind: 'battery' });
        const empty = await convert({ id: '', enums: [], list: { kind: 'battery' } });
        expect(empty.error).to.equal(undefined);
        const all = await convert({ id: '', list: { kind: 'battery', allRooms: true } });
        expect(all.item.list).to.deep.equal({ kind: 'battery', allRooms: true });
        const rooms = await convert({ id: '', enums: ['enum.rooms.a'], list: { kind: 'battery' } });
        expect(rooms.item.enums).to.deep.equal(['enum.rooms.a']);
    });

    it('default icons numeric / toggle-switch, the list is copied with the fields of its kind', async () => {
        const number = await convert({
            id: '',
            enums: ['enum.rooms.a'],
            list: { kind: 'number', roles: ['value.temperature'] },
        });
        expect(number.item.type).to.equal('text');
        expect(number.item.enums).to.deep.equal(['enum.rooms.a']);
        expect(number.item.list).to.deep.equal({ kind: 'number', roles: ['value.temperature'] });
        expect(number.item.data.icon.true.value.constVal).to.equal('numeric');
        expect(number.item.data.icon.false.value.constVal).to.equal('numeric');
        const bool = await convert({
            id: '',
            enums: ['enum.rooms.a'],
            list: { kind: 'boolean', roles: ['sensor.window'] },
        });
        expect(bool.item.data.icon.true.value.constVal).to.equal('toggle-switch');
        const battery = await convert({
            id: '',
            enums: ['enum.rooms.a'],
            list: { kind: 'battery', roles: ['x'], sort: 'desc', maxItems: 6 },
        });
        expect(battery.item.list).to.deep.equal({ kind: 'battery', maxItems: 6 });
    });

    it('own icons, colors, color scale and a trimmed path filter', async () => {
        const own = await convert({
            id: '',
            enums: ['enum.rooms.a'],
            list: { kind: 'number', roles: ['value.temperature'], pathFilter: ' alias.0.* ' },
            icon: 'thermometer',
            icon2: 'snowflake',
            onColor: { red: 255, green: 0, blue: 0 },
            colorScale: { val_min: 0, val_max: 30 },
        });
        expect(own.item.list).to.deep.equal({ kind: 'number', roles: ['value.temperature'], pathFilter: 'alias.0.*' });
        expect(own.item.data.icon.true.value.constVal).to.equal('thermometer');
        expect(own.item.data.icon.false.value.constVal).to.equal('snowflake');
        expect(own.item.data.icon.true.color.constVal).to.deep.equal({ r: 255, g: 0, b: 0 });
        expect(own.item.data.icon.scale.constVal).to.deep.include({ val_min: 0, val_max: 30 });
    });
});
