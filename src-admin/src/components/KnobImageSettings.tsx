/**
 * The picture in the middle of the knob screensaver: weather picture of the favorite, none, an own one, or one that may
 * change and comes from an address or a state. An own picture is cut out and converted in the browser
 * (KnobImageDialog) and stored in the file storage of the instance, the adapter only delivers it. The other ones the
 * adapter fetches itself (src/lib/tools/knob-user-image.ts).
 */
import React from 'react';
import {
    Alert,
    Box,
    Button,
    FormControl,
    FormControlLabel,
    Radio,
    RadioGroup,
    TextField,
    Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import type { ConfigGenericProps } from '@iobroker/json-config';
import type { IobTheme, ThemeType } from '@iobroker/gui-components';
import {
    KNOB_IMAGE,
    isKnobImageSourceKind,
    isKnobOwnImageId,
    type KnobImageSetting,
    type KnobLargeImageId,
    type KnobOwnImageId,
} from '../../../src/lib/types/knob';
import {
    decodeKnobImage,
    knobImageFile,
    knobImageId,
    knobLargeImageId,
    shadeKnobPreview,
    type KnobOwnPicture,
} from '../knobImage';
import { EntitySelector } from './EntitySelector';
import { KnobImageDialog } from './KnobImageDialog';

interface KnobImageSettingsProps {
    /** missing = weather picture */
    value: KnobImageSetting | undefined;
    /** the own picture in the size of the analog clock, missing = an upload from before the analog clock */
    large?: KnobLargeImageId;
    /** address or state id of a picture the adapter fetches, '' = none yet */
    source: string;
    /** key of the text that says what is wrong with {@link source} */
    sourceError?: string;
    onSourceChange: (source: string) => void;
    /** `large` only comes with an own picture that was just stored */
    onChange: (value: KnobImageSetting | undefined, large?: KnobLargeImageId) => void;
    /** a panel of the screensaver shows the analog clock - it needs the large picture */
    analog?: boolean;
    getText: (key: string) => string;
    socket: ConfigGenericProps['oContext']['socket'];
    theme: IobTheme;
    themeType: ThemeType;
    /** `<adapter>.<instance>`, the file storage of the pictures */
    namespace: string;
    disabled?: boolean;
}

/** the stored own picture: its pixels, `missing` = no file or a damaged one, undefined = not read yet */
type StoredPicture = { id: KnobOwnImageId; pixels: Uint8ClampedArray<ArrayBuffer> | 'missing' };

interface KnobImageSettingsState {
    stored: StoredPicture | undefined;
    dialogOpen: boolean;
    /** why the picture could not be stored, '' = no error */
    error: string;
    saving: boolean;
}

/**
 * @param base64 content of a file
 * @returns its bytes, empty for an invalid text
 */
function bytesOfBase64(base64: string): Uint8Array {
    try {
        return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    } catch {
        return new Uint8Array(0);
    }
}

export class KnobImageSettings extends React.Component<KnobImageSettingsProps, KnobImageSettingsState> {
    private mounted = false;

    constructor(props: KnobImageSettingsProps) {
        super(props);
        this.state = { stored: undefined, dialogOpen: false, error: '', saving: false };
    }

    componentDidMount(): void {
        this.mounted = true;
        void this.loadStored();
    }

    componentDidUpdate(prevProps: KnobImageSettingsProps): void {
        if (prevProps.value !== this.props.value) {
            void this.loadStored();
        }
    }

    componentWillUnmount(): void {
        this.mounted = false;
    }

    /** reads the file of the chosen own picture for the preview */
    private async loadStored(): Promise<void> {
        const { value, socket, namespace } = this.props;
        if (!isKnobOwnImageId(value) || this.state.stored?.id === value) {
            return;
        }
        let pixels: StoredPicture['pixels'] = 'missing';
        try {
            const { file } = await socket.readFile(namespace, knobImageFile(value), true);
            pixels = decodeKnobImage(bytesOfBase64(file)) ?? 'missing';
            if (pixels !== 'missing') {
                shadeKnobPreview(pixels);
            }
        } catch {
            pixels = 'missing';
        }
        if (this.mounted && this.props.value === value) {
            this.setState({ stored: { id: value, pixels } });
        }
    }

    private handleModeChange = (_event: React.ChangeEvent<HTMLInputElement>, mode: string): void => {
        this.setState({ error: '' });
        if (mode === 'own') {
            // without a picture yet the choice only counts once one was stored
            if (!isKnobOwnImageId(this.props.value)) {
                this.setState({ dialogOpen: true });
            }
            return;
        }
        this.props.onChange(mode === 'none' || isKnobImageSourceKind(mode) ? mode : undefined);
    };

    private handleDialogClose = (): void => {
        this.setState({ dialogOpen: false });
    };

    /**
     * Stores the converted picture in both sizes and chooses it.
     *
     * @param picture content of the two files
     */
    private handlePicture = async (picture: KnobOwnPicture): Promise<void> => {
        const { socket, namespace, onChange, getText } = this.props;
        const id = knobImageId(picture.small);
        const large = knobLargeImageId(picture.large);
        this.setState({ dialogOpen: false, saving: true, error: '' });
        try {
            await socket.writeFile64(namespace, knobImageFile(id), picture.small.buffer);
            if (large) {
                await socket.writeFile64(namespace, knobImageFile(large), picture.large.buffer);
            }
        } catch (e) {
            if (this.mounted) {
                this.setState({ saving: false, error: `${getText('knob_image_saveFailed')} ${String(e)}` });
            }
            return;
        }
        if (this.mounted) {
            // another file may stand behind the same choice: read it again
            this.setState({ saving: false, stored: undefined }, () => {
                onChange(id, large);
                void this.loadStored();
            });
        }
    };

    /**
     * Draws the stored picture.
     *
     * @param canvas the preview, null while it is unmounted
     */
    private drawStored = (canvas: HTMLCanvasElement | null): void => {
        const pixels = this.state.stored?.pixels;
        if (canvas && pixels && pixels !== 'missing') {
            canvas.getContext('2d')?.putImageData(new ImageData(pixels, KNOB_IMAGE.width, KNOB_IMAGE.height), 0, 0);
        }
    };

    /** address or state of a picture the adapter fetches */
    private renderSource(): React.JSX.Element | null {
        const { value, source, sourceError, onSourceChange, getText, socket, theme, themeType, disabled } = this.props;
        if (!isKnobImageSourceKind(value)) {
            return null;
        }
        return (
            <Box
                sx={{ mt: 1 }}
                data-knob="image-source"
            >
                {value === 'url' ? (
                    <TextField
                        fullWidth
                        variant="standard"
                        label={getText('knob_image_urlLabel')}
                        value={source}
                        onChange={event => onSourceChange(event.target.value)}
                        placeholder="http://192.168.1.20/snapshot.jpg"
                        helperText={getText('knob_image_urlHint')}
                        disabled={disabled}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                ) : (
                    <EntitySelector
                        label={getText('knob_image_stateLabel')}
                        value={source}
                        onChange={onSourceChange}
                        socket={socket}
                        theme={theme}
                        themeType={themeType}
                        dialogName="selectKnobImageState"
                        helperText={getText('knob_image_stateHint')}
                        disabled={disabled}
                    />
                )}
                {sourceError && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                        data-knob="image-source-error"
                    >
                        {getText(sourceError)}
                    </Alert>
                )}
            </Box>
        );
    }

    render(): React.JSX.Element {
        const { value, large, analog, getText, disabled } = this.props;
        const { stored, dialogOpen, error, saving } = this.state;
        const own = isKnobOwnImageId(value);
        const current = own && stored?.id === value ? stored : undefined;
        return (
            <Box
                sx={{ flex: '1 1 260px', minWidth: 240, maxWidth: 380 }}
                data-knob="image"
            >
                <Typography
                    variant="subtitle1"
                    sx={{ mb: 1 }}
                >
                    {getText('knob_image')}
                </Typography>
                <FormControl disabled={disabled || saving}>
                    <RadioGroup
                        value={own ? 'own' : (value ?? 'auto')}
                        onChange={this.handleModeChange}
                    >
                        <FormControlLabel
                            value="auto"
                            control={<Radio size="small" />}
                            label={getText('knob_image_auto')}
                        />
                        <FormControlLabel
                            value="none"
                            control={<Radio size="small" />}
                            label={getText('knob_image_none')}
                        />
                        <FormControlLabel
                            value="own"
                            control={<Radio size="small" />}
                            label={getText('knob_image_own')}
                        />
                        <FormControlLabel
                            value="url"
                            control={<Radio size="small" />}
                            label={getText('knob_image_url')}
                        />
                        <FormControlLabel
                            value="state"
                            control={<Radio size="small" />}
                            label={getText('knob_image_state')}
                        />
                    </RadioGroup>
                </FormControl>
                {this.renderSource()}
                {own && (
                    <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                        {current && current.pixels !== 'missing' && (
                            <canvas
                                key={current.id}
                                ref={this.drawStored}
                                width={KNOB_IMAGE.width}
                                height={KNOB_IMAGE.height}
                                style={{ backgroundColor: '#000', borderRadius: 4 }}
                            />
                        )}
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={<UploadFileIcon />}
                            disabled={disabled || saving}
                            onClick={() => this.setState({ dialogOpen: true, error: '' })}
                        >
                            {getText('knob_image_change')}
                        </Button>
                    </Box>
                )}
                {current?.pixels === 'missing' && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {getText('knob_image_missing')}
                    </Alert>
                )}
                {own && analog && !large && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                        data-knob="image-large-missing"
                    >
                        {getText('knob_image_largeMissing')}
                    </Alert>
                )}
                {error && (
                    <Alert
                        severity="error"
                        sx={{ mt: 1 }}
                        onClose={() => this.setState({ error: '' })}
                    >
                        {error}
                    </Alert>
                )}
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1 }}
                >
                    {getText(isKnobImageSourceKind(value) ? 'knob_image_sourceHint' : 'knob_image_hint')}
                </Typography>
                <KnobImageDialog
                    open={dialogOpen}
                    onClose={this.handleDialogClose}
                    onApply={picture => void this.handlePicture(picture)}
                    getText={getText}
                />
            </Box>
        );
    }
}
