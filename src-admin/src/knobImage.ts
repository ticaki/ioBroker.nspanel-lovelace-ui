import {
    KNOB_IMAGE,
    KNOB_IMAGE_EXTENSION,
    KNOB_IMAGE_FORMATS,
    KNOB_IMAGE_HEADER,
    isKnobImageSetting,
    isKnobLargeImageId,
    knobOwnImageId,
    type KnobImageSetting,
    type KnobImageSize,
    type KnobLargeImageId,
} from '../../src/lib/types/knob';

/**
 * Own picture for the middle of the knob screensaver: crop of the uploaded picture, the file format (KNOB_IMAGE), its
 * id and the shape of the field on the display. Pure functions, the dialog is components/KnobImageDialog.
 *
 * The hash is computed here and not with `crypto.subtle`: that exists only in a secure context, the admin mostly runs
 * over plain HTTP.
 */

/** id of an own picture, `none` is no picture */
export type KnobOwnImageId = Exclude<KnobImageSetting, 'none'>;

/** width and height of a picture file (KNOB_IMAGE or KNOB_IMAGE_LARGE) */
export interface KnobImageDimensions {
    width: number;
    height: number;
}

/**
 * An own picture as it is stored: the file for the ring (148 x 132) and the one for the analog clock (197 x 197), both
 * cut from the same uploaded picture.
 */
export interface KnobOwnPicture {
    small: Uint8Array<ArrayBuffer>;
    large: Uint8Array<ArrayBuffer>;
}

/** folder of the own pictures in the file storage of the instance */
const KNOB_IMAGE_FOLDER = 'knob';

/** largest zoom of the crop, 1 = the picture just fills the field */
export const KNOB_CROP_MAX_ZOOM = 6;

/** what of the uploaded picture is taken: center as part of the picture (0-1) and zoom (1 = as much as possible) */
export interface KnobCrop {
    zoom: number;
    x: number;
    y: number;
}

/** crop a picture starts with: the middle, as much of it as possible */
export const KNOB_CROP_DEFAULT: Readonly<KnobCrop> = { zoom: 1, x: 0.5, y: 0.5 };

/** part of the uploaded picture in its pixels */
export interface KnobCropRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * The part of a picture that fills the field, always completely inside the picture.
 *
 * @param width width of the uploaded picture
 * @param height height of the uploaded picture
 * @param crop chosen center and zoom
 * @param field size of the field the part fills, the picture of the ring by default
 * @returns the part in pixels of the picture, in the proportions of the field
 */
export function knobCropRect(
    width: number,
    height: number,
    crop: KnobCrop,
    field: KnobImageDimensions = KNOB_IMAGE,
): KnobCropRect {
    const scale = Math.min(width / field.width, height / field.height) / clamp(crop.zoom, 1, KNOB_CROP_MAX_ZOOM);
    const w = field.width * scale;
    const h = field.height * scale;
    return {
        x: clamp(crop.x * width - w / 2, 0, width - w),
        y: clamp(crop.y * height - h / 2, 0, height - h),
        width: w,
        height: h,
    };
}

/**
 * The crop after its picture was dragged.
 *
 * @param width width of the uploaded picture
 * @param height height of the uploaded picture
 * @param crop crop before
 * @param dx way to the right in pixels of the field (KNOB_IMAGE)
 * @param dy way down in pixels of the field
 * @returns the new crop, its center stays where the picture still fills the field
 */
export function knobCropMoved(width: number, height: number, crop: KnobCrop, dx: number, dy: number): KnobCrop {
    const rect = knobCropRect(width, height, crop);
    const scale = rect.width / KNOB_IMAGE.width;
    const x = clamp(rect.x - dx * scale, 0, width - rect.width);
    const y = clamp(rect.y - dy * scale, 0, height - rect.height);
    return { zoom: crop.zoom, x: (x + rect.width / 2) / width, y: (y + rect.height / 2) / height };
}

let crcTable: Uint32Array | undefined;

/**
 * @param bytes data
 * @returns CRC32 like zlib
 */
export function crc32(bytes: Uint8Array): number {
    if (!crcTable) {
        crcTable = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) {
                c = c & 1 ? (c >>> 1) ^ 0xed_b8_83_20 : c >>> 1;
            }
            crcTable[n] = c;
        }
    }
    let crc = 0xff_ff_ff_ff;
    for (const byte of bytes) {
        crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    }
    return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

/**
 * The first 32 bits of the fractional part of a root of the first primes - the constants of SHA-256.
 *
 * @param count number of primes
 * @param root 2 = square root, 3 = cube root
 */
function primeRoots(count: number, root: 2 | 3): Uint32Array {
    const out = new Uint32Array(count);
    for (let candidate = 2, n = 0; n < count; candidate++) {
        let prime = true;
        for (let d = 2; d * d <= candidate; d++) {
            if (candidate % d === 0) {
                prime = false;
                break;
            }
        }
        if (prime) {
            const value = root === 2 ? Math.sqrt(candidate) : Math.cbrt(candidate);
            out[n++] = Math.floor((value - Math.floor(value)) * 2 ** 32);
        }
    }
    return out;
}

function rotr(x: number, n: number): number {
    return (x >>> n) | (x << (32 - n));
}

/**
 * @param bytes data
 * @returns SHA-256 as lower case hex
 */
export function sha256Hex(bytes: Uint8Array): string {
    const k = primeRoots(64, 3);
    const h = primeRoots(8, 2);
    const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor((bytes.length * 8) / 2 ** 32));
    view.setUint32(padded.length - 4, (bytes.length * 8) >>> 0);
    const w = new Uint32Array(64);
    for (let block = 0; block < padded.length; block += 64) {
        for (let i = 0; i < 16; i++) {
            w[i] = view.getUint32(block + i * 4);
        }
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }
        let [a, b, c, d, e, f, g, last] = h;
        for (let i = 0; i < 64; i++) {
            const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const t1 = (last + s1 + ((e & f) ^ (~e & g)) + k[i] + w[i]) >>> 0;
            const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
            last = g;
            g = f;
            f = e;
            e = (d + t1) >>> 0;
            d = c;
            c = b;
            b = a;
            a = (t1 + t2) >>> 0;
        }
        [a, b, c, d, e, f, g, last].forEach((value, i) => {
            h[i] += value;
        });
    }
    return Array.from(h, value => value.toString(16).padStart(8, '0')).join('');
}

/**
 * The file of a picture.
 *
 * @param rgba pixels in the size of the picture as R, G, B, A (ImageData), the alpha is ignored
 * @param size `small` = picture of the ring (KNOB_IMAGE), `large` = picture of the analog clock (KNOB_IMAGE_LARGE)
 * @returns header and pixels, always `fileBytes` of the size long
 */
export function encodeKnobImage(rgba: ArrayLike<number>, size: KnobImageSize = 'small'): Uint8Array<ArrayBuffer> {
    const format = KNOB_IMAGE_FORMATS[size];
    const pixels = format.width * format.height;
    if (rgba.length !== pixels * 4) {
        throw new Error(`expected ${pixels * 4} bytes, got ${rgba.length}`);
    }
    const out = new Uint8Array(format.fileBytes);
    for (let i = 0; i < pixels; i++) {
        for (let channel = 0; channel < KNOB_IMAGE.bytesPerPixel; channel++) {
            out[KNOB_IMAGE.headerBytes + i * KNOB_IMAGE.bytesPerPixel + channel] = rgba[i * 4 + channel];
        }
    }
    const view = new DataView(out.buffer);
    for (let i = 0; i < KNOB_IMAGE.magic.length; i++) {
        view.setUint8(KNOB_IMAGE_HEADER.magic + i, KNOB_IMAGE.magic.charCodeAt(i));
    }
    view.setUint8(KNOB_IMAGE_HEADER.version, KNOB_IMAGE.version);
    view.setUint8(KNOB_IMAGE_HEADER.format, KNOB_IMAGE.format);
    view.setUint16(KNOB_IMAGE_HEADER.width, format.width, true);
    view.setUint16(KNOB_IMAGE_HEADER.height, format.height, true);
    view.setUint16(KNOB_IMAGE_HEADER.reserved, 0, true);
    view.setUint32(KNOB_IMAGE_HEADER.crc32, crc32(out.subarray(KNOB_IMAGE.headerBytes)), true);
    return out;
}

/**
 * The pixels of a stored picture, for the preview.
 *
 * @param file content of the file
 * @param size size the file has to have
 * @returns R, G, B, A in that size, undefined for a file the knob would refuse as well
 */
export function decodeKnobImage(
    file: Uint8Array,
    size: KnobImageSize = 'small',
): Uint8ClampedArray<ArrayBuffer> | undefined {
    const format = KNOB_IMAGE_FORMATS[size];
    if (file.length !== format.fileBytes) {
        return undefined;
    }
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const magic = String.fromCharCode(...file.subarray(0, KNOB_IMAGE.magic.length));
    if (
        magic !== KNOB_IMAGE.magic ||
        view.getUint8(KNOB_IMAGE_HEADER.version) !== KNOB_IMAGE.version ||
        view.getUint8(KNOB_IMAGE_HEADER.format) !== KNOB_IMAGE.format ||
        view.getUint16(KNOB_IMAGE_HEADER.width, true) !== format.width ||
        view.getUint16(KNOB_IMAGE_HEADER.height, true) !== format.height ||
        view.getUint32(KNOB_IMAGE_HEADER.crc32, true) !== crc32(file.subarray(KNOB_IMAGE.headerBytes))
    ) {
        return undefined;
    }
    const pixels = format.width * format.height;
    const out = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) {
        for (let channel = 0; channel < KNOB_IMAGE.bytesPerPixel; channel++) {
            out[i * 4 + channel] = file[KNOB_IMAGE.headerBytes + i * KNOB_IMAGE.bytesPerPixel + channel];
        }
        out[i * 4 + 3] = 0xff;
    }
    return out;
}

/**
 * Type guard for the id of an own picture.
 *
 * @param value value to check
 * @returns true for `u-<8 hex>`
 */
export function isKnobOwnImageId(value: unknown): value is KnobOwnImageId {
    return isKnobImageSetting(value) && value !== 'none';
}

/**
 * @param file content of the file
 * @returns id of an own picture: the start of the SHA-256 of the whole file
 */
export function knobImageId(file: Uint8Array): KnobOwnImageId {
    return `u-${sha256Hex(file).slice(0, 8)}`;
}

/**
 * @param file content of the file of the large picture
 * @returns its id `u197-<8 hex>`, undefined never happens for a hash (the guard only narrows the type)
 */
export function knobLargeImageId(file: Uint8Array): KnobLargeImageId | undefined {
    const id = knobOwnImageId(sha256Hex(file).slice(0, 8), 'large');
    return isKnobLargeImageId(id) ? id : undefined;
}

/**
 * @param id id of an own picture, small or large
 * @returns name of its file in the file storage of the instance (`<adapter>.<instance>`)
 */
export function knobImageFile(id: KnobOwnImageId | KnobLargeImageId): string {
    return `${KNOB_IMAGE_FOLDER}/${id}${KNOB_IMAGE_EXTENSION}`;
}

/** the field in the middle of the display: circle around the center of the display, flat at the top, rounded corners */
const FIELD = { displayCenter: 119.5, radius: 66, flatAbove: 52, rounding: 14, left: 46, top: 62 } as const;

/**
 * How much of a pixel of the picture the knob shows - the field is a circle that is flat at the top, the picture is a
 * bit larger. Same formula as the simulator of the knob.
 *
 * @param px column of the picture
 * @param py row of the picture
 * @returns 1 = inside the field, 0 = hidden by the ring, between them at the edge
 */
export function knobFieldCoverage(px: number, py: number): number {
    const x = px + FIELD.left - FIELD.displayCenter;
    const y = py + FIELD.top - FIELD.displayCenter;
    const toCircle = FIELD.radius - Math.hypot(x, y);
    const toFlat = y + FIELD.flatAbove;
    const mix = clamp(0.5 + (0.5 * (toFlat - toCircle)) / FIELD.rounding, 0, 1);
    return clamp(toFlat + (toCircle - toFlat) * mix - FIELD.rounding * mix * (1 - mix) + 0.5, 0, 1);
}

/** share of the brightness a hidden pixel keeps in the preview, so that the crop stays recognizable */
const HIDDEN_BRIGHTNESS = 0.22;

/**
 * Darkens what the ring hides.
 *
 * @param rgba pixels in the size of KNOB_IMAGE, changed in place
 */
export function shadeKnobPreview(rgba: Uint8ClampedArray): void {
    for (let y = 0; y < KNOB_IMAGE.height; y++) {
        for (let x = 0; x < KNOB_IMAGE.width; x++) {
            const i = (y * KNOB_IMAGE.width + x) * 4;
            const factor = HIDDEN_BRIGHTNESS + (1 - HIDDEN_BRIGHTNESS) * knobFieldCoverage(x, y);
            for (let channel = 0; channel < 3; channel++) {
                rgba[i + channel] = rgba[i + channel] * factor;
            }
        }
    }
}
