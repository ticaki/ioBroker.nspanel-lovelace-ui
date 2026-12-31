/**
 * Picture of the favorit: loads `<imageBase><id>.rgb` from the adapter, checks it and falls back to the weather
 * pictures of this bundle. Without any the renderer draws the icon of the favorit.
 */
import {
    KNOB_IMAGE,
    KNOB_IMAGE_EXTENSION,
    KNOB_IMAGE_HEADER,
    KNOB_WEATHER_IMAGES,
    type KnobWeatherImage,
} from '../../../src/lib/types/knob';
import { PICTURE } from './mount';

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

/** weather picture of an id `w-<name>-<8 hex>` */
export function weatherImageOf(id: string): KnobWeatherImage | undefined {
    const name = /^w-(.+)-[0-9a-f]{8}$/.exec(id)?.[1];
    return KNOB_WEATHER_IMAGES.find(image => image === name);
}

/**
 * Address of a picture. A web panel gets a route of its own web server, a foreign address (the one of a real
 * knob) cannot be read by the browser and is not asked.
 */
export function knobImageUrl(base: string, id: string): string | undefined {
    return id !== '' && /^\/(?!\/)/.test(base) ? `${base}${id}${KNOB_IMAGE_EXTENSION}` : undefined;
}

export interface KnobImagesOptions {
    /** a picture came, changed or went */
    onChange: () => void;
    /** loads one of the weather pictures of the bundle as RGBA of {@link PICTURE} */
    loadWeather: (name: KnobWeatherImage) => Promise<Uint8ClampedArray | undefined>;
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
        if (id !== '') {
            const url = knobImageUrl(base, id);
            if (url) {
                void this.load(key, url, id, 0);
            } else {
                void this.fallback(key, id);
            }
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

    private show(key: string, picture: Uint8ClampedArray | undefined): void {
        if (picture && key === this.key) {
            this.picture = picture;
            this.options.onChange();
        }
    }

    private async load(key: string, url: string, id: string, attempt: number): Promise<void> {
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
            this.show(key, picture);
            return;
        }
        if (attempt === 0) {
            void this.fallback(key, id);
        }
        if (again) {
            const wait = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)];
            this.retry = setTimeout(() => void this.load(key, url, id, attempt + 1), wait);
        }
    }

    private async fallback(key: string, id: string): Promise<void> {
        const name = weatherImageOf(id);
        if (name) {
            this.show(key, await this.options.loadWeather(name).catch(() => undefined));
        }
    }
}

const weatherUrls = import.meta.glob<string>('./weather/*.svg', { query: '?url', import: 'default', eager: true });

/** draws a weather picture of the bundle in the size of the field */
export async function loadBundledWeather(name: KnobWeatherImage): Promise<Uint8ClampedArray | undefined> {
    const url = weatherUrls[`./weather/${name}.svg`];
    if (!url) {
        return undefined;
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = PICTURE.width;
    canvas.height = PICTURE.height;
    const g = canvas.getContext('2d');
    if (!g) {
        return undefined;
    }
    g.imageSmoothingQuality = 'high';
    const k = Math.max(PICTURE.width / image.width, PICTURE.height / image.height);
    g.drawImage(
        image,
        (PICTURE.width - image.width * k) / 2,
        (PICTURE.height - image.height * k) / 2,
        image.width * k,
        image.height * k,
    );
    return g.getImageData(0, 0, PICTURE.width, PICTURE.height).data;
}
