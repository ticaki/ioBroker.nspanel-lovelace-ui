import { describe, expect, it } from 'vitest';
import { CLOSED_MAX, RING, ringPlace, ringSpots } from './motion';
import { labelBig, labelSmall, ringFields, type RingField, type RingLabel } from './text';
import { measure } from './testing';

/** the small labels of a page with `n` entries and long names while the ring stands at `pos`, as the renderer collects them */
function labelsAt(n: number, pos: number): RingLabel[] {
    const labels: RingLabel[] = [];
    for (const { index, d } of ringSpots(n, pos)) {
        const o = ringPlace(RING, n <= CLOSED_MAX ? 'closed' : 'open', n, d);
        if (Math.abs(d) < 0.8) {
            o.big = labelBig(d);
            o.small = labelSmall(d);
        }
        const alpha = o.alpha * o.small;
        if (o.alpha > 0.02 && alpha > 0.02) {
            const w = (o.angle * Math.PI) / 180;
            labels.push({
                text: `Terrassentür Küche ${index}`,
                cx: Math.round(120 + o.radius * Math.sin(w)),
                cy: Math.round(120 - o.radius * Math.cos(w)) + 12,
                alpha,
            });
        }
    }
    return labels;
}

/** pairs of labels on the same line whose fields overlap */
function overlaps(labels: readonly RingLabel[], fields: readonly RingField[]): number {
    let bad = 0;
    labels.forEach((p, i) => {
        for (let j = i + 1; j < labels.length; j++) {
            const q = labels[j];
            const a = fields[i];
            const b = fields[j];
            if (q && a && b && Math.abs(p.cy - q.cy) < 13 && a.x0 < b.x1 && b.x0 < a.x1) {
                bad++;
            }
        }
    });
    return bad;
}

describe('small labels at the ring', () => {
    it('never overlap: 1 to 20 entries with long names, every position in sixths of a place', () => {
        const bad: string[] = [];
        let most = 0;
        let cut = 0;
        for (const saver of [false, true]) {
            for (let n = 1; n <= 20; n++) {
                for (let k = 0; k < n * 6; k++) {
                    const labels = labelsAt(n, k / 6);
                    const fields = ringFields(measure, labels, saver);
                    most = Math.max(most, labels.length);
                    cut += fields.filter(f => f.x1 > f.x0 && f.x1 - f.x0 < 56).length;
                    if (overlaps(labels, fields)) {
                        bad.push(`${n} entries at ${k}/6${saver ? ', screensaver' : ''}`);
                    }
                }
            }
        }
        expect(bad).toEqual([]);
        expect(most).toBeGreaterThanOrEqual(6);
        expect(cut).toBeGreaterThan(0);
    });

    it('keeps its field between the picture in the middle and the rim, at most 66 px wide, 56 on the screensaver', () => {
        const labels = labelsAt(7, 0);
        expect(labels.length).toBe(6);
        for (const saver of [false, true]) {
            const fields = ringFields(measure, labels, saver);
            fields.forEach((f, i) => {
                const y = Math.abs((labels[i]?.cy ?? 0) - 120) + 0.36 * 12 + 1;
                const rim = Math.sqrt(115 * 115 - y * y);
                expect(f.x1 - f.x0).toBeGreaterThan(0);
                expect(f.x1 - f.x0).toBeLessThanOrEqual(saver ? 56 : 66);
                expect(f.x0).toBeGreaterThanOrEqual(Math.floor(120 - rim));
                expect(f.x1).toBeLessThanOrEqual(Math.ceil(120 + rim));
            });
        }
        // the two at the bottom share the line: each ends 2 px before the middle of the display
        const bottom = ringFields(measure, labels, false).filter((_, i) => (labels[i]?.cy ?? 0) > 200);
        expect(bottom.map(f => f.x1 <= 118 || f.x0 >= 122)).toEqual([true, true]);
    });

    it('draws a short text around the middle of its icon and nothing without room', () => {
        const [field] = ringFields(measure, [{ text: 'an', cx: 200, cy: 120, alpha: 1 }], false);
        expect(field && (field.x0 + field.x1) / 2).toBe(200);
        const close: RingLabel[] = [
            { text: 'links', cx: 118, cy: 215, alpha: 1 },
            { text: 'rechts', cx: 121, cy: 215, alpha: 1 },
        ];
        const [left, right] = ringFields(measure, close, false);
        expect(left?.x1).toBeLessThanOrEqual(118);
        expect(right?.x0).toBeGreaterThanOrEqual(121);
        expect(ringFields(measure, [{ text: 'x', cx: 120, cy: 236, alpha: 1 }], false)).toEqual([{ x0: 0, x1: 0 }]);
    });
});
