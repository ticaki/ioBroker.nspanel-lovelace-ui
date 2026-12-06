import { expect } from 'chai';
import { BATTERY_ICON_READ } from '../templates/text';
import type { EnumListConfig } from '../types/enumList';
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
    exactIdRegExp,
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
 * @param objects the objects
 * @param enums the enums
 * @returns the source in German
 */
function source(objects: Record<string, Obj>, enums: Record<string, Obj>): EnumListSource {
    return { objects, enums, language: 'de' };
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

        it('creates one item per state from several rooms, a state in two rooms (also as device and state) once', () => {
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
            const hits = enumListHits(BATTERY, ['enum.rooms.bad', 'enum.rooms.flur'], source(objects, enums));
            expect(hits.map(h => [h.id, h.name, h.lowbat])).to.deep.equal([
                ['zigbee.0.d1.battery', 'Fenster Bad', false],
                ['zigbee.0.d2.battery', 'Thermometer', false],
                ['zigbee.0.d3.battery_low', 'Tür', true],
            ]);
        });

        it('a device with charge level and low battery indicator only gets the charge level', () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.d1': device('Sensor'),
                'zigbee.0.d1.battery': state('value.battery', 'number'),
                'zigbee.0.d1.battery_low': state('indicator.lowbat', 'boolean'),
                'zigbee.0.d2': device('Rauchmelder'),
                'zigbee.0.d2.lowbat': state('indicator.maintenance.lowbat', 'boolean'),
            };
            const enums = { 'enum.rooms.a': room(['zigbee.0.d1', 'zigbee.0.d2']) };
            const hits = enumListHits(BATTERY, ['enum.rooms.a'], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal(['zigbee.0.d1.battery', 'zigbee.0.d2.lowbat']);
        });

        it('takes the exact member id or below it: …Akku does not take …Akku2', () => {
            const objects: Record<string, Obj> = {
                'alias.0.Garten': other('folder', 'Garten'),
                'alias.0.Garten.Akku': state('value.battery', 'number', 'Akku'),
                'alias.0.Garten.Akku2': state('value.battery', 'number', 'Akku2'),
            };
            const enums = { 'enum.rooms.garten': room(['alias.0.Garten.Akku']) };
            const hits = enumListHits(BATTERY, ['enum.rooms.garten'], source(objects, enums));
            expect(hits.map(h => h.id)).to.deep.equal(['alias.0.Garten.Akku']);
            // the item of the state has the exact id as dpInit
            const item = enumListItemOf(hits[0], BATTERY, 0, undefined);
            expect(item.dpInit).to.be.instanceOf(RegExp);
            const re = exactIdRegExp('alias.0.Garten.Akku');
            expect(re.test('alias.0.Garten.Akku')).to.equal(true);
            expect(re.test('alias.0.Garten.Akku2')).to.equal(false);
            expect(re.test('alias.0.GartenXAkku')).to.equal(false);
        });

        it('number / boolean: the chosen roles of the type, a member without such state gets no item', () => {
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
                enumListHits({ kind: 'number', roles: ['value.temperature'] }, ['enum.rooms.a'], src).map(h => h.id),
            ).to.deep.equal(['hm-rpc.0.A.1.TEMP']);
            expect(
                enumListHits({ kind: 'boolean', roles: ['sensor.window', 'switch'] }, ['enum.rooms.a'], src).map(
                    h => h.id,
                ),
            ).to.deep.equal(['hm-rpc.0.A.1.WINDOW', 'hm-rpc.0.B.1.STATE']);
            // a role of the other type does not count
            expect(
                enumListHits({ kind: 'boolean', roles: ['value.temperature'] }, ['enum.rooms.a'], src),
            ).to.deep.equal([]);
        });
    });

    describe('name of the device', () => {
        it('adapter with deviceLevel, member below the device: the object of the first deviceLevel parts', () => {
            const objects: Record<string, Obj> = {
                'shelly.0.shellyht#1#1': device('H&T Bad'),
                'shelly.0.shellyht#1#1.sensor': other('channel', 'Sensor'),
            };
            // shelly: deviceLevel 3
            expect(
                enumListDeviceOf('shelly.0.shellyht#1#1.sensor.battery', 'shelly.0.shellyht#1#1.sensor.battery', {
                    objects,
                    enums: {},
                    language: 'de',
                }),
            ).to.deep.equal({ id: 'shelly.0.shellyht#1#1', name: 'H&T Bad' });
        });

        it('adapter with deviceLevel, member is the device or lies above it: the member', () => {
            const objects: Record<string, Obj> = {
                'hmip.0.devices.X': device('Thermostat'),
                'hmip.0.devices': other('folder', 'Geräte'),
            };
            const src = { objects, enums: {}, language: 'de' as const };
            // hmip: deviceLevel 4
            expect(enumListDeviceOf('hmip.0.devices.X', 'hmip.0.devices.X.channels.0.lowBat', src)).to.deep.equal({
                id: 'hmip.0.devices.X',
                name: 'Thermostat',
            });
            expect(enumListDeviceOf('hmip.0.devices', 'hmip.0.devices.X.channels.0.lowBat', src)).to.deep.equal({
                id: 'hmip.0.devices',
                name: 'Geräte',
            });
        });

        it('a member that is a device: its name, translated', () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.abc': device({ en: 'Window', de: 'Fenster' }),
            };
            expect(
                enumListDeviceOf('zigbee.0.abc', 'zigbee.0.abc.battery', { objects, enums: {}, language: 'de' }),
            ).to.deep.equal({ id: 'zigbee.0.abc', name: 'Fenster' });
            expect(
                enumListDeviceOf('zigbee.0.abc', 'zigbee.0.abc.battery', { objects, enums: {}, language: 'fr' }).name,
            ).to.equal('Window');
        });

        it('without deviceLevel: upwards the first device, else the nearest channel / folder', () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.dev': device('Bewegungsmelder'),
                'zigbee.0.dev.info': other('channel', 'Info'),
                'alias.0.Flur': other('folder', 'Flur'),
                'alias.0.Flur.Sensor': other('channel', 'Flursensor'),
            };
            const src = { objects, enums: {}, language: 'de' as const };
            // member is the state itself: upwards over the channel to the device
            expect(enumListDeviceOf('zigbee.0.dev.info.battery', 'zigbee.0.dev.info.battery', src)).to.deep.equal({
                id: 'zigbee.0.dev',
                name: 'Bewegungsmelder',
            });
            // no device: the nearest channel
            expect(enumListDeviceOf('alias.0.Flur.Sensor.BATTERY', 'alias.0.Flur.Sensor.BATTERY', src)).to.deep.equal({
                id: 'alias.0.Flur.Sensor',
                name: 'Flursensor',
            });
        });

        it('never the instance and never meta: then the member', () => {
            const objects: Record<string, Obj> = {
                'foo.0': other('instance', 'Instanz'),
                'foo.0.meta': other('meta', 'Meta'),
                'foo.0.meta.battery': state('value.battery', 'number', 'Akku Foo'),
            };
            const src = { objects, enums: {}, language: 'de' as const };
            expect(enumListDeviceOf('foo.0.meta.battery', 'foo.0.meta.battery', src)).to.deep.equal({
                id: 'foo.0.meta.battery',
                name: 'Akku Foo',
            });
            // a state right below the instance: the member, not `foo.0`
            objects['foo.0.battery'] = state('value.battery', 'number', 'Akku direkt');
            expect(enumListDeviceOf('foo.0.battery', 'foo.0.battery', src).id).to.equal('foo.0.battery');
        });

        it('a device below a member that lies above it: the member', () => {
            const objects: Record<string, Obj> = {
                'zigbee.0.group': other('folder', 'Gruppe'),
                'zigbee.0.group.dev': device('Gerät'),
            };
            expect(
                enumListDeviceOf('zigbee.0.group', 'zigbee.0.group.dev.battery', {
                    objects,
                    enums: {},
                    language: 'de',
                }),
            ).to.deep.equal({ id: 'zigbee.0.group', name: 'Gruppe' });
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
            // found by the exact id, mode auto with the type of the state
            expect(data.entity1.value).to.deep.include({ type: 'triggered', mode: 'auto', commonType: 'number' });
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

        it('number / boolean: icon fields of the list item, number with the value (unit of the state)', () => {
            const icon = { true: { value: { type: 'const' as const, constVal: 'thermometer' } } };
            const number = enumListItemOf(hit, { kind: 'number', roles: ['value.temperature'] }, 0, icon);
            expect(JSON.parse(JSON.stringify(number.data?.icon))).to.deep.equal(JSON.parse(JSON.stringify(icon)));
            expect(JSON.parse(JSON.stringify(number.data)).entity2.value.commonType).to.equal('number');
            const bool = enumListItemOf(
                { ...hit, type: 'boolean' },
                { kind: 'boolean', roles: ['sensor.window'] },
                0,
                icon,
            );
            expect(JSON.parse(JSON.stringify(bool.data)).entity2).to.equal(undefined);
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
});
