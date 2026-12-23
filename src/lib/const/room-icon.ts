/**
 * Icons for rooms and for devices located by the ESPresense adapter (templates `text.espresense.*`) - pure functions.
 */

/** `roomId` and `room` of a device of the ESPresense adapter that is in no room */
export const ESPRESENSE_NOT_HOME = 'not_home';

/** icon of a room without a match */
export const ROOM_ICON_DEFAULT: AllIcons = 'home-map-marker';

/** icon by the last part of the enum id: the standard rooms (and floors, some use them as a room) of ioBroker.admin */
export const roomIconsById: ReadonlyMap<string, AllIcons> = new Map<string, AllIcons>([
    ['living_room', 'youtube-tv'],
    ['kitchen', 'cookie-outline'],
    ['dining_room', 'silverware-fork-knife'],
    ['bedroom', 'sleep'],
    ['nursery', 'teddy-bear'],
    ['guest_room', 'bed-outline'],
    ['bathroom', 'bathtub-outline'],
    ['wc', 'toilet'],
    ['office', 'desk'],
    ['corridor', 'floor-plan'],
    ['laundry_room', 'washing-machine'],
    ['storeroom', 'package-variant'],
    ['garage', 'garage'],
    ['garden', 'flower'],
    ['terrace', 'umbrella-beach-outline'],
    ['balcony', 'balcony'],
    ['cellar', 'stairs-down'],
    ['basement', 'stairs-down'],
    ['ground_floor', 'home-floor-0'],
    ['upstairs', 'home-floor-1'],
    ['second_floor', 'home-floor-2'],
    ['attic', 'home-roof'],
    ['outdoors', 'tree-outline'],
]);

/**
 * Icon by keywords of the name (normalized, see {@link normalizeName}), the first match counts: names that contain
 * another room come first (Waschküche before Küche, Gästebad before Gästezimmer, Kinderzimmer before bedroom).
 */
export const roomIconsByName: readonly (readonly [RegExp, AllIcons])[] = [
    [/wasch|laundry|utility|hauswirtschaft|(?<![a-z])hwr(?![a-z])/, 'washing-machine'],
    [/(?<![a-z])wc(?![a-z])|toilet|(?<![a-z])klo(?![a-z])/, 'toilet'],
    [/bad(?![a-z])|badezimmer|bath|dusche|shower/, 'bathtub-outline'],
    [/ankleide|dressing|wardrobe|garderobe/, 'tshirt-v-outline'],
    [/kinder|nursery|child|(?<![a-z])kids?(?![a-z])|baby/, 'teddy-bear'],
    [/gaeste|(?<![a-z])gast(?![a-z])|gastzimmer|guest/, 'bed-outline'],
    [/kueche|kitchen/, 'cookie-outline'],
    [/wohn|living|lounge|stube/, 'youtube-tv'],
    [/ess(?:zimmer|bereich|platz|ecke)|speisezimmer|dining/, 'silverware-fork-knife'],
    [/arbeitszimmer|buero|office|study/, 'desk'],
    [/schlaf|bedroom/, 'sleep'],
    [/treppe|stair/, 'stairs'],
    [/flur|diele|gang(?![a-z])|corridor|hall/, 'floor-plan'],
    [/garage|carport/, 'garage'],
    [/garten|garden/, 'flower'],
    [/terrasse|terrace|patio/, 'umbrella-beach-outline'],
    [/balkon|balcony/, 'balcony'],
    [/abstell|lager|vorrat|speisekammer|storage|store ?room|pantry/, 'package-variant'],
    [/keller|cellar|basement/, 'stairs-down'],
    [/dach|attic|loft/, 'home-roof'],
    [/aussen|draussen|outdoor|outside/, 'tree-outline'],
];

/**
 * @param text name or id
 * @returns lower case, umlauts and ß written out
 */
function normalizeName(text: string): string {
    return text
        .normalize('NFC')
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss');
}

/**
 * Icon of a room: standard room of ioBroker (last part of the id), else keywords of the name, else a neutral one.
 *
 * @param roomId id of the room enum (`enum.rooms.….living_room`), empty without one
 * @param roomName name of the room
 * @returns name of an icon of the panel
 */
export function getRoomIcon(roomId: string | null | undefined, roomName: string | null | undefined): AllIcons {
    const byId = roomIconsById.get((roomId ?? '').split('.').pop() ?? '');
    if (byId) {
        return byId;
    }
    const name = normalizeName(roomName ?? '');
    return roomIconsByName.find(([keywords]) => keywords.test(name))?.[1] ?? ROOM_ICON_DEFAULT;
}

/**
 * Room name without a text the user does not want to see (`zimmer`: Wohnzimmer -> Wohn) - plain text, upper and lower
 * case are the same, every occurrence. The full name stays when nothing would be left of it.
 *
 * @param roomName name of the room
 * @param removeText text to remove, empty or missing = the name stays as it is
 * @returns name to show
 */
export function shortenRoomName(roomName: string, removeText: string | number | null | undefined): string {
    const text = String(removeText ?? '');
    if (text === '') {
        return roomName;
    }
    const pattern = new RegExp(text.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'), 'gi');
    return roomName.replace(pattern, '').trim() || roomName;
}

/**
 * {@link shortenRoomName} as the read script of a data item (Dataitem `read`: `val` = the name, `options` = the
 * `readOptions` of the page item) - a read script cannot call imported functions, the test compares both.
 */
export const ROOM_NAME_READ = String.raw`const text = String(options?.removeText ?? '');
if (typeof val !== 'string' || text === '') {
    return val;
}
const pattern = new RegExp(text.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'), 'gi');
return val.replace(pattern, '').trim() || val;`;

/** keywords of a device, the first match counts: the id of a phone may start with `iBeacon`, that of a tablet with `phone` */
const deviceIcons: readonly (readonly [RegExp, AllIcons])[] = [
    // `tab` only at the end of a word: not `table`
    [/ipad|tablet|tab(?![a-z])/, 'tablet'],
    [/watch/, 'watch'],
    [/phone|handy|pixel|galaxy/, 'cellphone'],
    [/key|tag|tile|beacon/, 'key-variant'],
];

/**
 * Icon of a device of the ESPresense adapter by keywords of its id and name.
 *
 * @param deviceId id of the device, e.g. `phone_iphone-tim`
 * @param deviceName name of the device
 * @returns name of an icon of the panel
 */
export function getEspresenseDeviceIcon(deviceId: string, deviceName: string): AllIcons {
    const text = normalizeName(`${deviceId} ${deviceName}`);
    return deviceIcons.find(([keywords]) => keywords.test(text))?.[1] ?? 'bluetooth';
}
