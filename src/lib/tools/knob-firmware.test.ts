import { expect } from 'chai';
import versions from '../../../json/version.json';
import {
    checkKnobSetup,
    describeKnobVersion,
    getKnobFirmware,
    installKnobFirmware,
    isKnobTarget,
    KNOB_TASMOTA_TEMPLATE,
    knobRequestInit,
    parseFirmwareVersion,
    parseImageSize,
    parseProgramSpace,
} from './knob-firmware';

const URL = 'http://nspanel.de/nsknob-v0.0.9-t16.1.0.1.bin';
const STABLE = { 'tft-knob': '0.0.9', 'tasmota-knob': '16.1.0.1', 'tasmota-knob-url': URL };

/**
 * Runs the update against a device that answers `Status 4`.
 *
 * @param url address of the image
 * @param status4 answer to `Status 4`, an Error = not reachable
 * @param ip ip of the device
 * @param size size of the image in bytes, undefined = not known
 * @returns the result and everything that happened in order
 */
async function install(
    url: string,
    status4: unknown,
    ip: string | undefined = '192.168.1.26',
    size?: number,
): Promise<{ result: string | undefined; calls: string[] }> {
    const calls: string[] = [];
    const noop = (): void => undefined;
    const result = await installKnobFirmware({
        firmware: { knob: '0.0.9', tasmota: '16.1.0.1', url },
        ip,
        command: async cmnd => {
            calls.push(cmnd);
            if (status4 instanceof Error) {
                throw status4;
            }
            return Promise.resolve(cmnd === 'Status 4' ? status4 : {});
        },
        imageSize: async () => Promise.resolve(size),
        beforeInstall: async () => {
            calls.push('mark');
            return Promise.resolve();
        },
        log: { debug: noop, info: noop, warn: noop, error: noop },
    });
    return { result, calls };
}

describe('lib/tools/knob-firmware', () => {
    it('version.json: firmware 0.0.9 on Tasmota 16.1.0.1, no image yet', () => {
        for (const beta of [false, true]) {
            expect(getKnobFirmware(versions, beta)).to.deep.equal({ knob: '0.0.9', tasmota: '16.1.0.1', url: '' });
        }
    });

    it('takes the beta values only together', () => {
        const beta = {
            ...STABLE,
            'tft-knob-beta': '0.0.10',
            'tasmota-knob-beta': '17.0.0',
            'tasmota-knob-beta-url': 'https://example.org/beta.bin',
        };
        expect(getKnobFirmware(beta, true)).to.deep.equal({
            knob: '0.0.10',
            tasmota: '17.0.0',
            url: 'https://example.org/beta.bin',
        });
        const stable = { knob: '0.0.9', tasmota: '16.1.0.1', url: URL };
        expect(getKnobFirmware(beta, false)).to.deep.equal(stable);
        for (const key of ['tft-knob-beta', 'tasmota-knob-beta', 'tasmota-knob-beta-url']) {
            expect(getKnobFirmware({ ...beta, [key]: '' }, true), key).to.deep.equal(stable);
        }
        expect(getKnobFirmware(undefined, true)).to.deep.equal({ knob: '', tasmota: '', url: '' });
    });

    it('refuses an address that breaks the backlog', () => {
        for (const url of [
            'ftp://x/y.bin',
            'http://x/y.bin; Restart 1',
            'http://x/a b.bin',
            `http://x/${'a'.repeat(150)}`,
            42,
        ]) {
            expect(getKnobFirmware({ ...STABLE, 'tasmota-knob-url': url }, false).url, String(url)).to.equal('');
        }
    });

    it('installs only the image of the knob', async () => {
        const { result, calls } = await install(URL, { StatusMEM: { ProgramSize: 2692, Free: 1212 } });
        expect(result).to.equal(undefined);
        expect(calls).to.deep.equal(['Status 4', 'mark', `Backlog OtaUrl ${URL}; Upgrade 1`]);
        expect(calls.join()).to.not.contain('ota.tasmota.com');
    });

    it('sends nothing without an address', async () => {
        expect(await install('', { StatusMEM: { ProgramSize: 2692, Free: 1212 } })).to.deep.equal({
            result: 'sendToKnobNoImage',
            calls: [],
        });
    });

    it('sends nothing to the usual 4 MB partition layout, to a silent device and without ip', async () => {
        expect(await install(URL, { StatusMEM: { ProgramSize: 2017, Free: 863 } })).to.deep.equal({
            result: 'sendToKnobFactoryImage',
            calls: ['Status 4'],
        });
        for (const answer of [new Error('timeout'), {}, { StatusMEM: { ProgramSize: 1 } }]) {
            expect(await install(URL, answer)).to.deep.equal({
                result: 'sendToTasmotaNotReachable',
                calls: ['Status 4'],
            });
        }
        const calls: string[] = [];
        const noop = (): void => undefined;
        expect(
            await installKnobFirmware({
                firmware: { knob: '', tasmota: '', url: URL },
                ip: undefined,
                command: async cmnd => Promise.resolve(calls.push(cmnd)),
                imageSize: async () => Promise.resolve(undefined),
                beforeInstall: async () => Promise.resolve(),
                log: { debug: noop, info: noop, warn: noop, error: noop },
            }),
        ).to.equal('sendToTasmotaNotReachable');
        expect(calls).to.deep.equal([]);
    });

    it('the partition must hold the image, without its size the one of the factory image is needed', async () => {
        const memory = (sum: number): unknown => ({ StatusMEM: { ProgramSize: 2000, Free: sum - 2000 } });
        // the usual 4 MB layout has 2880 KB, image 0.0.10 needs 2764 KB and the reserve
        for (const [space, size, ok] of [
            [2880, 2_829_680, true],
            [2772, 2_829_680, true],
            [2771, 2_829_680, false],
            [2880, 3_100_000, false],
            [3904, 4_000_000, false],
            [3904, undefined, true],
            [2880, undefined, false],
        ] as const) {
            const { result, calls } = await install(URL, memory(space), undefined, size);
            expect(result, `${space} KB, ${size} bytes`).to.equal(ok ? undefined : 'sendToKnobFactoryImage');
            expect(calls.length, `${space} KB, ${size} bytes`).to.equal(ok ? 3 : 1);
        }
    });

    it('reads the size of the image from the headers, never the one of a packed or an error page', () => {
        expect(parseImageSize(new Headers({ 'Content-Length': '2829680' }))).to.equal(2_829_680);
        for (const headers of [
            {},
            { 'Content-Length': 'x' },
            { 'Content-Length': '512' },
            { 'Content-Length': '2829680', 'Content-Encoding': 'gzip' },
        ]) {
            expect(parseImageSize(new Headers(Object.entries(headers))), JSON.stringify(headers)).to.equal(undefined);
        }
    });

    it('asks Tasmota like its own web page: the address stands directly behind http:// with a slash', () => {
        expect(knobRequestInit('192.168.1.26')).to.deep.equal({ headers: { Referer: 'http://192.168.1.26/' } });
        expect(knobRequestInit('nsknob:80')).to.deep.equal({ headers: { Referer: 'http://nsknob/' } });
    });

    it('reads the answers of Tasmota', () => {
        expect(parseProgramSpace({ StatusMEM: { ProgramSize: 2692, Free: 1212 } })).to.equal(3904);
        expect(parseProgramSpace(null)).to.equal(undefined);
        expect(parseFirmwareVersion({ StatusFWR: { Version: '16.1.0.1(nsknob)' } })).to.equal('16.1.0.1(nsknob)');
        expect(parseFirmwareVersion({ Command: 'Unknown' })).to.equal('');
    });

    it('setup: image and model must belong together', () => {
        expect(checkKnobSetup('knob', '16.1.0.1(nsknob)')).to.equal(undefined);
        expect(checkKnobSetup('knob', '16.1.0.1(tasmota32)')).to.equal('sendToKnobImageMissing');
        expect(checkKnobSetup('knob', '')).to.equal('sendToKnobImageMissing');
        for (const model of ['eu', 'us-p', undefined]) {
            expect(checkKnobSetup(model, '16.1.0.1(nsknob)')).to.equal('sendToKnobWrongModel');
            expect(checkKnobSetup(model, '15.3.0(tasmota32)')).to.equal(undefined);
            expect(checkKnobSetup(model, '')).to.equal(undefined);
        }
    });

    it('has a valid template for the ESP32-S3', () => {
        const template: unknown = JSON.parse(KNOB_TASMOTA_TEMPLATE);
        expect(template).to.include({ NAME: 'NSKnob', FLAG: 0, BASE: 1 });
        expect(template).to.have.property('GPIO').with.length(38);
    });

    it('recognizes a request for a knob by topic, ip or model', () => {
        const panels = [
            { topic: 'eu', ip: '10.0.0.1', model: 'eu' },
            { topic: 'knob', ip: '10.0.0.2', model: 'knob' },
            { topic: 'web', ip: '', model: 'knob' },
        ];
        expect(isKnobTarget({ topic: 'knob' }, panels)).to.equal(true);
        expect(isKnobTarget({ topic: 'eu' }, panels)).to.equal(false);
        expect(isKnobTarget({ tasmotaIP: '10.0.0.2' }, panels)).to.equal(true);
        expect(isKnobTarget({ tasmotaIP: '10.0.0.1' }, panels)).to.equal(false);
        // an empty field matches nothing
        expect(isKnobTarget({ topic: '', tasmotaIP: '' }, panels)).to.equal(false);
        // the row of the admin still says eu, the panel table knows better
        expect(isKnobTarget({ topic: 'knob', model: 'eu' }, panels)).to.equal(true);
        expect(isKnobTarget({ topic: 'x', model: 'knob' }, panels)).to.equal(true);
        expect(isKnobTarget(null, panels)).to.equal(false);
        expect(isKnobTarget({ topic: 'knob' }, undefined)).to.equal(false);
    });

    it('compares versions with four parts', () => {
        const texts = { update: 'up', downgrade: 'down' };
        const describeVersion = (a: string, b: string): string => describeKnobVersion(a, b, texts).text;
        expect(describeVersion('16.1.0.1(nsknob)', '16.1.0.1')).to.equal('v16.1.0.1');
        expect(describeVersion('16.1.0.1(nsknob)', '16.1.0.2')).to.equal('v16.1.0.1 (up: v16.1.0.2)');
        expect(describeVersion('16.1.0.1(nsknob)', '16.1.0')).to.equal('v16.1.0.1 (down: v16.1.0)');
        expect(describeVersion('0.0.9', '0.0.10')).to.equal('v0.0.9 (up: v0.0.10)');
        expect(describeVersion('0.0.9', '')).to.equal('v0.0.9');
        expect(describeKnobVersion('', '0.0.9', texts)).to.deep.equal({ text: '', differs: false });
    });
});
