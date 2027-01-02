/**
 * popupNotify4 (knob only): a signal - the whole display in one color, changing every second, with or without an icon.
 *
 * There is no own interface for it: an entry of the popup queue (PagePopupDataDetails) with `signal: true` is shown on
 * this page when the model has it, every other model shows the entry as if `signal` was not set (popupNotify or
 * popupNotify3).
 *
 * Message: `entityUpdateDetail~<id>~<blink>~<color1>~<color2>~<icon>` - blink 1/0, colors RGB565 decimal and always
 * filled, icon as glyph, empty = without an icon. With an icon the ground changes between color1 and black and the icon
 * has color2, without one the ground changes between color1 and color2. A press sends `notifyAction,button3` like the
 * right button of the other notifications. No text, no buttons, no timeout.
 */
import { Color, type RGB } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import { getPayloadRemoveTilde } from '../const/tools';
import { isKnobModel } from '../types/knob';
import type { PagePopupDataDetails } from '../types/pages';
import type { NSpanelModel } from '../types/types';

/** name of the page (pageType~popupNotify4) */
export const POPUP_NOTIFY4 = 'popupNotify4';

/** icon of the page when the name of the entry is unknown */
export const NOTIFY4_FALLBACK_ICON = 'information-outline';

/** color1 of an entry without one */
const DEFAULT_COLOR1: RGB = Color.Red;
/** color2 of an entry without one: the icon or, without an icon, the second color of the ground */
const DEFAULT_COLOR2_ICON: RGB = Color.White;
const DEFAULT_COLOR2_GROUND: RGB = { r: 0, g: 0, b: 0 };

/**
 * Whether an entry is shown with popupNotify4: it asks for it with `signal: true` and the model has the page.
 *
 * @param details the entry
 * @param model panel model
 */
export function usePopupNotify4(details: PagePopupDataDetails | undefined, model: NSpanelModel): boolean {
    return details?.signal === true && isKnobModel(model);
}

/**
 * The `entityUpdateDetail` of popupNotify4 for an entry (usePopupNotify4 must have chosen it).
 *
 * @param id id of the popup page, answered in notifyAction
 * @param details the entry
 * @returns payload and warnings for the log
 */
export function popupNotify4Message(
    id: string,
    details: PagePopupDataDetails,
): { payload: string; warnings: string[] } {
    const warnings: string[] = [];
    const wanted = typeof details.icon === 'string' ? details.icon.trim() : '';
    let icon = wanted;
    if (wanted && !Icons.iconMap.has(wanted)) {
        icon = NOTIFY4_FALLBACK_ICON;
        warnings.push(`popupNotify4: unknown icon '${wanted}' - showing ${NOTIFY4_FALLBACK_ICON}`);
    }
    const payload = getPayloadRemoveTilde(
        'entityUpdateDetail',
        id,
        details.blink === true ? '1' : '0',
        String(Color.rgb_dec565(details.color1 ?? DEFAULT_COLOR1)),
        String(Color.rgb_dec565(details.color2 ?? (icon ? DEFAULT_COLOR2_ICON : DEFAULT_COLOR2_GROUND))),
        icon ? Icons.GetIcon(icon) : '',
    );
    return { payload, warnings };
}
