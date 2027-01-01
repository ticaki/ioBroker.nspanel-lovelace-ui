import { createHash } from 'node:crypto';
import { crc32 as zlibCrc32 } from 'node:zlib';
import { expect } from 'chai';
import {
    KNOB_IMAGE,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_IMAGE_LARGE,
    isKnobImageSetting,
    isKnobLargeImageId,
    knobImageSizeOfId,
} from '../../src/lib/types/knob';
import {
    KNOB_CROP_DEFAULT,
    KNOB_CROP_MAX_ZOOM,
    crc32,
    decodeKnobImage,
    encodeKnobImage,
    isKnobOwnImageId,
    knobCropMoved,
    knobCropRect,
    knobFieldCoverage,
    knobImageFile,
    knobImageId,
    knobLargeImageId,
    sha256Hex,
    shadeKnobPreview,
} from './knobImage';

/** a picture in the size of the field, every pixel different */
function testPixels(): Uint8ClampedArray {
    const out = new Uint8ClampedArray(KNOB_IMAGE.width * KNOB_IMAGE.height * 4);
    for (let i = 0; i < out.length / 4; i++) {
        out.set([i & 0xff, (i >> 8) & 0xff, (i * 7) & 0xff, 0xff], i * 4);
    }
    return out;
}

describe('knobImage', () => {
    it('computes the checksums like node, at every length around a block', () => {
        for (const length of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 1000, KNOB_IMAGE.fileBytes]) {
            const bytes = Uint8Array.from({ length }, (_, i) => (i * 31 + 7) & 0xff);
            expect(crc32(bytes), `crc32 of ${length}`).to.equal(zlibCrc32(bytes));
            expect(sha256Hex(bytes), `sha256 of ${length}`).to.equal(createHash('sha256').update(bytes).digest('hex'));
        }
    });

    it('writes the file format of the interface', () => {
        const pixels = testPixels();
        const file = Buffer.from(encodeKnobImage(pixels));
        expect(file.length).to.equal(58_624);
        expect(file.toString('latin1', 0, 4)).to.equal('KIMG');
        expect([file[4], file[5]]).to.deep.equal([1, 1]);
        expect([file.readUInt16LE(6), file.readUInt16LE(8), file.readUInt16LE(10)]).to.deep.equal([148, 132, 0]);
        expect(file.readUInt32LE(12)).to.equal(zlibCrc32(file.subarray(16)));
        // row by row from top left, without the alpha
        expect([...file.subarray(16, 22)]).to.deep.equal([0, 0, 0, 1, 0, 7]);
        const second = 16 + KNOB_IMAGE.width * 3;
        expect([...file.subarray(second, second + 3)]).to.deep.equal([...pixels.subarray(148 * 4, 148 * 4 + 3)]);
        expect(() => encodeKnobImage([1, 2, 3])).to.throw();
    });

    it('reads its own files back and refuses damaged ones', () => {
        const pixels = testPixels();
        const file = encodeKnobImage(pixels);
        expect(decodeKnobImage(file)).to.deep.equal(pixels);
        for (const offset of [0, 4, 5, 6, 8, 12, 5000]) {
            const damaged = file.slice();
            damaged[offset] ^= 1;
            expect(decodeKnobImage(damaged), `byte ${offset}`).to.equal(undefined);
        }
        expect(decodeKnobImage(file.subarray(1))).to.equal(undefined);
    });

    it('names a picture by its content', () => {
        const file = encodeKnobImage(testPixels());
        const id = knobImageId(file);
        expect(id).to.equal(`u-${createHash('sha256').update(file).digest('hex').slice(0, 8)}`);
        expect(isKnobImageSetting(id)).to.equal(true);
        expect(id).to.match(KNOB_IMAGE_ID_PATTERN);
        expect(knobImageFile(id)).to.equal(`knob/${id}.rgb`);
        expect(isKnobOwnImageId(id)).to.equal(true);
        expect(isKnobOwnImageId('none')).to.equal(false);
        expect(isKnobOwnImageId(undefined)).to.equal(false);
    });

    it('writes the large picture of the analog clock in the same format', () => {
        const pixels = new Uint8ClampedArray(KNOB_IMAGE_LARGE.width * KNOB_IMAGE_LARGE.height * 4);
        for (let i = 0; i < pixels.length / 4; i++) {
            pixels.set([i & 0xff, (i >> 8) & 0xff, (i * 7) & 0xff, 0xff], i * 4);
        }
        const file = Buffer.from(encodeKnobImage(pixels, 'large'));
        expect(file.length).to.equal(116_443);
        expect(file.toString('latin1', 0, 4)).to.equal('KIMG');
        expect([file[4], file[5]]).to.deep.equal([1, 1]);
        expect([file.readUInt16LE(6), file.readUInt16LE(8), file.readUInt16LE(10)]).to.deep.equal([197, 197, 0]);
        expect(file.readUInt32LE(12)).to.equal(zlibCrc32(file.subarray(16)));
        const second = 16 + 197 * 3;
        expect([...file.subarray(second, second + 3)]).to.deep.equal([...pixels.subarray(197 * 4, 197 * 4 + 3)]);
        // every size only takes its own pixels and files
        expect(() => encodeKnobImage(pixels)).to.throw();
        expect(() => encodeKnobImage(testPixels(), 'large')).to.throw();
        expect(decodeKnobImage(file, 'large')).to.deep.equal(pixels);
        expect(decodeKnobImage(file)).to.equal(undefined);
        expect(decodeKnobImage(encodeKnobImage(testPixels()), 'large')).to.equal(undefined);

        const id = knobLargeImageId(file);
        expect(id).to.equal(`u197-${createHash('sha256').update(file).digest('hex').slice(0, 8)}`);
        expect(isKnobLargeImageId(id)).to.equal(true);
        expect(id).to.match(KNOB_IMAGE_ID_PATTERN);
        expect(id && knobImageSizeOfId(id)).to.equal('large');
        expect(id && knobImageFile(id)).to.equal(`knob/${id}.rgb`);
    });

    it('cuts the square of the analog clock around the same center', () => {
        const crop = { zoom: 2, x: 0.4, y: 0.6 };
        const small = knobCropRect(2000, 1500, crop);
        const large = knobCropRect(2000, 1500, crop, KNOB_IMAGE_LARGE);
        expect(large.width).to.be.closeTo(large.height, 1e-6);
        expect(large.width).to.be.closeTo(750, 1e-6);
        expect(large.x + large.width / 2).to.be.closeTo(small.x + small.width / 2, 1e-6);
        expect(large.y + large.height / 2).to.be.closeTo(small.y + small.height / 2, 1e-6);
        // as much as possible of a picture that is wider than high, and never outside of it
        const whole = knobCropRect(4000, 1320, KNOB_CROP_DEFAULT, KNOB_IMAGE_LARGE);
        expect([whole.width, whole.height, whole.y]).to.deep.equal([1320, 1320, 0]);
        const corner = knobCropRect(900, 700, { zoom: 1, x: 1, y: 1 }, KNOB_IMAGE_LARGE);
        expect(corner.x + corner.width).to.be.at.most(900 + 1e-6);
        expect(corner.y + corner.height).to.be.at.most(700 + 1e-6);
    });

    it('crops as much as possible in the proportions of the field', () => {
        const wide = knobCropRect(4000, 1320, KNOB_CROP_DEFAULT);
        expect(wide.height).to.be.closeTo(1320, 1e-6);
        expect(wide.width).to.be.closeTo(1480, 1e-6);
        expect(wide.x).to.be.closeTo(1260, 1e-6);
        expect(wide.y).to.be.closeTo(0, 1e-6);
        const tall = knobCropRect(1480, 4000, KNOB_CROP_DEFAULT);
        expect(tall.width).to.be.closeTo(1480, 1e-6);
        expect(tall.height).to.be.closeTo(1320, 1e-6);
    });

    it('never leaves the picture', () => {
        for (const crop of [
            { zoom: 1, x: 0, y: 0 },
            { zoom: 3, x: 1, y: 1 },
            { zoom: 0, x: 0.5, y: 2 },
            { zoom: 100, x: -1, y: 0.2 },
        ]) {
            const rect = knobCropRect(900, 700, crop);
            expect(rect.x).to.be.at.least(0);
            expect(rect.y).to.be.at.least(0);
            expect(rect.x + rect.width).to.be.at.most(900 + 1e-6);
            expect(rect.y + rect.height).to.be.at.most(700 + 1e-6);
            expect(rect.width).to.be.at.least(900 / KNOB_CROP_MAX_ZOOM / 2);
        }
    });

    it('moves the crop against the drag and stops at the edge', () => {
        const start = { zoom: 2, x: 0.5, y: 0.5 };
        const before = knobCropRect(1480, 1320, start);
        const moved = knobCropMoved(1480, 1320, start, 10, -10);
        const after = knobCropRect(1480, 1320, moved);
        expect(before.x - after.x).to.be.closeTo(50, 1e-6);
        expect(after.y - before.y).to.be.closeTo(50, 1e-6);
        // far beyond the edge and one step back: the way back counts at once
        const edge = knobCropMoved(1480, 1320, start, 10_000, 0);
        expect(knobCropRect(1480, 1320, edge).x).to.equal(0);
        expect(knobCropRect(1480, 1320, knobCropMoved(1480, 1320, edge, -10, 0)).x).to.be.closeTo(50, 1e-6);
    });

    it('shows the round field that is flat at the top', () => {
        // display coordinates: center 120/120, the field starts at y 68 and has the radius 66
        const at = (x: number, y: number): number => knobFieldCoverage(x - 46, y - 62);
        expect(at(120, 120)).to.equal(1);
        expect(at(120, 72)).to.equal(1);
        expect(at(120, 65)).to.equal(0);
        expect(at(120, 184)).to.equal(1);
        expect(at(120, 188)).to.equal(0);
        expect(at(56, 120)).to.equal(1);
        expect(at(52, 120)).to.equal(0);
        expect(at(75, 70)).to.equal(0);
        const pixels = new Uint8ClampedArray(KNOB_IMAGE.width * KNOB_IMAGE.height * 4).fill(200);
        shadeKnobPreview(pixels);
        expect(pixels[0]).to.be.lessThan(60);
        expect(pixels[(66 * KNOB_IMAGE.width + 74) * 4]).to.equal(200);
        expect(pixels[3]).to.equal(200);
    });
});
