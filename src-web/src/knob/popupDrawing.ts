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
    ShutterPopup,
    sliderPart,
    SliderPopup,
    TimerPopup,
} from './popups';
import { circleWidth, labelBig, labelSmall } from './text';

type Context = CanvasRenderingContext2D;
type Pen = Pick<
    KnobRenderer,
    'text' | 'width' | 'namedIcon' | 'disc' | 'arc' | 'groove' | 'colorArc' | 'handle' | 'label'
>;

/** half the angle of the scales */
const LIMIT = 135;
const TIMER_SET = hex(0xffb870);
const TIMER_OVER = hex(0xff5a3c);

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

/**
 * The options on the ring: three places at the top, the middle one is chosen.
 *
 * @param pen the renderer
 * @param g where to draw
 * @param options all of them
 * @param ring where the ring stands
 * @param pressed the button is held
 */
export function drawMenu(
    pen: Pick<Pen, 'text' | 'namedIcon' | 'disc'>,
    g: Context,
    options: readonly MenuOption[],
    ring: RingState,
    pressed: boolean,
): void {
    const layout: RingLayout = { places: 8, radius: 94, radiusTop: 86, icon: 24, iconTop: 32, iconPreview: 16 };
    const n = options.length;
    const { pos, speed } = ring;
    const labels = labelAlpha(speed);
    const places: number[] = [];
    for (let k = Math.ceil(pos - 1.7); k <= pos + 1.7; k++) {
        if (n > 2 || (k >= 0 && k < n)) {
            places.push(k);
        }
    }
    places.sort((a, b) => Math.abs(b - pos) - Math.abs(a - pos));
    for (const k of places) {
        const option = options[((k % n) + n) % n];
        const d = k - pos;
        const o = ringPlace(layout, 'window', n, d);
        if (!option || o.alpha <= 0.02) {
            continue;
        }
        const w = (o.angle * Math.PI) / 180;
        const cx = Math.round(120 + o.radius * Math.sin(w));
        const cy = Math.round(120 - o.radius * Math.cos(w));
        const big = labelBig(d);
        const small = Math.abs(d) < 0.8 ? labelSmall(d) : o.small;
        // an icon without a text stands in the middle of the track
        const lift = option.text === '' ? 0 : Math.round(6 * small + 8 * big);
        let size = o.icon;
        if (Math.abs(d) < 0.5 && pressed) {
            size = 28;
            pen.disc(g, cx, cy - lift, 21, option.color, 0.22);
        }
        const name = isIconGlyph(option.icon) ? (glyphToName(option.icon) ?? '') : option.icon;
        pen.namedIcon(g, name, cx, cy - lift, size, option.color, { top: option.top, alpha: o.alpha });
        const alpha = o.alpha * small * labels;
        pen.text(g, option.text, cx, cy + 12, 12, COLORS.gray, { alpha, max: 66, shadow: true });
        pen.text(g, option.text, cx, cy + 17, 16, COLORS.white, { alpha: big * labels, max: 84, shadow: true });
    }
}

/** the field in the middle and the scale on the track; `ground` = luminance of the field */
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
    if (popup.level === 'options') {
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

/** place and size of the picture, `bar` = height of the box above it */
const COVER = { x: 84, y: 72, width: 72, height: 48, bar: 6 } as const;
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
        rect(g, '#b3a58c', x, ground - 4, width, 4);
        rect(g, '#f2f4f6', x + 18, top + 6, width - 36, ground - top - 10);
        g.fillStyle = view;
        g.fillRect(x + 20, top + 8, width - 40, ground - top - 12);
        rect(g, '#f2f4f6', x + width / 2 - 1, top + 8, 2, ground - top - 12);
        return;
    }
    g.fillStyle = view;
    g.fillRect(x, top, width, ground - top);
    rect(g, FRAME, x + width / 2 - 1, top, 2, ground - top);
}

/** the slats of a shutter or the wide fields of a gate, they come out of the box */
function drawSlats(g: Context, gate: boolean, length: number): void {
    const { x, y, width, bar } = COVER;
    const top = y + bar;
    const slat = gate ? 10.5 : 5;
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
            for (let k = 0; k < 4; k++) {
                rect(g, '#8593a0', x + 4 + k * field, at + 3, field - 4, slat - 6.5);
            }
        }
    }
}

/** striped cloth that gets wider towards the front, with a waved edge */
function drawCloth(g: Context, length: number): void {
    const { x, y, width, height, bar } = COVER;
    const top = y + bar;
    const stripes = 8;
    const wave = Math.min(4, length);
    const out = (9 * length) / (height - bar);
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
    rect(g, gate ? '#8a949e' : FRAME, x - 3, y, width + 6, height + (gate ? 0 : 3));
    drawBehind(g, look);
    cover(1 - open, 1);
    if (target !== undefined) {
        if (target < open) {
            cover(1 - target, 0.45);
        }
        const at = top + way * (1 - target);
        rect(g, '#000', x - 6, at - 2, width + 12, 4);
        rect(g, '#ffc24a', x - 6, at - 1, width + 12, 2);
    }
    rect(g, gate ? '#aeb8c2' : '#e8edf1', x - 5, y, width + 10, bar);
    rect(g, '#9aa6b1', x - 5, y + bar - 1, width + 10, 1);
    g.restore();
}

function drawShutter(pen: Pen, g: Context, popup: ShutterPopup, ground: number): void {
    const { position } = popup;
    const tone = ensureContrast(COLORS.blue, ground, 3);
    if (popup.level === 'adjust') {
        const tilt = popup.adjusting === 'tilt';
        const light = onMetal(COLORS.blue, 3);
        pen.groove(g, LIMIT);
        pen.colorArc(g, LIMIT, popup.targetShown, () => light);
        const now = tilt ? popup.tilt : position;
        if (now !== undefined) {
            // where it stands now
            const at = -LIMIT + (2 * LIMIT * now) / 100;
            pen.arc(g, at - 1.5, at + 1.5, 93, 17, COLORS.white);
        }
        pen.handle(g, -LIMIT + 2 * LIMIT * popup.targetShown);
        if (tilt) {
            pen.namedIcon(g, 'blinds-horizontal', 120, 97, 44, tone, { shadow: false });
        } else {
            drawCover(g, popup.cover, popup.openShown, popup.openPart(popup.targetShown * 100));
        }
        pen.text(g, `${popup.target} %`, 120, 140, 24, COLORS.white, { max: room(140) });
        pen.text(g, pen.label(popup.adjusting), 120, 161, 12, COLORS.gray, { max: room(161) });
        return;
    }
    drawCover(g, popup.cover, popup.openShown, popup.sent === undefined ? undefined : popup.openPart(popup.sent));
    if (position === undefined) {
        pen.text(g, popup.title, 120, 141, 14, COLORS.white, { max: room(141) });
        pen.text(g, popup.stateText, 120, 160, 12, COLORS.gray, { max: room(160) });
        return;
    }
    pen.text(g, `${position} %`, 120, 135, 24, popup.drives ? tone : COLORS.white, { max: room(137) });
    pen.text(g, popup.title, 120, 153, 12, COLORS.white, { max: room(153) });
    pen.text(g, popup.stateText, 120, 167, 12, COLORS.gray, { max: room(167) });
}

// ---- timer -------------------------------------------------------------------------------------------------------

function drawTimer(pen: Pen, g: Context, popup: TimerPopup, ground: number): void {
    const color = popupColor(popup);
    const own = ensureContrast(color, ground, 3);
    const two = (v: number): string => String(v).padStart(2, '0');
    const setting = popup.level === 'adjust';
    const end = 360 * popup.arcShown;
    const light = onMetal(color, 3);
    if (popup.level === 'options') {
        // the track belongs to the options, the time that is left runs in the rim like the one of a message
        pen.arc(g, 0, popup.over ? 0 : end, 117, 3.2, COLORS.white);
    } else {
        pen.groove(g, 180);
        pen.arc(g, 0, end, 93, 12, light);
        if (popup.left > 0) {
            pen.handle(g, end);
        }
        pen.namedIcon(g, 'timer-outline', 120, 89, 32, own, { shadow: false });
    }
    const y = popup.level === 'options' ? 118 : 128;
    const minutes = two(popup.minutes);
    const digits = pen.width(minutes, 40);
    const colon = pen.width(':', 40);
    const seconds = pen.width('00', 40);
    const left = 120 - (digits + colon + seconds) / 2;
    const at = [left + digits / 2, left + digits + colon + seconds / 2] as const;
    const ink = (part: 'minutes' | 'seconds'): RGB => (setting && popup.part !== part ? COLORS.gray : COLORS.white);
    pen.text(g, minutes, at[0], y, 40, popup.over ? own : ink('minutes'));
    pen.text(g, ':', left + digits + colon / 2, y - 2, 40, popup.over ? own : COLORS.gray);
    pen.text(g, two(popup.seconds), at[1], y, 40, popup.over ? own : ink('seconds'));
    if (setting) {
        g.fillStyle = css(own);
        g.fillRect(Math.round(at[popup.part === 'minutes' ? 0 : 1] - 22), y + 20, 44, 3);
    }
    pen.text(g, popup.title, 120, y + 33, 12, popup.level === 'options' ? COLORS.white : COLORS.gray, {
        max: room(y + 33),
    });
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
