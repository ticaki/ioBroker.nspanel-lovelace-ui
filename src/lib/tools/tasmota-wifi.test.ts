import { expect } from 'chai';
import { getWifiPowerSaveBacklog, isValidSleep, parseTasmotaWifiSleep, parseWifiPowerSave } from './tasmota-wifi';

// StatusLOG.SetOption of a real NSPanel (Tasmota 16.0.0) with SetOption127 0
const setOptionOn = [
    '00008009',
    '2805C80001000600003C5A0A192800000000',
    '00000080',
    '20206000',
    '00044000',
    '00000000',
];
// same device with SetOption127 1 (bit 13 of flag5 = 0x2000)
const setOptionOff = [
    '00008009',
    '2805C80001000600003C5A0A192800000000',
    '00000080',
    '20206000',
    '00046000',
    '00000000',
];

describe('lib/tools/tasmota-wifi', () => {
    describe('parseWifiPowerSave', () => {
        it('SetOption127 0 = power saving on', () => {
            expect(parseWifiPowerSave(setOptionOn)).to.equal(true);
        });
        it('SetOption127 1 = power saving off', () => {
            expect(parseWifiPowerSave(setOptionOff)).to.equal(false);
        });
        it('reads only bit 13 of the flag5 element', () => {
            expect(parseWifiPowerSave(['FFFFFFFF', '00', 'FFFFFFFF', 'FFFFFFFF', 'FFFFDFFF', 'FFFFFFFF'])).to.equal(
                true,
            );
            expect(parseWifiPowerSave(['0', '00', '0', '0', '2000', '0'])).to.equal(false);
            expect(parseWifiPowerSave(['0', '00', '0', '0', '2000'])).to.equal(false);
        });
        it('unknown for missing or broken data', () => {
            expect(parseWifiPowerSave(undefined)).to.equal(undefined);
            expect(parseWifiPowerSave('00044000')).to.equal(undefined);
            expect(parseWifiPowerSave(['0', '0', '0', '0'])).to.equal(undefined);
            expect(parseWifiPowerSave(['0', '0', '0', '0', 'xyz'])).to.equal(undefined);
            expect(parseWifiPowerSave(['0', '0', '0', '0', 8192])).to.equal(undefined);
            expect(parseWifiPowerSave(['0', '0', '0', '0', '123456789'])).to.equal(undefined);
        });
    });

    describe('parseTasmotaWifiSleep', () => {
        it('reads power saving and Sleep from Status 0', () => {
            expect(
                parseTasmotaWifiSleep({ StatusPRM: { Sleep: 50 }, StatusLOG: { SetOption: setOptionOff } }),
            ).to.deep.equal({ wifiPowerSave: false, sleep: 50 });
        });
        it('unknown parts stay undefined', () => {
            expect(parseTasmotaWifiSleep(null)).to.deep.equal({ wifiPowerSave: undefined, sleep: undefined });
            expect(parseTasmotaWifiSleep({ StatusPRM: { Sleep: 300 } })).to.deep.equal({
                wifiPowerSave: undefined,
                sleep: undefined,
            });
            expect(parseTasmotaWifiSleep({ StatusLOG: { SetOption: setOptionOn } })).to.deep.equal({
                wifiPowerSave: true,
                sleep: undefined,
            });
        });
    });

    describe('isValidSleep', () => {
        it('accepts 0–250 integers only', () => {
            expect(isValidSleep(0)).to.equal(true);
            expect(isValidSleep(50)).to.equal(true);
            expect(isValidSleep(250)).to.equal(true);
            expect(isValidSleep(251)).to.equal(false);
            expect(isValidSleep(-1)).to.equal(false);
            expect(isValidSleep(1.5)).to.equal(false);
            expect(isValidSleep('50')).to.equal(false);
        });
    });

    describe('getWifiPowerSaveBacklog', () => {
        it('sets SetOption127 and repeats the current Sleep value', () => {
            expect(getWifiPowerSaveBacklog(false, 50)).to.equal('SetOption127 1; Sleep 50');
            expect(getWifiPowerSaveBacklog(true, 50)).to.equal('SetOption127 0; Sleep 50');
            expect(getWifiPowerSaveBacklog(true, 0)).to.equal('SetOption127 0; Sleep 0');
        });
    });
});
