import React from 'react';
import { Alert, Autocomplete, Box, CircularProgress, MenuItem, TextField, Typography } from '@mui/material';
import { I18n, type AdminConnection } from '@iobroker/gui-components';
import { ADAPTER_NAME } from '../../../src/lib/types/adminShareConfig';
import { DocHelp } from './DocHelp';
import { ALL_ROOMS_OPTION, roomFieldValue, roomsFromField } from '../enumListRooms';
import {
    ENUM_LIST_KINDS,
    SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND,
    isEnumListKind,
    isEnumListOptionsInfo,
    type EnumListAdminConfig,
    type EnumListOptionsInfo,
} from '../../../src/lib/types/enumList';

type EnumListFieldsProps = {
    socket: AdminConnection | undefined;
    instance: number;
    value: EnumListAdminConfig;
    onChange: (value: EnumListAdminConfig) => void;
};

type EnumListFieldsState = {
    options: EnumListOptionsInfo | null;
    loading: boolean;
    /** the adapter did not answer (not running) */
    error: boolean;
};

/** the choices of the sort field: '' = none */
const SORT_OPTIONS = ['', 'asc', 'desc'] as const;

/**
 * @param text the text of a number field
 * @returns the number, undefined for an empty or invalid field
 */
function numberOfField(text: string): number | undefined {
    if (text.trim() === '') {
        return undefined;
    }
    const n = Number(text);
    return Number.isFinite(n) ? n : undefined;
}

/**
 * The fields of the page item of kind "list" (src/lib/types/enumList.ts): rooms, kind, roles (number / boolean),
 * sort, min, max and the most items. Rooms and roles come from the adapter (sendTo `getEnumListOptions`).
 */
export class EnumListFields extends React.Component<EnumListFieldsProps, EnumListFieldsState> {
    private unmounted = false;

    constructor(props: EnumListFieldsProps) {
        super(props);
        this.state = { options: null, loading: true, error: false };
    }

    override componentDidMount(): void {
        void this.loadOptions();
    }

    override componentWillUnmount(): void {
        this.unmounted = true;
    }

    private async loadOptions(): Promise<void> {
        const { socket, instance } = this.props;
        let answer: unknown = undefined;
        if (socket) {
            try {
                answer = await socket.sendTo<unknown>(
                    `${ADAPTER_NAME}.${instance}`,
                    SENDTO_GET_ENUM_LIST_OPTIONS_COMMAND,
                    {},
                );
            } catch {
                answer = undefined;
            }
        }
        if (this.unmounted) {
            return;
        }
        const options = isEnumListOptionsInfo(answer) ? answer : null;
        this.setState({ options, loading: false, error: options === null });
    }

    /**
     * @param patch the changed fields
     */
    private change(patch: Partial<EnumListAdminConfig>): void {
        this.props.onChange({ ...this.props.value, ...patch });
    }

    /**
     * the rooms to choose from: the fixed entry "-all-" first, the rooms of the adapter and chosen ones that are gone
     * (shown by their id)
     */
    private roomOptions(): { id: string; name: string }[] {
        const rooms = this.state.options?.rooms ?? [];
        const missing = this.props.value.enums
            .filter(id => !rooms.some(r => r.id === id))
            .map(id => ({ id, name: id }));
        return [{ id: ALL_ROOMS_OPTION, name: I18n.t('enumList_roomsAll') }, ...rooms, ...missing];
    }

    /** the roles to choose from: of the type of the list, plus chosen ones that no state has right now */
    private roleOptions(): string[] {
        const { value } = this.props;
        const roles = this.state.options?.roles;
        const list =
            value.kind === 'number' ? (roles?.number ?? []) : value.kind === 'boolean' ? (roles?.boolean ?? []) : [];
        const chosen = value.roles ?? [];
        return [...list, ...chosen.filter(r => !list.includes(r))];
    }

    private renderRooms(): React.JSX.Element {
        const { value } = this.props;
        const options = this.roomOptions();
        const ids = roomFieldValue(value);
        const chosen = options.filter(o => ids.includes(o.id));
        return (
            <Autocomplete
                multiple
                options={options}
                value={chosen}
                getOptionLabel={o => o.name}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                onChange={(_e, rooms) =>
                    this.change(
                        roomsFromField(
                            ids,
                            rooms.map(r => r.id),
                        ),
                    )
                }
                renderInput={params => (
                    <TextField
                        {...params}
                        variant="standard"
                        label={I18n.t('enumList_rooms')}
                        helperText={ids.length === 0 ? I18n.t('enumList_roomsNoneHint') : undefined}
                    />
                )}
            />
        );
    }

    private renderRoles(): React.JSX.Element | null {
        const { value } = this.props;
        if (value.kind === 'battery') {
            return null;
        }
        const roles = value.roles ?? [];
        return (
            <Autocomplete
                multiple
                options={this.roleOptions()}
                value={roles}
                onChange={(_e, chosen) => this.change({ roles: chosen })}
                renderInput={params => (
                    <TextField
                        {...params}
                        variant="standard"
                        label={I18n.t(value.kind === 'number' ? 'enumList_rolesNumber' : 'enumList_rolesBoolean')}
                        error={roles.length === 0}
                        helperText={roles.length === 0 ? I18n.t('enumList_rolesMissing') : undefined}
                    />
                )}
            />
        );
    }

    /**
     * @param label i18n key of the label
     * @param current the value
     * @param onValue called with the new value
     * @param helper i18n key of the helper text
     */
    private renderNumber(
        label: string,
        current: number | undefined,
        onValue: (value: number | undefined) => void,
        helper?: string,
    ): React.JSX.Element {
        return (
            <TextField
                variant="standard"
                type="number"
                label={I18n.t(label)}
                value={current ?? ''}
                onChange={e => onValue(numberOfField(e.target.value))}
                helperText={helper ? I18n.t(helper) : undefined}
                sx={{ width: 160 }}
                slotProps={{ inputLabel: { shrink: true } }}
            />
        );
    }

    override render(): React.JSX.Element {
        const { value } = this.props;
        const { loading, error } = this.state;
        const battery = value.kind === 'battery';
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    {I18n.t('enumList_hint')}
                </Typography>
                {loading && <CircularProgress size={20} />}
                {error && <Alert severity="warning">{I18n.t('enumList_noAdapter')}</Alert>}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>{this.renderRooms()}</Box>
                    <DocHelp topic="pageitems.enumListRooms" />
                </Box>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                    <TextField
                        select
                        variant="standard"
                        label={I18n.t('enumList_kind')}
                        value={value.kind}
                        onChange={e => {
                            const kind = e.target.value;
                            if (isEnumListKind(kind) && kind !== value.kind) {
                                // the roles belong to a type: a new kind starts without
                                this.change({ kind, roles: undefined });
                            }
                        }}
                        sx={{ minWidth: 200 }}
                    >
                        {ENUM_LIST_KINDS.map(kind => (
                            <MenuItem
                                key={kind}
                                value={kind}
                            >
                                {I18n.t(`enumList_kind_${kind}`)}
                            </MenuItem>
                        ))}
                    </TextField>
                    <DocHelp
                        topic="pageitems.enumListContent"
                        sx={{ alignSelf: 'center' }}
                    />
                    <TextField
                        select
                        variant="standard"
                        label={I18n.t('enumList_sort')}
                        value={battery ? 'asc' : (value.sort ?? '')}
                        disabled={battery}
                        helperText={battery ? I18n.t('enumList_sortBattery') : undefined}
                        slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                        onChange={e => {
                            const sort = e.target.value;
                            this.change({ sort: sort === 'asc' || sort === 'desc' ? sort : undefined });
                        }}
                        sx={{ minWidth: 200 }}
                    >
                        {SORT_OPTIONS.map(sort => (
                            <MenuItem
                                key={sort}
                                value={sort}
                            >
                                {I18n.t(`enumList_sort_${sort || 'none'}`)}
                            </MenuItem>
                        ))}
                    </TextField>
                    <DocHelp
                        topic="pageitems.enumListSort"
                        sx={{ alignSelf: 'center' }}
                    />
                </Box>
                {this.renderRoles()}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <TextField
                        variant="standard"
                        label={I18n.t('enumList_pathFilter')}
                        value={value.pathFilter ?? ''}
                        placeholder="alias.0.*"
                        onChange={e => this.change({ pathFilter: e.target.value || undefined })}
                        helperText={I18n.t('enumList_pathFilterHint')}
                        sx={{ flex: 1 }}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <DocHelp topic="pageitems.enumListPath" />
                </Box>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                    {this.renderNumber(
                        'enumList_minValue',
                        value.minValue,
                        minValue => this.change({ minValue }),
                        battery ? 'enumList_lowbatHint' : value.kind === 'boolean' ? 'enumList_booleanHint' : undefined,
                    )}
                    {this.renderNumber('enumList_maxValue', value.maxValue, maxValue => this.change({ maxValue }))}
                    {this.renderNumber(
                        'enumList_maxItems',
                        value.maxItems,
                        maxItems =>
                            this.change({
                                maxItems: maxItems !== undefined && maxItems >= 1 ? Math.floor(maxItems) : undefined,
                            }),
                        'enumList_maxItemsHint',
                    )}
                    <DocHelp
                        topic="pageitems.enumListFilter"
                        sx={{ alignSelf: 'center' }}
                    />
                </Box>
            </Box>
        );
    }
}
