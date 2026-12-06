/**
 * List item of room enums (kind "list" of the page item dialog): at the start of the adapter one read only item per
 * found state of the members of the chosen `enum.rooms.*`, sorted and filtered when the page is shown
 * (src/lib/pages/enum-list.ts, Page.init, PageMenu.getOptions).
 *
 * Pure data and guards, shared by the adapter and the admin - do not import adapter code here.
 */

/** what the list shows: the charge level of batteries, or states of chosen roles of type number / boolean */
export type EnumListKind = 'battery' | 'number' | 'boolean';

/** all kinds, in the order of the admin */
export const ENUM_LIST_KINDS: readonly EnumListKind[] = ['battery', 'number', 'boolean'];

/** order of the items of a list */
export type EnumListSort = 'asc' | 'desc';

/** the roles a battery list looks for: the charge level and the low battery indicators */
export const ENUM_LIST_BATTERY_LEVEL_ROLE = 'value.battery';
export const ENUM_LIST_LOWBAT_ROLES: readonly string[] = ['indicator.lowbat', 'indicator.maintenance.lowbat'];

/** a low battery indicator compares as this charge level when it is true / false */
export const ENUM_LIST_LOWBAT_TRUE_VALUE = 5;
export const ENUM_LIST_LOWBAT_FALSE_VALUE = 100;

/** icon of the items of a number / boolean list without an own icon (true and false) */
export const ENUM_LIST_DEFAULT_ICON: Readonly<Record<Exclude<EnumListKind, 'battery'>, string>> = {
    number: 'numeric',
    boolean: 'toggle-switch',
};

/** the configuration `list` of the item (script and runtime) */
export interface EnumListConfig {
    kind: EnumListKind;
    /** number / boolean only: the roles of the states, several allowed */
    roles?: string[];
    /** number / boolean only, undefined = the order of the enums; a battery list is always ascending */
    sort?: EnumListSort;
    /** shown while minValue ≤ value (undefined = no lower bound) */
    minValue?: number;
    /** shown while value ≤ maxValue (undefined = no upper bound) */
    maxValue?: number;
    /** at most this many items (after filter and sort), undefined = all */
    maxItems?: number;
    /**
     * only states whose id matches this pattern, `*` = any characters (e.g. `alias.0.*`), undefined / '' = all -
     * {@link enumListPathMatcher}
     */
    pathFilter?: string;
    /**
     * true = the members of every room enum `enum.rooms.*` (admin entry "-all-", the default of a new list item) -
     * chosen room enums do not count then. Otherwise the chosen room enums (`enums`); none chosen = no room
     * restriction: every state of the installation with a matching role (narrow it with {@link pathFilter}).
     */
    allRooms?: boolean;
}

/** where a list searches: all rooms, no room restriction or the chosen room enums */
export type EnumListRooms = 'all' | 'none';

/** the list item of the admin (AdminPageItemConfig.enumList): the rooms and the list configuration */
export interface EnumListAdminConfig extends EnumListConfig {
    /** ids of the chosen room enums (`enum.rooms.*`), empty = no room restriction (unless {@link EnumListConfig.allRooms}) */
    enums: string[];
}

/**
 * @param value anything
 * @returns true for a kind of list
 */
export function isEnumListKind(value: unknown): value is EnumListKind {
    return value === 'battery' || value === 'number' || value === 'boolean';
}

function isOptionalFiniteNumber(value: unknown): boolean {
    return value === undefined || (typeof value === 'number' && Number.isFinite(value));
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(v => typeof v === 'string');
}

/**
 * @param value anything
 * @returns true when it has the form of an {@link EnumListConfig}
 */
export function isEnumListConfig(value: unknown): value is EnumListConfig {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }
    const v: { [key: string]: unknown } = { ...value };
    return (
        isEnumListKind(v.kind) &&
        (v.roles === undefined || isStringArray(v.roles)) &&
        (v.sort === undefined || v.sort === 'asc' || v.sort === 'desc') &&
        isOptionalFiniteNumber(v.minValue) &&
        isOptionalFiniteNumber(v.maxValue) &&
        isOptionalFiniteNumber(v.maxItems) &&
        (v.pathFilter === undefined || typeof v.pathFilter === 'string') &&
        (v.allRooms === undefined || typeof v.allRooms === 'boolean')
    );
}

/**
 * @param value anything
 * @returns true when it has the form of an {@link EnumListAdminConfig}
 */
export function isEnumListAdminConfig(value: unknown): value is EnumListAdminConfig {
    return isEnumListConfig(value) && 'enums' in value && isStringArray(value.enums);
}

/**
 * A copy with the fields that apply to the kind only: roles and sort only for number / boolean, maxItems only
 * when it is at least 1.
 *
 * @param config the configuration
 * @returns the copy
 */
export function copyEnumListConfig(config: EnumListConfig): EnumListConfig {
    const out: EnumListConfig = { kind: config.kind };
    if (config.kind !== 'battery') {
        if (config.roles && config.roles.length > 0) {
            out.roles = [...config.roles];
        }
        if (config.sort) {
            out.sort = config.sort;
        }
    }
    if (config.minValue !== undefined && Number.isFinite(config.minValue)) {
        out.minValue = config.minValue;
    }
    if (config.maxValue !== undefined && Number.isFinite(config.maxValue)) {
        out.maxValue = config.maxValue;
    }
    if (config.maxItems !== undefined && Number.isFinite(config.maxItems) && config.maxItems >= 1) {
        out.maxItems = Math.floor(config.maxItems);
    }
    const pathFilter = config.pathFilter?.trim();
    if (pathFilter) {
        out.pathFilter = pathFilter;
    }
    if (config.allRooms === true) {
        out.allRooms = true;
    }
    return out;
}

/**
 * The path filter of a list as test of a state id: the whole id has to match the pattern, `*` stands for any
 * characters (also none and dots), everything else is taken literally.
 *
 * @param pattern the pattern, undefined / '' = every id
 * @returns the test
 */
export function enumListPathMatcher(pattern: string | undefined): (id: string) => boolean {
    const p = pattern?.trim();
    if (!p) {
        return (): boolean => true;
    }
    const re = new RegExp(
        `^${p
            .split('*')
            .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*')}$`,
    );
    return (id: string): boolean => re.test(id);
}

/**
 * @param config the list item of the admin
 * @returns true when it can be saved: number / boolean need at least one role (the rooms are no must - without a
 * room the list has no room restriction, {@link EnumListConfig.allRooms})
 */
export function isEnumListComplete(config: EnumListAdminConfig | undefined): boolean {
    return !!config && (config.kind === 'battery' || (config.roles !== undefined && config.roles.length > 0));
}

/** the choice of the rooms in the admin: all rooms, no room or the chosen room enums */
export type EnumListRoomChoice = { rooms: EnumListRooms } | { enums: string[] };

/**
 * @param config the list
 * @param enums the chosen room enums
 * @returns what the list searches: all rooms (`allRooms`), else the chosen rooms, else no room restriction
 */
export function enumListRoomChoiceOf(
    config: Pick<EnumListConfig, 'allRooms'>,
    enums: readonly string[] | undefined,
): EnumListRoomChoice {
    if (config.allRooms === true) {
        return { rooms: 'all' };
    }
    if (enums && enums.length > 0) {
        return { enums: [...enums] };
    }
    return { rooms: 'none' };
}

/** sendTo command of the admin: the rooms and the roles of all states for the list item */
export const SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND = 'getEnumListOptions';

/** answer of {@link SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND} */
export interface EnumListOptionsInfo {
    /** the room enums: id and translated name */
    rooms: { id: string; name: string }[];
    /** the roles of all states of type number / boolean, sorted */
    roles: { number: string[]; boolean: string[] };
}

/**
 * @param value anything
 * @returns true when it has the form of an {@link EnumListOptionsInfo}
 */
export function isEnumListOptionsInfo(value: unknown): value is EnumListOptionsInfo {
    if (!value || typeof value !== 'object' || !('rooms' in value) || !('roles' in value)) {
        return false;
    }
    const { rooms, roles } = value;
    return (
        Array.isArray(rooms) &&
        rooms.every(
            (r: unknown) =>
                !!r &&
                typeof r === 'object' &&
                'id' in r &&
                typeof r.id === 'string' &&
                'name' in r &&
                typeof r.name === 'string',
        ) &&
        !!roles &&
        typeof roles === 'object' &&
        'number' in roles &&
        isStringArray(roles.number) &&
        'boolean' in roles &&
        isStringArray(roles.boolean)
    );
}
