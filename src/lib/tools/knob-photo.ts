/**
 * The weather photos of a NSKnob are part of the package as JPEG, in the size of the analog clock
 * (`templates/knob/197/<name>.jpg`) and of the ring (`templates/knob/148/<name>.jpg`), built by
 * `tools/build-knob-photos.mjs`. This makes the picture file of the knob out of one.
 */
import * as jpeg from 'jpeg-js';
import { crc32 } from 'node:zlib';
import { KNOB_IMAGE_FORMATS, KNOB_IMAGE_HEADER, type KnobImageSize } from '../types/knob';

/**
 * Decodes a weather photo.
 *
 * @param file content of the JPEG file
 * @param size `large` = 197 x 197 for the analog clock, `small` = 148 x 132 for the ring
 * @returns the picture file of the knob: header and RGB888 ({@link KNOB_IMAGE_FORMATS})
 */
export function knobPhotoFile(file: Uint8Array, size: KnobImageSize): Buffer {
    const format = KNOB_IMAGE_FORMATS[size];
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
