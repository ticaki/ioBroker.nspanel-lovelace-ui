import {
    ALL_PANELS_SPECIAL_ID,
    isAlexaTimerConfig,
    isHmiTextSize,
    isIconColorScaleElement,
    isRawItemObject,
    normalizeChannelId,
    screensaverItemFields,
    screensaverWeatherItemKeys,
    screensaverWeatherKeyOf,
    type AdminPageItemConfig,
    type AdminPanelConfig,
    type PageItemTemplateInfo,
    type ScreensaverArea,
    type ScreensaverItemConfig,
    type ScreensaverWeatherItemKey,
} from '../../src/lib/types/adminShareConfig';
import { Color } from '../../src/lib/const/Color';
import { isDateFormatOptions } from './dateFormatOptions';
import { KNOB_SECOND_COLOR_FIELDS, type KnobSecondColorField } from './knobAdmin';
import { devicePageConfigOf, isDeviceDetailsConfig } from '../../src/lib/types/deviceDetails';
import { isEnumListAdminConfig } from '../../src/lib/types/enumList';

/**
 * Export / import of ONE item (screensaver item dialog and page item dialog) as JSON file: the envelope, the check of
 * a file and the suggested file name. Pure functions, the buttons are in components/ItemTransferButtons.
 */

/** format marker of an exported item */
export const ITEM_TRANSFER_FORMAT = 'nspanel-lovelace-ui.item';
/** version of the file format, raised on incompatible changes */
export const ITEM_TRANSFER_VERSION = 1;

/** a page item without the fields that belong to its place: the internal id and the heat circuit of cardThermo2 */
export type PageItemTransfer = Omit<AdminPageItemConfig, 'itemId' | 'filter'>;

type ItemTransferHead = { format: typeof ITEM_TRANSFER_FORMAT; version: number };

/** the file of an exported item */
export type ItemTransferFile =
    | (ItemTransferHead & { kind: 'screensaverItem'; area: ScreensaverArea; item: ScreensaverItemConfig })
    | (ItemTransferHead & { kind: 'pageItem'; item: PageItemTransfer });

/** why a file cannot be imported: translation key and what its %s stand for */
export type ItemTransferError =
    | { key: 'importErrorJson' | 'importErrorVersion' | 'importErrorStructure'; detail: string }
    | {
          key:
              | 'itemTransfer_errorFormat'
              | 'itemTransfer_errorIsPageItem'
              | 'itemTransfer_errorIsScreensaverItem'
              | 'itemTransfer_errorWeatherArea'
              | 'itemTransfer_errorWeatherInList';
      }
    | { key: 'itemTransfer_errorTemplateArea'; template: string; area: ScreensaverArea };

export type ItemTransferResult<T> = { ok: true; item: T } | { ok: false; error: ItemTransferError };

type Check = (value: unknown) => boolean;

const isString: Check = value => typeof value === 'string';
const isBoolean: Check = value => typeof value === 'boolean';
const isNumber: Check = value => typeof value === 'number' && Number.isFinite(value);
const isStringList: Check = value => Array.isArray(value) && value.every(isString);
const oneOf =
    (...values: string[]): Check =>
    value =>
        typeof value === 'string' && values.includes(value);
/**
 * @param check the check of the value
 * @returns a check that takes a missing value as well
 */
const optional =
    (check: Check): Check =>
    value =>
        value === undefined || check(value);

const isColorScale: Check = value =>
    isRawItemObject(value) &&
    isIconColorScaleElement(value) &&
    (value.color_best === undefined || Color.isRGB(value.color_best));

const isPageItemScale: Check = value =>
    isColorScale(value) ||
    (isRawItemObject(value) &&
        isNumber(value.valIcon_min) &&
        isNumber(value.valIcon_max) &&
        optional(isNumber)(value.valIcon_best));

const isChannelValue: Check = value =>
    isRawItemObject(value) &&
    isString(value.valueStateId) &&
    optional(isString)(value.unit) &&
    optional(isString)(value.prefix) &&
    optional(isString)(value.suffix) &&
    (value.dateFormat === undefined ||
        value.dateFormat === '' ||
        (isRawItemObject(value.dateFormat) &&
            isString(value.dateFormat.local) &&
            isDateFormatOptions(value.dateFormat.format)));

const isDevice: Check = value =>
    isDeviceDetailsConfig(value) &&
    optional(oneOf('state', 'none', 'navigation', 'popup', 'devicePage'))(value.shortPress) &&
    optional(oneOf('details', 'devicePage'))(value.longPress) &&
    optional(isRawItemObject)(value.devicePage);

/** the second colors of a page item for a knob, not part of its type yet */
const knobPageItemFields = {
    [KNOB_SECOND_COLOR_FIELDS.trueColor]: isString,
    [KNOB_SECOND_COLOR_FIELDS.falseColor]: isString,
};

/** the second colors of a screensaver item for a knob, not part of its type yet */
const knobScreensaverItemChecks = {
    [KNOB_SECOND_COLOR_FIELDS.colorOn]: isString,
    [KNOB_SECOND_COLOR_FIELDS.colorOff]: isString,
};

/** the fields of a page item the file may hold, the ones of its place are left out */
const pageItemFields: Record<Exclude<keyof PageItemTransfer, KnobSecondColorField>, Check> = {
    ...knobPageItemFields,
    channelId: isChannelValue,
    role: isString,
    name: isString,
    isNavigation: isBoolean,
    type: isString,
    targetPage: isString,
    targetPageLongPress: isString,
    longPress: isString,
    trueIcon: isString,
    trueColor: isString,
    falseIcon: isString,
    falseColor: isString,
    useValue: isBoolean,
    textSize: isHmiTextSize,
    scale: isPageItemScale,
    valueEntry: isChannelValue,
    inSel_Alias: isString,
    modeList: isStringList,
    useNative: isBoolean,
    nativeFormat: oneOf('script', 'native'),
    native: isRawItemObject,
    useValueConditions: isString,
    minValue: isNumber,
    maxValue: isNumber,
    secondRow: isString,
    useScreensaverTimer: isBoolean,
    alexaTimer: isAlexaTimerConfig,
    enumList: isEnumListAdminConfig,
    minValueBrightness: isNumber,
    maxValueBrightness: isNumber,
    minValueColorTemp: isNumber,
    maxValueColorTemp: isNumber,
    colormode: isBoolean,
    device: isDevice,
};

const screensaverItemChecks: Record<Exclude<keyof ScreensaverItemConfig, KnobSecondColorField>, Check> = {
    ...knobScreensaverItemChecks,
    state: isString,
    template: isString,
    headline: isString,
    iconOn: isString,
    iconOff: isString,
    iconSelect: value =>
        Array.isArray(value) &&
        value.every(entry => isRawItemObject(entry) && isNumber(entry.value) && isString(entry.icon)),
    colorOn: isString,
    colorOff: isString,
    colorScale: isColorScale,
    colorState: isString,
    unit: isString,
    factor: isNumber,
    decimals: isNumber,
    dateFormat: isDateFormatOptions,
    textOn: isString,
    textOff: isString,
    action: value =>
        isRawItemObject(value) &&
        oneOf('button', 'switch', 'cycle', 'navigate')(value.kind) &&
        optional(isString)(value.state) &&
        optional(isString)(value.page) &&
        optional(isStringList)(value.values),
    longPress: value =>
        isRawItemObject(value) &&
        oneOf('button', 'switch', 'navigate', 'popup', 'trigger')(value.kind) &&
        optional(isString)(value.state) &&
        optional(isString)(value.page),
    readOptions: value => isRawItemObject(value) && Object.values(value).every(v => isString(v) || isNumber(v)),
    enabled: isString,
    visibleCondition: isString,
    fillIfBelowMin: isBoolean,
    pinned: isBoolean,
    iconTextSize: isHmiTextSize,
    showText: isBoolean,
    weather: oneOf(...screensaverWeatherItemKeys),
    raw: value => isRawItemObject(value) && oneOf('script', 'native')(value.format) && isRawItemObject(value.config),
};

/**
 * The known fields of an item, a field that is null counts as missing.
 *
 * @param item the item of the file
 * @param fields the known fields
 * @returns the item without other fields
 */
function pickFields(item: Record<string, unknown>, fields: Record<string, Check>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(fields)) {
        if (Object.hasOwn(item, key) && item[key] !== null && item[key] !== undefined) {
            out[key] = item[key];
        }
    }
    return out;
}

/**
 * @param item the fields of an item
 * @param fields the known fields
 * @param required the field that must not be missing
 * @returns the field with the wrong form, undefined when all are fine
 */
function wrongField(
    item: Record<string, unknown>,
    fields: Record<string, Check>,
    required: string,
): string | undefined {
    if (!(required in item)) {
        return required;
    }
    return Object.keys(item).find(key => !fields[key]?.(item[key]));
}

function isPageItem(item: Record<string, unknown>): item is Record<string, unknown> & PageItemTransfer {
    return wrongField(item, pageItemFields, 'channelId') === undefined;
}

function isScreensaverItem(item: Record<string, unknown>): item is Record<string, unknown> & ScreensaverItemConfig {
    return wrongField(item, screensaverItemChecks, 'state') === undefined;
}

const isArea = (value: unknown): value is ScreensaverArea =>
    oneOf('favorit', 'alternate', 'left', 'bottom', 'indicator')(value);

type Envelope = { item: Record<string, unknown> } & (
    | { kind: 'pageItem' }
    | { kind: 'screensaverItem'; area: ScreensaverArea }
);

/**
 * The envelope of a file, its item is not checked yet.
 *
 * @param text content of the file
 */
function parseEnvelope(text: string): ItemTransferResult<Envelope> {
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch (e) {
        return { ok: false, error: { key: 'importErrorJson', detail: e instanceof Error ? e.message : String(e) } };
    }
    if (!isRawItemObject(json) || json.format !== ITEM_TRANSFER_FORMAT) {
        return { ok: false, error: { key: 'itemTransfer_errorFormat' } };
    }
    const { version, kind, area, item } = json;
    const structure = (detail: string): { ok: false; error: ItemTransferError } => ({
        ok: false,
        error: { key: 'importErrorStructure', detail },
    });
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
        return structure('version');
    }
    if (version > ITEM_TRANSFER_VERSION) {
        return { ok: false, error: { key: 'importErrorVersion', detail: String(version) } };
    }
    if (kind !== 'pageItem' && kind !== 'screensaverItem') {
        return structure('kind');
    }
    if (!isRawItemObject(item)) {
        return structure('item');
    }
    if (kind === 'pageItem') {
        return { ok: true, item: { kind, item } };
    }
    return isArea(area) ? { ok: true, item: { kind, area, item } } : structure('area');
}

/**
 * Checks a file for the page item dialog. The fields of the place (internal id, heat circuit) are never taken from it.
 *
 * @param text content of the file
 * @returns the item or why it cannot be imported
 */
export function parsePageItemFile(text: string): ItemTransferResult<PageItemTransfer> {
    const parsed = parseEnvelope(text);
    if (!parsed.ok) {
        return parsed;
    }
    if (parsed.item.kind !== 'pageItem') {
        return { ok: false, error: { key: 'itemTransfer_errorIsScreensaverItem' } };
    }
    const item = pickFields(parsed.item.item, pageItemFields);
    if (item.useNative === true) {
        // raw mode: an unfinished device of the standard fields is dropped like on opening the item
        if (!isDeviceDetailsConfig(item.device)) {
            delete item.device;
        }
        if (item.native === undefined) {
            return { ok: false, error: { key: 'importErrorStructure', detail: 'item.native' } };
        }
    }
    if (!isPageItem(item)) {
        const field = wrongField(item, pageItemFields, 'channelId') ?? '';
        return { ok: false, error: { key: 'importErrorStructure', detail: `item.${field}` } };
    }
    const out: PageItemTransfer = { ...item, channelId: normalizeChannelId(item.channelId) };
    if (item.valueEntry) {
        out.valueEntry = normalizeChannelId(item.valueEntry);
    }
    if (item.device) {
        const { devicePage, ...device } = item.device;
        const page = devicePageConfigOf(devicePage);
        out.device = page ? { ...device, devicePage: page } : device;
    }
    return { ok: true, item: out };
}

/** a screensaver item of a file and the area it was exported from */
export type ScreensaverItemTransfer = { item: ScreensaverItemConfig; from: ScreensaverArea };

/**
 * An item for another area: the fields that area does not have are left out, for every kind of item (state, template,
 * raw data).
 *
 * @param item the item
 * @param area the area it goes to
 * @returns the item
 */
function itemForArea(item: ScreensaverItemConfig, area: ScreensaverArea): ScreensaverItemConfig {
    const out = { ...item };
    const fields = screensaverItemFields(area, item.showText === true);
    // an indicator with the text below the icon keeps its own text (stored in headline; a template ignores it)
    if (!fields.headline && !(area === 'indicator' && item.showText === true)) {
        delete out.headline;
    }
    if (!fields.value) {
        delete out.unit;
        delete out.factor;
        delete out.decimals;
        delete out.dateFormat;
    }
    if (!fields.text) {
        delete out.textOn;
        delete out.textOff;
    }
    if (!fields.action) {
        delete out.action;
        delete out.longPress;
    }
    if (area !== 'indicator' && area !== 'bottom') {
        delete out.pinned;
    }
    if (area !== 'indicator') {
        delete out.iconTextSize;
        delete out.showText;
    }
    return out;
}

/**
 * Checks a file for the screensaver item dialog. An item of another area fits as well, without the fields this area
 * does not have - only a template that is known not to be made for the area is refused.
 *
 * A weather item fits the bottom area only, and only while its key is not in the list yet (it is skipped then).
 *
 * @param text content of the file
 * @param area area of the open place
 * @param templates templates of the adapter, undefined while unknown (adapter offline)
 * @param weatherInList keys of the weather items in the bottom list (other places than the open one)
 * @returns the item or why it cannot be imported
 */
export function parseScreensaverItemFile(
    text: string,
    area: ScreensaverArea,
    templates: readonly PageItemTemplateInfo[] | undefined,
    weatherInList: readonly ScreensaverWeatherItemKey[] = [],
): ItemTransferResult<ScreensaverItemTransfer> {
    const parsed = parseEnvelope(text);
    if (!parsed.ok) {
        return parsed;
    }
    if (parsed.item.kind !== 'screensaverItem') {
        return { ok: false, error: { key: 'itemTransfer_errorIsPageItem' } };
    }
    const from = parsed.item.area;
    const item = pickFields(parsed.item.item, screensaverItemChecks);
    if (!isScreensaverItem(item)) {
        const field = wrongField(item, screensaverItemChecks, 'state') ?? '';
        return { ok: false, error: { key: 'importErrorStructure', detail: `item.${field}` } };
    }
    const weather = screensaverWeatherKeyOf(item);
    if (weather) {
        if (area !== 'bottom') {
            return { ok: false, error: { key: 'itemTransfer_errorWeatherArea' } };
        }
        if (weatherInList.includes(weather)) {
            return { ok: false, error: { key: 'itemTransfer_errorWeatherInList' } };
        }
        // nothing else counts on a weather item
        return { ok: true, item: { item: { state: '', weather }, from } };
    }
    const template = item.raw ? undefined : templates?.find(t => t.name === item.template);
    if (template && !template.areas.includes(area)) {
        return {
            ok: false,
            error: { key: 'itemTransfer_errorTemplateArea', template: template.label ?? template.name, area },
        };
    }
    return { ok: true, item: { item: from === area ? item : itemForArea(item, area), from } };
}

/** what the state of a screensaver item holds, as the item dialog knows it */
export type ScreensaverStateKind = 'unknown' | 'boolean' | 'number' | 'date' | 'other';

/** the fields the missing hint can name */
export type ScreensaverMissingField = Extract<
    keyof ScreensaverItemConfig,
    'headline' | 'unit' | 'factor' | 'decimals' | 'dateFormat' | 'textOn' | 'textOff' | 'action' | 'longPress'
>;

/**
 * The fields the dialog offers for an imported item that the area it comes from does not have, as long as the item
 * does not bring them along. Only a state item has these fields, and only the ones that fit its state.
 *
 * @param item the item in the dialog
 * @param from the area it was exported from
 * @param area the area it was imported into
 * @param kind what its state holds, `unknown` = not known yet
 * @returns the fields
 */
export function missingScreensaverFields(
    item: ScreensaverItemConfig,
    from: ScreensaverArea,
    area: ScreensaverArea,
    kind: ScreensaverStateKind,
): ScreensaverMissingField[] {
    if (item.raw || item.template || kind === 'unknown') {
        return [];
    }
    const source = screensaverItemFields(from);
    const target = screensaverItemFields(area);
    const fields: ScreensaverMissingField[] = [];
    if (target.headline && !source.headline) {
        fields.push('headline');
    }
    if (target.value && !source.value) {
        if (kind === 'number') {
            fields.push('unit', 'factor', 'decimals');
        } else if (kind === 'date') {
            fields.push('dateFormat');
        }
    }
    if (target.text && !source.text && kind === 'boolean') {
        fields.push('textOn', 'textOff');
    }
    if (target.action && !source.action) {
        fields.push('action', 'longPress');
    }
    // an empty unit is a value of its own: no unit instead of the one of the state
    return fields.filter(field => item[field] === undefined || (field !== 'unit' && item[field] === ''));
}

/**
 * @param item the item in the dialog
 * @returns true when nothing was entered yet
 */
export function isEmptyScreensaverItem(item: ScreensaverItemConfig): boolean {
    return !Object.values(item).some(value => value !== undefined && value !== '');
}

/**
 * @param item what the page editor opens the item dialog with
 * @returns true for a place without item: nothing, or only the heat circuit cardThermo2 presets for a new item
 */
export function isFreePageItem(item: Partial<AdminPageItemConfig> | undefined): boolean {
    return !item || Object.entries(item).every(([key, value]) => key === 'filter' || value === undefined);
}

/**
 * @param item the item as it would be saved
 * @returns the file of a page item, without the fields of its place
 */
export function pageItemFile(item: AdminPageItemConfig): ItemTransferFile {
    const { itemId: _itemId, filter: _filter, ...rest } = item;
    return { format: ITEM_TRANSFER_FORMAT, version: ITEM_TRANSFER_VERSION, kind: 'pageItem', item: rest };
}

/**
 * @param item the item as it would be saved
 * @param area its area
 * @returns the file of a screensaver item
 */
export function screensaverItemFile(item: ScreensaverItemConfig, area: ScreensaverArea): ItemTransferFile {
    return { format: ITEM_TRANSFER_FORMAT, version: ITEM_TRANSFER_VERSION, kind: 'screensaverItem', area, item };
}

/**
 * The message of an error.
 *
 * @param error the error
 * @param t the translation
 */
export function itemTransferErrorText(error: ItemTransferError, t: (key: string) => string): string {
    const text = t(error.key);
    if (error.key === 'itemTransfer_errorTemplateArea') {
        return text.replace('%s', () => t(error.template)).replace('%s', () => t(`screensaver_area_${error.area}`));
    }
    return 'detail' in error ? text.replace('%s', () => error.detail) : text;
}

/**
 * The panel part of the file name.
 *
 * @param topics topics of the assigned panels in their order
 * @param panels the configured panels
 * @returns `all` when assigned to all panels, the name of the only panel, `multiple` for several panels and
 * `unassigned` for none - fixed texts, not translated
 */
export function assignedPanelName(topics: readonly string[], panels: readonly AdminPanelConfig[]): string {
    if (topics.includes(ALL_PANELS_SPECIAL_ID)) {
        return 'all';
    }
    if (topics.length === 0) {
        return 'unassigned';
    }
    if (new Set(topics).size > 1) {
        return 'multiple';
    }
    return panels.find(p => p?.topic === topics[0])?.name ?? '';
}

/**
 * The suggested file name `<panel>-<uniqueName>-<place>.json`, every part reduced to letters, digits, `_` and `-`.
 *
 * @param panelName name of the panel, '' = left out
 * @param uniqueName name of the page / screensaver
 * @param place place of the item, e.g. `4` or `indicator4`
 */
export function itemTransferFileName(panelName: string, uniqueName: string, place: string): string {
    const parts = [panelName, uniqueName, place].map(part =>
        part
            .normalize('NFC')
            .replace(/[^\p{L}\p{N}_-]+/gu, '_')
            .replace(/^_+|_+$/g, ''),
    );
    return `${parts.filter(part => part !== '').join('-')}.json`;
}
