import { isPopupPageEntry, isPopupPageRole, type PageConfigEntry } from '../../src/lib/types/adminShareConfig';

/**
 * Page type `popupPage`: the popup of one light or timer as a page, for all panel models. X leads to the previous page,
 * the page has no navigation of its own. Card, entry and allowed roles: adminShareConfig.ts.
 */

/** role of the channels with a timer popup, every other allowed role has a light popup */
export const popupPageTimerRole = 'level.timer';

/**
 * Names of the light / timer pages - they can be the target of an item, but not of `prev` and `next`: nobody gets any
 * further from there.
 *
 * @param entries all pages
 */
export function popupPageNames(entries: readonly PageConfigEntry[] | undefined): ReadonlySet<string> {
    return new Set((entries ?? []).filter(isPopupPageEntry).map(e => e.uniqueName));
}

/** what decides whether an item can be shown, as the item dialog knows it */
export interface PopupPageItemFields {
    /** raw data, the adapter checks them */
    raw: boolean;
    /** kind "Alexa timer" */
    alexaTimer: boolean;
    /** navigation, custom, device with details or list */
    otherKind: boolean;
    /** role of the chosen channel, null = none or not read yet */
    role: string | null;
}

/**
 * @param item fields of the item dialog
 * @returns true if the item is neither a light nor a timer
 */
export function isPopupPageItemRefused(item: PopupPageItemFields): boolean {
    if (item.raw || item.alexaTimer) {
        return false;
    }
    return item.otherKind || (item.role !== null && !isPopupPageRole(item.role));
}
