import React from 'react';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import {
    Checkbox,
    FormControlLabel,
    Select,
    MenuItem,
    FormControl,
    InputLabel,
    Box,
    Typography,
    FormHelperText,
    TextField,
    CircularProgress,
    type SelectChangeEvent,
    Tooltip,
} from '@mui/material';
import { DocHelp } from './components/DocHelp';
import { StateLinkTooltip } from './components/StateLinkTooltip';
import { KNOB_PORT_DEFAULT, isKnobModel } from '../../src/lib/types/knob';
import { hasHardwareKnob } from './knobAdmin';

interface WeatherEntity {
    label: string;
    value: string;
}

interface PageGlobalSettingsState extends ConfigGenericState {
    // Define any additional state properties if needed
    useBetaTFT?: boolean;
    colorTheme?: number;
    weatherEntity?: string;
    weatherEntities?: WeatherEntity[];
    loadingWeather?: boolean;
    lastWeatherLoad?: number;
    weekdayFormat?: boolean;
    monthFormat?: number;
    yearFormat?: boolean;
    shutterClosedIsZero?: boolean;
    defaultValueCardThermo?: boolean;
    pw1?: string;
    rememberLastSite?: boolean;
    writeTasmotaTele?: boolean;
    alive?: boolean;
    /** text of the port of the picture server while it is edited - only a valid port is stored */
    knobPortText?: string;
}

class PageGlobalSettings extends ConfigGeneric<ConfigGenericProps & { theme?: any }, PageGlobalSettingsState> {
    private pagesRetryTimeout?: NodeJS.Timeout;
    private adapterName = this.props.oContext.adapterName;
    private instance = this.props.oContext.instance ?? '0';

    constructor(props: ConfigGenericProps & { theme?: any }) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            weatherEntities: [],
            loadingWeather: false,
        };
    }

    componentWillUnmount(): void {
        if (this.pagesRetryTimeout) {
            clearTimeout(this.pagesRetryTimeout);
        }
        // Unsubscribe from alive state changes
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${this.adapterName}.${this.instance}.alive`,
            this.onAliveChanged,
        );
    }

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();

        // Get initial alive state and subscribe to changes
        const aliveStateId = `system.adapter.${this.adapterName}.${this.instance}.alive`;

        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            this.setState({ alive: isAlive });

            // Subscribe to alive state changes
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);

            // If adapter is alive, start loading pages
            // `alive` of the state is still the old value here - setState works only after the render,
            // so the local value has to be handed over, otherwise the load aborts every time
            if (isAlive) {
                await this.loadWeatherEntities(false, isAlive);
            }
        } catch (error) {
            console.error('[PageGlobalSettings] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
    }

    // Callback for alive state changes
    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            this.setState({ alive: isAlive });
            // the adapter started in the meantime - fetch the list that could not be loaded before
            if (isAlive) {
                void this.loadWeatherEntities(true, isAlive);
            }
        }
    };

    // Lade Wetter-Entities
    async loadWeatherEntities(forceReload = false, isAlive = this.state.alive): Promise<void> {
        if (!isAlive) {
            return;
        }

        const now = Date.now();
        const lastLoad = this.state.lastWeatherLoad || 0;

        if (!forceReload && now - lastLoad < 60000 && this.state.weatherEntities?.length) {
            console.log('[PageGlobalSettings] Using cached weather entities, last load:', new Date(lastLoad));
            return;
        }

        console.log('[PageGlobalSettings] Loading weather entities, forceReload:', forceReload);
        this.setState({ loadingWeather: true });

        if (this.props.oContext.socket) {
            const target = `${this.adapterName}.${this.instance}`;
            const payload = {
                internalServerIp: this.props.data?.internalServerIp,
            };

            try {
                // the adapter walks all instance objects for this - 2 s was too tight on slow hosts
                const timeoutPromise = new Promise<never>((_, reject) => {
                    setTimeout(() => reject(new Error('sendTo timeout after 5 seconds')), 5000);
                });

                const sendToPromise = this.props.oContext.socket.sendTo(target, 'getWeatherEntity', payload);

                const raw = await Promise.race([sendToPromise, timeoutPromise]);

                let entities: WeatherEntity[] = [];
                if (Array.isArray(raw)) {
                    entities = raw;
                } else if (raw && Array.isArray(raw.result)) {
                    entities = raw.result;
                }

                console.log('[PageGlobalSettings] sendTo successful', { target, entities });

                this.setState({
                    weatherEntities: entities,
                    lastWeatherLoad: now,
                    loadingWeather: false,
                });
            } catch (e) {
                console.error('[PageGlobalSettings] Failed to load weather entities', {
                    target,
                    cmd: 'getWeatherEntity',
                    payload,
                    error: e,
                });
                this.setState({
                    weatherEntities: [],
                    loadingWeather: false,
                });
            }
        }
    }
    // Generische Handler-Funktion für Checkbox-Änderungen
    private handleCheckboxChange =
        (key: string) =>
        (event: React.ChangeEvent<HTMLInputElement>): void => {
            void this.onChange(key, event.target.checked);
        };

    // Generische Handler-Funktion für Select-String-Änderungen
    private handleSelectStringChange =
        (key: string) =>
        (event: SelectChangeEvent<string>): void => {
            void this.onChange(key, event.target.value);
        };

    // Generische Handler-Funktion für Select-Number-Änderungen
    private handleSelectNumberChange =
        (key: string) =>
        (event: SelectChangeEvent<number>): void => {
            void this.onChange(key, event.target.value);
        };

    // Validierungsfunktion
    private validateServicePin = (value: string): boolean => {
        // Prüft, ob der String nur aus Ziffern besteht (oder leer ist)
        return value === '' || /^[0-9]+$/.test(value);
    };

    // Handler für Service-Pin-Änderungen mit Validierung
    private handleServicePinChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const value = event.target.value;

        // Erlaube die Änderung nur, wenn der Wert valide ist
        if (this.validateServicePin(value)) {
            void this.onChange('pw1', value);
        }
    };

    /**
     * @param text input of the port field
     * @returns the port, undefined for an invalid one
     */
    private static parsePort(text: string): number | undefined {
        const port = /^\d{1,5}$/.test(text.trim()) ? Number(text) : 0;
        return port >= 1 && port <= 65_535 ? port : undefined;
    }

    private handleKnobPortChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const knobPortText = event.target.value;
        this.setState({ knobPortText });
        const port = PageGlobalSettings.parsePort(knobPortText);
        if (port !== undefined) {
            void this.onChange('knobPort', port);
        }
    };

    /** the field shows the stored port again, an invalid input is dropped */
    private handleKnobPortBlur = (): void => {
        this.setState({ knobPortText: undefined });
    };

    private handleKnobHostChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        void this.onChange('knobHost', event.target.value.trim());
    };

    /**
     * The server the knobs load their pictures from - only with a real knob, or while one is being set up.
     *
     * @param boxStyle look of the boxes of this page
     */
    private renderKnobBox(boxStyle: Record<string, unknown>): React.JSX.Element | null {
        const data = this.props.data || {};
        const panels = Array.isArray(data.panels) ? data.panels : [];
        if (!hasHardwareKnob(panels) && !isKnobModel(data._nsPanelModel)) {
            return null;
        }
        const { alive, knobPortText } = this.state;
        const port = knobPortText ?? String(data.knobPort ?? KNOB_PORT_DEFAULT);
        const portError = PageGlobalSettings.parsePort(port) === undefined;
        return (
            <Box
                sx={boxStyle}
                data-knob="picture-server"
            >
                <Typography
                    variant="h6"
                    gutterBottom
                >
                    {this.getText('knob_server')}
                </Typography>
                <TextField
                    sx={{ m: 1, minWidth: 120 }}
                    size="small"
                    type="number"
                    label={this.getText('knob_port')}
                    value={port}
                    onChange={this.handleKnobPortChange}
                    onBlur={this.handleKnobPortBlur}
                    disabled={!alive}
                    error={portError}
                    slotProps={{ htmlInput: { min: 1, max: 65_535 } }}
                />
                <TextField
                    sx={{ m: 1, minWidth: 200 }}
                    size="small"
                    label={this.getText('knob_host')}
                    value={typeof data.knobHost === 'string' ? data.knobHost : ''}
                    onChange={this.handleKnobHostChange}
                    disabled={!alive}
                    helperText={this.getText('knob_hostHelp')}
                />
                <FormHelperText>{this.getText('knob_serverHelp')}</FormHelperText>
            </Box>
        );
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        // Exper Mode from props (provided by json-config system)
        //const isExpertMode = this.props.expertMode ?? false;

        // Destructure state properties for easier access
        const { alive } = this.state;

        // Lade Werte aus this.props.data (hier werden die Config-Werte gespeichert)
        const data = this.props.data || {};
        const useBetaTFT = data.useBetaTFT ?? false;
        const colorTheme: number = data.colorTheme ?? 0;
        const weekdayFormat = data.weekdayFormat ?? false;
        const monthFormat: number = data.monthFormat ?? 0;
        const yearFormat = data.yearFormat ?? false;
        const shutterClosedIsZero = data.shutterClosedIsZero ?? false;
        const defaultValueCardThermo = data.defaultValueCardThermo ?? false;
        const pw1 = data.pw1 ?? '';
        const rememberLastSite = data.rememberLastSite ?? false;
        // missing in a configuration stored before the option existed: on
        const httpApiTemporary = data.httpApiTemporary ?? true;
        const weatherEntity = data.weatherEntity ?? '';
        const weatherEntities = this.state.weatherEntities ?? [];
        // keep a stored instance visible even if it is not in the list (adapter removed, list not loaded yet)
        const weatherMissing =
            weatherEntity && !weatherEntities.some(entity => entity.value === weatherEntity) ? weatherEntity : '';
        // const writeTasmotaTele = data.writeTasmotaTele ?? false;

        // Expert Mode from props (provided by json-config system)
        const isExpertMode = this.props.expertMode ?? false;

        // Gemeinsame Styles für alle Boxen
        const boxStyle = {
            p: 2,
            border: 2,
            borderColor: 'divider',
            borderRadius: 1,
            height: '100%',
        };

        return (
            <Box
                sx={{
                    p: 2,
                    display: 'grid',
                    gridTemplateColumns: {
                        xs: '1fr', // Mobile: 1 Spalte
                        sm: 'repeat(2, 1fr)', // Tablet: 2 Spalten
                        md: 'repeat(2, 1fr)', // Desktop: 2 Spalten
                        lg: 'repeat(3, 1fr)', // Large Desktop: 3 Spalten
                    },
                    gap: 2,
                    width: '100%',
                }}
            >
                {/* Use Beta TFT Checkbox */}
                <Box
                    sx={{
                        ...boxStyle,
                        borderColor: useBetaTFT ? 'error.main' : 'divider',
                    }}
                >
                    <Typography
                        variant="h6"
                        gutterBottom
                        sx={{ color: useBetaTFT ? 'error.main' : 'inherit' }}
                    >
                        {this.getText('headeruseBetaTFT')}
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <Tooltip
                        title={this.getText('useBetaVersionTooltip')}
                        arrow
                        placement="top"
                    >
                        <span>
                            <FormControlLabel
                                sx={{ color: useBetaTFT ? 'error.main' : 'inherit' }}
                                control={
                                    <Checkbox
                                        checked={useBetaTFT}
                                        onChange={this.handleCheckboxChange('useBetaTFT')}
                                        disabled={!alive || !isExpertMode}
                                    />
                                }
                                label={this.getText('useBetaVersion')}
                            />
                        </span>
                    </Tooltip>
                </Box>

                {/* Color Theme Select */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        {this.getText('headerColorTheme')}
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <FormControl
                        sx={{ m: 1, minWidth: 120 }}
                        size="small"
                        disabled={!alive}
                    >
                        <Select
                            id="color-theme-select"
                            value={colorTheme}
                            onChange={this.handleSelectNumberChange('colorTheme')}
                        >
                            <MenuItem value={0}>{this.getText('default')}</MenuItem>
                            <MenuItem value={1}>{this.getText('tropical')}</MenuItem>
                            <MenuItem value={2}>{this.getText('technical')}</MenuItem>
                            <MenuItem value={3}>{this.getText('sunset')}</MenuItem>
                            <MenuItem value={4}>{this.getText('vulcano')}</MenuItem>
                            <MenuItem value={5}>{this.getText('userColor')}</MenuItem>
                        </Select>
                    </FormControl>
                </Box>

                {/* Weather Entity TextField */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        {this.getText('headerWeatherEntity')}
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <FormControl
                        sx={{ m: 1, minWidth: 200 }}
                        size="small"
                        disabled={!alive}
                    >
                        <InputLabel
                            id="weather-entity-label"
                            shrink
                        >
                            {this.getText('weatherEntityLabel')}
                        </InputLabel>
                        <StateLinkTooltip
                            id={weatherEntity}
                            socket={this.props.oContext.socket}
                        >
                            <Select
                                labelId="weather-entity-label"
                                id="weather-entity-select"
                                value={weatherEntity}
                                label={this.getText('weatherEntityLabel')}
                                // the first entry of the list carries the empty value - without displayEmpty MUI
                                // shows nothing for it, neither as default nor after it has been selected
                                displayEmpty
                                onOpen={() => {
                                    // Lade Daten wenn Select geöffnet wird
                                    void this.loadWeatherEntities(true);
                                }}
                                onChange={this.handleSelectStringChange('weatherEntity')}
                                disabled={!alive || this.state.loadingWeather}
                            >
                                {this.state.loadingWeather && (
                                    <MenuItem
                                        disabled
                                        value="__loading__"
                                    >
                                        <CircularProgress size={16} />
                                    </MenuItem>
                                )}
                                {weatherEntities.map(entity => (
                                    <MenuItem
                                        key={entity.value || entity.label}
                                        value={entity.value}
                                    >
                                        {entity.label}
                                    </MenuItem>
                                ))}
                                {weatherMissing && <MenuItem value={weatherMissing}>{weatherMissing}</MenuItem>}
                            </Select>
                        </StateLinkTooltip>
                    </FormControl>
                </Box>

                {/* Date Format Settings */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        {this.getText('headerDateFormat')}
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={weekdayFormat}
                                onChange={this.handleCheckboxChange('weekdayFormat')}
                                disabled={!alive}
                            />
                        }
                        label={this.getText('longWeekdayName')}
                    />
                    <FormControl
                        sx={{ m: 1, minWidth: 120 }}
                        size="small"
                        disabled={!alive}
                    >
                        <InputLabel id="MonthFormat-label">{this.getText('MonthFormat')}</InputLabel>
                        <Select
                            labelId="MonthFormat-label"
                            id="MonthFormat-select"
                            value={monthFormat}
                            label={this.getText('MonthFormat')}
                            onChange={this.handleSelectNumberChange('monthFormat')}
                        >
                            <MenuItem value={0}>{this.getText('long')}</MenuItem>
                            <MenuItem value={1}>{this.getText('short')}</MenuItem>
                            <MenuItem value={2}>{this.getText('numeric')}</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={yearFormat}
                                onChange={this.handleCheckboxChange('yearFormat')}
                                disabled={!alive}
                            />
                        }
                        label={this.getText('longYear')}
                    />
                </Box>

                {/* Shutter Closed Is Zero Checkbox */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        {this.getText('headerShutter')}
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={shutterClosedIsZero}
                                onChange={this.handleCheckboxChange('shutterClosedIsZero')}
                                disabled={!alive}
                            />
                        }
                        label={this.getText('shutterClosedIsZero')}
                    />
                </Box>

                {/* Card Thermo2 Value Checkbox */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        {this.getText('headerCardThermo')}
                        <DocHelp topic="maintain.thermo2Tenths" />
                    </Typography>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={defaultValueCardThermo}
                                onChange={this.handleCheckboxChange('defaultValueCardThermo')}
                                disabled={!alive}
                            />
                        }
                        label={this.getText('defaultValueCardThermo')}
                    />
                    <FormHelperText>{this.getText('defaultValueCardThermoHint')}</FormHelperText>
                </Box>

                {/* Service Pin Textfeld */}
                <Box sx={boxStyle}>
                    <Typography
                        variant="h6"
                        gutterBottom
                    >
                        Service-Pin
                        <DocHelp topic="maintain.globalSettings" />
                    </Typography>
                    <TextField
                        id="service-pin-input"
                        type="password"
                        value={pw1}
                        onChange={this.handleServicePinChange}
                        disabled={!alive}
                        helperText={this.getText('mustBeNumber')}
                        error={!this.validateServicePin(pw1)}
                        slotProps={{
                            input: {
                                inputMode: 'numeric',
                            },
                        }}
                    />
                </Box>

                {/* Remember Last Site Checkbox */}
                <Box sx={boxStyle}>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={rememberLastSite}
                                onChange={this.handleCheckboxChange('rememberLastSite')}
                                disabled={!alive}
                            />
                        }
                        label={
                            <span>
                                {this.getText('rememberLastSite')}
                                <DocHelp
                                    topic="maintain.globalSettings"
                                    sx={{ ml: 0.25 }}
                                />
                            </span>
                        }
                    />
                    <FormHelperText>{this.getText('rememberLastSiteHint')}</FormHelperText>
                </Box>

                {/* HTTP API of Tasmota (SetOption128) for processes of the adapter */}
                <Box sx={boxStyle}>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={httpApiTemporary}
                                onChange={this.handleCheckboxChange('httpApiTemporary')}
                                disabled={!alive}
                            />
                        }
                        label={
                            <span>
                                {this.getText('httpApiTemporary')}
                                <DocHelp
                                    topic="maintain.globalSettings"
                                    sx={{ ml: 0.25 }}
                                />
                            </span>
                        }
                    />
                    <FormHelperText>{this.getText('httpApiTemporaryHint')}</FormHelperText>
                </Box>

                {/* NSKnob: picture server */}
                {this.renderKnobBox(boxStyle)}

                {/* Write Tasmota Telemetry Checkbox */}
                {/* <Box sx={boxStyle}>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={writeTasmotaTele}
                                onChange={this.handleCheckboxChange('writeTasmotaTele')}
                                disabled={!alive}
                            />
                        }
                        label={this.getText('writeTasmotaTele')}
                    />
                    <FormHelperText>{this.getText('writeTasmotaTeleHint')}</FormHelperText>
                </Box>
                */}
            </Box>
        );
    }
}

export default PageGlobalSettings;
