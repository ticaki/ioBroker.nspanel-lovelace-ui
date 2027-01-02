/**
 * The settings of one knob (`native.panels[].knob`): operating mode, focus timeout, which screensaver it shows (ring or
 * analog clock) and whether the screensaver only opens by hand. Below them the acceleration of turning and the way a
 * code is entered on the alarm page, which are states and not part of the configuration. Used in the panel card and in
 * the dialog of a web panel.
 */
import React from 'react';
import {
    Box,
    Checkbox,
    FormControl,
    FormControlLabel,
    FormHelperText,
    InputLabel,
    MenuItem,
    Select,
    TextField,
    type SelectChangeEvent,
} from '@mui/material';
import {
    KNOB_MODES,
    KNOB_SAVER_KINDS,
    isKnobMode,
    isKnobSaverKind,
    knobPanelConfig,
    type KnobPanelConfig,
} from '../../../src/lib/types/knob';
import { parseFocusTimeout } from '../knobAdmin';
import { KnobAccelerationSlider, type KnobAccelerationSocket } from './KnobAccelerationSlider';
import { KnobAlarmInputSelect } from './KnobAlarmInputSelect';

export interface KnobPanelSettingsProps {
    /** `knob` of the panel, missing values = defaults */
    value: Partial<KnobPanelConfig> | undefined;
    onChange: (value: KnobPanelConfig) => void;
    getText: (key: string) => string;
    /** prefix of the element ids, unique on the page */
    id: string;
    disabled?: boolean;
    /** the state with the acceleration of turning; missing for a panel the adapter does not know yet */
    acceleration?: { socket: KnobAccelerationSocket; stateId: string };
    /** the state with the way a code is entered; missing like `acceleration` */
    alarmInput?: { socket: KnobAccelerationSocket; stateId: string };
}

interface KnobPanelSettingsState {
    /** text of the timeout while it is edited - may be empty or invalid, only valid values are handed over */
    timeoutText: string | null;
}

export class KnobPanelSettings extends React.Component<KnobPanelSettingsProps, KnobPanelSettingsState> {
    constructor(props: KnobPanelSettingsProps) {
        super(props);
        this.state = { timeoutText: null };
    }

    private handleModeChange = (event: SelectChangeEvent<string>): void => {
        const mode = event.target.value;
        if (isKnobMode(mode)) {
            this.props.onChange({ ...knobPanelConfig(this.props.value), mode });
        }
    };

    // only the kind changes - the entries of the ring stay stored in the screensaver
    private handleSaverChange = (event: SelectChangeEvent<string>): void => {
        const screensaver = event.target.value;
        if (isKnobSaverKind(screensaver)) {
            this.props.onChange({ ...knobPanelConfig(this.props.value), screensaver });
        }
    };

    private handleTimeoutChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const timeoutText = event.target.value;
        this.setState({ timeoutText });
        const focusTimeout = parseFocusTimeout(timeoutText);
        const current = knobPanelConfig(this.props.value);
        if (focusTimeout !== undefined && focusTimeout !== current.focusTimeout) {
            this.props.onChange({ ...current, focusTimeout });
        }
    };

    /** the field shows the stored value again, an invalid input is dropped */
    private handleTimeoutBlur = (): void => {
        this.setState({ timeoutText: null });
    };

    private handleManualChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        this.props.onChange({ ...knobPanelConfig(this.props.value), manualScreensaver: event.target.checked });
    };

    render(): React.JSX.Element {
        const { getText, id, disabled, acceleration, alarmInput } = this.props;
        const { mode, focusTimeout, manualScreensaver, screensaver } = knobPanelConfig(this.props.value);
        const text = this.state.timeoutText ?? String(focusTimeout);
        const invalid = parseFocusTimeout(text) === undefined;
        return (
            <Box
                sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, maxWidth: 300 }}
                data-knob="panel-settings"
            >
                <FormControl
                    size="small"
                    disabled={disabled}
                    fullWidth
                >
                    <InputLabel id={`${id}-mode-label`}>{getText('knob_mode')}</InputLabel>
                    <Select
                        labelId={`${id}-mode-label`}
                        label={getText('knob_mode')}
                        value={mode}
                        onChange={this.handleModeChange}
                    >
                        {KNOB_MODES.map(m => (
                            <MenuItem
                                key={m}
                                value={m}
                            >
                                {getText(`knob_mode_${m}`)}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <TextField
                    size="small"
                    type="number"
                    label={getText('knob_focusTimeout')}
                    value={text}
                    onChange={this.handleTimeoutChange}
                    onBlur={this.handleTimeoutBlur}
                    disabled={disabled}
                    error={invalid}
                    helperText={getText('knob_focusTimeoutHelp')}
                    slotProps={{ htmlInput: { min: 0, step: 1 } }}
                    fullWidth
                />
                <FormControl
                    size="small"
                    disabled={disabled}
                    fullWidth
                    data-knob="saver-kind"
                >
                    <InputLabel id={`${id}-saver-label`}>{getText('knob_saver')}</InputLabel>
                    <Select
                        labelId={`${id}-saver-label`}
                        label={getText('knob_saver')}
                        value={screensaver}
                        onChange={this.handleSaverChange}
                    >
                        {KNOB_SAVER_KINDS.map(kind => (
                            <MenuItem
                                key={kind}
                                value={kind}
                            >
                                {getText(`knob_saver_${kind}`)}
                            </MenuItem>
                        ))}
                    </Select>
                    <FormHelperText>{getText(`knob_saver_${screensaver}Help`)}</FormHelperText>
                </FormControl>
                <Box data-knob="manual-screensaver">
                    <FormControlLabel
                        control={
                            <Checkbox
                                size="small"
                                checked={manualScreensaver}
                                onChange={this.handleManualChange}
                                disabled={disabled}
                            />
                        }
                        label={getText('knob_manualScreensaver')}
                    />
                    <FormHelperText>{getText('knob_manualScreensaverHelp')}</FormHelperText>
                    <FormHelperText>
                        {getText('knob_manualScreensaverNoDim').replace('%s', () => getText('alwaysOn_always'))}
                    </FormHelperText>
                    <FormHelperText>
                        {getText('knob_manualScreensaverTips').replace('%s', () => getText('page_type_popupPage'))}
                    </FormHelperText>
                </Box>
                {acceleration ? (
                    <KnobAccelerationSlider
                        socket={acceleration.socket}
                        stateId={acceleration.stateId}
                        getText={getText}
                        disabled={disabled}
                    />
                ) : null}
                {alarmInput ? (
                    <KnobAlarmInputSelect
                        id={id}
                        socket={alarmInput.socket}
                        stateId={alarmInput.stateId}
                        getText={getText}
                        disabled={disabled}
                    />
                ) : null}
            </Box>
        );
    }
}
