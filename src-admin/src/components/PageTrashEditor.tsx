import React from 'react';
import {
    Alert,
    type AlertColor,
    Box,
    TextField,
    FormControl,
    FormLabel,
    FormControlLabel,
    RadioGroup,
    Radio,
    Button,
    Select,
    MenuItem,
    Typography,
    Checkbox,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    IconButton,
    InputAdornment,
    Tooltip,
} from '@mui/material';
import { Upload as UploadIcon, SearchOutlined as SearchIcon, Clear as ClearIcon } from '@mui/icons-material';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import type { IobTheme, ThemeType, ThemeName } from '@iobroker/gui-components';
import { EntitySelector } from './EntitySelector';
import IconSelect from '../IconSelect';
import { DocHelp } from './DocHelp';
import type { TrashEntry, TrashItem } from '../../../src/lib/types/adminShareConfig';
import { isMainPageEntry, normalizeTrashItems } from '../../../src/lib/types/adminShareConfig';
import { CardTypeBadge } from './CardTypeBadge';

/** choices of `stateCount`: 0 = off, up to 5 dates as states */
const TRASH_STATE_COUNTS = [0, 1, 2, 3, 4, 5] as const;

/** Datalist id and swatches offered by the browser's native color picker: yellow, brown, blue, dark gray, green. */
const TRASH_COLOR_PRESETS_ID = 'trash-color-presets';
const TRASH_COLOR_PRESETS: readonly string[] = ['#ffff00', '#8b4513', '#0050ff', '#404040', '#00a000'];

export interface PageTrashEditorProps {
    entry: TrashEntry;
    onEntryChange: (updated: TrashEntry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: IobTheme;
    themeType?: ThemeType;
    themeName?: ThemeName;
}

interface PageTrashEditorState extends ConfigGenericState {
    uploadedEvents: Array<{ summary: string }>;
    selectedEvents: string[];
    alive: boolean;
    uploadStatus: { severity: AlertColor; message: string } | null;
}

/** Icon a slot gets when "apply selection" fills it - the colour of the slot is not touched. */
const trashDefaultIcon = 'trash-can-outline';

export class PageTrashEditor extends ConfigGeneric<ConfigGenericProps & PageTrashEditorProps, PageTrashEditorState> {
    private fileInputRef = React.createRef<HTMLInputElement>();
    private readonly emptyCommon: Record<string, any> = {};

    constructor(props: ConfigGenericProps & PageTrashEditorProps) {
        super(props);
        this.state = {
            ...this.state,
            uploadedEvents: [],
            selectedEvents: [],
            alive: false,
            uploadStatus: null,
        };
    }

    async componentDidMount(): Promise<void> {
        const { oContext } = this.props;
        const instance = oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${oContext.adapterName}.${instance}.alive`;

        try {
            const state = await oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            this.setState({ alive: isAlive });

            await oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PageTrashEditor] Failed to get alive state:', error);
            this.setState({ alive: false });
        }
    }

    componentWillUnmount(): void {
        const { oContext } = this.props;
        const instance = oContext.instance ?? '0';
        oContext.socket.unsubscribeState(
            `system.adapter.${oContext.adapterName}.${instance}.alive`,
            this.onAliveChanged,
        );
    }

    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const isAlive = state ? !!state.val : false;
        this.setState({ alive: isAlive });
    };

    getText(key: string): string {
        return this.props.getText(key);
    }

    private renderPickupTime(): React.JSX.Element {
        const { entry } = this.props;
        const alive = this.state.alive;
        const value = entry.pickupTime ?? '';
        const clearLabel = this.getText('trash_pickup_time_clear');
        const stateCount = typeof entry.stateCount === 'number' ? entry.stateCount : 0;
        return (
            <Box sx={{ mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <TextField
                    variant="standard"
                    type="time"
                    autoComplete="off"
                    label={this.getText('trash_pickup_time')}
                    value={value}
                    disabled={!alive}
                    onChange={e => {
                        this.handleFieldChange('pickupTime', e.target.value);
                    }}
                    slotProps={{
                        input: {
                            // the clock symbol of the native time field follows the theme
                            sx: {
                                backgroundColor: 'transparent',
                                px: 1,
                                colorScheme: theme => theme.palette.mode,
                            },
                            endAdornment:
                                value !== '' && alive ? (
                                    <InputAdornment position="end">
                                        <Tooltip title={clearLabel}>
                                            <IconButton
                                                size="small"
                                                aria-label={clearLabel}
                                                onClick={() => {
                                                    this.handleFieldChange('pickupTime', '');
                                                }}
                                                sx={{
                                                    p: 0,
                                                    opacity: 0.4,
                                                    '&:hover': { opacity: 1, backgroundColor: 'transparent' },
                                                }}
                                            >
                                                <ClearIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    </InputAdornment>
                                ) : undefined,
                        },
                        inputLabel: { shrink: true },
                    }}
                    helperText={
                        <>
                            {this.getText('trash_pickup_time_help')}
                            <DocHelp topic="pages2.trashPickupTime" />
                        </>
                    }
                    sx={{ flex: 1, minWidth: 260 }}
                />
                <TextField
                    select
                    variant="standard"
                    label={this.getText('trash_state_count')}
                    value={stateCount}
                    disabled={!alive}
                    onChange={e => {
                        this.handleFieldChange('stateCount', Number(e.target.value));
                    }}
                    slotProps={{ inputLabel: { shrink: true } }}
                    helperText={
                        <>
                            {this.getText('trash_state_count_help')}
                            <DocHelp topic="pages2.trashStates" />
                        </>
                    }
                    sx={{ flex: 1, minWidth: 260 }}
                >
                    {TRASH_STATE_COUNTS.map(n => (
                        <MenuItem
                            key={n}
                            value={n}
                        >
                            {n === 0 ? this.getText('trash_state_count_off') : String(n)}
                        </MenuItem>
                    ))}
                </TextField>
            </Box>
        );
    }

    private handleFieldChange(field: keyof TrashEntry, value: any): void {
        const updated = { ...this.props.entry, [field]: value };
        this.props.onEntryChange(updated);
    }

    private handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }

        // Statuszeile des vorigen Uploads verwerfen
        this.setState({ uploadStatus: null });

        try {
            const { oContext } = this.props;
            const reader = new FileReader();

            reader.onload = async (e: ProgressEvent<FileReader>) => {
                const content = e.target?.result as string;
                if (!content) {
                    this.showStatus('error', 'trash_upload_no_content');
                    return;
                }

                try {
                    // Sende Datei an Adapter via sendTo
                    const result = await oContext.socket.sendTo(
                        `${oContext.adapterName}.${oContext.instance}`,
                        'uploadIcs',
                        {
                            filename: file.name,
                            content: content,
                        },
                    );

                    if (result?.success) {
                        // Speichere relativen Pfad im Entry
                        this.handleFieldChange('trashFile', result.path);
                        // Speichere Events im State und melde das Ergebnis im Formular
                        const events = Array.isArray(result.events) ? result.events : [];
                        this.setState({
                            uploadedEvents: events,
                            uploadStatus: this.buildUploadStatus(file.name, events.length),
                        });
                    } else {
                        throw new Error(result?.error);
                    }

                    // Reset file input
                    if (this.fileInputRef.current) {
                        this.fileInputRef.current.value = '';
                    }
                } catch (error: any) {
                    console.error('File upload failed:', error);
                    this.showStatus('error', 'trash_upload_failed', error.message);
                }
            };

            reader.onerror = () => {
                console.error('File reading failed');
                this.showStatus('error', 'trash_upload_read_failed');
            };

            // Lese Datei als Text
            reader.readAsText(file);
        } catch (error: any) {
            console.error('File upload failed:', error);
            this.showStatus('error', 'trash_upload_failed', error.message);
        }
    };

    /**
     * Meldung im Formular statt eines Browser-Dialogs (alert).
     *
     * @param severity Farbe des Alerts
     * @param key i18n-Schlüssel, `%s` wird durch detail ersetzt
     * @param detail Fehlertext o. ä.
     */
    private showStatus(severity: AlertColor, key: string, detail?: string): void {
        this.setState({ uploadStatus: { severity, message: this.getText(key).replace('%s', detail ?? '') } });
    }

    private renderStatusAlert(): React.JSX.Element | null {
        if (!this.state.uploadStatus) {
            return null;
        }
        return (
            <Alert
                severity={this.state.uploadStatus.severity}
                onClose={() => this.setState({ uploadStatus: null })}
                sx={{ mt: 2 }}
            >
                {this.state.uploadStatus.message}
            </Alert>
        );
    }

    private buildUploadStatus(fileName: string, count: number): { severity: AlertColor; message: string } {
        if (!count) {
            return {
                severity: 'warning',
                message: this.getText('trash_ics_upload_no_events').replace('%s', fileName),
            };
        }

        return {
            severity: 'success',
            message: this.getText('trash_ics_upload_success').replace('%s', fileName).replace('%d', String(count)),
        };
    }

    private handleUploadClick = (): void => {
        this.fileInputRef.current?.click();
    };

    private handleToggleEvent = (eventName: string): void => {
        const { selectedEvents } = this.state;
        const currentIndex = selectedEvents.indexOf(eventName);
        const newSelected = [...selectedEvents];

        if (currentIndex === -1) {
            if (newSelected.length < 6) {
                newSelected.push(eventName);
            }
        } else {
            newSelected.splice(currentIndex, 1);
        }

        this.setState({ selectedEvents: newSelected });
    };

    private handleApplySelection = (): void => {
        const { selectedEvents } = this.state;
        const { entry } = this.props;

        // Erstelle updated entry mit allen Änderungen
        const updated = { ...entry };

        // Verteile auf die items im Array - die Auswahl füllt die Seite komplett neu: nicht belegte Plätze
        // verlieren Abfallart, optionalen Namen und Icon, sonst bliebe das der vorigen Abfallart stehen.
        // Ein belegter Platz bekommt das Standardicon; die Farbe des Platzes bleibt, wie sie eingestellt ist.
        updated.items = normalizeTrashItems(entry.items).map((item, index) => {
            const textTrash = selectedEvents[index] || '';
            return {
                ...item,
                textTrash,
                customTrash: '',
                icon: textTrash ? trashDefaultIcon : '',
            };
        });

        // Sende einmal alle Änderungen
        this.props.onEntryChange(updated);

        // Auswahl zurücksetzen
        this.setState({ selectedEvents: [], uploadedEvents: [], uploadStatus: null });
    };

    private handleItemChange(index: number, field: keyof TrashItem, value: string): void {
        const updated = { ...this.props.entry };
        updated.items = normalizeTrashItems(updated.items);
        updated.items[index] = { ...updated.items[index], [field]: value };
        this.props.onEntryChange(updated);
    }

    private getIconValueFromChange(attrOrData: string | Record<string, any> | undefined, value?: unknown): string {
        if (typeof attrOrData !== 'object' || attrOrData === null) {
            return typeof value === 'string' ? value : '';
        }

        return typeof attrOrData.icon === 'string' ? attrOrData.icon : '';
    }

    private handleSearchClick = async (): Promise<void> => {
        const { entry, oContext } = this.props;

        if (!entry.trashState) {
            this.showStatus('warning', 'trash_state_missing');
            return;
        }

        try {
            // State aus ioBroker lesen
            const state = await oContext.socket.getState(entry.trashState);

            if (!state || !state.val) {
                this.showStatus('warning', 'trash_state_empty');
                return;
            }

            // Parse das Array
            const data = typeof state.val === 'string' ? JSON.parse(state.val) : state.val;

            if (!Array.isArray(data)) {
                this.showStatus('error', 'trash_state_no_array');
                return;
            }

            // Extrahiere die Events (nur unique event-Namen)
            const uniqueEvents = new Set<string>();
            data.forEach(item => {
                if (item.event && typeof item.event === 'string') {
                    uniqueEvents.add(item.event);
                }
            });

            const events = Array.from(uniqueEvents).map(name => ({ summary: name }));

            // Speichere Events im State
            this.setState({ uploadedEvents: events, uploadStatus: null });
        } catch (error: any) {
            console.error('Fehler beim Lesen des States:', error);
            this.showStatus('error', 'trash_state_read_failed', error.message);
        }
    };

    render(): React.JSX.Element {
        const { entry, oContext, theme, themeName } = this.props;
        const { alive } = this.state;

        return (
            <Box>
                {/* UniqueName display */}
                <Box
                    sx={{
                        mb: 1,
                        p: 1,
                        borderRadius: 1,
                        backgroundColor: 'action.hover',
                        position: 'relative',
                    }}
                >
                    <CardTypeBadge
                        card={entry.card}
                        getText={key => this.getText(key)}
                    />
                    <TextField
                        fullWidth
                        variant="standard"
                        type="text"
                        label={this.getText('unique_label')}
                        value={entry.uniqueName}
                        slotProps={{
                            input: {
                                readOnly: true,
                                sx: {
                                    backgroundColor: 'transparent',
                                    px: 1,
                                    fontWeight: 600,
                                    width: '50%',
                                },
                            },
                        }}
                        helperText={
                            <>
                                {isMainPageEntry(entry)
                                    ? this.getText('page_name_main_locked')
                                    : this.getText('page_name_locked')}
                                <DocHelp topic="pages1.nameFixed" />
                            </>
                        }
                    />
                </Box>

                {/* Headline */}
                <TextField
                    fullWidth
                    variant="standard"
                    type="text"
                    autoComplete="off"
                    label={this.getText('headline')}
                    value={entry.headline ?? ''}
                    disabled={!alive}
                    onChange={e => {
                        this.handleFieldChange('headline', e.target.value);
                    }}
                    slotProps={{
                        input: {
                            sx: { backgroundColor: 'transparent', px: 1, width: '50%' },
                        },
                    }}
                    sx={{ mb: 2 }}
                />
                <Box sx={{ mb: 2 }}>
                    {/* Select number of entities (4 or 6) */}
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ mr: 0.5 }}
                        >
                            {this.getText('trash_number_of_entities')}
                        </Typography>
                        <DocHelp
                            topic="pages2.trashPanel"
                            sx={{ ml: 0 }}
                        />
                    </Box>
                    <Select
                        size="small"
                        value={entry.countItems || 4}
                        disabled={!alive}
                        onChange={e => {
                            this.handleFieldChange('countItems', e.target.value);
                        }}
                        sx={{
                            backgroundColor: 'transparent',
                            px: 1,
                        }}
                    >
                        <MenuItem value={4}>{this.getText('trash_4_entities')}</MenuItem>
                        <MenuItem value={6}>{this.getText('trash_6_entities')}</MenuItem>
                    </Select>
                </Box>

                {/* Option to choose between import via .ics file or ioBroker state */}
                <Box sx={{ mb: 2 }}>
                    <FormControl component="fieldset">
                        <FormLabel component="legend">
                            {this.getText('trash_import_type')}
                            <DocHelp topic="pages2.trashSource" />
                        </FormLabel>
                        <RadioGroup
                            row
                            value={entry.trashImport}
                            onChange={e => {
                                const value = e.target.value === 'true';
                                this.handleFieldChange('trashImport', value);
                                // Lösche die Events beim Wechsel der Import-Option
                                this.setState({ uploadedEvents: [], uploadStatus: null });
                            }}
                        >
                            <FormControlLabel
                                value={true}
                                control={<Radio />}
                                label={this.getText('trash_import_state')}
                                disabled={!alive}
                            />
                            <FormControlLabel
                                value={false}
                                control={<Radio />}
                                label={this.getText('trash_import_ics_file')}
                                disabled={!alive}
                            />
                        </RadioGroup>
                    </FormControl>
                </Box>

                {/* Object ID Selector */}
                {entry.trashImport && (
                    <Box sx={{ mb: 2 }}>
                        <EntitySelector
                            label={this.getText('trash_state')}
                            value={entry.trashState ?? ''}
                            onChange={(v: string) => {
                                this.handleFieldChange('trashState', v);
                            }}
                            socket={oContext.socket}
                            theme={theme}
                            themeType={theme?.palette?.mode || 'light'}
                            dialogName="selectTrashState"
                            filterFunc={(obj: ioBroker.Object) => {
                                return !!(obj && obj.type === 'state' && obj._id && obj._id.startsWith('ical.'));
                            }}
                            disabled={!alive}
                        />
                        <Button
                            variant="text"
                            startIcon={<SearchIcon />}
                            onClick={this.handleSearchClick}
                            disabled={!alive}
                            sx={{ minWidth: 120, mt: 1 }}
                        >
                            {this.getText('trash_search_events')}
                        </Button>
                        <DocHelp
                            topic="pages2.trashSourceState"
                            sx={{ mt: 1 }}
                        />
                        {this.renderStatusAlert()}
                        {this.state.uploadedEvents.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <FormLabel>
                                    {this.getText('trash_found_events')}
                                    <DocHelp topic="pages2.trashEvents" />
                                </FormLabel>
                                <List
                                    sx={{
                                        maxHeight: 300,
                                        overflow: 'auto',
                                        border: 1,
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        mt: 1,
                                    }}
                                >
                                    {this.state.uploadedEvents.map(e => (
                                        <ListItem
                                            key={e.summary}
                                            disablePadding
                                        >
                                            <ListItemButton
                                                onClick={() => this.handleToggleEvent(e.summary)}
                                                disabled={
                                                    !this.state.selectedEvents.includes(e.summary) &&
                                                    this.state.selectedEvents.length >= 6
                                                }
                                            >
                                                <ListItemIcon>
                                                    <Checkbox
                                                        checked={this.state.selectedEvents.includes(e.summary)}
                                                        edge="start"
                                                    />
                                                </ListItemIcon>
                                                <ListItemText primary={e.summary} />
                                            </ListItemButton>
                                        </ListItem>
                                    ))}
                                </List>
                                <Button
                                    variant="contained"
                                    onClick={this.handleApplySelection}
                                    disabled={!alive || this.state.selectedEvents.length === 0}
                                    sx={{ mt: 1 }}
                                >
                                    {this.getText('trash_apply_selection')}
                                </Button>
                            </Box>
                        )}
                    </Box>
                )}

                {/* ICS File Upload & Path */}
                {!entry.trashImport && (
                    <Box sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end' }}>
                            <TextField
                                fullWidth
                                variant="standard"
                                type="text"
                                autoComplete="off"
                                label={this.getText('trash_ics_file_path')}
                                value={entry.trashFile ?? ''}
                                disabled={!alive}
                                onChange={e => {
                                    this.handleFieldChange('trashFile', e.target.value);
                                }}
                                slotProps={{
                                    input: {
                                        sx: { backgroundColor: 'transparent', px: 1 },
                                    },
                                }}
                                helperText={this.getText('trash_ics_file_path_help')}
                            />
                            <Button
                                variant="text"
                                startIcon={<UploadIcon />}
                                onClick={this.handleUploadClick}
                                disabled={!alive}
                                sx={{ minWidth: 120, mb: 0.5 }}
                            >
                                {this.getText('upload_file')}
                            </Button>
                            <DocHelp
                                topic="pages2.trashSourceFile"
                                sx={{ mb: 1, ml: -1.5 }}
                            />
                        </Box>
                        <input
                            ref={this.fileInputRef}
                            type="file"
                            accept=".ics"
                            style={{ display: 'none' }}
                            onChange={this.handleFileSelect}
                        />
                        {this.renderStatusAlert()}
                        {this.state.uploadedEvents.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <FormLabel>
                                    {this.getText('trash_select_events')}
                                    <DocHelp topic="pages2.trashEvents" />
                                </FormLabel>
                                <List
                                    sx={{
                                        maxHeight: 300,
                                        overflow: 'auto',
                                        border: 1,
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        mt: 1,
                                    }}
                                >
                                    {this.state.uploadedEvents.map(e => (
                                        <ListItem
                                            key={e.summary}
                                            disablePadding
                                        >
                                            <ListItemButton
                                                onClick={() => this.handleToggleEvent(e.summary)}
                                                disabled={
                                                    !this.state.selectedEvents.includes(e.summary) &&
                                                    this.state.selectedEvents.length >= 6
                                                }
                                            >
                                                <ListItemIcon>
                                                    <Checkbox
                                                        checked={this.state.selectedEvents.includes(e.summary)}
                                                        edge="start"
                                                    />
                                                </ListItemIcon>
                                                <ListItemText primary={e.summary} />
                                            </ListItemButton>
                                        </ListItem>
                                    ))}
                                </List>
                                <Button
                                    variant="contained"
                                    onClick={this.handleApplySelection}
                                    disabled={!alive || this.state.selectedEvents.length === 0}
                                    sx={{ mt: 1 }}
                                >
                                    {this.getText('trash_apply_selection')}
                                </Button>
                            </Box>
                        )}
                    </Box>
                )}

                {/* pickup time and dates as states: only for the .ics import, the stored values stay */}
                {!entry.trashImport && this.renderPickupTime()}

                {/* Trash entry fields (color, icon, trash name, custom name) */}
                <Box sx={{ mb: 2 }}>
                    <datalist id={TRASH_COLOR_PRESETS_ID}>
                        {TRASH_COLOR_PRESETS.map(color => (
                            <option
                                key={color}
                                value={color}
                            />
                        ))}
                    </datalist>
                    {normalizeTrashItems(entry.items).map((item, index) => (
                        <Box
                            key={`${entry.uniqueName}-${index}`}
                            sx={{
                                position: 'relative',
                                display: 'flex',
                                gap: 2,
                                mb: 2,
                                flexWrap: 'wrap',
                                alignItems: 'flex-end',
                                p: 2,
                                border: 1,
                                borderColor: 'divider',
                                borderRadius: 1,
                            }}
                        >
                            {/* Farbfeld */}
                            <TextField
                                variant="standard"
                                type="color"
                                label={this.getText(`trash_color_field_${index + 1}`)}
                                value={item.iconColor || '#d2d2d2'}
                                disabled={!alive}
                                onChange={e => {
                                    this.handleItemChange(index, 'iconColor', e.target.value);
                                }}
                                slotProps={{
                                    input: {
                                        sx: { backgroundColor: 'transparent', px: 1 },
                                    },
                                    htmlInput: { list: TRASH_COLOR_PRESETS_ID },
                                }}
                                sx={{ minWidth: 100, flexShrink: 0 }}
                            />
                            <Box sx={{ flex: 1, minWidth: 220 }}>
                                <IconSelect
                                    oContext={oContext}
                                    alive={alive}
                                    changed={false}
                                    themeName={themeName}
                                    common={this.emptyCommon}
                                    attr="icon"
                                    data={{ icon: item.icon ?? '' }}
                                    originalData={{ icon: item.icon ?? '' }}
                                    onError={(): void => {}}
                                    schema={{
                                        type: 'custom',
                                        name: 'IconSelect',
                                        url: '',
                                        label: `trash_icon_field_${index + 1}`,
                                        i18n: true,
                                    }}
                                    custom
                                    onChange={(attrOrData, val, cb): void => {
                                        const newIcon = this.getIconValueFromChange(attrOrData, val);
                                        this.handleItemChange(index, 'icon', newIcon);
                                        if (cb) {
                                            cb();
                                        }
                                    }}
                                    theme={theme}
                                />
                            </Box>
                            {/* Trashname */}
                            <TextField
                                variant="standard"
                                type="text"
                                autoComplete="off"
                                label={this.getText(`trash_text_field_${index + 1}`)}
                                value={item.textTrash || ''}
                                disabled={!alive}
                                onChange={e => {
                                    this.handleItemChange(index, 'textTrash', e.target.value);
                                }}
                                slotProps={{
                                    input: {
                                        sx: { backgroundColor: 'transparent', px: 1 },
                                    },
                                }}
                                sx={{ flex: 1, minWidth: 200 }}
                            />
                            {/* Customname */}
                            <TextField
                                variant="standard"
                                type="text"
                                autoComplete="off"
                                label={this.getText(`trash_custom_text_field_${index + 1}`)}
                                value={item.customTrash || ''}
                                disabled={!alive}
                                onChange={e => {
                                    this.handleItemChange(index, 'customTrash', e.target.value);
                                }}
                                slotProps={{
                                    input: {
                                        sx: { backgroundColor: 'transparent', px: 1 },
                                    },
                                }}
                                sx={{ flex: 1, minWidth: 200 }}
                            />
                            {/* one help link for all six blocks, not one per block */}
                            {index === 0 && (
                                <DocHelp
                                    topic="pages2.trashTypes"
                                    size="tiny"
                                    sx={{ position: 'absolute', top: '1px', right: '2px', m: 0 }}
                                />
                            )}
                        </Box>
                    ))}
                </Box>
            </Box>
        );
    }
}
