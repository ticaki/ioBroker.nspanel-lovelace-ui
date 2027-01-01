import type { ScreensaverItemConfig, ScreensaverItemSource } from '../../src/lib/types/adminShareConfig';
import type { ScreensaverStateKind } from './itemTransfer';

/**
 * The item the screensaver item dialog stores, built from its fields - pure logic without React, so it can be tested.
 */

/** where the color of an item comes from */
export type ScreensaverColorMode = 'fixed' | 'scale' | 'state';

/** what the dialog was opened (or an import loaded) with */
export interface LoadedScreensaverItem {
    state: string;
    source: ScreensaverItemSource;
    colorMode: ScreensaverColorMode;
    /** what the state of the loaded item holds, `unknown` until its object was read (or when it does not exist) */
    kind: ScreensaverStateKind;
}

export interface ScreensaverItemBuildInput {
    draft: ScreensaverItemConfig;
    source: ScreensaverItemSource;
    colorMode: ScreensaverColorMode;
    kind: ScreensaverStateKind;
    /** null = a new item, all of its fields were entered in the dialog */
    loaded: LoadedScreensaverItem | null;
    /**
     * what the state holds whose value is shown, when it is not the item's state (indicator with a state as text below
     * the icon) - the value fields (unit, factor, decimals, date format, on / off texts) follow it
     */
    valueKind?: ScreensaverStateKind;
    /** the template searches its states below an object */
    templateNeedsObject: boolean;
    /** the area has a tap action and a long press */
    actionsAllowed: boolean;
    actionComplete: boolean;
    longPressComplete: boolean;
}

/**
 * Where the color of a stored item comes from - as the adapter decides: a scale wins, a fixed color wins over the state.
 *
 * @param item the stored item
 * @returns the color mode
 */
export function screensaverColorMode(
    item: Pick<ScreensaverItemConfig, 'colorScale' | 'colorState' | 'colorOn'>,
): ScreensaverColorMode {
    return item.colorScale ? 'scale' : item.colorState && !item.colorOn ? 'state' : 'fixed';
}

/**
 * The item to store. The adapter evaluates more fields than the dialog shows for a kind of state (a migrated item may
 * use them), so a loaded item keeps all of its fields. Fields are only dropped for what was changed in the dialog: the
 * source, where the color comes from, or a state of another kind - and in a new item, where they are leftovers.
 *
 * @param input the fields of the dialog
 * @returns the item, null while the fields are incomplete (no state / no template)
 */
export function buildScreensaverItem(input: ScreensaverItemBuildInput): ScreensaverItemConfig | null {
    const { draft, source, colorMode, kind, loaded } = input;
    const out: ScreensaverItemConfig = { ...draft, state: (draft.state ?? '').trim() };
    delete out.raw;
    // an action without its state / page does nothing; where the area has none it is left as it is
    if (input.actionsAllowed && !input.actionComplete) {
        delete out.action;
    }
    if (input.actionsAllowed && !input.longPressComplete) {
        delete out.longPress;
    }
    if (source === 'template') {
        if (!out.template || (input.templateNeedsObject && !out.state)) {
            return null;
        }
        if (loaded?.source === 'template') {
            return out;
        }
        // the template brings icon, colors and texts - only what the script's template element knows is kept
        const kept: ScreensaverItemConfig = { state: out.state, template: out.template };
        if (out.enabled) {
            kept.enabled = out.enabled;
        }
        if (out.visibleCondition) {
            kept.visibleCondition = out.visibleCondition;
        }
        if (out.readOptions && Object.keys(out.readOptions).length > 0) {
            kept.readOptions = out.readOptions;
        }
        if (out.action) {
            kept.action = out.action;
        }
        if (out.longPress) {
            kept.longPress = out.longPress;
        }
        if (out.iconTextSize !== undefined) {
            kept.iconTextSize = out.iconTextSize;
        }
        if (out.pinned === true) {
            kept.pinned = true;
        }
        if (out.showText === true) {
            kept.showText = true;
        }
        // what turning does at the main icon of the analog clock is no part of the template
        if (out.knobRotate === 'set') {
            kept.knobRotate = 'set';
        }
        return kept;
    }
    if (!out.state) {
        return null;
    }
    if (loaded?.source !== 'state') {
        delete out.template;
        delete out.readOptions;
    }
    if (loaded?.source !== 'state' || loaded.colorMode !== colorMode) {
        switch (colorMode) {
            case 'scale':
                // colorOn / colorOff are the ends of the scale, empty = default color of the theme
                delete out.colorState;
                delete out.colorOn2;
                delete out.colorOff2;
                break;
            case 'state':
                delete out.colorOn;
                delete out.colorOff;
                delete out.colorOn2;
                delete out.colorOff2;
                delete out.colorScale;
                break;
            default:
                delete out.colorScale;
                delete out.colorState;
                if (kind !== 'boolean') {
                    delete out.colorOff;
                    delete out.colorOff2;
                }
        }
    }
    const newKind =
        kind !== 'unknown' && (loaded?.source !== 'state' || (loaded.kind !== 'unknown' && loaded.kind !== kind));
    if (newKind) {
        dropFieldsOfOtherKinds(out, kind, colorMode, input.valueKind ?? kind);
    }
    return out;
}

/**
 * Drops the fields the dialog does not show for the kind of the state.
 *
 * @param item the item, is changed
 * @param kind what its state holds
 * @param colorMode where its color comes from
 * @param valueKind what the state holds whose value is shown (the value fields follow it), default the item's state
 */
function dropFieldsOfOtherKinds(
    item: ScreensaverItemConfig,
    kind: ScreensaverStateKind,
    colorMode: ScreensaverColorMode,
    valueKind: ScreensaverStateKind = kind,
): void {
    if (kind !== 'boolean') {
        delete item.colorOff2;
        // a number has an icon for 0, and with a scale colorOff is the color of the lower end
        if (kind !== 'number') {
            delete item.iconOff;
        }
        if (kind !== 'number' || colorMode !== 'scale') {
            delete item.colorOff;
        }
    }
    if (valueKind !== 'boolean') {
        delete item.textOn;
        delete item.textOff;
    }
    if (kind !== 'number') {
        delete item.colorScale;
        delete item.iconSelect;
    }
    if (valueKind !== 'number') {
        delete item.unit;
        delete item.factor;
        delete item.decimals;
    }
    if (valueKind !== 'date') {
        delete item.dateFormat;
    }
}
