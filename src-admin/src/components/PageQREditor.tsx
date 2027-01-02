import React from 'react';
import {
    Box,
    TextField,
    FormControl,
    FormLabel,
    FormControlLabel,
    RadioGroup,
    Radio,
    Checkbox,
    InputLabel,
    Select,
    MenuItem,
    IconButton,
    InputAdornment,
    FormHelperText,
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { EntitySelector } from './EntitySelector';
import { CredentialSelect } from './CredentialSelect';
import { DocHelp } from './DocHelp';
import { type QREntry, ADAPTER_NAME, isMainPageEntry } from '../../../src/lib/types/adminShareConfig';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { CardTypeBadge } from './CardTypeBadge';
import { PageHeadlineField } from './PageHeadlineField';

export interface PageQREditorProps {
    entry: QREntry;
    onEntryChange: (updated: QREntry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: any;
}

interface PageQREditorState extends ConfigGenericState {
    showPassword: boolean;
    alive: boolean;
}

export class PageQREditor extends ConfigGeneric<ConfigGenericProps & PageQREditorProps, PageQREditorState> {
    constructor(props: ConfigGenericProps & PageQREditorProps) {
        super(props);
        this.state = {
            ...this.state,
            showPassword: false,
            alive: false,
        };
    }

    componentWillUnmount(): void {
        // Unsubscribe from alive state changes
        const instance = this.props.oContext.instance ?? '0';
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
            this.onAliveChanged,
        );
    }

    async componentDidMount(): Promise<void> {
        // Get initial alive state and subscribe to changes
        const instance = this.props.oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;

        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            this.setState({ alive: isAlive });

            // Subscribe to alive state changes
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PageQREditor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
    }

    // Callback for alive state changes
    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            console.log('[PageQREditor] Alive state changed:', { wasAlive, isAlive });
            this.setState({ alive: isAlive });
        }
    };

    getText(key: string): string {
        return this.props.getText(key);
    }

    private handleFieldChange(field: string, value: any): void {
        const updated = { ...this.props.entry, [field]: value };
        this.props.onEntryChange(updated);
    }

    /**
     * `~` separates the fields of a panel message, the adapter replaces it by `-` - the code is wrong then
     *
     * @param value content of the field
     * @returns hint below the field, undefined without a `~`
     */
    private getTildeHint(value: string | undefined): string | undefined {
        return value?.includes('~') ? this.getText('qr_tilde_hint') : undefined;
    }

    render(): React.JSX.Element {
        const { entry, oContext, theme } = this.props;
        const contentHint = this.getTildeHint(entry.ssidUrlTel);
        // with a central credential the field is locked and its content not used
        const passwordHint = entry.qrCredentialId ? undefined : this.getTildeHint(entry.qrPass);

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

                {/* QR Type Selection */}
                <Box sx={{ mb: 2 }}>
                    <FormControl
                        component="fieldset"
                        disabled={!this.state.alive}
                    >
                        <FormLabel component="legend">
                            {this.getText('qr_type')}
                            <DocHelp topic="pages1.qrType" />
                        </FormLabel>
                        <RadioGroup
                            row
                            value={entry.selType ?? 0}
                            onChange={e => {
                                const value = parseInt(e.target.value, 10);
                                this.handleFieldChange('selType', value);
                            }}
                        >
                            <FormControlLabel
                                value={0}
                                control={<Radio />}
                                label={this.getText('qr_type_free')}
                            />
                            <FormControlLabel
                                value={1}
                                control={<Radio />}
                                label={this.getText('qr_type_wifi')}
                            />
                            <FormControlLabel
                                value={2}
                                control={<Radio />}
                                label={this.getText('qr_type_url')}
                            />
                            <FormControlLabel
                                value={3}
                                control={<Radio />}
                                label={this.getText('qr_type_tel')}
                            />
                        </RadioGroup>
                    </FormControl>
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
                    labelExtra={<DocHelp topic="pages1.qrContent" />}
                    disabled={!this.state.alive}
                />

                {/* SSID/URL/TEL field */}
                <TextField
                    fullWidth
                    variant="standard"
                    type="text"
                    autoComplete="off"
                    label={(() => {
                        switch (entry.selType) {
                            case 0:
                                return this.getText('qr_content_free');
                            case 1:
                                return this.getText('qr_content_wifi');
                            case 2:
                                return this.getText('qr_content_url');
                            case 3:
                                return this.getText('qr_content_tel');
                            default:
                                return this.getText('qr_content');
                        }
                    })()}
                    value={entry.ssidUrlTel ?? ''}
                    onChange={e => {
                        this.handleFieldChange('ssidUrlTel', e.target.value);
                    }}
                    helperText={contentHint}
                    slotProps={{
                        formHelperText: { sx: { color: 'warning.main' } },
                        input: {
                            sx: { backgroundColor: 'transparent', px: 1 },
                            endAdornment: (
                                <InputAdornment position="end">
                                    <DocHelp topic="pages1.qrContent" />
                                </InputAdornment>
                            ),
                        },
                    }}
                    sx={{ mb: 2 }}
                    disabled={!this.state.alive}
                />

                {/* WiFi-specific fields */}
                {entry.selType === 1 && (
                    <Box sx={{ mb: 2 }}>
                        {/* WLAN Type */}
                        <Box sx={{ display: 'flex', alignItems: 'flex-end', mb: 2 }}>
                            <FormControl
                                variant="standard"
                                sx={{ minWidth: 240 }}
                                disabled={!this.state.alive}
                            >
                                <InputLabel>{this.getText('qr_wlan_type')}</InputLabel>
                                <Select
                                    value={entry.wlantype ?? 'WPA2'}
                                    onChange={e => {
                                        const v = e.target.value;
                                        this.handleFieldChange('wlantype', v);
                                    }}
                                >
                                    <MenuItem value="nopass">No Password</MenuItem>
                                    <MenuItem value="WPA">WPA</MenuItem>
                                    <MenuItem value="WPA2">WPA2</MenuItem>
                                    <MenuItem value="WPA3">WPA3</MenuItem>
                                    <MenuItem value="WEP">WEP</MenuItem>
                                </Select>
                            </FormControl>
                            <DocHelp
                                topic="pages1.qrWifiEncryption"
                                sx={{ mb: 0.5 }}
                            />
                        </Box>

                        {/* Central credential: the adapter reads the password from it, the entry only stores the id */}
                        {entry.wlantype !== 'nopass' && (
                            <Box sx={{ mb: 2, display: 'flex', alignItems: 'flex-start' }}>
                                <CredentialSelect
                                    socket={oContext.socket}
                                    label={this.getText('credential_qr')}
                                    getText={key => this.getText(key)}
                                    value={entry.qrCredentialId ?? ''}
                                    onChange={id => {
                                        this.handleFieldChange('qrCredentialId', id);
                                    }}
                                    disabled={!this.state.alive}
                                    sx={{ minWidth: 240, maxWidth: 600 }}
                                />
                                <DocHelp
                                    topic="pages1.qrCredential"
                                    sx={{ mt: 2.5 }}
                                />
                            </Box>
                        )}

                        {/* Password field - locked while a credential is selected */}
                        {entry.wlantype !== 'nopass' && (
                            <TextField
                                fullWidth
                                variant="standard"
                                type={this.state.showPassword ? 'text' : 'password'}
                                label={this.getText('qr_password')}
                                value={entry.qrPass ?? ''}
                                onChange={e => {
                                    this.handleFieldChange('qrPass', e.target.value);
                                }}
                                helperText={passwordHint}
                                slotProps={{
                                    formHelperText: { sx: { color: 'warning.main' } },
                                    input: {
                                        sx: { backgroundColor: 'transparent', px: 1 },
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <DocHelp
                                                    topic="pages1.qrWifiPassword"
                                                    sx={{ mr: 1 }}
                                                />
                                                <IconButton
                                                    aria-label="toggle password visibility"
                                                    onClick={() => {
                                                        this.setState({ showPassword: !this.state.showPassword });
                                                    }}
                                                    edge="end"
                                                >
                                                    {this.state.showPassword ? <VisibilityOff /> : <Visibility />}
                                                </IconButton>
                                            </InputAdornment>
                                        ),
                                    },
                                }}
                                sx={{ mb: 2 }}
                                disabled={!this.state.alive || !!entry.qrCredentialId}
                            />
                        )}

                        {/* Hidden checkboxes */}
                        <Box sx={{ display: 'flex', gap: 2 }}>
                            <Box>
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={!!entry.wlanhidden}
                                            onChange={(_e, checked) => {
                                                this.handleFieldChange('wlanhidden', checked);
                                            }}
                                        />
                                    }
                                    label={this.getText('qr_wlan_hidden')}
                                    disabled={!this.state.alive}
                                />
                                <DocHelp
                                    topic="pages1.qrWifiHidden"
                                    sx={{ ml: -1 }}
                                />
                            </Box>
                            <Box>
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={!!entry.pwdhidden}
                                            onChange={(_e, checked) => {
                                                this.handleFieldChange('pwdhidden', checked);
                                            }}
                                        />
                                    }
                                    label={this.getText('qr_pwd_hidden')}
                                    disabled={!this.state.alive}
                                />
                                <DocHelp
                                    topic="pages1.qrPwdHidden"
                                    sx={{ ml: -1 }}
                                />
                                {/* the checkbox only clears the text line on the panel, the code keeps the password */}
                                <FormHelperText sx={{ mt: -0.5 }}>{this.getText('qr_pwd_hidden_hint')}</FormHelperText>
                            </Box>
                        </Box>

                        {/* Set State field */}
                        <Box sx={{ mb: 2, display: 'flex', alignItems: 'flex-start' }}>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <EntitySelector
                                    label={this.getText('qr_set_state')}
                                    value={entry.setState ?? undefined}
                                    onChange={(v: string) => {
                                        this.handleFieldChange('setState', v);
                                    }}
                                    socket={oContext.socket}
                                    theme={theme}
                                    themeType={theme?.palette?.mode || 'light'}
                                    dialogName="selectState"
                                    filterFunc={(obj: ioBroker.Object) => {
                                        return !!(
                                            obj &&
                                            obj.type === 'state' &&
                                            obj.common &&
                                            obj.common.type === 'boolean' &&
                                            obj.common.write &&
                                            obj.common.read
                                        );
                                    }}
                                    disabled={!this.state.alive}
                                />
                            </Box>
                            <DocHelp topic="pages1.qrSwitch" />
                        </Box>
                    </Box>
                )}

                {/* REMOVED: Common fields (hidden, alwaysOn) - now in NavigationAssignmentPanel */}
            </Box>
        );
    }
}
