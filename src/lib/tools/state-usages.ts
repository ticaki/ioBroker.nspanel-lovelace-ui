/**
 * Answer to `getStateUsages` of admin (column "Used in" of the objects tab): every state the panels work with, with
 * the place it is configured at, from coarse to fine - page › item › field, screensaver › place › field.
 *
 * Pure: the panels hand in a plain snapshot of their runtime configuration ({@link UsagePanelSource}), so it is
 * testable without an adapter. Only states are reported: constants (PIN, QR password, texts) never reach `where`.
 *
 * - The configuration belongs to pages and screensaver entries, the panels only show them: one usage per (page or
 *   screensaver configuration, item, state) - a page shown by four panels counts once, the panel is not in `where`.
 *   Only what belongs to a panel itself (its hardware buttons) starts with the name of the panel.
 * - An item that uses the state in more than one field is one usage, the last element lists the fields
 *   ("Helligkeit, Farbe"), `access` is the union.
 * - `access` only from fields that are written by definition (`set`, `up`, `setValue1`, ...) - no guessing from
 *   `writeable`.
 */
import { screensaverWeatherAdapterOf, screensaverWeatherItemLabel } from '../types/adminShareConfig';
import {
    buildConfigDeepLink,
    isDeepLinkScreensaverArea,
    isDeepLinkWeatherItem,
    type DeepLinkWeatherItem,
    PAGE_CONFIG_TAB,
    SCREENSAVER_TAB,
    type StateUsage,
    type StateUsageAccess,
} from '../types/stateUsages';

/** where a page is configured - decides the link of its usages */
export type UsagePageOrigin =
    /** an entry of the admin page list */
    | { kind: 'admin'; adminPage: string }
    /** the screensaver entry of the admin */
    | { kind: 'adminScreensaver'; name: string }
    /** a page of a panel script */
    | { kind: 'script'; scriptId: string }
    /** a page of the global script configuration */
    | { kind: 'global' }
    /** a page the adapter generated from an item of another page (media-<id>, device pages) */
    | { kind: 'generated' }
    | { kind: 'none' };

/** a page (or the screensaver) of a panel */
export type UsagePageSource = {
    /** `uniqueID` of the page */
    name: string;
    kind: 'page' | 'screensaver';
    card: string;
    /** `Page.config` */
    config: unknown;
    /** the data items the page built for itself (`page.items`), data items as their options */
    resolved?: unknown;
    /** `Page.pageItemConfig` */
    items: readonly unknown[];
    /** hidden while the panel hides hidden pages (`hideCards`): the page cannot be opened */
    locked?: boolean;
    origin: UsagePageOrigin;
};

/** a hardware button of a panel that switches a state */
export type UsageButtonSource = {
    side: 'left' | 'right';
    id: string;
    access: StateUsageAccess[];
};

/** a panel (web clones left out) */
export type UsagePanelSource = {
    /** shown name (friendlyName) */
    label: string;
    /** internal name (`panels.<name>` of the instance) */
    name: string;
    /** admin option "panel uses no script": its pages come from the admin and the global script only */
    noScript?: boolean;
    pages: readonly UsagePageSource[];
    buttons: readonly UsageButtonSource[];
};

export type CollectStateUsagesOptions = {
    /** namespace of the instance, e.g. `nspanel-lovelace-ui.0` */
    namespace: string;
    /** only these ids (patterns are matched against them), all if not set */
    ids?: readonly string[];
    /**
     * source text of the scripts of the instance folder (id -> source): the links of script pages point to the line
     * of the page or the item, pages of the global script find their script by it - or an index of them kept for
     * several requests, see {@link ScriptIndexCache}
     */
    scripts?: ReadonlyMap<string, string> | ScriptIndex;
    /** translation of a key of `admin/i18n`, in the language of the request; `%s` is replaced by the caller */
    translate: (key: string) => string;
};

/** a label: a key of `admin/i18n` with an optional value for `%s`, or a text shown as it is */
type Label = { key: string; arg?: string } | { raw: string };

/** one state found in a field */
type Leaf = {
    id: string;
    field: Label;
    access: StateUsageAccess[];
    pattern?: true;
    runtime?: true;
};

/** a usage while the panels are collected */
type Collected = {
    id: string;
    /** the elements of `where` before the field */
    where: string[];
    fields: Label[];
    access: Set<StateUsageAccess>;
    pattern?: true;
    runtime: boolean;
    active: boolean;
    link?: string;
    objectId?: string;
};

const ACCESS_ORDER: readonly StateUsageAccess[] = ['read', 'write', 'trigger'];

/** keys written by the adapter and never read (buttons, commands) */
const WRITE_ONLY_KEYS = new Set([
    'set',
    'setValue1',
    'setValue2',
    'setValue3',
    'up',
    'down',
    'stop',
    'up2',
    'down2',
    'stop2',
    'longPress',
    'setList',
    'setTrue',
    'setFalse',
    'setState',
    'play',
    'pause',
    'forward',
    'backward',
]);

/** keys read and written (the setpoints of cardThermo) */
const READ_WRITE_KEYS = new Set(['set1', 'set2']);

/** label of a field by its key in `data` (first key below `data`) */
const FIELD_LABELS: Record<string, Label> = {
    headline: { key: 'headline' },
    headlinePrefix: { key: 'stateUsage_headlinePrefix' },
    headlineSuffix: { key: 'stateUsage_headlineSuffix' },
    dimmer: { key: 'Brightness' },
    ct: { key: 'Color temperature' },
    hue: { key: 'stateUsage_hue' },
    saturation: { key: 'stateUsage_saturation' },
    Red: { key: 'stateUsage_red' },
    Green: { key: 'stateUsage_green' },
    Blue: { key: 'stateUsage_blue' },
    White: { key: 'White brightness' },
    color: { key: 'Color' },
    entityInSel: { key: 'stateUsage_selection' },
    valueList: { key: 'stateUsage_valueList' },
    valueList2: { key: 'stateUsage_valueList' },
    setList: { key: 'stateUsage_setList' },
    setValue1: { key: 'stateUsage_setValue', arg: '1' },
    setValue2: { key: 'stateUsage_setValue', arg: '2' },
    setValue3: { key: 'stateUsage_setValue', arg: '3' },
    up: { key: 'open' },
    down: { key: 'close' },
    stop: { key: 'STOP' },
    up2: { key: 'stateUsage_tiltOpen' },
    down2: { key: 'stateUsage_tiltClose' },
    stop2: { key: 'stateUsage_tiltStop' },
    speed: { key: 'stateUsage_speed' },
    mode: { key: 'stateUsage_mode' },
    enabled: { key: 'importField_enabled' },
    longPress: { key: 'importField_longPress' },
    switch1: { key: 'deviceDetail_switch' },
    text1: { key: 'stateUsage_text', arg: '1' },
    text2: { key: 'stateUsage_text', arg: '2' },
    text3: { key: 'stateUsage_text', arg: '3' },
    mixed1: { key: 'stateUsage_display', arg: '1' },
    mixed2: { key: 'stateUsage_display', arg: '2' },
    mixed3: { key: 'stateUsage_display', arg: '3' },
    mixed4: { key: 'stateUsage_display', arg: '4' },
    volume: { key: 'deviceDetail_volume' },
    volumeGroup: { key: 'stateUsage_groupVolume' },
    useGroupVolume: { key: 'stateUsage_groupVolume' },
    power: { key: 'stateUsage_onOff' },
    title: { key: 'stateUsage_title' },
    artist: { key: 'stateUsage_artist' },
    album: { key: 'stateUsage_album' },
    duration: { key: 'stateUsage_duration' },
    elapsed: { key: 'stateUsage_elapsed' },
    station: { key: 'stateUsage_station' },
    isPlaying: { key: 'stateUsage_playing' },
    mediaState: { key: 'stateUsage_playing' },
    play: { key: 'stateUsage_play' },
    pause: { key: 'stateUsage_pause' },
    forward: { key: 'stateUsage_forward' },
    backward: { key: 'stateUsage_backward' },
    shuffle: { key: 'stateUsage_shuffle' },
    ticks: { key: 'stateUsage_ticks' },
    value: { key: 'stateUsage_value' },
    set1: { key: 'deviceDetail_setpoint' },
    set2: { key: 'stateUsage_setpoint2' },
    logo: { key: 'stateUsage_logo' },
    setState: { key: 'importField_state' },
    homeValueTop: { key: 'stateUsage_powerHomeTop' },
    homeValueBot: { key: 'stateUsage_powerHomeBottom' },
    leftTop: { key: 'stateUsage_powerLeftTop' },
    leftMiddle: { key: 'stateUsage_powerLeftMiddle' },
    leftBottom: { key: 'stateUsage_powerLeftBottom' },
    rightTop: { key: 'stateUsage_powerRightTop' },
    rightMiddle: { key: 'stateUsage_powerRightMiddle' },
    rightBottom: { key: 'stateUsage_powerRightBottom' },
};

/** label of a place of the screensaver (`modeScr`) */
const SCREENSAVER_PLACES: Record<string, string> = {
    mainIcon: 'importField_mainIcon',
    favorit: 'importField_favorit',
    alternate: 'importField_alternate',
    left: 'importField_left',
    bottom: 'importField_bottom',
    indicator: 'importField_indicator',
    mricon: 'stateUsage_statusIcon',
    notify: 'importField_notify',
    time: 'stateUsage_time',
    date: 'stateUsage_date',
};

/**
 * @param value any value
 * @returns true for a plain object
 */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param value a field of a configuration
 * @returns the text of a constant string, undefined for anything else
 */
function constText(value: unknown): string | undefined {
    if (!isRecord(value) || value.type !== 'const' || typeof value.constVal !== 'string') {
        return undefined;
    }
    const text = value.constVal.trim();
    return text || undefined;
}

/**
 * The label of a field from the keys on the way to it (`data` and list positions left out).
 *
 * @param path keys below `data`, list positions as `#<n>`
 * @returns the label
 */
export function fieldLabel(path: readonly string[]): Label {
    const keys = path.filter(k => !k.startsWith('#'));
    const top = keys[0] ?? '';
    const sub = keys[1];
    const entity = /^entity([1-4])$/.exec(top);
    if (entity) {
        const n = entity[1] === '1' ? undefined : entity[1];
        return sub === 'set' ? { key: 'stateUsage_set', arg: n } : { key: 'stateUsage_value', arg: n };
    }
    if (top === 'icon') {
        const on = sub !== 'false';
        if (keys.includes('text')) {
            return { key: on ? 'stateUsage_iconTextOn' : 'stateUsage_iconTextOff' };
        }
        if (keys[keys.length - 1] === 'color') {
            return { key: on ? 'importField_trueColor' : 'importField_falseColor' };
        }
        return { key: on ? 'importField_trueIcon' : 'importField_falseIcon' };
    }
    if (top === 'text') {
        return { key: sub === 'false' ? 'importField_textOff' : 'importField_textOn' };
    }
    if (top === 'slices') {
        const pos = path.find(k => k.startsWith('#'));
        return { key: 'stateUsage_slice', arg: pos ? String(Number(pos.slice(1)) + 1) : undefined };
    }
    return FIELD_LABELS[top] ?? { raw: top };
}

/**
 * The access of a state by its field.
 *
 * @param path keys below `data`
 * @param type type of the data item
 * @returns read/write/trigger
 */
function accessOf(path: readonly string[], type: string): StateUsageAccess[] {
    const keys = path.filter(k => !k.startsWith('#'));
    const last = keys[keys.length - 1] ?? '';
    const top = keys[0] ?? '';
    if (last === 'set' || WRITE_ONLY_KEYS.has(top)) {
        return ['write'];
    }
    const read: StateUsageAccess[] = type === 'state' ? ['read'] : ['read', 'trigger'];
    return READ_WRITE_KEYS.has(top) ? [...read, 'write'] : read;
}

/**
 * The id of a data item, undefined for constants and internal states of the adapter. `cmd/<name>` (the panel
 * commands a data item forwards to, see `Dataitem.forwardPanelCmd`) becomes the state of the panel again.
 *
 * @param item the data item options
 * @param namespace namespace of the instance
 * @param panelName internal name of the panel
 * @returns id and type
 */
function idOf(
    item: Record<string, unknown>,
    namespace: string,
    panelName: string,
): { id: string; type: string } | undefined {
    const type = item.type;
    const dp = item.dp;
    if (typeof dp !== 'string' || !dp || (type !== 'state' && type !== 'triggered' && type !== 'internal')) {
        return undefined;
    }
    if (type !== 'internal') {
        return { id: dp, type };
    }
    const cmd = /^(?:[^/]+\/)?cmd\/([\w-]+)$/.exec(dp);
    return cmd ? { id: `${namespace}.panels.${panelName}.cmd.${cmd[1]}`, type: 'triggered' } : undefined;
}

/**
 * All states in a configuration subtree.
 *
 * @param value the subtree (`data` of an item or a page)
 * @param namespace namespace of the instance
 * @param panelName internal name of the panel
 * @param path keys up to here
 * @param out found states
 * @param depth guard against cycles
 * @returns `out`
 */
export function collectLeaves(
    value: unknown,
    namespace: string,
    panelName: string,
    path: string[] = [],
    out: Leaf[] = [],
    depth = 0,
): Leaf[] {
    if (depth > 12) {
        return out;
    }
    if (Array.isArray(value)) {
        value.forEach((v, i) => collectLeaves(v, namespace, panelName, [...path, `#${i}`], out, depth + 1));
        return out;
    }
    if (!isRecord(value)) {
        return out;
    }
    if (typeof value.type === 'string') {
        const found = idOf(value, namespace, panelName);
        if (found) {
            out.push({ id: found.id, field: fieldLabel(path), access: accessOf(path, found.type) });
            return out;
        }
        if (value.type === 'const' && path[path.length - 1] === 'setList' && typeof value.constVal === 'string') {
            // "id?value|id?value" (pageItem getListCommands)
            for (const part of value.constVal.split('|')) {
                const id = part.split('?')[0]?.trim();
                if (id && id.includes('.')) {
                    out.push({ id, field: fieldLabel(path), access: ['write'] });
                }
            }
        }
        if (value.type === 'const' || value.type === 'internalState' || value.type === 'internal') {
            return out;
        }
    }
    for (const [key, v] of Object.entries(value)) {
        if (key === 'data' || /^#\d+$/.test(key)) {
            collectLeaves(v, namespace, panelName, path, out, depth + 1);
        } else {
            collectLeaves(v, namespace, panelName, [...path, key], out, depth + 1);
        }
    }
    return out;
}

/**
 * States an item works with that are built by the code (alexa2 timer and alarm).
 *
 * @param item runtime item options
 * @returns the states, marked as runtime
 */
function itemRuntimeLeaves(item: Record<string, unknown>): Leaf[] {
    const timer = item.alexaTimer;
    if (!isRecord(timer) || typeof timer.instance !== 'string' || typeof timer.serial !== 'string') {
        return [];
    }
    const device = `${timer.instance}.Echo-Devices.${timer.serial}`;
    const alarm = timer.show === 'alarm';
    const label: Label = { key: alarm ? 'stateUsage_alexaAlarm' : 'stateUsage_alexaTimer' };
    const out: Leaf[] = [
        { id: `${device}.${alarm ? 'Alarm' : 'Timer'}.*`, field: label, access: ['trigger'], pattern: true },
    ];
    if (!alarm) {
        out.push(
            { id: `${device}.Commands.textCommand`, field: label, access: ['write'] },
            { id: `${device}.Timer.stopTimerId`, field: label, access: ['write'] },
            { id: `${timer.instance}.History.#trigger`, field: label, access: ['write'] },
        );
    }
    return out.map(l => ({ ...l, runtime: true }));
}

/**
 * States of the clock timer of a screensaver.
 *
 * @param config `Page.config` of the screensaver
 * @returns the states
 */
function clockTimerLeaves(config: unknown): Leaf[] {
    if (!isRecord(config) || !isRecord(config.clockTimer) || config.clockTimer.enabled === false) {
        return [];
    }
    const timer = config.clockTimer;
    const field: Label = { key: 'importField_clockTimer' };
    const out: Leaf[] = [];
    if (isRecord(timer.alexa) && typeof timer.alexa.instance === 'string' && typeof timer.alexa.serial === 'string') {
        out.push({
            id: `${timer.alexa.instance}.Echo-Devices.${timer.alexa.serial}.Timer.*`,
            field,
            access: ['trigger'],
            pattern: true,
            runtime: true,
        });
        return out;
    }
    if (typeof timer.itemId === 'string' && timer.itemId) {
        // the timer of a page item - reported with the item
        return out;
    }
    for (const key of ['activePattern', 'dataPattern'] as const) {
        const value = timer[key];
        if (typeof value === 'string' && value.trim()) {
            out.push({ id: value.trim(), field, access: ['trigger'], pattern: true });
        }
    }
    if (out.length) {
        return out;
    }
    for (const key of ['activeState', 'dataState'] as const) {
        const value = timer[key];
        if (typeof value === 'string' && value.trim()) {
            out.push({ id: value.trim(), field, access: ['read', 'trigger'] });
        }
    }
    return out;
}

/**
 * State with the picture of a screensaver of the panel model `knob`.
 *
 * @param config `Page.config` of the screensaver
 * @returns the state
 */
function knobImageLeaves(config: unknown): Leaf[] {
    if (!isRecord(config) || config.knobImage !== 'state' || typeof config.knobImageSource !== 'string') {
        return [];
    }
    const id = config.knobImageSource.trim();
    return id ? [{ id, field: { key: 'knob_image' }, access: ['read', 'trigger'] }] : [];
}

/**
 * States of a media page the code builds from the player (`pageMedia`: squeezebox group volume, sonos favorites).
 *
 * @param page the page
 * @returns the states, marked as runtime
 */
function mediaRuntimeLeaves(page: UsagePageSource): Leaf[] {
    if (page.card !== 'cardMedia' || !Array.isArray(page.resolved)) {
        return [];
    }
    const idents = page.resolved
        .map(item => (isRecord(item) && typeof item.ident === 'string' ? item.ident : ''))
        .filter(ident => ident !== '');
    const out: Leaf[] = [];
    for (const ident of idents) {
        if (ident.startsWith('squeezeboxrpc.')) {
            out.push(
                { id: `${ident}.Volume`, field: { key: 'stateUsage_groupVolume' }, access: ['read', 'write'] },
                { id: `${ident}.SyncSlaves`, field: { key: 'stateUsage_groupVolume' }, access: ['read'] },
            );
        }
    }
    if (idents.length > 1 && idents[0].startsWith('sonos.')) {
        out.push(
            { id: `${idents[0]}.favorites_list`, field: { key: 'stateUsage_favorites' }, access: ['read'] },
            { id: `${idents[0]}.favorites_set`, field: { key: 'stateUsage_favorites' }, access: ['write'] },
        );
    }
    return out.map(l => ({ ...l, runtime: true }));
}

/**
 * A plain copy of what a page built for itself (`page.items`): data items become their options, other class
 * instances are left out.
 *
 * @param value `page.items`
 * @param depth guard against deep structures
 * @param seen guard against cycles
 * @returns the copy
 */
export function stateUsagePlain(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
    if (typeof value !== 'object' || value === null) {
        return value;
    }
    if (depth > 8 || seen.has(value)) {
        return undefined;
    }
    seen.add(value);
    if (Array.isArray(value)) {
        return value.map(v => stateUsagePlain(v, depth + 1, seen));
    }
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
        // a data item: its options
        if ('options' in value && isRecord(value.options) && typeof value.options.type === 'string') {
            return value.options;
        }
        return undefined;
    }
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
        out[key] = stateUsagePlain(v, depth + 1, seen);
    }
    return out;
}

/**
 * @param pattern glob with `*`
 * @returns the regular expression
 */
function globToRegExp(pattern: string): RegExp {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`);
}

/**
 * @param page the page
 * @param t translation of a label
 * @returns the label of the page: "headline (uniqueID)" with a fixed headline, else the uniqueID
 */
function pageLabelOf(page: UsagePageSource, t: (label: Label) => string): string {
    if (page.kind === 'screensaver') {
        if (page.origin.kind === 'adminScreensaver') {
            return page.origin.name;
        }
        const screensaver = t({ key: 'stateUsage_screensaver' });
        // the script screensaver: the name of the script tells them apart
        return page.origin.kind === 'script' ? `${screensaver} (${scriptNameOf(page.origin.scriptId)})` : screensaver;
    }
    const name = page.origin.kind === 'admin' ? page.origin.adminPage : page.name;
    const data = isRecord(page.config) ? page.config.data : undefined;
    const headline = isRecord(data) ? constText(data.headline) : undefined;
    // `///…` is an internal text of the adapter (e.g. the time), no headline to show
    return headline && headline !== name && !headline.startsWith('///') ? `${headline} (${name})` : name;
}

/**
 * @param scriptId id of the script object
 * @returns the name of the script below the folders of the instance (`script.js.<folder>.<name>`)
 */
function scriptNameOf(scriptId: string): string {
    return scriptId.split('.').slice(3).join('.') || scriptId;
}

/**
 * The configuration a page comes from - a page of the admin, of a script or of the global script shown by several
 * panels is one configuration.
 *
 * @param panel the panel showing the page
 * @param page the page
 * @returns the key
 */
function scopeOf(panel: UsagePanelSource, page: UsagePageSource): string {
    const origin = page.origin;
    switch (origin.kind) {
        case 'admin':
            return `admin\u0000${origin.adminPage}`;
        case 'adminScreensaver':
            return `screensaver\u0000${origin.name}`;
        case 'script':
            return `script\u0000${origin.scriptId}\u0000${page.kind}\u0000${page.name}`;
        case 'global':
        case 'generated':
            return `${origin.kind}\u0000${page.kind}\u0000${page.name}`;
        default:
            return `panel\u0000${panel.name}\u0000${page.kind}\u0000${page.name}`;
    }
}

/** link and object of a place */
type Target = { link?: string; objectId?: string };

/**
 * @param text any text
 * @returns the text for a regular expression
 */
function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The panel scripts of a request with the lines and pages already searched - every item of a script page asks for its
 * line, the scripts are split and searched once per request.
 */
export class ScriptIndex {
    private readonly lines = new Map<string, string[]>();
    private readonly starts = new Map<string, number>();
    private readonly globals = new Map<string, string | undefined>();
    private globalScripts: string[] | undefined;

    /**
     * @param scripts script id -> source text
     */
    constructor(private readonly scripts: ReadonlyMap<string, string>) {}

    /**
     * @param scriptId id of the script
     * @returns its lines, undefined for an unknown script
     */
    private linesOf(scriptId: string): string[] | undefined {
        let lines = this.lines.get(scriptId);
        if (!lines) {
            const source = this.scripts.get(scriptId);
            if (source === undefined) {
                return undefined;
            }
            lines = source.split(/\r?\n/);
            this.lines.set(scriptId, lines);
        }
        return lines;
    }

    /**
     * @param scriptId id of the script
     * @param pageName `uniqueName` of the page
     * @returns index of the line of the page, -1 when not found
     */
    private startOf(scriptId: string, pageName: string): number {
        const key = `${scriptId}\u0000${pageName}`;
        let start = this.starts.get(key);
        if (start === undefined) {
            const reg = new RegExp(`uniqueName\\s*:\\s*['"\`]${escapeRegExp(pageName)}['"\`]`);
            start = this.linesOf(scriptId)?.findIndex(line => reg.test(line)) ?? -1;
            this.starts.set(key, start);
        }
        return start;
    }

    /**
     * The line of a page of a panel script - and of its item, when one of its ids is written in the script below the
     * page (before the next page). Like the javascript adapter the line is 1-based.
     *
     * @param scriptId id of the script
     * @param pageName `uniqueName` of the page
     * @param ids ids of the item (the states and their channels), the first one found in the page counts
     * @param occurrence the how manieth item of the page with these ids it is (0 = the first) - two items of the same
     *   channel stand in two lines
     * @returns the line, undefined when the page is not found
     */
    line(scriptId: string, pageName: string, ids: readonly string[] = [], occurrence = 0): number | undefined {
        const lines = this.linesOf(scriptId);
        const start = this.startOf(scriptId, pageName);
        if (!lines || start < 0) {
            return undefined;
        }
        if (ids.length > 0) {
            const idRegs = ids.map(id => new RegExp(`['"\`]${escapeRegExp(id)}['"\`]`));
            let found: number | undefined;
            let seen = 0;
            for (let i = start; i < lines.length; i++) {
                if (i > start && /uniqueName\s*:/.test(lines[i])) {
                    break;
                }
                if (idRegs.some(reg => reg.test(lines[i]))) {
                    found = i + 1;
                    if (seen++ >= occurrence) {
                        break;
                    }
                }
            }
            if (found !== undefined) {
                return found;
            }
        }
        return start + 1;
    }

    /**
     * The global script that has the page: a script with a global configuration.
     *
     * @param pageName `uniqueName` of the page
     * @returns its id, undefined when none has the page
     */
    globalScriptOf(pageName: string): string | undefined {
        if (this.globals.has(pageName)) {
            return this.globals.get(pageName);
        }
        this.globalScripts ??= [...this.scripts].filter(([, source]) => /globalConfig/.test(source)).map(([id]) => id);
        const found = this.globalScripts.find(id => this.startOf(id, pageName) >= 0);
        this.globals.set(pageName, found);
        return found;
    }
}

/** how long {@link ScriptIndexCache} keeps the scripts: requests shortly after each other read them once */
export const SCRIPT_INDEX_TTL = 60_000;

/** the scripts the links of a request need */
export type ScriptRequest = {
    /** the panel scripts the pages come from */
    ids: ReadonlySet<string>;
    /**
     * pages of the global script: its id is not known (the script does not send it), the scripts of the instance
     * folder are searched for it
     */
    folder: boolean;
};

/**
 * The scripts the links of the panels need: the scripts their pages come from, the instance folder only for pages of
 * the global script. Nothing when every panel has "panel uses no script" checked.
 *
 * @param panels the panels of the request
 * @returns what to read, undefined to read nothing
 */
export function scriptRequestOf(panels: readonly UsagePanelSource[]): ScriptRequest | undefined {
    if (panels.every(panel => panel.noScript)) {
        return undefined;
    }
    const ids = new Set<string>();
    let folder = false;
    for (const panel of panels) {
        for (const page of panel.pages) {
            if (page.origin.kind === 'script') {
                ids.add(page.origin.scriptId);
            } else if (page.origin.kind === 'global') {
                folder = true;
            }
        }
    }
    return ids.size > 0 || folder ? { ids, folder } : undefined;
}

/**
 * The script index of the last request for {@link SCRIPT_INDEX_TTL} ms: the admin asks several times in a row (objects
 * tab, filter, every visible id), reading and searching the scripts each time is the expensive part of the answer.
 * After that time the next request drops it and reads the scripts again - no subscription, nothing kept for long.
 */
export class ScriptIndexCache {
    private cached: { index: ScriptIndex; request: ScriptRequest; until: number } | undefined;

    /**
     * @param load reads the sources of the scripts (script id -> source)
     * @param ttl how long the index is used, in ms
     * @param now clock (tests)
     */
    constructor(
        private readonly load: (request: ScriptRequest) => Promise<ReadonlyMap<string, string>>,
        private readonly ttl = SCRIPT_INDEX_TTL,
        private readonly now: () => number = Date.now,
    ) {}

    /**
     * @param panels the panels of the request, see {@link scriptRequestOf}
     * @returns the index of the scripts the panels need, from the cache when it is younger than the ttl and has them;
     *   undefined when no script is needed
     */
    async get(panels: readonly UsagePanelSource[]): Promise<ScriptIndex | undefined> {
        const request = scriptRequestOf(panels);
        if (!request) {
            return undefined;
        }
        const now = this.now();
        const cached = this.cached;
        if (
            cached &&
            now < cached.until &&
            (!request.folder || cached.request.folder) &&
            [...request.ids].every(id => cached.request.ids.has(id))
        ) {
            return cached.index;
        }
        this.cached = undefined;
        const scripts = await this.load(request);
        const index = new ScriptIndex(scripts);
        // nothing read (no scripts or an error): nothing to save, the next request tries again
        if (scripts.size > 0) {
            this.cached = { index, request, until: now + this.ttl };
        }
        return index;
    }

    /** drops the cached index */
    clear(): void {
        this.cached = undefined;
    }
}

/**
 * The line of a page (and its item) in a script, see {@link ScriptIndex.line}.
 *
 * @param source source text of the script
 * @param pageName `uniqueName` of the page
 * @param ids ids of the item
 * @param occurrence the how manieth item with these ids
 * @returns the line, undefined when the page is not found
 */
export function scriptLine(
    source: string,
    pageName: string,
    ids: readonly string[] = [],
    occurrence = 0,
): number | undefined {
    return new ScriptIndex(new Map([['script', source]])).line('script', pageName, ids, occurrence);
}

/** what a link needs to find the place in a script */
type ScriptContext = {
    scripts?: ScriptIndex;
    /** `uniqueName` of the page */
    pageName: string;
    /** ids of the item, see {@link ScriptIndex.line} */
    ids?: readonly string[];
    /** see {@link ScriptIndex.line} */
    occurrence?: number;
};

/**
 * @param scriptId id of the script object
 * @param line line in the script
 * @returns the link into the script editor
 */
function scriptTarget(scriptId: string, line: number | undefined): Target {
    const id = encodeURIComponent(scriptId);
    return { link: `#tab-javascript/script/${id}${line !== undefined ? `/${line}` : ''}`, objectId: scriptId };
}

/**
 * @param origin where the page is configured
 * @param namespace namespace of the instance
 * @param item the item: admin index and place on the screensaver
 * @param item.adminIndex index in the admin list
 * @param item.place `modeScr` of a screensaver item
 * @param item.weather a weather item the adapter added to the screensaver
 * @param script sources of the scripts, page and ids - for the line in a script
 * @returns link and object
 */
function targetOf(
    origin: UsagePageOrigin,
    namespace: string,
    item?: { adminIndex?: number; place?: string; weather?: DeepLinkWeatherItem },
    script?: ScriptContext,
): Target {
    switch (origin.kind) {
        case 'admin':
            return {
                link: buildConfigDeepLink(namespace, {
                    tab: PAGE_CONFIG_TAB,
                    page: origin.adminPage,
                    index: item?.adminIndex,
                }),
            };
        case 'adminScreensaver': {
            const area = item?.place;
            // a weather item placed in the bottom list of the admin links to its place like any item, only the
            // ones the adapter adds (the current weather on the favorit place) link to the weather item
            if (item?.weather !== undefined && item.adminIndex === undefined) {
                return {
                    link: buildConfigDeepLink(namespace, {
                        tab: SCREENSAVER_TAB,
                        name: origin.name,
                        weather: item.weather,
                    }),
                };
            }
            return {
                link: buildConfigDeepLink(
                    namespace,
                    isDeepLinkScreensaverArea(area) && item?.adminIndex !== undefined
                        ? { tab: SCREENSAVER_TAB, name: origin.name, area, index: item.adminIndex }
                        : { tab: SCREENSAVER_TAB, name: origin.name },
                ),
            };
        }
        case 'script':
            return scriptTarget(
                origin.scriptId,
                script?.scripts?.line(origin.scriptId, script.pageName, script.ids, script.occurrence),
            );
        case 'global': {
            const scriptId = script?.scripts?.globalScriptOf(script.pageName);
            return scriptId && script?.scripts
                ? scriptTarget(scriptId, script.scripts.line(scriptId, script.pageName, script.ids, script.occurrence))
                : {};
        }
        default:
            return {};
    }
}

/**
 * @param item runtime item options
 * @returns its index in the admin list, if it comes from the admin
 */
function adminIndexOf(item: Record<string, unknown>): number | undefined {
    return typeof item.adminIndex === 'number' && Number.isInteger(item.adminIndex) && item.adminIndex >= 0
        ? item.adminIndex
        : undefined;
}

/**
 * @param item runtime item options
 * @returns the weather item, if the adapter added the item from the weather instance of the screensaver
 */
function weatherItemOf(item: Record<string, unknown>): DeepLinkWeatherItem | undefined {
    return isDeepLinkWeatherItem(item.weatherItem) ? item.weatherItem : undefined;
}

/**
 * Name of a weather item the adapter added, as the screensaver editor of the admin calls it.
 *
 * @param weather the weather item
 * @param template template of the item (`text.<weather adapter>.<...>`) - where forecastDay1 is today
 * @returns label
 */
function weatherItemLabel(weather: DeepLinkWeatherItem, template: unknown): Label {
    if (weather === 'favorit') {
        return { key: 'importField_favorit' };
    }
    const adapter = typeof template === 'string' ? screensaverWeatherAdapterOf(template.split('.')[1]) : undefined;
    const { label, day } = screensaverWeatherItemLabel(adapter, weather);
    return day === undefined
        ? { key: `screensaver_weather_${label}` }
        : { key: `screensaver_weather_${label}`, arg: String(day) };
}

/**
 * Where a generated page is reached from: the item that navigates to it (`setNavi`), or for a device page the page
 * it belongs to (`device-<page>-<device>`).
 *
 * @param panel the panel
 * @param page the generated page
 * @param namespace namespace of the instance
 * @param scripts sources of the scripts
 * @returns the link of that place
 */
function generatedTarget(
    panel: UsagePanelSource,
    page: UsagePageSource,
    namespace: string,
    scripts: ScriptIndex | undefined,
): Target {
    for (const other of panel.pages) {
        if (other === page || other.origin.kind === 'generated') {
            continue;
        }
        for (const item of other.items) {
            if (!isRecord(item) || !isRecord(item.data) || constText(item.data.setNavi) !== page.name) {
                continue;
            }
            return targetOf(
                other.origin,
                namespace,
                { adminIndex: adminIndexOf(item) },
                { scripts, pageName: other.name },
            );
        }
    }
    const owner = panel.pages.find(
        other => other.origin.kind !== 'generated' && page.name.startsWith(`device-${other.name}-`),
    );
    return owner ? targetOf(owner.origin, namespace, undefined, { scripts, pageName: owner.name }) : {};
}

/**
 * The ids an item of a script page is written with: the script names the channel (`id: 'alias.0.Lamp'`) or a state.
 *
 * @param leaves states of the item
 * @returns channels first, then the states
 */
function scriptIdsOf(leaves: readonly Leaf[]): string[] {
    const states = leaves.filter(l => !l.pattern && !l.runtime).map(l => l.id);
    const channels = states.map(id => id.split('.').slice(0, -1).join('.')).filter(id => id.split('.').length > 2);
    return [...new Set([...channels, ...states])];
}

/**
 * The usages of the configured panels.
 *
 * @param panels snapshot of the panels
 * @param options namespace, filter and translation
 * @returns the usages
 */
export function collectStateUsages(
    panels: readonly UsagePanelSource[],
    options: CollectStateUsagesOptions,
): StateUsage[] {
    const { namespace } = options;
    const scripts =
        options.scripts instanceof ScriptIndex
            ? options.scripts
            : options.scripts
              ? new ScriptIndex(options.scripts)
              : undefined;
    const translateCache = new Map<string, string>();
    const t = (label: Label): string => {
        if ('raw' in label) {
            return label.raw;
        }
        let text = translateCache.get(label.key);
        if (text === undefined) {
            text = options.translate(label.key);
            translateCache.set(label.key, text);
        }
        return label.arg !== undefined ? text.replace('%s', label.arg) : text.replace(/\s*%s/, '').trim();
    };
    const wanted = options.ids ? new Set(options.ids) : undefined;
    const wantedList = options.ids ?? [];
    const isWanted = (leaf: Leaf): boolean => {
        if (!wanted) {
            return true;
        }
        if (!leaf.pattern) {
            return wanted.has(leaf.id);
        }
        const reg = globToRegExp(leaf.id);
        return wantedList.some(id => reg.test(id));
    };

    const collected = new Map<string, Collected>();
    const add = (
        place: { key: string; where: string[]; active: boolean; target: Target },
        leaves: readonly Leaf[],
    ): void => {
        for (const leaf of leaves) {
            if (!isWanted(leaf)) {
                continue;
            }
            const key = `${place.key}\u0000${leaf.pattern ? 'p' : 's'}\u0000${leaf.id}`;
            let entry = collected.get(key);
            if (!entry) {
                entry = {
                    id: leaf.id,
                    where: place.where,
                    fields: [],
                    access: new Set(),
                    pattern: leaf.pattern,
                    runtime: !!leaf.runtime,
                    active: place.active,
                    link: place.target.link,
                    objectId: place.target.objectId,
                };
                collected.set(key, entry);
            }
            if (!entry.fields.some(f => t(f) === t(leaf.field))) {
                entry.fields.push(leaf.field);
            }
            leaf.access.forEach(a => entry.access.add(a));
            entry.runtime = entry.runtime && !!leaf.runtime;
            // another panel that shows the page while it is not locked there
            entry.active = entry.active || place.active;
        }
    };

    for (const panel of panels) {
        for (const page of panel.pages) {
            const pageLabel = pageLabelOf(page, t);
            const pageActive = !page.locked;
            const pageTarget =
                page.origin.kind === 'generated'
                    ? generatedTarget(panel, page, namespace, scripts)
                    : targetOf(page.origin, namespace, undefined, { scripts, pageName: page.name });
            const pageKey = scopeOf(panel, page);

            // the page itself: its configuration and the data items it built from it
            const pageLeaves = [
                ...collectLeaves(isRecord(page.config) ? page.config.data : undefined, namespace, panel.name),
                ...collectLeaves(
                    isRecord(page.config) && isRecord(page.config.logo) ? { logo: page.config.logo.data } : undefined,
                    namespace,
                    panel.name,
                ),
                ...mediaRuntimeLeaves(page),
                ...(page.kind === 'screensaver'
                    ? [...clockTimerLeaves(page.config), ...knobImageLeaves(page.config)]
                    : []),
            ];
            if (page.card === 'cardThermo2') {
                // the circuits are a list in `data`, each one a place of its own
                const data = isRecord(page.config) ? page.config.data : undefined;
                const circuits = Array.isArray(data) ? data : [];
                circuits.forEach((circuit, i) => {
                    const label = t({ key: 'stateUsage_circuit', arg: String(i + 1) });
                    add(
                        {
                            key: `${pageKey}\u0000c${i}`,
                            where: [pageLabel, label],
                            active: pageActive,
                            target: pageTarget,
                        },
                        collectLeaves(circuit, namespace, panel.name),
                    );
                });
            } else {
                add({ key: pageKey, where: [pageLabel], active: pageActive, target: pageTarget }, pageLeaves);
            }
            if (page.card === 'cardMedia' && Array.isArray(page.resolved)) {
                add(
                    { key: pageKey, where: [pageLabel], active: pageActive, target: pageTarget },
                    collectLeaves(page.resolved, namespace, panel.name),
                );
            }

            // the items
            const placeCount: Record<string, number> = {};
            /** items of a script page with the same ids stand in different lines */
            const idCount = new Map<string, number>();
            page.items.forEach((item, index) => {
                if (!isRecord(item)) {
                    return;
                }
                const adminIndex = adminIndexOf(item);
                const data = isRecord(item.data) ? item.data : undefined;
                const name = data ? constText(data.headline) : undefined;
                let label: string;
                const place = typeof item.modeScr === 'string' ? item.modeScr : undefined;
                // a weather item the adapter added: screensaver › weather › item (no place number, it is not
                // configured at a place)
                const weather = page.kind === 'screensaver' ? weatherItemOf(item) : undefined;
                let weatherWhere: string | undefined;
                if (weather !== undefined) {
                    weatherWhere = t({ key: 'screensaver_weather' });
                    label = t(weatherItemLabel(weather, item.template));
                } else if (page.kind === 'screensaver' && place) {
                    placeCount[place] = (placeCount[place] ?? 0) + 1;
                    const pos = adminIndex !== undefined ? adminIndex + 1 : placeCount[place];
                    const placeKey = SCREENSAVER_PLACES[place];
                    label = `${placeKey ? t({ key: placeKey }) : place} ${pos}`;
                } else {
                    label = t({
                        key: 'stateUsage_item',
                        arg: String(adminIndex !== undefined ? adminIndex + 1 : index + 1),
                    });
                }
                if (name && weather === undefined) {
                    label = `${label}: ${name}`;
                }
                const disabled =
                    data !== undefined && isRecord(data.enabled) && data.enabled.type === 'const'
                        ? data.enabled.constVal === false
                        : false;
                const leaves = [...collectLeaves(data, namespace, panel.name), ...itemRuntimeLeaves(item)];
                const ids = scriptIdsOf(leaves);
                const occurrence = ids[0] !== undefined ? (idCount.get(ids[0]) ?? 0) : 0;
                if (ids[0] !== undefined) {
                    idCount.set(ids[0], occurrence + 1);
                }
                const target =
                    page.origin.kind === 'generated'
                        ? pageTarget
                        : targetOf(
                              page.origin,
                              namespace,
                              { adminIndex, place, weather },
                              { scripts, pageName: page.name, ids, occurrence },
                          );
                add(
                    {
                        key: `${pageKey}\u0000i${index}`,
                        where: weatherWhere !== undefined ? [pageLabel, weatherWhere, label] : [pageLabel, label],
                        active: pageActive && !disabled,
                        target,
                    },
                    leaves,
                );
            });
        }

        // hardware buttons of the panel
        for (const button of panel.buttons) {
            const label = t({
                key: button.side === 'left' ? 'StateObjects.buttons.left' : 'StateObjects.buttons.right',
            });
            add(
                {
                    key: `button\u0000${panel.name}\u0000${button.side}`,
                    where: [panel.label, label],
                    active: true,
                    // the buttons come from the script or the panel table - no link
                    target: {},
                },
                [{ id: button.id, field: { raw: label }, access: button.access }],
            );
        }
    }
    return toUsages([...collected.values()], t);
}

/** more fields than this are shortened to the first {@link FIELDS_SHOWN} */
const FIELDS_MAX = 4;
const FIELDS_SHOWN = 3;

/**
 * The last element of `where`: the fields of an item that use the state, in the order of the configuration, like the
 * lines of the javascript adapter ("Helligkeit, Farbe, Schalter"); more than {@link FIELDS_MAX}: the first three and
 * the number of all of them.
 *
 * @param fields translated field names, each once
 * @returns the text, undefined without a field
 */
export function fieldsText(fields: readonly string[]): string | undefined {
    if (fields.length === 0) {
        return undefined;
    }
    if (fields.length > FIELDS_MAX) {
        return `${fields.slice(0, FIELDS_SHOWN).join(', ')}, … (${fields.length})`;
    }
    return fields.join(', ');
}

/**
 * Turns the collected places into the answer.
 *
 * @param list collected places
 * @param t translation
 * @returns the usages
 */
function toUsages(list: readonly Collected[], t: (label: Label) => string): StateUsage[] {
    return list.map(c => {
        const where = [...c.where];
        const field = fieldsText(c.fields.map(f => t(f)));
        // a button has its label as last element already
        if (field !== undefined && field !== where[where.length - 1]) {
            where.push(field);
        }
        const usage: StateUsage = { id: c.id, where };
        const access = ACCESS_ORDER.filter(a => c.access.has(a));
        if (access.length) {
            usage.access = access;
        }
        if (c.objectId) {
            usage.objectId = c.objectId;
        }
        if (c.link) {
            usage.link = c.link;
        }
        if (c.pattern) {
            usage.pattern = true;
        }
        if (!c.active) {
            usage.active = false;
        }
        if (c.runtime) {
            usage.runtime = true;
        }
        return usage;
    });
}
