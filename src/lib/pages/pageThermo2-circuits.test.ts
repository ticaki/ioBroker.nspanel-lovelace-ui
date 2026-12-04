/**
 * cardThermo2: headline of a circuit from a multilingual channel name and the filter of the automatic
 * items of a circuit (must be the position of the circuit in data).
 */
import { expect } from 'chai';
import { PageThermo2 } from './pageThermo2';
import type { ConfigManager } from '../classes/config-manager';
import type * as pages from '../types/pages';
import type { NSPanel } from '../types/NSPanel';

/**
 * Loose guard: the fake has what getPage uses of the config manager.
 *
 * @param v candidate
 * @returns true if it can stand in for the config manager
 */
function isConfigManager(v: unknown): v is ConfigManager {
    return typeof v === 'object' && v !== null && 'adapter' in v && 'searchDatapointsForItems' in v;
}

/**
 * Loose guard for the script page.
 *
 * @param v candidate
 * @returns true for a cardThermo2 page with thermo items
 */
function isThermo2Page(v: unknown): v is ScriptConfig.PageThermo2 {
    return typeof v === 'object' && v !== null && 'type' in v && v.type === 'cardThermo2' && 'thermoItems' in v;
}

/**
 * Loose guard for the grid item.
 *
 * @param v candidate
 * @returns true if it has a config
 */
function isPageBase(v: unknown): v is pages.PageBase {
    return typeof v === 'object' && v !== null && 'config' in v;
}

type Common = Partial<Omit<ioBroker.StateCommon, 'name'>> & { name?: ioBroker.StringOrTranslated };

/**
 * Config manager for `PageThermo2.getPage` with a small object database. Every channel `<id>` has the
 * datapoints `<id>.SET`, `<id>.ACTUAL` and `<id>.MODESET` (one automatic item per circuit).
 *
 * @param objects common by id
 * @returns An object usable as ConfigManager for getPage().
 */
function fakeConfigManager(objects: Record<string, Common>): ConfigManager {
    const noop = (): void => undefined;
    const fake = {
        adapter: {
            language: 'de',
            config: { defaultValueCardThermo: false },
            log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
            getForeignObjectAsync: async (
                id: string,
            ): Promise<{ _id: string; type: 'state'; common: Common; native: object } | null> =>
                objects[id] ? { _id: id, type: 'state', common: objects[id], native: {} } : null,
        },
        existsState: async (): Promise<boolean> => true,
        existsAndWriteableState: async (): Promise<boolean> => true,
        getIconColor: async (): Promise<NSPanel.DataItemsOptions> => ({
            type: 'const',
            constVal: { r: 0, g: 255, b: 0 },
        }),
        searchDatapointsForItems: async (
            _required: unknown,
            role: string,
            id: string,
        ): Promise<Record<string, Record<string, NSPanel.DataItemsOptions>>> => ({
            [role]: {
                SET: { type: 'state', dp: `${id}.SET` },
                SET2: { type: 'state', dp: `${id}.SET` },
                ACTUAL: { type: 'state', dp: `${id}.ACTUAL` },
                MODESET: { type: 'triggered', dp: `${id}.MODESET` },
            },
        }),
    };
    if (!isConfigManager(fake)) {
        throw new Error('fake config manager incomplete');
    }
    return fake;
}

/**
 * Builds the page.
 *
 * @param objects common by id
 * @param items thermo items
 * @returns headlines of data and the automatic items as [filter, dp of the MODESET]
 */
async function build(
    objects: Record<string, Common>,
    items: Record<string, unknown>[],
): Promise<{ headlines: unknown[]; autoItems: [unknown, unknown][] }> {
    const gridItem = { config: { card: 'cardThermo2' } };
    const page = { type: 'cardThermo2', uniqueName: 'heizung', items: [], thermoItems: items };
    if (!isPageBase(gridItem) || !isThermo2Page(page)) {
        throw new Error('test page incomplete');
    }
    const { gridItem: result } = await PageThermo2.getPage(fakeConfigManager(objects), page, gridItem, []);
    const config: unknown = result.config;
    if (typeof config !== 'object' || config === null || !('data' in config) || !Array.isArray(config.data)) {
        throw new Error('no circuits');
    }
    const headlines = config.data.map((d: unknown) =>
        typeof d === 'object' && d !== null && 'headline' in d && typeof d.headline === 'object' && d.headline
            ? 'constVal' in d.headline
                ? d.headline.constVal
                : undefined
            : undefined,
    );
    const autoItems: [unknown, unknown][] = (result.pageItems ?? []).map(pi => {
        const data: unknown = pi.data;
        let dp: unknown;
        if (typeof data === 'object' && data !== null && 'entityInSel' in data) {
            const sel: unknown = data.entityInSel;
            if (typeof sel === 'object' && sel !== null && 'value' in sel) {
                const v: unknown = sel.value;
                dp = typeof v === 'object' && v !== null && 'dp' in v ? v.dp : undefined;
            }
        }
        return [pi.filter, dp];
    });
    return { headlines, autoItems };
}

/**
 * Objects of a channel with its datapoints.
 *
 * @param id channel id
 * @param common common of the channel
 * @returns objects by id
 */
function channel(id: string, common: Common): Record<string, Common> {
    return {
        [id]: common,
        [`${id}.MODESET`]: { type: 'number', name: 'Mode' },
    };
}

describe('lib/pages - cardThermo2 circuits', () => {
    it('multilingual channel name without item name: headline in the adapter language', async () => {
        const { headlines } = await build(
            channel('alias.0.A', { role: 'thermostat', name: { en: 'Living room', de: 'Wohnzimmer' } }),
            [{ id: 'alias.0.A' }],
        );
        expect(headlines).to.deep.equal(['Wohnzimmer']);
    });

    it('multilingual channel name without the adapter language: English', async () => {
        const { headlines } = await build(
            channel('alias.0.A', { role: 'thermostat', name: { en: 'Living room', fr: 'Salon' } }),
            [{ id: 'alias.0.A' }],
        );
        expect(headlines).to.deep.equal(['Living room']);
    });

    it('circuit of single states before an alias circuit: automatic items filtered by the data index', async () => {
        const { headlines, autoItems } = await build(
            {
                ...channel('alias.0.A', { role: 'thermostat', name: 'Bad' }),
                ...channel('alias.0.B', { role: 'thermostat', name: 'Kind' }),
                'hm.0.ACT': { type: 'number' },
            },
            [{ id: 'alias.0.A' }, { thermoId1: 'hm.0.ACT', set: 'hm.0.SET', name: 'Flur' }, { id: 'alias.0.B' }],
        );
        expect(headlines).to.deep.equal(['Bad', 'Flur', 'Kind']);
        expect(autoItems).to.deep.equal([
            [0, 'alias.0.A.MODESET'],
            [2, 'alias.0.B.MODESET'],
        ]);
    });

    it('airCondition: both halves keep their automatic items with their own data index', async () => {
        const { headlines, autoItems } = await build(
            {
                ...channel('alias.0.A', { role: 'thermostat', name: 'Bad' }),
                ...channel('alias.0.K', { role: 'airCondition', name: 'Klima' }),
                'hm.0.ACT': { type: 'number' },
            },
            [
                { thermoId1: 'hm.0.ACT', set: 'hm.0.SET', name: 'Flur' },
                { id: 'alias.0.K', name: 'Heizen', name2: 'Kühlen' },
                { id: 'alias.0.A' },
            ],
        );
        expect(headlines).to.deep.equal(['Flur', 'Heizen', 'Kühlen', 'Bad']);
        expect(autoItems).to.deep.equal([
            [1, 'alias.0.K.MODESET'],
            [2, 'alias.0.K.MODESET'],
            [3, 'alias.0.A.MODESET'],
        ]);
    });
});
