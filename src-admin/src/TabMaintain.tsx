import React from 'react';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import {
    Box,
    Button,
    Typography,
    TextField,
    CircularProgress,
    Alert,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
    FormControlLabel,
    Switch,
    IconButton,
    Chip,
    Tooltip,
} from '@mui/material';
import { grey, orange, blue, yellow } from '@mui/material/colors';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import MoveDownIcon from '@mui/icons-material/MoveDown';
import type { IobTheme, ThemeName, ThemeType } from '@iobroker/gui-components';
import { PanelStatusBadge } from './components/PanelStatusBadge';
import ConvertScriptDialog from './components/ConvertScriptDialog';
import { ThemeProvider } from '@mui/material/styles';
import { getLightSurfaceTheme } from './themeUtils';
import { DocButton, DocHelp, DocPageThemeContext, DocTooltip } from './components/DocHelp';
import type { DocTopicKey } from './docTopics';
import { KNOB_MODEL, isKnobModel } from '../../src/lib/types/knob';
import { canUpdateKnob, knobUpdatePending } from './knobAdmin';
import {
    defaultWebLinkSettings,
    loadWebLinkSettings,
    openWebPanel,
    webHostOf,
    webLinkSettingsOf,
    type WebLinkSettings,
} from './webPanelUrl';

interface MaintainPanelInfo {
    _Headline: string;
    _name: string;
    _ip: string;
    _online: 'yes' | 'no';
    _flashing: boolean;
    _topic: string;
    _id: string;
    _tftVersion: string;
    _tasmotaVersion: string;
    /** installed Berry driver generation (with update hint), '---' without driver */
    _berryVersion?: string;
    _ScriptVersion: string;
    _nsPanelModel: string;
    _check?: boolean;
    _check_tasmota?: boolean;
    _check_tft?: boolean;
    _check_script?: boolean;
    _check_berry?: boolean;
    /** no Berry driver to maintain: virtual panel or emulator */
    _noBerry?: boolean;
    /** the emulator answers instead of a real panel */
    _isEmulator?: boolean;
    /** "panel uses no script": no script version, no script update, no conversion */
    _noScript?: boolean;
}

interface MaintainPanelProps {
    oContext?: ConfigGenericProps['oContext'];
    themeType: ThemeType;
    themeName: ThemeName;
    theme: IobTheme;
}

interface MaintainPanelState extends ConfigGenericState {
    panelsInfo: MaintainPanelInfo[];
    loading: boolean;
    error: string | null;
    processingPanel: string | null;
    alive?: boolean;
    /** Map panelId → cmd.activated value */
    activatedMap: Record<string, boolean>;
    /** host, port, https, PIN of the web panel server of the instance (see `loadWebLinkSettings`) */
    webLink: WebLinkSettings;
}

// Daten die aus der config kommen, also die props.data
interface PanelConfig {
    id: string;
    ip: string;
    name: string;
    topic: string;
    model: string;
    /** missing = tasmota; a web panel has no hardware behind it */
    kind?: 'tasmota' | 'web';
}

interface ConfirmDialogState {
    open: boolean;
    title: string;
    text: string;
    onConfirm: () => void | Promise<void>;
    /** help topic shown as `?` next to the title */
    help?: DocTopicKey;
}

class MaintainPanel extends ConfigGeneric<ConfigGenericProps & MaintainPanelProps, MaintainPanelState> {
    private confirmDialog: ConfirmDialogState | null = null;
    private timeoutHandle: NodeJS.Timeout | null = null;
    private instance = this.props.oContext.instance ?? '0';
    private adapterName = this.props.oContext.adapterName;
    private panelsConfig: PanelConfig[] = [];
    private _isMounted: boolean = false;
    private aliveStateId = `system.adapter.${this.adapterName}.${this.instance}.alive`;
    /** dialog that takes the configuration of a panel's script over into the admin page configuration */
    private convertDialogRef = React.createRef<ConvertScriptDialog>();

    constructor(props: ConfigGenericProps & MaintainPanelProps) {
        super(props);
        this.state = {
            ...this.state,
            panelsInfo: [],
            loading: false,
            error: null,
            processingPanel: null,
            alive: false,
            activatedMap: {},
            webLink: webLinkSettingsOf(props.data, defaultWebLinkSettings()),
        };
    }

    /**
     * Link settings for the web panels: the (possibly unsaved) instance configuration in
     * `props.data` wins, the loaded settings fill in what is not in `props.data`.
     */
    private webLink(): WebLinkSettings {
        return webLinkSettingsOf(this.props.data, this.state.webLink);
    }

    private loadWebLink(): void {
        void loadWebLinkSettings(this.props.oContext.socket, this.adapterName, this.instance, this.props.data).then(
            settings => {
                if (this._isMounted) {
                    this.setState({ webLink: settings });
                }
            },
        );
    }

    componentDidUpdate(prevProps: ConfigGenericProps): void {
        // a changed host name in the instance configuration re-resolves the host of the links
        if (webHostOf(prevProps.data) !== webHostOf(this.props.data)) {
            this.loadWebLink();
        }
    }

    async componentWillUnmount(): Promise<void> {
        this._isMounted = false;
        // Remove visibility change listener
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        // Unsubscribe from alive state changes
        this.props.oContext.socket.unsubscribeState(this.aliveStateId, this.onAliveChanged);
        // Unsubscribe from panel online state changes
        const panels = await this.getPanels();
        for (const panel of panels) {
            this.props.oContext.socket.unsubscribeState(
                `${this.adapterName}.${this.instance}.panels.${panel.id}.info.isOnline`,
                this.onPanelOnlineChanged,
            );
            this.props.oContext.socket.unsubscribeState(
                `${this.adapterName}.${this.instance}.panels.${panel.id}.cmd.activated`,
                this.onActivatedChanged,
            );
        }
        if (this.timeoutHandle) {
            clearTimeout(this.timeoutHandle);
            this.timeoutHandle = null;
        }
    }

    async getPanels(): Promise<PanelConfig[]> {
        if (!this.props.data?.panels) {
            if (this.panelsConfig.length > 0) {
                return this.panelsConfig;
            }
            const obj = await this.props.oContext.socket.getObject(
                `system.adapter.${this.props.oContext.adapterName}.${this.props.oContext.instance}`,
            );

            this.panelsConfig = obj?.native?.panels || [];
            return this.panelsConfig; // Fallback zu leerem Objekt, falls native nicht definiert ist
        }
        this.panelsConfig = this.props.data.panels || [];
        return this.panelsConfig; // Fallback zu leerem Array, falls panels nicht definiert ist
    }

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        this._isMounted = true;
        this.loadWebLink();

        // Get initial alive state and subscribe to changes
        try {
            const state = await this.props.oContext.socket.getState(this.aliveStateId);
            const isAlive = !!state?.val;
            if (this._isMounted) {
                this.setState({ alive: isAlive });
            }

            // Subscribe to alive state changes
            await this.props.oContext.socket.subscribeState(this.aliveStateId, this.onAliveChanged);

            // If adapter is alive, start loading pages
            if (isAlive) {
                console.log('[Maintain] Adapter is alive, ready to load settings.');
                await this.refreshPanels();
            }
            const panels = await this.getPanels();
            for (const panel of panels) {
                // nspanel-lovelace-ui.0.panels.7C_87_CE_C6_1B_74.info.isOnline
                console.log(`[Maintain] Subscribing to online state for panel ${panel.name} (${panel.id})`);
                await this.props.oContext.socket.subscribeState(
                    `${this.adapterName}.${this.instance}.panels.${panel.id}.info.isOnline`,
                    this.onPanelOnlineChanged,
                );
                // Subscribe to activated state
                const activatedStateId = `${this.adapterName}.${this.instance}.panels.${panel.id}.cmd.activated`;
                const activatedState = await this.props.oContext.socket.getState(activatedStateId);
                // null/undefined → treat as activated (true)
                const isActivated =
                    activatedState?.val !== undefined && activatedState.val !== null ? !!activatedState.val : true;
                if (this._isMounted) {
                    this.setState(prev => ({ activatedMap: { ...prev.activatedMap, [panel.id]: isActivated } }));
                }
                await this.props.oContext.socket.subscribeState(activatedStateId, this.onActivatedChanged);
            }
        } catch (error) {
            console.error('[Maintain] Failed to get alive state or subscribe:', error);
            if (this._isMounted) {
                this.setState({ alive: false });
            }
        }

        // Listen for visibility changes to refresh states when tab becomes visible again
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    // Handler für Visibility-Änderungen (Browser-Tab erhält wieder Fokus)
    private onVisibilityChange = (): void => {
        if (document.visibilityState === 'visible') {
            console.log('[Maintain] Tab became visible - refreshing states');
            void this.refreshStates();
        }
    };

    // Methode zum Aktualisieren der States nach Fokus-Wiedererlannung
    private async refreshStates(): Promise<void> {
        if (!this._isMounted) {
            return;
        }
        // Alive-Status neu laden
        try {
            const state = await this.props.oContext.socket.getState(this.aliveStateId);
            const isAlive = !!state?.val;
            if (this._isMounted && this.state.alive !== isAlive) {
                this.setState({ alive: isAlive });
            }
        } catch (error) {
            console.error('[Maintain] Failed to refresh alive state:', error);
        }

        // Panel-Informationen komplett neu laden
        if (this._isMounted && this.state.alive) {
            await this.refreshPanels();
        }
    }

    // Callback for alive state changes
    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        if (!this._isMounted) {
            return;
        }
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            console.log('[Maintain] Alive state changed:', { wasAlive, isAlive });
            this.setState({ alive: isAlive });
        }
    };

    // Callback for panel online state changes
    onPanelOnlineChanged = (_id: string, _state: ioBroker.State | null | undefined): void => {
        if (!this._isMounted) {
            return;
        }
        console.log('[Maintain] Panel online state changed, refreshing panels');
        //void this.refreshPanels();
        if (this.timeoutHandle) {
            clearTimeout(this.timeoutHandle);
        }
        this.timeoutHandle = setTimeout(() => {
            if (this._isMounted) {
                void this.refreshPanels();
            }
        }, 5000);
    };

    // Callback for cmd.activated state changes
    onActivatedChanged = (id: string, state: ioBroker.State | null | undefined): void => {
        if (!this._isMounted) {
            return;
        }
        const match = id.match(
            new RegExp(`${this.adapterName}\\.${this.instance}\\.panels\\.([^.]+)\\.cmd\\.activated`),
        );
        if (!match) {
            return;
        }
        const panelId = match[1];
        const isActivated = state?.val !== undefined && state.val !== null ? !!state.val : true;
        this.setState(prev => ({ activatedMap: { ...prev.activatedMap, [panelId]: isActivated } }));
    };

    private async writeActivated(panelId: string, value: boolean): Promise<void> {
        const stateId = `${this.adapterName}.${this.instance}.panels.${panelId}.cmd.activated`;
        try {
            await this.props.oContext.socket.setState(stateId, value, false);
        } catch (error) {
            if (this._isMounted) {
                this.setState({ error: String(error) });
            }
        }
    }

    private async refreshPanels(): Promise<void> {
        if (!this._isMounted) {
            return;
        }
        if (!this.state.alive) {
            if (this._isMounted) {
                this.setState({ error: this.getText('adapterNotAlive'), loading: false });
                this.setState({ panelsInfo: [] });
            }
            return;
        }
        await this.getPanels();
        if (this._isMounted) {
            this.setState({ loading: true, error: null });
        }

        try {
            const result = await this.props.oContext.socket.sendTo(
                `${this.adapterName}.${this.instance}`,
                'refreshMaintainTable',
                { internalServerIp: this.props.data.internalServerIp, useBetaTFT: !!this.props.data.useBetaTFT },
            );
            console.log('[Maintain] refreshMaintainTable result:', result);

            if (!this._isMounted) {
                return;
            }

            if (result && result.native && Array.isArray(result.native._maintainPanels)) {
                this.setState({ panelsInfo: result.native._maintainPanels, loading: false });
            } else {
                this.setState({ error: this.getText('invalidResponseFromAdapter'), loading: false });
            }
        } catch (err) {
            if (this._isMounted) {
                this.setState({ error: String(err), loading: false });
            }
            return;
        }
    }

    private showConfirmDialog(
        title: string,
        text: string,
        onConfirm: () => void | Promise<void>,
        help?: DocTopicKey,
    ): void {
        this.confirmDialog = {
            open: true,
            title,
            text,
            onConfirm,
            help,
        };
        this.forceUpdate();
    }

    private closeConfirmDialog(): void {
        this.confirmDialog = null;
        this.forceUpdate();
    }

    private handleTasmotaUpdate(panel: MaintainPanelInfo): void {
        this.showConfirmDialog(
            this.getText('tasmotaUpdate'),
            this.getText('updateTasmotaText'),
            async () => {
                this.closeConfirmDialog();
                if (this._isMounted) {
                    this.setState({ processingPanel: panel._name });
                }

                try {
                    this.onPanelOnlineChanged('', null); // Trigger immediate refresh to update online status
                    const result = await this.props.oContext.socket.sendTo(
                        `${this.adapterName}.${this.instance}`,
                        'updateTasmota',
                        { topic: panel._topic, useBetaTFT: this.props.data.useBetaTFT || false },
                    );

                    if (!this._isMounted) {
                        return;
                    }

                    if (result && typeof result === 'object' && 'error' in result) {
                        this.setState({ error: this.getText(String(result.error)), processingPanel: null });
                    } else {
                        await this.refreshPanels();
                        if (this._isMounted) {
                            this.setState({ processingPanel: null });
                        }
                    }
                } catch (err) {
                    if (this._isMounted) {
                        this.setState({ error: String(err), processingPanel: null });
                    }
                }
            },
            'maintain.tasmotaUpdate',
        );
    }

    private handleTftInstall(panel: MaintainPanelInfo): void {
        this.showConfirmDialog(
            this.getText('tftInstallSendToMQTT'),
            `${this.getText('tftInstallSendToMQTTText')}\n\nPanel: ${panel._name}\nTFT - Version: ${panel._tftVersion}`,
            () => this.sendTftInstall(panel, panel._nsPanelModel),
            'maintain.tftUpdate',
        );
    }

    /**
     * Update of a knob: one image with Tasmota and the knob firmware. It runs over the command of the TFT, never over
     * `updateTasmota` - an adapter that does not know the knob has no image there and sends nothing.
     *
     * @param panel row of the maintain table
     */
    private handleKnobUpdate(panel: MaintainPanelInfo): void {
        this.showConfirmDialog(
            this.getText('knob_update'),
            `${this.getText('knob_updateText')}\n\nPanel: ${panel._name}\n${this.getText('knob_firmware')}: ${panel._tftVersion}\n${this.getText('vTasmota')}: ${panel._tasmotaVersion}`,
            () => this.sendTftInstall(panel, KNOB_MODEL),
        );
    }

    /**
     * Sends the confirmed update of the display firmware.
     *
     * @param panel row of the maintain table
     * @param model model the adapter looks up the firmware for
     */
    private async sendTftInstall(panel: MaintainPanelInfo, model: string): Promise<void> {
        this.closeConfirmDialog();
        if (this._isMounted) {
            this.setState({ processingPanel: panel._name });
        }

        try {
            console.log('[Maintain] Sending TFT install command to MQTT for panel:', panel._name);
            this.onPanelOnlineChanged('', null);
            const result = await this.props.oContext.socket.sendTo(
                `${this.adapterName}.${this.instance}`,
                'tftInstallSendToMQTT',
                {
                    tasmotaIP: panel._ip,
                    topic: panel._topic,
                    internalServerIp: this.props.data.internalServerIp,
                    useBetaTFT: this.props.data.useBetaTFT || false,
                    online: panel._online,
                    model,
                },
            );
            if (!this._isMounted) {
                return;
            }
            if (result && typeof result === 'object' && 'error' in result) {
                this.setState({ error: this.getText(String(result.error)), processingPanel: null });
            } else {
                await this.refreshPanels();
                if (this._isMounted) {
                    this.setState({ processingPanel: null });
                }
            }
        } catch (err) {
            if (this._isMounted) {
                this.setState({ error: String(err), processingPanel: null });
            }
        }
    }

    private handleBerryInstall(panel: MaintainPanelInfo): void {
        this.showConfirmDialog(
            this.getText('berryUpdate'),
            `${this.getText('berryUpdateText')}\n\nPanel: ${panel._name}\nBerry: ${panel._berryVersion ?? '???'}`,
            async () => {
                this.closeConfirmDialog();
                if (this._isMounted) {
                    this.setState({ processingPanel: panel._name });
                }

                try {
                    const result = await this.props.oContext.socket.sendTo(
                        `${this.adapterName}.${this.instance}`,
                        'berryInstallSendTo',
                        {
                            tasmotaIP: panel._ip,
                            topic: panel._topic,
                            useBetaTFT: this.props.data.useBetaTFT || false,
                            restart: true,
                        },
                    );
                    if (!this._isMounted) {
                        return;
                    }
                    if (result && typeof result === 'object' && 'error' in result) {
                        this.setState({ error: this.getText(String(result.error)), processingPanel: null });
                    } else {
                        // Tasmota restarts now - the online state change refreshes the table again
                        await this.refreshPanels();
                        if (this._isMounted) {
                            this.setState({ processingPanel: null });
                        }
                    }
                } catch (err) {
                    if (this._isMounted) {
                        this.setState({ error: String(err), processingPanel: null });
                    }
                }
            },
            'maintain.berryUpdate',
        );
    }

    /**
     * Text of the berry field for an emulator: "Emulator (12)" for an emulator driver of generation 12,
     * the old emulator (-1) reports no generation.
     *
     * @param panel row of the maintain table
     */
    private getEmulatorBerryText(panel: MaintainPanelInfo): string {
        return panel._berryVersion
            ? `${this.getText('berryEmulatorShort')} (${panel._berryVersion})`
            : this.getText('berryEmulator');
    }

    /**
     * Berry driver install needs a reachable Tasmota (valid IP), the display itself may be offline -
     * a missing or broken driver is exactly what keeps it offline.
     *
     * @param panel row of the maintain table
     */
    private isBerryInstallable(panel: MaintainPanelInfo): boolean {
        return (
            !panel._noBerry &&
            !panel._flashing &&
            /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(panel._ip || '')
        );
    }

    private async handleCreateScript(panel: MaintainPanelInfo): Promise<void> {
        if (this._isMounted) {
            this.setState({ processingPanel: panel._name });
        }

        try {
            const result = await this.props.oContext.socket.sendTo(
                `${this.adapterName}.${this.instance}`,
                'createScript',
                { name: panel._name, topic: panel._topic },
            );

            if (!this._isMounted) {
                return;
            }

            if (result && typeof result === 'object' && 'error' in result) {
                this.setState({ error: this.getText(String(result.error)), processingPanel: null });
            } else {
                await this.refreshPanels();
                if (this._isMounted) {
                    this.setState({ processingPanel: null });
                }
            }
        } catch (err) {
            if (this._isMounted) {
                this.setState({ error: String(err), processingPanel: null });
            }
        }
    }

    /**
     * opens the preview of the conversion script → admin for one panel
     *
     * @param panel row of the maintain table
     */
    private handleConvertScript(panel: MaintainPanelInfo): void {
        if (!panel._topic) {
            return;
        }
        this.convertDialogRef.current?.openWith(panel._topic, panel._name || panel._Headline);
    }

    private async handleUpdateAllScripts(): Promise<void> {
        const panels = this.state.panelsInfo.filter(p => p._check_script && !p._noScript && p._name && p._topic);
        if (panels.length === 0) {
            return;
        }
        if (this._isMounted) {
            this.setState({ processingPanel: 'all' });
        }
        try {
            // the adapter answers { error } per panel - collect them, the loop goes on for the other panels
            const failed: string[] = [];
            for (const panel of panels) {
                const result = await this.props.oContext.socket.sendTo(
                    `${this.adapterName}.${this.instance}`,
                    'createScript',
                    { name: panel._name, topic: panel._topic },
                );
                if (result && typeof result === 'object' && 'error' in result) {
                    failed.push(`${panel._name} (${this.getText(String(result.error))})`);
                }
            }
            await this.refreshPanels();
            if (failed.length > 0 && this._isMounted) {
                this.setState({ error: this.getText('updateAllScriptsFailed').replace('%s', failed.join('; ')) });
            }
        } catch (err) {
            if (this._isMounted) {
                this.setState({ error: String(err) });
            }
        } finally {
            if (this._isMounted) {
                this.setState({ processingPanel: null });
            }
        }
    }

    private handleOpenTasmotaConsole(panel: PanelConfig | undefined): void {
        try {
            console.log('[Maintain] Attempting to open Tasmota console for panel:', panel);
            if (!panel?.ip) {
                this.setState({ error: this.getText('invalidIpForConsole') });
                return;
            }
            const openUrl = `http://${panel.ip}:80/cs?`;
            window.open(openUrl, '_blank', 'noopener,noreferrer');
        } catch (err) {
            if (this._isMounted) {
                this.setState({ error: String(err) });
            }
        }
    }

    private isPanelUpdateable(panel: MaintainPanelInfo): boolean {
        const data = this.props.data;
        const hasValidIp = panel._ip && /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(panel._ip);
        const hasValidTopic = panel._topic && /^[a-zA-Z][\w/]+$/.test(panel._topic);
        const hasValidData =
            data.mqttPort && ((data.mqttUsername && data.mqttPassword) || (!data.mqttServer && data.mqttCredentialId));
        const hasValidServer = data.mqttServer
            ? data.internalServerIp &&
              /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(data.internalServerIp) &&
              data.internalServerIp !== '127.0.0.1'
            : data.mqttIp;

        return !!(
            hasValidIp &&
            hasValidTopic &&
            hasValidData &&
            hasValidServer &&
            panel._online !== 'no' &&
            !panel._flashing
        );
    }

    private getPanelCardStyle(panel: MaintainPanelInfo): {
        backgroundColor: string;
        borderColor: string;
        /** true, wenn die Karte eine helle Signalfarbe trägt und ihr Inhalt hell gethemt werden muss */
        lightSurface: boolean;
        buttonTasmotaColor: string;
        buttonTftColor: string;
        buttonBerryColor: string;
        buttonScriptColor: string;
    } {
        if (!this.state.alive) {
            return {
                backgroundColor: grey[300],
                borderColor: grey[400],
                lightSurface: true,
                buttonTasmotaColor: 'primary',
                buttonTftColor: 'primary',
                buttonBerryColor: 'primary',
                buttonScriptColor: 'primary',
            };
        }
        if (panel._flashing) {
            return {
                backgroundColor: yellow[100],
                borderColor: yellow[400],
                lightSurface: true,
                buttonTasmotaColor: 'primary',
                buttonTftColor: 'primary',
                buttonBerryColor: 'primary',
                buttonScriptColor: 'primary',
            };
        }
        /* if (panel._online === 'no') {
            return {
                backgroundColor: isDark ? red[900] : red[100],
                borderColor: red[700],
                buttonTasmotaColor: 'primary',
                buttonTftColor: 'primary',
                buttonBerryColor: 'primary',
                buttonScriptColor: 'primary',
            };
        } */
        if (panel._check) {
            return {
                backgroundColor: orange[100],
                borderColor: orange[700],
                lightSurface: true,
                buttonTasmotaColor: panel._check_tasmota ? blue[600] : blue[200],
                buttonTftColor: panel._check_tft ? blue[600] : blue[200],
                buttonBerryColor: panel._check_berry ? blue[600] : blue[200],
                buttonScriptColor: panel._check_script ? blue[600] : blue[200],
            };
        }
        return {
            backgroundColor: 'transparent',
            borderColor: 'primary',
            lightSurface: false,
            buttonTasmotaColor: 'primary',
            buttonTftColor: 'primary',
            buttonBerryColor: 'primary',
            buttonScriptColor: 'primary',
        };
    }

    /**
     * Help topics of a card button: its own section, for a grey button also "When a button stays grey".
     *
     * @param topic Section of the button.
     * @param disabled Whether the button is grey.
     * @returns The topics for `DocTooltip`.
     */
    private buttonTopics(topic: DocTopicKey, disabled: boolean): DocTopicKey[] {
        return disabled ? [topic, 'maintain.greyButton'] : [topic];
    }

    /**
     * Firmware of a knob: Tasmota and the knob firmware are two versions of one image, so there is one button in the
     * second row. No Berry driver, no TFT and never the standard Tasmota.
     *
     * @param panel row of the maintain table
     * @param busy a command is running or the adapter is offline
     * @param buttonColor color of the button when both versions are up to date
     */
    private renderKnobFirmware(panel: MaintainPanelInfo, busy: boolean, buttonColor: string): React.JSX.Element {
        const supported = canUpdateKnob(panel);
        const disabled = !supported || panel._online === 'no' || panel._flashing || !panel._ip || busy;
        const color = knobUpdatePending(panel) ? blue[600] : buttonColor === 'primary' ? 'primary' : blue[200];
        const versionSx = { flex: '1 1 250px', minWidth: 200, maxWidth: 300 };
        return (
            <>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                    <TextField
                        label={this.getText('vTasmota')}
                        value={panel._tasmotaVersion}
                        slotProps={{ input: { readOnly: true } }}
                        size="small"
                        sx={versionSx}
                    />
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                    <TextField
                        label={this.getText('knob_firmware')}
                        value={panel._tftVersion}
                        slotProps={{ input: { readOnly: true } }}
                        size="small"
                        sx={versionSx}
                    />
                    <Tooltip title={supported ? '' : this.getText('knob_update_unsupported')}>
                        <span>
                            <Button
                                variant="contained"
                                onClick={() => this.handleKnobUpdate(panel)}
                                disabled={disabled}
                                size="small"
                                sx={{
                                    minWidth: 200,
                                    ...(color !== 'primary' && {
                                        backgroundColor: color,
                                        '&:hover': { backgroundColor: color, filter: 'brightness(0.9)' },
                                    }),
                                }}
                            >
                                {busy && this.state.processingPanel === panel._name ? (
                                    <CircularProgress size={20} />
                                ) : (
                                    this.getText('knob_update')
                                )}
                            </Button>
                        </span>
                    </Tooltip>
                </Box>
            </>
        );
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        // Expert Mode from props (provided by json-config system)
        //const isExpertMode = this.props.expertMode ?? false;
        const panelsConfig: PanelConfig[] = this.panelsConfig;
        const webLink = this.webLink();
        const { panelsInfo, error, processingPanel, alive } = this.state;
        const confirmDialog = this.confirmDialog;
        const anyScriptNeedsUpdate = panelsInfo.some(p => p._check_script && !p._noScript);

        return (
            <Box sx={{ p: 2 }}>
                {/* Beta warning */}
                {this.props.data.useBetaTFT && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2 }}
                    >
                        {this.getText('useBetaVersionText')}
                        <DocHelp topic="maintain.firmwareUpdate" />
                    </Alert>
                )}

                {/* Link to wiki + Update all scripts button */}
                <Box sx={{ mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                    <DocButton topic="maintain.page" />
                    <DocButton
                        topic="maintain.installation"
                        label={this.getText('openLinkAdapterInstallation')}
                        sx={{ color: 'red' }}
                    />
                    <Button
                        variant="text"
                        color="primary"
                        disabled={!anyScriptNeedsUpdate || processingPanel !== null || !alive}
                        onClick={() => void this.handleUpdateAllScripts()}
                        sx={{ color: anyScriptNeedsUpdate ? 'orange' : undefined }}
                    >
                        {processingPanel === 'all' ? <CircularProgress size={20} /> : this.getText('updateAllScripts')}
                    </Button>
                </Box>

                {/* Error display */}
                {error && (
                    <Alert
                        severity="error"
                        sx={{ mb: 2 }}
                        onClose={() => this.setState({ error: null })}
                    >
                        {error}
                    </Alert>
                )}

                {/* tooltips in the cards keep the colours of the page, not of the card */}
                <DocPageThemeContext.Provider value={this.props.theme}>
                    {/* Panels as Boxes */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                        {panelsInfo.map((panel, index) => {
                            const cardStyle = this.getPanelCardStyle(panel);
                            const panelConfig = panelsConfig.find(p => p.topic === panel._topic);
                            // a web panel has no Tasmota: no firmware, no TFT flash, no console
                            const isWebPanel = panelConfig?.kind === 'web';
                            // the configured model counts, the device may not have reported yet
                            const isKnob =
                                !isWebPanel && (isKnobModel(panelConfig?.model) || isKnobModel(panel._nsPanelModel));
                            const busy = processingPanel === panel._name || !alive;
                            const tasmotaDisabled = !this.isPanelUpdateable(panel) || busy;
                            const tftDisabled = panel._online === 'no' || panel._flashing || !panel._ip || busy;
                            const berryDisabled = !this.isBerryInstallable(panel) || busy;
                            const scriptDisabled = !panel._name || !panel._topic || busy;
                            const convertDisabled = !panel._topic || panel._noScript === true || busy;
                            const card = (
                                <Box
                                    key={panel._id || index}
                                    sx={{
                                        width: 'fit-content',
                                        maxWidth: '100%',
                                        minWidth: 320,
                                        border: 3,
                                        borderColor: cardStyle.borderColor,
                                        backgroundColor: cardStyle.backgroundColor,
                                        // Überschrift, Schalterbeschriftungen und Icons erben ihre Farbe -
                                        // ohne diese Angabe blieben sie in einem dunklen Theme weiß
                                        color: 'text.primary',
                                        opacity: !alive ? 0.6 : 1,
                                        p: 2,
                                        position: 'relative',
                                        borderRadius: 1,
                                    }}
                                >
                                    {/* one help link per card for the card as a whole, small in the top right corner */}
                                    <DocHelp
                                        topic="maintain.card"
                                        size="tiny"
                                        sx={{ position: 'absolute', top: '1px', right: '2px', m: 0 }}
                                    />
                                    {/* Panel Name and Status Badge */}
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Typography
                                                variant="h6"
                                                sx={{
                                                    fontWeight: panel._check ? 'bold' : 'normal',
                                                    flex: 1,
                                                }}
                                            >
                                                {panel._Headline}
                                            </Typography>
                                            {isWebPanel ? (
                                                <DocTooltip topic="maintain.webPanels">
                                                    <Chip
                                                        label={this.getText('webPanelKind')}
                                                        size="small"
                                                        color="info"
                                                        variant="outlined"
                                                    />
                                                </DocTooltip>
                                            ) : null}
                                            {webLink.enabled && panel._topic ? (
                                                <DocTooltip
                                                    topic={
                                                        isWebPanel
                                                            ? 'maintain.webPanelBrowser'
                                                            : 'maintain.webPanelReal'
                                                    }
                                                    hint={this.getText('openWebPanel')}
                                                >
                                                    <IconButton
                                                        size="small"
                                                        color="primary"
                                                        onClick={(): void => openWebPanel(webLink, panel._topic)}
                                                        aria-label={this.getText('openWebPanel')}
                                                    >
                                                        <OpenInNewIcon />
                                                    </IconButton>
                                                </DocTooltip>
                                            ) : null}
                                        </Box>
                                        <PanelStatusBadge
                                            panelId={panelConfig?.id || panel._id}
                                            oContext={this.props.oContext}
                                            disableTooltip={true}
                                            showIcon={false}
                                            alive={alive}
                                        />
                                        {/* Activated toggle */}
                                        <FormControlLabel
                                            control={
                                                <Switch
                                                    checked={
                                                        this.state.activatedMap[panelConfig?.id || panel._id] ?? true
                                                    }
                                                    onChange={e => {
                                                        void this.writeActivated(
                                                            panelConfig?.id || panel._id,
                                                            e.target.checked,
                                                        );
                                                    }}
                                                    disabled={!alive}
                                                    size="small"
                                                />
                                            }
                                            label={this.getText('panelActivated')}
                                        />
                                    </Box>

                                    {/* Version Info with Flexbox */}
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                        {/* Web panel: no firmware to maintain */}
                                        {isWebPanel ? (
                                            <DocTooltip topic="maintain.webPanels">
                                                <Alert
                                                    severity="info"
                                                    sx={{ maxWidth: 460 }}
                                                >
                                                    {this.getText('webPanelNoTasmotaMaintain')}
                                                </Alert>
                                            </DocTooltip>
                                        ) : null}
                                        {/* NSKnob: one image for both versions */}
                                        {isKnob ? this.renderKnobFirmware(panel, busy, cardStyle.buttonTftColor) : null}
                                        {/* Tasmota */}
                                        {isWebPanel || isKnob ? null : (
                                            <Box
                                                sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
                                            >
                                                <DocTooltip
                                                    topic="maintain.versionFields"
                                                    sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                                >
                                                    <TextField
                                                        label={this.getText('vTasmota')}
                                                        value={panel._tasmotaVersion}
                                                        slotProps={{ input: { readOnly: true } }}
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </DocTooltip>
                                                <DocTooltip
                                                    topic={this.buttonTopics('maintain.tasmotaUpdate', tasmotaDisabled)}
                                                    sx={{ flex: '0 0 auto' }}
                                                >
                                                    <Button
                                                        variant="contained"
                                                        onClick={() => this.handleTasmotaUpdate(panel)}
                                                        disabled={tasmotaDisabled}
                                                        size="small"
                                                        sx={{
                                                            flex: '0 0 auto',
                                                            minWidth: 200,
                                                            ...(cardStyle.buttonTasmotaColor !== 'primary' && {
                                                                backgroundColor: cardStyle.buttonTasmotaColor,
                                                                '&:hover': {
                                                                    backgroundColor: cardStyle.buttonTasmotaColor,
                                                                    filter: 'brightness(0.9)',
                                                                },
                                                            }),
                                                        }}
                                                    >
                                                        {processingPanel === panel._name ? (
                                                            <CircularProgress size={20} />
                                                        ) : (
                                                            this.getText('tasmotaUpdate')
                                                        )}
                                                    </Button>
                                                </DocTooltip>
                                            </Box>
                                        )}

                                        {/* Berry driver - not for web panels; the emulator has none */}
                                        {isWebPanel || isKnob || (panel._noBerry && !panel._isEmulator) ? null : (
                                            <Box
                                                sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
                                            >
                                                <DocTooltip
                                                    topic="maintain.versionFields"
                                                    sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                                >
                                                    <TextField
                                                        label={this.getText('vBerry')}
                                                        value={
                                                            panel._isEmulator
                                                                ? this.getEmulatorBerryText(panel)
                                                                : (panel._berryVersion ?? '???')
                                                        }
                                                        slotProps={{ input: { readOnly: true } }}
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </DocTooltip>
                                                <DocTooltip
                                                    topic={this.buttonTopics('maintain.berryUpdate', berryDisabled)}
                                                    sx={{ flex: '0 0 auto' }}
                                                >
                                                    <Button
                                                        variant="contained"
                                                        onClick={() => this.handleBerryInstall(panel)}
                                                        disabled={berryDisabled}
                                                        size="small"
                                                        sx={{
                                                            flex: '0 0 auto',
                                                            minWidth: 200,
                                                            ...(cardStyle.buttonBerryColor !== 'primary' && {
                                                                backgroundColor: cardStyle.buttonBerryColor,
                                                                '&:hover': {
                                                                    backgroundColor: cardStyle.buttonBerryColor,
                                                                    filter: 'brightness(0.9)',
                                                                },
                                                            }),
                                                        }}
                                                    >
                                                        {processingPanel === panel._name ? (
                                                            <CircularProgress size={20} />
                                                        ) : (
                                                            this.getText('berryUpdate')
                                                        )}
                                                    </Button>
                                                </DocTooltip>
                                            </Box>
                                        )}

                                        {/* TFT */}
                                        {isWebPanel || isKnob ? null : (
                                            <Box
                                                sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
                                            >
                                                <DocTooltip
                                                    topic="maintain.versionFields"
                                                    sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                                >
                                                    <TextField
                                                        label={this.getText('vTFT')}
                                                        value={panel._tftVersion}
                                                        slotProps={{ input: { readOnly: true } }}
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </DocTooltip>
                                                <DocTooltip
                                                    topic={this.buttonTopics('maintain.tftUpdate', tftDisabled)}
                                                    sx={{ flex: '0 0 auto' }}
                                                >
                                                    <Button
                                                        variant="contained"
                                                        onClick={() => this.handleTftInstall(panel)}
                                                        disabled={tftDisabled}
                                                        size="small"
                                                        sx={{
                                                            flex: '0 0 auto',
                                                            minWidth: 200,
                                                            ...(cardStyle.buttonTftColor !== 'primary' && {
                                                                backgroundColor: cardStyle.buttonTftColor,
                                                                '&:hover': {
                                                                    backgroundColor: cardStyle.buttonTftColor,
                                                                    filter: 'brightness(0.9)',
                                                                },
                                                            }),
                                                        }}
                                                    >
                                                        {processingPanel === panel._name ? (
                                                            <CircularProgress size={20} />
                                                        ) : (
                                                            this.getText('tftInstallSendToMQTT')
                                                        )}
                                                    </Button>
                                                </DocTooltip>
                                            </Box>
                                        )}

                                        {/* Script */}
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                                            <DocTooltip
                                                topic="maintain.versionFields"
                                                sx={{ flex: '1 1 250px', minWidth: 200, maxWidth: 300 }}
                                            >
                                                <TextField
                                                    label={this.getText('vScript')}
                                                    value={
                                                        panel._noScript
                                                            ? this.getText('panelNoScriptVersion')
                                                            : panel._ScriptVersion
                                                    }
                                                    slotProps={{ input: { readOnly: true } }}
                                                    size="small"
                                                    fullWidth
                                                />
                                            </DocTooltip>
                                            {panel._noScript ? null : (
                                                <DocTooltip
                                                    topic={this.buttonTopics('maintain.scriptUpdate', scriptDisabled)}
                                                    sx={{ flex: '0 0 auto' }}
                                                >
                                                    <Button
                                                        variant="contained"
                                                        onClick={() => this.handleCreateScript(panel)}
                                                        disabled={scriptDisabled}
                                                        size="small"
                                                        sx={{
                                                            flex: '0 0 auto',
                                                            minWidth: 200,
                                                            ...(cardStyle.buttonScriptColor !== 'primary' && {
                                                                backgroundColor: cardStyle.buttonScriptColor,
                                                                '&:hover': {
                                                                    backgroundColor: cardStyle.buttonScriptColor,
                                                                    filter: 'brightness(0.9)',
                                                                },
                                                            }),
                                                        }}
                                                    >
                                                        {processingPanel === panel._name ? (
                                                            <CircularProgress size={20} />
                                                        ) : (
                                                            this.getText('createScript')
                                                        )}
                                                    </Button>
                                                </DocTooltip>
                                            )}
                                            <DocTooltip
                                                topic={
                                                    panel._noScript
                                                        ? ['maintain.convertScript', 'maintain.noScript']
                                                        : this.buttonTopics('maintain.convertScript', convertDisabled)
                                                }
                                                hint={
                                                    panel._noScript
                                                        ? this.getText('convertScript_noScriptPanel')
                                                        : undefined
                                                }
                                                sx={{ flex: '0 0 auto' }}
                                            >
                                                <Button
                                                    variant="outlined"
                                                    startIcon={<MoveDownIcon />}
                                                    onClick={() => this.handleConvertScript(panel)}
                                                    disabled={convertDisabled}
                                                    size="small"
                                                    sx={{ flex: '0 0 auto', minWidth: 200 }}
                                                >
                                                    {this.getText('convertScript_button')}
                                                </Button>
                                            </DocTooltip>
                                        </Box>

                                        {/* Console Button */}
                                        {isWebPanel ? null : (
                                            <Button
                                                variant="contained"
                                                fullWidth
                                                onClick={() => this.handleOpenTasmotaConsole(panelConfig)}
                                                disabled={!panelConfig?.ip || !alive}
                                                size="small"
                                                sx={{ mt: 1 }}
                                            >
                                                {this.getText('openTasmotaConsole')}
                                            </Button>
                                        )}
                                    </Box>
                                </Box>
                            );
                            // Eine eingefärbte Karte trägt in jedem Theme dieselbe helle Signalfarbe -
                            // ihr Inhalt wird deshalb unabhängig vom Theme hell gethemt.
                            return cardStyle.lightSurface ? (
                                <ThemeProvider
                                    key={panel._id || index}
                                    theme={getLightSurfaceTheme(this.props.theme, cardStyle.backgroundColor)}
                                >
                                    {card}
                                </ThemeProvider>
                            ) : (
                                card
                            );
                        })}
                    </Box>
                </DocPageThemeContext.Provider>

                {/* Conversion of a panel's script into the admin page configuration */}
                <ConvertScriptDialog
                    ref={this.convertDialogRef}
                    socket={this.props.oContext.socket}
                    adapterName={this.adapterName}
                    instance={this.instance}
                    changed={this.props.changed}
                />

                {/* Confirmation Dialog */}
                {confirmDialog && (
                    <Dialog
                        open={confirmDialog.open}
                        onClose={() => this.closeConfirmDialog()}
                    >
                        <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                            {confirmDialog.title}
                            {confirmDialog.help ? <DocHelp topic={confirmDialog.help} /> : null}
                        </DialogTitle>
                        <DialogContent>
                            <DialogContentText sx={{ whiteSpace: 'pre-line' }}>{confirmDialog.text}</DialogContentText>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => this.closeConfirmDialog()}>{this.getText('Cancel1')}</Button>
                            <Button
                                onClick={() => {
                                    if (confirmDialog.onConfirm) {
                                        void confirmDialog.onConfirm();
                                    }
                                }}
                                variant="contained"
                                color="primary"
                            >
                                {this.getText('Updating')}
                            </Button>
                        </DialogActions>
                    </Dialog>
                )}
            </Box>
        );
    }
}
export default MaintainPanel;
