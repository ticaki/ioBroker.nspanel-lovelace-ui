/**
 * WiFi power saving (modem sleep) of Tasmota.
 *
 * Tasmota switches the WiFi modem sleep on as long as `Sleep` is above 0, unless `SetOption127 1`
 * (`wifi_no_sleep`) keeps the WiFi awake. `SetOption127` only takes effect after a restart or a
 * `Sleep` command (only `CmndSleep` calls `WiFiSetSleepMode()`), so the switch sends both.
 */

/**
 * Index of the element for SetOption114–145 (`flag5`) in `StatusLOG.SetOption` of `Status 0` / `Status 3`.
 * Order in Tasmota: flag (SO0–31), param (SO32–49), flag3 (SO50–81), flag4 (SO82–113), flag5 (SO114–145), flag6.
 */
const SETOPTION_FLAG5_INDEX = 4;

/** Number of the first option in `flag5`. */
const SETOPTION_FLAG5_FIRST = 114;

/**
 * Reads one of SetOption114–145 from `StatusLOG.SetOption`.
 *
 * @param setOption the array `StatusLOG.SetOption` (hex strings) from `Status 0` or `Status 3`
 * @param option number of the option
 * @returns true = 1, false = 0, undefined if the array is missing or does not look like Tasmota's
 */
export function readSetOptionFlag5(setOption: unknown, option: number): boolean | undefined {
    if (!Array.isArray(setOption) || setOption.length <= SETOPTION_FLAG5_INDEX) {
        return undefined;
    }
    const hex: unknown = setOption[SETOPTION_FLAG5_INDEX];
    if (typeof hex !== 'string' || !/^[0-9a-fA-F]{1,8}$/.test(hex)) {
        return undefined;
    }
    return ((parseInt(hex, 16) >>> (option - SETOPTION_FLAG5_FIRST)) & 1) === 1;
}

/**
 * Reads the WiFi power saving from `StatusLOG.SetOption`.
 *
 * @param setOption the array `StatusLOG.SetOption` (hex strings) from `Status 0` or `Status 3`
 * @returns true = power saving on (SetOption127 0, Tasmota default), false = off (SetOption127 1),
 *          undefined if the array is missing or does not look like Tasmota's
 */
export function parseWifiPowerSave(setOption: unknown): boolean | undefined {
    const noSleep = readSetOptionFlag5(setOption, 127);
    return noSleep === undefined ? undefined : !noSleep;
}

/** What the adapter needs from a `Status 0` answer for the WiFi power saving. */
export interface TasmotaWifiSleepInfo {
    /** WiFi power saving on, undefined = unknown */
    wifiPowerSave: boolean | undefined;
    /** stored `Sleep` value (0–250), undefined = unknown */
    sleep: number | undefined;
}

/**
 * Reads WiFi power saving and `Sleep` from a parsed `Status 0` answer.
 *
 * @param status parsed json of `Status 0` (http or `stat/STATUS0`)
 * @returns the values, unknown parts undefined
 */
export function parseTasmotaWifiSleep(status: unknown): TasmotaWifiSleepInfo {
    const result: TasmotaWifiSleepInfo = { wifiPowerSave: undefined, sleep: undefined };
    if (typeof status !== 'object' || status === null) {
        return result;
    }
    if ('StatusLOG' in status && typeof status.StatusLOG === 'object' && status.StatusLOG !== null) {
        const log = status.StatusLOG;
        if ('SetOption' in log) {
            result.wifiPowerSave = parseWifiPowerSave(log.SetOption);
        }
    }
    if ('StatusPRM' in status && typeof status.StatusPRM === 'object' && status.StatusPRM !== null) {
        const prm = status.StatusPRM;
        if ('Sleep' in prm && isValidSleep(prm.Sleep)) {
            result.sleep = prm.Sleep;
        }
    }
    return result;
}

/**
 * @param value value to check
 * @returns true for an integer Tasmota accepts for `Sleep` (0–250)
 */
export function isValidSleep(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 250;
}

/**
 * Payload for `<topic>/cmnd/Backlog` that switches the WiFi power saving and applies it at once. `Sleep` is
 * sent with the current value unchanged - only the `Sleep` command makes Tasmota apply the new SetOption127.
 *
 * @param powerSave true = power saving on (SetOption127 0), false = off (SetOption127 1)
 * @param sleep the current `Sleep` value of the device
 * @returns the backlog commands
 */
export function getWifiPowerSaveBacklog(powerSave: boolean, sleep: number): string {
    return `SetOption127 ${powerSave ? 0 : 1}; Sleep ${sleep}`;
}
