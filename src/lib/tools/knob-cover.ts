/**
 * Covers of the media page of a NSKnob: fetched from the address or the ioBroker file a media adapter names, decoded,
 * cut to a square and stored as a knob picture 112 x 112 ({@link KNOB_IMAGE_COVER}) - in memory only, the last
 * {@link KNOB_COVER_MEMORY} of them. The knob loads them like the other pictures ({@link ./knob-image-server}).
 *
 * Whatever a source delivers, nothing here may harm the adapter: size and time are limited, decoding runs in a worker
 * thread, and every failure only means "no cover".
 */
import { createHash } from 'node:crypto';
import { KNOB_IMAGE_COVER, knobCoverImageId } from '../types/knob';
import { COVER_LIMITS, coverInfo, isCoverSizeAllowed } from './knob-cover-decode';
import { knobPictureFile, PictureDecoder, PictureFetcher } from './knob-picture';

/** covers kept in memory: 20 * 37 648 bytes = 750 KB */
export const KNOB_COVER_MEMORY = 20;
/** sources whose result is remembered, a failure included */
const SOURCE_MEMORY = 200;
/** a source that delivers more is no cover */
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
/** a source must have answered completely within this time */
export const COVER_FETCH_TIMEOUT_MS = 5000;
/** decoding a picture may take this long */
export const COVER_DECODE_TIMEOUT_MS = 4000;

/** the part of the adapter used here */
export type KnobCoverAdapter = Pick<ioBroker.Adapter, 'log' | 'readFileAsync' | 'setTimeout' | 'clearTimeout'>;

/** what tests replace */
export interface KnobCoverOptions {
    /** loads an address, rejects for anything but a complete answer within the limits */
    fetchUrl?: (url: string) => Promise<Buffer>;
    /** makes the 112 x 112 RGB pixels of a file, rejects for anything that is no picture */
    decode?: (data: Buffer) => Promise<Uint8Array>;
    decodeTimeoutMs?: number;
    fetchTimeoutMs?: number;
}

/**
 * The file of a cover: header and pixels.
 *
 * @param pixels 112 x 112 points as R, G, B
 * @returns the file in the format of the knob pictures
 */
export function knobCoverFile(pixels: Uint8Array): Buffer {
    return knobPictureFile(pixels, KNOB_IMAGE_COVER);
}

/**
 * An ioBroker file named like the web adapter serves it: `/<adapter or instance>/<path>[?query]`.
 *
 * @param source value of a cover state
 * @returns where to read it, undefined for anything else
 */
export function coverFileSource(source: string): { id: string; name: string } | undefined {
    if (!source.startsWith('/') || source.startsWith('//')) {
        return undefined;
    }
    const [id, ...rest] = source.split(/[?#]/, 1)[0].slice(1).split('/');
    const name = rest.join('/');
    if (
        !/^[\w-]+(\.\d+)?$/.test(id) ||
        name === '' ||
        rest.some(part => part === '' || part === '.' || part === '..')
    ) {
        return undefined;
    }
    return { id, name };
}

export class KnobCovers {
    private readonly adapter: KnobCoverAdapter;
    private readonly options: KnobCoverOptions;
    /** id -> file, the oldest first */
    private readonly files = new Map<string, Buffer>();
    /** source -> id, '' = no cover; the oldest first */
    private readonly sources = new Map<string, string>();
    private readonly loading = new Map<string, Promise<string>>();
    private readonly fetcher: PictureFetcher;
    private readonly decoder: PictureDecoder;
    private stopped = false;

    /**
     * @param adapter the adapter instance
     * @param options replacements for tests
     */
    constructor(adapter: KnobCoverAdapter, options: KnobCoverOptions = {}) {
        this.adapter = adapter;
        this.options = options;
        this.fetcher = new PictureFetcher(adapter);
        this.decoder = new PictureDecoder(adapter);
    }

    /**
     * What is known about a source without loading anything.
     *
     * @param source address or file of a cover
     * @returns the id of its picture, '' when it has none, undefined when it has to be loaded
     */
    known(source: string): string | undefined {
        const id = this.sources.get(source);
        if (id === undefined || id === '') {
            return id;
        }
        const file = this.files.get(id);
        if (!file) {
            // fallen out of the memory, the source has to be loaded again
            this.sources.delete(source);
            return undefined;
        }
        // used: the last one to go
        this.files.delete(id);
        this.files.set(id, file);
        return id;
    }

    /**
     * Loads the cover of a source, every source only once.
     *
     * @param source address (http, https) or ioBroker file (`/<adapter>/<path>`) of a cover
     * @returns the id of its picture, '' when it has none - never rejects
     */
    load(source: string): Promise<string> {
        const known = this.known(source);
        if (known !== undefined) {
            return Promise.resolve(known);
        }
        let loading = this.loading.get(source);
        if (!loading) {
            loading = this.make(source)
                .catch((e: unknown) => {
                    this.adapter.log.debug(`NSKnob: no cover from ${source.slice(0, 200)}: ${String(e)}`);
                    return '';
                })
                .then(id => {
                    this.loading.delete(source);
                    if (!this.stopped) {
                        this.sources.delete(source);
                        this.sources.set(source, id);
                        while (this.sources.size > SOURCE_MEMORY) {
                            this.sources.delete(this.sources.keys().next().value ?? '');
                        }
                    }
                    return id;
                });
            this.loading.set(source, loading);
        }
        return loading;
    }

    /**
     * @param id id of a cover
     * @returns its file, undefined when it is not in memory (any more)
     */
    getFile(id: string): Buffer | undefined {
        return this.files.get(id);
    }

    /** Stops everything that is still loading, nothing is kept */
    stop(): void {
        this.stopped = true;
        this.fetcher.stop();
        this.decoder.stop();
        this.files.clear();
        this.sources.clear();
    }

    private async make(source: string): Promise<string> {
        if (this.stopped) {
            throw new Error('stopped');
        }
        const data = await this.read(source);
        if (data.length > COVER_MAX_BYTES) {
            throw new Error(`${data.length} bytes are too many`);
        }
        const info = coverInfo(data);
        if (!info) {
            throw new Error('neither JPEG nor PNG');
        }
        if (!isCoverSizeAllowed(info)) {
            throw new Error(`picture too large: ${info.width} x ${info.height}`);
        }
        const decode = this.options.decode ?? ((picture: Buffer): Promise<Uint8Array> => this.decode(picture));
        const file = knobCoverFile(await decode(data));
        const id = knobCoverImageId(createHash('sha256').update(file).digest('hex').slice(0, 8));
        if (this.stopped) {
            throw new Error('stopped');
        }
        this.files.delete(id);
        this.files.set(id, file);
        while (this.files.size > KNOB_COVER_MEMORY) {
            this.files.delete(this.files.keys().next().value ?? '');
        }
        return id;
    }

    private async read(source: string): Promise<Buffer> {
        if (/^https?:\/\//i.test(source)) {
            return (this.options.fetchUrl ?? ((url: string): Promise<Buffer> => this.fetchUrl(url)))(source);
        }
        const file = coverFileSource(source);
        if (!file) {
            throw new Error('neither an address nor an ioBroker file');
        }
        const result = await this.adapter.readFileAsync(file.id, file.name);
        if (!Buffer.isBuffer(result.file)) {
            throw new Error('the file is no picture');
        }
        return result.file;
    }

    private async fetchUrl(url: string): Promise<Buffer> {
        const { data } = await this.fetcher.fetch(url, {
            timeoutMs: this.options.fetchTimeoutMs ?? COVER_FETCH_TIMEOUT_MS,
            maxBytes: COVER_MAX_BYTES,
        });
        if (!data) {
            throw new Error('HTTP 304');
        }
        return data;
    }

    /**
     * Decodes in a worker thread that is stopped after {@link COVER_DECODE_TIMEOUT_MS}.
     *
     * @param data content of a JPEG or PNG file
     * @returns 112 x 112 points as R, G, B
     */
    private decode(data: Buffer): Promise<Uint8Array> {
        const { width, height } = KNOB_IMAGE_COVER;
        return this.decoder.decode(
            { data, target: { width, height }, limits: COVER_LIMITS },
            this.options.decodeTimeoutMs ?? COVER_DECODE_TIMEOUT_MS,
        );
    }
}
