import React from 'react';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import {
    Alert,
    Box,
    Button,
    IconButton,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import { Delete as DeleteIcon, LockOpen as LockOpenIcon } from '@mui/icons-material';

/** While a request is allowed the list is read again every n seconds */
const RELOAD_SECONDS = 3;
/** Otherwise the list is read again after this time, someone else may have changed it */
const REFRESH_MS = 15_000;
/** Longest wait for an answer; `sendTo` itself waits forever if the instance is stopped */
const REQUEST_TIMEOUT_MS = 8_000;

/** One guest as the adapter reports it (`mqttAccessList`) */
interface MqttGuest {
    name: string;
    createdAt: number;
}

interface MqttAccessListResult {
    guests: MqttGuest[];
    /** the internal MQTT server is running */
    active: boolean;
    /** time left for a request, 0 = locked */
    remainingMs: number;
    /** someone needs this access, otherwise nothing is shown */
    relevant: boolean;
}

interface MqttAccessState extends ConfigGenericState {
    guests: MqttGuest[];
    /** an action of the user is running */
    busy: boolean;
    error: string;
    /** undefined as long as the instance has not answered */
    active: boolean | undefined;
    /** seconds left for a request, 0 = locked */
    secondsLeft: number;
    /** last known answer of the instance, false as long as there is none */
    relevant: boolean;
}

function isGuest(value: unknown): value is MqttGuest {
    return (
        typeof value === 'object' &&
        value !== null &&
        'name' in value &&
        typeof value.name === 'string' &&
        'createdAt' in value &&
        typeof value.createdAt === 'number'
    );
}

function parseListResult(value: unknown): MqttAccessListResult | undefined {
    if (typeof value !== 'object' || value === null || !('guests' in value) || !Array.isArray(value.guests)) {
        return undefined;
    }
    return {
        guests: value.guests.filter(isGuest),
        active: 'active' in value && value.active === true,
        remainingMs: 'remainingMs' in value && typeof value.remainingMs === 'number' ? value.remainingMs : 0,
        relevant: 'relevant' in value && value.relevant === true,
    };
}

/**
 * Access of other adapters to the internal MQTT server: button that allows one request
 * (`getMqttAccess`) for 3 minutes, and the list of the created logins with delete buttons.
 * Renders nothing until the instance reports that the access is relevant.
 */
class MqttAccess extends ConfigGeneric<ConfigGenericProps, MqttAccessState> {
    private readonly instance = this.props.oContext.instance ?? '0';
    private readonly adapterName = this.props.oContext.adapterName;
    private mounted = false;
    /** countdown, only while a request is allowed */
    private timer: ReturnType<typeof setInterval> | undefined;
    private refreshTimer: ReturnType<typeof setInterval> | undefined;
    /** end of the permission in the clock of the browser */
    private endsAt = 0;
    private ticks = 0;
    /** number of the last request; answers of older ones are ignored */
    private requestNo = 0;
    /** the last request has neither an answer nor timed out */
    private pending = false;

    constructor(props: ConfigGenericProps) {
        super(props);
        this.state = {
            ...this.state,
            guests: [],
            busy: false,
            error: '',
            active: undefined,
            secondsLeft: 0,
            relevant: false,
        };
    }

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        this.mounted = true;
        this.refreshTimer = setInterval(this.onRefresh, REFRESH_MS);
        await this.reload();
    }

    componentDidUpdate(prevProps: ConfigGenericProps): void {
        if (this.props.alive && !prevProps.alive) {
            void this.reload();
        }
    }

    componentWillUnmount(): void {
        this.mounted = false;
        this.stopTimer();
        clearInterval(this.refreshTimer);
        this.refreshTimer = undefined;
        super.componentWillUnmount();
    }

    /** Reads the list, if the instance can answer */
    private async reload(): Promise<void> {
        if (this.props.alive) {
            await this.send('mqttAccessList');
        }
    }

    private readonly onRefresh = (): void => {
        if (!this.pending) {
            void this.reload();
        }
    };

    /**
     * Sends a command of the user, which locks the buttons until the answer.
     *
     * @param command sendTo command
     * @param message its message
     */
    private act(command: 'mqttAccessUnlock' | 'mqttAccessDelete', message?: Record<string, string>): void {
        if (!this.props.alive) {
            this.setState({ error: this.getText('mqttAccessLoadError') });
            return;
        }
        this.setState({ busy: true, error: '' });
        void this.send(command, message);
    }

    /**
     * `sendTo` with a time limit; an answer after that is ignored.
     *
     * @param command sendTo command
     * @param message its message
     * @returns the answer, rejects after the time limit
     */
    private request(command: string, message: Record<string, string>): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('timeout')), REQUEST_TIMEOUT_MS);
            this.props.oContext.socket
                .sendTo(`${this.adapterName}.${this.instance}`, command, message)
                .then(resolve, reject)
                .finally(() => clearTimeout(timeout));
        });
    }

    /**
     * Sends a command; all of them answer with the list.
     *
     * @param command sendTo command
     * @param message its message
     */
    private async send(
        command: 'mqttAccessList' | 'mqttAccessUnlock' | 'mqttAccessDelete',
        message: Record<string, string> = {},
    ): Promise<void> {
        const no = ++this.requestNo;
        this.pending = true;
        let parsed: MqttAccessListResult | undefined;
        try {
            parsed = parseListResult(await this.request(command, message));
        } catch {
            parsed = undefined;
        }
        if (!this.mounted || no !== this.requestNo) {
            return;
        }
        this.pending = false;
        if (!parsed) {
            this.setState({ busy: false, error: this.getText('mqttAccessLoadError') });
            return;
        }
        this.endsAt = Date.now() + parsed.remainingMs;
        this.setState({
            busy: false,
            error: '',
            guests: parsed.guests,
            active: parsed.active,
            relevant: parsed.relevant,
            secondsLeft: Math.ceil(parsed.remainingMs / 1000),
        });
        if (parsed.remainingMs > 0) {
            this.timer ??= setInterval(this.onTick, 1000);
        } else {
            this.stopTimer();
        }
    }

    private readonly onTick = (): void => {
        const secondsLeft = Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
        this.setState({ secondsLeft });
        if (secondsLeft === 0) {
            this.stopTimer();
        }
        if (!this.pending && (secondsLeft === 0 || ++this.ticks % RELOAD_SECONDS === 0)) {
            void this.reload();
        }
    };

    private stopTimer(): void {
        if (this.timer !== undefined) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }

    private readonly unlock = (): void => {
        this.act('mqttAccessUnlock');
    };

    private remove(guest: MqttGuest): void {
        if (!window.confirm(`${this.getText('mqttAccessDeleteConfirm')} "${guest.name}"`)) {
            return;
        }
        this.act('mqttAccessDelete', { name: guest.name });
    }

    private renderCountdown(): string {
        const { secondsLeft } = this.state;
        const seconds = String(secondsLeft % 60).padStart(2, '0');
        return `${this.getText('mqttAccessUnlocked')} ${Math.floor(secondsLeft / 60)}:${seconds}`;
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element | null {
        const { guests, busy, error, active, secondsLeft, relevant } = this.state;
        if (!relevant) {
            return null;
        }
        return (
            <Box sx={{ mt: 1, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                <Typography variant="subtitle1">{this.getText('mqttAccessTitle')}</Typography>
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 2 }}
                >
                    {this.getText('mqttAccessInfo')}
                </Typography>
                {error ? (
                    <Alert
                        severity="warning"
                        sx={{ mb: 1 }}
                    >
                        {error}
                    </Alert>
                ) : null}
                {active === false ? (
                    <Alert
                        severity="info"
                        sx={{ mb: 1 }}
                    >
                        {this.getText('mqttAccessInactive')}
                    </Alert>
                ) : null}
                <Button
                    variant="contained"
                    startIcon={<LockOpenIcon />}
                    disabled={busy || !active || secondsLeft > 0}
                    onClick={this.unlock}
                    sx={{ mb: 2 }}
                >
                    {secondsLeft > 0 ? this.renderCountdown() : this.getText('mqttAccessUnlock')}
                </Button>
                {guests.length === 0 ? (
                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        {this.getText('mqttAccessEmpty')}
                    </Typography>
                ) : (
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>{this.getText('mqttAccessName')}</TableCell>
                                <TableCell>{this.getText('mqttAccessCreated')}</TableCell>
                                <TableCell align="right" />
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {guests.map(guest => (
                                <TableRow key={guest.name}>
                                    <TableCell>{guest.name}</TableCell>
                                    <TableCell>{new Date(guest.createdAt).toLocaleString()}</TableCell>
                                    <TableCell align="right">
                                        <IconButton
                                            size="small"
                                            color="error"
                                            disabled={busy}
                                            title={this.getText('mqttAccessDelete')}
                                            onClick={(): void => this.remove(guest)}
                                        >
                                            <DeleteIcon fontSize="small" />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Box>
        );
    }
}

export default MqttAccess;
