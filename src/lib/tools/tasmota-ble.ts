/**
 * Panels with the Tasmota image that contains the Bluetooth collector. It reports its version as
 * `16.1.0.1(nspanel-ble)`: name of the image in the brackets, version with four parts.
 */
import { getTasmotaVersionFromJson } from '../const/tools';

/** Key of `json/version.json`: version of the image with Bluetooth, optional */
const BLE_VERSION_KEY = 'tasmota-ble';
/** Key of `json/version.json`: full address of the .bin with Bluetooth, optional */
const BLE_URL_KEY = 'tasmota-ble-url';

/** Longest pause the driver accepts; it ends by itself if the command to go on gets lost */
const BLE_PAUSE_MAX_SECONDS = 1800;

/** Lets the Bluetooth scan go on at once */
export const BLE_RESUME_COMMAND = 'NluiBlePause';
export const BLE_RESUME_PAYLOAD = '0';

type VersionsJson = Record<string, unknown> | undefined | null;

/**
 * Does this version belong to the image with Bluetooth?
 *
 * @param version firmware version as reported by Tasmota, empty or undefined if not known yet
 * @returns true if the brackets contain `nspanel-ble`, whatever its case
 */
export function isBleImageVersion(version: string | undefined): boolean {
    return !!version && /\([^)]*\bnspanel-ble\b[^)]*\)/i.test(version);
}

/**
 * The number at the start of a Tasmota version.
 *
 * @param version e.g. `16.1.0.1(nspanel-ble)`
 * @returns three or four parts, e.g. `16.1.0.1`, otherwise ''
 */
export function parseTasmotaVersion(version: string): string {
    return /^\d+\.\d+\.\d+(?:\.\d+)?/.exec(version.trim())?.[0] ?? '';
}

/**
 * Compares two versions with up to four parts, a missing part counts as 0.
 *
 * @param a version, digits and dots only
 * @param b version, digits and dots only
 * @returns 1 if a is newer, -1 if b is newer, 0 if equal
 */
export function compareTasmotaVersion(a: string, b: string): number {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 4; i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) {
            return diff > 0 ? 1 : -1;
        }
    }
    return 0;
}

/**
 * @param json versions json
 * @returns version of the image with Bluetooth, '' if there is none
 */
export function getBleVersionFromJson(json: VersionsJson): string {
    const version = json?.[BLE_VERSION_KEY];
    return typeof version === 'string' ? parseTasmotaVersion(version) : '';
}

/**
 * The address ends up in a backlog, so it must not contain a separator.
 *
 * @param json versions json
 * @returns address of the image with Bluetooth, '' if there is none or it is not usable
 */
export function getBleUrlFromJson(json: VersionsJson): string {
    const url = json?.[BLE_URL_KEY];
    return typeof url === 'string' && /^https?:\/\/[^\s;]+$/i.test(url) ? url : '';
}

/**
 * The online version that belongs to the image of the panel.
 *
 * @param firmware firmware version as reported by Tasmota, empty if not known yet
 * @param online the available versions
 * @param online.tasmota normal Tasmota
 * @param online.ble image with Bluetooth, '' if there is none
 * @returns the version to compare with, '' if there is none
 */
export function selectTasmotaOnlineVersion(
    firmware: string | undefined,
    online: { tasmota: string; ble: string },
): string {
    return isBleImageVersion(firmware) ? online.ble : online.tasmota;
}

export type TasmotaVersionInfo = {
    /** text for the admin, '' if the version is unknown */
    text: string;
    /** `newer`/`older`: the online version compared to the one of the panel */
    hint: 'newer' | 'older' | 'none';
};

/**
 * Text with the Tasmota version for the maintenance tab, with a hint if another version is offered.
 *
 * @param firmware firmware version as reported by Tasmota
 * @param online online version that belongs to the image, see {@link selectTasmotaOnlineVersion}
 * @param texts translated words
 * @param texts.update "update available"
 * @param texts.downgrade "downgrade"
 * @returns text and hint
 */
export function describeTasmotaVersion(
    firmware: string | undefined,
    online: string | undefined,
    texts: { update: string; downgrade: string },
): TasmotaVersionInfo {
    const ble = isBleImageVersion(firmware);
    // the normal image is shown and compared with three parts
    const parse = (version: string | undefined): string =>
        ble ? parseTasmotaVersion(version ?? '') : (/\d+\.\d+\.\d+/.exec(version ?? '')?.[0] ?? '');

    const current = parse(firmware);
    if (!current) {
        return { text: '', hint: 'none' };
    }
    const text = `v${current}${ble ? ' (BLE)' : ''}`;
    const offered = parse(online);
    const cmp = offered ? compareTasmotaVersion(offered, current) : 0;
    if (cmp === 0) {
        return { text, hint: 'none' };
    }
    return cmp > 0
        ? { text: `${text} (${texts.update}: v${offered})`, hint: 'newer' }
        : { text: `${text} (${texts.downgrade}: v${offered})`, hint: 'older' };
}

/**
 * Backlog that updates Tasmota. A panel with Bluetooth only ever gets the image with Bluetooth.
 *
 * @param firmware firmware version of the panel, empty if not known
 * @param json versions json
 * @param language language of the normal image
 * @param beta prefer the beta version of the normal image
 * @returns the backlog or why there is none
 */
export function getTasmotaUpdateBacklog(
    firmware: string | undefined,
    json: VersionsJson,
    language: string,
    beta: boolean,
): { cmnd: string } | { error: 'tasmotaBleNoUpdate' | 'noVersion' } {
    if (isBleImageVersion(firmware)) {
        const url = getBleUrlFromJson(json);
        return url ? { cmnd: `OtaUrl ${url}; Upgrade 1` } : { error: 'tasmotaBleNoUpdate' };
    }
    const version = getTasmotaVersionFromJson(json, beta);
    return version
        ? {
              cmnd: `OtaUrl http://ota.tasmota.com/tasmota32/release-${version}/tasmota32-${language.toUpperCase()}.bin; Upgrade 1`,
          }
        : { error: 'noVersion' };
}

/**
 * Stops the Bluetooth scan before a TFT flash, in the same backlog.
 *
 * @param flash the flash command with its address, e.g. `FlashNextionAdv0 http://…`
 * @param ble the panel runs the image with Bluetooth
 * @returns the backlog, unchanged without Bluetooth
 */
export function getTftFlashBacklog(flash: string, ble: boolean): string {
    return ble ? `NluiBlePause ${BLE_PAUSE_MAX_SECONDS}; ${flash}` : flash;
}

/**
 * Payloads for `<topic>/cmnd/Backlog` that start a TFT flash, sent 100 ms apart. The empty one clears the
 * backlog of Tasmota. With Bluetooth it is left out: the flash is the second command there and waits
 * 200 ms (SetOption34), so it would be cleared before it starts.
 *
 * @param flash the flash command with its address
 * @param ble the panel runs the image with Bluetooth
 * @returns the payloads in this order
 */
export function getTftFlashPayloads(flash: string, ble: boolean): string[] {
    const backlog = getTftFlashBacklog(flash, ble);
    return ble ? [backlog] : [backlog, ''];
}

/**
 * Reads the firmware version from the answer to `Status 2`.
 *
 * @param answer parsed json answer of `/cm`
 * @returns the version, '' if the answer has none
 */
export function parseStatusFirmwareVersion(answer: unknown): string {
    if (typeof answer !== 'object' || answer === null || !('StatusFWR' in answer)) {
        return '';
    }
    const fwr = answer.StatusFWR;
    return typeof fwr === 'object' && fwr !== null && 'Version' in fwr && typeof fwr.Version === 'string'
        ? fwr.Version
        : '';
}
