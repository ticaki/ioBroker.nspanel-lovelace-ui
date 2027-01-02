/**
 * How a code is entered on the alarm and unlock page of one knob. Like the acceleration it is no part of the instance
 * configuration: the selection reads the state `panels.<id>.cmd.knobAlarmInput` and writes the choice into it, the
 * adapter sends it to the knob at once - no saving, no restart.
 */
import React from 'react';
import { Box, FormControl, FormHelperText, InputLabel, MenuItem, Select, type SelectChangeEvent } from '@mui/material';
import {
    KNOB_ALARM_INPUTS,
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_CFG_ALARM_INPUT,
    parseKnobAlarmInput,
    type KnobAlarmInput,
} from '../../../src/lib/types/knob';
import type { KnobAccelerationSocket } from './KnobAccelerationSlider';

export interface KnobAlarmInputSelectProps {
    socket: KnobAccelerationSocket;
    /** full id of the state */
    stateId: string;
    getText: (key: string) => string;
    /** prefix of the element ids, unique on the page */
    id: string;
    disabled?: boolean;
}

interface KnobAlarmInputSelectState {
    /** value of the state, null = the state does not exist (yet) */
    value: KnobAlarmInput | null;
}

export class KnobAlarmInputSelect extends React.Component<KnobAlarmInputSelectProps, KnobAlarmInputSelectState> {
    /** the id the component is subscribed to */
    private subscribed: string | null = null;

    constructor(props: KnobAlarmInputSelectProps) {
        super(props);
        this.state = { value: null };
    }

    componentDidMount(): void {
        this.subscribe();
    }

    componentDidUpdate(prev: KnobAlarmInputSelectProps): void {
        if (prev.stateId !== this.props.stateId || prev.socket !== this.props.socket) {
            this.unsubscribe(prev.socket);
            this.setState({ value: null });
            this.subscribe();
        }
    }

    componentWillUnmount(): void {
        this.unsubscribe(this.props.socket);
    }

    private subscribe(): void {
        const { socket, stateId } = this.props;
        this.subscribed = stateId;
        // the subscription brings the value now and every later one, a state that does not exist brings nothing
        void socket.subscribeState(stateId, this.handleState).catch((): void => undefined);
        void socket
            .getState(stateId)
            .then(state => this.handleState(stateId, state))
            .catch((): void => undefined);
    }

    private unsubscribe(socket: KnobAccelerationSocket): void {
        if (this.subscribed !== null) {
            socket.unsubscribeState(this.subscribed, this.handleState);
            this.subscribed = null;
        }
    }

    private handleState = (id: string, state: ioBroker.State | null | undefined): void => {
        if (id !== this.subscribed) {
            return;
        }
        this.setState({ value: state ? parseKnobAlarmInput(state.val) : null });
    };

    private handleChange = (event: SelectChangeEvent<string>): void => {
        const value = KNOB_ALARM_INPUTS.find(input => input === event.target.value);
        if (value !== undefined) {
            this.setState({ value });
            void this.props.socket
                .setState(this.props.stateId, KNOB_CFG_ALARM_INPUT[value], false)
                .catch((): void => undefined);
        }
    };

    render(): React.JSX.Element {
        const { getText, id, disabled } = this.props;
        const { value } = this.state;
        const missing = value === null;
        return (
            <Box data-knob="alarm-input">
                <FormControl
                    size="small"
                    disabled={disabled || missing}
                    fullWidth
                >
                    <InputLabel id={`${id}-alarm-input-label`}>{getText('knob_alarmInput')}</InputLabel>
                    <Select
                        labelId={`${id}-alarm-input-label`}
                        label={getText('knob_alarmInput')}
                        value={value ?? KNOB_ALARM_INPUT_DEFAULT}
                        onChange={this.handleChange}
                    >
                        {KNOB_ALARM_INPUTS.map(input => (
                            <MenuItem
                                key={input}
                                value={input}
                            >
                                {getText(`knob_alarmInput_${input}`)}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormHelperText>{getText('knob_alarmInputHelp')}</FormHelperText>
                {KNOB_ALARM_INPUTS.map(input => (
                    <FormHelperText key={input}>{getText(`knob_alarmInput_${input}Help`)}</FormHelperText>
                ))}
                {missing ? <FormHelperText>{getText('knob_accelerationMissing')}</FormHelperText> : null}
            </Box>
        );
    }
}
