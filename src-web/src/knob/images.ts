/**
 * Picture of the favorit: loads `<imageBase><id>.rgb` from the adapter and checks it. Without one the renderer draws
 * the icon of the favorit. The ring has a picture of 148 x 132, the analog clock one of 197 x 197; the id says which
 * one it is. The cover of the media page is a third size, 112 x 112 ({@link KnobCoverImages}).
 */
import {
    isKnobCoverImageId,
    KNOB_IMAGE_COVER,
    KNOB_IMAGE_EXTENSION,
    KNOB_IMAGE_FORMATS,
    KNOB_IMAGE_HEADER,
    type KnobImageFormat,
    type KnobImageSize,
    knobImageSizeOfId,
    KNOB_WEB_IMAGE_BASE,
} from '../../../src/lib/types/knob';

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
 * @param size the size the id stands for, a file of the other size is dropped
 * @returns RGBA of the picture, undefined if size, header or checksum is wrong
 */
export function decodeKnobImage(file: ArrayBuffer, size: KnobImageSize = 'small'): Uint8ClampedArray | undefined {
    return decodeKnobImageFile(file, KNOB_IMAGE_FORMATS[size]);
}

/**
 * Reads a picture file of the adapter in one of its three sizes.
 *
 * @param file the whole file
 * @param format the format the id stands for
 * @returns RGBA of the picture, undefined if size, header or checksum is wrong
 */
export function decodeKnobImageFile(file: ArrayBuffer, format: KnobImageFormat): Uint8ClampedArray | undefined {
    if (file.byteLength !== format.fileBytes) {
        return undefined;
    }
    const view = new DataView(file);
    const magic = String.fromCharCode(...new Uint8Array(file, KNOB_IMAGE_HEADER.magic, 4));
    if (
        magic !== format.magic ||
        view.getUint8(KNOB_IMAGE_HEADER.version) !== format.version ||
        view.getUint8(KNOB_IMAGE_HEADER.format) !== format.format ||
        view.getUint16(KNOB_IMAGE_HEADER.width, true) !== format.width ||
        view.getUint16(KNOB_IMAGE_HEADER.height, true) !== format.height
    ) {
        return undefined;
    }
    const pixels = new Uint8Array(file, format.headerBytes);
    if (crc32(pixels) !== view.getUint32(KNOB_IMAGE_HEADER.crc32, true)) {
        return undefined;
    }
    const out = new Uint8ClampedArray(4 * format.width * format.height);
    for (let i = 0; i < format.width * format.height; i++) {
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
    /** size of the wanted picture, by its id */
    size: KnobImageSize = 'small';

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
        this.size = knobImageSizeOfId(id) ?? 'small';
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
                picture = decodeKnobImage(await res.arrayBuffer(), this.size);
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

/** covers kept in memory, like the firmware */
const COVER_MEMORY = 4;
/** a cover that has to be loaded: the one before stays this long at most */
const COVER_KEEP_MS = 1000;
/** the server does not answer: tried again after these times, then only with a new id */
const COVER_RETRY_MS = [5000, 30_000] as const;

/**
 * Cover of the media page: loads `<imageBase>c112-<hash>.rgb` and keeps the last four. While a new one is loading the
 * old one stays for a second, then the page shows its circle with the icon.
 */
export class KnobCoverImages {
    private readonly options: KnobImagesOptions;
    private readonly fetchFn: NonNullable<KnobImagesOptions['fetch']>;
    /** id -> RGBA, the oldest first */
    private readonly memory = new Map<string, Uint8ClampedArray>();
    private key = '';
    private abort: AbortController | undefined;
    private retry: ReturnType<typeof setTimeout> | undefined;
    private keep: ReturnType<typeof setTimeout> | undefined;
    /** RGBA of the cover that is shown, 112 x 112; undefined = none */
    picture: Uint8ClampedArray | undefined;
    /** id of {@link picture}, '' = none */
    id = '';

    constructor(options: KnobImagesOptions) {
        this.options = options;
        this.fetchFn = options.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
    }

    /**
     * The cover that should be shown, nothing happens if it is the same as before.
     *
     * @param base `imageBase` of `knobCfg`
     * @param id id of the cover, empty = none
     */
    want(base: string, id: string): void {
        const key = `${base} ${id}`;
        if (key === this.key) {
            return;
        }
        this.stop();
        this.key = key;
        const known = this.memory.get(id);
        const url = isKnobCoverImageId(id) ? knobImageUrl(base, id) : undefined;
        if (known || !url) {
            if (known) {
                // used: the last one to go
                this.memory.delete(id);
                this.memory.set(id, known);
            }
            this.show(known, known ? id : '');
            return;
        }
        if (this.picture) {
            this.keep = setTimeout(() => this.show(undefined, ''), COVER_KEEP_MS);
        }
        void this.load(key, id, url, 0);
    }

    /** ends a running load */
    stop(): void {
        this.abort?.abort();
        this.abort = undefined;
        for (const timer of [this.retry, this.keep]) {
            if (timer !== undefined) {
                clearTimeout(timer);
            }
        }
        this.retry = undefined;
        this.keep = undefined;
        this.key = '';
    }

    private show(picture: Uint8ClampedArray | undefined, id: string): void {
        if (this.keep !== undefined) {
            clearTimeout(this.keep);
            this.keep = undefined;
        }
        if (picture !== this.picture) {
            this.picture = picture;
            this.id = id;
            this.options.onChange();
        }
    }

    private async load(key: string, id: string, url: string, attempt: number): Promise<void> {
        const abort = new AbortController();
        this.abort = abort;
        const timer = setTimeout(() => abort.abort(), LOAD_TIMEOUT_MS);
        let again = false;
        let picture: Uint8ClampedArray | undefined;
        try {
            const res = await this.fetchFn(url, { signal: abort.signal });
            if (res.ok) {
                picture = decodeKnobImageFile(await res.arrayBuffer(), KNOB_IMAGE_COVER);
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
            this.memory.set(id, picture);
            while (this.memory.size > COVER_MEMORY) {
                this.memory.delete(this.memory.keys().next().value ?? '');
            }
            this.show(picture, id);
            return;
        }
        // 404, a wrong header or size: nothing until a new id comes
        const wait = again ? COVER_RETRY_MS[attempt] : undefined;
        if (wait === undefined) {
            this.show(undefined, '');
        } else {
            this.retry = setTimeout(() => void this.load(key, id, url, attempt + 1), wait);
        }
    }
}
