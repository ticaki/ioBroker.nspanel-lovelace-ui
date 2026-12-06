import { expect } from 'chai';
import { ALL_ROOMS_OPTION, roomFieldValue, roomsFromField } from './enumListRooms';
import { freshKindFields } from './itemOptionStash';
import { isEnumListComplete } from '../../src/lib/types/enumList';

describe('enumListRooms - the room field of the list item', () => {
    it('a new list item takes all rooms ("-all-")', () => {
        const list = freshKindFields('enumList', '').enumList;
        expect(list).to.deep.equal({ enums: [], kind: 'battery', allRooms: true });
        expect(list && roomFieldValue(list)).to.deep.equal([ALL_ROOMS_OPTION]);
    });

    it('"-all-" and single rooms exclude each other, an empty field is no room restriction', () => {
        // a room picked while "-all-" is set: only the room
        expect(roomsFromField([ALL_ROOMS_OPTION], [ALL_ROOMS_OPTION, 'enum.rooms.bad'])).to.deep.equal({
            enums: ['enum.rooms.bad'],
            allRooms: undefined,
        });
        // "-all-" picked while rooms are set: only "-all-"
        expect(roomsFromField(['enum.rooms.bad'], ['enum.rooms.bad', ALL_ROOMS_OPTION])).to.deep.equal({
            enums: [],
            allRooms: true,
        });
        // "-all-" removed: empty = no room
        expect(roomsFromField([ALL_ROOMS_OPTION], [])).to.deep.equal({ enums: [], allRooms: undefined });
        expect(roomFieldValue({ enums: [], allRooms: undefined })).to.deep.equal([]);
        // old configurations with rooms stay as they are
        expect(roomFieldValue({ enums: ['enum.rooms.bad', 'enum.rooms.flur'] })).to.deep.equal([
            'enum.rooms.bad',
            'enum.rooms.flur',
        ]);
    });

    it('rooms are no must for saving, roles still are for number / boolean', () => {
        expect(isEnumListComplete({ kind: 'battery', enums: [] })).to.equal(true);
        expect(isEnumListComplete({ kind: 'number', enums: [], allRooms: true })).to.equal(false);
        expect(isEnumListComplete({ kind: 'number', enums: [], roles: ['value.temperature'] })).to.equal(true);
    });
});
