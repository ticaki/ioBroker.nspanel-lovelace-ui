/**
 * Firmware of the panel model `knob`: one Tasmota image that contains the driver of the display. There is no TFT, no
 * Berry driver and never the normal Tasmota image - its update is `OtaUrl <image>; Upgrade 1` in every case.
 */
import { isKnobModel, isKnobTasmotaVersion } from '../types/knob';

/** Keys of `json/version.json`: version of the knob firmware, its Tasmota base and the address of the OTA image */
const STABLE_KEYS = { knob: 'tft-knob', tasmota: 'tasmota-knob', url: 'tasmota-knob-url' } as const;
/** The beta values only count together: a version without its image would be a wrong hint */
const BETA_KEYS = { knob: 'tft-knob-beta', tasmota: 'tasmota-knob-beta', url: 'tasmota-knob-beta-url' } as const;

/** Tasmota cuts `OtaUrl` at TOPSZ (151 with the end character) */
const OTA_URL_MAX_LENGTH = 150;

/**
 * Space for the program when the size of the image is not known. The factory image brings a layout with 3904 KB, the
 * usual 4 MB layout of Tasmota has 2880 KB - the limit lies between them and tells the two apart. It is the safe side: an
 * image that does not fit leaves the device in safeboot, without a display.
 */
export const KNOB_MIN_PROGRAM_KB = 3800;
/** `Status 4` rounds both values down to KB, the rest is a small reserve */
const IMAGE_RESERVE_KB = 8;
/** smaller answers are no image (an error page with status 200): Tasmota alone has more than 1200 KB */
const IMAGE_MIN_BYTES = 1_000_000;

/** Tasmota template of the knob (GPIO of the ESP32-S3) - never the one of the NSPanel (ESP32) */
export const KNOB_TASMOTA_TEMPLATE =
    '{"NAME":"NSKnob","GPIO":[0,0,0,0,1,0,0,0,0,0,225,224,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0],"FLAG":0,"BASE":1}';

type VersionsJson = Record<string, unknown> | undefined | null;

/** The available firmware of the knob, every field '' if unknown */
export interface KnobFirmware {
    /** version of the knob firmware, takes the place of the TFT version */
    knob: string;
    /** version of the Tasmota base of the image */
    tasmota: string;
    /** address of the OTA image, '' = none that can be sent */
    url: string;
}

/** Why no update was sent, keys of the translations of the admin */
export type KnobUpdateError = 'sendToKnobNoImage' | 'sendToKnobFactoryImage' | 'sendToTasmotaNotReachable';

/**
 * The address ends up in a backlog: no separator, no blank and not longer than Tasmota keeps it.
 *
 * @param url address of the versions json
 * @returns the address, '' if it cannot be used
 */
function usableOtaUrl(url: unknown): string {
    return typeof url === 'string' && url.length <= OTA_URL_MAX_LENGTH && /^https?:\/\/[^\s;]+$/i.test(url) ? url : '';
}

/**
 * Reads the firmware of the knob from the versions json.
 *
 * @param json versions json
 * @param beta use the beta image if all three beta values are there
 * @returns the firmware
 */
export function getKnobFirmware(json: VersionsJson, beta: boolean): KnobFirmware {
    const read = (keys: { knob: string; tasmota: string; url: string }): KnobFirmware => {
        const text = (key: string): string => {
            const value = json?.[key];
            return typeof value === 'string' ? value.trim() : '';
        };
        return { knob: text(keys.knob), tasmota: text(keys.tasmota), url: usableOtaUrl(json?.[keys.url]) };
    };
    if (beta) {
        const firmware = read(BETA_KEYS);
        if (firmware.knob && firmware.tasmota && firmware.url) {
            return firmware;
        }
    }
    return read(STABLE_KEYS);
}

/**
 * @param url address of the image, checked by {@link getKnobFirmware}
 * @returns the commands of a backlog that install the image
 */
export function getKnobUpdateCommand(url: string): string {
    return `OtaUrl ${url}; Upgrade 1`;
}

/**
 * Tasmota answers commands over HTTP only to its own web page as long as `SetOption128` is 0, the default after
 * flashing since 15.4.0.2: without a `Referer` with its ip or host name directly after `http://` it closes the
 * connection without an answer (`HttpCheckPriviledgedAccess`, xdrv_01_9_webserver.ino). With the header the option can
 * stay as it is - it protects the device against requests of foreign web pages.
 *
 * @param address ip or host name of the device, a port is left out
 * @returns the options of the request
 */
export function knobRequestInit(address: string): { headers: { Referer: string } } {
    return { headers: { Referer: `http://${address.split(':')[0]}/` } };
}

/**
 * Size of the image from the answer to a `HEAD` request.
 *
 * @param headers headers of the answer
 * @returns size in bytes, undefined if the server does not tell it
 */
export function parseImageSize(headers: { get(name: string): string | null }): number | undefined {
    const length = headers.get('content-length');
    // a packed answer has another length than the image
    if (!length || !/^\d+$/.test(length) || !['', 'identity'].includes(headers.get('content-encoding') ?? '')) {
        return undefined;
    }
    return Number(length) >= IMAGE_MIN_BYTES ? Number(length) : undefined;
}

/**
 * Space for the program from the answer to `Status 4`.
 *
 * @param answer parsed json answer of `/cm`
 * @returns `ProgramSize` + `Free` in KB, undefined if the answer has none
 */
export function parseProgramSpace(answer: unknown): number | undefined {
    if (typeof answer !== 'object' || answer === null || !('StatusMEM' in answer)) {
        return undefined;
    }
    const mem = answer.StatusMEM;
    if (typeof mem !== 'object' || mem === null || !('ProgramSize' in mem) || !('Free' in mem)) {
        return undefined;
    }
    const sum = Number(mem.ProgramSize) + Number(mem.Free);
    return Number.isFinite(sum) ? sum : undefined;
}

/**
 * Firmware version from the answer to `Status 2`.
 *
 * @param answer parsed json answer of `/cm`
 * @returns the version, '' if the answer has none
 */
export function parseFirmwareVersion(answer: unknown): string {
    if (typeof answer !== 'object' || answer === null || !('StatusFWR' in answer)) {
        return '';
    }
    const fwr = answer.StatusFWR;
    return typeof fwr === 'object' && fwr !== null && 'Version' in fwr && typeof fwr.Version === 'string'
        ? fwr.Version
        : '';
}

/**
 * Checks before the setup of a panel that image and chosen model belong together: the setup of a knob would send its
 * GPIO template to an NSPanel and the other way round.
 *
 * @param model model chosen in the admin
 * @param version firmware version of the device, '' if unknown
 * @returns error key for the admin, undefined when the setup can go on
 */
export function checkKnobSetup(
    model: unknown,
    version: string,
): 'sendToKnobImageMissing' | 'sendToKnobWrongModel' | undefined {
    const knobImage = isKnobTasmotaVersion(version);
    if (isKnobModel(model)) {
        return knobImage ? undefined : 'sendToKnobImageMissing';
    }
    return knobImage ? 'sendToKnobWrongModel' : undefined;
}

/** The fields of a panel that tell a knob, see {@link isKnobTarget} */
interface KnobTargetPanel {
    topic?: string;
    ip?: string;
    model?: string;
}

/**
 * Whether a request of the admin is meant for a knob - by the panel table of the instance (topic or ip) or by the
 * model in the request. One hint is enough: a knob must never get the image, the TFT or the driver of an NSPanel.
 *
 * @param message message of the admin
 * @param panels panel table of the instance
 * @returns true for a knob
 */
export function isKnobTarget(message: unknown, panels: readonly KnobTargetPanel[] | undefined): boolean {
    if (typeof message !== 'object' || message === null) {
        return false;
    }
    if ('model' in message && isKnobModel(message.model)) {
        return true;
    }
    const topic = 'topic' in message ? message.topic : undefined;
    const ip = 'tasmotaIP' in message ? message.tasmotaIP : undefined;
    return (panels ?? []).some(
        p => p && isKnobModel(p.model) && ((!!topic && p.topic === topic) || (!!ip && p.ip === ip)),
    );
}

/** What {@link installKnobFirmware} needs from the adapter */
export interface KnobInstallOptions {
    /** the image to install, see {@link getKnobFirmware} */
    firmware: KnobFirmware;
    /** ip of the device, undefined if it is not known */
    ip: string | undefined;
    /** sends a Tasmota command to the device and gives back the parsed answer */
    command: (cmnd: string) => Promise<unknown>;
    /** size of the image in bytes without loading it, undefined if the server does not tell it */
    imageSize: (url: string) => Promise<number | undefined>;
    /** runs right before the image is requested */
    beforeInstall: () => Promise<void>;
    log: Pick<ioBroker.Logger, 'debug' | 'info' | 'warn' | 'error'>;
}

/**
 * Updates a knob with its own image. Nothing is sent without an address of the image or when the partition of the
 * device is too small for it (or its size is unknown).
 *
 * @param options image, device and what to call
 * @returns why nothing was installed, undefined = the device got the update command
 */
export async function installKnobFirmware(options: KnobInstallOptions): Promise<KnobUpdateError | undefined> {
    const { firmware, ip, command, log } = options;
    if (!firmware.url) {
        log.warn('NSKnob update: there is no image to install - nothing sent.');
        return 'sendToKnobNoImage';
    }
    if (!ip) {
        log.warn('NSKnob update: the ip of the device is not known - nothing sent.');
        return 'sendToTasmotaNotReachable';
    }
    let space: number | undefined;
    try {
        space = parseProgramSpace(await command('Status 4'));
    } catch (e: unknown) {
        log.debug(`NSKnob update: Status 4 of ${ip} failed: ${String(e)}`);
    }
    if (space === undefined) {
        log.warn(`NSKnob update: no answer to Status 4 from ${ip} - nothing sent.`);
        return 'sendToTasmotaNotReachable';
    }
    const size = await options.imageSize(firmware.url);
    if (size === undefined) {
        log.debug(`NSKnob update: size of the image unknown - the partition must have ${KNOB_MIN_PROGRAM_KB} KB.`);
    }
    const needed = size === undefined ? KNOB_MIN_PROGRAM_KB : Math.ceil(size / 1024) + IMAGE_RESERVE_KB;
    if (space < needed) {
        log.error(
            `NSKnob update: the program partition of ${ip} has only ${space} KB, the image needs ${needed} KB - nothing sent. Install the factory image once over USB.`,
        );
        return 'sendToKnobFactoryImage';
    }
    log.info(`NSKnob ${ip}: installing firmware ${firmware.knob} (Tasmota ${firmware.tasmota}) from ${firmware.url}`);
    await options.beforeInstall();
    await command(`Backlog ${getKnobUpdateCommand(firmware.url)}`);
    return undefined;
}

/** A Tasmota version with up to four parts, e.g. `16.1.0.1` of `16.1.0.1(nsknob)` */
const VERSION_PATTERN = /\d+\.\d+\.\d+(?:\.\d+)?/;

/**
 * Text and hint of a version for the maintenance tab. Up to four parts are compared, a missing part counts as 0.
 *
 * @param installed version of the device
 * @param online available version
 * @param texts translated words
 * @param texts.update "update available"
 * @param texts.downgrade "downgrade"
 * @returns `v<version>` with the available version behind it if it differs ('' = unknown), and whether it differs
 */
export function describeKnobVersion(
    installed: string | null | undefined,
    online: string | null | undefined,
    texts: { update: string; downgrade: string },
): { text: string; differs: boolean } {
    const current = VERSION_PATTERN.exec(installed ?? '')?.[0];
    if (!current) {
        return { text: '', differs: false };
    }
    const offered = VERSION_PATTERN.exec(online ?? '')?.[0];
    if (offered) {
        const a = offered.split('.').map(Number);
        const b = current.split('.').map(Number);
        for (let i = 0; i < 4; i++) {
            const diff = (a[i] ?? 0) - (b[i] ?? 0);
            if (diff !== 0) {
                return {
                    text: `v${current} (${diff > 0 ? texts.update : texts.downgrade}: v${offered})`,
                    differs: true,
                };
            }
        }
    }
    return { text: `v${current}`, differs: false };
}
