import {
    KNOB_CHART_MAX_BARS,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_PAGE_LIST_MAX_ENTRIES,
    isKnobCodeTooLong,
    isKnobImageSetting,
    isKnobImageSourceKind,
    isKnobLargeImageId,
    isKnobListCard,
    isKnobModel,
    isKnobOwnImageId,
    knobChartBarBlock,
    knobPanelConfig,
    type KnobImageSetting,
    type KnobLargeImageId,
    type KnobPanelConfig,
} from '../../src/lib/types/knob';
import {
    ALL_PANELS_SPECIAL_ID,
    isPageLinkEntry,
    type AdminPanelConfig,
    type NavigationAssignmentList,
    type NavigationMap,
    type NavigationMapEntry,
    type PageConfigEntry,
    type PanelListEntry,
    type ScreensaverEntry,
    type ScreensaverItemConfig,
    popupPageCard,
    screensaverTargetPage,
} from '../../src/lib/types/adminShareConfig';
import { applyNavigationOverlay, isNavigationApplied } from '../../src/lib/types/navigationEdit';

/**
 * What the admin does differently for the panel model `knob` (Sonoff NSKnob). Pure functions without React.
 */

/**
 * sendTo command before the setup of a knob: `{ tasmotaIP, model: 'knob' }`, answer `{}` or `{ error: <i18n key> }`.
 * The adapter reads `Status 2` and refuses a device without the knob image. An adapter that cannot set up a knob does
 * not know the command and answers {@link UNKNOWN_COMMAND_ERROR} - the NSPanel template never reaches the device.
 */
export const KNOB_INIT_CHECK_COMMAND = 'knobInitCheck';
/** answer of the adapter to a command it does not know */
const UNKNOWN_COMMAND_ERROR = 'sendToAnyError';

/**
 * The state with the acceleration of turning a value. The admin writes it directly, it is no part of the instance
 * configuration: the adapter sends a new value to the knob at once.
 *
 * @param namespace `<adapter>.<instance>`
 * @param panelId id of the panel (`native.panels[].id`)
 * @returns full id of the state
 */
export function knobAccelerationStateId(namespace: string, panelId: string): string {
    return `${namespace}.panels.${panelId}.cmd.knobAcceleration`;
}

/**
 * The state with the way a code is entered on the alarm page, written directly by the admin like the acceleration.
 *
 * @param namespace `<adapter>.<instance>`
 * @param panelId id of the panel (`native.panels[].id`)
 * @returns full id of the state
 */
export function knobAlarmInputStateId(namespace: string, panelId: string): string {
    return `${namespace}.panels.${panelId}.cmd.knobAlarmInput`;
}

// ---------------------------------------------------------------------------------------------------------------
// fields of the configuration only a knob has

/** field with the second color of an icon next to the field with the first one: page item and screensaver item */
export const KNOB_SECOND_COLOR_FIELDS = {
    trueColor: 'trueColor2',
    falseColor: 'falseColor2',
    colorOn: 'colorOn2',
    colorOff: 'colorOff2',
} as const;
/** field with the first color of an icon */
export type KnobColorField = keyof typeof KNOB_SECOND_COLOR_FIELDS;

/**
 * @param item page item or screensaver item, stays unchanged
 * @param field field with the first color
 * @param color second color, '' removes it
 * @returns a copy of the item
 */
export function withKnobSecondColor<
    F extends KnobColorField,
    T extends { [K in (typeof KNOB_SECOND_COLOR_FIELDS)[F]]?: string },
>(item: T, field: F, color: string): T {
    const out = { ...item };
    const second = KNOB_SECOND_COLOR_FIELDS[field];
    if (color === '') {
        Reflect.deleteProperty(out, second);
        return out;
    }
    return { ...out, [second]: color };
}

/**
 * The picture in the middle of the screensaver.
 *
 * @param entry screensaver
 * @returns `none`, the id of an own picture, `url` / `state` ({@link knobImageSourceOf}) or undefined for the weather
 *   picture (also for an invalid value)
 */
export function knobImageOf(entry: ScreensaverEntry): KnobImageSetting | undefined {
    return isKnobImageSetting(entry.knobImage) ? entry.knobImage : undefined;
}

/**
 * @param entry screensaver, stays unchanged
 * @param image picture, undefined = weather picture
 * @param large the same own picture in the size of the analog clock; it only belongs to an own picture and is dropped
 *   with every other choice
 * @returns a copy of the screensaver
 */
export function withKnobImage(
    entry: ScreensaverEntry,
    image: KnobImageSetting | undefined,
    large?: KnobLargeImageId,
): ScreensaverEntry {
    const out = { ...entry };
    if (image === undefined) {
        delete out.knobImage;
    } else {
        out.knobImage = image;
    }
    if (!isKnobImageSourceKind(image) || image !== entry.knobImage) {
        // an address is no state id and the other way round
        delete out.knobImageSource;
    }
    if (isKnobOwnImageId(image) && isKnobLargeImageId(large)) {
        out.knobImageLarge = large;
    } else {
        delete out.knobImageLarge;
    }
    return out;
}

/**
 * @param entry screensaver
 * @returns the own picture in the size of the analog clock, undefined without one (older upload) or without an own
 *   picture
 */
export function knobImageLargeOf(entry: ScreensaverEntry): KnobLargeImageId | undefined {
    return isKnobOwnImageId(knobImageOf(entry)) && isKnobLargeImageId(entry.knobImageLarge)
        ? entry.knobImageLarge
        : undefined;
}

/**
 * @param entry screensaver
 * @returns the address or the state id the picture comes from, '' without one
 */
export function knobImageSourceOf(entry: ScreensaverEntry): string {
    return isKnobImageSourceKind(entry.knobImage) && typeof entry.knobImageSource === 'string'
        ? entry.knobImageSource
        : '';
}

/**
 * @param entry screensaver whose picture is `url` or `state`, stays unchanged
 * @param source the address or the state id
 * @returns a copy of the screensaver
 */
export function withKnobImageSource(entry: ScreensaverEntry, source: string): ScreensaverEntry {
    return { ...entry, knobImageSource: source.trim() };
}

/**
 * What is wrong with the source of the picture.
 *
 * @param entry screensaver
 * @returns key of the text, undefined = nothing (also when the picture needs no source)
 */
export function knobImageSourceError(entry: ScreensaverEntry): string | undefined {
    const source = knobImageSourceOf(entry);
    if (entry.knobImage === 'url') {
        return /^https?:\/\/[^/]/i.test(source) ? undefined : 'knob_image_urlInvalid';
    }
    return entry.knobImage === 'state' && source === '' ? 'knob_image_stateMissing' : undefined;
}

/**
 * How many of the panels of a screensaver show it as analog clock (`knob.screensaver` of a knob).
 *
 * @param panels the panels the screensaver is assigned to
 * @returns `all` = every panel is a knob with the analog clock, `some` = at least one, `none` = no panel
 */
export function analogClockPanels(
    panels: readonly { model?: string; knob?: Partial<KnobPanelConfig> }[],
): 'all' | 'some' | 'none' {
    const analog = panels.filter(p => isKnobModel(p.model) && knobPanelConfig(p.knob).screensaver === 'analog');
    if (analog.length === 0) {
        return 'none';
    }
    return analog.length === panels.length ? 'all' : 'some';
}

/**
 * Whether turning the knob can set the state of a main icon itself: only a writable number or boolean.
 *
 * @param type common.type of the state, null / undefined = unknown
 * @param write common.write of the state
 */
export function knobRotateCanSet(type: string | null | undefined, write: boolean | undefined): boolean {
    return (type === 'number' || type === 'boolean') && write !== false;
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

/** What a knob does with a page: `full` = shows it, `placeholder` = only a page with a hint. */
export type KnobCardSupport = 'full' | 'placeholder';

/**
 * @param card card of a page, with a page link the one of its target
 * @returns what a knob does with it
 */
export function knobCardSupport(card: string): KnobCardSupport {
    switch (card) {
        case 'cardGrid':
        case 'cardGrid2':
        case 'cardGrid3':
        case 'cardEntities':
        case 'cardSchedule':
        case 'cardThermo2':
        case 'cardMedia':
        case 'cardChart':
        case 'cardLChart':
        case 'cardPChart':
        case 'cardAlarm':
        case 'cardQR':
        case popupPageCard:
            return 'full';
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
    const names = knobNamesOf(entry, panels);
    return names.length ? { support, panels: names } : undefined;
}

/**
 * @param entry a page
 * @param panels configured panels
 * @returns names of the knobs it is assigned to
 */
function knobNamesOf(entry: PageConfigEntry, panels: readonly AdminPanelConfig[]): string[] {
    return assignedPanels(entry.navigationAssignment, panels)
        .filter(p => isKnobModel(p.model))
        .map(p => p.name || p.topic || '');
}

/** i18n key of the text of an issue, `%s` = names of the knobs */
export const KNOB_PAGE_ISSUE_KEY = 'knob_page_placeholder';

/** PIN of an alarm or unlock page that stands for the service PIN of the instance */
const SERVICE_PIN = '-1';

/**
 * The knobs an alarm or unlock page is assigned to although its PIN is too long to be entered there. Only a hint, the
 * page can be stored.
 *
 * @param entry the page
 * @param entries all pages, for the target of a page link
 * @param panels configured panels
 * @param servicePin service PIN of the instance
 * @returns names of the knobs, empty = no issue
 */
export function knobCodeIssue(
    entry: PageConfigEntry,
    entries: readonly PageConfigEntry[],
    panels: readonly AdminPanelConfig[],
    servicePin: string,
): string[] {
    const page = isPageLinkEntry(entry) ? entries.find(e => e && e.uniqueName === entry.target) : entry;
    if (!page || isPageLinkEntry(page) || page.card !== 'cardAlarm') {
        return [];
    }
    const pin = String(page.pin ?? '');
    return isKnobCodeTooLong(pin === SERVICE_PIN ? servicePin : pin) ? knobNamesOf(entry, panels) : [];
}

/** i18n key of the text about a PIN that is too long, `%s` = largest number of digits, names of the knobs */
export const KNOB_CODE_ISSUE_KEY = 'knob_code_tooLong';

// ---------------------------------------------------------------------------------------------------------------
// page list: a level of the navigation is limited

/**
 * The longest page list a knob would get with this navigation, counted as the adapter builds it: a level = all pages
 * reached with next / prev alone, plus every other target of these pages once (page above, start page, screensaver).
 *
 * @param map navigation of a panel
 * @returns number of entries, 0 without a page
 */
export function knobPageListSize(map: NavigationMap): number {
    const pages = new Map(
        map.filter(e => e.nodeType !== 'stateRef' && e.page !== screensaverTargetPage).map(e => [e.page, e]),
    );
    let size = 0;
    for (const start of pages.values()) {
        const level = new Map([[start.page, start]]);
        const walk = (from: NavigationMapEntry | undefined, link: 'next' | 'prev'): NavigationMapEntry | undefined => {
            const target = pages.get(from?.[link] ?? '');
            return target && !level.has(target.page) ? target : undefined;
        };
        for (let next = walk(start, 'next'); next; next = walk(next, 'next')) {
            level.set(next.page, next);
        }
        let first = start;
        for (let prev = walk(first, 'prev'); prev; prev = walk(first, 'prev')) {
            level.set(prev.page, prev);
            first = prev;
        }
        const outside = new Set<string>();
        for (const entry of level.values()) {
            for (const target of [entry.next, entry.prev, entry.home, entry.parent]) {
                if (target && !level.has(target)) {
                    outside.add(target);
                }
            }
        }
        size = Math.max(size, level.size + outside.size);
    }
    return size;
}

/** the page of the editor with its assignment, saved or not */
export interface KnobEditedPage {
    /** `uniqueName` of the page */
    uniqueName: string;
    /** name of its node in the navigation, `main` for the start page */
    node: string;
    assignment: NavigationAssignmentList;
}

/**
 * The navigation of a panel with the unsaved assignment of one page: what the adapter would run after a restart, as
 * far as the admin can tell.
 *
 * @param map navigation the adapter runs with
 * @param entries all pages, with the assignment of the edited one
 * @param topic topic of the panel
 * @param page the edited page
 * @param assigned the panel is one of its panels
 * @returns the expected navigation
 */
function expectedNavigation(
    map: NavigationMap,
    entries: PageConfigEntry[],
    topic: string,
    page: KnobEditedPage,
    assigned: boolean,
): NavigationMap {
    const known = map.find(e => e.page === page.node);
    if (!assigned) {
        return map;
    }
    const all: NavigationMap = known
        ? map
        : [...map, { page: page.node, origin: 'admin', adminPageName: page.uniqueName }];
    if (known && isNavigationApplied(all, entries, topic, page.node)) {
        return all;
    }
    const result = applyNavigationOverlay(all, entries, topic, new Set([page.node])).map(e => ({ ...e }));
    const byName = new Map(result.map(e => [e.page, e]));
    const own = byName.get(page.node);
    // the adapter puts a page between its neighbour and the page that followed it until now
    for (const [link, back] of [
        ['prev', 'next'],
        ['next', 'prev'],
    ] as const) {
        const neighbour = byName.get(own?.[link] ?? '');
        if (!own || !neighbour || neighbour[back] === own.page) {
            continue;
        }
        const beyond = byName.get(neighbour[back] ?? '');
        neighbour[back] = own.page;
        if (beyond && !own[back]) {
            own[back] = beyond.page;
            beyond[link] = own.page;
        }
    }
    return result;
}

/** a knob that gets more pages than it takes */
export interface KnobLevelIssue {
    /** name of the knob */
    panel: string;
    /**
     * `level` = entries of its longest page list, `assigned` = pages assigned to it (without the navigation of the
     * adapter the levels are unknown)
     */
    kind: 'level' | 'assigned';
    count: number;
}

/**
 * @param knobs the knobs to check
 * @param navigation navigation of the panels as the adapter runs with it, missing = not known
 * @param entries all pages
 * @param page the edited page with its unsaved assignment
 * @returns the knobs above the limit
 */
export function knobLevelIssues(
    knobs: readonly AdminPanelConfig[],
    navigation: readonly PanelListEntry[] | undefined,
    entries: readonly PageConfigEntry[],
    page?: KnobEditedPage,
): KnobLevelIssue[] {
    const current = entries.map(e =>
        page && e.uniqueName === page.uniqueName ? { ...e, navigationAssignment: page.assignment } : e,
    );
    const issues: KnobLevelIssue[] = [];
    for (const knob of knobs) {
        if (!isKnobModel(knob.model) || !knob.topic) {
            continue;
        }
        const panel = knob.name || knob.topic;
        const map = navigation?.find(p => p.panelTopic === knob.topic)?.navigationMap;
        const assigned = (assignment: NavigationAssignmentList | undefined): boolean =>
            assignedPanels(assignment, [knob]).length > 0;
        const kind = map?.length ? 'level' : 'assigned';
        const count = map?.length
            ? knobPageListSize(
                  page ? expectedNavigation(map, current, knob.topic, page, assigned(page.assignment)) : map,
              )
            : current.filter(e => assigned(e.navigationAssignment)).length;
        if (count > KNOB_PAGE_LIST_MAX_ENTRIES) {
            issues.push({ panel, kind, count });
        }
    }
    return issues;
}

/** i18n keys of the texts, `%s` = name of the knob, number, limit */
export const KNOB_LEVEL_ISSUE_KEYS = {
    level: 'knob_level_tooBig',
    assigned: 'knob_level_assigned',
} as const;

// ---------------------------------------------------------------------------------------------------------------
// list pages (cardEntities, cardSchedule): a knob gets all entries at once and never pages through them

/**
 * Whether a knob shows a page as a list, and whether other models show it too.
 *
 * @param card card of the page
 * @param models models of the panels the page is assigned to
 * @returns `all` = a list only knobs show, `some` = other models show it too, `none` = no list of a knob
 */
export function knobListUse(card: string, models: readonly string[]): 'all' | 'some' | 'none' {
    if (!isKnobListCard(card) || !models.some(isKnobModel)) {
        return 'none';
    }
    return models.every(isKnobModel) ? 'all' : 'some';
}

/**
 * The entries of a page that count for the limit of a list: the adapter leaves out empty places.
 *
 * @param pageItems items of the page
 * @returns number of entries
 */
export function knobListEntryCount(pageItems: readonly unknown[] | undefined): number {
    return (pageItems ?? []).filter(item => item != null).length;
}

/**
 * @param count entries of the list
 * @returns true if a knob shows one entry more
 */
export function knobListCanAdd(count: number): boolean {
    return count < KNOB_LIST_MAX_ENTRIES;
}

/**
 * @param count entries of the list
 * @returns how many entries at the end a knob does not show
 */
export function knobListExcess(count: number): number {
    return Math.max(0, count - KNOB_LIST_MAX_ENTRIES);
}

/**
 * @param entry page, stays unchanged
 * @param ellipse true = the knob draws the list as an ellipse, false = as a roller (the field is removed)
 * @returns a copy of the page
 */
export function withKnobListEllipse<T extends { knobListEllipse?: boolean }>(entry: T, ellipse: boolean): T {
    const out = { ...entry };
    if (ellipse) {
        out.knobListEllipse = true;
    } else {
        delete out.knobListEllipse;
    }
    return out;
}

/**
 * @param assignment panels a page is assigned to
 * @param panels all panels of the instance
 * @returns true when at least one of the panels that show the page is a knob
 */
export function isAssignedToKnob(
    assignment: NavigationAssignmentList | undefined,
    panels: readonly AdminPanelConfig[] | undefined,
): boolean {
    const list = assignment ?? [];
    const all = list.some(a => a.topic === ALL_PANELS_SPECIAL_ID);
    return (panels ?? []).some(panel => isKnobModel(panel.model) && (all || list.some(a => a.topic === panel.topic)));
}

/**
 * @param entry bar chart page, stays unchanged
 * @param outward true = the knob draws the bars from the middle to the rim, false = from the rim to the middle (the
 *   field is removed)
 * @returns a copy of the page
 */
export function withKnobBarsOutward<T extends { knobBarsOutward?: boolean }>(entry: T, outward: boolean): T {
    const out = { ...entry };
    if (outward) {
        out.knobBarsOutward = true;
    } else {
        delete out.knobBarsOutward;
    }
    return out;
}

/**
 * @param hours window of a bar chart from the database in hours
 * @returns hours the adapter joins to one bar for a knob, 1 = every hour is a bar
 */
export function knobBarsJoined(hours: number): number {
    return hours > KNOB_CHART_MAX_BARS ? knobChartBarBlock(hours) : 1;
}

// ---------------------------------------------------------------------------------------------------------------
// screensaver items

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
