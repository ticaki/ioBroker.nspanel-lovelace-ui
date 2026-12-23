/**
 * The adapter sets `info.nspanel.firmwareUpdate` to 0 before it sends a TFT flash (onMqttConnect then
 * restarts no panel in the middle of a flash). A startup event of the display means its normal firmware
 * runs again, so a flash that never started must not leave the value below 100.
 * Panel.HandleIncomingMessage with a bare Panel prototype, ended by the model check (clone: missing start page).
 */
import { expect } from 'chai';
import { Panel } from './panel';
import type * as Types from '../types/types';

const FW_DP = 'panels.A0.info.nspanel.firmwareUpdate';

function setup(
    firmwareUpdate: number | undefined,
    clone = false,
    firmwareversion = '',
): { panel: Panel; writes: Array<[string, unknown]>; removed: string[]; sent: Array<[string, string]> } {
    const sent: Array<[string, string]> = [];
    const writes: Array<[string, unknown]> = [];
    const removed: string[] = [];
    const noop = (): void => undefined;
    const panel = Object.create(Panel.prototype) as Panel;
    Object.assign(panel, {
        name: 'A0',
        topic: 'nspanel/A0',
        _isOnline: true,
        _initDone: true,
        blockStartup: null,
        screenSaver: {},
        panelSend: { onStartupAccepted: noop },
        options: clone ? { kind: 'web', sourceTopic: 'nspanel/A0' } : { kind: 'nspanel' },
        info: { nspanel: { model: 'eu' }, tasmota: { safeboot: false, firmwareversion } },
        sendToTasmota: (topic: string, payload: string): void => void sent.push([topic, payload]),
        resetDisplayDiagnosis: noop,
        setSafeboot: (): boolean => false,
        setStatus: async (): Promise<void> => Promise.resolve(),
        // a web clone passes the model check and stops at the missing start page
        writeInfo: async (): Promise<void> => Promise.resolve(),
        sendDimmode: noop,
        navigation: { resetPosition: noop, getCurrentMainPage: (): undefined => undefined },
        controller: {
            removePanel: async (): Promise<void> => {
                removed.push('A0');
                return Promise.resolve();
            },
        },
        library: {
            readdb: (dp: string): { val: number } | undefined =>
                dp === FW_DP && firmwareUpdate !== undefined ? { val: firmwareUpdate } : undefined,
            writedp: async (dp: string, val: unknown): Promise<void> => {
                writes.push([dp, val]);
                return Promise.resolve();
            },
        },
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        adapter: {
            config: { debugLogMqtt: false },
            unload: false,
            setTimeout: (): number => 1,
            clearTimeout: noop,
        },
    });
    return { panel, writes, removed, sent };
}

/**
 * A startup event with another model than configured, so the handler stops after the model check.
 *
 * @param panel the panel
 * @returns the event
 */
function startup(panel: Panel): Types.IncomingEvent {
    const result = (panel as any).convertToEvent(
        JSON.stringify({ CustomRecv: 'event,startup,61,us-p' }),
    ) as Types.IncomingEvent | null;
    expect(result).to.not.equal(null);
    return result!;
}

describe('lib/controller/panel - firmwareUpdate after startup', () => {
    it('sets a value below 100 back to 100 (flash never started)', async () => {
        const { panel, writes, removed } = setup(0);
        await panel.HandleIncomingMessage(startup(panel));
        expect(removed).to.deep.equal(['A0']);
        expect(writes).to.deep.equal([[FW_DP, 100]]);
    });

    it('leaves 100 and a missing state alone', async () => {
        for (const value of [100, undefined]) {
            const { panel, writes } = setup(value);
            await panel.HandleIncomingMessage(startup(panel));
            expect(writes, String(value)).to.deep.equal([]);
        }
    });

    it('a web clone does not touch the state of its hardware panel', async () => {
        const { panel, writes } = setup(0, true);
        await panel.HandleIncomingMessage(startup(panel));
        expect(writes).to.deep.equal([]);
    });
});

describe('lib/controller/panel - Tasmota image with Bluetooth', () => {
    const BLE = '16.1.0.1(nspanel-ble)';
    const NORMAL = '15.3.0(release-nspanel)';
    const RESUME = [['nspanel/A0/cmnd/NluiBlePause', '0']];

    it('scan goes on after an aborted flash, only with Bluetooth', async () => {
        for (const [value, version, expected] of [
            [0, BLE, RESUME],
            [100, BLE, []],
            [0, NORMAL, []],
            [0, '', []],
        ] as const) {
            const { panel, sent } = setup(value, false, version);
            await panel.HandleIncomingMessage(startup(panel));
            expect(sent, `${value} ${version}`).to.deep.equal(expected);
        }
    });

    it('version unknown at the startup event: scan goes on with the next STATUS0, once, only with Bluetooth', async () => {
        for (const [version, expected] of [
            [BLE, RESUME],
            [NORMAL, []],
        ] as const) {
            const { panel, sent } = setup(0);
            Object.assign(panel.controller, {
                globalPanelInfo: { availableTasmotaFirmwareVersion: '', availableTasmotaBleVersion: '' },
            });
            await panel.HandleIncomingMessage(startup(panel));
            expect(sent).to.deep.equal([]);
            (panel as any).setFirmwareVersion(version);
            expect(sent, version).to.deep.equal(expected);
            // expired, also if the panel gets the image with Bluetooth later
            (panel as any).setFirmwareVersion(BLE);
            expect(sent, version).to.deep.equal(expected);
        }
    });

    it('version unknown, no aborted flash or a new one running: STATUS0 does not touch the scan', async () => {
        for (const value of [100, 0]) {
            const { panel, sent } = setup(value);
            Object.assign(panel.controller, {
                globalPanelInfo: { availableTasmotaFirmwareVersion: '', availableTasmotaBleVersion: '' },
            });
            await panel.HandleIncomingMessage(startup(panel));
            if (value === 0) {
                await (panel as any).handleFlashing('1');
            }
            (panel as any).setFirmwareVersion(BLE);
            expect(sent, String(value)).to.deep.equal([]);
        }
    });

    it('scan goes on after "Flashing: done", not during the flash', async () => {
        for (const [complete, version, expected] of [
            ['done', BLE, RESUME],
            ['50', BLE, []],
            ['done', NORMAL, []],
        ] as const) {
            const { panel, sent, writes } = setup(0, false, version);
            Object.assign(panel, { _isOnline: false });
            await (panel as any).handleFlashing(complete);
            expect(sent, `${complete} ${version}`).to.deep.equal(expected);
            expect(writes).to.deep.equal([[FW_DP, complete === 'done' ? 100 : complete]]);
        }
    });

    it('online version fits the image, whatever is known first', () => {
        const { panel } = setup(100);
        const online = { availableTasmotaFirmwareVersion: '', availableTasmotaBleVersion: '' };
        Object.assign(panel.controller, { globalPanelInfo: online });
        const update = (): string => {
            panel.updateTasmotaOnlineVersion();
            return panel.info.tasmota.onlineVersion;
        };
        // versions first, firmware later
        online.availableTasmotaFirmwareVersion = '15.3.0';
        expect(update()).to.equal('15.3.0');
        panel.info.tasmota.firmwareversion = BLE;
        expect(panel.hasBleImage).to.equal(true);
        expect(update()).to.equal('');
        // firmware first, versions later
        online.availableTasmotaBleVersion = '16.1.0.2';
        expect(update()).to.equal('16.1.0.2');
        panel.info.tasmota.firmwareversion = NORMAL;
        expect(update()).to.equal('15.3.0');
    });
});
