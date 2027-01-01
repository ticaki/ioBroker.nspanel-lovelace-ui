/**
 * The popup of a page item that the adapter opens itself (`pageType~popup…`): which popup belongs to an item, and which
 * items can be a page of their own (page type `popupPage`, {@link ./pagePopupItem}).
 */
import { getPayload } from '../const/tools';
import { isPopupPageItemType } from '../types/adminShareConfig';
import type { NSPanel } from '../types/NSPanel';
import { isPageItemWithoutTemplate } from '../types/type-pageItem';

/** popup of the HMI by the type of a page item (first field of its message) */
const POPUP_OF_ITEM_TYPE: Readonly<Record<string, string>> = {
    light: 'popupLight',
    light2: 'popupLight2',
    shutter: 'popupShutter',
    shutter2: 'popupShutter2',
    fan: 'popupFan',
    input_sel: 'popupInSel',
    timer: 'popupTimer',
};

/** a popup the adapter opens */
export interface ItemPopup {
    /** type of the page item */
    type: string;
    /** page of the HMI */
    popup: string;
    /** `pageType~<popup>~<name>~<id>~<icon>` */
    payload: string;
}

/**
 * The message that opens the popup of a page item: the HMI takes name, id and icon along and asks for the content
 * (`pageOpenDetail`).
 *
 * @param itemPayload the item as its page sends it: type, id, icon, color, name, value
 * @param id id of the item
 * @param title title of the popup instead of the name of the item
 * @returns the popup, undefined when the item has none
 */
export function itemPopup(itemPayload: string, id: string, title?: string): ItemPopup | undefined {
    const fields = itemPayload.split('~');
    const popup = POPUP_OF_ITEM_TYPE[fields[0]];
    if (!popup) {
        return undefined;
    }
    return {
        type: fields[0],
        popup,
        payload: getPayload('pageType', popup, title || (fields[4] ?? ''), id, fields[2] ?? ''),
    };
}

/**
 * A runtime item for a page of the type `popupPage`. A switch becomes a light with on / off only, the page shows it
 * with the light popup.
 *
 * @param item the item the config manager built
 * @returns the item, undefined when its popup cannot be a page. The type of a template is not known here, the page checks it
 */
export function popupPageItemOf(
    item: NSPanel.PageItemDataItemsOptions | undefined,
): NSPanel.PageItemDataItemsOptions | undefined {
    if (!item || item.role === 'volume.mute') {
        return undefined;
    }
    if (!isPageItemWithoutTemplate(item)) {
        return item;
    }
    if (isPopupPageItemType(item.type)) {
        return item;
    }
    if (item.type !== 'switch' || !item.data.entity1?.set) {
        return undefined;
    }
    const { text, icon, entity1, enabled } = item.data;
    const name = text?.true;
    const headline =
        name && !('type' in name)
            ? { headline: name.value, headlinePrefix: name.prefix, headlineSuffix: name.suffix }
            : { headline: name };
    return { ...item, type: 'light', role: 'socket', data: { icon, entity1, enabled, ...headline } };
}
