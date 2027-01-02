/**
 * Draws the QR page of the knob with the tools of the {@link KnobRenderer}: the code on a bright ground with the headline
 * around the top, and one entry (network, password, switch) at a time. Dimensions: `qr.ts`.
 */
import { COLORS, css, hex, type RGB } from './colors';
import type { KnobRenderer } from './KnobRenderer';
import { isOn, type KnobItem } from './messages';
import { centerAlpha } from './motion';
import { knobQrModules, MONO_ADVANCE, qrBox, qrCharKind, QR_GROUP, qrTitle, type QrValue, qrValue } from './qr';
import { monoFont } from './text';

type Context = CanvasRenderingContext2D;
type Pen = Pick<KnobRenderer, 'text' | 'width' | 'iconAt' | 'arcText'>;

const GROUND = hex(0xf2f4f5);
const INK = hex(0x16212c);
const PILL = { on: hex(0x1d7a3a), off: hex(0x39434e) } as const;
const MARK = hex(0x4a5866);
const CHARS: Readonly<Record<ReturnType<typeof qrCharKind>, RGB>> = {
    blank: hex(0x4fb8ee),
    digit: COLORS.yellow,
    letter: COLORS.pureWhite,
    sign: hex(0xff9d5c),
};
/** px an entry moves to the side on the way to the next one */
const SLIDE = 42;

/**
 * The code as large as possible in the middle of the bright display.
 *
 * @param pen tools of the renderer
 * @param g where to draw
 * @param text text of the code
 * @param title headline, '' = without
 * @param rim color of the line around the display
 */
export function drawQrCode(pen: Pen, g: Context, text: string, title: string, rim: RGB): void {
    g.fillStyle = css(GROUND);
    g.fillRect(0, 0, 240, 240);
    g.strokeStyle = css(rim);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(120, 120, 119, 0, 2 * Math.PI);
    g.stroke();
    const code = knobQrModules(text);
    const box = qrBox(code?.size ?? 29);
    if (code) {
        // one path: no seams between two modules where a pixel of the display is not a whole number of the screen
        g.fillStyle = '#000';
        g.beginPath();
        for (let row = 0; row < code.size; row++) {
            for (let col = 0; col < code.size; col++) {
                if (code.get(row, col)) {
                    g.rect(box.at + col * box.module, box.at + row * box.module, box.module, box.module);
                }
            }
        }
        g.fill();
    }
    if (title !== '') {
        const line = qrTitle(title, box, (t, size) => pen.width(t, size));
        pen.arcText(g, line.text, 0, line.radius, line.size, INK);
    }
}

function drawValue(g: Context, { size, height, lines, grouped }: QrValue, cx: number, cy: number): void {
    const advance = MONO_ADVANCE * size;
    const gap = grouped ? QR_GROUP.gap : 0;
    g.font = monoFont(size);
    lines.forEach((line, n) => {
        const gaps = Math.floor((line.length - 1) / QR_GROUP.length) * gap;
        const x = Math.round(cx - (line.length * advance + gaps) / 2);
        const y = Math.round(cy + (n - (lines.length - 1) / 2) * height + 0.36 * size);
        line.forEach((char, i) => {
            g.fillStyle = css(CHARS[qrCharKind(char)]);
            g.fillText(char === ' ' ? '\u2423' : char, x + i * advance + Math.floor(i / QR_GROUP.length) * gap, y);
        });
    });
}

/** what {@link drawQrInfo} shows */
export interface QrInfoScene {
    items: readonly KnobItem[];
    /** the entry that is the password */
    password: KnobItem | undefined;
    /** headline of the page, the name of a switch */
    title: string;
    /** where the wheel stands, in entries */
    pos: number;
    on: string;
    off: string;
}

/**
 * One entry in the middle: icon, name and value or switch, at the bottom the marks of all entries.
 *
 * @param pen tools of the renderer
 * @param g where to draw, the field is there already
 * @param scene what to show
 */
export function drawQrInfo(pen: Pen, g: Context, { items, password, title, pos, on, off }: QrInfoScene): void {
    const n = items.length;
    const place = Math.floor(pos + 0.5);
    const at = ((place % n) + n) % n;
    const item = items[at];
    if (!item) {
        return;
    }
    const x = 120 - (pos - place) * SLIDE;
    const alpha = n > 1 ? centerAlpha(pos) : 1;
    pen.iconAt(g, item.icon, x, 35, 34, item.color, { top: item.top, alpha });
    const isSwitch = item.kind === 'switch';
    pen.text(g, isSwitch ? title : item.name, x, 64, 14, COLORS.gray, { alpha, max: 150 });
    g.save();
    g.globalAlpha = alpha;
    if (isSwitch) {
        const active = isOn(item);
        g.lineCap = 'round';
        g.lineWidth = 34;
        g.strokeStyle = css(active ? PILL.on : PILL.off);
        g.beginPath();
        g.moveTo(x - 19, 112);
        g.lineTo(x + 19, 112);
        g.stroke();
        g.fillStyle = css(COLORS.pureWhite);
        g.beginPath();
        g.arc(x + (active ? 19 : -19), 112, 13, 0, 2 * Math.PI);
        g.fill();
        pen.text(g, active ? on : off, x, 152, 24, COLORS.white, { alpha, max: 150 });
    } else if (item.value !== '') {
        drawValue(g, qrValue(item.value, item === password), x, 128);
    }
    g.restore();
    if (n < 2) {
        return;
    }
    g.save();
    g.lineCap = 'round';
    for (let k = 0; k < n; k++) {
        const middle = 90 + ((n - 1) / 2 - k) * 11;
        g.lineWidth = k === at ? 5 : 4;
        g.strokeStyle = css(k === at ? COLORS.white : MARK);
        g.beginPath();
        g.arc(120, 120, 107, ((middle - 2.5) * Math.PI) / 180, ((middle + 2.5) * Math.PI) / 180);
        g.stroke();
    }
    g.restore();
}
