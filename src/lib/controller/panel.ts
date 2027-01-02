import type {
    NavigationLinks,
    NavigationMapEntry,
    NavigationOverrideState,
    NavigationPositionsMap,
    PageMenuConfigInfo,
    PanelListEntry,
} from '../types/adminShareConfig';
import { SCREENSAVER_INFO_FONT_DEFAULT } from '../const/screensaver-info-font';
import { PanelSend } from './panel-message';
import { DoublePressDetector } from './double-press';
import type { PanelDoubleButtons } from '../configuration/panel-buttons';
import { LatestValueQueue } from '../tools/latest-value-queue';
import { parseHttpApiAnswer, parseHttpApiStatus } from '../tools/http-api';
import { getWifiPowerSaveBacklog, parseTasmotaWifiSleep } from '../tools/tasmota-wifi';
import { writePanelOnline } from '../tools/panel-online';

import { Screensaver, type ScreensaverExitTap } from '../pages/screensaver';
import type * as Types from '../types/types';
import type * as pages from '../types/pages';
import * as globals from '../types/function-and-const';
import type { Controller } from './controller';
import { BaseClass, type AdapterClassDefinition } from './library';
import type { callbackMessageType } from '../classes/mqtt';
import type { PanelChannel } from '../classes/panel-channel';
import * as definition from '../const/definition';
import { resolvePanelIcons } from '../const/panel-icon-text';
import * as adminShareConfig from '../types/adminShareConfig';
import type { Page, PageConfigAll } from '../classes/Page';
import type { PageInterface } from '../classes/PageInterface';
import { PageMedia } from '../pages/pageMedia';
import type { IClientPublishOptions } from 'mqtt';
import type { StatesControler } from './states-controller';
import { PageGrid } from '../pages/pageGrid';
import { PageDevice } from '../pages/pageDevice';
import { CARD_DEVICE_MODELS, withoutDevicePages } from '../pages/device-page';
import { Navigation, SCREENSAVER_NAV_INDEX, type NavigationConfig } from '../classes/navigation';
import { PageThermo } from '../pages/pageThermo';
import { PagePower } from '../pages/pagePower';
import type { PageItem } from '../pages/pageItem';
import { PageEntities } from '../pages/pageEntities';
import type { BaseTriggeredPage } from '../classes/baseClassPage';
import { PagePopup } from '../pages/pagePopup';
import { PagePopupItem } from '../pages/pagePopupItem';
import { systemNavigation, systemOptionPageName, systemPages, withoutHttpApiItem } from '../templates/system-templates';
import { PageAlarm } from '../pages/pageAlarm';
import { PageQR } from '../pages/pageQR';
import { Dataitem } from './data-item';
import { Color, type RGB } from '../const/Color';
import { PageSchedule } from '../pages/pageSchedule';
import { cardTemplates } from '../templates/card';
import { deepAssign, getRegExp, getRGBFromValue, isVersionGreaterOrEqual } from '../const/tools';
import { PageChartBar } from '../pages/pageChartBar';
import { PageChartLine } from '../pages/pageChartLine';
import { PageChartPie } from '../pages/pageChartPie';
import { PageThermo2 } from '../pages/pageThermo2';
import { AdminConfiguration } from '../configuration/admin';
import { ensureMainPage } from '../configuration/main-page';
import { PageOriginTracker } from '../configuration/page-origin';
import { collectNavigationTargets } from '../configuration/page-targets';
import { collectPageStates, emptyStateNode, mergeStateInfo, type PageStateNode } from '../configuration/page-states';
import { mainPageName } from '../const/default-pages';
import { isNoScriptPanel } from '../configuration/no-script';
import type { PanelPageDumpRuntime } from '../configuration/page-dump';
import type { PageDumpKind } from '../types/pageDump';
import {
    stateUsagePlain,
    type UsageButtonSource,
    type UsagePageOrigin,
    type UsagePageSource,
    type UsagePanelSource,
} from '../tools/state-usages';
import { findScreensaverEntry } from '../configuration/admin-screensaver';
import { buildRule3, hasBerryWatchdog, isEmulatorDriverVersion, parseDriverVersion } from '../const/berry-driver';
import { POPUP_NOTIFY3 } from '../pages/popupNotify3';
import { POPUP_NOTIFY4 } from '../pages/popupNotify4';
import { SCREENSAVER_INFO_ICON_ID } from '../pages/screensaver-info-icon';
import { parseScreensaverNotifyDetails } from '../pages/screensaver-notify-queue';
import type { NSPanel } from '../types/NSPanel';
import {
    clampKnobAcceleration,
    isKnobModel,
    KNOB_ACCELERATION_DEFAULT,
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_CFG_ALARM_INPUT,
    KNOB_WEB_IMAGE_BASE,
    knobPanelConfig,
    parseKnobAlarmInput,
    parseKnobPageGo,
    parseKnobRotate,
    type KnobAlarmInput,
    type KnobSaverKind,
} from '../types/knob';
import { getKnobFirmware, type KnobFirmware } from '../tools/knob-firmware';
import { knobCfgPayload } from '../pages/knob-message';
import { knobTexts } from '../const/knob-texts';
import {
    buildDisplayDiagnosisMessage,
    DISPLAY_DIAGNOSIS_ANSWER_TIMEOUT_MS,
    DISPLAY_DIAGNOSIS_DELAY_MS,
    DISPLAY_DIAGNOSIS_RETRY_MS,
    evaluateDisplayDiagnosis,
    parseGpio4Answer,
    parseModuleAnswer,
    type DisplayDiagnosisAnswers,
    isSafebootVersion,
    buildSafebootMessage,
    parseInfo1Version,
} from './display-diagnosis';

/** Key of the double press detection: the button, `:shared` for presses through the state `cmd.buttons.<side>`. */
type HardwarePressKey = 'left' | 'right' | 'left:shared' | 'right:shared';

export interface panelConfigPartial extends Partial<panelConfigTop> {
    format?: Partial<Intl.DateTimeFormatOptions>;
    controller: Controller;
    topic: string;
    name: string;
    scriptName: string;
    buttons: {
        left: Types.ConfigButtonFunction;
        right: Types.ConfigButtonFunction;
    } | null;
    /** Double press of the hardware buttons, admin only - missing = none on both sides. Set by `main.ts`. */
    buttonsDouble?: PanelDoubleButtons;
    friendlyName?: string;
    pages: PageConfigAll[];
    navigation: NavigationConfig['navigationConfig'];
    updated: boolean;
    scriptVersion?: string;
    model?: Types.NSpanelModel;
    /**
     * Pages that come from the global script configuration instead of the script of this panel.
     * Filled by the config manager, used to record the origin of those pages.
     */
    globalPageIds?: string[];
    /**
     * Pages the config manager generated from a page item (e.g. `media-<id>` behind a media item).
     * Their navigation is read-only in the admin, whatever the page item comes from.
     */
    generatedPageIds?: string[];
    /**
     * Links each script page carries according to the script configuration, before the navigation
     * overrides of the admin were applied. Set by `main.ts`, reported with the navigation map.
     */
    scriptNavigationLinks?: Record<string, NavigationLinks>;
    /** Navigation overrides of the admin that are in effect, by page. Set by `main.ts`. */
    navigationOverrideStates?: Record<string, NavigationOverrideState>;
    /** 'tasmota' (default) for a real NSPanel, 'web' for a panel shown in a browser */
    kind?: 'tasmota' | 'web';
    /** Message channel to the panel - the MQTT client when missing */
    channel?: PanelChannel;
    /** Web panel only: topic of the real panel this one is a clone of */
    sourceTopic?: string;
    /**
     * Built from the empty script template ("panel uses no script" or no script configuration at all) -
     * its pages and screensaver are placeholders of the adapter, not delivered by a script.
     */
    withoutScript?: boolean;
}

const DefaultOptions = {
    format: {
        weekday: 'short',
        month: 'short',
        year: 'numeric',
        day: 'numeric',
    },
    CustomFormat: '',
    locale: 'de-DE',
    pages: [],
};

type panelConfigTop = {
    CustomFormat: string;
    locale: Intl.LocalesArgument;
    timeout: number;
    dimLow: number;
    dimHigh: number;
};

/**
 * Constant string of a configuration field, `undefined` when it is read from a state.
 *
 * Not every card carries every field, so the field is looked up instead of accessed directly.
 *
 * @param data Configuration object, may be missing.
 * @param field Field to read.
 * @returns The constant value, if there is one.
 */
function readConstString(data: Record<string, any> | undefined | null, field: string): string | undefined {
    const value = data && field in data ? data[field] : undefined;
    return value && value.type === 'const' && typeof value.constVal === 'string' ? value.constVal : undefined;
}

/**
 * Temperature offset from a Tasmota result message.
 *
 * Tasmota answers `TempOffset` with `{"TempOffset":5.0}`, the lower case key is accepted as well.
 * The value may be a number or a numeric string and is clamped to the Tasmota range ±12.6.
 *
 * @param msg Parsed result message.
 * @returns The offset, `null` if the message carries no finite offset.
 */
export function readTempOffset(msg: unknown): number | null {
    if (typeof msg !== 'object' || msg === null) {
        return null;
    }
    const raw: unknown = 'TempOffset' in msg ? msg.TempOffset : 'tempOffset' in msg ? msg.tempOffset : undefined;
    const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
    if (!Number.isFinite(value)) {
        return null;
    }
    return Math.max(-12.6, Math.min(12.6, value));
}

/** events of the panel that come from the user, see {@link PagePopupItem.onUserInput} */
const USER_EVENT_METHODS: ReadonlySet<Types.EventMethod> = new Set<Types.EventMethod>([
    'buttonPress2',
    'buttonPress3',
    'button1',
    'button2',
]);

/** a changed setting of a knob goes out this long after the first change, with the last value: a slider is dragged */
export const KNOB_CFG_DELAY = 150;

export class Panel extends BaseClass {
    private loopTimeout: ioBroker.Timeout | undefined;
    /** NSKnob: acceleration of turning a value (`cmd.knobAcceleration`), 0 to 100 */
    private knobAcceleration: number = KNOB_ACCELERATION_DEFAULT;
    /** NSKnob: how a code is entered on the alarm page (`cmd.knobAlarmInput`) */
    private knobAlarmInput: KnobAlarmInput = KNOB_ALARM_INPUT_DEFAULT;
    /** NSKnob: a `knobCfg` with changed settings waits, see scheduleKnobCfg */
    private knobCfgTimeout: ioBroker.Timeout | undefined;
    private pages: (Page | undefined)[] = [];
    /** Origin per page id, collected in preInit and reported to the admin navigation view */
    private readonly pageOrigins = new PageOriginTracker();
    private _activePage: Page | undefined = undefined;
    /**
     * `cmd.goToNavigationPoint`: one navigation at a time, values written meanwhile only keep the newest one -
     * otherwise parallel page changes leave several pages visible.
     */
    private readonly goToNavigationPointQueue = new LatestValueQueue<string>(
        async (name: string): Promise<void> => this.navigation.setTargetPageByName(name),
        (name: string, e: unknown): void => {
            this.log.error(`goToNavigationPoint ${name} failed: ${e instanceof Error ? e.message : String(e)}`);
        },
    );
    private data: Record<string, any> = {};
    /** hardware panel: drops repeated startup events, see handleStartup */
    private blockStartup: ioBroker.Timeout | undefined = null;
    /** hardware panel: a startup runs right now, see handleStartup */
    private hardwareStartupRunning: boolean = false;
    /** web panel: the startup that is running, see handleVirtualStartup */
    private startupInProgress: Promise<void> | null = null;
    /** web panel: a startup that arrived while one was running and is done after it */
    private startupRepeat: Types.IncomingEvent | null = null;
    private _isOnline: boolean = false;
    private _status: adminShareConfig.PanelStatus = 'offline';
    private _statusUpdateQueue: Promise<void> = Promise.resolve();
    private buttonBackFlipTimeout: { left?: ioBroker.Timeout | undefined; right?: ioBroker.Timeout | undefined } = {};
    /**
     * Tells single from double presses of the hardware buttons, keyed by button and source: presses through the
     * shared state `cmd.buttons.<side>` (`:shared`) and presses on the display/in the browser are detected apart.
     */
    private readonly doublePress: DoublePressDetector<HardwarePressKey, ioBroker.Timeout | undefined>;

    public blockTouchEventsForMs: number = 200; // ms
    public blockScreensaverTouchEventsForMs: number = 500; // ms
    /** Timestamp of the last Nextion 0x24 (serial buffer overflow) reported by the display, 0 if none */
    private nextionBufferOverflowTs: number = 0;
    private lastAutoRestartTs: number = 0;
    /** Since when the loop offers `pageType~pageStartup` without an answer from the display, 0 if online */
    private displayOfflineSinceTs: number = 0;
    /** Diagnosis of a display that does not answer although Tasmota is online, see display-diagnosis.ts */
    private displayDiagnosis: {
        /** a problem was logged - not again until the next startup event */
        reported: boolean;
        lastQueryTs: number;
        timeout: ioBroker.Timeout | undefined;
        answers: DisplayDiagnosisAnswers | undefined;
    } = { reported: false, lastQueryTs: 0, timeout: undefined, answers: undefined };
    public lastSendTypeDate: number = 0;
    public isBuzzerAllowed: boolean = true;
    options: panelConfigPartial;
    flashing: boolean = false;
    /** `Sleep` value of Tasmota from the last `STATUS0`, undefined = unknown - sent unchanged with SetOption127 */
    private tasmotaSleep: number | undefined = undefined;
    public screenSaver: Screensaver | undefined;
    public lastCard: string = '';
    /** page that sent the last `pageType` (or was shown without one) */
    public lastTypePage: Page | undefined = undefined;
    public notifyIndex: number = -1;
    private _initDone: boolean = false;
    /** The last startup event that arrived before {@link markInitDone} - handled right after it */
    private pendingStartup: Types.IncomingEvent | null = null;
    public lightPopupV2: boolean = true; //  Enable Light Popup v2, created in 2025.
    public overrideLightPopup: boolean = true; //  Override light popup config type.
    public hideCards: boolean = false;
    /** HTTP API of Tasmota (SetOption128) as the device reported it last, undefined = unknown */
    private httpApi: boolean | undefined;
    readonly buttons: panelConfigPartial['buttons'];
    /** Double press of the hardware buttons (admin only), `null` on a side = none: a press acts at once. */
    readonly buttonsDouble: PanelDoubleButtons;
    navigation!: Navigation;
    readonly format: Partial<Intl.DateTimeFormatOptions>;
    readonly controller: Controller;
    readonly topic: string;
    /** Message channel to the panel: MQTT for a real NSPanel, in-process for a web panel */
    readonly channel: PanelChannel;
    readonly reivCallbacks: callbackMessageType[] = [];
    readonly panelSend: PanelSend;
    readonly statesControler: StatesControler;
    readonly CustomFormat: string;
    readonly sendToTasmota: (topic: string, payload: string, opt?: IClientPublishOptions) => void = () => {};

    timeout: number;
    dim: DimConfig = {
        standby: definition.genericStateObjects.panel.panels.cmd.dim.standby.common.def,
        active: definition.genericStateObjects.panel.panels.cmd.dim.active.common.def,
        dayMode: definition.genericStateObjects.panel.panels.cmd.dim.dayMode.common.def,
        nightStandby: definition.genericStateObjects.panel.panels.cmd.dim.nightStandby.common.def,
        nightActive: definition.genericStateObjects.panel.panels.cmd.dim.nightActive.common.def,
        nightHourStart: definition.genericStateObjects.panel.panels.cmd.dim.nightHourStart.common.def,
        nightHourEnd: definition.genericStateObjects.panel.panels.cmd.dim.nightHourEnd.common.def,
        schedule: definition.genericStateObjects.panel.panels.cmd.dim.schedule.common.def,
    };
    screenSaverDoubleClick: boolean = true;
    detach: { left: boolean; right: boolean } = { left: false, right: false };
    /** watchdog decision of the last Rule3 sent: true = Berry has it, false = in the rule, undefined = not sent */
    private rulesBerryWatchdog: boolean | undefined = undefined;
    /** relay states from stat/POWER1/2 - null until Tasmota reported them */
    relay: { power1: boolean | null; power2: boolean | null } = { power1: null, power2: null };
    public persistentPageItems: Record<string, PageItem> = {};

    /** mirror of `panels.<name>.info.standby`; undefined until the display reported standby once (an older TFT never does) */
    private _standby?: boolean;
    info: Types.PanelInfo = {
        internal: {
            scriptName: 'missing',
            pageCount: 0,
            servicePageCount: 0,
        },
        nspanel: {
            displayVersion: '',
            model: 'eu',
            bigIconLeft: false,
            bigIconRight: false,
            onlineVersion: '',
            firmwareUpdate: 100,
            berryDriverVersion: 0,
            berryDriverVersionOnline: 0,
            currentPage: '',
            scriptVersion: 'unknown',
        },
        tasmota: {
            firmwareversion: '',
            onlineVersion: '',
            safeboot: false,
            mqttClient: '',
            net: {
                Hostname: '',
                IPAddress: '',
                Gateway: '',
                Subnetmask: '',
                DNSServer1: '',
                DNSServer2: '',
                Mac: '',
                IP6Global: '',
                IP6Local: '',
                Ethernet: {
                    Hostname: '',
                    IPAddress: '',
                    Gateway: '',
                    Subnetmask: '',
                    DNSServer1: '',
                    DNSServer2: '',
                    Mac: '',
                    IP6Global: '',
                    IP6Local: '',
                },
                Webserver: 0,
                HTTP_API: 0,
                WifiConfig: 0,
                WifiPower: 0,
            },
            uptime: '',
            sts: {
                Time: '',
                Uptime: '',
                UptimeSec: 0,
                Heap: 0,
                SleepMode: '',
                Sleep: 0,
                LoadAvg: 0,
                MqttCount: 0,
                Berry: {
                    HeapUsed: 0,
                    Objects: 0,
                },
                POWER1: '',
                POWER2: '',
                Wifi: {
                    AP: 0,
                    SSId: '',
                    BSSId: '',
                    Channel: 0,
                    Mode: '',
                    RSSI: 0,
                    Signal: 0,
                    LinkCount: 0,
                    Downtime: '',
                },
            },
            sensors: {
                Time: '',
                ANALOG: {
                    Temperature1: 0,
                },
                TempUnit: '',
            },
        },
    };

    async setStatus(val: adminShareConfig.PanelStatus): Promise<void> {
        // Serialize status updates to prevent race conditions
        this._statusUpdateQueue = this._statusUpdateQueue
            .then(async () => {
                // Check if status transition is allowed
                let shouldUpdate = false;
                switch (val) {
                    case 'offline':
                        if (!['setup'].includes(this._status)) {
                            shouldUpdate = true;
                        }
                        break;
                    case 'initializing':
                        if (['offline'].includes(this._status)) {
                            shouldUpdate = true;
                        }
                        break;
                    case 'connecting':
                        if (['offline', 'initializing'].includes(this._status)) {
                            shouldUpdate = true;
                        }
                        break;
                    case 'connected':
                        if (['offline', 'initializing', 'connecting'].includes(this._status)) {
                            shouldUpdate = true;
                        }
                        break;
                    case 'online':
                        if (
                            ['offline', 'initializing', 'connecting', 'connected', 'flashing', 'error'].includes(
                                this._status,
                            )
                        ) {
                            shouldUpdate = true;
                        }
                        break;
                    case 'setup':
                    case 'flashing':
                    case 'error':
                        shouldUpdate = true;
                        break;
                    default:
                        break;
                }

                if (shouldUpdate) {
                    this._status = val;
                    if (this.isClone) {
                        // the status state belongs to the hardware panel
                        return;
                    }
                    await this.library.writedp(
                        `panels.${this.name}.status`,
                        adminShareConfig.reversePanelStatusStates(val),
                        definition.genericStateObjects.panel.panels.status,
                    );
                }
            })
            .catch(err => {
                this.log.error(`Error updating panel status: ${err}`);
            });

        await this._statusUpdateQueue;
    }

    get status(): adminShareConfig.PanelStatus {
        return this._status;
    }

    /**
     * Whether the display has what a TFT brought with this version. A knob reports the version of its own firmware
     * (0.0.x) in the place of the TFT version, it has everything the adapter ties to a TFT version.
     *
     * @param version TFT version
     * @returns true if the display has it
     */
    meetsVersion(version: string): boolean {
        if (this.isKnob) {
            return true;
        }
        if (this.info?.nspanel?.displayVersion) {
            return isVersionGreaterOrEqual(this.info.nspanel.displayVersion, version);
        }
        return false;
    }

    /** A NSKnob or its browser twin */
    get isKnob(): boolean {
        return isKnobModel(this.info.nspanel.model);
    }

    static async create(adapter: AdapterClassDefinition, options: panelConfigPartial): Promise<Panel> {
        const result = new Panel(adapter, options);
        await result.preInit(options);
        return result;
    }

    /** A web panel: shown in a browser, no Tasmota behind it */
    get isVirtual(): boolean {
        return this.options.kind === 'web';
    }

    /**
     * A web panel that may use extensions over the hardware panel (instance option webAllowExtensions), e.g.
     * every MDI icon in popupNotify3. false for a hardware panel and when the option is off.
     */
    get webExtensionsAllowed(): boolean {
        return this.isVirtual && this.adapter.config.webAllowExtensions === true;
    }

    /**
     * A web clone of a hardware panel: shares the states tree `panels.<name>` with it, so it
     * writes no `info.*`/`status` states and deletes nothing of the tree.
     */
    get isClone(): boolean {
        return this.isVirtual && !!this.options.sourceTopic;
    }

    /**
     * The model of the panel configuration. An empty model is `eu` (the default of old configurations); a value
     * that is no panel model (e.g. a hand-edited configuration) is reported and also replaced by `eu` - the web
     * panel would otherwise draw every page in a geometry that does not fit the display.
     *
     * @param model the model of the configuration
     * @param name name of the panel for the warning
     * @param warn logs the warning
     */
    static checkedModel(model: unknown, name: string, warn: (msg: string) => void): Types.NSpanelModel {
        if (model === undefined || model === null || model === '') {
            return 'eu';
        }
        if (adminShareConfig.isPanelModel(model)) {
            return model;
        }
        warn(
            `Panel ${name}: unknown model ${JSON.stringify(model)} - using "eu". Valid models: ${adminShareConfig.panelModels.join(', ')}. Check the panel in the instance settings.`,
        );
        return 'eu';
    }

    constructor(adapter: AdapterClassDefinition, options: panelConfigPartial) {
        super(adapter, options.name, options.friendlyName ?? options.name);
        this.channel = options.channel ?? options.controller.mqttClient;
        this.panelSend = new PanelSend(adapter, {
            name: `${this.friendlyName}-SendClass`,
            channel: this.channel,
            topic: options.topic,
            panel: this,
        });
        this.info.tasmota.mqttClient = this.library.cleandp(this.name);
        this.options = options;
        this.timeout = options.timeout || 15;
        this.buttons = options.buttons;
        // own copies: the datapoint of an action becomes a Dataitem in init, the configuration stays plain
        const double = options.buttonsDouble;
        this.buttonsDouble = {
            left: double?.left ? { action: double.left.action ? { ...double.left.action } : null } : null,
            right: double?.right ? { action: double.right.action ? { ...double.right.action } : null } : null,
        };
        this.doublePress = new DoublePressDetector<HardwarePressKey, ioBroker.Timeout | undefined>(
            {
                setTimeout: (callback, ms) => this.adapter.setTimeout(callback, ms),
                clearTimeout: handle => this.adapter.clearTimeout(handle),
            },
            key => this.onSinglePressTimeout(key),
        );
        this.CustomFormat = options.CustomFormat ?? '';
        this.format = { ...DefaultOptions.format, ...(options.format as any) };
        this.controller = options.controller;
        this.topic = options.topic;
        this.info.internal.scriptName = options.scriptName.split('.').slice(2).join('.') || options.scriptName;
        this.info.nspanel.model = Panel.checkedModel(options.model, this.friendlyName, msg => this.log.warn(msg));
        if (this.isKnob) {
            // nobody touches a display by accident: the firmware itself holds back the input while a page changes
            this.blockTouchEventsForMs = 0;
            this.blockScreensaverTouchEventsForMs = 0;
        }
        if (typeof this.panelSend.addMessage === 'function') {
            this.sendToPanelClass = this.panelSend.addMessage;
        }
        if (typeof this.panelSend.addMessageTasmota === 'function') {
            if (options.kind === 'web') {
                // no Tasmota behind a web panel - only the buzzer is simulated by the browser
                const send = this.panelSend.addMessageTasmota;
                this.sendToTasmota = (topic: string, payload: string, opt?: IClientPublishOptions): void => {
                    if (topic.endsWith('/cmnd/Buzzer')) {
                        send(topic, payload, opt);
                    } else if (this.adapter.config.debugLogMqtt) {
                        this.log.debug(`Skip tasmota command ${topic} for web panel`);
                    }
                };
            } else {
                this.sendToTasmota = this.panelSend.addMessageTasmota;
            }
        }
        // "panel uses no script": there is no script version
        this.info.nspanel.scriptVersion = isNoScriptPanel(this.adapter.config.panels, this.topic)
            ? 'none'
            : options.scriptVersion || 'unknown';
        this.info.tasmota.onlineVersion = this.tasmotaOnlineVersion;
        //this.info.nspanel.onlineVersion = this.controller.globalPanelInfo.availableTftFirmwareVersion;
        // remove unused pages except screensaver - pages must be in navigation

        this.statesControler = options.controller.statesControler;
        this.statesControler.clearObjectDatabase();

        // Process admin pages and build navigation
    }
    async preInit(options: panelConfigPartial): Promise<void> {
        options.pages = options.pages || [];
        options.navigation = options.navigation || [];

        // Record where each page came from - the admin navigation view colours its nodes by it.
        // Pages of the global script configuration first, everything else left is panel script.
        this.pageOrigins.classifyIds(options.pages, options.globalPageIds ?? [], 'global');
        this.pageOrigins.classify(options.pages, 'script');

        // Guarantee a start page before the admin pages are merged, so the precedence is
        // script main -> default main -> admin main (the admin overrides whatever is here).
        const ensured = ensureMainPage(options, this.friendlyName || this.name);
        // A generated default start page belongs to the adapter, not to the script.
        this.pageOrigins.classify(options.pages, 'system');
        if (
            (ensured.pageAdded || ensured.navigationAdded) &&
            !isNoScriptPanel(this.adapter.config.panels, this.topic)
        ) {
            this.log.info(
                `No page '${mainPageName}' in the script configuration - a default start page was added. A page named '${mainPageName}' in the admin configuration replaces it.`,
            );
        }

        const admin = new AdminConfiguration(this.adapter);
        await admin.processentrys(options);
        this.pageOrigins.classify(options.pages, 'admin');

        if (this.pageOrigins.get(mainPageName) === 'global') {
            // A global page named 'main' is a valid way to share one start page across panels, but
            // it silently takes the place of the panel start page - so say where it comes from.
            this.log.info(
                `Start page '${mainPageName}' comes from the global script configuration, not from the script of this panel.`,
            );
        }
        options.pages = options.pages.filter(b => {
            if (
                b.config?.card === 'screensaver' ||
                b.config?.card === 'screensaver2' ||
                b.config?.card === 'screensaver3' ||
                b.config?.card === 'screensaver5'
            ) {
                return true;
            }
            if (options.navigation.find(c => c && c.name === b.uniqueID)) {
                return true;
            }
            return false;
        });
        if (!CARD_DEVICE_MODELS.has(this.info.nspanel.model)) {
            // a model without device pages (today every model has them): its device items open the detail page
            // (PageItem.openDeviceOf), the page and its node would only be a broken page
            ({ pages: options.pages, navigation: options.navigation } = withoutDevicePages(
                options.pages,
                options.navigation,
            ));
        }
        this.info.internal.pageCount = options.pages.length;
        this.info.internal.servicePageCount = systemPages.length;
        // clones: pages and nodes are changed per panel (Page.init() replaces the item configs, Navigation
        // patches the service node), the templates are shared by all panels
        const servicePages = structuredClone(systemPages);
        if (this.isVirtual && !this.isClone) {
            withoutHttpApiItem(servicePages);
        }
        options.pages = options.pages.concat(servicePages);
        this.pageOrigins.classify(options.pages, 'system');
        options.navigation = (options.navigation || []).concat(structuredClone(systemNavigation));

        let scsFound = 0;
        for (let a = 0; a < options.pages.length; a++) {
            const pageConfig = options.pages[a] ? Panel.getPage(options.pages[a], this) : options.pages[a];

            if (!pageConfig || !pageConfig.config) {
                continue;
            }
            const pmconfig = {
                card: pageConfig.config.card,
                panel: this,
                id: String(a),
                name: `${pageConfig.uniqueID}`,
                alwaysOn: pageConfig.alwaysOn,
                adapter: this.adapter,
                hidden: pageConfig.hidden || false,
                dpInit: pageConfig.dpInit,
            };
            const Page = this.newPage(pmconfig, pageConfig);
            if (Page) {
                this.pages[a] = Page;
                if (Page instanceof Screensaver) {
                    this.screenSaver = Page;
                    scsFound += 1;
                }
            }
        }
        if (scsFound === 0) {
            throw new Error('no screensaver found! Stop!');
        }
        // the popup of an item as a page has no arrows: whatever linked it, its node has no way on
        const popupPages = new Set(options.pages.filter(p => p?.config?.card === 'popupPage').map(p => p.uniqueID));
        const navConfig: NavigationConfig = {
            adapter: this.adapter,
            panel: this,
            navigationConfig: options.navigation.map(node =>
                node && popupPages.has(node.page) ? { name: node.name, page: node.page } : node,
            ),
        };
        this.navigation = new Navigation(navConfig);
    }

    newPage(pmconfig: PageInterface, pageConfig: pages.PageBase): Page | undefined {
        switch (pageConfig.config?.card) {
            case 'cardChart': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageChartBar(pmconfig, pageConfig);
            }
            case 'cardLChart': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageChartLine(pmconfig, pageConfig);
            }
            case 'cardPChart': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageChartPie(pmconfig, pageConfig);
            }
            case 'cardEntities': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageEntities(pmconfig, pageConfig);
            }
            case 'cardSchedule': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageSchedule(pmconfig, pageConfig);
            }
            case 'cardGrid3':
            case 'cardGrid2':
            case 'cardGrid': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageGrid(pmconfig, pageConfig);
            }

            case 'cardDevice1':
            case 'cardDevice2':
            case 'cardDevice3': {
                return new PageDevice(pmconfig, pageConfig);
            }
            case 'cardThermo': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageThermo(pmconfig, pageConfig);
            }
            case 'cardThermo2': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageThermo2(pmconfig, pageConfig);
            }
            case 'cardMedia': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageMedia(pmconfig, pageConfig);
            }

            case 'cardQR': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageQR(pmconfig, pageConfig);
            }
            case 'cardAlarm': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PageAlarm(pmconfig, pageConfig);
            }
            case 'cardPower': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PagePower(pmconfig, pageConfig);
            }
            case 'popupNotify': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PagePopup(pmconfig, pageConfig);
            }
            case 'popupPage': {
                pageConfig = Panel.getPage(pageConfig, this);
                return new PagePopupItem(pmconfig, pageConfig);
            }
            case 'screensaver':
            case 'screensaver2':
            case 'screensaver3':
            case 'screensaver5': {
                const ssconfig: PageInterface = {
                    card: pageConfig.config.card,
                    panel: this,
                    id: pmconfig.id,
                    name: `${pageConfig.uniqueID}`,
                    adapter: this.adapter,
                    dpInit: '',
                };
                if (!pageConfig.config) {
                    throw new Error(`Page config is missing for page ${pageConfig.uniqueID}`);
                }
                pageConfig.config.model = this.info.nspanel.model;
                if (this.isKnob && 'mode' in pageConfig.config && pageConfig.config.mode !== 'tiles') {
                    this.log.warn(
                        `Screensaver '${pageConfig.uniqueID}': a NSKnob shows the screensaver 'tiles' only - used instead of '${pageConfig.config.mode}'.`,
                    );
                    pageConfig = {
                        ...pageConfig,
                        config: { ...pageConfig.config, card: 'screensaver5', mode: 'tiles' },
                    };
                    ssconfig.card = 'screensaver5';
                }

                return new Screensaver(ssconfig, pageConfig);
            }
            default: {
                throw new Error(`Page config is missing card property for page ${pageConfig.uniqueID}`);
            }
        }
    }

    init = async (): Promise<void> => {
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.log.debug(`Panel ${this.name} is initialised!`);
        await this.channel.subscribe(`${this.topic}/tele/#`, this.onMessage);
        await this.channel.subscribe(`${this.topic}/stat/#`, this.onMessage);
        this.log.info(`Setting panel to offline until first message!`);
        this.isOnline = false;
        const channelObj = structuredClone(definition.genericStateObjects.panel.panels._channel);

        channelObj.common.name = this.friendlyName;
        channelObj.native = {
            topic: this.topic,
            tasmotaName: this.friendlyName,
            name: this.name,
        };

        if (!this.isClone) {
            // remove unused dim states
            if (await this.adapter.getStateAsync(`panels.${this.name}.cmd.dim.delay`)) {
                await this.adapter.delObjectAsync(`panels.${this.name}.cmd.dim.delay`);
            }
            // a clone shares the tree of its hardware panel - the device object (topic, name) stays as it is
            await this.library.writedp(`panels.${this.name}`, undefined, channelObj);
        }
        await this.library.writedp(
            `panels.${this.name}.cmd`,
            undefined,
            definition.genericStateObjects.panel.panels.cmd._channel,
        );
        await this.setStatus('initializing');
        await this.library.writedp(
            `panels.${this.name}.cmd.dim`,
            undefined,
            definition.genericStateObjects.panel.panels.cmd.dim._channel,
        );

        await this.library.writedp(
            `panels.${this.name}.pagePopup`,
            undefined,
            definition.genericStateObjects.panel.panels.pagePopup._channel,
        );
        await this.library.writedp(
            `panels.${this.name}.cmd.pagePopup`,
            undefined,
            definition.genericStateObjects.panel.panels.cmd.pagePopup._channel,
        );
        await this.library.writedp(
            `panels.${this.name}.screensaverNotify`,
            undefined,
            definition.genericStateObjects.panel.panels.screensaverNotify._channel,
        );
        await this.library.writedp(
            `panels.${this.name}.screensaverNotify.id`,
            undefined,
            definition.genericStateObjects.panel.panels.screensaverNotify.id,
        );

        for (const key of Object.keys(definition.genericStateObjects.panel.panels.pagePopup)) {
            if (key !== '_channel') {
                await this.library.writedp(
                    `panels.${this.name}.pagePopup.${key}`,
                    undefined,
                    definition.genericStateObjects.panel.panels.pagePopup[
                        key as keyof typeof definition.genericStateObjects.panel.panels.pagePopup
                    ],
                );
            }
        }
        for (const key of Object.keys(definition.genericStateObjects.panel.panels.cmd.pagePopup)) {
            if (key !== '_channel') {
                await this.library.writedp(
                    `panels.${this.name}.cmd.pagePopup.${key}`,
                    undefined,
                    definition.genericStateObjects.panel.panels.cmd.pagePopup[
                        key as keyof typeof definition.genericStateObjects.panel.panels.cmd.pagePopup
                    ],
                );
            }
        }

        await this.library.writedp(
            `panels.${this.name}.cmd.isBuzzerAllowed`,
            undefined,
            definition.genericStateObjects.panel.panels.cmd.isBuzzerAllowed,
        );
        this.isBuzzerAllowed = !!(this.library.readdb(`panels.${this.name}.cmd.isBuzzerAllowed`)?.val ?? true);
        await this.restoreStandby();

        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver`,
            undefined,
            definition.genericStateObjects.panel.panels.cmd.screenSaver._channel,
        );

        await this.library.writedp(
            `panels.${this.name}.buttons`,
            undefined,
            definition.genericStateObjects.panel.panels.buttons._channel,
        );
        await this.library.writedp(
            `panels.${this.name}.buttons.left`,
            undefined,
            definition.genericStateObjects.panel.panels.buttons.left,
        );

        await this.library.writedp(
            `panels.${this.name}.buttons.right`,
            undefined,
            definition.genericStateObjects.panel.panels.buttons.right,
        );
        if (this.isKnob && !this.isClone) {
            await this.library.writedp(
                `panels.${this.name}.buttons.rotate`,
                undefined,
                definition.genericStateObjects.panel.panels.buttons.rotate,
            );
        }
        if (this.isKnob) {
            // the stored value goes out with the `knobCfg` of the start
            const stored = this.library.readdb(`panels.${this.name}.cmd.knobAcceleration`);
            this.knobAcceleration = clampKnobAcceleration(stored?.val);
            await this.library.writedp(
                `panels.${this.name}.cmd.knobAcceleration`,
                this.knobAcceleration,
                definition.genericStateObjects.panel.panels.cmd.knobAcceleration,
            );
            this.knobAlarmInput = parseKnobAlarmInput(
                this.library.readdb(`panels.${this.name}.cmd.knobAlarmInput`)?.val,
            );
            await this.library.writedp(
                `panels.${this.name}.cmd.knobAlarmInput`,
                KNOB_CFG_ALARM_INPUT[this.knobAlarmInput],
                definition.genericStateObjects.panel.panels.cmd.knobAlarmInput,
            );
        }
        await this.handleDoubleButtonStates();
        const keys = Object.keys(this.dim);
        for (const key of keys) {
            if (!definition.isDimConfigKey(key)) {
                continue;
            }
            const state = this.library.readdb(`panels.${this.name}.cmd.dim.${key}`);
            if (state && state.val != null && definition.isDimValueForKey(key, state.val)) {
                (this.dim as any)[key] = state.val;
            }
            await this.library.writedp(
                `panels.${this.name}.cmd.dim.${key}`,
                this.dim[key],
                definition.genericStateObjects.panel.panels.cmd.dim[key],
            );
        }

        let state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.doubleClick`);
        if (state && state.val != null) {
            this.screenSaverDoubleClick = !!state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.doubleClick`,
            this.screenSaverDoubleClick,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.doubleClick,
        );

        if (state && !state.val) {
            await this.library.writedp(
                `panels.${this.name}.buttons.screensaverGesture`,
                0,
                definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
            );
        } else {
            await this.library.writedp(
                `panels.${this.name}.buttons.screensaverGesture`,
                undefined,
                definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
            );
        }
        // a panel only gets here when it is activated - confirm the datapoint, keep a stored value
        state = this.library.readdb(`panels.${this.name}.cmd.activated`);
        await this.library.writedp(
            `panels.${this.name}.cmd.activated`,
            state && state.val != null ? !!state.val : true,
            definition.genericStateObjects.panel.panels.cmd.activated,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.hideCards`);
        if (state && state.val != null) {
            this.hideCards = !!state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.hideCards`,
            this.hideCards,
            definition.genericStateObjects.panel.panels.cmd.hideCards,
        );

        // Initialize buzzer state
        await this.library.writedp(
            `panels.${this.name}.cmd.buzzer`,
            '',
            definition.genericStateObjects.panel.panels.cmd.buzzer,
        );

        await this.library.writedp(
            `panels.${this.name}.cmd.TasmotaRestart`,
            false,
            definition.genericStateObjects.panel.panels.cmd.TasmotaRestart,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.detachRight`);
        if (state && state.val != null) {
            this.detach.right = !!state.val;
        }
        state = this.library.readdb(`panels.${this.name}.cmd.detachLeft`);
        if (state && state.val != null) {
            this.detach.left = !!state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.detachRight`,
            this.detach.right,
            definition.genericStateObjects.panel.panels.cmd.detachRight,
        );
        await this.library.writedp(
            `panels.${this.name}.cmd.detachLeft`,
            this.detach.left,
            definition.genericStateObjects.panel.panels.cmd.detachLeft,
        );

        await this.handleButtonsForDetach();

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.timeout`);
        if (state) {
            this.timeout = parseInt(String(state.val));
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.timeout`,
            this.timeout,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.timeout,
        );

        let val: any = undefined;
        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.headingNotification`);
        if (state && typeof state.val === 'string' && this.screenSaver) {
            // `${icon:<name>}` in the heading: resolved once when it is set (the state keeps the text as written)
            this.screenSaver.headingNotification = resolvePanelIcons(state.val);
            val = state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.headingNotification`,
            val,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.headingNotification,
        );

        val = undefined;
        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.textNotification`);
        if (state && typeof state.val === 'string' && this.screenSaver) {
            this.screenSaver.textNotification = state.val;
            val = state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.textNotification`,
            val,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.textNotification,
        );
        val = undefined;
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.activate`,
            false,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.activate,
        );
        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.activateNotification`);
        if (state && state.val != null && this.screenSaver) {
            this.screenSaver.customNotification = !!state.val;
            val = !!state.val;
        }

        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.activateNotification`,
            !!val,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.activateNotification,
        );

        if (!this.isClone) {
            state = this.library.readdb(`panels.${this.name}.info.nspanel.firmwareUpdate`);
            await this.library.writedp(
                `panels.${this.name}.info.nspanel.firmwareUpdate`,
                state && typeof state.val === 'number' ? (state.val >= 99 ? 100 : state.val) : undefined,
                definition.genericStateObjects.panel.panels.info.nspanel.firmwareUpdate,
            );
        }
        for (const id in definition.InternalStates.panel) {
            const obj = definition.InternalStates.panel[id as keyof typeof definition.InternalStates.panel];
            if (this.isClone && this.statesControler.existsState(`${this.name}/${id}`)) {
                // the hardware panel owns the internal states `<name>/…` and forwards the commands
                // to its clone (see onInternalCommand) - setting them again would fire them
                continue;
            }
            await this.statesControler.setInternalState(
                `${this.name}/${id}`,
                obj.val,
                obj.ack,
                obj.common,
                obj.noTrigger ? undefined : this.onInternalCommand,
            );
        }

        for (const page of this.pages) {
            if (page && page.name) {
                if (this.adapter.config.debugLogPages) {
                    this.log.debug(
                        `Initialisation of page ${page.name} - card: ${page.card} - pageItems: ${(page.pageItemConfig || []).length}`,
                    );
                }
                await page.init();
            } else {
                this.log.error('Page failed or has no name!');
            }
        }

        await this.navigation.init();

        //this.adapter.subscribeStates(`panels.${this.name}.cmd.*`);
        //this.adapter.subscribeStates(`panels.${this.name}.alarm.*`);
        if (this.adapter.config.debugLogPages) {
            this.log.debug(`Panel ${this.name} is initialised!`);
        }

        {
            const currentPage = this.library.readdb(`panels.${this.name}.cmd.mainNavigationPoint`);
            if (currentPage && currentPage.val) {
                this.navigation.setMainPageByName(String(currentPage.val));
            }

            // the navigation points of both states: the stored lists are replaced, not merged - else a page
            // deleted from the configuration stays offered (admin dialog of the hardware buttons, select in objects)
            const navigationPoints = this.navigation.buildCommonStates();
            for (const dp of [
                `panels.${this.name}.cmd.goToNavigationPoint`,
                `panels.${this.name}.cmd.mainNavigationPoint`,
            ]) {
                await this.library.setCommonStates(dp, navigationPoints);
                // no objectChange for the own namespace: the cached object would keep the old list
                this.statesControler.forgetObject(`${this.adapter.namespace}.${dp}`);
            }

            // own copy per panel: the shared definition must not carry the list of one panel
            const mainNavigationPointObject = structuredClone(
                definition.genericStateObjects.panel.panels.cmd.mainNavigationPoint,
            );
            mainNavigationPointObject.common.states = navigationPoints;
            const page = this.navigation.getCurrentMainPoint();
            await this.library.writedp(`panels.${this.name}.cmd.mainNavigationPoint`, page, mainNavigationPointObject);
        }

        // 1 ms: only gives the event loop some air, no need to wait longer
        await this.adapter.delay(1);

        const currentScreensaver = this.library.readdb(`panels.${this.name}.cmd.screenSaver.layout`);

        const scs: Page[] = this.pages.filter(a => a && globals.isScreenSaverCardType(a.card)) as Page[];
        // a screensaver from the admin tab defines version and rotation time itself - the stored states follow it,
        // the script screensaver keeps taking both from the states (they are the way to change them)
        const adminScreensaver = !!this.screenSaver && this.pageOrigins.get(this.screenSaver.name) === 'admin';
        if (currentScreensaver && currentScreensaver.val != null && !adminScreensaver) {
            if (scs && scs[0]) {
                this.screenSaver = scs[0] as Screensaver;
                if (globals.isScreenSaverModeAsNumber(currentScreensaver.val)) {
                    this.screenSaver.overwriteModel(currentScreensaver.val, true);
                }
            }
        }
        // all pages are initialized: a page item can be the source of the timer now
        for (const page of this.pages) {
            await page?.connectControlledTimers();
        }
        await this.screenSaver?.connectClockTimerItem();
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.layout`,
            this.screenSaver && this.screenSaver.mode ? Screensaver.mapModeToNumber(this.screenSaver.mode) : 0,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.layout,
        );
        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.rotationTime`);
        let temp: any = 0;
        if (adminScreensaver && this.screenSaver) {
            temp = this.screenSaver.rotationTime / 1000;
        } else if (state && typeof state.val === 'number') {
            temp = state.val === 0 ? state.val : state.val < 3 ? 3 : state.val > 3600 ? 3600 : state.val;
            if (this.screenSaver) {
                this.screenSaver.rotationTime = temp * 1000;
            }
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.rotationTime`,
            temp,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.rotationTime,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.infoIcon`);
        if (state && typeof state.val === 'string' && this.screenSaver) {
            this.screenSaver.infoIcon = state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.infoIcon`,
            this.screenSaver?.infoIcon ?? '',
            definition.genericStateObjects.panel.panels.cmd.screenSaver.infoIcon,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.infoText`);
        if (state && typeof state.val === 'string' && this.screenSaver) {
            this.screenSaver.infoText = state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.infoText`,
            this.screenSaver?.infoText ?? '',
            definition.genericStateObjects.panel.panels.cmd.screenSaver.infoText,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.infoTextFont`);
        const infoTextFont = this.screenSaver?.setInfoTextFont(state?.val);
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.infoTextFont`,
            infoTextFont ?? SCREENSAVER_INFO_FONT_DEFAULT,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.infoTextFont,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.infoColor`);
        const infoColor = this.screenSaver?.setInfoColor(state?.val);
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.infoColor`,
            infoColor ?? '',
            definition.genericStateObjects.panel.panels.cmd.screenSaver.infoColor,
        );

        state = this.library.readdb(`panels.${this.name}.cmd.screenSaver.clockBlink`);
        if (state && state.val != null && this.screenSaver) {
            this.screenSaver.clockBlink = !!state.val;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.clockBlink`,
            this.screenSaver?.clockBlink ?? false,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.clockBlink,
        );

        if (this.buttons && this.screenSaver) {
            const buttons = this.buttons;
            await Promise.all([
                this.resolveButtonAction(buttons.left).then(action => {
                    buttons.left = action;
                }),
                this.resolveButtonAction(buttons.right).then(action => {
                    buttons.right = action;
                }),
            ]);
        }
        if (this.screenSaver) {
            const inits: Promise<void>[] = [];
            for (const double of [this.buttonsDouble.left, this.buttonsDouble.right]) {
                if (double && double.action) {
                    inits.push(
                        this.resolveButtonAction(double.action).then(action => {
                            // an unknown datapoint leaves the double press with its state only
                            double.action = action;
                        }),
                    );
                }
            }
            await Promise.all(inits);
        }
        await this.setStatus('connecting');

        state = this.library.readdb(`panels.${this.name}.info.nspanel.bigIconLeft`);
        this.info.nspanel.bigIconLeft = state ? !!state.val : false;
        state = this.library.readdb(`panels.${this.name}.info.nspanel.bigIconRight`);
        this.info.nspanel.bigIconRight = state ? !!state.val : false;
        this.restartLoops();
    };

    private sendToPanelClass: (
        payload: string,
        ackForType: boolean,
        force?: boolean,
        opt?: IClientPublishOptions,
    ) => void = () => {};

    protected sendToPanel: (
        payload: string,
        ackForType: boolean,
        force?: boolean,
        opt?: IClientPublishOptions,
    ) => void = (payload: string, ackForType: boolean, force?: boolean, opt?: IClientPublishOptions) => {
        this.sendToPanelClass(payload, ackForType, force, opt);
    };

    /**
     * Activate a page or toggle sleep on the current page.
     *
     * Behavior:
     * - If `_page` is a boolean: `true` wakes the current page, `false` puts it to sleep.
     * - If `_page` is a Page: activates that page; `_notSleep === true` keeps it awake, otherwise it starts asleep.
     *
     * @param _page Target page or boolean toggle for current page
     * @param _notSleep When `_page` is a Page, `true` means not sleeping (visible), `false` means sleeping
     * @returns Promise<void>
     */
    async setActivePage(_page?: Page | boolean, _notSleep?: boolean): Promise<void> {
        if (_page === undefined) {
            return;
        }

        let targetPage: Page | undefined = this._activePage;
        let targetSleep = false;

        if (typeof _page === 'boolean') {
            if (!this._activePage) {
                return;
            }
            targetSleep = !_page;
        } else {
            targetPage = _page;
            targetSleep = _notSleep ?? false;
        }

        if (!this._activePage) {
            if (!targetPage) {
                return;
            }
            targetPage.setLastPage(undefined);
            if (!targetSleep) {
                await targetPage.setVisibility(true);
            }
            targetPage.sleep = targetSleep;
            this._activePage = targetPage;
            if (targetPage !== this.screenSaver) {
                await this.setStandby(false);
            }
            this.refreshHttpApi(targetPage);
            return;
        }

        if (targetPage && targetPage !== this._activePage) {
            await this._activePage.setVisibility(false);
            targetPage.setLastPage(this._activePage);
            if (this._activePage instanceof PagePopupItem && !(targetPage instanceof PagePopup)) {
                this._activePage.forgetBackPage();
            }
            if (!targetSleep) {
                await targetPage.setVisibility(true);
            }
            targetPage.sleep = targetSleep;
            this._activePage = targetPage;
            if (targetPage !== this.screenSaver) {
                await this.setStandby(false);
            }
            this.refreshHttpApi(targetPage);
            return;
        }

        if (targetSleep !== this._activePage.sleep) {
            this._activePage.sleep = targetSleep;
            if (!targetSleep) {
                this._activePage.sendType(true);
                await this._activePage.setVisibility(true);
            } else if (this._activePage === this.screenSaver) {
                // a popup on top of the screensaver (the popup of an indicator): the display is bright
                await this.setStandby(false);
            }

            return;
        }
        if (!targetSleep) {
            this.log.debug(
                `setActivePage called but nothing changed! Resending active page to panel. Page: ${
                    this._activePage.name
                } - Sleep: ${this._activePage.sleep}`,
            );

            this._activePage.sendType(true);
            await this._activePage.update();
        }
    }

    /**
     * X on the popup of an item as a page: back to the page shown before, without one (after a start or the screensaver)
     * or when it is locked to the start page. When the page is the start page itself, the screensaver is shown.
     *
     * @param page the page to leave
     */
    async leavePopupPage(page: PagePopupItem): Promise<void> {
        const back = page.backPage;
        if (back && this.pages.includes(back) && !(this.hideCards && back.hidden)) {
            await this.navigation.showPage(back);
            return;
        }
        const main = this.navigation.getMainNode();
        if (main && main.page !== page) {
            await this.navigation.setTargetPageByName(main.name);
            return;
        }
        await this.activateScreensaver();
    }

    /**
     * What the end of the timeout of the panel does.
     */
    async showScreensaverNow(): Promise<void> {
        await this.setActivePage(this.screenSaver);
        this.navigation.resetPosition();
        this.pages.forEach(a => a && a.reset());
    }

    /**
     * The screensaver on request: a jump of an item, a navigation arrow, a state. Nothing to do when the panel can not
     * show it or it is on the display already - a timeout of the panel does not come here.
     */
    async activateScreensaver(): Promise<void> {
        if (!this.isOnline || !this.screenSaver) {
            return;
        }
        if (this._activePage === this.screenSaver && !this.screenSaver.sleep) {
            return;
        }
        await this.showScreensaverNow();
    }

    /**
     * A touch of the screensaver background (`buttonPress2,screensaver,<action>,<taps>`): timer tap, notification,
     * gestures, double click to the main page. A tile tap of the TFT 6.0.8+ that is no key of the indicator comes here
     * as `bExit` as well ({@link Screensaver.onIndicatorTap}). With standby brightness 0 and a notification on the
     * dark display {@link Screensaver.onExitTap} decides a `bExit` first: wake only, take the notification away, or
     * leave the screensaver.
     *
     * @param event the event of the panel
     */
    private async onScreensaverTouch(event: Types.IncomingEvent): Promise<void> {
        if (!this.screenSaver) {
            return;
        }
        const exitTap: ScreensaverExitTap = event.action === 'bExit' ? this.screenSaver.onExitTap(event.opt) : 'normal';
        // the tap woke the dark display and shows the notification - nothing else
        if (exitTap === 'wake') {
            return;
        }
        // before the gesture and notification states: this tap only switches the timer to the clock
        if (exitTap === 'normal' && (await this.screenSaver.onTimerTap(event.action, event.opt))) {
            return;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.screenSaver.activateNotification`,
            false,
            definition.genericStateObjects.panel.panels.cmd.screenSaver.activateNotification,
        );
        if (this.screenSaverDoubleClick && this.screenSaver.screensaverSwipe) {
            switch (event.action) {
                case 'bExit': {
                    await this.library.writedp(
                        `panels.${this.name}.buttons.screensaverGesture`,
                        2,
                        definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
                    );
                    break;
                }
                case 'swipeUp': {
                    await this.library.writedp(
                        `panels.${this.name}.buttons.screensaverGesture`,
                        3,
                        definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
                    );
                    break;
                }
                case 'swipeDown': {
                    await this.library.writedp(
                        `panels.${this.name}.buttons.screensaverGesture`,
                        4,
                        definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
                    );
                    break;
                }
                case 'swipeLeft': {
                    await this.library.writedp(
                        `panels.${this.name}.buttons.screensaverGesture`,
                        5,
                        definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
                    );
                    break;
                }
                case 'swipeRight': {
                    await this.library.writedp(
                        `panels.${this.name}.buttons.screensaverGesture`,
                        6,
                        definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
                    );
                    break;
                }
            }
        }
        if (exitTap === 'dismiss') {
            // takes the notification away, no navigation - also with double click
            await this.screenSaver.onScreensaverTap();
            return;
        }
        if (exitTap === 'normal' && (await this.screenSaver.onScreensaverTap())) {
            return;
        }
        if (
            exitTap === 'leave' ||
            (this.screenSaverDoubleClick && parseInt(event.opt) > 1) ||
            !this.screenSaverDoubleClick
        ) {
            if (this.lastSendTypeDate + this.blockScreensaverTouchEventsForMs > Date.now()) {
                this.log.debug(
                    `Ignore event because of blockScreensaverTouchEventsForMs ${this.blockScreensaverTouchEventsForMs}ms`,
                );
                return;
            }
            this.navigation.resetPosition();
            await this.navigation.setCurrentPage();
            const popup = this.pages.find(a => a && a.name === '///popupNotificationCustom');
            if (popup && 'showPopup' in popup && typeof popup.showPopup === 'function') {
                popup.showPopup();
            }
        }
    }

    getActivePage(): Page {
        if (!this._activePage) {
            throw new Error(`No active page here panel ${this.friendlyName}, check code!`);
        }
        return this._activePage;
    }

    /**
     * `buttons.leftDouble` / `buttons.rightDouble` exist only while a double press is configured for the button
     * (admin) - without one the state is removed. A clone leaves the tree of the hardware panel alone.
     */
    private async handleDoubleButtonStates(): Promise<void> {
        if (this.isClone) {
            return;
        }
        for (const side of ['left', 'right'] as const) {
            const id = `panels.${this.name}.buttons.${side}Double`;
            if (this.buttonsDouble[side]) {
                await this.library.writedp(
                    id,
                    undefined,
                    side === 'left'
                        ? definition.genericStateObjects.panel.panels.buttons.leftDouble
                        : definition.genericStateObjects.panel.panels.buttons.rightDouble,
                );
            } else {
                await this.library.cleanUpTree([], [id], 5);
            }
        }
    }

    /**
     * Resolves the datapoint of a hardware button action into a Dataitem (in place).
     *
     * @param action the action of a button
     * @returns the action, `null` when its datapoint does not exist
     */
    private async resolveButtonAction(action: Types.ConfigButtonFunction): Promise<Types.ConfigButtonFunction> {
        if (!action || !this.screenSaver || !('state' in action) || typeof action.state !== 'string') {
            return action;
        }
        const di = await Dataitem.create(
            this.adapter,
            { type: 'state', dp: action.state },
            this.screenSaver,
            this.statesControler,
        );
        if (di === null) {
            return null;
        }
        action.state = di;
        return action;
    }

    async handleButtonsForDetach(): Promise<void> {
        if (this.isClone) {
            // the hardware panel keeps the tree in shape, a clone deletes nothing of it
            return;
        }
        if (this.detach.left || this.detach.right) {
            await this.library.writedp(
                `panels.${this.name}.cmd.buttons`,
                undefined,
                definition.genericStateObjects.panel.panels.cmd.buttons._channel,
            );
            if (this.detach.left) {
                await this.library.writedp(
                    `panels.${this.name}.cmd.buttons.left`,
                    false,
                    definition.genericStateObjects.panel.panels.cmd.buttons.left,
                );
            } else {
                await this.library.cleanUpTree([], [`panels.${this.name}.cmd.buttons.left`], 5);
            }
            if (this.detach.right) {
                await this.library.writedp(
                    `panels.${this.name}.cmd.buttons.right`,
                    false,
                    definition.genericStateObjects.panel.panels.cmd.buttons.right,
                );
            } else {
                await this.library.cleanUpTree([], [`panels.${this.name}.cmd.buttons.right`], 5);
            }
        } else {
            await this.library.cleanUpTree([], [`panels.${this.name}.cmd.buttons`], 4);
        }
    }

    /**
     * `info.standby`: true from the standby message of a screensaver (`event,standby,<page>,1,<brightness>`, TFT 6.4.0
     * and the web panel) until the display is woken by a touch, shows another page, restarts or goes offline. An older
     * TFT never sends the message - the state stays false. A clone shares the hardware panel, info.* belongs to that.
     *
     * @param standby true when the screensaver reached its standby brightness
     */
    private async setStandby(standby: boolean): Promise<void> {
        if (standby === (this._standby ?? false)) {
            return;
        }
        this._standby = standby;
        if (this.isClone) {
            return;
        }
        await this.library.writedp(
            `panels.${this.name}.info.standby`,
            standby,
            definition.genericStateObjects.panel.panels.info.standby,
        );
    }

    /**
     * At the start of the panel: `info.standby` may still be true from the last run of the adapter. The mirror takes
     * that value, so the reset writes false - the display reports its standby again with the next load of a screensaver.
     */
    private async restoreStandby(): Promise<void> {
        const state = this.library.readdb(`panels.${this.name}.info.standby`);
        this._standby = state?.val === true ? true : undefined;
        await this.setStandby(false);
    }

    get isOnline(): boolean {
        return this._isOnline;
    }
    set isOnline(s: boolean) {
        if (this.unload && s) {
            return;
        }
        if (s !== this._isOnline) {
            if (!this.isClone) {
                void writePanelOnline(this.library, `panels.${this.name}.info`, s);
            }
            if (s) {
                this._isOnline = s;
                this.log.info('is online!');
                // tempOffset state is only relevant when the panel is online, so we can clean it up when going offline and restore it when going online again
                const state = this.library.readdb(`panels.${this.name}.cmd.tempOffset`);
                let val = 0;
                if (state != null && typeof state.val === 'number') {
                    val = state.val;
                    val = Math.max(-12.6, Math.min(12.6, val));
                }
                this.sendtempOffsetToPanel = this._sendtempOffsetToPanel;
                this.sendtempOffsetToPanel(val);
            } else {
                this._activePage && void this._activePage.setVisibility(false);
                this.sendtempOffsetToPanel = (_val: number) => {};
                this.restartLoops();
                if (!this.isVirtual && !this.info.tasmota.safeboot) {
                    // a web panel without a browser is no fault, the manager reports it once;
                    // safeboot has its own warning
                    this.log.warn('is offline!');
                }
                void this.setStatus('offline');
                void this.setStandby(false);
                this._isOnline = s;
            }
        }
    }
    async isValid(): Promise<true> {
        return true;
    }

    registerOnMessage(fn: callbackMessageType): void {
        if (this.reivCallbacks.indexOf(fn) === -1) {
            this.reivCallbacks.push(fn);
        }
    }
    onMessage: callbackMessageType = async (topic: string, message: string) => {
        for (const fn of this.reivCallbacks) {
            if (fn) {
                await fn(topic, message);
            }
        }

        if (topic.endsWith(definition.ReiveTopicAppendix) || topic.endsWith('/stat/RESULT')) {
            const event: Types.IncomingEvent | null = this.convertToEvent(message);
            if (event) {
                await this.HandleIncomingMessage(event);
            } else if (message) {
                let msg: any = null;
                try {
                    msg = JSON.parse(message);
                } catch {
                    this.log.warn(`Receive a broken msg from mqtt: ${msg}`);
                }
                if (!msg) {
                    return;
                }
                if ('Flashing' in msg) {
                    if (this.isOnline) {
                        this.log.info(`Going offline for flashing!`);
                    }
                    this.isOnline = false;
                    this.flashing = msg.Flashing.complete !== 'done';
                    this.log.info(`Flashing: ${msg.Flashing.complete}${this.flashing ? '%' : ''}`);
                    await this.library.writedp(
                        `panels.${this.name}.info.nspanel.firmwareUpdate`,
                        !this.flashing ? 100 : msg.Flashing.complete,
                        definition.genericStateObjects.panel.panels.info.nspanel.firmwareUpdate,
                    );
                    if (this.flashing) {
                        await this.setStatus('flashing');
                    } else {
                        await this.setStatus('offline');
                    }
                    return;
                } else if ('TempOffset' in msg || 'tempOffset' in msg) {
                    // Tasmota answers with `{"TempOffset":5.0}`, the lower case key is accepted as well
                    const offset = readTempOffset(msg);
                    if (offset === null) {
                        this.log.debug(`Received invalid TempOffset ${message} from panel, ignored.`);
                        return;
                    }
                    const def = structuredClone(definition.genericStateObjects.panel.panels.cmd.tempOffset);
                    if (this.info.tasmota.sensors?.TempUnit === 'F') {
                        def.common.unit = '°F';
                    } else {
                        def.common.unit = '°C';
                    }
                    await this.library.writedp(`panels.${this.name}.cmd.tempOffset`, offset, def);
                    this.log.debug(`Received TempOffset ${offset} from panel, write to state.`);
                    return;
                } else if (parseHttpApiAnswer(msg) !== undefined) {
                    await this.onHttpApi(parseHttpApiAnswer(msg));
                    return;
                } else if ('nextion' in msg && typeof msg.nextion === 'string') {
                    // Raw Nextion return codes forwarded by the berry driver, e.g. "bytes('24')" or "bytes('24FFFFFF24')".
                    // 0x24 = serial buffer overflow: the display drops every frame until tasmota is restarted.
                    const codes = msg.nextion.replace(/^bytes\('|'\)$/g, '').split('FFFFFF');
                    if (codes.includes('24')) {
                        const now = Date.now();
                        if (now - this.nextionBufferOverflowTs > 60_000) {
                            this.log.warn(
                                'Display reports a serial buffer overflow (0x24) - frames are being dropped by the Nextion!',
                            );
                        }
                        this.nextionBufferOverflowTs = now;
                    }
                    return;
                } else if (this.handleDisplayDiagnosisAnswer(msg)) {
                    return;
                } else if ('nlui_driver_version' in msg) {
                    this.info.nspanel.berryDriverVersion = parseDriverVersion(msg.nlui_driver_version);
                    await this.library.writedp(
                        `panels.${this.name}.info.nspanel.berryDriverVersion`,
                        this.info.nspanel.berryDriverVersion,
                        definition.genericStateObjects.panel.panels.info.nspanel.berryDriverVersion,
                    );
                    if (this.unload || this.adapter.unload) {
                        return;
                    }
                    // the startup sent Rule3 before the driver version was known: send it again if the
                    // watchdog moves between the rule and the Berry driver (generation 13+), also after a downgrade
                    if (
                        this.rulesBerryWatchdog !== undefined &&
                        this.rulesBerryWatchdog !== hasBerryWatchdog(this.info.nspanel.berryDriverVersion)
                    ) {
                        this.sendRules();
                    }
                    if (isEmulatorDriverVersion(this.info.nspanel.berryDriverVersion)) {
                        // the emulator may have answered STATUS0 before - it has no Tasmota WiFi
                        if (this.library.readdb(`panels.${this.name}.cmd.wifiPowerSave`)) {
                            await this.library.cleanUpTree([], [`panels.${this.name}.cmd.wifiPowerSave`], 4);
                        }
                        if (this.library.readdb(`panels.${this.name}.cmd.httpApi`)) {
                            await this.library.cleanUpTree([], [`panels.${this.name}.cmd.httpApi`], 4);
                        }
                        return;
                    }
                    /*this.adapter.setTimeout(async () => {
                        let result: Record<string, string> | undefined = undefined;
                        try {
                            result = await this.adapter.getVersionsJson();
                            if (!result) {
                                this.log.error('No version data received.');
                                return;
                            }
                            const version = this.adapter.config.useBetaTFT
                                ? result[`berry-beta`].split('_')[0]
                                : result.berry.split('_')[0];
                            if (
                                parseInt(version) != this.info.nspanel.berryDriverVersion &&
                                this.info.nspanel.berryDriverVersion != -1
                            ) {
                                const url =
                                    `http://${this.info.tasmota.net.IPAddress}/cm?` +
                                    `${this.adapter.config.useTasmotaAdmin ? `user=admin&password=${this.adapter.config.tasmotaAdminPassword}` : ``}` +
                                    `&cmnd=Backlog UrlFetch ${this.adapter.config.berryUrl}/${version}/autoexec.be; Restart 1`;
                                this.log.info(
                                    `Automatic update of the berry driver version from ${this.info.nspanel.berryDriverVersion} to ${version} on tasmota with IP ${this.info.tasmota.net.IPAddress} and  ${this.info.tasmota.net.Hostname}.`,
                                );
                                await this.adapter.fetch(url);
                            }
                        } catch {
                            // nothing
                        }
                    }, 1);
                    return;*/
                }
            }
        } else if (topic.endsWith('/tele/LWT')) {
            // deaktiviert, weils zu falschen offline meldungen kommen.
        } else if (topic.endsWith('/tele/INFO1')) {
            await this.handleInfo1(message);
            void this.adapter.httpApi?.onPanelReport(this.name, this.topic);
            this.restartLoops();
        } else if (topic.endsWith('/tele/STATE')) {
            this.info.tasmota.sts = JSON.parse(message) as Types.TasmotaTeleState;
            await this.library.writeFromJson(
                `panels.${this.name}.info.tasmota.sts`,
                'panel.panels.info.tasmota.sts',
                definition.genericStateObjects,
                this.info.tasmota.sts,
            );
        } else if (topic.endsWith('/tele/SENSOR')) {
            this.info.tasmota.sensors = JSON.parse(message);
            await this.writeInfo();
        } else {
            const command = (
                topic.match(/[0-9a-zA-Z]+?\/[0-9a-zA-Z]+$/g) || []
            )[0] as Types.TasmotaIncomingTopics | null;
            if (command) {
                switch (command) {
                    case 'stat/POWER2': {
                        await this.onRelayState('power2', message === 'ON');
                        break;
                    }
                    case 'stat/POWER1': {
                        await this.onRelayState('power1', message === 'ON');
                        break;
                    }
                    case 'stat/STATUS10': {
                        const data = JSON.parse(message) as Types.STATUS0;
                        this.info.tasmota.sensors = data.StatusSNS;
                        await this.writeInfo();
                        this.log.debug(`Received STATUS10 with sensor data, updated info and states!`);
                        break;
                    }
                    case 'stat/STATUS0': {
                        const data = JSON.parse(message) as Types.STATUS0;
                        if (this.name !== this.library.cleandp(data.StatusNET.Mac, false, true)) {
                            this.log.error(`Receive wrong mac address ${data.StatusNET.Mac}! Update ur config!`);
                        }

                        const o = await this.adapter.getForeignObjectAsync(`system.adapter.${this.adapter.namespace}`);
                        if (o && o.native) {
                            if (this.name == this.library.cleandp(data.StatusNET.Mac, false, true)) {
                                const index = o.native.panels.findIndex((a: any) => a.id === this.name);
                                const ip = data.StatusNET.IPAddress;
                                if (index !== -1 && o.native.panels[index].ip != ip) {
                                    o.native.panels[index].ip = ip;
                                    await this.adapter.setForeignObjectAsync(o._id, o);
                                }
                            }
                        }

                        await this.library.writedp(
                            `panels.${this.name}.info`,
                            undefined,
                            definition.genericStateObjects.panel.panels.info._channel,
                        );
                        await this.library.writedp(
                            `panels.${this.name}.info.status`,
                            message,
                            definition.genericStateObjects.panel.panels.info.status,
                        );
                        this.info.tasmota.mqttClient = data.StatusMQT.MqttClient;
                        this.info.tasmota.net = data.StatusNET;
                        this.info.tasmota.firmwareversion = data.StatusFWR.Version;
                        this.setSafeboot(isSafebootVersion(data.StatusFWR.Version), data.StatusFWR.Version);
                        this.info.tasmota.uptime = data.StatusSTS.Uptime;
                        this.info.tasmota.sts = data.StatusSTS;
                        this.info.tasmota.sensors = data.StatusSNS;
                        await this.writeWifiPowerSave(data);
                        await this.onHttpApi(parseHttpApiStatus(data));
                        void this.adapter.httpApi?.onPanelReport(this.name, this.topic, parseHttpApiStatus(data));
                        await this.setStatus('connected');

                        await this.writeInfo();
                        break;
                    }
                    default: {
                        if (this.adapter.config.debugLogMqtt) {
                            this.log.debug(`Receive other message ${topic} with ${message}`);
                        }
                    }
                }
            }
        }
    };

    sendRules(): void {
        if (this.isVirtual || this.isKnob) {
            // a knob has its watchdog in the firmware and no Tasmota buttons
            return;
        }
        this.rulesBerryWatchdog = hasBerryWatchdog(this.info.nspanel.berryDriverVersion);
        const rule3 = buildRule3(this.topic, this.detach, this.rulesBerryWatchdog);
        this.sendToTasmota(`${this.topic}/cmnd/Rule3`, rule3.rule);
        this.sendToTasmota(`${this.topic}/cmnd/Rule3`, rule3.enable);
    }

    async onStateChange(id: string, state: Types.nsPanelState): Promise<void> {
        if (state.ack) {
            return;
        }
        if (id.split('.')[1] === this.name) {
            const cmd = id.replace(`panels.${this.name}.cmd.`, '');
            switch (cmd) {
                case 'power1': {
                    this.sendToTasmota(`${this.topic}/cmnd/POWER1`, state.val ? 'ON' : 'OFF');
                    break;
                }
                case 'power2': {
                    this.sendToTasmota(`${this.topic}/cmnd/POWER2`, state.val ? 'ON' : 'OFF');
                    break;
                }
                case 'TasmotaRestart': {
                    // a button: every write without ack fires, the value does not matter
                    await this.restartTasmota();
                    await this.library.writedp(
                        `panels.${this.name}.cmd.TasmotaRestart`,
                        false,
                        definition.genericStateObjects.panel.panels.cmd.TasmotaRestart,
                    );
                    break;
                }
                case 'mainNavigationPoint': {
                    const v = state.val;
                    if (typeof v === 'string') {
                        this.navigation.setMainPageByName(v ? v : mainPageName);
                        await this.library.writedp(`panels.${this.name}.cmd.mainNavigationPoint`, v ? v : mainPageName);
                    }
                    break;
                }
                case 'goToNavigationPoint': {
                    if (typeof state.val === 'string') {
                        await this.goToNavigationPointQueue.push(state.val ? String(state.val) : mainPageName);
                    }
                    break;
                }
                case 'screenSaver.timeout': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screenSaverTimeout`,

                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'dim.standby': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/dimStandby`,

                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'dim.active': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/dimActive`,

                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'dim.dayMode': {
                    if (this.dim.schedule) {
                        this.log.warn('Dim schedule is active - User input ignored!');
                    } else {
                        this.dim.dayMode = !!state.val;
                        this.sendDimmode();
                    }
                    await this.library.writedp(
                        `panels.${this.name}.cmd.dim.dayMode`,
                        this.dim.dayMode,
                        definition.genericStateObjects.panel.panels.cmd.dim.dayMode,
                    );
                    break;
                }
                case 'dim.schedule': {
                    this.dim.schedule = !!state.val;

                    if (this.dim.schedule) {
                        this.sendDimmode();
                    }

                    await this.library.writedp(
                        `panels.${this.name}.cmd.dim.schedule`,
                        this.dim.schedule,
                        definition.genericStateObjects.panel.panels.cmd.dim.schedule,
                    );
                    break;
                }
                case 'dim.nightActive': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/dimNightActive`,

                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'dim.nightStandby': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/dimNightStandby`,

                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'dim.nightHourStart': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        if (state.val <= 23 && state.val >= 0 && state.val % 1 === 0) {
                            await this.statesControler.setInternalState(
                                `${this.name}/cmd/dimNightHourStart`,

                                parseInt(String(state.val)),
                                false,
                            );
                        }
                    }
                    break;
                }
                case 'dim.nightHourEnd': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        if (state.val <= 23 && state.val >= 0 && state.val % 1 === 0) {
                            await this.statesControler.setInternalState(
                                `${this.name}/cmd/dimNightHourEnd`,

                                parseInt(String(state.val)),
                                false,
                            );
                        }
                    }
                    break;
                }

                case 'screenSaver.infoIcon': {
                    if (state && state.val != null && typeof state.val === 'string') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screenSaverInfoIcon`,
                            state.val,
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.infoText': {
                    if (state && state.val != null && typeof state.val === 'string' && this.screenSaver) {
                        this.screenSaver.infoText = state.val;
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.infoText`, state.val);
                    }
                    break;
                }
                case 'screenSaver.infoTextFont': {
                    // empty or invalid: the default font, acknowledged with the font used
                    if (state && this.screenSaver) {
                        const font = this.screenSaver.setInfoTextFont(state.val);
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.infoTextFont`, font);
                    }
                    break;
                }
                case 'screenSaver.infoColor': {
                    // empty or invalid: the default color, acknowledged with the color used
                    if (state && this.screenSaver) {
                        const color = this.screenSaver.setInfoColor(state.val);
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.infoColor`, color);
                    }
                    break;
                }
                case 'screenSaver.clockBlink': {
                    if (state && state.val != null) {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screensaverClockBlink`,
                            !!state.val,
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.activate': {
                    // a button: every write without ack fires, the value does not matter
                    await this.activateScreensaver();
                    await this.library.writedp(
                        `panels.${this.name}.cmd.screenSaver.activate`,
                        false,
                        definition.genericStateObjects.panel.panels.cmd.screenSaver.activate,
                    );
                    break;
                }
                case 'knobAcceleration': {
                    if (this.isKnob) {
                        this.knobAcceleration = clampKnobAcceleration(state.val);
                        await this.library.writedp(
                            `panels.${this.name}.cmd.knobAcceleration`,
                            this.knobAcceleration,
                            definition.genericStateObjects.panel.panels.cmd.knobAcceleration,
                        );
                        this.scheduleKnobCfg();
                    }
                    break;
                }
                case 'knobAlarmInput': {
                    if (this.isKnob) {
                        this.knobAlarmInput = parseKnobAlarmInput(state.val);
                        await this.library.writedp(
                            `panels.${this.name}.cmd.knobAlarmInput`,
                            KNOB_CFG_ALARM_INPUT[this.knobAlarmInput],
                            definition.genericStateObjects.panel.panels.cmd.knobAlarmInput,
                        );
                        this.scheduleKnobCfg();
                    }
                    break;
                }
                case 'screenSaver.doubleClick': {
                    if (state && state.val != null) {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screenSaverDoubleClick`,
                            !!state.val,
                            false,
                        );
                    }
                    /* await this.library.writedp(
                        `panels.${this.name}.cmd.screenSaverDoubleClick`,
                        this.screenSaverDoubleClick,
                        genericStateObjects.panel.panels.cmd.screenSaverDoubleClick,
                    );
                    if (!this.screenSaverDoubleClick) {
                        await this.library.writedp(
                            `panels.${this.name}.buttons.screensaverGesture`,
                            0,
                            genericStateObjects.panel.panels.buttons.screensaverGesture,
                        );
                    } */
                    break;
                }
                case 'detachLeft': {
                    await this.statesControler.setInternalState(`${this.name}/cmd/detachLeft`, !!state.val, false);
                    await this.handleButtonsForDetach();
                    break;
                }
                case 'detachRight': {
                    await this.statesControler.setInternalState(`${this.name}/cmd/detachRight`, !!state.val, false);
                    await this.handleButtonsForDetach();
                    break;
                }

                case 'buttons.left': {
                    await this.onDetachButtonEvent('left', true);
                    await this.library.writedp(
                        `panels.${this.name}.cmd.buttons.left`,
                        false,
                        definition.genericStateObjects.panel.panels.cmd.buttons.left,
                    );
                    break;
                }
                case 'buttons.right': {
                    await this.onDetachButtonEvent('right', true);
                    await this.library.writedp(
                        `panels.${this.name}.cmd.buttons.right`,
                        false,
                        definition.genericStateObjects.panel.panels.cmd.buttons.right,
                    );
                    break;
                }
                case 'screenSaver.layout': {
                    if (typeof state.val === 'number' && globals.isScreenSaverModeAsNumber(state.val)) {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screenSaverLayout`,
                            state.val,
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.rotationTime': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screenSaverRotationTime`,
                            parseInt(String(state.val)),
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.activateNotification': {
                    if (state && state.val != null) {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screensaverActivateNotification`,
                            !!state.val,
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.headingNotification': {
                    if (state && state.val != null && typeof state.val === 'string') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screensaverHeadingNotification`,
                            String(state.val),
                            false,
                        );
                    }
                    break;
                }
                case 'screenSaver.textNotification': {
                    if (state && state.val != null && typeof state.val === 'string') {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/screensaverTextNotification`,
                            String(state.val),
                            false,
                        );
                    }
                    break;
                }
                /* case 'hideCards': {
                    if (state && state.val != null) {
                        this.hideCards = !!state.val;
                        await this.library.writedp(
                            `panels.${this.name}.cmd.hideCards`,
                            this.hideCards,
                            definition.genericStateObjects.panel.panels.cmd.hideCards,
                        );
                    }
                    break;
                } */
                case 'hideCards': {
                    if (state && state.val != null) {
                        await this.statesControler.setInternalState(`${this.name}/cmd/hideCards`, !!state.val, false);
                    }
                    break;
                }
                case 'buzzer': {
                    if (state && state.val != null && typeof state.val === 'string' && state.val.trim()) {
                        this.sendToTasmota(`${this.topic}/cmnd/Buzzer`, state.val.trim());
                        await this.statesControler.setInternalState(`${this.name}/cmd/buzzer`, '', true);
                    }
                    break;
                }
                case 'pagePopup.activate': {
                    const global = this.library.readdb(`panels.${this.name}.cmd.pagePopup.global`)?.val;
                    const details: pages.PagePopupDataDetails = {
                        id: (this.library.readdb(`panels.${this.name}.cmd.pagePopup.id`)?.val as string) || '',
                        priority: this.library.readdb(`panels.${this.name}.cmd.pagePopup.priority`)?.val as number,
                        global: !!global,
                        type:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.type`)?.val as string as any) ||
                            'information',
                        headline:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.headline`)?.val as string) || '',
                        headlineFont: adminShareConfig.headlineFontOf(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.headlineFont`)?.val,
                        ),
                        text: (this.library.readdb(`panels.${this.name}.cmd.pagePopup.text`)?.val as string) || '',
                        buttonLeft:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.buttonLeft`)?.val as string) || '',
                        buttonMid:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.buttonMid`)?.val as string) || '',
                        buttonRight:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.buttonRight`)?.val as string) || '',
                        colorHeadline: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.colorHeadline`)?.val || '#FFFFFF',
                        ),
                        colorText: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.colorText`)?.val || '#FFFFFF',
                        ),
                        colorButtonLeft: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.colorButtonLeft`)?.val || '#FFFFFF',
                        ),
                        colorButtonMid: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.colorButtonMid`)?.val || '#FFFFFF',
                        ),
                        colorButtonRight: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.colorButtonRight`)?.val || '#FFFFFF',
                        ),
                        icon:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.icon`)?.val as AllIcons) ||
                            undefined,
                        textSize: String(this.library.readdb(`panels.${this.name}.cmd.pagePopup.textSize`)?.val ?? 3),
                        largeIcon: this.library.readdb(`panels.${this.name}.cmd.pagePopup.largeIcon`)?.val === true,
                        buttonLeftIcon:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.buttonLeftIcon`)?.val as string) ||
                            undefined,
                        buttonRightIcon:
                            (this.library.readdb(`panels.${this.name}.cmd.pagePopup.buttonRightIcon`)?.val as string) ||
                            undefined,
                        iconColor: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.iconColor`)?.val || '#FFFFFF',
                        ),
                        // no default: empty = no blinking
                        iconBlinkColor: getRGBFromValue(
                            this.library.readdb(`panels.${this.name}.cmd.pagePopup.iconBlinkColor`)?.val,
                        ),
                        signal: this.library.readdb(`panels.${this.name}.cmd.pagePopup.signal`)?.val === true,
                        blink: this.library.readdb(`panels.${this.name}.cmd.pagePopup.blink`)?.val === true,
                        // no defaults: empty = the ones of popupNotify4
                        color1: getRGBFromValue(this.library.readdb(`panels.${this.name}.cmd.pagePopup.color1`)?.val),
                        color2: getRGBFromValue(this.library.readdb(`panels.${this.name}.cmd.pagePopup.color2`)?.val),
                        alwaysOn: !!(this.library.readdb(`panels.${this.name}.cmd.pagePopup.alwaysOn`)?.val ?? true),
                        buzzer: !!(this.library.readdb(`panels.${this.name}.cmd.pagePopup.buzzer`)?.val ?? false),
                    };
                    let panels: Panel[] = [this];
                    if (global) {
                        panels = this.controller.panels;
                    }
                    for (const panel of panels) {
                        await this.statesControler.setInternalState(
                            `${panel.name}/cmd/popupNotificationCustom`,
                            JSON.stringify(details),
                            false,
                        );
                    }
                    await this.library.writedp(
                        `panels.${this.name}.cmd.pagePopup.activate`,
                        false,
                        definition.genericStateObjects.panel.panels.cmd.pagePopup.activate,
                    );
                    break;
                }
                case 'isBuzzerAllowed': {
                    if (state && state.val != null) {
                        await this.statesControler.setInternalState(
                            `${this.name}/cmd/isBuzzerAllowed`,
                            !!state.val,
                            false,
                        );
                    }
                    break;
                }
                case 'httpApi': {
                    await this.switchHttpApi(!!state.val);
                    break;
                }
                case 'wifiPowerSave': {
                    this.sendWifiPowerSave(!!state.val);
                    break;
                }
                case 'tempOffset': {
                    if (state && state.val != null && typeof state.val === 'number') {
                        state.val = Math.max(-12.6, Math.min(12.6, state.val));
                        this.sendtempOffsetToPanel(state.val);
                        this.sendToTasmota(`${this.topic}/cmnd/STATUS`, '10');
                    }
                    break;
                }
            }
        }
    }

    /**
     * timeout screensaver after sec
     *
     * For the popup of an item as a page (`popupPage`) the timeout of the HMI stays off, it would press X: the page counts
     * itself. A knob tells its timeout also there.
     *
     * @param sec seconds for timeout
     * @param page the page it is for, default the one shown - at a start it is not the active one yet
     */
    sendScreensaverTimeout(sec: number, page: BaseTriggeredPage | undefined = this._activePage): void {
        if (this.unload) {
            return;
        }
        if (page instanceof PagePopupItem && !this.isKnob) {
            page.startIdle(sec);
            sec = 0;
        }
        this.log.debug(`Set screeensaver timeout to ${sec}s.`);
        this.sendToPanel(`timeout~${sec}`, false);
    }

    /** the row of the panel table of the instance, a clone uses the one of its hardware panel */
    private get panelTableEntry(): ioBroker.AdapterConfig['panels'][number] | undefined {
        const topic = this.options.sourceTopic ?? this.topic;
        return this.adapter.config.panels.find(p => p && p.topic === topic);
    }

    /** NSKnob: how it draws its screensaver (`knob.screensaver` of the panel table), `ring` for every other panel */
    get knobSaverKind(): KnobSaverKind {
        return this.isKnob ? knobPanelConfig(this.panelTableEntry?.knob).screensaver : 'ring';
    }

    /** Sends the settings of a NSKnob (`knobCfg`), before the first page of a startup - nothing to any other panel */
    private sendKnobCfg(): void {
        if (!this.isKnob) {
            return;
        }
        const entry = this.panelTableEntry;
        const images = this.adapter.knobImages;
        const imageBase = this.isVirtual
            ? images
                ? KNOB_WEB_IMAGE_BASE
                : ''
            : (images?.baseUrl(this.info.tasmota.net.IPAddress || entry?.ip) ?? '');
        this.sendToPanel(
            knobCfgPayload(
                knobPanelConfig(entry?.knob),
                imageBase,
                knobTexts(this.library.getLocalLanguage()),
                this.knobAcceleration,
                this.knobAlarmInput,
            ),
            false,
        );
    }

    /**
     * A setting of the knob changed while it runs: sends `knobCfg` again, with all fields - the knob only takes the
     * values, page and popup stay. The message goes out {@link KNOB_CFG_DELAY} ms after the first change with the
     * values of then, so a dragged slider does not flood the knob and its last value always arrives.
     */
    private scheduleKnobCfg(): void {
        if (!this.isKnob || this.knobCfgTimeout || this.unload) {
            return;
        }
        this.knobCfgTimeout = this.adapter.setTimeout(() => {
            this.knobCfgTimeout = undefined;
            // a knob that is not there gets the settings with its next start
            if (!this.unload && this.isOnline && this.initDone) {
                this.sendKnobCfg();
            }
        }, KNOB_CFG_DELAY);
    }

    sendDimmode(): void {
        const hour = new Date().getHours();
        const oldDayMode = this.dim.dayMode;
        if (this.dim.schedule) {
            if (this.dim.nightHourStart > this.dim.nightHourEnd) {
                if (hour >= this.dim.nightHourStart || hour < this.dim.nightHourEnd) {
                    this.dim.dayMode = false;
                } else {
                    this.dim.dayMode = true;
                }
            } else {
                if (hour >= this.dim.nightHourStart && hour < this.dim.nightHourEnd) {
                    this.dim.dayMode = false;
                } else {
                    this.dim.dayMode = true;
                }
            }
        }
        let cmd = `${Color.rgb_dec565(Color.Black)}~${Color.rgb_dec565(Color.foreground as RGB)}`;
        this.log.debug(
            `set color to RGB ${JSON.stringify(Color.foreground)} -> ${Color.rgb_dec565(Color.foreground as RGB)}`,
        );
        if (this.dim.dayMode) {
            cmd = `dimmode~${this.dim.standby}~${this.dim.active}~${cmd}`;
        } else {
            cmd = `dimmode~${this.dim.nightStandby}~${this.dim.nightActive}~${cmd}`;
        }
        if (this.dim.dayMode !== oldDayMode) {
            void this.library.writedp(
                `panels.${this.name}.cmd.dim.dayMode`,
                this.dim.dayMode,
                definition.genericStateObjects.panel.panels.cmd.dim.dayMode,
            );
        }
        if (this.unload) {
            return;
        }
        this.sendToPanel(cmd, false);
    }

    /** True once the controller has created the panel completely, see {@link markInitDone} */
    get initDone(): boolean {
        return this._initDone;
    }

    /**
     * Called by the controller when the panel is created completely. A startup event that arrived before
     * (the display restarted while the adapter was still creating its panels) is handled now - exactly once.
     * Without one the loop offers `pageType~pageStartup` right away.
     */
    markInitDone(): void {
        if (this._initDone) {
            return;
        }
        this._initDone = true;
        const pending = this.pendingStartup;
        this.pendingStartup = null;
        if (this.unload || this.adapter.unload) {
            return;
        }
        if (pending) {
            this.runStartup(pending).catch((e: unknown) => {
                this.log.error(`Startup after init failed: ${String(e)}`);
            });
            return;
        }
        this.restartLoops();
    }

    /**
     * Handles a startup event: a web panel one after the other, a hardware panel directly (its repeats are
     * dropped while a startup runs and by blockStartup, see handleStartup).
     *
     * @param event the startup event
     * @returns resolves when the startup is done
     */
    private async runStartup(event: Types.IncomingEvent): Promise<void> {
        if (this.isVirtual) {
            await this.handleVirtualStartup(event);
        } else {
            await this.handleStartup(event);
        }
    }

    restartLoops(): void {
        if (this.loopTimeout) {
            this.adapter.clearTimeout(this.loopTimeout);
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.loopTimeout = this.adapter.setTimeout(() => {
            this.loop();
        }, 200);
    }

    loop(): void {
        this.pages = this.pages.filter(a => a && !a.unload);
        let t = Math.random() * 30_000 + 10_000;
        if (!this.isOnline) {
            t = 5000;
            if (!this.flashing) {
                this.panelSend.resetMessageDB();
                // before initDone a startup event could not be handled - markInitDone offers the page
                if (this.initDone) {
                    this.offerStartupPage();
                }
            }
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.checkDisplayNotAnswering();
        // offline: offer `pageType~pageStartup` every 5 s until the panel answers with its startup event
        // (a web panel has no Tasmota rule that repeats the startup page); a channel that knows nobody can
        // receive (web panel without a browser) gets no offer, its next browser sends the startup event itself,
        // and neither does a Tasmota in safeboot, which knows no command;
        // online: tidy the pages now and then
        this.loopTimeout = this.adapter.setTimeout(() => {
            this.loop();
        }, t);
    }

    /** Offers `pageType~pageStartup` to a panel that can receive it */
    private offerStartupPage(): void {
        if (this.channel.hasReceiver?.() !== false && !this.info.tasmota.safeboot) {
            this.sendToPanel('pageType~pageStartup', false, true, { retain: true });
        }
    }

    /**
     * `tele/INFO1` tells the running firmware after every Tasmota start, also in safeboot.
     *
     * @param message raw payload
     */
    private async handleInfo1(message: string): Promise<void> {
        const version = parseInfo1Version(message);
        if (version !== null && this.setSafeboot(isSafebootVersion(version), version)) {
            await this.writeInfo();
        }
    }

    /**
     * Keeps track of the safeboot image: warns once when the panel enters it and stops everything that
     * needs the normal firmware. `loop()` offers the startup page again as soon as the flag is gone.
     *
     * @param safeboot true if the safeboot image is running
     * @param version firmware version as reported by Tasmota, for the warning
     * @returns true if the state changed
     */
    private setSafeboot(safeboot: boolean, version: string): boolean {
        if (safeboot === this.info.tasmota.safeboot) {
            return false;
        }
        this.info.tasmota.safeboot = safeboot;
        if (safeboot) {
            this.log.warn(buildSafebootMessage(this.topic, version));
            this.resetDisplayDiagnosis();
            this.isOnline = false;
        } else {
            this.log.info('Tasmota left safeboot');
        }
        return true;
    }

    /**
     * Called by the loop: if a hardware panel has been offered `pageType~pageStartup` for
     * {@link DISPLAY_DIAGNOSIS_DELAY_MS} without a startup event, ask Tasmota for `Module` and
     * `Gpio 255` to find out why the display does not answer.
     */
    private checkDisplayNotAnswering(): void {
        const now = Date.now();
        if (this.isOnline || this.flashing || !this.initDone || this.isVirtual || this.info.tasmota.safeboot) {
            // flashing: the display is busy, safeboot: Tasmota knows no command - count again afterwards
            this.displayOfflineSinceTs = 0;
            return;
        }
        if (this.isKnob || isEmulatorDriverVersion(this.info.nspanel.berryDriverVersion)) {
            // emulator - no real display behind it; knob - the diagnosis explains the template of the NSPanel
            return;
        }
        if (this.displayOfflineSinceTs === 0) {
            this.displayOfflineSinceTs = now;
            return;
        }
        const diag = this.displayDiagnosis;
        if (
            diag.reported ||
            diag.answers ||
            now - this.displayOfflineSinceTs < DISPLAY_DIAGNOSIS_DELAY_MS ||
            now - diag.lastQueryTs < DISPLAY_DIAGNOSIS_RETRY_MS
        ) {
            return;
        }
        diag.lastQueryTs = now;
        diag.answers = {};
        this.log.debug('Display does not answer - query Module and Gpio from tasmota');
        this.sendToTasmota(`${this.topic}/cmnd/Module`, '');
        this.sendToTasmota(`${this.topic}/cmnd/Gpio`, '255');
        diag.timeout = this.adapter.setTimeout(() => {
            diag.timeout = undefined;
            this.finishDisplayDiagnosis();
        }, DISPLAY_DIAGNOSIS_ANSWER_TIMEOUT_MS);
    }

    /**
     * Collects the answers to `Module` and `Gpio 255` while a diagnosis is running.
     *
     * @param msg parsed `stat/RESULT` payload
     * @returns true if the payload was an answer of the diagnosis
     */
    private handleDisplayDiagnosisAnswer(msg: unknown): boolean {
        const answers = this.displayDiagnosis.answers;
        if (!answers) {
            return false;
        }
        const module = parseModuleAnswer(msg);
        const gpio4 = parseGpio4Answer(msg);
        if (!module && !gpio4) {
            // a split `Gpio 255` answer without GPIO4 still belongs to the diagnosis
            return typeof msg === 'object' && msg !== null && Object.keys(msg).some(k => /^GPIO\d+$/.test(k));
        }
        if (module) {
            answers.module = module;
        }
        if (gpio4) {
            answers.gpio4 = gpio4;
        }
        if (answers.module && answers.gpio4) {
            this.finishDisplayDiagnosis();
        }
        return true;
    }

    /** Evaluates the collected answers and logs the result once */
    private finishDisplayDiagnosis(): void {
        const diag = this.displayDiagnosis;
        if (diag.timeout) {
            this.adapter.clearTimeout(diag.timeout);
            diag.timeout = undefined;
        }
        const answers = diag.answers;
        diag.answers = undefined;
        if (!answers || this.isOnline || this.unload || this.adapter.unload) {
            return;
        }
        const result = evaluateDisplayDiagnosis(answers);
        const seconds = Math.round((Date.now() - this.displayOfflineSinceTs) / 1000);
        const text = buildDisplayDiagnosisMessage(result, this.topic, seconds);
        if (!text) {
            this.log.debug('No answer from tasmota to Module/Gpio - tasmota seems to be offline');
            return;
        }
        diag.reported = true;
        if (result.result === 'misconfigured') {
            this.log.error(text);
        } else {
            this.log.warn(text);
        }
    }

    /** Forgets a running or reported diagnosis - the display answered */
    private resetDisplayDiagnosis(): void {
        const diag = this.displayDiagnosis;
        if (diag.timeout) {
            this.adapter.clearTimeout(diag.timeout);
        }
        this.displayDiagnosis = { reported: false, lastQueryTs: 0, timeout: undefined, answers: undefined };
        this.displayOfflineSinceTs = 0;
    }

    /** @returns true for a panel with a real Tasmota: no web panel, no clone, no emulator */
    private hasTasmotaWifi(): boolean {
        return !this.isVirtual && !this.isClone && !isEmulatorDriverVersion(this.info.nspanel.berryDriverVersion);
    }

    /**
     * Writes the WiFi power saving of Tasmota (SetOption127 0 = on) from a `STATUS0` answer to
     * `cmd.wifiPowerSave` (ack) and keeps the `Sleep` value for switching it. The setting lives in Tasmota,
     * the adapter only mirrors it.
     *
     * @param status parsed `STATUS0`
     */
    private async writeWifiPowerSave(status: unknown): Promise<void> {
        if (!this.hasTasmotaWifi()) {
            return;
        }
        const { wifiPowerSave, sleep } = parseTasmotaWifiSleep(status);
        this.tasmotaSleep = sleep;
        if (wifiPowerSave === undefined) {
            return;
        }
        await this.library.writedp(
            `panels.${this.name}.cmd.wifiPowerSave`,
            wifiPowerSave,
            definition.genericStateObjects.panel.panels.cmd.wifiPowerSave,
        );
    }

    /**
     * Switches the WiFi power saving of Tasmota on (SetOption127 0) or off (SetOption127 1). Only the `Sleep`
     * command makes Tasmota apply the option at once, so it follows with the unchanged current value.
     * Afterwards `STATUS0` is requested, it writes the real state of the device back to the state.
     *
     * @param powerSave true = power saving on, false = off
     */
    private sendWifiPowerSave(powerSave: boolean): void {
        if (!this.hasTasmotaWifi()) {
            return;
        }
        if (this.tasmotaSleep === undefined) {
            this.log.warn('WiFi power saving not switched: the Sleep value of Tasmota is not known yet');
            return;
        }
        this.log.debug(
            `switching WiFi power saving ${powerSave ? 'on' : 'off'} (Sleep ${this.tasmotaSleep} stays unchanged)`,
        );
        this.sendToTasmota(`${this.topic}/cmnd/Backlog`, getWifiPowerSaveBacklog(powerSave, this.tasmotaSleep));
        this.adapter.setTimeout(() => {
            if (!this.unload && !this.adapter.unload) {
                this.requestStatusTasmota();
            }
        }, 1500);
    }

    /**
     * Keeps the HTTP API of Tasmota (SetOption128) as the device reported it: `cmd.httpApi` (ack) and the switch on the
     * service page. The setting lives in Tasmota, the adapter only mirrors it.
     *
     * @param on reported state, undefined = the message does not tell it
     */
    private async onHttpApi(on: boolean | undefined): Promise<void> {
        if (on === undefined || !this.hasTasmotaWifi()) {
            return;
        }
        this.httpApi = on;
        await this.library.writedp(
            `panels.${this.name}.cmd.httpApi`,
            on,
            definition.genericStateObjects.panel.panels.cmd.httpApi,
        );
        await this.statesControler.setInternalState(`${this.name}/cmd/httpApi`, on, true);
    }

    /**
     * Switches the HTTP API of Tasmota on or off, it takes effect at once. The answer of Tasmota writes the state.
     *
     * @param on true = SetOption128 1, false = SetOption128 0
     */
    private async switchHttpApi(on: boolean): Promise<void> {
        if (!this.hasTasmotaWifi()) {
            return;
        }
        // the user decides: a process that switched it on for a while restores nothing any more
        await this.adapter.httpApi?.cancel(this.name);
        this.log.debug(`switching the HTTP API ${on ? 'on' : 'off'}`);
        this.sendToTasmota(`${this.topic}/cmnd/SetOption128`, on ? '1' : '0');
    }

    /**
     * The service page with the switch of the HTTP API was opened: asks Tasmota for the state, somebody may have changed
     * it in the console. A web clone asks through its hardware panel.
     *
     * @param page the page shown now
     */
    private refreshHttpApi(page: Page | undefined): void {
        if (page?.name !== systemOptionPageName) {
            return;
        }
        const panel = this.isClone ? this.controller.panels.find(p => p.name === this.name && !p.isVirtual) : this;
        if (panel?.hasTasmotaWifi()) {
            panel.sendToTasmota(`${panel.topic}/cmnd/SetOption128`, '');
        }
    }

    requestStatusTasmota(): void {
        this.sendToTasmota(`${this.topic}/cmnd/STATUS0`, '');
    }

    /**
     * Called when the panel is set offline because the display stopped acknowledging messages.
     * If the display reported a serial buffer overflow (0x24) shortly before, only a tasmota restart
     * gets it back - so trigger one (at most every 2 minutes).
     *
     * @returns true if a restart was triggered
     */
    handleLostMessages(): boolean {
        const now = Date.now();
        if (this.unload || this.adapter.unload || this.flashing || this.isVirtual) {
            return false;
        }
        if (now - this.nextionBufferOverflowTs > 120_000) {
            return false;
        }
        if (now - this.lastAutoRestartTs < 120_000) {
            this.log.debug('Buffer overflow persists but last automatic restart was less than 2 minutes ago - skip');
            return false;
        }
        this.lastAutoRestartTs = now;
        this.nextionBufferOverflowTs = 0;
        this.log.warn('Display buffer overflow (0x24) and no acknowledgement from the panel - restarting tasmota!');
        this.sendToTasmota(`${this.topic}/cmnd/Restart`, '1');
        return true;
    }

    async delete(): Promise<void> {
        if (this.knobCfgTimeout) {
            this.adapter.clearTimeout(this.knobCfgTimeout);
            this.knobCfgTimeout = undefined;
        }
        this.unload = true;
        this.sendToPanel('pageType~pageStartup', false, true, { retain: true });
        for (const button of ['left', 'right'] as const) {
            if (this.buttonBackFlipTimeout[button]) {
                this.adapter.clearTimeout(this.buttonBackFlipTimeout[button]);
            }
        }
        this.doublePress.clear();
        if (this.blockStartup) {
            this.adapter.clearTimeout(this.blockStartup);
            this.blockStartup = null;
        }
        this.hardwareStartupRunning = false;
        this.resetDisplayDiagnosis();
        this.log.info('Goint offline because delete panel!');
        this.isOnline = false;
        await this.setStatus('offline');
        if (this.loopTimeout) {
            this.adapter.clearTimeout(this.loopTimeout);
        }
        if (!this.isClone) {
            await writePanelOnline(this.library, `panels.${this.name}.info`, false);
        }
        await this.navigation.delete();
        await this.screenSaver?.delete();
        this.screenSaver = undefined;
        for (const a of this.pages) {
            if (a) {
                await a.delete();
            }
        }
        await this.panelSend.delete();
        this.channel.removeByFunction(this.onMessage);
        await this.statesControler.deletePageLoop(this.onInternalCommand);
        this.persistentPageItems = {};
        this.pages = [];
        this._activePage = undefined;
        this.data = {};
        await super.delete();
    }

    /**
     * @param itemId id of a page item
     * @returns where items with this id lie on this panel
     */
    findPageItemsById(itemId: string): { page: Page; index: number }[] {
        return this.pages.flatMap(page => (page ? page.itemIndexesOfId(itemId).map(index => ({ page, index })) : []));
    }
    getPagebyUniqueID(uniqueID: string): Page | null {
        if (!uniqueID) {
            return null;
        }
        const index = this.pages.findIndex(a => a && a.name && a.name === uniqueID);
        return this.pages[index] ?? null;
    }
    getPageIndexbyUniqueID(uniqueID: string): number {
        if (!uniqueID) {
            return -1;
        }
        return this.pages.findIndex(a => a && a.name && a.name === uniqueID);
    }

    /** available firmware of a NSKnob, from the versions json */
    private get knobFirmware(): KnobFirmware {
        return getKnobFirmware(
            this.controller.globalPanelInfo.availableTftFirmwareVersion,
            this.adapter.config.useBetaTFT === true,
        );
    }

    /** available Tasmota version of this panel - a NSKnob has an image of its own */
    get tasmotaOnlineVersion(): string {
        return this.isKnob
            ? this.knobFirmware.tasmota
            : this.controller.globalPanelInfo.availableTasmotaFirmwareVersion;
    }

    async writeInfo(): Promise<void> {
        if (this.isVirtual) {
            // a web panel has no firmware to update
            this.info.nspanel.onlineVersion = this.info.nspanel.displayVersion;
        }
        if (this.isClone) {
            // info.* belongs to the hardware panel
            return;
        }
        if (this.isVirtual) {
            // a web panel has no Tasmota - only the nspanel and internal part is written
            const { tasmota: _tasmota, ...info } = this.info;
            await this.library.writeFromJson(
                `panels.${this.name}.info`,
                'panel.panels.info',
                structuredClone(definition.genericStateObjects),
                info,
            );
            return;
        }
        this.info.tasmota.onlineVersion = this.tasmotaOnlineVersion;
        if (this.isKnob) {
            this.info.nspanel.onlineVersion = this.knobFirmware.knob;
        } else {
            const modelSuffix = this.info.nspanel.model == 'eu' ? '' : `-${this.info.nspanel.model}`;
            const key = this.adapter.config.useBetaTFT ? `tft${modelSuffix}-beta` : `tft${modelSuffix}`;
            this.info.nspanel.onlineVersion = this.controller.globalPanelInfo.availableTftFirmwareVersion[key];
        }

        const def = structuredClone(definition.genericStateObjects);
        if (this.info.tasmota.sensors?.TempUnit === 'F') {
            def.panel.panels.info.tasmota.sensors.ANALOG.Temperature1.common.unit = '°F';
        } else {
            def.panel.panels.info.tasmota.sensors.ANALOG.Temperature1.common.unit = '°C';
        }
        await this.library.writeFromJson(`panels.${this.name}.info`, 'panel.panels.info', def, this.info);
    }
    /**
     * Startup events of a web panel run one after the other. A browser sends `event,startup` after its
     * hello and again for every `pageType~pageStartup` it gets (the offer of the loop), so two of them
     * arrive almost together on the first connection. Running both at once let the second one write
     * states the first one had not created yet. A startup that arrives while one runs is done once
     * more afterwards (the browser may show the startup page again), further ones collapse into it.
     *
     * @param event the startup event
     * @returns resolves when this startup (and a repeat requested meanwhile) is done
     */
    private async handleVirtualStartup(event: Types.IncomingEvent): Promise<void> {
        if (this.startupInProgress) {
            this.startupRepeat = event;
            return this.startupInProgress;
        }
        const run = async (): Promise<void> => {
            try {
                let next: Types.IncomingEvent | null = event;
                while (next) {
                    this.startupRepeat = null;
                    await this.handleStartup(next);
                    next = this.startupRepeat;
                }
            } finally {
                this.startupInProgress = null;
                this.startupRepeat = null;
            }
        };
        this.startupInProgress = run();
        return this.startupInProgress;
    }

    /**
     * The startup event: the display (or browser) shows the startup page and waits for its first page.
     *
     * A display repeats the startup event every few seconds while it shows the startup page - only the first
     * one counts. For a hardware panel a startup event is dropped
     * - while a startup runs (with many panels the adapter start can take longer than 10 s, the running
     *   startup sends the first page anyway; this includes a startup remembered before initDone that
     *   {@link markInitDone} runs through {@link runStartup}) and
     * - for 10 s after the end of the last startup (the display may still send repeats it queued before it
     *   got its page). The 10 s also start when the startup begins, as before.
     *
     * Every way out of a startup (model mismatch, unload, no start page, an error) clears the running flag
     * and arms the 10 s block again (not on unload). A browser reloads at will, so a web panel takes every
     * startup event (the page is rendered again) - one after the other, see handleVirtualStartup.
     *
     * @param event the startup event
     */
    private async handleStartup(event: Types.IncomingEvent): Promise<void> {
        if (this.isVirtual) {
            if (this.blockStartup) {
                this.adapter.clearTimeout(this.blockStartup);
                this.blockStartup = null;
            }
            if (this.unload || this.adapter.unload) {
                return;
            }
            this.armBlockStartup();
            await this.doStartup(event);
            return;
        }
        if (this.blockStartup || this.hardwareStartupRunning) {
            return;
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.hardwareStartupRunning = true;
        this.armBlockStartup();
        try {
            await this.doStartup(event);
        } finally {
            this.hardwareStartupRunning = false;
            if (!this.unload && !this.adapter.unload) {
                this.armBlockStartup();
            }
        }
    }

    /** (Re)starts the 10 s block for repeated startup events of a hardware panel, see handleStartup */
    private armBlockStartup(): void {
        if (this.blockStartup) {
            this.adapter.clearTimeout(this.blockStartup);
        }
        this.blockStartup = this.adapter.setTimeout(() => {
            this.blockStartup = null;
        }, 10_000);
    }

    /**
     * The work of a startup, gated by {@link handleStartup}.
     *
     * @param event the startup event
     */
    private async doStartup(event: Types.IncomingEvent): Promise<void> {
        this.resetDisplayDiagnosis();
        // a display only answers through the normal firmware, in case its INFO1 got lost
        this.setSafeboot(false, '');
        // before anything is queued: the ack of an offered startup page must not drop the messages of this startup
        this.panelSend.onStartupAccepted();
        this.isOnline = true;
        // the display runs its normal firmware again: a flash that never started (e.g. download
        // error) must not leave firmwareUpdate below 100, else onMqttConnect never restarts the panel
        if (!this.isClone) {
            const fwState = this.library.readdb(`panels.${this.name}.info.nspanel.firmwareUpdate`);
            if (fwState && typeof fwState.val === 'number' && fwState.val < 100) {
                this.flashing = false;
                await this.library.writedp(
                    `panels.${this.name}.info.nspanel.firmwareUpdate`,
                    100,
                    definition.genericStateObjects.panel.panels.info.nspanel.firmwareUpdate,
                );
            }
        }
        this.info.nspanel.displayVersion = event.opt;
        if (this.isVirtual) {
            // no Tasmota status will ever arrive - the startup event is the connection
            await this.setStatus('connected');
        } else if (this.info.nspanel.model !== event.action) {
            this.log.error(
                `Model missmatch! Config model is ${this.info.nspanel.model} but panel send ${event.action}. Check your config!`,
            );
            await this.controller.removePanel(this);
            await this.setStatus('error');
            return;
        }

        if (!this.isVirtual) {
            this.requestStatusTasmota();
            this.sendToTasmota(`${this.topic}/cmnd/POWER1`, '');
            this.sendToTasmota(`${this.topic}/cmnd/POWER2`, '');
            if (!this.isKnob) {
                this.sendToTasmota(`${this.topic}/cmnd/GetDriverVersion`, '');
            }
            this.sendRules();
            // the answers from tasmota (STATUS0, STATUS10, SENSOR, nlui_driver_version, POWER) write their info
            // themselves when they arrive (writeInfo or their own state), so we don't wait for them here -
            // 1 ms only gives the event loop some air
            await this.adapter.delay(1);
        }
        await this.writeInfo();

        this.sendDimmode();
        this.sendKnobCfg();

        this.navigation.resetPosition(true);
        if (this.isKnob) {
            // a knob gets the pages of the level as a list in front of its first page
            await this.navigation.preparePageList();
        }

        const start = this.navigation.getCurrentMainPage();
        if (start === undefined) {
            this.log.error('No start page defined!');
            return;
        }
        if (this._activePage) {
            await this._activePage.setVisibility(false);
        }

        // set last card to nothing, else the card will not be loaded if it is the same as the last one
        this.lastCard = '';
        this.lastTypePage = undefined;
        await start.setVisibility(true);
        // too be sure, that the page is set correctly
        this._activePage = start;

        if (this.screenSaver) {
            this.screenSaver.pageItems = await this.screenSaver.createPageItems(this.screenSaver.pageItemConfig);
            await this.screenSaver.HandleDate();
            await this.screenSaver.HandleTime();
        }

        // a knob with the screensaver by hand only stays on its start page
        const staysOnPage = this.isKnob && knobPanelConfig(this.panelTableEntry?.knob).manualScreensaver;
        if (start.alwaysOn === 'none' && !staysOnPage) {
            this.sendScreensaverTimeout(2);
        }
        await this.setStatus('online');
        this.log.info('Panel startup finished!');
    }

    /**
     *  Handle incoming messages from panel
     *
     * @param event incoming event...
     * @returns void
     */
    async HandleIncomingMessage(event: Types.IncomingEvent): Promise<void> {
        if (!event.method) {
            return;
        }
        if (this._activePage && this._activePage.card !== 'cardAlarm' && this.adapter.config.debugLogMqtt) {
            this.log.debug(`Receive message:${JSON.stringify(event)}`);
        }
        if (!this.screenSaver) {
            return;
        }
        // offline only the startup event counts. The display acks (`ack`, `renderCurrentPage`) answer the
        // offered `pageType~pageStartup` - they go to the send queue and must not restart the loop, else
        // the loop offers the startup page again at once and the display restarts its startup animation
        if (
            this.isOnline === false &&
            event.method !== 'startup' &&
            event.method !== 'ack' &&
            event.method !== 'renderCurrentPage'
        ) {
            void this.restartLoops();
            return;
        }

        if (this._activePage instanceof PagePopupItem && USER_EVENT_METHODS.has(event.method)) {
            this._activePage.onUserInput();
        }

        switch (event.method) {
            case 'startup': {
                // a restarted display may run another TFT - it shows the ack mode again with its first renderCurrentPage
                this.panelSend.displayAck = false;
                await this.setStandby(false);
                if (!this.initDone) {
                    // the panel is still being created: remember only the latest, markInitDone handles it
                    this.pendingStartup = event;
                    return;
                }
                await this.runStartup(event);
                break;
            }
            case 'sleepReached': {
                await this.showScreensaverNow();
                break;
            }
            case 'standby': {
                // a screensaver reached its standby brightness (TFT 6.4.0, web panel): `event,standby,<page>,1,<brightness>`
                if (this.isKnob && event.action === '1') {
                    this.screenSaver?.endWakeTapRun();
                }
                await this.setStandby(event.action === '1');
                break;
            }
            case 'pageOpenDetail': {
                await this.setActivePage(false);
                await this.getActivePage().onPopupRequest(
                    event.id,
                    event.popup as Types.PopupType,
                    event.action,
                    event.opt,
                    event,
                );
                break;
            }
            case 'buttonPress3':
            case 'buttonPress2': {
                // every touch of the screensaver wakes the display: the background (`screensaver,bExit`) as well as an
                // indicator, the info icon or a weather entry - these come with the screensaver as the active page
                // (`<page>?<n>,button,<taps>`, `bInfo,button,<taps>`), also as a long press (buttonPress3). Each of
                // these presses takes a shown notification away like `bExit` (Screensaver.onNotifyPress).
                if (event.id == 'screensaver' || this._activePage === this.screenSaver) {
                    await this.setStandby(false);
                }
                if (event.id == 'screensaver') {
                    await this.onScreensaverTouch(event);
                } else if (event.action === 'bExit') {
                    if (event.id !== 'popupNotify' && event.id !== POPUP_NOTIFY3 && event.id !== POPUP_NOTIFY4) {
                        if (this._activePage instanceof PagePopupItem && this._activePage.isOwnPopup(event.id)) {
                            await this.leavePopupPage(this._activePage);
                        } else {
                            await this.setActivePage(true);
                        }
                    } else {
                        const currentPage = this.getActivePage();
                        if ('startReminder' in currentPage && typeof currentPage.startReminder === 'function') {
                            (currentPage as PagePopup).startReminder();
                        }
                        const page = currentPage.getLastPage();
                        if (page) {
                            currentPage.removeLastPage(page);
                            await this.setActivePage(page);
                        }
                    }
                } else {
                    if (this.lastSendTypeDate + this.blockTouchEventsForMs > Date.now()) {
                        this.log.debug(`Ignore event because of blockTouchEventsForMs ${this.blockTouchEventsForMs}ms`);
                        break;
                    }

                    if (
                        event.action === 'button' &&
                        ['bNext', 'bPrev', 'bUp', 'bHome', 'bSubNext', 'bSubPrev'].indexOf(event.id) != -1
                    ) {
                        if (['bPrev', 'bUp', 'bSubPrev'].indexOf(event.id) != -1) {
                            this.getActivePage().goLeft(event.method === 'buttonPress2');
                        } else if (['bNext', 'bHome', 'bSubNext'].indexOf(event.id) != -1) {
                            this.getActivePage().goRight(event.method === 'buttonPress2');
                        }
                        break;
                    }
                    // the info icon next to the clock, TFT 6.2.0+ and web panels (`bInfo,button,<taps>`)
                    if (
                        this._activePage === this.screenSaver &&
                        event.id === SCREENSAVER_INFO_ICON_ID &&
                        event.action === 'button'
                    ) {
                        await this.screenSaver.onInfoIconTap(event);
                        break;
                    }
                    // a tile of the screensaver, TFT 6.0.8+ (`<id>,button,<taps>`); an older TFT sends no taps
                    if (
                        this._activePage === this.screenSaver &&
                        event.action === 'button' &&
                        event.opt !== '' &&
                        this.screenSaver.isIndicatorEvent(event)
                    ) {
                        // standby brightness 0: the first touch only wakes the display, also for a long press; on a
                        // knob with the double click option as well when the display was only dimmed
                        if (this.screenSaver.onIndicatorWakeTap(event.opt)) {
                            break;
                        }
                        // a long press (TFT 6.0.9+) without one of its own acts like a tap
                        if (event.method === 'buttonPress3' && (await this.screenSaver.onIndicatorLongPress(event))) {
                            break;
                        }
                        if (!(await this.screenSaver.onIndicatorTap(event))) {
                            // no key: the tile counts like a touch of the background
                            await this.onScreensaverTouch({ ...event, id: 'screensaver', action: 'bExit' });
                        }
                        break;
                    }
                    if (event.method === 'buttonPress3') {
                        if (
                            await this.getActivePage().onButtonPress3(
                                event.id,
                                event.popup as Types.PopupType,
                                event.action,
                                event.opt,
                                event,
                            )
                        ) {
                            break;
                        }
                        // cardEntities: the left part of an item (icon / name) is tapped on purpose - without a long
                        // press of its own nothing happens there; on the grid pages it may just have been a long
                        // touch and acts like the short press
                        if (!Panel.longPressFallsBackToShortPress(this.getActivePage().card)) {
                            break;
                        }
                    }
                    await this.getActivePage().onPopupRequest(
                        event.id,
                        event.popup as Types.PopupType,
                        event.action,
                        event.opt,
                        event,
                    );
                    await this.getActivePage().onButtonEvent(event);
                }
                break;
            }
            case 'renderCurrentPage': {
                // TFT 6.1.0+: `renderCurrentPage,<crc>` - older TFTs and web panels send no crc
                // (a web panel sends the page type in this field)
                const crc = Panel.parseDisplayAckCrc(event.id);
                if (crc === null) {
                    await this.panelSend.onMessage('/stat/RESULT', `{ "CustomSend": "${event.method}" }`);
                } else {
                    this.panelSend.onDisplayAck('renderCurrentPage', crc);
                }
                break;
            }
            case 'ack': {
                // TFT 6.1.0+: the display processed the message with this crc
                const crc = Panel.parseDisplayAckCrc(event.id);
                if (crc !== null) {
                    this.panelSend.onDisplayAck('ack', crc);
                }
                break;
            }
            case 'button1': {
                await this.onDetachButtonEvent('left');
                break;
            }
            case 'button2': {
                await this.onDetachButtonEvent('right');
                break;
            }
            case 'rotate': {
                await this.onRotate(event.id, event.action);
                break;
            }
            case 'pageGo': {
                // a knob pages through its page list itself and asks for the page it stops on
                await this.navigation.onPageGo(parseKnobPageGo(event.id, event.action));
                break;
            }
            case 'pageList': {
                this.navigation.resendPageList();
                break;
            }
            default: {
                this.log.warn('Missing method in HandleIncomingMessage()');
            }
        }
    }

    /**
     * The knob was turned on its screensaver (`event,rotate,<steps>[,<value>]`): every event writes `buttons.rotate`,
     * also with the same value as before, and it is never set back to 0. A knob that sets the value of its main icon
     * itself tells the value it shows now: the screensaver writes it into the state of the main icon.
     *
     * @param field steps since the last event, right = positive
     * @param valueField the value the knob shows after these steps, missing when it does not set one
     */
    private async onRotate(field: string, valueField?: string): Promise<void> {
        const rotate = this.isKnob ? parseKnobRotate(field, valueField || undefined) : undefined;
        if (!rotate) {
            this.log.debug(`Ignore rotate event '${field}'`);
            return;
        }
        // like a touch: the display is bright
        this.screenSaver?.endWakeTapRun();
        await this.setStandby(false);
        await this.library.writedp(`panels.${this.name}.buttons.rotate`, rotate.steps, null, true, true);
        if (rotate.value !== undefined) {
            await this.screenSaver?.onKnobRotate(rotate.value);
        } else if (valueField) {
            this.log.debug(`Ignore the value of rotate event '${field},${valueField}': not a number`);
        }
    }

    /**
     * A hardware button was pressed: on the display, in the browser or through the state `cmd.buttons.<side>`.
     *
     * The state `cmd.buttons.<side>` reaches the hardware panel and its web clone alike (both share the states tree
     * `panels.<name>`). For such a shared press the clone only follows with the modes that act on its own display
     * (`page`, `navigation`, `screensaver`) - the modes writing a foreign state and the state `buttons.<side>` are
     * left to the hardware panel, else the action would run twice. A press in the browser reaches only the clone and
     * runs in full.
     *
     * With a double press configured for the button (admin) the first press waits 500 ms for a second one: none =
     * single press (state `buttons.<side>` + its action), a second one = double press (state `buttons.<side>Double`
     * + its action) instead. Without one a press acts at once. Presses through `cmd.buttons.<side>` and presses on the
     * display/in the browser are detected apart.
     *
     * @param button which button
     * @param shared the press comes from the state `cmd.buttons.<side>` that every panel of this name gets
     */
    async onDetachButtonEvent(button: 'left' | 'right', shared: boolean = false): Promise<void> {
        const double = this.buttonsDouble[button];
        const kind = this.doublePress.press(shared ? `${button}:shared` : button, double !== null);
        if (kind === 'single') {
            await this.runButtonPress(button, shared, false);
        } else if (kind === 'double') {
            await this.runButtonPress(button, shared, true);
        }
    }

    /**
     * No second press followed the first one in time: the single press of the button runs now.
     *
     * @param key button and source of the press
     */
    private onSinglePressTimeout(key: HardwarePressKey): void {
        if (this.unload || this.adapter.unload) {
            return;
        }
        const shared = key.endsWith(':shared');
        const button = key.startsWith('left') ? 'left' : 'right';
        this.runButtonPress(button, shared, false).catch((error: unknown) => {
            this.log.error(`Hardware button ${button}: ${String(error)}`);
        });
    }

    /**
     * A single or double press of a hardware button: writes the state `buttons.<side>` / `buttons.<side>Double`
     * and runs the action configured for it. See {@link onDetachButtonEvent} for a shared press on a clone.
     *
     * @param button which button
     * @param shared the press comes from the state `cmd.buttons.<side>`
     * @param double true for the double press
     */
    private async runButtonPress(button: 'left' | 'right', shared: boolean, double: boolean): Promise<void> {
        let action: Types.ConfigButtonFunction;
        if (double) {
            action = this.buttonsDouble[button]?.action ?? null;
        } else {
            action = this.buttons ? (button === 'left' ? this.buttons.left : this.buttons.right) : null;
        }
        const ownDisplayOnly = shared && this.isClone;
        if (!ownDisplayOnly) {
            await this.library.writedp(
                `panels.${this.name}.buttons.${button}${double ? 'Double' : ''}`,
                true,
                null,
                true,
                true,
            );
        }
        if (action) {
            if (
                ownDisplayOnly &&
                action.mode !== 'page' &&
                action.mode !== 'navigation' &&
                action.mode !== 'screensaver'
            ) {
                return;
            }
            switch (action.mode) {
                case 'button': {
                    if (typeof action.state === 'string') {
                        this.log.error(`Button ${button} has no state!`);
                        return;
                    }
                    await action.state.setStateTrue();
                    break;
                }
                case 'page': {
                    if (typeof action.page === 'string') {
                        await this.navigation.setTargetPageByName(action.page);
                    }
                    break;
                }
                case 'navigation': {
                    await this.navigateByButton(action.target);
                    break;
                }
                case 'screensaver': {
                    await this.showScreensaverByButton();
                    break;
                }
                case 'switch': {
                    if (typeof action.state === 'string') {
                        this.log.error(`Button ${button} has no state!`);
                        return;
                    }
                    await action.state.setStateFlip();
                    break;
                }
                case 'buttonOnDelayOff':
                case 'buttonOffDelayOn':
                case 'buttonDelayOn':
                case 'buttonDelayOff': {
                    if (typeof action.state === 'string') {
                        this.log.error(`Button ${button} has no state!`);
                        return;
                    }
                    const bool = action.mode === 'buttonOffDelayOn' || action.mode === 'buttonDelayOn';
                    if (action.mode === 'buttonOffDelayOn' || action.mode === 'buttonOnDelayOff') {
                        await action.state.setState(!bool);
                    }
                    if (this.buttonBackFlipTimeout[button]) {
                        this.adapter.clearTimeout(this.buttonBackFlipTimeout[button]);
                    }
                    const time =
                        action.delay && typeof action.delay === 'number' ? Math.round(action.delay * 1000) : 250;
                    this.buttonBackFlipTimeout[button] = this.adapter.setTimeout(
                        async (action, bool: boolean) => {
                            if (this.unload || this.adapter.unload || typeof action.state === 'string') {
                                return;
                            }
                            await action.state.setState(bool);
                        },
                        time < 1 || time > 2 ** 31 - 1 ? 250 : time,
                        action,
                        bool,
                    );
                    break;
                }
            }
        }
    }

    /**
     * Hardware button in mode 'navigation': one press acts like the matching navigation arrow of the page shown -
     * next = right arrow short, prev = left arrow short, home = right arrow long, parent = left arrow long. The arrow
     * keeps its rules (`Navigation.go`): with only one of its two targets set the short press leads there as well,
     * with none nothing happens; a menu page with more entries than it shows turns its pages first.
     *
     * An open popup is closed first and the navigation starts from the page below it, all in one press: the detail
     * popup of a card page (the page sleeps below it), a notification (`popupNotify`/`popupNotify3`, like its exit
     * button: reminder started, back to the page it came from) and a child page (back to its parent page).
     * The screensaver is never left: a popup on top of it (the popup of an indicator, a notification) is closed like
     * with its exit button and the screensaver is shown again - no navigation. Without a popup nothing happens.
     * The popup of an item as a page (`popupPage`) is no popup on top of a page: prev and parent work like its X, home
     * leads to the start page, next does nothing.
     *
     * @param target which arrow the button presses
     */
    async navigateByButton(target: adminShareConfig.ButtonNavigationTarget): Promise<void> {
        let page = this._activePage;
        if (!page) {
            return;
        }
        if (page === this.screenSaver) {
            if (page.sleep) {
                // the popup of an indicator - the screensaver sleeps below it, like `bExit` of the popup
                await this.setActivePage(true);
            }
            return;
        }
        if (page.sleep && !(page instanceof PagePopupItem)) {
            // the detail popup of a card page - the page sleeps below it
            await this.setActivePage(true);
            page = this._activePage;
        }
        if (page instanceof PagePopup) {
            const last = page.getLastPage();
            if (!last) {
                this.log.debug(`Hardware button navigation: popup ${page.name} has no page to go back to`);
                return;
            }
            page.startReminder();
            page.removeLastPage(last);
            await this.setActivePage(last);
            page = this._activePage;
            if (page === this.screenSaver) {
                // a notification on top of the screensaver: closed, the screensaver stays
                return;
            }
        }
        if (page && page.directParentPage) {
            await this.setActivePage(page.directParentPage, false);
            page = this._activePage;
        }
        if (!page || page === this.screenSaver) {
            return;
        }
        const short = target === 'next' || target === 'prev';
        if (target === 'next' || target === 'home') {
            page.goRight(short);
        } else {
            page.goLeft(short);
        }
    }

    /**
     * Hardware button in mode 'screensaver': shows the screensaver like the state `cmd.screenSaver.activate`
     * ({@link activateScreensaver}). An open popup is closed first like in mode 'navigation' ({@link navigateByButton}):
     * the detail popup of a card page or the popup of an indicator on the screensaver (like its `bExit`), a notification
     * like its exit button (reminder started, back to the page it came from). The screensaver shown already (without
     * a popup on top) stays as it is.
     */
    async showScreensaverByButton(): Promise<void> {
        const page = this._activePage;
        if (!page || !this.screenSaver) {
            return;
        }
        if (page.sleep && !(page instanceof PagePopupItem)) {
            // the detail popup of a card page or the popup of an indicator - the page sleeps below it
            await this.setActivePage(true);
        } else if (page instanceof PagePopup) {
            const last = page.getLastPage();
            if (last) {
                page.startReminder();
                page.removeLastPage(last);
                await this.setActivePage(last);
            }
        }
        await this.activateScreensaver();
    }

    _sendtempOffsetToPanel(value: number): void {
        if (this.unload || this.adapter.unload || !this.isOnline || this.isVirtual) {
            return;
        }
        value = Math.max(-12.6, Math.min(12.6, value));
        this.sendToTasmota(`${this.topic}/cmnd/tempOffset`, String(value));
        const def = structuredClone(definition.genericStateObjects.panel.panels.cmd.tempOffset);
        if (this.info.tasmota.sensors?.TempUnit === 'F') {
            def.common.unit = '°F';
        } else {
            def.common.unit = '°C';
        }
        void this.library.writedp(`panels.${this.name}.cmd.tempOffset`, value, def);
    }
    sendtempOffsetToPanel(_value: number): void {}

    /**
     * `cmd/bigIconLeft`/`Right`: switches the big status icon and redraws the screensaver icons. A web
     * clone gets the command as well (see onInternalCommand) - its own display follows, but info.* belongs
     * to the hardware panel, writeInfo skips the clone.
     *
     * @param side the icon
     * @param val shown big or not
     */
    async setBigIcon(side: 'Left' | 'Right', val: boolean): Promise<void> {
        this.info.nspanel[`bigIcon${side}`] = val;
        this.screenSaver && (await this.screenSaver.HandleScreensaverStatusIcons());
        await this.writeInfo();
    }

    /**
     * Restarts Tasmota and sets the panel offline - from the internal state `cmd/TasmotaRestart` and from the
     * state `panels.<name>.cmd.TasmotaRestart`.
     */
    async restartTasmota(): Promise<void> {
        if (this.isVirtual) {
            this.log.info('A web panel has no Tasmota to restart');
            return;
        }
        this.sendToTasmota(`${this.topic}/cmnd/Restart`, '1');
        this.log.info('Going offline because of Tasmota restart!');
        this.isOnline = false;
        await this.setStatus('offline');
    }

    /**
     * A relay state reported by Tasmota (stat/POWER1/2): kept for the internal state, written to
     * `panels.<name>.cmd.powerX` and to the internal state `<name>/cmd/powerX`.
     *
     * @param relay the relay
     * @param on relay is on
     */
    async onRelayState(relay: 'power1' | 'power2', on: boolean): Promise<void> {
        this.relay[relay] = on;
        await this.library.writedp(
            `panels.${this.name}.cmd.${relay}`,
            on,
            definition.genericStateObjects.panel.panels.cmd[relay],
        );
        await this.statesControler.setInternalState(`${this.name}/cmd/${relay}`, on, true);
    }

    onInternalCommand = async (id: string, state: Types.nsPanelState | undefined): Promise<Types.nsPanelStateVal> =>
        this.handleInternalCommand(id, state);

    /**
     * Handles a command to an internal state `<name>/…` (state without ack) and gives the value of the internal
     * state (state undefined).
     *
     * @param id internal state id
     * @param state the new state or undefined to read the value
     * @returns the value of the internal state or null
     */
    async handleInternalCommand(id: string, state: Types.nsPanelState | undefined): Promise<Types.nsPanelStateVal> {
        if (!id.startsWith(this.name)) {
            return null;
        }
        if (state && !this.isVirtual) {
            // the internal states `<name>/…` are registered once per name - a web clone of this
            // panel shares them, so it gets every command too
            for (const clone of this.controller.panels) {
                if (clone !== this && clone.isClone && clone.name === this.name && !clone.unload) {
                    void clone.onInternalCommand(id, state);
                }
            }
        }
        const token: NSPanel.PanelInternalCommand = id.replace(`${this.name}/`, '') as NSPanel.PanelInternalCommand;
        if (state && !state.ack && state.val != null) {
            switch (token) {
                case 'cmd/power1': {
                    this.sendToTasmota(`${this.topic}/cmnd/POWER1`, state.val ? 'ON' : 'OFF');
                    break;
                }
                case 'cmd/power2': {
                    this.sendToTasmota(`${this.topic}/cmnd/POWER2`, state.val ? 'ON' : 'OFF');
                    break;
                }
                case `cmd/detachRight`: {
                    this.detach.right = !!state.val;
                    await this.library.writedp(`panels.${this.name}.cmd.detachRight`, this.detach.right);
                    this.sendRules();
                    break;
                }
                case 'cmd/detachLeft': {
                    this.detach.left = !!state.val;
                    await this.library.writedp(`panels.${this.name}.cmd.detachLeft`, this.detach.left);
                    this.sendRules();
                    break;
                }

                case 'cmd/bigIconLeft': {
                    await this.setBigIcon('Left', !!state.val);
                    break;
                }
                case 'cmd/bigIconRight': {
                    await this.setBigIcon('Right', !!state.val);
                    break;
                }
                case 'cmd/screenSaverTimeout': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.timeout = val;
                        this.sendScreensaverTimeout(this.timeout);
                        await this.statesControler.setInternalState(`${this.name}/cmd/screenSaverTimeout`, val, true);
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.timeout`, this.timeout);
                    }
                    break;
                }
                case 'cmd/dimStandby': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.standby = val;
                        this.sendDimmode();
                        await this.library.writedp(`panels.${this.name}.cmd.dim.standby`, this.dim.standby);
                    }
                    break;
                }
                case 'cmd/dimActive': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.active = val;
                        this.sendDimmode();
                        await this.library.writedp(`panels.${this.name}.cmd.dim.active`, this.dim.active);
                    }
                    break;
                }
                case 'cmd/dimNightActive': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.nightActive = val;
                        this.sendDimmode();
                        await this.library.writedp(`panels.${this.name}.cmd.dim.nightActive`, this.dim.nightActive);
                    }
                    break;
                }
                case 'cmd/dimNightStandby': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.nightStandby = val;
                        this.sendDimmode();
                        await this.library.writedp(`panels.${this.name}.cmd.dim.nightStandby`, this.dim.nightStandby);
                    }
                    break;
                }
                case 'cmd/dimNightHourStart': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.nightHourStart = val;
                        this.sendDimmode();
                        await this.library.writedp(
                            `panels.${this.name}.cmd.dim.nightHourStart`,
                            this.dim.nightHourStart,
                        );
                    }
                    break;
                }
                case 'cmd/dimNightHourEnd': {
                    if (typeof state.val === 'string' || typeof state.val === 'number') {
                        const val = parseInt(String(state.val));
                        this.dim.nightHourEnd = val;
                        this.sendDimmode();
                        await this.library.writedp(`panels.${this.name}.cmd.dim.nightHourEnd`, this.dim.nightHourEnd);
                    }
                    break;
                }
                case 'cmd/NotificationClearedAll': {
                    await this.controller.systemNotification.clearNotification();
                    await this.statesControler.setInternalState(
                        `${this.name}/system/popupNotification`,
                        { id: '' },
                        false,
                    );
                    break;
                }
                case 'cmd/NotificationCleared': {
                    if (typeof state.val !== 'number') {
                        if (typeof state.val === 'string' && !isNaN(parseInt(state.val))) {
                            state.val = parseInt(state.val);
                        } else {
                            break;
                        }
                    }
                    await this.controller.systemNotification.clearNotification(state.val);
                    break;
                }
                case 'cmd/NotificationNext2':
                case 'cmd/NotificationNext': {
                    let details: pages.PagePopupDataDetails[] | undefined;
                    let index = -1;
                    while ((index = this.controller.systemNotification.getNotificationIndex(++index)) !== -1) {
                        const val = this.controller.systemNotification.getNotification(index);
                        if (val) {
                            details = details || [];
                            details.push({
                                priority: 50,
                                type: 'acknowledge',
                                id: `${index}`,
                                headline: val.headline,
                                text: val.text,
                                buttonLeft: 'nextW',
                                buttonMid: 'Clear all',
                                buttonRight: 'Clear',
                                alwaysOn: true,
                            });
                        }
                    }
                    if (details) {
                        await this.statesControler.setInternalState(
                            `${this.name}/system/popupNotification`,
                            JSON.stringify(details),
                            false,
                        );
                    }
                    break;
                }
                case 'cmd/NotificationCustomID': {
                    if (typeof state.val === 'object') {
                        break;
                    }
                    await this.library.writedp(
                        `panels.${this.name}.pagePopup.id`,
                        state.val,
                        definition.genericStateObjects.panel.panels.pagePopup.id,
                    );
                    break;
                }
                case 'cmd/NotificationCustomRight': {
                    if (typeof state.val === 'object') {
                        break;
                    }
                    await this.library.writedp(
                        `panels.${this.name}.pagePopup.buttonRight`,
                        state.val,
                        definition.genericStateObjects.panel.panels.pagePopup.buttonRight,
                    );
                    break;
                }
                case 'cmd/NotificationCustomLeft': {
                    if (typeof state.val === 'object') {
                        break;
                    }
                    await this.library.writedp(
                        `panels.${this.name}.pagePopup.buttonLeft`,
                        state.val,
                        definition.genericStateObjects.panel.panels.pagePopup.buttonLeft,
                    );
                    break;
                }
                case 'cmd/NotificationCustomMid': {
                    if (typeof state.val === 'object') {
                        break;
                    }
                    await this.library.writedp(
                        `panels.${this.name}.pagePopup.buttonMid`,
                        state.val,
                        definition.genericStateObjects.panel.panels.pagePopup.buttonMid,
                    );
                    break;
                }
                case 'cmd/TasmotaRestart': {
                    await this.restartTasmota();
                    break;
                }
                case 'cmd/screenSaverRotationTime': {
                    if (this.screenSaver && typeof state.val === 'number') {
                        const val =
                            state.val === 0 ? state.val : state.val < 3 ? 3 : state.val > 3600 ? 3600 : state.val;
                        if (this.screenSaver.rotationTime !== val * 1000) {
                            this.screenSaver.rotationTime = val * 1000;
                            await this.screenSaver.restartRotationLoop();
                        }
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.rotationTime`, val);
                    }
                    break;
                }
                case 'cmd/screenSaverDoubleClick': {
                    if (this.screenSaver && typeof state.val === 'boolean') {
                        this.screenSaverDoubleClick = !!state.val;
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.doubleClick`, state.val);
                    }
                    break;
                }
                case 'cmd/screenSaverInfoIcon': {
                    if (this.screenSaver && typeof state.val === 'string') {
                        this.screenSaver.infoIcon = state.val;
                        await this.library.writedp(`panels.${this.name}.cmd.screenSaver.infoIcon`, state.val);
                    }
                    break;
                }
                case 'cmd/screenSaverLayout': {
                    if (typeof state.val === 'number' && globals.isScreenSaverModeAsNumber(state.val)) {
                        if (this.screenSaver) {
                            this.screenSaver.overwriteModel(state.val);
                            await this.library.writedp(
                                `panels.${this.name}.cmd.screenSaver.layout`,
                                // a knob keeps its screensaver
                                this.isKnob ? Screensaver.mapModeToNumber(this.screenSaver.mode) : state.val,
                            );
                        }
                    }
                    break;
                }
                case 'info/PopupInfo': {
                    this.data['info/PopupInfo'] = state.val;
                    break;
                }
                case 'cmd/screensaverActivateNotification': {
                    if (this.screenSaver) {
                        this.screenSaver.sendNotify(!!state.val);
                        await this.library.writedp(
                            `panels.${this.name}.cmd.screenSaver.activateNotification`,
                            !!state.val,
                            definition.genericStateObjects.panel.panels.cmd.screenSaver.activateNotification,
                        );
                    }
                    break;
                }
                case 'cmd/screensaverNotificationCustom': {
                    if (this.screenSaver && typeof state.val === 'string') {
                        let message: unknown = undefined;
                        try {
                            message = JSON.parse(state.val);
                        } catch {
                            this.log.warn(`Invalid screensaver notification: ${state.val}`);
                        }
                        const details = parseScreensaverNotifyDetails(message);
                        if (details) {
                            await this.screenSaver.setQueuedNotify(details);
                        }
                    }
                    break;
                }
                case 'cmd/screensaverClockBlink': {
                    if (this.screenSaver) {
                        this.screenSaver.clockBlink = !!state.val;
                        await this.library.writedp(
                            `panels.${this.name}.cmd.screenSaver.clockBlink`,
                            !!state.val,
                            definition.genericStateObjects.panel.panels.cmd.screenSaver.clockBlink,
                        );
                    }
                    break;
                }
                case 'cmd/screensaverTextNotification': {
                    if (this.screenSaver && typeof state.val === 'string') {
                        this.screenSaver.textNotification = state.val;
                        const s = this.library.readdb(`panels.${this.name}.cmd.screenSaver.activateNotification`);
                        if (s && s.val) {
                            this.screenSaver.sendNotify(true);
                        }
                        await this.library.writedp(
                            `panels.${this.name}.cmd.screenSaver.textNotification`,
                            state.val,
                            definition.genericStateObjects.panel.panels.cmd.screenSaver.textNotification,
                        );
                    }
                    break;
                }
                case 'cmd/screensaverHeadingNotification': {
                    if (this.screenSaver && typeof state.val === 'string') {
                        // `${icon:<name>}`: resolved once here (state and sendTo screensaverNotify), font 3 draws icons
                        this.screenSaver.headingNotification = resolvePanelIcons(state.val);
                        const s = this.library.readdb(`panels.${this.name}.cmd.screenSaver.activateNotification`);
                        if (s && s.val) {
                            this.screenSaver.sendNotify(true);
                        }
                        await this.library.writedp(
                            `panels.${this.name}.cmd.screenSaver.headingNotification`,
                            state.val,
                            definition.genericStateObjects.panel.panels.cmd.screenSaver.headingNotification,
                        );
                    }
                    break;
                }
                case 'cmd/hideCards': {
                    if (this.screenSaver && typeof state.val === 'boolean') {
                        this.hideCards = !!state.val;
                        // a knob shows the lock of a page in its page list
                        this.navigation.refreshPageList();
                        await this.library.writedp(`panels.${this.name}.cmd.hideCards`, state.val);
                    }
                    break;
                }
                case 'cmd/httpApi': {
                    await this.switchHttpApi(!!state.val);
                    break;
                }
                case 'cmd/buzzer': {
                    if (typeof state.val === 'string' && state.val.trim()) {
                        this.sendToTasmota(`${this.topic}/cmnd/Buzzer`, state.val.trim());
                        // Clear the state after sending command
                        await this.statesControler.setInternalState(id, '', true);
                        await this.library.writedp(`panels.${this.name}.cmd.buzzer`, '');
                    }
                    break;
                }
                case 'cmd/isBuzzerAllowed': {
                    if (typeof state.val === 'boolean') {
                        this.isBuzzerAllowed = state.val;
                        await this.library.writedp(`panels.${this.name}.cmd.isBuzzerAllowed`, state.val);
                    }
                    break;
                }
            }
        }
        switch (token) {
            case 'cmd/power1': {
                return this.relay.power1;
            }
            case 'cmd/power2': {
                return this.relay.power2;
            }
            case 'cmd/bigIconLeft': {
                return this.info.nspanel.bigIconLeft;
            }
            case 'cmd/bigIconRight': {
                return this.info.nspanel.bigIconRight;
            }
            case 'cmd/screenSaverTimeout': {
                return this.timeout;
            }
            case 'cmd/dimStandby': {
                return this.dim.standby;
            }
            case 'cmd/dimActive': {
                return this.dim.active;
            }
            case 'cmd/dimNightActive': {
                return this.dim.nightActive;
            }
            case 'cmd/dimNightStandby': {
                return this.dim.nightStandby;
            }
            case 'cmd/dimNightHourStart': {
                return this.dim.nightHourStart;
            }
            case 'cmd/dimNightHourEnd': {
                return this.dim.nightHourEnd;
            }
            case 'cmd/detachLeft': {
                return this.detach.left;
            }
            case 'cmd/detachRight': {
                return this.detach.right;
            }
            case 'cmd/popupNotification2':
            case 'cmd/popupNotification': {
                let details: pages.PagePopupDataDetails[] | undefined;
                let index = -1;
                while ((index = this.controller.systemNotification.getNotificationIndex(++index)) !== -1) {
                    const val = this.controller.systemNotification.getNotification(index);
                    if (val) {
                        details = details || [];
                        details.push({
                            priority: 50,
                            type: 'acknowledge',
                            id: `${index}`,
                            headline: val.headline,
                            text: val.text,
                            buttonLeft: 'next',
                            buttonMid: 'clear all',
                            buttonRight: 'clear',
                            alwaysOn: true,
                        });
                    }
                }
                if (details) {
                    return details;
                }
                return null;
            }
            case 'info/tasmotaVersion': {
                return `${this.info.tasmota.firmwareversion}\r\n${this.info.tasmota.onlineVersion}`;
            }
            case 'info/displayVersion': {
                return this.info.nspanel.displayVersion;
            }
            case 'info/modelVersion': {
                return this.info.nspanel.model;
            }
            case 'info/Tasmota': {
                return this.info.tasmota;
            }
            case 'cmd/screenSaverRotationTime': {
                if (this.screenSaver) {
                    return this.screenSaver.rotationTime / 1000;
                }
                break;
            }
            case 'cmd/screenSaverDoubleClick': {
                return this.screenSaverDoubleClick;
            }
            case 'cmd/screenSaverInfoIcon': {
                return this.screenSaver?.infoIcon ?? '';
            }
            case 'cmd/screensaverClockBlink': {
                return this.screenSaver?.clockBlink ?? false;
            }
            case 'cmd/screenSaverLayout': {
                if (this.screenSaver) {
                    return Screensaver.mapModeToNumber(this.screenSaver.mode);
                }
                break;
            }
            case 'info/PopupInfo': {
                return this.data['info/PopupInfo'] ?? null;
            }
            case 'cmd/hideCards': {
                return this.hideCards;
            }
            case 'cmd/httpApi': {
                return this.httpApi ?? false;
            }
            case 'cmd/isBuzzerAllowed': {
                return this.isBuzzerAllowed;
            }
        }
        return null;
    }

    /**
     * Whether a `buttonPress3` of an item that has no long press of its own acts like the short press. On the grid
     * pages a long press may just be a finger that lay too long; on cardEntities the left part of an item is tapped on
     * purpose (doc/ideas/device-details/README.md) - there nothing happens.
     *
     * @param card page type of the active page
     * @returns false for cardEntities, true otherwise
     */
    static longPressFallsBackToShortPress(card: string): boolean {
        return card !== 'cardEntities';
    }

    /**
     * The crc field of `event,ack,<crc>` and `event,renderCurrentPage,<crc>`.
     *
     * @param field the field after the method
     * @returns the crc or null when the field is no crc (older TFT, web panel)
     */
    static parseDisplayAckCrc(field: string | undefined): number | null {
        if (field === undefined || !/^\d{1,5}$/.test(field)) {
            return null;
        }
        const crc = parseInt(field, 10);
        return crc <= 0xff_ff ? crc : null;
    }

    /**
     * Convert incoming string to event msg object
     *
     * @param msg incoming string
     * @returns event object
     */
    private convertToEvent(msg: string): Types.IncomingEvent | null {
        try {
            msg = (JSON.parse(msg) || {}).CustomRecv;
        } catch {
            this.log.warn(`Receive a broken msg from mqtt: ${msg}`);
        }
        if (msg === undefined) {
            return null;
        }
        const temp = msg.split(',');
        if (!globals.isEventType(temp[0])) {
            return null;
        }
        try {
            if (!globals.isEventMethod(temp[1])) {
                return null;
            }
        } catch (e: any) {
            this.log.error(`Error at convertToEvent: ${e}`);
            return null;
        }
        let popup: undefined | string = undefined;
        if (temp[1] === 'pageOpenDetail') {
            popup = temp.splice(2, 1)[0];
        }
        const arr = String(temp[2]).split('?');
        if (arr[3]) {
            return {
                type: temp[0],
                method: temp[1],
                target: parseInt(arr[3]),
                page: parseInt(arr[1]),
                cmd: parseInt(arr[0]),
                popup: popup,
                id: arr[2],
                action: globals.isButtonActionType(temp[3]) ? temp[3] : temp[3],
                opt: temp[4] ?? '',
            };
        }
        if (arr[2]) {
            return {
                type: temp[0],
                method: temp[1],
                page: parseInt(arr[0]),
                cmd: parseInt(arr[1]),
                popup: popup,
                id: arr[2],
                action: globals.isButtonActionType(temp[3]) ? temp[3] : temp[3],
                opt: temp[4] ?? '',
            };
        } else if (arr[1]) {
            return {
                type: temp[0],
                method: temp[1],
                page: parseInt(arr[0]),
                popup: popup,
                id: arr[1],
                action: globals.isButtonActionType(temp[3]) ? temp[3] : temp[3],
                opt: temp[4] ?? '',
            };
        }
        return {
            type: temp[0],
            method: temp[1],
            popup: popup,
            id: arr[0],
            action: globals.isButtonActionType(temp[3]) ? temp[3] : temp[3],
            opt: temp[4] ?? '',
        };
    }

    async setScreensaverSwipe(b: boolean): Promise<void> {
        if (this.screenSaver) {
            this.screenSaver.screensaverSwipe = b;
            await this.library.writedp(
                `panels.${this.name}.buttons.screensaverGesture`,
                !this.screenSaver.screensaverSwipe ? 0 : 1,
                definition.genericStateObjects.panel.panels.buttons.screensaverGesture,
            );
        }
    }
    saveNavigationMapDeprecated = async (map: NavigationPositionsMap[]): Promise<void> => {
        if (!Array.isArray(map)) {
            this.log.error('Navigation map is not an array!');
            return;
        }
        const o = await this.adapter.getObjectAsync(`panels.${this.name}`);
        if (!o) {
            this.log.error(`Panel object not found: panels.${this.name}`);
            return;
        }
        if (!o.native) {
            o.native = {};
        }
        o.native.navigationMap = map;
        await this.adapter.setObject(`panels.${this.name}`, o);
    };

    /**
     * `uniqueName` of the admin entry a published page belongs to.
     *
     * Usually both are identical. A page flagged as start page is published under the reserved id
     * `main` while its admin entry keeps its own name, so that case is resolved via the flag.
     *
     * @param pageId Page id as used in the navigation
     */
    private getAdminPageName(pageId: string): string | undefined {
        const entries = this.adapter.config.pageConfig;
        if (!Array.isArray(entries)) {
            return undefined;
        }
        const direct = entries.find(e => e && e.uniqueName === pageId);
        if (direct) {
            return direct.uniqueName;
        }
        if (pageId === mainPageName) {
            const main = entries.find(e => e && adminShareConfig.isMainPageEntry(e));
            return main ? main.uniqueName : undefined;
        }
        return undefined;
    }

    /**
     * Pages of the panel for the page dump of the admin (tab developer): the screensaver first, then every page
     * of the navigation.
     *
     * @returns name, kind and card of each page
     */
    getPageDumpPages(): { page: string; kind: PageDumpKind; card: string }[] {
        const out: { page: string; kind: PageDumpKind; card: string }[] = [];
        if (this.screenSaver) {
            out.push({ page: this.screenSaver.name, kind: 'screensaver', card: this.screenSaver.card });
        }
        for (const nav of this.navigation?.getDatabase() ?? []) {
            if (nav?.page) {
                out.push({ page: nav.page.name, kind: 'page', card: nav.page.card });
            }
        }
        return out;
    }

    /**
     * @param pageName name of the page (or of the screensaver page)
     * @returns where the page comes from; placeholder pages of a panel without script count as system pages
     */
    private pageDumpOrigin(pageName: string): adminShareConfig.PageOrigin {
        const origin = this.pageOrigins.get(pageName) ?? 'script';
        return origin === 'script' && this.options.withoutScript ? 'system' : origin;
    }

    /**
     * The runtime configuration of a page or of the screensaver for the page dump of the admin (tab developer).
     *
     * @param kind page or screensaver
     * @param pageName name of the page
     * @returns the configuration the page works with, undefined when the panel has no such page
     */
    getPageDumpRuntime(kind: PageDumpKind, pageName: string): PanelPageDumpRuntime | undefined {
        if (kind === 'screensaver') {
            const scs = this.screenSaver;
            if (!scs || scs.name !== pageName) {
                return undefined;
            }
            return {
                name: scs.name,
                kind,
                card: scs.card,
                origin: this.pageDumpOrigin(scs.name),
                mode: scs.mode,
                config: scs.config,
                pageItems: scs.pageItemConfig,
            };
        }
        const db = this.navigation?.getDatabase() ?? [];
        const nav = db.find(n => n?.page?.name === pageName);
        if (!nav) {
            return undefined;
        }
        const page = nav.page;
        const nameOf = (index: number | undefined): string | undefined => {
            if (typeof index !== 'number') {
                return undefined;
            }
            if (index === SCREENSAVER_NAV_INDEX) {
                return adminShareConfig.screensaverTargetPage;
            }
            const n = db[index];
            return n?.page ? n.page.name : undefined;
        };
        const origin = this.pageDumpOrigin(page.name);
        const out: PanelPageDumpRuntime = {
            name: page.name,
            kind,
            card: page.card,
            origin,
            hidden: page.hidden,
            alwaysOn: page.alwaysOn,
            navigation: {
                prev: nameOf(nav.left.single),
                next: nameOf(nav.right.single),
                parent: nameOf(nav.left.double),
                home: nameOf(nav.right.double),
            },
            config: page.config,
            pageItems: page.pageItemConfig,
        };
        if (origin === 'admin') {
            out.adminPageName = this.getAdminPageName(page.name);
        }
        if (this.options.generatedPageIds?.includes(page.name)) {
            out.generated = true;
        }
        return out;
    }

    /**
     * Snapshot of the runtime configuration for `getStateUsages` (column "Used in" of the admin objects tab): the
     * pages with their configuration and items, the screensaver and the hardware buttons. Pure memory, no I/O.
     *
     * @returns the panel, undefined for a web clone (it is the same panel as its hardware panel)
     */
    getStateUsageSource(): UsagePanelSource | undefined {
        if (this.isClone) {
            return undefined;
        }
        const scriptId =
            this.options.scriptName && this.options.scriptName !== 'missing' ? this.options.scriptName : '';
        const generated = new Set(this.options.generatedPageIds ?? []);
        const originOf = (page: Page): UsagePageOrigin => {
            const origin = this.pageDumpOrigin(page.name);
            if (page === this.screenSaver) {
                const entry =
                    origin === 'admin'
                        ? findScreensaverEntry(this.adapter.config.screensaverConfig, this.topic).entry
                        : undefined;
                if (entry) {
                    return { kind: 'adminScreensaver', name: entry.name };
                }
            } else if (generated.has(page.name)) {
                return { kind: 'generated' };
            } else if (origin === 'admin') {
                const adminPage = this.getAdminPageName(page.name);
                if (adminPage) {
                    return { kind: 'admin', adminPage };
                }
            }
            if (origin === 'global') {
                return { kind: 'global' };
            }
            return origin === 'script' && scriptId ? { kind: 'script', scriptId } : { kind: 'none' };
        };
        const sourceOf = (page: Page, kind: 'page' | 'screensaver'): UsagePageSource => ({
            name: page.name,
            kind,
            card: page.card,
            config: page.config,
            resolved: 'items' in page ? stateUsagePlain(page.items) : undefined,
            items: page.pageItemConfig ?? [],
            locked: kind === 'page' && this.hideCards && page.hidden,
            origin: originOf(page),
        });
        const pages: UsagePageSource[] = [];
        if (this.screenSaver && this.pageDumpOrigin(this.screenSaver.name) !== 'system') {
            pages.push(sourceOf(this.screenSaver, 'screensaver'));
        }
        for (const page of this.pages) {
            // pages of the adapter itself (service pages, placeholders of a panel without script) are no configuration
            if (
                page &&
                !page.unload &&
                page !== this.screenSaver &&
                !page.name.startsWith('///') &&
                this.pageDumpOrigin(page.name) !== 'system'
            ) {
                pages.push(sourceOf(page, 'page'));
            }
        }
        const buttons: UsageButtonSource[] = [];
        for (const side of ['left', 'right'] as const) {
            const action = this.buttons?.[side];
            if (!action || !('state' in action)) {
                continue;
            }
            const id =
                typeof action.state === 'string'
                    ? action.state
                    : action.state.options.type === 'state' || action.state.options.type === 'triggered'
                      ? (action.state.options.dp ?? '')
                      : '';
            if (id) {
                buttons.push({ side, id, access: action.mode === 'switch' ? ['read', 'write'] : ['write'] });
            }
        }
        return {
            label: this.friendlyName || this.name,
            name: this.name,
            noScript: isNoScriptPanel(this.adapter.config.panels, this.topic),
            pages,
            buttons,
        };
    }

    async getNavigationArrayForFlow(): Promise<PanelListEntry> {
        const res: PanelListEntry = {
            panelName: this.name,
            friendlyName: this.friendlyName,
            panelTopic: this.topic,
            navigationMap: [],
        };
        const o = await this.adapter.getObjectAsync(`panels.${this.name}`);
        let navMapFromConfig: NavigationPositionsMap[] | undefined = undefined;
        if (o?.native && o.native.navigationMap && Array.isArray(o.native.navigationMap)) {
            navMapFromConfig = o.native.navigationMap;
        }
        const db = this.navigation.getDatabase();
        // Nodes for states - both those a navigation target is read from and those a page works
        // with. Collected across all pages, a state used twice becomes one node.
        const stateRefEntries = new Map<string, NavigationMapEntry>();
        const addStateNode = (state: PageStateNode): string => {
            const nodeId = adminShareConfig.stateRefNodeId(state.id);
            const known = stateRefEntries.get(nodeId);
            if (known) {
                known.isChannel = known.isChannel || state.isChannel;
                known.stateInfo = mergeStateInfo(known.stateInfo, state);
                return nodeId;
            }
            stateRefEntries.set(nodeId, {
                page: nodeId,
                nodeType: 'stateRef',
                stateId: state.id,
                isChannel: state.isChannel,
                stateInfo: mergeStateInfo(undefined, state),
                label: adminShareConfig.shortStateLabel(state.id),
                position: navMapFromConfig?.find(a => a.name === nodeId)?.position ?? undefined,
            });
            return nodeId;
        };
        for (const nav of db) {
            if (!nav || !nav.page) {
                continue;
            }
            const pPos = nav.page ? navMapFromConfig?.find(a => a.name === nav.page.name) : undefined;
            let next: string | undefined = undefined;
            let prev: string | undefined = undefined;
            let home: string | undefined = undefined;
            let parent: string | undefined = undefined;
            const nameOf = (index: number): string | undefined => {
                if (index === SCREENSAVER_NAV_INDEX) {
                    return adminShareConfig.screensaverTargetPage;
                }
                const n = db[index];
                return n != null && n.page ? n.page.name : undefined;
            };
            if (typeof nav.right.single === 'number') {
                next = nameOf(nav.right.single);
            }
            if (typeof nav.left.single === 'number') {
                prev = nameOf(nav.left.single);
            }
            if (typeof nav.right.double === 'number') {
                home = nameOf(nav.right.double);
            }
            if (typeof nav.left.double === 'number') {
                parent = nameOf(nav.left.double);
            }
            // The headline is only known when it is a constant - otherwise it is read from a state
            const headline = readConstString(nav.page.config?.data, 'headline');
            let pageInfo: PageMenuConfigInfo = { card: 'cardGrid', alwaysOn: 'none', headline };
            if (globals.isPageMenuConfig(nav.page.config)) {
                pageInfo = {
                    ...pageInfo,
                    card: nav.page.card,
                    alwaysOn: nav.page.alwaysOn,
                    scrollPresentation: nav.page.config.scrollPresentation,
                    scrollType: nav.page.config.scrollType,
                    scrollAutoTiming:
                        nav.page.config.scrollPresentation === 'auto' ? nav.page.config.scrollAutoTiming : undefined,
                } as PageMenuConfigInfo;
                if (nav.page.pageItemConfig) {
                    const count = nav.page.pageItemConfig.length;
                    if (count > 0) {
                        pageInfo.pageItemCount = count;
                    }
                }
            } else {
                pageInfo = {
                    ...pageInfo,
                    card: nav.page.card,
                    alwaysOn: nav.page.alwaysOn,
                } as PageMenuConfigInfo;
            }

            const origin = this.pageOrigins.get(nav.page.name) ?? 'script';
            const navMap: NavigationMapEntry = {
                label: nav.page ? nav.page.name : '',
                page: nav.page ? nav.page.name : '',
                next,
                prev,
                home,
                parent,
                position: pPos ? pPos.position : undefined,
                pageInfo,
                origin,
                adminPageName: origin === 'admin' ? this.getAdminPageName(nav.page.name) : undefined,
            };
            // A page the config manager generated from a page item keeps its navigation whatever
            // its origin - the admin shows it read-only
            if (this.options.generatedPageIds?.includes(nav.page.name)) {
                navMap.generated = true;
            }
            if (nav.page.hidden) {
                navMap.hidden = true;
            }
            // Script pages carry what the script says and what the admin changed on top of it
            if (origin === 'script' || origin === 'global') {
                const scriptLinks = this.options.scriptNavigationLinks?.[nav.page.name];
                if (scriptLinks) {
                    navMap.scriptLinks = { ...scriptLinks };
                }
                const override = this.options.navigationOverrideStates?.[nav.page.name];
                if (override) {
                    navMap.override = {
                        navigation: { ...override.navigation },
                        scriptLinks: { ...override.scriptLinks },
                        stale: override.stale,
                    };
                }
            }
            // A page item leads to another page on a short press (`targetPage` in the script) and to
            // a second one on a long press (`targetPageLongPress`); the page itself can carry both too.
            const targetSources = [...(nav.page.pageItemConfig ?? []).map(item => item?.data), nav.page.config?.data];
            const short = collectNavigationTargets(targetSources, 'setNavi');
            const long = collectNavigationTargets(targetSources, 'setNaviLongPress');
            // A target read from a state gets a node of its own, named after that state: the page it
            // will lead to is not known here, but where it comes from is worth showing.
            for (const dp of [...short.stateRefs, ...long.stateRefs]) {
                addStateNode(emptyStateNode(dp, false));
            }
            const targetPages = [...short.pages, ...short.stateRefs.map(adminShareConfig.stateRefNodeId)];
            if (targetPages.length) {
                navMap.targetPages = targetPages;
            }
            // A target reachable on both presses is reported as a short press only - it is drawn once
            const targetPagesLongPress = [...long.pages, ...long.stateRefs.map(adminShareConfig.stateRefNodeId)].filter(
                t => !targetPages.includes(t),
            );
            if (targetPagesLongPress.length) {
                navMap.targetPagesLongPress = targetPagesLongPress;
            }
            // States and channels the page works with - shown in the flow on demand. How the panel
            // uses them (role and type of the item) travels with them.
            const stateSources = [
                ...(nav.page.pageItemConfig ?? []).map(item =>
                    item ? { data: item.data, role: item.role, type: item.type } : undefined,
                ),
                { data: nav.page.config?.data, type: nav.page.card },
            ];
            const usedStates = collectPageStates(stateSources).map(state => addStateNode(state));
            if (usedStates.length) {
                navMap.usedStates = usedStates;
            }
            res.navigationMap.push(navMap);
        }
        res.navigationMap.push(...stateRefEntries.values());
        // the reserved target has a node of its own in the flow as soon as something leads to it
        const target = adminShareConfig.screensaverTargetPage;
        const leadsThere = res.navigationMap.some(
            e =>
                [e.next, e.prev, e.home, e.parent].includes(target) ||
                !!e.targetPages?.includes(target) ||
                !!e.targetPagesLongPress?.includes(target),
        );
        if (leadsThere) {
            res.navigationMap.push({
                page: target,
                label: this.library.getTranslation('screensaver_target'),
                origin: 'system',
                generated: true,
                position: navMapFromConfig?.find(a => a.name === target)?.position ?? undefined,
            });
        }

        return res;
    }

    static getPage(config: pages.PageBase, that: BaseClass): pages.PageBase {
        if ('template' in config && config.template) {
            const template = cardTemplates[config.template];
            if (!template) {
                that.log.error(`Template not found: ${config.template}`);
                return config;
            }
            if (config.dpInit && typeof config.dpInit === 'string') {
                const reg = getRegExp(config.dpInit);
                if (reg) {
                    config.dpInit = reg;
                }
                if (
                    template.adapter &&
                    typeof config.dpInit === 'string' &&
                    !config.dpInit.startsWith(template.adapter)
                ) {
                    return config;
                }
            }
            const newTemplate = structuredClone(template) as Partial<pages.PageBaseConfigTemplate>;
            delete newTemplate.adapter;

            config = deepAssign(newTemplate, config);
        }
        return config;
    }
}
