import { describe, expect, it } from 'vitest';
import { COLORS, contrast, hex, luminance, rimColor } from './colors';
import { buildMount, neutralPicture, paintRim, PICTURE, preparePicture, SIZE } from './mount';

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
