/** Draws the popups of shutter, timer, fan and slider with the tools of the {@link KnobRenderer}. */
import type { KnobCoverKind } from '../../../src/lib/types/knob';
import { glyphToName } from '../icons/iconData';
import { COLORS, css, ensureContrast, hex, mixColor, onMetal, type RGB } from './colors';
import type { KnobRenderer } from './KnobRenderer';
import { isIconGlyph } from './messages';
import { clamp, labelAlpha, type RingLayout, ringPlace, type RingState } from './motion';
import {
    FanPopup,
    type KnobPopup,
    type KnobSlider,
    type PopupOption,
    SelectPopup,
    ShutterPopup,
    sliderPart,
    SliderPopup,
    TimerPopup,
} from './popups';
import { circleWidth, type FontSize, labelBig, labelParts, labelSmall } from './text';

type Context = CanvasRenderingContext2D;
type Pen = Pick<
    KnobRenderer,
    'text' | 'width' | 'namedIcon' | 'disc' | 'arc' | 'groove' | 'colorArc' | 'handle' | 'label'
>;

/** half the angle of the scales */
const LIMIT = 135;
const TIMER_SET = hex(0xffb870);
const TIMER_OVER = hex(0xff5a3c);
/** a scale without its value */
const SCALE_GROUND: RGB = { r: 57, g: 60, b: 67 };

/** color of the light in the rim */
export function popupColor(popup: KnobPopup): RGB {
    if (popup instanceof TimerPopup) {
        return popup.over ? TIMER_OVER : popup.runs ? COLORS.orange : popup.paused ? COLORS.yellow : TIMER_SET;
    }
    if (popup instanceof FanPopup) {
        return popup.on ? popup.lit : COLORS.off;
    }
    if (popup instanceof SliderPopup) {
        return popup.shown?.color ?? COLORS.blue;
    }
    if (popup instanceof SelectPopup) {
        // until its content is there a neutral blue
        return popup.color ?? hex(0x7f9cc0);
    }
    return COLORS.blue;
}

/** width of the field in the middle at a height */
function room(y: number): number {
    return circleWidth(y, 4, 63);
}

/** an entry of a menu with the color of its icon, with two from the lower to the upper end */
export interface MenuOption {
    /** character of the icon font or name of the icon */
    icon: string;
    text: string;
    color: RGB;
    top?: RGB | undefined;
}

/** places of the options on the metal: three of them, 44 degrees apart */
const MENU: RingLayout = { places: 8, radius: 94, radiusTop: 86, icon: 24, iconTop: 32, iconPreview: 16 };

/**
 * The options at the top: three places, the middle one is chosen.
 *
 * @param pen the renderer
 * @param g where to draw
 * @param options all of them
 * @param ring where the ring stands
 * @param pressed the button is held
 * @param arch on the arch: {@link maskArch} fades what moves out, not the place in the ring
 */
export function drawMenu(
    pen: Pick<Pen, 'text' | 'namedIcon' | 'disc'>,
    g: Context,
    options: readonly MenuOption[],
    ring: RingState,
    pressed: boolean,
    arch = false,
): void {
    const n = options.length;
    const { pos, speed } = ring;
    const labels = labelAlpha(speed);
    const reach = arch ? 1.95 : 1.7;
    const places: number[] = [];
    for (let k = Math.ceil(pos - reach); k <= pos + reach; k++) {
        if (n > 2 || (k >= 0 && k < n)) {
            places.push(k);
        }
    }
    places.sort((a, b) => Math.abs(b - pos) - Math.abs(a - pos));
    for (const k of places) {
        const option = options[((k % n) + n) % n];
        const d = k - pos;
        const o = ringPlace(MENU, 'window', n, d);
        const shown = arch ? 1 : o.alpha;
        if (!option || shown <= 0.02) {
            continue;
        }
        const w = (o.angle * Math.PI) / 180;
        const radius = arch
            ? Math.min(MENU.radius, MENU.radiusTop + (MENU.radius - MENU.radiusTop) * (1 - o.focus))
            : o.radius;
        const cx = Math.round(120 + radius * Math.sin(w));
        const cy = Math.round(120 - radius * Math.cos(w));
        const big = labelBig(d);
        const small = Math.abs(d) < 0.8 ? labelSmall(d) : arch ? 1 : o.small;
        // an icon without a text stands in the middle of the track
        const lift = option.text === '' ? 0 : Math.round(6 * small + 8 * big);
        let size = arch ? Math.max(MENU.icon, o.icon) : o.icon;
        if (Math.abs(d) < 0.5 && pressed) {
            size = 28;
            pen.disc(g, cx, cy - lift, 21, option.color, 0.22);
        }
        const name = isIconGlyph(option.icon) ? (glyphToName(option.icon) ?? '') : option.icon;
        pen.namedIcon(g, name, cx, cy - lift, size, option.color, { top: option.top, alpha: shown });
        // the texts: never the small and the big version of the same word at once
        const parts = Math.abs(d) < 0.8 ? labelParts(d) : { small, big };
        const alpha = shown * parts.small * labels;
        pen.text(g, option.text, cx, cy + 12, 12, COLORS.gray, { alpha, max: 66, shadow: true });
        pen.text(g, option.text, cx, cy + 17, 16, COLORS.white, { alpha: parts.big * labels, max: 84, shadow: true });
    }
}

// ---- arch: shutter and timer -------------------------------------------------------------------------------------

/**
 * Shutter and timer have only the upper arch of the metal track with the options on it, everything below is free. Seen
 * from the middle of the display the arch is complete up to `from` degrees on both sides of the top and gone `length`
 * degrees later. Icons and labels fade with it, so the outer part of the neighbours is already on its way out.
 */
const ARCH_FADE = { from: 45, length: 25 } as const;

/** how metal and ground get the same material */
interface ArchStyle {
    /** tone of the metal: 0 = its own, 1 = the one of the ground; undefined = the black metal as it is */
    tint: number | undefined;
    /** color of the ground: 1 = the one of the content, 0 = anthracite like the metal */
    content: number;
}

/** the drafts, `tinted` is the look */
const ARCH_STYLES = {
    /** black metal on a colored ground */
    now: { tint: undefined, content: 1 },
    /** A: the metal takes the color of the ground, half or completely */
    tintedLight: { tint: 0.5, content: 1 },
    tinted: { tint: 1, content: 1 },
    /** B: the ground is anthracite like the metal, without or with a breath of the color */
    neutral: { tint: 1, content: 0 },
    neutralHint: { tint: 1, content: 0.3 },
} satisfies Readonly<Record<string, ArchStyle>>;
const ARCH_STYLE: ArchStyle = ARCH_STYLES.tinted;
/**
 * The line at the inner edge of the arch: 0 = it fades with the metal, 1 and 2 = it leaves the joint 50 degrees beside
 * the top and runs on to the rim, 1 in a sweep, 2 in a curve and then level. Below it there is neither metal nor an
 * option. Geometry: `buildArchLine` in `mount.ts`.
 */
export const ARCH_LINE: 0 | 1 | 2 = 2;
/** usual tone of the metal */
const ANTHRACITE = hex(0x1b1e23);

/**
 * The plain ground below the arch.
 *
 * @param content dark tone of the color of the content, the ground of the other popups
 */
export function archGround(content: RGB): RGB {
    return mixColor(ANTHRACITE, content, ARCH_STYLE.content);
}

/**
 * Tone the relief of the metal is laid on, undefined = the black metal as it is. Also for the whole ring of light, fan
 * and slider, whose ground is the field.
 */
export function archTone(ground: RGB): RGB | undefined {
    return ARCH_STYLE.tint === undefined ? undefined : mixColor(ANTHRACITE, ground, ARCH_STYLE.tint);
}

/**
 * Fades everything on a layer with the arch and its options.
 *
 * @param g the layer
 */
export function maskArch(g: Context): void {
    const { from, length } = ARCH_FADE;
    // starts at the bottom and runs clockwise
    const fade = g.createConicGradient(Math.PI / 2, 120, 120);
    for (const [angle, alpha] of [
        [-180, 0],
        [-from - length, 0],
        [-from, 1],
        [from, 1],
        [from + length, 0],
        [180, 0],
    ] as const) {
        fade.addColorStop((angle + 180) / 360, `rgba(0,0,0,${alpha})`);
    }
    g.save();
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, 240, 240);
    g.restore();
}

/** the options on the arch */
export function drawArchMenu(pen: Pen, g: Context, popup: KnobPopup, pressed: boolean): void {
    drawMenu(pen, g, popup.options.map(menuOption), popup.ring, pressed, true);
}

/** only the upper arch of the metal track, and only while there are options */
export function hasArch(popup: KnobPopup): boolean {
    return popup instanceof ShutterPopup || popup instanceof TimerPopup;
}

/** a line of text in the free area: its middle and font */
interface TextLine {
    y: number;
    size: FontSize;
}

/** name of the value that is set, in the place of the label of the chosen option */
const ARCH_HEADING: TextLine = { y: 51, size: 16 };
/** the scale next to the rim: radius and width */
const SCALE = { radius: 104, width: 10 } as const;
/** circles that limit the texts: within the scale and within the rim */
const SCALE_EDGE = 94;
const RIM_EDGE = 106;

/**
 * The picture of a shutter without its frame, `bar` = height of the box above it. Its upper corners just fit below the
 * inner edge of the arch.
 */
const COVER = { x: 79, y: 78, width: 82, height: 86, bar: 8 } as const;
/** number, name and state below the picture */
const SHUTTER_NUMBER: TextLine = { y: 182, size: 24 };
const SHUTTER_NAME: TextLine = { y: 200, size: 14 };
const SHUTTER_STATE: TextLine = { y: 214, size: 12 };

/** the time of a timer, smaller from 100 minutes on */
const TIMER = { y: 125, sizes: [64, 56, 40], width: 184, line: 60, icon: { y: 72, size: 40 } } as const;
const TIMER_NAME: TextLine = { y: 172, size: 16 };
/** "ready at" below the name: an icon and the time of day */
const TIMER_END = { y: 194, icon: 16, gap: 4, size: 14 } as const;

/** everything within the rim; `ground` = luminance of the field or of the plain ground */
export function drawPopup(pen: Pen, g: Context, popup: KnobPopup, ground: number, pressed: boolean): void {
    if (!popup.ready) {
        pen.text(g, '…', 120, 137, 24, COLORS.gray);
        pen.text(g, popup.title, 120, 163, 12, COLORS.gray, { max: room(163) });
        return;
    }
    if (popup instanceof ShutterPopup) {
        drawShutter(pen, g, popup, ground);
    } else if (popup instanceof TimerPopup) {
        drawTimer(pen, g, popup, ground);
    } else if (popup instanceof FanPopup) {
        drawFan(pen, g, popup, ground);
    } else if (popup instanceof SliderPopup) {
        drawSlider(pen, g, popup, ground);
    }
    if (popup.level === 'options' && !hasArch(popup)) {
        drawMenu(pen, g, popup.options.map(menuOption), popup.ring, pressed);
    }
}

function menuOption({ icon, text, color, enabled }: PopupOption): MenuOption {
    return { icon, text, color: enabled ? color : mixColor(COLORS.off, COLORS.metal, 0.4) };
}

/** a big number with a small unit behind it, both together in the middle */
function bigValue(pen: Pen, g: Context, value: string, unit: string, y: number): void {
    const width = pen.width(value, 40);
    const own = unit ? pen.width(unit, 16) + 5 : 0;
    pen.text(g, value, 120 - own / 2, y, 40, COLORS.white);
    if (unit) {
        pen.text(g, unit, 120 + width / 2 + 2.5, y + 8, 16, COLORS.gray);
    }
}

// ---- shutter -----------------------------------------------------------------------------------------------------

const FRAME = '#c9d1d9';

/** there is no picture of blinds, curtains and windows yet, they look like a shutter */
type CoverLook = 'shutter' | 'awning' | 'gate';

function coverLook(kind: KnobCoverKind): CoverLook {
    return kind === 'awning' || kind === 'gate' ? kind : 'shutter';
}

function rect(g: Context, color: string, x: number, y: number, width: number, height: number): void {
    g.fillStyle = color;
    g.fillRect(x, y, width, height);
}

/** what is seen when it is open: a window with a view, the door to a terrace or a garage */
function drawBehind(g: Context, look: CoverLook): void {
    const { x, y, width, height, bar } = COVER;
    const top = y + bar;
    const ground = y + height;
    if (look === 'gate') {
        // dark, lighter on the floor
        const inside = g.createLinearGradient(0, top, 0, ground);
        inside.addColorStop(0, '#10141a');
        inside.addColorStop(0.72, '#262d36');
        inside.addColorStop(0.73, '#59626c');
        inside.addColorStop(1, '#7c8690');
        g.fillStyle = inside;
        g.fillRect(x, top, width, ground - top);
        return;
    }
    const view = g.createLinearGradient(0, top, 0, ground);
    view.addColorStop(0, '#4f9fdd');
    view.addColorStop(0.6, '#cfe9f6');
    view.addColorStop(0.61, '#5f9d5c');
    view.addColorStop(1, '#3a7340');
    if (look === 'awning') {
        rect(g, '#d9cdb8', x, top, width, ground - top);
        rect(g, '#b3a58c', x, ground - 7, width, 7);
        rect(g, '#f2f4f6', x + 17, top + 13, width - 34, ground - top - 20);
        g.fillStyle = view;
        g.fillRect(x + 20, top + 16, width - 40, ground - top - 26);
        rect(g, '#f2f4f6', x + width / 2 - 1.5, top + 16, 3, ground - top - 26);
        return;
    }
    g.fillStyle = view;
    g.fillRect(x, top, width, ground - top);
    rect(g, FRAME, x + width / 2 - 1.5, top, 3, ground - top);
}

/** the slats of a shutter or the wide fields of a gate, they come out of the box */
function drawSlats(g: Context, gate: boolean, length: number): void {
    const { x, y, width, height, bar } = COVER;
    const top = y + bar;
    // whole slats and fields when it is closed
    const slat = (height - bar) / (gate ? 4 : 11);
    g.beginPath();
    g.rect(x, top, width, length);
    g.clip();
    for (let end = length; end > 0; end -= slat) {
        const at = top + end - slat;
        rect(g, gate ? '#98a5b1' : '#b4bfc9', x, at, width, slat);
        rect(g, '#e4eaef', x, at, width, 1);
        rect(g, '#5f6c78', x, at + slat - 1, width, 1);
        if (gate) {
            const field = (width - 4) / 4;
            for (let i = 0; i < 4; i++) {
                rect(g, '#8593a0', x + 5 + i * field, at + 5, field - 6, slat - 10);
            }
        }
    }
}

/** striped cloth that gets wider towards the front, with a waved edge */
function drawCloth(g: Context, length: number): void {
    const { x, y, width, height, bar } = COVER;
    const top = y + bar;
    const stripes = 8;
    const wave = Math.min(6, length);
    const out = (10 * length) / (height - bar);
    const upper = (k: number): number => x + 3 + (k * (width - 6)) / stripes;
    const lower = (k: number): number => x + 3 - out + (k * (width - 6 + 2 * out)) / stripes;
    const edge = top + length - wave;
    for (let k = 0; k < stripes; k++) {
        g.fillStyle = k % 2 ? '#f4ead6' : '#e0703a';
        g.beginPath();
        g.moveTo(upper(k), top);
        g.lineTo(upper(k + 1), top);
        g.lineTo(lower(k + 1), edge);
        g.quadraticCurveTo((lower(k) + lower(k + 1)) / 2, edge + 2 * wave, lower(k), edge);
        g.closePath();
        g.fill();
    }
    rect(g, 'rgba(0,0,0,0.25)', lower(0), edge - 1, lower(stripes) - lower(0), 1);
}

/**
 * A window with its shutter, a door with its awning or a garage with its gate. All of them come down from the top.
 *
 * @param g where to draw
 * @param kind what it is
 * @param open open part 0-1
 * @param target open part that is set, drawn half transparent and with a line
 */
function drawCover(g: Context, kind: KnobCoverKind, open: number, target: number | undefined): void {
    const { x, y, width, height, bar } = COVER;
    const look = coverLook(kind);
    const gate = look === 'gate';
    const top = y + bar;
    // the cloth stops above the floor, or nothing of the door would be seen
    const way = look === 'awning' ? 0.8 * (height - bar) : height - bar;
    const cover = (part: number, alpha: number): void => {
        if (part <= 0.004) {
            return;
        }
        g.save();
        g.globalAlpha = alpha;
        if (look === 'awning') {
            drawCloth(g, way * part);
        } else {
            drawSlats(g, gate, way * part);
        }
        g.restore();
    };
    g.save();
    rect(g, gate ? '#8a949e' : FRAME, x - 4, y, width + 8, height + (gate ? 0 : 4));
    drawBehind(g, look);
    cover(1 - open, 1);
    if (target !== undefined) {
        if (target < open) {
            cover(1 - target, 0.45);
        }
        const at = top + way * (1 - target);
        rect(g, '#000', x - 7, at - 2.5, width + 14, 5);
        rect(g, '#ffc24a', x - 7, at - 1.5, width + 14, 3);
    }
    rect(g, gate ? '#aeb8c2' : '#e8edf1', x - 5, y, width + 10, bar);
    rect(g, '#9aa6b1', x - 5, y + bar - 1, width + 10, 1);
    g.restore();
}

/** the scale for the position around the picture, `now` = where it stands, `target` = what is set, both in percent */
function drawPositionScale(pen: Pen, g: Context, target: number, now: number | undefined): void {
    const { radius, width } = SCALE;
    const angle = (percent: number): number => -LIMIT + (2 * LIMIT * percent) / 100;
    pen.arc(g, -LIMIT, LIMIT, radius, width, SCALE_GROUND, { round: true });
    if (target > 0) {
        pen.arc(g, -LIMIT, angle(target), radius, width, onMetal(COLORS.blue, 3), { round: true });
    }
    if (now !== undefined) {
        pen.arc(g, angle(now) - 1.3, angle(now) + 1.3, radius, width + 4, COLORS.white);
    }
    drawKnob(pen, g, angle(target));
}

/** the handle on the scale next to the rim */
function drawKnob(pen: Pen, g: Context, angle: number): void {
    const w = (angle * Math.PI) / 180;
    const [x, y] = [120 + SCALE.radius * Math.sin(w), 120 - SCALE.radius * Math.cos(w)];
    pen.disc(g, x, y, 8.5, COLORS.black);
    pen.disc(g, x, y, 7, COLORS.white);
}

/** a line in the middle, cut at the circle with the radius `edge` */
function drawLine(pen: Pen, g: Context, text: string, { y, size }: TextLine, color: RGB, edge: number): void {
    pen.text(g, text, 120, y, size, color, { max: circleWidth(y, size / 3, edge) });
}

function drawShutter(pen: Pen, g: Context, popup: ShutterPopup, ground: number): void {
    const { position } = popup;
    const tone = ensureContrast(COLORS.blue, ground, 3);
    if (popup.level === 'adjust') {
        const tilt = popup.adjusting === 'tilt';
        drawPositionScale(pen, g, popup.targetShown * 100, tilt ? popup.tilt : position);
        if (tilt) {
            pen.namedIcon(g, 'blinds-horizontal', 120, 120, 80, tone, { shadow: false });
        } else {
            drawCover(g, popup.cover, popup.openShown, popup.openPart(popup.targetShown * 100));
        }
        drawLine(pen, g, `${popup.target} %`, SHUTTER_NUMBER, COLORS.white, SCALE_EDGE);
        drawLine(pen, g, pen.label(popup.adjusting), ARCH_HEADING, COLORS.white, SCALE_EDGE);
        // it stands in the gap of the scale
        drawLine(pen, g, popup.title, SHUTTER_NAME, COLORS.gray, RIM_EDGE);
        return;
    }
    drawCover(g, popup.cover, popup.openShown, popup.sent === undefined ? undefined : popup.openPart(popup.sent));
    if (position === undefined) {
        drawLine(pen, g, popup.title, { ...SHUTTER_NUMBER, size: 16 }, COLORS.white, RIM_EDGE);
        drawLine(pen, g, popup.stateText, SHUTTER_NAME, COLORS.gray, RIM_EDGE);
        return;
    }
    drawLine(pen, g, `${position} %`, SHUTTER_NUMBER, popup.drives ? tone : COLORS.white, RIM_EDGE);
    drawLine(pen, g, popup.title, SHUTTER_NAME, COLORS.white, RIM_EDGE);
    drawLine(pen, g, popup.stateText, SHUTTER_STATE, COLORS.gray, RIM_EDGE);
}

// ---- timer -------------------------------------------------------------------------------------------------------

function drawTimer(pen: Pen, g: Context, popup: TimerPopup, ground: number): void {
    const color = popupColor(popup);
    const own = ensureContrast(color, ground, 3);
    const two = (v: number): string => String(v).padStart(2, '0');
    const setting = popup.level === 'adjust';
    const end = 360 * popup.arcShown;
    if (popup.level === 'options') {
        // the options stand where the scale is, the time that is left runs in the rim like the one of a message
        pen.arc(g, 0, popup.over ? 0 : end, 117, 4, COLORS.white);
    } else {
        pen.arc(g, 0, 360, SCALE.radius, SCALE.width, SCALE_GROUND);
        pen.arc(g, 0, end, SCALE.radius, SCALE.width, onMetal(color, 3));
        if (popup.left > 0) {
            drawKnob(pen, g, end);
        }
        pen.namedIcon(g, 'timer-outline', 120, TIMER.icon.y, TIMER.icon.size, own, { shadow: false });
    }
    const { y } = TIMER;
    const minutes = two(popup.minutes);
    const size = TIMER.sizes.find(q => pen.width(`${minutes}:00`, q) <= TIMER.width) ?? 40;
    const digits = pen.width(minutes, size);
    const colon = pen.width(':', size);
    const seconds = pen.width('00', size);
    const left = 120 - (digits + colon + seconds) / 2;
    const at = [left + digits / 2, left + digits + colon + seconds / 2] as const;
    const ink = (part: 'minutes' | 'seconds'): RGB => (setting && popup.part !== part ? COLORS.gray : COLORS.white);
    pen.text(g, minutes, at[0], y, size, popup.over ? own : ink('minutes'));
    pen.text(g, ':', left + digits + colon / 2, y - 3, size, popup.over ? own : COLORS.gray);
    pen.text(g, two(popup.seconds), at[1], y, size, popup.over ? own : ink('seconds'));
    if (setting) {
        g.fillStyle = css(own);
        g.fillRect(Math.round(at[popup.part === 'minutes' ? 0 : 1] - TIMER.line / 2), y + 28, TIMER.line, 4);
    }
    const options = popup.level === 'options';
    drawLine(pen, g, popup.title, TIMER_NAME, options ? COLORS.white : COLORS.gray, options ? RIM_EDGE : SCALE_EDGE);
    if (popup.finishAt !== undefined) {
        const { y: line, icon, gap, size: font } = TIMER_END;
        const time = `${two(Math.floor(popup.finishAt / 60))}:${two(popup.finishAt % 60)}`;
        const width = pen.width(time, font);
        const from = 120 - Math.floor((icon + gap + width) / 2);
        pen.namedIcon(g, 'clock-check-outline', from + icon / 2, line, icon, COLORS.gray, { shadow: false });
        pen.text(g, time, from + icon + gap + Math.floor(width / 2), line, font, COLORS.gray);
    }
}

// ---- fan ---------------------------------------------------------------------------------------------------------

function drawFan(pen: Pen, g: Context, popup: FanPopup, ground: number): void {
    const own = popup.on ? ensureContrast(popup.lit, ground, 3) : COLORS.off;
    const name = glyphToName(popup.icon) ?? 'fan';
    g.save();
    if (name.startsWith('fan')) {
        g.translate(120, 93);
        g.rotate((popup.angle * Math.PI) / 180);
        g.translate(-120, -93);
    }
    const top = popup.on ? mixColor(own, COLORS.pureWhite, 0.35) : undefined;
    pen.namedIcon(g, name, 120, 93, 48, own, { top, shadow: false });
    g.restore();
    const unit = popup.fine ? (popup.max === 100 ? '%' : '') : `/ ${popup.max}`;
    const state = pen.label(popup.on ? 'on' : 'off');
    if (popup.level === 'options') {
        const value = popup.on && popup.hasValue ? `${popup.speed} ${unit}`.trimEnd() : state;
        pen.text(g, value, 120, 131, 24, popup.on ? COLORS.white : COLORS.gray, { max: room(131) });
        pen.text(g, popup.title, 120, 151, 12, COLORS.white, { max: room(151) });
        pen.text(g, popup.mode, 120, 167, 12, COLORS.gray, { max: room(167) });
        return;
    }
    const light = onMetal(popupColor(popup), 3);
    if (popup.fine) {
        pen.groove(g, LIMIT);
        pen.colorArc(g, LIMIT, popup.partShown, () => light);
        pen.handle(g, -LIMIT + 2 * LIMIT * popup.partShown);
    } else {
        const part = (2 * LIMIT) / popup.max;
        const lit = popup.on ? popup.speed : 0;
        for (let i = 0; i < popup.max; i++) {
            const from = -LIMIT + i * part + 2;
            const to = -LIMIT + (i + 1) * part - 2;
            pen.arc(g, from - 1.2, to + 1.2, 93, 17, { r: 9, g: 10, b: 13 });
            pen.arc(g, from, to, 93, 12, i < lit ? light : { r: 57, g: 60, b: 67 });
        }
    }
    if (popup.on) {
        bigValue(pen, g, String(popup.speed), unit, 137);
    } else {
        pen.text(g, state, 120, 137, 24, COLORS.gray, { max: room(137) });
    }
    pen.text(g, popup.title, 120, 163, 12, COLORS.gray, { max: room(163) });
}

// ---- slider ------------------------------------------------------------------------------------------------------

/** the value, with a sign where there are values below zero */
function signed(slider: KnobSlider): string {
    return (slider.min < 0 && slider.value > 0 ? '+' : '') + String(slider.value).replace('-', '−');
}

function drawSlider(pen: Pen, g: Context, popup: SliderPopup, ground: number): void {
    const { sliders, shown } = popup;
    if (!shown) {
        pen.text(g, popup.title, 120, 120, 14, COLORS.white, { max: room(120) });
        return;
    }
    if (popup.level !== 'options') {
        // up to three scales inside of each other, the active one is wide
        const radii = sliders.length === 1 ? [93] : sliders.length === 2 ? [102, 84] : [105, 92, 79];
        const narrow = sliders.length > 1;
        sliders.forEach((slider, i) => {
            const active = slider === shown;
            const radius = radii[i] ?? 93;
            const width = narrow ? (active ? 9 : 4) : 12;
            const angle = (part: number): number => -LIMIT + 2 * LIMIT * clamp(part, 0, 1);
            const color = onMetal(slider.color, 3);
            const zero = angle(sliderPart(slider, slider.zero));
            const to = angle(slider.shown);
            pen.arc(g, -LIMIT, LIMIT, radius, width + (narrow ? 3 : 5), { r: 9, g: 10, b: 13 }, { round: true });
            pen.arc(g, -LIMIT, LIMIT, radius, width, { r: 57, g: 60, b: 67 }, { round: true });
            const lit = active ? color : mixColor(color, COLORS.metal, 0.35);
            pen.arc(g, Math.min(zero, to), Math.max(zero, to), radius, width, lit, { round: true });
            if (active) {
                const w = (to * Math.PI) / 180;
                const [x, y] = [120 + radius * Math.sin(w), 120 - radius * Math.cos(w)];
                const size = narrow ? 6.5 : 8;
                pen.disc(g, x, y, size + 1.5, COLORS.black);
                pen.disc(g, x, y, size, COLORS.white);
            }
        });
    }
    const own = ensureContrast(shown.color, ground, 3);
    const title = shown.title || popup.title;
    bigValue(pen, g, signed(shown), '', 118);
    pen.text(g, title, 120, 147, 14, own, { max: room(147) });
    if (popup.title !== title) {
        pen.text(g, popup.title, 120, 165, 12, COLORS.gray, { max: room(165) });
    }
}
