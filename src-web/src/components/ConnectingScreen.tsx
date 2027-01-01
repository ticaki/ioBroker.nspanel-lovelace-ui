import React from 'react';
import type { ConnectionStatus } from '../protocol/types';
import { theme } from '../style/theme';
import { isFinalBye, language, offlineNotice, OVERLAY_DELAY_MS } from './DeviceFrame';
import { Icon } from './Icon';

export interface ConnectingScreenProps {
    status: ConnectionStatus;
    byeReason?: string | undefined;
}

interface ConnectingScreenState {
    /** the adapter did not answer at once, the notice is shown */
    late: boolean;
}

/**
 * What the page shows until the adapter has told the model of the panel: nothing, and after a moment the state of the
 * connection. A display drawn before could only be the wrong one.
 */
export class ConnectingScreen extends React.Component<ConnectingScreenProps, ConnectingScreenState> {
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(props: ConnectingScreenProps) {
        super(props);
        this.state = { late: false };
    }

    componentDidMount(): void {
        this.timer = setTimeout(() => this.setState({ late: true }), OVERLAY_DELAY_MS);
    }

    componentWillUnmount(): void {
        clearTimeout(this.timer);
    }

    render(): React.JSX.Element {
        const { status, byeReason } = this.props;
        const notice = offlineNotice(status, byeReason, language());
        const final = isFinalBye(byeReason);
        const color = final ? '#ff8a65' : '#ffb300';
        return (
            <div
                data-connecting=""
                data-bye={byeReason}
                style={{
                    width: '100vw',
                    height: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    padding: 24,
                    boxSizing: 'border-box',
                    background: '#000',
                    color,
                    fontFamily: theme.fontFamily,
                    fontSize: 16,
                    lineHeight: 1.3,
                    textAlign: 'center',
                }}
            >
                {this.state.late && notice ? (
                    <>
                        <Icon
                            name={final ? 'lan-disconnect' : 'wifi-off'}
                            size={56}
                            color={color}
                        />
                        <span style={{ maxWidth: 420 }}>{notice}</span>
                    </>
                ) : null}
            </div>
        );
    }
}
