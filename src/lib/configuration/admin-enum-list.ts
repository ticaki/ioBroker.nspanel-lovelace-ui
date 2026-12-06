/**
 * List item of room enums: the answer of the sendTo command `getEnumListOptions` - the rooms and the roles the
 * admin offers (src/lib/types/enumList.ts).
 */
import { getStringFromStringOrTranslated } from '../const/tools';
import type { EnumListOptionsInfo } from '../types/enumList';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

/**
 * The rooms and the roles of all states of type number / boolean.
 *
 * @param objects objects by id (only states count for the roles)
 * @param rooms the room enums by id
 * @param nameOf translated name of a room
 * @returns the answer, rooms and roles sorted
 */
export function enumListOptionsOf(
    objects: Iterable<ioBroker.Object | null | undefined>,
    rooms: Record<string, ioBroker.Object | undefined>,
    nameOf: (name: ioBroker.StringOrTranslated, def: string) => string,
): EnumListOptionsInfo {
    const numberRoles = new Set<string>();
    const booleanRoles = new Set<string>();
    for (const obj of objects) {
        if (!obj || obj.type !== 'state' || !obj.common || typeof obj.common.role !== 'string' || !obj.common.role) {
            continue;
        }
        if (obj.common.type === 'number') {
            numberRoles.add(obj.common.role);
        } else if (obj.common.type === 'boolean') {
            booleanRoles.add(obj.common.role);
        }
    }
    const roomList = Object.entries(rooms)
        .filter(([id, obj]) => id.startsWith('enum.rooms.') && obj && obj.type === 'enum')
        .map(([id, obj]) => ({ id, name: obj?.common?.name ? nameOf(obj.common.name, id) : id }))
        .sort((a, b) => a.name.localeCompare(b.name));
    return {
        rooms: roomList,
        roles: { number: [...numberRoles].sort(), boolean: [...booleanRoles].sort() },
    };
}

/**
 * The rooms and roles: from the object cache of the adapter while it runs (it shares a load of the start and keeps it
 * for a moment, the dialog asks again when it is opened), else from the views of the states and the room enums.
 *
 * @param adapter adapter instance
 * @returns the answer
 */
export async function enumListOptionsInfo(adapter: NspanelLovelaceUi): Promise<EnumListOptionsInfo> {
    const nameOf = (name: ioBroker.StringOrTranslated, def: string): string =>
        getStringFromStringOrTranslated(adapter, name, def.split('.').pop());
    const statesControler = adapter.controller?.statesControler;
    if (statesControler) {
        const { data, enums } = await statesControler.getAllObjectsAndEnums();
        return enumListOptionsOf(Object.values(data), enums, nameOf);
    }
    const view = await adapter.getObjectViewAsync('system', 'state', {});
    const rooms = await adapter.getEnumAsync('rooms');
    return enumListOptionsOf(
        (view?.rows ?? []).map(row => row.value),
        rooms?.result ?? {},
        nameOf,
    );
}
