/**
 * The acceleration of turning a value of one knob, 0 to 100. It is no part of the instance configuration: the slider
 * reads the state `panels.<id>.cmd.knobAcceleration` and writes every move into it, the adapter sends it to the knob
 * at once - no saving, no restart. The slider follows the state, also when something else changes it.
 */
import React from 'react';
import { Box, FormHelperText, Slider, Typography } from '@mui/material';
import { KNOB_ACCELERATION_DEFAULT, KNOB_ACCELERATION_MAX, clampKnobAcceleration } from '../../../src/lib/types/knob';

/** what the slider needs of the socket; `AdminConnection` of the admin provides it */
export interface KnobAccelerationSocket {
    getState(id: string): Promise<ioBroker.State | null | undefined>;
    setState(id: string, val: ioBroker.StateValue, ack?: boolean): Promise<unknown>;
    subscribeState(id: string, cb: ioBroker.StateChangeHandler): Promise<unknown>;
    unsubscribeState(id: string, cb?: ioBroker.StateChangeHandler): void;
}

export interface KnobAccelerationSliderProps {
    socket: KnobAccelerationSocket;
    /** full id of the state */
    stateId: string;
    getText: (key: string) => string;
    disabled?: boolean;
}

interface KnobAccelerationSliderState {
    /** value of the state, null = the state does not exist (yet) */
    value: number | null;
    /** value under the thumb while it is dragged - the answers of the adapter must not pull it back */
    dragged: number | null;
}

const MARKS = [0, 25, 50, 75, KNOB_ACCELERATION_MAX].map(value => ({ value, label: String(value) }));

export class KnobAccelerationSlider extends React.Component<KnobAccelerationSliderProps, KnobAccelerationSliderState> {
    /** the id the component is subscribed to */
    private subscribed: string | null = null;

    constructor(props: KnobAccelerationSliderProps) {
        super(props);
        this.state = { value: null, dragged: null };
    }

    componentDidMount(): void {
        this.subscribe();
    }

    componentDidUpdate(prev: KnobAccelerationSliderProps): void {
        if (prev.stateId !== this.props.stateId || prev.socket !== this.props.socket) {
            this.unsubscribe(prev.socket);
            this.setState({ value: null, dragged: null });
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
        this.setState({ value: state ? clampKnobAcceleration(state.val) : null });
    };

    private write(value: number): void {
        void this.props.socket.setState(this.props.stateId, value, false).catch((): void => undefined);
    }

    private handleChange = (_event: Event, value: number | number[]): void => {
        const dragged = clampKnobAcceleration(Array.isArray(value) ? value[0] : value);
        if (dragged !== this.state.dragged) {
            this.setState({ dragged });
            this.write(dragged);
        }
    };

    private handleCommitted = (_event: Event | React.SyntheticEvent, value: number | number[]): void => {
        const committed = clampKnobAcceleration(Array.isArray(value) ? value[0] : value);
        this.setState({ value: committed, dragged: null });
        this.write(committed);
    };

    render(): React.JSX.Element {
        const { getText, disabled } = this.props;
        const { value, dragged } = this.state;
        const missing = value === null;
        const shown = dragged ?? value ?? KNOB_ACCELERATION_DEFAULT;
        return (
            <Box data-knob="acceleration">
                <Typography
                    variant="body2"
                    color={missing || disabled ? 'text.disabled' : 'text.primary'}
                >
                    {`${getText('knob_acceleration')}: ${shown}`}
                </Typography>
                <Box sx={{ px: 1 }}>
                    <Slider
                        size="small"
                        min={0}
                        max={KNOB_ACCELERATION_MAX}
                        step={1}
                        marks={MARKS}
                        value={shown}
                        onChange={this.handleChange}
                        onChangeCommitted={this.handleCommitted}
                        disabled={disabled || missing}
                        valueLabelDisplay="auto"
                        aria-label={getText('knob_acceleration')}
                    />
                </Box>
                <FormHelperText>{getText('knob_accelerationHelp')}</FormHelperText>
                {missing ? <FormHelperText>{getText('knob_accelerationMissing')}</FormHelperText> : null}
            </Box>
        );
    }
}
