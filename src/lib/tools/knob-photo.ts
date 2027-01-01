/**
 * The weather photos of the analog clock of a NSKnob are part of the package as JPEG (`templates/knob/197/<name>.jpg`,
 * built by `tools/build-knob-photos.mjs`). This makes the picture file of the knob out of one. Without the adapter, the
 * development server of the web panel uses it as well.
 */
import * as jpeg from 'jpeg-js';
import { crc32 } from 'node:zlib';
import { KNOB_IMAGE_HEADER, KNOB_IMAGE_LARGE } from '../types/knob';

/**
 * Decodes a weather photo.
 *
 * @param file content of the JPEG file, 197 x 197
 * @returns the picture file of the knob: header and RGB888 ({@link KNOB_IMAGE_LARGE})
 */
export function knobPhotoFile(file: Uint8Array): Buffer {
    const format = KNOB_IMAGE_LARGE;
    const picture = jpeg.decode(file, { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 16 });
    const pixels = Buffer.from(picture.data.buffer, picture.data.byteOffset, picture.data.byteLength);
    if (
        picture.width !== format.width ||
        picture.height !== format.height ||
        pixels.length !== format.fileBytes - format.headerBytes
    ) {
        throw new Error(`not a picture of ${format.width} x ${format.height}`);
    }
    const header = Buffer.alloc(format.headerBytes);
    header.write(format.magic, KNOB_IMAGE_HEADER.magic, 'latin1');
    header.writeUInt8(format.version, KNOB_IMAGE_HEADER.version);
    header.writeUInt8(format.format, KNOB_IMAGE_HEADER.format);
    header.writeUInt16LE(format.width, KNOB_IMAGE_HEADER.width);
    header.writeUInt16LE(format.height, KNOB_IMAGE_HEADER.height);
    header.writeUInt32LE(crc32(pixels), KNOB_IMAGE_HEADER.crc32);
    return Buffer.concat([header, pixels]);
}
