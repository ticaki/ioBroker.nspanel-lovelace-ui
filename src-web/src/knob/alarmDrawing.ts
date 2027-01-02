/**
 * Draws the alarm and unlock page of the knob, the door of a safe, with the tools of the {@link KnobRenderer}: a wheel
 * with digits that turns as one rigid part, a window that stands still above it like a magnifier, behind them the bolts
 * and the door. What stands still (plate, track) is calculated once by `buildSafe()` in `mount.ts`.
 */
import { ALARM_FLASH, ALARM_PLATE, ALARM_PLACES, type AlarmDeck } from './alarm';
import { COLORS, css, ensureContrast, hex, mixColor, type RGB } from './colors';
import type { KnobRenderer } from './KnobRenderer';
import { centerAlpha, clamp, smooth } from './motion';
import { type RimMark, SAFE } from './mount';
import { circleWidth, cssFont, type FontSize } from './text';
import { KNOB_ALARM_MAX_DIGITS, type KnobText } from '../../../src/lib/types/knob';

type Context = CanvasRenderingContext2D;
type Pen = Pick<KnobRenderer, 'text' | 'width' | 'iconAt' | 'namedIcon' | 'disc'>;

const RED = hex(0xff5a45);
const GREEN = hex(0x6fdc8c);
const BRASS = hex(0xe2b254);
const STEEL = hex(0x9aa7b5);
const INLAY: RGB = { r: 240, g: 236, b: 224 };
const INK = hex(0x161616);
/** behind everything, also the field while the scene changes */
export const ALARM_GROUND = hex(0x0c0e11);

/** middle of the digits */
const DIGITS = 88;
const DIGIT = { size: 22, line: 0.8 } as const;
const PLATE = { width: 32, height: 27, corner: 6, icon: 20, bright: 1 } as const;
/** the same below the window */
const BIG_DIGIT = { size: 34, line: 1 } as const;
const BIG_PLATE = { width: 36, height: 29, corner: 6, icon: 26, bright: 1.12 } as const;
/** the window at the top */
const WINDOW = { x: 100, y: 14, width: 40, height: 36, corner: 7 } as const;
/** lines at the outer edge of the wheel */
const TICK = { from: 107.5, long: 104.5, to: 112 } as const;
const BOLTS = [0, 45, 135, 180, 225, 315] as const;
/** the handle of the door */
const HANDLE = { y: 110, reach: 27, hub: 15 } as const;
const PANE = { x: 72, y: 100, width: 96, height: 27, corner: 6, middle: 113.5 } as const;
const ROLLER = { y: 122, line: 26, radius: 56 } as const;

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** degrees of a place against the turning direction of the clock: 30 each, beside the plate 45 */
function placeAngle(place: number): number {
    return place <= 9 ? 30 * place : 270 + 45 * (place - 9);
}

/** how far the wheel is turned with a position at the top, degrees */
function wheelAngle(pos: number): number {
    const turns = Math.floor(pos / ALARM_PLACES);
    return 360 * turns + placeAngle(pos - turns * ALARM_PLACES);
}

/** the lines at the edge, degrees like {@link placeAngle}: a long one at every place */
const TICKS: readonly { angle: number; long: boolean }[] = [
    ...Array.from({ length: 45 }, (_, i) => ({ angle: 6 * i, long: i % 5 === 0 })),
    ...Array.from({ length: 16 }, (_, i) => ({ angle: 270 + 5.625 * i, long: i % 8 === 0 })),
];

/** color of the rim: it tells the state */
export function alarmColor(deck: AlarmDeck): RGB {
    if (deck.state === 'wrong' || (deck.locked && deck.state !== 'good')) {
        return RED;
    }
    if (deck.state === 'good') {
        return GREEN;
    }
    return !deck.ready ? COLORS.orange : deck.state === 'options' ? BRASS : STEEL;
}

/** color of the latch and the mark in the rim */
function topColor(deck: AlarmDeck): RGB {
    return deck.look.roll > 0.5 || deck.top === ALARM_PLATE ? BRASS : COLORS.white;
}

/** the mark in the rim above the window; none while nothing can be chosen there */
export function alarmMark(deck: AlarmDeck): RimMark | undefined {
    if (deck.look.roll > 0.5 || !deck.ready) {
        return undefined;
    }
    const alpha = (0.3 + 0.7 * centerAlpha(deck.wheel.pos)) * (1 - deck.look.dim);
    return { angle: 0, width: 26, soft: 16, color: topColor(deck), alpha };
}

/** the whole rim lights up when a digit is taken */
export function alarmFlash(deck: AlarmDeck, rim: RGB): RimMark | undefined {
    return deck.flash > 0
        ? { angle: 0, width: 400, soft: 1, color: rim, alpha: deck.flash / ALARM_FLASH.take }
        : undefined;
}

function triangle(g: Context, points: readonly (readonly [number, number])[], color: string): void {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.fill();
}

/** the latch at the top: the wheel takes it along and it jumps back half way between two places */
export function drawAlarmLatch(g: Context, deck: AlarmDeck): void {
    const { pos } = deck.wheel;
    g.save();
    g.globalAlpha = 1 - deck.look.dim;
    g.translate(120, 0);
    g.rotate(rad(-26 * (pos - Math.round(pos))));
    triangle(
        g,
        [
            [-8, 1],
            [8, 1],
            [0.5, 15.5],
        ],
        '#000',
    );
    triangle(
        g,
        [
            [-6, 0],
            [6, 0],
            [0, 13],
        ],
        css(topColor(deck)),
    );
    g.restore();
}

function ringPath(g: Context, inner: number, outer: number): void {
    g.beginPath();
    g.arc(120, 120, outer, 0, 2 * Math.PI);
    g.arc(120, 120, inner, 0, 2 * Math.PI, true);
}

// ---------------------------------------------------------------------------------------------------------------
// wheel

/** how everything on the wheel is colored */
interface Tone {
    /** 1 = as it is, less = dimmed */
    force: number;
    /** opacity of the digits */
    white: number;
    icon: string;
}

/** a passage of the engraving: where it is drawn beside its place, its color, undefined = the thing itself */
type Engraving = { x: number; y: number; color: string } | undefined;

function drawDigits(g: Context, big: boolean, { white }: Tone, engraving: Engraving): void {
    const { size, line } = big ? BIG_DIGIT : DIGIT;
    g.font = cssFont(14, size);
    g.fillStyle = engraving?.color ?? css(INLAY, white);
    for (let digit = 0; digit < 10; digit++) {
        const text = String(digit);
        g.save();
        g.rotate(rad(-placeAngle(digit)));
        const base = 0.357 * size - DIGITS;
        g.fillText(text, -g.measureText(text).width / 2, base);
        if (digit === 6 || digit === 9) {
            // upside down one would be taken for the other
            g.fillRect(-0.24 * size, base + 2, 0.48 * size, 2 * line);
        }
        g.restore();
    }
}

function drawTicks(g: Context, { white }: Tone, engraving: Engraving): void {
    g.strokeStyle = engraving?.color ?? css(INLAY, white);
    for (const long of [false, true]) {
        g.lineWidth = long ? 2.4 : 1.5;
        g.beginPath();
        for (const tick of TICKS) {
            if (tick.long === long) {
                const w = rad(-tick.angle);
                const from = long ? TICK.long : TICK.from;
                g.moveTo(from * Math.sin(w), -from * Math.cos(w));
                g.lineTo(TICK.to * Math.sin(w), -TICK.to * Math.cos(w));
            }
        }
        g.stroke();
    }
}

function drawPlate(pen: Pen, g: Context, big: boolean, { force, icon }: Tone, engraving: Engraving): void {
    const { width, height, corner, icon: size, bright } = big ? BIG_PLATE : PLATE;
    g.save();
    g.rotate(rad(-placeAngle(ALARM_PLATE)));
    g.beginPath();
    g.roundRect(-width / 2, -DIGITS - height / 2, width, height, corner);
    if (engraving) {
        g.fillStyle = engraving.color;
        g.fill();
    } else {
        const shade = g.createLinearGradient(0, -DIGITS - height / 2, 0, -DIGITS + height / 2);
        const tone = (part: number): string =>
            css({ r: BRASS.r * part * bright, g: BRASS.g * part * bright, b: BRASS.b * part * bright });
        shade.addColorStop(0, tone(0.78));
        shade.addColorStop(1, tone(0.9));
        g.globalAlpha = 0.25 + 0.75 * force;
        g.fillStyle = shade;
        g.fill();
        g.globalAlpha = 1;
        pen.namedIcon(g, icon, 0, -DIGITS, size, INK, { alpha: 0.95, shadow: false });
    }
    g.restore();
}

/** the wheel in the clip of the caller; the light comes from the upper left wherever it stands */
function drawWheel(pen: Pen, g: Context, angle: number, big: boolean, tone: Tone): void {
    const passes: Engraving[] = [
        { x: -0.8, y: -0.8, color: 'rgba(0,0,0,0.6)' },
        { x: 0.8, y: 0.8, color: `rgba(255,255,255,${0.24 * tone.force})` },
        undefined,
    ];
    for (const pass of passes) {
        g.save();
        g.translate(120 + (pass?.x ?? 0), 120 + (pass?.y ?? 0));
        g.rotate(rad(angle));
        drawDigits(g, big, tone, pass);
        drawPlate(pen, g, big, tone, pass);
        if (!big) {
            drawTicks(g, tone, pass);
        }
        g.restore();
    }
}

/** the milled inner edge, it shows that the whole part turns */
function drawMilling(g: Context, angle: number): void {
    g.strokeStyle = 'rgba(6,6,6,0.6)';
    g.lineWidth = 2.2;
    g.beginPath();
    for (let w = 2; w < 360; w += 4) {
        const a = rad(w + angle);
        g.moveTo(120 + 69.5 * Math.sin(a), 120 - 69.5 * Math.cos(a));
        g.lineTo(120 + 73 * Math.sin(a), 120 - 73 * Math.cos(a));
    }
    g.stroke();
}

function windowPath(g: Context, more = 0): void {
    const { x, y, width, height, corner } = WINDOW;
    g.roundRect(x - more, y - more, width + 2 * more, height + 2 * more, corner + more);
}

function drawWindow(pen: Pen, g: Context, deck: AlarmDeck, angle: number, tone: Tone, rim: RGB): void {
    const on = 1 - deck.look.dim;
    for (let i = 0; i < 5; i++) {
        // a shadow of 5 px around it
        g.strokeStyle = `rgba(0,0,0,${0.5 * on * (1 - i / 5)})`;
        g.lineWidth = 1.1;
        g.beginPath();
        windowPath(g, i + 1.2);
        g.stroke();
    }
    g.save();
    g.beginPath();
    windowPath(g);
    g.clip();
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(WINDOW.x, WINDOW.y, WINDOW.width, WINDOW.height);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(10,10,10,${on})`;
    g.fillRect(WINDOW.x, WINDOW.y, WINDOW.width, WINDOW.height);
    // it lights up when a digit is taken
    g.fillStyle = css(rim, on * 0.05 * (1 + (9 * deck.flash) / ALARM_FLASH.take));
    g.fillRect(WINDOW.x, WINDOW.y, WINDOW.width, WINDOW.height);
    g.globalCompositeOperation = 'source-over';
    drawWheel(pen, g, angle, true, tone);
    g.restore();
    const frame = g.createLinearGradient(WINDOW.x, WINDOW.y, WINDOW.x + WINDOW.width, WINDOW.y + WINDOW.height);
    frame.addColorStop(0, '#f4f7fa');
    frame.addColorStop(0.45, '#8d98a4');
    frame.addColorStop(1, '#4a525b');
    g.globalAlpha = on;
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.beginPath();
    windowPath(g, 1.1);
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeStyle = frame;
    g.beginPath();
    windowPath(g);
    g.stroke();
    g.globalAlpha = 1;
}

/** the line of light between door and wheel */
function drawJoint(g: Context, color: RGB): void {
    const from = 67.6;
    const to = 77;
    const light = g.createRadialGradient(120, 120, from, 120, 120, to);
    const at = (r: number, alpha: number): void => light.addColorStop((r - from) / (to - from), css(color, alpha));
    at(from, 0);
    at(68.6, 0.75);
    at(69.9, 0.75);
    at(70.6, 0.3);
    for (let i = 1; i <= 4; i++) {
        at(70.6 + 1.6 * i, 0.3 * (1 - i / 4) ** 2);
    }
    g.fillStyle = light;
    ringPath(g, from, to);
    g.fill();
}

// ---------------------------------------------------------------------------------------------------------------
// door

/** behind open bolts the gap shines in the color of the state */
function drawGap(g: Context, color: RGB, open: number): void {
    const light = g.createRadialGradient(120, 120, 56, 120, 120, 70);
    light.addColorStop(0, css(color, 0.88 * open));
    light.addColorStop(0.35, css(color, 0.44 * open));
    light.addColorStop(1, css(color, 0.09 * open));
    g.fillStyle = light;
    ringPath(g, SAFE.plate, SAFE.wheel);
    g.fill();
}

/** the bolts; open they stand in the door */
function drawBolts(g: Context, open: number): void {
    const from = 47 - 9 * open;
    const to = 68 - 11.5 * open;
    g.save();
    ringPath(g, 51, SAFE.wheel - 0.2);
    g.clip();
    for (const angle of BOLTS) {
        g.save();
        g.translate(120, 120);
        g.rotate(rad(angle));
        const round = g.createLinearGradient(-4.5, 0, 4.5, 0);
        round.addColorStop(0, '#3c434b');
        round.addColorStop(0.25, '#eef3f7');
        round.addColorStop(0.45, '#b9c3cc');
        round.addColorStop(1, '#4b545d');
        g.fillStyle = 'rgba(5,7,8,0.8)';
        g.beginPath();
        g.roundRect(-5.3, -to - 0.8, 10.6, to - from + 1.6, 2.5);
        g.fill();
        g.fillStyle = round;
        g.beginPath();
        g.roundRect(-4.5, -to, 9, to - from, 2);
        g.fill();
        g.restore();
    }
    g.restore();
}

/** the handle: five arms with balls around a hub */
function drawHandle(g: Context, turn: number, alpha: number): void {
    if (alpha < 0.02) {
        return;
    }
    const { y, reach, hub } = HANDLE;
    const shape = new Path2D();
    shape.arc(0, 0, hub, 0, 2 * Math.PI);
    for (let i = 0; i < 5; i++) {
        const w = rad(turn + 72 * i);
        const [sin, cos] = [Math.sin(w), -Math.cos(w)];
        const [x, half] = [reach * sin, 2.25];
        // all parts run in the same direction: where they overlap the shape has no holes
        shape.moveTo(half * cos, -half * sin);
        shape.lineTo(x + half * cos, reach * cos - half * sin);
        shape.lineTo(x - half * cos, reach * cos + half * sin);
        shape.lineTo(-half * cos, half * sin);
        shape.closePath();
        shape.moveTo(x + 4.6, reach * cos);
        shape.arc(x, reach * cos, 4.6, 0, 2 * Math.PI);
    }
    g.save();
    g.translate(121.5, y + 2.5);
    g.globalAlpha = 0.5 * alpha;
    g.fillStyle = '#000';
    g.fill(shape, 'nonzero');
    g.translate(-1.5, -2.5);
    g.globalAlpha = alpha;
    const [light, dark] = [hex(0xf2f6f9), hex(0x6d7883)];
    const arms = g.createRadialGradient(0, 0, hub, 0, 0, reach + 5);
    arms.addColorStop(0, css(mixColor(light, dark, 0.36)));
    arms.addColorStop(1, css(mixColor(light, dark, 0.2)));
    g.fillStyle = arms;
    g.fill(shape, 'nonzero');
    const disc = g.createLinearGradient(-hub, -hub, hub, hub);
    disc.addColorStop(0, css(mixColor(light, dark, 0.22)));
    disc.addColorStop(1, css(mixColor(light, dark, 0.78)));
    g.fillStyle = disc;
    g.beginPath();
    g.arc(0, 0, hub, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = '#12161a';
    g.beginPath();
    g.arc(0, 0, 13, 0, 2 * Math.PI);
    g.fill();
    g.restore();
}

/** the field of the code, let into the door: its lower edge catches the light */
function drawPane(g: Context, shift: number, alpha: number): void {
    const { x, y, width, height, corner } = PANE;
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    g.roundRect(x + shift, y, width, height, corner);
    g.fillStyle = '#0a0d10';
    g.fill();
    const edge = g.createLinearGradient(0, y, 0, y + height);
    edge.addColorStop(0, '#000');
    edge.addColorStop(0.5, '#59636d');
    edge.addColorStop(1, '#cfd8df');
    g.strokeStyle = edge;
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
}

interface Dots {
    x: number;
    y: number;
    size: number;
    /** width they have together */
    room: number;
    alpha: number;
    color: RGB;
    count: number;
    /** an empty one for the next digit */
    next: boolean;
    /** seconds the newest one is still bigger */
    pop: number;
}

/** one dot per digit */
function drawDots(pen: Pen, g: Context, { x, y, size, room, alpha, color, count, next, pop }: Dots): void {
    const all = count + (next && count < KNOB_ALARM_MAX_DIGITS ? 1 : 0);
    if (!all) {
        return;
    }
    const step = Math.min(2 * size + 5, room / all);
    const r = Math.min(size, step / 2 - 1);
    for (let i = 0; i < all; i++) {
        const cx = x + (i - (all - 1) / 2) * step;
        if (i < count) {
            pen.disc(g, cx, y, i === count - 1 ? r * (1 + (0.7 * pop) / ALARM_FLASH.dot) : r, color, alpha);
            continue;
        }
        g.strokeStyle = css(COLORS.gray, 0.9 * alpha);
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(cx, y, Math.max(1.5, r - 1), 0, 2 * Math.PI);
        g.stroke();
    }
}

/** the actions as a roller with three lines, the one in the middle is chosen */
function drawRoller(pen: Pen, g: Context, deck: AlarmDeck, alpha: number): void {
    const { y: middle, line, radius } = ROLLER;
    g.save();
    g.globalAlpha = alpha;
    const ground = g.createLinearGradient(0, 82, 0, 162);
    for (const [at, color] of [
        [0, '#0a0d10'],
        [0.32, '#2b323a'],
        [0.5, '#39424b'],
        [0.68, '#2b323a'],
        [1, '#0a0d10'],
    ] as const) {
        ground.addColorStop(at, color);
    }
    g.fillStyle = ground;
    g.beginPath();
    g.arc(120, 120, radius, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = css(BRASS);
    g.fillRect(68, 108, 104, 1);
    g.fillRect(68, 135, 104, 1);
    for (const side of [-1, 1]) {
        const at = (x: number, y: number): [number, number] => [120 + side * x, middle + y];
        triangle(g, [at(53, -5), at(53, 5), at(47.5, 0)], css(BRASS));
    }
    g.restore();
    deck.data.actions.forEach(({ text }, i) => {
        const d = i - deck.roller.pos;
        const n = Math.abs(d);
        if (n > 1.6) {
            return;
        }
        const y = Math.round(middle + line * d);
        const room = circleWidth(y, 6, 53);
        // the big and the small version are never there at once
        const front = smooth((0.5 - n) / 0.15);
        const back = smooth((n - 0.35) / 0.15) * (1 - smooth((n - 1) / 0.5));
        pen.text(g, text, 120, y, pen.width(text, 16) <= 98 ? 16 : 14, COLORS.white, {
            alpha: alpha * front,
            max: Math.min(room, 100),
        });
        pen.text(g, text, 120, y, 12, COLORS.gray, { alpha: 0.95 * alpha * back, max: Math.min(room, 84) });
    });
    drawDots(pen, g, {
        ...{ x: 120, y: 76, size: 3, room: 50, alpha, color: COLORS.white, count: deck.length },
        ...{ next: false, pop: deck.pop },
    });
}

export interface AlarmScene {
    deck: AlarmDeck;
    /** headline of the page, '' = without: behind the page selection it stands between the arrows */
    title: string;
    text: (key: KnobText) => string;
    /** color of the rim */
    rim: RGB;
}

/** what stands in the field of the code */
function drawCode(pen: Pen, g: Context, { deck, text }: AlarmScene, x: number, alpha: number): void {
    const { state, data } = deck;
    const line = (content: string, size: FontSize, color: RGB): void =>
        pen.text(g, content, x, 113, size, color, { alpha, max: 90 });
    const dots = (count: number, color: RGB, next: boolean): void =>
        drawDots(pen, g, { x, y: PANE.middle, size: 4.5, room: 86, alpha, color, count, next, pop: deck.pop });
    if (state === 'wrong') {
        line(text('wrong'), 16, RED);
    } else if (state === 'silent') {
        line(text('noAnswer'), 12, COLORS.orange);
    } else if (state === 'empty') {
        line(text('codeMissing'), 14, COLORS.orange);
    } else if (state === 'wait') {
        dots(deck.dots, deck.waitingDark ? COLORS.gray : COLORS.white, false);
    } else if (deck.locked) {
        line(`${Math.ceil(deck.rest)} s`, 16, RED);
    } else if (!deck.ready) {
        line(data.hint, 14, COLORS.orange);
    } else {
        dots(deck.length, COLORS.white, state === 'input');
    }
}

function drawDoor(pen: Pen, g: Context, scene: AlarmScene, shine: RGB): void {
    const { deck, title, text } = scene;
    const { state, data, look, ready } = deck;
    const good = state === 'good';
    const locked = deck.locked && !good;
    const lit = deck.dark ? 0.15 : 1;
    const own = ensureContrast(data.color, 0.008, 3);
    const nameSize = (name: string): FontSize => (pen.width(name, 14) <= 80 ? 14 : 12);
    const handle = (1 - look.pane) * (1 - look.roll);
    if (handle > 0.02) {
        drawHandle(g, 150 * look.bolt, handle);
        const open = good && deck.opened;
        pen.iconAt(g, open ? 'lock-open' : data.icon, 120, HANDLE.y, 20, open ? GREEN : own, {
            alpha: handle * (open ? 1 : lit),
        });
        const name = good ? (open ? text('open') : deck.sentText) : title;
        pen.text(g, name, 120, 147, nameSize(name), good ? shine : COLORS.white, {
            alpha: handle,
            max: 84,
            shadow: true,
        });
    }
    const pane = look.pane * (1 - look.roll);
    if (pane > 0.02) {
        const { shake } = deck;
        const shift = shake > 0 ? (6 * Math.sin(45 * shake) * shake) / ALARM_FLASH.wrong : 0;
        const alert = state === 'wrong' || locked;
        pen.iconAt(g, alert ? 'key-alert-outline' : data.icon, 120 + shift, 84, 20, alert ? RED : own, {
            alpha: pane * (state === 'wrong' ? 1 : lit),
        });
        drawPane(g, shift, pane);
        drawCode(pen, g, scene, 120 + shift, pane);
        const plate =
            ready && deck.top === ALARM_PLATE && (state === 'input' || state === 'empty' || state === 'options');
        const [only, more] = data.actions;
        const deleted = deck.gone > 0;
        const below = deleted
            ? text('deleted')
            : locked
              ? text('locked')
              : plate
                ? only && !more
                    ? only.text
                    : text('options')
                : title;
        const color = deleted ? COLORS.orange : plate && !locked ? BRASS : COLORS.gray;
        pen.text(g, below, 120, 143, nameSize(below), color, { alpha: pane, max: 84, shadow: true });
    }
    if (look.roll > 0.02) {
        drawRoller(pen, g, deck, look.roll);
    }
}

/**
 * The page without its rim, mark and latch.
 *
 * @param pen tools of the renderer
 * @param g where to draw
 * @param ground what stands still
 * @param scene what to show
 */
export function drawAlarm(pen: Pen, g: Context, ground: HTMLCanvasElement, scene: AlarmScene): void {
    const { deck, rim } = scene;
    const { look } = deck;
    const force = 1 - 0.68 * look.dim;
    const tone: Tone = { force, white: 0.86 * force, icon: deck.several ? 'menu-open' : 'lock-open' };
    const angle = wheelAngle(deck.wheel.pos);
    g.fillStyle = css(ALARM_GROUND);
    g.fillRect(0, 0, 240, 240);
    g.drawImage(ground, 0, 0, 240, 240);
    const shine = !deck.ready && !deck.locked && deck.state !== 'good' ? COLORS.orange : GREEN;
    if (look.bolt > 0.02) {
        drawGap(g, shine, look.bolt);
    }
    drawBolts(g, clamp(look.bolt, 0, 1));
    g.save();
    // everywhere but below the window
    g.beginPath();
    g.rect(0, 0, 240, 240);
    windowPath(g);
    g.clip('evenodd');
    drawMilling(g, angle);
    drawWheel(pen, g, angle, false, tone);
    g.restore();
    drawWindow(pen, g, deck, angle, { ...tone, white: force }, rim);
    drawJoint(g, rim);
    drawDoor(pen, g, scene, shine);
}
