/**
 * List item of room enums (src/lib/types/enumList.ts): the items of a list are created once when the page is
 * initialized (Page.init) - one read only text item per found state of the members of the chosen room enums. The
 * page sorts them when it is shown and filters them by min / max (PageMenu.getOptions).
 *
 * The functions here are pure (objects and enums are passed in), the page hands in the object cache of the adapter.
 */
import { BATTERY_ICON_READ } from '../templates/text';
import { Color } from '../const/Color';
import { deviceDetailMaskOf, deviceDetailsDeviceName } from '../types/deviceDetails';
import {
    ENUM_LIST_BATTERY_LEVEL_ROLE,
    ENUM_LIST_LOWBAT_FALSE_VALUE,
    ENUM_LIST_LOWBAT_ROLES,
    ENUM_LIST_LOWBAT_TRUE_VALUE,
    enumListPathMatcher,
    enumListRoomChoiceOf,
    isEnumListConfig,
    type EnumListConfig,
    type EnumListSort,
} from '../types/enumList';
import type { NSPanel } from '../types/NSPanel';

/** a state of the list: one item */
export interface EnumListHit {
    /** id of the state */
    id: string;
    /** common.type of the state */
    type: 'number' | 'boolean';
    /** battery list: the state is a low battery indicator (true = low), compared as 5 / 100 */
    lowbat: boolean;
    /**
     * id of the device the state itself belongs to ({@link enumListStateDeviceOf}) - the key of the rule "charge level
     * beats low battery indicator of the same device"; can differ from the object the name comes from
     */
    deviceId: string;
    /** name of the item: the name of the device by the name rule ({@link enumListDeviceOf}) */
    name: string;
}

/** what the list is built from: the caches of the adapter */
export interface EnumListSource {
    /** the states by id (the temporary database of the states controller: the search by role below the members) */
    objects: Record<string, ioBroker.Object | undefined>;
    /** the enums by id (at least the rooms) */
    enums: Record<string, ioBroker.Object | undefined>;
    /** language of the system: the names of the objects */
    language: ioBroker.Languages;
    /**
     * one object by id (StatesControler.getObjectAsync, cached per id): the members and the objects above a state
     * (device, channel, folder) for the names - only the few that are needed
     */
    getObject: (id: string) => Promise<ioBroker.Object | null | undefined>;
    /** the value of a state (StatesControler.getStateVal): the name state of a mask (homepilot20 `name`) */
    getStateValue: (id: string) => Promise<unknown>;
}

/** an item of a list as the page gets it: the runtime item plus the number of its list on the page */
export type EnumListGroupMark = { listGroup: number; list: EnumListConfig };

/**
 * @param item a runtime page item
 * @returns the list configuration and the room enums of a list item, undefined for any other item (also an item that
 * was created from a list - it has no enums)
 */
export function enumListOf(
    item: NSPanel.PageItemDataItemsOptions | undefined,
): { list: EnumListConfig; enums: string[] } | undefined {
    if (!item || !('list' in item) || !isEnumListConfig(item.list) || 'listGroup' in item) {
        return undefined;
    }
    const enums = typeof item.enums === 'string' ? [item.enums] : Array.isArray(item.enums) ? item.enums : [];
    return { list: item.list, enums };
}

/**
 * The members of the chosen room enums, each once (a member of two rooms counts in the first one).
 *
 * @param enumIds ids of the room enums, exact
 * @param enums the enums by id
 * @returns the member ids in the order of the enums and their members
 */
export function enumListMembers(enumIds: readonly string[], enums: EnumListSource['enums']): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const enumId of enumIds) {
        const obj = enums[enumId];
        const members = obj && obj.type === 'enum' && Array.isArray(obj.common.members) ? obj.common.members : [];
        for (const member of members) {
            if (typeof member === 'string' && member && !seen.has(member)) {
                seen.add(member);
                out.push(member);
            }
        }
    }
    return out;
}

/**
 * The device of a state of a list and its name (deviceDetailsDeviceName: the name state of its mask - homepilot20
 * `name` -, else the translated common.name, else the last part of the id):
 * - an adapter with a mask that knows the level of its devices (`deviceLevel`, src/lib/types/deviceDetailMasks.ts)
 *   and a member below that level: the object of the first `deviceLevel` parts of the member id,
 * - the member is the device or lies above it: the member,
 * - an adapter without `deviceLevel`: upwards from the state the first object of type `device`, else the nearest
 *   `channel` / `folder` - never the instance (`adapter.N`) and never a `meta` object. A device found below the
 *   member (the member lies above the device) gives the member. Nothing found: the member.
 *
 * @param memberId id of the enum member the state was found with (the member itself or below it)
 * @param stateId id of the state
 * @param source the objects
 * @returns id and name of the device
 */
export async function enumListDeviceOf(
    memberId: string,
    stateId: string,
    source: EnumListSource,
): Promise<{ id: string; name: string }> {
    // the name of a device like everywhere else (name state of its mask, homepilot20 `name`, else common.name)
    const nameOf = (id: string, obj: ioBroker.Object | null | undefined): Promise<string> =>
        deviceDetailsDeviceName(id, obj, source.getStateValue, source.language);
    // a member that is a state itself is in the states already
    const memberObj = source.objects[memberId] ?? (await source.getObject(memberId));
    const member = { id: memberId, name: await nameOf(memberId, memberObj) };
    const named = async (id: string): Promise<{ id: string; name: string }> => ({
        id,
        name: await nameOf(id, await source.getObject(id)),
    });
    const deviceLevel = deviceDetailMaskOf(memberId).deviceLevel;
    if (deviceLevel !== undefined) {
        const parts = memberId.split('.');
        return parts.length > deviceLevel ? named(parts.slice(0, deviceLevel).join('.')) : member;
    }
    if (memberObj?.type === 'device') {
        return member;
    }
    const parts = stateId.split('.');
    let nearest: { id: string; name: string } | undefined;
    // at least 3 parts: `adapter.N` is the instance
    for (let n = parts.length - 1; n >= 3; n--) {
        const id = parts.slice(0, n).join('.');
        const obj = id === memberId ? memberObj : await source.getObject(id);
        const type = obj?.type;
        if (type === 'device') {
            return id.startsWith(`${memberId}.`) ? member : { id, name: await nameOf(id, obj) };
        }
        if (nearest === undefined && (type === 'channel' || type === 'folder')) {
            nearest = { id, name: await nameOf(id, obj) };
        }
    }
    return nearest ?? member;
}

/**
 * The device a state itself belongs to, independent of the member it was found with (a member can be a folder above
 * many devices): an adapter with `deviceLevel` - the first `deviceLevel` parts of the state id; else upwards from the
 * state the first object of type `device`, else the nearest `channel` / `folder`, else the parent path of the state.
 *
 * @param stateId id of the state
 * @param source the objects
 * @returns id of the device
 */
export async function enumListStateDeviceOf(stateId: string, source: EnumListSource): Promise<string> {
    const parts = stateId.split('.');
    const parent = parts.slice(0, -1).join('.');
    const deviceLevel = deviceDetailMaskOf(stateId).deviceLevel;
    if (deviceLevel !== undefined) {
        return parts.length > deviceLevel ? parts.slice(0, deviceLevel).join('.') : parent;
    }
    let nearest: string | undefined;
    for (let n = parts.length - 1; n >= 3; n--) {
        const id = parts.slice(0, n).join('.');
        const type = (await source.getObject(id))?.type;
        if (type === 'device') {
            return id;
        }
        if (nearest === undefined && (type === 'channel' || type === 'folder')) {
            nearest = id;
        }
    }
    return nearest ?? parent;
}

/**
 * @param obj an object
 * @param config the list
 * @returns how the state counts for the list: its type and whether it is a low battery indicator, undefined = no state
 * of the list
 */
function listStateKind(
    obj: ioBroker.Object | undefined,
    config: EnumListConfig,
): { type: 'number' | 'boolean'; lowbat: boolean } | undefined {
    if (!obj || obj.type !== 'state' || !obj.common) {
        return undefined;
    }
    const role = obj.common.role ?? '';
    const type = obj.common.type;
    switch (config.kind) {
        case 'battery':
            if (role === ENUM_LIST_BATTERY_LEVEL_ROLE && type === 'number') {
                return { type: 'number', lowbat: false };
            }
            if (ENUM_LIST_LOWBAT_ROLES.includes(role) && type === 'boolean') {
                return { type: 'boolean', lowbat: true };
            }
            return undefined;
        case 'number':
        case 'boolean':
            return type === config.kind && (config.roles ?? []).includes(role)
                ? { type: config.kind, lowbat: false }
                : undefined;
    }
}

/**
 * The states of a list: per member of the room enums (`allRooms`: every room enum, else the chosen ones; none chosen =
 * no room restriction - then every state counts and the name rule starts at the state) the member itself or the
 * states below it (the exact id or `<member>.…` - `…Akku` does not take `…Akku2`) with the roles of the list. A state is taken once (the first member
 * it was found with counts). Battery list: a device with a charge level (`value.battery`) and a low battery
 * indicator only gets the charge level - the device of the state itself counts ({@link enumListStateDeviceOf}), not
 * the member. A member without such a state gets no item. Every state is an item of its
 * own - a device with two matching states gets two items with the same name. With a path filter only states whose id
 * matches it count ({@link enumListPathMatcher}).
 *
 * @param config the list
 * @param enumIds the room enums
 * @param source the objects
 * @returns the states in the order of the members (and their ids below a member)
 */
export async function enumListHits(
    config: EnumListConfig,
    enumIds: readonly string[],
    source: EnumListSource,
): Promise<EnumListHit[]> {
    const choice = enumListRoomChoiceOf(config, enumIds);
    // undefined = no room: every state counts, it is its own member (the name rule starts at the state)
    let members: string[] | undefined;
    if ('enums' in choice) {
        members = enumListMembers(choice.enums, source.enums);
    } else if (choice.rooms === 'all') {
        const rooms = Object.keys(source.enums)
            .filter(id => id.startsWith('enum.rooms.'))
            .sort();
        members = enumListMembers(rooms, source.enums);
    }
    if (members !== undefined && members.length === 0) {
        return [];
    }
    const pathMatches = enumListPathMatcher(config.pathFilter);
    const found: { id: string; type: 'number' | 'boolean'; lowbat: boolean }[] = [];
    // role and type first (cheap), then the path filter; only the hits are sorted
    for (const id in source.objects) {
        const kind = listStateKind(source.objects[id], config);
        if (kind && pathMatches(id)) {
            found.push({ id, ...kind });
        }
    }
    found.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const hits: EnumListHit[] = [];
    if (members === undefined) {
        for (const state of found) {
            const named = await enumListDeviceOf(state.id, state.id, source);
            const deviceId = await enumListStateDeviceOf(state.id, source);
            hits.push({ ...state, deviceId, name: named.name });
        }
        return battery(config, hits);
    }
    const memberIndex = new Map<string, number>();
    members.forEach((m, i) => memberIndex.set(m, i));
    // states of the list, by the first member they lie in - a member is found by the prefixes of the id
    const byMember: { id: string; type: 'number' | 'boolean'; lowbat: boolean }[][] = members.map(() => []);
    for (const { id, ...kind } of found) {
        let first: number | undefined;
        const parts = id.split('.');
        for (let n = parts.length; n > 0; n--) {
            const index = memberIndex.get(n === parts.length ? id : parts.slice(0, n).join('.'));
            if (index !== undefined && (first === undefined || index < first)) {
                first = index;
            }
        }
        if (first !== undefined) {
            byMember[first].push({ id, ...kind });
        }
    }
    for (let index = 0; index < members.length; index++) {
        for (const state of byMember[index]) {
            const named = await enumListDeviceOf(members[index], state.id, source);
            const deviceId = await enumListStateDeviceOf(state.id, source);
            hits.push({ ...state, deviceId, name: named.name });
        }
    }
    return battery(config, hits);
}

/**
 * Battery list: a device with a charge level and a low battery indicator only keeps the charge level.
 *
 * @param config the list
 * @param hits the states
 * @returns the states of the list
 */
function battery(config: EnumListConfig, hits: EnumListHit[]): EnumListHit[] {
    if (config.kind !== 'battery') {
        return hits;
    }
    const withLevel = new Set(hits.filter(h => !h.lowbat).map(h => h.deviceId));
    return hits.filter(h => !h.lowbat || !withLevel.has(h.deviceId));
}

/** read script of the compare value of a low battery indicator: true = 5, false = 100, no value stays none */
export const ENUM_LIST_LOWBAT_READ = `return val == null ? null : val ? ${ENUM_LIST_LOWBAT_TRUE_VALUE} : ${ENUM_LIST_LOWBAT_FALSE_VALUE};`;

/** the battery icon of a low battery indicator: like a charge level of 5 / 100 */
export const ENUM_LIST_LOWBAT_ICON_READ = `val = val == null ? val : val ? ${ENUM_LIST_LOWBAT_TRUE_VALUE} : ${ENUM_LIST_LOWBAT_FALSE_VALUE};
${BATTERY_ICON_READ}`;

/** the icon fields of a list item for number / boolean lists (true / false, scale) */
export type EnumListIcon = NonNullable<NSPanel.PageItemTextDataItemsOptions['data']['icon']>;

/**
 * The item of a state of a list: a read only text item (a tap does nothing) with the name of the device.
 * - battery: icon by the charge level (`BATTERY_ICON_READ`, no charging icon), colors red … green over 10 … 50 like the
 *   template `text.battery`, the value with `%`; a low battery indicator is the level 5 (true) / 100 (false),
 * - number: the value with one decimal place and the unit of the state, icon and colors of the list item,
 * - boolean: icon and colors of the list item for true / false, on cardEntities the state as text on the right
 *   (`on` / `off`, translated - like the read only on/off rows of the detail page).
 *
 * The state id is known from the object cache: the data items take it directly, the page does not search for it
 * again (Page.init skips `getDataItemsFromAuto` for the items of a list).
 *
 * @param hit the state
 * @param config the list
 * @param group number of the list on its page
 * @param icon icon fields of the list item (number / boolean)
 * @param filter heat circuit of the list item (cardThermo2), handed on
 * @returns the runtime item
 */
export function enumListItemOf(
    hit: EnumListHit,
    config: EnumListConfig,
    group: number,
    icon: EnumListIcon | undefined,
    filter?: NSPanel.PageItemDataItemsOptions['filter'],
): NSPanel.PageItemDataItemsOptions & EnumListGroupMark {
    const value = (read?: string): NSPanel.DataItemsOptions =>
        read ? { type: 'triggered', dp: hit.id, read } : { type: 'triggered', dp: hit.id };
    const name: NSPanel.DataItemsOptions = { type: 'const', constVal: hit.name };
    const base = {
        type: 'text' as const,
        dpInit: '',
        listGroup: group,
        list: config,
        ...(filter !== undefined ? { filter } : {}),
    };
    if (config.kind === 'battery') {
        const iconRead = hit.lowbat ? ENUM_LIST_LOWBAT_ICON_READ : BATTERY_ICON_READ;
        const level = hit.lowbat ? value(ENUM_LIST_LOWBAT_READ) : value();
        return {
            ...base,
            role: 'battery',
            data: {
                icon: {
                    true: { value: value(iconRead), color: { type: 'const', constVal: Color.Green } },
                    false: { value: value(iconRead), color: { type: 'const', constVal: Color.Red } },
                    scale: { type: 'const', constVal: { val_min: 10, val_max: 50, log10: 'max' } },
                },
                entity1: { value: level },
                entity2: { value: level, unit: { type: 'const', constVal: '%' } },
                text: { true: name, false: name },
            },
        };
    }
    return {
        ...base,
        role: '',
        data: {
            icon: icon ? structuredClone(icon) : undefined,
            entity1: { value: value() },
            ...(config.kind === 'number'
                ? { entity2: { value: value(), decimal: { type: 'const', constVal: 1 } } }
                : {
                      text1: {
                          true: { type: 'const', constVal: 'on' },
                          false: { type: 'const', constVal: 'off' },
                      },
                  }),
            text: { true: name, false: name },
        },
    };
}

/**
 * @param config the list
 * @returns the order of the list: a battery list always ascending, number / boolean as configured (undefined = none)
 */
export function enumListSortOf(config: EnumListConfig): EnumListSort | undefined {
    return config.kind === 'battery' ? 'asc' : config.sort;
}

/**
 * The places of the items of a list after sorting: stable, items without value at the end.
 *
 * @param values the compare values of the items in their order (null = no value)
 * @param sort the order, undefined = keep the order
 * @returns the rank of every item (0 = first)
 */
export function enumListRanks(values: readonly (number | null)[], sort: EnumListSort | undefined): number[] {
    const order = values.map((value, index) => ({ value, index }));
    if (sort) {
        order.sort((a, b) => {
            if (a.value === null || b.value === null) {
                return a.value === null ? (b.value === null ? a.index - b.index : 1) : -1;
            }
            const diff = sort === 'asc' ? a.value - b.value : b.value - a.value;
            return diff !== 0 ? diff : a.index - b.index;
        });
    }
    const ranks: number[] = new Array<number>(values.length);
    order.forEach((entry, rank) => (ranks[entry.index] = rank));
    return ranks;
}

/**
 * @param value compare value of an item, null = no value
 * @param config the list
 * @returns true when the item is shown: minValue ≤ value ≤ maxValue (a missing bound is open), an item without value
 * is always shown
 */
export function enumListShows(value: number | null, config: EnumListConfig): boolean {
    if (value === null) {
        return true;
    }
    return (
        (config.minValue === undefined || value >= config.minValue) &&
        (config.maxValue === undefined || value <= config.maxValue)
    );
}

/**
 * The items of a list that are shown: filtered by min / max, in the order of their ranks, at most `maxItems`.
 *
 * @param entries the items of the list with their compare value and rank
 * @param config the list
 * @returns the shown items in order
 */
export function arrangeEnumListGroup<T>(
    entries: readonly { item: T; value: number | null; rank: number }[],
    config: EnumListConfig,
): T[] {
    const shown = entries.filter(e => enumListShows(e.value, config)).sort((a, b) => a.rank - b.rank);
    const max = config.maxItems !== undefined && config.maxItems >= 1 ? Math.floor(config.maxItems) : shown.length;
    return shown.slice(0, max).map(e => e.item);
}

/**
 * Replaces the items of every list by its shown items, on the places of the list: the other items keep their
 * places, the places a list does not use are dropped (the following items move up).
 *
 * @param items the items of the page (after enabled / filterType)
 * @param groupOf the list of an item, undefined = no list item
 * @param arranged the shown items of every list in order
 * @returns the items
 */
export function placeEnumListGroups<T>(
    items: readonly T[],
    groupOf: (item: T) => number | undefined,
    arranged: ReadonlyMap<number, readonly T[]>,
): T[] {
    const next = new Map<number, number>();
    const out: T[] = [];
    for (const item of items) {
        const group = groupOf(item);
        if (group === undefined) {
            out.push(item);
            continue;
        }
        const list = arranged.get(group) ?? [];
        const index = next.get(group) ?? 0;
        if (index < list.length) {
            out.push(list[index]);
            next.set(group, index + 1);
        }
    }
    return out;
}
