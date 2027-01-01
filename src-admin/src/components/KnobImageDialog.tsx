/**
 * Dialog that turns any picture the browser can read into a picture for the middle of the knob screensaver: choose a
 * file, drag and zoom it, the preview darkens what the ring hides. The result are the finished files: the picture of
 * the ring (KNOB_IMAGE) and, around the same center, the square one of the analog clock (KNOB_IMAGE_LARGE).
 */
import React from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Slider,
    Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { KNOB_IMAGE, KNOB_IMAGE_FORMATS, type KnobImageSize } from '../../../src/lib/types/knob';
import {
    KNOB_CROP_DEFAULT,
    KNOB_CROP_MAX_ZOOM,
    encodeKnobImage,
    knobCropMoved,
    knobCropRect,
    shadeKnobPreview,
    type KnobCrop,
    type KnobOwnPicture,
} from '../knobImage';

/** enlargement of the preview */
const PREVIEW_SCALE = 2;

interface KnobImageDialogProps {
    open: boolean;
    onClose: () => void;
    /** the finished files, for the ring and for the analog clock */
    onApply: (picture: KnobOwnPicture) => void;
    getText: (key: string) => string;
}

interface KnobImageDialogState {
    picture: HTMLImageElement | null;
    crop: KnobCrop;
    /** the chosen file is no picture the browser can read */
    failed: boolean;
}

export class KnobImageDialog extends React.Component<KnobImageDialogProps, KnobImageDialogState> {
    private canvas: HTMLCanvasElement | null = null;
    /** pointer position of the last move while the picture is dragged */
    private drag: { x: number; y: number } | null = null;
    /** counts the chosen files: a picture that is ready after another one was chosen is dropped */
    private loadRun = 0;

    constructor(props: KnobImageDialogProps) {
        super(props);
        this.state = { picture: null, crop: { ...KNOB_CROP_DEFAULT }, failed: false };
    }

    componentDidUpdate(prevProps: KnobImageDialogProps): void {
        if (this.props.open && !prevProps.open) {
            this.loadRun++;
            this.setState({ picture: null, crop: { ...KNOB_CROP_DEFAULT }, failed: false });
        }
        this.drawPreview();
    }

    componentWillUnmount(): void {
        this.loadRun++;
    }

    private handleFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        // the same file can be selected again
        event.target.value = '';
        if (!file) {
            return;
        }
        const run = ++this.loadRun;
        const url = URL.createObjectURL(file);
        const picture = new Image();
        const finish = (ok: boolean): void => {
            URL.revokeObjectURL(url);
            if (run === this.loadRun) {
                this.setState({ picture: ok ? picture : null, crop: { ...KNOB_CROP_DEFAULT }, failed: !ok });
            }
        };
        // an SVG without a size has none to cut from
        picture.onload = (): void => finish(picture.naturalWidth > 0 && picture.naturalHeight > 0);
        picture.onerror = (): void => finish(false);
        picture.src = url;
    };

    /**
     * The chosen part in the size of a picture file.
     *
     * @param size `small` = field of the ring, `large` = the square of the analog clock around the same center
     * @returns the pixels, undefined without a picture
     */
    private pixels(size: KnobImageSize = 'small'): ImageData | undefined {
        const format = KNOB_IMAGE_FORMATS[size];
        const { picture, crop } = this.state;
        if (!picture) {
            return undefined;
        }
        const canvas = document.createElement('canvas');
        canvas.width = format.width;
        canvas.height = format.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
            return undefined;
        }
        // transparent parts of the picture become black
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingQuality = 'high';
        const rect = knobCropRect(picture.naturalWidth, picture.naturalHeight, crop, format);
        context.drawImage(picture, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
        return context.getImageData(0, 0, canvas.width, canvas.height);
    }

    private setCanvas = (canvas: HTMLCanvasElement | null): void => {
        this.canvas = canvas;
        this.drawPreview();
    };

    private drawPreview(): void {
        const image = this.canvas ? this.pixels() : undefined;
        if (image) {
            shadeKnobPreview(image.data);
            this.canvas?.getContext('2d')?.putImageData(image, 0, 0);
        }
    }

    private handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>): void => {
        event.currentTarget.setPointerCapture(event.pointerId);
        this.drag = { x: event.clientX, y: event.clientY };
    };

    private handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>): void => {
        const from = this.drag;
        if (!from) {
            return;
        }
        // the preview may be smaller than its nominal size on a narrow screen
        const scale = event.currentTarget.getBoundingClientRect().width / KNOB_IMAGE.width || PREVIEW_SCALE;
        const dx = (event.clientX - from.x) / scale;
        const dy = (event.clientY - from.y) / scale;
        this.drag = { x: event.clientX, y: event.clientY };
        this.setState(({ picture, crop }) =>
            picture ? { crop: knobCropMoved(picture.naturalWidth, picture.naturalHeight, crop, dx, dy) } : null,
        );
    };

    private handlePointerUp = (): void => {
        this.drag = null;
    };

    private handleZoom = (_event: Event, value: number | number[]): void => {
        const zoom = Array.isArray(value) ? value[0] : value;
        this.setState(prev => ({ crop: { ...prev.crop, zoom } }));
    };

    private handleApply = (): void => {
        const small = this.pixels('small');
        const large = this.pixels('large');
        if (small && large) {
            this.props.onApply({
                small: encodeKnobImage(small.data, 'small'),
                large: encodeKnobImage(large.data, 'large'),
            });
        }
    };

    render(): React.JSX.Element {
        const { open, onClose, getText } = this.props;
        const { picture, crop, failed } = this.state;
        return (
            <Dialog
                open={open}
                onClose={onClose}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>{getText('knob_image_dialogTitle')}</DialogTitle>
                <DialogContent dividers>
                    <Button
                        component="label"
                        variant="outlined"
                        startIcon={<UploadFileIcon />}
                    >
                        {getText('knob_image_selectFile')}
                        <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={this.handleFile}
                        />
                    </Button>
                    {failed && (
                        <Alert
                            severity="error"
                            sx={{ mt: 2 }}
                        >
                            {getText('knob_image_unreadable')}
                        </Alert>
                    )}
                    {picture && (
                        <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <canvas
                                ref={this.setCanvas}
                                width={KNOB_IMAGE.width}
                                height={KNOB_IMAGE.height}
                                style={{
                                    width: KNOB_IMAGE.width * PREVIEW_SCALE,
                                    maxWidth: '100%',
                                    cursor: 'move',
                                    touchAction: 'none',
                                    borderRadius: 4,
                                }}
                                onPointerDown={this.handlePointerDown}
                                onPointerMove={this.handlePointerMove}
                                onPointerUp={this.handlePointerUp}
                                onPointerCancel={this.handlePointerUp}
                            />
                            <Box sx={{ width: '100%', px: 1, mt: 1 }}>
                                <Typography variant="caption">{getText('knob_image_zoom')}</Typography>
                                <Slider
                                    size="small"
                                    min={1}
                                    max={KNOB_CROP_MAX_ZOOM}
                                    step={0.05}
                                    value={crop.zoom}
                                    onChange={this.handleZoom}
                                    aria-label={getText('knob_image_zoom')}
                                />
                            </Box>
                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                {getText('knob_image_cropHint')}
                            </Typography>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>{getText('Cancel1')}</Button>
                    <Button
                        variant="contained"
                        disabled={!picture}
                        onClick={this.handleApply}
                    >
                        {getText('screensaver_apply')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }
}
