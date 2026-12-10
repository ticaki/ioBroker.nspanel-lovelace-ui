/**
 * Berry driver version (`GetDriverVersion` → `{"nlui_driver_version":"<v>"}`).
 *
 * - positive integer: driver generation of a real NSPanel (9, 10, 11, ...)
 * - negative integer: emulator (Tasmota + Nextion simulator); the absolute value is the driver
 *   generation whose feature set the emulator offers (-1 = old emulator, -12 = generation 12)
 * - 0 / NaN: unknown
 */

/**
 * Parses the reported driver version. Tasmota sends it as string, older code as number.
 *
 * @param v - raw value of `nlui_driver_version`
 * @returns the integer version, 0 if it is missing or not a number
 */
export function parseDriverVersion(v: unknown): number {
    if (typeof v === 'number') {
        return Number.isFinite(v) ? Math.trunc(v) : 0;
    }
    if (typeof v === 'string') {
        const n = parseInt(v, 10);
        return Number.isFinite(n) ? n : 0;
    }
    return 0;
}

/**
 * true if the driver version belongs to the emulator (negative number).
 *
 * @param v - driver version (number or raw string)
 * @returns true for an emulator
 */
export function isEmulatorDriverVersion(v: unknown): boolean {
    return parseDriverVersion(v) < 0;
}

/**
 * Driver generation regardless of panel or emulator (absolute value).
 *
 * @param v - driver version (number or raw string)
 * @returns the generation, 0 if unknown
 */
export function driverGeneration(v: unknown): number {
    return Math.abs(parseDriverVersion(v));
}

/**
 * First driver generation with the display watchdog in Berry: every `CustomSend` sets a deadline of
 * 140 s, when it runs out the driver sends `pageType~pageStartup` itself. From this generation on the
 * adapter no longer puts the watchdog (`ON CustomSend DO RuleTimer3 140 ...`) into Rule3.
 */
export const BERRY_DRIVER_WATCHDOG = 13;

/**
 * true if the driver has the display watchdog itself (generation {@link BERRY_DRIVER_WATCHDOG} or newer,
 * panel or emulator). Unknown versions (0) return false, so the adapter keeps the watchdog rule.
 *
 * @param v - driver version (number or raw string)
 * @returns true if the Rule3 watchdog is not needed
 */
export function hasBerryWatchdog(v: unknown): boolean {
    return driverGeneration(v) >= BERRY_DRIVER_WATCHDOG;
}

/** Rule3 commands for one panel, sent in this order. */
export interface Rule3Commands {
    /** payload of `cmnd/Rule3` that sets the rule text (`""` clears it) */
    rule: string;
    /** payload of `cmnd/Rule3` that turns the rule set on (`1`) or off (`0`) */
    enable: '0' | '1';
}

/**
 * Builds the Rule3 of a panel: the display watchdog (only for drivers older than
 * {@link BERRY_DRIVER_WATCHDOG} or unknown) and the detach rules of the hardware buttons.
 * Without any rule the rule set is cleared and turned off.
 *
 * @param topic - MQTT topic of the panel (without /cmnd)
 * @param detach - detached hardware buttons
 * @param detach.left - button 1 is detached
 * @param detach.right - button 2 is detached
 * @param berryWatchdog - true if the Berry driver has the watchdog itself
 * @returns the payloads for `cmnd/Rule3`
 */
export function buildRule3(
    topic: string,
    detach: { left: boolean; right: boolean },
    berryWatchdog: boolean,
): Rule3Commands {
    const parts: string[] = [];
    if (!berryWatchdog) {
        parts.push('ON CustomSend DO RuleTimer3 140 ENDON ON Rules#Timer=3 DO CustomSend pageType~pageStartup ENDON');
    }
    if (detach.left) {
        parts.push(`ON Button1#state do Publish ${topic}/tele/RESULT {"CustomRecv":"event,button1"} ENDON`);
    }
    if (detach.right) {
        parts.push(`ON Button2#state do Publish ${topic}/tele/RESULT {"CustomRecv":"event,button2"} ENDON`);
    }
    if (parts.length === 0) {
        return { rule: '""', enable: '0' };
    }
    return { rule: parts.join(' '), enable: '1' };
}
