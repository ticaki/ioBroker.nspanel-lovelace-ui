import { expect } from 'chai';
import * as jpeg from 'jpeg-js';
import * as http from 'node:http';
import { createHash } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { KNOB_IMAGE_COVER, KNOB_IMAGE_HEADER, isKnobCoverImageId } from '../types/knob';
import {
    COVER_MAX_BYTES,
    coverFileSource,
    KNOB_COVER_MEMORY,
    type KnobCoverAdapter,
    type KnobCoverOptions,
    knobCoverFile,
    KnobCovers,
} from './knob-cover';
import { COVER_MAX_SIDE, coverInfo, decodeCover, isCoverSizeAllowed, squareCoverPixels } from './knob-cover-decode';
import { isKnobImageFile, KnobImageServer } from './knob-image-server';

type Color = [number, number, number];
const RED: Color = [220, 30, 30];
const BLUE: Color = [30, 60, 220];
const GREEN: Color = [20, 200, 60];

/**
 * A picture with three stripes: the first third of its longer side in one color, the middle in another, the rest in a
 * third one - the square in the middle of a picture twice as long as high only has the middle color.
 *
 * @param width width
 * @param height height
 * @param colors the three colors
 * @returns RGBA
 */
function stripes(width: number, height: number, colors: [Color, Color, Color] = [RED, GREEN, BLUE]): Buffer {
    const rgba = Buffer.alloc(width * height * 4, 255);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const part = width >= height ? x / width : y / height;
            const color = colors[part < 0.25 ? 0 : part < 0.75 ? 1 : 2];
            rgba.set(color, (y * width + x) * 4);
        }
    }
    return rgba;
}

/**
 * A PNG file, 8 bit RGBA, not interlaced.
 *
 * @param width width
 * @param height height
 * @param rgba the points
 * @returns the file
 */
function png(width: number, height: number, rgba: Buffer): Buffer {
    const chunk = (name: string, data: Buffer): Buffer => {
        const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
        const out = Buffer.alloc(body.length + 8);
        out.writeUInt32BE(data.length, 0);
        body.copy(out, 4);
        out.writeUInt32BE(crc32(body), body.length + 4);
        return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8);
    const rows = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
        rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(rows)),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

const jpg = (width: number, height: number, rgba: Buffer): Buffer =>
    jpeg.encode({ width, height, data: rgba }, 90).data;

/**
 * The color of a point of a cover file or of its pixels.
 *
 * @param data file or pixels
 * @param x column
 * @param y row
 * @returns R, G, B
 */
function pointOf(data: Uint8Array, x: number, y: number): number[] {
    const offset = data.length === KNOB_IMAGE_COVER.fileBytes ? KNOB_IMAGE_COVER.headerBytes : 0;
    const at = offset + (y * KNOB_IMAGE_COVER.width + x) * 3;
    return [...data.subarray(at, at + 3)];
}

const near = (actual: number[], expected: Color, tolerance = 12): boolean =>
    actual.every((v, i) => Math.abs(v - expected[i]) <= tolerance);

interface Fixture {
    covers: KnobCovers;
    logs: string[];
    reads: string[];
    files: Map<string, Buffer | string>;
}

function setup(options: KnobCoverOptions = {}): Fixture {
    const logs: string[] = [];
    const reads: string[] = [];
    const files = new Map<string, Buffer | string>();
    const log = (m: string): number => logs.push(m);
    const adapter = {
        log: { debug: log, info: log, warn: log, error: log, silly: log, level: 'debug' },
        readFileAsync: async (id: string, name: string): Promise<{ file: Buffer | string }> => {
            reads.push(`${id}/${name}`);
            const file = files.get(`${id}/${name}`);
            if (file === undefined) {
                throw new Error('Not exists');
            }
            return Promise.resolve({ file });
        },
        setTimeout: (cb: () => void, ms: number): NodeJS.Timeout => setTimeout(cb, ms),
        clearTimeout: (timer: NodeJS.Timeout): void => clearTimeout(timer),
    } as unknown as KnobCoverAdapter;
    return { covers: new KnobCovers(adapter, options), logs, reads, files };
}

/** decodes in the test process, a worker thread per picture would only cost time */
const inline: KnobCoverOptions = { decode: async data => Promise.resolve(decodeCover(data)) };

describe('lib/tools/knob-cover-decode', () => {
    it('reads format and size from the header, whatever the file is called', () => {
        expect(coverInfo(png(30, 20, stripes(30, 20)))).to.deep.equal({ format: 'png', width: 30, height: 20 });
        expect(coverInfo(jpg(64, 48, stripes(64, 48)))).to.deep.equal({ format: 'jpeg', width: 64, height: 48 });
        for (const data of ['', 'GIF89a', '<svg xmlns="http://www.w3.org/2000/svg"/>', '\u00ff\u00d8']) {
            expect(coverInfo(Buffer.from(data, 'latin1')), data).to.equal(undefined);
        }
        // a JPEG that ends in front of its size
        expect(coverInfo(jpg(64, 48, stripes(64, 48)).subarray(0, 40))).to.equal(undefined);
    });

    it('refuses a picture that is too large before anything is decoded', () => {
        const huge = png(2, 2, stripes(2, 2));
        huge.writeUInt32BE(20_000, 16);
        huge.writeUInt32BE(20_000, 20);
        expect(isCoverSizeAllowed({ format: 'png', width: 20_000, height: 20_000 })).to.equal(false);
        expect(isCoverSizeAllowed({ format: 'png', width: COVER_MAX_SIDE, height: COVER_MAX_SIDE })).to.equal(false);
        expect(isCoverSizeAllowed({ format: 'jpeg', width: 2828, height: 2828 })).to.equal(true);
        expect(isCoverSizeAllowed({ format: 'jpeg', width: 0, height: 10 })).to.equal(false);
        expect(() => decodeCover(huge)).to.throw('too large');
    });

    it('JPEG and PNG: cut to the square in the middle, scaled to 112 x 112', () => {
        for (const [name, file] of [
            ['png landscape', png(400, 200, stripes(400, 200))],
            ['jpeg landscape', jpg(400, 200, stripes(400, 200))],
            ['png portrait', png(150, 300, stripes(150, 300))],
            ['jpeg portrait', jpg(152, 304, stripes(152, 304))],
        ] as const) {
            const pixels = decodeCover(file);
            expect(pixels.length, name).to.equal(112 * 112 * 3);
            for (const [x, y] of [
                [0, 0],
                [111, 0],
                [0, 111],
                [111, 111],
                [56, 56],
            ]) {
                expect(
                    near(pointOf(pixels, x, y), GREEN, 24),
                    `${name} ${x}/${y}: ${pointOf(pixels, x, y).join(',')}`,
                ).to.equal(true);
            }
        }
    });

    it('a square keeps its sides, a small picture is enlarged', () => {
        const large = decodeCover(png(336, 336, stripes(336, 336)));
        expect(near(pointOf(large, 5, 56), RED)).to.equal(true);
        expect(near(pointOf(large, 56, 56), GREEN)).to.equal(true);
        expect(near(pointOf(large, 106, 56), BLUE)).to.equal(true);
        const small = decodeCover(png(8, 8, stripes(8, 8)));
        expect(near(pointOf(small, 5, 100), RED)).to.equal(true);
        expect(near(pointOf(small, 106, 3), BLUE)).to.equal(true);
    });

    it('area average: every source point counts', () => {
        // a checkerboard of black and white becomes grey, not one of both
        const rgba = Buffer.alloc(224 * 224 * 4, 255);
        for (let y = 0; y < 224; y++) {
            for (let x = 0; x < 224; x++) {
                rgba.fill((x + y) % 2 ? 255 : 0, (y * 224 + x) * 4, (y * 224 + x) * 4 + 3);
            }
        }
        const pixels = squareCoverPixels(rgba, 224, 224);
        expect(pointOf(pixels, 40, 40)).to.deep.equal([128, 128, 128]);
        // transparent shows black
        const clear = squareCoverPixels(Buffer.alloc(16 * 16 * 4, 0), 16, 16);
        expect(pointOf(clear, 3, 3)).to.deep.equal([0, 0, 0]);
    });

    it('a broken file throws and never hangs', () => {
        const good = jpg(200, 200, stripes(200, 200));
        const broken = Buffer.from(good);
        broken.fill(0xff, 300, 900);
        const cutPng = png(200, 200, stripes(200, 200)).subarray(0, 120);
        expect(() => decodeCover(cutPng)).to.throw();
        expect(() => decodeCover(Buffer.from('not a picture at all'))).to.throw('neither JPEG nor PNG');
        // tolerant decoding may still make a picture of a damaged JPEG - it must come back either way
        try {
            expect(decodeCover(broken).length).to.equal(112 * 112 * 3);
        } catch (e) {
            expect(e).to.be.instanceOf(Error);
        }
        try {
            decodeCover(good.subarray(0, 700));
        } catch (e) {
            expect(e).to.be.instanceOf(Error);
        }
    });
});

describe('lib/tools/knob-cover', () => {
    it('builds the file of the knob: header, CRC, id from the content', async () => {
        const { covers, files, logs } = setup(inline);
        files.set('sonos/coverImage/192_168_1_5.png', jpg(300, 300, stripes(300, 300)));
        const id = await covers.load('/sonos/coverImage/192_168_1_5.png?v=1a2b3c4d');
        expect(logs).to.deep.equal([]);
        expect(isKnobCoverImageId(id)).to.equal(true);
        const file = covers.getFile(id);
        expect(file && isKnobImageFile(file, 'cover')).to.equal(true);
        expect(file && isKnobImageFile(file, 'small')).to.equal(false);
        expect(file?.length).to.equal(37_648);
        expect(file?.readUInt32LE(KNOB_IMAGE_HEADER.crc32)).to.equal(
            crc32(file?.subarray(KNOB_IMAGE_COVER.headerBytes) ?? ''),
        );
        expect(id).to.equal(
            `c112-${createHash('sha256')
                .update(file ?? '')
                .digest('hex')
                .slice(0, 8)}`,
        );
        expect(file && near(pointOf(file, 56, 56), GREEN)).to.equal(true);
        expect(() => knobCoverFile(new Uint8Array(5))).to.throw();
    });

    it('reads ioBroker files like the web adapter names them, nothing else', () => {
        expect(coverFileSource('/sonos/coverImage/192_168_1_5.png?v=1a2b3c4d')).to.deep.equal({
            id: 'sonos',
            name: 'coverImage/192_168_1_5.png',
        });
        expect(coverFileSource('/vis.0/main/img/cover.jpg#123')).to.deep.equal({
            id: 'vis.0',
            name: 'main/img/cover.jpg',
        });
        for (const source of [
            '//evil.example/x.png',
            '/sonos/../system/secret',
            '/sonos/./x.png',
            '/sonos',
            '/sonos/',
            'coverImage/x.png',
            'html/images/radio.png',
            'file:///etc/passwd',
            '',
        ]) {
            expect(coverFileSource(source), source).to.equal(undefined);
        }
    });

    it('the same source is loaded once, the same picture has one id', async () => {
        const { covers, files, reads } = setup(inline);
        files.set('sonos/a.png', png(120, 120, stripes(120, 120)));
        files.set('sonos/b.png', png(120, 120, stripes(120, 120)));
        const [first, second] = await Promise.all([covers.load('/sonos/a.png'), covers.load('/sonos/a.png')]);
        expect(first).to.equal(second);
        expect(await covers.load('/sonos/a.png')).to.equal(first);
        expect(covers.known('/sonos/a.png')).to.equal(first);
        expect(reads).to.deep.equal(['sonos/a.png']);
        // another title of the same album
        expect(await covers.load('/sonos/b.png')).to.equal(first);
        expect(covers.known('/sonos/unknown.png')).to.equal(undefined);
        // a file that keeps its name: the page adds the time it was written
        files.set('sonos/a.png', png(120, 120, stripes(120, 120, [BLUE, RED, GREEN])));
        expect(await covers.load('/sonos/a.png#1700000000000')).to.not.equal(first);
    });

    it('anything that is no picture is no cover, and is not tried again', async () => {
        const { covers, files, reads, logs } = setup(inline);
        files.set('sonos/broken.png', png(200, 200, stripes(200, 200)).subarray(0, 120));
        files.set('sonos/text.png', Buffer.from('<html>404</html>'));
        files.set('sonos/svg.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
        files.set('sonos/string.png', 'a text file');
        files.set('sonos/big.png', Buffer.alloc(COVER_MAX_BYTES + 1, 1));
        const huge = png(2, 2, stripes(2, 2));
        huge.writeUInt32BE(30_000, 16);
        files.set('sonos/huge.png', huge);
        const sources = [
            '/sonos/broken.png',
            '/sonos/text.png',
            '/sonos/svg.png',
            '/sonos/string.png',
            '/sonos/big.png',
            '/sonos/huge.png',
            '/sonos/missing.png',
            'html/images/radio.png',
            'ftp://example.org/cover.jpg',
        ];
        for (const source of sources) {
            expect(await covers.load(source), source).to.equal('');
            expect(covers.known(source), source).to.equal('');
        }
        expect(logs).to.have.length(sources.length);
        expect(logs.every(line => line.startsWith('NSKnob: no cover from '))).to.equal(true);
        const count = reads.length;
        await covers.load('/sonos/broken.png');
        expect(reads).to.have.length(count);
    });

    it('keeps the last 20 covers, a used one stays', async () => {
        const { covers, files, reads } = setup(inline);
        const ids: string[] = [];
        for (let k = 0; k <= KNOB_COVER_MEMORY; k++) {
            files.set(`sonos/${k}.png`, png(16, 16, stripes(16, 16, [[k * 10, 0, 0], [0, k * 10, 0], BLUE])));
            if (k === KNOB_COVER_MEMORY) {
                // the first one is used again before the 21st arrives
                expect(covers.known('/sonos/0.png')).to.equal(ids[0]);
            }
            ids.push(await covers.load(`/sonos/${k}.png`));
        }
        expect(new Set(ids).size).to.equal(KNOB_COVER_MEMORY + 1);
        expect(covers.getFile(ids[0])).to.not.equal(undefined);
        expect(covers.getFile(ids[1])).to.equal(undefined);
        expect(covers.getFile(ids[KNOB_COVER_MEMORY])).to.not.equal(undefined);
        // what fell out is loaded again
        expect(covers.known('/sonos/1.png')).to.equal(undefined);
        expect(await covers.load('/sonos/1.png')).to.equal(ids[1]);
        expect(reads.filter(r => r === 'sonos/1.png')).to.have.length(2);
    });

    it('decodes in a worker thread: JPEG and PNG, a broken file only fails', async function () {
        this.timeout(20_000);
        const { covers, files, logs } = setup();
        files.set('sonos/a.png', jpg(640, 640, stripes(640, 640)));
        files.set('sonos/b.png', png(300, 500, stripes(300, 500)));
        files.set('sonos/c.png', png(200, 200, stripes(200, 200)).subarray(0, 150));
        const [a, b, c] = await Promise.all(['a', 'b', 'c'].map(name => covers.load(`/sonos/${name}.png`)));
        expect(isKnobCoverImageId(a)).to.equal(true);
        expect(isKnobCoverImageId(b)).to.equal(true);
        expect(c).to.equal('');
        const file = covers.getFile(a);
        expect(file && near(pointOf(file, 5, 56), RED, 24)).to.equal(true);
        const portrait = covers.getFile(b);
        expect(portrait && near(pointOf(portrait, 5, 56), GREEN, 24)).to.equal(true);
        expect(logs).to.have.length(1);
        covers.stop();
    });

    it('a picture that takes too long is stopped', async function () {
        this.timeout(20_000);
        const { covers, files, logs } = setup({ decodeTimeoutMs: 1 });
        files.set('sonos/a.png', jpg(1600, 1600, stripes(1600, 1600)));
        expect(await covers.load('/sonos/a.png')).to.equal('');
        expect(logs.join()).to.contain('took too long');
        covers.stop();
    });

    describe('over HTTP', () => {
        let server: http.Server;
        let base = '';
        const requests: string[] = [];
        const good = jpg(320, 320, stripes(320, 320));

        before(async () => {
            server = http.createServer((req, res) => {
                requests.push(req.url ?? '');
                switch (req.url) {
                    case '/cover.jpg':
                        res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(good);
                        break;
                    case '/redirect':
                        res.writeHead(302, { Location: '/cover.jpg' }).end();
                        break;
                    case '/announced':
                        res.writeHead(200, { 'Content-Length': String(COVER_MAX_BYTES + 1) });
                        res.write(good);
                        break;
                    case '/endless': {
                        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
                        const block = Buffer.alloc(256 * 1024, 7);
                        const send = (): void => {
                            if (!res.destroyed && res.write(block)) {
                                setImmediate(send);
                            } else if (!res.destroyed) {
                                res.once('drain', send);
                            }
                        };
                        send();
                        break;
                    }
                    case '/slow':
                        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
                        res.write(good.subarray(0, 100));
                        break;
                    default:
                        res.writeHead(404).end('nothing');
                }
            });
            await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
            const address = server.address();
            base = `http://127.0.0.1:${address && typeof address === 'object' ? address.port : 0}`;
        });

        after(async () => {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        });

        it('loads a cover, also behind a redirect, every address once', async () => {
            const { covers } = setup(inline);
            const id = await covers.load(`${base}/cover.jpg`);
            expect(isKnobCoverImageId(id)).to.equal(true);
            expect(await covers.load(`${base}/redirect`)).to.equal(id);
            await covers.load(`${base}/cover.jpg`);
            expect(requests.filter(url => url === '/cover.jpg')).to.have.length(2);
        });

        it('404, too many bytes and a source that never ends are no cover', async function () {
            this.timeout(20_000);
            const { covers, logs } = setup({ ...inline, fetchTimeoutMs: 300 });
            expect(await covers.load(`${base}/missing.jpg`)).to.equal('');
            expect(await covers.load(`${base}/announced`)).to.equal('');
            expect(await covers.load(`${base}/endless`)).to.equal('');
            expect(await covers.load(`${base}/slow`)).to.equal('');
            expect(await covers.load('http://127.0.0.1:9/cover.jpg')).to.equal('');
            expect(logs).to.have.length(5);
            expect(logs[0]).to.contain('HTTP 404');
            expect(logs[1]).to.contain('too many bytes');
            expect(logs[2]).to.contain('too many bytes');
        });
    });

    it('the picture server hands out a cover by its id and forgets it when it stops', async () => {
        const logs: string[] = [];
        const file = jpg(200, 200, stripes(200, 200));
        const adapter = {
            namespace: 'nspanel-lovelace-ui.0',
            log: {
                debug: (m: string) => logs.push(m),
                info: () => undefined,
                warn: () => undefined,
                error: () => undefined,
            },
            readFileAsync: async (): Promise<{ file: Buffer }> => Promise.resolve({ file }),
            setTimeout: (cb: () => void, ms: number) => setTimeout(cb, ms),
            clearTimeout: (timer: NodeJS.Timeout) => clearTimeout(timer),
        };
        const server = new KnobImageServer(adapter as never, { templatePath: '/nonexistent', secret: 's' });
        server.covers['options'].decode = inline.decode;
        const id = await server.covers.load('/sonos/coverImage/a.png');
        expect(isKnobCoverImageId(id)).to.equal(true);
        const served = await server.getFile(`${id}.rgb`);
        expect(served && isKnobImageFile(served, 'cover')).to.equal(true);
        expect(await server.getFile('c112-00000000.rgb')).to.equal(undefined);
        await server.stop();
        expect(await server.getFile(`${id}.rgb`)).to.equal(undefined);
    });
});
