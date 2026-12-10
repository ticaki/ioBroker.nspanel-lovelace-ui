import { expect } from 'chai';
import { BERRY_DRIVER_CRC_PREFIX } from '../controller/panel-message';
import {
    buildRule3,
    driverGeneration,
    hasBerryWatchdog,
    isEmulatorDriverVersion,
    parseDriverVersion,
} from './berry-driver';

describe('lib/const/berry-driver', () => {
    it('parseDriverVersion: string and number, unknown becomes 0', () => {
        expect(parseDriverVersion('-1')).to.equal(-1);
        expect(parseDriverVersion('-12')).to.equal(-12);
        expect(parseDriverVersion('11')).to.equal(11);
        expect(parseDriverVersion(12)).to.equal(12);
        expect(parseDriverVersion(-1)).to.equal(-1);
        expect(parseDriverVersion(undefined)).to.equal(0);
        expect(parseDriverVersion('abc')).to.equal(0);
        expect(parseDriverVersion(NaN)).to.equal(0);
    });
    it('isEmulatorDriverVersion: every negative version is an emulator', () => {
        expect(isEmulatorDriverVersion(-1)).to.equal(true);
        expect(isEmulatorDriverVersion('-1')).to.equal(true);
        expect(isEmulatorDriverVersion(-12)).to.equal(true);
        expect(isEmulatorDriverVersion('-12')).to.equal(true);
        expect(isEmulatorDriverVersion(-13)).to.equal(true);
        expect(isEmulatorDriverVersion('-13')).to.equal(true);
        expect(isEmulatorDriverVersion('13')).to.equal(false);
        expect(isEmulatorDriverVersion(12)).to.equal(false);
        expect(isEmulatorDriverVersion('11')).to.equal(false);
        expect(isEmulatorDriverVersion(0)).to.equal(false);
        expect(isEmulatorDriverVersion(undefined)).to.equal(false);
    });
    it('driverGeneration: absolute value', () => {
        expect(driverGeneration(-1)).to.equal(1);
        expect(driverGeneration('-12')).to.equal(12);
        expect(driverGeneration(12)).to.equal(12);
        expect(driverGeneration('-13')).to.equal(13);
        expect(driverGeneration('13')).to.equal(13);
        expect(driverGeneration(0)).to.equal(0);
        expect(driverGeneration(undefined)).to.equal(0);
    });
    it('generation 13 (driver and emulator) gets the precomputed crc like 12', () => {
        expect(driverGeneration('13') >= BERRY_DRIVER_CRC_PREFIX).to.equal(true);
        expect(driverGeneration('-13') >= BERRY_DRIVER_CRC_PREFIX).to.equal(true);
    });
    it('hasBerryWatchdog: generation 13+ (driver and emulator), not 12, not unknown', () => {
        expect(hasBerryWatchdog(13)).to.equal(true);
        expect(hasBerryWatchdog('-13')).to.equal(true);
        expect(hasBerryWatchdog(14)).to.equal(true);
        expect(hasBerryWatchdog(12)).to.equal(false);
        expect(hasBerryWatchdog('-12')).to.equal(false);
        expect(hasBerryWatchdog(-1)).to.equal(false);
        expect(hasBerryWatchdog(0)).to.equal(false);
        expect(hasBerryWatchdog(undefined)).to.equal(false);
    });
    describe('buildRule3', () => {
        const topic = 'nspanel/test';
        const watchdog =
            'ON CustomSend DO RuleTimer3 140 ENDON ON Rules#Timer=3 DO CustomSend pageType~pageStartup ENDON';
        const left = 'ON Button1#state do Publish nspanel/test/tele/RESULT {"CustomRecv":"event,button1"} ENDON';
        const right = 'ON Button2#state do Publish nspanel/test/tele/RESULT {"CustomRecv":"event,button2"} ENDON';

        it('driver < 13 or unknown: watchdog rule as before', () => {
            expect(buildRule3(topic, { left: false, right: false }, false)).to.deep.equal({
                rule: watchdog,
                enable: '1',
            });
            expect(buildRule3(topic, { left: true, right: true }, false)).to.deep.equal({
                rule: `${watchdog} ${left} ${right}`,
                enable: '1',
            });
        });
        it('driver 13+ with detach: only the detach rules', () => {
            expect(buildRule3(topic, { left: true, right: false }, true)).to.deep.equal({ rule: left, enable: '1' });
            expect(buildRule3(topic, { left: false, right: true }, true)).to.deep.equal({ rule: right, enable: '1' });
            expect(buildRule3(topic, { left: true, right: true }, true)).to.deep.equal({
                rule: `${left} ${right}`,
                enable: '1',
            });
        });
        it('driver 13+ without detach: rule cleared and off', () => {
            expect(buildRule3(topic, { left: false, right: false }, true)).to.deep.equal({ rule: '""', enable: '0' });
        });
    });
});
