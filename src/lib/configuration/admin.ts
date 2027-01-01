import type { NavigationItemConfig, NavigationItemConfigNonNull } from '../classes/navigation';
import { ConfigManager } from '../classes/config-manager';
import {
    applyScreensaverEntry,
    buildScreensaverScriptConfig,
    findScreensaverEntry,
    isScreensaverPage,
    objectNameOf,
    screensaverStateIds,
    type ScreensaverStateInfo,
} from './admin-screensaver';
import { Color } from '../const/Color';
import { mainPageName } from '../const/default-pages';
import { PageThermo2 } from '../pages/pageThermo2';
import { PageMedia } from '../pages/pageMedia';
import { BaseClass } from '../controller/library';
import type { panelConfigPartial } from '../controller/panel';
import { systemNavigation } from '../templates/system-templates';
import * as ShareConfig from '../types/adminShareConfig';
import { screensaverChannelIdOf } from '../types/adminShareConfig';
import { exhaustiveCheck, isPageMenuConfig } from '../types/function-and-const';
import { isKnobListCard } from '../types/knob';
import { resolveSecret } from '../credentials';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import type { NSPanel } from '../types/NSPanel';
import type { PageBase } from '../types/pages';
import { buildChartPageConfig } from '../pages/pageChart';
import { buildPChartPageConfig } from '../pages/pageChartPie';
import { buildPowerPage } from '../pages/pagePower';
import type { AlwaysOnMode } from '../types/types';
import { recordGeneratedPage } from './navigation-overrides';

type PendingNavEntry = {
    pageId: string;
    prev: string | undefined;
    next: string | undefined;
};

/**
 * Names of the navigation nodes contributed by the system templates.
 *
 * They are appended to `option.navigation` only after the admin configuration has been processed
 * (`Panel` concatenates `systemNavigation` after `processentrys()`), so a reference to one of them
 * cannot be found in `option.navigation` yet - it is valid nonetheless.
 */
const systemNavigationNodeNames: ReadonlySet<string> = new Set(
    systemNavigation.filter((node): node is NavigationItemConfigNonNull => node != null).map(node => node.name),
);

/**
 * Maps a navigation target coming from the admin configuration onto the name the adapter resolves
 * against.
 *
 * The admin dropdowns are built from page names, the adapter however looks up navigation *nodes*.
 * The service entry point is the one place where the two differ: its page is named
 * `///unlock`, its navigation node `///service`. Everything else passes through unchanged.
 *
 * @param name Navigation target as stored by the admin, may be undefined.
 * @returns The navigation node name to use, or `undefined` if no target was given.
 */
function resolveNavigationTarget(name: string | undefined): string | undefined {
    return name === ShareConfig.servicePageName ? ShareConfig.serviceNodeName : name;
}

/**
 * A page that belongs to this panel: it has a navigation node (own script, global script), is the
 * screensaver or was generated from a page item (`media-<id>`). A page without any of these was merged
 * in from the script of another panel (`ConfigManager.getConfig`) - it would be dropped later anyway.
 *
 * @param option Panel configuration partial.
 * @param page The page.
 * @returns true when the page must not be replaced.
 */
function belongsToPanel(option: panelConfigPartial, page: PageBase): boolean {
    return (
        option.navigation.some(b => b && b.name === page.uniqueID) ||
        isScreensaverPage(page) ||
        !!option.generatedPageIds?.includes(page.uniqueID)
    );
}

/**
 * Checks a navigation target of the admin configuration: the node must exist and a page must stand behind
 * it. System nodes and the screensaver are always valid - they are added to the panel later.
 *
 * @param option Panel configuration partial (pages and navigation of the script and the admin).
 * @param target Name of the target node, `undefined` for no target.
 * @returns `undefined` when the target is fine, otherwise the reason for the log.
 */
export function navigationTargetProblem(option: panelConfigPartial, target: string | undefined): string | undefined {
    if (target === undefined || systemNavigationNodeNames.has(target) || target === ShareConfig.screensaverTargetPage) {
        return undefined;
    }
    const node = option.navigation.find(b => b?.name === target);
    if (!node) {
        return 'not found';
    }
    if (!option.pages.some(p => p && p.uniqueID === node.page)) {
        return 'has no page (script page dropped or admin page missing)';
    }
    return undefined;
}

/**
 * Name of the panel for the log: the name from the admin panel list, the id (MAC) when it has none.
 *
 * @param option Panel configuration partial.
 * @returns The name to show.
 */
export function panelLabel(option: Pick<panelConfigPartial, 'name' | 'friendlyName'>): string {
    return option.friendlyName || option.name;
}

/**
 * Log message for a screensaver of the admin configuration that is put onto a panel. "Replaces the script
 * screensaver" only when a script delivers one - a configuration without script carries the placeholder
 * screensaver of the empty script template, which is no script screensaver.
 *
 * @param entry Name and mode of the admin screensaver entry.
 * @param entry.name Name of the entry.
 * @param entry.mode Screensaver version of the entry.
 * @param option Panel configuration partial before the admin screensaver is put in.
 * @returns The message.
 */
export function adminScreensaverMessage(
    entry: { name: string; mode: string },
    option: Pick<panelConfigPartial, 'name' | 'friendlyName' | 'withoutScript' | 'pages'>,
): string {
    const replacesScript = option.withoutScript !== true && option.pages.some(p => isScreensaverPage(p));
    return `Screensaver '${entry.name}' (${entry.mode}) from the admin configuration ${replacesScript ? 'replaces the script screensaver of' : 'is used by'} panel '${panelLabel(option)}'`;
}

function shallowDescribe(value: unknown): string {
    if (value === null) {
        return 'null';
    }
    if (Array.isArray(value)) {
        return `Array(${value.length})`;
    }
    if (typeof value === 'object') {
        const obj = value as Record<string, unknown>;
        const keys = Object.keys(obj);
        const entries = keys.map(k => {
            const v = obj[k];
            if (Array.isArray(v)) {
                return `${k}: Array(${v.length})`;
            }
            if (v !== null && typeof v === 'object') {
                return `${k}: {${Object.keys(v).join(', ')}}`;
            }
            return `${k}: ${JSON.stringify(v)}`;
        });
        return `{ ${entries.join(', ')} }`;
    }
    return JSON.stringify(value);
}

/** how long the same message of a page item is not logged again: a page is built once per panel it is assigned to */
export const ITEM_MESSAGE_REPEAT_MS = 60_000;

/** when a message of a page item was logged last, by its text */
const loggedItemMessages = new Map<string, number>();

/**
 * Whether a message of the conversion of a page item is to be logged now: the same text is logged once within
 * {@link ITEM_MESSAGE_REPEAT_MS} - a page assigned to several panels is converted once per panel.
 *
 * @param text the complete log text (with page and item)
 * @param now the time in ms
 * @param logged when a text was logged last (default: shared by all panels of the adapter)
 * @returns true when it was not logged within the time
 */
export function isNewItemMessage(text: string, now: number, logged: Map<string, number> = loggedItemMessages): boolean {
    for (const [key, time] of logged) {
        if (now - time >= ITEM_MESSAGE_REPEAT_MS) {
            logged.delete(key);
        }
    }
    if (logged.has(text)) {
        return false;
    }
    logged.set(text, now);
    return true;
}

export class AdminConfiguration extends BaseClass {
    private pageConfig: ShareConfig.PageContentEntry[] = [];
    /** shared by everything a run of {@link processentrys} builds, deleted at its end */
    private manager: ConfigManager | undefined;

    private getManager(): ConfigManager {
        this.manager ??= new ConfigManager(this.adapter);
        return this.manager;
    }

    /**
     * The headline of an admin page as a state: like the heading of a script page, the id of an existing
     * state is read from the state when the page is drawn.
     *
     * @param headline Headline of the admin entry (text or state id).
     * @returns The state data item, undefined if the headline is no id of an existing state.
     */
    private async stateHeadline(headline: string | undefined): Promise<NSPanel.DataItemsOptions | undefined> {
        if (!headline) {
            return undefined;
        }
        const item = await this.getManager().getFieldAsDataItemConfig(headline);
        return item.type === 'state' ? item : undefined;
    }

    /**
     * The headline data item of an admin page: an existing state is read (see {@link stateHeadline}),
     * anything else is fixed text, an empty headline takes the fallback of the card.
     *
     * @param headline Headline of the admin entry (text or state id).
     * @param fallback Text without a headline.
     * @returns The data item of the headline.
     */
    private async headlineDataItem(headline: string | undefined, fallback: string): Promise<NSPanel.DataItemsOptions> {
        return (await this.stateHeadline(headline)) ?? { type: 'const', constVal: headline || fallback };
    }

    /**
     * Logs the messages of the conversion of a page item that nobody logged yet (e.g. a slot of a device page that
     * was left out) as warnings with page and item - once, also when the page is assigned to several panels.
     *
     * @param page unique name of the page
     * @param index index of the item on the page
     * @param messages the messages, undefined = none
     */
    private logItemMessages(page: string, index: number, messages: readonly string[] | undefined): void {
        for (const message of messages ?? []) {
            const text = `Page '${page}', page item ${index}: ${message}`;
            if (isNewItemMessage(text, Date.now())) {
                this.log.warn(text);
            }
        }
    }
    constructor(adapter: NspanelLovelaceUi) {
        super(adapter, 'AdminConfiguration');
        this.adapter = adapter;
        const resolved = ShareConfig.resolvePageLinks(this.adapter.config.pageConfig || []);
        for (const link of resolved.unresolved) {
            this.log.warn(
                link.problem === 'link'
                    ? `Page link '${link.uniqueName}' points to the page link '${link.target}', links of links are not supported - skipping!`
                    : `Page link '${link.uniqueName}': target page '${link.target}' does not exist - skipping!`,
            );
        }
        this.pageConfig = resolved.entries;
    }

    /**
     * Translation of a key with a hard fallback.
     *
     * `getTranslation` hands back the key itself when it is missing, which would put a token like
     * `unlock_button_default_arm` onto the panel. The fallback keeps that off the display.
     *
     * @param key Translation key of `admin/i18n`.
     * @param fallback Text to use when the key is unknown.
     * @returns Translated text or the fallback.
     */
    private translateWithFallback(key: string, fallback: string): string {
        const translate = this.library?.getTranslation?.bind(this.library);
        const text = translate ? translate(key) : '';
        return text && text !== key ? text : fallback;
    }

    /**
     * Process configurable pages from adapter config and build navigation entries.
     * Orchestrates page creation (phase 1) and deferred navigation chain resolution (phase 2).
     *
     * @param option - Panel configuration partial containing pages and navigation arrays
     */
    public async processentrys(option: panelConfigPartial): Promise<panelConfigPartial> {
        try {
            const pendingNavs = await this.createPagesFromConfig(option);
            this.applyPendingNavigations(option, pendingNavs);
            await this.processScreensaver(option);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            const stack = error instanceof Error ? (error.stack ?? 'no stack') : 'no stack';
            this.log.error(
                `[processentrys] Failed to process panel "${option.name ?? shallowDescribe(option)}": ${msg}\nOption: ${shallowDescribe(option)}\nStack: ${stack}`,
            );
        } finally {
            const manager = this.manager;
            this.manager = undefined;
            await manager?.delete();
        }
        return option;
    }

    /**
     * Replaces the screensaver of the script with the one configured in the admin tab "Screensaver"
     * when an entry lists the topic of the panel. The entry is turned into the script form and handed
     * to `ConfigManager.getScreensaverConfig()`, so items, templates and weather are resolved exactly
     * like on the script path; version, rotation time, swipe, indicator buttons and the clock / date
     * formats of the entry are applied afterwards. Without an entry nothing changes.
     *
     * @param option - Panel configuration partial (pages of the script already inside)
     */
    private async processScreensaver(option: panelConfigPartial): Promise<void> {
        // a web panel is a clone - the admin entries list the topic of the real panel
        const topic = option.sourceTopic ?? option.topic;
        const { entry, others } = findScreensaverEntry(this.adapter.config.screensaverConfig, topic);
        if (!entry) {
            return;
        }
        if (others.length > 0) {
            this.log.warn(
                `Panel '${panelLabel(option)}' (${option.topic}) is listed in several screensavers (${[entry.name, ...others].join(', ')}) - '${entry.name}' is used`,
            );
        }
        const lang = this.adapter.language || 'en';
        const states: Record<string, ScreensaverStateInfo> = {};
        for (const id of screensaverStateIds(entry)) {
            try {
                const obj = await this.adapter.getForeignObjectAsync(id);
                const channelId = screensaverChannelIdOf(id);
                const channel = channelId ? await this.adapter.getForeignObjectAsync(channelId) : null;
                states[id] = {
                    name: objectNameOf(obj, lang),
                    role: typeof obj?.common?.role === 'string' ? obj.common.role : '',
                    type: obj?.type === 'state' && typeof obj.common?.type === 'string' ? obj.common.type : '',
                    channelRole:
                        (channel?.type === 'channel' || channel?.type === 'device') &&
                        typeof channel.common?.role === 'string'
                            ? channel.common.role
                            : '',
                };
            } catch {
                states[id] = {};
            }
        }
        const result = await this.getManager().getScreensaverConfig(
            buildScreensaverScriptConfig(entry, topic, states, this.adapter.config.screensaverNotify ?? []),
            [],
            {
                weatherEntityFixed: entry.weatherEntity !== undefined,
            },
        );
        for (const msg of result.messages) {
            // getScreensaverConfig has already logged the finding
            this.log.debug(`Screensaver '${entry.name}': ${msg}`);
        }
        const page = result.configArray;
        applyScreensaverEntry(page, entry);
        const message = adminScreensaverMessage(entry, option);
        option.pages = option.pages.filter(p => !isScreensaverPage(p));
        option.pages.push(page);
        this.log.info(message);
    }

    /**
     * Builds the runtime page of a cardThermo2 entry.
     *
     * The entry is turned into the script form and handed to the code the script configuration
     * uses (`PageThermo2.getPage`), so alias resolution, mode list and the generated mode /
     * automatic / manual buttons are identical on both paths. The page items of the entry are
     * appended afterwards with their heat-circuit filter; trailing empty slots are dropped, inner
     * ones become placeholders like on the menu pages.
     *
     * @param entry Thermo2 entry as stored by the PageConfig editor.
     * @param alwaysOn Validated always-on mode of the entry.
     * @param generated Receives the pages generated from the page items (`media-<id>`, device pages).
     * @returns The page for the panel configuration; without a usable circuit it has no data.
     */
    private async buildThermo2Page(
        entry: ShareConfig.Thermo2Entry,
        alwaysOn: AlwaysOnMode,
        generated: ScriptConfig.PageType[],
    ): Promise<PageBase> {
        let gridItem = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn,
            dpInit: '',
            config: {
                card: 'cardThermo2',
                scrollType: 'page',
                scrollPresentation: 'classic',
                data: { headline: { type: 'const', constVal: entry.headline || entry.uniqueName } },
                index: 0,
            },
            pageItems: [],
        } as PageBase;
        applyScrollFields(gridItem, entry);
        const messages: string[] = [];
        ({ gridItem } = await PageThermo2.getPage(
            this.getManager(),
            buildThermo2ScriptPage(entry),
            gridItem,
            messages,
        ));
        for (const msg of messages) {
            // getPage has already logged the finding, keep the summary at debug level
            this.log.debug(`cardThermo2 '${entry.uniqueName}': ${msg}`);
        }
        if (
            gridItem.config?.card === 'cardThermo2' &&
            typeof entry.defaultCircuit === 'number' &&
            Number.isInteger(entry.defaultCircuit) &&
            entry.defaultCircuit >= 0
        ) {
            gridItem.config.defaultCircuit = entry.defaultCircuit;
        }

        const items = entry.pageItems ?? [];
        const lastFilled = items.reduceRight<number>((acc, v, i) => (acc === -1 && v != null ? i : acc), -1);
        for (let index = 0; index <= lastFilled; index++) {
            const stored = items[index];
            const item: ShareConfig.AdminPageItemConfig = stored
                ? { ...stored, channelId: ShareConfig.normalizeChannelId(stored.channelId) }
                : { channelId: ShareConfig.emptyChannelValueConfig('empty') };
            const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                item,
                { card: 'cardThermo2', uniqueName: entry.uniqueName, alwaysOn },
                [],
                this.getManager(),
            );
            this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
            if (!result.error && result.pageItem) {
                gridItem.pageItems = gridItem.pageItems ?? [];
                gridItem.pageItems.push({ ...result.pageItem, adminIndex: index });
                if (result.pageConfig) {
                    generated.push(result.pageConfig);
                }
            } else if (result.error) {
                this.log.warn(`Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`);
            }
        }
        this.log.debug(`Generated cardThermo2 page for '${entry.uniqueName}'`);
        return gridItem;
    }

    /**
     * Builds the runtime page of a cardThermo entry (classic thermostat page).
     *
     * The entry is turned into the script form and handed to the code the script configuration
     * uses (`ConfigManager.getPageThermo`), which checks the role of the channel, searches its
     * states and generates the buttons at the bottom from them - the page is identical on both
     * paths. The card has no page items of its own.
     *
     * @param entry Thermo entry as stored by the PageConfig editor.
     * @param alwaysOn Validated always-on mode of the entry.
     * @returns The page for the panel configuration; with an unusable channel it has no data.
     */
    private async buildThermoPage(entry: ShareConfig.ThermoEntry, alwaysOn: AlwaysOnMode): Promise<PageBase> {
        let gridItem: PageBase = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn,
            dpInit: '',
            config: {
                card: 'cardThermo',
                data: { headline: await this.headlineDataItem(entry.headline, entry.uniqueName) },
            },
            pageItems: [],
        };
        let messages: string[] = [];
        ({ gridItem, messages } = await this.getManager().getPageThermo(
            buildThermoScriptPage(entry),
            gridItem,
            messages,
        ));
        for (const msg of messages) {
            // getPageThermo has already logged the finding, keep the summary at debug level
            this.log.debug(`cardThermo '${entry.uniqueName}': ${msg}`);
        }
        this.log.debug(`Generated cardThermo page for '${entry.uniqueName}'`);
        return gridItem;
    }

    /**
     * Builds the runtime page of a cardMedia entry.
     *
     * Same path as cardThermo2: the entry is turned into the script form and handed to
     * `PageMedia.getPage`, which picks the backend and adds the standard items. The own page items
     * of the entry are appended afterwards, so they follow the standard items in the bar.
     *
     * @param entry Media entry as stored by the PageConfig editor.
     * @param alwaysOn Validated always-on mode of the entry.
     * @param generated Receives the pages generated from the page items (`media-<id>`, device pages).
     * @returns The page for the panel configuration; with an unusable player it has no items.
     */
    private async buildMediaPage(
        entry: ShareConfig.MediaEntry,
        alwaysOn: AlwaysOnMode,
        generated: ScriptConfig.PageType[],
    ): Promise<PageBase> {
        let gridItem = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn,
            dpInit: '',
            config: {
                card: 'cardMedia',
                scrollType: 'page',
                scrollPresentation: 'classic',
                data: { headline: { type: 'const', constVal: entry.headline || entry.uniqueName } },
                index: 0,
            },
            pageItems: [],
        } as PageBase;
        applyScrollFields(gridItem, entry);
        const messages: string[] = [];
        ({ gridItem } = await PageMedia.getPage(this.getManager(), buildMediaScriptPage(entry), gridItem, messages));
        for (const msg of messages) {
            // getPage has already logged the finding, keep the summary at debug level
            this.log.debug(`cardMedia '${entry.uniqueName}': ${msg}`);
        }

        const items = entry.pageItems ?? [];
        const lastFilled = items.reduceRight<number>((acc, v, i) => (acc === -1 && v != null ? i : acc), -1);
        for (let index = 0; index <= lastFilled; index++) {
            const stored = items[index];
            const item: ShareConfig.AdminPageItemConfig = stored
                ? { ...stored, channelId: ShareConfig.normalizeChannelId(stored.channelId) }
                : { channelId: ShareConfig.emptyChannelValueConfig('empty') };
            const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                item,
                { card: 'cardMedia', uniqueName: entry.uniqueName, alwaysOn },
                [],
                this.getManager(),
            );
            this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
            if (!result.error && result.pageItem) {
                gridItem.pageItems = gridItem.pageItems ?? [];
                gridItem.pageItems.push({ ...result.pageItem, adminIndex: index });
                if (result.pageConfig) {
                    generated.push(result.pageConfig);
                }
            } else if (result.error) {
                this.log.warn(`Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`);
            }
        }
        this.log.debug(`Generated cardMedia page for '${entry.uniqueName}'`);
        return gridItem;
    }

    /**
     * Phase 1: create all pages from admin config, push stub navigation entries, and collect
     * pending prev/next chain assignments for deferred resolution.
     * home/parent links are applied immediately since they carry no chain dependency.
     *
     * @param option - Panel configuration partial
     */
    private async createPagesFromConfig(option: panelConfigPartial): Promise<PendingNavEntry[]> {
        const entries = this.pageConfig;
        const pendingNavs: PendingNavEntry[] = [];

        // Pages flagged as start page are published under the reserved id. Navigation targets that
        // still use the name from the admin list are translated to that id.
        const mainAliases = new Set(
            entries.filter(e => ShareConfig.isMainPageEntry(e) && e.uniqueName !== mainPageName).map(e => e.uniqueName),
        );
        const resolveTarget = (target: string | undefined): string | undefined =>
            target !== undefined && mainAliases.has(target) ? mainPageName : target;

        for (const entry of entries) {
            if (!entry.navigationAssignment || !entry.card) {
                continue;
            }

            // First pass: Check for ALL_PANELS_SPECIAL_ID assignment
            const allPanelsAssignment = entry.navigationAssignment.find(
                a => a.topic === ShareConfig.ALL_PANELS_SPECIAL_ID,
            );

            // Second pass: Check for this specific panel's assignment (a web panel clone uses the
            // topic of the real panel it was cloned from)
            const panelTopic = option.sourceTopic ?? option.topic;
            const panelAssignment = entry.navigationAssignment.find(a => a.topic === panelTopic);

            // Determine which assignment to use
            let navAssign:
                | {
                      topic: string;
                      navigation?: {
                          next?: string;
                          prev?: string;
                          home?: string;
                          parent?: string;
                      };
                  }
                | undefined;

            if (panelAssignment) {
                // Panel-specific assignment takes precedence
                // Empty navigation means exclude if ALL was used, otherwise default
                if (!panelAssignment.navigation && allPanelsAssignment) {
                    // Explicit exclusion from ALL_PANELS
                    continue;
                }
                navAssign = panelAssignment;
            } else if (allPanelsAssignment) {
                // Use ALL_PANELS assignment
                navAssign = allPanelsAssignment;
            } else {
                // No assignment for this panel
                continue;
            }

            // Create page configuration based on card type
            let newPage: PageBase;
            // pages generated from the page items (`media-<id>`, device pages), added once the page itself is in
            const generatedPages: ScriptConfig.PageType[] = [];

            switch (entry.card) {
                case 'cardAlarm': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: {
                            card: 'cardAlarm',
                            data: {
                                alarmType: { type: 'const', constVal: entry.alarmType || 'unlock' },
                                headline: await this.headlineDataItem(entry.headline, 'Unlock'),
                                ...alarmButtonData(entry, {
                                    arm: this.translateWithFallback('unlock_button_default_arm', 'Arm'),
                                    disarm: this.translateWithFallback('unlock_button_default_disarm', 'Disarm'),
                                }),
                                pin: entry.pin != null ? { type: 'const', constVal: String(entry.pin) } : undefined,
                                approved: { type: 'const', constVal: !!entry.approved },
                                global: { type: 'const', constVal: !!entry.global },
                                setNavi: entry.setNavi ? { type: 'const', constVal: entry.setNavi } : undefined,
                            },
                        },
                        pageItems: [],
                    };
                    break;
                }
                case 'cardQR': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    // the password belongs to an encrypted wifi code only - every other type must not
                    // carry it to the panel, it would stand on the card and inside the scanned code
                    const qrPassword = qrUsesPassword(entry)
                        ? await resolveSecret(this.adapter, entry.qrCredentialId, entry.qrPass)
                        : undefined;
                    if (qrPassword?.source === 'credential') {
                        this.log.debug(
                            `QR page '${entry.uniqueName}': password taken from credential "${qrPassword.name}"`,
                        );
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: {
                            card: 'cardQR',
                            data: {
                                headline: await this.headlineDataItem(entry.headline, 'Page QR'),
                                selType: { type: 'const', constVal: entry.selType || 0 },
                                ssidUrlTel: { type: 'const', constVal: entry.ssidUrlTel || '' },
                                wlantype: { type: 'const', constVal: entry.wlantype || 'WPA2' },
                                wlanhidden: { type: 'const', constVal: !!entry.wlanhidden || false },
                                password: { type: 'const', constVal: qrPassword?.secret ?? '' },
                                pwdhidden: { type: 'const', constVal: !!entry.pwdhidden || false },
                                setState: entry.setState ? { type: 'triggered', dp: entry.setState } : undefined,
                            },
                        },
                        pageItems: [],
                    };
                    break;
                }
                case 'cardTrash': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = dataForcardTrash(entry, await this.stateHeadline(entry.headline));
                    this.log.debug(`Generated trash 1page for '${entry.uniqueName}'`);
                    break;
                }

                case 'cardChart': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: buildChartPageConfig(entry, await this.stateHeadline(entry.headline)),
                        pageItems: [],
                    };
                    break;
                }

                case 'cardPChart': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: buildPChartPageConfig(entry, await this.stateHeadline(entry.headline)),
                        pageItems: [],
                    };
                    break;
                }

                case 'cardPower': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = buildPowerPage(
                        entry,
                        this.adapter,
                        entry.uniqueName,
                        await this.stateHeadline(entry.headline),
                    );
                    this.log.debug(`Generated cardPower page for '${entry.uniqueName}'`);
                    break;
                }
                case 'cardThermo2': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = await this.buildThermo2Page(entry, entry.alwaysOn, generatedPages);
                    break;
                }
                case 'cardThermo': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = await this.buildThermoPage(entry, entry.alwaysOn);
                    break;
                }
                case 'cardMedia': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = await this.buildMediaPage(entry, entry.alwaysOn, generatedPages);
                    break;
                }
                case 'cardGrid':
                case 'cardGrid2':
                case 'cardGrid3': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: {
                            card: entry.card,
                            data: {
                                headline: await this.headlineDataItem(entry.headline, entry.uniqueName),
                            },
                        },
                        pageItems: [],
                    };
                    applyScrollFields(newPage, entry);

                    if (entry.pageItems) {
                        let start = false;
                        for (let index = entry.pageItems.length - 1; index >= 0; index--) {
                            let item = entry.pageItems[index];
                            if (!item && !start) {
                                continue;
                            }
                            start = true;
                            if (!item) {
                                item = { channelId: ShareConfig.emptyChannelValueConfig('empty') };
                            } else {
                                item = { ...item, channelId: ShareConfig.normalizeChannelId(item.channelId) };
                            }
                            const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                                item,
                                { card: entry.card, uniqueName: entry.uniqueName, alwaysOn: entry.alwaysOn },
                                [],
                                this.getManager(),
                            );
                            this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
                            if (!result.error && result.pageItem) {
                                newPage.pageItems = newPage.pageItems ?? [];
                                newPage.pageItems.unshift({ ...result.pageItem, adminIndex: index });
                                if (result.pageConfig) {
                                    generatedPages.unshift(result.pageConfig);
                                }
                            } else if (result.error) {
                                this.log.warn(
                                    `Error processing1 page item ${index} for page '${entry.uniqueName}': ${result.error}`,
                                );
                            }
                        }
                    }

                    break;
                }
                case 'cardEntities':
                case 'cardSchedule': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: {
                            card: entry.card,
                            data: {
                                headline: await this.headlineDataItem(entry.headline, entry.uniqueName),
                            },
                        },
                        pageItems: [],
                    };
                    applyScrollFields(newPage, entry);

                    if (entry.pageItems) {
                        let start = false;
                        for (let index = entry.pageItems.length - 1; index >= 0; index--) {
                            let item = entry.pageItems[index];
                            if (!item && !start) {
                                continue;
                            }
                            start = true;
                            if (!item) {
                                item = { channelId: ShareConfig.emptyChannelValueConfig('empty') };
                            } else {
                                item = { ...item, channelId: ShareConfig.normalizeChannelId(item.channelId) };
                            }
                            const result = await this.adapter.convertAdminPageItemToPageItemConfig(
                                item,
                                { card: entry.card, uniqueName: entry.uniqueName, alwaysOn: entry.alwaysOn },
                                [],
                                this.getManager(),
                            );
                            this.logItemMessages(entry.uniqueName, index, result.unloggedMessages);
                            if (!result.error && result.pageItem) {
                                newPage.pageItems = newPage.pageItems ?? [];
                                newPage.pageItems.unshift({ ...result.pageItem, adminIndex: index });
                                if (result.pageConfig) {
                                    generatedPages.unshift(result.pageConfig);
                                }
                            } else if (result.error) {
                                this.log.warn(
                                    `Error processing page item ${index} for page '${entry.uniqueName}': ${result.error}`,
                                );
                            }
                        }
                    }

                    break;
                }
                case 'popupPage': {
                    if (!isAlwaysOnMode(entry.alwaysOn)) {
                        entry.alwaysOn = 'none';
                    }
                    const index = entry.pageItems?.findIndex(i => !!i) ?? -1;
                    const item = entry.pageItems?.[index];
                    if (!item) {
                        this.log.warn(`Page '${entry.uniqueName}' has no item whose popup it could show, skipping!`);
                        continue;
                    }
                    const { pageItem, error, unloggedMessages } =
                        await this.adapter.convertAdminPageItemToPageItemConfig(
                            { ...item, channelId: ShareConfig.normalizeChannelId(item.channelId) },
                            { card: entry.card, uniqueName: entry.uniqueName, alwaysOn: entry.alwaysOn },
                            [],
                            this.getManager(),
                        );
                    this.logItemMessages(entry.uniqueName, index, unloggedMessages);
                    if (!pageItem) {
                        this.log.warn(`Page '${entry.uniqueName}' skipped: ${error ?? 'no item'}`);
                        continue;
                    }
                    newPage = {
                        uniqueID: entry.uniqueName,
                        hidden: !!entry.hidden,
                        alwaysOn: entry.alwaysOn,
                        dpInit: '',
                        config: {
                            card: 'popupPage',
                            // empty = name of the item
                            data: {
                                headline: entry.headline ? await this.headlineDataItem(entry.headline, '') : undefined,
                            },
                        },
                        pageItems: [{ ...pageItem, adminIndex: index }],
                    };
                    break;
                }
                default: {
                    // every card of the union has a case above - this only guards data of an older or newer admin
                    const unknown = entry as { card?: string; uniqueName?: string };
                    this.log.warn(
                        `Unsupported card type '${unknown.card}' for page '${unknown.uniqueName}', skipping!`,
                    );
                    continue;
                }
            }

            // font of the headline (all cards, cardThermo2 and cardMedia included): unset = font of the page
            if (ShareConfig.isHeadlineFont(entry.headlineFont)) {
                newPage.headlineFont = entry.headlineFont;
            }

            if (ShareConfig.isMainPageEntry(entry)) {
                // Publish the page as the start page of this panel.
                newPage.uniqueID = mainPageName;
            }

            // Check for duplicate page name. The start page may always be replaced by an admin
            // page - being able to define it here is the whole point of it. Any other page needs
            // the global override flag.
            let overrideExisting = this.adapter.config.adminOverridesScriptPages || newPage.uniqueID === mainPageName;
            // A page of the global script configuration gives way to an admin page assigned to this panel by
            // its topic (e.g. after the conversion of the panel script took it over) - pages of the panel's
            // own script still win. The links of the replaced node are not inherited: the node of a global
            // sub page the panel does not link carries the links of the global script (or the provisional
            // `home: main` of the config manager), not the place the admin assignment gives the page.
            let replacesGlobal = false;
            if (
                !overrideExisting &&
                panelAssignment !== undefined &&
                option.globalPageIds?.includes(newPage.uniqueID) &&
                !option.generatedPageIds?.includes(newPage.uniqueID) &&
                option.pages.some((a: PageBase) => a.uniqueID === newPage.uniqueID)
            ) {
                overrideExisting = true;
                replacesGlobal = true;
                this.log.debug(
                    `Page '${newPage.uniqueID}' of the global script configuration is replaced by the admin page assigned to this panel.`,
                );
            }

            // Position and links of the replaced navigation node, reused for the new node below.
            let replacedIndex = -1;
            let replacedNav: NavigationItemConfigNonNull | undefined;

            if (!overrideExisting) {
                const existing = option.pages.find((a: PageBase) => a.uniqueID === newPage.uniqueID);
                if (existing) {
                    // A page of this panel wins. A page merged in from the script of another panel is
                    // replaced by the admin page configured for this panel.
                    if (belongsToPanel(option, existing)) {
                        this.log.warn(`Page with name ${newPage.uniqueID} already exists, skipping!`);
                        continue;
                    }
                    this.log.debug(
                        `Page '${newPage.uniqueID}' of another panel's script is replaced by the admin page configured for this panel.`,
                    );
                    option.pages = option.pages.filter((a: PageBase) => a.uniqueID !== newPage.uniqueID);
                }
            } else {
                // Remove the existing page and take out its navigation node. The node is
                // re-created below under the same name and at the same position, so links of
                // other nodes stay valid - resetting them would tear the navigation ring apart.
                const pageCount = option.pages.length;
                option.pages = option.pages.filter((a: PageBase) => a.uniqueID !== newPage.uniqueID);
                if (option.pages.length !== pageCount) {
                    this.log.debug(`Page '${newPage.uniqueID}' is overridden by the admin configuration.`);
                }
                replacedIndex = option.navigation.findIndex(b => b && b.name === newPage.uniqueID);
                if (replacedIndex !== -1) {
                    replacedNav = replacesGlobal ? undefined : (option.navigation[replacedIndex] ?? undefined);
                    option.navigation.splice(replacedIndex, 1);
                }
            }

            option.pages.push(newPage);
            await this.addGeneratedPages(option, newPage.uniqueID, generatedPages);

            // Build stub navigation entry; chain links are resolved in applyPendingNavigations.
            // Links of a replaced node are inherited so the surrounding chain survives; an
            // explicit prev/next/home/parent from the admin config overwrites them below.
            const navigationEntry: NavigationItemConfig = {
                name: newPage.uniqueID,
                page: newPage.uniqueID,
                right: { single: replacedNav?.right?.single, double: replacedNav?.right?.double },
                left: { single: replacedNav?.left?.single, double: replacedNav?.left?.double },
            };
            if (replacedIndex !== -1) {
                option.navigation.splice(replacedIndex, 0, navigationEntry);
            } else {
                option.navigation.push(navigationEntry);
            }

            const navigation = navAssign.navigation;
            if (!navigation) {
                continue;
            }
            if (entry.card === ShareConfig.popupPageCard) {
                // X leads to the page shown before, there are no links
                continue;
            }

            // The start page has no navigation of its own: its neighbours follow from the pages
            // that point at it (`prev: main` / `next: main`), its home would be a self link. Stored
            // links are kept untouched - they apply again as soon as the entry is no start page.
            // A page literally named `main` (older configurations from before the start page flag)
            // is published as the start node as well, so it is treated the same way.
            if (ShareConfig.isMainPageEntry(entry) || newPage.uniqueID === mainPageName) {
                if (navigation.prev || navigation.next || navigation.parent || navigation.home) {
                    if (ShareConfig.isMainPageEntry(entry)) {
                        this.log.debug(
                            `Page '${entry.uniqueName}' is the start page - its own navigation links are ignored.`,
                        );
                    } else {
                        this.log.warn(
                            `Page '${entry.uniqueName}' is named like the start page but not flagged as start page - it is treated as the start page, its own navigation links are ignored. Flag it as start page in the admin.`,
                        );
                    }
                }
                continue;
            }

            // Apply home/parent immediately – no chain dependency
            const nav = {
                ...navigation,
                prev: resolveNavigationTarget(resolveTarget(navigation.prev)),
                next: resolveNavigationTarget(resolveTarget(navigation.next)),
                home: resolveNavigationTarget(resolveTarget(navigation.home)),
                parent: resolveNavigationTarget(resolveTarget(navigation.parent)),
            };
            // A page must not link to itself - that would dead-end the navigation.
            if (nav.home === newPage.uniqueID) {
                this.log.warn(`Page '${newPage.uniqueID}' has a home link to itself! Removed!`);
                nav.home = undefined;
            }
            if (nav.parent === newPage.uniqueID) {
                this.log.warn(`Page '${newPage.uniqueID}' has a parent link to itself! Removed!`);
                nav.parent = undefined;
            }
            // The start page itself gets no home link - it is the home.
            if (!nav.prev && !nav.next && !nav.home && !nav.parent && newPage.uniqueID !== mainPageName) {
                nav.home = mainPageName;
            }
            if (nav.home) {
                navigationEntry.right!.double = nav.home;
            }
            if (nav.parent) {
                navigationEntry.left!.double = nav.parent;
            }

            // Defer prev/next chain resolution to applyPendingNavigations
            if (nav.prev !== undefined || nav.next !== undefined) {
                pendingNavs.push({
                    pageId: newPage.uniqueID,
                    prev: nav.prev,
                    next: nav.next,
                });
            }
        }

        return pendingNavs;
    }

    /**
     * Adds the pages generated from the page items of an admin page (`media-<id>` behind a media item,
     * the device page of a device item) exactly like the script path does: `ConfigManager.getPageConfig` builds each of them as a sub page
     * with the admin page as parent (navigation node with the parent on a double press), and the page is
     * recorded as generated - its navigation is read-only in the admin. An existing page of the same name
     * that belongs to this panel is kept (the first one wins, like the deduplication of the script path),
     * one merged in from the script of another panel gives way.
     *
     * @param option Panel configuration partial.
     * @param parent Published id of the admin page the items belong to.
     * @param generated Pages handed back by `convertAdminPageItemToPageItemConfig`.
     */
    private async addGeneratedPages(
        option: panelConfigPartial,
        parent: string,
        generated: ScriptConfig.PageType[],
    ): Promise<void> {
        const subPages: ScriptConfig.PageType[] = [];
        for (const page of generated) {
            const id = page.uniqueName;
            if (subPages.some(p => p.uniqueName === id)) {
                // the same item twice on one page
                continue;
            }
            const existing = option.pages.find((a: PageBase) => a.uniqueID === id);
            if (existing) {
                if (option.generatedPageIds?.includes(id)) {
                    // generated from the same item on another page - same content, the first one stays
                    this.log.debug(`Generated page '${id}' of page '${parent}' already exists - kept the first one`);
                    continue;
                }
                if (belongsToPanel(option, existing)) {
                    this.log.warn(
                        `Page '${id}' generated by a page item of page '${parent}' already exists, skipping!`,
                    );
                    continue;
                }
                option.pages = option.pages.filter((a: PageBase) => a.uniqueID !== id);
            }
            page.parent = parent;
            subPages.push(page);
        }
        if (subPages.length === 0) {
            return;
        }
        const { panelConfig } = await this.getManager().getPageConfig(
            { pages: [], subPages },
            { pages: [], navigation: [] },
            [],
        );
        for (const page of panelConfig.pages) {
            option.pages.push(page);
            recordGeneratedPage(option, page.uniqueID);
        }
        option.navigation.push(...panelConfig.navigation);
    }

    /**
     * Phase 2: wire prev/next navigation by building full chains and splicing
     * them into the existing navigation, preserving existing connections.
     *
     * Algorithm:
     * 1. Apply each page's own left/right pointers from its explicit prev/next.
     * 2. Group all pages by their declared `prev` target.
     * 3. Find root insertion points (prevTarget is NOT a pending page) and build
     *    full chains by recursively following sub-groups.
     * 4. Splice each full chain after its prevTarget: if prevTarget had an existing
     *    right pointer, it is moved to the end of the chain (preserving the topology).
     * 5. Handle remaining groups (prevTarget is a pending page not reached from any root).
     * 6. Between admin pages an explicit `next` wins over the `prev` of its target: the target leads
     *    back to the page that names it. A `prev` only fills an empty `next` of its target.
     * 7. For pages that only declare `next` (no prev), splice before next target,
     *    inheriting the target's old left pointer.
     *
     * @param option - Panel configuration partial
     * @param pendingNavs - Pending navigation entries collected in phase 1
     */
    private applyPendingNavigations(option: panelConfigPartial, pendingNavs: PendingNavEntry[]): void {
        if (!pendingNavs.length) {
            return;
        }

        // Build lookup for quick access
        const pendingMap = new Map<string, PendingNavEntry>();
        for (const p of pendingNavs) {
            pendingMap.set(p.pageId, p);
        }

        // The first page that is no pending page when the `prev` links are followed from a page - the
        // page the chain is spliced after.
        const chainRoot = (pageId: string): string | undefined => {
            const seen = new Set<string>();
            let current = pendingMap.get(pageId);
            while (current && current.prev !== undefined && !seen.has(current.pageId)) {
                seen.add(current.pageId);
                if (!pendingMap.has(current.prev)) {
                    return current.prev;
                }
                current = pendingMap.get(current.prev);
            }
            return undefined;
        };

        // Step 1: Apply each page's own explicit prev/next as direct left/right pointers
        for (const pending of pendingNavs) {
            const pageEntry = option.navigation.find(b => b?.name === pending.pageId);
            if (!pageEntry) {
                continue;
            }
            if (pending.prev !== undefined) {
                pageEntry.left = { ...(pageEntry.left ?? {}), single: pending.prev };
            }
            if (pending.next !== undefined) {
                pageEntry.right = { ...(pageEntry.right ?? {}), single: pending.next };
                // A page that names both neighbours sits between them. A successor that is no pending
                // page (e.g. a page of the script) is only linked back by spliceChainAfter when it was the
                // old right of the predecessor - not when the page is spliced in as part of a longer chain,
                // so the back link is set here, but only when the successor still points at the root of
                // the chain (or at nothing / a system node): a page used as a shortcut to a successor
                // somewhere else in the ring leaves the successor's own predecessor in place. Pages with
                // `next` only are handled in step 6.
                if (pending.prev !== undefined && !pendingMap.has(pending.next)) {
                    const nextEntry = option.navigation.find(b => b?.name === pending.next);
                    const current = nextEntry?.left?.single;
                    if (
                        nextEntry &&
                        (current === undefined ||
                            current.startsWith('///') ||
                            systemNavigationNodeNames.has(current) ||
                            current === chainRoot(pending.pageId))
                    ) {
                        nextEntry.left = { ...(nextEntry.left ?? {}), single: pending.pageId };
                    }
                }
            }
        }

        // Step 2: Group pages by their declared `prev` target (preserving definition order)
        const byPrev = new Map<string, string[]>();
        for (const pending of pendingNavs) {
            // the screensaver is no node: nothing can be spliced behind it, the link of step 1 is all there is
            if (pending.prev !== undefined && pending.prev !== ShareConfig.screensaverTargetPage) {
                const list = byPrev.get(pending.prev) ?? [];
                list.push(pending.pageId);
                byPrev.set(pending.prev, list);
            }
        }

        // Step 3: Build full chains from root insertion points and splice into navigation
        const processedGroups = new Set<string>();

        for (const [prevTarget] of byPrev) {
            if (pendingMap.has(prevTarget)) {
                continue; // Not a root – will be reached via sub-group recursion
            }
            const fullChain = this.buildFullChain(prevTarget, byPrev, pendingMap, processedGroups);
            if (fullChain.length) {
                this.spliceChainAfter(prevTarget, fullChain, pendingMap, option);
            }
        }

        // Step 4: Handle remaining groups whose prevTarget is a pending page
        // not reached from any root (e.g. disconnected sub-chains). Pages without a `prev` of their own
        // come first: they are the start of their chain. Starting in the middle would build a part of it
        // that the rest overwrites later. What is left then are pages naming each other in a circle.
        const remaining = [...byPrev.keys()];
        const isChainStart = (pageId: string): boolean => pendingMap.get(pageId)?.prev === undefined;
        for (const prevTarget of [
            ...remaining.filter(isChainStart),
            ...remaining.filter(pageId => !isChainStart(pageId)),
        ]) {
            if (processedGroups.has(prevTarget)) {
                continue;
            }
            const fullChain = this.buildFullChain(prevTarget, byPrev, pendingMap, processedGroups);
            if (fullChain.length) {
                this.spliceChainAfter(prevTarget, fullChain, pendingMap, option);
            }
        }

        // Step 5: Between admin pages an explicit `next` sets the back link of its target, also over a `prev`
        // the target names itself. Done after the chains, they write the left pointers of their members.
        // Script pages are no pending pages, this rule does not apply to them. When several pages with a
        // `prev` name the same `next`, the target keeps the one it already leads back to, else the first
        // one counts. Pages with `next` only are lined up behind it in step 6.
        for (const pending of pendingNavs) {
            if (pending.next === undefined || pending.prev === undefined || !pendingMap.has(pending.next)) {
                continue;
            }
            const nextEntry = option.navigation.find(b => b?.name === pending.next);
            if (!nextEntry || pending.next === pending.pageId) {
                continue;
            }
            const current = pendingMap.get(nextEntry.left?.single ?? '');
            if (current?.prev === undefined || current.next !== pending.next) {
                nextEntry.left = { ...(nextEntry.left ?? {}), single: pending.pageId };
            }
        }

        // Step 6: For pages with only `next` declared (no prev), splice before next target
        for (const pending of pendingNavs) {
            if (pending.next === undefined || pending.prev !== undefined) {
                continue;
            }
            const nextEntry = option.navigation.find(b => b?.name === pending.next);
            if (!nextEntry) {
                continue;
            }
            const pageEntry = option.navigation.find(b => b?.name === pending.pageId);
            if (!pageEntry) {
                continue;
            }
            // Another page was already lined up between this one and the target: the page has its place,
            // lining it up again would close a loop without the target.
            if (pageEntry.right?.single !== pending.next) {
                continue;
            }

            // Save old left of the next target before overwriting
            const oldLeft = nextEntry.left?.single;
            nextEntry.left = { ...(nextEntry.left ?? {}), single: pending.pageId };

            // Splice: inherit the old left so no new loose end is created
            if (oldLeft !== undefined && oldLeft !== pending.pageId && !pageEntry.left?.single) {
                pageEntry.left = { ...(pageEntry.left ?? {}), single: oldLeft };
                const oldLeftEntry = option.navigation.find(b => b?.name === oldLeft);
                if (oldLeftEntry?.right?.single === pending.next) {
                    oldLeftEntry.right = { ...(oldLeftEntry.right ?? {}), single: pending.pageId };
                }
            }
        }

        // Log unresolved references. System nodes are not part of option.navigation yet, a
        // reference to one of them is valid and must not be reported. A node only counts when a page
        // stands behind it - a script page dropped during the conversion leaves its node behind, a link
        // to it opens the system page "navigation faulty" at runtime.
        for (const pending of pendingNavs) {
            for (const side of ['prev', 'next'] as const) {
                const target = pending[side];
                const problem = navigationTargetProblem(option, target);
                if (target !== undefined && problem) {
                    this.log.warn(
                        `Navigation unresolved for '${pending.pageId}': ${side} page '${target}' ${problem}.`,
                    );
                }
            }
        }
    }

    /**
     * Splice a chain of pages after prevTarget, preserving existing connections.
     * If prevTarget.right was already set, the old target is moved to the end
     * of the chain (provided the last element has no explicit next declaration).
     *
     * @param prevTarget - Name of the page to insert after
     * @param fullChain - Ordered list of page IDs to insert
     * @param pendingMap - Lookup map from pageId to PendingNavEntry
     * @param option - Panel configuration partial
     */
    private spliceChainAfter(
        prevTarget: string,
        fullChain: string[],
        pendingMap: Map<string, PendingNavEntry>,
        option: panelConfigPartial,
    ): void {
        const prevEntry = option.navigation.find(b => b?.name === prevTarget);
        const oldRight = prevEntry?.right?.single;

        // A root that names a `next` of its own keeps it (the same rule as for the inner links
        // below): the chain only hangs on to the root by its `left`, and its end is not connected
        // to that explicit successor either - the root's own link stays as it is.
        const rootPending = pendingMap.get(prevTarget);
        const rootHasExternalNext = rootPending?.next !== undefined && rootPending.next !== fullChain[0];

        // Wire: prevTarget.right → chain[0]
        if (prevEntry && !rootHasExternalNext) {
            prevEntry.right = { ...(prevEntry.right ?? {}), single: fullChain[0] };
        }
        const firstEntry = option.navigation.find(b => b?.name === fullChain[0]);
        if (firstEntry) {
            firstEntry.left = { ...(firstEntry.left ?? {}), single: prevTarget };
        }

        // Wire internal chain links
        for (let i = 1; i < fullChain.length; i++) {
            const curr = option.navigation.find(b => b?.name === fullChain[i]);
            const prev = option.navigation.find(b => b?.name === fullChain[i - 1]);

            if (curr) {
                curr.left = { ...(curr.left ?? {}), single: fullChain[i - 1] };
            }
            if (prev) {
                // Only overwrite prev.right when it has no explicit next pointing elsewhere
                const prevPending = pendingMap.get(fullChain[i - 1]);
                const hasExternalNext = prevPending?.next !== undefined && prevPending.next !== fullChain[i];
                if (!hasExternalNext) {
                    prev.right = { ...(prev.right ?? {}), single: fullChain[i] };
                }
            }
        }

        // Splice end: connect last chain element to the old right of prevTarget
        if (oldRight !== undefined && !rootHasExternalNext && !fullChain.includes(oldRight)) {
            const lastId = fullChain[fullChain.length - 1];
            const lastPending = pendingMap.get(lastId);
            const lastEntry = option.navigation.find(b => b?.name === lastId);

            if (lastEntry && !lastPending?.next) {
                lastEntry.right = { ...(lastEntry.right ?? {}), single: oldRight };
                const oldRightEntry = option.navigation.find(b => b?.name === oldRight);
                if (oldRightEntry) {
                    oldRightEntry.left = { ...(oldRightEntry.left ?? {}), single: lastId };
                }
            }
        }
    }

    /**
     * Recursively build a complete chain starting from pages grouped by prevTarget,
     * following sub-groups where a chain member is itself the prevTarget of another group.
     *
     * @param prevTarget - The prevTarget whose group to process
     * @param byPrev - Mapping from prevTarget to list of page IDs
     * @param pendingMap - Lookup map from pageId to PendingNavEntry
     * @param processedGroups - Set of already processed prevTargets (prevents cycles)
     */
    private buildFullChain(
        prevTarget: string,
        byPrev: Map<string, string[]>,
        pendingMap: Map<string, PendingNavEntry>,
        processedGroups: Set<string>,
    ): string[] {
        const pageIds = byPrev.get(prevTarget);
        if (!pageIds || processedGroups.has(prevTarget)) {
            return [];
        }

        processedGroups.add(prevTarget);
        // A root naming one of its group members as `next` puts that member first.
        const groupChain = this.buildChainFromGroup(pageIds, pendingMap, pendingMap.get(prevTarget)?.next);
        const result: string[] = [];

        for (const pageId of groupChain) {
            result.push(pageId);
            // If this page is the prevTarget of another group, recurse to extend the chain
            if (byPrev.has(pageId) && !processedGroups.has(pageId)) {
                const subChain = this.buildFullChain(pageId, byPrev, pendingMap, processedGroups);
                result.push(...subChain);
            }
        }

        return result;
    }

    /**
     * Build an ordered chain from a group of pages that share the same `prev` target.
     * Pages connected via intra-group `next` pointers are ordered first;
     * remaining pages are appended in their original definition order.
     *
     * @param pageIds - Page IDs in the group (definition order)
     * @param pendingMap - Lookup map from pageId to PendingNavEntry
     * @param preferredStart - Page the chain starts with when it is part of the group: the explicit
     * `next` of the page the group hangs behind
     */
    private buildChainFromGroup(
        pageIds: string[],
        pendingMap: Map<string, PendingNavEntry>,
        preferredStart?: string,
    ): string[] {
        const pageSet = new Set(pageIds);

        // Collect next pointers that stay within the group
        const nextInGroup = new Map<string, string>();
        for (const id of pageIds) {
            const p = pendingMap.get(id);
            if (p?.next !== undefined && pageSet.has(p.next)) {
                nextInGroup.set(id, p.next);
            }
        }

        // Chain starts: pages not pointed to as next by any other page in the group. The page the
        // root names as its `next` comes first, whatever points at it.
        const hasIncoming = new Set(nextInGroup.values());
        const starts = pageIds.filter(id => !hasIncoming.has(id) && id !== preferredStart);
        if (preferredStart !== undefined && pageSet.has(preferredStart)) {
            starts.unshift(preferredStart);
        }

        const result: string[] = [];
        const visited = new Set<string>();

        for (const start of starts) {
            let curr: string | undefined = start;
            while (curr !== undefined && pageSet.has(curr) && !visited.has(curr)) {
                visited.add(curr);
                result.push(curr);
                curr = nextInGroup.get(curr);
            }
        }

        // Append any pages not reachable via intra-group links (e.g. cycles or isolated)
        for (const id of pageIds) {
            if (!visited.has(id)) {
                result.push(id);
            }
        }

        return result;
    }
}

/**
 * A limit of a heat circuit as the adapter expects it: a positive number, anything else is left
 * to the adapter default (the editor stores what was typed, an empty field is undefined).
 *
 * @param value Stored limit.
 * @returns The number or undefined.
 */
function thermo2Limit(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Trimmed text of a stored field, undefined when empty.
 *
 * @param value Stored text.
 */
function thermo2Text(value: unknown): string | undefined {
    const text = typeof value === 'string' ? value.trim() : '';
    return text || undefined;
}

/**
 * Icon name of a stored field for the script item (the editor only offers names of the icon list).
 *
 * @param value Stored icon name.
 */
function thermo2Icon(value: unknown): AllIcons | undefined {
    return thermo2Text(value) as AllIcons | undefined;
}

/**
 * '#rrggbb' of the editor as the RGB object of the script; invalid or empty = undefined (adapter default).
 *
 * @param value Stored color.
 */
function thermo2Rgb(value: unknown): ScriptConfig.RGB | undefined {
    const text = thermo2Text(value);
    if (!text || !/^#[0-9a-f]{6}$/i.test(text)) {
        return undefined;
    }
    const c = Color.ConvertHexToRgb(text);
    return { red: c.r, green: c.g, blue: c.b };
}

/**
 * Turns a thermo2 entry into the script form of the page (`thermoItems` + `sortOrder`).
 *
 * A circuit becomes the alias form (`id`) or the data point form (`set`, `thermoId1`, ...)
 * depending on its source; circuits without channel or without set/actual state are skipped,
 * texts are trimmed, empty optional fields are left out so the adapter takes its defaults. The
 * page items are not part of the result - they are converted separately with their filter.
 *
 * @param entry Thermo2 entry as stored by the PageConfig editor.
 * @returns The page in the form of the script configuration.
 */
export function buildThermo2ScriptPage(entry: ShareConfig.Thermo2Entry): ScriptConfig.PageThermo2 {
    const thermoItems: ScriptConfig.PageThermo2Item[] = [];
    for (const circuit of entry.thermoItems ?? []) {
        if (!circuit) {
            continue;
        }
        const modeList = Array.isArray(circuit.modeList)
            ? circuit.modeList.map(m => (typeof m === 'string' ? m.trim() : '')).filter(m => !!m)
            : [];
        const common = {
            name: thermo2Text(circuit.name),
            minValue: thermo2Limit(circuit.minValue),
            maxValue: thermo2Limit(circuit.maxValue),
            stepValue: thermo2Limit(circuit.stepValue),
            icon: thermo2Icon(circuit.icon),
            onColor: thermo2Rgb(circuit.onColor),
            unit: thermo2Text(circuit.unit) ?? '',
            icon2: thermo2Icon(circuit.icon2),
            onColor2: thermo2Rgb(circuit.onColor2),
            unit2: thermo2Text(circuit.unit2),
            iconHeatCycle: thermo2Icon(circuit.iconHeatCycle),
            iconHeatCycleOnColor: thermo2Rgb(circuit.iconHeatCycleOnColor),
            iconHeatCycleOffColor: thermo2Rgb(circuit.iconHeatCycleOffColor),
            modeList: modeList.length ? modeList : undefined,
            power: '',
        };
        if (circuit.source === 'states') {
            const set = thermo2Text(circuit.setState);
            const actual = thermo2Text(circuit.actualState);
            if (!set || !actual) {
                continue;
            }
            thermoItems.push({
                ...common,
                set,
                thermoId1: actual,
                thermoId2: thermo2Text(circuit.humidityState),
                modeId: thermo2Text(circuit.modeState),
            });
            continue;
        }
        const id = thermo2Text(circuit.channelId);
        if (!id) {
            continue;
        }
        thermoItems.push({
            ...common,
            id,
            name2: thermo2Text(circuit.name2),
            iconHeatCycle2: thermo2Icon(circuit.iconHeatCycle2),
            iconHeatCycleOnColor2: thermo2Rgb(circuit.iconHeatCycleOnColor2),
            iconHeatCycleOffColor2: thermo2Rgb(circuit.iconHeatCycleOffColor2),
        });
    }
    const sortOrder = ShareConfig.thermo2SortOrders.includes(entry.sortOrder as ShareConfig.Thermo2SortOrder)
        ? entry.sortOrder
        : undefined;
    return {
        type: 'cardThermo2',
        uniqueName: entry.uniqueName,
        heading: '',
        thermoItems,
        items: [],
        sortOrder,
    };
}

/**
 * A stored limit of the classic thermostat page, passed on unchanged: the adapter interprets the
 * number itself (tenths of a degree or degrees, see `ShareConfig.ThermoEntry`). Anything that is
 * not a finite number is left out so the adapter takes the limits of the set temperature state.
 *
 * @param value Stored limit.
 */
function thermoLimit(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Turns a thermo entry into the script form of the classic thermostat page (`items[0]`).
 *
 * The channel and the unit are trimmed, empty optional fields are left out so the adapter takes
 * its defaults, the limits are passed on unchanged. The result is what `getPageThermo` reads of a
 * script page - the fields of the script item it never reads are not part of the admin entry.
 *
 * @param entry Thermo entry as stored by the PageConfig editor.
 * @returns The page in the form of the script configuration.
 */
export function buildThermoScriptPage(entry: ShareConfig.ThermoEntry): ScriptConfig.PageThermo {
    return {
        type: 'cardThermo',
        uniqueName: entry.uniqueName,
        heading: entry.headline || entry.uniqueName,
        items: [
            {
                id: thermo2Text(entry.channelId) ?? '',
                unit: thermo2Text(entry.unit),
                minValue: thermoLimit(entry.minValue),
                maxValue: thermoLimit(entry.maxValue),
                stepValue: thermoLimit(entry.stepValue),
            },
        ],
    };
}

/**
 * Stored volume limit, undefined when empty or not a number (adapter default).
 *
 * @param value Stored value.
 */
function mediaVolume(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * Clean list of names: trimmed, empty and repeated entries dropped.
 *
 * @param list Stored list, may be missing.
 * @returns The list, undefined when nothing is left (adapter default).
 */
function mediaList(list: unknown): string[] | undefined {
    if (!Array.isArray(list)) {
        return undefined;
    }
    const names = [...new Set(list.map(n => (typeof n === 'string' ? n.trim() : '')).filter(n => !!n))];
    return names.length ? names : undefined;
}

/**
 * Turns a media entry into the script form of the page (`media` of `ScriptConfig.PageMedia`).
 *
 * The standard items become `deactivateDefaultItems` / `activateDefaultItems` (opt-in items) / `itemsColorOn` /
 * `itemsColorOff`, the order of the editor `itemsOrder` (left out for the order of the backend), colors the RGB
 * objects of the script, the presets `name?value` strings clamped to the volume range.
 * Empty fields are left out so the backend takes its defaults. The own page items are not part of
 * the result - they are converted separately.
 *
 * @param entry Media entry as stored by the PageConfig editor.
 * @returns The page in the form of the script configuration.
 */
export function buildMediaScriptPage(entry: ShareConfig.MediaEntry): ScriptConfig.PageMedia {
    let minValue = mediaVolume(entry.minValue);
    let maxValue = mediaVolume(entry.maxValue);
    if (minValue !== undefined && maxValue !== undefined && minValue > maxValue) {
        [minValue, maxValue] = [maxValue, minValue];
    }
    const low = minValue ?? ShareConfig.mediaVolumeDefaults.minValue;
    const high = maxValue ?? ShareConfig.mediaVolumeDefaults.maxValue;

    const deactivateDefaultItems: NonNullable<ScriptConfig.PageMediaItem['deactivateDefaultItems']> = {};
    const itemsColorOn: NonNullable<ScriptConfig.PageMediaItem['itemsColorOn']> = {};
    const itemsColorOff: NonNullable<ScriptConfig.PageMediaItem['itemsColorOff']> = {};
    const activateDefaultItems: NonNullable<ScriptConfig.PageMediaItem['activateDefaultItems']> = {};
    for (const [key, config] of Object.entries(entry.toolbar ?? {})) {
        if (!config) {
            continue;
        }
        const item = key as ShareConfig.MediaToolbarItem;
        if (ShareConfig.isMediaOptInToolbarItem(item)) {
            if (config.enabled === true) {
                activateDefaultItems[item] = true;
            }
        } else if (config.enabled === false && item !== 'volumePresets') {
            deactivateDefaultItems[item] = true;
        }
        const on = thermo2Rgb(config.colorOn);
        if (on) {
            itemsColorOn[item] = on;
        }
        const off = thermo2Rgb(config.colorOff);
        if (off && item !== 'volumePresets' && item !== 'timer') {
            itemsColorOff[item] = off;
        }
    }

    const volumePresets = (Array.isArray(entry.volumePresets) ? entry.volumePresets : [])
        .filter(p => p && thermo2Text(p.name) && typeof p.value === 'number' && Number.isFinite(p.value))
        .map(p => `${thermo2Text(p.name)}?${Math.round(Math.min(high, Math.max(low, p.value)))}`);

    const backend = ShareConfig.mediaBackendOf(entry.mediaId);
    const itemsOrder = backend
        ? ShareConfig.mediaToolbarOrderToStore(entry.toolbarOrder, ShareConfig.mediaBackendFeatures[backend].items)
        : undefined;

    const media: ScriptConfig.PageMediaItem = {
        id: thermo2Text(entry.mediaId) ?? '',
        name: thermo2Text(entry.name),
        headlineMode: entry.headlineMode === 'device' ? 'device' : undefined,
        minValue,
        maxValue,
        colorMediaIcon: thermo2Rgb(entry.colorMediaIcon),
        colorMediaArtist: thermo2Rgb(entry.colorMediaArtist),
        colorMediaTitle: thermo2Rgb(entry.colorMediaTitle),
        speakerList: mediaList(entry.speakerList),
        // only an explicit false is written, missing = default (move the music)
        speakerMoveMusic: backend === 'alexa2' && entry.speakerMoveMusic === false ? false : undefined,
        playList: mediaList(entry.playList),
        favoriteList: mediaList(entry.favoriteList),
        volumePresets: volumePresets.length ? volumePresets : undefined,
        deactivateDefaultItems: Object.keys(deactivateDefaultItems).length ? deactivateDefaultItems : undefined,
        itemsColorOn: Object.keys(itemsColorOn).length ? itemsColorOn : undefined,
        itemsColorOff: Object.keys(itemsColorOff).length ? itemsColorOff : undefined,
        activateDefaultItems: Object.keys(activateDefaultItems).length ? activateDefaultItems : undefined,
        itemsOrder,
    };
    for (const key of Object.keys(media) as (keyof ScriptConfig.PageMediaItem)[]) {
        if (media[key] === undefined) {
            delete media[key];
        }
    }
    return {
        type: 'cardMedia',
        uniqueName: entry.uniqueName,
        heading: '',
        media,
        items: [],
    };
}

/**
 * Sets the scroll settings of an admin entry on a page built on PageMenu (same fields
 * config-manager.ts sets from the script page) and, on a list page, how a knob draws the list. Other cards are left
 * untouched.
 *
 * @param page Page under construction.
 * @param entry Scroll fields of the admin entry.
 */
export function applyScrollFields(page: PageBase, entry: ShareConfig.PageScrollFields): void {
    const config = page.config;
    if (!config || !ShareConfig.isScrollCard(config.card) || !isPageMenuConfig(config)) {
        return;
    }
    const scroll = ShareConfig.normalizeScrollFields(entry, config.card);
    config.scrollType = scroll.scrollType;
    config.scrollPresentation = scroll.scrollPresentation;
    if (scroll.scrollPresentation === 'auto' && config.scrollPresentation === 'auto') {
        config.scrollAutoTiming = scroll.scrollAutoTiming;
    }
    if (entry.knobListEllipse === true && isKnobListCard(config.card)) {
        config.knobListEllipse = true;
    }
}

function isAlwaysOnMode(F: any): F is AlwaysOnMode {
    const R = F as AlwaysOnMode;
    switch (R) {
        case 'always':
        case 'none':
        case 'ignore':
        case 'action':
            return true;
        default:
            exhaustiveCheck(R);
            return false;
    }
}

/**
 * Texts of the eight alarm buttons as the page takes them.
 *
 * The panel shows `button1` to `button4` while the page is disarmed (the arm buttons) and
 * `button5` to `button8` while it is armed (the disarm buttons). Every button stands on its own:
 * an empty arm button must not remove the disarm button of the same row.
 *
 * An alarm system needs both top buttons: without `button1` the page shows nothing while it is
 * disarmed, without `button5` nothing while it is armed - and the user cannot leave that state
 * any more. A configuration that lost them therefore falls back to the given default texts.
 *
 * @param entry Alarm entry of the page configuration.
 * @param defaults Texts for `button1`/`button5` of an alarm system when the entry has none.
 * @param defaults.arm Text of `button1`, the button that arms the system.
 * @param defaults.disarm Text of `button5`, the button that disarms it.
 * @returns One `const` data item per filled button, every other button stays undefined.
 */
export function alarmButtonData(
    entry: ShareConfig.UnlockEntry,
    defaults?: { arm: string; disarm: string },
): Record<
    'button1' | 'button2' | 'button3' | 'button4' | 'button5' | 'button6' | 'button7' | 'button8',
    { type: 'const'; constVal: string } | undefined
> {
    const text = (value: string | undefined): { type: 'const'; constVal: string } | undefined =>
        value ? { type: 'const', constVal: value } : undefined;
    // only an alarm system has the two states - 'unlock' lives with a single button
    const isAlarm = (entry.alarmType ?? 'unlock') === 'alarm';
    const armText = isAlarm ? entry.button1 || defaults?.arm : entry.button1;
    const disarmText = isAlarm ? entry.button5 || defaults?.disarm : entry.button5;
    return {
        button1: text(armText),
        button2: text(entry.button2),
        button3: text(entry.button3),
        button4: text(entry.button4),
        button5: text(disarmText),
        button6: text(entry.button6),
        button7: text(entry.button7),
        button8: text(entry.button8),
    };
}

/**
 * Whether the stored wifi password belongs to the code at all.
 *
 * Only a wifi code (`selType` 1) with an encryption carries a password. `No Password` and the
 * types FREE, URL and TEL must not take it over - the editor hides the field for them, so the user
 * expects the password to be gone.
 *
 * @param entry QR entry of the page configuration.
 * @returns true when the password has to be resolved and handed to the page.
 */
export function qrUsesPassword(entry: ShareConfig.QREntry): boolean {
    return (entry.selType ?? 0) === 1 && (entry.wlantype ?? 'WPA') !== 'nopass';
}

/**
 * The page of a trash card: one item per configured date, each reading its date from `///pageTrash_<page>`.
 *
 * @param entry the trash page of the configuration
 * @param stateHeadline headline state of the admin page, undefined = fixed text of the entry
 * @returns the page
 */
export function dataForcardTrash(entry: ShareConfig.TrashEntry, stateHeadline?: NSPanel.DataItemsOptions): PageBase {
    let newPage: PageBase;

    // clamp first - the number of page items below depends on it (an old configuration may carry undefined or 10)
    if (!(entry.countItems >= 1 && entry.countItems <= 6)) {
        entry.countItems = 6;
    }
    const pageItems = Array.from({ length: entry.countItems }, (_, i) => {
        // Null safe like the trash templates of the screensaver: the source can hold fewer dates than the page has
        // items - a calendar running out of dates, a waste type without a further pickup. Without the guards the
        // read threw on every run (one error per item and run in the log) and left the whole array as the value of
        // the item. Missing date: the item hides itself.
        const trashRead = (result: string): { type: 'internal'; dp: string; read: string } => ({
            type: 'internal' as const,
            dp: `///pageTrash_${entry.uniqueName}`,
            read: `const entry = Array.isArray(val) ? val[${i}] : undefined; return ${result};`,
        });
        return {
            id: `pageItem${i}`,
            role: 'text.list' as const,
            type: 'text' as const,
            data: {
                enabled: trashRead('!!entry'),
                icon: {
                    true: {
                        value: trashRead('entry?.icon ?? null'),
                        color: trashRead('entry?.color ?? null'),
                    },
                },
                entity1: {
                    value: { type: 'const' as const, constVal: true },
                },
                text: {
                    true: trashRead('entry?.text ?? null'),
                    false: undefined,
                },
                text1: {
                    true: trashRead('entry?.text1 ?? null'),
                    false: undefined,
                },
            },
        };
    });

    if (entry.countItems < 6) {
        newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: '',
            template: 'entities.waste-calendar',
            config: {
                card: 'cardEntities',
                data: {
                    headline: stateHeadline ?? { type: 'const', constVal: entry.headline || 'Trash' },
                },
            },
            pageItems: pageItems,
        };
    } else {
        newPage = {
            uniqueID: entry.uniqueName,
            hidden: !!entry.hidden,
            alwaysOn: entry.alwaysOn,
            dpInit: '',
            template: 'entities.waste-calendar',
            config: {
                card: 'cardSchedule',
                data: {
                    headline: stateHeadline ?? { type: 'const', constVal: entry.headline || 'Trash' },
                },
            },
            pageItems: pageItems,
        };
    }

    // Generiere PageItems dynamisch

    return newPage;
}
