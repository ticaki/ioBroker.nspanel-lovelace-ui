import { expect } from 'chai';
import { BATTERY_ICON_READ } from '../templates/text';
import { enumListPathMatcher, type EnumListConfig } from '../types/enumList';
import {
    ENUM_LIST_LOWBAT_ICON_READ,
    ENUM_LIST_LOWBAT_READ,
    arrangeEnumListGroup,
    enumListDeviceOf,
    enumListHits,
    enumListItemOf,
    enumListMembers,
    enumListOf,
    enumListRanks,
    enumListShows,
    enumListSortOf,
    placeEnumListGroups,
    type EnumListSource,
} from './enum-list';

type Obj = ioBroker.Object;

/**
 * @param name common.name
 * @returns a device object
 */
function device(name: ioBroker.StringOrTranslated): Obj {
    return { _id: '', type: 'device', common: { name }, native: {} };
}
/**
 * @param type object type
 * @param name common.name
 * @returns a channel / folder / meta / instance object
 */
function other(type: 'channel' | 'folder' | 'meta' | 'instance', name: string): Obj {
    return { _id: '', type, common: { name }, native: {} } as unknown as Obj;
}
/**
 * @param role common.role
 * @param type common.type
 * @param name common.name
 * @returns a state object
 */
function state(role: string, type: 'number' | 'boolean', name = 'state'): Obj {
    return { _id: '', type: 'state', common: { name, role, type, read: true, write: false }, native: {} };
}
/**
 * @param members the members
 * @returns a room enum
 */
function room(members: string[]): Obj {
    return { _id: '', type: 'enum', common: { name: 'room', members }, native: {} };
}

const BATTERY: EnumListConfig = { kind: 'battery' };

/**
 * Like the page: the states for the search, single objects through a getObject that stands in for
 * StatesControler.getObjectAsync (the ids asked for are recorded).
 *
 * @param objects all objects of the test
 * @param enums the enums
 * @param language the language
 * @param values values of states (name states of masks)
 * @returns the source and the ids getObject was asked for
 */
function source(
    objects: Record<string, Obj>,
    enums: Record<string, Obj> = {},
    language: ioBroker.Languages = 'de',
    values: Record<string, unknown> = {},
): EnumListSource & { asked: string[] } {
    const asked: string[] = [];
    const states: Record<string, Obj> = {};
    for (const [id, obj] of Object.entries(objects)) {
        if (obj.type === 'state') {
            states[id] = obj;
        }
    }
    return {
        objects: states,
        enums,
        language,
        asked,
        getObject: async (id: string): Promise<Obj | null> => {
            asked.push(id);
            return objects[id] ?? null;
        },
        getStateValue: async (id: string): Promise<unknown> => values[id],
    };
}

describe('lib/pages/enum-list', () => {
    describe('members and states', () => {
        it('takes the members of several rooms once, in the order of the rooms', () => {
            const enums = {
                'enum.rooms.a': room(['zigbee.0.d1', 'zigbee.0.d2']),
                'enum.rooms.b': room(['zigbee.0.d2', 'zigbee.0.d3']),
            };
            expect(enumListMembers(['enum.rooms.a', 'enum.rooms.b'], enums)).to.deep.equal([
                'zigbee.0.d1',
                'zigbee.0.d2',
                'zigbee.0.d3',
            ]);
            // the ids are exact: enum.rooms.a does not take enum.rooms.ab
            expect(enumListMembers(['enum.rooms.a'], { ...enums, 'enum.rooms.ab': room(['x.0.y']) })).to.not.include(
                'x.0.y',
            );
        });

        it('creates one item per state from several rooms, a state in two rooms (also as device and state) once', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.d1': device('Fenster Bad'),
                'zigbee.0.d1.battery': state('value.battery', 'number'),
                'zigbee.0.d2': device('Thermometer'),
                'zigbee.0.d2.battery': state('value.battery', 'number'),
                'zigbee.0.d3': device('Tür'),
                'zigbee.0.d3.battery_low': state('indicator.lowbat', 'boolean'),
                'zigbee.0.d4': device('Ohne Akku'),
                'zigbee.0.d4.temperature': state('value.temperature', 'number'),
            };
            const enums = {
                'enum.rooms.bad': room(['zigbee.0.d1', 'zigbee.0.d2', 'zigbee.0.d4']),
                // d2 again as device and its state directly
                'enum.rooms.flur': room(['zigbee.0.d2', 'zigbee.0.d2.battery', 'zigbee.0.d3']),
            };
            const hits = await enumListHits(BATTERY, ['enum.rooms.bad', 'enum.rooms.flur'], source(objects, enums));
            expect(hits.map(h => [h.id, h.name, h.lowbat])).to.deep.equal([
                ['zigbee.0.d1.battery', 'Fenster Bad', false],
                ['zigbee.0.d2.battery', 'Thermometer', false],
                ['zigbee.0.d3.battery_low', 'Tür', true],
            ]);
        });

        it('two matching states of one device are two items with the name of the device', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.d1': device('Sensor'),
                'zigbee.0.d1.temperature': state('value.temperature', 'number'),
                'zigbee.0.d1.temperature2': state('value.temperature', 'number'),
            };
            const enums = { 'enum.rooms.a': room(['zigbee.0.d1']) };
            const hits = await enumListHits(
                { kind: 'number', roles: ['value.temperature'] },
                ['enum.rooms.a'],
                source(objects, enums),
            );
            expect(hits.map(h => [h.id, h.name])).to.deep.equal([
                ['zigbee.0.d1.temperature', 'Sensor'],
                ['zigbee.0.d1.temperature2', 'Sensor'],
            ]);
        });

        it('a device with charge level and low battery indicator only gets the charge level', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.d1': device('Sensor'),
                'zigbee.0.d1.battery': state('value.battery', 'number'),
                'zigbee.0.d1.battery_low': state('indicator.lowbat', 'boolean'),
                'zigbee.0.d2': device('Rauchmelder'),
                'zigbee.0.d2.lowbat': state('indicator.maintenance.lowbat', 'boolean'),
            };
            const enums = { 'enum.rooms.a': room(['zigbee.0.d1', 'zigbee.0.d2']) };
            const hits = await enumListHits(BATTERY, ['enum.rooms.a'], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal(['zigbee.0.d1.battery', 'zigbee.0.d2.lowbat']);
        });

        it('takes the exact member id or below it: …Akku does not take …Akku2', async () => {
            const objects: Record<string, Obj> = {
                'alias.0.Garten': other('folder', 'Garten'),
                'alias.0.Garten.Akku': state('value.battery', 'number', 'Akku'),
                'alias.0.Garten.Akku2': state('value.battery', 'number', 'Akku2'),
            };
            const enums = { 'enum.rooms.garten': room(['alias.0.Garten.Akku']) };
            const hits = await enumListHits(BATTERY, ['enum.rooms.garten'], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal(['alias.0.Garten.Akku']);
            // the item takes exactly this state, no search by pattern
            const data = JSON.parse(JSON.stringify(enumListItemOf(hits[0], BATTERY, 0, undefined).data));
            expect(data.entity1.value.dp).to.equal('alias.0.Garten.Akku');
        });

        it('path filter: only states whose id matches the pattern, * for any characters', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.d1': device('Gerät'),
                'zigbee.0.d1.battery': state('value.battery', 'number'),
                'alias.0.Bad.Sensor': other('channel', 'Sensor Bad'),
                'alias.0.Bad.Sensor.BATTERY': state('value.battery', 'number'),
            };
            const enums = { 'enum.rooms.bad': room(['zigbee.0.d1', 'alias.0.Bad.Sensor']) };
            const all = await enumListHits(BATTERY, ['enum.rooms.bad'], source(objects, enums));
            expect(all.map(h => h.id)).to.deep.equal(['zigbee.0.d1.battery', 'alias.0.Bad.Sensor.BATTERY']);
            const aliases = await enumListHits(
                { kind: 'battery', pathFilter: 'alias.0.*' },
                ['enum.rooms.bad'],
                source(objects, enums),
            );
            expect(aliases.map(h => h.id)).to.deep.equal(['alias.0.Bad.Sensor.BATTERY']);
            const match = enumListPathMatcher('alias.0.*.BATTERY');
            expect(match('alias.0.Bad.Sensor.BATTERY')).to.equal(true);
            expect(match('alias.0.Bad.Sensor.BATTERY2')).to.equal(false);
            expect(match('xalias.0.a.BATTERY')).to.equal(false);
            expect(enumListPathMatcher('')('anything')).to.equal(true);
            expect(enumListPathMatcher(undefined)('anything')).to.equal(true);
        });

        it('number / boolean: the chosen roles of the type, a member without such state gets no item', async () => {
            const objects: Record<string, Obj> = {
                'hm-rpc.0.A': device('Heizung'),
                'hm-rpc.0.A.1.TEMP': state('value.temperature', 'number'),
                'hm-rpc.0.A.1.HUM': state('value.humidity', 'number'),
                'hm-rpc.0.A.1.WINDOW': state('sensor.window', 'boolean'),
                'hm-rpc.0.B': device('Lampe'),
                'hm-rpc.0.B.1.STATE': state('switch', 'boolean'),
            };
            const enums = { 'enum.rooms.a': room(['hm-rpc.0.A', 'hm-rpc.0.B']) };
            const src = source(objects, enums);
            expect(
                (await enumListHits({ kind: 'number', roles: ['value.temperature'] }, ['enum.rooms.a'], src)).map(
                    h => h.id,
                ),
            ).to.deep.equal(['hm-rpc.0.A.1.TEMP']);
            expect(
                (
                    await enumListHits({ kind: 'boolean', roles: ['sensor.window', 'switch'] }, ['enum.rooms.a'], src)
                ).map(h => h.id),
            ).to.deep.equal(['hm-rpc.0.A.1.WINDOW', 'hm-rpc.0.B.1.STATE']);
            // a role of the other type does not count
            expect(
                await enumListHits({ kind: 'boolean', roles: ['value.temperature'] }, ['enum.rooms.a'], src),
            ).to.deep.equal([]);
        });
    });

    describe('name of the device', () => {
        it('adapter with deviceLevel, member below the device: the object of the first deviceLevel parts', async () => {
            const objects: Record<string, Obj> = {
                'shelly.0.shellyht#1#1': device('H&T Bad'),
                'shelly.0.shellyht#1#1.sensor': other('channel', 'Sensor'),
            };
            // shelly: deviceLevel 3
            expect(
                await enumListDeviceOf(
                    'shelly.0.shellyht#1#1.sensor.battery',
                    'shelly.0.shellyht#1#1.sensor.battery',
                    source(objects),
                ),
            ).to.deep.equal({ id: 'shelly.0.shellyht#1#1', name: 'H&T Bad' });
        });

        it('adapter with deviceLevel, member is the device or lies above it: the member', async () => {
            const objects: Record<string, Obj> = {
                'hmip.0.devices.X': device('Thermostat'),
                'hmip.0.devices': other('folder', 'Geräte'),
            };
            const src = source(objects);
            // hmip: deviceLevel 4
            expect(await enumListDeviceOf('hmip.0.devices.X', 'hmip.0.devices.X.channels.0.lowBat', src)).to.deep.equal(
                {
                    id: 'hmip.0.devices.X',
                    name: 'Thermostat',
                },
            );
            expect(await enumListDeviceOf('hmip.0.devices', 'hmip.0.devices.X.channels.0.lowBat', src)).to.deep.equal({
                id: 'hmip.0.devices',
                name: 'Geräte',
            });
        });

        it('a member that is a device: its name, translated', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.abc': device({ en: 'Window', de: 'Fenster' }),
            };
            expect(await enumListDeviceOf('zigbee.0.abc', 'zigbee.0.abc.battery', source(objects))).to.deep.equal({
                id: 'zigbee.0.abc',
                name: 'Fenster',
            });
            expect(
                (await enumListDeviceOf('zigbee.0.abc', 'zigbee.0.abc.battery', source(objects, {}, 'fr'))).name,
            ).to.equal('Window');
        });

        it('without deviceLevel: upwards the first device, else the nearest channel / folder', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.dev': device('Bewegungsmelder'),
                'zigbee.0.dev.info': other('channel', 'Info'),
                'alias.0.Flur': other('folder', 'Flur'),
                'alias.0.Flur.Sensor': other('channel', 'Flursensor'),
            };
            const src = source(objects);
            // member is the state itself: upwards over the channel to the device
            expect(await enumListDeviceOf('zigbee.0.dev.info.battery', 'zigbee.0.dev.info.battery', src)).to.deep.equal(
                { id: 'zigbee.0.dev', name: 'Bewegungsmelder' },
            );
            // no device: the nearest channel
            expect(
                await enumListDeviceOf('alias.0.Flur.Sensor.BATTERY', 'alias.0.Flur.Sensor.BATTERY', src),
            ).to.deep.equal({ id: 'alias.0.Flur.Sensor', name: 'Flursensor' });
        });

        it('never the instance and never meta: then the member', async () => {
            const objects: Record<string, Obj> = {
                'foo.0': other('instance', 'Instanz'),
                'foo.0.meta': other('meta', 'Meta'),
                'foo.0.meta.battery': state('value.battery', 'number', 'Akku Foo'),
            };
            const src = source(objects);
            expect(await enumListDeviceOf('foo.0.meta.battery', 'foo.0.meta.battery', src)).to.deep.equal({
                id: 'foo.0.meta.battery',
                name: 'Akku Foo',
            });
            // a state right below the instance: the member, not `foo.0`
            objects['foo.0.battery'] = state('value.battery', 'number', 'Akku direkt');
            expect((await enumListDeviceOf('foo.0.battery', 'foo.0.battery', src)).id).to.equal('foo.0.battery');
            expect(src.asked).to.not.include('foo.0');
        });

        it('a device below a member that lies above it: the member', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.group': other('folder', 'Gruppe'),
                'zigbee.0.group.dev': device('Gerät'),
            };
            expect(
                await enumListDeviceOf('zigbee.0.group', 'zigbee.0.group.dev.battery', source(objects)),
            ).to.deep.equal({ id: 'zigbee.0.group', name: 'Gruppe' });
        });

        it('takes the objects one by one from the object cache, only the ones on the way up', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.dev': device('Bewegungsmelder'),
                'zigbee.0.other': device('Anderes'),
            };
            const src = source(objects);
            await enumListDeviceOf('zigbee.0.dev.battery', 'zigbee.0.dev.battery', src);
            expect(src.asked).to.deep.equal(['zigbee.0.dev.battery', 'zigbee.0.dev']);
        });
    });

    describe('items', () => {
        const hit = {
            id: 'zigbee.0.d1.battery',
            type: 'number' as const,
            lowbat: false,
            deviceId: 'zigbee.0.d1',
            name: 'Bad',
        };

        it('battery: icon by BATTERY_ICON_READ without charging, red … green over 10 … 50, value with %', () => {
            const item = enumListItemOf(hit, BATTERY, 2, undefined);
            const data = JSON.parse(JSON.stringify(item.data));
            expect(item.type).to.equal('text');
            expect(item.listGroup).to.equal(2);
            expect(data.icon.true.value.read).to.equal(BATTERY_ICON_READ);
            expect(data.icon.false.value.read).to.equal(BATTERY_ICON_READ);
            expect(data.icon.scale.constVal).to.deep.equal({ val_min: 10, val_max: 50, log10: 'max' });
            expect(data.entity2.unit.constVal).to.equal('%');
            expect(data.text.true.constVal).to.equal('Bad');
            // no charging state
            expect(data.entity3).to.equal(undefined);
        });

        it('the data items carry the id of the state - no search (no mode auto, no dpInit)', () => {
            const item = enumListItemOf(hit, BATTERY, 0, undefined);
            expect(item.dpInit).to.equal('');
            const data = JSON.parse(JSON.stringify(item.data));
            for (const v of [data.entity1.value, data.entity2.value, data.icon.true.value, data.icon.false.value]) {
                expect(v).to.include({ type: 'triggered', dp: 'zigbee.0.d1.battery' });
                expect(v.mode).to.equal(undefined);
            }
        });

        it('lowbat goes through the same logic as level 5 (true) / 100 (false)', () => {
            const item = enumListItemOf({ ...hit, type: 'boolean', lowbat: true }, BATTERY, 0, undefined);
            const data = JSON.parse(JSON.stringify(item.data));
            const read = (script: string, val: unknown): unknown => new Function('val', script)(val);
            expect(data.entity1.value.read).to.equal(ENUM_LIST_LOWBAT_READ);
            expect(read(ENUM_LIST_LOWBAT_READ, true)).to.equal(5);
            expect(read(ENUM_LIST_LOWBAT_READ, false)).to.equal(100);
            expect(read(ENUM_LIST_LOWBAT_READ, null)).to.equal(null);
            expect(data.icon.true.value.read).to.equal(ENUM_LIST_LOWBAT_ICON_READ);
            expect(read(ENUM_LIST_LOWBAT_ICON_READ, true)).to.equal(read(BATTERY_ICON_READ, 5));
            expect(read(ENUM_LIST_LOWBAT_ICON_READ, false)).to.equal('battery');
        });

        it('number: icon fields of the list item and the value; boolean: on / off as text', () => {
            const icon = { true: { value: { type: 'const' as const, constVal: 'thermometer' } } };
            const number = enumListItemOf(hit, { kind: 'number', roles: ['value.temperature'] }, 0, icon);
            expect(JSON.parse(JSON.stringify(number.data?.icon))).to.deep.equal(JSON.parse(JSON.stringify(icon)));
            const numberData = JSON.parse(JSON.stringify(number.data));
            expect(numberData.entity2.value.dp).to.equal(hit.id);
            expect(numberData.text1).to.equal(undefined);
            const bool = JSON.parse(
                JSON.stringify(
                    enumListItemOf({ ...hit, type: 'boolean' }, { kind: 'boolean', roles: ['sensor.window'] }, 0, icon)
                        .data,
                ),
            );
            expect(bool.entity2).to.equal(undefined);
            expect(bool.text1.true.constVal).to.equal('on');
            expect(bool.text1.false.constVal).to.equal('off');
        });

        it('a created item is no list item itself, the list item is one', () => {
            const created = enumListItemOf(hit, BATTERY, 0, undefined);
            expect(enumListOf(created)).to.equal(undefined);
            expect(enumListOf({ type: 'text', data: {}, list: BATTERY, enums: ['enum.rooms.a'] })).to.deep.equal({
                list: BATTERY,
                enums: ['enum.rooms.a'],
            });
        });
    });

    describe('filter and sort', () => {
        it('min / max, open bounds, no value is not filtered', () => {
            expect(enumListShows(30, { kind: 'battery', maxValue: 30 })).to.equal(true);
            expect(enumListShows(31, { kind: 'battery', maxValue: 30 })).to.equal(false);
            expect(enumListShows(5, { kind: 'battery', minValue: 10 })).to.equal(false);
            expect(enumListShows(null, { kind: 'battery', minValue: 10, maxValue: 20 })).to.equal(true);
            expect(enumListShows(-1000, { kind: 'number' })).to.equal(true);
        });

        it('boolean as 0 / 1 and lowbat as 5 / 100 against min / max', () => {
            const onlyTrue: EnumListConfig = { kind: 'boolean', roles: ['x'], minValue: 1 };
            expect(enumListShows(1, onlyTrue)).to.equal(true);
            expect(enumListShows(0, onlyTrue)).to.equal(false);
            const low: EnumListConfig = { kind: 'battery', maxValue: 20 };
            const read = (val: boolean): number => Number(new Function('val', ENUM_LIST_LOWBAT_READ)(val));
            expect(enumListShows(read(true), low)).to.equal(true);
            expect(enumListShows(read(false), low)).to.equal(false);
        });

        it('ranks: stable, without value at the end, battery always ascending', () => {
            expect(enumListRanks([30, null, 10, 30], 'asc')).to.deep.equal([1, 3, 0, 2]);
            expect(enumListRanks([30, null, 10, 30], 'desc')).to.deep.equal([0, 3, 2, 1]);
            expect(enumListRanks([30, null, 10], undefined)).to.deep.equal([0, 1, 2]);
            expect(enumListSortOf({ kind: 'battery', sort: 'desc' })).to.equal('asc');
            expect(enumListSortOf({ kind: 'number', sort: 'desc' })).to.equal('desc');
            expect(enumListSortOf({ kind: 'number' })).to.equal(undefined);
        });

        it('maxItems: the first N after filter and sort', () => {
            const entries = [
                { item: 'a', value: 80, rank: 3 },
                { item: 'b', value: 10, rank: 0 },
                { item: 'c', value: 20, rank: 1 },
                { item: 'd', value: 50, rank: 2 },
            ];
            expect(arrangeEnumListGroup(entries, { kind: 'battery', maxItems: 2 })).to.deep.equal(['b', 'c']);
            expect(arrangeEnumListGroup(entries, { kind: 'battery', minValue: 15, maxItems: 2 })).to.deep.equal([
                'c',
                'd',
            ]);
            expect(arrangeEnumListGroup(entries, { kind: 'battery' })).to.deep.equal(['b', 'c', 'd', 'a']);
        });

        it('sorts only within its list, other items stay, unused places of a list drop out', () => {
            // x, [list 0: a b c], y, [list 1: d e], z
            const items = ['x', 'a', 'b', 'c', 'y', 'd', 'e', 'z'];
            const group: Record<string, number> = { a: 0, b: 0, c: 0, d: 1, e: 1 };
            const arranged = new Map<number, string[]>([
                [0, ['c', 'a']],
                [1, ['e', 'd']],
            ]);
            expect(placeEnumListGroups(items, i => group[i], arranged)).to.deep.equal([
                'x',
                'c',
                'a',
                'y',
                'e',
                'd',
                'z',
            ]);
        });
    });

    describe('review cases', () => {
        it('a folder above several devices: the charge level of one device does not hide the lowbat of another', async () => {
            const objects: Record<string, Obj> = {
                'alias.0.Flur': other('folder', 'Flur'),
                'alias.0.Flur.Thermo': other('channel', 'Thermometer'),
                'alias.0.Flur.Thermo.BATTERY': state('value.battery', 'number'),
                'alias.0.Flur.Tuer': other('channel', 'Tür'),
                'alias.0.Flur.Tuer.LOWBAT': state('indicator.lowbat', 'boolean'),
                // the same device with both: only the charge level
                'alias.0.Flur.Rauch': other('channel', 'Rauch'),
                'alias.0.Flur.Rauch.BATTERY': state('value.battery', 'number'),
                'alias.0.Flur.Rauch.LOWBAT': state('indicator.lowbat', 'boolean'),
            };
            const enums = { 'enum.rooms.flur': room(['alias.0.Flur']) };
            const hits = await enumListHits(BATTERY, ['enum.rooms.flur'], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal([
                'alias.0.Flur.Rauch.BATTERY',
                'alias.0.Flur.Thermo.BATTERY',
                'alias.0.Flur.Tuer.LOWBAT',
            ]);
            // the name still follows the name rule (nearest channel, the member is no device here)
            expect(hits.map(h => h.name)).to.deep.equal(['Rauch', 'Thermometer', 'Tür']);
        });

        it('masks: the key is the device of the state on deviceLevel, also below a member above the devices', async () => {
            const objects: Record<string, Obj> = {
                'hmip.0.devices': other('folder', 'Geräte'),
                'hmip.0.devices.A.channels.0.batteryLevel': state('value.battery', 'number'),
                'hmip.0.devices.B.channels.0.lowBat': state('indicator.lowbat', 'boolean'),
                'hmip.0.devices.A.channels.0.lowBat': state('indicator.lowbat', 'boolean'),
            };
            const enums = { 'enum.rooms.a': room(['hmip.0.devices']) };
            const hits = await enumListHits(BATTERY, ['enum.rooms.a'], source(objects, enums));
            expect(hits.map(h => [h.id, h.deviceId])).to.deep.equal([
                ['hmip.0.devices.A.channels.0.batteryLevel', 'hmip.0.devices.A'],
                ['hmip.0.devices.B.channels.0.lowBat', 'hmip.0.devices.B'],
            ]);
        });

        it('path filter: dots are literal, special characters of ids are matched as they are', () => {
            const aliases = enumListPathMatcher('alias.0.*');
            expect(aliases('alias.0.foo')).to.equal(true);
            expect(aliases('aliasX0.foo')).to.equal(false);
            expect(aliases('alias.01.foo')).to.equal(false);
            const special = enumListPathMatcher('shelly.0.SHSW-1#A1(2)+$*');
            expect(special('shelly.0.SHSW-1#A1(2)+$.Relay0.Switch')).to.equal(true);
            expect(special('shelly.0.SHSW-1#A12+$.Relay0.Switch')).to.equal(false);
            expect(enumListPathMatcher('*.battery')('zigbee.0.x.battery')).to.equal(true);
            expect(enumListPathMatcher('*.battery')('zigbee.0.x.battery_low')).to.equal(false);
        });

        it('a member that is a state is taken from the states, not asked for again', async () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.dev': device('Sensor'),
                'zigbee.0.dev.battery': state('value.battery', 'number', 'Akku'),
            };
            const src = source(objects, { 'enum.rooms.a': room(['zigbee.0.dev.battery']) });
            const hits = await enumListHits(BATTERY, ['enum.rooms.a'], src);
            expect(hits.map(h => h.name)).to.deep.equal(['Sensor']);
            expect(src.asked).to.not.include('zigbee.0.dev.battery');
        });
    });

    describe('names from the masks of the device details', () => {
        it('homepilot20: the name state of the device, not the long common.name', async () => {
            const dev = 'homepilot20.0.Actuator.1010002-1';
            const objects: Record<string, Obj> = {
                [dev]: other('channel', 'DuoFern-Rohrmotor: Küche (Device ID 2)'),
                [`${dev}.Position`]: state('level.blind', 'number'),
                [`${dev}.BATTERY`]: state('value.battery', 'number'),
            };
            const enums = { 'enum.rooms.kueche': room([dev]) };
            const withName = await enumListHits(
                BATTERY,
                ['enum.rooms.kueche'],
                source(objects, enums, 'de', { [`${dev}.name`]: 'Küche' }),
            );
            expect(withName.map(h => h.name)).to.deep.equal(['Küche']);
            // without a text in the name state: common.name
            const without = await enumListHits(BATTERY, ['enum.rooms.kueche'], source(objects, enums, 'de', {}));
            expect(without.map(h => h.name)).to.deep.equal(['DuoFern-Rohrmotor: Küche (Device ID 2)']);
        });

        it('alexa2: the mask of the subtree fixes the device level (Smart-Home-Devices.<id>)', async () => {
            const dev = 'alexa2.0.Smart-Home-Devices.abc';
            const objects: Record<string, Obj> = {
                [dev]: device('Thermostat Bad'),
                [`${dev}.temperature`]: state('value.temperature', 'number'),
            };
            const enums = { 'enum.rooms.bad': room([`${dev}.temperature`]) };
            const hits = await enumListHits(
                { kind: 'number', roles: ['value.temperature'] },
                ['enum.rooms.bad'],
                source(objects, enums),
            );
            expect(hits.map(h => [h.name, h.deviceId])).to.deep.equal([['Thermostat Bad', dev]]);
        });
    });

    describe('rooms: all, none, chosen', () => {
        const objects: Record<string, Obj> = {
            'zigbee.0.a': device('Fenster Bad'),
            'zigbee.0.a.battery': state('value.battery', 'number'),
            'zigbee.0.b': device('Tür Flur'),
            'zigbee.0.b.battery': state('value.battery', 'number'),
            'zigbee.0.c': device('Keller'),
            'zigbee.0.c.battery': state('value.battery', 'number'),
            'zigbee.0.c.lowbat': state('indicator.lowbat', 'boolean'),
            'alias.0.Garten.Sensor': other('channel', 'Gartensensor'),
            'alias.0.Garten.Sensor.BATTERY': state('value.battery', 'number'),
        };
        const enums = {
            'enum.rooms.bad': room(['zigbee.0.a']),
            'enum.rooms.flur': room(['zigbee.0.b']),
            // a function is no room
            'enum.functions.batterie': room(['zigbee.0.c']),
        };

        it('allRooms: the members of every room enum, not of the functions; chosen rooms do not count then', async () => {
            const hits = await enumListHits(
                { kind: 'battery', allRooms: true },
                ['enum.rooms.bad'],
                source(objects, enums),
            );
            expect(hits.map(h => h.name)).to.deep.equal(['Fenster Bad', 'Tür Flur']);
        });

        it('no room: every state with a matching role, named from the state, lowbat rule per device', async () => {
            const hits = await enumListHits(BATTERY, [], source(objects, enums));
            expect(hits.map(h => [h.id, h.name])).to.deep.equal([
                ['alias.0.Garten.Sensor.BATTERY', 'Gartensensor'],
                ['zigbee.0.a.battery', 'Fenster Bad'],
                ['zigbee.0.b.battery', 'Tür Flur'],
                ['zigbee.0.c.battery', 'Keller'],
            ]);
        });

        it('no room with a path filter: only the matching ids', async () => {
            const hits = await enumListHits({ kind: 'battery', pathFilter: 'alias.0.*' }, [], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal(['alias.0.Garten.Sensor.BATTERY']);
        });

        it('chosen rooms as before', async () => {
            const hits = await enumListHits(BATTERY, ['enum.rooms.flur'], source(objects, enums));
            expect(hits.map(h => h.name)).to.deep.equal(['Tür Flur']);
        });
    });
});
