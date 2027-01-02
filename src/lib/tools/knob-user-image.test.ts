import { expect } from 'chai';
import * as jpeg from 'jpeg-js';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import * as sinon from 'sinon';
import type { StatePatternListener } from '../controller/states-controller';
import { KNOB_IMAGE_FORMATS, type KnobImageSize } from '../types/knob';
import { COVER_LIMITS, decodePicture, jpegOrientation, uprightPixels, USER_PICTURE_LIMITS } from './knob-cover-decode';
import { isKnobImageFile, KnobImageServer } from './knob-image-server';
import { type DecodeJob, type FetchedPicture, PictureFetcher } from './knob-picture';
import {
    KnobUserImage,
    type KnobUserImageAdapter,
    type KnobUserImageOptions,
    USER_IMAGE_MAX_BYTES,
    USER_IMAGE_MIN_INTERVAL_MS,
    userImageSource,
} from './knob-user-image';

type Color = [number, number, number];
const RED: Color = [220, 30, 30];
const BLUE: Color = [30, 60, 220];
const STATE = '0_userdata.0.picture';
/** the clock of the tests is a fake one, reading a file takes real time */
const realTimeout = setTimeout;

/**
 * A JPEG with an upper half in one color and a lower half in another one.
 *
 * @param top color of the upper half
 * @param bottom color of the lower half
 * @param width width
 * @param height height
 * @returns the file
 */
function jpg(top: Color, bottom: Color = top, width = 64, height = 48): Buffer {
    const data = Buffer.alloc(width * height * 4, 255);
    for (let i = 0; i < width * height; i++) {
        data.set(i < (width * height) / 2 ? top : bottom, i * 4);
    }
    return jpeg.encode({ width, height, data }, 90).data;
}

/**
 * Puts the EXIF orientation into a JPEG.
 *
 * @param file the JPEG
 * @param orientation 1 to 8
 * @returns the file with the tag
 */
function withOrientation(file: Buffer, orientation: number): Buffer {
    const exif = Buffer.from([
        ...[0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0],
        ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8],
        ...[0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0],
        ...[0, 0, 0, 0],
    ]);
    return Buffer.concat([file.subarray(0, 2), exif, file.subarray(2)]);
}

const near = (actual: Uint8Array, expected: Color): boolean => expected.every((v, i) => Math.abs(v - actual[i]) <= 30);

interface Fixture {
    image: KnobUserImage;
    /** value of the state */
    state: { val: unknown };
    /** the object of the state, cleared = there is no such datapoint */
    object: { exists: boolean };
    /** writes the state: value and trigger */
    write: (val: unknown, id?: string) => void;
    listeners: Map<string, StatePatternListener>;
    files: Map<string, Buffer>;
    logs: string[];
    /** ids told by onChange */
    changes: (string | undefined)[];
    requests: { url: string; headers: Record<string, string> }[];
    /** answers of the fetcher by address */
    answers: Map<string, FetchedPicture | Error>;
    decoded: () => number;
    clock: sinon.SinonFakeTimers;
}

describe('lib/tools/knob-user-image', () => {
    let clock: sinon.SinonFakeTimers;
    beforeEach(() => {
        clock = sinon.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    });
    afterEach(() => clock.restore());

    function setup(
        kind: KnobUserImageOptions['kind'] = 'state',
        source = STATE,
        size: KnobImageSize = 'small',
        decode?: (job: DecodeJob) => Promise<Uint8Array>,
    ): Fixture {
        const logs: string[] = [];
        const log = (level: string) => (m: string) => logs.push(`${level}: ${m}`);
        const state: { val: unknown } = { val: null };
        const object = { exists: true };
        const files = new Map<string, Buffer>();
        const listeners = new Map<string, StatePatternListener>();
        const changes: (string | undefined)[] = [];
        const requests: Fixture['requests'] = [];
        const answers: Fixture['answers'] = new Map();
        let count = 0;
        const adapter = {
            namespace: 'nspanel-lovelace-ui.0',
            log: { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') },
            getForeignStateAsync: async (): Promise<unknown> => Promise.resolve(object.exists ? state : null),
            getForeignObjectAsync: async (): Promise<unknown> =>
                Promise.resolve(object.exists ? { type: 'state' } : null),
            readFileAsync: async (id: string, name: string): Promise<{ file: Buffer }> => {
                const file = files.get(`${id}/${name}`);
                return file ? Promise.resolve({ file }) : Promise.reject(new Error('Not exists'));
            },
            setTimeout: (cb: () => void, ms: number): unknown => setTimeout(cb, ms),
            clearTimeout: (timer: NodeJS.Timeout): void => clearTimeout(timer),
        } as unknown as KnobUserImageAdapter;
        const image: KnobUserImage = new KnobUserImage(
            adapter,
            {
                fetcher: {
                    fetch: async (url, { headers }) => {
                        requests.push({ url, headers: headers ?? {} });
                        const answer = answers.get(url) ?? new Error('HTTP 404');
                        return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
                    },
                },
                decoder: {
                    decode: async job => {
                        count++;
                        return decode ? decode(job) : Promise.resolve(decodePicture(job.data, job.target, job.limits));
                    },
                },
            },
            {
                kind,
                source,
                size,
                states: {
                    subscribePattern: async (pattern, listener) => {
                        listeners.set(pattern, listener);
                        return Promise.resolve();
                    },
                    unsubscribePattern: async (pattern, listener) => {
                        if (listeners.get(pattern) === listener) {
                            listeners.delete(pattern);
                        }
                        return Promise.resolve();
                    },
                },
                onChange: () => changes.push(image.id),
            },
        );
        const write = (val: unknown, id = source): void => {
            state.val = val;
            listeners.get(`${source}*`)?.(id, { val, ack: true, ts: 1, lc: 1, from: '' } as ioBroker.State);
        };
        return {
            image,
            state,
            object,
            write,
            listeners,
            files,
            logs,
            changes,
            requests,
            answers,
            decoded: () => count,
            clock,
        };
    }

    /** lets everything that is ready run, including real file reads */
    async function settle(): Promise<void> {
        for (let i = 0; i < 20; i++) {
            await new Promise(resolve => setImmediate(resolve));
        }
    }

    /**
     * Waits in real time for something that reads a file of the host.
     *
     * @param done true when it has happened
     */
    async function until(done: () => boolean): Promise<void> {
        for (let i = 0; i < 400 && !done(); i++) {
            await new Promise(resolve => realTimeout(resolve, 5));
        }
        await settle();
    }

    describe('kind of the value', () => {
        const photo = jpg(RED).toString('base64');

        it('addresses', () => {
            expect(userImageSource(' http://cam/a.jpg ')).to.deep.equal({ kind: 'url', url: 'http://cam/a.jpg' });
            expect(userImageSource('HTTPS://cam/a.jpg?t=1')?.kind).to.equal('url');
            expect(userImageSource('http://')).to.equal(undefined);
            expect(userImageSource('ftp://cam/a.jpg')).to.equal(undefined);
        });

        it('base64 with and without prefix - a JPEG starts like a path', () => {
            expect(photo.startsWith('/9j/')).to.equal(true);
            expect(userImageSource(photo)).to.deep.equal({ kind: 'base64', data: photo });
            expect(userImageSource(`data:image/jpeg;base64,${photo}`)).to.deep.equal({ kind: 'base64', data: photo });
            expect(userImageSource('iVBORw0KGgoAAAANSUhEUg==')?.kind).to.equal('base64');
            // broken into lines
            expect(userImageSource(photo.replace(/(.{76})/g, '$1\r\n'))?.kind).to.equal('base64');
            // another format: known as base64, refused later
            expect(userImageSource(Buffer.alloc(1200, 'GIF89a').toString('base64'))?.kind).to.equal('base64');
            expect(userImageSource('data:image/svg+xml,<svg/>')).to.equal(undefined);
        });

        it('paths of ioBroker and of the host, never out of a folder', () => {
            for (const file of ['/vis.0/main/a.jpg', 'vis.0/main/a.jpg', '/opt/pictures/a b.png', '/sonos/x.png']) {
                expect(userImageSource(file), file).to.deep.equal({ kind: 'path', path: file });
            }
            for (const file of [
                '/vis.0/../a.jpg',
                '/opt/../etc/a.jpg',
                '//host/a.jpg',
                'a.jpg',
                'main/a.jpg',
                '/a\0b',
            ]) {
                expect(userImageSource(file), file).to.equal(undefined);
            }
        });

        it('anything else', () => {
            for (const value of ['', ' ', 'on', undefined, null, 5, true, {}]) {
                expect(userImageSource(value), JSON.stringify(value)).to.equal(undefined);
            }
        });
    });

    it('a state with base64: id from the content of the converted file, in the size of the screensaver', async () => {
        for (const size of ['small', 'large'] as const) {
            const { image, state, changes, logs } = setup('state', STATE, size);
            state.val = `data:image/jpeg;base64,${jpg(RED, BLUE).toString('base64')}`;
            await image.start();
            expect(image.id).to.equal('');
            image.setActive(true);
            await settle();
            const id = image.id ?? '';
            expect(id).to.match(size === 'small' ? /^u-[0-9a-f]{8}$/ : /^u197-[0-9a-f]{8}$/);
            expect(changes).to.deep.equal([id]);
            const file = image.getFile(id);
            if (!file) {
                throw new Error('no file');
            }
            expect(isKnobImageFile(file, size)).to.equal(true);
            expect(id.endsWith(createHash('sha256').update(file).digest('hex').slice(0, 8))).to.equal(true);
            const format = KNOB_IMAGE_FORMATS[size];
            expect(near(file.subarray(16), RED)).to.equal(true);
            expect(near(file.subarray(16 + (format.height - 1) * format.width * 3), BLUE)).to.equal(true);
            expect(logs).to.deep.equal([]);
            await image.stop();
        }
    });

    it('a write shows the new picture while the screensaver is open, the same one changes nothing', async () => {
        const { image, state, write, changes, decoded } = setup();
        await image.start();
        state.val = jpg(RED).toString('base64');
        // closed: nothing is read
        write(state.val);
        await settle();
        expect(decoded()).to.equal(0);
        image.setActive(true);
        await settle();
        const red = image.id;
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        write(state.val);
        await settle();
        expect(decoded()).to.equal(1);
        expect(changes).to.deep.equal([red]);
        write(jpg(BLUE).toString('base64'));
        await settle();
        expect(changes).to.have.length(2);
        expect(image.id).to.not.equal(red);
        // the knob may still be loading the one before
        expect(image.getFile(red ?? '')).to.not.equal(undefined);
        // a neighbour the pattern matches as well
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        write(jpg([0, 200, 0]).toString('base64'), `${STATE}2`);
        await settle();
        expect(changes).to.have.length(2);
        await image.stop();
    });

    it('a state that is written too fast: no queue, at most one picture per interval, the last one wins', async () => {
        const { image, write, changes, decoded } = setup();
        await image.start();
        write(jpg(RED).toString('base64'));
        image.setActive(true);
        await settle();
        for (let i = 1; i <= 40; i++) {
            write(jpg([i * 5, 100, 0]).toString('base64'));
            clock.tick(100);
            await settle();
        }
        // 4 s are over
        expect(decoded()).to.equal(1);
        const last = jpg([10, 240, 10]);
        write(last.toString('base64'));
        clock.tick(1000);
        await settle();
        expect(decoded()).to.equal(2);
        expect(changes).to.have.length(2);
        const file = image.getFile(image.id ?? '');
        expect(file && near(file.subarray(16), [10, 240, 10])).to.equal(true);
        clock.tick(60_000);
        await settle();
        expect(decoded()).to.equal(2);
        await image.stop();
    });

    it('a write while a picture is decoded waits for it', async () => {
        const waiting: (() => void)[] = [];
        const { image, write, changes, decoded } = setup('state', STATE, 'small', async job => {
            await new Promise<void>(resolve => waiting.push(resolve));
            return decodePicture(job.data, job.target, job.limits);
        });
        await image.start();
        write(jpg(RED).toString('base64'));
        image.setActive(true);
        await settle();
        for (const color of [[1, 2, 3], [50, 60, 70], BLUE] as Color[]) {
            write(jpg(color).toString('base64'));
        }
        await settle();
        expect(decoded()).to.equal(1);
        waiting[0]();
        await settle();
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        await settle();
        waiting[1]();
        await settle();
        expect(decoded()).to.equal(2);
        expect(changes).to.have.length(2);
        const file = image.getFile(image.id ?? '');
        expect(file && near(file.subarray(16), BLUE)).to.equal(true);
        await image.stop();
    });

    it('a state with a path: files of ioBroker first, then the host', async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'knob-user-image-'));
        try {
            const { image, state, write, files, logs } = setup();
            await image.start();
            files.set('vis.0/main/a.jpg', jpg(RED));
            state.val = '/vis.0/main/a.jpg';
            image.setActive(true);
            await settle();
            const red = image.id;
            expect(red).to.match(/^u-/);
            const file = path.join(folder, 'b.jpg');
            fs.writeFileSync(file, jpg(BLUE));
            clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
            write(file);
            await until(() => image.id !== red);
            const blue = image.id;
            expect(blue).to.not.equal(red);
            // the same path with new content: every write counts
            fs.writeFileSync(file, jpg(RED));
            clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
            write(file);
            await until(() => image.id !== blue);
            expect(image.id).to.equal(red);
            expect(logs).to.deep.equal([]);
            // a folder, a missing file: the picture stays
            clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
            write(folder);
            await until(() => logs.length === 1);
            write(path.join(folder, 'missing.jpg'));
            await until(() => logs.length === 2);
            expect(image.id).to.equal(red);
            expect(logs).to.have.length(2);
            await image.stop();
        } finally {
            fs.rmSync(folder, { recursive: true });
        }
    });

    it('an address: asked when the screensaver opens and never in between, with a condition', async () => {
        const url = 'http://cam/a.jpg';
        const { image, answers, requests, listeners, changes } = setup('url', url);
        answers.set(url, { data: jpg(RED), etag: '"1"', lastModified: 'Fri, 01 Jan 2027 10:00:00 GMT' });
        await image.start();
        expect(listeners.size).to.equal(0);
        expect(requests).to.have.length(0);
        image.setActive(true);
        await settle();
        const red = image.id;
        expect(requests).to.deep.equal([{ url, headers: {} }]);
        clock.tick(24 * 3_600_000);
        await settle();
        // a second "opened" while it is open
        image.setActive(true);
        await settle();
        expect(requests).to.have.length(1);
        answers.set(url, { data: undefined, etag: undefined, lastModified: undefined });
        for (let i = 2; i <= 3; i++) {
            image.setActive(false);
            image.setActive(true);
            await settle();
            expect(requests).to.have.length(i);
            expect(requests[i - 1].headers).to.deep.equal({
                'If-None-Match': '"1"',
                'If-Modified-Since': 'Fri, 01 Jan 2027 10:00:00 GMT',
            });
        }
        expect(changes).to.deep.equal([red]);
        answers.set(url, { data: jpg(BLUE), etag: '"2"', lastModified: undefined });
        image.setActive(false);
        image.setActive(true);
        await settle();
        expect(image.id).to.not.equal(red);
        await image.stop();
    });

    it('a state with an address: a new address at once, the same one only when the screensaver opens', async () => {
        const { image, state, write, answers, requests, files } = setup();
        answers.set('http://cam/a.jpg', { data: jpg(RED), etag: '"a"', lastModified: undefined });
        answers.set('http://cam/b.jpg', { data: jpg(BLUE), etag: '"b"', lastModified: undefined });
        files.set('vis.0/c.jpg', jpg([0, 200, 0]));
        await image.start();
        state.val = 'http://cam/a.jpg';
        image.setActive(true);
        await settle();
        const red = image.id;
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        write('http://cam/a.jpg');
        await settle();
        expect(requests).to.have.length(1);
        write('http://cam/b.jpg');
        await settle();
        expect(requests.map(r => r.url)).to.deep.equal(['http://cam/a.jpg', 'http://cam/b.jpg']);
        // back to the first one over another kind: no condition, its picture is not the current one any more
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        write('/vis.0/c.jpg');
        await settle();
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        write('http://cam/a.jpg');
        await settle();
        expect(requests[2]).to.deep.equal({ url: 'http://cam/a.jpg', headers: {} });
        expect(image.id).to.equal(red);
        await image.stop();
    });

    it('name and password of an address go into the header and never into the log', async () => {
        const { image, requests, logs } = setup('url', 'http://tim:p%40ss@cam/a.jpg?token=geheim');
        await image.start();
        image.setActive(true);
        await settle();
        expect(requests).to.deep.equal([
            {
                url: 'http://cam/a.jpg?token=geheim',
                headers: { Authorization: `Basic ${Buffer.from('tim:p@ss').toString('base64')}` },
            },
        ]);
        expect(logs).to.have.length(1);
        expect(logs[0]).to.contain('http://cam/a.jpg');
        expect(logs[0]).to.not.match(/tim|ss@|geheim/);
        await image.stop();
    });

    it('an empty datapoint is logged as debug only, every time', async () => {
        for (const val of [null, undefined, '']) {
            const { image, state, logs, changes } = setup();
            state.val = val;
            await image.start();
            image.setActive(true);
            await settle();
            image.setActive(false);
            image.setActive(true);
            await settle();
            expect(logs, String(val)).to.deep.equal(
                Array(2).fill(`debug: NSKnob: no new picture from state ${STATE}: there is no value`),
            );
            expect(changes).to.deep.equal([undefined]);
            await image.stop();
        }
    });

    it('a datapoint that does not exist is warned about once, with its id', async () => {
        const { image, object, logs, changes } = setup();
        object.exists = false;
        await image.start();
        image.setActive(true);
        await settle();
        image.setActive(false);
        image.setActive(true);
        await settle();
        expect(logs).to.have.length(2);
        expect(logs[0]).to.match(/^warn: .*there is no datapoint with this id/);
        expect(logs[0]).to.contain(STATE);
        expect(logs[1]).to.match(/^debug: .*there is no datapoint with this id/);
        // no picture: the weather picture is shown
        expect(image.id).to.equal(undefined);
        expect(changes).to.deep.equal([undefined]);
        await image.stop();
    });

    it('failures keep the last picture: one warning, then debug; without any picture there is none', async () => {
        const { image, state, write, logs, changes } = setup();
        await image.start();
        image.setActive(true);
        await settle();
        // the first look-up is over: the weather picture may be shown
        expect(image.id).to.equal(undefined);
        expect(changes).to.deep.equal([undefined]);
        expect(logs).to.have.length(1);
        expect(logs[0]).to.match(/^debug: .*there is no value/);
        write(jpg(RED).toString('base64'));
        await settle();
        const red = image.id;
        expect(red).to.match(/^u-/);
        clock.tick(USER_IMAGE_MIN_INTERVAL_MS);
        for (const [value, reason] of [
            ['hello', 'no address, no path'],
            [`data:image/gif;base64,${Buffer.from('GIF89a').toString('base64')}`, 'neither JPEG nor PNG'],
            ['A'.repeat(USER_IMAGE_MAX_BYTES * 1.4 + 4), 'too many bytes'],
            ['/vis.0/none.jpg', 'ENOENT'],
            ['http://cam/none.jpg', 'HTTP 404'],
        ] as const) {
            const count = logs.length;
            write(value);
            await until(() => logs.length > count);
            // the empty datapoint did not use up the one warning
            expect(logs.at(-1), reason).to.match(value === 'hello' ? /^warn: / : /^debug: /);
            expect(logs.at(-1)).to.contain(reason);
            expect(logs.at(-1)?.length).to.be.lessThan(300);
        }
        expect(state.val).to.equal('http://cam/none.jpg');
        expect(image.id).to.equal(red);
        expect(changes).to.deep.equal([undefined, red]);
        await image.stop();
    });

    it('leaving the screensaver ends the wait, stop() ends the subscription and everything that runs', async () => {
        const { image, write, listeners, decoded, changes } = setup();
        await image.start();
        await image.start();
        expect([...listeners.keys()]).to.deep.equal([`${STATE}*`]);
        write(jpg(RED).toString('base64'));
        image.setActive(true);
        await settle();
        write(jpg(BLUE).toString('base64'));
        expect(clock.countTimers()).to.equal(1);
        image.setActive(false);
        expect(clock.countTimers()).to.equal(0);
        image.setActive(true);
        expect(clock.countTimers()).to.equal(1);
        await image.stop();
        expect(clock.countTimers()).to.equal(0);
        expect(listeners.size).to.equal(0);
        clock.tick(60_000);
        image.setActive(true);
        await settle();
        expect(decoded()).to.equal(1);
        expect(changes).to.have.length(1);
    });

    it('a portrait of a phone stands upright', () => {
        // stored as a landscape with the top at its left side (6) or at its right side (8)
        const file = jpg(RED, BLUE, 64, 48);
        expect(jpegOrientation(file)).to.equal(1);
        expect(jpegOrientation(withOrientation(file, 6))).to.equal(6);
        expect(jpegOrientation(withOrientation(file, 9))).to.equal(1);
        const target = { width: 20, height: 10 };
        const point = (pixels: Uint8Array, x: number, y: number): Uint8Array => pixels.subarray((y * 20 + x) * 3);
        const at = (orientation: number, x: number, y: number): Uint8Array =>
            point(decodePicture(withOrientation(file, orientation), target, COVER_LIMITS), x, y);
        expect(near(at(1, 10, 1), RED)).to.equal(true);
        expect(near(at(3, 10, 1), BLUE)).to.equal(true);
        // the stored upper edge is on the right after a turn clockwise, on the left the other way round
        expect(near(at(6, 18, 5), RED)).to.equal(true);
        expect(near(at(6, 1, 5), BLUE)).to.equal(true);
        expect(near(at(8, 1, 5), RED)).to.equal(true);
        // every orientation is a rearrangement of the same points
        const stored = new Uint8Array(20 * 10 * 3).map((_v, i) => Math.floor(i / 3));
        for (let orientation = 1; orientation <= 8; orientation++) {
            const upright = uprightPixels(stored, target, orientation);
            expect([...upright].sort(), String(orientation)).to.deep.equal([...stored].sort());
        }
    });

    it('a picture of a 4K camera and of a phone with 12 megapixels is allowed, more is not', () => {
        for (const [width, height, allowed] of [
            [3840, 2160, true],
            [4032, 3024, true],
            [4096, 4096, false],
        ] as const) {
            const { maxSide, maxPixels } = USER_PICTURE_LIMITS;
            expect(Math.max(width, height) <= maxSide && width * height <= maxPixels).to.equal(allowed);
        }
    });
});

describe('lib/tools/knob-picture over HTTP', () => {
    it('answers a condition with 304 and gives up on time and size', async () => {
        const seen: (string | undefined)[] = [];
        const server = http.createServer((req, res) => {
            seen.push(req.headers['if-none-match']);
            if (req.url === '/slow') {
                res.writeHead(200).write('x');
            } else if (req.headers['if-none-match'] === '"1"') {
                res.writeHead(304, { ETag: '"1"' }).end();
            } else {
                res.writeHead(200, { ETag: '"1"' }).end(Buffer.alloc(1000, 1));
            }
        });
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        const address = server.address();
        const base = `http://127.0.0.1:${address && typeof address === 'object' ? address.port : 0}`;
        const fetcher = new PictureFetcher({
            setTimeout: (cb: () => void, ms: number): unknown => setTimeout(cb, ms),
            clearTimeout: (timer: NodeJS.Timeout): void => clearTimeout(timer),
        } as never);
        const limits = { timeoutMs: 300, maxBytes: 1000 };
        const fails = async (promise: Promise<unknown>): Promise<string> =>
            promise.then(
                () => 'no error',
                (e: unknown) => String(e),
            );
        try {
            const first = await fetcher.fetch(`${base}/a`, limits);
            expect(first.data?.length).to.equal(1000);
            expect(first.etag).to.equal('"1"');
            const second = await fetcher.fetch(`${base}/a`, { ...limits, headers: { 'If-None-Match': '"1"' } });
            expect(second.data).to.equal(undefined);
            expect(seen).to.deep.equal([undefined, '"1"']);
            expect(await fails(fetcher.fetch(`${base}/a`, { ...limits, maxBytes: 999 }))).to.contain('too many bytes');
            expect(await fails(fetcher.fetch(`${base}/slow`, limits))).to.contain('timeout');
        } finally {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
    });
});

describe('lib/tools/knob-image-server - pictures of the user', () => {
    it('hands out the picture of an open screensaver by its id, made in a worker thread', async function () {
        this.timeout(20_000);
        const noop = (): void => {};
        const listeners: string[] = [];
        const adapter = {
            namespace: 'nspanel-lovelace-ui.0',
            log: { debug: noop, info: noop, warn: noop, error: noop },
            getForeignStateAsync: async (): Promise<unknown> =>
                Promise.resolve({ val: jpg(RED, BLUE, 300, 500).toString('base64') }),
            readFileAsync: async (): Promise<never> => Promise.reject(new Error('Not exists')),
            setTimeout: (cb: () => void, ms: number): unknown => setTimeout(cb, ms),
            clearTimeout: (timer: NodeJS.Timeout): void => clearTimeout(timer),
        };
        const server = new KnobImageServer(adapter as never, {
            templatePath: path.join(__dirname, '../../../templates/knob'),
            secret: 'secret',
        });
        let changed: () => void = noop;
        const ready = new Promise<void>(resolve => (changed = resolve));
        const image = await server.openUserImage({
            kind: 'state',
            source: STATE,
            size: 'large',
            states: {
                subscribePattern: async pattern => Promise.resolve(void listeners.push(pattern)),
                unsubscribePattern: async () => Promise.resolve(void listeners.pop()),
            },
            onChange: changed,
        });
        image.setActive(true);
        await ready;
        const id = image.id ?? '';
        const file = await server.getFile(`${id}.rgb`);
        expect(file && isKnobImageFile(file, 'large')).to.equal(true);
        expect(await server.getFile('url.rgb')).to.equal(undefined);
        expect(await server.getFile('state.rgb')).to.equal(undefined);
        expect(listeners).to.have.length(1);
        await server.closeUserImage(image);
        expect(listeners).to.have.length(0);
        expect(await server.getFile(`${id}.rgb`)).to.equal(undefined);
        // what is still open ends with the server
        await server.openUserImage({
            kind: 'state',
            source: STATE,
            size: 'small',
            states: {
                subscribePattern: async pattern => Promise.resolve(void listeners.push(pattern)),
                unsubscribePattern: async () => Promise.resolve(void listeners.pop()),
            },
            onChange: noop,
        });
        await server.stop();
        expect(listeners).to.have.length(0);
    });
});
