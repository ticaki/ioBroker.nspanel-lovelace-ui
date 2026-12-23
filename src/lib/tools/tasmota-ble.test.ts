import { expect } from 'chai';
import {
    compareTasmotaVersion,
    describeTasmotaVersion,
    getBleUrlFromJson,
    getBleVersionFromJson,
    getTasmotaUpdateBacklog,
    getTftFlashBacklog,
    getTftFlashPayloads,
    isBleImageVersion,
    parseStatusFirmwareVersion,
    parseTasmotaVersion,
    selectTasmotaOnlineVersion,
} from './tasmota-ble';

const BLE = '16.1.0.1(nspanel-ble)';
const NORMAL = '15.3.0(release-nspanel)';
const FLASH = 'FlashNextionAdv0 http://host/nspanel-v6.3.0.tft';
const TEXTS = { update: 'Update', downgrade: 'Downgrade' };

describe('lib/tools/tasmota-ble', () => {
    it('isBleImageVersion: only with nspanel-ble in the brackets', () => {
        for (const v of [BLE, '16.1.0.1(NSPanel-BLE)', '16.1.0(release-nspanel-ble)']) {
            expect(isBleImageVersion(v), v).to.equal(true);
        }
        for (const v of [NORMAL, '13.3.0.2(safeboot)', '16.1.0.1 nspanel-ble', '16.1.0(nspanel-blex)', '', undefined]) {
            expect(isBleImageVersion(v), String(v)).to.equal(false);
        }
    });

    it('parseTasmotaVersion: three or four parts at the start', () => {
        expect(parseTasmotaVersion(BLE)).to.equal('16.1.0.1');
        expect(parseTasmotaVersion(NORMAL)).to.equal('15.3.0');
        for (const v of ['', '16.1', 'v16.1.0', '(nspanel-ble)']) {
            expect(parseTasmotaVersion(v), v).to.equal('');
        }
    });

    it('compareTasmotaVersion: numeric, missing fourth part is 0', () => {
        expect(compareTasmotaVersion('16.1.0.1', '16.1.0')).to.equal(1);
        expect(compareTasmotaVersion('16.1.0', '16.1.0.1')).to.equal(-1);
        expect(compareTasmotaVersion('16.1.0', '16.1.0.0')).to.equal(0);
        expect(compareTasmotaVersion('16.10.0', '16.9.0.5')).to.equal(1);
        expect(compareTasmotaVersion('15.3.0.9', '16.0.0')).to.equal(-1);
    });

    it('reads the optional keys of the versions json', () => {
        expect(getBleVersionFromJson({ 'tasmota-ble': ' 16.1.0.2 ' })).to.equal('16.1.0.2');
        for (const json of [
            undefined,
            null,
            {},
            { tasmota: '15.3.0' },
            { 'tasmota-ble': 16 },
            { 'tasmota-ble': 'x' },
        ]) {
            expect(getBleVersionFromJson(json), JSON.stringify(json)).to.equal('');
        }
        for (const url of ['http://h/a.bin', 'https://h:81/a-b.bin?x=1']) {
            expect(getBleUrlFromJson({ 'tasmota-ble-url': url })).to.equal(url);
        }
        for (const url of [
            '',
            'ftp://h/a.bin',
            'h/a.bin',
            'http://h/a b.bin',
            'http://h/a.bin;Reset 1',
            'http://',
            5,
        ]) {
            expect(getBleUrlFromJson({ 'tasmota-ble-url': url }), String(url)).to.equal('');
        }
        expect(getBleUrlFromJson(undefined)).to.equal('');
    });

    it('selectTasmotaOnlineVersion: never the normal version for a panel with Bluetooth', () => {
        expect(selectTasmotaOnlineVersion(BLE, { tasmota: '15.3.0', ble: '' })).to.equal('');
        expect(selectTasmotaOnlineVersion(BLE, { tasmota: '15.3.0', ble: '16.1.0.2' })).to.equal('16.1.0.2');
        for (const v of [NORMAL, '', undefined]) {
            expect(selectTasmotaOnlineVersion(v, { tasmota: '15.3.0', ble: '16.1.0.2' })).to.equal('15.3.0');
        }
    });

    describe('describeTasmotaVersion', () => {
        it('with Bluetooth', () => {
            const text = 'v16.1.0.1 (BLE)';
            expect(describeTasmotaVersion(BLE, '', TEXTS)).to.deep.equal({ text, hint: 'none' });
            expect(describeTasmotaVersion(BLE, '16.1.0.1', TEXTS)).to.deep.equal({ text, hint: 'none' });
            expect(describeTasmotaVersion(BLE, '16.1.0.2', TEXTS)).to.deep.equal({
                text: `${text} (Update: v16.1.0.2)`,
                hint: 'newer',
            });
            expect(describeTasmotaVersion(BLE, '16.1.0', TEXTS)).to.deep.equal({
                text: `${text} (Downgrade: v16.1.0)`,
                hint: 'older',
            });
        });

        it('without Bluetooth as before: three parts only', () => {
            const cases: [string | undefined, string | undefined, string, string][] = [
                [NORMAL, '15.3.0', 'v15.3.0', 'none'],
                [NORMAL, '', 'v15.3.0', 'none'],
                [NORMAL, undefined, 'v15.3.0', 'none'],
                [NORMAL, '16.0.0', 'v15.3.0 (Update: v16.0.0)', 'newer'],
                [NORMAL, '15.2.9', 'v15.3.0 (Downgrade: v15.2.9)', 'older'],
                ['15.3.0.2(nspanel)', '15.3.0', 'v15.3.0', 'none'],
                ['', '15.3.0', '', 'none'],
                [undefined, '15.3.0', '', 'none'],
            ];
            for (const [firmware, online, text, hint] of cases) {
                expect(describeTasmotaVersion(firmware, online, TEXTS)).to.deep.equal({ text, hint });
            }
        });
    });

    it('getTasmotaUpdateBacklog: a panel with Bluetooth never gets the normal image', () => {
        const json = { tasmota: '15.3.0', 'tasmota-beta': '16.0.0' };
        const url = 'https://h/ble.bin';
        for (const v of [NORMAL, '', undefined]) {
            expect(getTasmotaUpdateBacklog(v, { ...json, 'tasmota-ble-url': url }, 'de', false)).to.deep.equal({
                cmnd: 'OtaUrl http://ota.tasmota.com/tasmota32/release-15.3.0/tasmota32-DE.bin; Upgrade 1',
            });
        }
        expect(getTasmotaUpdateBacklog(NORMAL, json, 'en', true)).to.deep.equal({
            cmnd: 'OtaUrl http://ota.tasmota.com/tasmota32/release-16.0.0/tasmota32-EN.bin; Upgrade 1',
        });
        expect(getTasmotaUpdateBacklog(NORMAL, undefined, 'en', true)).to.deep.equal({ error: 'noVersion' });
        expect(getTasmotaUpdateBacklog(BLE, { ...json, 'tasmota-ble-url': url }, 'de', false)).to.deep.equal({
            cmnd: `OtaUrl ${url}; Upgrade 1`,
        });
        for (const j of [undefined, json, { ...json, 'tasmota-ble-url': 'http://h/a.bin; Reset 1' }]) {
            expect(getTasmotaUpdateBacklog(BLE, j, 'de', false)).to.deep.equal({ error: 'tasmotaBleNoUpdate' });
        }
    });

    it('TFT flash: pause only with Bluetooth and then without the clearing empty backlog', () => {
        expect(getTftFlashBacklog(FLASH, false)).to.equal(FLASH);
        expect(getTftFlashBacklog(FLASH, true)).to.equal(`NluiBlePause 1800; ${FLASH}`);
        expect(getTftFlashPayloads(FLASH, false)).to.deep.equal([FLASH, '']);
        expect(getTftFlashPayloads(FLASH, true)).to.deep.equal([`NluiBlePause 1800; ${FLASH}`]);
    });

    it('parseStatusFirmwareVersion', () => {
        expect(parseStatusFirmwareVersion({ StatusFWR: { Version: BLE } })).to.equal(BLE);
        for (const a of [undefined, null, 'x', {}, { StatusFWR: null }, { StatusFWR: { Version: 1 } }]) {
            expect(parseStatusFirmwareVersion(a), JSON.stringify(a)).to.equal('');
        }
    });
});
