/**
 * The picture of the user on a screensaver of a NSKnob that may change: from a fixed address or from a state with an
 * address, a path or the picture itself as base64. The adapter fetches it, cuts it to the size of the screensaver and
 * hands it to the knob like every other picture - the id is made from the content ({@link knobOwnImageId}), so the same
 * picture never travels twice.
 *
 * When it is looked up: every time the screensaver opens; while it is open only when the state is written. There is no
 * polling. Whatever goes wrong, the last good picture stays.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { StatePatternListener } from '../controller/states-controller';
import { KNOB_IMAGE_FORMATS, knobOwnImageId, type KnobImageSize, type KnobImageSourceKind } from '../types/knob';
import { coverFileSource } from './knob-cover';
import { coverInfo, isCoverSizeAllowed, USER_PICTURE_LIMITS } from './knob-cover-decode';
import { knobPictureFile, type PictureDecoder, type PictureFetcher } from './knob-picture';

/** a picture file may have this size, whatever source it comes from */
export const USER_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
/** an address must have answered completely within this time */
export const USER_IMAGE_FETCH_TIMEOUT_MS = 10_000;
/** decoding may take this long - 12 megapixels on a small computer */
export const USER_IMAGE_DECODE_TIMEOUT_MS = 15_000;
/**
 * At least this long between two changes of the picture. A state that is written faster skips pictures, only its last
 * value counts.
 */
export const USER_IMAGE_MIN_INTERVAL_MS = 5000;
/** pictures kept: the current one and the one before, a knob may still be loading that */
const KEPT_FILES = 2;
/** a text without the start of a JPEG or PNG is taken for base64 from this length on */
const BASE64_MIN_LENGTH = 1024;

/** what the value of a state (or the fixed address) is */
export type UserImageSource =
    | { kind: 'url'; url: string }
    | { kind: 'path'; path: string }
    | { kind: 'base64'; data: string };

/**
 * Tells an address, a path and base64 apart. The start of a JPEG in base64 is `/9j/` - it looks like a path.
 *
 * @param value value of the state
 * @returns what it is, undefined for anything else
 */
export function userImageSource(value: unknown): UserImageSource | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }
    const text = value.trim();
    if (/^https?:\/\/./i.test(text)) {
        return { kind: 'url', url: text };
    }
    if (/^data:/i.test(text)) {
        const comma = text.indexOf(',');
        return comma > 0 && /;base64$/i.test(text.slice(0, comma).trimEnd())
            ? { kind: 'base64', data: text.slice(comma + 1) }
            : undefined;
    }
    const isPicture = /^(\/9j\/|iVBORw0KGgo)/.test(text);
    if ((isPicture || text.length >= BASE64_MIN_LENGTH) && /^[A-Za-z0-9+/_=\s-]+$/.test(text)) {
        return { kind: 'base64', data: text };
    }
    const isPath = path.isAbsolute(text) || /^[\w-]+\.\d+\/./.test(text);
    if (!isPath || text.startsWith('//') || text.includes('\0') || text.split(/[\\/]/).includes('..')) {
        return undefined;
    }
    return { kind: 'path', path: text };
}

/**
 * An address without what must not be in the log: name, password and query.
 *
 * @param url the address
 * @returns the address for the log
 */
function urlForLog(url: string): string {
    try {
        const { origin, pathname } = new URL(url);
        return `${origin}${pathname}`.slice(0, 200);
    } catch {
        return 'invalid address';
    }
}

/**
 * @param e what was thrown
 * @returns its message, for a failed request with the reason behind `fetch failed`
 */
function reasonOf(e: unknown): string {
    if (!(e instanceof Error)) {
        return String(e);
    }
    return e.cause instanceof Error ? `${e.message}: ${e.cause.message}` : e.message;
}

/** an address and what it said about its content */
interface KnownUrl {
    url: string;
    etag?: string;
    lastModified?: string;
}

/** content of a source, `url` = the address to remember once it became a picture */
interface SourceContent {
    data: Buffer;
    url?: KnownUrl;
}

/** the part of the adapter used here */
export type KnobUserImageAdapter = Pick<
    ioBroker.Adapter,
    | 'log'
    | 'namespace'
    | 'getForeignObjectAsync'
    | 'getForeignStateAsync'
    | 'readFileAsync'
    | 'setTimeout'
    | 'clearTimeout'
>;

/** the part of the states controller used here */
export interface KnobUserImageStates {
    subscribePattern: (pattern: string, listener: StatePatternListener) => Promise<void>;
    unsubscribePattern: (pattern: string, listener: StatePatternListener) => Promise<void>;
}

export interface KnobUserImageOptions {
    /** `url`: {@link source} is an address, `state`: the id of a state */
    kind: KnobImageSourceKind;
    source: string;
    /** size of the screensaver */
    size: KnobImageSize;
    states: KnobUserImageStates;
    /** {@link KnobUserImage.id} has changed */
    onChange: () => void;
}

/** what {@link KnobUserImage} shares with the other ones */
export interface KnobUserImageTools {
    fetcher: Pick<PictureFetcher, 'fetch'>;
    decoder: Pick<PictureDecoder, 'decode'>;
}

/** The picture of one screensaver of one panel */
export class KnobUserImage {
    private readonly adapter: KnobUserImageAdapter;
    private readonly tools: KnobUserImageTools;
    private readonly options: KnobUserImageOptions;
    /** the newest first */
    private files: { id: string; file: Buffer }[] = [];
    /** the first look-up has ended, with or without a picture */
    private settled = false;
    /** the screensaver is open */
    private active = false;
    private stopped = false;
    private subscribed = false;
    private running = false;
    /** something has to be looked up, `enter` = because the screensaver opened */
    private wanted: { enter: boolean } | undefined;
    private timer: ioBroker.Timeout | undefined;
    /** when the last picture was made */
    private lastMade = -Infinity;
    /** SHA-256 of the file the current picture was made from */
    private sourceHash = '';
    /**
     * The address asked last, undefined when the value was something else. Only once its content is the current picture
     * with what it said about it, for the next request.
     */
    private lastUrl: KnownUrl | undefined;
    private warned = false;

    /**
     * @param adapter the adapter instance
     * @param tools fetching and decoding
     * @param options where the picture comes from and who wants it
     */
    constructor(adapter: KnobUserImageAdapter, tools: KnobUserImageTools, options: KnobUserImageOptions) {
        this.adapter = adapter;
        this.tools = tools;
        this.options = options;
    }

    /**
     * @returns id of the picture to show; '' = the first one is still on its way, undefined = there is none
     */
    get id(): string | undefined {
        return this.files[0]?.id ?? (this.settled ? undefined : '');
    }

    /**
     * @param id id of a picture
     * @returns its file, undefined when this is none of the last ones
     */
    getFile(id: string): Buffer | undefined {
        return this.files.find(entry => entry.id === id)?.file;
    }

    /** Subscribes the state */
    async start(): Promise<void> {
        const { kind, source, states } = this.options;
        if (kind !== 'state' || this.stopped || this.subscribed) {
            return;
        }
        this.subscribed = true;
        try {
            await states.subscribePattern(this.pattern, this.onState);
        } catch (e) {
            this.adapter.log.warn(`NSKnob: picture from ${source}: cannot subscribe the state: ${reasonOf(e)}`);
        }
    }

    /**
     * The screensaver was opened or left.
     *
     * @param active true = opened
     */
    setActive(active: boolean): void {
        if (active === this.active || this.stopped) {
            return;
        }
        this.active = active;
        if (active) {
            this.request(true);
        } else {
            // whatever waited is looked up when the screensaver opens the next time
            this.wanted = undefined;
            this.clearTimer();
        }
    }

    /** Ends everything, the picture is gone */
    async stop(): Promise<void> {
        this.stopped = true;
        this.active = false;
        this.wanted = undefined;
        this.clearTimer();
        this.files = [];
        if (this.subscribed) {
            this.subscribed = false;
            try {
                await this.options.states.unsubscribePattern(this.pattern, this.onState);
            } catch (e) {
                this.adapter.log.debug(`NSKnob: picture from ${this.options.source}: ${reasonOf(e)}`);
            }
        }
    }

    /**
     * The state is subscribed as a pattern: a subscription by its id would end together with the one of a page item that
     * uses the same state.
     */
    private get pattern(): string {
        return `${this.options.source}*`;
    }

    private onState: StatePatternListener = (id, state): void => {
        if (id === this.options.source && state) {
            this.request(false);
        }
    };

    private clearTimer(): void {
        if (this.timer) {
            this.adapter.clearTimeout(this.timer);
            this.timer = undefined;
        }
    }

    private request(enter: boolean): void {
        if (this.active) {
            this.wanted = { enter: enter || this.wanted?.enter === true };
            this.next();
        }
    }

    /** Looks up what is wanted, one look-up at a time and not too soon after the last picture */
    private next(): void {
        if (!this.wanted || this.running || this.timer || this.stopped) {
            return;
        }
        const wait = this.lastMade + USER_IMAGE_MIN_INTERVAL_MS - performance.now();
        if (wait > 0) {
            this.timer = this.adapter.setTimeout(() => {
                this.timer = undefined;
                this.next();
            }, wait);
            return;
        }
        const { enter } = this.wanted;
        this.wanted = undefined;
        this.running = true;
        void this.lookUp(enter).finally(() => {
            this.running = false;
            this.next();
        });
    }

    private async lookUp(enter: boolean): Promise<void> {
        const before = this.id;
        try {
            await this.refresh(enter);
        } catch (e) {
            if (!this.stopped) {
                const text = `NSKnob: no new picture from ${this.sourceForLog()}: ${reasonOf(e)}`;
                if (this.warned) {
                    this.adapter.log.debug(text);
                } else {
                    this.warned = true;
                    this.adapter.log.warn(`${text} - further failures of this source are logged as debug`);
                }
            }
        }
        this.settled = true;
        if (!this.stopped && this.id !== before) {
            this.options.onChange();
        }
    }

    private sourceForLog(): string {
        return this.options.kind === 'url' ? urlForLog(this.options.source) : `state ${this.options.source}`;
    }

    /**
     * Reads the source and makes the picture, if it is another one than before.
     *
     * @param enter the screensaver opened - only then an address already known is asked again
     */
    private async refresh(enter: boolean): Promise<void> {
        const { kind, source } = this.options;
        const value: unknown = kind === 'url' ? source : (await this.adapter.getForeignStateAsync(source))?.val;
        const empty = value === undefined || value === null || value === '';
        // an empty datapoint is the normal case: there is just no picture at the moment. No datapoint at all is a
        // mistake, e.g. a typing error in the id
        if (empty && kind === 'state') {
            if (!(await this.adapter.getForeignObjectAsync(source))) {
                throw new Error('there is no datapoint with this id');
            }
            this.adapter.log.debug(`NSKnob: no new picture from ${this.sourceForLog()}: there is no value`);
            return;
        }
        const found = userImageSource(value);
        if (!found || (kind === 'url' && found.kind !== 'url')) {
            throw new Error(empty ? 'there is no value' : 'the value is no address, no path and no picture in base64');
        }
        if (found.kind === 'url' && !enter && found.url === this.lastUrl?.url) {
            return;
        }
        const content = await this.read(found);
        if (content && !this.stopped) {
            await this.make(content.data);
            this.lastUrl = content.url;
        }
    }

    /**
     * @param source where the picture is
     * @returns content of the file, undefined = the same as the last time
     */
    private async read(source: UserImageSource): Promise<SourceContent | undefined> {
        switch (source.kind) {
            case 'url':
                return this.readUrl(source.url);
            case 'base64':
                if (source.data.length > USER_IMAGE_MAX_BYTES * 1.4) {
                    throw new Error('too many bytes');
                }
                return { data: Buffer.from(source.data, 'base64') };
            case 'path':
                return { data: await this.readPath(source.path) };
        }
    }

    private async readUrl(address: string): Promise<SourceContent | undefined> {
        const known = this.lastUrl?.url === address ? this.lastUrl : undefined;
        this.lastUrl = { url: address };
        const url = new URL(address);
        const headers: Record<string, string> = {};
        if (known?.etag) {
            headers['If-None-Match'] = known.etag;
        }
        if (known?.lastModified) {
            headers['If-Modified-Since'] = known.lastModified;
        }
        if (url.username || url.password) {
            // fetch() refuses an address with a name and a password
            const login = `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`;
            headers.Authorization = `Basic ${Buffer.from(login).toString('base64')}`;
            url.username = '';
            url.password = '';
        }
        const answer = await this.tools.fetcher.fetch(url.href, {
            timeoutMs: USER_IMAGE_FETCH_TIMEOUT_MS,
            maxBytes: USER_IMAGE_MAX_BYTES,
            headers,
        });
        if (!answer.data) {
            this.lastUrl = known;
            return undefined;
        }
        return { data: answer.data, url: { url: address, etag: answer.etag, lastModified: answer.lastModified } };
    }

    /**
     * A file of ioBroker (`/vis.0/main/a.jpg`, `vis.0/main/a.jpg`) or of the host (`/opt/pictures/a.jpg`).
     *
     * @param file the path
     * @returns content of the file
     */
    private async readPath(file: string): Promise<Buffer> {
        const stored = coverFileSource(file.startsWith('/') ? file : `/${file}`);
        if (stored) {
            try {
                const result = await this.adapter.readFileAsync(stored.id, stored.name);
                if (Buffer.isBuffer(result.file)) {
                    return result.file;
                }
                throw new Error('the file is no picture');
            } catch (e) {
                if (!path.isAbsolute(file)) {
                    throw e;
                }
                // not in the files of ioBroker: a path of the host
            }
        }
        const info = await fs.stat(file);
        if (!info.isFile()) {
            throw new Error('the path is no file');
        }
        if (info.size > USER_IMAGE_MAX_BYTES) {
            throw new Error('too many bytes');
        }
        return fs.readFile(file);
    }

    /**
     * Makes the picture of a file, unless the current one was made from the same file.
     *
     * @param data content of the file
     */
    private async make(data: Buffer): Promise<void> {
        if (data.length > USER_IMAGE_MAX_BYTES) {
            throw new Error('too many bytes');
        }
        const hash = createHash('sha256').update(data).digest('hex');
        if (hash === this.sourceHash) {
            return;
        }
        const info = coverInfo(data);
        if (!info) {
            throw new Error('neither JPEG nor PNG');
        }
        if (!isCoverSizeAllowed(info, USER_PICTURE_LIMITS)) {
            throw new Error(`picture too large: ${info.width} x ${info.height}`);
        }
        const format = KNOB_IMAGE_FORMATS[this.options.size];
        // also a picture that cannot be decoded costs time
        this.lastMade = performance.now();
        const pixels = await this.tools.decoder.decode(
            { data, target: { width: format.width, height: format.height }, limits: USER_PICTURE_LIMITS },
            USER_IMAGE_DECODE_TIMEOUT_MS,
        );
        if (this.stopped) {
            return;
        }
        const file = knobPictureFile(pixels, format);
        const id = knobOwnImageId(createHash('sha256').update(file).digest('hex').slice(0, 8), this.options.size);
        this.files = [{ id, file }, ...this.files.filter(entry => entry.id !== id)].slice(0, KEPT_FILES);
        this.sourceHash = hash;
        this.lastMade = performance.now();
    }
}
