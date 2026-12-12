/**
 * `${icon:<name>}` in the text fields of a popup notification (popupNotify without/with small icon, popupNotify3):
 * resolved once when the entry is set (PagePopup.onStateTrigger), for every way an entry reaches a panel.
 *
 * A field whose font cannot draw icons on the model of the panel loses the expression without replacement - the
 * caller writes a warning. Characters typed directly (without `${…}`) are never touched.
 *
 * Fonts (HMI 6.4.0, `tHeading`, `b1..b3`, `tText` of popupNotify; `tText` and the buttons of popupNotify3):
 * - popupNotify headline: eu/us-p font 2, us-l font 1, or the chosen `headlineFont`
 * - popupNotify buttons: eu/us-p font 2, us-l font 1
 * - popupNotify text: font = field 13 (`textSize`); without textSize the field is empty and the HMI's `covx` gives 0
 * - popupNotify3 text: notify3Font(textSize); buttons (only icons) eu/us-l font 4, us-p font 3; no headline
 * Web panels: web-l like eu, web-p like us-p (fontWidthModel).
 */
import { hasIconExpression, removePanelIcons, resolvePanelIcons } from '../const/panel-icon-text';
import { fontWidthModel } from '../const/text-width';
import type { FontWidthModel } from '../const/font-widths';
import { popupTextSize } from '../const/tools';
import { HMI_FONTS, isHeadlineFont, isHmiTextSize } from '../types/adminShareConfig';
import type { PagePopupDataDetails } from '../types/pages';
import type { NSpanelModel } from '../types/types';
import { notify3Font } from './popupNotify3';

/** fixed fonts of popupNotify per HMI model: headline (tHeading) and the three buttons */
export const POPUP_NOTIFY_FONTS: Readonly<Record<FontWidthModel, { headline: number; button: number }>> = {
    eu: { headline: 2, button: 2 },
    'us-l': { headline: 1, button: 1 },
    'us-p': { headline: 2, button: 2 },
};

/** fixed font of the two buttons of popupNotify3 per HMI model */
export const POPUP_NOTIFY3_BUTTON_FONTS: Readonly<Record<FontWidthModel, number>> = {
    eu: 4,
    'us-l': 4,
    'us-p': 3,
};

/** font of the popupNotify text without textSize: the empty field 13 gives 0 in the HMI (`covx`) */
export const POPUP_NOTIFY_TEXT_FONT_NO_SIZE = 0;

/** text fields of an entry in which `${icon:<name>}` is resolved - not the icon field (icon names) */
export type NotifyIconField = 'headline' | 'text' | 'buttonLeft' | 'buttonMid' | 'buttonRight';

/** all fields of {@link NotifyIconField} */
export const NOTIFY_ICON_FIELDS: readonly NotifyIconField[] = [
    'headline',
    'text',
    'buttonLeft',
    'buttonMid',
    'buttonRight',
];

/**
 * Whether a font of the panel draws icons (fonts 1, 3 and 4).
 *
 * @param font font id
 * @returns true for a font with icons
 */
export function fontDrawsIcons(font: number): boolean {
    return isHmiTextSize(font) && HMI_FONTS[font].icons;
}

/**
 * The font a field of an entry is shown with.
 *
 * @param field the field
 * @param details the entry
 * @param model panel model
 * @param notify3 true when the entry is shown on popupNotify3
 * @returns the font id, undefined when the page does not show the field (popupNotify3: headline, middle button)
 */
export function notifyFieldFont(
    field: NotifyIconField,
    details: PagePopupDataDetails,
    model: NSpanelModel,
    notify3: boolean,
): number | undefined {
    const fontModel = fontWidthModel(model);
    if (notify3) {
        switch (field) {
            case 'text':
                return notify3Font(details.textSize);
            case 'buttonLeft':
            case 'buttonRight':
                return POPUP_NOTIFY3_BUTTON_FONTS[fontModel];
            default:
                return undefined;
        }
    }
    switch (field) {
        case 'headline':
            return isHeadlineFont(details.headlineFont) ? details.headlineFont : POPUP_NOTIFY_FONTS[fontModel].headline;
        case 'text':
            return popupTextSize(details.textSize) ?? POPUP_NOTIFY_TEXT_FONT_NO_SIZE;
        default:
            return POPUP_NOTIFY_FONTS[fontModel].button;
    }
}

/** icons removed from one field */
export interface RemovedNotifyIcons {
    field: NotifyIconField;
    /** font of the field, without icons */
    font: number;
    /** names of the removed icons */
    names: string[];
}

/**
 * Resolves `${icon:<name>}` in headline, text and button texts of an entry: replaced by the icon character where the
 * font of the field draws icons (or the page does not show the field), removed without replacement otherwise.
 *
 * @param details the entry
 * @param model panel model
 * @param notify3 true when the entry is shown on popupNotify3
 * @returns a copy of the entry and what was removed (one element per field)
 */
export function resolveNotifyIcons(
    details: PagePopupDataDetails,
    model: NSpanelModel,
    notify3: boolean,
): { details: PagePopupDataDetails; removed: RemovedNotifyIcons[] } {
    const result: PagePopupDataDetails = { ...details };
    const removed: RemovedNotifyIcons[] = [];
    for (const field of NOTIFY_ICON_FIELDS) {
        const value = result[field];
        if (typeof value !== 'string' || !hasIconExpression(value)) {
            continue;
        }
        const font = notifyFieldFont(field, details, model, notify3);
        if (font === undefined || fontDrawsIcons(font)) {
            result[field] = resolvePanelIcons(value);
            continue;
        }
        const cut = removePanelIcons(value);
        result[field] = cut.text;
        if (cut.removed.length > 0) {
            removed.push({ field, font, names: cut.removed });
        }
    }
    return { details: result, removed };
}

/**
 * The warning for icons removed from a field.
 *
 * @param panel name of the panel
 * @param model panel model
 * @param id id of the entry
 * @param removed what was removed
 * @returns the text for the log
 */
export function removedNotifyIconsWarning(
    panel: string,
    model: NSpanelModel,
    id: string | undefined,
    removed: RemovedNotifyIcons,
): string {
    const icons = removed.names.map(n => `\${icon:${n}}`).join(', ');
    return `Panel ${panel}: notification '${id ?? ''}' - the font ${removed.font} of field ${removed.field} draws no icons on model ${model}, removed ${icons}`;
}
