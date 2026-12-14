import React from 'react';
import icons from './icons.json';
import { Autocomplete, TextField, Box, Typography, Grid, IconButton, InputAdornment, Tooltip } from '@mui/material';
import DataObjectIcon from '@mui/icons-material/DataObject';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { I18n, SelectID, type IobTheme } from '@iobroker/gui-components';
import { isDarkTheme } from './themeUtils';
import { StateLinkTooltip } from './components/StateLinkTooltip';

/** an entry of the icon list */
interface IconOption {
    name: string;
    base64: string;
}

/** name of the list entry "custom datapoint..." - no icon has this name */
const STATE_ID_OPTION_NAME = '\u0000stateId';

/** the list entry that opens the datapoint selection */
const STATE_ID_OPTION: IconOption = { name: STATE_ID_OPTION_NAME, base64: '' };

/**
 * Whether a value looks like a state id: it contains a dot and no white space.
 *
 * @param value the value of the field
 * @returns true for e.g. `alias.0.room.icon`
 */
function looksLikeStateId(value: string): boolean {
    return value.includes('.') && !/\s/.test(value);
}

interface IconSelectState extends ConfigGenericState {
    test: string;
    iconValue: string | null;
    icons: { name: string; base64: string }[];
    inputValue: string;
    filteredIcons: { name: string; base64: string }[];
    /** the datapoint selection is open */
    showStateIdDialog: boolean;
}

/**
 * `theme` is injected at runtime by the json-config custom component wrapper.
 * `allowStateId`: the list offers "custom datapoint..." - the field then stores the bare state id, whose value
 * (icon name or text) the adapter shows. Needs `theme` and `oContext.socket`.
 */
type IconSelectProps = ConfigGenericProps & { theme?: IobTheme; allowStateId?: boolean };

class IconSelect extends ConfigGeneric<IconSelectProps, IconSelectState> {
    constructor(props: IconSelectProps) {
        super(props);
        const savedValue = ConfigGeneric.getValue(props.data, props.attr);
        const allIcons = Array.isArray(icons) ? icons : [];
        const initialInput = typeof savedValue === 'string' ? savedValue : '';

        this.state = {
            ...this.state,
            test: '',
            iconValue: typeof savedValue === 'string' ? savedValue : null,
            icons: allIcons,
            inputValue: initialInput,
            filteredIcons: this.filterIcons(allIcons, initialInput),
            showStateIdDialog: false,
        };
    }

    /**
     * Whether the field offers the datapoint selection.
     *
     * @returns true with `allowStateId`, a theme and a socket
     */
    private stateIdAllowed(): boolean {
        return !!this.props.allowStateId && !!this.props.theme && !!this.props.oContext?.socket;
    }

    /**
     * Whether the current value is a datapoint: no known icon and it looks like a state id.
     *
     * @returns true when the field shows the datapoint symbol
     */
    private isStateIdValue(): boolean {
        const value = this.state.iconValue;
        if (!this.stateIdAllowed() || !value || !looksLikeStateId(value)) {
            return false;
        }
        return !this.state.icons.some(icon => icon.name === value);
    }

    /**
     * Takes the selected state id as the value of the field.
     *
     * @param id the selected id
     */
    private applyStateId(id: string): void {
        this.setState({
            showStateIdDialog: false,
            iconValue: id || null,
            inputValue: id,
            filteredIcons: this.filterIcons(this.state.icons, id),
        });
        void this.onChange(this.props.attr, id);
    }

    /**
     * The datapoint selection (SelectID of the admin).
     *
     * @returns the dialog or null while it is closed
     */
    private renderStateIdDialog(): React.JSX.Element | null {
        const theme = this.props.theme;
        const socket = this.props.oContext?.socket;
        if (!this.state.showStateIdDialog || !theme || !socket) {
            return null;
        }
        const current = this.isStateIdValue() ? (this.state.iconValue ?? '') : '';
        return (
            <SelectID
                socket={socket}
                selected={current}
                onOk={(selected: string | string[] | undefined): void => {
                    const id = Array.isArray(selected) ? selected[0] : selected;
                    if (id) {
                        this.applyStateId(id);
                    } else {
                        this.setState({ showStateIdDialog: false });
                    }
                }}
                onClose={() => this.setState({ showStateIdDialog: false })}
                filterFunc={(obj: ioBroker.Object): boolean => obj?.type === 'state'}
                dialogName="iconSelectStateId"
                theme={theme}
                themeType={this.props.oContext?.themeType ?? (theme.palette?.mode === 'dark' ? 'dark' : 'light')}
            />
        );
    }

    /**
     * Follow a value that was changed outside the field.
     *
     * The constructor reads the stored icon once. An editor that sets the icon itself - e.g. "apply selection"
     * of a trash page, which clears the icons of the slots it does not fill - would otherwise keep showing the
     * old icon, because the component only knows its own state.
     *
     * @param prevProps Props of the previous render
     */
    override componentDidUpdate(prevProps: IconSelectProps): void {
        const before = ConfigGeneric.getValue(prevProps.data, prevProps.attr);
        const now = ConfigGeneric.getValue(this.props.data, this.props.attr);
        if (before === now) {
            return;
        }
        // only follow a change of the stored value, never the text the user is typing
        const value = typeof now === 'string' ? now : '';
        if (value === this.state.iconValue || (!value && this.state.iconValue === null)) {
            return;
        }
        this.setState({
            iconValue: value || null,
            inputValue: value,
            filteredIcons: this.filterIcons(this.state.icons, value),
        });
    }

    /**
     * Filter icons based on input string.
     *
     * @param allIcons - full icon list
     * @param input - current input text
     */
    private filterIcons(
        allIcons: { name: string; base64: string }[],
        input: string,
    ): { name: string; base64: string }[] {
        const q = (input || '').toLowerCase();
        if (!q) {
            return allIcons.slice(0, 200);
        }
        return allIcons.filter(icon => icon.name.toLowerCase().includes(q)).slice(0, 200);
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        const icons = this.state.icons;
        const iconColor = isDarkTheme(this.props) ? '#ffffff' : '#000000';
        const stateIdAllowed = this.stateIdAllowed();
        const isStateId = this.isStateIdValue();
        const filteredIcons = stateIdAllowed
            ? [STATE_ID_OPTION, ...this.state.filteredIcons]
            : this.state.filteredIcons;

        return (
            <Grid
                container
                spacing={2}
            >
                <Grid size={12}>
                    <Autocomplete
                        options={filteredIcons}
                        // disable internal filtering: we provide a refreshed list on every input change
                        filterOptions={opts => opts}
                        getOptionLabel={option =>
                            typeof option === 'string'
                                ? option
                                : option.name === STATE_ID_OPTION_NAME
                                  ? ''
                                  : option.name
                        }
                        value={
                            // For known icons return the object; for free-text strings return the
                            // string itself (freeSolo); for empty return null.
                            icons.find(opt => opt.name === this.state.iconValue) ||
                            (this.state.iconValue && !icons.find(opt => opt.name === this.state.iconValue)
                                ? this.state.iconValue
                                : null)
                        }
                        inputValue={this.state.inputValue}
                        onInputChange={(_, newInputValue) => {
                            const newFilteredIcons = this.filterIcons(this.state.icons, newInputValue);
                            this.setState({
                                inputValue: newInputValue,
                                filteredIcons: newFilteredIcons,
                            });
                        }}
                        onChange={(_, newValue) => {
                            if (typeof newValue !== 'string' && newValue?.name === STATE_ID_OPTION_NAME) {
                                // "custom datapoint...": keep the value, open the selection
                                this.setState({
                                    showStateIdDialog: true,
                                    inputValue: this.state.iconValue ?? '',
                                    filteredIcons: this.filterIcons(this.state.icons, this.state.iconValue ?? ''),
                                });
                                return;
                            }
                            const newInput = newValue ? (typeof newValue === 'string' ? newValue : newValue.name) : '';
                            const newFilteredIcons = this.filterIcons(this.state.icons, newInput);
                            this.setState({
                                iconValue: newValue ? (typeof newValue === 'string' ? newValue : newValue.name) : null,
                                inputValue: newInput,
                                filteredIcons: newFilteredIcons,
                            });
                            void this.onChange(this.props.attr, newInput);
                        }}
                        renderOption={(props, option) =>
                            option.name === STATE_ID_OPTION_NAME ? (
                                <Box
                                    component="li"
                                    {...props}
                                    key={STATE_ID_OPTION_NAME}
                                >
                                    <DataObjectIcon sx={{ width: 24, height: 24, mr: 1, color: iconColor }} />
                                    <Typography sx={{ fontStyle: 'italic' }}>
                                        {I18n.t('iconSelect_customStateId')}
                                    </Typography>
                                </Box>
                            ) : (
                                <Box
                                    component="li"
                                    {...props}
                                >
                                    <span
                                        style={{
                                            display: 'inline-flex',
                                            width: 24,
                                            height: 24,
                                            marginRight: 8,
                                            color: iconColor,
                                        }}
                                        dangerouslySetInnerHTML={{
                                            __html: atob(
                                                option.base64.replace(/^data:image\/svg\+xml;base64,/, ''),
                                            ).replace(/<svg([^>]*)>/, '<svg$1 fill="currentColor">'),
                                        }}
                                    />
                                    <Typography>{option.name}</Typography>
                                </Box>
                            )
                        }
                        renderInput={params => {
                            const selectedIcon = icons.find(opt => opt.name === this.state.iconValue);
                            return (
                                <TextField
                                    {...params}
                                    label={this.getText(
                                        this.props.schema.label || this.props.attr || 'Symbol auswählen',
                                    )}
                                    slotProps={{
                                        ...params.slotProps,
                                        input: {
                                            ...params.slotProps.input,
                                            startAdornment: isStateId ? (
                                                // the value tooltip also offers "go to data point"
                                                <StateLinkTooltip
                                                    id={this.state.iconValue}
                                                    socket={this.props.oContext?.socket}
                                                    title={I18n.t('iconSelect_stateIdValue')}
                                                >
                                                    <DataObjectIcon
                                                        sx={{ width: 24, height: 24, mr: 1, color: iconColor }}
                                                    />
                                                </StateLinkTooltip>
                                            ) : selectedIcon ? (
                                                <span
                                                    style={{
                                                        display: 'inline-flex',
                                                        width: 24,
                                                        height: 24,
                                                        marginRight: 8,
                                                        color: iconColor,
                                                    }}
                                                    dangerouslySetInnerHTML={{
                                                        __html: atob(
                                                            selectedIcon.base64.replace(
                                                                /^data:image\/svg\+xml;base64,/,
                                                                '',
                                                            ),
                                                        ).replace(/<svg([^>]*)>/, '<svg$1 fill="currentColor">'),
                                                    }}
                                                />
                                            ) : null,
                                            endAdornment: isStateId ? (
                                                <>
                                                    <InputAdornment position="end">
                                                        <Tooltip title={I18n.t('iconSelect_selectStateId')}>
                                                            <IconButton
                                                                size="small"
                                                                onClick={() =>
                                                                    this.setState({ showStateIdDialog: true })
                                                                }
                                                            >
                                                                <MoreHorizIcon fontSize="small" />
                                                            </IconButton>
                                                        </Tooltip>
                                                    </InputAdornment>
                                                    {params.slotProps.input.endAdornment}
                                                </>
                                            ) : (
                                                params.slotProps.input.endAdornment
                                            ),
                                        },
                                    }}
                                    style={{ width: '100%' }}
                                />
                            );
                        }}
                        isOptionEqualToValue={(opt, val) => {
                            const vName = typeof val === 'string' ? val : val?.name;
                            return opt.name === vName;
                        }}
                        clearOnBlur={false}
                        freeSolo={true}
                        onBlur={() => {
                            const currentInput = this.state.inputValue;
                            if (currentInput !== (this.state.iconValue ?? '')) {
                                this.setState({
                                    iconValue: currentInput || null,
                                    filteredIcons: this.filterIcons(this.state.icons, currentInput),
                                });
                                void this.onChange(this.props.attr, currentInput);
                            }
                        }}
                        disableClearable={false}
                        style={{ width: '100%' }}
                    />
                    {this.renderStateIdDialog()}
                </Grid>
            </Grid>
        );
    }
}

export default IconSelect;
