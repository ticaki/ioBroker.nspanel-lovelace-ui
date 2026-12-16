import { isVersionGreaterOrEqual } from '../const/tools';

/** Version and model the display reports with its startup event. */
export interface DisplayStartupInfo {
    /** TFT version of the display, e.g. `6.4.0` - empty if the TFT does not send one */
    version: string;
    /** model of the TFT, e.g. `eu`, `us-p`, `us-l` */
    model: string;
}

/** The TFT the adapter would flash. */
export interface TftFlashTarget {
    /** TFT version to flash, e.g. `6.4.0` */
    version: string;
    /** model of the TFT file, e.g. `eu` */
    model: string;
}

/** A version made of three numeric parts (major.minor.patch), anything after it is ignored. */
const VERSION_PATTERN = /^\d+\.\d+\.\d+/;

/**
 * Reads the startup event of the display from a Tasmota `tele/RESULT` message:
 * `{"CustomRecv":"event,startup,<protocol>,<model>,<version>"}` - the same fields the panel uses
 * (`convertToEvent`: `action` = model, `opt` = version).
 *
 * @param message payload of `tele/RESULT`
 * @returns model and version (version empty if the TFT sends none), null if it is no startup event
 */
export function parseDisplayStartup(message: string): DisplayStartupInfo | null {
    let payload: unknown;
    try {
        payload = JSON.parse(message);
    } catch {
        return null;
    }
    if (typeof payload !== 'object' || payload === null || !('CustomRecv' in payload)) {
        return null;
    }
    const recv = payload.CustomRecv;
    if (typeof recv !== 'string') {
        return null;
    }
    const parts = recv.split(',');
    if (parts[0] !== 'event' || parts[1] !== 'startup') {
        return null;
    }
    return { model: (parts[3] ?? '').trim(), version: (parts[4] ?? '').trim() };
}

/**
 * Decides whether the TFT is flashed: only upwards, never downwards. No flash only if the display
 * reports the target model and a version equal to or newer than the target.
 *
 * @param display what the display reported, null without an answer (e.g. original Sonoff TFT)
 * @param target the TFT the adapter would flash
 * @returns true: flash, false: the display already runs this version or a newer one
 */
export function shouldFlashTft(display: DisplayStartupInfo | null, target: TftFlashTarget): boolean {
    if (!display || display.model !== target.model) {
        return true;
    }
    if (!VERSION_PATTERN.test(display.version) || !VERSION_PATTERN.test(target.version)) {
        return true;
    }
    return !isVersionGreaterOrEqual(display.version, target.version);
}
