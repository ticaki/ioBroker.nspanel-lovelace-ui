/**
 * Editor for pie chart pages (cardPChart) in the PageConfig tab.
 * Follows PageChartEditor: alive-gated fields, main-page lock, defaults from pchartDefaults so that
 * display and storage never diverge. The slots are the main view (PCHART_MAX_SLICES slices with time range and
 * DB instance), the script data point is the second option of the source select.
 */
import React from 'react';
import {
    Alert,
    Box,
    FormControl,
    FormHelperText,
    InputLabel,
    MenuItem,
    Select,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { EntitySelector } from './EntitySelector';
import { DocHelp } from './DocHelp';
import {
    adapterAliveStateId,
    isLoggedByInstance,
    loadDbInstances,
    loggedByInstance,
    shortInstanceId,
    type DbInstance,
} from './dbInstances';
import { isAssignedToKnob } from '../knobAdmin';
import {
    emptyPChartSlot,
    isMainPageEntry,
    isPChartRangeKey,
    PCHART_MAX_SLICES,
    PCHART_SOURCE_SCRIPT,
    PCHART_SOURCE_SLOTS,
    pchartDefaults,
    pchartRangeKeys,
    type AdminPanelConfig,
    type PChartEntry,
    type PChartRangeKey,
    type PChartSlotConfig,
} from '../../../src/lib/types/adminShareConfig';
import { CardTypeBadge } from './CardTypeBadge';
import { PageHeadlineField } from './PageHeadlineField';

export interface PagePChartEditorProps {
    entry: PChartEntry;
    /** the panels of the instance: a page a knob shows gets a hint */
    panels?: AdminPanelConfig[];
    onEntryChange: (updated: PChartEntry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: any;
}

interface PagePChartEditorState extends ConfigGenericState {
    alive: boolean;
    dbInstances: DbInstance[];
    /** objects of the slot states, loaded once per id (null = the object does not exist) - for the logging check */
    slotObjects: Record<string, ioBroker.Object | null>;
}

/** translation key of every range option (the select lists them in this order, see pchartRangeKeys) */
const RANGE_LABEL_KEYS: Readonly<Record<PChartRangeKey, string>> = {
    current: 'pchart_RangeCurrent',
    h1: 'pchart_RangeHour',
    d1: 'pchart_RangeDay',
    w1: 'pchart_RangeWeek',
    m1: 'pchart_RangeMonth',
    custom: 'pchart_RangeCustom',
    today: 'pchart_RangeToday',
    yesterday: 'pchart_RangeYesterday',
    thisWeek: 'pchart_RangeThisWeek',
    lastWeek: 'pchart_RangeLastWeek',
    thisMonth: 'pchart_RangeThisMonth',
    lastMonth: 'pchart_RangeLastMonth',
};
const LEGEND_LABEL_KEYS: readonly string[] = ['pchart_Legend0', 'pchart_Legend1', 'pchart_Legend2', 'pchart_Legend3'];

/**
 * slot source: numeric states only
 *
 * @param obj object from the browser
 */
function isNumberState(obj: ioBroker.Object): boolean {
    return !!(obj && obj.type === 'state' && obj.common && obj.common.type === 'number');
}

/**
 * script source: every state, like the chart editor (many script states lack `common.read`)
 *
 * @param obj object from the browser
 */
function isState(obj: ioBroker.Object): boolean {
    return !!(obj && obj.type === 'state');
}

/**
 * The slots of the entry (PCHART_MAX_SLICES), filled up with empty slots so that the editor always shows all rows.
 *
 * @param entry pie chart entry
 */
function slotsOf(entry: PChartEntry): PChartSlotConfig[] {
    const slots = entry.slots ?? [];
    return Array.from({ length: PCHART_MAX_SLICES }, (_, i) => slots[i] ?? emptyPChartSlot(i));
}

/**
 * The stored range key, `current` for a missing or unknown one.
 *
 * @param entry pie chart entry
 */
function rangeKeyOf(entry: PChartEntry): PChartRangeKey {
    return isPChartRangeKey(entry.rangeKey) ? entry.rangeKey : 'current';
}

export class PagePChartEditor extends ConfigGeneric<ConfigGenericProps & PagePChartEditorProps, PagePChartEditorState> {
    constructor(props: ConfigGenericProps & PagePChartEditorProps) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            dbInstances: [],
            slotObjects: {},
        };
    }

    /** ids whose object is being loaded right now, so that a re-render does not request them twice */
    private loadingObjects: Set<string> = new Set();

    componentWillUnmount(): void {
        this.props.oContext.socket.unsubscribeState(adapterAliveStateId(this.props.oContext), this.onAliveChanged);
    }

    async componentDidMount(): Promise<void> {
        const aliveStateId = adapterAliveStateId(this.props.oContext);
        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            this.setState({ alive: !!state?.val });
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PagePChartEditor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
        await this.loadDbInstances();
        await this.loadSlotObjects();
    }

    componentDidUpdate(prevProps: ConfigGenericProps & PagePChartEditorProps): void {
        if (prevProps.entry !== this.props.entry) {
            // a slot state was typed or picked: check the new id, the instance change needs no reload
            void this.loadSlotObjects();
        }
    }

    /**
     * Loads the objects of the slot states that are not cached yet (only needed while a range is set,
     * the check is skipped for the current value).
     */
    private async loadSlotObjects(): Promise<void> {
        if (rangeKeyOf(this.props.entry) === 'current') {
            return;
        }
        const ids = slotsOf(this.props.entry)
            .map(slot => slot.state ?? '')
            .filter(id => id && !(id in this.state.slotObjects) && !this.loadingObjects.has(id));
        if (ids.length === 0) {
            return;
        }
        for (const id of ids) {
            this.loadingObjects.add(id);
        }
        const loaded: Record<string, ioBroker.Object | null> = {};
        for (const id of ids) {
            try {
                loaded[id] = (await this.props.oContext.socket.getObject(id)) ?? null;
            } catch (error) {
                console.error('[PagePChartEditor] Failed to read object', id, error);
                loaded[id] = null;
            }
            this.loadingObjects.delete(id);
        }
        this.setState(prev => ({ slotObjects: { ...prev.slotObjects, ...loaded } }));
    }

    /**
     * Whether the warning "not logged" is shown for a slot: a range is set, the slot has a state and
     * either no instance is chosen or the (loaded) object has no enabled logging for it. While the
     * object is still loading nothing is shown.
     *
     * @param slot the slot
     */
    private slotNotLogged(slot: PChartSlotConfig): boolean {
        const { entry } = this.props;
        if (rangeKeyOf(entry) === 'current' || !slot.state) {
            return false;
        }
        const instance = shortInstanceId(entry.selInstance);
        if (!instance) {
            return true;
        }
        if (!(slot.state in this.state.slotObjects)) {
            return false;
        }
        return !isLoggedByInstance(instance, this.state.slotObjects[slot.state]);
    }

    private onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const isAlive = state ? !!state.val : false;
        if (isAlive !== this.state.alive) {
            this.setState({ alive: isAlive });
        }
    };

    /** enabled history/sql/influxdb instances, stored and shown in the short form `influxdb.0` */
    private async loadDbInstances(): Promise<void> {
        try {
            this.setState({ dbInstances: await loadDbInstances(this.props.oContext.socket) });
        } catch (error) {
            console.error('[PagePChartEditor] Error loading DB instances:', error);
        }
    }

    getText(key: string): string {
        return this.props.getText(key);
    }

    private handleFieldChange<K extends keyof PChartEntry>(field: K, value: PChartEntry[K]): void {
        this.props.onEntryChange({ ...this.props.entry, [field]: value });
    }

    private updateSlot(index: number, patch: Partial<PChartSlotConfig>): void {
        const slots = slotsOf(this.props.entry);
        slots[index] = { ...slots[index], ...patch };
        this.handleFieldChange('slots', slots);
    }

    /**
     * typed hours of the custom range; empty or invalid input clears the field, the adapter then uses pchartDefaults.rangeHours
     *
     * @param raw text of the input
     */
    private handleCustomHoursChange(raw: string): void {
        const n = parseInt(raw, 10);
        this.handleFieldChange('rangeHours', Number.isFinite(n) && n > 0 ? n : undefined);
    }

    private renderUniqueName(): React.JSX.Element {
        const { entry } = this.props;
        return (
            <Box sx={{ mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover', position: 'relative' }}>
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
                            sx: { backgroundColor: 'transparent', px: 1, fontWeight: 600, width: '50%' },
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
        );
    }

    private renderPageFields(): React.JSX.Element {
        const { entry } = this.props;
        const { alive } = this.state;
        const legendMode = entry.legendMode ?? pchartDefaults.legendMode;
        return (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2 }}>
                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={v => this.handleFieldChange('headlineFont', v)}
                    onChange={v => this.handleFieldChange('headline', v)}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    sx={{ flex: '1 1 240px' }}
                    disabled={!alive}
                />
                <FormControl
                    variant="standard"
                    sx={{ flex: '1 1 200px' }}
                    disabled={!alive}
                >
                    <InputLabel>{this.getText('pchart_LegendMode')}</InputLabel>
                    <Select
                        value={LEGEND_LABEL_KEYS[legendMode] ? legendMode : pchartDefaults.legendMode}
                        onChange={e => {
                            this.handleFieldChange('legendMode', Number(e.target.value));
                        }}
                    >
                        {LEGEND_LABEL_KEYS.map((key, mode) => (
                            <MenuItem
                                key={key}
                                value={mode}
                            >
                                {this.getText(key)}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl
                    variant="standard"
                    sx={{ flex: '0 1 160px' }}
                    disabled={!alive}
                >
                    <InputLabel>{this.getText('pchart_Decimals')}</InputLabel>
                    <Select
                        value={entry.decimals ?? pchartDefaults.decimals}
                        onChange={e => {
                            this.handleFieldChange('decimals', Number(e.target.value));
                        }}
                    >
                        {[0, 1, 2, 3].map(d => (
                            <MenuItem
                                key={d}
                                value={d}
                            >
                                {d}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <DocHelp
                    topic="pages1.pchartCreate"
                    sx={{ alignSelf: 'flex-end', ml: -1.5, mb: 0.5 }}
                />
            </Box>
        );
    }

    private renderSourceSelect(source: number): React.JSX.Element {
        return (
            <Box sx={{ display: 'flex', alignItems: 'flex-end', mb: 2 }}>
                <FormControl
                    variant="standard"
                    sx={{ minWidth: 280 }}
                    disabled={!this.state.alive}
                >
                    <InputLabel>{this.getText('pchart_DataSource')}</InputLabel>
                    <Select
                        value={source}
                        onChange={e => {
                            this.handleFieldChange(
                                'selInstanceDataSource',
                                Number(e.target.value) === PCHART_SOURCE_SCRIPT
                                    ? PCHART_SOURCE_SCRIPT
                                    : PCHART_SOURCE_SLOTS,
                            );
                        }}
                    >
                        <MenuItem value={PCHART_SOURCE_SLOTS}>{this.getText('pchart_SourceSlots')}</MenuItem>
                        <MenuItem value={PCHART_SOURCE_SCRIPT}>{this.getText('pchart_SourceScript')}</MenuItem>
                    </Select>
                </FormControl>
                <DocHelp
                    topic={source === PCHART_SOURCE_SCRIPT ? 'pages1.pchartScript' : 'pages1.pchartValues'}
                    sx={{ mb: 0.5 }}
                />
            </Box>
        );
    }

    private renderRange(): React.JSX.Element {
        const { entry } = this.props;
        const { alive, dbInstances } = this.state;
        const rangeKey = rangeKeyOf(entry);
        const useDb = rangeKey !== 'current';
        const selectedInstance = shortInstanceId(entry.selInstance);
        const instanceKnown = dbInstances.some(inst => inst.name === selectedInstance);
        const instanceMissing = useDb && !selectedInstance;
        return (
            <Box sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
                    <FormControl
                        variant="standard"
                        sx={{ minWidth: 260 }}
                        disabled={!alive}
                    >
                        <InputLabel>{this.getText('pchart_Range')}</InputLabel>
                        <Select
                            value={rangeKey}
                            onChange={e => {
                                const value: unknown = e.target.value;
                                if (isPChartRangeKey(value)) {
                                    this.handleFieldChange('rangeKey', value);
                                }
                            }}
                        >
                            {pchartRangeKeys.map(key => (
                                <MenuItem
                                    key={key}
                                    value={key}
                                >
                                    {this.getText(RANGE_LABEL_KEYS[key])}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <DocHelp
                        topic="pages1.pchartRange"
                        sx={{ alignSelf: 'flex-end', ml: -1.5, mb: 0.5 }}
                    />
                    {rangeKey === 'custom' && (
                        <TextField
                            variant="standard"
                            type="number"
                            label={this.getText('pchart_RangeHours')}
                            value={entry.rangeHours && entry.rangeHours > 0 ? entry.rangeHours : ''}
                            placeholder={String(pchartDefaults.rangeHours)}
                            onChange={e => {
                                this.handleCustomHoursChange(e.target.value);
                            }}
                            slotProps={{
                                input: { sx: { backgroundColor: 'transparent', px: 1 } },
                                inputLabel: { shrink: true },
                                htmlInput: { min: 1 },
                            }}
                            sx={{ width: 140 }}
                            disabled={!alive}
                        />
                    )}
                    {useDb && (
                        <FormControl
                            variant="standard"
                            sx={{ minWidth: 220 }}
                            disabled={!alive}
                            error={instanceMissing}
                        >
                            <InputLabel>{this.getText('chart_Instance')}</InputLabel>
                            <Select
                                value={instanceKnown ? selectedInstance : ''}
                                onChange={e => {
                                    this.handleFieldChange('selInstance', shortInstanceId(String(e.target.value)));
                                }}
                            >
                                {dbInstances.length === 0 && (
                                    <MenuItem
                                        value=""
                                        disabled
                                    >
                                        {this.getText('chart_NoInstance')}
                                    </MenuItem>
                                )}
                                {dbInstances.map(instance => (
                                    <MenuItem
                                        key={instance.id}
                                        value={instance.name}
                                    >
                                        {instance.name}
                                    </MenuItem>
                                ))}
                            </Select>
                            {instanceMissing && (
                                <FormHelperText>{this.getText('pchart_InstanceMissing')}</FormHelperText>
                            )}
                        </FormControl>
                    )}
                </Box>
                {useDb && (
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 1 }}
                    >
                        {this.getText('pchart_RangeHint')}
                    </Typography>
                )}
            </Box>
        );
    }

    private renderSlot(slot: PChartSlotConfig, index: number): React.JSX.Element {
        const { entry, oContext, theme } = this.props;
        const { alive } = this.state;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        const defaultColor = emptyPChartSlot(index).color ?? '#ffffff';
        const useDb = rangeKeyOf(entry) !== 'current';
        const instance = shortInstanceId(entry.selInstance);
        // with a range only states the chosen instance logs are offered, like the chart editor
        const stateFilter = useDb
            ? (obj: ioBroker.Object): boolean => isNumberState(obj) && loggedByInstance(instance)(obj)
            : isNumberState;
        const notLogged = this.slotNotLogged(slot);
        return (
            <Box
                key={index}
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '2fr 3fr 1fr 110px' },
                    gap: 2,
                    alignItems: 'end',
                    p: 1,
                    mb: 1,
                    borderRadius: 1,
                    backgroundColor: 'action.hover',
                }}
            >
                <TextField
                    variant="standard"
                    type="text"
                    autoComplete="off"
                    label={this.getText('pchart_Slice').replace('%s', String(index + 1))}
                    placeholder={this.getText('pchart_SliceNameHint')}
                    value={slot.name ?? ''}
                    onChange={e => this.updateSlot(index, { name: e.target.value })}
                    slotProps={{
                        input: { sx: { backgroundColor: 'transparent', px: 1 } },
                        inputLabel: { shrink: true },
                    }}
                    disabled={!alive}
                />
                <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <EntitySelector
                            label={this.getText('pchart_SliceState')}
                            value={slot.state ?? ''}
                            onChange={(v: string) => this.updateSlot(index, { state: v })}
                            socket={oContext.socket}
                            theme={theme}
                            themeType={themeType}
                            dialogName={`selectPChartSlot${index}`}
                            filterFunc={stateFilter}
                            disabled={!alive}
                        />
                    </Box>
                    {notLogged && (
                        <Tooltip
                            title={this.getText('pchart_NotLogged').replace(
                                '%s',
                                instance || this.getText('chart_Instance'),
                            )}
                            placement="top"
                            arrow
                        >
                            <WarningAmberIcon
                                color="warning"
                                fontSize="small"
                                sx={{ mb: 0.5 }}
                            />
                        </Tooltip>
                    )}
                </Box>
                <TextField
                    variant="standard"
                    type="text"
                    autoComplete="off"
                    label={this.getText('pchart_SliceUnit')}
                    placeholder={this.getText('pchart_SliceUnitHint')}
                    value={slot.unit ?? ''}
                    onChange={e => this.updateSlot(index, { unit: e.target.value })}
                    slotProps={{
                        input: { sx: { backgroundColor: 'transparent', px: 1 } },
                        inputLabel: { shrink: true },
                    }}
                    disabled={!alive}
                />
                <TextField
                    variant="standard"
                    type="color"
                    label={this.getText('pchart_SliceColor')}
                    value={slot.color || defaultColor}
                    onChange={e => this.updateSlot(index, { color: e.target.value })}
                    slotProps={{ inputLabel: { shrink: true } }}
                    disabled={!alive}
                />
            </Box>
        );
    }

    private renderSlots(): React.JSX.Element {
        return (
            <Box sx={{ mb: 2 }}>
                {this.renderRange()}
                <Typography
                    variant="subtitle2"
                    sx={{ mb: 1 }}
                >
                    {this.getText('pchart_Slices')}
                    <DocHelp topic="pages1.pchartSlices" />
                </Typography>
                {slotsOf(this.props.entry).map((slot, index) => this.renderSlot(slot, index))}
                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    {this.getText('pchart_SlotsHint')}
                </Typography>
            </Box>
        );
    }

    private renderScriptSource(): React.JSX.Element {
        const { entry, oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        return (
            <Box sx={{ mb: 2 }}>
                <EntitySelector
                    label={this.getText('pchart_ScriptState')}
                    value={entry.setStateForValues ?? ''}
                    onChange={(v: string) => {
                        this.handleFieldChange('setStateForValues', v);
                    }}
                    socket={oContext.socket}
                    theme={theme}
                    themeType={themeType}
                    dialogName="selectPChartScriptState"
                    filterFunc={isState}
                    disabled={!this.state.alive}
                />
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1 }}
                >
                    {this.getText('pchart_ScriptHint')}
                </Typography>
            </Box>
        );
    }

    render(): React.JSX.Element {
        const { entry } = this.props;
        const source =
            entry.selInstanceDataSource === PCHART_SOURCE_SCRIPT ? PCHART_SOURCE_SCRIPT : PCHART_SOURCE_SLOTS;
        return (
            <Box>
                {this.renderUniqueName()}
                {!this.state.alive && (
                    <Alert
                        severity="info"
                        sx={{ mb: 2 }}
                    >
                        {this.getText('Adapter_offline')}
                    </Alert>
                )}
                {this.renderPageFields()}
                {isAssignedToKnob(entry.navigationAssignment, this.props.panels) && (
                    <Alert
                        severity="info"
                        sx={{ mb: 2 }}
                        data-knob="pie-sum"
                    >
                        {this.getText('knob_pchart_sumHint')}
                    </Alert>
                )}
                {this.renderSourceSelect(source)}
                {source === PCHART_SOURCE_SLOTS ? this.renderSlots() : this.renderScriptSource()}
            </Box>
        );
    }
}
