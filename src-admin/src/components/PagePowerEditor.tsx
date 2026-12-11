import React from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControl,
    FormControlLabel,
    IconButton,
    InputLabel,
    MenuItem,
    Paper,
    Radio,
    RadioGroup,
    Select,
    TextField,
    Typography,
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PaletteIcon from '@mui/icons-material/Palette';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import type { IobTheme, ThemeType, ThemeName } from '@iobroker/gui-components';
import { EntitySelector } from './EntitySelector';
import IconSelect from '../IconSelect';
import iconsJson from '../icons.json';
import {
    ADAPTER_NAME,
    type PowerEntry,
    type PowerSlotConfig,
    type PowerHomeTopConfig,
    type PowerHomeBotConfig,
    type ChannelColorConfig,
    type IconColorElement,
    emptyPowerSlot,
    isIconColorScaleElement,
    isScriptNavigatedPower,
} from '../../../src/lib/types/adminShareConfig';
import { isMainPageEntry } from '../../../src/lib/types/adminShareConfig';
import { isDarkTheme } from '../themeUtils';
import { DocHelp } from './DocHelp';
import { CardTypeBadge } from './CardTypeBadge';
import ChannelColorDialog from './ChannelColorDialog';
import { PageHeadlineField } from './PageHeadlineField';

const ICONS_LIST: { name: string; base64: string }[] = Array.isArray(iconsJson) ? iconsJson : [];

function getIconSvgHtml(name: string | undefined): string | null {
    if (!name) {
        return null;
    }
    const entry = ICONS_LIST.find(i => i.name === name);
    if (!entry) {
        return null;
    }
    try {
        return atob(entry.base64.replace(/^data:image\/svg\+xml;base64,/, '')).replace(
            /<svg([^>]*)>/,
            '<svg$1 fill="currentColor">',
        );
    } catch {
        return null;
    }
}

type SlotKey = 'leftTop' | 'leftMiddle' | 'leftBottom' | 'rightTop' | 'rightMiddle' | 'rightBottom';

const SLOT_KEYS: SlotKey[] = ['leftTop', 'leftMiddle', 'leftBottom', 'rightTop', 'rightMiddle', 'rightBottom'];
const SLOT_INDICES: Record<SlotKey, number> = {
    leftTop: 1,
    leftMiddle: 2,
    leftBottom: 3,
    rightTop: 4,
    rightMiddle: 5,
    rightBottom: 6,
};

export interface PagePowerEditorProps {
    entry: PowerEntry;
    onEntryChange: (updated: PowerEntry) => void;
    theme?: IobTheme;
    themeType?: ThemeType;
    themeName?: ThemeName;
}

type EditingTarget = { kind: 'slot'; slot: SlotKey } | { kind: 'homeTop' } | { kind: 'homeBot' } | null;

interface PagePowerEditorState extends ConfigGenericState {
    alive: boolean;
    editing: EditingTarget;
    dragFrom: SlotKey | null;
    dragOver: SlotKey | null;
}

export class PagePowerEditor extends ConfigGeneric<ConfigGenericProps & PagePowerEditorProps, PagePowerEditorState> {
    private readonly emptyCommon: Record<string, any> = {};

    /** the color dialog of the page items, mounted once and opened for the slot being edited */
    private readonly colorDialogRef = React.createRef<ChannelColorDialog>();

    /**
     * Scale of a slot the way the color dialog expects it: the full scale when stored, else the three bounds of a
     * page saved before as the fixed red-yellow-green gradient they always were.
     *
     * @param data slot configuration
     */
    private slotScale(data: PowerSlotConfig): IconColorElement | undefined {
        if (isIconColorScaleElement(data.scale)) {
            return data.scale;
        }
        if (data.useColorScale) {
            return {
                val_min: data.minColorScale ?? 0,
                val_max: data.maxColorScale ?? 10_000,
                val_best: data.bestColorScale ?? 0,
                mode: 'triGrad',
            };
        }
        return undefined;
    }

    /**
     * Switches a slot between the flow and the value view. A value tile starts without the automatic unit step:
     * its number is usually no power (kWh, %), and the automatic step would misread such a unit.
     *
     * @param slot slot being edited
     * @param value value of the radio group
     */
    private setView(slot: SlotKey, value: string): void {
        const view = value === 'value' ? 'value' : 'flow';
        const data = this.props.entry[slot] ?? emptyPowerSlot();
        this.updateSlot(slot, view === 'value' && data.autoUnit !== false ? { view, autoUnit: false } : { view });
    }

    /** configuration of the slot whose dialog is open, undefined while no slot dialog is open */
    private editingSlotData(): PowerSlotConfig | undefined {
        const editing = this.state.editing;
        return editing?.kind === 'slot' ? (this.props.entry[editing.slot] ?? emptyPowerSlot()) : undefined;
    }

    /**
     * Opens the color dialog with the colors and the scale of a slot.
     *
     * @param slot slot being edited
     */
    private openColorDialog(slot: SlotKey): void {
        const data = this.props.entry[slot] ?? emptyPowerSlot();
        this.colorDialogRef.current?.openWith({
            trueColor: data.iconColor ?? '',
            falseColor: data.falseColor ?? '',
            scale: this.slotScale(data),
        });
    }

    /**
     * Stores the result of the color dialog in the slot being edited.
     *
     * @param config colors and scale the dialog applied
     */
    private handleColorSave = (config: ChannelColorConfig): void => {
        const editing = this.state.editing;
        if (!editing || editing.kind !== 'slot') {
            return;
        }
        const data = this.props.entry[editing.slot] ?? emptyPowerSlot();
        const scale = isIconColorScaleElement(config.scale) ? config.scale : undefined;
        this.updateSlot(editing.slot, {
            iconColor: config.trueColor ?? '',
            falseColor: config.falseColor ?? '',
            scale,
            // mirror of the scale for everything that knows only the classic three bounds
            useColorScale: scale !== undefined,
            minColorScale: scale?.val_min ?? data.minColorScale,
            maxColorScale: scale?.val_max ?? data.maxColorScale,
            bestColorScale: scale?.val_best ?? data.bestColorScale,
        });
    };

    /**
     * One line below the color button: the two colors as swatches and the scale that applies.
     *
     * @param data slot configuration
     */
    private renderColorSummary(data: PowerSlotConfig): React.JSX.Element {
        const scale = this.slotScale(data);
        const swatch = (color: string | undefined, title: string): React.JSX.Element => (
            <Box
                component="span"
                title={title}
                sx={{
                    display: 'inline-block',
                    width: 14,
                    height: 14,
                    mr: 0.5,
                    borderRadius: '3px',
                    border: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: color || 'transparent',
                    verticalAlign: 'middle',
                }}
            />
        );
        const best =
            scale?.val_best !== undefined ? `, ${this.getText('channelConfigColor_valBest')} ${scale.val_best}` : '';
        const text = scale
            ? `${this.getText('power_colorScale')}: ${this.getText(`channelConfigColor_colorMode_${scale.mode ?? 'mixed'}`)} ${scale.val_min} … ${scale.val_max}${best}`
            : this.getText('power_colorScale_off');
        return (
            <Typography
                variant="caption"
                sx={{ display: 'block', mt: 0.5 }}
            >
                {swatch(data.iconColor, this.getText('channelConfigColor_colorMax'))}
                {swatch(data.falseColor, this.getText('channelConfigColor_colorMin'))}
                {text}
            </Typography>
        );
    }
    private dragSourceSlot: SlotKey | null = null;

    constructor(props: ConfigGenericProps & PagePowerEditorProps) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            editing: null,
            dragFrom: null,
            dragOver: null,
        };
    }

    componentWillUnmount(): void {
        const instance = this.props.oContext.instance ?? '0';
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
            this.onAliveChanged,
        );
    }

    async componentDidMount(): Promise<void> {
        const instance = this.props.oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;
        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            this.setState({ alive: !!state?.val });
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PagePowerEditor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
    }

    private onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const isAlive = state ? !!state.val : false;
        if (isAlive !== this.state.alive) {
            this.setState({ alive: isAlive });
        }
    };

    /**
     * Options of a unit select: W, kW, MW and - for a unit taken over from the state object by the
     * migration of the old table "Page Power" (e.g. kWh) - the stored unit, so the select shows it.
     *
     * @param current stored unit
     */
    private renderUnitOptions(current: string | undefined): React.JSX.Element[] {
        const units = ['W', 'kW', 'MW'];
        if (current && !units.includes(current)) {
            units.push(current);
        }
        return units.map(u => (
            <MenuItem
                key={u}
                value={u}
            >
                {u}
            </MenuItem>
        ));
    }

    /**
     * Unit of a house value as free text (e.g. kWh, %): the house values append the unit unchanged, so any
     * text is allowed. Spaces are removed while typing - the panel and the web panel split number and unit
     * at the space, a unit with a space would lose its tail.
     *
     * @param value stored unit
     * @param onChange stores the new unit
     */
    private renderFreeUnitField(value: string | undefined, onChange: (unit: string) => void): React.JSX.Element {
        return (
            <TextField
                variant="standard"
                fullWidth
                type="text"
                autoComplete="off"
                label={this.getText('power_unit')}
                value={value ?? ''}
                onChange={e => onChange(e.target.value.replace(/\s+/g, ''))}
                helperText={this.getText('power_unit_free_hint')}
                slotProps={{ inputLabel: { shrink: true } }}
            />
        );
    }

    private updateEntry(patch: Partial<PowerEntry>): void {
        this.props.onEntryChange({ ...this.props.entry, ...patch });
    }

    private updateSlot(slot: SlotKey, patch: Partial<PowerSlotConfig>): void {
        const current = this.props.entry[slot] ?? emptyPowerSlot();
        this.updateEntry({ [slot]: { ...current, ...patch } });
    }

    private updateHomeTop(patch: Partial<PowerHomeTopConfig>): void {
        const current = this.props.entry.homeTop ?? {};
        this.updateEntry({ homeTop: { ...current, ...patch } });
    }

    private updateHomeBot(patch: Partial<PowerHomeBotConfig>): void {
        const current = this.props.entry.homeBot ?? {};
        this.updateEntry({ homeBot: { ...current, ...patch } });
    }

    private clearSlot(slot: SlotKey, e: React.MouseEvent): void {
        e.stopPropagation();
        this.updateEntry({ [slot]: emptyPowerSlot() });
    }

    private onDragStart(slot: SlotKey, e: React.DragEvent): void {
        this.dragSourceSlot = slot;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', slot);
        this.setState({ dragFrom: slot });
    }

    private onDragOver(slot: SlotKey, e: React.DragEvent): void {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this.state.dragOver !== slot) {
            this.setState({ dragOver: slot });
        }
    }

    private onDragLeave(slot: SlotKey): void {
        if (this.state.dragOver === slot) {
            this.setState({ dragOver: null });
        }
    }

    private onDrop(targetSlot: SlotKey, e: React.DragEvent): void {
        e.preventDefault();
        e.stopPropagation();
        const dragFrom = this.dragSourceSlot;
        this.dragSourceSlot = null;
        this.setState({ dragFrom: null, dragOver: null });
        if (!dragFrom || dragFrom === targetSlot) {
            return;
        }
        const entry = this.props.entry;
        const fromData = entry[dragFrom] ?? emptyPowerSlot();
        const toData = entry[targetSlot] ?? emptyPowerSlot();
        this.updateEntry({ [dragFrom]: toData, [targetSlot]: fromData });
    }

    private onDragEnd(): void {
        this.dragSourceSlot = null;
        this.setState({ dragFrom: null, dragOver: null });
    }

    private renderSlotPaper(slot: SlotKey): React.JSX.Element {
        const entry = this.props.entry;
        const data = entry[slot] ?? emptyPowerSlot();
        const idx = SLOT_INDICES[slot];
        const fallbackLabel = `${this.getText('power')} ${idx}`;
        const label = data.entityHeadline || fallbackLabel;
        const empty = !data.state && !data.entityHeadline && !data.icon;
        const iconSvg = getIconSvgHtml(data.icon);
        const isDark = isDarkTheme(this.props);
        const isDragOver = this.state.dragOver === slot;

        return (
            <Paper
                key={slot}
                elevation={2}
                draggable={this.state.alive}
                onDragStart={e => this.onDragStart(slot, e)}
                onDragOver={e => this.onDragOver(slot, e)}
                onDragLeave={() => this.onDragLeave(slot)}
                onDrop={e => this.onDrop(slot, e)}
                onDragEnd={() => this.onDragEnd()}
                onClick={() => this.setState({ editing: { kind: 'slot', slot } })}
                sx={{
                    p: 1.5,
                    minHeight: 90,
                    position: 'relative',
                    overflow: 'hidden',
                    cursor: this.state.alive ? 'grab' : 'not-allowed',
                    opacity: this.state.alive ? (this.state.dragFrom === slot ? 0.4 : 1) : 0.5,
                    border: isDragOver ? '2px solid' : empty ? '1px dashed' : '1px solid',
                    borderColor: isDragOver ? 'primary.main' : empty ? 'divider' : 'primary.light',
                    '&:hover': { borderColor: 'primary.main' },
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                }}
            >
                {iconSvg && (
                    <Box
                        aria-hidden
                        sx={{
                            position: 'absolute',
                            right: 8,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: 64,
                            height: 64,
                            opacity: data.iconColor ? 0.25 : isDark ? 0.55 : 0.25,
                            color: data.iconColor || (isDark ? '#ffffff' : 'text.primary'),
                            pointerEvents: 'none',
                            '& svg': { width: '100%', height: '100%' },
                        }}
                        dangerouslySetInnerHTML={{ __html: iconSvg }}
                    />
                )}
                <Box
                    sx={{
                        position: 'relative',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                    }}
                >
                    <Typography
                        variant="caption"
                        color={data.entityHeadline ? 'text.primary' : 'text.secondary'}
                        sx={{ fontWeight: data.entityHeadline ? 600 : 400 }}
                    >
                        {label}
                    </Typography>
                    <IconButton
                        size="small"
                        onClick={e => this.clearSlot(slot, e)}
                        disabled={!this.state.alive || empty}
                        sx={{ p: 0.25, color: isDark ? '#be0101' : '#e70202' }}
                    >
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                </Box>
                <Box sx={{ position: 'relative' }}>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ wordBreak: 'break-all' }}
                    >
                        {data.state || (empty ? this.getText('power_slot_empty') : '')}
                    </Typography>
                </Box>
            </Paper>
        );
    }

    private renderHomeTopPaper(): React.JSX.Element {
        const data = this.props.entry.homeTop ?? {};
        const empty = !data.state;
        const isDark = isDarkTheme(this.props);

        return (
            <Paper
                elevation={2}
                onClick={() => this.setState({ editing: { kind: 'homeTop' } })}
                sx={{
                    p: 1.5,
                    minHeight: 90,
                    cursor: this.state.alive ? 'pointer' : 'not-allowed',
                    opacity: this.state.alive ? 1 : 0.5,
                    border: empty ? '1px dashed' : '1px solid',
                    borderColor: empty ? 'divider' : 'primary.light',
                    '&:hover': { borderColor: 'primary.main' },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                    >
                        {this.getText('power_home_top')}
                    </Typography>
                    <EditIcon
                        fontSize="small"
                        sx={{ color: isDark ? '#ffffff' : '#000000' }}
                    />
                </Box>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ wordBreak: 'break-all' }}
                >
                    {data.state || this.getText('power_slot_empty')}
                </Typography>
            </Paper>
        );
    }

    private renderHomeBotPaper(): React.JSX.Element {
        const data = this.props.entry.homeBot ?? {};
        const isInternal = !!data.selInternalCalculation;
        const empty = !data.state && !isInternal;
        const isDark = isDarkTheme(this.props);

        return (
            <Paper
                elevation={2}
                onClick={() => this.setState({ editing: { kind: 'homeBot' } })}
                sx={{
                    p: 1.5,
                    minHeight: 90,
                    cursor: this.state.alive ? 'pointer' : 'not-allowed',
                    opacity: this.state.alive ? 1 : 0.5,
                    border: empty ? '1px dashed' : '1px solid',
                    borderColor: empty ? 'divider' : 'primary.light',
                    '&:hover': { borderColor: 'primary.main' },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                    >
                        {this.getText('power_home_bot')}
                    </Typography>
                    <EditIcon
                        fontSize="small"
                        sx={{ color: isDark ? '#ffffff' : '#000000' }}
                    />
                </Box>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ wordBreak: 'break-all' }}
                >
                    {isInternal
                        ? this.getText('power_internal_calculation')
                        : data.state || this.getText('power_slot_empty')}
                </Typography>
            </Paper>
        );
    }

    private renderSlotDialog(slot: SlotKey): React.JSX.Element {
        const data = this.props.entry[slot] ?? emptyPowerSlot();
        const colorConfigured = !!data.iconColor || !!data.falseColor || this.slotScale(data) !== undefined;
        const view = data.view === 'value' ? 'value' : 'flow';
        const autoUnit = data.autoUnit !== false;
        const { oContext, theme, themeType, themeName } = this.props;

        return (
            <Dialog
                open
                onClose={() => this.setState({ editing: null })}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {`${this.getText('power_slot_edit')}: ${this.getText('power')} ${SLOT_INDICES[slot]}`}
                    <DocHelp topic="pages2.powerFlow" />
                </DialogTitle>
                <DialogContent dividers>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mt: 1 }}>
                        <Box sx={{ gridColumn: '1 / span 2' }}>
                            <RadioGroup
                                row
                                value={view}
                                onChange={(_e, value) => this.setView(slot, value)}
                            >
                                <FormControlLabel
                                    value="flow"
                                    control={<Radio />}
                                    label={this.getText('power_view_flow')}
                                />
                                <FormControlLabel
                                    value="value"
                                    control={<Radio />}
                                    label={this.getText('power_view_value')}
                                />
                            </RadioGroup>
                            {view === 'value' && (
                                <Typography
                                    variant="caption"
                                    sx={{ display: 'block' }}
                                >
                                    {this.getText('power_view_value_hint')}
                                </Typography>
                            )}
                        </Box>
                        <TextField
                            fullWidth
                            variant="standard"
                            label={this.getText('power_entityHeadline')}
                            value={data.entityHeadline ?? ''}
                            onChange={e => this.updateSlot(slot, { entityHeadline: e.target.value })}
                        />
                        <IconSelect
                            oContext={oContext}
                            alive={this.state.alive}
                            changed={false}
                            themeName={themeName}
                            common={this.emptyCommon}
                            attr="icon"
                            data={{ icon: data.icon ?? '' }}
                            originalData={{ icon: data.icon ?? '' }}
                            onError={(): void => {}}
                            schema={{
                                type: 'custom',
                                name: 'IconSelect',
                                url: '',
                                label: 'power_icon',
                                i18n: true,
                            }}
                            custom
                            onChange={(
                                attrOrData: string | Record<string, any> | undefined,
                                val?: unknown,
                                cb?: () => void,
                            ): void => {
                                const newIcon =
                                    typeof attrOrData === 'object' && attrOrData !== null
                                        ? typeof attrOrData.icon === 'string'
                                            ? attrOrData.icon
                                            : ''
                                        : typeof val === 'string'
                                          ? val
                                          : '';
                                this.updateSlot(slot, { icon: newIcon });
                                if (cb) {
                                    cb();
                                }
                            }}
                            theme={theme}
                        />
                        <Box sx={{ gridColumn: '1 / span 2' }}>
                            <EntitySelector
                                label={this.getText('powerState')}
                                value={data.state ?? ''}
                                onChange={(v: string) => this.updateSlot(slot, { state: v })}
                                socket={oContext.socket}
                                theme={theme}
                                themeType={themeType ?? 'light'}
                                dialogName="selectState"
                                filterFunc={(obj: ioBroker.Object) =>
                                    !!(obj && obj.type === 'state' && obj.common && obj.common.type === 'number')
                                }
                                disabled={!this.state.alive}
                            />
                        </Box>
                        <FormControl
                            variant="standard"
                            fullWidth
                        >
                            <InputLabel>{this.getText('power_decimal')}</InputLabel>
                            <Select
                                value={data.valueDecimal ?? 0}
                                onChange={e => this.updateSlot(slot, { valueDecimal: Number(e.target.value) })}
                            >
                                <MenuItem value={0}>0</MenuItem>
                                <MenuItem value={1}>1</MenuItem>
                                <MenuItem value={2}>2</MenuItem>
                            </Select>
                        </FormControl>
                        {autoUnit ? (
                            <FormControl
                                variant="standard"
                                fullWidth
                            >
                                <InputLabel>{this.getText('power_unit')}</InputLabel>
                                <Select
                                    value={data.valueUnit ?? 'W'}
                                    onChange={e => this.updateSlot(slot, { valueUnit: e.target.value })}
                                >
                                    {this.renderUnitOptions(data.valueUnit)}
                                </Select>
                            </FormControl>
                        ) : (
                            this.renderFreeUnitField(data.valueUnit, valueUnit => this.updateSlot(slot, { valueUnit }))
                        )}
                        <FormControlLabel
                            sx={{ gridColumn: '1 / span 2' }}
                            control={
                                <Checkbox
                                    checked={autoUnit}
                                    onChange={(_e, checked) => this.updateSlot(slot, { autoUnit: checked })}
                                />
                            }
                            label={this.getText('power_autoUnit')}
                        />
                        <IconSelect
                            oContext={oContext}
                            alive={this.state.alive}
                            changed={false}
                            themeName={themeName}
                            common={this.emptyCommon}
                            attr="falseIcon"
                            data={{ falseIcon: data.falseIcon ?? '' }}
                            originalData={{ falseIcon: data.falseIcon ?? '' }}
                            onError={(): void => {}}
                            schema={{
                                type: 'custom',
                                name: 'IconSelect',
                                url: '',
                                label: 'power_falseIcon',
                                i18n: true,
                            }}
                            custom
                            onChange={(
                                attrOrData: string | Record<string, any> | undefined,
                                val?: unknown,
                                cb?: () => void,
                            ): void => {
                                const newIcon =
                                    typeof attrOrData === 'object' && attrOrData !== null
                                        ? typeof attrOrData.falseIcon === 'string'
                                            ? attrOrData.falseIcon
                                            : ''
                                        : typeof val === 'string'
                                          ? val
                                          : '';
                                this.updateSlot(slot, { falseIcon: newIcon });
                                if (cb) {
                                    cb();
                                }
                            }}
                            theme={theme}
                        />
                        <Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    color={colorConfigured ? 'success' : 'primary'}
                                    onClick={() => this.openColorDialog(slot)}
                                    startIcon={<PaletteIcon />}
                                    fullWidth
                                >
                                    {this.getText('channelConfigDialog_colorSettings')}
                                </Button>
                                <DocHelp topic="pages2.powerColorScale" />
                            </Box>
                            {this.renderColorSummary(data)}
                        </Box>
                    </Box>

                    {view === 'flow' && (
                        <>
                            <Divider sx={{ my: 2 }} />
                            <Typography
                                variant="subtitle2"
                                sx={{ mb: 1 }}
                            >
                                {this.getText('power_speed')}
                                <DocHelp topic="pages2.powerSpeed" />
                            </Typography>
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr 1fr',
                                    gap: 2,
                                    alignItems: 'center',
                                }}
                            >
                                <TextField
                                    variant="standard"
                                    type="number"
                                    label={this.getText('powerMinValueForSpeed')}
                                    value={data.minSpeedScale ?? 0}
                                    onChange={e => this.updateSlot(slot, { minSpeedScale: Number(e.target.value) })}
                                />
                                <TextField
                                    variant="standard"
                                    type="number"
                                    label={this.getText('powerMaxValueForSpeed')}
                                    value={data.maxSpeedScale ?? 10000}
                                    onChange={e => this.updateSlot(slot, { maxSpeedScale: Number(e.target.value) })}
                                />
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={!!data.reverse}
                                            onChange={(_e, checked) => this.updateSlot(slot, { reverse: checked })}
                                        />
                                    }
                                    label={this.getText('powerDirectionReverse')}
                                />
                            </Box>
                        </>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => this.setState({ editing: null })}>{this.getText('close')}</Button>
                </DialogActions>
            </Dialog>
        );
    }

    private renderHomeTopDialog(): React.JSX.Element {
        const data = this.props.entry.homeTop ?? {};
        const { oContext, theme, themeType } = this.props;

        return (
            <Dialog
                open
                onClose={() => this.setState({ editing: null })}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {this.getText('power_home_top_edit')}
                    <DocHelp topic="pages2.powerHomeValues" />
                </DialogTitle>
                <DialogContent dividers>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
                        <EntitySelector
                            label={this.getText('powerStateHomeTop')}
                            value={data.state ?? ''}
                            onChange={(v: string) => this.updateHomeTop({ state: v })}
                            socket={oContext.socket}
                            theme={theme}
                            themeType={themeType ?? 'light'}
                            dialogName="selectState"
                            filterFunc={(obj: ioBroker.Object) =>
                                !!(obj && obj.type === 'state' && obj.common && obj.common.type === 'number')
                            }
                            disabled={!this.state.alive}
                        />
                        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                            <FormControl
                                variant="standard"
                                fullWidth
                            >
                                <InputLabel>{this.getText('power_decimal')}</InputLabel>
                                <Select
                                    value={data.valueDecimal ?? 0}
                                    onChange={e => this.updateHomeTop({ valueDecimal: Number(e.target.value) })}
                                >
                                    <MenuItem value={0}>0</MenuItem>
                                    <MenuItem value={1}>1</MenuItem>
                                    <MenuItem value={2}>2</MenuItem>
                                </Select>
                            </FormControl>
                            {this.renderFreeUnitField(data.valueUnit, valueUnit => this.updateHomeTop({ valueUnit }))}
                        </Box>
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => this.setState({ editing: null })}>{this.getText('close')}</Button>
                </DialogActions>
            </Dialog>
        );
    }

    private renderHomeBotDialog(): React.JSX.Element {
        const data = this.props.entry.homeBot ?? {};
        const { oContext, theme, themeType } = this.props;
        const selected: number[] = Array.isArray(data.selPowerSupply) ? data.selPowerSupply : [];

        return (
            <Dialog
                open
                onClose={() => this.setState({ editing: null })}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {this.getText('power_home_bot_edit')}
                    <DocHelp topic="pages2.powerHomeValues" />
                </DialogTitle>
                <DialogContent dividers>
                    <FormControlLabel
                        sx={{ mb: 2 }}
                        control={
                            <Checkbox
                                checked={!!data.selInternalCalculation}
                                onChange={(_e, checked) => this.updateHomeBot({ selInternalCalculation: checked })}
                            />
                        }
                        label={
                            <span>
                                {this.getText('power_internal_calculation')}
                                <DocHelp topic="pages2.powerInternalSum" />
                            </span>
                        }
                    />
                    {!data.selInternalCalculation ? (
                        <EntitySelector
                            label={this.getText('powerStateHomeBottom')}
                            value={data.state ?? ''}
                            onChange={(v: string) => this.updateHomeBot({ state: v })}
                            socket={oContext.socket}
                            theme={theme}
                            themeType={themeType ?? 'light'}
                            dialogName="selectState"
                            filterFunc={(obj: ioBroker.Object) =>
                                !!(obj && obj.type === 'state' && obj.common && obj.common.type === 'number')
                            }
                            disabled={!this.state.alive}
                        />
                    ) : (
                        <FormControl
                            variant="standard"
                            fullWidth
                            sx={{ mt: 1 }}
                        >
                            <InputLabel shrink>{this.getText('power_negate_supply')}</InputLabel>
                            <Select
                                multiple
                                value={selected}
                                onChange={e => {
                                    this.updateHomeBot({ selPowerSupply: e.target.value as number[] });
                                }}
                            >
                                {[1, 2, 3, 4, 5, 6].map(n => (
                                    <MenuItem
                                        key={n}
                                        value={n}
                                    >
                                        {`${this.getText('power')} ${n}`}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    )}
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mt: 2 }}>
                        <FormControl
                            variant="standard"
                            fullWidth
                        >
                            <InputLabel>{this.getText('power_decimal')}</InputLabel>
                            <Select
                                value={data.valueDecimal ?? 0}
                                onChange={e => this.updateHomeBot({ valueDecimal: Number(e.target.value) })}
                            >
                                <MenuItem value={0}>0</MenuItem>
                                <MenuItem value={1}>1</MenuItem>
                                <MenuItem value={2}>2</MenuItem>
                            </Select>
                        </FormControl>
                        {data.selInternalCalculation ? (
                            // the internal sum adds bare power values - its unit stays W, kW or MW
                            <FormControl
                                variant="standard"
                                fullWidth
                            >
                                <InputLabel>{this.getText('power_unit')}</InputLabel>
                                <Select
                                    value={data.valueUnit ?? 'W'}
                                    onChange={e => this.updateHomeBot({ valueUnit: e.target.value })}
                                >
                                    {this.renderUnitOptions(data.valueUnit)}
                                </Select>
                            </FormControl>
                        ) : (
                            this.renderFreeUnitField(data.valueUnit, valueUnit => this.updateHomeBot({ valueUnit }))
                        )}
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => this.setState({ editing: null })}>{this.getText('close')}</Button>
                </DialogActions>
            </Dialog>
        );
    }

    renderItem(_error: boolean, _disabled: boolean): React.JSX.Element {
        const entry = this.props.entry;
        const { editing } = this.state;
        const isDark = isDarkTheme(this.props);

        return (
            <Box>
                <Box sx={{ mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover', position: 'relative' }}>
                    <CardTypeBadge
                        card={entry.card}
                        getText={key => this.getText(key)}
                    />
                    <TextField
                        fullWidth
                        variant="standard"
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
                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={v => this.updateEntry({ headlineFont: v })}
                    onChange={v => this.updateEntry({ headline: v })}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    disabled={!this.state.alive}
                />

                {/* migrated from the table "Page Power": navigation still comes from the script */}
                {isScriptNavigatedPower(entry) && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2, maxWidth: 800 }}
                    >
                        {this.getText('power_script_navigation_hint').replace(
                            '%s',
                            entry.scriptName ?? entry.uniqueName,
                        )}
                        <DocHelp topic="pages2.powerNavigation" />
                    </Alert>
                )}

                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr 1fr',
                        gridTemplateRows: 'auto auto auto',
                        gap: 2,
                        maxWidth: 800,
                    }}
                >
                    {this.renderSlotPaper('leftTop')}
                    {this.renderHomeTopPaper()}
                    {this.renderSlotPaper('rightTop')}

                    {this.renderSlotPaper('leftMiddle')}
                    <Paper
                        elevation={0}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 90,
                            backgroundColor: 'transparent',
                            position: 'relative',
                        }}
                    >
                        <HomeIcon
                            sx={{
                                fontSize: 56,
                                color: isDark ? '#ffffff' : '#000000',
                            }}
                        />
                        <DocHelp
                            topic="pages2.powerGrid"
                            sx={{ position: 'absolute', top: 0, right: 0, ml: 0 }}
                        />
                    </Paper>
                    {this.renderSlotPaper('rightMiddle')}

                    {this.renderSlotPaper('leftBottom')}
                    {this.renderHomeBotPaper()}
                    {this.renderSlotPaper('rightBottom')}
                </Box>

                {editing?.kind === 'slot' && this.renderSlotDialog(editing.slot)}
                {editing?.kind === 'homeTop' && this.renderHomeTopDialog()}
                {editing?.kind === 'homeBot' && this.renderHomeBotDialog()}
                <ChannelColorDialog
                    ref={this.colorDialogRef}
                    socket={this.props.oContext.socket}
                    adapterName={this.props.oContext.adapterName}
                    instance={this.props.oContext.instance}
                    channelRole={null}
                    isNavigation={false}
                    roleDefaults={null}
                    trueColor={this.editingSlotData()?.iconColor ?? ''}
                    falseColor={this.editingSlotData()?.falseColor ?? ''}
                    onSave={this.handleColorSave}
                />
            </Box>
        );
    }
}

export default PagePowerEditor;
export { SLOT_KEYS };
