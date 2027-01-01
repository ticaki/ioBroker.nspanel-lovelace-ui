import {
    isRawItemObject,
    screensaverAreas,
    screensaverItemFields,
    screensaverMaxEntries,
    type PageItemTemplateInfo,
    type ScreensaverArea,
    type ScreensaverEntry,
    type ScreensaverItemConfig,
    type ScreensaverMode,
    type ScreensaverPanelModel,
} from '../../src/lib/types/adminShareConfig';
import { isKnobModel } from '../../src/lib/types/knob';

/**
 * The main icon of the knob screensaver: one item at the top of the ring, place 0. It is the exit of the screensaver and
 * therefore never tappable. The other models have no place for it, the item stays stored.
 *
 * The area and the field of the entry have to be known to the adapter as well. Until they are part of the shared types
 * they are only here: the editor works with {@link EditorArea} instead of ScreensaverArea.
 */

/** name of the area and of the field in the screensaver entry */
export const MAIN_ICON = 'mainIcon';

/** areas of the editor */
export type EditorArea = ScreensaverArea | typeof MAIN_ICON;
/** all areas of the editor */
export const editorAreas: readonly EditorArea[] = [...new Set<EditorArea>([MAIN_ICON, ...screensaverAreas])];

/**
 * @param area area of the editor
 * @returns true for the main icon
 */
export function isMainIconArea(area: EditorArea): area is typeof MAIN_ICON {
    return area === MAIN_ICON;
}

function isStoredItem(value: unknown): value is ScreensaverItemConfig {
    return isRawItemObject(value) && typeof value.state === 'string';
}

/**
 * @param entry screensaver
 * @returns its main icon, undefined without one
 */
export function mainIconOf(entry: ScreensaverEntry): ScreensaverItemConfig | undefined {
    const value: unknown = Reflect.get(entry, MAIN_ICON);
    return isStoredItem(value) ? value : undefined;
}

/**
 * @param entry screensaver, stays unchanged
 * @param item the main icon, undefined removes it
 * @returns a copy of the screensaver
 */
export function withMainIcon(entry: ScreensaverEntry, item: ScreensaverItemConfig | undefined): ScreensaverEntry {
    const out = { ...entry };
    if (item) {
        Reflect.set(out, MAIN_ICON, item);
    } else {
        Reflect.deleteProperty(out, MAIN_ICON);
    }
    return out;
}

/**
 * @param mode screensaver version
 * @param area area of the editor
 * @param model panel model
 * @returns number of places, the main icon has one on the knob only
 */
export function editorMaxEntries(mode: ScreensaverMode, area: EditorArea, model: ScreensaverPanelModel): number {
    if (isMainIconArea(area)) {
        return mode === 'tiles' && isKnobModel(model) ? 1 : 0;
    }
    return screensaverMaxEntries(mode, area, model);
}

/**
 * The area whose fields an item has: the main icon shows icon, name and value like an item at the bottom.
 *
 * @param area area of the editor
 */
export function fieldAreaOf(area: EditorArea): ScreensaverArea {
    return isMainIconArea(area) ? 'bottom' : area;
}

/**
 * @param area area of the editor
 * @param showText the item shows its value below the icon (indicator of the screensaver `tiles`)
 * @returns the fields of an item there, see screensaverItemFields
 */
export function editorItemFields(area: EditorArea, showText = false): ReturnType<typeof screensaverItemFields> {
    return screensaverItemFields(fieldAreaOf(area), showText);
}

/**
 * Whether a template can be used on a place. The main icon is one large icon with a value like the favorite.
 *
 * @param template the template
 * @param area area of the editor
 */
export function templateFitsArea(template: Pick<PageItemTemplateInfo, 'areas'>, area: EditorArea): boolean {
    return template.areas.includes(isMainIconArea(area) ? 'favorit' : area);
}
