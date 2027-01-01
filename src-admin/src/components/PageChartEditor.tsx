/**
 * Editor for chart pages (cardChart / cardLChart) in the PageConfig tab.
 * Follows the ConfigGeneric pattern of PageQREditor: alive-gated fields, main-page lock,
 * defaults from chartDefaults so that display and storage never diverge.
 */
import React from 'react';
import {
    Alert,
    Box,
    TextField,
    Checkbox,
    FormControl,
    FormHelperText,
    FormLabel,
    FormControlLabel,
    RadioGroup,
    Radio,
    InputLabel,
    Select,
    MenuItem,
    Tooltip,
    InputAdornment,
} from '@mui/material';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { EntitySelector } from './EntitySelector';
import { DocHelp } from './DocHelp';
import type { DocTopicKey } from '../docTopics';
import {
    adapterAliveStateId,
    loadDbInstances,
    loggedByInstance,
    shortInstanceId,
    type DbInstance,
} from './dbInstances';
import { isAssignedToKnob, knobBarsJoined, withKnobBarsOutward } from '../knobAdmin';
import {
    type AdminPanelConfig,
    type ChartEntry,
    chartDefaults,
    isMainPageEntry,
    isScriptNavigatedChart,
} from '../../../src/lib/types/adminShareConfig';
import { CardTypeBadge } from './CardTypeBadge';
import { PageHeadlineField } from './PageHeadlineField';

export interface PageChartEditorProps {
    entry: ChartEntry;
    /** the panels of the instance: a page a knob shows has settings of its own */
    panels?: AdminPanelConfig[];
    onEntryChange: (updated: ChartEntry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: any;
}

interface PageChartEditorState extends ConfigGenericState {
    alive: boolean;
    dbInstances: DbInstance[];
}

type NumberField = 'rangeHours' | 'maxXAxisTicks' | 'maxXAxisLabels';

/** limits of the number fields: 0 and negative values are not meaningful, ticks and labels follow the old table (1-8) */
const NUMBER_LIMITS: Record<NumberField, { min: number; max?: number }> = {
    rangeHours: { min: 1 },
    maxXAxisTicks: { min: 1, max: 8 },
    maxXAxisLabels: { min: 1, max: 8 },
};

/**
 * script source: every state, like the classic table (no `common.read` check, many script states lack it)
 *
 * @param obj object from the browser
 */
function isState(obj: ioBroker.Object): boolean {
    return !!(obj && obj.type === 'state');
}

export class PageChartEditor extends ConfigGeneric<ConfigGenericProps & PageChartEditorProps, PageChartEditorState> {
    constructor(props: ConfigGenericProps & PageChartEditorProps) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            dbInstances: [],
        };
    }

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
            console.error('[PageChartEditor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
        await this.loadDbInstances();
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
            console.error('[PageChartEditor] Error loading DB instances:', error);
        }
    }

    getText(key: string): string {
        return this.props.getText(key);
    }

    private handleFieldChange<K extends keyof ChartEntry>(field: K, value: ChartEntry[K]): void {
        this.props.onEntryChange({ ...this.props.entry, [field]: value });
    }

    /**
     * empty or invalid input clears the field; the adapter then falls back to chartDefaults
     *
     * @param field numeric entry field
     * @param raw text of the input
     */
    private handleNumberChange(field: NumberField, raw: string): void {
        const n = parseInt(raw, 10);
        this.handleFieldChange(field, Number.isFinite(n) && n > 0 ? n : undefined);
    }

    private renderNumberField(
        field: NumberField,
        labelKey: string,
        tooltipKey?: string,
        help?: DocTopicKey,
    ): React.JSX.Element {
        const { entry } = this.props;
        const textField = (
            <TextField
                fullWidth
                variant="standard"
                type="number"
                label={this.getText(labelKey)}
                value={entry[field] ?? ''}
                placeholder={String(chartDefaults[field])}
                onChange={e => {
                    this.handleNumberChange(field, e.target.value);
                }}
                slotProps={{
                    input: { sx: { backgroundColor: 'transparent', px: 1, width: '50%' } },
                    htmlInput: { min: NUMBER_LIMITS[field].min, max: NUMBER_LIMITS[field].max },
                    inputLabel: { shrink: true },
                }}
                sx={{ mb: 2 }}
                disabled={!this.state.alive}
            />
        );
        const withTooltip = tooltipKey ? (
            <Tooltip
                title={this.getText(tooltipKey)}
                placement="top"
                arrow
            >
                {textField}
            </Tooltip>
        ) : (
            textField
        );
        if (!help) {
            return withTooltip;
        }
        // the input only takes half the row: the help icon sits in the free half, next to the field
        return (
            <Box sx={{ position: 'relative' }}>
                {withTooltip}
                <DocHelp
                    topic={help}
                    sx={{ position: 'absolute', left: '50%', top: 20 }}
                />
            </Box>
        );
    }

    private renderStateSelector(
        field: 'setStateForTicks' | 'setStateForValues' | 'setStateForDB',
        labelKey: string,
        dialogName: string,
        filterFunc: (obj: ioBroker.Object) => boolean,
        help?: DocTopicKey,
    ): React.JSX.Element {
        const { entry, oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        return (
            <Box sx={{ mb: 2, display: 'flex', alignItems: 'flex-start' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <EntitySelector
                        label={this.getText(labelKey)}
                        value={entry[field] ?? undefined}
                        onChange={(v: string) => {
                            this.handleFieldChange(field, v);
                        }}
                        socket={oContext.socket}
                        theme={theme}
                        themeType={themeType}
                        dialogName={dialogName}
                        filterFunc={filterFunc}
                        disabled={!this.state.alive}
                    />
                </Box>
                {help && <DocHelp topic={help} />}
            </Box>
        );
    }

    render(): React.JSX.Element {
        const { entry } = this.props;
        const { dbInstances, alive } = this.state;
        const dataSource = entry.selInstanceDataSource ?? chartDefaults.selInstanceDataSource;
        const chartType = entry.selChartType ?? chartDefaults.selChartType;
        const useDb = dataSource === 1;
        const onKnob = isAssignedToKnob(entry.navigationAssignment, this.props.panels);
        const joined = knobBarsJoined(entry.rangeHours ?? chartDefaults.rangeHours);
        const selectedInstance = shortInstanceId(entry.selInstance);
        const instanceKnown = dbInstances.some(inst => inst.name === selectedInstance);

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

                {/* migrated from the table "Page Chart": navigation still comes from the script */}
                {isScriptNavigatedChart(entry) && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2 }}
                    >
                        {this.getText('chart_script_navigation_hint').replace(
                            '%s',
                            entry.scriptName ?? entry.uniqueName,
                        )}
                        <DocHelp topic="pages1.chartOldTable" />
                    </Alert>
                )}

                {/* Chart type */}
                <Box sx={{ mb: 2 }}>
                    <FormControl
                        component="fieldset"
                        disabled={!alive}
                    >
                        <FormLabel component="legend">
                            {this.getText('chart_Type')}
                            <DocHelp topic="pages1.chartType" />
                        </FormLabel>
                        <RadioGroup
                            row
                            value={chartType}
                            onChange={e => {
                                this.handleFieldChange(
                                    'selChartType',
                                    e.target.value === 'cardLChart' ? 'cardLChart' : 'cardChart',
                                );
                            }}
                        >
                            <FormControlLabel
                                value="cardChart"
                                control={<Radio />}
                                label={this.getText('chart_ColumnType')}
                            />
                            <FormControlLabel
                                value="cardLChart"
                                control={<Radio />}
                                label={this.getText('chart_LineType')}
                            />
                        </RadioGroup>
                    </FormControl>
                    {onKnob && chartType === 'cardChart' && (
                        <Box data-knob="bars-outward">
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        size="small"
                                        checked={entry.knobBarsOutward === true}
                                        onChange={(_e, checked) =>
                                            this.props.onEntryChange(withKnobBarsOutward(entry, checked))
                                        }
                                        disabled={!alive}
                                    />
                                }
                                label={this.getText('knob_chart_barsOutward')}
                            />
                            <FormHelperText sx={{ mt: 0 }}>{this.getText('knob_chart_barsOutwardHelp')}</FormHelperText>
                        </Box>
                    )}
                </Box>

                {/* Headline */}
                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={v => this.handleFieldChange('headlineFont', v)}
                    onChange={v => this.handleFieldChange('headline', v)}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    disabled={!alive}
                />

                {/* Chart color */}
                <Box sx={{ mb: 2, display: 'flex', alignItems: 'flex-end' }}>
                    <TextField
                        fullWidth
                        variant="standard"
                        type="color"
                        label={this.getText('chart_Color')}
                        value={entry.chartColor ?? chartDefaults.chartColor}
                        onChange={e => {
                            this.handleFieldChange('chartColor', e.target.value);
                        }}
                        slotProps={{
                            input: { sx: { backgroundColor: 'transparent', px: 1 } },
                        }}
                        sx={{ width: '50%' }}
                        disabled={!alive}
                    />
                    <DocHelp
                        topic="pages1.chartLabels"
                        sx={{ mb: 0.5 }}
                    />
                </Box>

                {/* Data source: script states or DB adapter */}
                <Box sx={{ mb: 2 }}>
                    <FormControl
                        component="fieldset"
                        disabled={!alive}
                    >
                        <FormLabel component="legend">
                            {this.getText('chart_DataSource')}
                            <DocHelp topic="pages1.chartSource" />
                        </FormLabel>
                        <RadioGroup
                            row
                            value={dataSource}
                            onChange={e => {
                                this.handleFieldChange('selInstanceDataSource', e.target.value === '1' ? 1 : 0);
                            }}
                        >
                            <FormControlLabel
                                value={0}
                                control={<Radio />}
                                label={this.getText('chart_ScriptVersion')}
                            />
                            <FormControlLabel
                                value={1}
                                control={<Radio />}
                                label={this.getText('chart_DB_Adapter')}
                            />
                        </RadioGroup>
                    </FormControl>
                </Box>

                {/* DB instance (short form, e.g. influxdb.0) */}
                {useDb && (
                    <Box sx={{ mb: 2, display: 'flex', alignItems: 'flex-end' }}>
                        <FormControl
                            variant="standard"
                            fullWidth
                            sx={{ width: '50%' }}
                            disabled={!alive}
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
                        </FormControl>
                        <DocHelp
                            topic="pages1.chartDb"
                            sx={{ mb: 0.5 }}
                        />
                    </Box>
                )}

                {/* Script source: states for ticks and values */}
                {!useDb &&
                    this.renderStateSelector(
                        'setStateForTicks',
                        'chart_StateTicks',
                        'selectStateTicks',
                        isState,
                        'pages1.chartScript',
                    )}
                {!useDb &&
                    this.renderStateSelector('setStateForValues', 'chart_StateValues', 'selectStateValues', isState)}

                {/* DB source: only states logged by the selected instance (any DB instance if none is chosen) */}
                {useDb &&
                    this.renderStateSelector(
                        'setStateForDB',
                        'chart_StateDB',
                        'selectStateDB',
                        loggedByInstance(selectedInstance),
                    )}

                {/* Y-axis label */}
                <TextField
                    fullWidth
                    variant="standard"
                    type="text"
                    autoComplete="off"
                    label={this.getText('chart_YAxis')}
                    value={entry.txtLabelYAchse ?? ''}
                    onChange={e => {
                        this.handleFieldChange('txtLabelYAchse', e.target.value);
                    }}
                    slotProps={{
                        input: {
                            sx: { backgroundColor: 'transparent', px: 1 },
                            endAdornment: (
                                <InputAdornment position="end">
                                    <DocHelp topic="pages1.chartLabels" />
                                </InputAdornment>
                            ),
                        },
                    }}
                    sx={{ mb: 2 }}
                    disabled={!alive}
                />

                {/* DB source only: range, factor (bar), x ticks (line), x labels */}
                {useDb && this.renderNumberField('rangeHours', 'chart_Hours', undefined, 'pages1.chartDb')}
                {useDb && onKnob && chartType === 'cardChart' && joined > 1 && (
                    <Alert
                        severity="info"
                        sx={{ mb: 2 }}
                        data-knob="bars-joined"
                    >
                        {this.getText('knob_chart_barsJoined').replace('%s', String(joined))}
                    </Alert>
                )}

                {useDb && chartType === 'cardChart' && (
                    <Box sx={{ display: 'flex', alignItems: 'flex-end', mb: 2 }}>
                        <Tooltip
                            title={this.getText('chart_FactorTooltip')}
                            placement="top"
                            arrow
                        >
                            <FormControl
                                variant="standard"
                                sx={{ minWidth: 240 }}
                                disabled={!alive}
                            >
                                <InputLabel>{this.getText('chart_Factor')}</InputLabel>
                                <Select
                                    value={entry.factorCardChart ?? chartDefaults.factorCardChart}
                                    onChange={e => {
                                        this.handleFieldChange('factorCardChart', Number(e.target.value));
                                    }}
                                >
                                    <MenuItem value={1}>1</MenuItem>
                                    <MenuItem value={10}>0,1</MenuItem>
                                    <MenuItem value={100}>0,01</MenuItem>
                                    <MenuItem value={1000}>0,001</MenuItem>
                                </Select>
                            </FormControl>
                        </Tooltip>
                        <DocHelp
                            topic="pages1.chartYAxis"
                            sx={{ mb: 0.5 }}
                        />
                    </Box>
                )}

                {useDb &&
                    chartType === 'cardLChart' &&
                    this.renderNumberField(
                        'maxXAxisTicks',
                        'chart_XTicks',
                        'chart_XTicksTooltip',
                        'pages1.chartTimeAxis',
                    )}

                {useDb &&
                    this.renderNumberField(
                        'maxXAxisLabels',
                        'chart_XLabels',
                        'chart_XLabelsTooltip',
                        'pages1.chartTimeAxis',
                    )}
            </Box>
        );
    }
}
