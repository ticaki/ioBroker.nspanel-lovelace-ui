import { describe, expect, it } from 'vitest';
import { COLORS, contrast, hex, luminance, rimColor } from './colors';
import { buildArchLine, buildMount, neutralPicture, paintRim, PICTURE, preparePicture, SIZE } from './mount';

const at = (data: Uint8ClampedArray, size: number, x: number, y: number): number[] => {
    const i = 4 * (Math.floor((y * size) / SIZE) * size + Math.floor((x * size) / SIZE));
    return [...data.subarray(i, i + 4)];
};

describe('mount of the knob', () => {
    it('has the metal around the field, in any resolution', () => {
        for (const size of [240, 500]) {
            const { metal, joint, shadow } = buildMount(size);
            expect(joint.size).toBe(size);
            // the field is open, the track covers it completely
            expect(at(metal.data, metal.size, 120, 120)[3]).toBe(0);
            expect(at(metal.data, metal.size, 120, 215)[3]).toBe(255);
            expect(at(shadow.data, size, 120, 120)[3]).toBe(0);
            // the joint runs around the field: 66 px from the middle, flat at the top
            expect(at(joint.data, size, 120, 120 + 66)[3]).toBeGreaterThan(200);
            const top = [66, 67, 68, 69, 70].map(y => at(joint.data, size, 120, y)[3] ?? 0);
            expect(Math.max(...top)).toBeGreaterThan(200);
            expect(at(joint.data, size, 120, 120)[3]).toBe(0);
        }
    });

    it('splits the metal into light and shadow on its usual tone', () => {
        const { metal, shine, shade } = buildMount(240);
        for (const [x, y] of [
            [120, 20],
            [60, 60],
            [200, 160],
        ] as const) {
            // never both, and nothing in the field
            expect(Math.min(at(shine.data, shine.size, x, y)[3] ?? 0, at(shade.data, shade.size, x, y)[3] ?? 0)).toBe(
                0,
            );
        }
        expect(metal.size).toBe(shine.size);
        expect([shine, shade].map(l => at(l.data, l.size, 120, 120)[3])).toEqual([0, 0]);
    });

    it('lights the rim, a mark reaches deeper only where it stands', () => {
        const mount = buildMount(240);
        const layer = (mark: boolean): Uint8ClampedArray => {
            const data = new Uint8ClampedArray(4 * mount.rimSize * mount.rimSize);
            const top = { angle: 0, width: 26, soft: 16, color: hex(0xffffff), alpha: 1 };
            paintRim(mount, data, hex(0x0000ff), mark ? top : undefined);
            return data;
        };
        const [plain, marked] = [layer(false), layer(true)];
        expect(at(plain, mount.rimSize, 120, 0)).toEqual([0, 0, 255, 255]);
        expect(at(plain, mount.rimSize, 120, 120)).toEqual([0, 0, 0, 0]);
        expect(at(marked, mount.rimSize, 120, 0)[0]).toBe(255);
        expect(at(marked, mount.rimSize, 120, 5)[3]).toBeGreaterThan(at(plain, mount.rimSize, 120, 5)[3] ?? 0);
        expect(at(marked, mount.rimSize, 120, 239)).toEqual(at(plain, mount.rimSize, 120, 239));
    });

    it('chooses black or white text and keeps the contrast with a veil', () => {
        for (const [color, dark] of [
            [250, true],
            [120, false],
            [10, false],
        ] as const) {
            const raw = new Uint8ClampedArray(4 * PICTURE.width * PICTURE.height).fill(color);
            const p = preparePicture(raw);
            expect(p.clock.dark, `gray ${color}`).toBe(dark);
            const i = 4 * (60 * PICTURE.width + 74);
            const behind = luminance({ r: p.data[i] ?? 0, g: p.data[i + 1] ?? 0, b: p.data[i + 2] ?? 0 });
            const ink = luminance(p.clock.dark ? COLORS.black : COLORS.white);
            expect(contrast(ink, behind)).toBeGreaterThanOrEqual(3);
        }
    });

    it('takes the light in the rim from the color of the favorit without a picture', () => {
        const { color } = preparePicture(neutralPicture(COLORS.orange));
        expect(color.r).toBeGreaterThan(color.b);
        const rim = rimColor(color, true);
        expect(contrast(luminance(rim), luminance(COLORS.metal))).toBeGreaterThanOrEqual(2.9);
    });
});

describe('line of the arch that runs on to the rim', () => {
    const alpha = (layer: { data: Uint8ClampedArray; size: number }, x: number, y: number): number =>
        at(layer.data, layer.size, x, y)[3] ?? 0;

    it('follows the joint at the top and is the same on both sides', () => {
        for (const variant of [1, 2] as const) {
            const { line, under } = buildArchLine(240, variant);
            // flat top of the field: 52 px above the middle
            expect(Math.max(...[66, 67, 68, 69].map(y => alpha(line, 120, y)))).toBeGreaterThan(200);
            expect(alpha(under, 120, 40)).toBe(0);
            expect(alpha(under, 120, 100)).toBe(0);
            for (const [x, y] of [
                [30, 70],
                [20, 100],
                [60, 84],
            ] as const) {
                expect(alpha(line, x, y)).toBe(alpha(line, 239 - x, y));
                expect(alpha(under, x, y)).toBe(alpha(under, 239 - x, y));
            }
        }
    });

    it('2: level to the rim in row 81.8, nothing below it; 1: a sweep that meets the rim at 80 degrees', () => {
        const level = buildArchLine(240, 2);
        for (const x of [12, 25, 40, 200, 228]) {
            expect(alpha(level.line, x, 82)).toBeGreaterThan(200);
            expect(alpha(level.line, x, 78)).toBe(0);
            expect(alpha(level.line, x, 85)).toBe(0);
            expect(alpha(level.under, x, 78)).toBe(0);
            expect(alpha(level.under, x, 85)).toBe(255);
        }
        const sweep = buildArchLine(240, 1);
        // 119 px from the middle at 80 degrees: x = 120 + 117.2, y = 120 - 20.7
        expect(Math.max(...[98, 99, 100].map(y => alpha(sweep.line, 236, y)))).toBeGreaterThan(150);
        expect(alpha(sweep.line, 228, 81)).toBe(0);
        expect(alpha(sweep.under, 225, 85)).toBe(0);
        expect(alpha(sweep.under, 225, 110)).toBe(255);
    });

    it('has the resolution of the canvas', () => {
        const { line, under } = buildArchLine(480, 2);
        expect([line.size, under.size]).toEqual([480, 480]);
        expect(alpha(line, 30, 82.3)).toBeGreaterThan(200);
        expect(alpha(under, 30, 90)).toBe(255);
    });
});
