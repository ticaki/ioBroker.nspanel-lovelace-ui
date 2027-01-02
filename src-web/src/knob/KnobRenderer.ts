/**
 * Draws the state of the {@link KnobEngine} on a canvas of 240 x 240 px, the resolution of the display: metal track,
 * rim, picture, ring, popups. Geometry, sizes and colors are the ones of the firmware.
 */
import { ALARM_GROUND, alarmColor, alarmFlash, alarmMark, drawAlarm, drawAlarmLatch } from './alarmDrawing';
import { glyphToName, iconPath } from '../icons/iconData';
import placeholdersUrl from './assets/placeholders.webp';
import startFramesUrl from './assets/start-frames.webp';
import startUrl from './assets/start.webp';
import {
    COLORS,
    css,
    dominantColor,
    ensureContrast,
    hex,
    luminance,
    markColor,
    mixColor,
    onMetal,
    pureHue,
    type RGB,
    rimColor,
    sameColor,
    type WeightedColor,
    withLuminance,
} from './colors';
import {
    KNOB_IMAGE_COVER,
    KNOB_DAY_TEXTS,
    KNOB_LIST_NO_WRAP_ENTRIES,
    KNOB_MEDIA_ICON_NAMES,
    type KnobImageSize,
    knobMediaTime,
    type KnobText,
} from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import {
    DIAL,
    DIAL_FIELDS,
    type DialTones,
    dialPicture,
    dodge,
    HANDS,
    measureDial,
    paintDial,
    pictureInk,
} from './dial';
import { type KnobEngine, lampColor, type LampOption, whiteTone } from './KnobEngine';
import {
    accentColor,
    isIconGlyph,
    isOn,
    isToggle,
    KNOB_PLACEHOLDERS,
    type KnobItem,
    listValue,
    type KnobNews,
    type KnobNote,
    type KnobNoteButton,
    tenthsText,
} from './messages';
import { chartColor, drawChart } from './chartDrawing';
import { LIST_HEAD, type ListRow, type ListScene } from './list';
import { drawEllipse, drawListHead, drawListHint, drawRoller, LIST_HEAD_TEXT } from './listDrawing';
import { MEDIA } from './media';
import { type KnobPopup, SelectPopup } from './popups';
import {
    centerAlpha,
    clamp,
    CLOSED_MAX,
    labelAlpha,
    RING,
    type RingMode,
    ringPlace,
    ringSpots,
    smooth,
} from './motion';
import { drawQrCode, drawQrInfo } from './qrDrawing';
import { isSideArrow, navigationTarget, secondTargetColor } from './navigation';
import {
    ARCH_LINE,
    archGround,
    archTone,
    drawArchMenu,
    drawMenu,
    drawPopup,
    hasArch,
    maskArch,
    type MenuOption,
    popupColor,
} from './popupDrawing';
import {
    buildArchLine,
    buildMount,
    buildSafe,
    type Mount,
    neutralPicture,
    paintRim,
    paintRimArc,
    preparePicture,
    PICTURE,
    type PixelLayer,
    type PreparedPicture,
    type RimList,
    type RimMark,
    type RimRun,
    type RimTab,
    SIZE,
} from './mount';
import {
    circleWidth,
    cssFont,
    FIELD_FLAT,
    FIELD_RADIUS,
    fieldWidth,
    type FontSize,
    labelBig,
    labelParts,
    labelSmall,
    underNews,
    MESSAGE_FONT,
    MESSAGE_RADIUS,
    type NewsPage,
    ringFields,
    type RingLabel,
    type TextMeasure,
    wrapText,
} from './text';

type Context = CanvasRenderingContext2D;

/** radius of the scales and half their angle */
const ARC_RADIUS = 93;
const LAMP_LIMIT = 135;
const HEAT_LIMIT = 126;
const WHEEL_RADIUS = 98;
/** the page behind the page selection */
const PAGE_DAMPING = 0.5;
/** the start picture: frames per loop, rows that move, seconds per loop */
const START_FRAMES = 12;
const START_ROWS = 120;
const START_LOOP = 2.4;

/** the only texts of the knob the adapter does not send, the ones of the firmware */
const READY_TEXT = {
    de: ['Verbunden!', 'Warmdrehen …', "Los geht's!"],
    en: ['Connected!', 'Warming up …', "Let's go!"],
} as const;

const LAMP_OPTIONS: Readonly<Record<LampOption, { icon: string; bottom: RGB; top?: RGB }>> = {
    brightness: { icon: 'brightness-6', bottom: COLORS.yellow },
    power: { icon: 'power', bottom: COLORS.white },
    white: { icon: 'thermometer-lines', bottom: COLORS.orange, top: hex(0xa9ccff) },
    color: { icon: 'palette', bottom: hex(0xff7ac8), top: hex(0x7fb4ff) },
    close: { icon: 'close', bottom: COLORS.gray },
};

/** a canvas for a square of `size` pixels; drawing uses the coordinates of the display, 240 x 240 */
function layer(size: number): Context {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return context(canvas);
}

/** the context of a canvas in the coordinates of the display */
function context(canvas: HTMLCanvasElement): Context {
    const g = canvas.getContext('2d');
    if (!g) {
        throw new Error('no 2d canvas');
    }
    g.setTransform(canvas.width / SIZE, 0, 0, canvas.height / SIZE, 0, 0);
    g.imageSmoothingQuality = 'high';
    return g;
}

/** the ground of the analog clock for one picture */
interface DialGround {
    key: string;
    tones: DialTones;
    /** RGBA of the display, 240 x 240: what the contrast of a text on the picture is measured in */
    ground: Uint8ClampedArray;
    layer: Context;
}

/** a layer with calculated pixels */
function pixelLayer({ size, data }: PixelLayer): Context {
    const g = layer(size);
    g.putImageData(new ImageData(data, size, size), 0, 0);
    return g;
}

function copy(to: Context, from: Context, alpha = 1): void {
    if (alpha <= 0) {
        return;
    }
    to.globalAlpha = Math.min(1, alpha);
    to.drawImage(from.canvas, 0, 0, SIZE, SIZE);
    to.globalAlpha = 1;
}

/** degrees with 0 at the top as the angle of the canvas */
function rad(degrees: number): number {
    return ((degrees - 90) * Math.PI) / 180;
}

function onCircle(degrees: number, radius: number): { x: number; y: number } {
    return { x: 120 + radius * Math.cos(rad(degrees)), y: 120 + radius * Math.sin(rad(degrees)) };
}

function picture(url: string, onLoad: () => void): HTMLImageElement {
    const image = new Image();
    image.onload = onLoad;
    image.src = url;
    return image;
}

function isLoaded(image: HTMLImageElement): boolean {
    return image.complete && image.naturalWidth > 0;
}

/** what differs between the bright page, the dimmed one and the moment it is drawn */
interface View {
    pos: number;
    speed: number;
    /** entry at the top */
    top: number;
    /** opacity of the text in the middle */
    rest: number;
    focus: number;
    /** 1 = there, 0 = gone in the change of the scene */
    seen: number;
    /** 1 = moved outwards in the change of the scene */
    out: number;
    /** input feedback is drawn */
    live: boolean;
    showList: number;
}

/** measures with a canvas, the widths are kept until the fonts change */
export class CanvasMeasure {
    private readonly g: Context;
    private cache = new Map<string, number>();

    constructor() {
        this.g = layer(1);
        this.g.setTransform(1, 0, 0, 1, 0, 0);
    }

    readonly width: TextMeasure = (text, size) => {
        const key = `${size}${text}`;
        let width = this.cache.get(key);
        if (width === undefined) {
            this.g.font = cssFont(size);
            width = Math.ceil(this.g.measureText(text).width - 0.01);
            if (this.cache.size > 5000) {
                this.cache.clear();
            }
            this.cache.set(key, width);
        }
        return width;
    };

    clear(): void {
        this.cache.clear();
    }
}

export class KnobRenderer {
    private readonly target: Context;
    private readonly measure: TextMeasure;
    private readonly mount: Mount;
    private readonly paths = new Map<string, Path2D | null>();

    private readonly metal: Context;
    private readonly shine: Context;
    private readonly shade: Context;
    private readonly shadow: Context;
    private readonly joint: Context;
    /** the joint in its color */
    private readonly jointColored: Context;
    private jointKey = '';
    private readonly rimLayer: Context;
    private readonly rimImage: ImageData;
    private readonly pictureLayer: HTMLCanvasElement;
    private readonly softLayer = layer(Math.round(SIZE * 0.7));

    /** the scene without arrows and heading, as it was shown last */
    private readonly pageLayer: Context;
    /** the picture before, to be faded out */
    private readonly oldLayer: Context;
    private readonly dampedLayer: Context;
    /** what an overlay covers, the overlay, its last picture */
    private readonly underLayer: Context;
    private readonly overLayer: Context;
    private readonly crossLayer: Context;
    /** message without its buttons, the section before */
    private readonly noteLayer: Context;
    private readonly noteOldLayer: Context;
    private readonly newsLayer: Context;
    private readonly archLayer: Context;
    /** the line of the arch that runs on to the rim and what is below it */
    private readonly archLine: { line: Context; under: Context } | undefined;
    private newsKey = '';
    /** what stands still on the alarm page, calculated when the first one is shown */
    private safe: HTMLCanvasElement | undefined;

    private readonly startImage: HTMLImageElement;
    private readonly startFrames: HTMLImageElement;
    private readonly placeholders: HTMLImageElement;

    /** counts everything outside of the engine that changes the picture: fonts, images */
    private version = 0;
    private lastSignature = '';
    /** the page is drawn without the texts that come on top after the mixing, see `thermoLabels` and `mediaLabels` */
    private plainLabels = false;
    /** the ring is drawn as the ground of a headline: entries below its heading and text are left out */
    private newsClear = false;
    private serials = { fade: 0, cross: 0, text: 0, overlay: 0, snap: -1 };

    private rim: RGB = COLORS.metal;
    private field: RGB = COLORS.metal;
    /** the rim of the scene before while the scene changes */
    private oldRim: RGB = COLORS.metal;
    private popup: RGB = COLORS.metal;
    private popupOpen = false;

    private raw: Uint8ClampedArray | undefined;
    /** the picture of the analog clock, 197 x 197 */
    private large: Uint8ClampedArray | undefined;
    private largeSerial = 0;
    private dial: DialGround | undefined;
    private neutralKey = '';
    private favoritPicture: PreparedPicture;
    /** the cover of the media page, 112 x 112, and its most frequent color */
    private cover: { layer: HTMLCanvasElement; color: RGB } | undefined;

    /** lines on the start screen after a press: label and value */
    info: readonly (readonly [string, string])[] = [];

    /**
     * @param canvas the visible canvas, square, with any number of pixels
     * @param measure widths of texts
     */
    constructor(canvas: HTMLCanvasElement, measure: TextMeasure) {
        const size = canvas.width;
        this.target = context(canvas);
        this.measure = measure;
        this.mount = buildMount(size);
        this.metal = pixelLayer(this.mount.metal);
        this.shine = pixelLayer(this.mount.shine);
        this.shade = pixelLayer(this.mount.shade);
        this.shadow = pixelLayer(this.mount.shadow);
        this.joint = pixelLayer(this.mount.joint);
        this.jointColored = layer(size);
        this.rimLayer = layer(this.mount.rimSize);
        this.rimImage = new ImageData(this.mount.rimSize, this.mount.rimSize);
        this.pictureLayer = document.createElement('canvas');
        this.pictureLayer.width = PICTURE.width;
        this.pictureLayer.height = PICTURE.height;
        this.pageLayer = layer(size);
        this.oldLayer = layer(size);
        this.dampedLayer = layer(size);
        this.underLayer = layer(size);
        this.overLayer = layer(size);
        this.crossLayer = layer(size);
        this.noteLayer = layer(size);
        this.noteOldLayer = layer(size);
        this.newsLayer = layer(size);
        this.archLayer = layer(size);
        if (ARCH_LINE !== 0) {
            const { line, under } = buildArchLine(size, ARCH_LINE);
            this.archLine = { line: pixelLayer(line), under: pixelLayer(under) };
        }
        this.favoritPicture = this.takePicture(neutralPicture(hex(0x6f8fb0)));
        const loaded = (): void => this.invalidate();
        this.startImage = picture(startUrl, loaded);
        this.startFrames = picture(startFramesUrl, loaded);
        this.placeholders = picture(placeholdersUrl, loaded);
    }

    private takePicture(raw: Uint8ClampedArray): PreparedPicture {
        const prepared = preparePicture(raw);
        const image = new ImageData(prepared.data, PICTURE.width, PICTURE.height);
        this.pictureLayer.getContext('2d')?.putImageData(image, 0, 0);
        return prepared;
    }

    /** something outside of the engine changed: fonts, icons, pictures */
    invalidate(): void {
        this.version++;
        this.newsKey = '';
    }

    /**
     * The picture of the favorit.
     *
     * @param picture RGBA of the picture, undefined = none
     * @param size `small` = the field of the ring, `large` = the analog clock; a picture of the other screensaver
     *   counts as none
     */
    setPicture(picture: Uint8ClampedArray | undefined, size: KnobImageSize = 'small'): void {
        const raw = size === 'small' ? picture : undefined;
        this.raw = raw;
        this.large = size === 'large' ? picture : undefined;
        this.largeSerial++;
        this.neutralKey = '';
        if (raw) {
            this.favoritPicture = this.takePicture(raw);
        }
        this.invalidate();
    }

    /**
     * The cover of the media page.
     *
     * @param picture RGBA of the picture, 112 x 112; undefined = none, the page shows a circle with an icon
     */
    setCover(picture: Uint8ClampedArray | undefined): void {
        const { width, height } = KNOB_IMAGE_COVER;
        if (!picture || picture.length !== 4 * width * height) {
            this.cover = undefined;
            this.invalidate();
            return;
        }
        const layer = document.createElement('canvas');
        layer.width = width;
        layer.height = height;
        layer.getContext('2d')?.putImageData(new ImageData(Uint8ClampedArray.from(picture), width, height), 0, 0);
        this.cover = { layer, color: coverColor(picture) };
        this.invalidate();
    }

    /** the ground of the analog clock, calculated once per picture */
    private dialOf(e: KnobEngine): DialGround {
        const favorit = e.saver.favorit?.color;
        const key = this.large ? `picture ${this.largeSerial}` : favorit ? css(favorit) : '';
        if (this.dial?.key !== key) {
            const picture = dialPicture(this.large, favorit);
            const tones = measureDial(picture);
            const ground = paintDial(SIZE, picture, tones);
            const size = Math.min(this.target.canvas.width, 2 * SIZE);
            this.dial = {
                key,
                tones,
                ground: ground.data,
                layer: pixelLayer(size === SIZE ? ground : paintDial(size, picture, tones)),
            };
        }
        return this.dial;
    }

    /**
     * Draws one frame.
     *
     * @param e the engine
     * @param dt seconds since the last frame
     * @returns false when nothing changed
     */
    render(e: KnobEngine, dt: number): boolean {
        this.updatePicture(e);
        const gliding = this.glide(e, dt);
        const signature = `${this.version} ${e.signature}`;
        if (!gliding && signature === this.lastSignature) {
            return false;
        }
        this.lastSignature = signature;
        this.keepPictures(e);
        const g = this.target;
        switch (e.overlay) {
            case 'light':
                this.renderLamp(e);
                break;
            case 'popup':
                this.renderPopup(e);
                break;
            case 'note':
                this.renderNote(e);
                break;
            case 'news':
                this.renderNews(e);
                break;
            default:
                this.renderScene(e, g);
                break;
        }
        this.drawHold(g, e);
        return true;
    }

    /** the engine asked for the picture that is still shown */
    private keepPictures(e: KnobEngine): void {
        const s = this.serials;
        if (s.fade !== e.fadeSerial) {
            s.fade = e.fadeSerial;
            copy(this.oldLayer, this.pageLayer);
        }
        if (s.overlay !== e.overlaySerial) {
            s.overlay = e.overlaySerial;
            copy(this.underLayer, this.target);
        }
        if (s.cross !== e.crossSerial) {
            s.cross = e.crossSerial;
            copy(this.crossLayer, this.target);
        }
        if (s.text !== e.textSerial) {
            s.text = e.textSerial;
            copy(this.noteOldLayer, this.noteLayer);
        }
    }

    // ---- colors --------------------------------------------------------------------------------------------------

    private updatePicture(e: KnobEngine): void {
        if (this.raw) {
            return;
        }
        const color = e.saver.favorit?.color ?? hex(0x6f8fb0);
        const key = css(color);
        if (key !== this.neutralKey) {
            this.neutralKey = key;
            this.favoritPicture = this.takePicture(neutralPicture(color));
        }
    }

    private sceneColor(e: KnobEngine): RGB {
        if (e.scene !== 'page') {
            return e.dialMode ? this.dialOf(e).tones.color : this.favoritPicture.color;
        }
        if (e.isThermo) {
            return e.page.heat.off ? COLORS.off : COLORS.orange;
        }
        if (e.isMedia) {
            // the most frequent color of the cover, without one a neutral blue
            return this.cover?.color ?? COLORS.blue;
        }
        if (e.isChart) {
            return chartColor(e.charts);
        }
        if (e.isQr) {
            const item = e.qrInfo ? e.items[e.topIndex] : undefined;
            return item ? accentColor(item) : COLORS.blue;
        }
        // the most frequent color of the entries, gray ones are mostly "off" and do not count
        const colors: WeightedColor[] = e.items
            .map(item => ({ ...accentColor(item), w: 1 }))
            .filter(c => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.25 * Math.max(c.r, c.g, c.b));
        return colors.length ? dominantColor(colors) : hex(0x7f9cc0);
    }

    /** moves the lights towards their colors, true while they are on their way */
    private glide(e: KnobEngine, dt: number): boolean {
        const saver = e.scene !== 'page';
        // the rim of the alarm page tells its state
        const rim = e.isAlarm ? alarmColor(e.alarm) : rimColor(this.sceneColor(e), saver);
        const field = e.isAlarm ? ALARM_GROUND : withLuminance(rim, saver ? 0.014 : 0.022, 0.6);
        const snap = this.serials.snap !== e.snapSerial;
        this.serials.snap = e.snapSerial;
        if (e.change !== 'out' && e.change !== 'in') {
            this.oldRim = this.rim;
        }
        const move = (from: RGB, to: RGB, tau: number): RGB => {
            const c = mixColor(from, to, 1 - Math.exp(-dt / tau));
            return Math.abs(c.r - to.r) < 1.5 && Math.abs(c.g - to.g) < 1.5 && Math.abs(c.b - to.b) < 1.5 ? to : c;
        };
        this.rim = snap ? rim : move(this.rim, rim, 0.13);
        this.field = snap ? field : move(this.field, field, 0.13);
        let gliding = !sameColor(this.rim, rim) || !sameColor(this.field, field);
        if (e.overlay === 'light' || e.overlay === 'popup' || e.overlay === 'note') {
            const popup =
                e.overlay === 'popup' && e.popup
                    ? rimColor(popupColor(e.popup))
                    : e.overlay === 'light'
                      ? rimColor(e.lamp.on ? lampColor(e.lamp) : COLORS.off)
                      : rimColor((e.note?.look === 'large' ? e.note.color : e.note?.headingColor) ?? COLORS.white);
            this.popup = this.popupOpen ? move(this.popup, popup, 0.09) : popup;
            this.popupOpen = true;
            gliding ||= !sameColor(this.popup, popup);
        } else {
            this.popupOpen = false;
        }
        return gliding;
    }

    // ---- basics --------------------------------------------------------------------------------------------------

    /**
     * @param g where to draw
     * @param floor color of the field
     * @param joint color of the light in the joint
     * @param withPicture the picture lies in the field
     * @param tone metal of this tone instead of the black one
     */
    private paintMount(g: Context, floor: RGB, joint: RGB, withPicture: boolean, tone?: RGB): void {
        g.fillStyle = css(floor);
        g.fillRect(0, 0, SIZE, SIZE);
        if (withPicture) {
            g.drawImage(this.pictureLayer, PICTURE.x, PICTURE.y, PICTURE.width, PICTURE.height);
        }
        copy(g, this.shadow);
        this.copyMetal(g, tone);
        this.copyJoint(g, joint);
    }

    /** the metal track; of another tone only its shape counts, as shadow and as light with a breath of the popup */
    private copyMetal(g: Context, tone: RGB | undefined, accent: RGB = this.popup): void {
        if (!tone) {
            copy(g, this.metal);
            return;
        }
        this.copyColored(g, this.metal, tone);
        this.copyColored(g, this.shade, { r: 0, g: 0, b: 0 });
        this.copyColored(g, this.shine, mixColor(COLORS.pureWhite, accent, 0.35));
    }

    /** a layer of which only the opacity counts, in a color */
    private copyColored(g: Context, mask: Context, color: RGB, alpha = 1): void {
        const q = this.jointColored;
        this.jointKey = '';
        q.globalCompositeOperation = 'copy';
        copy(q, mask);
        q.globalCompositeOperation = 'source-in';
        q.fillStyle = css(color);
        q.fillRect(0, 0, SIZE, SIZE);
        q.globalCompositeOperation = 'source-over';
        copy(g, q, alpha);
    }

    /** the line of light between metal and field */
    private copyJoint(g: Context, color: RGB): void {
        const key = css(color);
        if (key !== this.jointKey) {
            this.copyColored(g, this.joint, color);
            this.jointKey = key;
            return;
        }
        copy(g, this.jointColored);
    }

    private paintRim(g: Context, color: RGB, mark?: RimMark, list?: RimList, progress?: RimRun, tab?: RimTab): void {
        paintRim(this.mount, this.rimImage.data, color, mark, list, progress, tab);
        this.rimLayer.putImageData(this.rimImage, 0, 0);
        copy(g, this.rimLayer);
    }

    /** less color, 1 = gray */
    private fade(g: Context, part: number): void {
        g.globalCompositeOperation = 'saturation';
        g.fillStyle = `rgba(128,128,128,${part})`;
        g.fillRect(0, 0, SIZE, SIZE);
        g.globalCompositeOperation = 'source-over';
    }

    /**
     * One line around a middle. What does not fit is cut hard, never with an ellipsis.
     */
    text(
        g: Context,
        text: string,
        cx: number,
        cy: number,
        size: FontSize,
        color: RGB,
        {
            alpha = 1,
            max = 0,
            shadow = false,
            shade,
        }: { alpha?: number; max?: number; shadow?: boolean; shade?: { color: RGB; alpha: number } } = {},
    ): void {
        if (alpha <= 0.02 || text === '') {
            return;
        }
        const width = this.measure(text, size);
        const shown = max > 0 && max < width ? max : width;
        const x = Math.round(cx - shown / 2);
        const y = Math.round(cy + 0.357 * size);
        g.save();
        if (shown < width) {
            g.beginPath();
            g.rect(x, 0, shown, SIZE);
            g.clip();
        }
        g.font = cssFont(size);
        if (shadow || shade) {
            g.globalAlpha = (shade?.alpha ?? 0.55) * alpha;
            g.fillStyle = shade ? css(shade.color) : '#000';
            g.fillText(text, x + 1, y + 1);
        }
        g.globalAlpha = Math.min(1, alpha);
        g.fillStyle = css(color);
        g.fillText(text, x, y);
        g.restore();
    }

    /**
     * A line that starts at `x`, in any size between two fonts: the entries of a list grow and shrink as a whole. What
     * does not fit is cut hard at both ends of its field.
     *
     * @param g where to draw
     * @param text the line
     * @param x its left end
     * @param cy its middle
     * @param size the font it is measured in
     * @param px the size it is drawn in
     * @param color of the text
     * @param options `max` = width of the field, `scroll` = px a line that is too long is moved to the left
     * @param options.alpha opacity
     * @param options.max width of the field
     * @param options.scroll px a line that is too long is moved to the left
     */
    lineAt(
        g: Context,
        text: string,
        x: number,
        cy: number,
        size: FontSize,
        px: number,
        color: RGB,
        { alpha = 1, max, scroll = 0 }: { alpha?: number; max?: number; scroll?: number } = {},
    ): void {
        if (alpha <= 0.02 || text === '') {
            return;
        }
        const width = (this.measure(text, size) * px) / size;
        const shown = max !== undefined && Math.ceil(max) < width ? Math.max(0, Math.ceil(max)) : width;
        const x0 = Math.round(x);
        const y = Math.round(cy + 0.357 * px);
        g.save();
        if (shown < width) {
            g.beginPath();
            g.rect(x0, 0, shown, SIZE);
            g.clip();
        }
        g.font = cssFont(size, Math.round(px * 2) / 2);
        const from = x0 - (shown < width ? Math.round(scroll) : 0);
        if (px >= 10) {
            g.globalAlpha = 0.5 * Math.min(1, alpha);
            g.fillStyle = '#000';
            g.fillText(text, from + 1, y + 1);
        }
        g.globalAlpha = Math.min(1, alpha);
        g.fillStyle = css(color);
        g.fillText(text, from, y);
        g.restore();
    }

    /**
     * An icon in any size at any place, not caught by the pixel grid: it moves smoothly with its list. A character of
     * the icon font, the name of an icon or a short text that stands in its place.
     *
     * @param g where to draw
     * @param icon character, name or text
     * @param cx its middle
     * @param cy its middle
     * @param size in px
     * @param color with two colors the one of the lower end
     * @param options `top` = color of the upper end
     * @param options.top color of the upper end
     * @param options.alpha opacity
     */
    iconAt(
        g: Context,
        icon: string,
        cx: number,
        cy: number,
        size: number,
        color: RGB,
        { top, alpha = 1 }: { top?: RGB | undefined; alpha?: number } = {},
    ): void {
        if (alpha <= 0.02 || icon === '') {
            return;
        }
        const glyph = isIconGlyph(icon);
        const path = this.path(glyph ? (glyphToName(icon) ?? '') : icon);
        if (!path) {
            // a short text instead of an icon
            const text = glyph ? '?' : icon;
            this.text(g, text, cx, cy, size >= 28 ? 18 : size >= 20 ? 14 : 12, color, { alpha, max: size + 6 });
            return;
        }
        const k = size / 24;
        g.save();
        g.translate(cx - size / 2, cy - size / 2);
        g.scale(k, k);
        if (size >= 14) {
            g.save();
            g.translate(1 / k, 1.5 / k);
            g.globalAlpha = 0.5 * Math.min(1, alpha);
            g.fillStyle = '#000';
            g.fill(path);
            g.restore();
        }
        g.globalAlpha = Math.min(1, alpha);
        if (top) {
            const gradient = g.createLinearGradient(0, 22, 0, 2);
            gradient.addColorStop(0, css(color));
            gradient.addColorStop(1, css(top));
            g.fillStyle = gradient;
        } else {
            g.fillStyle = css(color);
        }
        g.fill(path);
        g.restore();
    }

    /** text on a circle, `angle` = its middle, upright at the top and at the bottom */
    arcText(
        g: Context,
        text: string,
        angle: number,
        radius: number,
        size: FontSize,
        color: RGB,
        { alpha = 1, shadow = false, semiBold = false }: { alpha?: number; shadow?: boolean; semiBold?: boolean } = {},
    ): void {
        if (alpha <= 0.02 || text === '') {
            return;
        }
        g.save();
        g.font = semiBold ? cssFont(14, size) : cssFont(size);
        const chars = Array.from(text);
        // the width of the text up to a character contains the kerning
        const ends: number[] = [];
        let part = '';
        for (const char of chars) {
            part += char;
            ends.push(g.measureText(part).width);
        }
        const total = ends.at(-1) ?? 0;
        const bottom = Math.abs(((angle + 540) % 360) - 180) > 90;
        const half = 0.36 * size;
        const base = bottom ? radius + half : radius - half;
        for (const pass of shadow ? [0, 1] : [1]) {
            g.fillStyle = pass ? css(color) : '#000';
            g.globalAlpha = pass ? alpha : 0.55 * alpha;
            chars.forEach((char, i) => {
                const width = g.measureText(char).width;
                const middle = (ends[i] ?? 0) - width / 2 - total / 2;
                const w = (angle * Math.PI) / 180 + ((bottom ? -1 : 1) * middle) / radius;
                g.save();
                g.translate(120 + base * Math.sin(w) + (pass ? 0 : 1), 120 - base * Math.cos(w) + (pass ? 0 : 1));
                g.rotate(bottom ? w + Math.PI : w);
                g.fillText(char, -width / 2, 0);
                g.restore();
            });
        }
        g.restore();
    }

    private path(name: string): Path2D | undefined {
        let path = this.paths.get(name);
        if (path === undefined) {
            const d = iconPath(name);
            path = d ? new Path2D(d) : null;
            if (path) {
                this.paths.set(name, path);
            }
        }
        return path ?? undefined;
    }

    /** an icon by its name, with two colors from the lower to the upper end */
    namedIcon(
        g: Context,
        name: string,
        cx: number,
        cy: number,
        size: number,
        color: RGB,
        { top, alpha = 1, shadow = true }: { top?: RGB | undefined; alpha?: number; shadow?: boolean } = {},
    ): void {
        const path = this.path(name);
        if (alpha <= 0.02 || !path) {
            return;
        }
        const k = size / 24;
        const x = Math.round(cx - size / 2);
        const y = Math.round(cy - size / 2);
        g.save();
        g.translate(x, y);
        g.scale(k, k);
        if (shadow) {
            g.save();
            g.translate(1 / k, 2 / k);
            g.globalAlpha = 0.55 * alpha;
            g.fillStyle = '#000';
            g.fill(path);
            g.restore();
        }
        g.globalAlpha = Math.min(1, alpha);
        if (top) {
            const gradient = g.createLinearGradient(0, 22, 0, 2);
            gradient.addColorStop(0, css(color));
            gradient.addColorStop(1, css(top));
            g.fillStyle = gradient;
        } else {
            g.fillStyle = css(color);
        }
        g.fill(path);
        g.restore();
    }

    /** icon of an entry, or the text that stands in its place */
    private itemIcon(
        g: Context,
        icon: string,
        cx: number,
        cy: number,
        size: number,
        color: RGB,
        options: { top?: RGB | undefined; alpha?: number; textSize: FontSize; textMax: number; shadow?: boolean },
    ): void {
        const name = isIconGlyph(icon) ? glyphToName(icon) : undefined;
        if (name !== undefined) {
            this.namedIcon(g, name, cx, cy, size, color, options);
        } else {
            this.text(g, isIconGlyph(icon) ? '?' : icon, cx, cy, options.textSize, color, {
                alpha: options.alpha ?? 1,
                max: options.textMax,
                shadow: options.shadow ?? true,
            });
        }
    }

    disc(g: Context, x: number, y: number, r: number, color: RGB, alpha = 1): void {
        g.fillStyle = css(color, clamp(alpha, 0, 1));
        g.beginPath();
        g.arc(x, y, r, 0, 2 * Math.PI);
        g.fill();
    }

    /** a piece of a circle line, degrees with 0 at the top */
    arc(
        g: Context,
        from: number,
        to: number,
        radius: number,
        width: number,
        color: RGB,
        { round = false, alpha = 1 }: { round?: boolean; alpha?: number } = {},
    ): void {
        if (to <= from) {
            return;
        }
        g.strokeStyle = css(color, alpha);
        g.lineWidth = width;
        g.lineCap = round ? 'round' : 'butt';
        g.beginPath();
        g.arc(120, 120, radius, rad(from), rad(to));
        g.stroke();
        g.lineCap = 'butt';
    }

    /** a line in many colors, each piece reaches a bit under the next one */
    colorArc(g: Context, limit: number, part: number, color: (f: number) => RGB): void {
        if (part <= 0.001) {
            return;
        }
        const steps = 90;
        const end = -limit + 2 * limit * part;
        const start = onCircle(-limit, ARC_RADIUS);
        this.disc(g, start.x, start.y, 6, color(0));
        for (let i = 0; i < steps; i++) {
            const from = -limit + (2 * limit * i) / steps;
            if (from >= end) {
                break;
            }
            const to = Math.min(end, from + (2 * limit) / steps + 0.6);
            this.arc(g, from, to, ARC_RADIUS, 12, color((i + 0.5) / steps));
        }
    }

    /** the groove of a scale */
    groove(g: Context, limit: number): void {
        this.arc(g, -limit, limit, ARC_RADIUS, 17, { r: 9, g: 10, b: 13 }, { round: true });
        this.arc(g, -limit, limit, ARC_RADIUS, 12, { r: 57, g: 60, b: 67 }, { round: true });
    }

    /** the handle on a scale */
    handle(g: Context, angle: number, fill?: RGB): void {
        const { x, y } = onCircle(angle, ARC_RADIUS);
        this.disc(g, x, y, 9.5, COLORS.black);
        this.disc(g, x, y, 8, COLORS.white);
        if (fill) {
            this.disc(g, x, y, 5.5, fill);
        }
    }

    /** a long press closes a ring from the top to the bottom, closed = done */
    private drawHold(g: Context, e: KnobEngine): void {
        if (e.holdPart > 0) {
            const end = 180 * smooth(e.holdPart);
            this.arc(g, -end, end, 117, 4, COLORS.white, { alpha: 0.95 });
        }
    }

    // ---- start screen --------------------------------------------------------------------------------------------

    private renderStart(g: Context, e: KnobEngine): void {
        g.fillStyle = '#000';
        g.fillRect(0, 0, SIZE, SIZE);
        if (isLoaded(this.startImage)) {
            g.drawImage(this.startImage, 0, 0, SIZE, SIZE);
        }
        const white = COLORS.pureWhite;
        if (e.ready >= 0) {
            g.fillStyle = 'rgba(0,0,0,0.45)';
            g.fillRect(0, 0, SIZE, SIZE);
            if (e.readyFade > 0) {
                copy(g, this.oldLayer, smooth(e.readyFade));
            }
            const texts = READY_TEXT[e.language];
            const into = smooth(e.readyTime / 0.15);
            if (e.ready > 0 && into < 1) {
                const y = 164 - Math.round(5 * into);
                this.text(g, texts[e.ready - 1] ?? '', 120, y, 18, white, { alpha: 1 - into, shadow: true });
            }
            const y = 164 + Math.round(5 * (1 - into));
            this.text(g, texts[e.ready] ?? '', 120, y, 18, white, { alpha: into, shadow: true });
            copy(this.pageLayer, g);
            return;
        }
        if (isLoaded(this.startFrames)) {
            const p = ((e.startTime % START_LOOP) / START_LOOP) * START_FRAMES;
            const i = Math.floor(p);
            for (const [frame, alpha] of [
                [i, 1],
                [i + 1, p - i],
            ] as const) {
                g.globalAlpha = alpha;
                const from = (frame % START_FRAMES) * START_ROWS;
                g.drawImage(this.startFrames, 0, from, SIZE, START_ROWS, 0, 0, SIZE, START_ROWS);
            }
            g.globalAlpha = 1;
        }
        const phase = e.startPhase;
        const title = phase ? 'waiting for content...' : 'NSPanel Lovelace UI';
        this.text(g, title, 120, 146, 20, white, { max: 212, shadow: true });
        const curved = { shadow: true, semiBold: true };
        if (phase === 0) {
            this.arcText(g, 'Armilar • TT-Tom • Ticaki • Kuckuckmann', 180, 104, 12, white, curved);
        } else if (phase === 2) {
            this.arcText(g, 'This is taking longer than usual,', 180, 89, 12, white, curved);
            this.arcText(g, 'please check your backend configuration', 180, 105, 12, white, curved);
        }
        this.drawFlare(g, ((e.startTime % START_LOOP) / START_LOOP) * 450 - 105);
        if (e.infoFade > 0) {
            this.drawInfo(g, smooth(e.infoFade));
        }
        copy(this.pageLayer, g);
    }

    /** the light that wanders over the start picture */
    private drawFlare(g: Context, x: number): void {
        const y = 76;
        const light = 'rgba(255,190,120,';
        g.save();
        g.globalCompositeOperation = 'lighter';
        const line = g.createLinearGradient(x - 90, 0, x + 90, 0);
        const glow = g.createRadialGradient(x, y, 0, x, y, 30);
        for (let i = 0; i <= 10; i++) {
            const q = i / 10;
            line.addColorStop(q, `${light}${0.55 * (1 - Math.abs(2 * q - 1)) ** 2})`);
            const v = (1 - q * q) ** 2 * 0.35 + (1.1 / (1 + q * q * 260)) * (1 - q * q);
            glow.addColorStop(q, `${light}${Math.min(1, v)})`);
        }
        g.fillStyle = line;
        g.fillRect(x - 90, y - 1, 180, 3);
        g.fillStyle = glow;
        g.fillRect(x - 30, y - 30, 60, 60);
        g.restore();
    }

    private drawInfo(g: Context, alpha: number): void {
        g.globalAlpha = alpha;
        if (isLoaded(this.startImage)) {
            g.drawImage(this.startImage, 0, 0, SIZE, SIZE);
        }
        g.fillStyle = 'rgba(0,0,0,0.77)';
        g.fillRect(0, 0, SIZE, SIZE);
        g.globalAlpha = 1;
        const top = 120 - ((this.info.length - 1) * 23) / 2;
        this.info.forEach(([label, value], i) => {
            const y = top + 23 * i;
            const end = Math.round(120 + Math.sqrt(112 * 112 - (y - 120) ** 2));
            const width = this.measure(label, 14);
            this.text(g, label, 82 - width / 2, y, 14, hex(0x9fb0c0), { alpha, shadow: true });
            const size = 90 + this.measure(value, 14) > end ? 12 : 14;
            const room = Math.min(end - 90, this.measure(value, size));
            this.text(g, value, 90 + room / 2, y, size, COLORS.white, { alpha, max: room, shadow: true });
        });
    }

    // ---- screensaver and pages -----------------------------------------------------------------------------------

    private view(e: KnobEngine): View {
        const out =
            e.change === 'out' ? smooth(e.changeTime / 0.12) : e.change === 'in' ? 1 - smooth(e.changeTime / 0.18) : 0;
        return {
            pos: e.ring.pos,
            speed: e.ring.speed,
            top: e.topIndex,
            rest: Math.max(centerAlpha(e.ring.pos), 1 - smooth(e.ring.speed / 1.5)),
            focus: e.focus,
            seen: 1 - out,
            out,
            live: true,
            showList: e.showList,
        };
    }

    /** the page at rest, `focused` = with the place at the top highlighted */
    private stillView(e: KnobEngine, pos: number, focused: boolean): View {
        const n = Math.max(1, e.items.length);
        return {
            pos,
            speed: 0,
            top: ((Math.round(pos) % n) + n) % n,
            rest: 1,
            focus: focused ? 1 : 0,
            seen: 1,
            out: 0,
            live: false,
            showList: 0,
        };
    }

    private renderScene(e: KnobEngine, g: Context): void {
        if (e.scene === 'start') {
            this.renderStart(g, e);
            return;
        }
        const view = this.view(e);
        const page = this.pageLayer;
        if (e.scene === 'saver') {
            if (e.analog) {
                this.drawDial(page, e, view.seen);
            } else {
                this.drawPage(page, e, view);
            }
            copy(page, this.oldLayer, smooth(e.fade));
            copy(g, page);
            return;
        }
        if (!e.browse && e.enter <= 0 && e.fade <= 0) {
            this.drawPage(page, e, view);
            copy(g, page);
            this.drawHead(g, e, view.seen);
            return;
        }
        // page selection, entering, browsing: a bright and a dimmed page are mixed, above them arrows and heading
        let weight = e.browse ? 1 - (1 - e.enter) ** 2 : e.enter ** 2;
        if (e.change !== 'none') {
            weight = view.seen;
            if (e.isMedia || e.isList || e.isChart || e.isQr || e.isAlarm) {
                // no metal track: the plain field and the rim
                page.fillStyle = css(this.field);
                page.fillRect(0, 0, SIZE, SIZE);
            } else {
                this.paintMount(page, this.field, this.rim, false);
            }
            this.paintRim(page, this.oldRim);
        }
        // texts that stand at the same place in both versions would be mixed to two words one above the other: both
        // versions are drawn without them, they come on top afterwards - first the old one out, then the new one in
        const onTop = e.placeholder === undefined && ((e.isThermo && e.items.length > 0) || e.isMedia);
        const bright = e.change === 'none';
        this.plainLabels = onTop;
        if (bright && weight < 1) {
            this.drawPage(page, e, e.browse ? this.stillView(e, e.holdPos, true) : { ...view, focus: 1 });
        }
        if (weight > 0) {
            this.drawDamped(e);
            copy(page, this.dampedLayer, weight);
        }
        this.plainLabels = false;
        if (onTop && e.isThermo) {
            this.thermoLabels(page, e, weight, bright);
        } else if (onTop) {
            this.mediaLabels(page, e, weight, bright);
        }
        copy(page, this.oldLayer, smooth(e.fade));
        copy(g, page);
        this.drawHead(g, e, view.seen);
        if (e.hint > 0 && e.browse) {
            const alpha = smooth(e.hint / 0.3);
            this.text(g, e.text(e.hintText), 120, 150, 14, COLORS.red, { alpha, max: 150, shadow: true });
        }
    }

    private drawPage(g: Context, e: KnobEngine, view: View): void {
        const saver = e.scene === 'saver';
        if (e.isMedia) {
            this.drawMedia(g, e, view, true);
            return;
        }
        if (e.isList) {
            this.drawList(g, e, view, true);
            return;
        }
        if (e.isChart) {
            this.drawChartPage(g, e, view, true);
            return;
        }
        if (e.isQr) {
            this.drawQrPage(g, e, view, true);
            return;
        }
        if (e.isAlarm) {
            this.drawAlarmPage(g, e, view, true);
            return;
        }
        this.paintMount(g, this.field, this.rim, saver);
        if (saver) {
            this.drawClock(g, e);
        }
        if (e.isNotice) {
            this.drawNotice(g, e);
            this.paintRim(g, this.rim);
            return;
        }
        if (e.isThermo) {
            this.drawThermo(g, e, view);
            return;
        }
        this.drawGlow(g, e, view);
        this.drawRing(g, e, view);
        if (saver) {
            this.drawSaverCenter(g, e, view);
        } else {
            this.drawCenter(g, e, view);
        }
        this.paintMarks(g, e, view);
    }

    /** the page as it stands behind the page selection */
    private drawDamped(e: KnobEngine): void {
        const g = this.dampedLayer;
        const view = this.stillView(e, e.restPlace, false);
        if (e.placeholder !== undefined) {
            g.fillStyle = '#000';
            g.fillRect(0, 0, SIZE, SIZE);
            if (isLoaded(this.placeholders)) {
                const from = 80 * KNOB_PLACEHOLDERS.indexOf(e.placeholder);
                g.drawImage(this.placeholders, 0, from + 0.5, 80, 79, 0, 0, SIZE, SIZE);
            }
        } else {
            if (e.isMedia) {
                this.drawMedia(g, e, view, false);
            } else if (e.isList) {
                this.drawList(g, e, view, false);
            } else if (e.isChart) {
                this.drawChartPage(g, e, view, false);
            } else if (e.isQr) {
                this.drawQrPage(g, e, view, false);
            } else if (e.isAlarm) {
                this.drawAlarmPage(g, e, view, false);
            } else {
                this.paintMount(g, this.field, this.rim, false);
            }
            if (e.isThermo) {
                this.drawThermo(g, e, view);
            } else if (!e.isNotice && !e.isMedia && !e.isList && !e.isChart && !e.isQr && !e.isAlarm) {
                this.drawRing(g, e, view);
            }
        }
        this.dampPage(g);
        // the rim of the media page stays bright, with the progress
        this.paintRim(
            g,
            this.rim,
            undefined,
            undefined,
            e.placeholder === undefined ? this.mediaProgress(e) : undefined,
        );
        if (e.placeholder === undefined && e.isNotice) {
            this.drawNotice(g, e);
        }
    }

    /** a page behind arrows and heading: less color, darker, at the top a bit more */
    private dampPage(g: Context): void {
        this.fade(g, 0.9 * PAGE_DAMPING);
        const strong = 1 - (1 - PAGE_DAMPING) * (1 - 0.5 * Math.min(1, 1.4 * PAGE_DAMPING));
        const shade = g.createLinearGradient(0, 63, 0, 92);
        shade.addColorStop(0, `rgba(5,7,10,${strong})`);
        shade.addColorStop(1, `rgba(5,7,10,${PAGE_DAMPING})`);
        g.fillStyle = shade;
        g.fillRect(0, 0, SIZE, SIZE);
    }

    private drawNotice(g: Context, e: KnobEngine): void {
        const lines = wrapText(this.measure, 16, e.text('notDisplayable'), 3, () => 112, true);
        lines.forEach((line, i) =>
            this.text(g, line, 120, 126 - (lines.length - 1) * 10 + 20 * i, 16, COLORS.gray, { max: 118 }),
        );
    }

    private drawClock(g: Context, e: KnobEngine): void {
        const { clock, date } = this.favoritPicture;
        const { favorit } = e.saver;
        if (!this.raw && favorit) {
            const color = ensureContrast(favorit.color, 0.075, 3);
            const top = favorit.top && ensureContrast(favorit.top, 0.075, 3);
            this.itemIcon(g, favorit.icon, 120, 87, 36, color, { top, textSize: 18, textMax: 96, shadow: false });
        }
        const ink = clock.dark ? COLORS.black : COLORS.white;
        const color = e.clockRed ? ensureContrast(hex(0xff3b30), clock.luminance, 3, clock.dark) : ink;
        this.text(g, e.time, 120, 123, 40, color, { max: 128 });
        this.text(g, e.date, 120, 164, 12, date.dark ? COLORS.black : COLORS.white, { max: fieldWidth(44, 4) });
    }

    // ---- analog clock ---------------------------------------------------------------------------------------------

    /**
     * The analog clock: ground, then temperature and date window, marks, hands and the track in the rim, the light of
     * the edge, and last what changes while turning. The hands lie above date and temperature like on a wrist watch.
     */
    private drawDial(g: Context, e: KnobEngine, seen: number): void {
        const dial = this.dialOf(e);
        copy(g, dial.layer);
        this.drawDialFace(g, e, dial);
        this.paintRim(g, this.rim);
        this.drawDialLive(g, e, dial.tones, seen);
    }

    /** a line with round ends from radius `from` to `to` at an angle, degrees with 0 at the top */
    private spoke(
        g: Context,
        angle: number,
        from: number,
        to: number,
        half: number,
        color: RGB,
        { alpha = 1, dx = 0, dy = 0 }: { alpha?: number; dx?: number; dy?: number } = {},
    ): void {
        const sin = Math.sin((angle * Math.PI) / 180);
        const cos = Math.cos((angle * Math.PI) / 180);
        g.strokeStyle = css(color, alpha);
        g.lineWidth = 2 * half;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(120 + from * sin + dx, 120 - from * cos + dy);
        g.lineTo(120 + to * sin + dx, 120 - to * cos + dy);
        g.stroke();
        g.lineCap = 'butt';
    }

    /** the path of a rectangle with round corners, `flat` = straight at the top */
    private box(g: Context, x0: number, y0: number, x1: number, y1: number, r: number, flat = false): void {
        g.beginPath();
        if (flat) {
            g.moveTo(x0, y0);
            g.lineTo(x1, y0);
        } else {
            g.moveTo(x0 + r, y0);
            g.arcTo(x1, y0, x1, y0 + r, r);
        }
        g.arcTo(x1, y1, x1 - r, y1, r);
        g.arcTo(x0, y1, x0, y1 - r, r);
        if (flat) {
            g.lineTo(x0, y0);
        } else {
            g.arcTo(x0, y0, x0 + r, y0, r);
        }
        g.closePath();
    }

    /** what only changes with the minute or a `weatherUpdate` */
    private drawDialFace(g: Context, e: KnobEngine, { tones, ground }: DialGround): void {
        const { darkHands } = tones;
        const hand = darkHands ? COLORS.black : COLORS.white;
        const line = darkHands ? COLORS.pureWhite : { r: 0, g: 0, b: 0 };
        const lineAlpha = darkHands ? 0.75 : 0.7;
        // "clock blinks": hands and date window change between their color and red
        const now = e.clockRed ? hex(darkHands ? 0xc8281a : 0xff3b30) : hand;
        const temperature = e.saver.favorit?.value ?? '';
        const field = DIAL_FIELDS.temperature;
        const width = Math.min(this.measure(temperature, 16), field.max);
        if (temperature !== '') {
            const y = dodge(field.x, width / 2, field.half, e.hour, e.minute);
            const ink = pictureInk(ground, field.x, y, width, 16, tones.color);
            if (ink.veil > 0) {
                g.save();
                g.translate(field.x, y);
                g.scale(width / 2 + 12, 16 / 2 + 9);
                const veil = g.createRadialGradient(0, 0, 0, 0, 0, 1);
                veil.addColorStop(0, css(ink.veilColor, ink.veil));
                veil.addColorStop(0.35, css(ink.veilColor, ink.veil));
                veil.addColorStop(1, css(ink.veilColor, 0));
                g.fillStyle = veil;
                g.fillRect(-1, -1, 2, 2);
                g.restore();
            }
            const shade = ink.bright
                ? { color: COLORS.pureWhite, alpha: 0.55 }
                : { color: { r: 0, g: 0, b: 0 }, alpha: 0.6 };
            this.text(g, temperature, field.x, y, 16, ink.color, { max: field.max, shade });
        }
        if (e.saver.dateWindow !== '') {
            // a fixed width, so nothing jumps
            const { x, halfWidth, half, max } = DIAL_FIELDS.window;
            const y = dodge(x, halfWidth, half, e.hour, e.minute);
            this.box(g, x - halfWidth, y - half, x + halfWidth, y + half, 3);
            g.fillStyle = css(now);
            g.fill();
            g.strokeStyle = css(line, lineAlpha);
            g.lineWidth = 1;
            g.stroke();
            this.text(g, e.saver.dateWindow, x, y, 14, darkHands ? COLORS.white : COLORS.black, { max });
        }
        for (let i = 0; i < 12; i++) {
            // no mark where the tab or the temperature stands
            if ((i === 0 && e.saver.mainIcon) || (i === 9 && temperature !== '' && field.x - width / 2 < 50)) {
                continue;
            }
            const quarter = i % 3 === 0;
            const from = quarter ? 81 : 84;
            const half = quarter ? 1.5 : 1;
            this.spoke(g, i * 30, from, 93, half + 1, line, { alpha: lineAlpha });
            this.spoke(g, i * 30, from, 93, half, hand);
        }
        if (e.hour >= 0) {
            const hours = (e.hour + e.minute / 60) * 30;
            const minutes = e.minute * 6;
            const { hour, minute, back } = HANDS;
            const shadow = { alpha: 0.28, dx: 1, dy: 2 };
            this.spoke(g, hours, -back, hour.length, hour.half, { r: 0, g: 0, b: 0 }, shadow);
            this.spoke(g, minutes, -back, minute.length, minute.half, { r: 0, g: 0, b: 0 }, shadow);
            this.spoke(g, hours, -back, hour.length, hour.half + 1, line, { alpha: lineAlpha });
            this.spoke(g, hours, -back, hour.length, hour.half, now);
            this.spoke(g, minutes, -back, minute.length, minute.half + 1, line, { alpha: lineAlpha });
            this.spoke(g, minutes, -back, minute.length, minute.half, now);
            this.disc(g, 120, 120, 5, line, lineAlpha);
            this.disc(g, 120, 120, 4, now);
        }
        // the track: the empty arc
        const track = { round: true, alpha: tones.rimBright ? 0.3 : 0.55 };
        const black = { r: 0, g: 0, b: 0 };
        const kind = e.saver.zenith?.kind;
        if (kind === 'number') {
            this.arc(g, DIAL.valueFrom, DIAL.valueTo, DIAL.rimRadius, 2 * DIAL.trackHalf, black, track);
        } else if (kind === 'boolean') {
            this.arc(g, DIAL.switchFrom, DIAL.switchTo, DIAL.rimRadius, 2 * DIAL.trackHalf, black, track);
            this.arc(g, 360 - DIAL.switchTo, 360 - DIAL.switchFrom, DIAL.rimRadius, 2 * DIAL.trackHalf, black, track);
        }
    }

    /** value arc or the two pieces of a switch, the main icon with its tab, while turning the end point and the panel */
    private drawDialLive(g: Context, e: KnobEngine, tones: DialTones, seen: number): void {
        const { mainIcon, zenith } = e.saver;
        if (!mainIcon || seen <= 0.02) {
            return;
        }
        const { rim, rimLuminance, rimBright } = tones;
        const ensure = (c: RGB, min: number): RGB => ensureContrast(c, rimLuminance, min, rimBright);
        const own = e.dialColor;
        let symbol = ensure(own, 3);
        let value = ensure(own, 4.5);
        const width = 2 * DIAL.valueHalf;
        if (zenith?.kind === 'number') {
            // a smooth arc from the main icon on; at the minimum it is empty and the icon is gray
            const end = DIAL.valueFrom + (DIAL.valueTo - DIAL.valueFrom) * e.dialShown;
            if (e.dialShown > 0.001) {
                this.arc(g, DIAL.valueFrom, end, DIAL.rimRadius, width, symbol, { round: true, alpha: seen });
            } else {
                symbol = hex(rimBright ? 0x5b646c : 0x8d979f);
            }
            if (e.dialPanel > 0.01) {
                const { x, y } = onCircle(end, DIAL.rimRadius);
                this.disc(g, x, y, 6, { r: 0, g: 0, b: 0 }, e.dialPanel * seen);
                this.disc(g, x, y, 4.5, COLORS.white, e.dialPanel * seen);
            }
        } else if (zenith?.kind === 'boolean') {
            // two pieces of 120 degrees, exactly one of them is lit; switching is a cross-fade
            const p = smooth(e.dialSwitch);
            const onColor = zenith.colors ? color565ToRgb(zenith.colors.on) : mainIcon.color;
            const offColor = zenith.colors ? color565ToRgb(zenith.colors.off) : hex(0x5aa9ff);
            const on = ensure(onColor, 3);
            const off = ensure(offColor, 3);
            const { switchFrom: from, switchTo: to, rimRadius } = DIAL;
            if (p < 0.999) {
                this.arc(g, 360 - to, 360 - from, rimRadius, width, off, { round: true, alpha: (1 - p) * seen });
            }
            if (p > 0.001) {
                this.arc(g, from, to, rimRadius, width, on, { round: true, alpha: p * seen });
            }
            symbol = mixColor(off, on, p);
            value = ensure(e.dialOn ? onColor : offColor, 4.5);
        }
        const pen = rimBright ? COLORS.black : hex(0xe8ecef);
        const text = e.dialText;
        if (text !== '') {
            // the tab in the color of the rim hangs from the rim into the picture
            const w = Math.max(30, Math.min(this.measure(text, 12), 96) + 14);
            const x0 = Math.round(120 - w / 2);
            this.box(g, x0, 20, x0 + w, 39, 8, true);
            g.fillStyle = css(rim, seen);
            g.fill();
            this.text(g, text, 120, 29.5, 12, pen, { alpha: seen, max: 96, shadow: !rimBright });
        }
        const name = isIconGlyph(mainIcon.icon) ? glyphToName(mainIcon.icon) : undefined;
        if (name !== undefined) {
            this.namedIcon(g, name, 120, 120 - DIAL.rimRadius, 16, symbol, { alpha: seen, shadow: !rimBright });
        }
        // the panel with name and value lies above the hands
        const alpha = e.dialPanel * seen;
        if (alpha > 0.01 && zenith) {
            const w =
                Math.max(Math.min(this.measure(mainIcon.name, 14), 150), Math.min(this.measure(text, 24), 150)) + 22;
            const x0 = Math.round(120 - w / 2);
            this.box(g, x0, 146, x0 + w, 196, 10);
            g.fillStyle = css(rim, 0.82 * alpha);
            g.fill();
            g.strokeStyle = css(this.rim, 0.7 * alpha);
            g.lineWidth = 1;
            g.stroke();
            this.text(g, mainIcon.name, 120, 159, 14, pen, { alpha, max: 150, shadow: !rimBright });
            this.text(g, text, 120, 180, 24, value, { alpha, max: 150, shadow: !rimBright });
        }
    }

    /** the spot of light behind the place at the top */
    private drawGlow(g: Context, e: KnobEngine, view: View): void {
        const item = e.items[view.top];
        const alpha = smooth(view.focus) * view.seen * (0.3 + 0.7 * centerAlpha(view.pos));
        if (!item || alpha < 0.02) {
            return;
        }
        const color = accentColor(item);
        const glow = g.createRadialGradient(120, 34, 4, 120, 34, 44);
        glow.addColorStop(0, css(color, 0.188 * alpha));
        glow.addColorStop(0.55, css(color, 0.11 * alpha));
        glow.addColorStop(1, css(color, 0));
        g.fillStyle = glow;
        g.fillRect(60, 0, 120, 78);
    }

    private drawRing(g: Context, e: KnobEngine, view: View): void {
        const { items } = e;
        const n = items.length;
        if (!n) {
            return;
        }
        const mode: RingMode = n <= CLOSED_MAX ? 'closed' : 'open';
        // the labels come last: only when all places are known, neighbours limit each other
        const labels: RingLabel[] = [];
        for (const { index, d } of ringSpots(n, view.pos)) {
            const item = items[index];
            if (item) {
                this.drawPlace(g, e, view, mode, item, d, labels);
            }
        }
        ringFields(this.measure, labels, e.scene === 'saver').forEach(({ x0, x1 }, i) => {
            const label = labels[i];
            if (label && x1 > x0) {
                const width = x1 - x0;
                this.text(g, label.text, x0 + width / 2, label.cy, 12, COLORS.gray, {
                    alpha: label.alpha,
                    max: width,
                    shadow: true,
                });
            }
        });
        if (mode === 'open') {
            const alpha = view.seen * smooth(view.showList / 0.4);
            this.text(g, `${view.top + 1}/${n}`, 120, 213, 12, COLORS.gray, { alpha, shadow: true });
        }
    }

    private drawPlace(
        g: Context,
        e: KnobEngine,
        view: View,
        mode: RingMode,
        item: KnobItem,
        d: number,
        small: RingLabel[],
    ): void {
        const saver = e.scene === 'saver';
        const focus = smooth(view.focus);
        const o = ringPlace(RING, mode, e.items.length, d);
        if (Math.abs(d) < 0.8) {
            // the ring may stand between two places: exactly one label is complete there
            o.big = labelBig(d);
            o.small = labelSmall(d);
        }
        // opacity of the texts: never the small and the big version of the same word at once
        const texts = Math.abs(d) < 0.8 ? labelParts(d) : { small: o.small, big: o.big };
        if (focus < 1) {
            if (Math.abs(d) < 0.8) {
                texts.small += (1 - texts.small) * smooth(1 - 2 * focus);
            }
            texts.big *= smooth(2 * focus - 1);
            if (Math.abs(d) < 1) {
                o.icon = 4 * Math.round((o.icon + (RING.icon - o.icon) * (1 - focus)) / 4);
                o.radius += (RING.radius - o.radius) * (1 - focus);
            }
            if (Math.abs(d) < 0.8) {
                o.small += (1 - o.small) * smooth(1 - 2 * focus);
            }
            o.big *= smooth(2 * focus - 1);
            o.focus *= focus;
        }
        const alpha = o.alpha * view.seen;
        if (alpha <= 0.02) {
            return;
        }
        const tone = (c: RGB): RGB =>
            ensureContrast(mixColor(c, COLORS.metal, 0.2 * (1 - o.focus)), this.mount.ringLuminance, 3);
        const { x, y } = onCircle(o.angle, o.radius + 34 * view.out);
        const cx = Math.round(x);
        const cy = Math.round(y);
        if (this.newsClear && underNews(this.measure, e.newsPages, cx, cy)) {
            // heading or text of the headline reach into this entry
            return;
        }
        const lift = Math.round(6 * o.small + (saver ? 8 * o.big : 0));
        if (view.live && Math.abs(d) < 0.5 && !e.browse) {
            if (e.pulse >= 0) {
                const fade = 0.4 * (1 - e.pulse / 0.2) * view.seen;
                this.disc(g, cx, cy - lift, 16 + 55 * e.pulse, e.pulseColor, fade);
            }
            if (e.pressed || e.clickWait >= 0) {
                o.icon = Math.min(32, o.icon);
                this.disc(g, cx, cy - lift, 23, item.color, 0.22);
            }
        }
        const big = o.icon > 30;
        this.itemIcon(g, item.icon, cx, cy - lift, o.icon, tone(item.color), {
            top: item.top && tone(item.top),
            alpha,
            textSize: big ? 18 : 14,
            textMax: big ? 84 : 52,
        });
        const label = (saver && item.value !== '') || item.name === '' ? item.value : item.name;
        const labels = labelAlpha(view.speed) * view.seen;
        const alphaSmall = o.alpha * texts.small * labels;
        if (alphaSmall > 0.02 && label !== '') {
            small.push({ text: label, cx, cy: cy + 12, alpha: alphaSmall });
        }
        if (saver) {
            this.text(g, label, cx, cy + 17, 16, COLORS.white, { alpha: texts.big * labels, max: 84, shadow: true });
        }
    }

    /** value of the favorit, while turning the name of the entry at the top */
    private drawSaverCenter(g: Context, e: KnobEngine, view: View): void {
        const zone = this.favoritPicture.value;
        const item = e.items[view.top];
        if (e.hint > 0) {
            const color = ensureContrast(COLORS.red, zone.luminance, 4.5, zone.dark);
            this.text(g, e.text(e.hintText), 120, 148, 12, color, { max: fieldWidth(28, 6) });
            return;
        }
        const label = item ? item.name || item.value : '';
        const name = label ? smooth(e.showName / 0.3) : 0;
        const max = fieldWidth(28, 6);
        const ink = zone.dark ? COLORS.black : COLORS.white;
        // at the same place: first the one out, then the other one in
        this.text(g, e.saver.favorit?.value ?? '', 120, 148, 16, ink, { alpha: clamp(1 - 2 * name, 0, 1), max });
        if (item && label) {
            const size = this.measure(label, 14) <= max ? 14 : 12;
            const color = ensureContrast(accentColor(item), zone.luminance, 4.5, zone.dark);
            this.text(g, label, 120, 148, size, color, { alpha: view.rest * clamp(2 * name - 1, 0, 1), max });
        }
    }

    /** state and name of the entry at the top */
    private drawCenter(g: Context, e: KnobEngine, view: View): void {
        const item = e.items[view.top];
        const alpha = view.rest * view.seen * smooth(view.focus);
        if (!item || alpha <= 0.02) {
            return;
        }
        let state: string;
        if (isToggle(item)) {
            state = e.text(isOn(item) ? 'on' : 'off');
        } else if (item.kind === 'shutter' || (item.kind === 'button' && item.value.length === 1)) {
            state = '';
        } else {
            // number: value|min|max
            [state = ''] = item.value.split('|');
        }
        // "not here" in the place of state and name
        const hint = view.live && e.hint > 0;
        if (hint) {
            state = '';
        }
        const ground = luminance(this.field);
        const rows = state ? [16, 34, 50] : [-6, 12, 30];
        const lines = wrapText(
            this.measure,
            14,
            hint ? e.text(e.hintText) : item.name,
            3,
            i => fieldWidth(rows[i] ?? 0, 5),
            false,
        );
        const extra = Math.max(0, lines.length - 1);
        const room = fieldWidth(-14, 10);
        const fits = ([24, 18] as const).find(size => this.measure(state, size) <= room) ?? 14;
        const color = ensureContrast(accentColor(item), ground, 3);
        this.text(g, state, 120, 110 - extra * 4, fits, color, { alpha, max: room });
        const top = (state ? 137 : 126) - extra * (state ? 4 : 8);
        lines.forEach((line, i) => {
            const y = top + i * 18;
            const ink = hint ? ensureContrast(COLORS.red, ground, 4.5) : COLORS.white;
            this.text(g, line, 120, y, 14, ink, { alpha, max: fieldWidth(y - 120, 5) });
        });
    }

    /** the rim with the mark at the top and, for a long list, the slider at the bottom */
    private paintMarks(g: Context, e: KnobEngine, view: View): void {
        const item = e.items[view.top];
        const n = e.items.length;
        const focus = smooth(view.focus) * view.seen;
        const mark: RimMark | undefined = item && {
            angle: 0,
            width: 26,
            soft: 16,
            color: markColor(accentColor(item), this.rim),
            alpha: focus * (0.3 + 0.7 * centerAlpha(view.pos)),
        };
        const at = (view.pos + 0.5) / Math.max(1, n);
        const list = n > CLOSED_MAX ? { at: at - Math.floor(at), size: Math.max(8, 48 / n), alpha: focus } : undefined;
        this.paintRim(g, this.rim, mark, list);
    }

    /** arrows and heading of the page selection; the heading wanders to its place in the page */
    private drawHead(g: Context, e: KnobEngine, seen: number): void {
        // a chart has its headline in the field in the middle, a QR page around the top, the alarm page in the door:
        // drawn with the page
        const none = e.isNotice || e.isChart || e.isQr || e.isAlarm;
        const home = e.isThermo ? 76 : none ? undefined : e.isMedia ? MEDIA.head.y : e.isList ? LIST_HEAD.y : 81;
        // media page: below the arch and the volume scale the headline is gone
        const rest = e.isMedia ? (1 - e.deck.arch) * (1 - e.deck.scale) : 1;
        const narrow = e.isMedia ? MEDIA.head.width : e.isList ? LIST_HEAD_TEXT : 92;
        const u = smooth(e.enter);
        const sizes: readonly FontSize[] = [24, 22, 20, 18];
        const size = sizes.find(q => this.measure(e.title, q) <= 172) ?? 16;
        // in its field above a list the headline is white
        const color = u > 0.5 || e.isList ? COLORS.white : mixColor(COLORS.gray, COLORS.white, 2 * u);
        const alpha = seen * smooth(e.titleAlpha) * (home === undefined ? u : 1) * (1 - (1 - rest) * (1 - u));
        const max = Math.floor(narrow + (176 - narrow) * u);
        if (u <= 0) {
            if (home !== undefined) {
                this.text(g, e.title, 120, home, 12, color, { alpha, max });
            }
        } else if (u >= 1) {
            this.text(g, e.title, 120 - Math.round(12 * e.pushPos), 56, size, color, { alpha, max });
        } else if (alpha > 0.02) {
            const px = 12 + (size - 12) * u;
            const y = (home ?? 56) + (56 - (home ?? 56)) * u;
            g.save();
            g.font = cssFont(size, px);
            const width = Math.min(max, g.measureText(e.title).width);
            g.beginPath();
            g.rect(120 - width / 2, 0, width, SIZE);
            g.clip();
            g.globalAlpha = alpha;
            g.fillStyle = css(color);
            g.fillText(e.title, 120 - width / 2, y + 0.357 * px);
            g.restore();
        }
        const shown = e.enter * seen;
        if (shown <= 0.02) {
            return;
        }
        if (e.secondSeen > 0) {
            // which of two targets counts, a double click switches. The arc comes and goes in 0.2 s
            const arc = mixColor(this.rim, secondTargetColor(this.rim), smooth(e.secondFade));
            paintRimArc(this.mount, this.rimImage.data, arc, 60);
            this.rimLayer.putImageData(this.rimImage, 0, 0);
            copy(g, this.rimLayer, shown * smooth(e.secondSeen));
        }
        for (const dir of [-1, 1] as const) {
            const target = navigationTarget(e.navigation(dir), e.second);
            const k = Math.max(e.kickDir === dir ? smooth(e.kick) : 0, clamp(dir * e.pushPos, 0, 1));
            const x = 120 + dir * (24 + 7 * k);
            const alpha = e.canBrowse(dir) ? shown : 0.25 * shown;
            const color = mixColor(target.color, this.rim, k);
            const icon = isSideArrow(target.icon) ? undefined : glyphToName(target.icon);
            if (icon) {
                this.namedIcon(g, icon, x, 25, 24, color, { alpha });
                continue;
            }
            g.save();
            g.globalAlpha = alpha;
            g.lineCap = 'round';
            g.lineJoin = 'round';
            g.beginPath();
            g.moveTo(x - dir * 4, 17);
            g.lineTo(x + dir * 4, 25);
            g.lineTo(x - dir * 4, 33);
            g.lineWidth = 7;
            g.strokeStyle = '#05070a';
            g.stroke();
            g.lineWidth = 4;
            g.strokeStyle = css(color);
            g.stroke();
            g.restore();
        }
    }

    // ---- list page -----------------------------------------------------------------------------------------------

    /** an entry of a list page as it is drawn */
    private listRow(e: KnobEngine, item: KnobItem): ListRow {
        return {
            icon: item.icon,
            color: item.color,
            ...(item.top ? { top: item.top } : {}),
            name: item.name,
            value: listValue(item, e.text('on'), e.text('off')),
        };
    }

    /**
     * A list page: no metal track, the plain field with the roller or the ellipse, the field of the headline and the
     * rim.
     *
     * @param g where to draw
     * @param e the engine
     * @param view `live` = as it moves; otherwise the list at rest at `pos`
     * @param bright the entered page with the field of the headline and the rim; otherwise what stands behind the page
     *   selection, where the headline is big
     */
    private drawList(g: Context, e: KnobEngine, view: View, bright: boolean): void {
        const { roll } = e;
        const total = e.list.total;
        const ellipse = roll.kind === 'ellipse';
        const pos = view.live ? roll.pos : view.pos;
        const place = Math.round(pos);
        const scene: ListScene = {
            kind: roll.kind,
            rows: e.list.entries.map(item => item && this.listRow(e, item)),
            pos,
            pull: view.live ? roll.pull : 0,
            jump: view.live ? roll.jump : undefined,
            selected: view.live ? roll.selected : place >= 0 && place < total ? place : undefined,
            scroll: view.live ? e.listScroll : 0,
            accent: this.rim,
            field: this.field,
            wraps: total > KNOB_LIST_NO_WRAP_ENTRIES,
            empty: e.text('noEntries'),
            press: view.live && !e.browse && e.pulse >= 0 ? clamp(1 - e.pulse / 0.2, 0, 1) : 0,
        };
        g.fillStyle = css(this.field);
        g.fillRect(0, 0, SIZE, SIZE);
        g.save();
        g.beginPath();
        g.arc(120, 120, 112, 0, 2 * Math.PI);
        g.clip();
        let tab: RimTab | undefined;
        if (ellipse) {
            tab = drawEllipse(this, g, scene);
        } else {
            drawRoller(this, g, scene);
        }
        if (bright) {
            // the text wanders in from the page selection, see drawHead
            drawListHead(this, g, e.title, scene, false);
            if (view.live && e.hint > 0) {
                drawListHint(this, g, e.text(e.hintText), smooth(e.hint / 0.3));
            }
        }
        if (view.seen < 1) {
            // the change of the scene: the content comes and goes as a whole
            g.fillStyle = css(this.field, 1 - view.seen);
            g.fillRect(0, 0, SIZE, SIZE);
        }
        g.restore();
        if (bright) {
            this.paintRim(g, this.rim, undefined, undefined, undefined, tab);
        }
    }

    // ---- chart page ----------------------------------------------------------------------------------------------

    /**
     * A chart page: no metal track, the chart on the plain field and the rim in its color.
     *
     * @param g where to draw
     * @param e the engine
     * @param view `live` = as it moves; otherwise the chart at rest
     * @param bright the entered page with its rim; otherwise what stands behind the page selection
     */
    private drawChartPage(g: Context, e: KnobEngine, view: View, bright: boolean): void {
        g.fillStyle = css(this.field);
        g.fillRect(0, 0, SIZE, SIZE);
        g.save();
        g.beginPath();
        g.arc(120, 120, 112, 0, 2 * Math.PI);
        g.clip();
        const mark = drawChart(
            g,
            e.charts,
            {
                accent: ensureContrast(chartColor(e.charts), luminance(this.field), 3),
                field: this.field,
                title: e.page.title,
                noData: e.text('noData'),
                days: KNOB_DAY_TEXTS.map(day => e.text(day)),
                seen: view.seen,
            },
            view.live && bright,
            bright && e.browse,
        );
        g.restore();
        if (bright) {
            this.paintRim(g, this.rim, mark);
        }
    }

    // ---- QR page -------------------------------------------------------------------------------------------------

    /**
     * A QR page: the code on a bright ground without rim, or an entry on the plain field.
     *
     * @param g where to draw
     * @param e the engine
     * @param view `live` = as it moves
     * @param bright the entered page; otherwise what stands behind the page selection, where the headline is big
     */
    private drawQrPage(g: Context, e: KnobEngine, view: View, bright: boolean): void {
        const info = bright && e.qrInfo;
        if (info) {
            g.fillStyle = css(this.field);
            g.fillRect(0, 0, SIZE, SIZE);
            drawQrInfo(this, g, {
                items: e.items,
                password: e.page.qr?.password,
                title: e.page.title,
                pos: view.pos,
                on: e.text('on'),
                off: e.text('off'),
            });
        } else {
            drawQrCode(this, g, e.page.qr?.text ?? '', bright ? e.page.title : '', this.rim);
        }
        if (view.seen < 1) {
            g.fillStyle = css(this.field, 1 - view.seen);
            g.fillRect(0, 0, SIZE, SIZE);
        }
        if (info) {
            this.paintRim(g, this.rim);
        }
    }

    // ---- alarm page ----------------------------------------------------------------------------------------------

    /**
     * An alarm or unlock page, see `alarmDrawing.ts`.
     *
     * @param g where to draw
     * @param e the engine
     * @param view `live` = as it moves
     * @param bright the entered page; otherwise what stands behind the page selection, where the headline is big
     */
    private drawAlarmPage(g: Context, e: KnobEngine, view: View, bright: boolean): void {
        this.safe ??= pixelLayer(buildSafe(this.target.canvas.width)).canvas;
        const { alarm } = e;
        drawAlarm(this, g, this.safe, {
            deck: alarm,
            title: bright ? e.title : '',
            text: key => e.text(key),
            rim: this.rim,
        });
        if (view.seen < 1) {
            g.fillStyle = css(this.field, 1 - view.seen);
            g.fillRect(0, 0, SIZE, SIZE);
        }
        if (!bright) {
            return;
        }
        const flash = alarmFlash(alarm, this.rim);
        if (flash) {
            this.paintRim(g, this.rim, flash);
        }
        this.paintRim(g, this.rim, view.seen < 1 ? undefined : alarmMark(alarm));
        if (view.seen >= 1) {
            drawAlarmLatch(g, alarm);
        }
    }

    // ---- media page ----------------------------------------------------------------------------------------------

    private mediaProgress(e: KnobEngine): RimRun | undefined {
        const part = e.isMedia ? e.deck.part : -1;
        return part >= 0 ? { at: part, ...MEDIA.progress } : undefined;
    }

    /** the cover as a circle, without one a disc a bit brighter than the field; `dark` = how much it is darkened */
    private coverDisc(g: Context, cx: number, cy: number, r: number, dark: number): void {
        g.save();
        g.beginPath();
        g.arc(cx, cy, r, 0, 2 * Math.PI);
        g.clip();
        if (this.cover) {
            g.imageSmoothingQuality = 'high';
            g.drawImage(this.cover.layer, cx - r, cy - r, 2 * r, 2 * r);
        } else {
            g.fillStyle = css(mixColor(this.field, COLORS.pureWhite, 0.1));
            g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        }
        if (dark > 0) {
            g.fillStyle = `rgba(5,7,10,${dark})`;
            g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        }
        g.restore();
    }

    /** a line in its field: centered when it fits, otherwise moved to the left by `offset` px and cut hard at both ends */
    private fieldLine(
        g: Context,
        text: string,
        line: { y: number; size: FontSize; field: number },
        color: RGB,
        offset: number,
        alpha = 1,
    ): void {
        if (text === '' || alpha <= 0.004) {
            return;
        }
        const { y, size, field } = line;
        const width = this.measure(text, size);
        const left = 120 - field / 2;
        g.save();
        g.beginPath();
        g.rect(left, y - size, field, 2 * size);
        g.clip();
        g.font = cssFont(size);
        g.globalAlpha = alpha;
        g.fillStyle = css(color);
        g.fillText(text, width > field ? left - offset : Math.round(120 - width / 2), Math.round(y + 0.357 * size));
        g.restore();
    }

    /** color of a text of the media page on its field */
    private mediaInk(color: string): RGB {
        return ensureContrast(color565ToRgb(Number(color) || 65_535), luminance(this.field), 4.5);
    }

    /**
     * Title and artist above the mixed page of page selection and entering: the bright version shows the scrolling
     * text where it was, the dimmed one its beginning. A text that stands at its beginning simply goes along; one that
     * was on its way fades out first, then the beginning fades in. So nothing jumps and never two texts are readable
     * one above the other.
     *
     * @param g where to draw
     * @param e the engine
     * @param part part of the dimmed version
     * @param bright the bright version is the page, otherwise the empty one of a change of the scene
     */
    private mediaLabels(g: Context, e: KnobEngine, part: number, bright: boolean): void {
        const { media } = e.deck;
        if (media.title === '') {
            return;
        }
        const damped = 1 - PAGE_DAMPING;
        const offsets = e.mediaOffsets;
        const texts = [media.title, media.artist];
        const colors = [this.mediaInk(media.titleColor), this.mediaInk(media.artistColor)];
        MEDIA.lines.forEach((line, i) => {
            const text = texts[i] ?? '';
            const color = colors[i] ?? COLORS.white;
            const offset = offsets[i] ?? 0;
            if (!bright) {
                this.fieldLine(g, text, line, color, 0, part * damped);
            } else if (offset <= 0) {
                this.fieldLine(g, text, line, color, 0, 1 - part + part * damped);
            } else {
                this.fieldLine(g, text, line, color, offset, smooth(1 - 2 * part));
                this.fieldLine(g, text, line, color, 0, smooth(2 * part - 1) * damped);
            }
        });
    }

    /** the volume scale at the top of the rim with its handle */
    private volumeScale(g: Context, part: number, alpha: number): void {
        if (alpha <= 0.02) {
            return;
        }
        const { half, radius, width } = MEDIA.scale;
        const end = -half + 2 * half * part;
        g.save();
        g.globalAlpha = alpha;
        this.arc(g, -half, half, radius, width, { r: 57, g: 60, b: 67 }, { round: true });
        if (part > 0.001) {
            this.arc(g, -half, end, radius, width, onMetal(this.rim, 3), { round: true });
        }
        const { x, y } = onCircle(end, radius);
        this.disc(g, x, y, 8.5, COLORS.black);
        this.disc(g, x, y, 7, COLORS.white);
        g.restore();
    }

    /**
     * The media page: no metal track, the plain field with cover, times, texts, the arch with the options, the volume
     * scale and the rim with the progress.
     *
     * @param g where to draw
     * @param e the engine
     * @param view `live` = as it moves; otherwise the page at rest, its texts at their start
     * @param rim with the rim
     */
    private drawMedia(g: Context, e: KnobEngine, view: View, rim: boolean): void {
        const d = e.deck;
        const { media } = d;
        const B = view.live ? d.arch : e.direct ? 1 : 0;
        const V = view.live ? d.scale : 0;
        const field = this.field;
        const accent = this.rim;
        const none = media.title === '';
        const ink = (color: string): RGB => this.mediaInk(color);
        g.fillStyle = css(field);
        g.fillRect(0, 0, SIZE, SIZE);
        const { cover, times, lines, volume } = MEDIA;
        const r = cover.radius + (cover.radiusArch - cover.radius) * B;
        const cy = cover.y + (cover.yArch - cover.y) * B;
        const dark = Math.max(0.55 * V, d.playing || none ? 0 : 0.45);
        const size = r > 45 ? 40 : 32;
        this.coverDisc(g, 120, cy, r, dark);
        if (!this.cover) {
            const name = none ? KNOB_MEDIA_ICON_NAMES.musicOff : KNOB_MEDIA_ICON_NAMES.music;
            this.namedIcon(g, name, 120, Math.round(cy), size, mixColor(accent, field, dark > 0 ? 0.6 : 0), {
                shadow: false,
            });
        }
        if (!d.playing && !none) {
            this.namedIcon(g, KNOB_MEDIA_ICON_NAMES.pause, 120, Math.round(cy), size, COLORS.white, { alpha: 1 - V });
        }
        if (V > 0.02 && d.volume !== undefined) {
            this.text(g, `${d.volume} %`, 120, Math.round(cy), 40, COLORS.white, { alpha: V, shadow: true });
        }
        if (d.duration > 0) {
            const x = Math.round(times.x + (times.xArch - times.x) * B);
            const y = Math.round(times.y + (times.yArch - times.y) * B);
            this.text(g, knobMediaTime(d.position), x, y, 12, ink(media.artistColor), { max: times.width });
            this.text(g, knobMediaTime(d.duration), SIZE - x, y, 12, ink(media.artistColor), { max: times.width });
        }
        if (none) {
            this.text(g, e.text('noTitle'), 120, lines[0].y, 16, COLORS.off, { max: lines[0].field });
        } else if (!this.plainLabels) {
            const [first, second] = view.live ? e.mediaOffsets : [0, 0];
            this.fieldLine(g, media.title, lines[0], ink(media.titleColor), first);
            this.fieldLine(g, media.artist, lines[1], ink(media.artistColor), second);
        }
        if (d.volume !== undefined) {
            const text = `${e.text('volume')} ${d.volume} %`;
            this.text(g, text, 120, volume.y, 12, mixColor(field, COLORS.gray, 0.8), { max: volume.width });
        }
        const options = e.mediaOptions;
        const ring = { ...e.ring, pos: view.pos, speed: view.speed };
        if (B > 0.01) {
            // like shutter and timer: metal in the tone of the field, the options fade with it
            this.drawArchWith(g, archGround(field), accent, B, arch =>
                drawMenu(this, arch, options, ring, view.live && e.pressed, true),
            );
        }
        this.volumeScale(g, d.volumeShown, V * (1 - B));
        if (rim) {
            const n = Math.max(1, options.length);
            const chosen = options[((Math.round(view.pos) % n) + n) % n];
            const mark: RimMark = {
                angle: 0,
                width: 26,
                soft: 16,
                color: markColor(chosen?.color ?? COLORS.white, accent),
                alpha: B * (0.3 + 0.7 * centerAlpha(view.pos)),
            };
            this.paintRim(g, accent, B > 0.01 ? mark : undefined, undefined, this.mediaProgress(e));
        }
    }

    // ---- thermostat ----------------------------------------------------------------------------------------------

    /** the recessed field with the entries, `width` 39 = the field, a line around it with `line` */
    private niche(g: Context, color: RGB, alpha: number, line: boolean): void {
        const radius = 91;
        g.save();
        g.beginPath();
        const half = 19.6;
        const right = onCircle(150, radius);
        const left = onCircle(210, radius);
        g.arc(120, 120, radius + half, rad(150), rad(210));
        g.arc(left.x, left.y, half, rad(210), rad(390));
        g.arc(120, 120, radius - half, rad(210), rad(150), true);
        g.arc(right.x, right.y, half, rad(-30), rad(150));
        g.closePath();
        if (line) {
            g.lineWidth = 1.5;
            g.strokeStyle = css(color, alpha);
            g.stroke();
        } else {
            g.fillStyle = css(color, alpha);
            g.fill();
        }
        g.restore();
    }

    private drawThermo(g: Context, e: KnobEngine, view: View): void {
        const { heat } = e.page;
        this.groove(g, HEAT_LIMIT);
        this.niche(g, { r: 13, g: 14, b: 19 }, 1, false);
        this.niche(g, { r: 44, g: 47, b: 54 }, 0.7, true);
        if (!heat.off) {
            this.colorArc(g, HEAT_LIMIT, e.heatShown, heatColor);
        }
        const [actual, second] = heat.lines;
        if (actual.tenths !== undefined) {
            const at = -HEAT_LIMIT + 2 * HEAT_LIMIT * e.heatPart(actual.tenths);
            this.arc(g, at - 1.2, at + 1.2, ARC_RADIUS, 17, actual.color);
        }
        if (!heat.off) {
            this.handle(g, -HEAT_LIMIT + 2 * HEAT_LIMIT * e.heatShown);
        }
        this.drawCarousel(g, e, view);
        // values in the middle
        this.valueRow(g, actual.icon, actual.text, 92, actual.color);
        if (heat.off) {
            this.text(g, e.text('off'), 120, 121, 24, COLORS.gray, { max: 120 });
        } else {
            this.text(g, tenthsText(e.heatSet), 116, 121, 40, COLORS.white);
            this.text(g, heat.unit, 171, 112, 12, COLORS.gray, { max: 24 });
        }
        this.valueRow(g, second.icon, second.text, 149, second.color);
        if (view.live && e.hint > 0) {
            this.text(g, e.text(e.hintText), 120, 166, 12, COLORS.red, { max: 90 });
        } else {
            this.text(g, heat.mode, 120, 166, 12, COLORS.yellow, { alpha: smooth(e.heatFade), max: 72 });
        }
        const n = Math.max(1, e.items.length);
        const at = (view.pos + 0.5) / n;
        this.paintRim(g, this.rim, undefined, {
            at: at - Math.floor(at),
            size: 8,
            alpha: e.items.length > 1 ? e.heatFade : 0,
        });
    }

    private valueRow(g: Context, icon: string, text: string, y: number, color: RGB): void {
        if (text === '') {
            return;
        }
        const width = this.measure(text, 14);
        const own = icon ? 20 : 0;
        const x = 120 - (width + own) / 2;
        const name = icon ? glyphToName(icon) : undefined;
        if (name) {
            this.namedIcon(g, name, x + 8, y, 16, color);
        }
        this.text(g, text, x + own + width / 2, y, 14, color);
    }

    /** three entries in the field at the bottom, the name only for the one in the middle */
    private drawCarousel(g: Context, e: KnobEngine, view: View): void {
        const { items } = e;
        const n = items.length;
        if (!n) {
            return;
        }
        const focus = smooth(e.heatFade);
        if (focus > 0.02) {
            this.niche(g, this.rim, 0.75 * focus, true);
        }
        const places: number[] = [];
        for (let k = Math.ceil(view.pos - 1.7); k <= view.pos + 1.7; k++) {
            if (n > 2 || (k >= 0 && k < n)) {
                places.push(k);
            }
        }
        places.sort((a, b) => Math.abs(b - view.pos) - Math.abs(a - view.pos));
        for (const k of places) {
            const item = items[((k % n) + n) % n];
            const d = k - view.pos;
            const o = ringPlace(RING, 'window', n, d);
            const alpha = o.alpha * (o.focus + (1 - o.focus) * focus);
            if (!item || alpha <= 0.02) {
                continue;
            }
            const { x, y } = onCircle(180 + o.angle * 0.68, 90 - 7 * o.focus);
            const cx = Math.round(x);
            const cy = Math.round(y);
            const middle = Math.abs(d) < 0.5;
            let size = 4 * Math.round((20 + 4 * o.focus - 4 * (1 - o.alpha)) / 4);
            if (middle && view.live) {
                if (e.pulse >= 0) {
                    this.disc(g, cx, cy, 14 + 30 * e.pulse, e.pulseColor, 0.4 * (1 - e.pulse / 0.2));
                }
                if (e.heatFocus && e.pressed) {
                    size = 20;
                }
            }
            const color = mixColor(ensureContrast(item.color, 0.006, 3), COLORS.metal, 0.25 * (1 - o.focus));
            this.itemIcon(g, item.icon, cx, cy, size, color, {
                alpha,
                textSize: size > 20 ? 16 : 12,
                textMax: size > 20 ? 66 : 36,
            });
        }
        if (!this.plainLabels) {
            this.carouselLabel(g, e, view.pos, labelAlpha(view.speed), 1);
        }
    }

    /** the text below the place in the middle of the modes */
    private carouselLabel(g: Context, e: KnobEngine, pos: number, labels: number, alpha: number): void {
        const { items } = e;
        const n = items.length;
        const k = Math.round(pos);
        const item = items[((k % n) + n) % n];
        if (!item || (n < 3 && (k < 0 || k >= n))) {
            return;
        }
        const d = k - pos;
        const o = ringPlace(RING, 'window', n, d);
        const { x, y } = onCircle(180 + o.angle * 0.68, 90 - 7 * o.focus);
        this.text(g, item.name || item.value, Math.round(x), Math.round(y) + 17, 12, COLORS.white, {
            alpha: alpha * labelBig(d) * labels,
            max: 66,
        });
    }

    /**
     * The name of the mode above the mixed page of page selection and entering: the bright version shows the mode the
     * page was left at, the dimmed one the mode at rest. The same text simply goes along, different ones take turns:
     * first the old one fades out, then the new one in.
     *
     * @param g where to draw
     * @param e the engine
     * @param part part of the dimmed version
     * @param bright the bright version is the page, otherwise the empty one of a change of the scene
     */
    private thermoLabels(g: Context, e: KnobEngine, part: number, bright: boolean): void {
        const damped = 1 - PAGE_DAMPING;
        const pos = e.browse ? e.holdPos : e.ring.pos;
        const labels = e.browse ? 1 : labelAlpha(e.ring.speed);
        const n = Math.max(1, e.items.length);
        const rest = e.restPlace;
        const at = Math.round(pos);
        if (!bright) {
            this.carouselLabel(g, e, rest, 1, part * damped);
        } else if (((at % n) + n) % n === rest && Math.abs(pos - at) < 0.01) {
            this.carouselLabel(g, e, rest, 1, 1 - part + part * damped);
        } else {
            this.carouselLabel(g, e, pos, labels, smooth(1 - 2 * part));
            this.carouselLabel(g, e, rest, 1, smooth(2 * part - 1) * damped);
        }
    }

    // ---- overlays ------------------------------------------------------------------------------------------------

    /** a popup grows as a circle out of the middle above the dimmed picture before */
    private reveal(g: Context, t: number): void {
        const r = 18 + 106 * t;
        copy(g, this.underLayer);
        g.fillStyle = `rgba(0,0,0,${0.5 * t})`;
        g.fillRect(0, 0, SIZE, SIZE);
        g.save();
        g.beginPath();
        g.arc(120, 120, r, 0, 2 * Math.PI);
        g.clip();
        copy(g, this.overLayer);
        g.restore();
        this.arc(g, 0, 360, r, 3, this.popup);
    }

    /** shows the popup drawn in `overLayer`, completely or on its way */
    private showOver(g: Context, open: number): void {
        if (open < 1) {
            this.reveal(g, smooth(open));
        } else {
            copy(g, this.overLayer);
        }
    }

    /** light, fan and slider keep the whole ring, its metal has the tone of the field */
    private popupMount(g: Context): void {
        const field = withLuminance(this.popup, 0.022, 0.6);
        this.paintMount(g, field, this.popup, false, archTone(field));
    }

    private renderLamp(e: KnobEngine): void {
        if (e.closing) {
            this.showOver(this.target, e.open);
            return;
        }
        const g = this.overLayer;
        const l = e.lamp;
        this.popupMount(g);
        const field = luminance(withLuminance(this.popup, 0.022, 0.6));
        const own = ensureContrast(lampColor(l), field, 3);
        const gray = COLORS.gray;
        const room = (y: number): number => circleWidth(y, 4, 63);
        const state = e.text(l.on ? 'on' : 'off');
        const wheel = e.level === 'adjust' && e.adjust === 'hue';
        if (e.level !== 'options' && !wheel) {
            this.groove(g, LAMP_LIMIT);
        }
        const mark: RimMark = {
            angle: 0,
            width: 26,
            soft: 16,
            color: COLORS.white,
            alpha: 0.3 + 0.7 * centerAlpha(e.ring.pos),
        };
        this.paintRim(g, this.popup, e.level === 'options' ? mark : undefined);
        this.drawBulb(g, own, l.on, e.lampShown);
        if (e.level === 'brightness') {
            if (!l.ready) {
                this.text(g, '…', 120, 137, 24, gray);
            } else {
                const light = onMetal(lampColor(l), 3);
                this.colorArc(g, LAMP_LIMIT, e.lampShown, () => light);
                this.handle(g, -LAMP_LIMIT + 2 * LAMP_LIMIT * e.lampShown);
                if (l.on) {
                    const value = String(l.value);
                    const width = this.measure(value, 40);
                    const unit = this.measure('%', 16) + 5;
                    this.text(g, value, 120 - unit / 2, 137, 40, COLORS.white);
                    this.text(g, '%', 120 + width / 2 + 3, 145, 16, gray);
                } else {
                    this.text(g, state, 120, 137, 24, gray, { max: room(137) });
                }
            }
            this.text(g, l.name, 120, 163, 12, gray, { max: room(163) });
        } else if (e.level === 'options') {
            this.drawOptions(g, e);
            const value = !l.ready ? '…' : l.on && l.canDim ? `${l.value} %` : state;
            this.text(g, value, 120, 131, 24, l.on ? COLORS.white : gray, { max: room(131) });
            this.text(g, l.name, 120, 151, 12, COLORS.white, { max: room(151) });
        } else {
            this.drawAdjust(g, e);
        }
        this.finishPopup(e, g);
    }

    private renderPopup(e: KnobEngine): void {
        const { popup } = e;
        if (!popup || e.closing) {
            this.showOver(this.target, e.open);
            return;
        }
        const g = this.overLayer;
        this.label = key => e.text(key);
        const field = withLuminance(this.popup, 0.022, 0.6);
        if (popup instanceof SelectPopup) {
            this.drawSelect(g, e, popup, field);
            this.finishPopup(e, g);
            return;
        }
        const ground = hasArch(popup) ? archGround(field) : field;
        if (hasArch(popup)) {
            g.fillStyle = css(ground);
            g.fillRect(0, 0, SIZE, SIZE);
        } else {
            this.popupMount(g);
        }
        const mark: RimMark = {
            angle: 0,
            width: 26,
            soft: 16,
            color: markColor(popup.option?.color ?? COLORS.white, this.popup),
            alpha: 0.3 + 0.7 * centerAlpha(popup.ring.pos),
        };
        const options = popup.ready && popup.level === 'options';
        if (options && hasArch(popup)) {
            this.drawArch(g, e, popup, ground);
        }
        this.paintRim(g, this.popup, options ? mark : undefined);
        drawPopup(this, g, popup, luminance(ground), e.pressed);
        this.finishPopup(e, g);
    }

    /** the selection popup: a roller of texts, a check mark at the active one, the headline in its field */
    private drawSelect(g: Context, e: KnobEngine, popup: SelectPopup, field: RGB): void {
        const { roll, store } = popup;
        const scene: ListScene = {
            kind: 'roller',
            rows: store.entries.map((name, i) =>
                name === undefined
                    ? undefined
                    : { icon: '', color: COLORS.white, name, value: '', active: i === popup.active },
            ),
            pos: roll.pos,
            pull: roll.pull,
            jump: roll.jump,
            selected: roll.selected,
            scroll: popup.scroll,
            accent: this.popup,
            field,
            wraps: store.total > KNOB_LIST_NO_WRAP_ENTRIES,
            empty: popup.ready ? e.text('noEntries') : '',
            press: e.pulse >= 0 ? clamp(1 - e.pulse / 0.2, 0, 1) : 0,
        };
        g.fillStyle = css(field);
        g.fillRect(0, 0, SIZE, SIZE);
        g.save();
        g.beginPath();
        g.arc(120, 120, 112, 0, 2 * Math.PI);
        g.clip();
        drawRoller(this, g, scene);
        drawListHead(this, g, popup.headline, scene, true);
        g.restore();
        this.paintRim(g, this.popup);
    }

    /**
     * The upper arch of the metal track with the options, both fade to the sides. A line that runs on to the rim cuts
     * both off: nothing is below it.
     */
    private drawArch(g: Context, e: KnobEngine, popup: KnobPopup, ground: RGB): void {
        this.drawArchWith(g, ground, this.popup, 1, arch => drawArchMenu(this, arch, popup, e.pressed));
    }

    /**
     * The arch with anything on it.
     *
     * @param g where to draw
     * @param ground the plain ground below the arch
     * @param accent color of joint, line and shine
     * @param alpha opacity of all of it, the arch of the media page fades in
     * @param menu draws the options on the layer of the arch
     */
    private drawArchWith(g: Context, ground: RGB, accent: RGB, alpha: number, menu: (arch: Context) => void): void {
        const arch = this.archLayer;
        const line = this.archLine;
        const finish = (): void => {
            maskArch(arch);
            if (line) {
                arch.globalCompositeOperation = 'destination-out';
                copy(arch, line.under);
                arch.globalCompositeOperation = 'source-over';
            }
            copy(g, arch, alpha);
        };
        arch.clearRect(0, 0, SIZE, SIZE);
        this.copyMetal(arch, archTone(ground), accent);
        this.copyJoint(arch, accent);
        finish();
        arch.clearRect(0, 0, SIZE, SIZE);
        menu(arch);
        finish();
        if (line) {
            this.copyColored(g, line.line, accent, alpha);
        }
    }

    /** cross-fade between the levels; a popup page has faded in from the page before and is kept as one */
    private finishPopup(e: KnobEngine, g: Context): void {
        if (e.cross > 0) {
            copy(g, this.crossLayer, smooth(e.cross));
        }
        if (e.pagePopup === undefined) {
            this.showOver(this.target, e.open);
            return;
        }
        copy(g, this.oldLayer, smooth(e.fade));
        copy(this.pageLayer, g);
        copy(this.target, g);
    }

    /** a text of the user interface */
    label: (key: KnobText) => string = key => key;

    /** width of a text */
    width(text: string, size: FontSize): number {
        return this.measure(text, size);
    }

    /** the glass fills with the brightness, the glow gets stronger */
    private drawBulb(g: Context, color: RGB, on: boolean, part: number): void {
        const [cx, cy, size] = [120, 93, 52];
        if (on) {
            const alpha = 0.18 + 0.42 * part;
            const glow = g.createRadialGradient(cx, cy - 5, 0, cx, cy - 5, 54);
            for (let i = 0; i <= 8; i++) {
                const q = i / 8;
                glow.addColorStop(q, css(color, alpha * (1 - q * q) ** 2));
            }
            g.save();
            // only in the field
            g.beginPath();
            g.arc(120, 120, FIELD_RADIUS, 0, 2 * Math.PI);
            g.clip();
            g.beginPath();
            g.rect(0, 120 - FIELD_FLAT, SIZE, SIZE);
            g.clip();
            g.fillStyle = glow;
            g.fillRect(cx - 54, cy - 59, 108, 108);
            g.restore();
        }
        const tone = on ? color : COLORS.off;
        this.namedIcon(g, 'lightbulb-outline', cx, cy, size, tone, { shadow: false });
        if (on && part > 0.004) {
            const top = cy + (size * (10 - 20 * part)) / 24;
            g.save();
            g.beginPath();
            g.rect(cx - size / 2, top, size, SIZE);
            g.clip();
            const bright = mixColor(color, COLORS.pureWhite, 0.35);
            this.namedIcon(g, 'lightbulb', cx, cy, size, color, { top: bright, shadow: false });
            g.restore();
        }
    }

    private drawOptions(g: Context, e: KnobEngine): void {
        const options = e.lampOptions.map((option): MenuOption => {
            const switchOn = option === 'power' && !e.lamp.on;
            const look = LAMP_OPTIONS[option];
            const text = option === 'power' ? (switchOn ? 'on' : 'off') : option === 'white' ? 'whiteTone' : option;
            return { icon: look.icon, text: e.text(text), color: switchOn ? COLORS.off : look.bottom, top: look.top };
        });
        drawMenu(this, g, options, e.ring, e.pressed);
    }

    private drawAdjust(g: Context, e: KnobEngine): void {
        const l = e.lamp;
        if (e.adjust === 'hue') {
            this.arc(g, 0, 360, WHEEL_RADIUS, 26, { r: 9, g: 10, b: 13 });
            for (let w = 0; w < 360; w += 2) {
                this.arc(g, w, w + 2.6, WHEEL_RADIUS, 23, pureHue(e.hueShown - w - 1));
            }
            const { x, y } = onCircle(0, WHEEL_RADIUS);
            this.disc(g, x, y, 18, COLORS.black);
            this.disc(g, x, y, 16.5, COLORS.white);
            this.disc(g, x, y, 13, pureHue(e.hueShown));
        } else {
            const white = e.adjust === 'white';
            const tone = (f: number): RGB => (white ? whiteTone(f) : mixColor(COLORS.pureWhite, pureHue(l.hue), f));
            this.colorArc(g, LAMP_LIMIT, 1, tone);
            const end = onCircle(LAMP_LIMIT, ARC_RADIUS);
            this.disc(g, end.x, end.y, 6, tone(1));
            const part = white ? e.whiteShown : e.saturationShown;
            this.handle(g, -LAMP_LIMIT + 2 * LAMP_LIMIT * part, tone(part));
        }
        const label = e.adjust === 'white' ? 'whiteTone' : e.adjust === 'hue' ? 'color' : 'saturation';
        this.text(g, e.text(label), 120, 146, 16, COLORS.white, { max: circleWidth(146, 4, 63) });
    }

    // ---- message -------------------------------------------------------------------------------------------------

    private renderNote(e: KnobEngine): void {
        const { note } = e;
        if (note?.grounds) {
            this.renderSignal(e, note, note.grounds);
            return;
        }
        if (note && note.look !== 'large') {
            this.renderNoteText(e, note);
            return;
        }
        if (e.closing || !note) {
            this.showOver(this.target, e.open);
            return;
        }
        this.drawNote(e);
        const g = this.overLayer;
        copy(g, this.noteLayer);
        if (e.textFade > 0) {
            // the text only, icon and heading stand still
            g.save();
            g.beginPath();
            g.rect(0, 100, SIZE, 140);
            g.clip();
            copy(g, this.noteOldLayer, smooth(e.textFade));
            g.restore();
        }
        this.paintRim(g, this.popup, this.drawNoteButtons(g, e, false));
        this.drawNoteTime(g, e, note, 180);
        this.showOver(this.target, e.open);
    }

    /**
     * The buttons of a message, returns the mark in the rim next to the selected one.
     *
     * @param g where to draw
     * @param e the engine
     * @param bottom at the bottom of the ring instead of the top, from left to right as well
     */
    private drawNoteButtons(g: Context, e: KnobEngine, bottom: boolean): RimMark | undefined {
        const buttons = e.noteButtons;
        const n = buttons.length;
        const half = n === 3 ? 21 : 28.5;
        const gap = n === 3 ? 44 : 60;
        const at = (i: number): number => {
            const angle = gap * (i - (n - 1) / 2);
            return bottom ? 180 - angle : angle;
        };
        buttons.forEach((button, i) => {
            const on = smooth(1 - Math.abs(i - e.ring.pos));
            this.drawButton(g, at(i), half, button, on, on > 0.5 && e.pressed);
        });
        const chosen = buttons[clamp(Math.round(e.ring.pos), 0, n - 1)];
        return (
            chosen && {
                angle: at(e.ring.pos),
                width: half + 0.5,
                soft: 6,
                color: mixColor(chosen.color, COLORS.pureWhite, 0.35),
                alpha: 1,
            }
        );
    }

    /** the time that is left as an arc in the rim around `middle` */
    private drawNoteTime(g: Context, e: KnobEngine, note: KnobNote, middle: number): void {
        if (note.seconds > 0) {
            const part = clamp(e.noteLeft / note.seconds, 0, 1);
            this.arc(g, middle - 60 * part, middle + 60 * part, 117, 3.2, COLORS.white);
        }
    }

    /** popupNotify4: nothing but the color of this second and the icon, at once and without the metal ring */
    private renderSignal(e: KnobEngine, note: KnobNote, grounds: readonly [RGB, ...RGB[]]): void {
        const g = this.target;
        g.fillStyle = css(grounds[Math.floor(e.overlayTime) % grounds.length] ?? grounds[0]);
        g.fillRect(0, 0, SIZE, SIZE);
        const name = note.icon ? glyphToName(note.icon) : undefined;
        if (name) {
            this.namedIcon(g, name, 120, 120, 150, note.color, { shadow: false });
        }
    }

    /** a message that looks like the headline: the picture before dimmed, straight text, an icon above it */
    private renderNoteText(e: KnobEngine, note: KnobNote): void {
        const g = this.target;
        const page = e.notePages[e.textPage];
        const key = `note ${e.overlaySerial} ${this.version} ${css(note.headingColor)}`;
        if (key !== this.newsKey) {
            this.newsKey = key;
            copy(this.newsLayer, this.underLayer);
            this.dampForNews(this.newsLayer, note.headingColor);
        }
        const over = this.overLayer;
        copy(over, this.newsLayer);
        this.paintRim(over, this.popup, this.drawNoteButtons(over, e, true));
        this.drawNoteTime(over, e, note, 0);
        const name = note.icon ? glyphToName(note.icon) : undefined;
        if (name) {
            const blink = note.color2 && Math.floor(e.overlayTime) % 2 === 1 ? note.color2 : note.color;
            this.namedIcon(over, name, 120, 40, 44, ensureContrast(blink, this.newsLuminance, 3));
        }
        copy(g, this.underLayer);
        copy(g, over, smooth(e.open));
        if (page) {
            this.drawNewsText(g, note, page, e.open, e.textTime);
        }
        if (e.open >= 1) {
            this.drawDots(g, e.textPage, e.textPages, 187);
        }
    }

    /** everything of the big message that stays while turning: icon, section of the text */
    private drawNote(e: KnobEngine): void {
        const g = this.noteLayer;
        const { note } = e;
        if (!note) {
            return;
        }
        this.popupMount(g);
        const ground = luminance(withLuminance(this.popup, 0.022, 0.6));
        const name = note.icon ? glyphToName(note.icon) : undefined;
        if (name) {
            const blink = note.color2 && Math.floor(e.overlayTime) % 2 === 1 ? note.color2 : note.color;
            this.namedIcon(g, name, 120, 126, 96, ensureContrast(blink, ground, 3), { shadow: false });
        }
        const section = e.noteSections[e.textPage] ?? '';
        const color = ensureContrast(note.textColor, this.mount.ringLuminance, 4.5);
        this.arcText(g, section, 180, MESSAGE_RADIUS, MESSAGE_FONT, color, { shadow: true });
        this.drawDots(g, e.textPage, e.textPages, 181);
    }

    private drawDots(g: Context, page: number, pages: number, y: number): void {
        if (pages > 6) {
            this.text(g, `${page + 1}/${pages}`, 120, y - 2, 12, COLORS.gray);
        } else if (pages > 1) {
            for (let i = 0; i < pages; i++) {
                const x = 120.5 + (i - (pages - 1) / 2) * 8;
                const here = i === page;
                this.disc(g, x, y + 1, here ? 2.6 : 1.7, here ? COLORS.white : hex(0x8a929b));
            }
        }
    }

    /** a piece of the ring with round corners, its size never depends on the text; `on` = 1 selected */
    private drawButton(
        g: Context,
        angle: number,
        half: number,
        { text, icon, color }: KnobNoteButton,
        on: number,
        pressed: boolean,
    ): void {
        const r0 = pressed ? 75 : 74;
        const r1 = pressed ? 110 : 111;
        const corner = 5;
        const dark = { r: 44, g: 48, b: 55 };
        const ground = mixColor(dark, color, on);
        /** the shape: a smaller piece with a round line around it */
        const shape = (grow: number, style: string | CanvasGradient): void => {
            const at = (r: number): number => half - ((corner / r) * 180) / Math.PI;
            g.beginPath();
            g.arc(120, 120, r1 - corner, rad(angle - at(r1)), rad(angle + at(r1)));
            g.arc(120, 120, r0 + corner, rad(angle + at(r0)), rad(angle - at(r0)), true);
            g.closePath();
            g.lineJoin = 'round';
            g.lineWidth = 2 * (corner + grow);
            g.strokeStyle = style;
            g.fillStyle = style;
            g.stroke();
            g.fill();
        };
        if (on > 0.01) {
            const { x, y } = onCircle(angle, 92);
            const glow = g.createRadialGradient(x, y, 0, x, y, 58);
            glow.addColorStop(0, css(color, 0.308 * on));
            glow.addColorStop(0.55, css(color, 0.168 * on));
            glow.addColorStop(1, css(color, 0));
            g.fillStyle = glow;
            g.fillRect(x - 58, y - 58, 116, 116);
        }
        g.save();
        g.translate(0, 1.5);
        shape(1, 'rgba(0,0,0,0.45)');
        g.restore();
        const tone = g.createRadialGradient(120, 120, r0, 120, 120, r1);
        tone.addColorStop(0, css(mixColor(ground, { r: 0, g: 0, b: 0 }, 0.28)));
        tone.addColorStop(0.55, css(ground));
        tone.addColorStop(1, css(mixColor(ground, COLORS.pureWhite, 0.22)));
        const line = mixColor(dark, color, 0.75);
        shape(0, on < 0.99 ? css(mixColor(line, ground, on)) : tone);
        if (on < 0.99) {
            shape(-1, tone);
        }
        const lum = luminance(ground);
        const ink = lum > 0.179 ? COLORS.black : ensureContrast(COLORS.white, lum, 4.5);
        const name = icon ? glyphToName(icon) : undefined;
        if (name) {
            const { x, y } = onCircle(angle, 92.5);
            this.namedIcon(g, name, x, y, 26, ink, { shadow: false });
            return;
        }
        const max = (82 * half) / 28.5;
        let shown = '';
        for (const char of text || icon) {
            if (this.measure(shown + char, 14) > max) {
                break;
            }
            shown += char;
        }
        this.arcText(g, shown, angle, 91.5, 14, ink);
    }

    // ---- headline ------------------------------------------------------------------------------------------------

    private renderNews(e: KnobEngine): void {
        const g = this.target;
        const { news } = e;
        const page = e.newsPages[e.textPage];
        if (!news || !page) {
            return;
        }
        const blink = news.ground2 !== undefined && Math.floor(e.overlayTime) % 2 === 1;
        const key = `${e.time} ${blink} ${e.contentSerial} ${this.version} ${css(this.rim)} ${css(this.field)}`;
        if (key !== this.newsKey) {
            this.newsKey = key;
            this.drawNewsGround(e, blink ? (news.ground2 ?? news.ground) : news.ground, blink);
        }
        copy(g, this.underLayer);
        copy(g, this.newsLayer, smooth(e.open));
        this.drawNewsText(g, news, page, e.open, e.textTime);
        if (e.open >= 1) {
            this.drawDots(g, e.textPage, e.textPages, 220);
        }
    }

    private drawNewsText(
        g: Context,
        news: Pick<KnobNews, 'headingColor' | 'textColor'>,
        page: NewsPage,
        open: number,
        time: number,
    ): void {
        const t = smooth(open);
        g.save();
        g.translate(0, Math.round(8 * (1 - t)));
        const heading = ensureContrast(news.headingColor, this.newsLuminance, 3);
        for (const line of page.heading) {
            this.outlined(g, line.text, line.y, page.size, heading, 3, t);
        }
        const body = ensureContrast(news.textColor, 0.03, 4.5);
        for (const line of page.lines) {
            this.outlined(g, line.text, line.y, 16, body, 2.5, t * smooth(time / 0.25));
        }
        g.restore();
    }

    /** luminance behind the text of the headline */
    private newsLuminance = 0;
    /** most frequent color of the picture of the screensaver that is drawn */
    private pictureColor: RGB = COLORS.metal;

    /** the screensaver without its clock, softened and dimmed, the clock small at the top, the rim in the color of the headline */
    private drawNewsGround(e: KnobEngine, ground: RGB, blink: boolean): void {
        const g = this.newsLayer;
        this.pictureColor = e.analog ? this.dialOf(e).tones.color : this.favoritPicture.color;
        const view = this.stillView(e, 0, true);
        if (e.analog) {
            // above the analog clock: only picture and rim, without hands and main icon
            copy(g, this.dialOf(e).layer);
        } else {
            this.paintMount(g, this.field, this.rim, true);
            this.drawGlow(g, e, view);
            this.newsClear = true;
            this.drawRing(g, e, view);
            this.newsClear = false;
        }
        this.dampForNews(g, ground);
        const rim = onMetal(withLuminance(ground, 0.25, 1.3), 3);
        this.paintRim(g, blink ? mixColor(COLORS.metal, rim, 0.4) : rim);
        // a dark spot behind the small clock
        const spot = g.createRadialGradient(120, 28, 8, 120, 28, 38);
        spot.addColorStop(0, 'rgba(8,10,13,0.85)');
        spot.addColorStop(0.5, 'rgba(8,10,13,0.6)');
        spot.addColorStop(1, 'rgba(8,10,13,0)');
        g.fillStyle = spot;
        g.fillRect(82, 8, 76, 60);
        this.outlined(g, e.time, 28, 16, COLORS.white, 1.5, 1);
    }

    /** softens and dims what a headline or a message covers, with a breath of its color */
    private dampForNews(g: Context, ground: RGB): void {
        const soft = this.softLayer;
        copy(soft, g);
        copy(g, soft);
        this.fade(g, 0.55);
        g.fillStyle = 'rgba(0,0,0,0.68)';
        g.fillRect(0, 0, SIZE, SIZE);
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = css(mixColor({ r: 0, g: 0, b: 0 }, ground, 0.05));
        g.fillRect(0, 0, SIZE, SIZE);
        g.globalCompositeOperation = 'source-over';
        // about what is left behind the text: the field or the picture, both dimmed
        const behind = mixColor({ r: 0, g: 0, b: 0 }, this.pictureColor, 0.32);
        this.newsLuminance = luminance(mixColor(behind, ground, 0.05));
    }

    private outlined(
        g: Context,
        text: string,
        cy: number,
        size: FontSize,
        color: RGB,
        radius: number,
        alpha: number,
    ): void {
        if (alpha <= 0.02) {
            return;
        }
        const x = Math.round(120 - this.measure(text, size) / 2);
        const y = Math.round(cy + 0.357 * size);
        g.save();
        g.font = cssFont(size);
        g.globalAlpha = Math.min(1, alpha);
        g.lineJoin = 'round';
        g.lineWidth = 2 * radius;
        g.strokeStyle = '#05070a';
        g.strokeText(text, x, y);
        g.fillStyle = css(color);
        g.fillText(text, x, y);
        g.restore();
    }
}

const HEAT_STOPS: readonly { at: number; color: RGB }[] = [
    { at: 0, color: { r: 31, g: 95, b: 224 } },
    { at: 0.3, color: { r: 58, g: 184, b: 238 } },
    { at: 0.5, color: { r: 247, g: 230, b: 124 } },
    { at: 0.68, color: { r: 240, g: 138, b: 31 } },
    { at: 0.86, color: { r: 227, g: 38, b: 26 } },
    { at: 1, color: { r: 216, g: 30, b: 20 } },
];

/** the scale of cardThermo2 */
/**
 * The most frequent color of a cover like the one of the weather picture: every second point, only inside of the
 * circle the knob shows. From the pixels of the loaded file, nothing is read back from a canvas.
 *
 * @param picture RGBA, 112 x 112
 * @returns the color
 */
export function coverColor(picture: Uint8ClampedArray): RGB {
    const { width, height } = KNOB_IMAGE_COVER;
    const points: WeightedColor[] = [];
    for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
            const a = x - 55.5;
            const b = y - 55.5;
            if (a * a + b * b <= 55 * 55) {
                const at = 4 * (y * width + x);
                points.push({ r: picture[at] ?? 0, g: picture[at + 1] ?? 0, b: picture[at + 2] ?? 0, w: 1 });
            }
        }
    }
    return dominantColor(points);
}

function heatColor(f: number): RGB {
    const i = Math.max(
        1,
        HEAT_STOPS.findIndex(stop => f <= stop.at),
    );
    const [a, b] = [HEAT_STOPS[i - 1], HEAT_STOPS[i]];
    return a && b ? mixColor(a.color, b.color, (f - a.at) / (b.at - a.at)) : COLORS.orange;
}
