import type { AdminPageItemConfig, PageConfigBaseFields, PageConfigEntry } from '../../src/lib/types/adminShareConfig';

/**
 * Page type `popupPage`: the popup of one light or timer as a page, for all panel models. X leads to the previous page,
 * the page has no navigation of its own.
 *
 * Card, entry and the allowed items have to be known to the adapter as well. Until they are part of the shared types
 * they are only here, {@link toPageEntry} is the one place that tells the other types about them.
 */

/** card of the page type in `pageConfig` */
export const popupPageCard = 'popupPage';

/** entry in `pageConfig`, the same fields as a grid without the scroll settings */
export type PopupPageEntry = {
    card: typeof popupPageCard;
    uniqueName: string;
    /** '' = name of the item */
    headline: string;
    /** exactly one item, empty while none is chosen */
    pageItems: (AdminPageItemConfig | undefined)[];
} & PageConfigBaseFields;

/** roles of the channels with a light popup - a plain light or socket only gets on / off there */
export const popupPageLightRoles: readonly string[] = ['light', 'socket', 'dimmer', 'ct', 'hue', 'rgb', 'rgbSingle'];
/** roles of the channels with a timer popup */
export const popupPageTimerRoles: readonly string[] = ['level.timer'];
/** roles of the channels a page can show */
export const popupPageRoles: readonly string[] = [...popupPageLightRoles, ...popupPageTimerRoles];

/**
 * @param card card of a page
 * @returns true for the page type
 */
export function isPopupPageCard(card: unknown): card is typeof popupPageCard {
    return card === popupPageCard;
}

function isPopupPageEntry(entry: unknown): entry is PopupPageEntry {
    return !!entry && typeof entry === 'object' && 'card' in entry && isPopupPageCard(entry.card);
}

/**
 * @param entry a page of the configuration
 * @returns the page as light / timer page, undefined for every other page
 */
export function popupPageOf(entry: unknown): PopupPageEntry | undefined {
    return isPopupPageEntry(entry) ? entry : undefined;
}

function isPageEntry(entry: PopupPageEntry | PageConfigEntry): entry is PageConfigEntry {
    return !!entry.uniqueName;
}

/**
 * A light / timer page for the list of all pages, whose type does not know it yet.
 *
 * @param entry the page
 * @returns the same object
 */
export function toPageEntry(entry: PopupPageEntry): PageConfigEntry {
    if (!isPageEntry(entry)) {
        throw new Error('a page needs a name');
    }
    return entry;
}

/**
 * @param name unique name of the page
 * @returns a new page without item
 */
export function emptyPopupPageEntry(name: string): PageConfigEntry {
    return toPageEntry({
        card: popupPageCard,
        uniqueName: name,
        headline: '',
        pageItems: [],
        hidden: false,
        alwaysOn: 'none',
    });
}

/**
 * Names of the light / timer pages - they can be the target of an item, but not of `prev` and `next`: nobody gets any
 * further from there.
 *
 * @param entries all pages
 */
export function popupPageNames(entries: readonly PageConfigEntry[] | undefined): ReadonlySet<string> {
    return new Set((entries ?? []).filter(e => e && isPopupPageCard(e.card)).map(e => e.uniqueName));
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
    return item.otherKind || (item.role !== null && !popupPageRoles.includes(item.role));
}
