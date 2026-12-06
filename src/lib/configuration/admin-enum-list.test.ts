import { expect } from 'chai';
import { adminPageItemToScriptItem } from './admin-page-item';
import { enumListOptionsOf } from './admin-enum-list';

const EMPTY = { valueStateId: '', unit: '', prefix: '', suffix: '', dateFormat: '' as const };

/**
 * @param role common.role
 * @param type common.type
 * @returns a state object
 */
function state(role: string, type: 'number' | 'boolean'): ioBroker.Object {
    return { _id: 'x', type: 'state', common: { name: 's', role, type, read: true, write: false }, native: {} };
}

describe('lib/configuration admin - kind list', () => {
    it('a list item becomes a script item with empty id, enums and list; battery drops roles and sort', () => {
        const item = adminPageItemToScriptItem({
            channelId: EMPTY,
            itemId: 'item_x',
            trueIcon: 'thermometer',
            enumList: {
                kind: 'battery',
                enums: ['enum.rooms.a'],
                roles: ['x'],
                sort: 'desc',
                maxValue: 20,
                maxItems: 6,
            },
        });
        expect(item && 'id' in item ? item.id : undefined).to.equal('');
        expect(item && 'list' in item ? item.list : undefined).to.deep.equal({
            kind: 'battery',
            maxValue: 20,
            maxItems: 6,
        });
        expect(item && 'enums' in item ? item.enums : undefined).to.deep.equal(['enum.rooms.a']);
        expect(item && 'icon' in item ? item.icon : undefined).to.equal('thermometer');
        expect(item && 'itemId' in item ? item.itemId : undefined).to.equal('item_x');
    });

    it('a number list keeps roles and sort', () => {
        const item = adminPageItemToScriptItem({
            channelId: EMPTY,
            enumList: {
                kind: 'number',
                enums: ['enum.rooms.a'],
                roles: ['value.temperature'],
                sort: 'asc',
                minValue: 0,
            },
        });
        expect(item && 'list' in item ? item.list : undefined).to.deep.equal({
            kind: 'number',
            roles: ['value.temperature'],
            sort: 'asc',
            minValue: 0,
        });
    });

    it('the options of the admin: roles of number / boolean states, sorted, room enums only', () => {
        const room: ioBroker.Object = { _id: 'x', type: 'enum', common: { name: 'r', members: [] }, native: {} };
        const info = enumListOptionsOf(
            [
                state('value.temperature', 'number'),
                state('value.battery', 'number'),
                state('value.temperature', 'number'),
                state('sensor.window', 'boolean'),
                null,
            ],
            { 'enum.rooms.b': room, 'enum.rooms.a': room, 'enum.functions.light': room },
            (_name, def) => def.split('.').pop() ?? def,
        );
        expect(info.roles).to.deep.equal({
            number: ['value.battery', 'value.temperature'],
            boolean: ['sensor.window'],
        });
        expect(info.rooms.map(r => r.id)).to.deep.equal(['enum.rooms.a', 'enum.rooms.b']);
    });
});
