import { splitFontSuffix, type FontField } from './fonts';
import type { PanelModel } from './types';

/**
 * The HMI layout a model draws its pages like: `web-l` follows the eu pages, `web-p` the us-p pages
 * (`fontWidthModel` in `src/lib/const/text-width.ts`).
 *
 * @param model the panel model
 */
function hmiLayout(model: PanelModel): 'eu' | 'us-l' | 'us-p' {
    switch (model) {
        case 'web-l':
            return 'eu';
        case 'web-p':
            return 'us-p';
        default:
            return model;
    }
}

/** us-p (HMI 6.4.0): the pages whose heading `tHeading` uses font 1, all others font 2 */
const US_P_HEADING_FONT_1: readonly string[] = ['cardMedia', 'cardSchedule', 'cardThermo2'];
/** us-l (HMI 6.4.0): the pages whose heading `tHeading` uses font 1, all others font 2 */
const US_L_HEADING_FONT_1: readonly string[] = [
    'cardGrid2',
    'cardSchedule',
    'cardMedia',
    'cardPower',
    'cardChart',
    'cardLChart',
    'cardPChart',
    'cardThermo2',
];

/**
 * Font of the page heading (`tHeading`) without a `¬<n>` suffix, read from the HMIs 6.4.0:
 *
 * | layout       | font 1                                                                        | font 2          |
 * |--------------|-------------------------------------------------------------------------------|-----------------|
 * | eu (web-l)   | cardGrid2                                                                     | all other pages |
 * | us-l         | cardGrid2, cardSchedule, cardMedia, cardPower, cardChart, cardLChart, cardPChart, cardThermo2 | all other pages |
 * | us-p (web-p) | cardMedia, cardSchedule, cardThermo2                                          | all other pages |
 *
 * @param pageType the page, e.g. `cardGrid2`
 * @param model the panel model
 */
export function defaultHeadingFont(pageType: string, model: PanelModel): number {
    switch (hmiLayout(model)) {
        case 'us-p':
            return US_P_HEADING_FONT_1.includes(pageType) ? 1 : 2;
        case 'us-l':
            return US_L_HEADING_FONT_1.includes(pageType) ? 1 : 2;
        default:
            return pageType === 'cardGrid2' ? 1 : 2;
    }
}

/**
 * Font of the heading of popupNotify (`entityUpdateDetail` field 2) without a suffix: us-l font 1, eu and us-p font 2.
 *
 * @param model the panel model
 */
export function notifyHeadingFont(model: PanelModel): number {
    return hmiLayout(model) === 'us-l' ? 1 : 2;
}

/**
 * Font of the three buttons of popupNotify: us-l font 1, eu and us-p font 2.
 *
 * @param model the panel model
 */
export function notifyButtonFont(model: PanelModel): number {
    return hmiLayout(model) === 'us-l' ? 1 : 2;
}

/**
 * Font of the two buttons of popupNotify3: eu and us-l font 4, us-p font 3.
 *
 * @param model the panel model
 */
export function notify3ButtonFont(model: PanelModel): number {
    return hmiLayout(model) === 'us-p' ? 3 : 4;
}

/**
 * A heading as the adapter sends it, reduced like the HMI: a trailing `¬<n>` sets the font and is removed, without
 * one the heading keeps the font of the page.
 *
 * @param heading the heading field
 * @param defaultFont the font of the heading without a suffix
 */
export function splitHeading(heading: string, defaultFont: number): { body: string; font: number } {
    const { body, font }: FontField = splitFontSuffix(heading);
    return { body, font: font ?? defaultFont };
}
