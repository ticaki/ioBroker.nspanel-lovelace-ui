/**
 * Draws the lists of the knob with the tools of the {@link KnobRenderer}: the roller, the mirrored ellipse and the
 * headline in its field. The page and the selection popup use the same drawing. Dimensions: `list.ts`.
 *
 * An entry is laid out once for its full size and then drawn as a whole, bigger or smaller: a neighbour shows the same
 * lines as the selected entry, so nothing jumps when the list catches.
 */
import { COLORS, css, ensureContrast, luminance, mixColor, type RGB } from './colors';
import type { KnobRenderer } from './KnobRenderer';
import { chord, ELLIPSE, LIST, LIST_HEAD, listField, type ListRow, type ListScene, ROLLER, table } from './list';
import { clamp, smooth } from './motion';
import type { RimTab } from './mount';
import { LIST_NAME_FONT, listName } from './text';
import { knobListPlaceholderColor } from '../../../src/lib/types/knob';

type Context = CanvasRenderingContext2D;
type Pen = Pick<KnobRenderer, 'text' | 'width' | 'lineAt' | 'iconAt'>;

/** names of the icons the knob draws by itself */
const ICONS = { active: 'check-circle', other: 'circle-outline', gap: 'restart' } as const;

/** a rectangle with round corners */
function capsule(g: Context, x: number, y: number, w: number, h: number, radius: number): void {
    const r = Math.min(radius, h / 2, w / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    g.lineTo(x + w, y + h - r);
    g.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    g.lineTo(x + r, y + h);
    g.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    g.lineTo(x, y + r);
    g.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
    g.closePath();
}

/** the tab of the ellipse: open to the left, where it runs into the rim; the path is not closed */
function tab(g: Context, right: number, y: number, h: number, r: number): void {
    g.beginPath();
    g.moveTo(-20, y);
    g.lineTo(right - r, y);
    g.arc(right - r, y + r, r, -Math.PI / 2, 0);
    g.lineTo(right, y + h - r);
    g.arc(right - r, y + h - r, r, 0, Math.PI / 2);
    g.lineTo(-20, y + h);
}

/** an entry laid out for its full size */
interface Block {
    lines: string[];
    /** px its last line is wider than the field */
    over: number;
    height: number;
}

function blockOf(pen: Pen, row: ListRow, field: number): Block {
    const { lines, over } = listName((text, size) => pen.width(text, size), row.name, field);
    return { lines, over, height: lines.length * LIST.nameLine + (row.value === '' ? 0 : LIST.valueLine) };
}

interface BlockLook {
    /** middle of the icon */
    iconX: number;
    y: number;
    /** size of the whole entry, 1 = selected */
    size: number;
    /** size of the icon in px */
    icon: number;
    iconAlpha: number;
    textAlpha: number;
    /** 0 to 1: how much it is the selected one */
    chosen: number;
    /** px the last line of the name has scrolled */
    scroll: number;
    /** right end of a line with its middle at `cy` and the height `h` */
    limit: (cy: number, h: number) => number;
}

/** icon, name and value of an entry */
function drawBlock(pen: Pen, g: Context, scene: ListScene, row: ListRow, block: Block, look: BlockLook): void {
    const { iconX, y, size } = look;
    const ground = luminance(scene.field);
    if (row.active !== undefined) {
        const color = row.active ? scene.accent : mixColor(scene.field, COLORS.gray, 0.45);
        pen.iconAt(g, row.active ? ICONS.active : ICONS.other, iconX, y, look.icon * 0.7, color, {
            alpha: look.iconAlpha,
        });
    } else if (row.icon !== '') {
        pen.iconAt(g, row.icon, iconX, y, look.icon, row.color, { top: row.top, alpha: look.iconAlpha });
    }
    if (look.textAlpha <= 0.02) {
        return;
    }
    const textX = iconX + (LIST.icon * size) / 2 + LIST.iconGap * size;
    const top = y - (block.height * size) / 2;
    const ink = mixColor(COLORS.gray, COLORS.white, look.chosen);
    const name = row.active ? mixColor(ink, scene.accent, 0.35) : ink;
    const px = LIST_NAME_FONT * size;
    block.lines.forEach((line, k) => {
        const cy = top + LIST.nameLine * size * (k + 0.5);
        pen.lineAt(g, line, textX, cy, LIST_NAME_FONT, px, name, {
            alpha: look.textAlpha,
            max: look.limit(cy, LIST.nameLine * size) - textX,
            scroll: k === block.lines.length - 1 ? look.scroll * look.chosen : 0,
        });
    });
    if (row.value !== '') {
        const cy = top + block.lines.length * LIST.nameLine * size + (LIST.valueLine * size) / 2;
        pen.lineAt(g, row.value, textX, cy, LIST.value, LIST.value * size, ensureContrast(row.color, ground, 4.5), {
            alpha: look.textAlpha,
            max: look.limit(cy, LIST.valueLine * size) - textX,
        });
    }
}

/** color of an entry on a line: the lower one of its icon, with enough contrast to the field */
function lineColor(scene: ListScene, row: ListRow | undefined): RGB {
    return ensureContrast(row && row.active === undefined ? row.color : scene.accent, luminance(scene.field), 3);
}

/** the selected entry is pressed or was just triggered: its field lights up */
function drawPress(g: Context, scene: ListScene, path: () => void): void {
    if (scene.press > 0.02) {
        path();
        g.fillStyle = css(scene.pressColor, 0.2 * scene.press);
        g.fill();
    }
}

// ---- roller ------------------------------------------------------------------------------------------------------

/** one entry of the roller: middle `y`, its size and opacity come with it */
function rollerEntry(
    pen: Pen,
    g: Context,
    scene: ListScene,
    row: ListRow | undefined,
    y: number,
    size: number,
    alpha: number,
    chosen: number,
): void {
    if (!row) {
        // not known yet: an empty place
        return;
    }
    const block = blockOf(pen, row, ROLLER.field);
    const half = chord(y, (block.height * size) / 2, LIST.textRadius);
    if (half < 24 || alpha <= 0.02) {
        return;
    }
    const left = 120 - half + 1;
    const icon = LIST.icon * size;
    drawBlock(pen, g, scene, row, block, {
        iconX: left + icon / 2,
        y,
        size,
        icon,
        iconAlpha: alpha,
        textAlpha: alpha,
        chosen,
        scroll: scene.scroll,
        // the circle, at most the position mark: at full size that is the same for every line, the wrapping stays valid
        limit: (cy, h) => Math.min(120 + chord(cy, h / 2, LIST.textRadius) - 1, ROLLER.right),
    });
}

/** the whole list standing at `pos`, moved by `shift` px and stretched by `stretch` */
function rollerLayer(
    pen: Pen,
    g: Context,
    scene: ListScene,
    pos: number,
    alpha: number,
    shift: number,
    stretch: number,
): void {
    const places = scene.rows.map((_, i) => i).sort((a, b) => Math.abs(b - pos) - Math.abs(a - pos));
    for (const i of places) {
        const way = (i - pos) * LIST.place * (1 + stretch);
        const far = Math.abs(way);
        if (far > 225) {
            continue;
        }
        const y = ROLLER.y + shift + Math.sign(way) * table(ROLLER.way, far);
        const size = table(ROLLER.size, far);
        rollerEntry(pen, g, scene, scene.rows[i], y, size, table(ROLLER.alpha, far) * alpha, smooth(1 - far / 31));
    }
}

/**
 * The roller: the selected entry in a capsule, the others smaller and paler above and below, at the right rim the
 * position mark. At the end of the list it stretches, the entry of the other end peeks in, and it jumps over.
 *
 * @param pen the renderer
 * @param g where to draw, clipped to the visible circle
 * @param scene the list
 */
export function drawRoller(pen: Pen, g: Context, scene: ListScene): void {
    const n = scene.rows.length;
    if (n === 0) {
        pen.text(g, scene.empty, 120, ROLLER.y, 16, COLORS.gray, { max: 2 * chord(ROLLER.y, 10, LIST.textRadius) });
        return;
    }
    const { capsule: box, pull, mark } = ROLLER;
    const z = Math.abs(scene.pull);
    const dir = scene.pull < 0 ? -1 : 1;
    const give = 1 - (1 - z) * (1 - z);
    const { jump, pos } = scene;
    const rest = smooth(1 - Math.abs(pos - Math.round(pos)) / 0.15) * (1 - smooth(z / 0.3)) * (jump ? 0 : 1);
    const chosen = scene.selected === undefined ? undefined : scene.rows[scene.selected];
    // the window: its rim has the color of the selected entry and fades while the list turns
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    capsule(g, box.left, box.top, width, height, box.radius);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fill();
    drawPress(g, scene, () => capsule(g, box.left, box.top, width, height, box.radius));
    if (rest > 0.02) {
        capsule(g, box.left + 0.75, box.top + 0.75, width - 1.5, height - 1.5, box.radius - 0.75);
        g.strokeStyle = css(lineColor(scene, chosen), rest);
        g.lineWidth = 1.5;
        g.stroke();
    }
    // no jump with up to three entries: the one of the other end is to be seen already
    const peeks = z > 0.01 && scene.wraps;
    if (jump) {
        // the old list rolls out, the new one comes in from where its first entry peeked
        const t = smooth(jump.t);
        const from = jump.dir > 0 ? n - 1 : 0;
        const to = jump.dir > 0 ? 0 : n - 1;
        const shift = -jump.dir * pull.shift * (1 - t);
        rollerLayer(pen, g, scene, from + jump.dir * 1.25 * t, 1 - t, shift, pull.stretch * (1 - t));
        rollerLayer(pen, g, scene, to - jump.dir * pull.peek * (1 - t), 0.35 + 0.65 * t, shift, 0);
    } else {
        rollerLayer(pen, g, scene, pos, 1, -dir * pull.shift * give, pull.stretch * give);
        if (peeks) {
            const far = LIST.place * (2 - (2 - pull.peek) * give);
            const y = ROLLER.y - dir * pull.shift * give + dir * table(ROLLER.way, far);
            rollerEntry(
                pen,
                g,
                scene,
                scene.rows[dir > 0 ? 0 : n - 1],
                y,
                table(ROLLER.size, far),
                0.12 + 0.5 * give,
                0,
            );
        }
    }
    // position mark: track and runner
    const span = mark.to - mark.from;
    const length = Math.max(span / n, mark.least);
    const arc = (from: number, to: number, line: number, color: string): void => {
        g.save();
        g.lineCap = 'round';
        g.lineWidth = line;
        g.strokeStyle = color;
        g.beginPath();
        g.arc(120, 120, mark.radius, (from * Math.PI) / 180, (to * Math.PI) / 180);
        g.stroke();
        g.restore();
    };
    const middle = (p: number): number =>
        mark.from + length / 2 + (span - length) * (n > 1 ? clamp(p, 0, n - 1) / (n - 1) : 0.5);
    const runner = (p: number, alpha: number): void =>
        arc(middle(p) - length / 2, middle(p) + length / 2, mark.runner, css(scene.accent, alpha));
    arc(mark.from, mark.to, mark.track, css(COLORS.white, 0.2));
    if (jump) {
        const t = smooth(jump.t);
        runner(jump.dir > 0 ? n - 1 : 0, 1 - t);
        runner(jump.dir > 0 ? 0 : n - 1, t);
    } else {
        // pulled: the runner gets longer and thinner towards the end, at the other end its target grows
        const m = middle(pos);
        const grow = pull.grow * give;
        arc(
            m - length / 2 - (dir < 0 ? grow : 0),
            m + length / 2 + (dir > 0 ? grow : 0),
            mark.runner - give,
            css(scene.accent),
        );
        if (peeks) {
            runner(dir > 0 ? 0 : n - 1, 0.75 * give);
        }
    }
}

// ---- ellipse -----------------------------------------------------------------------------------------------------

/** angle of the neighbours from 9 o'clock in degrees */
const NEIGHBOUR_ANGLE = (Math.asin(ELLIPSE.neighbour / ELLIPSE.track) * 180) / Math.PI;

/** distance of a place to where the list stands, the short way round */
function distance(place: number, pos: number, round: number): number {
    const d = (((place - pos) % round) + round) % round;
    return d > round / 2 ? d - round : d;
}

/** angle from 9 o'clock, downwards positive: selected 0, neighbour, the one after next, the rest evenly to 3 o'clock */
function angleOf(round: number, d: number): number {
    const far = Math.abs(d);
    const half = round / 2;
    const points: (readonly [number, number])[] =
        half <= 1
            ? [
                  [0, 0],
                  [half, 180],
              ]
            : half <= 2
              ? [
                    [0, 0],
                    [1, NEIGHBOUR_ANGLE],
                    [half, 180],
                ]
              : [
                    [0, 0],
                    [1, NEIGHBOUR_ANGLE],
                    [2, ELLIPSE.next.angle],
                    [half, 180],
                ];
    return (Math.sign(d) * table(points, far) * Math.PI) / 180;
}

/** degrees between two pieces of the rim */
function pitch(round: number): number {
    return round / 2 > 2 ? (180 - ELLIPSE.next.angle) / (round / 2 - 2) : 60;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** size, opacities and radius of an entry by its distance to the selected one */
function shapeOf(far: number): {
    size: number;
    text: number;
    chosen: number;
    icon: number;
    iconAlpha: number;
    radius: number;
    rim: number;
} {
    const { small, next, track, rim } = ELLIPSE;
    const size = far <= 1 ? 1 - (1 - small) * far : Math.max(0.4, small - (small - 0.4) * (far - 1));
    const big = LIST.icon * small;
    return {
        size,
        text: far <= 1 ? 1 - 0.2 * far : 0.8 * (1 - smooth((far - 1) / 0.4)),
        chosen: smooth(1 - far / 0.5),
        icon:
            far <= 1
                ? LIST.icon * size
                : far <= 2
                  ? lerp(big, next.icon, smooth(far - 1))
                  : lerp(next.icon, 8, smooth(far - 2)),
        iconAlpha: (1 - 0.2 * Math.min(far, 1)) * (1 - smooth((far - 2.2) / 0.6)),
        radius:
            far <= 1
                ? track
                : far <= 2
                  ? lerp(track, next.radius, smooth(far - 1))
                  : lerp(next.radius, rim.radius, smooth(far - 2)),
        rim: smooth((far - 2.3) / 0.6),
    };
}

/**
 * The mirrored ellipse: the selected entry with a big icon at 9 o'clock in a tab that runs into the rim, its
 * neighbours above and below, the ones after next as small icons and all others as pieces along the rim. Between the
 * last and the first entry lies a gap.
 *
 * @param pen the renderer
 * @param g where to draw, clipped to the visible circle
 * @param scene the list
 * @returns the color the rim takes where the tab runs into it, undefined = none
 */
export function drawEllipse(pen: Pen, g: Context, scene: ListScene): RimTab | undefined {
    const n = scene.rows.length;
    if (n === 0) {
        pen.text(g, scene.empty, 120, ELLIPSE.y, 16, COLORS.gray, { max: 2 * chord(ELLIPSE.y, 10, LIST.textRadius) });
        return undefined;
    }
    const round = n + 1;
    const { pos } = scene;
    const chosen = scene.selected === undefined ? undefined : scene.rows[scene.selected];
    const rest = chosen ? smooth(1 - Math.abs(pos - Math.round(pos)) / 0.15) : 0;
    const ground = luminance(scene.field);
    const top = ELLIPSE.y - LIST.place / 2;
    const { right, radius } = ELLIPSE.tab;
    const line = lineColor(scene, chosen);
    tab(g, right, top, LIST.place, radius);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fill();
    drawPress(g, scene, () => tab(g, right, top, LIST.place, radius));
    if (rest > 0.02) {
        tab(g, right - 0.75, top + 0.75, LIST.place - 1.5, radius - 0.75);
        g.strokeStyle = css(line, rest);
        g.lineWidth = 1.5;
        g.stroke();
    }
    const field = listField('ellipse');
    const limit = (cy: number, h: number): number =>
        Math.min(ELLIPSE.right, 120 + chord(cy, h / 2, ELLIPSE.textRadius) - 1);
    const places = Array.from({ length: round }, (_, place) => ({ place, d: distance(place, pos, round) }));
    places.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    const rim = ELLIPSE.rim;
    for (const { place, d } of places) {
        const far = Math.abs(d);
        const shape = shapeOf(far);
        const angle = angleOf(round, d);
        const iconX = 120 - shape.radius * Math.cos(angle);
        const y = ELLIPSE.y + shape.radius * Math.sin(angle);
        const gap = place === n;
        const row = gap ? undefined : scene.rows[place];
        // its place in the rim
        const canvasAngle = Math.PI - angle;
        const [cos, sin] = [Math.cos(canvasAngle), Math.sin(canvasAngle)];
        if (shape.rim > 0.02) {
            g.save();
            g.lineCap = 'round';
            if (gap) {
                // no piece: a thin line across the rim shows where the list begins
                g.globalAlpha = 0.85 * shape.rim;
                g.strokeStyle = css(COLORS.white);
                g.lineWidth = 1.5;
                g.beginPath();
                g.moveTo(120 + (rim.radius - 6) * cos, ELLIPSE.y + (rim.radius - 6) * sin);
                g.lineTo(120 + (rim.radius + 2) * cos, ELLIPSE.y + (rim.radius + 2) * sin);
                g.stroke();
            } else {
                // an entry that is not known yet has a color made from its number
                const color = ensureContrast(row ? row.color : knobListPlaceholderColor(place), ground, 3);
                const degrees = Math.min(rim.part * pitch(round), ((rim.longest / rim.radius) * 180) / Math.PI);
                const half = Math.max(0.01, ((degrees * Math.PI) / 180 - rim.width / rim.radius) / 2);
                g.globalAlpha = shape.rim;
                g.strokeStyle = css(color);
                g.lineWidth = rim.width;
                g.beginPath();
                g.arc(120, ELLIPSE.y, rim.radius, canvasAngle - half, canvasAngle + half);
                g.stroke();
            }
            g.restore();
        }
        if (gap) {
            // the gap as an "entry": the sign of a turn and a line, nothing catches here
            pen.iconAt(g, ICONS.gap, iconX, y, Math.max(9, shape.icon * 0.62), scene.accent, {
                alpha: shape.iconAlpha * 0.85,
            });
            if (shape.text > 0.02) {
                const x0 = iconX + shape.icon / 2 + LIST.iconGap * shape.size;
                g.fillStyle = css(scene.accent, 0.55 * shape.text);
                g.fillRect(Math.round(x0), Math.round(y) - 1, Math.max(0, Math.round((limit(y, 4) - x0) * 0.8)), 2);
            }
            continue;
        }
        if (!row) {
            continue;
        }
        drawBlock(pen, g, scene, row, blockOf(pen, row, field), {
            iconX,
            y,
            size: shape.size,
            icon: shape.icon,
            iconAlpha: shape.iconAlpha,
            textAlpha: shape.text,
            chosen: shape.chosen,
            scroll: scene.scroll,
            limit,
        });
    }
    return chosen ? { color: line, alpha: rest, y: ELLIPSE.y, half: LIST.place / 2 } : undefined;
}

// ---- headline ----------------------------------------------------------------------------------------------------

/** most px of the text of a headline in its field */
export const LIST_HEAD_TEXT =
    2 * Math.floor(chord(LIST_HEAD.y - LIST_HEAD.height / 2, 0, LIST_HEAD.radius)) - 2 * LIST_HEAD.air;

/**
 * The headline in its field: a rectangle with round ends that lies above the list and covers it there, as wide as its
 * text. Without a headline there is no field.
 *
 * @param pen the renderer
 * @param g where to draw
 * @param title the headline
 * @param scene colors of the list
 * @param withText with the text; on a page it wanders in from the page selection and is drawn there
 * @param alpha opacity of the field
 */
export function drawListHead(
    pen: Pen,
    g: Context,
    title: string,
    scene: Pick<ListScene, 'accent' | 'field'>,
    withText: boolean,
    alpha = 1,
): void {
    if (title === '' || alpha <= 0.02) {
        return;
    }
    const { y, height, line, air } = LIST_HEAD;
    const top = y - height / 2;
    const width = Math.min(pen.width(title, 12), LIST_HEAD_TEXT) + 2 * air;
    const x = Math.round(120 - width / 2);
    g.save();
    g.globalAlpha = alpha;
    capsule(g, x, top, width, height, height / 2);
    g.fillStyle = css(scene.field);
    g.fill();
    capsule(g, x + line / 2, top + line / 2, width - line, height - line, height / 2);
    g.strokeStyle = css(scene.accent);
    g.lineWidth = line;
    g.stroke();
    g.restore();
    if (withText) {
        pen.text(g, title, 120, y, 12, COLORS.white, { alpha, max: LIST_HEAD_TEXT });
    }
}

/** a short text in a field of its own at the bottom of a list, like "no answer" */
export function drawListHint(pen: Pen, g: Context, text: string, scene: Pick<ListScene, 'field'>, alpha: number): void {
    if (text === '' || alpha <= 0.02) {
        return;
    }
    const y = 196;
    const { height, line, air } = LIST_HEAD;
    const max = 2 * Math.floor(chord(y, height / 2, 104)) - 2 * air;
    const width = Math.min(pen.width(text, 12), max) + 2 * air;
    const x = Math.round(120 - width / 2);
    const color = ensureContrast(COLORS.red, luminance(scene.field), 4.5);
    g.save();
    g.globalAlpha = alpha;
    capsule(g, x, y - height / 2, width, height, height / 2);
    g.fillStyle = css(scene.field);
    g.fill();
    capsule(g, x + line / 2, y - height / 2 + line / 2, width - line, height - line, height / 2);
    g.strokeStyle = css(color);
    g.lineWidth = line;
    g.stroke();
    g.restore();
    pen.text(g, text, 120, y, 12, color, { alpha, max });
}
