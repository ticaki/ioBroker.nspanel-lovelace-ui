/**
 * Screensaver item of the admin -> ScreenSaverElement of the script configuration.
 *
 * Pure functions without adapter or page types - shared by the adapter (admin-screensaver.ts re-exports them)
 * and the admin (the raw data dialog starts with the script element of a standard item).
 */
import { isHmiTextSize, isRawItemObject } from '../types/adminShareConfig';
import type {
    ScreensaverItemAction,
    ScreensaverItemConfig,
    ScreensaverItemLongPressAction,
    ScreensaverItemRaw,
} from '../types/adminShareConfig';
import { Color } from '../const/Color';
import {
    getScreensaverItemDefaultsByRole,
    isScreensaverBlindPosition,
    SHUTTER_POSITION_ICON,
} from '../const/page-item-defaults';

/** areas of the screensaver whose items the entry stores (the script names of the arrays follow) */
export type ScreensaverScriptArea = 'mainIcon' | 'favorit' | 'alternate' | 'left' | 'bottom' | 'indicator';

/** icon of an item that has none and whose role knows no default - the panel cannot draw an item without icon */
export const screensaverFallbackIcon = 'help-circle-outline';

/**
 * what the adapter knows about the state of an item: its name stands in for a missing headline, the
 * role of its channel and its own role pick the default icons when the item has none
 * ({@link getScreensaverItemDefaultsByRole}); with its type they tell the position of a blind
 * ({@link isScreensaverBlindPosition})
 */
export type ScreensaverStateInfo = { name?: string; role?: string; channelRole?: string; type?: string };

/**
 * `#rrggbb` of the admin dialogs as the RGB object of the script configuration
 *
 * @param hex color of the admin ('#ff2600'), anything else gives undefined
 */
export function hexToScriptRGB(hex: string | undefined): ScriptConfig.RGB | undefined {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
        return undefined;
    }
    const rgb = Color.ConvertHexToRgb(hex);
    return { red: rgb.r, green: rgb.g, blue: rgb.b };
}

/**
 * One item of the admin as the ScreenSaverElement the script configuration uses - a template item
 * becomes the template element (`dpInit` = the object), a state item the script element with the
 * fields of the item dialog.
 *
 * An item without icons gets the default icons of the role of its state, without a known role the
 * {@link screensaverFallbackIcon} - the panel cannot draw an item without icon. The position of a blind
 * without icons gets the icon by position ({@link SHUTTER_POSITION_ICON}) instead.
 *
 * @param item stored item
 * @param area area of the screensaver (modeScr of a template element; the action fields only count on an indicator)
 * @param info name and role of the state as the adapter read them
 */
export function screensaverItemToScript(
    item: ScreensaverItemConfig,
    area: ScreensaverScriptArea,
    info: ScreensaverStateInfo = {},
): ScriptConfig.ScreenSaverElement {
    if (item.raw) {
        return screensaverRawToScript(item.raw, area);
    }
    if (item.template) {
        const element: ScriptConfig.ScreenSaverElement = {
            type: 'template',
            template: item.template,
            dpInit: item.state ?? '',
            modeScr: area,
        };
        if (item.enabled) {
            element.enabled = item.enabled;
        }
        if (item.visibleCondition) {
            element.visibleCondition = item.visibleCondition;
        }
        if (item.readOptions && Object.keys(item.readOptions).length > 0) {
            element.readOptions = { ...item.readOptions };
        }
        if (area === 'indicator' && item.action) {
            setScreensaverIndicatorAction(element, item.action);
        }
        if (area === 'indicator' && item.longPress) {
            setScreensaverIndicatorLongPress(element, item.longPress);
        }
        setScreensaverIconTextSize(element, item, area);
        setScreensaverPinned(element, item, area);
        setScreensaverShowText(element, item, area);
        setScreensaverKnobFields(element, item, area);
        return element;
    }
    let iconOn = item.iconOn || null;
    let iconOff = item.iconOff || null;
    if (
        !iconOn &&
        !iconOff &&
        !item.iconSelect?.length &&
        isScreensaverBlindPosition(info.role ?? '', info.channelRole, info.type)
    ) {
        // blind: the icon follows the position (config manager getEntityData / tools getIconEntryValue)
        iconOn = SHUTTER_POSITION_ICON;
    } else if (!iconOn && !item.iconSelect?.length) {
        const defaults =
            info.role || info.channelRole ? getScreensaverItemDefaultsByRole(info.role ?? '', info.channelRole) : null;
        iconOn = defaults?.iconOn || screensaverFallbackIcon;
        iconOff = iconOff || defaults?.iconOff || null;
    }
    const element: ScriptConfig.ScreenSaverElement = {
        type: 'script',
        ScreensaverEntity: item.state,
        // the text below the icon of an indicator (showText): empty = the value, never the name of the state
        ScreensaverEntityText:
            area === 'indicator' && item.showText === true ? item.headline || '' : item.headline || info.name || '',
        ScreensaverEntityIconOn: iconOn,
        ScreensaverEntityIconOff: iconOff,
        ScreensaverEntityOnText: item.textOn ?? null,
        ScreensaverEntityOffText: item.textOff ?? null,
    };
    if (item.unit !== undefined) {
        element.ScreensaverEntityUnitText = item.unit;
    }
    if (typeof item.factor === 'number') {
        element.ScreensaverEntityFactor = item.factor;
    }
    if (typeof item.decimals === 'number') {
        element.ScreensaverEntityDecimalPlaces = item.decimals;
    }
    if (item.dateFormat) {
        element.ScreensaverEntityDateFormat = item.dateFormat;
    }
    const onColor = hexToScriptRGB(item.colorOn);
    if (onColor) {
        element.ScreensaverEntityOnColor = onColor;
    }
    const offColor = hexToScriptRGB(item.colorOff);
    if (offColor) {
        element.ScreensaverEntityOffColor = offColor;
    }
    if (item.colorScale) {
        // the admin stores color_best as {r,g,b} - the script type accepts that form as well
        element.ScreensaverEntityIconColor = item.colorScale;
    } else if (item.colorState) {
        // the color comes from a state (config manager: getIconColor reads it)
        element.ScreensaverEntityIconColor = item.colorState;
    }
    if (item.iconSelect?.length) {
        element.ScreensaverEntityIconSelect = item.iconSelect.map(s => ({ icon: s.icon, value: s.value }));
    }
    if (item.enabled) {
        element.ScreensaverEntityEnabled = item.enabled;
    }
    if (item.visibleCondition) {
        element.ScreensaverEntityVisibleCondition = item.visibleCondition;
    }
    // always explicit: without the field the runtime fills free places with hidden items (default true)
    element.ScreensaverEntityFillIfBelowMin = item.fillIfBelowMin === true;
    if (area === 'indicator' && item.action) {
        setScreensaverIndicatorAction(element, item.action);
    }
    if (area === 'indicator' && item.longPress) {
        setScreensaverIndicatorLongPress(element, item.longPress);
    }
    setScreensaverIconTextSize(element, item, area);
    setScreensaverPinned(element, item, area);
    setScreensaverShowText(element, item, area);
    setScreensaverKnobFields(element, item, area);
    return element;
}

/**
 * The pin of an indicator or bottom item as the field of the element - the config manager turns it into the slot
 * of the item (its index in `indicatorScreensaverEntity` / `bottomScreensaverEntity`, empty places included)
 *
 * @param element script or template element, gets the field
 * @param item stored item
 * @param area area of the item
 */
function setScreensaverPinned(
    element: ScriptConfig.ScreenSaverElement,
    item: ScreensaverItemConfig,
    area: ScreensaverScriptArea,
): void {
    if ((area === 'indicator' || area === 'bottom') && item.pinned === true) {
        element.ScreensaverEntityPinned = true;
    }
}

/**
 * The text below the icon of an indicator as the field of the element (config manager: `screensaverShowText`)
 *
 * @param element script or template element, gets the field
 * @param item stored item
 * @param area area of the item
 */
function setScreensaverShowText(
    element: ScriptConfig.ScreenSaverElement,
    item: ScreensaverItemConfig,
    area: ScreensaverScriptArea,
): void {
    if (area === 'indicator' && item.showText === true) {
        element.ScreensaverEntityShowText = true;
    }
}

/**
 * The second colors of the icon and what turning does with the main icon for the panel model `knob`
 *
 * @param element script or template element, gets the fields that are set
 * @param item stored item
 * @param area area of the item
 */
function setScreensaverKnobFields(
    element: ScriptConfig.ScreenSaverElement,
    item: ScreensaverItemConfig,
    area: ScreensaverScriptArea,
): void {
    if (area === 'mainIcon' && item.knobRotate === 'set') {
        element.ScreensaverEntityKnobRotate = 'set';
    }
    const onColor2 = hexToScriptRGB(item.colorOn2);
    if (onColor2) {
        element.ScreensaverEntityOnColor2 = onColor2;
    }
    const offColor2 = hexToScriptRGB(item.colorOff2);
    if (offColor2) {
        element.ScreensaverEntityOffColor2 = offColor2;
    }
}

/** the field of a script or template element that holds the font of the icon field */
type ScreensaverIconTextSizeField = { ScreensaverEntityIconTextSize?: number };

/**
 * The font of the icon field as the field of the script element - indicator only, the area whose icon fields
 * the screensaver `tiles` can change (the page strips it on the other screensaver pages)
 *
 * @param element script or template element, gets the field
 * @param item stored item
 * @param area area of the item
 */
function setScreensaverIconTextSize(
    element: ScreensaverIconTextSizeField,
    item: ScreensaverItemConfig,
    area: ScreensaverScriptArea,
): void {
    if (area === 'indicator' && isHmiTextSize(item.iconTextSize)) {
        element.ScreensaverEntityIconTextSize = item.iconTextSize;
    }
}

/**
 * The action of an indicator as the field of the script element
 *
 * @param element script or template element, gets the field
 * @param action action of the item
 */
function setScreensaverIndicatorAction(
    element: ScriptConfig.ScreenSaverIndicatorAction,
    action: ScreensaverItemAction,
): void {
    switch (action.kind) {
        case 'button':
            element.ScreensaverEntityButton = action.state || null;
            break;
        case 'switch':
            element.ScreensaverEntitySwitch = action.state || null;
            break;
        case 'cycle':
            element.ScreensaverEntityCycle = action.state || null;
            element.ScreensaverEntityCycleValues = action.values?.length ? [...action.values] : null;
            break;
        case 'navigate':
            element.ScreensaverEntityNaviToPage = action.page || null;
            break;
    }
}

/**
 * The long press of an indicator as the field of the script element
 *
 * @param element script or template element, gets the field
 * @param longPress long press of the item
 */
function setScreensaverIndicatorLongPress(
    element: ScriptConfig.ScreenSaverIndicatorLongPress,
    longPress: ScreensaverItemLongPressAction,
): void {
    switch (longPress.kind) {
        case 'button':
            element.ScreensaverEntityLongPressButton = longPress.state || null;
            break;
        case 'switch':
            element.ScreensaverEntityLongPressSwitch = longPress.state || null;
            break;
        case 'navigate':
            element.ScreensaverEntityLongPressNaviToPage = longPress.page || null;
            break;
        case 'popup':
            element.ScreensaverEntityLongPressPopup = true;
            break;
        case 'trigger':
            element.ScreensaverEntityLongPressTrigger = true;
            break;
    }
}

/**
 * A raw item of the admin as the ScreenSaverElement of the script configuration: format `script` is the
 * element itself, format `native` the runtime item wrapped as `{ type: 'native', native }`.
 *
 * The area is where the item is placed in the admin. The config manager places a template element and a
 * runtime item by their `modeScr` (it ignores the area of the list for them), so `modeScr` is set to the
 * area - a different `modeScr` in the entered configuration would show the item somewhere else than the
 * admin shows it. A script element (`type: 'script'`) takes the area from its list anyway.
 *
 * @param raw raw configuration of the item
 * @param area area of the screensaver the item is placed in
 */
export function screensaverRawToScript(
    raw: ScreensaverItemRaw,
    area: ScreensaverScriptArea,
): ScriptConfig.ScreenSaverElement {
    const config = structuredClone(raw.config);
    if (raw.format === 'native') {
        return { type: 'native', native: { ...config, modeScr: area } };
    }
    if (config.type === 'template') {
        config.modeScr = area;
    } else if (config.type === 'native' && isRawItemObject(config.native)) {
        config.native = { ...config.native, modeScr: area };
    }
    // not validated here: the config manager checks the element like one of the script
    return config as ScriptConfig.ScreenSaverElement;
}
