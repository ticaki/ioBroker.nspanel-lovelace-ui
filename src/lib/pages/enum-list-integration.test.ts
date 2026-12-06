/**
 * List items of room enums in the page: what an item of a list sends to the panel (PageItem.getPageItemPayload with
 * the data items of enumListItemOf) and how PageMenu.getOptions shows the items of the lists (frozen per page call).
 */
import { expect } from 'chai';
import * as sinon from 'sinon';
import { PageItem } from './pageItem';
import { PageGrid } from './pageGrid';
import { Page } from '../classes/Page';
import { Dataitem } from '../controller/data-item';
import { Icons } from '../const/icon_mapping';
import { enumListItemOf, type EnumListHit } from './enum-list';
import type { EnumListConfig } from '../types/enumList';
import type { NSPanel } from '../types/NSPanel';

const noop = (): void => undefined;
const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };

/** values and commons of the states the data items read */
const states: Record<string, { val: ioBroker.StateValue; common: Partial<ioBroker.StateCommon> }> = {};

const stateDB = {
    getState: async (dp: string): Promise<ioBroker.State | null> =>
        states[dp] ? { val: states[dp].val, ack: true, ts: 0, lc: 0, from: '', q: 0 } : null,
    getType: (dp: string): ioBroker.CommonType | undefined => states[dp]?.common.type,
    getCommonStates: (): null => null,
    getLiveCommon: (dp: string): Partial<ioBroker.StateCommon> | undefined => states[dp]?.common,
    getObjectAsync: async (): Promise<null> => null,
    activateTrigger: async (): Promise<void> => undefined,
};
const adapter: unknown = { log, namespace: 'nspanel-lovelace-ui.0', controller: { statesControler: stateDB } };

/**
 * The data items of an item config as Dataitem objects (like StatesControler.createDataItems).
 *
 * @param data the data of the item
 * @returns the data with Dataitems
 */
function toDataitems(data: unknown): unknown {
    if (!data || typeof data !== 'object') {
        return data;
    }
    if ('type' in data) {
        const d = new Dataitem(adapter, data as NSPanel.DataItemsOptions, {} as never, stateDB as never);
        if ('dp' in data && typeof data.dp === 'string' && states[data.dp]) {
            d.common = states[data.dp].common;
        }
        return d;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
        out[k] = toDataitems(v);
    }
    return out;
}

/**
 * @param hit the state of the list
 * @param list the list
 * @param card the page
 * @param icon icon fields of the list item
 * @returns the fields of the payload `type~id~icon~color~name~value`
 */
async function payloadOf(
    hit: EnumListHit,
    list: EnumListConfig,
    card: 'cardEntities' | 'cardGrid' | 'cardSchedule',
    icon?: Parameters<typeof enumListItemOf>[3],
): Promise<string[]> {
    const config = enumListItemOf(hit, list, 0, icon);
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'x',
        log,
        config,
        adapter,
        library: { getTranslation: (k: string): string => ({ on: 'an', off: 'aus' })[k] ?? k },
        parent: { card, basePanel: { name: 'p' } },
        isEnabled: async (): Promise<boolean> => true,
        dataItems: { ...config, data: toDataitems(config.data) },
    });
    return (await item.getPageItemPayload()).split('~');
}

const hit = (id: string, type: 'number' | 'boolean', lowbat = false): EnumListHit => ({
    id,
    type,
    lowbat,
    deviceId: 'd',
    name: 'Gerät',
});

describe('lib/pages/enum-list - in the page', () => {
    describe('what an item of a list sends to the panel', () => {
        it('battery: icon of the level without charging, red at 8 %, green at 82 %, value with % on cardEntities', async () => {
            states['a.0.low.battery'] = { val: 8, common: { type: 'number', role: 'value.battery' } };
            states['a.0.full.battery'] = { val: 82, common: { type: 'number', role: 'value.battery' } };
            const low = await payloadOf(hit('a.0.low.battery', 'number'), { kind: 'battery' }, 'cardEntities');
            const full = await payloadOf(hit('a.0.full.battery', 'number'), { kind: 'battery' }, 'cardEntities');
            expect(low[2]).to.equal(Icons.GetIcon('battery-10'));
            expect(full[2]).to.equal(Icons.GetIcon('battery-80'));
            expect(low[4]).to.equal('Gerät');
            expect(low[5]).to.equal('8%');
            expect(full[5]).to.equal('82%');
            // red (63488) at 8 %, green (2016) from 50 %
            expect(low[3]).to.equal('63488');
            expect(full[3]).to.equal('2016');
        });

        it('lowbat: low = 5 % (icon step 10) in red, ok = 100 % full in green', async () => {
            states['a.0.t.lowbat'] = { val: true, common: { type: 'boolean', role: 'indicator.lowbat' } };
            states['a.0.f.lowbat'] = { val: false, common: { type: 'boolean', role: 'indicator.lowbat' } };
            const low = await payloadOf(hit('a.0.t.lowbat', 'boolean', true), { kind: 'battery' }, 'cardEntities');
            const ok = await payloadOf(hit('a.0.f.lowbat', 'boolean', true), { kind: 'battery' }, 'cardEntities');
            // 5 % rounds to the step 10 of BATTERY_ICON_READ
            expect(low[2]).to.equal(Icons.GetIcon('battery-10'));
            expect(low[5]).to.equal('5%');
            expect(low[3]).to.equal('63488');
            expect(ok[2]).to.equal(Icons.GetIcon('battery'));
            expect(ok[5]).to.equal('100%');
        });

        it('number: the value with common.unit and the icon of the list item', async () => {
            states['a.0.t.temperature'] = {
                val: 21.43,
                common: { type: 'number', role: 'value.temperature', unit: '°C' },
            };
            const icon = { true: { value: { type: 'const' as const, constVal: 'thermometer' } } };
            const p = await payloadOf(
                hit('a.0.t.temperature', 'number'),
                { kind: 'number', roles: ['value.temperature'] },
                'cardEntities',
                icon,
            );
            expect(p[2]).to.equal(Icons.GetIcon('thermometer'));
            // always one decimal place
            expect(p[5]).to.equal('21,4°C');
            states['a.0.t.temperature'].val = 20;
            const whole = await payloadOf(
                hit('a.0.t.temperature', 'number'),
                { kind: 'number', roles: ['value.temperature'] },
                'cardEntities',
                icon,
            );
            expect(whole[5]).to.equal('20,0°C');
        });

        it('on/off: the state as text on cardEntities (translated)', async () => {
            states['a.0.w.open'] = { val: true, common: { type: 'boolean', role: 'sensor.window' } };
            states['a.0.d.open'] = { val: false, common: { type: 'boolean', role: 'sensor.door' } };
            const list: EnumListConfig = { kind: 'boolean', roles: ['sensor.window', 'sensor.door'] };
            expect((await payloadOf(hit('a.0.w.open', 'boolean'), list, 'cardEntities'))[5]).to.equal('an');
            expect((await payloadOf(hit('a.0.d.open', 'boolean'), list, 'cardEntities'))[5]).to.equal('aus');
        });

        it('cardSchedule shows the value on the right like cardEntities', async () => {
            states['a.0.s.open'] = { val: true, common: { type: 'boolean', role: 'sensor.window' } };
            states['a.0.s.temperature'] = {
                val: 19.25,
                common: { type: 'number', role: 'value.temperature', unit: '°C' },
            };
            states['a.0.s.battery'] = { val: 12, common: { type: 'number', role: 'value.battery' } };
            const onOff: EnumListConfig = { kind: 'boolean', roles: ['sensor.window'] };
            expect((await payloadOf(hit('a.0.s.open', 'boolean'), onOff, 'cardSchedule'))[5]).to.equal('an');
            const number: EnumListConfig = { kind: 'number', roles: ['value.temperature'] };
            expect((await payloadOf(hit('a.0.s.temperature', 'number'), number, 'cardSchedule'))[5]).to.equal('19,3°C');
            expect((await payloadOf(hit('a.0.s.battery', 'number'), { kind: 'battery' }, 'cardSchedule'))[5]).to.equal(
                '12%',
            );
        });
    });

    describe('PageMenu.getOptions with lists', () => {
        afterEach(() => sinon.restore());

        type Fake = { name: string; value: number | boolean | null; enabled: boolean };

        /**
         * @param fake name, value and enabled of the item
         * @param list its list, undefined = no list item
         * @param group number of the list
         * @param filter filter of the item (filterType)
         * @returns a page item stand-in
         */
        function fakeItem(fake: Fake, list?: EnumListConfig, group = 0, filter?: number): unknown {
            const value = {
                getState: async (): Promise<{ val: unknown } | null> => ({ val: fake.value }),
                getNumber: async (): Promise<number | null> => (typeof fake.value === 'number' ? fake.value : null),
                getBoolean: async (): Promise<boolean | null> =>
                    fake.value === null ? null : fake.value === true || fake.value === 1,
            };
            return {
                dataItems: {
                    ...(list ? { list, listGroup: group } : {}),
                    filter,
                    data: { entity1: { value } },
                },
                isEnabled: async (): Promise<boolean> => fake.enabled,
                getPageItemPayload: async (): Promise<string> => fake.name,
            };
        }

        /**
         * @param items the page items
         * @param filterType filterType of the page
         * @returns a grid page (6 places) without constructor
         */
        function gridPage(items: unknown[], filterType?: number): PageGrid {
            const page = Object.create(PageGrid.prototype) as PageGrid;
            Object.assign(page, {
                config: { card: 'cardGrid', scrollPresentation: 'classic', scrollType: 'page', filterType },
                step: 0,
                maxItems: 6,
                pageItems: items,
                basePanel: { info: { nspanel: { model: 'eu' } } },
                adapter: { clearTimeout: noop, setTimeout: noop },
                log,
            });
            return page;
        }

        it('filter, sort and maxItems are taken at the page call and kept while values change', async () => {
            const battery: EnumListConfig = { kind: 'battery', maxValue: 50, maxItems: 2 };
            const a: Fake = { name: 'a', value: 40, enabled: true };
            const b: Fake = { name: 'b', value: 10, enabled: true };
            const c: Fake = { name: 'c', value: 90, enabled: true };
            const d: Fake = { name: 'd', value: 20, enabled: true };
            const page = gridPage([
                fakeItem({ name: 'x', value: 1, enabled: true }),
                fakeItem(a, battery),
                fakeItem(b, battery),
                fakeItem(c, battery),
                fakeItem(d, battery),
                fakeItem({ name: 'y', value: 1, enabled: true }),
            ]);
            expect(await page.getOptions([])).to.deep.equal(['x', 'b', 'd', 'y', '~~~~~', '~~~~~']);
            // values change while the page is open: nothing jumps, nothing comes or goes
            c.value = 5;
            b.value = 70;
            expect(await page.getOptions([])).to.deep.equal(['x', 'b', 'd', 'y', '~~~~~', '~~~~~']);
            // hide and show: taken again
            sinon.stub(Page.prototype as any, 'onVisibilityChange').resolves();
            await (page as any).onVisibilityChange(false);
            await (page as any).onVisibilityChange(true);
            expect(await page.getOptions([])).to.deep.equal(['x', 'c', 'd', 'y', '~~~~~', '~~~~~']);
            // back on the page after a popup (shown again without being hidden): taken again as well
            c.value = 95;
            d.value = 1;
            await (page as any).onVisibilityChange(true);
            expect(await page.getOptions([])).to.deep.equal(['x', 'd', 'a', 'y', '~~~~~', '~~~~~']);
        });

        it('two lists each on their own places, enabled and filterType before maxItems', async () => {
            const list1: EnumListConfig = { kind: 'number', roles: ['r'], sort: 'desc', maxItems: 2 };
            const list2: EnumListConfig = { kind: 'boolean', roles: ['r'], minValue: 1 };
            const page = gridPage(
                [
                    fakeItem({ name: 'n1', value: 1, enabled: true }, list1, 0),
                    // hidden by enabled: the next one moves into maxItems
                    fakeItem({ name: 'n9', value: 9, enabled: false }, list1, 0),
                    fakeItem({ name: 'n5', value: 5, enabled: true }, list1, 0),
                    // another heat circuit (filterType): dropped before maxItems
                    fakeItem({ name: 'n7', value: 7, enabled: true }, list1, 0, 2),
                    fakeItem({ name: 'z', value: 1, enabled: true }),
                    fakeItem({ name: 'off', value: false, enabled: true }, list2, 1),
                    fakeItem({ name: 'on', value: true, enabled: true }, list2, 1),
                ],
                1,
            );
            expect(await page.getOptions([])).to.deep.equal(['n5', 'n1', 'z', 'on', '~~~~~', '~~~~~']);
        });
    });
});
