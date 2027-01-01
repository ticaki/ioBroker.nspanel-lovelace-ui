/**
 * Turns a cover (JPEG or PNG) into the pixels of the picture a NSKnob shows on its media page: cut to a square in the
 * middle and scaled to 112 x 112 with an area average. Pure functions without the adapter - they run in a worker
 * thread ({@link ./knob-cover-worker}), so a picture that takes too long can be stopped.
 */
import * as jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { KNOB_IMAGE_COVER } from '../types/knob';

/** a picture with more points on one side is not decoded */
export const COVER_MAX_SIDE = 4096;
/** a picture with more points is not decoded: 8 million are 32 MB as RGBA */
export const COVER_MAX_PIXELS = 8_000_000;

export type CoverFormat = 'jpeg' | 'png';

/** what the first bytes of a file say about the picture */
export interface CoverInfo {
    format: CoverFormat;
    width: number;
    height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/**
 * JPEG markers with the size of the picture: SOF0 to SOF15 without DHT (C4), JPG (C8) and DAC (CC).
 *
 * @param marker second byte of a marker
 * @returns true for a marker with the size
 */
function isSizeMarker(marker: number): boolean {
    return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/**
 * Format and size of a picture, read from its header without decoding anything. The name of a file says nothing: the
 * sonos adapter stores every cover as `.png`.
 *
 * @param data content of the file
 * @returns format and size, undefined for anything that is no JPEG and no PNG
 */
export function coverInfo(data: Uint8Array): CoverInfo | undefined {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (data.length >= 24 && PNG_SIGNATURE.every((byte, i) => data[i] === byte)) {
        // the first chunk is always IHDR: length, name, width, height
        if (view.getUint32(12) !== 0x49_48_44_52) {
            return undefined;
        }
        return { format: 'png', width: view.getUint32(16), height: view.getUint32(20) };
    }
    if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
        let at = 2;
        while (at + 9 <= data.length) {
            if (data[at] !== 0xff) {
                return undefined;
            }
            const marker = data[at + 1];
            if (marker === 0xff) {
                // fill byte
                at++;
                continue;
            }
            if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
                // markers without a length
                at += 2;
                continue;
            }
            const length = view.getUint16(at + 2);
            if (length < 2) {
                return undefined;
            }
            if (isSizeMarker(marker)) {
                return { format: 'jpeg', height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
            }
            if (marker === 0xda || marker === 0xd9) {
                // picture data or the end without a size
                return undefined;
            }
            at += 2 + length;
        }
    }
    return undefined;
}

/**
 * Whether a picture is small enough to be decoded.
 *
 * @param info what {@link coverInfo} found
 * @returns true for a size within {@link COVER_MAX_SIDE} and {@link COVER_MAX_PIXELS}
 */
export function isCoverSizeAllowed(info: CoverInfo): boolean {
    return (
        info.width > 0 &&
        info.height > 0 &&
        info.width <= COVER_MAX_SIDE &&
        info.height <= COVER_MAX_SIDE &&
        info.width * info.height <= COVER_MAX_PIXELS
    );
}

/**
 * Per target point the source points it covers and how much of each.
 *
 * @param from first source point of the cut
 * @param length number of source points of the cut
 * @param size number of target points
 * @returns first source point and the weights from it on
 */
function spans(from: number, length: number, size: number): { first: number; weights: number[] }[] {
    const scale = length / size;
    const result: { first: number; weights: number[] }[] = [];
    for (let i = 0; i < size; i++) {
        const start = from + i * scale;
        const end = from + (i + 1) * scale;
        const first = Math.floor(start);
        const last = Math.min(from + length - 1, Math.ceil(end) - 1);
        const weights: number[] = [];
        for (let s = first; s <= last; s++) {
            weights.push(Math.max(0, Math.min(end, s + 1) - Math.max(start, s)));
        }
        result.push({ first, weights: weights.some(w => w > 0) ? weights : [1] });
    }
    return result;
}

/**
 * Cuts a square out of the middle of a picture and scales it with an area average. A transparent point shows black,
 * the ground of the knob.
 *
 * @param rgba the picture, 4 bytes a point, row by row from top left
 * @param width its width
 * @param height its height
 * @param size width and height of the result
 * @returns the result as R, G, B, row by row from top left
 */
export function squareCoverPixels(
    rgba: Uint8Array,
    width: number,
    height: number,
    size: number = KNOB_IMAGE_COVER.width,
): Uint8Array<ArrayBuffer> {
    if (width < 1 || height < 1 || rgba.length < width * height * 4) {
        throw new Error('no picture');
    }
    const side = Math.min(width, height);
    const columns = spans(Math.floor((width - side) / 2), side, size);
    const rows = spans(Math.floor((height - side) / 2), side, size);
    const out = new Uint8Array(size * size * 3);
    for (let y = 0; y < size; y++) {
        const row = rows[y];
        for (let x = 0; x < size; x++) {
            const column = columns[x];
            let r = 0;
            let g = 0;
            let b = 0;
            let sum = 0;
            for (let j = 0; j < row.weights.length; j++) {
                const line = (row.first + j) * width;
                for (let i = 0; i < column.weights.length; i++) {
                    const at = (line + column.first + i) * 4;
                    const weight = row.weights[j] * column.weights[i];
                    const alpha = (rgba[at + 3] / 255) * weight;
                    r += rgba[at] * alpha;
                    g += rgba[at + 1] * alpha;
                    b += rgba[at + 2] * alpha;
                    sum += weight;
                }
            }
            const o = (y * size + x) * 3;
            out[o] = Math.round(r / sum);
            out[o + 1] = Math.round(g / sum);
            out[o + 2] = Math.round(b / sum);
        }
    }
    return out;
}

/**
 * Decodes a cover and makes the pixels of the knob picture of it.
 *
 * @param data content of a JPEG or PNG file
 * @returns 112 x 112 points as R, G, B
 * @throws {Error} for another format, a picture that is too large or a broken file
 */
export function decodeCover(data: Uint8Array): Uint8Array<ArrayBuffer> {
    const info = coverInfo(data);
    if (!info) {
        throw new Error('neither JPEG nor PNG');
    }
    if (!isCoverSizeAllowed(info)) {
        throw new Error(`picture too large: ${info.width} x ${info.height}`);
    }
    if (info.format === 'png') {
        const picture = PNG.sync.read(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
        return squareCoverPixels(picture.data, picture.width, picture.height);
    }
    const picture = jpeg.decode(data, {
        useTArray: true,
        formatAsRGBA: true,
        tolerantDecoding: true,
        maxResolutionInMP: COVER_MAX_PIXELS / 1_000_000,
        maxMemoryUsageInMB: 128,
    });
    return squareCoverPixels(picture.data, picture.width, picture.height);
}
