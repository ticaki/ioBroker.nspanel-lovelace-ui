import { expect } from 'chai';
import * as jpeg from 'jpeg-js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { crc32 } from 'node:zlib';
import {
    KNOB_IMAGE,
    KNOB_IMAGE_HEADER,
    KNOB_IMAGE_ID_PATTERN,
    KNOB_IMAGE_LARGE,
    KNOB_WEATHER_IMAGES,
    KNOB_WEATHER_PHOTOS,
    knobWeatherPhoto,
} from '../types/knob';
import { isKnobImageFile, KnobImageServer, ownAddressFor } from './knob-image-server';
import { knobPhotoFile } from './knob-photo';

const TEMPLATES = path.join(__dirname, '../../../templates/knob');
const OWN = 'u-1a2b3c4d';

function setup(options: { host?: string } = {}): { server: KnobImageServer; logs: string[]; reads: string[] } {
    const logs: string[] = [];
    const reads: string[] = [];
    const files: Buffer[] = [];
    const log = (level: string) => (m: string) => logs.push(`${level}: ${m}`);
    const adapter = {
        namespace: 'nspanel-lovelace-ui.0',
        log: { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') },
        readFileAsync: async (id: string, name: string): Promise<{ file: Buffer }> => {
            reads.push(`${id}/${name}`);
            if (!name.includes(OWN)) {
                throw new Error('Not exists');
            }
            return Promise.resolve({ file: files[0] });
        },
    };
    const server = new KnobImageServer(adapter as never, {
        templatePath: TEMPLATES,
        secret: 'secret',
        host: options.host ?? '192.168.1.7',
    });
    files.push(...server['weather'].values());
    return { server, logs, reads };
}

describe('lib/tools/knob-image-server', () => {
    it('has all weather pictures in the format of the knob', () => {
        const { server, logs } = setup();
        expect(logs).to.deep.equal([]);
        for (const name of KNOB_WEATHER_IMAGES) {
            const id = server.weatherImageId(name);
            expect(id, name).to.match(new RegExp(`^w-${name}-[0-9a-f]{8}$`));
            expect(id, name).to.match(KNOB_IMAGE_ID_PATTERN);
            const data = server['weather'].get(id ?? '');
            expect(data && isKnobImageFile(data), name).to.equal(true);
            expect(data?.readUInt32LE(KNOB_IMAGE_HEADER.crc32), name).to.equal(
                crc32(data?.subarray(KNOB_IMAGE.headerBytes) ?? ''),
            );
        }
    });

    it('has the weather photos of the analog clock, decoded into the format of the knob', async () => {
        const { server, logs } = setup();
        expect(logs).to.deep.equal([]);
        expect(server['weather'].size).to.equal(KNOB_WEATHER_IMAGES.length + KNOB_WEATHER_PHOTOS.length);
        const files = fs.readdirSync(path.join(TEMPLATES, '197')).sort();
        expect(files).to.deep.equal(KNOB_WEATHER_PHOTOS.map(name => `${name}.jpg`).sort());
        const ids = new Set<string>();
        for (const name of KNOB_WEATHER_PHOTOS) {
            const id = server['weatherIds'].large.get(name);
            expect(id, name).to.match(new RegExp(`^w197-${name}-[0-9a-f]{8}$`));
            expect(id, name).to.match(KNOB_IMAGE_ID_PATTERN);
            ids.add(id ?? '');
            const data = await server.getFile(`${id}.rgb`);
            expect(data?.length, name).to.equal(KNOB_IMAGE_LARGE.fileBytes);
            expect(data && isKnobImageFile(data, 'large'), name).to.equal(true);
            expect(data && isKnobImageFile(data), name).to.equal(false);
            expect(data?.readUInt16LE(KNOB_IMAGE_HEADER.width), name).to.equal(197);
            expect(data?.readUInt16LE(KNOB_IMAGE_HEADER.height), name).to.equal(197);
            expect(data?.readUInt32LE(KNOB_IMAGE_HEADER.crc32), name).to.equal(
                crc32(data?.subarray(KNOB_IMAGE.headerBytes) ?? ''),
            );
            // a photo, not a plain surface
            expect(new Set(data?.subarray(KNOB_IMAGE.headerBytes)).size, name).to.be.greaterThan(64);
            expect(fs.statSync(path.join(TEMPLATES, '197', `${name}.jpg`)).size, name).to.be.lessThan(40_000);
        }
        expect(ids.size).to.equal(KNOB_WEATHER_PHOTOS.length);
    });

    it('gives the photo of a weather: every one, the storm for the tornado, the night by the moon', () => {
        const { server } = setup();
        for (const name of KNOB_WEATHER_IMAGES) {
            for (const fullMoon of [false, true]) {
                const photo = knobWeatherPhoto(name, fullMoon);
                const id = server.weatherImageId(name, 'large', fullMoon);
                expect(id, name).to.match(new RegExp(`^w197-${photo}-[0-9a-f]{8}$`));
                expect(id, name).to.not.equal(server.weatherImageId(name));
                // the drawn picture of the ring does not care about the moon
                expect(server.weatherImageId(name, 'small', fullMoon), name).to.equal(server.weatherImageId(name));
            }
        }
        expect(server.weatherImageId('tornado', 'large')).to.match(/^w197-sturm-/);
        expect(server.weatherImageId('tornado')).to.match(/^w-tornado-/);
        expect(server.weatherImageId('klare-nacht', 'large')).to.match(/^w197-klare-nacht-sichel-/);
        expect(server.weatherImageId('klare-nacht', 'large', true)).to.match(/^w197-klare-nacht-vollmond-/);
        expect(server.weatherImageId('teilweise-bewoelkt-nacht', 'large')).to.match(/^w197-wolkig-nacht-sichel-/);
        expect(server.weatherImageId('teilweise-bewoelkt-nacht', 'large', true)).to.match(
            /^w197-wolkig-nacht-vollmond-/,
        );
        expect(server.weatherImageId('sonnig', 'large', true)).to.equal(server.weatherImageId('sonnig', 'large'));
    });

    it('a file that is no photo of 197 x 197 is refused', () => {
        expect(() => knobPhotoFile(Buffer.from('no picture'))).to.throw();
        const small = jpeg.encode({ data: Buffer.alloc(4 * 148 * 132, 255), width: 148, height: 132 }, 90).data;
        expect(() => knobPhotoFile(small)).to.throw('not a picture of 197 x 197');
        const photo = knobPhotoFile(fs.readFileSync(path.join(TEMPLATES, '197', 'sturm.jpg')));
        expect(isKnobImageFile(photo, 'large')).to.equal(true);
    });

    it('an own picture must have the size its id says', async () => {
        const small = setup();
        const large = small.server['weather'].get(small.server.weatherImageId('sonnig', 'large') ?? '');
        const files: Record<string, Buffer | undefined> = {
            'knob/u197-1a2b3c4d.rgb': large,
            // a small file behind the id of a large one and the other way round
            'knob/u197-00000001.rgb': small.server['weather'].get(small.server.weatherImageId('sonnig') ?? ''),
            'knob/u-00000002.rgb': large,
        };
        Object.assign(small.server['adapter'], {
            readFileAsync: async (_id: string, name: string): Promise<{ file: Buffer | undefined }> =>
                Promise.resolve({ file: files[name] }),
        });
        expect((await small.server.getFile('u197-1a2b3c4d.rgb'))?.length).to.equal(KNOB_IMAGE_LARGE.fileBytes);
        expect(await small.server.getFile('u197-00000001.rgb')).to.equal(undefined);
        expect(await small.server.getFile('u-00000002.rgb')).to.equal(undefined);
        expect(await small.server.getFile('u197-0000000.rgb')).to.equal(undefined);
    });

    it('gives out weather pictures and own pictures, nothing else', async () => {
        const { server, reads } = setup();
        const weather = `${server.weatherImageId('sonnig')}.rgb`;
        expect((await server.getFile(weather))?.length).to.equal(KNOB_IMAGE.fileBytes);
        expect(reads).to.deep.equal([]);
        expect((await server.getFile(`${OWN}.rgb`))?.length).to.equal(KNOB_IMAGE.fileBytes);
        expect(reads).to.deep.equal([`nspanel-lovelace-ui.0/knob/${OWN}.rgb`]);
        for (const name of [
            '',
            'none.rgb',
            OWN,
            '../io-package.json',
            '..%2f.rgb',
            `${OWN}/../x.rgb`,
            'w-sonnig-0.rgb',
        ]) {
            expect(await server.getFile(name), name).to.equal(undefined);
        }
        expect(reads).to.have.length(1);
        expect(await server.getFile('u-00000000.rgb')).to.equal(undefined);
    });

    it('serves them below the secret path only', async () => {
        const { server } = setup();
        expect(server.baseUrl('192.168.1.26')).to.equal('');
        expect(await server.start(0)).to.equal(true);
        try {
            const base = server.baseUrl('192.168.1.26');
            expect(base).to.match(/^http:\/\/192\.168\.1\.7:\d+\/[0-9a-f]{16}\/$/);
            const local = base.replace('192.168.1.7', '127.0.0.1');
            const id = server.weatherImageId('regen');
            const ok = await fetch(`${local}${id}.rgb`);
            expect(ok.status).to.equal(200);
            expect(ok.headers.get('content-type')).to.equal('application/octet-stream');
            expect(ok.headers.get('content-length')).to.equal('58624');
            expect(ok.headers.get('cache-control')).to.equal('public, max-age=31536000, immutable');
            expect((await ok.arrayBuffer()).byteLength).to.equal(58_624);
            const root = new URL(local).origin;
            for (const url of [
                `${root}/`,
                `${root}/${id}.rgb`,
                `${root}/0123456789abcdef/${id}.rgb`,
                `${local}x/${id}.rgb`,
                `${local}${id}`,
            ]) {
                expect((await fetch(url)).status, url).to.equal(404);
            }
            expect((await fetch(`${local}${id}.rgb`, { method: 'POST' })).status).to.equal(404);
        } finally {
            await server.stop();
        }
        expect(server.baseUrl('192.168.1.26')).to.equal('');
    });

    it('a port in use is an error, the knob gets no address', async () => {
        const first = setup();
        const second = setup();
        await first.server.start(0);
        try {
            const port = Number(new URL(first.server.baseUrl('192.168.1.26')).port);
            expect(await second.server.start(port)).to.equal(false);
            expect(second.logs.filter(l => l.startsWith('error'))).to.have.length(1);
            expect(second.server.baseUrl('192.168.1.26')).to.equal('');
        } finally {
            await first.server.stop();
            await second.server.stop();
        }
    });

    it('finds the own address in the network of the device', () => {
        const interfaces = {
            lo: [{ address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', internal: true }],
            docker0: [{ address: '172.17.0.1', netmask: '255.255.0.0', family: 'IPv4', internal: false }],
            eth0: [
                { address: 'fe80::1', netmask: 'ffff::', family: 'IPv6', internal: false },
                { address: '192.168.178.5', netmask: '255.255.254.0', family: 'IPv4', internal: false },
            ],
        };
        expect(ownAddressFor('192.168.179.26', interfaces)).to.equal('192.168.178.5');
        expect(ownAddressFor('10.0.0.1', interfaces)).to.equal(undefined);
        expect(ownAddressFor(undefined, interfaces)).to.equal(undefined);
    });
});
