import React from 'react';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { downloadJson } from './downloadJson';
import {
    Alert,
    Checkbox,
    FormControlLabel,
    FormHelperText,
    Autocomplete,
    Box,
    Select,
    TextField,
    MenuItem,
    CircularProgress,
    InputLabel,
    Typography,
    type SelectChangeEvent,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControl,
    IconButton,
    Chip,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import AddIcon from '@mui/icons-material/Add';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import {
    defaultWebLinkSettings,
    loadWebLinkSettings,
    openWebPanel,
    webHostOf,
    webLinkSettingsOf,
    webPanelUrl,
    type WebLinkSettings,
} from './webPanelUrl';
import ConfigIP from './components/ConfigIP';
import PanelButtonDialog, { type PanelButtonSide } from './components/PanelButtonDialog';
import type { AdminButtonDoubleFunction, AdminButtonFunction, PanelModel } from '../../src/lib/types/adminShareConfig';
import {
    hardwarePanelModels,
    isPanelModel,
    panelModels,
    webPanelButtonsDefault,
} from '../../src/lib/types/adminShareConfig';
import {
    buildPanelConfigExport,
    pagesWithStrippedSecrets,
    panelConfigExportFileName,
    panelPagesWithSecrets,
    panelSettingStateIds,
    type PageSecretField,
} from '../../src/lib/types/panelConfigExport';
import { migratePanelTopic } from '../../src/lib/types/panelTopicMigration';
import PanelExportSecretsDialog from './components/PanelExportSecretsDialog';
import PanelImportDialog, { type PanelImportNativeValues } from './components/PanelImportDialog';
import NsPanelTsImportDialog from './components/NsPanelTsImportDialog';
import TransformIcon from '@mui/icons-material/Transform';
import { PanelStatusBadge } from './components/PanelStatusBadge';
import { resolveTasmotaTimeZone, uniqueTasmotaTimeZones, type TasmotaTimeZone } from './tasmotaTimeZones';
import { DocButton, DocHelp, DocTooltip } from './components/DocHelp';
import type { KnobAccelerationSocket } from './components/KnobAccelerationSlider';
import { KnobPanelSettings } from './components/KnobPanelSettings';
import {
    KNOB_INIT_CHECK_COMMAND,
    isKnobSetupUnknown,
    knobAccelerationStateId,
    knobAlarmInputStateId,
} from './knobAdmin';
import { isKnobModel, knobPanelConfig, type KnobPanelConfig } from '../../src/lib/types/knob';

interface PanelConfig {
    id?: string;
    ip?: string;
    name?: string;
    topic?: string;
    model?: string;
    /** missing = tasmota; a web panel (`kind: 'web'`) has no hardware behind it */
    kind?: 'tasmota' | 'web';
    /** action of the left hardware button; missing = the configuration script decides */
    buttonLeft?: AdminButtonFunction;
    /** action of the right hardware button; missing = the configuration script decides */
    buttonRight?: AdminButtonFunction;
    /** double press of the left hardware button (admin only); missing = none */
    buttonLeftDouble?: AdminButtonDoubleFunction | null;
    /** double press of the right hardware button (admin only); missing = none */
    buttonRightDouble?: AdminButtonDoubleFunction | null;
    /** "panel uses no script": configured in the admin (+ global script) only, a local panel script is rejected */
    noScript?: boolean;
    /** web panel only: show the two hardware buttons below the display; missing = default of the model */
    webButtons?: boolean;
    /** model `knob` only: operating mode and focus timeout; missing = defaults */
    knob?: Partial<KnobPanelConfig>;
}

/**
 * The topic of a web panel becomes its URL path (`http(s)://<host>:<port>/<topic>`): letters, digits,
 * `_`, `-` and `/` as separator between non-empty segments.
 */
const WEB_PANEL_TOPIC_PATTERN = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;

/** first path segments the web server uses itself, see `web-server.ts` */
const WEB_PANEL_RESERVED_SEGMENTS: ReadonlySet<string> = new Set(['assets', 'fonts', 'icons', 'auth', 'ws']);

/**
 * `web_` + 12 random lower-case hex characters, unique within the given panels.
 *
 * @param panels existing panels, their ids are avoided
 */
function newWebPanelId(panels: PanelConfig[]): string {
    const bytes = new Uint8Array(6);
    for (;;) {
        crypto.getRandomValues(bytes);
        const id = `web_${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
        if (!panels.some(p => p.id === id)) {
            return id;
        }
    }
}

/** form of the dialog that creates or edits a web panel */
interface WebPanelDialogState {
    open: boolean;
    /** id of the web panel being edited, null = a new one */
    editId: string | null;
    name: string;
    topic: string;
    model: PanelModel;
    /** show the hardware buttons below the display */
    webButtons: boolean;
    /** the user changed webButtons in this dialog - a model change no longer resets it to the default */
    webButtonsTouched: boolean;
    /** settings of the model `knob` */
    knob: KnobPanelConfig;
}

const closedWebPanelDialog: WebPanelDialogState = {
    open: false,
    editId: null,
    name: '',
    topic: '',
    model: 'eu',
    webButtons: webPanelButtonsDefault('eu'),
    webButtonsTouched: false,
    knob: knobPanelConfig(undefined),
};

/** Antwort eines der drei Einrichtungsschritte, siehe `runInitStep` */
interface InitStepAnswer {
    /** Übersetzungsschlüssel des Fehlers, wenn der Schritt fehlgeschlagen ist */
    error?: string;
    /** Übersetzungsschlüssel des Meilensteins */
    result?: string;
    /** Nummer des Schritts */
    step?: number;
    /** nur der letzte Schritt liefert die Panelliste */
    native?: { panels?: PanelConfig[] };
    /** true, wenn die Konfiguration gespeichert werden soll */
    saveConfig?: boolean;
}

/**
 * Prüft, ob die Antwort des Adapters die erwartete Form hat.
 *
 * @param value - die Antwort aus `sendTo`
 * @returns true, wenn es ein Objekt ist - bei einem Timeout ist es der String `timeout`
 */
function isInitStepAnswer(value: unknown): value is InitStepAnswer {
    return !!value && typeof value === 'object';
}

/**
 * JSON text of a value with the keys of every object sorted, so that two configurations with the same
 * content but a different key order compare equal.
 *
 * @param value - any JSON-like value
 * @returns the canonical JSON text
 */
function canonicalJson(value: unknown): string {
    if (Array.isArray(value)) {
        return `[${value.map(v => canonicalJson(v)).join(',')}]`;
    }
    if (value && typeof value === 'object') {
        const entries = Object.entries(value)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
}

/**
 * Whether the admin form differs from the saved instance configuration. Top-level attributes starting
 * with `_` are never saved (form helpers such as `_tasmotaIP`) and are ignored.
 *
 * @param data - current form data
 * @param originalData - saved configuration as the admin knows it
 * @returns `true` when there are unsaved changes
 */
function hasUnsavedNativeChanges(data: unknown, originalData: unknown): boolean {
    const saved = (value: unknown): Record<string, unknown> => {
        const result: Record<string, unknown> = {};
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            for (const [key, v] of Object.entries(value)) {
                if (!key.startsWith('_')) {
                    result[key] = v;
                }
            }
        }
        return result;
    };
    return canonicalJson(saved(data)) !== canonicalJson(saved(originalData));
}

interface PagePanelOverviewState extends ConfigGenericState {
    /** host, port, https, PIN of the web panel server of the instance (see `loadWebLinkSettings`) */
    webLink: WebLinkSettings;
    // Define any additional state properties if needed
    // Aktuelle Eingabe im Zeitzonen-Autocomplete und die dazu passenden Treffer
    timezoneInput: string;
    filteredTimezones: TasmotaTimeZone[];
    // State for alive status of the adapter
    alive: boolean;
    // State for confirmation dialog
    showConfirm: boolean;
    processing: boolean;
    // Meilenstein des zuletzt abgeschlossenen Einrichtungsschritts
    progressMessage: string;

    error: string | null;
    panels: PanelConfig[];
    // State for delete dialog
    showDeleteConfirm: boolean;
    panelToDelete: PanelConfig | null;
    // State for success dialog
    showSuccessConfirm: boolean;
    successMessage: string;
    pendingPanels: PanelConfig[] | null;
    /**
     * Tasmota panel opened with "edit" (id and topic at that moment) - when the setup gives it another topic, its
     * pages, screensaver and navigation overrides follow on save (#899). null = no panel being edited.
     */
    editedPanel: { id: string; topic: string } | null;
    // Map of panel IDs to their online status
    panelOnlineStates: Record<string, boolean>;
    /**
     * `cmd.detachLeft`/`cmd.detachRight` per panel id - a coupled hardware button switches its
     * relay and never reaches the adapter, so an action configured for it has no effect.
     * `null` = the state could not be read.
     */
    panelDetachStates: Record<string, { left: boolean | null; right: boolean | null }>;
    // State for blink animation
    isBlinking: boolean;
    // Lokale Kopien der Tasmota-Eingabefelder (verhindert Cursor-Sprünge)
    localTasmotaIP: string;
    localTasmotaName: string;
    localTasmotaTopic: string;
    localTimezone: string;
    // State für Message Dialog
    showMessageConfirm: boolean;
    /** dialog to create or edit a web panel (kind 'web') */
    webPanelDialog: WebPanelDialogState;
    /** result of the last export of a panel configuration, null = nothing to show */
    exportNotice: { severity: 'success' | 'warning' | 'error'; text: string } | null;
    /** export waiting for the answer whether PINs and passwords go into the file, null = no question open */
    exportSecrets: { panel: PanelConfig; pages: { uniqueName: string; fields: PageSecretField[] }[] } | null;
}

class PagePanelOverview extends ConfigGeneric<ConfigGenericProps & { theme?: any }, PagePanelOverviewState> {
    /** dialog that configures the action of one hardware button of one panel */
    private buttonDialogRef = React.createRef<PanelButtonDialog>();
    /** dialog that imports a panel configuration file into one panel */
    private importDialogRef = React.createRef<PanelImportDialog>();
    private nsPanelTsDialogRef = React.createRef<NsPanelTsImportDialog>();
    private pagesRetryTimeout?: NodeJS.Timeout;
    private blinkTimeout?: NodeJS.Timeout;
    private instance = this.props.oContext.instance ?? '0';
    private adapterName = this.props.oContext.adapterName;

    constructor(props: ConfigGenericProps & { theme?: any }) {
        super(props);
        // Gespeichert wird der Name der Zeitzone; ältere Konfigurationen halten den Tasmota-Befehl
        const timezone = resolveTasmotaTimeZone(props.data.timezone ?? '')?.label ?? '';
        this.state = {
            ...this.state,
            alive: false,
            showConfirm: false,
            processing: false,
            progressMessage: '',
            error: null,
            panels: [],
            showDeleteConfirm: false,
            panelToDelete: null,
            showSuccessConfirm: false,
            successMessage: '',
            pendingPanels: null,
            editedPanel: null,
            panelOnlineStates: {},
            panelDetachStates: {},
            isBlinking: false,
            localTasmotaIP: props.data._tasmotaIP ?? '',
            localTasmotaName: props.data._tasmotaName ?? '',
            localTasmotaTopic: props.data._tasmotaTopic ?? '',
            localTimezone: timezone,
            timezoneInput: timezone,
            filteredTimezones: PagePanelOverview.filterTimezones(''),
            showMessageConfirm: false,
            webPanelDialog: closedWebPanelDialog,
            webLink: webLinkSettingsOf(props.data, defaultWebLinkSettings()),
            exportNotice: null,
            exportSecrets: null,
        };
    }

    /**
     * Reads the settings states of a panel (`cmd.*`, see `panelSettingStates`); states that do not exist or
     * cannot be read are left out.
     *
     * @param panelId id of the panel
     * @returns values by id below `cmd.`
     */
    private async readPanelSettingStates(panelId: string): Promise<Record<string, unknown>> {
        const ids = panelSettingStateIds(panelId, `${this.adapterName}.${this.instance}`);
        const out: Record<string, unknown> = {};
        for (const [key, id] of Object.entries(ids)) {
            try {
                const state = await this.props.oContext.socket.getState(id);
                if (state && state.val != null) {
                    out[key] = state.val;
                }
            } catch {
                // not readable - left out of the export
            }
        }
        return out;
    }

    /** @returns version of the installed adapter, undefined when it cannot be read */
    private async readAdapterVersion(): Promise<string | undefined> {
        try {
            const obj = await this.props.oContext.socket.getObject(
                `system.adapter.${this.adapterName}.${this.instance}`,
            );
            const version: unknown = obj?.common?.version;
            return typeof version === 'string' ? version : undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * Hands the tables changed by an import to the admin in one change: two onChange calls in a row would lose the
     * first one. The user saves afterwards.
     *
     * @param values the changed native tables
     */
    private applyImportNative = async (values: PanelImportNativeValues): Promise<void> => {
        const data = JSON.parse(JSON.stringify(this.props.data ?? {}));
        for (const [key, value] of Object.entries(values)) {
            if (value !== undefined) {
                ConfigGeneric.setValue(data, key, value);
            }
        }
        await new Promise<void>(resolve => this.props.onChange(data, undefined, resolve));
        this.forceUpdate();
    };

    /**
     * Hands a new panel table to the admin. When a panel got a new topic, its pages, screensavers and navigation
     * overrides move to it in the same change (two onChange calls in a row would lose the first one).
     *
     * @param panels the new panel table
     * @param moved old and new topic of the changed panel, undefined = no topic changed
     * @param moved.from previous topic
     * @param moved.to new topic
     */
    private async savePanelsWithTopicMigration(
        panels: PanelConfig[],
        moved: { from: string; to: string } | undefined,
    ): Promise<void> {
        const data = JSON.parse(JSON.stringify(this.props.data ?? {}));
        ConfigGeneric.setValue(data, 'panels', panels);
        if (moved) {
            const changed = migratePanelTopic(data, moved.from, moved.to);
            for (const [key, value] of Object.entries(changed)) {
                if (value !== undefined) {
                    ConfigGeneric.setValue(data, key, value);
                }
            }
        }
        await new Promise<void>(resolve => this.props.onChange(data, undefined, resolve));
    }

    /**
     * @param before topic of the panel before the change, undefined = new panel
     * @param after topic of the panel after the change
     * @returns old and new topic when the topic changed, otherwise undefined
     */
    private static topicChange(
        before: string | undefined,
        after: string | undefined,
    ): { from: string; to: string } | undefined {
        return before && after && before !== after ? { from: before, to: after } : undefined;
    }

    /**
     * Export button of a tile: asks first when pages of the panel hold PINs or passwords, else exports at once.
     *
     * @param panel the panel of the tile
     */
    private handleExportPanel = (panel: PanelConfig): void => {
        if (!panel.id || !panel.topic) {
            return;
        }
        const pages = panelPagesWithSecrets(this.props.data, panel.topic);
        if (pages.length) {
            this.setState({ exportSecrets: { panel, pages } });
            return;
        }
        void this.exportPanel(panel, false);
    };

    /**
     * Answer of the secrets dialog.
     *
     * @param includeSecrets true = PINs and passwords go into the file (explicit choice)
     */
    private handleExportSecretsAnswer = (includeSecrets: boolean): void => {
        const pending = this.state.exportSecrets;
        this.setState({ exportSecrets: null });
        if (pending) {
            void this.exportPanel(pending.panel, includeSecrets);
        }
    };

    /**
     * Writes the configuration of one panel (pages, screensaver, buttons and settings) into a JSON file the
     * browser downloads. Takes the configuration as shown, unsaved changes included.
     *
     * @param panel the panel of the tile
     * @param includeSecrets true = PINs and passwords go into the file
     */
    private async exportPanel(panel: PanelConfig, includeSecrets: boolean): Promise<void> {
        if (!panel.id || !panel.topic) {
            return;
        }
        try {
            const now = new Date();
            const data = buildPanelConfigExport({
                native: this.props.data,
                panel,
                states: await this.readPanelSettingStates(panel.id),
                adapterVersion: await this.readAdapterVersion(),
                includeSecrets,
                now,
            });
            const fileName = panelConfigExportFileName(panel.name || panel.topic, now);
            downloadJson(fileName, data);
            const secrets = pagesWithStrippedSecrets(data);
            const done = this.getText('exportPanelDone').replace('%s', fileName);
            this.setState({
                exportNotice: includeSecrets
                    ? { severity: 'warning', text: `${done} ${this.getText('exportPanelSecretsIncluded')}` }
                    : secrets.length
                      ? {
                            severity: 'warning',
                            text: `${done} ${this.getText('exportPanelSecrets').replace('%s', secrets.join(', '))}`,
                        }
                      : { severity: 'success', text: done },
            });
        } catch (e) {
            this.setState({
                exportNotice: {
                    severity: 'error',
                    text: this.getText('exportPanelFailed').replace('%s', e instanceof Error ? e.message : String(e)),
                },
            });
        }
    }

    /**
     * Link settings for the web panels: the (possibly unsaved) instance configuration in
     * `props.data` wins, the loaded settings fill in the host.
     */
    private webLink(): WebLinkSettings {
        return webLinkSettingsOf(this.props.data, this.state.webLink);
    }

    private loadWebLink(): void {
        void loadWebLinkSettings(this.props.oContext.socket, this.adapterName, this.instance, this.props.data).then(
            settings => this.setState({ webLink: settings }),
        );
    }
    // Bereinige Ressourcen und Abonnements beim Unmounten
    componentWillUnmount(): void {
        if (this.pagesRetryTimeout) {
            clearTimeout(this.pagesRetryTimeout);
        }
        if (this.blinkTimeout) {
            clearTimeout(this.blinkTimeout);
        }
        // Remove visibility change listener
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        // Unsubscribe from alive state changes
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${this.adapterName}.${this.instance}.alive`,
            this.onAliveChanged,
        );
        // Unsubscribe from panel online state changes
        for (const panel of this.props.data.panels || []) {
            this.props.oContext.socket.unsubscribeState(
                `${this.adapterName}.${this.instance}.panels.${panel.id}.info.isOnline`,
                this.onPanelOnlineChanged,
            );
            for (const id of this.detachStateIds(panel)) {
                this.props.oContext.socket.unsubscribeState(id, this.onPanelDetachChanged);
            }
        }
    }
    // Lade Timezone-Entities beim Mounten und abonniere Alive-Status
    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        this.loadWebLink();

        // Get initial alive state and subscribe to changes
        const aliveStateId = `system.adapter.${this.adapterName}.${this.instance}.alive`;

        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            this.setState({ alive: isAlive });

            // Subscribe to alive state changes
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PagePanelOverview] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false, error: String(error) });
        }

        try {
            for (const panel of this.props.data.panels) {
                // nspanel-lovelace-ui.0.panels.7C_87_CE_C6_1B_74.info.isOnline
                console.log(`[PagePanelOverview] Subscribing to online state for panel ${panel.name} (${panel.id})`);
                await this.props.oContext.socket.subscribeState(
                    `${this.adapterName}.${this.instance}.panels.${panel.id}.info.isOnline`,
                    this.onPanelOnlineChanged,
                );
            }
        } catch (error) {
            console.error('[PagePanelOverview] Failed to subscribe to panel online states:', error);
        }

        await this.loadDetachStates();
        try {
            for (const panel of this.props.data.panels || []) {
                for (const id of this.detachStateIds(panel)) {
                    await this.props.oContext.socket.subscribeState(id, this.onPanelDetachChanged);
                }
            }
        } catch (error) {
            console.error('[PagePanelOverview] Failed to subscribe to panel detach states:', error);
        }

        // Listen for visibility changes to refresh states when tab becomes visible again
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    // Synchronisiert props.data.timezone → localTimezone, sobald der Wert über Props hereinkommt
    componentDidUpdate(prevProps: ConfigGenericProps & { theme?: any }): void {
        // a changed host name in the instance configuration re-resolves the host of the links
        if (webHostOf(prevProps.data) !== webHostOf(this.props.data)) {
            this.loadWebLink();
        }
        const prevTz = resolveTasmotaTimeZone(prevProps.data?.timezone ?? '')?.label ?? '';
        const nextTz = resolveTasmotaTimeZone(this.props.data?.timezone ?? '')?.label ?? '';
        // Sync wenn sich der Prop-Wert ändert ODER wenn localTimezone noch leer ist
        // aber bereits ein Wert vorhanden ist (In-Place-Mutation von props.data)
        if (
            (prevTz !== nextTz || (this.state.localTimezone === '' && nextTz !== '')) &&
            this.state.localTimezone !== nextTz &&
            nextTz !== ''
        ) {
            this.setState({ localTimezone: nextTz, timezoneInput: nextTz });
        }
    }

    // Handler für Visibility-Änderungen (Browser-Tab erhält wieder Fokus)
    private onVisibilityChange = (): void => {
        if (document.visibilityState === 'visible') {
            console.log('[PagePanelOverview] Tab became visible - refreshing states');
            void this.refreshStates();
        }
    };

    // Methode zum Aktualisieren der States nach Fokus-Wiedererlannung
    private async refreshStates(): Promise<void> {
        // Alive-Status neu laden
        const aliveStateId = `system.adapter.${this.adapterName}.${this.instance}.alive`;
        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            if (this.state.alive !== isAlive) {
                this.setState({ alive: isAlive, error: isAlive ? null : this.getText('adapterNotAlive') });
            }
        } catch (error) {
            console.error('[PagePanelOverview] Failed to refresh alive state:', error);
        }

        // Panel-Online-Stati neu laden
        try {
            const newPanelStates: Record<string, boolean> = {};
            for (const panel of this.props.data.panels || []) {
                const panelStateId = `${this.adapterName}.${this.instance}.panels.${panel.id}.info.isOnline`;
                const state = await this.props.oContext.socket.getState(panelStateId);
                const isOnline = !!state?.val;
                newPanelStates[panel.id!] = isOnline;
            }

            // Nur State aktualisieren wenn es Änderungen gibt
            const hasChanges = Object.keys(newPanelStates).some(
                panelId => this.state.panelOnlineStates[panelId] !== newPanelStates[panelId],
            );

            if (hasChanges) {
                this.setState({ panelOnlineStates: newPanelStates });
            }
        } catch (error) {
            console.error('[PagePanelOverview] Failed to refresh panel online states:', error);
        }

        await this.loadDetachStates();
    }

    // Callback for alive state changes
    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            this.setState({ alive: isAlive, error: isAlive ? null : this.getText('adapterNotAlive') });
        }
    };

    /**
     * Where the slider of the acceleration of a knob reads and writes.
     *
     * @param panelId id of the panel, missing for a panel that was not saved yet
     * @returns socket and state, undefined without an id
     */
    private knobAcceleration(
        panelId: string | null | undefined,
    ): { socket: KnobAccelerationSocket; stateId: string } | undefined {
        return panelId
            ? {
                  socket: this.props.oContext.socket,
                  stateId: knobAccelerationStateId(`${this.adapterName}.${this.instance}`, panelId),
              }
            : undefined;
    }

    /**
     * Where the selection of the way a code is entered on a knob reads and writes.
     *
     * @param panelId id of the panel, missing for a panel that was not saved yet
     * @returns socket and state, undefined without an id
     */
    private knobAlarmInput(
        panelId: string | null | undefined,
    ): { socket: KnobAccelerationSocket; stateId: string } | undefined {
        return panelId
            ? {
                  socket: this.props.oContext.socket,
                  stateId: knobAlarmInputStateId(`${this.adapterName}.${this.instance}`, panelId),
              }
            : undefined;
    }

    /**
     * The two decoupling states of a panel.
     *
     * @param panel Panel of the table.
     * @returns Both state ids, empty for a panel without an id.
     */
    private detachStateIds(panel: PanelConfig): string[] {
        if (!panel.id) {
            return [];
        }
        const base = `${this.adapterName}.${this.instance}.panels.${panel.id}.cmd.`;
        return [`${base}detachLeft`, `${base}detachRight`];
    }

    /** Reads the decoupling states of all panels, so the tiles can tell an effective action from a kept one. */
    private async loadDetachStates(): Promise<void> {
        const states: PagePanelOverviewState['panelDetachStates'] = {};
        for (const panel of this.props.data.panels || []) {
            if (!panel.id) {
                continue;
            }
            const entry: { left: boolean | null; right: boolean | null } = { left: null, right: null };
            const [leftId, rightId] = this.detachStateIds(panel);
            for (const [side, id] of [
                ['left', leftId],
                ['right', rightId],
            ] as ['left' | 'right', string][]) {
                try {
                    const state = await this.props.oContext.socket.getState(id);
                    entry[side] = state && state.val != null ? !!state.val : null;
                } catch {
                    entry[side] = null;
                }
            }
            states[panel.id] = entry;
        }
        this.setState({ panelDetachStates: states });
    }

    /**
     * Whether an action configured for a hardware button can work at all: a web panel has no relay,
     * a hardware button has to be decoupled from its one. An unreadable state counts as decoupled -
     * the same rule the dialog follows.
     *
     * @param panel Panel of the tile.
     * @param side Which of the two buttons below the display.
     */
    private isButtonEffective(panel: PanelConfig, side: 'left' | 'right'): boolean {
        if (panel.kind === 'web') {
            return true;
        }
        const entry = panel.id ? this.state.panelDetachStates[panel.id] : undefined;
        return !entry || entry[side] !== false;
    }

    /**
     * Colour of a hardware button tile button: green = the configured action works, orange = an
     * action is configured but the button is still coupled to its relay, default = nothing
     * configured here (the configuration script may well have an action for it).
     *
     * @param panel Panel of the tile.
     * @param side Which of the two buttons below the display.
     */
    private buttonTileColor(panel: PanelConfig, side: 'left' | 'right'): 'success' | 'warning' | 'info' | 'inherit' {
        const action = side === 'left' ? panel.buttonLeft : panel.buttonRight;
        const effective = this.isButtonEffective(panel, side);
        if (action) {
            return effective ? 'success' : 'warning';
        }
        // nothing configured here - the colour still tells whether the relay is decoupled
        return effective ? 'info' : 'inherit';
    }

    /**
     * Tooltip of a hardware button in the tile - it says what the colour stands for.
     *
     * @param panel Panel of the tile.
     * @param side Which of the two buttons below the display.
     */
    private buttonTileTitle(panel: PanelConfig, side: 'left' | 'right'): string {
        const action = side === 'left' ? panel.buttonLeft : panel.buttonRight;
        if (action) {
            return this.getText(this.isButtonEffective(panel, side) ? 'hwButtonEffective' : 'hwButtonCoupled');
        }
        if (panel.kind === 'web') {
            return this.getText('hwButtonWebNoAction');
        }
        return this.getText(this.isButtonEffective(panel, side) ? 'hwButtonDetachedNoAction' : 'hwButtonNoAction');
    }

    // Callback für Änderungen der Entkopplung (cmd.detachLeft/cmd.detachRight)
    onPanelDetachChanged = (id: string, state: ioBroker.State | null | undefined): void => {
        const match = id.match(/\.panels\.([^.]+)\.cmd\.detach(Left|Right)$/);
        if (!match) {
            return;
        }
        const panelId = match[1];
        const side = match[2] === 'Left' ? 'left' : 'right';
        const value = state && state.val != null ? !!state.val : null;
        this.setState(prevState => {
            const entry = prevState.panelDetachStates[panelId] ?? { left: null, right: null };
            if (entry[side] === value) {
                return null;
            }
            return {
                panelDetachStates: { ...prevState.panelDetachStates, [panelId]: { ...entry, [side]: value } },
            };
        });
    };

    // Callback für State-Änderungen (z.B. Online-Status der Panels)
    onPanelOnlineChanged = (id: string, state: ioBroker.State | null | undefined): void => {
        // Extract panel ID from state ID: nspanel-lovelace-ui.0.panels.{panelId}.info.isOnline
        const match = id.match(/\.panels\.([^.]+)\.info\.isOnline$/);
        if (!match) {
            console.warn('[PagePanelOverview] Could not extract panel ID from state:', id);
            return;
        }

        const panelId = match[1];
        const isOnline = state ? !!state.val : false;

        console.log(`[PagePanelOverview] Panel ${panelId} online status changed:`, isOnline);

        this.setState(prevState => ({
            panelOnlineStates: {
                ...prevState.panelOnlineStates,
                [panelId]: isOnline,
            },
        }));
    };

    /**
     * Reduziert die 562 Zeitzonen auf die Treffer zur Eingabe.
     *
     * Ohne Begrenzung baut MUI alle Einträge auf einmal auf – das legte den Browser lahm.
     *
     * @param input - der aktuelle Text im Eingabefeld
     * @returns höchstens 100 passende Zeitzonen
     */
    private static filterTimezones(input: string): TasmotaTimeZone[] {
        const q = (input || '').toLowerCase();
        if (!q) {
            return uniqueTasmotaTimeZones.slice(0, 100);
        }
        return uniqueTasmotaTimeZones.filter(tz => tz.label.toLowerCase().includes(q)).slice(0, 100);
    }
    // Generische Handler-Funktion für Select-String-Änderungen
    private handleSelectStringChange =
        (key: string) =>
        (event: SelectChangeEvent<string>): void => {
            void this.onChange(key, event.target.value).then(() => this.forceUpdate());
        };
    // Generische Handler-Funktion für Text-Änderungen
    private handleTextChange =
        (key: string) =>
        (event: React.ChangeEvent<HTMLInputElement>): void => {
            const value = event.target.value;
            // Lokalen State aktualisieren, damit der Cursor nicht ans Ende springt
            if (key === '_tasmotaName') {
                this.setState({ localTasmotaName: value });
            } else if (key === '_tasmotaTopic') {
                this.setState({ localTasmotaTopic: value });
            }
            void this.onChange(key, value);
        };
    // Prüft, ob die IP-Eingabe erlaubt ist (während des Tippens)
    private isValidIpInput(ip: string): boolean {
        if (ip === '') {
            return true; // Leeres Feld erlauben
        }
        // Erlaube nur Ziffern und Punkte
        if (!/^[\d.]*$/.test(ip)) {
            return false;
        }
        // Prüfe, dass nicht mehr als 3 Punkte vorhanden sind
        if (ip.split('.').length > 4) {
            return false;
        }
        // Prüfe, dass keine Zahlen über 255 vorkommen
        const parts = ip.split('.');
        return parts.every(part => {
            if (part === '') {
                return true; // Leere Teile während des Tippens erlauben
            }
            const num = parseInt(part, 10);
            return !isNaN(num) && num <= 255;
        });
    }
    // Prüft, ob die IP vollständig und gültig ist (für Fehleranzeige)
    private isValidCompleteIp(ip: string): boolean {
        if (ip === '127.0.0.1') {
            // Verwerfe localhost IPs
            return false;
        }
        if (ip === '') {
            return true; // Leeres Feld ist ok
        }
        const parts = ip.split('.');
        if (parts.length !== 4) {
            return false;
        }
        return parts.every(part => {
            const num = parseInt(part, 10);
            return !isNaN(num) && num >= 0 && num <= 255;
        });
    }
    // Validiert das Topic-Format (mindestens 4 Zeichen, beginnt mit Buchstabe, gefolgt von Buchstaben, Zahlen, Unterstrichen oder Schrägstrichen)
    private validateTopic(topic: string): boolean {
        if (!topic || topic.length < 4) {
            return false;
        }
        return /^[a-zA-Z][\w/]+$/.test(topic);
    }
    // Prüft, ob alle erforderlichen Felder gültig sind, um den Init/Update-Button zu aktivieren
    private isFormValid(): boolean {
        const data = this.props.data;
        const { localTasmotaIP, localTasmotaName, localTasmotaTopic } = this.state;
        const conflicts = this.tasmotaFormConflicts();

        return (
            !!localTasmotaIP &&
            this.isValidCompleteIp(localTasmotaIP) &&
            !!localTasmotaTopic &&
            this.validateTopic(localTasmotaTopic) &&
            !!localTasmotaName &&
            conflicts.topic === null &&
            conflicts.name === null &&
            (!!data.mqttServer || !!data.mqttIp) &&
            !!data.mqttPort &&
            // the login comes either from the fields or, for an external broker, from a central credential (resolved by the adapter)
            ((!!data.mqttUsername && !!data.mqttPassword) || (!data.mqttServer && !!data.mqttCredentialId)) &&
            (!data.mqttServer || (!!data.internalServerIp && this.isValidCompleteIp(data.internalServerIp)))
        );
    }
    /**
     * Normalized panel name for the uniqueness check in the admin - the adapter compares exactly
     * (as the id of the configuration script).
     *
     * @param name name of a panel
     * @returns trimmed name in lower case
     */
    private static normalizePanelName(name: string | undefined): string {
        return (name ?? '').trim().toLowerCase();
    }

    /**
     * Topic and name of the setup form against the configured panels (#899).
     *
     * With a panel opened by "edit" every other panel counts (a Tasmota entry with the same id is the same device).
     * Without it an existing Tasmota panel may be set up again by typing in its data: only the topic or name of a web
     * panel, and topic and name of two different Tasmota panels, are errors - the adapter decides by the MAC.
     *
     * @returns translation key of the error per field, null = fine
     */
    private tasmotaFormConflicts(): { topic: string | null; name: string | null } {
        const panels: PanelConfig[] = this.props.data.panels || [];
        const { editedPanel, localTasmotaTopic, localTasmotaName } = this.state;
        const topic = localTasmotaTopic;
        const name = PagePanelOverview.normalizePanelName(localTasmotaName);
        const hasName = (p: PanelConfig): boolean =>
            name !== '' && PagePanelOverview.normalizePanelName(p.name) === name;
        const hasTopic = (p: PanelConfig): boolean => topic !== '' && p.topic === topic;
        if (editedPanel) {
            const others = panels.filter(p => p.kind === 'web' || p.id !== editedPanel.id);
            return {
                topic: others.some(hasTopic) ? 'sendToTopicInUse' : null,
                name: others.some(hasName) ? 'sendToNameInUse' : null,
            };
        }
        const topicOwner = panels.find(hasTopic);
        const nameOwners = panels.filter(hasName);
        const topicError = topicOwner?.kind === 'web' ? 'sendToTopicInUse' : null;
        if (nameOwners.some(p => p.kind === 'web')) {
            return { topic: topicError, name: 'sendToNameInUse' };
        }
        const otherOwner = topicOwner && topicOwner.kind !== 'web' && nameOwners.some(p => p.id !== topicOwner.id);
        return { topic: topicError, name: otherOwner ? 'panelNameOfOtherPanel' : null };
    }

    // Prüft, ob das Panel bereits konfiguriert ist (basierend auf dem Topic)
    private isPanelAlreadyConfigured(): boolean {
        const panels = this.props.data.panels || [];
        return panels.findIndex((panel: any) => panel.topic === this.state.localTasmotaTopic) !== -1;
    }
    /**
     * Whether the admin has unsaved changes. The adapter works with the saved configuration while the setup
     * sends the form values to Tasmota, and the save at the end of the setup replaces the whole panel table
     * with the state the adapter knows - so a setup is blocked until everything is saved.
     *
     * `changed` of json-config is not reset after a save (only by the next change), so the form is
     * compared with `originalData` as well, which is updated by the save.
     *
     * @returns `true` when there are unsaved changes.
     */
    private hasUnsavedChanges(): boolean {
        return !!this.props.changed && hasUnsavedNativeChanges(this.props.data, this.props.originalData);
    }
    // Öffnet den Bestätigungsdialog für die Initialisierung
    private handleInitClick = (): void => {
        if (this.hasUnsavedChanges()) {
            return;
        }
        // Lokale State-Werte nach props.data synchronisieren, damit handleConfirmStart
        // immer die aktuellsten Werte aus dem Formular übergibt.
        this.props.data._tasmotaIP = this.state.localTasmotaIP;
        this.props.data._tasmotaName = this.state.localTasmotaName;
        this.props.data._tasmotaTopic = this.state.localTasmotaTopic;
        this.setState({ showConfirm: true, isBlinking: false });
    };
    // Schließt den Bestätigungsdialog ohne Aktion
    private handleConfirmClose = (): void => {
        this.setState({ showConfirm: false });
    };
    /**
     * Führt einen der drei Einrichtungsschritte aus.
     *
     * Der Admin verwirft jede sendTo-Antwort, die länger als 30 Sekunden braucht, und ruft den
     * Callback dann mit dem String `timeout` auf. Die Einrichtung dauert insgesamt rund 40
     * Sekunden, deshalb ist sie auf drei Aufrufe verteilt, die nacheinander laufen.
     *
     * @param command - der sendTo-Befehl des Schritts
     * @param payload - die Daten des Formulars
     * @returns die Antwort des Adapters oder null, wenn der Schritt fehlgeschlagen ist
     */
    private async runInitStep(command: string, payload: Record<string, unknown>): Promise<InitStepAnswer | null> {
        const result = await this.props.oContext.socket.sendTo(
            `${this.adapterName}.${this.instance}`,
            command,
            payload,
        );

        if (result === 'timeout') {
            this.setState({ processing: false, progressMessage: '', error: this.getText('sendToStepTimeout') });
            return null;
        }

        if (!isInitStepAnswer(result)) {
            this.setState({
                processing: false,
                progressMessage: '',
                error: this.getText('sendToInvalidResponse'),
            });
            return null;
        }

        const answer = result;
        if (answer.error) {
            const errorMessage = this.getText(answer.error) || answer.error;
            this.setState({
                processing: false,
                progressMessage: '',
                error: errorMessage,
                showMessageConfirm: answer.error === 'sendToNoInternetAccess',
            });
            return null;
        }

        // Meilenstein des Schritts anzeigen
        if (answer.result) {
            this.setState({ progressMessage: this.getText(answer.result) || answer.result });
        }
        return answer;
    }

    /**
     * Asks the adapter whether the device is a knob with its own image, before the setup changes anything on it.
     *
     * @param tasmotaIP address of the device
     * @param model chosen model
     * @returns translation key of the reason the setup must not start, null = go on
     */
    private async knobSetupError(tasmotaIP: unknown, model: string): Promise<string | null> {
        const answer: unknown = await this.props.oContext.socket.sendTo(
            `${this.adapterName}.${this.instance}`,
            KNOB_INIT_CHECK_COMMAND,
            { tasmotaIP, model },
        );
        if (answer === 'timeout') {
            return 'sendToStepTimeout';
        }
        if (!isInitStepAnswer(answer)) {
            return 'sendToInvalidResponse';
        }
        return isKnobSetupUnknown(answer) ? 'knob_setup_unsupported' : (answer.error ?? null);
    }

    // Startet die Initialisierung nach Bestätigung
    private handleConfirmStart = async (): Promise<void> => {
        this.setState({ showConfirm: false, processing: true, error: null, progressMessage: '' });

        try {
            const payload = {
                tasmotaName: this.props.data._tasmotaName,
                tasmotaIP: this.props.data._tasmotaIP,
                tasmotaTopic: this.props.data._tasmotaTopic,
                mqttServer: this.props.data.mqttServer,
                mqttIp: this.props.data.mqttIp,
                mqttPort: this.props.data.mqttPort,
                mqttUsername: this.props.data.mqttUsername,
                mqttPassword: this.props.data.mqttPassword,
                mqttCredentialId: this.props.data.mqttCredentialId,
                internalServerIp: this.props.data.internalServerIp,
                useBetaTFT: this.props.data.useBetaTFT,
                model: this.props.data._nsPanelModel || 'eu',
            };

            if (isKnobModel(payload.model)) {
                const error = await this.knobSetupError(payload.tasmotaIP, payload.model);
                if (error !== null) {
                    this.setState({ processing: false, error: this.getText(error) || error });
                    return;
                }
            }

            // Die drei Schritte laufen nacheinander, jeder meldet seinen Meilenstein
            for (const command of ['nsPanelInitStep1', 'nsPanelInitStep2']) {
                if (!(await this.runInitStep(command, payload))) {
                    return;
                }
            }

            const last = await this.runInitStep('nsPanelInitStep3', payload);
            if (!last) {
                return;
            }

            const panels = last.native?.panels;
            if (!panels || !Array.isArray(panels)) {
                this.setState({
                    processing: false,
                    progressMessage: '',
                    error: this.getText('sendToNoPanelData'),
                });
                return;
            }

            const successKey = last.result ?? 'sendToNSPanelInitDataSuccess';
            this.setState({
                processing: false,
                progressMessage: '',
                showSuccessConfirm: true,
                successMessage: this.getText(successKey) || successKey,
                pendingPanels: panels,
            });
        } catch (error) {
            this.setState({
                processing: false,
                progressMessage: '',
                error: String(error),
            });
        }
    };
    // Handler für IP-Adress-Änderungen mit Validierung während der Eingabe
    private handleIpChange =
        (key: string) =>
        (event: React.ChangeEvent<HTMLInputElement>): void => {
            const value = event.target.value;

            // Erlaube die Eingabe, wenn sie während des Tippens valide ist
            if (this.isValidIpInput(value)) {
                // Lokalen State aktualisieren, damit der Cursor nicht ans Ende springt
                if (key === '_tasmotaIP') {
                    this.setState({ localTasmotaIP: value });
                }
                void this.onChange(key, value);
                // Prüfe Validierung und setze Fehler
                this.checkValidation(key, value);
            }
        };
    // Synchronisiert lokale State-Werte zurück nach props.data und erzwingt ein Re-Render
    private syncLocalToProps = (): void => {
        this.props.data._tasmotaIP = this.state.localTasmotaIP;
        this.props.data._tasmotaName = this.state.localTasmotaName;
        this.props.data._tasmotaTopic = this.state.localTasmotaTopic;
        this.props.data.timezone = this.state.localTimezone;
        this.forceUpdate();
    };
    // Handler für Blur- und Enter-Events in den Eingabefeldern
    private handleFieldSync = (): void => {
        this.syncLocalToProps();
    };
    private handleFieldKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === 'Enter') {
            this.syncLocalToProps();
        }
    };
    // Prüft die Validierung und setzt Fehler
    private checkValidation(key: string, value: string): void {
        const data = this.props.data || {};
        const tempData = { ...data, [key]: value };

        // Prüfe und setze Fehler für internalServerIp
        if (tempData.internalServerIp && !this.isValidCompleteIp(tempData.internalServerIp)) {
            this.props.onError('internalServerIp', this.getText('mustBeIp'));
        } else {
            this.props.onError('internalServerIp');
        }

        // Prüfe und setze Fehler für _tasmotaIP
        if (tempData._tasmotaIP && !this.isValidCompleteIp(tempData._tasmotaIP)) {
            this.props.onError('_tasmotaIP', this.getText('mustBeIp'));
        } else {
            this.props.onError('_tasmotaIP');
        }

        // Prüfe und setze Fehler für _tasmotaTopic
        if (tempData._tasmotaTopic && !this.validateTopic(tempData._tasmotaTopic)) {
            this.props.onError('_tasmotaTopic', this.getText('invalidTopic'));
        } else {
            this.props.onError('_tasmotaTopic');
        }
    }

    private async handleOpenTasmotaConsole(panel: PanelConfig): Promise<void> {
        try {
            const result = await this.props.oContext.socket.sendTo(
                `${this.adapterName}.${this.instance ?? '0'}`,
                'openTasmotaConsole',
                { ip: panel.ip },
            );

            if (result && typeof result === 'object' && 'openUrl' in result) {
                window.open(result.openUrl as string, '_blank');
            }
        } catch (err) {
            this.setState({ error: String(err) });
        }
    }

    // ---- Web panels (kind 'web'): no hardware, created and edited in a dialog ----

    /**
     * Opens the dialog, empty for a new web panel or filled with the values of an existing one.
     *
     * @param panel the web panel to edit, undefined = create a new one
     */
    private handleWebPanelDialogOpen = (panel?: PanelConfig): void => {
        const model: PanelModel = isPanelModel(panel?.model) ? panel.model : 'eu';
        this.setState({
            webPanelDialog: {
                open: true,
                editId: panel?.id ?? null,
                name: panel?.name ?? '',
                topic: panel?.topic ?? '',
                model,
                webButtons: typeof panel?.webButtons === 'boolean' ? panel.webButtons : webPanelButtonsDefault(model),
                webButtonsTouched: false,
                knob: knobPanelConfig(panel?.knob),
            },
        });
    };

    /**
     * The address a browser opens the web panel with: protocol (`webSecure`), host and port of the
     * instance plus the topic as typed (placeholder `<topic>` while empty).
     *
     * @param topic topic from the dialog
     * @returns the address for display
     */
    private webPanelAddressPreview(topic: string): string {
        const link = this.webLink();
        const base = webPanelUrl(link.host || window.location.hostname, link.port, '', undefined, link.secure);
        return `${base}${topic || '<topic>'}`;
    }

    private handleWebPanelDialogClose = (): void => {
        this.setState({ webPanelDialog: closedWebPanelDialog });
    };

    private handleWebPanelFieldChange =
        (key: 'name' | 'topic') =>
        (event: React.ChangeEvent<HTMLInputElement>): void => {
            const value = event.target.value;
            this.setState(prev => ({ webPanelDialog: { ...prev.webPanelDialog, [key]: value } }));
        };

    private handleWebPanelModelChange = (event: SelectChangeEvent<string>): void => {
        const value = event.target.value;
        if (isPanelModel(value)) {
            this.setState(prev => ({
                webPanelDialog: {
                    ...prev.webPanelDialog,
                    model: value,
                    webButtons: prev.webPanelDialog.webButtonsTouched
                        ? prev.webPanelDialog.webButtons
                        : webPanelButtonsDefault(value),
                },
            }));
        }
    };

    private handleWebPanelButtonsChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const checked = event.target.checked;
        this.setState(prev => ({
            webPanelDialog: { ...prev.webPanelDialog, webButtons: checked, webButtonsTouched: true },
        }));
    };

    private handleWebPanelKnobChange = (knob: KnobPanelConfig): void => {
        this.setState(prev => ({ webPanelDialog: { ...prev.webPanelDialog, knob } }));
    };

    /**
     * Validates the topic of the dialog.
     *
     * @returns translation key of the error, null when the topic is fine
     */
    private webPanelTopicError(): string | null {
        const { topic, editId } = this.state.webPanelDialog;
        const trimmed = topic.trim();
        if (trimmed === '') {
            return 'webPanelTopicRequired';
        }
        if (!WEB_PANEL_TOPIC_PATTERN.test(trimmed)) {
            return 'webPanelTopicInvalid';
        }
        if (WEB_PANEL_RESERVED_SEGMENTS.has(trimmed.split('/')[0].toLowerCase())) {
            return 'webPanelTopicReserved';
        }
        const panels: PanelConfig[] = this.props.data.panels || [];
        if (panels.some(p => p.topic === trimmed && p.id !== editId)) {
            return 'webPanelTopicDuplicate';
        }
        return null;
    }

    /**
     * Validates the name of the dialog: it must be unique among all panels (#899).
     *
     * @returns translation key of the error, null when the name is fine or still empty
     */
    private webPanelNameError(): string | null {
        const { name, editId } = this.state.webPanelDialog;
        const normalized = PagePanelOverview.normalizePanelName(name);
        if (normalized === '') {
            return null;
        }
        const panels: PanelConfig[] = this.props.data.panels || [];
        const taken = panels.some(
            p => !(p.kind === 'web' && p.id === editId) && PagePanelOverview.normalizePanelName(p.name) === normalized,
        );
        return taken ? 'webPanelNameDuplicate' : null;
    }

    private isWebPanelDialogValid(): boolean {
        return (
            this.state.webPanelDialog.name.trim() !== '' &&
            this.webPanelNameError() === null &&
            this.webPanelTopicError() === null
        );
    }

    /** appends a new web panel to the table or updates the edited one, then hands the table to the admin */
    private handleWebPanelSave = (): void => {
        if (!this.isWebPanelDialogValid()) {
            return;
        }
        const { editId, name, topic, model, webButtons, knob } = this.state.webPanelDialog;
        const panels: PanelConfig[] = this.props.data.panels || [];
        const values = {
            name: name.trim(),
            topic: topic.trim(),
            model,
            // the knob has no buttons below the display, its dialog does not offer them
            webButtons: webButtons === true && !isKnobModel(model),
            ...(isKnobModel(model) ? { knob } : {}),
        };
        const updatedPanels =
            editId === null
                ? [...panels, { ...values, kind: 'web' as const, id: newWebPanelId(panels), ip: '' }]
                : panels.map(p => (p.id === editId ? { ...p, ...values, kind: 'web' as const } : p));
        const before = editId === null ? undefined : panels.find(p => p.id === editId)?.topic;

        void this.savePanelsWithTopicMigration(updatedPanels, PagePanelOverview.topicChange(before, values.topic)).then(
            () => this.forceUpdate(),
        );
        this.setState({ webPanelDialog: closedWebPanelDialog });
    };

    // Handler zum Bearbeiten eines Panels - kopiert Daten in die Initialisierungsbox
    private handleEditPanel = (panel: PanelConfig): void => {
        console.log('Editing panel:', panel);
        if (panel.kind === 'web') {
            this.handleWebPanelDialogOpen(panel);
            return;
        }
        if (!this.state.alive) {
            return;
        }
        // Setze temporäre Laufzeit-Variablen direkt auf props.data
        this.props.data._tasmotaIP = panel.ip || '';
        this.props.data._tasmotaName = panel.name || '';
        this.props.data._tasmotaTopic = panel.topic || '';
        this.props.data._nsPanelModel = panel.model || 'eu';

        // Lokalen State synchronisieren
        this.setState({
            editedPanel: panel.id && panel.topic ? { id: panel.id, topic: panel.topic } : null,
            localTasmotaIP: panel.ip || '',
            localTasmotaName: panel.name || '',
            localTasmotaTopic: panel.topic || '',
            // localTimezone bleibt beim Edit unverändert
        });

        // Starte Blink-Animation
        this.startBlinkAnimation();
    };

    // Startet die Blink-Animation (8x blinken = 16 State-Änderungen)
    private startBlinkAnimation = (): void => {
        if (this.blinkTimeout) {
            clearTimeout(this.blinkTimeout);
        }

        let count = 0;
        const maxBlinks = 8; // 8x ein/aus = 16 Zustandsänderungen
        const blinkInterval = 200; // 200ms pro Zustandsänderung

        const blink = (): void => {
            if (count >= maxBlinks) {
                this.setState({ isBlinking: true }); // Bleibt blau nach dem Blinken
                return;
            }

            this.setState(prevState => ({ isBlinking: !prevState.isBlinking }));
            count++;

            this.blinkTimeout = setTimeout(blink, blinkInterval);
        };

        blink();
    };

    // Öffnet den Bestätigungsdialog zum Löschen
    private handleDeleteClick = (panel: PanelConfig): void => {
        this.setState({ showDeleteConfirm: true, panelToDelete: panel });
    };

    // Schließt den Lösch-Dialog ohne Aktion
    private handleDeleteClose = (): void => {
        this.setState({ showDeleteConfirm: false, panelToDelete: null });
    };

    // Löscht das Panel nach Bestätigung
    private handleDeleteConfirm = (): void => {
        const { panelToDelete } = this.state;
        if (!panelToDelete) {
            return;
        }
        console.log('[PagePanelOverview] Deleting panel:', panelToDelete);
        // only the chosen entry - a duplicate with the same id stays and can be removed on its own (#899)
        const panels: PanelConfig[] = this.props.data.panels || [];
        const index = panels.indexOf(panelToDelete);
        if (index === -1) {
            this.setState({ showDeleteConfirm: false, panelToDelete: null });
            return;
        }
        const updatedPanels = panels.filter((_p, i) => i !== index);

        void this.onChange('panels', updatedPanels);
        this.setState({ showDeleteConfirm: false, panelToDelete: null });
    };

    // Schließt den Success-Dialog ohne Speichern
    private handleSuccessClose = (): void => {
        console.log('[PagePanelOverview] Success dialog cancelled');
        this.setState({ showSuccessConfirm: false, successMessage: '', pendingPanels: null, editedPanel: null });
    };

    // Speichert die Config nach erfolgreicher Initialisierung
    private handleSuccessSave = async (): Promise<void> => {
        console.log('[PagePanelOverview] Saving config after success');
        const { pendingPanels, editedPanel } = this.state;

        if (pendingPanels) {
            // the edited panel (same id = same device) got another topic: its admin configuration follows
            const after = editedPanel ? pendingPanels.find(p => p.id === editedPanel.id)?.topic : undefined;
            await this.savePanelsWithTopicMigration(
                pendingPanels,
                PagePanelOverview.topicChange(editedPanel?.topic, after),
            );

            // Lösche temporäre Laufzeit-Variablen
            this.props.data._tasmotaIP = '';
            this.props.data._tasmotaName = '';
            this.props.data._tasmotaTopic = '';

            this.setState({
                showSuccessConfirm: false,
                successMessage: '',
                pendingPanels: null,
                editedPanel: null,
                localTasmotaIP: '',
                localTasmotaName: '',
                localTasmotaTopic: '',
                // localTimezone bleibt erhalten
            });
            console.log('[PagePanelOverview] Config saved successfully');
        }
    };

    /**
     * Opens the hardware button dialog for one panel.
     *
     * @param panel Panel of the tile.
     * @param side Which of the two buttons below the display.
     */
    private handleButtonConfigOpen = (panel: PanelConfig, side: PanelButtonSide): void => {
        this.buttonDialogRef.current?.openWith(panel, side);
    };

    /**
     * Stores the action the dialog built in the panel table. `undefined` removes the field again,
     * the configuration script decides for this button from then on.
     *
     * @param panelId Id of the panel.
     * @param side Which of the two buttons below the display.
     * @param action The action, undefined = not configured in the admin.
     * @param double The double press, undefined = none (the field is removed).
     */
    private handleButtonConfigSave = (
        panelId: string,
        side: PanelButtonSide,
        action: AdminButtonFunction | undefined,
        double: AdminButtonDoubleFunction | undefined,
    ): void => {
        const panels: PanelConfig[] = this.props.data.panels || [];
        const updatedPanels = panels.map((panel: PanelConfig) => {
            if (panel.id !== panelId) {
                return panel;
            }
            const next: PanelConfig = { ...panel };
            if (side === 'left') {
                if (action === undefined) {
                    delete next.buttonLeft;
                } else {
                    next.buttonLeft = action;
                }
            } else if (action === undefined) {
                delete next.buttonRight;
            } else {
                next.buttonRight = action;
            }
            if (side === 'left') {
                if (double === undefined) {
                    delete next.buttonLeftDouble;
                } else {
                    next.buttonLeftDouble = double;
                }
            } else if (double === undefined) {
                delete next.buttonRightDouble;
            } else {
                next.buttonRightDouble = double;
            }
            return next;
        });
        void this.onChange('panels', updatedPanels).then(() => this.forceUpdate());
    };

    /**
     * Stores the option "panel uses no script" in the panel table. Unchecked removes the field again.
     *
     * @param panelId Id of the panel.
     * @param noScript true = the panel is configured in the admin (+ global script) only.
     */
    private handleNoScriptChange = (panelId: string, noScript: boolean): void => {
        const panels: PanelConfig[] = this.props.data.panels || [];
        const updatedPanels = panels.map((panel: PanelConfig) => {
            if (panel.id !== panelId) {
                return panel;
            }
            const next: PanelConfig = { ...panel };
            if (noScript) {
                next.noScript = true;
            } else {
                delete next.noScript;
            }
            return next;
        });
        void this.onChange('panels', updatedPanels).then(() => this.forceUpdate());
    };

    /**
     * Stores the settings of a knob in the panel table.
     *
     * @param panelId Id of the panel.
     * @param knob Operating mode and focus timeout.
     */
    private handleKnobChange = (panelId: string, knob: KnobPanelConfig): void => {
        const panels: PanelConfig[] = this.props.data.panels || [];
        const updatedPanels = panels.map((panel: PanelConfig) => (panel.id === panelId ? { ...panel, knob } : panel));
        void this.onChange('panels', updatedPanels).then(() => this.forceUpdate());
    };

    // Schließt den Message-Dialog
    private handleMessageClose = (): void => {
        this.setState({ showMessageConfirm: false });
    };

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        // Expert Mode from props (provided by json-config system)
        //const isExpertMode = this.props.expertMode ?? false;
        const webLink = this.webLink();

        // Lade Werte aus this.props.data (hier werden die Config-Werte gespeichert)
        const data = this.props.data || {};
        const isUpdate = this.isPanelAlreadyConfigured();
        const unsavedChanges = this.hasUnsavedChanges();
        const panels: PanelConfig[] = data.panels || [];
        const {
            alive,
            error,
            showConfirm,
            showDeleteConfirm,
            showSuccessConfirm,
            panelToDelete,
            successMessage,
            processing,
            progressMessage,
            showMessageConfirm,
            webPanelDialog,
        } = this.state;
        const webPanelTopicError = this.webPanelTopicError();
        const webPanelNameError = this.webPanelNameError();
        const tasmotaConflicts = this.tasmotaFormConflicts();

        // Setze Standardwert für _nsPanelModel, falls nicht vorhanden (EU als Standard)
        const panelModel = data._nsPanelModel || 'eu';
        const setupKnob = isKnobModel(panelModel);

        // Gemeinsame Styles für alle Boxen
        const boxStyle = {
            p: 2,
            border: 2,
            borderColor: 'divider',
            borderRadius: 1,
        };

        // Fieldset-Style mit Blink-Effekt
        const fieldsetStyle = {
            ...boxStyle,
            borderColor: this.state.isBlinking ? 'primary.main' : 'divider',
            transition: 'border-color 0.1s',
        };

        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {/* Beta warning */}
                {this.props.data.useBetaTFT && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2 }}
                    >
                        {this.getText('useBetaVersionText')}
                    </Alert>
                )}
                {/* Link to wiki */}
                <Box sx={{ mb: 2 }}>
                    <DocButton
                        topic="maintain.installation"
                        label={this.getText('openLinkAdapterInstallation')}
                        sx={{ color: 'red' }}
                    />
                    <DocButton
                        topic="navigation.panelSettings"
                        sx={{ ml: 1 }}
                    />
                </Box>
                <Box
                    component="fieldset"
                    sx={fieldsetStyle}
                >
                    <Typography
                        component="legend"
                        variant="h6"
                    >
                        {this.getText('nsPanelInitLabel')}
                        <DocHelp topic="navigation.panelCreate" />
                    </Typography>
                    {/* IP-Adresse des internen Servers */}
                    {data.mqttServer && (
                        <FormControl>
                            <ConfigIP
                                {...this.props}
                                schema={
                                    {
                                        sx: { m: 1, minWidth: 200 },
                                        label: 'internalServerIp',
                                        noInternal: true,
                                        onlyIp4: true,
                                    } as any
                                }
                                attr="internalServerIp"
                                disabled={!alive}
                            />
                        </FormControl>
                    )}
                    <TextField
                        sx={{ m: 1, minWidth: 200 }}
                        variant="standard"
                        size="small"
                        disabled={!alive}
                        label={this.getText('ipFromPanel')}
                        value={this.state.localTasmotaIP}
                        onChange={this.handleIpChange('_tasmotaIP')}
                        onBlur={this.handleFieldSync}
                        onKeyDown={this.handleFieldKeyDown}
                        error={!!this.state.localTasmotaIP && !this.isValidCompleteIp(this.state.localTasmotaIP)}
                        helperText={
                            !!this.state.localTasmotaIP && !this.isValidCompleteIp(this.state.localTasmotaIP)
                                ? this.getText('mustBeIp')
                                : ''
                        }
                    />
                    <TextField
                        sx={{ m: 1, minWidth: 200 }}
                        size="small"
                        disabled={!alive}
                        variant="standard"
                        label={this.getText('panelName')}
                        value={this.state.localTasmotaName}
                        onChange={this.handleTextChange('_tasmotaName')}
                        onBlur={this.handleFieldSync}
                        onKeyDown={this.handleFieldKeyDown}
                        error={tasmotaConflicts.name !== null}
                        helperText={tasmotaConflicts.name !== null ? this.getText(tasmotaConflicts.name) : ''}
                    />
                    <TextField
                        sx={{ m: 1, minWidth: 200 }}
                        size="small"
                        disabled={!alive}
                        variant="standard"
                        label={this.getText('panelTopic')}
                        value={this.state.localTasmotaTopic}
                        onChange={this.handleTextChange('_tasmotaTopic')}
                        onBlur={this.handleFieldSync}
                        onKeyDown={this.handleFieldKeyDown}
                        error={
                            (!!this.state.localTasmotaTopic && !this.validateTopic(this.state.localTasmotaTopic)) ||
                            tasmotaConflicts.topic !== null
                        }
                        helperText={tasmotaConflicts.topic !== null ? this.getText(tasmotaConflicts.topic) : ''}
                    />
                    {/* Panel Model Select */}
                    <FormControl
                        sx={{ m: 1, minWidth: 200 }}
                        size="small"
                        disabled={!alive}
                        variant="standard"
                    >
                        <InputLabel id="panelmodel-label">{this.getText('nsPanelModel')}</InputLabel>
                        <Select
                            labelId="panelmodel-label"
                            id="panelmodel-select"
                            label={this.getText('nsPanelModel')}
                            value={panelModel}
                            onChange={this.handleSelectStringChange('_nsPanelModel')}
                        >
                            {hardwarePanelModels.map(model => (
                                <MenuItem
                                    key={model}
                                    value={model}
                                >
                                    {this.getText(`${model}-Version`)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    {/* Zeitzone: Autocomplete statt Select – 562 MenuItems auf einmal frieren den Browser ein.
                        Root ist ein Block-Div, deshalb inline-flex wie TextField/FormControl, sonst rutscht das Feld in eine eigene Zeile */}
                    <Autocomplete
                        sx={{ m: 1, minWidth: 200, display: 'inline-flex', verticalAlign: 'top' }}
                        size="small"
                        disabled={!alive}
                        options={this.state.filteredTimezones}
                        // interne Filterung aus: die Liste wird bei jeder Eingabe selbst begrenzt
                        filterOptions={opts => opts}
                        getOptionLabel={option => option.label}
                        isOptionEqualToValue={(option, value) => option.label === value.label}
                        value={uniqueTasmotaTimeZones.find(tz => tz.label === this.state.localTimezone) ?? null}
                        inputValue={this.state.timezoneInput}
                        onInputChange={(_, newInput) => {
                            this.setState({
                                timezoneInput: newInput,
                                filteredTimezones: PagePanelOverview.filterTimezones(newInput),
                            });
                        }}
                        onChange={(_, newValue) => {
                            const label = newValue?.label ?? '';
                            this.setState({
                                localTimezone: label,
                                timezoneInput: label,
                                filteredTimezones: PagePanelOverview.filterTimezones(label),
                            });
                            void this.onChange('timezone', label).then(() => this.forceUpdate());
                        }}
                        renderInput={params => (
                            <TextField
                                {...params}
                                variant="standard"
                                label={this.getText('timezone')}
                                helperText={this.getText('timezoneHelp')}
                            />
                        )}
                    />
                    {setupKnob && (
                        <Alert
                            severity="info"
                            sx={{ m: 1 }}
                            data-knob="setup-hint"
                        >
                            {this.getText('knob_setup_hint')}
                        </Alert>
                    )}
                </Box>
                {/* Error Alert */}
                {error && (
                    <Alert
                        severity="error"
                        onClose={() => this.setState({ error: null })}
                        sx={{ mt: 2 }}
                    >
                        {error}
                    </Alert>
                )}
                {/* result of the last panel export */}
                {this.state.exportNotice && (
                    <Alert
                        severity={this.state.exportNotice.severity}
                        onClose={() => this.setState({ exportNotice: null })}
                        sx={{ mt: 2 }}
                    >
                        {this.state.exportNotice.text}
                        <DocHelp topic="navigation.export" />
                    </Alert>
                )}
                {/* Init/Update Button + Web panel button */}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }}>
                    <Button
                        variant="contained"
                        onClick={this.handleInitClick}
                        disabled={!alive || !this.isFormValid() || processing || unsavedChanges}
                        sx={{ flex: '1 1 0', minWidth: 200 }}
                    >
                        {processing ? (
                            <CircularProgress size={24} />
                        ) : isUpdate ? (
                            this.getText(setupKnob ? 'knob_setup_update' : 'nsPanelUpdate')
                        ) : (
                            this.getText(setupKnob ? 'knob_setup_start' : 'nsPanelInit')
                        )}
                    </Button>
                    {/* a web panel is a pure config entry - no adapter interaction, so it does not need alive;
                        it only makes sense while the web server is enabled */}
                    {webLink.enabled ? (
                        <DocTooltip
                            topic="navigation.webPanelAdd"
                            sx={{ flex: '1 1 0', minWidth: 200 }}
                        >
                            <Button
                                variant="outlined"
                                startIcon={<AddIcon />}
                                onClick={(): void => this.handleWebPanelDialogOpen()}
                                disabled={processing}
                                fullWidth
                            >
                                {this.getText('webPanelAdd')}
                            </Button>
                        </DocTooltip>
                    ) : null}
                </Box>

                {/* setup and update use the saved configuration - unsaved changes block them */}
                {unsavedChanges && !processing ? (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('nsPanelInitUnsavedChanges')}
                    </Alert>
                ) : null}

                {/* Meilenstein des laufenden Einrichtungsschritts */}
                {processing && progressMessage && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                    >
                        {progressMessage}
                    </Alert>
                )}

                {/* Panels as Boxes */}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                    {panels.map((panel, index) => {
                        const isWebPanel = panel.kind === 'web';
                        const isKnob = isKnobModel(panel.model);
                        const leftColor = this.buttonTileColor(panel, 'left');
                        const rightColor = this.buttonTileColor(panel, 'right');
                        return (
                            <Box
                                key={`${index}-${panel.id ?? ''}`}
                                sx={{
                                    width: 'fit-content',
                                    maxWidth: '100%',
                                    minWidth: 320,
                                    border: 3,
                                    opacity: !alive ? 0.6 : 1,
                                    p: 2,
                                    position: 'relative',
                                    borderRadius: 1,
                                }}
                            >
                                {/* one help link per card for the card as a whole, small in the top right corner */}
                                <DocHelp
                                    topic="navigation.panelCard"
                                    size="tiny"
                                    sx={{ position: 'absolute', top: '1px', right: '2px', m: 0 }}
                                />
                                {/* Panel Name as Title with Edit, Delete and Status Badge */}
                                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, gap: 1 }}>
                                    {/* Left side: Name and Badge vertically stacked */}
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flex: 1 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Typography variant="h6">{panel.name}</Typography>
                                            {isWebPanel ? (
                                                <DocTooltip topic="navigation.webPanelAdd">
                                                    <Chip
                                                        label={this.getText('webPanelKind')}
                                                        size="small"
                                                        color="info"
                                                        variant="outlined"
                                                    />
                                                </DocTooltip>
                                            ) : null}
                                        </Box>
                                        {panel.id && (
                                            <PanelStatusBadge
                                                panelId={panel.id}
                                                oContext={this.props.oContext}
                                                size="small"
                                                showLabel={true}
                                                alive={alive}
                                            />
                                        )}
                                    </Box>
                                    {/* Right side: Action buttons */}
                                    {webLink.enabled && panel.topic ? (
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={(): void => openWebPanel(webLink, panel.topic ?? '')}
                                            aria-label={this.getText('openWebPanel')}
                                            title={this.getText('openWebPanel')}
                                        >
                                            <OpenInNewIcon />
                                        </IconButton>
                                    ) : null}
                                    <DocTooltip
                                        topic="navigation.export"
                                        hint={this.getText('exportPanel')}
                                    >
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={(): void => this.handleExportPanel(panel)}
                                            disabled={!panel.id || !panel.topic}
                                            aria-label={this.getText('exportPanel')}
                                        >
                                            <FileDownloadIcon />
                                        </IconButton>
                                    </DocTooltip>
                                    <DocTooltip
                                        topic="navigation.importGroups"
                                        hint={this.getText('importPanel')}
                                    >
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={(): void => this.importDialogRef.current?.openFor(panel)}
                                            disabled={!panel.id || !panel.topic}
                                            aria-label={this.getText('importPanel')}
                                        >
                                            <FileUploadIcon />
                                        </IconButton>
                                    </DocTooltip>
                                    {/* old NSPanelTs script → configuration script; hidden for "panel uses no script" */}
                                    {isWebPanel || panel.noScript === true ? null : (
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={(): void => this.nsPanelTsDialogRef.current?.openFor(panel)}
                                            disabled={!panel.name || !alive}
                                            aria-label={this.getText('nspanelTsImport_button')}
                                            title={this.getText('nspanelTsImport_button')}
                                        >
                                            <TransformIcon />
                                        </IconButton>
                                    )}
                                    <IconButton
                                        size="small"
                                        color="primary"
                                        onClick={() => this.handleEditPanel(panel)}
                                        aria-label={this.getText('editPanel')}
                                        title={this.getText('editPanel')}
                                        disabled={!alive && !isWebPanel}
                                    >
                                        <EditIcon />
                                    </IconButton>
                                    <IconButton
                                        size="small"
                                        color="error"
                                        onClick={() => this.handleDeleteClick(panel)}
                                        aria-label={this.getText('deletePanel')}
                                        title={this.getText('deletePanel')}
                                        disabled={!alive}
                                    >
                                        <DeleteIcon />
                                    </IconButton>
                                </Box>

                                {/* Version Info with Flexbox */}
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                    {/* mac (hardware) or generated id (web panel) */}
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                                        <TextField
                                            label={this.getText(isWebPanel ? 'webPanelId' : 'macAdressOfPanel')}
                                            value={panel.id}
                                            slotProps={{ input: { readOnly: true } }}
                                            size="small"
                                            sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                        />
                                    </Box>

                                    {/* ip - Address (a web panel has none) */}
                                    {isWebPanel ? null : (
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                                            <TextField
                                                label={this.getText('ipFromPanel')}
                                                value={panel.ip}
                                                slotProps={{ input: { readOnly: true } }}
                                                size="small"
                                                sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                            />
                                        </Box>
                                    )}

                                    {/* topic */}
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                                        <TextField
                                            label={this.getText('panelTopic')}
                                            value={panel.topic}
                                            slotProps={{ input: { readOnly: true } }}
                                            size="small"
                                            sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                        />
                                    </Box>

                                    {/* Model*/}
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                                        <TextField
                                            label={this.getText('nsPanelModel')}
                                            value={this.getText(`${panel.model || 'eu'}-Version`)}
                                            slotProps={{ input: { readOnly: true } }}
                                            size="small"
                                            sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                        />
                                    </Box>

                                    {/* Panel uses no script (native.panels[].noScript) */}
                                    <DocTooltip
                                        topic="navigation.noScript"
                                        hint={this.getText('panelNoScriptTooltip')}
                                        sx={{ alignSelf: 'flex-start' }}
                                    >
                                        <FormControlLabel
                                            control={
                                                <Checkbox
                                                    size="small"
                                                    checked={panel.noScript === true}
                                                    disabled={!panel.id}
                                                    onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                                                        this.handleNoScriptChange(panel.id ?? '', event.target.checked)
                                                    }
                                                />
                                            }
                                            label={this.getText('panelNoScript')}
                                        />
                                    </DocTooltip>

                                    {/* the knob has no buttons below the display, but settings of its own */}
                                    {isKnob ? (
                                        <KnobPanelSettings
                                            id={`knob-${index}`}
                                            value={panel.knob}
                                            onChange={(knob): void => this.handleKnobChange(panel.id ?? '', knob)}
                                            getText={(key: string): string => this.getText(key)}
                                            disabled={!panel.id}
                                            acceleration={this.knobAcceleration(panel.id)}
                                            alarmInput={this.knobAlarmInput(panel.id)}
                                        />
                                    ) : null}

                                    {/* Hardware buttons below the display */}
                                    {isKnob ? null : (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                                            <DocTooltip
                                                topic={['dialogs.hwButton', 'navigation.hwButtonColors']}
                                                hint={this.buttonTileTitle(panel, 'left')}
                                                sx={{ display: 'flex', width: '100%' }}
                                            >
                                                <Button
                                                    variant="outlined"
                                                    color={leftColor}
                                                    size="small"
                                                    onClick={() => this.handleButtonConfigOpen(panel, 'left')}
                                                    disabled={!panel.id}
                                                    fullWidth
                                                >
                                                    {this.getText('hwButtonLeft')}
                                                </Button>
                                            </DocTooltip>
                                            <DocTooltip
                                                topic={['dialogs.hwButton', 'navigation.hwButtonColors']}
                                                hint={this.buttonTileTitle(panel, 'right')}
                                                sx={{ display: 'flex', width: '100%' }}
                                            >
                                                <Button
                                                    variant="outlined"
                                                    color={rightColor}
                                                    size="small"
                                                    onClick={() => this.handleButtonConfigOpen(panel, 'right')}
                                                    disabled={!panel.id}
                                                    fullWidth
                                                >
                                                    {this.getText('hwButtonRight')}
                                                </Button>
                                            </DocTooltip>
                                        </Box>
                                    )}

                                    {/* Console Button (Tasmota only) */}
                                    {isWebPanel ? null : (
                                        <Button
                                            variant="contained"
                                            fullWidth
                                            onClick={() => this.handleOpenTasmotaConsole(panel)}
                                            disabled={!panel.ip || !alive}
                                            size="small"
                                            sx={{ mt: 1 }}
                                        >
                                            {this.getText('openTasmotaConsole')}
                                        </Button>
                                    )}
                                </Box>
                            </Box>
                        );
                    })}
                </Box>

                {/* Action of one hardware button (native.panels[].buttonLeft/buttonRight) */}
                <PanelImportDialog
                    ref={this.importDialogRef}
                    socket={this.props.oContext.socket}
                    adapterName={this.adapterName}
                    instance={this.instance}
                    data={this.props.data}
                    onApplyNative={this.applyImportNative}
                />
                <NsPanelTsImportDialog
                    ref={this.nsPanelTsDialogRef}
                    socket={this.props.oContext.socket}
                    adapterName={this.adapterName}
                    instance={this.instance}
                />
                <PanelExportSecretsDialog
                    open={!!this.state.exportSecrets}
                    panelName={this.state.exportSecrets?.panel.name || this.state.exportSecrets?.panel.topic || ''}
                    pages={this.state.exportSecrets?.pages ?? []}
                    onCancel={(): void => this.setState({ exportSecrets: null })}
                    onExport={this.handleExportSecretsAnswer}
                />
                <PanelButtonDialog
                    ref={this.buttonDialogRef}
                    socket={this.props.oContext.socket}
                    theme={this.props.theme}
                    themeType={this.props.oContext.themeType}
                    adapterName={this.adapterName}
                    instance={this.instance}
                    alive={alive}
                    onSave={this.handleButtonConfigSave}
                />

                {/* Confirm Dialog */}
                <Dialog
                    open={showConfirm}
                    onClose={this.handleConfirmClose}
                >
                    <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                        {isUpdate
                            ? this.getText(setupKnob ? 'knob_setup_update' : 'nsPanelUpdate')
                            : this.getText(setupKnob ? 'knob_setup_start' : 'nsPanelInit')}
                        <DocHelp topic="navigation.panelCreate" />
                    </DialogTitle>
                    <DialogContent>
                        <DialogContentText>
                            {setupKnob
                                ? this.getText('knob_setup_confirm')
                                : isUpdate
                                  ? this.getText('NSPanel_configuration_update_text')
                                  : this.getText('NSPanel_configuration_text')}
                        </DialogContentText>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={this.handleConfirmClose}>{this.getText('Cancel')}</Button>
                        <Button
                            onClick={this.handleConfirmStart}
                            variant="contained"
                            autoFocus
                        >
                            {this.getText('Start')}
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Delete Confirm Dialog */}
                <Dialog
                    open={showDeleteConfirm}
                    onClose={this.handleDeleteClose}
                >
                    <DialogTitle>{this.getText('deletePanel')}</DialogTitle>
                    <DialogContent>
                        <DialogContentText>
                            {this.getText('deletePanelConfirmText').replace('%s', panelToDelete?.name || '')}
                        </DialogContentText>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={this.handleDeleteClose}>{this.getText('Cancel')}</Button>
                        <Button
                            onClick={this.handleDeleteConfirm}
                            variant="contained"
                            color="error"
                            autoFocus
                        >
                            {this.getText('Delete')}
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Success Confirm Dialog */}
                <Dialog
                    open={showSuccessConfirm}
                    onClose={this.handleSuccessClose}
                >
                    <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                        {this.getText('Success')}
                        <DocHelp topic="navigation.panelCreate" />
                    </DialogTitle>
                    <DialogContent>
                        <DialogContentText>{successMessage}</DialogContentText>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={this.handleSuccessClose}>{this.getText('Cancel')}</Button>
                        <Button
                            onClick={this.handleSuccessSave}
                            variant="contained"
                            color="primary"
                            autoFocus
                        >
                            {this.getText('Save')}
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Web panel create/edit dialog */}
                <Dialog
                    open={webPanelDialog.open}
                    onClose={this.handleWebPanelDialogClose}
                    fullWidth
                    maxWidth="xs"
                >
                    <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                        {webPanelDialog.editId === null ? this.getText('webPanelAdd') : this.getText('webPanelEdit')}
                        <DocHelp topic="navigation.webPanelAdd" />
                    </DialogTitle>
                    <DialogContent>
                        <DialogContentText sx={{ mb: 1 }}>{this.getText('webPanelAddText')}</DialogContentText>
                        {/* live preview of the address: protocol and port follow the web panel settings */}
                        <Typography
                            variant="body2"
                            sx={{ mb: 2, wordBreak: 'break-all' }}
                        >
                            {this.getText('webPanelAddress')}:{' '}
                            <code>{this.webPanelAddressPreview(webPanelDialog.topic)}</code>
                        </Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <TextField
                                autoFocus
                                size="small"
                                variant="standard"
                                label={this.getText('panelName')}
                                value={webPanelDialog.name}
                                onChange={this.handleWebPanelFieldChange('name')}
                                error={
                                    (webPanelDialog.name !== '' && webPanelDialog.name.trim() === '') ||
                                    webPanelNameError !== null
                                }
                                helperText={webPanelNameError !== null ? this.getText(webPanelNameError) : undefined}
                            />
                            <TextField
                                size="small"
                                variant="standard"
                                label={this.getText('webPanelTopic')}
                                value={webPanelDialog.topic}
                                onChange={this.handleWebPanelFieldChange('topic')}
                                error={webPanelDialog.topic !== '' && webPanelTopicError !== null}
                                helperText={
                                    webPanelDialog.topic !== '' && webPanelTopicError !== null
                                        ? this.getText(webPanelTopicError)
                                        : this.getText('webPanelTopicHelp')
                                }
                            />
                            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.5 }}>
                                <FormControl
                                    size="small"
                                    variant="standard"
                                    sx={{ flex: 1 }}
                                >
                                    <InputLabel id="webpanel-model-label">{this.getText('nsPanelModel')}</InputLabel>
                                    <Select
                                        labelId="webpanel-model-label"
                                        label={this.getText('nsPanelModel')}
                                        value={webPanelDialog.model}
                                        onChange={this.handleWebPanelModelChange}
                                    >
                                        {/* a web panel offers the hardware models plus the smartphone models web-p and web-l */}
                                        {panelModels.map(model => (
                                            <MenuItem
                                                key={model}
                                                value={model}
                                            >
                                                {this.getText(`${model}-Version`)}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                                <DocHelp topic="navigation.webPanelModel" />
                            </Box>
                            {isKnobModel(webPanelDialog.model) ? (
                                <KnobPanelSettings
                                    id="webpanel-knob"
                                    value={webPanelDialog.knob}
                                    onChange={this.handleWebPanelKnobChange}
                                    getText={(key: string): string => this.getText(key)}
                                    acceleration={this.knobAcceleration(webPanelDialog.editId)}
                                    alarmInput={this.knobAlarmInput(webPanelDialog.editId)}
                                />
                            ) : (
                                <>
                                    <FormControlLabel
                                        control={
                                            <Checkbox
                                                size="small"
                                                checked={webPanelDialog.webButtons}
                                                onChange={this.handleWebPanelButtonsChange}
                                            />
                                        }
                                        label={this.getText('webPanelButtons')}
                                        title={this.getText('webPanelButtonsHelp')}
                                    />
                                    <FormHelperText sx={{ mt: -1 }}>
                                        {this.getText('webPanelButtonsHelp')}
                                    </FormHelperText>
                                </>
                            )}
                        </Box>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={this.handleWebPanelDialogClose}>{this.getText('Cancel')}</Button>
                        <Button
                            onClick={this.handleWebPanelSave}
                            variant="contained"
                            disabled={!this.isWebPanelDialogValid()}
                        >
                            {this.getText('Save')}
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Message Dialog */}
                <Dialog
                    open={showMessageConfirm}
                    onClose={this.handleMessageClose}
                >
                    <DialogTitle>{`Panel ${this.props.data._tasmotaName}`}</DialogTitle>
                    <DialogContent>
                        <DialogContentText>{error}</DialogContentText>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={this.handleMessageClose}>{this.getText('Commit')}</Button>
                    </DialogActions>
                </Dialog>
            </Box>
        );
    }
}

export default PagePanelOverview;
