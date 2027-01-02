/**
 * What the covers of the media page ({@link ./knob-cover}) and the pictures of the user on the screensavers
 * ({@link ./knob-user-image}) of a NSKnob share: fetching an address within limits, decoding in a worker thread and the
 * file format of the knob.
 */
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import { crc32 } from 'node:zlib';
import { KNOB_IMAGE_HEADER, type KnobImageFormat } from '../types/knob';

/** memory of the worker thread in MB, besides the buffers of the picture */
const WORKER_HEAP_MB = 128;

/** the part of the adapter used here */
export type KnobPictureAdapter = Pick<ioBroker.Adapter, 'setTimeout' | 'clearTimeout'>;

/** how large a picture may be to be decoded, and how much memory a JPEG may take for it */
export interface PictureLimits {
    maxSide: number;
    maxPixels: number;
    maxMemoryMb: number;
}

/** what the worker thread gets */
export interface DecodeJob {
    data: Uint8Array;
    target: { width: number; height: number };
    limits: PictureLimits;
}

/**
 * The file of a knob picture: header and pixels.
 *
 * @param pixels the points as R, G, B
 * @param format size of the picture
 * @returns the file
 */
export function knobPictureFile(pixels: Uint8Array, format: KnobImageFormat): Buffer {
    if (pixels.length !== format.fileBytes - format.headerBytes) {
        throw new Error(`wrong number of pixels: ${pixels.length}`);
    }
    const file = Buffer.alloc(format.fileBytes);
    file.write(format.magic, KNOB_IMAGE_HEADER.magic, 'latin1');
    file.writeUInt8(format.version, KNOB_IMAGE_HEADER.version);
    file.writeUInt8(format.format, KNOB_IMAGE_HEADER.format);
    file.writeUInt16LE(format.width, KNOB_IMAGE_HEADER.width);
    file.writeUInt16LE(format.height, KNOB_IMAGE_HEADER.height);
    file.writeUInt32LE(crc32(pixels), KNOB_IMAGE_HEADER.crc32);
    file.set(pixels, format.headerBytes);
    return file;
}

/** the answer of {@link PictureFetcher.fetch} */
export interface FetchedPicture {
    /** the content, undefined = not modified (304) */
    data: Buffer | undefined;
    etag: string | undefined;
    lastModified: string | undefined;
}

/** Fetches addresses, every request with a limit of time and size */
export class PictureFetcher {
    private readonly adapter: KnobPictureAdapter;
    private readonly requests = new Set<AbortController>();

    /**
     * @param adapter the adapter instance, for the timer
     */
    constructor(adapter: KnobPictureAdapter) {
        this.adapter = adapter;
    }

    /**
     * @param url address, http or https
     * @param options limits and headers
     * @param options.timeoutMs the answer must be complete within this time
     * @param options.maxBytes largest content
     * @param options.headers further headers of the request
     * @returns the answer; rejects for anything but a complete 2xx answer within the limits or a 304
     */
    async fetch(
        url: string,
        options: { timeoutMs: number; maxBytes: number; headers?: Record<string, string> },
    ): Promise<FetchedPicture> {
        const request = new AbortController();
        this.requests.add(request);
        const timer = this.adapter.setTimeout(() => request.abort(new Error('timeout')), options.timeoutMs);
        try {
            const response = await fetch(url, {
                signal: request.signal,
                headers: { Accept: 'image/jpeg,image/png;q=0.9,image/*;q=0.5', ...options.headers },
            });
            const etag = response.headers.get('etag') ?? undefined;
            const lastModified = response.headers.get('last-modified') ?? undefined;
            if (response.status === 304) {
                return { data: undefined, etag, lastModified };
            }
            if (!response.ok || !response.body) {
                throw new Error(`HTTP ${response.status}`);
            }
            if (Number(response.headers.get('content-length') ?? 0) > options.maxBytes) {
                throw new Error('too many bytes announced');
            }
            const chunks: Uint8Array[] = [];
            let bytes = 0;
            for await (const chunk of response.body) {
                bytes += chunk.length;
                if (bytes > options.maxBytes) {
                    throw new Error('too many bytes');
                }
                chunks.push(chunk);
            }
            return { data: Buffer.concat(chunks), etag, lastModified };
        } finally {
            this.adapter.clearTimeout(timer);
            this.requests.delete(request);
            // ends a body that was not read to its end
            request.abort();
        }
    }

    /** Ends all requests */
    stop(): void {
        for (const request of this.requests) {
            request.abort();
        }
    }
}

/**
 * What the worker thread answers.
 *
 * @param message its message
 * @returns the pixels
 */
function pixelsOf(message: unknown): Uint8Array {
    if (typeof message === 'object' && message !== null) {
        if ('pixels' in message && message.pixels instanceof Uint8Array) {
            return message.pixels;
        }
        if ('error' in message) {
            throw new Error(String(message.error));
        }
    }
    throw new Error('no answer of the decoder');
}

/** Decodes pictures, one at a time, each in a worker thread of its own that is stopped when it takes too long */
export class PictureDecoder {
    private readonly adapter: KnobPictureAdapter;
    private readonly workers = new Set<Worker>();
    private queue: Promise<unknown> = Promise.resolve();
    private stopped = false;

    /**
     * @param adapter the adapter instance, for the timer
     */
    constructor(adapter: KnobPictureAdapter) {
        this.adapter = adapter;
    }

    /**
     * @param job the picture, the size of the result and the limits
     * @param timeoutMs the thread is stopped after this time
     * @returns the points as R, G, B
     */
    decode(job: DecodeJob, timeoutMs: number): Promise<Uint8Array> {
        const result = this.queue.then(() => {
            if (this.stopped) {
                throw new Error('stopped');
            }
            return this.run(job, timeoutMs);
        });
        this.queue = result.catch(() => undefined);
        return result;
    }

    /** Stops the running threads, nothing is decoded any more */
    stop(): void {
        this.stopped = true;
        for (const worker of this.workers) {
            void worker.terminate();
        }
    }

    private run(job: DecodeJob, timeoutMs: number): Promise<Uint8Array> {
        return new Promise<Uint8Array>((resolve, reject) => {
            const extension = path.extname(__filename);
            const worker = new Worker(path.join(__dirname, `knob-cover-worker${extension}`), {
                workerData: { ...job, data: new Uint8Array(job.data) },
                resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB },
                // the unit tests run the TypeScript sources
                execArgv: extension === '.ts' ? ['--require', 'tsx/cjs'] : [],
                stdout: true,
                stderr: true,
            });
            this.workers.add(worker);
            let done = false;
            const running: { timer?: ioBroker.Timeout } = {};
            const finish = (result: Uint8Array | Error): void => {
                if (done) {
                    return;
                }
                done = true;
                this.adapter.clearTimeout(running.timer);
                this.workers.delete(worker);
                void worker.terminate();
                if (result instanceof Error) {
                    reject(result);
                } else {
                    resolve(result);
                }
            };
            running.timer = this.adapter.setTimeout(() => finish(new Error('decoding took too long')), timeoutMs);
            worker.once('message', (message: unknown) => {
                try {
                    finish(pixelsOf(message));
                } catch (e) {
                    finish(e instanceof Error ? e : new Error(String(e)));
                }
            });
            worker.once('error', e => finish(e instanceof Error ? e : new Error(String(e))));
            worker.once('exit', code => finish(new Error(`decoder ended with code ${code}`)));
        });
    }
}
