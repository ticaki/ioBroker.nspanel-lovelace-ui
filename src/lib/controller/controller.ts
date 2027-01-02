import type * as MQTT from '../classes/mqtt';
import * as Library from './library';
import { StatesControler } from './states-controller';
import * as Panel from './panel';
import { genericStateObjects } from '../const/definition';
import { SystemNotifications } from '../classes/system-notifications';
import { getInternalDefaults, getRGBFromValue, getTasmotaVersionFromJson, isWebModel } from '../const/tools';
import type { nsPanelState, nsPanelStateVal } from '../types/types';
import type { ColorThemenInterface, RGB } from '../const/Color';
import { Color } from '../const/Color';
import { PageAlarm, PinLock } from '../pages/pageAlarm';
import type { AlarmStates, PagePopupDataDetails } from '../types/pages';
import { getNextTrashRefresh, getTrashDataFromFile, getTrashDataFromState } from '../pages/tools/pageTrash';
import {
    getTrashSettings,
    nextTrashChangeDelay,
    trashHasOwnTime,
    trashPickupDate,
    trashMessagesAfterPickup,
    trashPickupEnd,
    type TrashEntrySettings,
    type TrashMessage,
} from '../pages/tools/trashPickup';
import * as definition from '../const/definition';
import * as adminShareConfig from '../types/adminShareConfig';
import type { PanelChannel } from '../classes/panel-channel';
import type { VirtualPanelManager } from '../web/virtual-panel-manager';
import { duplicatePanelIdIndexes, panelIndexForMqttClient } from '../tools/panel-setup';
import { resolvePanelTargets, uniquePanelNames } from './panel-target';
import { parseScreensaverNotifyDetails } from '../pages/screensaver-notify-queue';
import { AlexaTimerRegistry } from '../classes/alexa-timer';
import { writePanelOnline } from '../tools/panel-online';

export type ControllerOptions = {
    mqttClient: MQTT.MQTTClientClass;
    name: string;
    panels: Partial<Panel.panelConfigPartial>[];
    /** creates the owner of the web panels; missing = web panels disabled */
    createVirtualPanelManager?: (controller: Controller) => VirtualPanelManager;
};

/**
 * Controller Class
 */
export class Controller extends Library.BaseClass {
    mqttClient: MQTT.MQTTClientClass;
    statesControler: StatesControler;
    panels: Panel.Panel[] = [];
    private minuteLoopTimeout: ioBroker.Timeout | undefined;
    private dateUpdateTimeout: ioBroker.Timeout | undefined;
    private dailyIntervalTimeout: ioBroker.Interval | undefined;
    private trashRefreshTimeout: ioBroker.Timeout | undefined;
    /** next end of a pickup time of a trash page, see {@link refreshTrashPickups} */
    private trashPickupTimeout: ioBroker.Timeout | undefined;
    /** PIN lockout of alarm pages with shared status, key = page name */
    private globalPinLocks = new Map<string, PinLock>();
    /** dates of all trash pages by unique id, the value of `definition.trashPagesState` */
    private trashPages: Record<string, unknown[]> = {};
    /** dates of all trash pages by unique id as the source delivered them, before the pickup time */
    private trashSource: Record<string, TrashMessage[]> = {};
    private dataCache: Record<string, { time: number; data: any }> = {};
    private options: ControllerOptions;
    public globalPanelInfo: {
        availableTftFirmwareVersion: { [key: string]: string };
        availableTasmotaFirmwareVersion: string;
    } = {
        availableTftFirmwareVersion: {},
        availableTasmotaFirmwareVersion: '',
    };

    systemNotification: SystemNotifications;
    /** Resolves when init() has created the internal states and all configured panels */
    readonly initPromise: Promise<void>;
    /** Owner of the web panels - set by the web server, removes clones with their real panel */
    virtualPanelManager: VirtualPanelManager | undefined;
    /** timers of Echo devices (alexa2), shared by screensavers and page items */
    alexaTimers: AlexaTimerRegistry;

    constructor(adapter: Library.AdapterClassDefinition, options: ControllerOptions) {
        super(adapter, options.name);
        switch (this.adapter.config.colorTheme) {
            case 1:
                Color.setTheme(Color.topicalTheme);
                break;
            case 2:
                Color.setTheme(Color.technicalTheme);
                break;
            case 3:
                Color.setTheme(Color.sunsetTheme);
                break;
            case 4:
                Color.setTheme(Color.volcanoTheme);
                break;
            case 5: {
                // Benutzerdefiniertes Theme: Basis = Default + Overrides
                const custom = this.buildCustomColorTheme();
                Color.setTheme(custom);
                this.adapter.log.debug(`Custom ColorTheme angewendet: ${JSON.stringify(custom)}`);
                break;
            }
            case 0:
            default:
                Color.setTheme(Color.defaultTheme);
                break;
        }
        this.adapter.controller = this;
        this.mqttClient = options.mqttClient;
        this.statesControler = new StatesControler(this.adapter);
        this.systemNotification = new SystemNotifications(this.adapter);
        this.alexaTimers = new AlexaTimerRegistry({
            log: this.log,
            language: () => this.library.getLocalLanguage(),
            subscribePattern: (pattern, listener) => this.statesControler.subscribePattern(pattern, listener),
            unsubscribePattern: (pattern, listener) => this.statesControler.unsubscribePattern(pattern, listener),
            getForeignStates: pattern => this.adapter.getForeignStatesAsync(pattern),
            setForeignState: async (id, val) => {
                await this.adapter.setForeignStateAsync(id, val, false);
            },
            setTimeout: (cb, ms) => this.adapter.setTimeout(cb, ms),
            clearTimeout: timer => this.adapter.clearTimeout(timer),
            now: () => Date.now(),
            getChannelIds: async pattern =>
                Object.keys(await this.adapter.getForeignObjectsAsync(pattern, 'channel')).map(
                    id => id.split('.').pop() ?? id,
                ),
        });
        this.options = options;
        if (this.adapter.mqttServer) {
            this.adapter.mqttServer.controller = this;
        }
        // the manager must exist before init() creates the panels: standalone web panels take
        // their channel from it
        if (options.createVirtualPanelManager) {
            this.virtualPanelManager = options.createVirtualPanelManager(this);
        }
        this.initPromise = this.init(options.panels);
        this.log.debug(`${this.name} created`);
    }

    minuteLoop = async (): Promise<void> => {
        const now = new Date();
        const minute = now.getMinutes();

        try {
            // Top-of-hour: Dimmode an alle Panels
            if (minute === 0) {
                for (const panel of this.panels) {
                    panel.sendDimmode();
                }
            }

            // Jede 5. Minute bei Minute==1,6,11,...
            if (minute % 5 === 1) {
                for (const panel of this.panels) {
                    panel.requestStatusTasmota();
                }
                // für Test cardTrash Standardmäßig deaktiviert Update erfolgt in hourLoop
                //await this.getTrashDaten();
            }

            const currentTime = await this.getCurrentTime();
            await this.statesControler.setInternalState('///time', currentTime, true);
            const currentTimeString = await this.getCurrentTimeString();
            await this.statesControler.setInternalState('///timeString', currentTimeString, true);
            await this.adapter.delay(10);
        } catch (e) {
            this.log.error(`minuteLoop error: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
            // Fehler werden geschluckt, damit die Loop nicht stoppt
        }

        // Nächste Ausführung exakt zur nächsten Minute (+10 ms Puffer)
        const next = new Date(now);
        next.setSeconds(0, 10);
        next.setMinutes(now.getMinutes() + 1);
        const diff = next.getTime() - Date.now();
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.minuteLoopTimeout = this.adapter.setTimeout(() => this.minuteLoop(), diff);
    };

    /**
     * Loop every hour
     * Update Date every day at hour 0
     * check every 8 hours for new online version
     *
     * @returns void
     */
    hourLoop = async (): Promise<void> => {
        // Zeitpunkt: nächster Tag 00:00:01
        const now = new Date();
        const next = new Date(now);
        const hourNow = now.getHours();
        next.setHours(hourNow + 1, 0, 1, 200);

        const diff = next.getTime() - now.getTime();

        try {
            if (hourNow === 0) {
                const currentTime = await this.getCurrentTime();
                this.log.debug(`Set current Date with time: ${new Date(currentTime).toString()}`);
                await this.statesControler.setInternalState('///date', currentTime, true);
            }
        } catch (err: any) {
            this.log.error(`dateUpdateLoop failed: ${err}`);
        }
        // every 8 hours check online version
        if (hourNow % 8 === 0) {
            await this.checkOnlineVersion();
        }
        // every 6 hours trash data update
        if (hourNow % 6 === 0) {
            await this.getTrashDaten();
        }
        // every hour: screensavers without an update in the last hour read their values again
        for (const panel of this.panels) {
            try {
                await panel.screenSaver?.hourlyRefresh();
            } catch (err: unknown) {
                this.log.error(`hourlyRefresh of panel ${panel.name} failed: ${String(err)}`);
            }
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.dateUpdateTimeout = this.adapter.setTimeout(() => this.hourLoop(), diff);
    };

    getCurrentTime = async (): Promise<number> => {
        return new Promise(resolve => resolve(Date.now()));
    };

    getCurrentTimeString = async (): Promise<string> => {
        return new Promise(resolve =>
            resolve(new Date().toLocaleString('de-DE', { hour: '2-digit', minute: '2-digit' })),
        );
    };

    onLibraryStateChange = async (id: string, state: nsPanelState): Promise<void> => {
        if (!id.startsWith('panels.') || state.ack) {
            return;
        }
        const endsWith = id.split('.').slice(-2).join('.');
        switch (endsWith) {
            case 'cmd.activated': {
                const name = id.split('.').slice(1, -2).join('.');
                if (state.val === true) {
                    const panel = this.panels.find(p => p.name === name);
                    if (panel) {
                        break;
                    }
                    const mac = id.split('.').slice(1, 2).join('.');
                    const topic = this.adapter.config.panels.find(p => p.id === mac)?.topic;
                    const panelConfig = this.options.panels.find(p => p.topic === topic);
                    if (panelConfig) {
                        await this.addPanel(structuredClone(panelConfig));
                    }
                } else if (state.val === false) {
                    // a web clone shares the name of its hardware panel - deactivate the hardware
                    // panel, its clone goes with it
                    const panel =
                        this.panels.find(p => p.name === name && !p.isVirtual) ??
                        this.panels.find(p => p.name === name);
                    if (panel) {
                        await this.removePanel(panel);
                    }
                    await this.setDeactivatedStatus(name);
                }
                // confirm the value at the panel the user switched - not at the controller
                await this.library.writedp(
                    `panels.${name}.cmd.activated`,
                    !!state.val,
                    definition.genericStateObjects.panel.panels.cmd.activated,
                );
                break;
            }
            default:
                break;
        }
    };

    /**
     * Handles internal commands based on the provided id and state.
     *
     * @param id - The identifier for the internal command.
     * @param _state - The state associated with the command.
     * @returns The value of the internal state or null if not applicable.
     */
    onInternalCommand = async (id: string, _state: nsPanelState | undefined): Promise<nsPanelStateVal> => {
        if (!id.startsWith('///')) {
            return null;
        }
        const token = id.split('///').pop();
        switch (token) {
            case 'cmd/NotificationCustomID': {
                if (!_state || typeof _state.val === 'object') {
                    break;
                }
                await this.library.writedp(`pagePopup.id`, _state.val, genericStateObjects.panel.panels.pagePopup.id);
                break;
            }
            case 'cmd/NotificationCustomRight': {
                if (!_state || typeof _state.val === 'object') {
                    break;
                }
                await this.library.writedp(
                    `pagePopup.buttonRight`,
                    _state.val,
                    genericStateObjects.panel.panels.pagePopup.buttonRight,
                );
                break;
            }
            case 'cmd/NotificationCustomLeft': {
                if (!_state || typeof _state.val === 'object') {
                    break;
                }
                await this.library.writedp(
                    `pagePopup.buttonLeft`,
                    _state.val,
                    genericStateObjects.panel.panels.pagePopup.buttonLeft,
                );
                break;
            }
            case 'cmd/NotificationCustomMid': {
                if (!_state || typeof _state.val === 'object') {
                    break;
                }
                await this.library.writedp(
                    `pagePopup.buttonMid`,
                    _state.val,
                    genericStateObjects.panel.panels.pagePopup.buttonMid,
                );
                break;
            }
            case 'AdapterStoppedBoolean':
            case 'AdapterNoConnectionBoolean':
            case 'AdapterNoConnection':
            case 'AdapterStopped': {
                if (this.dataCache[token] && this.dataCache[token].time < Date.now() - 5000) {
                    delete this.dataCache[token];
                }
                let save = false;
                if (!this.dataCache[token]) {
                    this.dataCache[token] = { time: Date.now(), data: {} };
                    save = true;
                }
                let list;
                if (save) {
                    list = await this.adapter.getObjectViewAsync('system', 'instance', {
                        startkey: `system.adapter`,
                        endkey: `system.adapter}`,
                    });
                    this.dataCache[token].data[`system#view.instance`] = list;
                } else {
                    list = this.dataCache[token].data[`system#view.instance`];
                }
                if (!list || !list.token) {
                    return null;
                }

                let total = 0;
                let withProblems = 0;
                for (const item of list.rows) {
                    const obj = item.value;
                    if (!obj.common.enabled || obj.common.mode !== 'daemon') {
                        continue;
                    }
                    if (token === 'AdapterStopped' || token === 'AdapterStoppedBoolean') {
                        let state;
                        if (save) {
                            state = await this.adapter.getForeignStateAsync(`${item.id}.alive`);
                            this.dataCache[token].data[`${item.id}.alive`] = state;
                        } else {
                            state = this.dataCache[token].data[`${item.id}.alive`];
                        }
                        if (state && !state.val) {
                            withProblems++;
                            if (token === 'AdapterStoppedBoolean') {
                                return true;
                            }
                        }
                        total++;
                    } else if (token === 'AdapterNoConnection' || token === 'AdapterNoConnectionBoolean') {
                        const nID = item.id.split('.').slice(2).join('.');
                        let state;
                        if (save) {
                            state = await this.adapter.getForeignStateAsync(`${nID}.info.connection`);
                            this.dataCache[token].data[`${nID}.info.connection`] = state;
                        } else {
                            state = this.dataCache[token].data[`${nID}.info.connection`];
                        }
                        if (state && !state.val) {
                            withProblems++;
                            if (token === 'AdapterNoConnectionBoolean') {
                                return true;
                            }
                        }
                        total++;
                    }
                }
                if (token === 'AdapterNoConnectionBoolean' || token === 'AdapterStoppedBoolean') {
                    return false;
                }
                return `(${withProblems}/${total})`;
            }
        }
        return null;
    };

    async init(panels: Partial<Panel.panelConfigPartial>[]): Promise<void> {
        await this.statesControler.setInternalState(
            '///time',
            await this.getCurrentTime(),
            true,
            {
                name: '',
                type: 'number',
                role: 'value.time',
                read: true,
                write: false,
            },
            this.getCurrentTime,
        );
        await this.statesControler.setInternalState(
            '///timeString',
            await this.getCurrentTimeString(),
            true,
            {
                name: '',
                type: 'string',
                role: 'text',
                read: true,
                write: false,
            },
            this.getCurrentTimeString,
        );
        await this.statesControler.setInternalState(
            '///date',
            await this.getCurrentTime(),
            true,
            {
                name: '',
                type: 'number',
                role: 'value.time',
                read: true,
                write: false,
            },
            this.getCurrentTime,
        );
        await this.statesControler.setInternalState(
            `///AdapterNoConnection`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///AdapterStopped`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///AdapterNoConnectionBoolean`,
            true,
            true,
            getInternalDefaults('boolean', 'indicator', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///AdapterStoppedBoolean`,
            true,
            true,
            getInternalDefaults('boolean', 'indicator', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///cmd/NotificationCustomLeft`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///cmd/NotificationCustomMid`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///cmd/NotificationCustomRight`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        await this.statesControler.setInternalState(
            `///cmd/NotificationCustomID`,
            '',
            true,
            getInternalDefaults('string', 'text', false),
            this.onInternalCommand,
        );
        //const newPanels = [];
        // erzeuge übergeordneten channel
        await this.library.writedp(`panels`, undefined, genericStateObjects.panel._channel);

        await this.library.writedp(`pagePopup`, undefined, genericStateObjects.panel.panels.pagePopup._channel);

        for (const key of Object.keys(genericStateObjects.panel.panels.pagePopup)) {
            if (key !== '_channel') {
                await this.library.writedp(
                    `pagePopup.${key}`,
                    undefined,
                    genericStateObjects.panel.panels.pagePopup[
                        key as keyof typeof genericStateObjects.panel.panels.pagePopup
                    ],
                );
            }
        }
        await this.library.writedp(
            `screensaverNotify`,
            undefined,
            genericStateObjects.panel.panels.screensaverNotify._channel,
        );
        await this.library.writedp(
            `screensaverNotify.id`,
            undefined,
            genericStateObjects.panel.panels.screensaverNotify.id,
        );
        void this.systemNotification.init();
        await this.initTrashPagesState();

        // A second entry with an id already in use (#899) does not start - only the first entry of an id runs.
        // addPanel takes the first entry of a topic: a topic that first belongs to a duplicate is skipped, the topic
        // of an earlier entry (exact copy) starts only once.
        const configured = this.adapter.config.panels ?? [];
        const skippedTopics = new Set<string>();
        const onceTopics = new Set<string>();
        for (const index of duplicatePanelIdIndexes(configured)) {
            const entry = configured[index];
            this.log.warn(
                `Panel ${entry.name} (topic ${entry.topic}, id ${entry.id}) uses the id of another panel entry and is not started - remove the duplicate in the admin!`,
            );
            if (configured.findIndex(p => p?.topic === entry.topic) === index) {
                skippedTopics.add(entry.topic);
            } else {
                onceTopics.add(entry.topic);
            }
        }
        const startedTopics = new Set<string>();

        const tasks: Promise<boolean>[] = [];
        for (const panelConfig of panels) {
            if (panelConfig === undefined) {
                continue;
            }
            const topic = panelConfig.topic;
            if (topic !== undefined) {
                if (skippedTopics.has(topic) || (onceTopics.has(topic) && startedTopics.has(topic))) {
                    continue;
                }
                startedTopics.add(topic);
            }

            tasks.push(this.addPanel(structuredClone(panelConfig)));
        }

        await Promise.all(tasks);
        void this.minuteLoop();
        void this.hourLoop();
        this.scheduleTrashRefresh();
        await this.checkOnlineVersion();
        await this.getTrashDaten(true);
        this.log.info(`${this.panels.length} Panels initialized`);
    }

    /**
     * Marks a panel as switched off in the states the admin reads.
     *
     * Without this the panel keeps the status of the previous run - usually `connected` - and the
     * panel overview would show a panel as running that was never started.
     *
     * @param panelId - id of the panel, the part between `panels.` and the next dot
     */
    setDeactivatedStatus = async (panelId: string): Promise<void> => {
        await this.library.writedp(
            `panels.${panelId}.status`,
            adminShareConfig.reversePanelStatusStates('deactivated'),
            definition.genericStateObjects.panel.panels.status,
        );
        await writePanelOnline(this.library, `panels.${panelId}.info`, false);
    };

    addPanel = async (panel: Partial<Panel.panelConfigPartial>): Promise<boolean> => {
        let index = this.panels.findIndex(p => p.topic === panel.topic);
        if (index !== -1) {
            this.adapter.testSuccessful = false;
            this.adapter.log.error(`Panel ${panel.name} with topic ${panel.topic} already exists`);
            return false;
        }
        index = this.adapter.config.panels.findIndex(p => p.topic === panel.topic);
        if (index === -1) {
            this.adapter.testSuccessful = false;
            this.adapter.log.error(`Panel ${panel.name} with topic ${panel.topic} not found in config`);
            return false;
        }

        // keep the configuration before it is bound to this controller: a reload by a script
        // configuration replaces it, and web panels and re-activations are built from it
        const pristine = structuredClone(panel);
        panel.name = this.adapter.config.panels[index].id;
        panel.friendlyName = this.adapter.config.panels[index].name;
        if (!this.library.isPanelActivated(panel.name)) {
            this.log.info(`Panel ${panel.friendlyName} (${panel.name}) is deactivated, skipping initialization.`);
            await this.setDeactivatedStatus(panel.name);
            return false;
        }
        panel.controller = this;
        panel.scriptName = panel.scriptName || 'missing';
        if (this.adapter.config.panels[index].kind === 'web') {
            // a standalone web panel: no Tasmota, the browsers talk through the channel of the manager
            if (!this.virtualPanelManager) {
                this.log.warn(`Web panel ${panel.friendlyName} (${panel.topic}) skipped - web panels are disabled`);
                return false;
            }
            panel.kind = 'web';
            panel.channel = this.virtualPanelManager.channelFor(this.adapter.config.panels[index].topic);
        }
        const model = panel.model ?? this.adapter.config.panels[index].model;
        if (panel.kind !== 'web' && model && isWebModel(model)) {
            // the smartphone models exist only for standalone web panels
            this.adapter.testSuccessful = false;
            this.log.error(
                `Panel ${panel.friendlyName} (${panel.topic}) is a hardware panel with the web model ${model} - not created. Choose eu, us-l, us-p or knob.`,
            );
            return false;
        }

        const newPanel = await Panel.Panel.create(this.adapter, panel as Panel.panelConfigPartial);
        if (await newPanel.isValid()) {
            await newPanel.init();

            // remember the configuration before the panel is visible: a web clone created right
            // after is built from it
            const known = this.options.panels.findIndex(p => p && p.topic === pristine.topic);
            if (known === -1) {
                this.options.panels.push(pristine);
            } else {
                this.options.panels[known] = pristine;
            }
            this.panels.push(newPanel);
            newPanel.markInitDone();
            this.log.debug(`Panel ${newPanel.name} created`);
            return true;
        }
        await newPanel.setStatus('error');
        await newPanel.delete();
        this.adapter.testSuccessful = false;
        this.log.error(`Panel ${panel.name} has a invalid configuration.`);
        return false;
    };

    removePanel = async (panel: Panel.Panel): Promise<void> => {
        const index = this.panels.findIndex(p => p.topic === panel.topic);
        if (index !== -1) {
            this.panels.splice(index, 1);
            await panel.delete();
            this.log.info(`Panel ${panel.topic} removed!`);
        } else {
            this.log.error(`Panel ${panel.topic} not found`);
        }
        if (!panel.isVirtual && this.virtualPanelManager) {
            await this.virtualPanelManager.removeClonesOf(panel.topic);
        }
    };

    /**
     * The configuration of a panel of the admin table (hardware or standalone web panel), looked
     * up by its topic or, as a fallback, by its id. A web clone is built from it.
     *
     * @param topicOrId topic or id of the panel
     * @returns the configuration as handed to the controller, or undefined
     */
    getPanelConfig(topicOrId: string): Partial<Panel.panelConfigPartial> | undefined {
        let config = this.options.panels.find(p => p && p.topic === topicOrId);
        if (!config) {
            const topic = this.adapter.config.panels.find(p => p.id === topicOrId)?.topic;
            config = topic ? this.options.panels.find(p => p && p.topic === topic) : undefined;
        }
        return config;
    }

    /**
     * Create a web clone of a hardware panel with its own message channel.
     * Unlike addPanel the topic is not checked against the admin panel table - the clone
     * carries a topic of its own (`<topic>/web`) and shares the states tree of the hardware
     * panel (`name` = id of the hardware panel).
     *
     * @param config clone of the real panel's configuration, name/topic/friendlyName/sourceTopic already set
     * @param channel the in-process channel to the browser
     * @returns the panel, or undefined if the configuration is invalid
     */
    async addVirtualPanel(
        config: Partial<Panel.panelConfigPartial>,
        channel: PanelChannel,
    ): Promise<Panel.Panel | undefined> {
        await this.initPromise;
        if (this.unload || !config.topic || !config.name) {
            return undefined;
        }
        if (this.panels.some(p => p.topic === config.topic)) {
            this.log.error(`Web panel ${config.name} with topic ${config.topic} already exists`);
            return undefined;
        }
        config.kind = 'web';
        config.channel = channel;
        config.controller = this;
        config.scriptName = config.scriptName || 'missing';
        const newPanel = await Panel.Panel.create(this.adapter, config as Panel.panelConfigPartial);
        if (await newPanel.isValid()) {
            await newPanel.init();
            this.panels.push(newPanel);
            newPanel.markInitDone();
            this.log.debug(`Web panel ${newPanel.name} created`);
            return newPanel;
        }
        await newPanel.setStatus('error');
        await newPanel.delete();
        this.log.error(`Web panel ${config.name} has a invalid configuration.`);
        return undefined;
    }

    mqttClientConnected = (id: string): boolean | undefined => {
        if (id === this.mqttClient.clientId) {
            return true;
        }
        const index = panelIndexForMqttClient(
            id,
            this.panels.map(p => ({
                clientName: this.library.cleandp(p.friendlyName),
                macId: p.name,
                isVirtual: p.isVirtual,
            })),
        );
        if (index !== -1) {
            void this.panels[index].setStatus('connected');
            if (this.panels[index].initDone) {
                this.panels[index].restartLoops();
                return true;
            }
        }
        return false;
    };

    async setGlobalNotificationDismiss(id: string): Promise<void> {
        if (!id) {
            return;
        }
        for (const panel of this.panels) {
            if (panel.screenSaver) {
                await panel.screenSaver.setGlobalNotificationDismiss(id);
            }
        }
    }

    async setGlobalAlarmStatus(name: string, status: AlarmStates): Promise<void> {
        for (const page of this.getGlobalAlarmPages(name)) {
            await page.setStatusGlobal(status);
        }
    }

    /**
     * @param name page name of an alarm page with shared status
     * @returns the instances of this page on all panels
     */
    private getGlobalAlarmPages(name: string): PageAlarm[] {
        const result: PageAlarm[] = [];
        for (const panel of this.panels) {
            const page = panel.getPagebyUniqueID(name);
            if (page instanceof PageAlarm && page.isGlobal) {
                result.push(page);
            }
        }
        return result;
    }

    /**
     * PIN lockout shared by all instances of an alarm page with shared status.
     *
     * @param name page name
     * @returns the shared lockout state, created on first use
     */
    getGlobalPinLock(name: string): PinLock {
        let lock = this.globalPinLocks.get(name);
        if (!lock) {
            lock = new PinLock(this.adapter, () => void this.updateGlobalAlarmPages(name));
            this.globalPinLocks.set(name, lock);
        }
        return lock;
    }

    /**
     * Refresh all instances of an alarm page with shared status (only visible ones send).
     *
     * @param name page name
     * @returns Promise that resolves after all updates
     */
    async updateGlobalAlarmPages(name: string): Promise<void> {
        for (const page of this.getGlobalAlarmPages(name)) {
            await page.update();
        }
    }

    async delete(): Promise<void> {
        this.unload = true;
        if (this.minuteLoopTimeout) {
            this.adapter.clearTimeout(this.minuteLoopTimeout);
        }
        if (this.dateUpdateTimeout) {
            this.adapter.clearTimeout(this.dateUpdateTimeout);
        }
        if (this.dailyIntervalTimeout) {
            this.adapter.clearInterval(this.dailyIntervalTimeout);
        }
        if (this.trashRefreshTimeout) {
            this.adapter.clearTimeout(this.trashRefreshTimeout);
        }
        if (this.trashPickupTimeout) {
            this.adapter.clearTimeout(this.trashPickupTimeout);
            this.trashPickupTimeout = undefined;
        }
        for (const lock of this.globalPinLocks.values()) {
            lock.clear();
        }
        this.globalPinLocks.clear();
        if (this.systemNotification) {
            await this.systemNotification.delete();
        }
        if (this.virtualPanelManager) {
            await this.virtualPanelManager.deleteAll();
        }
        await this.alexaTimers?.deleteAll();
        if (this.statesControler) {
            await this.statesControler.delete();
        }
        const tasks: Promise<void>[] = [];
        for (const a of this.panels) {
            if (a) {
                tasks.push(a.delete());
            }
        }
        await Promise.all(tasks);
        this.panels = [];
        this.dataCache = {};
        await super.delete();
    }
    async setPopupNotification(data: unknown): Promise<void> {
        let temp: any;
        try {
            temp = typeof data === 'string' ? JSON.parse(data) : data;
        } catch {
            this.log.error('setPopupNotification: Invalid data format, must be valid JSON or object');
            return;
        }
        this.log.debug(`setPopupNotification called with data: ${JSON.stringify(temp)}`);
        const details: PagePopupDataDetails = {
            id: typeof temp.id === 'string' ? temp.id : 'missing',
            priority: typeof temp.priority === 'number' ? temp.priority : 50,
            alwaysOn: typeof temp.alwaysOn === 'boolean' ? temp.alwaysOn : true,
            type: typeof temp.type === 'string' ? temp.type : 'information',
            global: temp.global !== false,
            headline: typeof temp.headline === 'string' ? temp.headline : 'Missing Headline',
            headlineFont: adminShareConfig.headlineFontOf(temp.headlineFont),
            text: typeof temp.text === 'string' ? temp.text : 'Missing Text',
            buttonLeft: typeof temp.buttonLeft === 'string' ? temp.buttonLeft : '',
            buttonMid: typeof temp.buttonMid === 'string' ? temp.buttonMid : '',
            buttonRight: typeof temp.buttonRight === 'string' ? temp.buttonRight : '',
            icon: typeof temp.icon === 'string' ? temp.icon : undefined,
            iconColor: temp.iconColor != null ? getRGBFromValue(temp.iconColor) : undefined,
            iconBlinkColor: temp.iconBlinkColor != null ? getRGBFromValue(temp.iconBlinkColor) : undefined,
            largeIcon: temp.largeIcon === true,
            buttonLeftIcon: typeof temp.buttonLeftIcon === 'string' ? temp.buttonLeftIcon : undefined,
            buttonRightIcon: typeof temp.buttonRightIcon === 'string' ? temp.buttonRightIcon : undefined,
            // undefined is left out of the JSON: an entry without `signal` stays as it was
            signal: temp.signal === true ? true : undefined,
            blink: temp.blink === true || temp.blink === 1 ? true : undefined,
            color1: temp.color1 != null ? getRGBFromValue(temp.color1) : undefined,
            color2: temp.color2 != null ? getRGBFromValue(temp.color2) : undefined,
            textSize:
                typeof temp.textSize === 'string'
                    ? temp.textSize
                    : typeof temp.textSize === 'number'
                      ? String(temp.textSize)
                      : undefined,
            colorHeadline: temp.colorHeadline != null ? getRGBFromValue(temp.colorHeadline) : undefined,
            colorText: temp.colorText != null ? getRGBFromValue(temp.colorText) : undefined,
            colorButtonLeft: temp.colorButtonLeft != null ? getRGBFromValue(temp.colorButtonLeft) : undefined,
            colorButtonMid: temp.colorButtonMid != null ? getRGBFromValue(temp.colorButtonMid) : undefined,
            colorButtonRight: temp.colorButtonRight != null ? getRGBFromValue(temp.colorButtonRight) : undefined,
            buzzer: !temp.buzzer || !(temp.buzzer === true || typeof temp.buzzer === 'string') ? false : temp.buzzer,
        };
        /**
         type PagePopupDataDetails = {
             headline: string;
             headlineFont?: 1 | 2; // font of the headline (TFT 6.4.0): 1 icons (Latin-1 only), 2 all characters, missing = standard
             text: string;
             panel?: string | string[];
             global?: boolean; // without panel default is true
             priority?: number;
             type?: 'information' | 'acknowledge';
             id?: string;
             colorHeadline?: {r:number,g:number,b:number} | string;
             buttonLeft?: string;
             colorButtonLeft?: {r:number,g:number,b:number} | string;
             buttonMid?: string;
             colorButtonMid?: {r:number,g:number,b:number} | string;
             buttonRight?: string;
             colorButtonRight?: {r:number,g:number,b:number} | string;
             colorText?: {r:number,g:number,b:number} | string;
             textSize?: string;
             icon?: string;
             iconColor?: {r:number,g:number,b:number};
             iconBlinkColor?: {r:number,g:number,b:number} | string; // icon alternates with iconColor every second (TFT 6.4.0+, web panels)
             largeIcon?: boolean; // true: big icon (popupNotify3, TFT 6.2.0+, web panels)
             buttonLeftIcon?: string; // popupNotify3 (TFT 6.2.0+), MDI name
             buttonRightIcon?: string; // popupNotify3 (TFT 6.2.0+), MDI name
             signal?: boolean; // true: popupNotify4, whole display in color1/color2 (knob only, others ignore it)
             blink?: boolean; // popupNotify4: changes every second
             color1?: {r:number,g:number,b:number} | string; // popupNotify4: ground, default red
             color2?: {r:number,g:number,b:number} | string; // popupNotify4: icon (default white), without icon second color of the ground (default black)
             alwaysOn?: boolean;
             buzzer?: boolean | string;
         };
         */
        const { panels, missing } = resolvePanelTargets(this.panels, temp.panel);
        for (const pName of missing) {
            this.log.error(`setPopupMessage: Panel ${pName} not found`);
        }
        // a web clone shares name and internal states with its hardware panel - once per name
        const names = uniquePanelNames(panels);
        details.global = details.global && names.length > 1;
        for (const name of names) {
            await this.statesControler.setInternalState(
                `${name}/cmd/popupNotificationCustom`,
                JSON.stringify(details),
                false,
            );
        }
    }
    /**
     * sendTo `screensaverNotify`: without `id` the single notification of the screensaver (heading/headline, text,
     * enabled - as the `cmd.screenSaver.*Notification` states), with `id` an entry of the queue of the screensaver
     * (fields of `setPopupNotification`). `panel`: name, friendlyName or topic, string or array, missing = all panels.
     *
     * @param data the message of the sendTo
     * @returns true when at least one panel got the message
     */
    async screensaverNotify(data: unknown): Promise<boolean> {
        if (typeof data !== 'object' || data === null || Array.isArray(data)) {
            this.log.warn(`Invalid message in screensaverNotify: ${JSON.stringify(data)}`);
            return false;
        }
        const message: Record<string, unknown> = { ...data };
        const { panels, missing } = resolvePanelTargets(this.panels, message.panel);
        for (const pName of missing) {
            this.log.warn(`Panel ${pName} not exists!`);
        }
        const names = uniquePanelNames(panels.filter(p => p.screenSaver));
        if (names.length === 0) {
            return false;
        }
        const details = parseScreensaverNotifyDetails(message);
        if (details) {
            details.global = details.global && names.length > 1;
            for (const name of names) {
                await this.statesControler.setInternalState(
                    `${name}/cmd/screensaverNotificationCustom`,
                    JSON.stringify(details),
                    false,
                );
            }
            return true;
        }
        const heading =
            typeof message.heading === 'string'
                ? message.heading
                : typeof message.headline === 'string'
                  ? message.headline
                  : undefined;
        const enabled = !!message.enabled;
        for (const name of names) {
            // off: switch off first - a new heading/text must not show up for a moment before
            if (!enabled) {
                await this.statesControler.setInternalState(
                    `${name}/cmd/screensaverActivateNotification`,
                    false,
                    false,
                );
            }
            if (heading !== undefined) {
                await this.statesControler.setInternalState(
                    `${name}/cmd/screensaverHeadingNotification`,
                    heading,
                    false,
                );
            }
            if (typeof message.text === 'string') {
                await this.statesControler.setInternalState(
                    `${name}/cmd/screensaverTextNotification`,
                    message.text,
                    false,
                );
            }
            if (enabled) {
                await this.statesControler.setInternalState(`${name}/cmd/screensaverActivateNotification`, true, false);
            }
        }
        return true;
    }

    async notificationToPanel(): Promise<void> {
        if (!this.panels) {
            return;
        }
        await this.statesControler.setInternalState('///Notifications', true, true);
    }

    checkOnlineVersion = async (): Promise<void> => {
        await this.writeTFTVersion();
        //await this.getTasmotaVersion();
    };

    async writeTFTVersion(): Promise<void> {
        try {
            const result = await this.adapter.getVersionsJson();

            const data = result;
            if (!data) {
                this.log.error('No version data received.');
                return;
            }

            this.globalPanelInfo.availableTftFirmwareVersion = result;

            this.globalPanelInfo.availableTasmotaFirmwareVersion = getTasmotaVersionFromJson(
                result,
                this.adapter.config.useBetaTFT === true,
            );

            for (const panel of this.panels) {
                await panel.writeInfo();
            }
        } catch {
            // nothing
        }
    }
    async getTasmotaVersion(): Promise<string> {
        try {
            const result = await this.adapter.getVersionsJson();
            if (!result) {
                this.log.error('No version data received.');
                return '';
            }
            // Filter JSON by "tag_name" and write to variable
            const TasmotaVersionOnline = getTasmotaVersionFromJson(result, this.adapter.config.useBetaTFT === true);

            this.globalPanelInfo.availableTasmotaFirmwareVersion = TasmotaVersionOnline;
            for (const panel of this.panels) {
                panel.info.tasmota.onlineVersion = panel.tasmotaOnlineVersion;
                await panel.writeInfo();
            }
        } catch {
            // do nothing
        }
        return this.globalPanelInfo?.availableTasmotaFirmwareVersion ?? '';
    }

    /**
     * Baut ein zusammengefasstes Farb-Objekt aus allen Color-Accordion Arrays.
     * Nimmt Color.defaultTheme als Basis und überschreibt nur definierte Werte.
     *
     */
    private buildCustomColorTheme(): ColorThemenInterface {
        return Color.buildCustomTheme(this.adapter.config, (key, value) => {
            this.log.debug(`Color property ${key} with value ${value} is not valid and will be ignored.`);
        });
    }

    /**
     * Plans the daily update of the trash dates at 00:01 local time, in addition to the 6 hour run of
     * `hourLoop`. The time is calculated anew each day, a fixed interval would drift on a DST change.
     */
    private scheduleTrashRefresh(): void {
        if (this.unload || this.adapter.unload) {
            return;
        }
        const now = new Date();
        this.trashRefreshTimeout = this.adapter.setTimeout(
            () => this.runTrashRefresh(),
            getNextTrashRefresh(now).getTime() - now.getTime(),
        );
    }

    /**
     * One daily update of the trash dates. A failure must not end the daily updates.
     */
    private async runTrashRefresh(): Promise<void> {
        try {
            await this.getTrashDaten();
        } catch (e) {
            this.log.error(`Daily trash update failed: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
        }
        this.scheduleTrashRefresh();
    }

    /**
     * Creates the internal state of the templates `text.trash.*` with one empty entry per trash page.
     *
     * Has to run before the panels are created: a data item whose internal state does not exist yet is
     * dropped for good (`Dataitem.isValidAndInit`), the item would never hide and never update. The empty
     * entries also keep the order of the page configuration, a page whose source fails on the first run
     * stays the first page.
     */
    async initTrashPagesState(): Promise<void> {
        for (const entry of this.adapter.config.pageConfig ?? []) {
            if (entry.card === 'cardTrash') {
                this.trashPages[entry.uniqueName] = [];
            }
        }
        await this.statesControler.setInternalState(
            definition.trashPagesState,
            '',
            false,
            getInternalDefaults('string', 'text', false),
        );
        await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
        await this.cleanUpTrashStates();
    }

    /**
     * @param uniqueName unique name of a trash page
     * @returns the id of its folder of dates below the adapter, `trash.<page>`
     */
    private trashStatesId(uniqueName: string): string {
        return `trash.${this.library.cleandp(uniqueName, false, true)}`;
    }

    /**
     * Deletes below `trash.` what no trash page writes any more: channels `<n>` from `stateCount` on, the folders of
     * pages that are gone or write no dates, and `trash` itself when nothing is left.
     */
    private async cleanUpTrashStates(): Promise<void> {
        try {
            const counts = new Map<string, number>();
            for (const entry of this.adapter.config.pageConfig ?? []) {
                if (entry.card === 'cardTrash') {
                    const count = getTrashSettings(entry).stateCount;
                    if (count > 0) {
                        counts.set(this.trashStatesId(entry.uniqueName), count);
                    }
                }
            }
            const prefix = `${this.adapter.namespace}.`;
            const objects = await this.adapter.getForeignObjectsAsync(`${prefix}trash.*`);
            const remove = new Set<string>();
            for (const fullId of Object.keys(objects ?? {})) {
                if (!fullId.startsWith(`${prefix}trash.`)) {
                    continue;
                }
                const parts = fullId.slice(prefix.length).split('.');
                const page = parts.slice(0, 2).join('.');
                const count = counts.get(page);
                if (count === undefined) {
                    remove.add(page);
                } else if (parts.length >= 3 && !(/^\d+$/.test(parts[2]) && Number(parts[2]) < count)) {
                    remove.add(parts.slice(0, 3).join('.'));
                }
            }
            if (counts.size === 0 && (remove.size > 0 || (await this.adapter.getObjectAsync('trash')))) {
                remove.clear();
                remove.add('trash');
            }
            for (const id of remove) {
                // the states in the memory of the library and the objects
                await this.library.cleanUpTree([], [`${id}.`], id.split('.').length);
                if (await this.adapter.getObjectAsync(id)) {
                    await this.adapter.delObjectAsync(id, { recursive: true });
                }
                this.log.debug(`Trash states: deleted ${id}`);
            }
        } catch (e) {
            this.log.warn(`Trash states: clean up failed: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    /**
     * Writes the first `stateCount` shown dates of a trash page to `trash.<page>.<n>`, channels without a date are
     * emptied. Only changed values are written (library.writedp).
     *
     * @param entry the trash page
     * @param entry.uniqueName unique name of the page
     * @param shown the shown dates, the value of `///pageTrash_<page>`
     */
    private async writeTrashStates(
        entry: TrashEntrySettings & { uniqueName: string },
        shown: readonly TrashMessage[],
    ): Promise<void> {
        const { pickup, stateCount: count } = getTrashSettings(entry);
        if (count === 0) {
            return;
        }
        const defs = definition.genericStateObjects.trash;
        const base = this.trashStatesId(entry.uniqueName);
        await this.library.writedp('trash', undefined, { ...defs._channel, common: { ...defs._channel.common } });
        await this.library.writedp(base, undefined, {
            ...defs.page,
            common: { ...defs.page.common, name: entry.uniqueName },
        });
        for (let n = 0; n < count; n++) {
            const m: TrashMessage | undefined = shown[n];
            const id = `${base}.${n}`;
            await this.library.writedp(id, undefined, { ...defs.entry, common: { ...defs.entry.common } });
            const values: ['date' | 'color' | 'icon' | 'text', ioBroker.StateValue][] = [
                ['date', m ? trashPickupDate(m, pickup) : 0],
                ['color', m ? trashColorHex(m.color) : ''],
                ['icon', m ? m.icon : ''],
                ['text', m ? m.text : ''],
            ];
            for (const [key, val] of values) {
                const def = defs[key];
                await this.library.writedp(`${id}.${key}`, val, { ...def, common: { ...def.common } });
            }
        }
    }

    async getTrashDaten(init: boolean = false): Promise<void> {
        try {
            if (!this.adapter.config.pageConfig) {
                this.log.debug('No pageConfig available, skipping trash data update.');
                return;
            }
            const trashEntries = this.adapter.config.pageConfig.filter(e => e.card === 'cardTrash');
            this.log.debug(`Found ${trashEntries.length} trash card configurations.`);
            let trashPagesChanged = false;

            for (const entry of trashEntries) {
                try {
                    const state = entry.trashState || '';

                    let result: { messages: TrashMessage[]; error?: unknown };
                    if (entry.trashImport) {
                        if (!state) {
                            this.log.warn(`No trash state defined for entry: ${entry.uniqueName}`);
                            continue;
                        }

                        const daten = await this.adapter.getForeignStateAsync(state);
                        if (!daten || !daten.val || daten.val === null || daten.val === '') {
                            this.log.warn(`Trash state ${state} has no data .`);
                            continue;
                        }

                        this.log.debug(`Processing trash data from state ${state} for entry ${entry.uniqueName}`);
                        result = await getTrashDataFromState(daten.val, entry);
                    } else {
                        if (!entry.trashFile || typeof entry.trashFile !== 'string' || entry.trashFile.trim() === '') {
                            this.log.warn(`No trash .ics-file defined for entry: ${entry.uniqueName}`);
                            continue;
                        }
                        this.log.debug(
                            `Processing trash data from file ${entry.trashFile} for entry ${entry.uniqueName}`,
                        );
                        result = await getTrashDataFromFile(entry, this.adapter);
                    }
                    if (result.error) {
                        this.log.error(
                            `Error processing trash data for ${entry.uniqueName}: ${JSON.stringify(result.error)}`,
                        );
                        continue;
                    }

                    const messages = result.messages;
                    this.trashSource = { ...this.trashSource, [entry.uniqueName]: messages };
                    // a pickup of today is gone from the pickup time on - on the page and in the templates
                    const shown = trashMessagesAfterPickup(messages, getTrashSettings(entry).pickup, Date.now());
                    // a new object: the same one again would not count as a change for the triggers
                    this.trashPages = { ...this.trashPages, [entry.uniqueName]: shown };
                    trashPagesChanged = true;

                    if (init) {
                        await this.statesControler.setInternalState(
                            `///pageTrash_${entry.uniqueName}`,
                            '',
                            false,
                            getInternalDefaults('string', 'text', false),
                        );
                        this.log.debug(`Set InternalState for ///pageTrash_${entry.uniqueName}`);
                        await this.adapter.delay(10);
                    }
                    await this.statesControler.setInternalState(`///pageTrash_${entry.uniqueName}`, shown, false);
                    await this.writeTrashStates(entry, shown);

                    this.log.debug(`count of trash messages : ${shown.length}`);
                    this.log.debug(`Trash message for entry ${entry.uniqueName}: ${JSON.stringify(shown)}`);
                } catch (error: any) {
                    this.log.error(`Error processing trash entry ${entry.uniqueName}: ${error.message}`);
                }
            }
            if (trashPagesChanged) {
                await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
            }
            await this.refreshTrashPickups();
        } catch (error: any) {
            this.log.error(`getTrashDaten error: ${error.message}`);
        }
    }

    /**
     * Brings the trash pages up to the current time without reading the sources again: a pickup that is over at the
     * pickup time of its page - without one at the time of its event - leaves the page and
     * `definition.trashPagesState`. Plans itself for the next such end with the adapter timer; all-day events without
     * a pickup time end at midnight, the daily read of the sources takes care of them.
     */
    async refreshTrashPickups(): Promise<void> {
        if (this.trashPickupTimeout) {
            this.adapter.clearTimeout(this.trashPickupTimeout);
            this.trashPickupTimeout = undefined;
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        const now = Date.now();
        const times: number[] = [];
        let changed = false;
        for (const entry of this.adapter.config.pageConfig ?? []) {
            if (entry.card !== 'cardTrash') {
                continue;
            }
            const source = this.trashSource[entry.uniqueName];
            const { pickup } = getTrashSettings(entry);
            if (!source || (!pickup && !source.some(trashHasOwnTime))) {
                continue;
            }
            for (const m of source) {
                const end = pickup || trashHasOwnTime(m) ? trashPickupEnd(m, pickup) : undefined;
                if (end !== undefined) {
                    times.push(end);
                }
            }
            const shown = trashMessagesAfterPickup(source, pickup, now);
            // a date behind the shown ones can move up, so the length alone does not tell
            const before = this.trashPages[entry.uniqueName];
            if (shown.length !== before?.length || shown.some((m, i) => m !== before[i])) {
                this.trashPages = { ...this.trashPages, [entry.uniqueName]: shown };
                changed = true;
                await this.statesControler.setInternalState(`///pageTrash_${entry.uniqueName}`, shown, false);
                await this.writeTrashStates(entry, shown);
            }
        }
        if (changed) {
            await this.statesControler.setInternalState(definition.trashPagesState, this.trashPages, false);
        }
        const delay = nextTrashChangeDelay(times, now);
        if (delay !== undefined && !this.unload && !this.adapter.unload) {
            // a little later: the timer must not run a moment before the change
            this.trashPickupTimeout = this.adapter.setTimeout(() => {
                this.trashPickupTimeout = undefined;
                this.refreshTrashPickups().catch((e: unknown) =>
                    this.log.error(`Trash pickup update failed: ${e instanceof Error ? e.message : String(e)}`),
                );
            }, delay + 500);
        }
    }
}

/**
 * @param color color of a trash date
 * @returns `#rrggbb`, empty for an invalid color
 */
function trashColorHex(color: RGB): string {
    const valid = [color.r, color.g, color.b].every(c => Number.isInteger(c) && c >= 0 && c <= 255);
    return valid ? Color.ConvertRGBtoHex(color.r, color.g, color.b) : '';
}
