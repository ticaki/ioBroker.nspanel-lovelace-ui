import { Color, type RGB } from '../const/Color';
import * as configManagerConst from '../const/config-manager-const';
import {
    isScreensaverBlindPosition,
    pageItemDefaults,
    pageNaviItemDefaults,
    SHUTTER_POSITION_ICON,
} from '../const/page-item-defaults';
import { mainPageName } from '../const/default-pages';
import { normalizeCycleValues } from '../const/screensaver-cycle';
import {
    type CommonStatesValue,
    DEFAULT_CLIMATE_MODES,
    resolveStatesToken,
    withCommonStates,
} from '../const/common-states';
import type { panelConfigPartial } from '../controller/panel';
import { StatesControler } from '../controller/states-controller';
import { PagePower } from '../pages/pagePower';
import { PageChart } from '../pages/pageChart';
import {
    findChartEntryForScript,
    findPowerEntryForScript,
    alexaShowsAlarm,
    copyAlexaTimerConfig,
    isAlexaTimerComplete,
    isAlexaTimerConfig,
    isHmiTextSize,
    isScriptNavigatedChart,
    isScriptNavigatedPower,
    screensaverChannelIdOf,
    screensaverWeatherItemInAll,
} from '../types/adminShareConfig';
import { getStringOrArray } from '../tools/readme';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import type * as pages from '../types/pages';
import * as globals from '../types/function-and-const';
import { exhaustiveCheck } from '../types/function-and-const';
import type { NSPanel } from '../types/NSPanel';
import { BaseClass } from '../controller/library';
import { isNavigationItemConfigArray, type NavigationItemConfig } from './navigation';
import * as fs from 'node:fs';
import path from 'node:path';
import { PageThermo2 } from '../pages/pageThermo2';
import { PageMedia } from '../pages/pageMedia';
import { isPageItemDataItemsOptions } from '../types/type-pageItem';
import { copyEnumListConfig, ENUM_LIST_DEFAULT_ICON, isEnumListConfig } from '../types/enumList';
import { getVersionAsNumber } from '../const/tools';
import { recordGeneratedPage } from '../configuration/navigation-overrides';
import { mergeGlobalConfig } from '../configuration/global-config-merge';

/** Message for an adapter start without any panel configured. */
export const NO_PANELS_CONFIGURED_MESSAGE =
    'No panels configured yet - set up a panel in the admin. Adapter paused until then.';

/**
 * Thrown by {@link ConfigManager.getConfig} when no panel is configured at all. This is not an error of the
 * configuration - the adapter just has nothing to do until a panel is set up in the admin.
 */
export class NoPanelsConfiguredError extends Error {
    constructor() {
        super(NO_PANELS_CONFIGURED_MESSAGE);
        this.name = 'NoPanelsConfiguredError';
    }
}

/** the fields of a script item that make up its name: name, prefix and suffix of the name */
type ItemNameFields = {
    name?: string | null;
    prefixName?: string;
    suffixName?: string;
};

/**
 * Keeps the place of an admin screensaver item ({@link ScriptConfig.ScreenSaverElement.adminIndex}) on the runtime item.
 *
 * @param result runtime item
 * @param item script element it was built from
 * @returns the runtime item
 */
function withAdminIndex(
    result: NSPanel.PageItemDataItemsOptions,
    item: ScriptConfig.ScreenSaverElement,
): NSPanel.PageItemDataItemsOptions {
    if (item.adminIndex !== undefined) {
        result.adminIndex = item.adminIndex;
    }
    return result;
}

export class ConfigManager extends BaseClass {
    //private test: ConfigManager.DeviceState;
    //colorOn: RGB = Color.On;
    //colorOff: RGB = Color.Off;
    colorDefault: RGB = Color.Off;
    dontWrite: boolean = false;
    extraConfigLogging: boolean = false;
    /** script pages skipped on purpose by getPageConfig (the admin provides them) - their node is no mistake */
    private pagesLeftToAdmin = new Set<string>();

    static readonly breakingVersion = '0.6.0';

    statesController: StatesControler | undefined;
    constructor(adapter: NspanelLovelaceUi, dontWrite: boolean = false) {
        super(adapter, 'config-manager');
        this.dontWrite = dontWrite;
        this.statesController = new StatesControler(adapter);
    }

    /**
     * Version of the script template shipped with the adapter (`script/example_sendTo_script_iobroker.ts`).
     *
     * @returns the version, empty if the template is missing
     */
    static getTemplateScriptVersion(): string {
        const file = path.join(__dirname, '../../../script/example_sendTo_script_iobroker.ts');
        if (!fs.existsSync(file)) {
            return '';
        }
        const match = fs.readFileSync(file, 'utf8').match(/const version = '(\d+\.\d+\.\d+)';/);
        return match?.[1] ?? '';
    }

    /**
     * Script configuration for a panel without a script - the script template without its screensaver
     * entries. Everything else comes from the admin configuration, which takes precedence anyway.
     *
     * @param panelTopic topic of the panel
     * @param noScript the panel is marked "panel uses no script" - no placeholder start page
     * @returns a configuration that can be passed to {@link setScriptConfig}
     */
    static getDefaultScriptConfig(panelTopic: string, noScript: boolean = false): ScriptConfig.Config {
        return {
            ...configManagerConst.defaultConfig,
            version: ConfigManager.getTemplateScriptVersion() || ConfigManager.breakingVersion,
            scriptName: configManagerConst.defaultScriptName,
            panelTopic,
            defaultOnColor: { red: 253, green: 216, blue: 53 },
            defaultOffColor: { red: 253, green: 128, blue: 0 },
            defaultBackgroundColor: { red: 29, green: 29, blue: 29 },
            weatherAddDefaultItems: false,
            // "panel uses no script": no placeholder page, the adapter adds its system start page
            pages: noScript ? [] : [{ type: 'cardGrid', uniqueName: mainPageName, heading: 'Die Leere', items: [] }],
            subPages: [],
        };
    }

    /**
     * Sets the script configuration for the panel.
     *
     * @param configuration - The configuration object to set.
     * @returns - A promise that resolves to an array of messages indicating the result of the operation.
     *
     * This method performs the following steps:
     * 1. Merges the provided configuration with the default configuration.
     * 2. Validates the configuration.
     * 3. Checks if the script version meets the required version.
     * 4. Configures the panel settings including topic, name, and colors.
     * 5. Configures the screensaver and pages.
     * 6. Sets up navigation for the panel.
     * 7. Ensures unique page names and handles duplicates.
     * 8. Updates the adapter's foreign object with the new configuration.
     *
     * If any errors occur during the process, they are logged and included in the returned messages..
     */
    async setScriptConfig(configuration: any): Promise<{
        messages: string[];
        panelConfig:
            | (Omit<Partial<panelConfigPartial>, 'pages' | 'navigation'> & {
                  navigation: NavigationItemConfig[];
                  pages: pages.PageBase[];
              })
            | undefined;
    }> {
        if (!configuration || typeof configuration !== 'object') {
            this.log.error(`Invalid configuration from Script: ${configuration || 'undefined'}`);
            return { messages: ['Abort: Invalid configuration'], panelConfig: undefined };
        }
        /* handle global config */
        if (configManagerConst.isGlobalConfig(configuration)) {
            let panelConfig = { pages: [], navigation: [], scriptVersion: '', scriptName: 'missing' } as Omit<
                Partial<panelConfigPartial>,
                'pages' | 'navigation'
            > & {
                navigation: NavigationItemConfig[];
                pages: pages.PageBase[];
            };
            let messages: string[] = [];
            // get all pages from global config
            const tempConfig = { ...configuration, pages: [] };
            ({ panelConfig, messages } = await this.getPageConfig(tempConfig, panelConfig, messages));

            const obj = await this.adapter.getForeignObjectAsync(this.adapter.namespace);
            if (obj && !this.dontWrite) {
                obj.native = obj.native || {};
                obj.native.globalConfigRaw = configuration;
                await this.adapter.setForeignObject(this.adapter.namespace, obj);
            }
            messages.push(`done`);
            return { messages: messages.map(a => a.replaceAll('Error: ', '')), panelConfig };
        }

        configuration.advancedOptions = {
            ...(configManagerConst.defaultConfig.advancedOptions || {}),
            ...(configuration.advancedOptions || {}),
        };

        const config = {
            ...configManagerConst.defaultConfig,
            ...configuration,
        };
        if (!config || !configManagerConst.isConfig(config, this.adapter)) {
            this.log.error(
                `Invalid configuration from Script: ${config ? config.panelName || config.panelTopic || JSON.stringify(config) : 'undefined'}`,
            );
            return { messages: ['Abort: Invalid configuration'], panelConfig: undefined };
        }
        const panelItem = this.adapter.config.panels.find(item => item.topic === config.panelTopic);
        if (!panelItem) {
            this.log.error(`Panel for Topic: ${config.panelTopic} not found in adapter config!`);
            return {
                messages: [
                    `Abort: Topic: ${config.panelTopic} not found in Adapter configuration! Maybe wrong topic?!`,
                ],
                panelConfig: undefined,
            };
        }
        let messages: string[] = [];

        this.log.debug(`Start converting configuration for ${config.panelName || config.panelTopic}`);
        const scriptVersion = ConfigManager.getTemplateScriptVersion();
        const version = getVersionAsNumber(config.version);
        const requiredVersion = getVersionAsNumber(scriptVersion);
        const breakingVersion = getVersionAsNumber(ConfigManager.breakingVersion);

        // "panel uses no script" or no script at all (adapter default configuration): there is no script whose
        // version could be checked or updated - configured in the admin (+ global script) only
        const withoutScript = panelItem.noScript === true || config.scriptName === configManagerConst.defaultScriptName;
        if (withoutScript) {
            messages.push(
                `Panel for Topic: ${config.panelTopic} name: ${panelItem.name} without script - admin configuration only`,
            );
        } else if (version < breakingVersion) {
            messages.push(
                `Update Script! Panel for Topic: ${config.panelTopic} - name: ${panelItem.name} Script version ${config.version} is too low! Aborted! Required version is >=${ConfigManager.breakingVersion}!`,
            );
            this.log.error(messages[messages.length - 1]);
            return { messages, panelConfig: undefined };
        } else if (version < requiredVersion) {
            messages.push(
                `Update your script and/or resend the configuration to the adapter! Panel for Topic: ${config.panelTopic}, name: ${panelItem.name} — script version ${config.version} is below the required version ${scriptVersion}!`,
            );
            this.log.warn(messages[messages.length - 1]);
        } else if (version > requiredVersion) {
            messages.push(
                `Update Adapter! Panel for Topic: ${config.panelTopic} name: ${panelItem.name} Script version ${config.version} is higher than the required version ${scriptVersion}!`,
            );
            this.log.warn(messages[messages.length - 1]);
        } else {
            messages.push(
                `Panel for Topic: ${config.panelTopic} name: ${panelItem.name} Script version ${config.version} is correct!`,
            );
        }

        // start configuration

        // Pages this panel receives from the global script configuration. Reported to the panel so
        // the admin can tell them apart from the pages of the panel script itself.
        const globalPageIds = new Set<string>();

        {
            // merge global config (pure: the configuration of the script itself stays as it was sent)
            const obj = await this.adapter.getForeignObjectAsync(this.adapter.namespace);
            if (obj && obj.native && obj.native.globalConfigRaw) {
                const merged = mergeGlobalConfig(config, obj.native.globalConfigRaw);
                if (merged) {
                    for (const text of merged.warnings) {
                        this.log.warn(text);
                    }
                    messages.push(...merged.messages);
                    for (const id of merged.globalPageIds) {
                        globalPageIds.add(id);
                    }
                    config.pages = merged.pages;
                    config.subPages = merged.subPages;
                    config.navigation = merged.navigation;
                    config.nativePageItems = merged.nativePageItems;
                }
            }
        }
        if (config.advancedOptions && config.advancedOptions.extraConfigLogging) {
            this.extraConfigLogging = true;
            config.advancedOptions.extraConfigLogging = false;
        }

        config.subPages = config.subPages.filter(
            item => config.pages.findIndex(item2 => item.uniqueName === item2.uniqueName) === -1,
        );
        let panelConfig: Omit<Partial<panelConfigPartial>, 'pages' | 'navigation'> & {
            navigation: NavigationItemConfig[];
            pages: pages.PageBase[];
        } = {
            pages: [],
            navigation: [],
            scriptVersion: config.version,
            scriptName: config.scriptName || 'missing',
            withoutScript,
        };

        if (!config.panelTopic) {
            this.log.error(`Required field panelTopic is missing in ${config.panelName || 'unknown'}!`);
            messages.push('Required field panelTopic is missing');
            return { messages: messages, panelConfig: undefined };
        }
        panelConfig.updated = true;
        if (config.panelTopic.endsWith('.cmnd.CustomSend')) {
            panelConfig.topic = config.panelTopic.split('.').slice(0, -2).join('.');
        } else {
            panelConfig.topic = config.panelTopic;
        }
        if (config.panelName) {
            panelConfig.name = config.panelName;
        } else {
            panelConfig.name = `NSPanel-${config.panelTopic}`;
        }
        /*if (config.defaultOnColor) {
            Color. = Color.convertScriptRGBtoRGB(config.defaultOnColor);
        }
        if (config.defaultOffColor) {
            Color. = Color.convertScriptRGBtoRGB(config.defaultOffColor);
        }*/

        // Screensaver configuration
        try {
            const result = await this.getScreensaverConfig(config, messages);
            const screensaver = result.configArray;
            messages = result.messages;
            if (
                screensaver &&
                screensaver.config &&
                (screensaver.config.card === 'screensaver' ||
                    screensaver.config.card === 'screensaver2' ||
                    screensaver.config.card === 'screensaver3' ||
                    screensaver.config.card === 'screensaver5') &&
                config.advancedOptions
            ) {
                screensaver.config.screensaverSwipe = !!config.advancedOptions.screensaverSwipe;
            }
            panelConfig.pages.push(screensaver);
        } catch (error: any) {
            messages.push(`Screensaver configuration error - ${error}`);
            this.log.warn(messages[messages.length - 1]);
        }
        if (config.pages.length > 0) {
            for (let a = 0; a < config.pages.length; a++) {
                const page = config.pages[a];
                let uniqueID = '';
                if (page.type === undefined) {
                    uniqueID = page.native.uniqueID || '';
                } else {
                    uniqueID = page.uniqueName || '';
                }
                if (uniqueID === '') {
                    continue;
                }
                panelConfig.navigation.push({
                    name: uniqueID,
                    left: undefined,
                    right: undefined,
                    page: uniqueID,
                });
            }
            const nav = panelConfig.navigation;
            if (nav && nav.length > 0) {
                const index = nav.findIndex(item => item!.name === mainPageName);
                if (index !== -1) {
                    const item = nav.splice(index, 1)[0];
                    nav.unshift(item);
                }
            }
            if (panelConfig.navigation.length > 0) {
                panelConfig.navigation = panelConfig.navigation.filter(item => item != null);
                if (panelConfig.navigation.length > 1) {
                    panelConfig.navigation = panelConfig.navigation.map((item, index, array) => {
                        if (index === 0) {
                            return {
                                ...item!,
                                left: { single: array[array.length - 1]!.name },
                                right: { single: array[index + 1]!.name },
                            };
                        } else if (index === array.length - 1) {
                            return {
                                ...item!,
                                left: { single: array[index - 1]!.name },
                                right: { single: array[0]!.name },
                            };
                        }
                        return {
                            ...item!,
                            left: { single: array[index - 1]!.name },
                            right: { single: array[index + 1]!.name },
                        };
                    });
                }
                panelConfig.navigation[panelConfig.navigation.length - 1]!.right = { single: '///service' };
                panelConfig.navigation[0]!.left = { single: '///service' };
            }
        }
        const names: string[] = [];
        let double = false;
        for (const pages of [config.subPages, config.pages]) {
            for (const page of pages) {
                if (page && page.type !== undefined) {
                    if (names.includes(page.uniqueName)) {
                        double = true;
                        messages.push(`Abort - double uniqueName ${page.uniqueName} in config!`);
                        this.log.error(messages[messages.length - 1]);
                    } else {
                        names.push(page.uniqueName);
                    }
                }
            }
        }
        if (double) {
            return { messages, panelConfig: undefined };
        }

        this.pagesLeftToAdmin.clear();
        ({ panelConfig, messages } = await this.getPageConfig(config, panelConfig, messages));
        this.reportNodesWithoutPage(panelConfig);

        // Only report ids that really ended up as a page of this panel.
        panelConfig.globalPageIds = panelConfig.pages
            .filter(page => page && page.uniqueID && globalPageIds.has(page.uniqueID))
            .map(page => page.uniqueID);

        // merge both navigations. Remove duplicates from panelConfig.navigation
        const nav1 = config.navigation as NavigationItemConfig[];
        const nav2 = panelConfig.navigation;
        if (nav1 != null && isNavigationItemConfigArray(nav1) && isNavigationItemConfigArray(nav2)) {
            panelConfig.navigation = nav1.concat(nav2);
            panelConfig.navigation = panelConfig.navigation.filter(
                (a, p) => a && panelConfig.navigation.findIndex(b => b && a && b.name === a.name) === p,
            );
        }
        // buttons
        if (configManagerConst.isButton(config.buttonLeft)) {
            panelConfig.buttons = panelConfig.buttons || { left: null, right: null };
            panelConfig.buttons.left = config.buttonLeft;
        } else {
            messages.push(`Button left wrong configured!`);
            this.log.warn(messages[messages.length - 1]);
        }
        if (configManagerConst.isButton(config.buttonRight)) {
            panelConfig.buttons = panelConfig.buttons || { left: null, right: null };
            panelConfig.buttons.right = config.buttonRight;
        } else {
            messages.push(`Button right wrong configured!`);
            this.log.warn(messages[messages.length - 1]);
        }

        if (withoutScript) {
            // no script - the pages come from the admin (+ global script), the adapter adds the start page
        } else if (panelConfig.pages.length === 0) {
            // Valid setup since a script is optional: all pages may live in the admin (e.g. after the
            // script was taken over into the admin). The adapter adds a default start page.
            messages.push(`No pages in the script configuration! Pages from the admin configuration are used.`);
            this.log.info(messages[messages.length - 1]);
        } else if (panelConfig.navigation.length === 0) {
            // Valid setup: the panel can be configured entirely in the admin. The adapter adds a
            // default start page, the admin pages are merged afterwards.
            messages.push(
                `No navigation items found in the script configuration! Pages from the admin configuration are used.`,
            );
            this.log.info(messages[messages.length - 1]);
        } else if (panelConfig.navigation.findIndex(item => item && item.name === mainPageName) === -1) {
            // Not an error any more: the adapter adds a default start page and the admin
            // configuration may provide one as well.
            messages.push(
                `No entry found for '${mainPageName}' in the navigation! A default start page is used unless the admin configuration provides one.`,
            );
            this.log.info(messages[messages.length - 1]);
        }

        const obj = await this.adapter.getForeignObjectAsync(this.adapter.namespace);

        if (obj && !this.dontWrite) {
            if (!obj.native.scriptConfigRaw || !Array.isArray(obj.native.scriptConfigRaw)) {
                obj.native.scriptConfigRaw = [];
            }

            // remove duplicates
            obj.native.scriptConfigRaw = obj.native.scriptConfigRaw.filter(
                (item: any, i: number) =>
                    obj.native.scriptConfigRaw.findIndex((item2: any) => item2.panelTopic === item.panelTopic) === i,
            );
            // remove config with same topic and different name
            obj.native.scriptConfigRaw = obj.native.scriptConfigRaw.filter(
                (item: any) => item.panelTopic !== configuration.panelTopic,
            );
            obj.native.scriptConfigRaw = obj.native.scriptConfigRaw.filter(
                (item: any) => this.adapter.config.panels.findIndex(a => a.topic === item.panelTopic) !== -1,
            );

            obj.native.scriptConfig = obj.native.scriptConfig || [];
            // remove duplicates
            obj.native.scriptConfig = obj.native.scriptConfig.filter(
                (item: any, i: number) =>
                    obj.native.scriptConfig.findIndex((item2: any) => item2.topic === item.topic) === i,
            );
            // remove config with same topic and different name
            obj.native.scriptConfig = obj.native.scriptConfig.filter((item: any) => item.topic !== panelConfig.topic);
            obj.native.scriptConfig = obj.native.scriptConfig.filter(
                (item: any) => this.adapter.config.panels.findIndex(a => a.topic === item.topic) !== -1,
            );

            obj.native.scriptConfigRaw.push(configuration);
            obj.native.scriptConfig.push(panelConfig);
            await this.adapter.setForeignObjectAsync(this.adapter.namespace, obj);
        }
        messages.push(`done`);
        return { messages: messages.map(a => a.replaceAll('Error: ', '')), panelConfig };
    }

    async getPageConfig(
        config: Pick<ScriptConfig.Config, 'pages' | 'subPages'>,
        panelConfig: Omit<Partial<panelConfigPartial>, 'pages' | 'navigation'> & {
            navigation: NavigationItemConfig[];
            pages: pages.PageBase[];
        },
        messages: string[],
    ): Promise<{
        panelConfig: Omit<Partial<panelConfigPartial>, 'pages' | 'navigation'> & {
            navigation: NavigationItemConfig[];
            pages: pages.PageBase[];
        };
        messages: string[];
    }> {
        if (panelConfig.pages === undefined) {
            panelConfig.pages = [];
        }
        if (config.pages) {
            const scriptPages = config.pages.concat(config.subPages || []);
            for (const page of scriptPages) {
                if (!page) {
                    continue;
                }
                if (page.type === undefined && page.native) {
                    if ((config.subPages || []).includes(page)) {
                        let left = page.prev || page.parent || undefined;
                        let right = page.next || page.home || undefined;
                        if (left && left === page.uniqueName) {
                            left = '';
                            messages.push(
                                `Page: ${page.native.uniqueID || 'unknown'} has left navigation to itself! Removed!`,
                            );
                            this.log.warn(messages[messages.length - 1]);
                        }
                        if (right && right === page.uniqueName) {
                            right = '';
                            messages.push(
                                `Page: ${page.native.uniqueID || 'unknown'} has right navigation to itself! Removed!`,
                            );
                            this.log.warn(messages[messages.length - 1]);
                        }
                        if (left || right) {
                            const navItem: NavigationItemConfig = {
                                name: page.native.uniqueID || '',
                                left: left ? (page.prev ? { single: left } : { double: left }) : undefined,
                                right: right ? (page.next ? { single: right } : { double: right }) : undefined,
                                page: page.native.uniqueID,
                            };
                            panelConfig.navigation.push(navItem);
                        } else {
                            const msg = `Page: ${page.native.uniqueID || 'unknown'} dont have any navigation!`;
                            messages.push(msg);
                            //this.log.warn(msg);
                            continue;
                        }
                    }
                    if (page.heading) {
                        page.native.config = page.native.config || {};
                        page.native.config.data = page.native.config.data || {};
                        page.native.config.data.headline = await this.getFieldAsDataItemConfig(page.heading);
                    }
                    panelConfig.pages.push(page.native);
                    continue;
                }
                if (
                    page.type !== 'cardGrid' &&
                    page.type !== 'cardGrid2' &&
                    page.type !== 'cardGrid3' &&
                    page.type !== 'cardEntities' &&
                    page.type !== 'cardThermo' &&
                    page.type !== 'cardThermo2' &&
                    page.type !== 'cardPower' &&
                    page.type !== 'cardChart' &&
                    page.type !== 'cardLChart' &&
                    page.type !== 'cardMedia' &&
                    page.type !== 'cardSchedule' &&
                    page.type !== 'cardQR' &&
                    page.type !== 'cardAlarm' &&
                    page.type !== 'cardUnlock'
                ) {
                    const msg = `${page.heading || 'unknown'} with card type ${page.type} not implemented yet!..`;
                    messages.push(msg);
                    this.log.warn(msg);
                    continue;
                }
                if (!page.uniqueName) {
                    messages.push(
                        `Page ${'heading' in page && page.heading ? page.heading : page.type || 'unknown'} has no uniqueName!`,
                    );
                    this.log.error(messages[messages.length - 1]);
                    continue;
                }

                if (page.type === 'cardQR' || page.type === 'cardAlarm' || page.type === 'cardUnlock') {
                    // Not supported in the script configuration - use the admin configuration for
                    // these cards. Skip the page without a navigation entry, but keep converting
                    // the remaining pages.
                    const msg = `Page: ${page.uniqueName} with card type ${page.type} is only supported in the admin configuration! Skipped!`;
                    messages.push(msg);
                    this.log.warn(msg);
                    this.pagesLeftToAdmin.add(page.uniqueName);
                    continue;
                }
                if ((config.subPages || []).includes(page)) {
                    const left = page.prev || page.parent || undefined;
                    let right = page.next || page.home || undefined;
                    if (!left && !right) {
                        const msg = `Page: ${page.uniqueName} dont have any navigation! Node '${mainPageName}' provisionally added as home!`;
                        messages.push(msg);
                        this.log.warn(msg);
                        page.home = mainPageName;
                        right = page.home;
                    }
                    if (left || right) {
                        const navItem: NavigationItemConfig = {
                            name: page.uniqueName,
                            left: left ? (page.prev ? { single: left } : { double: left }) : undefined,
                            right: right ? (page.next ? { single: right } : { double: right }) : undefined,
                            page: page.uniqueName,
                        };
                        panelConfig.navigation.push(navItem);
                    }
                }

                let gridItem: pages.PageBase = {
                    dpInit: '',
                    alwaysOn: page.alwaysOnDisplay
                        ? typeof page.alwaysOnDisplay === 'boolean'
                            ? 'always'
                            : 'action'
                        : 'none',
                    uniqueID: page.uniqueName || '',

                    hidden: page.hiddenByTrigger || false,
                    config: {
                        card: page.type,
                        data: {
                            headline: await this.getFieldAsDataItemConfig(page.heading || ''),
                        },
                        index: 0,
                    },
                    pageItems: [],
                } as pages.PageBase;
                if (
                    (gridItem.config?.card === 'cardGrid' ||
                        gridItem.config?.card === 'cardGrid2' ||
                        gridItem.config?.card === 'cardGrid3' ||
                        gridItem.config?.card === 'cardEntities' ||
                        gridItem.config?.card === 'cardSchedule' ||
                        gridItem.config?.card === 'cardThermo2' ||
                        gridItem.config?.card === 'cardMedia') &&
                    (page.type === 'cardGrid' ||
                        page.type === 'cardGrid2' ||
                        page.type === 'cardGrid3' ||
                        page.type === 'cardEntities' ||
                        page.type === 'cardSchedule' ||
                        page.type === 'cardThermo2' ||
                        page.type === 'cardMedia')
                ) {
                    gridItem.config.scrollType = page.scrollType || 'page';
                    gridItem.config.scrollPresentation = page.scrollPresentation || 'classic';
                    if (globals.isPageMenuConfig(gridItem.config) && gridItem.config.scrollPresentation === 'auto') {
                        gridItem.config.scrollAutoTiming = ('scrollAutoTiming' in page && page.scrollAutoTiming) || 15;
                    }
                }
                try {
                    if (page.type === 'cardThermo') {
                        ({ gridItem, messages } = await this.getPageThermo(page, gridItem, messages));
                    }
                } catch (error: any) {
                    messages.push(
                        `Configuration error in page thermo ${page.heading || 'unknown'} with uniqueName ${page.uniqueName} - ${error}`,
                    );
                    this.log.warn(messages[messages.length - 1]);
                    continue;
                }
                try {
                    if (page.type === 'cardThermo2') {
                        ({ gridItem, messages } = await PageThermo2.getPage(this, page, gridItem, messages));
                    }
                } catch (error: any) {
                    messages.push(
                        `Configuration error in page thermo2 ${page.heading || 'unknown'} with uniqueName ${page.uniqueName} - ${error}`,
                    );
                    this.log.warn(messages[messages.length - 1]);
                    continue;
                }
                try {
                    if (page.type === 'cardMedia') {
                        ({ gridItem, messages } = await PageMedia.getPage(this, page, gridItem, messages));
                    }
                } catch (error: any) {
                    messages.push(
                        `Configuration error in page media ${page.heading || 'unknown'} with uniqueName ${page.uniqueName} - ${error}`,
                    );
                    this.log.warn(messages[messages.length - 1]);
                    continue;
                }

                // PagePower einlesen
                if (page.type === 'cardPower') {
                    const entry = findPowerEntryForScript(this.adapter.config.pageConfig ?? [], page.uniqueName);
                    if (entry && !isScriptNavigatedPower(entry)) {
                        messages.push(
                            `Power page ${page.uniqueName} gets its navigation in the admin (tab PageConfig) - remove it from the script. Skipped!`,
                        );
                        this.log.warn(messages[messages.length - 1]);
                        this.pagesLeftToAdmin.add(page.uniqueName);
                        continue;
                    }
                    if (entry) {
                        messages.push(
                            `Power page ${page.uniqueName}: the navigation from the script is deprecated - assign it in the admin (tab PageConfig, page ${entry.uniqueName}) and remove the page from the script.`,
                        );
                        this.log.warn(messages[messages.length - 1]);
                        try {
                            gridItem = PagePower.getPowerPageConfigFromEntry(this, entry, gridItem, page);
                        } catch (error: any) {
                            messages.push(`Configuration error in page power ${page.uniqueName} - ${error}`);
                            this.log.warn(messages[messages.length - 1]);
                            continue;
                        }
                    } else {
                        messages.push(`No power page ${page.uniqueName} found in the admin configuration`);
                        this.log.warn(messages[messages.length - 1]);
                        continue;
                    }
                }
                // PageChart einlesen
                if (page.type === 'cardChart' || page.type === 'cardLChart') {
                    const entry = findChartEntryForScript(this.adapter.config.pageConfig ?? [], page.uniqueName);
                    if (entry && !isScriptNavigatedChart(entry)) {
                        messages.push(
                            `Chart page ${page.uniqueName} gets its navigation in the admin (tab PageConfig) - remove it from the script. Skipped!`,
                        );
                        this.log.warn(messages[messages.length - 1]);
                        this.pagesLeftToAdmin.add(page.uniqueName);
                        continue;
                    }
                    if (entry) {
                        messages.push(
                            `Chart page ${page.uniqueName}: the navigation from the script is deprecated - assign it in the admin (tab PageConfig, page ${entry.uniqueName}) and remove the page from the script.`,
                        );
                        this.log.warn(messages[messages.length - 1]);
                        try {
                            gridItem = await PageChart.getChartPageConfigFromEntry(this, entry, gridItem, page);
                        } catch (error: any) {
                            messages.push(`Configuration error in page chart ${page.uniqueName} - ${error}`);
                            this.log.warn(messages[messages.length - 1]);
                            continue;
                        }
                    } else {
                        messages.push(`No chart page ${page.uniqueName} found in the admin configuration`);
                        this.log.warn(messages[messages.length - 1]);
                        continue;
                    }
                }

                if (page.items) {
                    for (let a = 0; a < page.items.length; a++) {
                        const item = page.items[a];
                        if (!item) {
                            continue;
                        }
                        if (page.type === 'cardThermo' && a === 0) {
                            continue;
                        }

                        try {
                            const temp = await this.getPageItemConfig(item, page, messages);
                            const itemConfig = temp.itemConfig;
                            messages = temp.messages;
                            if (itemConfig && gridItem.pageItems) {
                                gridItem.pageItems.push(itemConfig);
                            }
                            if (temp.pageConfig) {
                                temp.pageConfig.parent = page.uniqueName;
                                scriptPages.push(temp.pageConfig);
                                config.subPages.push(temp.pageConfig);
                                // Generated from a page item - its navigation is read-only in the admin
                                recordGeneratedPage(panelConfig, temp.pageConfig.uniqueName);
                            }
                        } catch (error: any) {
                            messages.push(
                                `Configuration error in page ${page.heading || 'unknown'} with uniqueName ${page.uniqueName} pageitem - ${error}`,
                            );
                            this.log.warn(messages[messages.length - 1]);
                        }
                    }
                }
                panelConfig.pages.push(gridItem);
            }
        }
        return { panelConfig, messages };
    }

    /**
     * Logs the navigation nodes of the script whose page was dropped during the conversion (e.g. an empty
     * chart stub): the node stays, so links to it lead to the system page "navigation faulty". Pages the
     * admin takes over on purpose are only logged as debug.
     *
     * @param panelConfig Converted configuration of the panel (pages and navigation of the script).
     * @param panelConfig.pages Converted pages.
     * @param panelConfig.navigation Navigation nodes of the script.
     */
    private reportNodesWithoutPage(panelConfig: { pages: pages.PageBase[]; navigation: NavigationItemConfig[] }): void {
        for (const node of panelConfig.navigation) {
            if (!node || panelConfig.pages.some(p => p && p.uniqueID === node.page)) {
                continue;
            }
            if (this.pagesLeftToAdmin.has(node.page)) {
                this.log.debug(
                    `Script page '${node.page}' is left to the admin configuration - its navigation node stays.`,
                );
            } else {
                this.log.warn(
                    `Script page '${node.page}' was dropped during the conversion (see the message above) - its navigation node stays, links to it show the page "navigation faulty".`,
                );
            }
        }
    }

    async getPageThermo(
        page: ScriptConfig.PageThermo,
        gridItem: pages.PageBase,
        messages: string[],
    ): Promise<{ gridItem: pages.PageBase; messages: string[] }> {
        if (page.type !== 'cardThermo' || !gridItem.config || gridItem.config.card !== 'cardThermo') {
            return { gridItem, messages };
        }
        if (!page.items || !page.items[0]) {
            const msg = `${page.uniqueName}: Thermo page has no item or item 0 has no id!`;
            messages.push(msg);
            this.log.warn(msg);
            return { gridItem, messages };
        }
        const item = page.items[0];
        if (!item || !('id' in item) || !item.id || item.id.endsWith('.')) {
            const msg = `${page.uniqueName} id: ${'id' in item ? item.id : 'invalid'} is invalid!`;
            messages.push(msg);
            this.log.error(msg);
            return { gridItem, messages };
        }

        const o = await this.adapter.getForeignObjectAsync(item.id);
        if (!o || !o.common || !o.common.role) {
            const msg = `${page.uniqueName} id: ${item.id} has a invalid object!`;
            messages.push(msg);
            this.log.error(msg);
            return { gridItem, messages };
        }
        const role = o.common.role as ScriptConfig.channelRoles;

        if (role !== 'thermostat' && role !== 'airCondition') {
            const msg = `${page.uniqueName} id: ${item.id} role '${role}' not supported for cardThermo!`;
            messages.push(msg);
            this.log.error(msg);
            return { gridItem, messages };
        }
        let foundedStates: configManagerConst.checkedDatapointsUnion | undefined;
        try {
            foundedStates = await this.searchDatapointsForItems(
                configManagerConst.requiredScriptDataPoints,
                role,
                item.id,
                messages,
            );
        } catch {
            return { gridItem, messages };
        }
        gridItem.dpInit = item.id;
        gridItem = {
            ...gridItem,
            card: 'cardThermo' as const,
            alwaysOn: 'none',

            items: undefined,
            config: {
                card: 'cardThermo',
                data: {
                    headline: await this.getFieldAsDataItemConfig(page.heading || 'thermostat'),
                    mixed1: {
                        value: { type: 'const', constVal: 'Temperature' },
                    },
                    mixed2: foundedStates[role].ACTUAL
                        ? {
                              value: foundedStates[role].ACTUAL,
                              factor: { type: 'const', constVal: 1 },
                              decimal: { type: 'const', constVal: 1 },
                              unit: item.unit != null ? await this.getFieldAsDataItemConfig(item.unit) : undefined,
                          }
                        : undefined,
                    mixed3: foundedStates[role].HUMIDITY
                        ? {
                              value: { type: 'const', constVal: 'Humidity2' },
                          }
                        : undefined,
                    mixed4: foundedStates[role].HUMIDITY
                        ? {
                              value: foundedStates[role].HUMIDITY,
                              factor: { type: 'const', constVal: 1 },
                              decimal: { type: 'const', constVal: 0 },
                              unit: { type: 'const', constVal: '%' },
                          }
                        : undefined,
                    tempStep: item.stepValue != null ? await this.getFieldAsDataItemConfig(item.stepValue) : undefined,
                    minTemp: item.minValue != null ? await this.getFieldAsDataItemConfig(item.minValue) : undefined,
                    maxTemp: item.maxValue != null ? await this.getFieldAsDataItemConfig(item.maxValue) : undefined,
                    unit: item.unit != null ? await this.getFieldAsDataItemConfig(item.unit) : undefined,
                    set1: foundedStates[role].SET,
                    set2: role === 'airCondition' ? foundedStates[role].SET2 : undefined,
                },
            },
            pageItems: [],
        };
        gridItem.pageItems = gridItem.pageItems || [];
        if (role === 'thermostat' || (role === 'airCondition' && !foundedStates[role].MODE)) {
            //Automatic
            if (foundedStates[role].AUTOMATIC && !foundedStates[role].MANUAL) {
                foundedStates[role].MANUAL = JSON.parse(JSON.stringify(foundedStates[role].AUTOMATIC));
                if (foundedStates[role].MANUAL!.type === 'triggered') {
                    foundedStates[role].MANUAL!.read = 'return !val';
                    foundedStates[role].MANUAL!.write = 'return !val';
                }
            } else if (!foundedStates[role].AUTOMATIC && foundedStates[role].MANUAL) {
                foundedStates[role].AUTOMATIC = JSON.parse(JSON.stringify(foundedStates[role].MANUAL));
                if (foundedStates[role].AUTOMATIC!.type === 'triggered') {
                    foundedStates[role].AUTOMATIC!.read = 'return !val';
                    foundedStates[role].AUTOMATIC!.write = 'return !val';
                }
            }

            if (foundedStates[role].AUTOMATIC) {
                gridItem.pageItems.push({
                    role: 'button',
                    type: 'button',
                    dpInit: '',
                    data: {
                        icon: {
                            true: {
                                value: { type: 'const', constVal: 'alpha-a-circle' },
                                color: { type: 'const', constVal: Color.activated },
                            },
                            false: {
                                value: { type: 'const', constVal: 'alpha-a-circle-outline' },
                                color: { type: 'const', constVal: Color.deactivated },
                            },
                        },
                        entity1: {
                            value: foundedStates[role].AUTOMATIC,
                            set: foundedStates[role].AUTOMATIC,
                        },
                    },
                });
            }
            //Manual
            if (foundedStates[role].MANUAL) {
                gridItem.pageItems.push({
                    role: 'button',
                    type: 'button',
                    dpInit: '',
                    data: {
                        icon: {
                            true: {
                                value: { type: 'const', constVal: 'alpha-m-circle' },
                                color: { type: 'const', constVal: Color.activated },
                            },
                            false: {
                                value: { type: 'const', constVal: 'alpha-m-circle-outline' },
                                color: { type: 'const', constVal: Color.deactivated },
                            },
                        },
                        entity1: {
                            value: foundedStates[role].MANUAL,
                            set: foundedStates[role].MANUAL,
                        },
                    },
                });
            }
            if (foundedStates[role].OFF) {
                gridItem.pageItems.push({
                    role: 'button',
                    type: 'button',
                    dpInit: '',
                    data: {
                        icon: {
                            true: {
                                value: { type: 'const', constVal: 'power-off' },
                                color: { type: 'const', constVal: Color.activated },
                            },
                            false: {
                                value: { type: 'const', constVal: 'power-off' },
                                color: { type: 'const', constVal: Color.deactivated },
                            },
                        },
                        entity1: {
                            value: foundedStates[role].OFF,
                            set: foundedStates[role].OFF,
                        },
                    },
                });
            }
        } else if (foundedStates[role]?.MODE) {
            // airCondition with mode: which buttons exist is decided here, the value a button writes and compares
            // against is resolved at runtime from the current common.states (Dataitem option commonStates)
            let states: CommonStatesValue | readonly string[] = DEFAULT_CLIMATE_MODES;
            let modeType: ioBroker.CommonType | undefined = undefined;
            if (foundedStates[role].MODE.dp) {
                const o = await this.adapter.getForeignObjectAsync(foundedStates[role].MODE.dp);
                if (o?.common?.states) {
                    states = o.common.states;
                }
                modeType = o?.common?.type;
            }

            const tempItem: NSPanel.PageItemDataItemsOptions = {
                role: 'button',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'power-off' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: undefined,
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        // placeholder, every mode below writes its own scripts
                        value: { ...foundedStates[role].MODE, read: `return false` },
                        set: { ...foundedStates[role].MODE, write: `return 0` },
                    },
                },
            };
            if (tempItem?.data?.icon?.true && tempItem?.data?.icon?.false && tempItem?.data?.entity1) {
                const iconActive = tempItem.data.icon.true;
                const iconInactive = tempItem.data.icon.false;
                const entity1 = tempItem.data.entity1;
                const modeDatapoint = foundedStates[role].MODE;
                const pageItems = gridItem.pageItems;
                const pushMode = (token: string, icon: string): void => {
                    if (resolveStatesToken(token, states, modeType) === undefined) {
                        return;
                    }
                    const tokenItem = withCommonStates(modeDatapoint, {
                        mode: 'token',
                        token,
                        defaultStates: [...DEFAULT_CLIMATE_MODES],
                    });
                    if (!tokenItem) {
                        return;
                    }
                    iconActive.value = { type: 'const', constVal: icon };
                    entity1.value = tokenItem;
                    entity1.set = tokenItem;
                    pageItems.push(JSON.parse(JSON.stringify(tempItem)));
                };

                pushMode('OFF', 'power-off');
                // AUTO is the only mode with an inactive icon of its own
                iconInactive.value = { type: 'const', constVal: 'alpha-a-circle-outline' };
                pushMode('AUTO', 'alpha-a-circle');
                // the other modes have no inactive icon of their own - do not inherit the outline A of AUTO
                iconInactive.value = undefined;
                pushMode('COOL', 'snowflake');
                pushMode('HEAT', 'fire');
                pushMode('ECO', 'alpha-e-circle-outline');
                pushMode('FAN_ONLY', 'fan');
                pushMode('DRY', 'water-percent');
            }
        }
        if (foundedStates[role].POWER) {
            gridItem.pageItems.push({
                role: 'button',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'power-standby' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: { type: 'const', constVal: 'power-standby' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].POWER,
                        set: foundedStates[role].POWER,
                    },
                },
            });
        }

        //Boost
        if (foundedStates[role].BOOST) {
            gridItem.pageItems.push({
                role: 'button',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'fast-forward-60' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: { type: 'const', constVal: 'fast-forward-60' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].BOOST,
                        set: foundedStates[role].BOOST,
                    },
                },
            });
        }
        //Fenster
        if (foundedStates[role].WINDOWOPEN) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'window-open-variant' },
                            color: { type: 'const', constVal: Color.open },
                        },
                        false: {
                            value: { type: 'const', constVal: 'window-closed-variant' },
                            color: { type: 'const', constVal: Color.close },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].WINDOWOPEN,
                    },
                },
            });
        }
        //Party
        if (foundedStates[role].PARTY) {
            gridItem.pageItems.push({
                role: 'button',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'party-popper' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: { type: 'const', constVal: 'party-popper' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].PARTY,
                        set: foundedStates[role].PARTY,
                    },
                },
            });
        }
        if (foundedStates[role].MAINTAIN) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'account-wrench' },
                            color: { type: 'const', constVal: Color.bad },
                        },
                        false: {
                            value: { type: 'const', constVal: 'account-wrench' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].MAINTAIN,
                    },
                },
            });
        }
        if (foundedStates[role].UNREACH) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'wifi-off' },
                            color: { type: 'const', constVal: Color.bad },
                        },
                        false: {
                            value: { type: 'const', constVal: 'wifi' },
                            color: { type: 'const', constVal: Color.good },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].UNREACH,
                    },
                },
            });
        }
        if (foundedStates[role].LOWBAT) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'battery-low' },
                            color: { type: 'const', constVal: Color.bad },
                        },
                        false: {
                            value: { type: 'const', constVal: 'battery-high' },
                            color: { type: 'const', constVal: Color.good },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].LOWBAT,
                    },
                },
            });
        }
        if (foundedStates[role].ERROR) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'alert-circle' },
                            color: { type: 'const', constVal: Color.bad },
                        },
                        false: {
                            value: { type: 'const', constVal: 'alert-circle' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].ERROR,
                    },
                },
            });
        }
        if (foundedStates[role].VACATION) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'palm-tree' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: { type: 'const', constVal: 'palm-tree' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].VACATION,
                    },
                },
            });
        }
        if (foundedStates[role].WORKING) {
            gridItem.pageItems.push({
                role: 'indicator',
                type: 'button',
                dpInit: '',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'briefcase-check' },
                            color: { type: 'const', constVal: Color.activated },
                        },
                        false: {
                            value: { type: 'const', constVal: 'briefcase-check' },
                            color: { type: 'const', constVal: Color.deactivated },
                        },
                    },
                    entity1: {
                        value: foundedStates[role].WORKING,
                    },
                },
            });
        }
        if (item.setThermoAlias) {
            if (item.popupThermoMode1 && item.setThermoAlias[0] && (await this.existsState(item.setThermoAlias[0]))) {
                gridItem.pageItems.push({
                    role: '',
                    type: 'input_sel',
                    dpInit: '',
                    data: {
                        entityInSel: {
                            value: { type: 'triggered', dp: item.setThermoAlias[0] },
                        },
                        color: {
                            true: await this.getIconColor(item.onColor, Color.activated),
                            false: await this.getIconColor(item.onColor, Color.deactivated),
                        },
                        headline: item.name ? await this.getFieldAsDataItemConfig(item.name) : undefined,
                        valueList: { type: 'const', constVal: item.popupThermoMode1 },
                    },
                });
            }
            if (item.popupThermoMode2 && item.setThermoAlias[1] && (await this.existsState(item.setThermoAlias[1]))) {
                gridItem.pageItems.push({
                    role: '',
                    type: 'input_sel',
                    dpInit: '',
                    data: {
                        entityInSel: {
                            value: { type: 'triggered', dp: item.setThermoAlias[1] },
                        },
                        color: {
                            true: await this.getIconColor(item.onColor, Color.activated),
                            false: await this.getIconColor(item.onColor, Color.deactivated),
                        },
                        headline: item.name ? await this.getFieldAsDataItemConfig(item.name) : undefined,
                        valueList: { type: 'const', constVal: item.popupThermoMode2 },
                    },
                });
            }
            if (item.popupThermoMode3 && item.setThermoAlias[2] && (await this.existsState(item.setThermoAlias[2]))) {
                gridItem.pageItems.push({
                    role: '',
                    type: 'input_sel',
                    dpInit: '',
                    data: {
                        entityInSel: {
                            value: { type: 'triggered', dp: item.setThermoAlias[2] },
                        },
                        color: {
                            true: await this.getIconColor(item.onColor, Color.activated),
                            false: await this.getIconColor(item.onColor, Color.deactivated),
                        },
                        headline: item.name ? await this.getFieldAsDataItemConfig(item.name) : undefined,
                        valueList: { type: 'const', constVal: item.popupThermoMode3 },
                    },
                });
            }
        }

        return { gridItem, messages };
    }

    isNativePageItem(item: ScriptConfig.PageItem): item is ScriptConfig.PageItemNative {
        return 'native' in item && item.native !== undefined && item.native !== null;
    }
    isPageBaseItem(item: ScriptConfig.PageItem): item is ScriptConfig.PageBaseItem {
        return !('native' in item);
    }

    /**
     * Brings `color_best` of the item's color scale into the form the runtime works with ({r, g, b}) - a script
     * writes it as {red, green, blue}. Done once here, so every card below hands the scale over unchanged.
     *
     * @param item Item of the script.
     */
    private normalizeColorScale(item: ScriptConfig.PageItem): void {
        if (
            this.isPageBaseItem(item) &&
            globals.isIconColorScaleElement(item.colorScale) &&
            item.colorScale.color_best
        ) {
            item.colorScale = globals.normalizeIconColorElement(item.colorScale);
        }
    }

    async getPageNaviItemConfig(
        item: ScriptConfig.PageItem,
        page: ScriptConfig.PageType,
    ): Promise<NSPanel.PageItemDataItemsOptions | undefined> {
        this.normalizeColorScale(item);
        if (this.isNativePageItem(item)) {
            if (!isPageItemDataItemsOptions(item.native)) {
                throw new Error(`Native item is not a valid PageItemDataItemsOptions`);
            }
            if (
                item.navigate &&
                !item.targetPage &&
                !(item.native.data && 'setNavi' in item.native.data && item.native.data.setNavi)
            ) {
                throw new Error(`Navigate true but no targetPage defined in native item`);
            }

            return {
                ...item.native,
                data: {
                    setNavi: { type: 'const', constVal: item.targetPage },
                    ...item.native.data,
                },
            } as NSPanel.PageItemDataItemsOptions;
        }

        if (!globals.isCardMenuRole(page.type) || !item.navigate || !item.targetPage) {
            this.log.warn(`Page type ${page.type} not supported for navigation item!`);
            return undefined;
        }
        let itemConfig: NSPanel.PageItemDataItemsOptions | undefined = undefined;

        const obj =
            'id' in item && item.id && !item.id.endsWith('.')
                ? await this.adapter.getForeignObjectAsync(item.id)
                : undefined;
        if (obj && (!obj.common || !obj.common.role)) {
            throw new Error(`Role missing in ${page.uniqueName}.${'id' in item ? item.id : ''}!`);
        }

        const role = obj ? (obj.common.role as ScriptConfig.channelRoles) : null;
        const commonName =
            obj && obj.common
                ? typeof obj.common.name === 'string'
                    ? obj.common.name
                    : obj.common.name[this.library.getLocalLanguage()]
                : undefined;

        if (item.type === 'custom') {
            return {
                type: 'button',
                data: {
                    setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    setNaviLongPress: item.targetPageLongPress
                        ? await this.getFieldAsDataItemConfig(item.targetPageLongPress)
                        : undefined,
                    longPress: item.longPress ? await this.getFieldAsDataItemConfig(item.longPress) : undefined,
                    icon: {
                        true: {
                            value: await this.getFieldAsDataItemConfig(item.icon || 'gesture-tap-button', true),
                            color: await this.getIconColor(item.onColor, Color.activated),
                        },
                        false: item.icon2
                            ? {
                                  value: await this.getFieldAsDataItemConfig(item.icon2 || 'gesture-tap-button', true),
                                  color: await this.getIconColor(item.offColor, Color.deactivated),
                              }
                            : undefined,
                        scale: globals.isIconColorScaleElement(item.colorScale)
                            ? { type: 'const', constVal: item.colorScale }
                            : undefined,
                        textSize:
                            item.fontSize || item.fontSize == 0
                                ? { type: 'const', constVal: item.fontSize }
                                : undefined,
                    },
                    text1: {
                        true: item.buttonText
                            ? await this.getFieldAsDataItemConfig(item.buttonText ?? '', true)
                            : {
                                  type: 'const',
                                  constVal: 'press',
                              },
                    },
                    text: await this.getItemNameTextEntry(item, commonName || 'Info'),
                },
            };
        }

        const getButtonsTextTrue = async (
            item: ScriptConfig.PageBaseItem,
            def1: string,
        ): Promise<NSPanel.DataItemsOptions> => {
            return item.buttonText
                ? await this.getFieldAsDataItemConfig(item.buttonText, true)
                : item.id && (await this.existsState(`${item.id}.BUTTONTEXT`))
                  ? { type: 'triggered', dp: `${item.id}.BUTTONTEXT` }
                  : await this.getFieldAsDataItemConfig(def1, true);
        };

        const getButtonsTextFalse = async (
            item: ScriptConfig.PageBaseItem,
            def1: string,
        ): Promise<NSPanel.DataItemsOptions> => {
            return item.buttonTextOff
                ? await this.getFieldAsDataItemConfig(item.buttonTextOff, true)
                : item.id && (await this.existsState(`${item.id}.BUTTONTEXTOFF`))
                  ? { type: 'triggered', dp: `${item.id}.BUTTONTEXTOFF` }
                  : await getButtonsTextTrue(item, def1);
        };
        const text1 = {
            true: await getButtonsTextTrue(item, 'press'),
            false: await getButtonsTextFalse(item, 'press'),
        };
        const naviName = await this.getItemNameDataItem(item, commonName || 'Info');
        const naviNameAffixes = await this.getItemNameAffixes(item);
        const text = {
            true: { value: naviName, ...naviNameAffixes },
            false: { value: naviName, ...naviNameAffixes },
            textSize: item.fontSize || item.fontSize == 0 ? { type: 'const', constVal: item.fontSize } : undefined,
        };

        const iconTextDefaults: {
            unit?: NSPanel.DataItemsOptions | null | undefined;
            textSize?: NSPanel.DataItemsOptions | null | undefined;
            prefix?: NSPanel.DataItemsOptions | null | undefined;
            suffix?: NSPanel.DataItemsOptions | null | undefined;
            useValueConditions?: NSPanel.DataItemsOptions | null | undefined;
        } = {
            unit: item.unit ? { type: 'const', constVal: item.unit } : undefined,
            textSize: item.fontSize || item.fontSize == 0 ? { type: 'const', constVal: item.fontSize } : undefined,
            prefix:
                globals.isCardEntitiesType(page.type) && item.prefixValue
                    ? await this.getFieldAsDataItemConfig(item.prefixValue)
                    : undefined,
            suffix:
                globals.isCardEntitiesType(page.type) && item.suffixValue
                    ? await this.getFieldAsDataItemConfig(item.suffixValue)
                    : undefined,
            useValueConditions: item.useValueConditions
                ? await this.getFieldAsDataItemConfig(item.useValueConditions)
                : undefined,
        };

        if (!item.id) {
            return {
                type: 'button',
                data: {
                    setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    icon: {
                        true: {
                            value: await this.getFieldAsDataItemConfig(item.icon || 'gesture-tap-button', true),
                            color: await this.getIconColor(item.onColor, Color.activated),
                        },
                        scale: globals.isIconColorScaleElement(item.colorScale)
                            ? { type: 'const', constVal: item.colorScale }
                            : undefined,
                        maxBri: undefined,
                        minBri: undefined,
                        textSize:
                            item.fontSize || item.fontSize == 0
                                ? { type: 'const', constVal: item.fontSize }
                                : undefined,
                    },
                    text1: text1,
                    text: text,
                },
            };
        }

        if (role == null) {
            throw new Error(`Role missing in ${page.uniqueName}.${item.id}!`);
        }
        if (!configManagerConst.requiredScriptDataPoints[role]) {
            this.log.warn(`Channel role ${role} not supported!`);
            throw new Error(`Channel role ${role} not supported!`);
        }
        const foundedStates: configManagerConst.checkedDatapointsUnion = await this.searchDatapointsForItems(
            configManagerConst.requiredScriptDataPoints,
            role,
            item.id,
            [],
        );

        let valueDisplayRole: pages.DeviceRole = 'iconNotText';
        if (globals.isCardGridType(page.type) && item.useValue) {
            const actual = foundedStates?.[role]?.ACTUAL;
            let t: string | undefined;

            if (actual?.dp) {
                const o = await this.adapter.getForeignObjectAsync(actual.dp);
                t = o?.common?.type as string | undefined;
            } else {
                t = actual?.type;
            }

            valueDisplayRole = t === 'string' || t === 'number' || t === 'mixed' ? 'textNotIcon' : 'iconNotText';
        }
        this.log.debug(
            `page: '${page.type}' Item: '${item.id}', role: '${role}', valueDisplayRole: '${valueDisplayRole}', useValue: ${item.useValue}`,
        );

        item.icon2 = item.icon2 || item.icon;
        switch (role) {
            case 'socket': {
                let icon: AllIcons | undefined;
                let icon2: AllIcons | undefined;
                if (item.role) {
                    switch (item.role) {
                        case 'socket': {
                            icon = 'power-socket-de';
                            icon2 = 'power-socket-de';
                            break;
                        }
                    }
                }
                icon = item.icon || icon || 'power';
                icon2 = item.icon2 || icon2 || 'power-standby';
                const tempItem: NSPanel.PageItemDataItemsOptions = {
                    type: 'button',
                    role: 'button',
                    data: {
                        icon: {
                            true: {
                                value: await this.getFieldAsDataItemConfig(icon || 'gesture-tap-button', true),
                                color: await this.getIconColor(item.onColor, Color.on),
                            },
                            false: {
                                value: await this.getFieldAsDataItemConfig(icon2 || 'gesture-tap-button', true),
                                color: await this.getIconColor(item.offColor, Color.off),
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                            maxBri: undefined,
                            minBri: undefined,
                        },
                        text1: text1,
                        text: text,
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                        },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                itemConfig = tempItem;
                break;
            }
            case 'light':
            case 'dimmer':
            case 'hue':
            case 'rgb':
            case 'rgbSingle':
            case 'ct': {
                const tempItem: NSPanel.PageItemDataItemsOptions = {
                    type: 'button',
                    role: role === 'rgb' ? 'rgbThree' : role,
                    data: {
                        icon: {
                            true: {
                                value: await this.getFieldAsDataItemConfig(item.icon || 'lightbulb', true),
                                color: await this.getIconColor(item.onColor, Color.light),
                            },
                            false: {
                                value: await this.getFieldAsDataItemConfig(item.icon2 || 'lightbulb-outline', true),
                                color: await this.getIconColor(item.offColor, Color.dark),
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                            maxBri: undefined,
                            minBri: undefined,
                        },
                        text1: text1,
                        text: text,
                        entity1: { value: foundedStates[role].ON_ACTUAL },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                itemConfig = tempItem;
                break;
            }
            case undefined:
            case 'button': {
                const tempItem: NSPanel.PageItemDataItemsOptions = {
                    type: 'button',
                    role: '',
                    data: {
                        icon: {
                            true: {
                                value: await this.getFieldAsDataItemConfig(item.icon || 'gesture-tap-button', true),

                                color: await this.getIconColor(item.onColor, Color.activated),
                            },
                            false: {
                                value: await this.getFieldAsDataItemConfig(item.icon2 || 'gesture-tap-button', true),
                                color: await this.getIconColor(item.offColor, Color.deactivated),
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                            maxBri: undefined,
                            minBri: undefined,
                        },
                        text1: text1,
                        text: text,
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                        },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                itemConfig = tempItem;
                break;
            }
            case 'value.humidity':
            case 'humidity': {
                let commonUnit = '';
                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                    if (o && o.common && o.common.unit) {
                        commonUnit = o.common.unit;
                    }
                }

                itemConfig = {
                    type: 'button',
                    dpInit: item.id,
                    role: valueDisplayRole,
                    template: 'button.humidity',
                    data: {
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            unit:
                                item.unit || commonUnit
                                    ? { type: 'const', constVal: item.unit || commonUnit }
                                    : undefined,
                        },
                        icon: {
                            true: {
                                value: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                color: await this.getIconColor(item.onColor, Color.cold),
                                text: {
                                    ...iconTextDefaults,
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            false: {
                                value: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                                color: await this.getIconColor(item.offColor, Color.hot),
                                text: {
                                    ...iconTextDefaults,
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : {
                                      type: 'const',
                                      constVal: { val_min: 0, val_max: 100, val_best: 50, mode: 'triGrad' },
                                  },
                        },
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'value.temperature':
            case 'temperature':
            case 'airCondition':
            case 'thermostat': {
                let commonUnit = '';
                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                    if (o && o.common && o.common.unit) {
                        commonUnit = o.common.unit;
                    }
                }
                itemConfig = {
                    type: 'button',
                    dpInit: item.id,
                    role: valueDisplayRole,
                    template: 'button.temperature',
                    data: {
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            unit:
                                item.unit || commonUnit
                                    ? { type: 'const', constVal: item.unit || commonUnit }
                                    : undefined,
                        },
                        icon: {
                            true: {
                                value: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                color: await this.getIconColor(item.onColor, Color.hot),
                                text: {
                                    ...iconTextDefaults,
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            false: {
                                value: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                                color: await this.getIconColor(item.offColor, Color.cold),
                                text: {
                                    ...iconTextDefaults,
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                        },
                        text: text,
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'gate': {
                let tempMinScale = 100;
                let tempMaxScale = 0;
                if (this.adapter.config.shutterClosedIsZero) {
                    tempMinScale = 0;
                    tempMaxScale = 100;
                }
                if (await this.checkRequiredDatapoints('gate', item, 'feature')) {
                    itemConfig = {
                        template: 'text.gate.isOpen',
                        dpInit: item.id,
                        type: 'button',
                        color: {
                            true: await this.getIconColor(item.onColor, Color.open),
                            false: await this.getIconColor(item.offColor, Color.close),
                            scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                        },
                        icon: {
                            true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                            false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                        },
                        data: {
                            text: text,
                            text1: text1,
                            entity1: {
                                value: foundedStates[role].ACTUAL,
                                minScale: { type: 'const', constVal: item.minValueLevel ?? tempMinScale },
                                maxScale: { type: 'const', constVal: item.maxValueLevel ?? tempMaxScale },
                            },

                            setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                        },
                    };
                } else {
                    itemConfig = {
                        template: 'text.gate.isOpen',
                        dpInit: item.id,
                        type: 'button',
                        color: {
                            true: await this.getIconColor(item.onColor, Color.open),
                            false: await this.getIconColor(item.offColor, Color.close),
                            scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                        },
                        icon: {
                            true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                            false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                        },
                        data: {
                            entity1: { value: foundedStates[role].ACTUAL },

                            text: text,
                            text1: text1,
                            setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                        },
                    };
                }
                break;
            }
            case 'door': {
                itemConfig = {
                    template: 'text.door.isOpen',
                    dpInit: item.id,
                    type: 'button',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.open),
                        false: await this.getIconColor(item.offColor, Color.close),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: { value: foundedStates[role].ACTUAL },
                        text1: text1,
                        text: text,
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'window': {
                itemConfig = {
                    template: 'text.window.isOpen',
                    dpInit: item.id,
                    type: 'button',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.open),
                        false: await this.getIconColor(item.offColor, Color.close),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: { value: foundedStates[role].ACTUAL },
                        text1: text1,
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'media': {
                itemConfig = {
                    template: undefined,
                    type: 'button',
                    role: 'iconNotText',
                    dpInit: item.id,
                    data: {
                        icon: {
                            true: {
                                value: await this.getFieldAsDataItemConfig(item.icon || 'play-box-multiple', true),
                                color: await this.getIconColor(item.onColor, Color.activated),
                            },
                            false: {
                                value: await this.getFieldAsDataItemConfig(
                                    item.icon2 || 'play-box-multiple-outline',
                                    true,
                                ),
                                color: await this.getIconColor(item.offColor, Color.deactivated),
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                        },
                        text: text,
                        entity1: {
                            value: foundedStates[role].STATE,
                        },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'motion': {
                itemConfig = {
                    template: 'text.motion',
                    dpInit: item.id,
                    type: 'button',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.attention),
                        false: await this.getIconColor(item.offColor, Color.deactivated),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: { value: foundedStates[role].ACTUAL },
                        text1: text1,
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'volume': {
                let commonUnit = '';
                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                    if (o && o.common && o.common.unit) {
                        commonUnit = o.common.unit;
                    }
                }
                itemConfig = {
                    template: 'button.volume',
                    dpInit: item.id,
                    type: 'button',
                    role: valueDisplayRole,
                    color: {
                        true: await this.getIconColor(item.onColor, Color.activated),
                        false: await this.getIconColor(item.offColor, Color.deactivated),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            unit:
                                item.unit || commonUnit
                                    ? { type: 'const', constVal: item.unit || commonUnit }
                                    : undefined,
                        },
                        text: text,
                        icon: {
                            false: {
                                value: { type: 'const', constVal: 'volume-mute' },
                                text: {
                                    value: foundedStates[role].ACTUAL,
                                    unit: { type: 'const', constVal: '%' },
                                },
                                color: { type: 'const', constVal: Color.off },
                            },
                            true: {
                                value: foundedStates[role].ACTUAL
                                    ? {
                                          ...foundedStates[role].ACTUAL,
                                          read: `{
                                                            if (val > 66) {
                                                                return 'volume-high';
                                                            }
                                                            if (val > 33) {
                                                                return 'volume-medium';
                                                            }
                                                            if (val > 0) {
                                                                return 'volume-low';
                                                            }
                                                            return 'volume-mute';
                                                        }`,
                                      }
                                    : undefined,
                                text: {
                                    value: foundedStates[role].ACTUAL,
                                    unit: { type: 'const', constVal: '%' },
                                },
                                color: { type: 'const', constVal: Color.on },
                            },
                        },

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'warning': {
                itemConfig = {
                    template: 'text.warning',
                    dpInit: item.id,
                    type: 'button',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.attention),
                        false: await this.getIconColor(item.offColor, Color.deactivated),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'battery': {
                // icon by charge level, flash and color by power: all in the template; onColor = charging,
                // offColor = discharging, the color for neither stays the neutral one of the template
                itemConfig = {
                    template: 'text.battery.channel',
                    dpInit: item.id,
                    type: 'button',
                    color: {
                        true: await this.getIconColor(item.onColor, Color[pageNaviItemDefaults.battery.colorOn]),
                        false: await this.getIconColor(item.offColor, Color[pageNaviItemDefaults.battery.colorOff]),
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        text: text,
                        text1: text1,
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'info': {
                let adapterRole: pages.DeviceRole = '';
                let commonUnit = '';
                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                    if (o?.common?.unit) {
                        commonUnit = o.common.unit;
                    }
                    if (o?.common?.type === 'boolean') {
                        adapterRole = 'iconNotText';
                    } else {
                        adapterRole = valueDisplayRole;
                    }
                }
                itemConfig = {
                    type: 'button',
                    role: adapterRole,
                    template: undefined,
                    data: {
                        icon: {
                            true: {
                                value: item.icon
                                    ? await this.getFieldAsDataItemConfig(item.icon, true)
                                    : {
                                          type: 'const',
                                          constVal: 'information-outline',
                                      },
                                color: await this.getIconColor(item.onColor || `${item.id}.COLORDEC`, Color.activated),
                                text: {
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            false: {
                                value: item.icon2
                                    ? await this.getFieldAsDataItemConfig(item.icon2, true)
                                    : item.icon
                                      ? await this.getFieldAsDataItemConfig(item.icon, true)
                                      : {
                                            type: 'const',
                                            constVal: 'information-off-outline',
                                        },
                                color: await this.getIconColor(
                                    item.offColor || `${item.id}.COLORDEC`,
                                    Color.deactivated,
                                ),
                                text: {
                                    value: foundedStates[role].ACTUAL,
                                },
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                        },
                        text: text,
                        text1: text1,
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                        },

                        entity2: {
                            value: foundedStates[role].ACTUAL,
                            unit: item.unit
                                ? { type: 'const', constVal: item.unit }
                                : { type: 'const', constVal: commonUnit },
                            prefix:
                                globals.isCardEntitiesType(page.type) && item.prefixValue
                                    ? await this.getFieldAsDataItemConfig(item.prefixValue)
                                    : undefined,
                            suffix:
                                globals.isCardEntitiesType(page.type) && item.suffixValue
                                    ? await this.getFieldAsDataItemConfig(item.suffixValue)
                                    : undefined,
                        },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'blind': {
                let tempMinScale = 100;
                let tempMaxScale = 0;
                if (this.adapter.config.shutterClosedIsZero) {
                    tempMinScale = 0;
                    tempMaxScale = 100;
                }
                itemConfig = {
                    template: 'text.shutter.navigation',
                    dpInit: item.id,
                    type: 'button',
                    role: valueDisplayRole,
                    color: {
                        true: await this.getIconColor(item.onColor, Color.open),
                        false: await this.getIconColor(item.offColor, Color.close),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        text1: text1,
                        text: text,
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            minScale: { type: 'const', constVal: item.minValueLevel ?? tempMinScale },
                            maxScale: { type: 'const', constVal: item.maxValueLevel ?? tempMaxScale },
                        },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }

            case 'select': {
                itemConfig = {
                    type: 'button',
                    dpInit: item.id,
                    role: '',
                    template: 'button.select',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.activated),
                        false: await this.getIconColor(item.offColor, Color.deactivated),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            //set: foundedStates[role].SET,
                        },
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'lock': {
                itemConfig = {
                    template: 'text.lock',
                    dpInit: item.id,
                    type: 'button',
                    role: '',
                    color: {
                        true: await this.getIconColor(item.onColor, Color.open),
                        false: await this.getIconColor(item.offColor, Color.close),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        text: text,
                        entity1: foundedStates[role].ACTUAL
                            ? { value: foundedStates[role].ACTUAL }
                            : { value: foundedStates[role].SET },
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'slider': {
                let commonUnit = '';
                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                    if (o && o.common && o.common.unit) {
                        commonUnit = o.common.unit;
                    }
                }
                itemConfig = {
                    template: 'button.slider',
                    dpInit: item.id,
                    type: 'button',
                    role: valueDisplayRole,
                    color: {
                        true: await this.getIconColor(item.onColor, Color.good),
                        false: await this.getIconColor(item.offColor, Color.bad),
                        scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                    },
                    icon: {
                        true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                        false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                    },
                    data: {
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            unit:
                                item.unit || commonUnit
                                    ? { type: 'const', constVal: item.unit || commonUnit }
                                    : undefined,
                        },
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'level.timer': {
                itemConfig = {
                    role: 'button',
                    type: 'button',
                    dpInit: '',

                    data: {
                        icon: {
                            true: {
                                value: { type: 'const', constVal: item.icon || 'timer' },
                                color: await this.getIconColor(item.onColor, Color.activated),
                            },
                            false: {
                                value: { type: 'const', constVal: item.icon2 || 'timer' },
                                color: await this.getIconColor(item.offColor, Color.deactivated),
                            },
                            scale: globals.isIconColorScaleElement(item.colorScale)
                                ? { type: 'const', constVal: item.colorScale }
                                : undefined,
                        },
                        entity1: foundedStates[role].ACTUAL
                            ? {
                                  value: foundedStates[role].ACTUAL,
                              }
                            : undefined,

                        text: text,
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            //case 'cie':
            case 'sensor.alarm.flood': {
                throw new Error(
                    `DP: ${page.uniqueName}.${item.id} - Navigation for channel: ${role} not implemented yet!!`,
                );
            }
            case 'level.mode.fan': {
                itemConfig = {
                    type: 'button',
                    dpInit: item.id,
                    role: '',
                    data: {
                        icon: {
                            true: {
                                value: await this.getFieldAsDataItemConfig(item.icon || 'fan', true),
                                color: await this.getIconColor(item.onColor, Color.Green),
                            },
                            false: {
                                value: await this.getFieldAsDataItemConfig(item.icon2 || 'fan-off', true),
                                color: await this.getIconColor(item.offColor, Color.Red),
                            },
                        },
                        entity1: {
                            value: foundedStates[role].ACTUAL,
                            //set: foundedStates[role].SET,
                        },
                        text: text,

                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            case 'timeTable': {
                itemConfig = {
                    template: 'button.alias.fahrplan.departure',
                    dpInit: item.id,
                    type: 'button',
                    data: {
                        setNavi: item.targetPage ? await this.getFieldAsDataItemConfig(item.targetPage) : undefined,
                    },
                };
                break;
            }
            default:
                exhaustiveCheck(role);

                // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
                throw new Error(`DP: ${page.uniqueName}.${item.id} - Channel role ${role} is not supported!!!`);
        }
        if (!itemConfig) {
            this.log.warn(
                `No configuration generated for item "${item.id}" on page "${page.uniqueName}" (role: ${role}).`,
            );
            return undefined;
        }
        if (item.targetPageLongPress && item.longPress) {
            throw new Error(`You can only use targetPageLongPress or longPress in the same item!`);
        }
        if (item.targetPageLongPress && !itemConfig?.data?.setNaviLongPress) {
            if (itemConfig?.type === 'button' || itemConfig?.type === 'switch') {
                itemConfig.data = itemConfig.data || {};
                itemConfig.data.setNaviLongPress = await this.getFieldAsDataItemConfig(item.targetPageLongPress);
            } else {
                throw new Error(`targetPageLongPress is only supported for button and switch items!`);
            }
        }
        if (item.longPress && !itemConfig?.data?.longPress) {
            if (itemConfig?.type === 'button' || itemConfig?.type === 'switch') {
                itemConfig.data = itemConfig.data || {};
                itemConfig.data.longPress = await this.getFieldAsDataItemConfig(item.longPress);
            } else {
                throw new Error(`longPress is only supported for button and switch items!`);
            }
        }
        if (item.fontSize != null && itemConfig.data?.icon) {
            itemConfig.data.icon = {
                ...itemConfig.data.icon,
                textSize: { type: 'const', constVal: item.fontSize },
            };
        }

        // getPageItemConfig sets the filter for every item - here for the callers of this function itself
        if (item.filter != null) {
            itemConfig.filter = item.filter;
        }
        if (item.enabled === false) {
            if (!itemConfig.data) {
                itemConfig.data = {};
            }
            itemConfig.data.enabled = { type: 'const', constVal: false };
        } else if (await this.existsState(`${item.id}.ENABLED`)) {
            if (!itemConfig.data) {
                itemConfig.data = {};
            }
            itemConfig.data.enabled = { type: 'triggered', dp: `${item.id}.ENABLED` };
        }
        return itemConfig;
    }

    async searchDatapointsForItems(
        db: configManagerConst.requiredDatapoints,
        role: ScriptConfig.channelRoles,
        dpInit: string,
        messages: string[],
    ): Promise<configManagerConst.checkedDatapointsUnion> {
        const result: configManagerConst.checkedDatapointsUnion = JSON.parse(
            JSON.stringify(configManagerConst.checkedDatapoints),
        );

        let ups = false;

        if (db[role] && db[role].data && result[role]) {
            const data = db[role].data;
            // a role whose datapoints are all optional works with an empty channel (level.timer: internal timer),
            // so a channel without states is no reason for a warning there
            const warnIfNoStates = Object.values(data).some(e => e?.required === true);

            for (const d of Object.keys(data) as Array<keyof typeof data>) {
                const dp = d;
                if (!data[dp] || !this.statesController) {
                    continue;
                }

                const entry = data[dp];
                if (dp in result[role]) {
                    const dp2 = dp as configManagerConst.mydps;
                    const expectedId = `${dpInit}.${dp}`;
                    if (!entry.useKey || (await this.existsState(expectedId))) {
                        result[role][dp2] = await this.statesController.getIdbyAuto({
                            dpInit: entry.useKey ? expectedId : `${dpInit}.`,
                            role: entry.role,
                            enums: '',
                            regexp: entry.useKey ? new RegExp(`\\.${dp}$`) : undefined,
                            triggered: entry.trigger,
                            writeable: entry.writeable,
                            commonType: entry.type,
                            warnIfNoStates,
                        });
                    } else {
                        result[role][dp2] = undefined;
                    }

                    // Fallback auf alternate
                    const alternate = entry.alternate as keyof typeof data;
                    if (!result[role][dp2] && alternate && data[alternate]) {
                        const expectedAltId = `${dpInit}.${alternate}`;
                        const entry2 = data[alternate];
                        if (!entry2.useKey || (await this.existsState(expectedAltId))) {
                            result[role][dp2] = await this.statesController.getIdbyAuto({
                                dpInit: entry2.useKey ? expectedAltId : `${dpInit}.`,
                                role: entry2.role,
                                enums: '',
                                regexp: entry2.useKey ? new RegExp(`\\.${alternate}$`) : undefined,
                                triggered: entry.trigger,
                                writeable: entry2.writeable,
                                commonType: entry.type,
                                warnIfNoStates,
                            });
                        }
                        if (result[role][dp2]) {
                            messages.push(
                                `Optional: ${String(dp)}: ${dpInit}, channel role: ${role} - not found, using ${String(alternate)} instead` +
                                    ` (searching for type: ${JSON.stringify(entry.type)}, role: ${JSON.stringify(entry.role)})`,
                            );
                            this.log.debug(messages[messages.length - 1]);
                        }
                    }

                    if (!result[role][dp2]) {
                        if (entry.required || this.extraConfigLogging) {
                            messages.push(
                                `${entry.required ? 'Required:' : 'Optional:'} ${String(dp)}: ${dpInit}, channel role: ${role}` +
                                    ` - missing - searching for ${entry.useKey ? `dp: ${expectedId}, ` : ''}` +
                                    `type: ${JSON.stringify(entry.type)}, role: ${JSON.stringify(entry.role)}` +
                                    `${entry.writeable ? ', common.write: true' : ''}`,
                            );
                            if (entry.required) {
                                ups = true;
                                this.log.error(messages[messages.length - 1]);
                            } else {
                                this.log.info(messages[messages.length - 1]);
                            }
                        }
                    }
                } else {
                    this.log.error(
                        `Channel role ${role} - key: ${String(dp)} not found in checkedDatapoints! Please check code!`,
                    );
                }
            }

            if (ups) {
                throw new Error('Missing datapoints! check log for details');
            }
        } else {
            throw new Error(`Role ${role} not supported!`);
        }

        return result;
    }

    /**
     * ACTUAL and SET of a timer. Both are searched by role, so one state can match both: named SET it is no ACTUAL
     * (the adapter counts, SET sets its time from outside - it needs its own trigger for that), otherwise it is the
     * ACTUAL that can be written. A clock time stays what is shown, it is nothing to count.
     *
     * @param actual found state for ACTUAL
     * @param set found state for SET
     * @param isAlarm the state has role date
     * @returns value and set of the item
     */
    private getTimerEntity(
        actual: NSPanel.DataItemsOptions | undefined,
        set: NSPanel.DataItemsOptions | undefined,
        isAlarm: boolean,
    ): { value: NSPanel.DataItemsOptions | undefined; set: NSPanel.DataItemsOptions | undefined } {
        const actualDp = actual && 'dp' in actual ? actual.dp : undefined;
        const setDp = set && 'dp' in set ? set.dp : undefined;
        const sameState = !!actualDp && actualDp === setDp;
        if (sameState && !actualDp.endsWith('.SET')) {
            return { value: actual, set: undefined };
        }
        if (sameState && isAlarm) {
            return { value: actual, set: undefined };
        }
        const internal = !actual || sameState;
        return {
            value: internal ? undefined : actual,
            set: internal && set && setDp ? { ...set, dp: setDp, type: 'triggered' } : set,
        };
    }

    /**
     * Page item of kind "Alexa timer": a timer item without states, the Echo device is read by the item itself
     * (src/lib/classes/alexa-timer.ts, for an alarm src/lib/classes/alexa-alarm.ts).
     *
     * @param item the script item with `alexaTimer`
     * @param page page of the item: `useValue` only on grid cards
     * @returns the item
     */
    private async getAlexaTimerItemConfig(
        item: ScriptConfig.PageBaseItem,
        page: ScriptConfig.PageType,
    ): Promise<NSPanel.PageItemDataItemsOptions> {
        const alexa = item.alexaTimer;
        if (!isAlexaTimerConfig(alexa) || !isAlexaTimerComplete(alexa)) {
            throw new Error(
                alexa?.show === 'alarm' && alexa.alarmId === ''
                    ? `Alexa alarm: no alarm picked!`
                    : `Alexa timer: alexa2 instance or Echo device missing!`,
            );
        }
        const alarm = alexaShowsAlarm(alexa);
        const iconOn = alarm ? pageItemDefaults.timer.iconAlarm : pageItemDefaults.timer.iconOn;
        const iconOff = alarm ? pageItemDefaults.timer.iconAlarmOff : pageItemDefaults.timer.iconOff;
        return {
            role: 'timer',
            type: 'timer',
            dpInit: '',
            alexaTimer: copyAlexaTimerConfig(alexa),
            itemId: item.itemId,
            // value instead of icon like valueDisplayRole: only on grid cards
            useValue: globals.isCardGridType(page.type) && item.useValue === true ? true : undefined,
            data: {
                icon: {
                    true: {
                        value: await this.getFieldAsDataItemConfig(item.icon || iconOn, true),
                        color: await this.getIconColor(item.onColor, Color[pageItemDefaults.timer.colorOn]),
                    },
                    false: {
                        value: await this.getFieldAsDataItemConfig(item.icon2 || item.icon || iconOff, true),
                        color: await this.getIconColor(item.offColor, Color[pageItemDefaults.timer.colorOff]),
                    },
                    scale: globals.isIconColorScaleElement(item.colorScale)
                        ? { type: 'const', constVal: item.colorScale }
                        : undefined,
                    maxBri: undefined,
                    minBri: undefined,
                },
                headline: await this.getItemNameDataItem(item, 'Timer'),
                ...(await this.getItemNameHeadlineAffixes(item)),
            },
        };
    }

    /**
     * List item of room enums (src/lib/types/enumList.ts): the page creates one read only item per found state of
     * the room enums (src/lib/pages/enum-list.ts). Number / boolean lists take icon, colors and color scale of the
     * item, a battery list has its own.
     *
     * @param item the script item with `list` and `enums`
     * @returns the list item
     */
    private async getEnumListItemConfig(item: ScriptConfig.PageBaseItem): Promise<NSPanel.PageItemDataItemsOptions> {
        const list = item.list;
        if (!isEnumListConfig(list)) {
            throw new Error(`List item: invalid list configuration!`);
        }
        // `list.allRooms`: every room enum; else the room enums given, none = no room restriction
        const enums = Array.isArray(item.enums) ? item.enums.filter(e => typeof e === 'string' && e) : [];
        if (list.kind !== 'battery' && !(list.roles && list.roles.length > 0)) {
            throw new Error(`List item: no roles for a ${list.kind} list!`);
        }
        const iconOn = ENUM_LIST_DEFAULT_ICON[list.kind === 'number' ? 'number' : 'boolean'];
        return {
            type: 'text',
            role: '',
            dpInit: '',
            enums: enums.length > 0 ? enums : undefined,
            list: copyEnumListConfig(list),
            data: {
                icon: {
                    true: {
                        value: await this.getFieldAsDataItemConfig(item.icon || iconOn, true),
                        color: await this.getIconColor(item.onColor, Color.activated),
                    },
                    false: {
                        value: await this.getFieldAsDataItemConfig(item.icon2 || item.icon || iconOn, true),
                        color: await this.getIconColor(item.offColor, Color.deactivated),
                    },
                    scale: globals.isIconColorScaleElement(item.colorScale)
                        ? { type: 'const', constVal: item.colorScale }
                        : undefined,
                },
            },
        };
    }

    /**
     * The runtime item of a script item (page items of the menu pages, cardThermo2, ...).
     *
     * cardThermo2: the heat circuit of the item (`filter`) is handed on here for every kind of item - state,
     * navigation, raw, Alexa timer and empty items alike. A raw item is not changed (it can be shared), it gets a copy.
     *
     * @param item the script item
     * @param page page of the item
     * @param messages messages so far
     * @returns the runtime item (undefined if none), the messages and a page generated from the item
     */
    async getPageItemConfig(
        item: ScriptConfig.PageItem,
        page: ScriptConfig.PageType,
        messages: string[] = [],
    ): Promise<{
        itemConfig: NSPanel.PageItemDataItemsOptions | undefined;
        messages: string[];
        pageConfig?: ScriptConfig.PageType;
    }> {
        const result = await this.buildPageItemConfig(item, page, messages);
        const filter = item.filter;
        if (filter != null && result.itemConfig) {
            if (this.isNativePageItem(item) && result.itemConfig === item.native) {
                result.itemConfig = { ...result.itemConfig, filter };
            } else {
                result.itemConfig.filter = filter;
            }
        }
        return result;
    }

    private async buildPageItemConfig(
        item: ScriptConfig.PageItem,
        page: ScriptConfig.PageType,
        messages: string[],
    ): Promise<{
        itemConfig: NSPanel.PageItemDataItemsOptions | undefined;
        messages: string[];
        pageConfig?: ScriptConfig.PageType;
    }> {
        let itemConfig: NSPanel.PageItemDataItemsOptions | undefined = undefined;
        this.normalizeColorScale(item);
        if (item.navigate) {
            if (!item.targetPage || typeof item.targetPage !== 'string') {
                throw new Error(`TargetPage missing in ${(item && 'id' in item && item.id) || 'no id'}!`);
            }
            return { itemConfig: await this.getPageNaviItemConfig(item, page), messages };
        }
        if (this.isNativePageItem(item)) {
            if (!isPageItemDataItemsOptions(item.native)) {
                throw new Error(`Native item is not a valid PageItemDataItemsOptions`);
            }
            itemConfig = item.native;
            return { itemConfig, messages };
        }
        if ('alexaTimer' in item && item.alexaTimer !== undefined) {
            return { itemConfig: await this.getAlexaTimerItemConfig(item, page), messages };
        }
        if ('list' in item && item.list !== undefined) {
            return { itemConfig: await this.getEnumListItemConfig(item), messages };
        }
        if ('id' in item && item.id) {
            if (['delete', 'empty'].includes(item.id)) {
                return { itemConfig: { type: 'empty', data: undefined }, messages };
            }
            if (item.id.endsWith('.')) {
                item.id = item.id
                    .split('.')
                    .filter(a => a)
                    .join('.');
                if (!item.id) {
                    throw new Error(`ID missing in item or only dots found!`);
                }
            }
            const obj = await this.adapter.getForeignObjectAsync(item.id);
            if (obj) {
                if (!(obj.common && obj.common.role)) {
                    throw new Error(`Role missing in^${item.id}!`);
                }
                const commonName =
                    typeof obj.common.name === 'string'
                        ? obj.common.name
                        : obj.common.name[this.library.getLocalLanguage()];
                if (item.type === 'custom') {
                    const writeable = await this.existsAndWriteableState(`${item.id}`);
                    if (writeable === null) {
                        throw new Error(`State ${item.id} does not exist!`);
                    }
                    if (writeable) {
                        if (item.targetPageLongPress && item.longPress) {
                            throw new Error(`You can only use targetPageLongPress or longPress in the same item!`);
                        }
                        return {
                            messages,
                            itemConfig: {
                                type: 'button',
                                data: {
                                    entity1: {
                                        value: await this.getFieldAsDataItemConfig(item.id, true),
                                        set: writeable ? await this.getFieldAsDataItemConfig(item.id) : undefined,
                                    },
                                    setNaviLongPress: item.targetPageLongPress
                                        ? await this.getFieldAsDataItemConfig(item.targetPageLongPress)
                                        : undefined,
                                    longPress: item.longPress
                                        ? await this.getFieldAsDataItemConfig(item.longPress)
                                        : undefined,

                                    icon: {
                                        true: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon || 'gesture-tap-button',
                                                true,
                                            ),
                                            color: await this.getIconColor(item.onColor, Color.activated),
                                        },
                                        false: item.icon2
                                            ? {
                                                  value: await this.getFieldAsDataItemConfig(
                                                      item.icon2 || 'gesture-tap-button',
                                                      true,
                                                  ),
                                                  color: await this.getIconColor(item.offColor, Color.deactivated),
                                              }
                                            : undefined,
                                        scale: globals.isIconColorScaleElement(item.colorScale)
                                            ? { type: 'const', constVal: item.colorScale }
                                            : undefined,
                                        textSize:
                                            item.fontSize || item.fontSize == 0
                                                ? { type: 'const', constVal: item.fontSize }
                                                : undefined,
                                    },
                                    text1: {
                                        true: item.buttonText
                                            ? await this.getFieldAsDataItemConfig(item.buttonText ?? '', true)
                                            : {
                                                  type: 'const',
                                                  constVal: 'press',
                                              },
                                    },
                                    text: await this.getItemNameTextEntry(item, commonName || 'Info'),
                                },
                            },
                        };
                    }
                    return {
                        messages,
                        itemConfig: {
                            type: 'text',
                            data: {
                                entity1: {
                                    value: await this.getFieldAsDataItemConfig(item.id),
                                    set: writeable ? await this.getFieldAsDataItemConfig(item.id) : undefined,
                                },

                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || 'gesture-tap-button',
                                            true,
                                        ),
                                        color: await this.getIconColor(item.onColor, Color.activated),
                                    },
                                    false: item.icon2
                                        ? {
                                              value: await this.getFieldAsDataItemConfig(
                                                  item.icon2 || 'gesture-tap-button',
                                                  true,
                                              ),
                                              color: await this.getIconColor(item.offColor, Color.deactivated),
                                          }
                                        : undefined,
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                },
                                text1: {
                                    true: item.buttonText
                                        ? await this.getFieldAsDataItemConfig(item.buttonText ?? '', true)
                                        : {
                                              type: 'const',
                                              constVal: 'press',
                                          },
                                },
                                text: await this.getItemNameTextEntry(item, commonName || 'Info'),
                            },
                        },
                    };
                }
                const role = obj.common.role as ScriptConfig.channelRoles;

                // check if role and types are correct
                if (!configManagerConst.requiredScriptDataPoints[role]) {
                    this.log.warn(`Channel role ${role} not supported!`);
                    throw new Error(`Channel role ${role} not supported!`);
                }
                const foundedStates: configManagerConst.checkedDatapointsUnion = await this.searchDatapointsForItems(
                    configManagerConst.requiredScriptDataPoints,
                    role,
                    item.id,
                    messages,
                );
                /*if (!(await this.checkRequiredDatapoints(role, item))) {
                    return { itemConfig: undefined, messages };
                }*/
                let valueDisplayRole: pages.DeviceRole = 'iconNotText';
                if (globals.isCardGridType(page.type) && item.useValue) {
                    const actual = foundedStates?.[role]?.ACTUAL;
                    let t: string | undefined;

                    if (actual?.dp) {
                        const o = await this.adapter.getForeignObjectAsync(actual.dp);
                        t = o?.common?.type as string | undefined;
                    } else {
                        t = actual?.type; // falls du den Typ schon trägst
                    }

                    valueDisplayRole =
                        t === 'string' || t === 'number' || t === 'mixed' ? 'textNotIcon' : 'iconNotText';
                }
                this.log.debug(
                    `page: '${page.type}' Item: '${item.id}', role: '${role}', valueDisplayRole: '${valueDisplayRole}', useValue: ${item.useValue}`,
                );

                /**
                 * @param item the script item
                 * @param def1 name without name field and channel name
                 * @param withNameAffixes the text gets prefix and suffix of the name: then the name part stays
                 * empty instead of the channel name while only prefix or suffix is set
                 */
                const getButtonsTextTrue = async (
                    item: ScriptConfig.PageBaseItem,
                    def1: string,
                    withNameAffixes: boolean = false,
                ): Promise<NSPanel.DataItemsOptions> => {
                    return item.buttonText
                        ? await this.getFieldAsDataItemConfig(item.buttonText, true)
                        : item.id && (await this.existsState(`${item.id}.BUTTONTEXT`))
                          ? { type: 'triggered', dp: `${item.id}.BUTTONTEXT` }
                          : withNameAffixes && !item.name && (item.prefixName || item.suffixName)
                            ? { type: 'const', constVal: '' }
                            : await this.getFieldAsDataItemConfig(item.name || commonName || def1, true);
                };

                const getButtonsTextFalse = async (
                    item: ScriptConfig.PageBaseItem,
                    def1: string,
                    withNameAffixes: boolean = false,
                ): Promise<NSPanel.DataItemsOptions> => {
                    return item.buttonTextOff
                        ? await this.getFieldAsDataItemConfig(item.buttonTextOff, true)
                        : item.id && (await this.existsState(`${item.id}.BUTTONTEXTOFF`))
                          ? { type: 'triggered', dp: `${item.id}.BUTTONTEXTOFF` }
                          : await getButtonsTextTrue(item, def1, withNameAffixes);
                };
                const nameAffixes = await this.getItemNameAffixes(item);
                const text = {
                    true: {
                        value: await getButtonsTextTrue(item, role || '', true),
                        ...nameAffixes,
                    },
                    false: {
                        value: await getButtonsTextFalse(item, role || '', true),
                        ...nameAffixes,
                    },
                    textSize:
                        item.fontSize || item.fontSize == 0 ? { type: 'const', constVal: item.fontSize } : undefined,
                };
                // name of the row and the popup headline: prefix and suffix of the name always around it
                const headline = await getButtonsTextTrue(item, role || '', true);

                item.icon2 = item.icon2 || item.icon;

                const iconTextDefaults: {
                    unit?: NSPanel.DataItemsOptions | null | undefined;
                    textSize?: NSPanel.DataItemsOptions | null | undefined;
                    prefix?: NSPanel.DataItemsOptions | null | undefined;
                    suffix?: NSPanel.DataItemsOptions | null | undefined;
                    useValueConditions?: NSPanel.DataItemsOptions | null | undefined;
                } = {
                    unit: item.unit ? { type: 'const', constVal: item.unit } : undefined,
                    textSize:
                        item.fontSize || item.fontSize == 0 ? { type: 'const', constVal: item.fontSize } : undefined,
                    prefix:
                        globals.isCardEntitiesType(page.type) && item.prefixValue
                            ? await this.getFieldAsDataItemConfig(item.prefixValue)
                            : undefined,
                    suffix:
                        globals.isCardEntitiesType(page.type) && item.suffixValue
                            ? await this.getFieldAsDataItemConfig(item.suffixValue)
                            : undefined,
                    useValueConditions: item.useValueConditions
                        ? await this.getFieldAsDataItemConfig(item.useValueConditions)
                        : undefined,
                };

                let pageConfig: ScriptConfig.PageType | undefined = undefined;
                switch (role) {
                    case 'timeTable': {
                        itemConfig = {
                            template: 'text.alias.fahrplan.departure',
                            dpInit: item.id,
                        };
                        break;
                    }
                    case 'socket': {
                        let icon: AllIcons | undefined;
                        let icon2: AllIcons | undefined;
                        if (item.role) {
                            switch (item.role) {
                                case 'socket': {
                                    icon = pageItemDefaults.socketPlug.iconOn;
                                    icon2 = pageItemDefaults.socketPlug.iconOff;
                                    break;
                                }
                            }
                        }
                        icon = item.icon || icon || pageItemDefaults.socket.iconOn;
                        icon2 = item.icon2 || icon2 || pageItemDefaults.socket.iconOff;
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'switch',
                            role: '',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(icon, true),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.socket.colorOn],
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(icon2, true),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.socket.colorOff],
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: undefined,
                                    minBri: undefined,
                                },
                                text: text,
                                entity1: {
                                    value: foundedStates[role].ACTUAL,
                                    set: foundedStates[role].SET,
                                },
                            },
                        };
                        itemConfig = tempItem;

                        break;
                    }
                    case 'light': {
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'light',
                            role: 'light',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.light.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color.themePlaceholder(pageItemDefaults.light.colorOn),
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.light.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color.themePlaceholder(pageItemDefaults.light.colorOff),
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: undefined,
                                    minBri: undefined,
                                },
                                colorMode: { type: 'const', constVal: false },
                                headline: headline,
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,
                                entity1: {
                                    value: foundedStates[role].ON_ACTUAL,
                                    set: foundedStates[role].SET,
                                },
                            },
                        };
                        itemConfig = tempItem;

                        break;
                    }

                    case 'dimmer': {
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'light',
                            role: 'dimmer',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.dimmer.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color.themePlaceholder(pageItemDefaults.dimmer.colorOn),
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.dimmer.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color.themePlaceholder(pageItemDefaults.dimmer.colorOff),
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: item.maxValueBrightness
                                        ? { type: 'const', constVal: item.maxValueBrightness }
                                        : undefined,
                                    minBri: item.minValueBrightness
                                        ? { type: 'const', constVal: item.minValueBrightness }
                                        : undefined,
                                },
                                colorMode: item.colormode ? { type: 'const', constVal: !!item.colormode } : undefined,
                                dimmer: {
                                    value: foundedStates[role].ACTUAL,
                                    set: foundedStates[role].SET,
                                    maxScale: item.maxValueBrightness
                                        ? { type: 'const', constVal: item.maxValueBrightness }
                                        : undefined,
                                    minScale: item.minValueBrightness
                                        ? { type: 'const', constVal: item.minValueBrightness }
                                        : undefined,
                                },
                                headline: headline,
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,
                                text1: {
                                    true: {
                                        type: 'const',
                                        constVal: `Brightness`,
                                    },
                                },
                                entity1: {
                                    value: foundedStates[role].ON_ACTUAL,
                                    set: foundedStates[role].ON_SET,
                                },
                            },
                        };
                        itemConfig = tempItem;
                        break;
                    }
                    case 'rgbSingle':
                    case 'ct':
                    case 'rgb':
                    case 'hue': {
                        let isKelvin = true;
                        if (foundedStates[role].TEMPERATURE?.dp) {
                            const state = await this.adapter.getForeignStateAsync(foundedStates[role].TEMPERATURE.dp);
                            if (state && typeof state.val === 'number' && state.val <= 1000) {
                                isKelvin = false;
                            }
                        }
                        let valueList2: any = undefined;
                        const selectExist = item.inSel_Alias && (await this.existsState(item.inSel_Alias));
                        if (!selectExist && item.inSel_Alias) {
                            const msg = `DP: ${page.uniqueName}.${item.id} - inSel_Alias: ${item.inSel_Alias} does not exist!`;
                            messages.push(msg);
                            this.log.warn(msg);
                        }
                        if (selectExist && item.inSel_Alias) {
                            const select = await this.adapter.getForeignObjectAsync(item.inSel_Alias);
                            if (select && select.common && select.common.type === 'string') {
                                valueList2 = item.modeList ? { type: 'const', constVal: item.modeList } : undefined;
                            }
                        }
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'light',
                            role:
                                role === 'hue'
                                    ? 'hue'
                                    : role === 'rgb'
                                      ? 'rgbThree'
                                      : role === 'rgbSingle'
                                        ? 'rgbSingle'
                                        : 'ct',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.ct.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color.themePlaceholder(pageItemDefaults.ct.colorOn),
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.ct.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color.themePlaceholder(pageItemDefaults.ct.colorOff),
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: item.maxValueBrightness
                                        ? { type: 'const', constVal: item.maxValueBrightness }
                                        : undefined,
                                    minBri: item.minValueBrightness
                                        ? { type: 'const', constVal: item.minValueBrightness }
                                        : undefined,
                                },
                                colorMode: item.colormode ? { type: 'const', constVal: !!item.colormode } : undefined,
                                dimmer: {
                                    value: foundedStates[role].DIMMER,
                                    maxScale: item.maxValueBrightness
                                        ? { type: 'const', constVal: item.maxValueBrightness }
                                        : undefined,
                                    minScale: item.minValueBrightness
                                        ? { type: 'const', constVal: item.minValueBrightness }
                                        : undefined,
                                },
                                headline: headline,
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,
                                hue: role !== 'hue' ? undefined : foundedStates[role].HUE,
                                Red: role !== 'rgb' ? undefined : foundedStates[role].RED,
                                Green: role !== 'rgb' ? undefined : foundedStates[role].GREEN,
                                Blue: role !== 'rgb' ? undefined : foundedStates[role].BLUE,
                                //White: role !== 'rgb' ? undefined : { value: foundedStates[role].WHITE },
                                color:
                                    role !== 'rgbSingle'
                                        ? undefined
                                        : {
                                              true: foundedStates[role].RGB,
                                          },
                                ct: {
                                    value: foundedStates[role].TEMPERATURE,
                                    maxScale: item.maxValueColorTemp
                                        ? { type: 'const', constVal: item.maxValueColorTemp }
                                        : undefined,
                                    minScale: item.minValueColorTemp
                                        ? { type: 'const', constVal: item.minValueColorTemp }
                                        : undefined,
                                    mode: { type: 'const', constVal: isKelvin ? 'kelvin' : 'mired' },
                                },
                                text1: {
                                    true: {
                                        type: 'const',
                                        constVal: `Brightness`,
                                    },
                                },
                                text2: {
                                    true: {
                                        type: 'const',
                                        constVal: `Colour temperature`,
                                    },
                                },
                                text3:
                                    role === 'ct'
                                        ? undefined
                                        : {
                                              true: {
                                                  type: 'const',
                                                  constVal: `Color`,
                                              },
                                          },
                                entity1: {
                                    value: foundedStates[role].ON_ACTUAL,
                                    set: foundedStates[role].ON,
                                },
                                valueList: item.modeList ? { type: 'const', constVal: item.modeList } : undefined,
                                valueList2: valueList2,
                                entityInSel: {
                                    value:
                                        item.inSel_Alias && selectExist
                                            ? { type: 'triggered', dp: item.inSel_Alias }
                                            : undefined,
                                    set:
                                        item.inSel_Alias && selectExist
                                            ? { type: 'triggered', dp: item.inSel_Alias }
                                            : undefined,
                                },
                            },
                        };
                        itemConfig = tempItem;
                        break;
                    }
                    case 'button': {
                        if (item.confirm) {
                            if (
                                typeof item.confirm !== 'string' &&
                                (typeof item.confirm !== 'object' ||
                                    !(item.confirm.text || item.confirm.icon || item.confirm.color))
                            ) {
                                throw new Error(`Confirm in item ${item.id} is not valid!`);
                            }
                            if (typeof item.confirm === 'object' && item.confirm.color) {
                                if (typeof item.confirm.color !== 'string' && Color.isScriptRGB(item.confirm.color)) {
                                    item.confirm.color = Color.convertScriptRGBtoRGB(item.confirm.color);
                                }
                            }
                        }
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'button',
                            role: 'button',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.button.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.button.colorOn],
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.button.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.button.colorOff],
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: undefined,
                                    minBri: undefined,
                                },
                                text: text,

                                text1: {
                                    true: { type: 'const', constVal: 'press' },
                                },
                                setValue2: foundedStates[role].SET,
                                confirm: item.confirm ? { type: 'const', constVal: item.confirm } : undefined,
                            },
                        };
                        itemConfig = tempItem;
                        break;
                    }
                    case 'blind': {
                        // Without an icon of his own the icon of the blind follows its position
                        const blindIconOn =
                            item.icon ||
                            (item.icon2 || item.icon3 || globals.isPartialIconSelectScaleElement(item.colorScale)
                                ? pageItemDefaults.blind.iconOn
                                : SHUTTER_POSITION_ICON);
                        if (
                            foundedStates[role].TILT_OPEN ||
                            foundedStates[role].TILT_CLOSE ||
                            foundedStates[role].TILT_STOP
                        ) {
                            const tempItem: NSPanel.PageItemDataItemsOptions = {
                                type: 'shutter',
                                role: 'blind',
                                data: {
                                    icon: {
                                        true: {
                                            value: await this.getFieldAsDataItemConfig(blindIconOn, true),
                                            color: await this.getIconColor(
                                                item.onColor,
                                                Color[pageItemDefaults.blind.colorOn],
                                            ),
                                        },
                                        false: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon2 || pageItemDefaults.blind.iconOff,
                                                true,
                                            ),
                                            color: await this.getIconColor(
                                                item.offColor,
                                                Color[pageItemDefaults.blind.colorOff],
                                            ),
                                        },
                                        unstable: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon3 || pageItemDefaults.blind.iconUnstable,
                                                true,
                                            ),
                                        },
                                        scale: globals.isIconColorScaleElement(item.colorScale)
                                            ? {
                                                  type: 'const',
                                                  constVal: item.colorScale,
                                              }
                                            : undefined,
                                    },
                                    text: { true: { type: 'const', constVal: item.secondRow ?? '' } },
                                    headline: headline,
                                    headlinePrefix: nameAffixes.prefix,
                                    headlineSuffix: nameAffixes.suffix,

                                    entity1: {
                                        value: foundedStates[role].ACTUAL,
                                        minScale: { type: 'const', constVal: item.minValueLevel ?? 0 },

                                        maxScale: { type: 'const', constVal: item.maxValueLevel ?? 100 },

                                        set: foundedStates[role].SET,
                                    },
                                    entity2: {
                                        value: foundedStates[role].TILT_ACTUAL,
                                        minScale: { type: 'const', constVal: item.minValueTilt ?? 0 },

                                        maxScale: { type: 'const', constVal: item.maxValueTilt ?? 100 },

                                        set: foundedStates[role].TILT_SET,
                                    },
                                    up: foundedStates[role].OPEN,
                                    down: foundedStates[role].CLOSE,
                                    stop: foundedStates[role].STOP,
                                    up2: foundedStates[role].TILT_OPEN,
                                    down2: foundedStates[role].TILT_CLOSE,
                                    stop2: foundedStates[role].TILT_STOP,
                                },
                            };
                            itemConfig = tempItem;
                        } else {
                            const I2 = (item.shutterIcons && item.shutterIcons[0]) ?? undefined;
                            const R2 =
                                item.shutterIcons &&
                                item.shutterIcons[0] &&
                                item.shutterIcons[0].id &&
                                (await this.existsState(item.shutterIcons[0].id))
                                    ? item.shutterIcons[0].id
                                    : undefined;
                            const S2 = R2 && (await this.existsAndWriteableState(R2)) ? R2 : undefined;
                            const I3 = (item.shutterIcons && item.shutterIcons[1]) ?? undefined;
                            const R3 =
                                item.shutterIcons &&
                                item.shutterIcons[1] &&
                                item.shutterIcons[1].id &&
                                (await this.existsState(item.shutterIcons[1].id))
                                    ? item.shutterIcons[1].id
                                    : undefined;
                            const S3 = R3 && (await this.existsAndWriteableState(R3)) ? R3 : undefined;
                            const I4 = (item.shutterIcons && item.shutterIcons[2]) ?? undefined;
                            const R4 =
                                item.shutterIcons &&
                                item.shutterIcons[2] &&
                                item.shutterIcons[2].id &&
                                (await this.existsState(item.shutterIcons[2].id))
                                    ? item.shutterIcons[2].id
                                    : undefined;
                            const S4 = R4 && (await this.existsAndWriteableState(R4)) ? R4 : undefined;
                            const tempItem: NSPanel.PageItemDataItemsOptions = {
                                type: 'shutter2',
                                role: 'blind',
                                data: {
                                    icon: {
                                        true: {
                                            value: await this.getFieldAsDataItemConfig(blindIconOn, true),
                                            color: await this.getIconColor(
                                                item.onColor,
                                                Color[pageItemDefaults.blind.colorOn],
                                            ),
                                        },
                                        false: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon2 || pageItemDefaults.blind.iconOff,
                                                true,
                                            ),
                                            color: await this.getIconColor(
                                                item.offColor,
                                                Color[pageItemDefaults.blind.colorOff],
                                            ),
                                        },
                                        unstable: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon3 || pageItemDefaults.blind.iconUnstable,
                                                true,
                                            ),
                                        },
                                        scale: globals.isIconColorScaleElement(item.colorScale)
                                            ? {
                                                  type: 'const',
                                                  constVal: item.colorScale,
                                              }
                                            : undefined,
                                    },
                                    text: { true: { type: 'const', constVal: item.secondRow ?? '' } },
                                    headline: headline,
                                    headlinePrefix: nameAffixes.prefix,
                                    headlineSuffix: nameAffixes.suffix,

                                    entity1: {
                                        value: foundedStates[role].ACTUAL,
                                        minScale: { type: 'const', constVal: item.minValueLevel ?? 0 },

                                        maxScale: { type: 'const', constVal: item.maxValueLevel ?? 100 },

                                        set: foundedStates[role].SET,
                                    },
                                    entity2: R2
                                        ? {
                                              value: { type: 'triggered', dp: R2 },
                                              set: S2 ? { type: 'state', dp: S2 } : undefined,
                                          }
                                        : undefined,
                                    icon2: I2
                                        ? {
                                              true: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I2?.icon || pageItemDefaults.shutterSlaveIcon.iconOn,
                                                  },
                                                  color: await this.getIconColor(
                                                      I2?.iconOnColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOn],
                                                  ),
                                              },
                                              false: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I2?.icon2 || pageItemDefaults.shutterSlaveIcon.iconOff,
                                                  },
                                                  color: await this.getIconColor(
                                                      I2?.iconOffColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOff],
                                                  ),
                                              },
                                          }
                                        : undefined,
                                    entity3: R3
                                        ? {
                                              value: { type: 'triggered', dp: R3 },
                                              set: S3 ? { type: 'state', dp: S3 } : undefined,
                                          }
                                        : undefined,
                                    icon3: I3
                                        ? {
                                              true: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I3?.icon || pageItemDefaults.shutterSlaveIcon.iconOn,
                                                  },
                                                  color: await this.getIconColor(
                                                      I3?.iconOnColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOn],
                                                  ),
                                              },
                                              false: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I3?.icon2 || pageItemDefaults.shutterSlaveIcon.iconOff,
                                                  },
                                                  color: await this.getIconColor(
                                                      I3?.iconOffColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOff],
                                                  ),
                                              },
                                          }
                                        : undefined,
                                    entity4: R4
                                        ? {
                                              value: { type: 'triggered', dp: R4 },
                                              set: S4 ? { type: 'state', dp: S4 } : undefined,
                                          }
                                        : undefined,
                                    icon4: I4
                                        ? {
                                              true: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I4?.icon || pageItemDefaults.shutterSlaveIcon.iconOn,
                                                  },
                                                  color: await this.getIconColor(
                                                      I4?.iconOnColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOn],
                                                  ),
                                              },
                                              false: {
                                                  value: {
                                                      type: 'const',
                                                      constVal: I4?.icon2 || pageItemDefaults.shutterSlaveIcon.iconOff,
                                                  },
                                                  color: await this.getIconColor(
                                                      I4?.iconOffColor,
                                                      Color[pageItemDefaults.shutterSlaveIcon.colorOff],
                                                  ),
                                              },
                                          }
                                        : undefined,
                                    up: foundedStates[role].OPEN,
                                    down: foundedStates[role].CLOSE,
                                    stop: foundedStates[role].STOP,
                                },
                            };
                            itemConfig = tempItem;
                        }
                        break;
                    }
                    case 'gate': {
                        if (await this.checkRequiredDatapoints('gate', item, 'feature')) {
                            itemConfig = {
                                type: 'shutter',
                                role: 'gate',
                                data: {
                                    icon: {
                                        true: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon || pageItemDefaults.gate.iconOn,
                                                true,
                                            ),
                                            color: await this.getIconColor(
                                                item.onColor,
                                                Color[pageItemDefaults.gate.colorOn],
                                            ),
                                        },
                                        false: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon2 || pageItemDefaults.gate.iconOff,
                                                true,
                                            ),
                                            color: await this.getIconColor(
                                                item.offColor,
                                                Color[pageItemDefaults.gate.colorOff],
                                            ),
                                        },
                                        unstable: {
                                            value: await this.getFieldAsDataItemConfig(
                                                item.icon3 || pageItemDefaults.gate.iconUnstable,
                                                true,
                                            ),
                                        },
                                        scale: item.colorScale
                                            ? { type: 'const', constVal: item.colorScale }
                                            : undefined,
                                        maxBri: undefined,
                                        minBri: undefined,
                                    },
                                    text: text,
                                    headline: headline,
                                    headlinePrefix: nameAffixes.prefix,
                                    headlineSuffix: nameAffixes.suffix,

                                    entity1: {
                                        value: foundedStates[role].ACTUAL,
                                    },
                                    entity2: undefined,
                                    up:
                                        foundedStates[role].SET?.type === 'state' ||
                                        foundedStates[role].SET?.type === 'triggered'
                                            ? {
                                                  ...foundedStates[role].SET,
                                                  type: 'state',
                                                  write: 'return true;',
                                              }
                                            : undefined,
                                    down:
                                        foundedStates[role].SET?.type === 'state' ||
                                        foundedStates[role].SET?.type === 'triggered'
                                            ? {
                                                  ...foundedStates[role].SET,
                                                  type: 'state',
                                                  write: 'return false;',
                                              }
                                            : undefined,
                                    stop: foundedStates[role].STOP,
                                },
                            };
                            break;
                        } else {
                            itemConfig = {
                                template: 'text.gate.isOpen',
                                dpInit: item.id,
                                color: {
                                    true: await this.getIconColor(item.onColor, Color[pageItemDefaults.gate.colorOn]),
                                    false: await this.getIconColor(
                                        item.offColor,
                                        Color[pageItemDefaults.gate.colorOff],
                                    ),
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? item.colorScale
                                        : undefined,
                                },
                                data: {
                                    entity1: { value: foundedStates[role].ACTUAL },
                                },
                            };
                        }
                        break;
                    }
                    case 'motion':
                    case 'humidity':
                    case 'value.humidity':
                    case 'thermostat':
                    case 'airCondition':
                    case 'value.temperature':
                    case 'temperature':
                    case 'door':
                    case 'window': {
                        let iconOn: string = pageItemDefaults.door.iconOn;
                        let iconOff: string = pageItemDefaults.door.iconOff;
                        let iconUnstable = '';
                        let textOn: undefined | string = undefined;
                        let textOff: undefined | string = undefined;
                        let adapterRole: pages.DeviceRole = '';
                        let commonUnit = '';
                        let scaleVal = {};
                        switch (role) {
                            case 'motion': {
                                iconOn = pageItemDefaults.motion.iconOn;
                                iconOff = pageItemDefaults.motion.iconOff;
                                iconUnstable = '';
                                adapterRole = 'iconNotText';
                                textOn = 'motion';
                                textOff = 'none';
                                break;
                            }
                            case 'door': {
                                adapterRole = 'iconNotText';
                                iconOn = pageItemDefaults.door.iconOn;
                                iconOff = pageItemDefaults.door.iconOff;
                                iconUnstable = pageItemDefaults.door.iconUnstable;
                                textOn = 'opened';
                                textOff = 'closed';
                                break;
                            }
                            case 'window': {
                                iconOn = pageItemDefaults.window.iconOn;
                                iconOff = pageItemDefaults.window.iconOff;
                                iconUnstable = pageItemDefaults.window.iconUnstable;
                                adapterRole = 'iconNotText';
                                textOn = 'opened';
                                textOff = 'closed';
                                break;
                            }
                            case 'thermostat':
                            case 'airCondition':
                            case 'value.temperature':
                            case 'temperature': {
                                iconOn = pageItemDefaults.thermostat.iconOn;
                                iconOff = pageItemDefaults.thermostat.iconOff;
                                iconUnstable = pageItemDefaults.thermostat.iconUnstable;
                                adapterRole = valueDisplayRole;
                                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                                    if (o && o.common && o.common.unit) {
                                        commonUnit = o.common.unit;
                                    }
                                }
                                scaleVal = { val_min: 40, val_max: -10, val_best: 25, mode: 'quadriGradAnchor' };
                                break;
                            }
                            case 'value.humidity':
                            case 'humidity': {
                                iconOn = pageItemDefaults.humidity.iconOn;
                                iconOff = pageItemDefaults.humidity.iconOff;
                                iconUnstable = pageItemDefaults.humidity.iconUnstable;
                                adapterRole = valueDisplayRole;
                                if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                                    const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                                    if (o && o.common && o.common.unit) {
                                        commonUnit = o.common.unit;
                                    }
                                }
                                scaleVal = { val_min: 0, val_max: 100, val_best: 50, mode: 'triGrad' };
                                break;
                            }
                        }
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'text',
                            role: adapterRole,
                            template: '',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(item.icon || iconOn),
                                        color: await this.getIconColor(
                                            item.onColor || `${item.id}.COLORDEC`,
                                            Color[pageItemDefaults.door.colorOn],
                                        ),

                                        text: (await this.existsState(foundedStates[role].ACTUAL?.dp || ''))
                                            ? {
                                                  ...iconTextDefaults,
                                                  value: foundedStates[role].ACTUAL,
                                              }
                                            : undefined,
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(item.icon2 || iconOff),
                                        color: await this.getIconColor(
                                            item.offColor || `${item.id}.COLORDEC`,
                                            Color[pageItemDefaults.door.colorOff],
                                        ),
                                        text: (await this.existsState(foundedStates[role].ACTUAL?.dp || ''))
                                            ? {
                                                  ...iconTextDefaults,
                                                  value: foundedStates[role].ACTUAL,
                                              }
                                            : undefined,
                                    },
                                    unstable: {
                                        value: await this.getFieldAsDataItemConfig(item.icon3 || iconUnstable),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : { type: 'const', constVal: scaleVal },
                                    maxBri: undefined,
                                    minBri: undefined,
                                },
                                text1: textOn
                                    ? {
                                          true: { type: 'const', constVal: textOn },
                                          false: textOff ? { type: 'const', constVal: textOff } : undefined,
                                      }
                                    : undefined,
                                text: text,
                                entity1: {
                                    value: foundedStates[role].ACTUAL,
                                },
                                entity2:
                                    role === 'temperature' ||
                                    role === 'humidity' ||
                                    role === 'value.temperature' ||
                                    role === 'value.humidity'
                                        ? {
                                              value: foundedStates[role].ACTUAL,
                                              prefix:
                                                  globals.isCardEntitiesType(page.type) && item.prefixValue
                                                      ? await this.getFieldAsDataItemConfig(item.prefixValue)
                                                      : undefined,
                                              suffix:
                                                  globals.isCardEntitiesType(page.type) && item.suffixValue
                                                      ? await this.getFieldAsDataItemConfig(item.suffixValue)
                                                      : undefined,
                                              unit:
                                                  item.unit || commonUnit
                                                      ? { type: 'const', constVal: item.unit || commonUnit }
                                                      : undefined,
                                          }
                                        : undefined,
                            },
                        };
                        itemConfig = tempItem;
                        break;
                    }
                    case 'info': {
                        let adapterRole: pages.DeviceRole = '';
                        let commonUnit = '';
                        if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                            const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                            if (o && o.common) {
                                if (o.common.unit) {
                                    commonUnit = o.common.unit;
                                }
                                if (o.common.type === 'boolean') {
                                    adapterRole = 'iconNotText';
                                } else {
                                    adapterRole = valueDisplayRole;
                                }
                            }
                        }

                        const icontemp = item.icon2 || item.icon;
                        const tempItem: NSPanel.PageItemDataItemsOptions = {
                            type: 'text',
                            role: adapterRole,
                            template: '',
                            data: {
                                icon: {
                                    true: {
                                        value: item.icon
                                            ? await this.getFieldAsDataItemConfig(item.icon, true)
                                            : (await this.existsState(`${item.id}.USERICON`))
                                              ? { type: 'triggered', dp: `${item.id}.USERICON` }
                                              : { type: 'const', constVal: pageItemDefaults.info.iconOn },
                                        color: item.onColor
                                            ? await this.getIconColor(item.onColor, Color.good)
                                            : (await this.existsState(`${item.id}.COLORDEC`))
                                              ? { type: 'triggered', dp: `${item.id}.COLORDEC` }
                                              : { type: 'const', constVal: Color[pageItemDefaults.info.colorOn] },
                                        text: (await this.existsState(`${item.id}.ACTUAL`))
                                            ? {
                                                  ...iconTextDefaults,
                                                  value: foundedStates[role].ACTUAL,
                                              }
                                            : undefined,
                                    },
                                    false: {
                                        value: icontemp
                                            ? await this.getFieldAsDataItemConfig(icontemp)
                                            : (await this.existsState(`${item.id}.USERICON`))
                                              ? { type: 'triggered', dp: `${item.id}.USERICON` }
                                              : { type: 'const', constVal: pageItemDefaults.info.iconOff },
                                        color: item.offColor
                                            ? await this.getIconColor(item.offColor, Color.good)
                                            : (await this.existsState(`${item.id}.COLORDEC`))
                                              ? { type: 'triggered', dp: `${item.id}.COLORDEC` }
                                              : { type: 'const', constVal: Color[pageItemDefaults.info.colorOff] },
                                        text: (await this.existsState(`${item.id}.ACTUAL`))
                                            ? {
                                                  ...iconTextDefaults,
                                                  value: foundedStates[role].ACTUAL,
                                              }
                                            : undefined,
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                },
                                text: text,
                                text1: { true: foundedStates[role].ACTUAL },
                                entity1: { value: foundedStates[role].ACTUAL },
                                entity2: {
                                    value: foundedStates[role].ACTUAL,
                                    unit: item.unit
                                        ? { type: 'const', constVal: item.unit }
                                        : { type: 'const', constVal: commonUnit },
                                    prefix:
                                        globals.isCardEntitiesType(page.type) && item.prefixValue
                                            ? await this.getFieldAsDataItemConfig(item.prefixValue)
                                            : undefined,
                                    suffix:
                                        globals.isCardEntitiesType(page.type) && item.suffixValue
                                            ? await this.getFieldAsDataItemConfig(item.suffixValue)
                                            : undefined,
                                },
                            },
                        };
                        itemConfig = tempItem;
                        break;
                    }
                    case 'volume': {
                        let commonUnit = '';
                        if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                            const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                            if (o && o.common && o.common.unit) {
                                commonUnit = o.common.unit;
                            }
                        }
                        const icontemp = item.icon2 || item.icon;
                        itemConfig = {
                            template: 'number.volume',
                            dpInit: item.id,
                            type: 'number',
                            role: valueDisplayRole,
                            color: {
                                true: await this.getIconColor(item.onColor, Color[pageItemDefaults.volume.colorOn]),
                                false: await this.getIconColor(item.offColor, Color[pageItemDefaults.volume.colorOff]),
                                scale: globals.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                            },
                            icon: {
                                true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                false: icontemp ? { type: 'const', constVal: icontemp } : undefined,
                            },
                            data: {
                                entity1: {
                                    value: foundedStates[role].ACTUAL,
                                    unit:
                                        item.unit || commonUnit
                                            ? { type: 'const', constVal: item.unit || commonUnit }
                                            : undefined,
                                    set: foundedStates[role].SET,
                                },
                                minValue1: item.minValue ? { type: 'const', constVal: item.minValue } : undefined,
                                maxValue1: item.maxValue ? { type: 'const', constVal: item.maxValue } : undefined,
                                switch1: foundedStates[role].MUTE,
                                text: text,
                                icon: {
                                    textSize:
                                        item.fontSize || item.fontSize == 0
                                            ? { type: 'const', constVal: item.fontSize }
                                            : undefined,
                                    false: {
                                        value: { type: 'const', constVal: pageItemDefaults.volume.iconOff },
                                        text: {
                                            value: foundedStates[role].ACTUAL,
                                            unit: { type: 'const', constVal: '%' },
                                        },
                                        color: { type: 'const', constVal: Color[pageItemDefaults.volume.colorOff] },
                                    },
                                    true: {
                                        value: foundedStates[role].ACTUAL
                                            ? {
                                                  ...foundedStates[role].ACTUAL,
                                                  read: `{
                                                            if (val > 66) {
                                                                return 'volume-high';
                                                            }
                                                            if (val > 33) {
                                                                return 'volume-medium';
                                                            }
                                                            if (val > 0) {
                                                                return 'volume-low';
                                                            }
                                                            return 'volume-mute';
                                                        }`,
                                              }
                                            : undefined,
                                        text: {
                                            value: foundedStates[role].ACTUAL,
                                            unit: { type: 'const', constVal: '%' },
                                        },
                                        color: { type: 'const', constVal: Color[pageItemDefaults.volume.colorOn] },
                                    },
                                },
                            },
                        };
                        break;
                    }
                    case 'select': {
                        item.icon2 = item.icon2 || item.icon;
                        // Use source of select.SET if valueList is not defined and SET has no common.states
                        if (!item.modeList && foundedStates[role].SET && foundedStates[role].SET.dp) {
                            const o = await this.adapter.getForeignObjectAsync(foundedStates[role].SET.dp);
                            if (o && o.common && !o.common.states) {
                                const alias = o.common.alias?.id;
                                if (alias) {
                                    const aliasObj = await this.adapter.getForeignObjectAsync(alias);
                                    if (
                                        aliasObj &&
                                        aliasObj.type === 'state' &&
                                        aliasObj.common &&
                                        aliasObj.common.states
                                    ) {
                                        if (foundedStates[role].SET.dp === foundedStates[role].ACTUAL?.dp) {
                                            foundedStates[role].ACTUAL = { ...foundedStates[role].SET, dp: alias };
                                        }
                                        foundedStates[role].SET = { ...foundedStates[role].SET, dp: alias };
                                    }
                                }
                            }
                        }

                        itemConfig = {
                            type: 'input_sel',
                            dpInit: item.id,
                            role: '',
                            /* color: {
                                true: await this.getIconColor(item.onColor, Color.),
                                false: await this.getIconColor(item.offColor, Color.),
                                scale: Types.isIconColorScaleElement(item.colorScale) ? item.colorScale : undefined,
                            },
                            icon: {
                                true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                            }, */
                            data: {
                                entityInSel: {
                                    value: foundedStates[role].ACTUAL,
                                    set: foundedStates[role].SET,
                                },
                                text: { true: foundedStates[role].ACTUAL },
                                valueList: item.modeList ? { type: 'const', constVal: item.modeList } : undefined,
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.select.iconOn,
                                            true,
                                        ),
                                        color: {
                                            type: 'const',
                                            constVal: item.onColor || Color[pageItemDefaults.select.colorOn],
                                        },
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.select.iconOff,
                                            true,
                                        ),
                                        color: {
                                            type: 'const',
                                            constVal: item.offColor || Color[pageItemDefaults.select.colorOff],
                                        },
                                    },
                                },
                                headline: await this.getItemNameDataItem(item, commonName || role),
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,
                            },
                        };
                        break;
                    }
                    case 'lock': {
                        item.icon2 = item.icon2 || item.icon;

                        itemConfig = {
                            type: 'shutter',
                            role: '',
                            icon: {
                                true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                            },
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.lock.iconOn,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.lock.colorOn],
                                        ),
                                    },

                                    false: {
                                        value: {
                                            type: 'const',
                                            constVal: item.icon2 || pageItemDefaults.lock.iconOff,
                                        },
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.lock.colorOff],
                                        ),
                                    },
                                },
                                text: {
                                    true: { type: 'const', constVal: 'lockOpen' },
                                    false: { type: 'const', constVal: 'lockClosed' },
                                },
                                headline: headline,
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,

                                entity1: {
                                    value: foundedStates[role].ACTUAL,
                                },
                                entity2: undefined,
                                valueList: item.modeList
                                    ? { type: 'const', constVal: item.modeList }
                                    : {
                                          type: 'const',
                                          constVal: ['lock-open-check-outline', 'lock-open-variant', 'lock'],
                                      },
                                up: foundedStates[role].OPEN,
                                stop: foundedStates[role].SET
                                    ? JSON.parse(
                                          JSON.stringify({
                                              ...foundedStates[role].SET,
                                              type: 'state',
                                              write: 'return true',
                                          }),
                                      )
                                    : undefined,
                                down: foundedStates[role].SET
                                    ? JSON.parse(
                                          JSON.stringify({
                                              ...foundedStates[role].SET,
                                              type: 'state',
                                              write: 'return false',
                                          }),
                                      )
                                    : undefined,
                                up2: undefined,
                                down2: undefined,
                                stop2: undefined,
                            },
                        };
                        break;
                    }
                    case 'slider': {
                        itemConfig = {
                            dpInit: item.id,
                            type: 'number',
                            role: valueDisplayRole,
                            template: '',

                            data: {
                                icon: {
                                    true: {
                                        value: item.icon
                                            ? await this.getFieldAsDataItemConfig(item.icon, true)
                                            : { type: 'const', constVal: pageItemDefaults.slider.iconOn },
                                        text: {
                                            ...iconTextDefaults,
                                            value: foundedStates[role].ACTUAL,
                                        },
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.slider.colorOn],
                                        ),
                                    },
                                    false: item.icon2
                                        ? {
                                              value: item.icon2
                                                  ? await this.getFieldAsDataItemConfig(item.icon2, true)
                                                  : undefined,
                                              text: {
                                                  ...iconTextDefaults,
                                                  value: foundedStates[role].ACTUAL,
                                              },
                                              color: await this.getIconColor(
                                                  item.offColor,
                                                  Color[pageItemDefaults.slider.colorOff],
                                              ),
                                          }
                                        : undefined,
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                },
                                entity1: {
                                    value:
                                        item.sliderItems &&
                                        item.sliderItems[0] &&
                                        item.sliderItems[0].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[0].id))
                                            ? { type: 'triggered', dp: item.sliderItems[0].id }
                                            : foundedStates[role].ACTUAL,
                                    set:
                                        item.sliderItems &&
                                        item.sliderItems[0] &&
                                        item.sliderItems[0].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[0].id))
                                            ? { type: 'triggered', dp: item.sliderItems[0].id }
                                            : foundedStates[role].SET,
                                },

                                heading1: {
                                    type: 'const',
                                    constVal:
                                        item.sliderItems && item.sliderItems[0]
                                            ? item.sliderItems[0].heading
                                            : 'Slider 1',
                                },
                                minValue1:
                                    item.sliderItems && item.sliderItems[0] && item.sliderItems[0].minValue
                                        ? { type: 'const', constVal: item.sliderItems[0].minValue }
                                        : undefined,
                                maxValue1:
                                    item.sliderItems && item.sliderItems[0] && item.sliderItems[0].maxValue
                                        ? { type: 'const', constVal: item.sliderItems[0].maxValue }
                                        : undefined,
                                zero1:
                                    item.sliderItems && item.sliderItems[0] && item.sliderItems[0].zeroValue
                                        ? { type: 'const', constVal: item.sliderItems[0].zeroValue }
                                        : undefined,
                                steps1:
                                    item.sliderItems && item.sliderItems[0] && item.sliderItems[0].stepValue
                                        ? { type: 'const', constVal: item.sliderItems[0].stepValue }
                                        : undefined,

                                entity2: {
                                    value:
                                        item.sliderItems &&
                                        item.sliderItems[1] &&
                                        item.sliderItems[1].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[1].id))
                                            ? { type: 'triggered', dp: item.sliderItems[1].id }
                                            : foundedStates[role].ACTUAL2,
                                    set:
                                        item.sliderItems &&
                                        item.sliderItems[1] &&
                                        item.sliderItems[1].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[1].id))
                                            ? { type: 'triggered', dp: item.sliderItems[1].id }
                                            : foundedStates[role].SET2,
                                },
                                heading2: {
                                    type: 'const',
                                    constVal:
                                        item.sliderItems && item.sliderItems[1]
                                            ? item.sliderItems[1].heading
                                            : 'Slider 2',
                                },
                                minValue2:
                                    item.sliderItems && item.sliderItems[1] && item.sliderItems[1].minValue
                                        ? { type: 'const', constVal: item.sliderItems[1].minValue }
                                        : undefined,
                                maxValue2:
                                    item.sliderItems && item.sliderItems[1] && item.sliderItems[1].maxValue
                                        ? { type: 'const', constVal: item.sliderItems[1].maxValue }
                                        : undefined,
                                zero2:
                                    item.sliderItems && item.sliderItems[1] && item.sliderItems[1].zeroValue
                                        ? { type: 'const', constVal: item.sliderItems[1].zeroValue }
                                        : undefined,
                                steps2:
                                    item.sliderItems && item.sliderItems[1] && item.sliderItems[1].stepValue
                                        ? { type: 'const', constVal: item.sliderItems[1].stepValue }
                                        : undefined,
                                entity3: {
                                    value:
                                        item.sliderItems &&
                                        item.sliderItems[2] &&
                                        item.sliderItems[2].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[2].id))
                                            ? { type: 'triggered', dp: item.sliderItems[2].id }
                                            : foundedStates[role].ACTUAL3,
                                    set:
                                        item.sliderItems &&
                                        item.sliderItems[2] &&
                                        item.sliderItems[2].id &&
                                        (await this.existsAndWriteableState(item.sliderItems[2].id))
                                            ? { type: 'triggered', dp: item.sliderItems[2].id }
                                            : foundedStates[role].SET3,
                                },
                                heading3: {
                                    type: 'const',
                                    constVal:
                                        item.sliderItems && item.sliderItems[2]
                                            ? item.sliderItems[2].heading
                                            : 'Slider 3',
                                },
                                minValue3:
                                    item.sliderItems && item.sliderItems[2] && item.sliderItems[2].minValue
                                        ? { type: 'const', constVal: item.sliderItems[2].minValue }
                                        : undefined,
                                maxValue3:
                                    item.sliderItems && item.sliderItems[2] && item.sliderItems[2].maxValue
                                        ? { type: 'const', constVal: item.sliderItems[2].maxValue }
                                        : undefined,
                                zero3:
                                    item.sliderItems && item.sliderItems[2] && item.sliderItems[2].zeroValue
                                        ? { type: 'const', constVal: item.sliderItems[2].zeroValue }
                                        : undefined,
                                steps3:
                                    item.sliderItems && item.sliderItems[2] && item.sliderItems[2].stepValue
                                        ? { type: 'const', constVal: item.sliderItems[2].stepValue }
                                        : undefined,

                                text: {
                                    ...(await this.getItemNameTextEntry(item, 'slider')),
                                    false: undefined,
                                },
                            },
                        };
                        break;
                    }
                    case 'warning': {
                        itemConfig = {
                            template: 'text.warning',
                            role: 'text',
                            type: 'text',
                            dpInit: item.id,

                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.warning.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.warning.colorOn],
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.warning.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.warning.colorOff],
                                        ),
                                    },
                                },
                            },
                        };
                        break;
                    }
                    case 'battery': {
                        // icon by charge level, flash and color by power: all in the template; onColor = charging,
                        // offColor = discharging, the color for neither stays the neutral one of the template
                        itemConfig = {
                            template: 'text.battery.channel',
                            type: 'text',
                            dpInit: item.id,
                            color: {
                                true: await this.getIconColor(item.onColor, Color[pageItemDefaults.battery.colorOn]),
                                false: await this.getIconColor(item.offColor, Color[pageItemDefaults.battery.colorOff]),
                            },
                            icon: {
                                true: item.icon ? await this.getFieldAsDataItemConfig(item.icon, true) : undefined,
                                false: item.icon2 ? await this.getFieldAsDataItemConfig(item.icon2, true) : undefined,
                            },
                            data: {
                                text: text,
                            },
                        };
                        break;
                    }
                    case 'level.timer': {
                        let isAlarm = false;
                        if (foundedStates[role].ACTUAL && foundedStates[role].ACTUAL.dp) {
                            const o = await this.adapter.getForeignObjectAsync(foundedStates[role].ACTUAL.dp);
                            if (o && o.common && o.common.role === 'date') {
                                isAlarm = true;
                            }
                        }
                        const icon = isAlarm
                            ? foundedStates[role].SET
                                ? pageItemDefaults.timer.iconAlarmEdit
                                : pageItemDefaults.timer.iconAlarm
                            : foundedStates[role].SET
                              ? pageItemDefaults.timer.iconOnEdit
                              : foundedStates[role].ACTUAL
                                ? pageItemDefaults.timer.iconOnOutline
                                : pageItemDefaults.timer.iconOn;
                        const iconFalse = isAlarm
                            ? pageItemDefaults.timer.iconAlarmOff
                            : foundedStates[role].SET
                              ? pageItemDefaults.timer.iconOffOutline
                              : foundedStates[role].ACTUAL
                                ? pageItemDefaults.timer.iconOffOutline
                                : pageItemDefaults.timer.iconOff;
                        item.icon2 = item.icon2 || item.icon;

                        itemConfig = {
                            role: 'timer',
                            type: 'timer',
                            dpInit: '',
                            useScreensaverTimer: item.useScreensaverTimer === true ? true : undefined,
                            itemId: item.itemId,
                            // value instead of icon like valueDisplayRole: only on grid cards
                            useValue: globals.isCardGridType(page.type) && item.useValue === true ? true : undefined,

                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || icon || pageItemDefaults.timer.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.timer.colorOn],
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || iconFalse || pageItemDefaults.timer.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.timer.colorOff],
                                        ),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                    maxBri: undefined,
                                    minBri: undefined,
                                },
                                entity1: this.getTimerEntity(
                                    foundedStates[role].ACTUAL,
                                    foundedStates[role].SET,
                                    isAlarm,
                                ),
                                headline: await getButtonsTextTrue(item, 'Timer', true),
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,

                                setValue1: foundedStates[role].STATE,
                                setValue2: foundedStates[role].STATUS,
                            },
                        };
                        break;
                    }
                    case 'sensor.alarm.flood': {
                        throw new Error(`DP: ${item.id} - Channel role ${role} not implemented yet!!`);
                    }
                    case 'level.mode.fan': {
                        // keys and texts of common.states of MODE, read when the popup needs them
                        const modeDp = foundedStates[role].MODE?.dp;
                        const statesListItem = (part: 'keys' | 'values'): NSPanel.DataItemsOptions =>
                            modeDp
                                ? { type: 'state', dp: modeDp, commonStates: { mode: 'list', part } }
                                : { type: 'const', constVal: [] };

                        itemConfig = {
                            role: 'fan',
                            type: 'fan',
                            dpInit: '',
                            data: {
                                icon: {
                                    true: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon || pageItemDefaults.fan.iconOn,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.onColor,
                                            Color[pageItemDefaults.fan.colorOn],
                                        ),
                                    },
                                    false: {
                                        value: await this.getFieldAsDataItemConfig(
                                            item.icon2 || pageItemDefaults.fan.iconOff,
                                            true,
                                        ),
                                        color: await this.getIconColor(
                                            item.offColor,
                                            Color[pageItemDefaults.fan.colorOff],
                                        ),
                                    },
                                },
                                entity1: {
                                    value: foundedStates[role].ACTUAL,
                                    set: foundedStates[role].SET,
                                },
                                speed: {
                                    value: foundedStates[role].SPEED,
                                    maxScale: { type: 'const', constVal: item.maxValueLevel || 100 },
                                },
                                headline: await this.getItemNameDataItem(item, commonName || role),
                                headlinePrefix: nameAffixes.prefix,
                                headlineSuffix: nameAffixes.suffix,
                                text: { true: { type: 'const', constVal: 'Speed' }, false: undefined },

                                //entityInSel: { value: { type: 'const', constVal: '2' } },
                                entityInSel: { value: foundedStates[role].MODE },

                                /**
                                 * valueList string[]/stringify oder string?string?string?string stelle korreliert mit setList  {input_sel}
                                 */
                                //valueList: { type: 'const', constVal: '1?2?3?4?5' },

                                valueList: item.modeList
                                    ? { type: 'const', constVal: item.modeList }
                                    : statesListItem('keys'),
                                valueList2: item.modeList ? undefined : statesListItem('values'),
                                /* valueList: {
                                    type: 'const',
                                    constVal: Array.isArray(states) ? states.join('?') : JSON.stringify(states),
                                }, */
                            },
                        };
                        break;
                    }
                    case 'media': {
                        const offIcon = item.icon2 || item.icon;
                        let id = foundedStates[role].STATE?.dp || item.id;
                        let defaultColorOn = Color[pageItemDefaults.media.colorOn];
                        let defaultColorOff = Color[pageItemDefaults.media.colorOff];
                        let defaultIconOn: string = pageItemDefaults.media.iconOn;
                        let defaultIconOff: string = pageItemDefaults.media.iconOff;
                        let nav: NSPanel.DataItemsOptions | undefined = undefined;
                        if (!(await this.existsState(id))) {
                            throw new Error(`DP: ${item.id} - media STATE ${id} not found!`);
                        }
                        if (!item.asControl) {
                            const o = await this.adapter.getForeignObjectAsync(id);
                            if (!o || !o.common.alias?.id) {
                                throw new Error(`DP: ${item.id} - media STATE ${id} has no alias!`);
                            }

                            id = o.common.alias.id;
                            if (!(await this.existsState(id))) {
                                throw new Error(`DP: ${item.id} - media ALIAS STATE ${id} not found!`);
                            }
                            const { messages } = await PageMedia.getPage(
                                this,
                                {
                                    media: { id },
                                    uniqueName: `media-${item.id}`,
                                    type: 'cardMedia',
                                    items: [],
                                    heading: '',
                                },
                                {
                                    template: undefined,
                                    dpInit: id,
                                    uniqueID: `media-${item.id}`,
                                    pageItems: [],
                                    config: { card: 'cardMedia', data: {} },
                                    alwaysOn: 'none',
                                },
                                [],
                                true,
                            );
                            if (messages[0] !== 'done') {
                                throw new Error(`DP: ${item.id} - media ALIAS STATE ${id} not supported!`);
                            }
                            pageConfig = {
                                type: 'cardMedia',
                                uniqueName: `media-${item.id}`,
                                media: { id },
                                heading: '',
                                items: [],
                            };
                            nav = { type: 'const', constVal: `media-${item.id}` };
                            defaultColorOn = Color[pageItemDefaults.mediaNav.colorOn];
                            defaultColorOff = Color[pageItemDefaults.mediaNav.colorOff];
                            defaultIconOn = pageItemDefaults.mediaNav.iconOn;
                            defaultIconOff = pageItemDefaults.mediaNav.iconOff;
                        }
                        itemConfig = {
                            role: '',
                            type: 'button',
                            dpInit: item.id,
                            template: undefined,
                            data: {
                                icon: {
                                    true: {
                                        value: item.icon
                                            ? await this.getFieldAsDataItemConfig(item.icon, true)
                                            : { type: 'const', constVal: defaultIconOn },
                                        color: await this.getIconColor(item.onColor, defaultColorOn),
                                    },
                                    false: {
                                        value: offIcon
                                            ? { type: 'const', constVal: offIcon }
                                            : { type: 'const', constVal: defaultIconOff },
                                        color: await this.getIconColor(item.offColor, defaultColorOff),
                                    },
                                    scale: globals.isIconColorScaleElement(item.colorScale)
                                        ? { type: 'const', constVal: item.colorScale }
                                        : undefined,
                                },
                                text: text,
                                text1: {
                                    true: await getButtonsTextTrue(item, role || ''),
                                },
                                entity1: {
                                    value: foundedStates[role].STATE,
                                },
                                setNavi: nav,
                            },
                        };
                        break;
                    }
                    default: {
                        exhaustiveCheck(role);
                        const roleStr = typeof role === 'string' ? role : String(role);
                        throw new Error(`DP: ${item.id} - Channel role ${roleStr} is not supported!!!`);
                    }
                }
                if (item.targetPage && itemConfig?.type === 'button' && !itemConfig?.data?.setNavi) {
                    itemConfig.data = itemConfig.data || {};
                    itemConfig.data.setNavi = await this.getFieldAsDataItemConfig(item.targetPage);
                }
                if (item.targetPageLongPress && itemConfig?.type === 'button' && !itemConfig?.data?.setNaviLongPress) {
                    itemConfig.data = itemConfig.data || {};
                    itemConfig.data.setNaviLongPress = await this.getFieldAsDataItemConfig(item.targetPageLongPress);
                }
                if (item.longPress && itemConfig?.type === 'button' && !itemConfig?.data?.longPress) {
                    itemConfig.data = itemConfig.data || {};
                    itemConfig.data.longPress = await this.getFieldAsDataItemConfig(item.longPress);
                }
                if (item.fontSize != null && itemConfig?.data?.icon) {
                    itemConfig.data.icon = {
                        ...itemConfig.data.icon,
                        textSize: { type: 'const', constVal: item.fontSize },
                    };
                }
                if (item.enabled === false && itemConfig) {
                    if (!itemConfig.data) {
                        itemConfig.data = {};
                    }
                    itemConfig.data.enabled = { type: 'const', constVal: false };
                } else if (itemConfig && (await this.existsState(`${item.id}.ENABLED`))) {
                    if (!itemConfig.data) {
                        itemConfig.data = {};
                    }
                    itemConfig.data.enabled = { type: 'triggered', dp: `${item.id}.ENABLED` };
                }
                return { itemConfig, messages, pageConfig };
            }
            throw new Error(`Object ${item.id} not found!`);
        }
        return { itemConfig: undefined, messages };
    }

    async getScreensaverConfig(
        config: ScriptConfig.Config,
        messages: string[] = [],
        options: {
            /** the weather entity of `config` is final - the global weatherEntity of the instance does not replace it (admin screensaver) */
            weatherEntityFixed?: boolean;
        } = {},
    ): Promise<{ configArray: pages.PageBase; messages: string[] }> {
        let pageItems: NSPanel.PageItemDataItemsOptions[] = [];
        /** indicator -> the page item whose popup its long press opens (getScreensaverIndicatorPopup) */
        const indicatorPopups = new Map<NSPanel.PageItemDataItemsOptions, NSPanel.PageItemDataItemsOptions>();

        const loadElementSection = async (
            items: ScriptConfig.ScreenSaverElement[] | undefined,
            mode: 'favorit' | 'alternate',
            errorLabel: string,
        ): Promise<NSPanel.PageItemDataItemsOptions[]> => {
            if (!items || items.length === 0) {
                return [];
            }
            const tasks = items.map(item =>
                this.getEntityData(item, mode, config)
                    .then(result => withAdminIndex(result, item))
                    .catch(err => {
                        const msg = `${errorLabel} - ${String(err)}`;
                        messages.push(msg);
                        this.log.error(msg);
                        return null;
                    }),
            );
            const res = await Promise.all(tasks);
            return res.filter((r): r is NSPanel.PageItemDataItemsOptions => !!r);
        };
        const loadNotifySection = async (
            items: ScriptConfig.ScreenSaverNotifyElement[] | undefined,
            mode: 'notify',
            errorLabel: string,
        ): Promise<NSPanel.PageItemDataItemsOptions[]> => {
            if (!items || items.length === 0) {
                return [];
            }
            const tasks = items.map(item =>
                this.getNotifyEntityData(item, mode).catch(err => {
                    const msg = `${errorLabel} - ${String(err)}`;
                    messages.push(msg);
                    this.log.error(msg);
                    return null;
                }),
            );
            const res = await Promise.all(tasks);
            return res.filter((r): r is NSPanel.PageItemDataItemsOptions => !!r);
        };

        const loadElementSectionUndef = async (
            items: ScriptConfig.ScreenSaverElementWithUndefined[] | undefined,
            mode: 'left' | 'bottom' | 'indicator',
            errorLabel: string,
        ): Promise<NSPanel.PageItemDataItemsOptions[]> => {
            if (!items || items.length === 0) {
                return [];
            }
            const tasks = items.map((item, index) => {
                if (!item) {
                    return Promise.resolve<NSPanel.PageItemDataItemsOptions | null>(null);
                }
                return this.getEntityData(item, mode, config)
                    .then(result => withAdminIndex(result, item))
                    .then(async result => {
                        if ((mode === 'indicator' || mode === 'bottom') && item.ScreensaverEntityPinned === true) {
                            // the index of the list (empty places included) is the slot - the filter below drops the gaps
                            result.pinnedSlot = index;
                        }
                        if (mode === 'indicator' && item.ScreensaverEntityShowText === true) {
                            // icon on top, the value as text below it (screensaver5 only, PageItem.screensaverShowsValue)
                            result.screensaverShowText = true;
                        }
                        const popup = mode === 'indicator' ? await this.getScreensaverIndicatorPopup(item) : null;
                        if (popup) {
                            indicatorPopups.set(result, popup);
                        }
                        if (mode === 'indicator' && !popup && ConfigManager.isScreensaverLongPressTrigger(item)) {
                            result.longPressTrigger = true;
                        }
                        return result;
                    })
                    .catch(err => {
                        const msg = `${errorLabel} - ${String(err)}`;
                        messages.push(msg);
                        this.log.error(msg);
                        return null;
                    });
            });
            const res = await Promise.all(tasks);
            return res.filter((r): r is NSPanel.PageItemDataItemsOptions => !!r);
        };

        const loadMrIcon = async (
            entity: ScriptConfig.ScreenSaverMRElement | undefined,
            errorLabel: string,
        ): Promise<NSPanel.PageItemDataItemsOptions[]> => {
            if (!entity) {
                return [];
            }
            try {
                const r = await this.getMrEntityData(entity, 'mricon');
                return [r];
            } catch (err) {
                {
                    const msg = `${errorLabel} - ${String(err)}`;
                    messages.push(msg);
                    this.log.error(msg);
                    return [];
                }
            }
        };

        // Abschnitte parallel laden
        const countBefore = {
            favorit: config.favoritScreensaverEntity?.length || 0,
            alternate: config.alternateScreensaverEntity?.length || 0,
            left: config.leftScreensaverEntity?.length || 0,
            // bottom keeps the empty places of the admin list (pinned slots) - they are no configured items
            bottom: config.bottomScreensaverEntity?.filter(e => !!e).length || 0,
            indicator: config.indicatorScreensaverEntity?.length || 0,
            mrIcon1: config.mrIcon1ScreensaverEntity ? 1 : 0,
            mrIcon2: config.mrIcon2ScreensaverEntity ? 1 : 0,
            notify: config.notifyScreensaverEntity?.length || 0,
        };

        const blocks = await Promise.all<NSPanel.PageItemDataItemsOptions[]>([
            loadElementSection(config.favoritScreensaverEntity, 'favorit', 'favoritScreensaverEntity'),
            loadElementSection(config.alternateScreensaverEntity, 'alternate', 'alternateScreensaverEntity'),
            loadElementSectionUndef(config.leftScreensaverEntity, 'left', 'leftScreensaverEntity'),
            loadElementSectionUndef(config.bottomScreensaverEntity, 'bottom', 'bottomScreensaverEntity'),
            loadElementSectionUndef(config.indicatorScreensaverEntity, 'indicator', 'indicatorScreensaverEntity'),
            loadMrIcon(config.mrIcon1ScreensaverEntity, 'mrIcon1ScreensaverEntity'),
            loadMrIcon(config.mrIcon2ScreensaverEntity, 'mrIcon2ScreensaverEntity'),
            loadNotifySection(config.notifyScreensaverEntity, 'notify', 'notifyScreensaverEntity'),
        ]);

        // In fixer Block-Reihenfolge zusammenführen
        const blockNames = [
            'favorit',
            'alternate',
            'left',
            'bottom',
            'indicator',
            'mrIcon1',
            'mrIcon2',
            'notify',
        ] as const;
        for (let i = 0; i < blocks.length; i++) {
            const arr = blocks[i];
            const blockName = blockNames[i];
            const expectedCount = Object.values(countBefore)[i];
            if (arr.length < expectedCount) {
                const msg = `Warning: ${blockName}ScreensaverEntity - loaded ${arr.length} of ${expectedCount} configured items`;
                messages.push(msg);
                this.log.warn(msg);
            }
            pageItems.push(...arr);
        }
        // if weatherEntity is set, add alot weather data to screensaver :)
        if (this.adapter.config.weatherEntity && !options.weatherEntityFixed) {
            config.weatherEntity = this.adapter.config.weatherEntity;
        }
        if (config.weatherEntity) {
            config.weatherEntity = `${config.weatherEntity.split('.').slice(0, 2).join('.')}.`;
            const toAdd: typeof pageItems = [];
            const add = config.weatherAddDefaultItems;
            const addAll = add === true;
            // `true` adds every item except the opt-in ones (forecastToday)
            const want = (k: keyof ScriptConfig.WeatherAddDefaultItemsJson): boolean =>
                (addAll && screensaverWeatherItemInAll(k)) ||
                (add != null &&
                    typeof add === 'object' &&
                    (add as Record<string, boolean | undefined>)[k] !== undefined &&
                    (add as Record<string, boolean | undefined>)[k] === true);

            if (config.weatherEntity.startsWith('accuweather.') && config.weatherEntity.endsWith('.')) {
                const instance = config.weatherEntity.split('.')[1];
                if (pageItems.findIndex(x => x.modeScr === 'favorit') === -1) {
                    pageItems.push({
                        template: 'text.accuweather.favorit',
                        weatherItem: 'favorit',
                        dpInit: `/^accuweather\\.${instance}.+/`,
                        modeScr: 'favorit',
                    });
                }

                {
                    if (want('sunriseSet')) {
                        toAdd.push({
                            weatherItem: 'sunriseSet',
                            template: 'text.accuweather.sunriseset',
                            dpInit: `/^accuweather\\.${instance}.Daily.+/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay1')) {
                        toAdd.push({
                            weatherItem: 'forecastDay1',
                            template: 'text.accuweather.bot2values',
                            dpInit: `/^accuweather\\.${instance}.+?d1$/g`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay2')) {
                        toAdd.push({
                            weatherItem: 'forecastDay2',
                            template: 'text.accuweather.bot2values',
                            dpInit: `/^accuweather\\.${instance}.+?d2$/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay3')) {
                        toAdd.push({
                            weatherItem: 'forecastDay3',
                            template: 'text.accuweather.bot2values',
                            dpInit: `/^accuweather\\.${instance}.+?d3$/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay4')) {
                        toAdd.push({
                            weatherItem: 'forecastDay4',
                            template: 'text.accuweather.bot2values',
                            dpInit: `/^accuweather\\.${instance}.+?d4$/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay5')) {
                        toAdd.push({
                            weatherItem: 'forecastDay5',
                            template: 'text.accuweather.bot2values',
                            dpInit: `/^accuweather\\.${instance}.+?d5$/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windSpeed')) {
                        toAdd.push({
                            weatherItem: 'windSpeed',
                            template: 'text.accuweather.windspeed',
                            dpInit: `/^accuweather\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windGust')) {
                        toAdd.push({
                            weatherItem: 'windGust',
                            template: 'text.accuweather.windgust',
                            dpInit: `/^accuweather\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windDirection')) {
                        toAdd.push({
                            weatherItem: 'windDirection',
                            template: 'text.accuweather.winddirection',
                            dpInit: `/^accuweather\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('uvIndex')) {
                        toAdd.push({
                            weatherItem: 'uvIndex',
                            template: 'text.accuweather.uvindex',
                            dpInit: `/^accuweather\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                }
            } else if (config.weatherEntity.startsWith('openweathermap.') && config.weatherEntity.endsWith('.')) {
                const instance = config.weatherEntity.split('.')[1];
                if (pageItems.findIndex(x => x.modeScr === 'favorit') === -1) {
                    pageItems.push({
                        template: 'text.openweathermap.favorit',
                        weatherItem: 'favorit',
                        dpInit: `/^openweathermap\\.${instance}.+/`,
                        modeScr: 'favorit',
                    });
                }

                {
                    if (want('sunriseSet')) {
                        toAdd.push({
                            weatherItem: 'sunriseSet',
                            template: 'text.openweathermap.sunriseset',
                            dpInit: `/^openweathermap\\.${instance}\\.forecast\\.current.+/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay1')) {
                        toAdd.push({
                            weatherItem: 'forecastDay1',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day0/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay2')) {
                        toAdd.push({
                            weatherItem: 'forecastDay2',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day1/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay3')) {
                        toAdd.push({
                            weatherItem: 'forecastDay3',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day2/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay4')) {
                        toAdd.push({
                            weatherItem: 'forecastDay4',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day3/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay5')) {
                        toAdd.push({
                            weatherItem: 'forecastDay5',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day4/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay6')) {
                        toAdd.push({
                            weatherItem: 'forecastDay6',
                            template: 'text.openweathermap.bot2values',
                            dpInit: `/^openweathermap\\.${instance}.+?\\.day5/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windSpeed')) {
                        toAdd.push({
                            weatherItem: 'windSpeed',
                            template: 'text.openweathermap.windspeed',
                            dpInit: `/^openweathermap\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windGust')) {
                        toAdd.push({
                            weatherItem: 'windGust',
                            template: 'text.openweathermap.windgust',
                            dpInit: `/^openweathermap\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windDirection')) {
                        toAdd.push({
                            weatherItem: 'windDirection',
                            template: 'text.openweathermap.winddirection',
                            dpInit: `/^openweathermap\\.${instance}./`,
                            modeScr: 'bottom',
                        });
                    }
                }
            } else if (config.weatherEntity.startsWith('pirate-weather.') && config.weatherEntity.endsWith('.')) {
                const instance = config.weatherEntity.split('.')[1];
                if (pageItems.findIndex(x => x.modeScr === 'favorit') === -1) {
                    pageItems.push({
                        template: 'text.pirate-weather.favorit',
                        weatherItem: 'favorit',
                        dpInit: `/^pirate-weather\\.${instance}\\.weather\\.currently\\./`,
                        modeScr: 'favorit',
                    });
                }

                {
                    if (want('sunriseSet')) {
                        toAdd.push({
                            weatherItem: 'sunriseSet',
                            template: 'text.pirate-weather.sunriseset',
                            dpInit: `/^pirate-weather\\.${instance}\\.weather\\.daily\\.00.+/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastToday')) {
                        toAdd.push({
                            weatherItem: 'forecastToday',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.00/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay1')) {
                        toAdd.push({
                            weatherItem: 'forecastDay1',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.01/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay2')) {
                        toAdd.push({
                            weatherItem: 'forecastDay2',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.02/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay3')) {
                        toAdd.push({
                            weatherItem: 'forecastDay3',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.03/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay4')) {
                        toAdd.push({
                            weatherItem: 'forecastDay4',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.04/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay5')) {
                        toAdd.push({
                            weatherItem: 'forecastDay5',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.05/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay6')) {
                        toAdd.push({
                            weatherItem: 'forecastDay6',
                            template: 'text.pirate-weather.bot2values',
                            dpInit: `/^pirate-weather\\.${instance}.+?\\.daily\\.06/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windSpeed')) {
                        toAdd.push({
                            weatherItem: 'windSpeed',
                            template: 'text.pirate-weather.windspeed',
                            dpInit: `/^pirate-weather\\.${instance}\\.weather\\.currently./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windGust')) {
                        toAdd.push({
                            weatherItem: 'windGust',
                            template: 'text.pirate-weather.windgust',
                            dpInit: `/^pirate-weather\\.${instance}\\.weather\\.currently./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windDirection')) {
                        toAdd.push({
                            weatherItem: 'windDirection',
                            template: 'text.pirate-weather.winddirection',
                            dpInit: `/^pirate-weather\\.${instance}\\.weather\\.currently./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('uvIndex')) {
                        toAdd.push({
                            weatherItem: 'uvIndex',
                            template: 'text.pirate-weather.uvindex',
                            dpInit: `/^pirate-weather\\.${instance}\\.weather\\.currently./`,
                            modeScr: 'bottom',
                        });
                    }
                }
            } else if (config.weatherEntity.startsWith('brightsky.') && config.weatherEntity.endsWith('.')) {
                const instance = config.weatherEntity.split('.')[1];
                if (pageItems.findIndex(x => x.modeScr === 'favorit') === -1) {
                    pageItems.push({
                        template: 'text.brightsky.favorit',
                        weatherItem: 'favorit',
                        dpInit: `/^brightsky\\.${instance}\\.current\\./`,
                        modeScr: 'favorit',
                    });
                }

                {
                    if (want('sunriseSet')) {
                        toAdd.push({
                            weatherItem: 'sunriseSet',
                            template: 'text.brightsky.sunriseset',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.0[01]\\..+/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastToday')) {
                        toAdd.push({
                            weatherItem: 'forecastToday',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.00/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay1')) {
                        toAdd.push({
                            weatherItem: 'forecastDay1',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.01/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay2')) {
                        toAdd.push({
                            weatherItem: 'forecastDay2',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.02/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay3')) {
                        toAdd.push({
                            weatherItem: 'forecastDay3',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.03/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay4')) {
                        toAdd.push({
                            weatherItem: 'forecastDay4',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.04/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay5')) {
                        toAdd.push({
                            weatherItem: 'forecastDay5',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.05/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('forecastDay6')) {
                        toAdd.push({
                            weatherItem: 'forecastDay6',
                            template: 'text.brightsky.bot2values',
                            dpInit: `/^brightsky\\.${instance}\\.daily\\.06/`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windSpeed')) {
                        toAdd.push({
                            weatherItem: 'windSpeed',
                            template: 'text.brightsky.windspeed',
                            dpInit: `/^brightsky\\.${instance}\\.current./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windGust')) {
                        toAdd.push({
                            weatherItem: 'windGust',
                            template: 'text.brightsky.windgust',
                            dpInit: `/^brightsky\\.${instance}\\.current./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('windDirection')) {
                        toAdd.push({
                            weatherItem: 'windDirection',
                            template: 'text.brightsky.winddirection',
                            dpInit: `/^brightsky\\.${instance}\\.current./`,
                            modeScr: 'bottom',
                        });
                    }
                    if (want('solar')) {
                        toAdd.push({
                            weatherItem: 'solar',
                            template: 'text.brightsky.solar',
                            dpInit: `/^brightsky\\.${instance}\\.current./`,
                            modeScr: 'bottom',
                        });
                    }
                }
            } else {
                // Check for unsupported weather adapter
                const adapterPrefix = config.weatherEntity.split('.')[0];
                if (
                    adapterPrefix !== 'accuweather' &&
                    adapterPrefix !== 'openweathermap' &&
                    adapterPrefix !== 'pirate-weather' &&
                    adapterPrefix !== 'brightsky'
                ) {
                    const msg = `Weather adapter '${adapterPrefix}' is not supported. Supported adapters: accuweather, openweathermap, pirate-weather, brightsky`;
                    messages.push(msg);
                    this.log.warn(msg);
                }
            }
            if (toAdd.length) {
                pageItems = pageItems.concat(toAdd);
            }
        }

        this.log.debug(`Screensaver pageItems count: ${pageItems.length}`);
        // Formating the date
        const format = {
            weekday: 'long',
            month: '2-digit',
            year: 'numeric',
            day: 'numeric',
        };

        if (!this.adapter.config.weekdayFormat) {
            format.weekday = 'short';
        }
        if (!this.adapter.config.yearFormat) {
            format.year = '2-digit';
        }
        switch (this.adapter.config.monthFormat) {
            case 0:
                format.month = 'long';
                break;
            case 1:
                format.month = 'short';
                break;
            case 2:
            default:
                format.month = '2-digit';
                break;
        }

        pageItems = pageItems.concat([
            {
                role: 'text',
                dpInit: '',
                type: 'text',
                modeScr: 'time',
                data: {
                    entity2: {
                        value: {
                            type: 'internal',
                            dp: '///time',
                        },
                        dateFormat: {
                            type: 'const',
                            constVal: { local: 'de', format: { hour: '2-digit', minute: '2-digit' } },
                        },
                    },
                },
            },
            {
                role: 'text',
                dpInit: '',
                type: 'text',
                modeScr: 'date',
                data: {
                    entity2: {
                        value: {
                            type: 'internal',
                            dp: '///date',
                        },
                        dateFormat: {
                            type: 'const',
                            constVal: {
                                local: this.adapter.language || 'en',
                                format,
                            },
                        },
                    },
                },
            },
        ]);
        pageItems = pageItems.concat(config.nativePageItems || []);
        // the items whose popup a long press of an indicator opens: behind all others and without a place, so they
        // are never drawn - the indicator knows its item by the index
        for (const [indicator, popup] of indicatorPopups) {
            indicator.longPressPopup = pageItems.length;
            pageItems.push(popup);
        }

        const configArray: pages.PageBase = {
            dpInit: '',
            alwaysOn: 'none',
            uniqueID: 'scr',

            config: {
                card: 'screensaver',
                mode: 'standard',
                rotationTime: 0,
                model: 'eu',
                data: undefined,
                screensaverSwipe: false,
            },
            pageItems: pageItems,
        };

        return { configArray, messages };
    }

    /**
     * Checks if the required datapoints for a given role and item are present and valid.
     *
     * @param role - The role to check the datapoints for.
     * @param item - The item to check the datapoints for.
     * @param mode - The mode of checking, can be 'both', 'script', or 'feature'. Defaults to 'both'. 'script' and 'feature' will only check the respective datapoints.
     * @returns A promise that resolves to true if all required datapoints are present and valid, otherwise throws an error with mode='both'. Return false if mode='feature' or 'script'.
     * @throws {Error} Will throw an error if a required datapoint is missing or invalid and mode='both'.
     */
    async checkRequiredDatapoints(
        role: ScriptConfig.channelRoles,
        item: ScriptConfig.PageBaseItem,
        mode: 'both' | 'script' | 'feature' = 'both',
    ): Promise<boolean> {
        const _checkScriptDataPoints = async (
            role: ScriptConfig.channelRoles,
            item: ScriptConfig.PageBaseItem,
        ): Promise<boolean> => {
            let error = '';
            const subItem = configManagerConst.requiredScriptDataPoints[role];
            if (subItem && subItem.data) {
                for (const dp in subItem.data) {
                    if (!(dp in subItem.data)) {
                        continue;
                    }
                    const key = dp as keyof typeof subItem.data;

                    try {
                        const o =
                            dp !== '' && !dp.endsWith('.')
                                ? await this.adapter.getForeignObjectAsync(`${item.id}.${dp}`)
                                : undefined;

                        if (!o || subItem.data[key] === undefined || !subItem.data[key].required) {
                            continue;
                        }
                        if (
                            !o ||
                            !this.checkStringVsStringOrArray(subItem.data[key].role, o.common.role) ||
                            !this.checkStringVsStringOrArray(subItem.data[key].type, o.common.type) ||
                            (subItem.data[key].writeable && !o.common.write)
                        ) {
                            if (!o) {
                                throw new Error(
                                    `Datapoint ${item.id}.${dp} is missing and is required for role ${role}!`,
                                );
                            } else {
                                throw new Error(
                                    `Datapoint ${item.id}.${dp}:` +
                                        `${!this.checkStringVsStringOrArray(subItem.data[key].role, o.common.role) ? ` role: ${o.common.role} should be ${getStringOrArray(subItem.data[key].role)})` : ''} ` +
                                        `${subItem.data[key].type !== 'mixed' && o.common.type !== subItem.data[key].type ? ` type: ${o.common.type} should be ${getStringOrArray(subItem.data[key].type)}` : ''}` +
                                        `${subItem.data[key].writeable && !o.common.write ? ' must be writeable!' : ''} `,
                                );
                            }
                        }
                    } catch (err: any) {
                        error += err.replaceAll('Error: ', '');
                    }
                }
            } else {
                throw new Error(`Role ${role} is not supported!`);
            }

            if (error) {
                throw new Error(error);
            }
            return true;
        };
        const _checkDataPoints = async (): Promise<boolean> => {
            return false;
        };
        if (mode === 'both' || mode === 'script') {
            try {
                if (await _checkScriptDataPoints(role, item)) {
                    return true;
                }
            } catch (error: any) {
                try {
                    if (await _checkDataPoints()) {
                        return true;
                    }
                } catch {
                    if (mode === 'both') {
                        throw new Error(error);
                    } else {
                        return false;
                    }
                }
                throw new Error(error);
            }
        } else {
            try {
                if (await _checkDataPoints()) {
                    return true;
                }
            } catch (error: any) {
                if (mode === 'feature') {
                    throw new Error(error);
                } else {
                    return false;
                }
            }
        }

        return true;
    }

    checkStringVsStringOrArray(item: string | string[], test: string | undefined): boolean {
        if (test === undefined) {
            return false;
        }
        if (Array.isArray(item)) {
            return item.includes(test);
        }
        return item === test;
    }
    async getMrEntityData(
        entity: ScriptConfig.ScreenSaverMRElement,
        mode: NSPanel.ScreenSaverPlaces,
    ): Promise<NSPanel.PageItemDataItemsOptions> {
        const result: Partial<NSPanel.PageItemDataItemsOptions> = {
            modeScr: mode,
            type: 'text',
            data: { entity1: {} },
        };
        if (entity.type === 'native') {
            const temp = JSON.parse(JSON.stringify(entity.native)) as NSPanel.PageItemDataItemsOptions;
            temp.type = undefined;
            return temp;
        } else if (entity.type === 'template') {
            const temp = JSON.parse(JSON.stringify(entity)) as unknown as NSPanel.PageItemDataItemsOptions;
            temp.type = undefined;
            return temp;
        }
        if (
            entity.ScreensaverEntity &&
            entity.ScreensaverEntity !== `Relay.2` &&
            entity.ScreensaverEntity !== `Relay.1`
        ) {
            result.data!.entity1!.value = await this.getFieldAsDataItemConfig(entity.ScreensaverEntity, true);
        } else if (entity.ScreensaverEntity) {
            result.data!.entity1!.value = {
                type: 'internal',
                dp: `cmd/power${entity.ScreensaverEntity === `Relay.2` ? 2 : 1}`,
            };
        }
        result.data!.icon = {
            true: {
                value: {
                    type: 'const',
                    constVal: 'lightbulb',
                },
                color: {
                    type: 'const',
                    constVal: Color.Yellow,
                },
            },
            false: {
                value: {
                    type: 'const',
                    constVal: 'lightbulb-outline',
                },
                color: {
                    type: 'const',
                    constVal: Color.HMIOff,
                },
            },
            scale: undefined,
            maxBri: undefined,
            minBri: undefined,
        };
        if (entity.ScreensaverEntityOnColor) {
            result.data!.icon.true!.color = await this.getIconColor(entity.ScreensaverEntityOnColor || Color.on);
        }
        if (entity.ScreensaverEntityOffColor) {
            result.data!.icon.false!.color = await this.getIconColor(entity.ScreensaverEntityOffColor || Color.off);
        }

        if (entity.ScreensaverEntityIconOn) {
            result.data!.icon.true!.value = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityIconOn, true);
        }
        if (entity.ScreensaverEntityIconOff) {
            result.data!.icon.false!.value = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityIconOff, true);
        }
        if (entity.ScreensaverEntityValue) {
            result.data!.icon.false!.text = {
                value: await this.getFieldAsDataItemConfig(entity.ScreensaverEntityValue, true),
                unit: entity.ScreensaverEntityValueUnit
                    ? await this.getFieldAsDataItemConfig(entity.ScreensaverEntityValueUnit)
                    : undefined,
                decimal:
                    entity.ScreensaverEntityValueDecimalPlace != null
                        ? { type: 'const', constVal: entity.ScreensaverEntityValueDecimalPlace }
                        : undefined,
                factor: undefined,
            };
            result.role = 'combined';
            result.data!.icon.true!.text = result.data!.icon.false!.text;
        }
        if (isScreensaverPageItemDataItemsOptions(result)) {
            return result;
        }
        throw new Error('Invalid data');
    }

    async getNotifyEntityData(
        entity: ScriptConfig.ScreenSaverNotifyElement,
        mode: NSPanel.ScreenSaverPlaces,
    ): Promise<NSPanel.PageItemDataItemsOptions> {
        const result: NSPanel.PageItemDataItemsOptions = {
            modeScr: mode,
            role: '',
            type: 'text',
            data: { entity1: {} },
        };
        if (entity.type === 'native') {
            const temp = structuredClone(entity.native) as NSPanel.PageItemDataItemsOptions;
            return temp;
        } else if (entity.type === 'template') {
            const temp = structuredClone(entity) as unknown as NSPanel.PageItemDataItemsOptions;
            delete temp.type;
            return temp;
        }
        if (!result.data.entity1) {
            throw new Error('Invalid data');
        }
        // every field of the content triggers: the screensaver throttles a new content, see Screensaver.notifyContentInterval
        result.data.entity1.value = await this.getFieldAsDataItemConfig(entity.Headline || ' ', true);
        if (entity.HeadlinePrefix) {
            result.data.entity1.prefix = await this.getFieldAsDataItemConfig(entity.HeadlinePrefix, true);
        }
        if (entity.HeadlineUnit) {
            result.data.entity1.unit = await this.getFieldAsDataItemConfig(entity.HeadlineUnit, true);
        }
        result.data.entity1.suffix = {
            type: 'const',
            // <sp!it>priority<sp!it>buzzer<sp!it>second background (RGB565, empty = no blinking)
            constVal: `<sp!it>${typeof entity.Priority === 'number' ? entity.Priority : 99}<sp!it>${entity.buzzer ? (entity.buzzer === true ? '1,2,3,0xF54' : entity.buzzer) : ''}<sp!it>${Color.isHex(entity.BackgroundBlink) ? Color.rgb_dec565(Color.ConvertHexToRgb(entity.BackgroundBlink)) : ''}`,
        };
        result.data.entity2 = structuredClone(result.data.entity1);
        if (entity.Text) {
            result.data.text = {
                true: {
                    value: await this.getFieldAsDataItemConfig(entity.Text, true),
                    prefix: entity.TextPrefix
                        ? await this.getFieldAsDataItemConfig(entity.TextPrefix, true)
                        : undefined,
                    suffix: entity.TextSuffix
                        ? await this.getFieldAsDataItemConfig(entity.TextSuffix, true)
                        : undefined,
                },
            };
        }
        if (entity.HeadlineIcon) {
            result.data.icon = {
                true: { value: await this.getFieldAsDataItemConfig(entity.HeadlineIcon, true) },
            };
        }

        if ('Enabled' in entity && entity.Enabled != null) {
            if (Array.isArray(entity.Enabled)) {
                for (const en of entity.Enabled) {
                    if (typeof en === 'string' && (await this.existsState(en))) {
                        result.data.enabled = result.data.enabled || [];
                        if (Array.isArray(result.data.enabled)) {
                            result.data.enabled.push({
                                type: 'triggered',
                                dp: en,
                                read:
                                    'VisibleCondition' in entity && entity.VisibleCondition
                                        ? `return ${entity.VisibleCondition};`
                                        : undefined,
                            });
                        }
                    } else {
                        result.data.enabled = result.data.enabled || [];
                        if (Array.isArray(result.data.enabled)) {
                            result.data.enabled.push({
                                type: 'const',
                                constVal: false,
                            });
                        }
                    }
                }
                if (!result.data.enabled || !Array.isArray(result.data.enabled) || result.data.enabled.length === 0) {
                    throw new Error(
                        `No valid Enabled states in Notify element with Headline ${entity.Headline} and Text ${entity.Text}`,
                    );
                }
            } else if (typeof entity.Enabled === 'string') {
                if (await this.existsState(entity.Enabled)) {
                    result.data.enabled = await this.getFieldAsDataItemConfig(entity.Enabled, true);
                    if ('VisibleCondition' in entity && entity.VisibleCondition && result.data.enabled) {
                        result.data.enabled = {
                            ...result.data.enabled,
                            read: `return ${entity.VisibleCondition};`,
                        };
                    }
                } else {
                    throw new Error(`Enabled state ${entity.Enabled} does not exist!`);
                }
            }
        } else {
            throw new Error(
                `No Enabled or VisibleCondition in Notify element with Headline ${entity.Headline} and Text ${entity.Text}`,
            );
        }
        if (entity.isDismissiblePerEvent) {
            result.role = 'isDismissiblePerEvent';
            if (entity.dismissibleIDGlobal) {
                result.dismissibleIDGlobal = entity.dismissibleIDGlobal;
            }
        }
        return result;
    }

    /**
     * What an indicator does when tapped, as data items of a button page item: the first of button, switch, cycle
     * and page. A cycle without values counts as not set.
     *
     * @param entity element of the script (script or template)
     * @returns the data items to set, null when the element has no action; a state that does not exist or is not
     * writable gives an undefined data item
     */
    private async getScreensaverIndicatorAction(
        entity: ScriptConfig.ScreenSaverIndicatorAction,
    ): Promise<Partial<
        Record<'setValue1' | 'setValue2' | 'setValue3' | 'valueList' | 'setNavi', NSPanel.DataItemsOptions>
    > | null> {
        if (entity.ScreensaverEntityButton) {
            return {
                setValue2: (await this.existsAndWriteableState(entity.ScreensaverEntityButton))
                    ? { type: 'state', dp: entity.ScreensaverEntityButton }
                    : undefined,
            };
        }
        if (entity.ScreensaverEntitySwitch) {
            return {
                setValue1: (await this.existsAndWriteableState(entity.ScreensaverEntitySwitch))
                    ? { type: 'state', dp: entity.ScreensaverEntitySwitch }
                    : undefined,
            };
        }
        if (entity.ScreensaverEntityCycle) {
            const values = normalizeCycleValues(entity.ScreensaverEntityCycleValues);
            if (values.length > 0) {
                return {
                    setValue3: (await this.existsAndWriteableState(entity.ScreensaverEntityCycle))
                        ? { type: 'state', dp: entity.ScreensaverEntityCycle }
                        : undefined,
                    valueList: { type: 'const', constVal: JSON.stringify(values) },
                };
            }
        }
        if (entity.ScreensaverEntityNaviToPage) {
            return { setNavi: { type: 'const', constVal: entity.ScreensaverEntityNaviToPage } };
        }
        return null;
    }

    /**
     * What an indicator does when held (TFT 6.0.9+), as data items of a button page item
     * (`PageItem.onCommandLongPress`): the first of button, switch and page. The item is always a button, so
     * `longPressMode` tells whether the state is set to true or toggled.
     *
     * @param entity element of the script (script or template)
     * @returns the data items to set, null when the element has no long press or its state does not exist or is
     * not writable (then a long press acts like a tap)
     */
    private async getScreensaverIndicatorLongPress(
        entity: ScriptConfig.ScreenSaverIndicatorLongPress,
    ): Promise<Partial<Record<'longPress' | 'longPressMode' | 'setNaviLongPress', NSPanel.DataItemsOptions>> | null> {
        const state = entity.ScreensaverEntityLongPressButton || entity.ScreensaverEntityLongPressSwitch;
        if (state) {
            if (!(await this.existsAndWriteableState(state))) {
                this.log.warn(
                    `Screensaver indicator: the long press state ${state} does not exist or is not writable - a long press acts like a tap`,
                );
                return null;
            }
            return {
                longPress: { type: 'state', dp: state },
                longPressMode: {
                    type: 'const',
                    constVal: entity.ScreensaverEntityLongPressButton ? 'push' : 'toggle',
                },
            };
        }
        if (entity.ScreensaverEntityLongPressNaviToPage) {
            return { setNaviLongPress: { type: 'const', constVal: entity.ScreensaverEntityLongPressNaviToPage } };
        }
        return null;
    }

    /**
     * true when a long press of the indicator only writes `buttons.indicatorLong-N` (ScreensaverEntityLongPressTrigger):
     * button, switch, page and popup of a long press come first.
     *
     * @param entity element of the script (script or template)
     * @returns true for the long press "only trigger the state"
     */
    static isScreensaverLongPressTrigger(entity: ScriptConfig.ScreenSaverElement): boolean {
        return (
            entity.type !== 'native' &&
            entity.ScreensaverEntityLongPressTrigger === true &&
            !entity.ScreensaverEntityLongPressButton &&
            !entity.ScreensaverEntityLongPressSwitch &&
            !entity.ScreensaverEntityLongPressNaviToPage &&
            entity.ScreensaverEntityLongPressPopup !== true
        );
    }

    /** types of a page item with a popup of the HMI that a long press of an indicator can open */
    private static readonly screensaverPopupItemTypes: ReadonlySet<string> = new Set([
        'light',
        'light2',
        'shutter',
        'shutter2',
        'fan',
        'input_sel',
        'timer',
    ]);

    /**
     * The page item whose popup a long press of an indicator opens (ScreensaverEntityLongPressPopup, TFT 6.0.9+): the
     * item of the channel / device of the element (script: ScreensaverEntity, template: dpInit) - the object itself
     * when it is a channel / device, else the channel / device above the state - built like a page item of that
     * channel ({@link getPageItemConfig}). Button, switch and page of a long press come
     * first.
     *
     * @param entity element of the script (script or template)
     * @returns the page item, null when the element asks for no popup or the channel has none (a warning tells why,
     * a long press acts like a tap then)
     */
    async getScreensaverIndicatorPopup(
        entity: ScriptConfig.ScreenSaverElement,
    ): Promise<NSPanel.PageItemDataItemsOptions | null> {
        if (
            entity.type === 'native' ||
            entity.ScreensaverEntityLongPressPopup !== true ||
            entity.ScreensaverEntityLongPressButton ||
            entity.ScreensaverEntityLongPressSwitch ||
            entity.ScreensaverEntityLongPressNaviToPage
        ) {
            return null;
        }
        const stateId = (entity.type === 'template' ? entity.dpInit : entity.ScreensaverEntity) ?? '';
        try {
            // a channel / device is the device of the popup itself, a state takes the channel / device above it
            const own = stateId && !stateId.endsWith('.') ? await this.adapter.getForeignObjectAsync(stateId) : null;
            const isDevice = (o: ioBroker.Object | null | undefined): o is ioBroker.Object =>
                !!o && (o.type === 'channel' || o.type === 'device');
            const channelId = isDevice(own) ? stateId : stateId ? screensaverChannelIdOf(stateId) : '';
            const channel = isDevice(own)
                ? own
                : channelId
                  ? await this.adapter.getForeignObjectAsync(channelId)
                  : null;
            if (!isDevice(channel)) {
                this.log.warn(
                    `Screensaver indicator ${stateId}: no channel or device above the state for the popup - a long press acts like a tap`,
                );
                return null;
            }
            const page: ScriptConfig.PageEntities = { type: 'cardEntities', uniqueName: '', heading: '', items: [] };
            const { itemConfig } = await this.getPageItemConfig({ id: channelId }, page);
            const type = itemConfig?.type;
            if (itemConfig && typeof type === 'string' && ConfigManager.screensaverPopupItemTypes.has(type)) {
                return itemConfig;
            }
            this.log.warn(
                `Screensaver indicator ${stateId}: the channel ${channelId} (role ${String(channel.common?.role)}) has no popup - a long press acts like a tap`,
            );
        } catch (err) {
            this.log.warn(`Screensaver indicator ${stateId}: no popup - ${String(err)} - a long press acts like a tap`);
        }
        return null;
    }

    /**
     * Font of the icon field of a screensaver element as data item of `icon.textSize` (tools.getIconEntryValue
     * appends `¬<id>` to the icon). Place indicator only; the screensaver page strips the suffix
     * again on every HMI page except screensaver5, which alone reads it.
     *
     * @param entity script or template element
     * @param mode place of the element
     * @returns the data item, undefined without a valid font id
     */
    private getScreensaverIconTextSize(
        entity: ScriptConfig.ScreenSaverElement,
        mode: NSPanel.ScreenSaverPlaces,
    ): NSPanel.DataItemsOptions | undefined {
        if (mode !== 'indicator' || entity.type === 'native') {
            return undefined;
        }
        const size = entity.ScreensaverEntityIconTextSize;
        if (size === undefined) {
            return undefined;
        }
        if (!isHmiTextSize(size)) {
            this.log.warn(`ScreensaverEntityIconTextSize ${String(size)} is no font id 0-5 - ignored`);
            return undefined;
        }
        return { type: 'const', constVal: size };
    }

    async getEntityData(
        entity: ScriptConfig.ScreenSaverElement,
        mode: NSPanel.ScreenSaverPlaces,
        defaultColors: {
            defaultOffColor: ScriptConfig.RGB;
            defaultOnColor: ScriptConfig.RGB;
        },
    ): Promise<NSPanel.PageItemDataItemsOptions> {
        const result: NSPanel.PageItemDataItemsOptions = {
            modeScr: mode,
            type: 'text',
            data: { entity1: {} },
        };
        if (entity.type === 'native') {
            const temp = structuredClone(entity.native) as NSPanel.PageItemDataItemsOptions;
            return temp;
        } else if (entity.type === 'template') {
            const temp = structuredClone(entity) as unknown as NSPanel.PageItemDataItemsOptions;

            if ('enabled' in temp) {
                if (Array.isArray(temp.enabled)) {
                    for (const en of temp.enabled) {
                        if (typeof en === 'string' && (await this.existsState(en))) {
                            result.data.enabled = result.data.enabled || [];
                            if (Array.isArray(result.data.enabled)) {
                                result.data.enabled.push({
                                    type: 'triggered',
                                    dp: en,
                                    read:
                                        'visibleCondition' in temp &&
                                        typeof temp.visibleCondition === 'string' &&
                                        temp.visibleCondition
                                            ? `return ${temp.visibleCondition};`
                                            : undefined,
                                });
                            }
                        }
                    }
                    if (result.data.enabled) {
                        temp.data = temp.data || {};
                        temp.data.enabled = result.data.enabled;
                    }
                } else if (temp.enabled !== undefined) {
                    if (temp.enabled === false) {
                        throw new Error(
                            `Template ${entity.template} for modeScr: ${entity.modeScr} is hardcoded disabled! This makes no sense!`,
                        );
                    }
                    if (typeof temp.enabled === 'string') {
                        if (await this.existsState(temp.enabled)) {
                            temp.data = temp.data || {};
                            temp.data.enabled = await this.getFieldAsDataItemConfig(temp.enabled, true);
                        } else {
                            throw new Error(`Enabled state ${temp.enabled} does not exist!`);
                        }
                    }

                    if ('visibleCondition' in temp) {
                        if (typeof temp.visibleCondition === 'string' && temp.data?.enabled && temp.visibleCondition) {
                            temp.data.enabled = {
                                ...temp.data.enabled,
                                read: `
                                    val = ${!Array.isArray(temp.data.enabled) && typeof temp.data.enabled?.read === 'string' ? `(val) => {${temp.data.enabled.read}}(val);` : null} ?? val
                                    return ${temp.visibleCondition};`,
                            };
                        }
                        delete temp.visibleCondition;
                    }
                }
            }
            'visibleCondition' in temp && delete temp.visibleCondition;
            'enabled' in temp && delete temp.enabled;
            // the action fields belong to the element, not to the runtime item
            for (const key of [
                'ScreensaverEntityNaviToPage',
                'ScreensaverEntityButton',
                'ScreensaverEntitySwitch',
                'ScreensaverEntityCycle',
                'ScreensaverEntityCycleValues',
                'ScreensaverEntityLongPressNaviToPage',
                'ScreensaverEntityLongPressButton',
                'ScreensaverEntityLongPressSwitch',
                'ScreensaverEntityLongPressPopup',
                'ScreensaverEntityLongPressTrigger',
                'ScreensaverEntityShowText',
            ]) {
                delete (temp as Record<string, unknown>)[key];
            }
            delete (temp as Record<string, unknown>).ScreensaverEntityIconTextSize;
            const iconTextSize = this.getScreensaverIconTextSize(entity, mode);
            if (iconTextSize) {
                // Page.getItemFromTemplate merges it into the icon of the template
                temp.data = temp.data || {};
                temp.data.icon = { ...temp.data.icon, textSize: iconTextSize };
            }
            const action = mode === 'indicator' ? await this.getScreensaverIndicatorAction(entity) : null;
            const longPress = mode === 'indicator' ? await this.getScreensaverIndicatorLongPress(entity) : null;
            if (action || longPress) {
                // button has all propertys of text, Page.getItemFromTemplate allows it for a text template
                (temp as { type: string }).type = 'button';
                temp.data = temp.data || {};
                Object.assign(temp.data, action, longPress);
            } else {
                delete temp.type;
            }
            return temp;
        }

        if (!result.data.entity1) {
            throw new Error('Invalid data');
        }
        result.data.entity2 = structuredClone(result.data.entity1);

        let obj: ioBroker.Object | null | undefined;
        // id of the shown state - a blind channel stands for its .ACTUAL / .SET
        let entityId = entity.ScreensaverEntity;
        let blind = false;
        if (entityId && !entityId.endsWith('.')) {
            const found = await this.getScreensaverEntityObject(entityId);
            obj = found.obj;
            entityId = found.id;
            blind = found.blind;
            result.data.entity1.value = await this.getFieldAsDataItemConfig(entityId, true);
            result.data.entity2.value = await this.getFieldAsDataItemConfig(entityId);
        }
        if (mode === 'indicator') {
            // button has all propertys of text
            (result as { type: string }).type = 'button';
            const action = await this.getScreensaverIndicatorAction(entity);
            if (action) {
                Object.assign(result.data, action);
            }
            const longPress = await this.getScreensaverIndicatorLongPress(entity);
            if (longPress) {
                Object.assign(result.data, longPress);
            }
        }
        const dataType = obj && obj.common && obj.common.type ? obj.common.type : undefined;
        if (entity.ScreensaverEntityUnitText || entity.ScreensaverEntityUnitText === '') {
            result.data.entity1.unit = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityUnitText);
            result.data.entity2.unit = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityUnitText);
        } else if (obj && obj.common && obj.common.unit) {
            result.data.entity1.unit = { type: 'const', constVal: obj.common.unit };
            result.data.entity2.unit = { type: 'const', constVal: obj.common.unit };
        }

        if (entity.ScreensaverEntityFactor) {
            result.data.entity1.factor = { type: 'const', constVal: entity.ScreensaverEntityFactor };
            result.data.entity2.factor = { type: 'const', constVal: entity.ScreensaverEntityFactor };
        }

        if (entity.ScreensaverEntityDecimalPlaces != null) {
            result.data.entity1.decimal = { type: 'const', constVal: entity.ScreensaverEntityDecimalPlaces };
            result.data.entity2.decimal = { type: 'const', constVal: entity.ScreensaverEntityDecimalPlaces };
        }
        if (blind) {
            // position of a blind like a page item: 0 = closed, 100 = open after shutterClosedIsZero,
            // shown in % - the icon follows the position, a tap never moves the blind (PageItem.onCommand)
            result.role = 'blind';
            const closedIsZero = !!this.adapter.config.shutterClosedIsZero;
            for (const e of [result.data.entity1, result.data.entity2]) {
                e.minScale = { type: 'const', constVal: closedIsZero ? 0 : 100 };
                e.maxScale = { type: 'const', constVal: closedIsZero ? 100 : 0 };
                if (entity.ScreensaverEntityUnitText == null) {
                    e.unit = { type: 'const', constVal: '%' };
                }
                if (entity.ScreensaverEntityDecimalPlaces == null) {
                    e.decimal = { type: 'const', constVal: 0 };
                }
            }
        }
        if (entity.ScreensaverEntityDateFormat) {
            result.data.entity1.dateFormat = {
                type: 'const',
                constVal: { local: 'de', format: entity.ScreensaverEntityDateFormat },
            };
            result.data.entity2.dateFormat = {
                type: 'const',
                constVal: { local: 'de', format: entity.ScreensaverEntityDateFormat },
            };
        }
        // indicator with the text below the icon (screensaver5): an existing state in ScreensaverEntityText is the
        // source of the shown value (entity2); icon, colour and actions stay with ScreensaverEntity. Only a number
        // state takes the value fields of the element (factor, decimal places, unit - without a unit field the unit
        // of that state), any other state is shown in the standard format (its value, the unit of its object), like
        // the admin dialog that shows the value fields only then. A text that is no state is shown as it is
        // (data.text, PageItem).
        const indicatorText = mode === 'indicator' && entity.ScreensaverEntityShowText === true;
        let textObj: ioBroker.Object | null | undefined;
        if (indicatorText && entity.ScreensaverEntityText) {
            const source = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityText, true);
            if (source.type === 'triggered') {
                textObj = await this.adapter.getForeignObjectAsync(entity.ScreensaverEntityText);
                const shown = result.data.entity2;
                shown.value = source;
                // the position scale and its defaults belong to a blind as ScreensaverEntity
                delete shown.minScale;
                delete shown.maxScale;
                delete shown.dateFormat;
                const number = textObj?.common?.type === 'number' && !/date|time/i.test(textObj.common.role ?? '');
                if (!number || (blind && entity.ScreensaverEntityDecimalPlaces == null)) {
                    delete shown.decimal;
                }
                if (!number) {
                    delete shown.factor;
                }
                if (textObj?.common?.type === 'boolean') {
                    // a boolean is never turned into a text (no true / false): the line stays empty
                    delete shown.value;
                }
                if (!number || entity.ScreensaverEntityUnitText == null) {
                    if (textObj?.common?.unit) {
                        shown.unit = { type: 'const', constVal: textObj.common.unit };
                    } else {
                        delete shown.unit;
                    }
                }
            }
        }

        let color: NSPanel.DataItemsOptions | undefined = undefined;
        if (entity.ScreensaverEntityOnColor) {
            color = await this.getIconColor(entity.ScreensaverEntityOnColor || Color.on);
        } else if (entity.ScreensaverEntityIconColor && !isIconScaleElement(entity.ScreensaverEntityIconColor)) {
            color = await this.getIconColor(entity.ScreensaverEntityIconColor || this.colorDefault);
        } else if (blind) {
            // the colors of a blind page item
            color = await this.getIconColor(Color[pageItemDefaults.blind.colorOn]);
        } else {
            color = await this.getIconColor(defaultColors.defaultOnColor || this.colorDefault);
        }

        let colorOff: NSPanel.DataItemsOptions | undefined = undefined;
        if (entity.ScreensaverEntityOffColor) {
            colorOff = await this.getIconColor(entity.ScreensaverEntityOffColor);
        } else if (entity.ScreensaverEntityOffColor !== null) {
            colorOff = await this.getIconColor(
                blind ? Color[pageItemDefaults.blind.colorOff] : defaultColors.defaultOffColor,
            );
        }

        // a blind without an icon of its own: the icon follows the position (tools getIconEntryValue)
        const iconOn =
            entity.ScreensaverEntityIconOn ||
            (blind &&
            !(Array.isArray(entity.ScreensaverEntityIconSelect) && entity.ScreensaverEntityIconSelect.length > 0)
                ? entity.ScreensaverEntityIconOff
                    ? pageItemDefaults.blind.iconOn
                    : SHUTTER_POSITION_ICON
                : null);
        if (iconOn) {
            result.data.icon = {
                true: { value: await this.getFieldAsDataItemConfig(iconOn, true) },
            };
        }
        if ('ScreensaverEntityEnabled' in entity && entity.ScreensaverEntityEnabled != null) {
            if (!Array.isArray(entity.ScreensaverEntityEnabled)) {
                if (await this.existsState(entity.ScreensaverEntityEnabled)) {
                    result.data.enabled = await this.getFieldAsDataItemConfig(
                        entity.ScreensaverEntityEnabled ? entity.ScreensaverEntityEnabled : true,
                        true,
                    );
                    if (
                        'ScreensaverEntityVisibleCondition' in entity &&
                        entity.ScreensaverEntityVisibleCondition &&
                        typeof entity.ScreensaverEntityVisibleCondition === 'string' &&
                        result.data.enabled
                    ) {
                        result.data.enabled = {
                            ...result.data.enabled,
                            read: `
                return ${entity.ScreensaverEntityVisibleCondition};
                `,
                        };
                    }
                } else {
                    throw new Error(
                        `ScreensaverEntityEnabled state ${entity.ScreensaverEntityEnabled} does not exist!`,
                    );
                }
            } else {
                throw new Error('ScreensaverEntityEnabled must be a string!');
            }
        } else if (
            'ScreensaverEntityVisibleCondition' in entity &&
            entity.ScreensaverEntityVisibleCondition &&
            result.data.entity1.value
        ) {
            result.data.enabled = {
                ...result.data.entity1.value,
                read: `
                return ${entity.ScreensaverEntityVisibleCondition};
                `,
            };
        }
        if (
            dataType === 'number' &&
            entity.ScreensaverEntityIconSelect &&
            Array.isArray(entity.ScreensaverEntityIconSelect)
        ) {
            const obj = await this.getFieldAsDataItemConfig(entityId ?? '');
            if (obj && obj.type === 'state') {
                entity.ScreensaverEntityIconSelect.sort((a, b) => a.value - b.value);
                // read function for icon selection
                obj.read = `
                    const items = [${entity.ScreensaverEntityIconSelect.map(item => `{val: ${item.value}, icon: "${item.icon}"}`).join(', ')}];
                    for (let i = 0; i < items.length; i++) {
                        if (val <= items[i].val) {return items[i].icon;}
                    }
                    return items[items.length - 1].icon;`;

                result.data.icon = {
                    ...result.data.icon,
                    true: {
                        value: obj,
                    },
                };
            }
        }
        if (color) {
            result.data.icon = result.data.icon || {};
            result.data.icon.true = result.data.icon.true || {};
            result.data.icon.true.color = color;
        }

        if (entity.ScreensaverEntityIconOff) {
            result.data.icon = {
                ...result.data.icon,
                ...{
                    false: { value: await this.getFieldAsDataItemConfig(entity.ScreensaverEntityIconOff, true) },
                },
            };
        }
        if (color) {
            result.data.icon = result.data.icon || {};
            result.data.icon.false = result.data.icon.false || {};
            result.data.icon.false.color = colorOff;
        }
        if (entity.ScreensaverEntityIconColor && isIconScaleElement(entity.ScreensaverEntityIconColor)) {
            result.data.icon = {
                ...result.data.icon,
                scale: {
                    type: 'const',
                    constVal: entity.ScreensaverEntityIconColor,
                },
            };
        }

        const iconTextSize = this.getScreensaverIconTextSize(entity, mode);
        if (iconTextSize) {
            result.data.icon = { ...result.data.icon, textSize: iconTextSize };
        }

        // headline of the item (the bottom places show it); an indicator with text and a state as text has it as value
        if (entity.ScreensaverEntityText && !textObj) {
            result.data.text = { true: await this.getFieldAsDataItemConfig(entity.ScreensaverEntityText) };
        }
        if (dataType === 'boolean' && !textObj && indicatorText) {
            // indicator with text, boolean state: only an on / off text that is set, never true / false - without a
            // text for the current value the line stays empty (the layout stays, Screensaver indicatorText)
            delete result.data.entity2.value;
            if (entity.ScreensaverEntityOnText || entity.ScreensaverEntityOffText) {
                result.data.text1 = {
                    true: entity.ScreensaverEntityOnText
                        ? await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOnText)
                        : { type: 'const', constVal: '' },
                    false: entity.ScreensaverEntityOffText
                        ? await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOffText)
                        : { type: 'const', constVal: '' },
                };
            }
        } else if (
            dataType === 'boolean' &&
            !textObj &&
            (entity.ScreensaverEntityOnText || entity.ScreensaverEntityOffText)
        ) {
            // on / off text of a boolean state - a text or a state holding it - shown instead of "true" /
            // "false": the display value (entity2) steps back, text1 takes over (page item: value ?? text1).
            // Not when a state as text of an indicator is the shown value
            delete result.data.entity2.value;
            result.data.text1 = {
                true: entity.ScreensaverEntityOnText
                    ? await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOnText)
                    : { type: 'const', constVal: 'true' },
                false: entity.ScreensaverEntityOffText
                    ? await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOffText)
                    : { type: 'const', constVal: 'false' },
            };
        } else if ((entity.ScreensaverEntityOnText || entity.ScreensaverEntityOffText) && !indicatorText) {
            // on / off text of other states: headline while the value is truthy / falsy (both kept) - not for an
            // indicator with text, its data.text is the own text below the icon
            const text: { true?: NSPanel.DataItemsOptions; false?: NSPanel.DataItemsOptions } = {
                ...(result.data.text as { true?: NSPanel.DataItemsOptions; false?: NSPanel.DataItemsOptions }),
            };
            if (entity.ScreensaverEntityOnText) {
                text.true = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOnText);
            }
            if (entity.ScreensaverEntityOffText) {
                text.false = await this.getFieldAsDataItemConfig(entity.ScreensaverEntityOffText);
            }
            result.data.text = text;
        }

        result.fillIfBelowMin =
            !('ScreensaverEntityFillIfBelowMin' in entity && entity.ScreensaverEntityFillIfBelowMin != null) ||
            entity.ScreensaverEntityFillIfBelowMin;

        if (isScreensaverPageItemDataItemsOptions(result)) {
            return result;
        }
        throw new Error('Invalid data');
    }

    /**
     * Object of the state a screensaver element shows and whether it is the position of a blind
     * ({@link isScreensaverBlindPosition}). A blind channel / device (role `blind`) stands for its
     * `.ACTUAL`, else its `.SET`.
     *
     * @param id ScreensaverEntity of the element
     * @returns id and object of the shown state, blind = position of a blind
     */
    async getScreensaverEntityObject(
        id: string,
    ): Promise<{ id: string; obj: ioBroker.Object | null | undefined; blind: boolean }> {
        const obj = await this.adapter.getForeignObjectAsync(id);
        if (!obj) {
            return { id, obj, blind: false };
        }
        if ((obj.type === 'channel' || obj.type === 'device') && obj.common?.role === 'blind') {
            for (const key of ['ACTUAL', 'SET']) {
                const child = await this.adapter.getForeignObjectAsync(`${id}.${key}`);
                if (child?.type === 'state' && child.common?.type === 'number') {
                    return { id: `${id}.${key}`, obj: child, blind: true };
                }
            }
            return { id, obj, blind: false };
        }
        if (obj.type !== 'state') {
            return { id, obj, blind: false };
        }
        const channelId = screensaverChannelIdOf(id);
        const channel = channelId ? await this.adapter.getForeignObjectAsync(channelId) : null;
        const channelRole =
            (channel?.type === 'channel' || channel?.type === 'device') && typeof channel.common?.role === 'string'
                ? channel.common.role
                : '';
        const role = typeof obj.common?.role === 'string' ? obj.common.role : '';
        return { id, obj, blind: isScreensaverBlindPosition(role, channelRole, obj.common?.type) };
    }

    async getFieldAsDataItemConfig(
        possibleId: string | number | ScriptConfig.RGB | boolean,
        isTrigger: boolean = false,
    ): Promise<NSPanel.DataItemsOptions> {
        if (typeof possibleId === 'string') {
            const state =
                Color.isScriptRGB(possibleId) || possibleId === '' || possibleId.endsWith('.')
                    ? false
                    : await this.existsState(possibleId);

            if (!Color.isScriptRGB(possibleId) && state) {
                if (isTrigger) {
                    return { type: 'triggered', dp: possibleId };
                }
                return { type: 'state', dp: possibleId };
            }
        }
        return { type: 'const', constVal: possibleId };
    }

    /**
     * The name part of an item text: `name` (text or state id - a state is read and triggers), without a name
     * `fallback` (channel name, role, ...). While prefix or suffix of the name is set the name part stays empty
     * instead of the fallback - the text is then built from prefix and suffix only.
     *
     * @param item the script item
     * @param fallback name used without `name`, prefix and suffix
     */
    async getItemNameDataItem(item: ItemNameFields, fallback: string): Promise<NSPanel.DataItemsOptions> {
        if (item.name) {
            return await this.getFieldAsDataItemConfig(item.name, true);
        }
        if (item.prefixName || item.suffixName) {
            return { type: 'const', constVal: '' };
        }
        return { type: 'const', constVal: fallback };
    }

    /**
     * Prefix and suffix of the item name (text or state id each), always appended to the name.
     *
     * @param item the script item
     */
    async getItemNameAffixes(item: ItemNameFields): Promise<{
        prefix: NSPanel.DataItemsOptions | undefined;
        suffix: NSPanel.DataItemsOptions | undefined;
    }> {
        return {
            prefix: item.prefixName ? await this.getFieldAsDataItemConfig(item.prefixName) : undefined,
            suffix: item.suffixName ? await this.getFieldAsDataItemConfig(item.suffixName) : undefined,
        };
    }

    /**
     * The `text` of an item from its name: without prefix and suffix only the name part, else the name part with
     * prefix and suffix of the name.
     *
     * @param item the script item
     * @param fallback name used without `name`, prefix and suffix
     */
    async getItemNameTextEntry(
        item: ItemNameFields,
        fallback: string,
    ): Promise<
        | { true: NSPanel.DataItemsOptions }
        | {
              true: {
                  value: NSPanel.DataItemsOptions;
                  prefix: NSPanel.DataItemsOptions | undefined;
                  suffix: NSPanel.DataItemsOptions | undefined;
              };
          }
    > {
        const value = await this.getItemNameDataItem(item, fallback);
        if (!item.prefixName && !item.suffixName) {
            return { true: value };
        }
        return { true: { value, ...(await this.getItemNameAffixes(item)) } };
    }

    /**
     * Prefix and suffix of the item name as `headlinePrefix` / `headlineSuffix` of the page item.
     *
     * @param item the script item
     */
    async getItemNameHeadlineAffixes(item: ItemNameFields): Promise<{
        headlinePrefix: NSPanel.DataItemsOptions | undefined;
        headlineSuffix: NSPanel.DataItemsOptions | undefined;
    }> {
        const { prefix, suffix } = await this.getItemNameAffixes(item);
        return { headlinePrefix: prefix, headlineSuffix: suffix };
    }

    async getIconColor(
        item: ScriptConfig.RGB | RGB | ScriptConfig.IconScaleElement | string | undefined,
        def: ScriptConfig.RGB | RGB | string | undefined = undefined,
    ): Promise<NSPanel.DataItemsOptions | undefined> {
        if (isIconScaleElement(item)) {
            //later
        } else if (typeof item === 'string' && (await this.existsState(item))) {
            return await this.getFieldAsDataItemConfig(item);
        } else if (Color.isRGB(item)) {
            return { type: 'const', constVal: item };
        } else if (Color.isScriptRGB(item)) {
            return { type: 'const', constVal: Color.convertScriptRGBtoRGB(item) };
        } else if (Color.isRGB(def)) {
            return { type: 'const', constVal: def };
        } else if (Color.isScriptRGB(def)) {
            return { type: 'const', constVal: Color.convertScriptRGBtoRGB(def) };
        } else if (typeof item === 'string' && item?.startsWith('default.color.from.start.')) {
            return { type: 'const', constVal: item };
        } else if (typeof def === 'string' && def?.startsWith('default.color.from.start.')) {
            return { type: 'const', constVal: def };
        }
        return undefined;
    }
    validStateId(id: string): boolean {
        return !!id && !id.endsWith('.');
    }
    async existsState(id: string): Promise<boolean> {
        if (this.validStateId(id) === false) {
            return false;
        }
        const o = await this.statesController?.getObjectAsync(id);
        if (!o || o.type !== 'state') {
            return false;
        }
        return true;
    }

    async existsAndWriteableState(id: string): Promise<boolean | null> {
        if (this.validStateId(id) === false) {
            return null;
        }
        const o = await this.statesController?.getObjectAsync(id);
        if (!o || o.type !== 'state') {
            return null;
        }
        return o.common?.write === true;
    }

    async delete(): Promise<void> {
        await this.statesController?.delete();
        this.statesController = undefined;
    }

    static async getConfig(
        adapter: NspanelLovelaceUi,
        scriptConfig: Partial<panelConfigPartial>[],
    ): Promise<panelConfigPartial[]> {
        const result: panelConfigPartial[] = [];
        if (scriptConfig.length === 0) {
            const panels = (adapter.config.panels || []).filter(p => !!p?.topic);
            if (panels.length === 0) {
                if (!adapter.config.testCase) {
                    // nothing set up yet - not an error, the caller logs the message as info
                    throw new NoPanelsConfiguredError();
                }
                adapter.log.warn(`${NO_PANELS_CONFIGURED_MESSAGE} Continuing due to testCase=true.`);
            } else {
                const panelsText = panels.map(p => `${p.name || p.topic} (${p.topic})`).join(', ');
                if (!adapter.config.testCase) {
                    // the caller logs the error - no own log here, otherwise it appears twice
                    throw new Error(`No usable config found for the configured panels: ${panelsText}. Adapter paused!`);
                }
                adapter.log.warn(
                    `No usable config found for the configured panels: ${panelsText}. Continuing due to testCase=true.`,
                );
            }
        }
        if (scriptConfig) {
            // merge all pages into every pages array
            for (let b = 0; b < scriptConfig.length; b++) {
                for (let c = b <= 0 ? 1 : b - 1; c < scriptConfig.length; c++) {
                    if (c === b || !scriptConfig[c] || !scriptConfig[b].pages || !scriptConfig[c].pages) {
                        continue;
                    }
                    let pages = structuredClone(scriptConfig[c].pages);
                    if (pages) {
                        pages = pages.filter(a => {
                            if (
                                a.config?.card === 'screensaver' ||
                                a.config?.card === 'screensaver2' ||
                                a.config?.card === 'screensaver3' ||
                                a.config?.card === 'screensaver5'
                            ) {
                                return false;
                            }
                            if (scriptConfig[b].pages!.find(b => b.uniqueID === a.uniqueID)) {
                                return false;
                            }
                            return true;
                        });

                        scriptConfig[b].pages = scriptConfig[b].pages!.concat(pages);
                    }
                }
            }
            for (let b = 0; b < scriptConfig.length; b++) {
                const s = scriptConfig[b];
                if (!s || !s.pages) {
                    continue;
                }
                const panel = {} as Partial<panelConfigPartial>;

                if (!panel.pages) {
                    panel.pages = [];
                }
                if (!panel.navigation) {
                    panel.navigation = [];
                }
                panel.pages = panel.pages.filter(a => {
                    if (s.pages!.find(b => b.uniqueID === a.uniqueID)) {
                        return false;
                    }
                    return true;
                });
                panel.navigation = panel.navigation.filter(a => {
                    if (s.navigation && s.navigation.find(b => a == null || b == null || b.name === a.name)) {
                        return false;
                    }
                    return true;
                });
                s.navigation = (panel.navigation || []).concat(s.navigation || []);
                s.pages = (panel.pages || []).concat(s.pages || []);
                result[b] = {
                    ...{},
                    ...result[b],
                    ...panel,
                    ...s,
                };
            }
            //adapter.mainConfiguration[0].timeout = adapter.config.timeout;
        }
        return result;
    }
}

function isIconScaleElement(obj: any): obj is ScriptConfig.IconScaleElement {
    return obj && obj.val_min !== undefined && obj.val_max !== undefined;
}
function isScreensaverPageItemDataItemsOptions(obj: any): obj is NSPanel.PageItemDataItemsOptions {
    return obj && obj.modeScr && obj.data;
}
