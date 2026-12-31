import {
    isKnobImageSetting,
    isKnobModel,
    knobPanelConfig,
    type KnobImageSetting,
    type KnobPanelConfig,
} from '../../src/lib/types/knob';
import {
    ALL_PANELS_SPECIAL_ID,
    isPageLinkEntry,
    type AdminPanelConfig,
    type NavigationAssignmentList,
    type PageConfigEntry,
    type ScreensaverEntry,
    type ScreensaverItemConfig,
} from '../../src/lib/types/adminShareConfig';

/**
 * What the admin does differently for the panel model `knob` (Sonoff NSKnob). Pure functions without React.
 *
 * The section "names of the adapter" holds everything the adapter has to know as well and that is not part of the
 * shared types yet - field names and a sendTo command, each of them only here.
 */

// ---------------------------------------------------------------------------------------------------------------
// names of the adapter

/**
 * Fields with the second color (upper end) of an icon, `#rrggbb`, next to the field with the first one: page item
 * (AdminPageItemConfig) and screensaver item (ScreensaverItemConfig).
 */
export const KNOB_SECOND_COLOR_FIELDS = {
    trueColor: 'trueColor2',
    falseColor: 'falseColor2',
    colorOn: 'colorOn2',
    colorOff: 'colorOff2',
} as const;
/** field with the first color of an icon */
export type KnobColorField = keyof typeof KNOB_SECOND_COLOR_FIELDS;
/** field with the second color of an icon */
export type KnobSecondColorField = (typeof KNOB_SECOND_COLOR_FIELDS)[KnobColorField];

/**
 * Field with the picture in the middle of the screensaver (KnobImageSetting), missing = weather picture. It belongs to
 * the screensaver entry and not to the favorit item: the current weather of the weather adapter has no item.
 */
export const KNOB_IMAGE_SETTING_FIELD = 'knobImage';

/**
 * Field of the settings of a knob (`panels[].knob`): true = the knob never goes to the screensaver by itself, the page
 * stays and is dimmed. Missing = false.
 */
export const KNOB_MANUAL_SCREENSAVER_FIELD = 'manualScreensaver';

/**
 * sendTo command before the setup of a knob: `{ tasmotaIP, model: 'knob' }`, answer `{}` or `{ error: <i18n key> }`.
 * The adapter reads `Status 2` and refuses a device without the knob image. An adapter that cannot set up a knob does
 * not know the command and answers {@link UNKNOWN_COMMAND_ERROR} - the NSPanel template never reaches the device.
 */
export const KNOB_INIT_CHECK_COMMAND = 'knobInitCheck';
/** answer of the adapter to a command it does not know */
const UNKNOWN_COMMAND_ERROR = 'sendToAnyError';

// ---------------------------------------------------------------------------------------------------------------
// fields that are not part of the shared types yet

/**
 * @param target object of the configuration
 * @param field name of the field
 */
function readField(target: object, field: string): unknown {
    return Reflect.get(target, field);
}

/**
 * @param target object of the configuration, stays unchanged
 * @param field name of the field
 * @param value new value, undefined removes the field
 * @returns a copy with the field
 */
function withField<T extends object>(target: T, field: string, value: unknown): T {
    const out = { ...target };
    if (value === undefined) {
        Reflect.deleteProperty(out, field);
    } else {
        Reflect.set(out, field, value);
    }
    return out;
}

/**
 * The second color of an icon.
 *
 * @param item page item or screensaver item
 * @param field field with the first color
 * @returns `#rrggbb`, '' = the icon has one color
 */
export function knobSecondColor(item: object | null | undefined, field: KnobColorField): string {
    const value = item ? readField(item, KNOB_SECOND_COLOR_FIELDS[field]) : undefined;
    return typeof value === 'string' ? value : '';
}

/**
 * @param item page item or screensaver item, stays unchanged
 * @param field field with the first color
 * @param color second color, '' removes it
 * @returns a copy of the item
 */
export function withKnobSecondColor<T extends object>(item: T, field: KnobColorField, color: string): T {
    return withField(item, KNOB_SECOND_COLOR_FIELDS[field], color === '' ? undefined : color);
}

/**
 * Removes the second color of an icon - where the first one is dropped as well.
 *
 * @param item page item or screensaver item, is changed
 * @param field field with the first color
 */
export function dropKnobSecondColor(item: object, field: KnobColorField): void {
    Reflect.deleteProperty(item, KNOB_SECOND_COLOR_FIELDS[field]);
}

/**
 * The picture in the middle of the screensaver.
 *
 * @param entry screensaver
 * @returns `none`, the id of an own picture or undefined for the weather picture
 */
export function knobImageOf(entry: ScreensaverEntry): KnobImageSetting | undefined {
    const value = readField(entry, KNOB_IMAGE_SETTING_FIELD);
    return isKnobImageSetting(value) ? value : undefined;
}

/**
 * @param entry screensaver, stays unchanged
 * @param image picture, undefined = weather picture
 * @returns a copy of the screensaver
 */
export function withKnobImage(entry: ScreensaverEntry, image: KnobImageSetting | undefined): ScreensaverEntry {
    return withField(entry, KNOB_IMAGE_SETTING_FIELD, image);
}

// ---------------------------------------------------------------------------------------------------------------
// panels

/**
 * @param panels configured panels
 * @returns true if one of them is a real knob - only those load pictures from the adapter
 */
export function hasHardwareKnob(panels: readonly { model?: string; kind?: string }[]): boolean {
    return panels.some(p => p && p.kind !== 'web' && isKnobModel(p.model));
}

/**
 * @param config `knob` of the panel table entry
 * @returns true if the screensaver is only opened by hand
 */
export function knobManualScreensaver(config: Partial<KnobPanelConfig> | null | undefined): boolean {
    return !!config && readField(config, KNOB_MANUAL_SCREENSAVER_FIELD) === true;
}

/**
 * @param config settings of a knob, stay unchanged
 * @param manual true = the screensaver is only opened by hand, false removes the field
 * @returns a copy of the settings
 */
export function withKnobManualScreensaver(config: KnobPanelConfig, manual: boolean): KnobPanelConfig {
    return withField(config, KNOB_MANUAL_SCREENSAVER_FIELD, manual ? true : undefined);
}

/**
 * The complete settings of a knob: `knobPanelConfig` with the field it does not know yet.
 *
 * @param config `knob` of the panel table entry
 * @returns settings with the defaults for missing values
 */
export function knobSettingsOf(config: Partial<KnobPanelConfig> | null | undefined): KnobPanelConfig {
    return withKnobManualScreensaver(knobPanelConfig(config), knobManualScreensaver(config));
}

/**
 * Seconds of the focus timeout from the text of the input field.
 *
 * @param text input
 * @returns whole seconds, 0 = never; undefined for anything else
 */
export function parseFocusTimeout(text: string): number | undefined {
    const trimmed = text.trim();
    return /^\d{1,5}$/.test(trimmed) ? knobPanelConfig({ focusTimeout: Number(trimmed) }).focusTimeout : undefined;
}

/**
 * The panels a page is shown on: "all panels" without the ones excluded by an own row without navigation.
 *
 * @param assignment assignment of the page
 * @param panels configured panels
 * @returns the panels
 */
export function assignedPanels(
    assignment: NavigationAssignmentList | undefined,
    panels: readonly AdminPanelConfig[],
): AdminPanelConfig[] {
    const rows = assignment ?? [];
    if (rows.some(a => a.topic === ALL_PANELS_SPECIAL_ID)) {
        const excluded = rows.filter(a => !a.navigation).map(a => a.topic);
        return panels.filter(p => !!p.topic && !excluded.includes(p.topic));
    }
    return panels.filter(p => !!p.topic && rows.some(a => a.topic === p.topic));
}

// ---------------------------------------------------------------------------------------------------------------
// pages

/**
 * What a knob does with a page: `full` = shows it, `list` = a list card the admin does not offer for a knob,
 * `placeholder` = only a page with a hint.
 */
export type KnobCardSupport = 'full' | 'list' | 'placeholder';

/**
 * @param card card of a page, with a page link the one of its target
 * @returns what a knob does with it
 */
export function knobCardSupport(card: string): KnobCardSupport {
    switch (card) {
        case 'cardGrid':
        case 'cardGrid2':
        case 'cardGrid3':
        case 'cardThermo2':
            return 'full';
        case 'cardEntities':
        case 'cardSchedule':
            return 'list';
        default:
            return 'placeholder';
    }
}

/**
 * What a knob does with a page of the configuration.
 *
 * @param entry the page
 * @param entries all pages, for the target of a page link
 * @returns undefined for a link without target (it has a warning of its own)
 */
export function knobPageSupport(
    entry: PageConfigEntry,
    entries: readonly PageConfigEntry[],
): KnobCardSupport | undefined {
    if (!isPageLinkEntry(entry)) {
        return knobCardSupport(entry.card);
    }
    const target = entries.find(e => e && e.uniqueName === entry.target);
    return target && !isPageLinkEntry(target) ? knobCardSupport(target.card) : undefined;
}

/** a page a knob does not show as it is */
export interface KnobPageIssue {
    support: Exclude<KnobCardSupport, 'full'>;
    /** names of the knobs it is assigned to */
    panels: string[];
}

/**
 * Whether a page is assigned to a knob that cannot show it.
 *
 * @param entry the page
 * @param entries all pages
 * @param panels configured panels
 * @returns the issue, undefined if there is none
 */
export function knobPageIssue(
    entry: PageConfigEntry,
    entries: readonly PageConfigEntry[],
    panels: readonly AdminPanelConfig[],
): KnobPageIssue | undefined {
    const support = knobPageSupport(entry, entries);
    if (support === undefined || support === 'full') {
        return undefined;
    }
    const knobs = assignedPanels(entry.navigationAssignment, panels).filter(p => isKnobModel(p.model));
    return knobs.length ? { support, panels: knobs.map(p => p.name || p.topic || '') } : undefined;
}

/**
 * The text of an issue.
 *
 * @param support what the knob does with the page
 * @returns i18n key, `%s` = names of the knobs
 */
export function knobPageIssueKey(support: KnobPageIssue['support']): string {
    return support === 'list' ? 'knob_page_list' : 'knob_page_placeholder';
}

// ---------------------------------------------------------------------------------------------------------------
// page items

/** roles whose page item is a shutter, selection or timer popup: a press does nothing as long as the popup is missing */
const KNOB_POPUP_ONLY_ROLES: readonly string[] = ['blind', 'gate', 'lock', 'select', 'level.timer'];
/** roles whose press works, but whose popup (fan, slider) is missing */
const KNOB_PRESS_ONLY_ROLES: readonly string[] = ['level.mode.fan', 'volume', 'slider'];

/**
 * The hint for a page item whose popup a knob does not have.
 *
 * @param role role of the channel
 * @returns i18n key, undefined if the item works
 */
export function knobItemHintKey(role: string | null | undefined): string | undefined {
    if (!role) {
        return undefined;
    }
    if (KNOB_POPUP_ONLY_ROLES.includes(role)) {
        return 'knob_item_noPopup';
    }
    return KNOB_PRESS_ONLY_ROLES.includes(role) ? 'knob_item_pressOnly' : undefined;
}

/** fields of a raw script element with an action of a tap or a long press */
const SCRIPT_ACTION_FIELD = /^ScreensaverEntity(Button|Switch|Cycle|NaviToPage|LongPress)/;

/**
 * Whether a screensaver item brings along a tap action or a long press - its own fields or the raw script element.
 *
 * @param item the item
 */
export function hasScreensaverAction(item: Pick<ScreensaverItemConfig, 'action' | 'longPress' | 'raw'>): boolean {
    if (item.raw) {
        return Object.entries(item.raw.config).some(([field, value]) => !!value && SCRIPT_ACTION_FIELD.test(field));
    }
    return !!item.action || !!item.longPress;
}

// ---------------------------------------------------------------------------------------------------------------
// setup and maintenance

/**
 * @param answer answer to {@link KNOB_INIT_CHECK_COMMAND}
 * @returns true if the adapter does not know the command, so it cannot set up a knob
 */
export function isKnobSetupUnknown(answer: unknown): boolean {
    return !!answer && typeof answer === 'object' && 'error' in answer && answer.error === UNKNOWN_COMMAND_ERROR;
}

/** what the maintenance needs of a row of the adapter (`refreshMaintainTable`) */
export interface KnobMaintainRow {
    _noBerry?: boolean;
    _isEmulator?: boolean;
    _check_tasmota?: boolean;
    _check_tft?: boolean;
}

/**
 * Whether the adapter knows that the panel is a knob: it reports a real panel without Berry driver. An older adapter
 * takes it for an NSPanel and has no image for it, so the update stays locked.
 *
 * @param row row of the maintain table
 * @returns true if the update can be offered
 */
export function canUpdateKnob(row: KnobMaintainRow): boolean {
    return row._noBerry === true && row._isEmulator !== true;
}

/**
 * One image brings both versions, so its button is highlighted when one of them differs.
 *
 * @param row row of the maintain table
 */
export function knobUpdatePending(row: KnobMaintainRow): boolean {
    return row._check_tft === true || row._check_tasmota === true;
}
