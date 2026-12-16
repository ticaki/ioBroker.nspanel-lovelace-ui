import React from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    InputLabel,
    MenuItem,
    Select,
    Switch,
    TextField,
    Typography,
    type SelectChangeEvent,
} from '@mui/material';
import { I18n, type ThemeType } from '@iobroker/gui-components';
import {
    ADMIN_BUTTON_DEFAULT_DELAY,
    ADMIN_BUTTON_MAX_DELAY,
    ADMIN_BUTTON_MIN_DELAY,
    ADMIN_BUTTON_MODES,
    ADMIN_BUTTON_STATE_MODES,
    BUTTON_NAVIGATION_TARGETS,
    isButtonNavigationTarget,
    type AdminButtonDoubleFunction,
    type AdminButtonFunction,
    type ButtonNavigationTarget,
} from '../../../src/lib/types/adminShareConfig';
import {
    buildPanelButtonAction,
    buildPanelButtonDoubleAction,
    isDelayMode,
    isPanelButtonDialogMode,
    isPanelButtonDoubleDialogMode,
    panelButtonFieldsOf,
    type PanelButtonActionResult,
    type PanelButtonDialogMode,
    type PanelButtonDoubleActionResult,
    type PanelButtonDoubleFields,
    type PanelButtonFields,
} from '../panelButtonAction';
import { EntitySelector } from './EntitySelector';
import { DocHelp } from './DocHelp';

/** The two hardware buttons below the display. */
export type PanelButtonSide = 'left' | 'right';

/** What the dialog needs to know about the panel it configures. */
export interface PanelButtonDialogPanel {
    id?: string;
    name?: string;
    kind?: 'tasmota' | 'web';
    buttonLeft?: AdminButtonFunction;
    buttonRight?: AdminButtonFunction;
    buttonLeftDouble?: AdminButtonDoubleFunction | null;
    buttonRightDouble?: AdminButtonDoubleFunction | null;
    /** "panel uses no script": without an admin action the button has no function */
    noScript?: boolean;
}

export interface PanelButtonDialogProps {
    socket: any;
    theme?: any;
    themeType?: ThemeType;
    adapterName: string;
    instance: string | number;
    /** true while the instance is running - only then the decoupling and the page list can be read */
    alive: boolean;
    /**
     * Hands the finished actions back; `action` undefined = not configured in the admin (the script decides),
     * `double` undefined = no double press
     */
    onSave: (
        panelId: string,
        side: PanelButtonSide,
        action: AdminButtonFunction | undefined,
        double: AdminButtonDoubleFunction | undefined,
    ) => void;
}

/** Which press of the button a field belongs to. */
type PressSide = 'single' | 'double';

/** The fields both presses share - everything but the mode. */
type CommonFields = Omit<PanelButtonFields, 'mode'>;

interface PanelButtonDialogState {
    open: boolean;
    side: PanelButtonSide;
    panelId: string;
    panelName: string;
    /** a web panel has no relays, its buttons always report to the adapter */
    isWebPanel: boolean;
    /** "panel uses no script" - there is no script that could decide for the button */
    noScript: boolean;
    /** fields of the single press */
    single: PanelButtonFields;
    /** fields of the double press, mode `none` = no double press */
    double: PanelButtonDoubleFields;
    /** navigation points of this panel, empty = unknown (instance not running) */
    pages: string[];
    /** `cmd.detachLeft`/`cmd.detachRight` of the panel; null = could not be read */
    detached: boolean | null;
    /** a write to the decoupling state is on its way */
    detachBusy: boolean;
}

const closedState: Omit<PanelButtonDialogState, 'side' | 'panelId' | 'panelName' | 'isWebPanel'> = {
    open: false,
    noScript: false,
    single: { mode: 'none', page: '', target: 'next', stateId: '', delay: '' },
    double: { mode: 'none', page: '', target: 'next', stateId: '', delay: '' },
    pages: [],
    detached: null,
    detachBusy: false,
};

/**
 * Configures what one hardware button of a panel does: `native.panels[].buttonLeft` and
 * `.buttonRight` (the admin counterpart of `buttonLeft`/`buttonRight` of the configuration script).
 *
 * A hardware button of an NSPanel switches its relay as long as it is coupled to it - only a
 * decoupled button reports to the adapter (`cmd.detachLeft`/`cmd.detachRight`, the adapter then
 * sends the matching Tasmota rule). The dialog therefore offers the decoupling first and the
 * action afterwards. A web panel has no relay, there the action is always offered.
 */
class PanelButtonDialog extends React.Component<PanelButtonDialogProps, PanelButtonDialogState> {
    /** Guards against results of a load that belongs to a panel the dialog has left already */
    private loadSequence = 0;
    /** The decoupling state the dialog is subscribed to, '' = none */
    private subscribedDetachId = '';

    constructor(props: PanelButtonDialogProps) {
        super(props);
        this.state = {
            ...closedState,
            side: 'left',
            panelId: '',
            panelName: '',
            isWebPanel: false,
        };
    }

    componentWillUnmount(): void {
        void this.unsubscribeDetach();
    }

    /**
     * Opens the dialog for one button of one panel and fills the fields from the stored action.
     *
     * @param panel Panel entry of the admin table.
     * @param side Which of the two hardware buttons.
     */
    public openWith(panel: PanelButtonDialogPanel, side: PanelButtonSide): void {
        const single = panelButtonFieldsOf(side === 'left' ? panel.buttonLeft : panel.buttonRight);
        const double = panelButtonFieldsOf(side === 'left' ? panel.buttonLeftDouble : panel.buttonRightDouble);
        const panelId = panel.id ?? '';
        this.loadSequence++;
        this.setState(
            {
                ...closedState,
                open: true,
                side,
                panelId,
                panelName: panel.name ?? '',
                isWebPanel: panel.kind === 'web',
                noScript: panel.noScript === true,
                single: { ...single, mode: isPanelButtonDialogMode(single.mode) ? single.mode : 'none' },
                double,
            },
            () => {
                void this.loadPages();
                void this.subscribeDetach();
            },
        );
    }

    /** Id of the state that decouples this button from its relay. */
    private detachStateId(): string {
        const { adapterName, instance } = this.props;
        const { panelId, side } = this.state;
        if (!panelId) {
            return '';
        }
        return `${adapterName}.${instance}.panels.${panelId}.cmd.detach${side === 'left' ? 'Left' : 'Right'}`;
    }

    /**
     * Loads the navigation points of the panel for mode 'page'. They are the `common.states` of
     * `cmd.goToNavigationPoint` - the very names the adapter resolves a target against. Without a
     * running instance the list stays empty and the dialog offers a text field instead.
     */
    private async loadPages(): Promise<void> {
        const { socket, adapterName, instance } = this.props;
        const { panelId } = this.state;
        const seq = this.loadSequence;
        if (!socket || !panelId) {
            return;
        }
        let pages: string[] = [];
        try {
            const obj: ioBroker.Object | null | undefined = await (socket.getObject(
                `${adapterName}.${instance}.panels.${panelId}.cmd.goToNavigationPoint`,
            ) as Promise<ioBroker.Object | null | undefined>);
            const states = obj?.type === 'state' ? obj.common.states : undefined;
            if (states && typeof states === 'object' && !Array.isArray(states)) {
                pages = Object.keys(states);
            } else if (Array.isArray(states)) {
                pages = states.map(entry => String(entry));
            }
        } catch {
            pages = [];
        }
        if (seq !== this.loadSequence) {
            return;
        }
        this.setState({ pages });
    }

    /** Subscribes to the decoupling state of this button, so the dialog always shows its real value. */
    private async subscribeDetach(): Promise<void> {
        const { socket } = this.props;
        const id = this.detachStateId();
        await this.unsubscribeDetach();
        if (!socket || !id) {
            return;
        }
        try {
            const state: ioBroker.State | null | undefined = await (socket.getState(id) as Promise<
                ioBroker.State | null | undefined
            >);
            this.setState({ detached: state && state.val != null ? !!state.val : null });
            await socket.subscribeState(id, this.onDetachChanged);
            this.subscribedDetachId = id;
        } catch {
            this.setState({ detached: null });
        }
    }

    private async unsubscribeDetach(): Promise<void> {
        const { socket } = this.props;
        const id = this.subscribedDetachId;
        this.subscribedDetachId = '';
        if (!socket || !id) {
            return;
        }
        try {
            await socket.unsubscribeState(id, this.onDetachChanged);
        } catch {
            // the subscription dies with the dialog anyway
        }
    }

    private onDetachChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        if (state && state.val != null) {
            this.setState({ detached: !!state.val, detachBusy: false });
        }
    };

    /**
     * Writes the decoupling state of this button.
     *
     * @param event Change event of the switch.
     */
    private handleDetachChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const { socket } = this.props;
        const id = this.detachStateId();
        const value = event.target.checked;
        if (!socket || !id) {
            return;
        }
        this.setState({ detached: value, detachBusy: true });
        void Promise.resolve(socket.setState(id, value, false))
            .then(() => this.setState({ detachBusy: false }))
            .catch(() => this.setState({ detached: null, detachBusy: false }));
    };

    /**
     * Changes fields both presses share.
     *
     * @param press which press
     * @param patch the changed fields
     */
    private setFields(press: PressSide, patch: Partial<CommonFields>): void {
        if (press === 'single') {
            this.setState(prev => ({ single: { ...prev.single, ...patch } }));
        } else {
            this.setState(prev => ({ double: { ...prev.double, ...patch } }));
        }
    }

    private handleModeChange = (event: SelectChangeEvent<PanelButtonDialogMode>): void => {
        const mode = event.target.value;
        if (isPanelButtonDialogMode(mode)) {
            this.setState(prev => ({ single: { ...prev.single, mode } }));
        }
    };

    private handleDoubleModeChange = (event: SelectChangeEvent<PanelButtonDoubleFields['mode']>): void => {
        const mode = event.target.value;
        if (isPanelButtonDoubleDialogMode(mode)) {
            this.setState(prev => ({ double: { ...prev.double, mode } }));
        }
    };

    /** Everything the dialog needs for a save of the single press, or `ok: false` while something is missing. */
    private buildAction(): PanelButtonActionResult {
        return buildPanelButtonAction(this.state.single);
    }

    /** The double press to save, or `ok: false` while something is missing. */
    private buildDoubleAction(): PanelButtonDoubleActionResult {
        return buildPanelButtonDoubleAction(this.state.double);
    }

    /**
     * @param press which press
     * @returns the fields of that press
     */
    private fieldsOf(press: PressSide): CommonFields & { mode: PanelButtonDoubleFields['mode'] } {
        return press === 'single' ? this.state.single : this.state.double;
    }

    /**
     * Whether the action is up for editing: a coupled hardware button switches its relay and never
     * reaches the adapter, so its action is hidden. Without a readable decoupling state (instance
     * stopped) it is offered anyway - it is stored in the configuration, not in the panel.
     */
    private showAction(): boolean {
        return this.state.isWebPanel || this.state.detached !== false;
    }

    /** Lets the subscription and any running load go, then closes. */
    private closeDialog(): void {
        void this.unsubscribeDetach();
        this.loadSequence++;
        this.setState({ open: false });
    }

    private handleSave = (): void => {
        // the decoupling is written the moment the switch is used - with a coupled button there is
        // nothing left to store, and the action kept for it stays untouched
        if (!this.showAction()) {
            this.closeDialog();
            return;
        }
        const result = this.buildAction();
        const double = this.buildDoubleAction();
        if (!result.ok || !double.ok) {
            return;
        }
        this.props.onSave(this.state.panelId, this.state.side, result.action, double.action);
        this.closeDialog();
    };

    private handleCancel = (): void => {
        this.closeDialog();
    };

    /** Label of the button the dialog configures. */
    private sideLabel(): string {
        return I18n.t(this.state.side === 'left' ? 'panelButtonDialog_sideLeft' : 'panelButtonDialog_sideRight');
    }

    /**
     * The target of mode 'page': a list of the navigation points, a text field without them.
     *
     * @param press which press
     */
    private renderPageField(press: PressSide): React.JSX.Element {
        const { pages } = this.state;
        const { page } = this.fieldsOf(press);
        const labelId = `panelButtonDialogPageLabel-${press}`;
        // a stored target the panel does not report (any more) stays visible instead of looking unset
        const options = !page || pages.includes(page) ? pages : [page, ...pages];
        if (pages.length === 0) {
            return (
                <TextField
                    variant="outlined"
                    label={I18n.t('panelButtonDialog_page')}
                    value={page}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                        this.setFields(press, { page: event.target.value })
                    }
                    helperText={I18n.t('panelButtonDialog_pageUnknown')}
                    fullWidth
                />
            );
        }
        return (
            <FormControl fullWidth>
                <InputLabel id={labelId}>{I18n.t('panelButtonDialog_page')}</InputLabel>
                <Select
                    labelId={labelId}
                    label={I18n.t('panelButtonDialog_page')}
                    value={options.includes(page) ? page : ''}
                    onChange={(event: SelectChangeEvent<string>): void =>
                        this.setFields(press, { page: event.target.value })
                    }
                >
                    {options.map(entry => (
                        <MenuItem
                            key={entry}
                            value={entry}
                        >
                            {entry}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        );
    }

    /**
     * The target of mode 'navigation': which navigation arrow of the page shown the button presses.
     *
     * @param press which press
     */
    private renderNavigationField(press: PressSide): React.JSX.Element {
        const { target } = this.fieldsOf(press);
        const labelId = `panelButtonDialogTargetLabel-${press}`;
        return (
            <Box>
                <FormControl fullWidth>
                    <InputLabel id={labelId}>{I18n.t('panelButtonDialog_target')}</InputLabel>
                    <Select<ButtonNavigationTarget>
                        labelId={labelId}
                        label={I18n.t('panelButtonDialog_target')}
                        value={target}
                        onChange={(event: SelectChangeEvent<ButtonNavigationTarget>): void => {
                            const value = event.target.value;
                            if (isButtonNavigationTarget(value)) {
                                this.setFields(press, { target: value });
                            }
                        }}
                    >
                        {BUTTON_NAVIGATION_TARGETS.map(entry => (
                            <MenuItem
                                key={entry}
                                value={entry}
                            >
                                {I18n.t(`panelButtonDialog_target_${entry}`)}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary' }}
                >
                    {I18n.t('panelButtonDialog_targetHint')}
                </Typography>
            </Box>
        );
    }

    /**
     * Datapoint and, for the delay modes, the delay.
     *
     * @param press which press
     */
    private renderStateFields(press: PressSide): React.JSX.Element {
        const { socket, theme, themeType } = this.props;
        const { mode, stateId, delay } = this.fieldsOf(press);
        const showDelay = mode !== 'stateOnly' && isDelayMode(mode);
        return (
            <>
                <Box>
                    <EntitySelector
                        label={I18n.t('panelButtonDialog_state')}
                        value={stateId}
                        onChange={(value: string): void => this.setFields(press, { stateId: value })}
                        socket={socket}
                        theme={theme}
                        themeType={themeType ?? 'light'}
                        dialogName={press === 'single' ? 'panelButtonDialogState' : 'panelButtonDialogStateDouble'}
                        filterFunc={(obj: ioBroker.Object): boolean =>
                            obj?.type === 'state' && obj.common?.write !== false
                        }
                    />
                    <Typography
                        variant="caption"
                        sx={{ color: 'text.secondary' }}
                    >
                        {I18n.t('panelButtonDialog_stateHint')}
                    </Typography>
                </Box>
                {showDelay && (
                    <TextField
                        variant="outlined"
                        type="number"
                        label={I18n.t('panelButtonDialog_delay')}
                        value={delay}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                            this.setFields(press, { delay: event.target.value })
                        }
                        helperText={I18n.t(
                            'panelButtonDialog_delayHint',
                            String(ADMIN_BUTTON_DEFAULT_DELAY),
                            String(ADMIN_BUTTON_MIN_DELAY),
                            String(ADMIN_BUTTON_MAX_DELAY),
                        )}
                        slotProps={{
                            htmlInput: { min: ADMIN_BUTTON_MIN_DELAY, max: ADMIN_BUTTON_MAX_DELAY, step: 0.05 },
                        }}
                        sx={{ maxWidth: 260 }}
                    />
                )}
            </>
        );
    }

    /**
     * The fields a mode needs: page, navigation target, the screensaver hint or datapoint and delay.
     *
     * @param press which press
     */
    private renderTargetFields(press: PressSide): React.JSX.Element {
        const { mode } = this.fieldsOf(press);
        return (
            <>
                {mode === 'page' && this.renderPageField(press)}
                {mode === 'navigation' && this.renderNavigationField(press)}
                {mode === 'screensaver' && (
                    <Typography
                        variant="caption"
                        sx={{ color: 'text.secondary' }}
                    >
                        {I18n.t('panelButtonDialog_screensaverHint')}
                    </Typography>
                )}
                {ADMIN_BUTTON_STATE_MODES.some(m => m === mode) && this.renderStateFields(press)}
            </>
        );
    }

    /** The double press: none (a press acts at once), only the state `buttons.<side>Double` or an action. */
    private renderDoublePress(): React.JSX.Element {
        const { double, isWebPanel, side } = this.state;
        const stateName = side === 'left' ? 'buttons.leftDouble' : 'buttons.rightDouble';
        return (
            <>
                <Typography
                    variant="subtitle1"
                    sx={{ mt: 1 }}
                >
                    {I18n.t('panelButtonDialog_doubleTitle')}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <FormControl fullWidth>
                        <InputLabel id="panelButtonDialogDoubleModeLabel">
                            {I18n.t('panelButtonDialog_doubleMode')}
                        </InputLabel>
                        <Select<PanelButtonDoubleFields['mode']>
                            labelId="panelButtonDialogDoubleModeLabel"
                            label={I18n.t('panelButtonDialog_doubleMode')}
                            value={double.mode}
                            onChange={this.handleDoubleModeChange}
                        >
                            <MenuItem value="none">{I18n.t('panelButtonDialog_doubleNone')}</MenuItem>
                            <MenuItem value="stateOnly">{I18n.t('panelButtonDialog_doubleStateOnly')}</MenuItem>
                            {ADMIN_BUTTON_MODES.map(entry => (
                                <MenuItem
                                    key={entry}
                                    value={entry}
                                >
                                    {I18n.t(`panelButtonDialog_mode_${entry}`)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <DocHelp topic="dialogs.hwButtonDouble" />
                </Box>
                <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary' }}
                >
                    {double.mode === 'none'
                        ? I18n.t('panelButtonDialog_doubleNoneHint')
                        : I18n.t('panelButtonDialog_doubleHint', stateName)}
                </Typography>
                {double.mode !== 'none' && !isWebPanel && (
                    <Alert severity="info">{I18n.t('panelButtonDialog_doubleSetOption13')}</Alert>
                )}
                {this.renderTargetFields('double')}
            </>
        );
    }

    render(): React.JSX.Element {
        const { alive } = this.props;
        const { open, panelName, isWebPanel, single, double, detached, detachBusy } = this.state;
        const mode = single.mode;
        const showAction = this.showAction();
        // an action stored for this button is kept while it is coupled - it works again after decoupling
        const keptAction = !showAction && (mode !== 'none' || double.mode !== 'none');

        return (
            <Dialog
                open={open}
                onClose={(_event, reason) => {
                    // the dialog closes by button only
                    if (reason === 'backdropClick') {
                        return;
                    }
                }}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {I18n.t('panelButtonDialog_title', this.sideLabel(), panelName)}
                    <DocHelp topic="dialogs.hwButton" />
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {isWebPanel ? (
                            <Alert severity="info">{I18n.t('panelButtonDialog_webInfo')}</Alert>
                        ) : (
                            <>
                                {!alive && <Alert severity="warning">{I18n.t('panelButtonDialog_notAlive')}</Alert>}
                                <Box>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={detached === true}
                                                onChange={this.handleDetachChange}
                                                disabled={!alive || detachBusy}
                                            />
                                        }
                                        label={
                                            <span>
                                                {I18n.t('panelButtonDialog_detach')}
                                                <DocHelp topic="dialogs.hwButtonDetach" />
                                            </span>
                                        }
                                    />
                                    <Typography
                                        variant="caption"
                                        sx={{ display: 'block', color: 'text.secondary' }}
                                    >
                                        {I18n.t('panelButtonDialog_detachHint')}
                                    </Typography>
                                </Box>
                                {detached === false && (
                                    <Alert severity="info">
                                        {I18n.t(
                                            keptAction
                                                ? 'panelButtonDialog_detachKeeps'
                                                : 'panelButtonDialog_detachRequired',
                                        )}
                                    </Alert>
                                )}
                            </>
                        )}

                        {showAction && (
                            <>
                                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                    <FormControl fullWidth>
                                        <InputLabel id="panelButtonDialogModeLabel">
                                            {I18n.t('panelButtonDialog_mode')}
                                        </InputLabel>
                                        <Select
                                            labelId="panelButtonDialogModeLabel"
                                            label={I18n.t('panelButtonDialog_mode')}
                                            value={mode}
                                            onChange={this.handleModeChange}
                                        >
                                            <MenuItem value="none">{I18n.t('panelButtonDialog_modeNone')}</MenuItem>
                                            {ADMIN_BUTTON_MODES.map(entry => (
                                                <MenuItem
                                                    key={entry}
                                                    value={entry}
                                                >
                                                    {I18n.t(`panelButtonDialog_mode_${entry}`)}
                                                </MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                    <DocHelp topic="dialogs.hwButtonAction" />
                                </Box>
                                {mode === 'none' && (
                                    <Typography
                                        variant="caption"
                                        sx={{ color: 'text.secondary' }}
                                    >
                                        {I18n.t(
                                            this.state.noScript
                                                ? 'panelButtonDialog_modeNoneHintNoScript'
                                                : 'panelButtonDialog_modeNoneHint',
                                        )}
                                    </Typography>
                                )}
                                {this.renderTargetFields('single')}
                                {this.renderDoublePress()}
                            </>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={this.handleCancel}>{I18n.t('Cancel')}</Button>
                    <Button
                        variant="contained"
                        color="primary"
                        onClick={this.handleSave}
                        disabled={showAction && (!this.buildAction().ok || !this.buildDoubleAction().ok)}
                    >
                        {I18n.t('Save')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }
}

export default PanelButtonDialog;
