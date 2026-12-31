import { describe, expect, it } from 'vitest';
import { COLORS, contrast, hex, luminance, rimColor } from './colors';
import { buildMount, neutralPicture, paintMount, paintRim, PICTURE, preparePicture, SIZE } from './mount';

const mount = buildMount();
const at = (data: Uint8ClampedArray, x: number, y: number): number[] => [
    ...data.subarray(4 * (y * SIZE + x), 4 * (y * SIZE + x) + 3),
];

describe('mount of the knob', () => {
    it('shows field and picture in the middle, metal around it', () => {
        const data = new Uint8ClampedArray(4 * SIZE * SIZE);
        const floor = { r: 10, g: 20, b: 30 };
        paintMount(mount, data, floor, COLORS.orange);
        expect(at(data, 120, 120)).toEqual([10, 20, 30]);
        const metal = at(data, 120, 215);
        const picture = new Uint8ClampedArray(4 * PICTURE.width * PICTURE.height).fill(200);
        paintMount(mount, data, floor, COLORS.orange, picture);
        expect(at(data, 120, 120)).toEqual([200, 200, 200]);
        expect(at(data, 120, 215)).toEqual(metal);
    });

    it('lights the rim, a mark is brighter only where it stands', () => {
        const plain = new Uint8ClampedArray(4 * SIZE * SIZE);
        const marked = new Uint8ClampedArray(4 * SIZE * SIZE);
        paintRim(mount, plain, hex(0x0000ff));
        paintRim(mount, marked, hex(0x0000ff), { angle: 0, width: 26, soft: 16, color: hex(0xffffff), alpha: 1 });
        expect(at(plain, 120, 0)[2]).toBeGreaterThan(200);
        expect(at(plain, 120, 120)).toEqual([0, 0, 0]);
        expect(at(marked, 120, 0)[0]).toBeGreaterThan(200);
        expect(at(marked, 120, 239)).toEqual(at(plain, 120, 239));
    });

    it('chooses black or white text and keeps the contrast with a veil', () => {
        for (const [color, dark] of [
            [250, true],
            [120, false],
            [10, false],
        ] as const) {
            const raw = new Uint8ClampedArray(4 * PICTURE.width * PICTURE.height).fill(color);
            const p = preparePicture(mount, raw);
            expect(p.clock.dark, `gray ${color}`).toBe(dark);
            const i = 4 * (60 * PICTURE.width + 74);
            const behind = luminance({ r: p.data[i] ?? 0, g: p.data[i + 1] ?? 0, b: p.data[i + 2] ?? 0 });
            const ink = luminance(p.clock.dark ? COLORS.black : COLORS.white);
            expect(contrast(ink, behind)).toBeGreaterThanOrEqual(3);
        }
    });

    it('takes the light in the rim from the color of the favorit without a picture', () => {
        const { color } = preparePicture(mount, neutralPicture(COLORS.orange));
        expect(color.r).toBeGreaterThan(color.b);
        const rim = rimColor(color, true);
        expect(contrast(luminance(rim), luminance(COLORS.metal))).toBeGreaterThanOrEqual(2.9);
    });
});
