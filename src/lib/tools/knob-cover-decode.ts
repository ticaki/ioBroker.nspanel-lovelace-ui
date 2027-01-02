/**
 * Turns a JPEG or PNG into the pixels of a picture of a NSKnob: cut out of the middle in the proportions of the target
 * and scaled with an area average. Covers of the media page become 112 x 112, the pictures of the user for the
 * screensavers 148 x 132 or 197 x 197. Pure functions without the adapter - they run in a worker thread
 * ({@link ./knob-cover-worker}), so a picture that takes too long can be stopped.
 */
import * as jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { KNOB_IMAGE_COVER } from '../types/knob';

/** a picture with more points on one side is not decoded */
export const COVER_MAX_SIDE = 4096;
/** a picture with more points is not decoded: 8 million are 32 MB as RGBA */
export const COVER_MAX_PIXELS = 8_000_000;

/** how large a picture may be to be decoded, and how much memory a JPEG may take for it */
export interface PictureLimits {
    maxSide: number;
    maxPixels: number;
    maxMemoryMb: number;
}
/** limits of a cover */
export const COVER_LIMITS: Readonly<PictureLimits> = {
    maxSide: COVER_MAX_SIDE,
    maxPixels: COVER_MAX_PIXELS,
    maxMemoryMb: 128,
};
/** limits of a picture of the user: a camera with 4K (8.3 million points) and a phone with 12 megapixels must work */
export const USER_PICTURE_LIMITS: Readonly<PictureLimits> = {
    maxSide: 4096,
    maxPixels: 12_500_000,
    maxMemoryMb: 256,
};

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
 * @param limits the limits, the ones of a cover by default
 * @returns true for a size within the limits
 */
export function isCoverSizeAllowed(info: CoverInfo, limits: PictureLimits = COVER_LIMITS): boolean {
    return (
        info.width > 0 &&
        info.height > 0 &&
        info.width <= limits.maxSide &&
        info.height <= limits.maxSide &&
        info.width * info.height <= limits.maxPixels
    );
}

/**
 * How a JPEG has to be turned to stand upright (EXIF tag 0x0112): phones store a portrait as a landscape plus this
 * number.
 *
 * @param data content of the file
 * @returns 1 to 8, 1 = as it is - also for a file without the tag or with a broken one
 */
export function jpegOrientation(data: Uint8Array): number {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    for (let at = 2; at + 4 <= data.length && data[at] === 0xff; at += 2 + view.getUint16(at + 2)) {
        const marker = data[at + 1];
        if (marker === 0xda || marker === 0xd9) {
            return 1;
        }
        const end = Math.min(data.length, at + 2 + view.getUint16(at + 2));
        // 'Exif' 0 0, then a TIFF header
        if (marker !== 0xe1 || at + 18 > end || view.getUint32(at + 4) !== 0x45_78_69_66) {
            continue;
        }
        const tiff = at + 10;
        const little = view.getUint16(tiff) === 0x49_49;
        const entries = tiff + view.getUint32(tiff + 4, little);
        if (entries + 2 > end) {
            return 1;
        }
        const count = view.getUint16(entries, little);
        for (let i = 0; i < count && entries + 14 + i * 12 <= end; i++) {
            const entry = entries + 2 + i * 12;
            if (view.getUint16(entry, little) === 0x01_12) {
                const value = view.getUint16(entry + 8, little);
                return value >= 1 && value <= 8 ? value : 1;
            }
        }
        return 1;
    }
    return 1;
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
 * Cuts the largest part with the proportions of the target out of the middle of a picture and scales it with an area
 * average. A transparent point shows black, the ground of the knob.
 *
 * @param rgba the picture, 4 bytes a point, row by row from top left
 * @param width its width
 * @param height its height
 * @param target size of the result
 * @param target.width width of the result
 * @param target.height height of the result
 * @returns the result as R, G, B, row by row from top left
 */
export function filledPixels(
    rgba: Uint8Array,
    width: number,
    height: number,
    target: { width: number; height: number },
): Uint8Array<ArrayBuffer> {
    if (width < 1 || height < 1 || rgba.length < width * height * 4) {
        throw new Error('no picture');
    }
    const scale = Math.min(width / target.width, height / target.height);
    const cutWidth = Math.min(width, Math.max(1, Math.round(target.width * scale)));
    const cutHeight = Math.min(height, Math.max(1, Math.round(target.height * scale)));
    const columns = spans(Math.floor((width - cutWidth) / 2), cutWidth, target.width);
    const rows = spans(Math.floor((height - cutHeight) / 2), cutHeight, target.height);
    const out = new Uint8Array(target.width * target.height * 3);
    for (let y = 0; y < target.height; y++) {
        const row = rows[y];
        for (let x = 0; x < target.width; x++) {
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
            const o = (y * target.width + x) * 3;
            out[o] = Math.round(r / sum);
            out[o + 1] = Math.round(g / sum);
            out[o + 2] = Math.round(b / sum);
        }
    }
    return out;
}

/**
 * {@link filledPixels} for a square.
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
    return filledPixels(rgba, width, height, { width: size, height: size });
}

/**
 * Turns and mirrors pixels the way the orientation of a JPEG says.
 *
 * @param rgb R, G, B, row by row from top left as the file stores the picture
 * @param target size of the result
 * @param target.width width of the result
 * @param target.height height of the result
 * @param orientation 1 to 8, see {@link jpegOrientation}; from 5 on `rgb` is as wide as the result is high
 * @returns the upright pixels
 */
export function uprightPixels(
    rgb: Uint8Array<ArrayBuffer>,
    target: { width: number; height: number },
    orientation: number,
): Uint8Array<ArrayBuffer> {
    if (orientation < 2 || orientation > 8) {
        return rgb;
    }
    const { width, height } = target;
    const swapped = orientation >= 5;
    const storedWidth = swapped ? height : width;
    const out = new Uint8Array(rgb.length);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const right = width - 1 - x;
            const below = height - 1 - y;
            // column and row in the file of the point that is shown at x, y
            const column = [0, x, right, right, x, y, y, below, below][orientation];
            const row = [0, y, y, below, below, x, right, right, x][orientation];
            const from = (row * storedWidth + column) * 3;
            out.set(rgb.subarray(from, from + 3), (y * width + x) * 3);
        }
    }
    return out;
}

/**
 * Decodes a picture and makes the pixels of a knob picture of it.
 *
 * @param data content of a JPEG or PNG file
 * @param target size of the knob picture
 * @param target.width width in points
 * @param target.height height in points
 * @param limits how large the picture may be
 * @returns the points of the knob picture as R, G, B
 * @throws {Error} for another format, a picture that is too large or a broken file
 */
export function decodePicture(
    data: Uint8Array,
    target: { width: number; height: number },
    limits: PictureLimits = COVER_LIMITS,
): Uint8Array<ArrayBuffer> {
    const info = coverInfo(data);
    if (!info) {
        throw new Error('neither JPEG nor PNG');
    }
    if (!isCoverSizeAllowed(info, limits)) {
        throw new Error(`picture too large: ${info.width} x ${info.height}`);
    }
    if (info.format === 'png') {
        const picture = PNG.sync.read(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
        return filledPixels(picture.data, picture.width, picture.height, target);
    }
    const picture = jpeg.decode(data, {
        useTArray: true,
        formatAsRGBA: true,
        tolerantDecoding: true,
        maxResolutionInMP: limits.maxPixels / 1_000_000,
        maxMemoryUsageInMB: limits.maxMemoryMb,
    });
    const orientation = jpegOrientation(data);
    const stored = orientation >= 5 ? { width: target.height, height: target.width } : target;
    return uprightPixels(filledPixels(picture.data, picture.width, picture.height, stored), target, orientation);
}

/**
 * Decodes a cover and makes the pixels of the knob picture of it.
 *
 * @param data content of a JPEG or PNG file
 * @returns 112 x 112 points as R, G, B
 * @throws {Error} for another format, a picture that is too large or a broken file
 */
export function decodeCover(data: Uint8Array): Uint8Array<ArrayBuffer> {
    return decodePicture(data, KNOB_IMAGE_COVER);
}
