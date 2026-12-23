import { expect } from 'chai';
import { Icons } from './icon_mapping';
import {
    getEspresenseDeviceIcon,
    getRoomIcon,
    ROOM_ICON_DEFAULT,
    ROOM_NAME_READ,
    roomIconsById,
    roomIconsByName,
    shortenRoomName,
} from './room-icon';

describe('lib/const/room-icon', () => {
    it('uses icons of the panel only', () => {
        const icons: string[] = [
            ROOM_ICON_DEFAULT,
            ...roomIconsById.values(),
            ...roomIconsByName.map(([, icon]) => icon),
            ...['ipad', 'watch', 'phone', 'key', ''].map(id => getEspresenseDeviceIcon(id, '')),
        ];
        for (const icon of icons) {
            expect(Icons.isIcon(icon), icon).to.equal(true);
        }
    });

    it('knows every standard room and floor of ioBroker.admin', () => {
        const ids =
            'living_room kitchen dining_room bedroom nursery guest_room bathroom wc office corridor laundry_room ' +
            'storeroom garage garden terrace balcony cellar basement ground_floor upstairs second_floor attic outdoors';
        expect([...roomIconsById.keys()].sort()).to.deep.equal(ids.split(' ').sort());
    });

    it('takes the standard room of the id before the name', () => {
        expect(getRoomIcon('enum.rooms.Haus.second_floor.living_room', 'Küche')).to.equal('youtube-tv');
        expect(getRoomIcon('enum.rooms.kitchen', '')).to.equal('cookie-outline');
        expect(getRoomIcon('enum.rooms.bathroom', '')).to.equal('bathtub-outline');
        expect(getRoomIcon('enum.rooms.corridor', '')).to.equal('floor-plan');
        expect(getRoomIcon('enum.rooms.nursery', '')).to.equal('teddy-bear');
        expect(getRoomIcon('enum.rooms.bedroom', '')).to.equal('sleep');
        // only the last part counts
        expect(getRoomIcon('enum.rooms.kitchen.raum1', 'Werkstatt')).to.equal(ROOM_ICON_DEFAULT);
    });

    const names: [name: string, icon: string][] = [
        ['Küche', 'cookie-outline'],
        ['KÜCHE', 'cookie-outline'],
        ['Ku\u0308che', 'cookie-outline'],
        ['Kueche', 'cookie-outline'],
        ['Badezimmer', 'bathtub-outline'],
        ['Bad', 'bathtub-outline'],
        ['Gästebad', 'bathtub-outline'],
        ['Flur oben', 'floor-plan'],
        ['Eingang', 'floor-plan'],
        ['Kinderzimmer', 'teddy-bear'],
        ["Child's bedroom", 'teddy-bear'],
        ['Schlafzimmer', 'sleep'],
        ['Master bedroom', 'sleep'],
        ['NSPanel_Wohnzimmer', 'youtube-tv'],
        ['Living room', 'youtube-tv'],
        ['Ankleidezimmer', 'tshirt-v-outline'],
        ['Dressing room', 'tshirt-v-outline'],
        ['Wardrobe', 'tshirt-v-outline'],
        ['Waschküche', 'washing-machine'],
        ['HWR', 'washing-machine'],
        ['Gäste-WC', 'toilet'],
        ['Gästezimmer', 'bed-outline'],
        ['Esszimmer', 'silverware-fork-knife'],
        ['Büro', 'desk'],
        ['Treppenhaus', 'stairs'],
        ['Garage', 'garage'],
        ['Garten', 'flower'],
        ['Dachterrasse', 'umbrella-beach-outline'],
        ['Balkon', 'balcony'],
        ['Abstellraum', 'package-variant'],
        ['Store room', 'package-variant'],
        ['Keller', 'stairs-down'],
        ['Dachboden', 'home-roof'],
        ['Außen', 'tree-outline'],
        ['Werkstatt', ROOM_ICON_DEFAULT],
        ['', ROOM_ICON_DEFAULT],
    ];
    for (const [name, icon] of names) {
        it(`name '${name}' -> ${icon}`, () => {
            expect(getRoomIcon('', name)).to.equal(icon);
            expect(getRoomIcon('enum.rooms.raum1', name)).to.equal(icon);
        });
    }

    it('survives missing values', () => {
        expect(getRoomIcon(null, undefined)).to.equal(ROOM_ICON_DEFAULT);
    });

    const shortened: [name: string, removeText: string | number | undefined, result: string][] = [
        ['Wohnzimmer', 'zimmer', 'Wohn'],
        ['Schlafzimmer', 'ZIMMER', 'Schlaf'],
        ['Zimmer Tim', 'zimmer', 'Tim'],
        ['Zimmer 1 / Zimmer 2', 'zimmer ', '1 / 2'],
        ['Küche', 'zimmer', 'Küche'],
        ['Wohnzimmer', '', 'Wohnzimmer'],
        ['Wohnzimmer', undefined, 'Wohnzimmer'],
        ['Zimmer', 'zimmer', 'Zimmer'],
        ['Zimmer zimmer', 'zimmer', 'Zimmer zimmer'],
        ['Büro (EG)', '(eg)', 'Büro'],
        ['Wohnzimmer', '.', 'Wohnzimmer'],
        ['a{b}$c\\d[e]', '{B}$C\\D[', 'ae]'],
        ['Raum 2', 2, 'Raum'],
        ['', 'zimmer', ''],
    ];
    const read = new Function('val', 'Color', 'language', 'lc', 'options', ROOM_NAME_READ);
    for (const [name, removeText, result] of shortened) {
        it(`room name '${name}' without '${removeText}' -> '${result}', the read script gives the same`, () => {
            expect(shortenRoomName(name, removeText)).to.equal(result);
            expect(read(name, undefined, 'de', 0, { removeText })).to.equal(result);
        });
    }

    it('the read script leaves the value alone without options or without a text', () => {
        expect(read('Wohnzimmer', undefined, 'de', 0, undefined)).to.equal('Wohnzimmer');
        expect(read(null, undefined, 'de', 0, { removeText: 'zimmer' })).to.equal(null);
    });

    const devices: [id: string, name: string, icon: string][] = [
        ['phone_iphone-tim', 'Iphone Tim', 'cellphone'],
        ['ipad_tim', 'Ipad Tim', 'tablet'],
        ['phone_1', 'iPad', 'tablet'],
        ['iBeacon_1', 'Galaxy Tab S7', 'tablet'],
        ['iBeacon_1', 'Handy Tim', 'cellphone'],
        ['irk_1', 'Pixel 9', 'cellphone'],
        ['apple_1', 'Apple Watch', 'watch'],
        ['itag_1', '', 'key-variant'],
        ['tile_1', '', 'key-variant'],
        ['x', 'Schlüssel / key', 'key-variant'],
        ['iBeacon_1', '', 'key-variant'],
        ['x', 'Table lamp', 'bluetooth'],
        ['', '', 'bluetooth'],
    ];
    for (const [id, name, icon] of devices) {
        it(`device '${id}' '${name}' -> ${icon}`, () => {
            expect(getEspresenseDeviceIcon(id, name)).to.equal(icon);
        });
    }
});
