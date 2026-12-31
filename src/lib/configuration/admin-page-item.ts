/**
 * Admin page item -> script page item, without the config manager.
 *
 * Pure function, shared by the adapter (`convertAdminPageItemToPageItemConfig` in main.ts hands the result to
 * the config manager) and the admin (the raw data dialog starts with the script item of a standard item).
 * Must not import anything that pulls adapter code into the admin bundle.
 */
import { Color, type RGB } from '../const/Color';
import {
    copyAlexaTimerConfig,
    isAlexaTimerConfig,
    isIconColorScaleElement,
    isRawItemObject,
    pageItemRawFormat,
    type AdminPageItemConfig,
} from '../types/adminShareConfig';
import { deviceShortPressOf } from '../types/deviceDetails';
import { knobPageItemFields } from '../types/knob';
import { copyEnumListConfig, isEnumListAdminConfig, type EnumListAdminConfig } from '../types/enumList';

/**
 * Hex color of the admin as RGB color of the script.
 *
 * @param color Hex color, '' / undefined for none.
 * @param onInvalidColor Called with a color that cannot be read.
 * @returns The script color, undefined for none or an invalid color.
 */
function hexToScriptColor(
    color: string | undefined,
    onInvalidColor: (color: string) => void,
): ScriptConfig.RGB | undefined {
    if (!color) {
        return undefined;
    }
    try {
        const c = Color.ConvertHexToRgb(color);
        return { red: c.r, green: c.g, blue: c.b };
    } catch {
        onInvalidColor(color);
        return undefined;
    }
}

/**
 * The runtime item of a device item whose short tap does nothing (`device.shortPress: 'none'`): a text item with the
 * icon and the name of the item - a tap does nothing, the long press opens the details.
 *
 * `devicePage` (the short tap opens the device page): the same as a button, so that the tap reaches the adapter on
 * every page like the tap of any button - PageItem.onCommand opens the device page.
 *
 * @param preItem item of the admin
 * @param type type of the runtime item
 * @returns the script item in native format
 */
function deviceWithoutShortPressItem(preItem: AdminPageItemConfig, type: 'text' | 'button'): ScriptConfig.PageItem {
    // the runtime item takes the color as {r, g, b} - an own color of the item or the theme color activated
    let color: RGB | string = Color.activated;
    if (preItem.trueColor) {
        try {
            color = Color.ConvertHexToRgb(preItem.trueColor);
        } catch {
            // an invalid color keeps the theme color
        }
    }
    return {
        native: {
            type,
            role: '',
            itemId: preItem.itemId,
            data: {
                icon: {
                    true: {
                        value: { type: 'const', constVal: preItem.trueIcon || 'devices' },
                        color: { type: 'const', constVal: color },
                    },
                },
                text: { true: { type: 'const', constVal: preItem.name ?? '' } },
                // cardEntities shows the text of a button at the right
                ...(type === 'button' ? { text1: { true: { type: 'const', constVal: 'press' } } } : {}),
            },
        },
    };
}

/**
 * The script item of an admin page item, as the config manager gets it at runtime.
 *
 * A raw item (`useNative`) is taken as entered (a copy - the config manager changes the item it gets): format
 * `native` as `{ native }`, format `script` as the script item itself; the fields of the dialog are not applied
 * on top of it.
 *
 * @param preItem Item of the admin.
 * @param onInvalidColor Called with every color that cannot be read (the color is left out).
 * @returns The script item, undefined for a raw item without a configuration object.
 */
export function adminPageItemToScriptItem(
    preItem: AdminPageItemConfig,
    onInvalidColor: (color: string) => void = (): void => undefined,
): ScriptConfig.PageItem | undefined {
    let item: ScriptConfig.PageItem | undefined = undefined;

    const deviceTap = !preItem.useNative && preItem.device ? deviceShortPressOf(preItem.device) : undefined;
    if (deviceTap === 'none' || (deviceTap === 'devicePage' && !preItem.device?.devicePage)) {
        // `devicePage` without a device page does nothing, like `none`
        return withHeatCircuit(deviceWithoutShortPressItem(preItem, 'text'), preItem);
    }
    if (deviceTap === 'devicePage') {
        return withHeatCircuit(deviceWithoutShortPressItem(preItem, 'button'), preItem);
    }
    if (!preItem.useNative && isEnumListAdminConfig(preItem.enumList)) {
        return withHeatCircuit(enumListScriptItem(preItem, preItem.enumList, onInvalidColor), preItem);
    }
    if (preItem.useNative) {
        const raw = isRawItemObject(preItem.native) ? structuredClone(preItem.native) : undefined;
        if (raw) {
            item =
                pageItemRawFormat(preItem) === 'native'
                    ? { native: raw }
                    : // script format: not validated here, the config manager checks it like a script item
                      (raw as ScriptConfig.PageItem);
        }
    } else if (preItem.isNavigation) {
        item = {
            navigate: true,
            targetPage: preItem.targetPage ?? '',
            type: null,
            id: preItem.channelId.valueStateId,
        };
    } else {
        item = {
            type: null,
            id: preItem.channelId.valueStateId,
            // role button: pressed and then changes to targetPage (without navigate)
            targetPage: preItem.type !== 'custom' && preItem.targetPage ? preItem.targetPage : undefined,
        };
    }
    if (!item) {
        return undefined;
    }
    if (preItem.itemId) {
        // also for a raw item: an id that was removed from its JSON must not get lost
        if (!('native' in item)) {
            item.itemId = item.itemId || preItem.itemId;
        } else if (isRawItemObject(item.native)) {
            item.native.itemId = item.native.itemId || preItem.itemId;
        }
    }

    // a raw item brings all of its fields itself - the fields of the dialog are not applied on top
    if (!preItem.useNative && !('native' in item)) {
        item.type = preItem.type === 'custom' ? 'custom' : null;
        item.icon = preItem.trueIcon || undefined;
        item.icon2 = preItem.falseIcon || undefined;
        item.onColor = hexToScriptColor(preItem.trueColor, onInvalidColor);
        item.offColor = hexToScriptColor(preItem.falseColor, onInvalidColor);
        setKnobColors(item, preItem, onInvalidColor);
        item.longPress = preItem.longPress || undefined;
        item.targetPageLongPress = preItem.targetPageLongPress || undefined;
        item.name = preItem.name || undefined;

        if (isIconColorScaleElement(preItem.scale)) {
            // color_best stays {r, g, b} - the script type accepts both forms, the config manager
            // normalizes to {r, g, b} anyway
            item.colorScale = { ...preItem.scale };
        }
        if (item.type !== 'custom') {
            item.fontSize =
                preItem.textSize || preItem.textSize == 0
                    ? (Number(preItem.textSize) as typeof preItem.textSize)
                    : undefined;
            if (preItem.valueEntry) {
                // dynamic name: the value state id is the name while the Name field is empty - prefix and suffix
                // are always appended, also to a fixed name and without a value state id
                if (!item.name) {
                    item.name = preItem.valueEntry.valueStateId || undefined;
                }
                item.suffixName = preItem.valueEntry.suffix ? preItem.valueEntry.suffix : undefined;
                item.prefixName = preItem.valueEntry.prefix ? preItem.valueEntry.prefix : undefined;
            }

            item.prefixValue = preItem.channelId?.prefix ? preItem.channelId.prefix : undefined;
            item.suffixValue = preItem.channelId?.suffix ? preItem.channelId.suffix : undefined;
            item.unit = preItem.channelId?.unit ? preItem.channelId.unit : undefined;
            item.useValue = preItem.useValue;
            item.inSel_Alias = preItem.inSel_Alias || undefined;
            item.modeList = preItem.modeList?.length ? preItem.modeList : undefined;
            // condition for the value text (icon text of info, slider, temperature, ... items)
            item.useValueConditions = preItem.useValueConditions ? preItem.useValueConditions : undefined;
            // role volume: range of the volume slider (the config manager reads both for volume only)
            item.minValue = typeof preItem.minValue === 'number' ? preItem.minValue : undefined;
            item.maxValue = typeof preItem.maxValue === 'number' ? preItem.maxValue : undefined;
            // role blind: second text row of the shutter popup
            item.secondRow = preItem.secondRow ? preItem.secondRow : undefined;
            // role level.timer: the timer of the screensaver of this panel instead of own states
            item.useScreensaverTimer = preItem.useScreensaverTimer === true ? true : undefined;
            // kind "Alexa timer": the timer or an alarm of an Echo device instead of the states of a channel
            item.alexaTimer = isAlexaTimerConfig(preItem.alexaTimer)
                ? copyAlexaTimerConfig(preItem.alexaTimer)
                : undefined;
            // light ranges and color mode (dimmer, ct, rgb, rgbSingle, hue) - the config manager reads
            // the numbers only when truthy and the color mode only as set / not set
            item.minValueBrightness = preItem.minValueBrightness ? preItem.minValueBrightness : undefined;
            item.maxValueBrightness = preItem.maxValueBrightness ? preItem.maxValueBrightness : undefined;
            item.minValueColorTemp = preItem.minValueColorTemp ? preItem.minValueColorTemp : undefined;
            item.maxValueColorTemp = preItem.maxValueColorTemp ? preItem.maxValueColorTemp : undefined;
            item.colormode = preItem.colormode === true ? 'xy' : undefined;
        }
    }
    return withHeatCircuit(item, preItem);
}

/**
 * The script item of kind "list" (src/lib/types/enumList.ts): rooms and list, icons, colors and color scale - the
 * name is the name of each device, the other fields of the dialog do not apply.
 *
 * @param preItem item of the admin
 * @param enumList its list
 * @param onInvalidColor called with every color that cannot be read
 * @returns the script item
 */
function enumListScriptItem(
    preItem: AdminPageItemConfig,
    enumList: EnumListAdminConfig,
    onInvalidColor: (color: string) => void,
): ScriptConfig.PageItem {
    const item: ScriptConfig.PageItem = {
        type: null,
        id: '',
        itemId: preItem.itemId || undefined,
        enums: [...enumList.enums],
        list: copyEnumListConfig(enumList),
        onColor: hexToScriptColor(preItem.trueColor, onInvalidColor),
        offColor: hexToScriptColor(preItem.falseColor, onInvalidColor),
        colorScale: isIconColorScaleElement(preItem.scale) ? { ...preItem.scale } : undefined,
    };
    setItemIcons(item, preItem);
    setKnobColors(item, preItem, onInvalidColor);
    return item;
}

/**
 * The second colors of the icon for the panel model `knob` - only set when the item has them.
 *
 * @param item a script item, gets the colors
 * @param preItem item of the admin
 * @param onInvalidColor called with every color that cannot be read
 */
function setKnobColors(
    item: ScriptConfig.PageItem,
    preItem: AdminPageItemConfig,
    onInvalidColor: (color: string) => void,
): void {
    if ('native' in item) {
        return;
    }
    const { trueColor2, falseColor2 } = knobPageItemFields(preItem);
    const onColor2 = hexToScriptColor(trueColor2, onInvalidColor);
    if (onColor2) {
        item.onColor2 = onColor2;
    }
    const offColor2 = hexToScriptColor(falseColor2, onInvalidColor);
    if (offColor2) {
        item.offColor2 = offColor2;
    }
}

/**
 * @param item a script item
 * @param preItem item of the admin: its icons for true / false
 */
function setItemIcons(item: ScriptConfig.PageItem, preItem: AdminPageItemConfig): void {
    if ('native' in item) {
        return;
    }
    item.icon = preItem.trueIcon || undefined;
    item.icon2 = preItem.falseIcon || undefined;
}

/**
 * cardThermo2: the heat circuit the admin item belongs to (`filter`, 0-based, undefined = every circuit), for
 * every kind of item - state, navigation, raw and empty items as well. The config manager hands it on to the
 * runtime item.
 *
 * A raw item keeps a filter of its own when the admin item has none.
 *
 * @param item the script item
 * @param preItem item of the admin
 * @returns the script item
 */
function withHeatCircuit(item: ScriptConfig.PageItem, preItem: AdminPageItemConfig): ScriptConfig.PageItem {
    if (typeof preItem.filter === 'number') {
        item.filter = preItem.filter;
    }
    return item;
}
