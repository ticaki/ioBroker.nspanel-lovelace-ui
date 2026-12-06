import type { EnumListAdminConfig } from '../../src/lib/types/enumList';

/**
 * The room field of the list item (EnumListFields): a multiple choice of the room enums plus the fixed entry "-all-"
 * (all room enums, `allRooms`). "-all-" and single rooms exclude each other; an empty field means no room restriction.
 */

/** id of the fixed entry "-all-" in the room field - no enum id can look like it */
export const ALL_ROOMS_OPTION = '-all-';

/**
 * @param config the list item
 * @returns the ids shown in the room field
 */
export function roomFieldValue(config: Pick<EnumListAdminConfig, 'enums' | 'allRooms'>): string[] {
    return config.allRooms === true ? [ALL_ROOMS_OPTION] : [...config.enums];
}

/**
 * The new choice after a change of the room field: "-all-" just picked replaces the single rooms, a single room just
 * picked replaces "-all-", an empty field is no room restriction.
 *
 * @param before ids of the field before the change
 * @param after ids of the field after the change
 * @returns the fields of the list item
 */
export function roomsFromField(
    before: readonly string[],
    after: readonly string[],
): Pick<EnumListAdminConfig, 'enums' | 'allRooms'> {
    const added = after.filter(id => !before.includes(id));
    if (added.includes(ALL_ROOMS_OPTION)) {
        return { enums: [], allRooms: true };
    }
    return { enums: after.filter(id => id !== ALL_ROOMS_OPTION), allRooms: undefined };
}
