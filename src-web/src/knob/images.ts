/**
 * Picture of the favorit: loads `<imageBase><id>.rgb` from the adapter and checks it. Without one the renderer draws
 * the icon of the favorit.
 */
import { KNOB_IMAGE, KNOB_IMAGE_EXTENSION, KNOB_IMAGE_HEADER, KNOB_WEB_IMAGE_BASE } from '../../../src/lib/types/knob';

const LOAD_TIMEOUT_MS = 3000;
/** the server does not answer: tried again after these times, the last one again and again */
const RETRY_MS = [5000, 30_000, 300_000] as const;

export function crc32(data: Uint8Array): number {
    let crc = 0xff_ff_ff_ff;
    for (const byte of data) {
        crc ^= byte;
        for (let i = 0; i < 8; i++) {
            crc = crc & 1 ? (crc >>> 1) ^ 0xed_b8_83_20 : crc >>> 1;
        }
    }
    return ~crc >>> 0;
}

/**
 * Reads a picture file of the adapter.
 *
 * @param file the whole file
 * @returns RGBA of the picture, undefined if size, header or checksum is wrong
 */
export function decodeKnobImage(file: ArrayBuffer): Uint8ClampedArray | undefined {
    if (file.byteLength !== KNOB_IMAGE.fileBytes) {
        return undefined;
    }
    const view = new DataView(file);
    const magic = String.fromCharCode(...new Uint8Array(file, KNOB_IMAGE_HEADER.magic, 4));
    if (
        magic !== KNOB_IMAGE.magic ||
        view.getUint8(KNOB_IMAGE_HEADER.version) !== KNOB_IMAGE.version ||
        view.getUint8(KNOB_IMAGE_HEADER.format) !== KNOB_IMAGE.format ||
        view.getUint16(KNOB_IMAGE_HEADER.width, true) !== KNOB_IMAGE.width ||
        view.getUint16(KNOB_IMAGE_HEADER.height, true) !== KNOB_IMAGE.height
    ) {
        return undefined;
    }
    const pixels = new Uint8Array(file, KNOB_IMAGE.headerBytes);
    if (crc32(pixels) !== view.getUint32(KNOB_IMAGE_HEADER.crc32, true)) {
        return undefined;
    }
    const out = new Uint8ClampedArray(4 * KNOB_IMAGE.width * KNOB_IMAGE.height);
    for (let i = 0; i < KNOB_IMAGE.width * KNOB_IMAGE.height; i++) {
        out.set(pixels.subarray(3 * i, 3 * i + 3), 4 * i);
        out[4 * i + 3] = 255;
    }
    return out;
}

/**
 * Address of a picture, always on the own server: the address of a real knob (`http://…:8091/…`) cannot be read by the
 * browser, and the web server has the same pictures under its own route.
 */
export function knobImageUrl(base: string, id: string): string | undefined {
    if (id === '' || base === '') {
        return undefined;
    }
    const own = /^\/(?!\/)/.test(base) ? base : KNOB_WEB_IMAGE_BASE;
    return `${own}${id}${KNOB_IMAGE_EXTENSION}`;
}

export interface KnobImagesOptions {
    /** a picture came, changed or went */
    onChange: () => void;
    /** replaceable for tests */
    fetch?: (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'arrayBuffer'>>;
}

export class KnobImages {
    private readonly options: KnobImagesOptions;
    private readonly fetchFn: NonNullable<KnobImagesOptions['fetch']>;
    private key = '';
    private abort: AbortController | undefined;
    private retry: ReturnType<typeof setTimeout> | undefined;
    /** RGBA of the wanted picture, undefined = none or not there yet */
    picture: Uint8ClampedArray | undefined;

    constructor(options: KnobImagesOptions) {
        this.options = options;
        this.fetchFn = options.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
    }

    /**
     * The picture that should be shown, nothing happens if it is the same as before.
     *
     * @param base `imageBase` of `knobCfg`
     * @param id id of the picture, empty = none
     */
    want(base: string, id: string): void {
        const key = `${base} ${id}`;
        if (key === this.key) {
            return;
        }
        this.stop();
        this.key = key;
        if (this.picture) {
            this.picture = undefined;
            this.options.onChange();
        }
        const url = knobImageUrl(base, id);
        if (url) {
            void this.load(key, url, 0);
        }
    }

    /** ends a running load */
    stop(): void {
        this.abort?.abort();
        this.abort = undefined;
        if (this.retry !== undefined) {
            clearTimeout(this.retry);
            this.retry = undefined;
        }
        this.key = '';
    }

    private async load(key: string, url: string, attempt: number): Promise<void> {
        const abort = new AbortController();
        this.abort = abort;
        const timer = setTimeout(() => abort.abort(), LOAD_TIMEOUT_MS);
        let again = false;
        let picture: Uint8ClampedArray | undefined;
        try {
            const res = await this.fetchFn(url, { signal: abort.signal });
            if (res.ok) {
                picture = decodeKnobImage(await res.arrayBuffer());
            } else {
                again = res.status >= 500;
            }
        } catch {
            again = true;
        } finally {
            clearTimeout(timer);
        }
        if (key !== this.key) {
            return;
        }
        if (picture) {
            this.picture = picture;
            this.options.onChange();
        } else if (again) {
            const wait = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)];
            this.retry = setTimeout(() => void this.load(key, url, attempt + 1), wait);
        }
    }
}
