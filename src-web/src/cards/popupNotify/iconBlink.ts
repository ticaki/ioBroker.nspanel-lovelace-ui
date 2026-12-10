/**
 * Blinking icon of popupNotify (field 16) and popupNotify3 (field 12), like the timer `tmIconBlink` of TFT 6.4.0
 * (HMI/tools/notify3_icon_blink.py): with a second icon colour the icon alternates between both colours every
 * {@link ICON_BLINK_MS}; an empty or missing field means no blinking. Every `entityUpdateDetail` starts anew.
 */

/** change of the icon colour, like `tmIconBlink.tim` of the HMI */
export const ICON_BLINK_MS = 1000;

/**
 * The second icon colour of a payload field: RGB565, `undefined` when the field is empty, missing or no number
 * (older adapter, no blinking).
 *
 * @param field the field of the payload
 */
export function optionalColor(field: string | undefined): number | undefined {
    if (field === undefined || field.trim() === '') {
        return undefined;
    }
    const n = Number(field);
    return Number.isFinite(n) ? n : undefined;
}

/**
 * The icon colour in a blink phase: phase 0, 2, … the icon colour, 1, 3, … the second colour; without a second
 * colour always the icon colour.
 *
 * @param color icon colour (RGB565)
 * @param blink second icon colour (RGB565), undefined = no blinking
 * @param phase number of colour changes since the payload
 */
export function blinkIconColor(color: number, blink: number | undefined, phase: number): number {
    return blink !== undefined && phase % 2 === 1 ? blink : color;
}

/** component state of a popup with a blinking icon */
export interface IconBlinkState {
    /** number of colour changes since the last payload */
    iconPhase: number;
}

/** The interval of a blinking icon: one tick per colour change */
export class IconBlinkTimer {
    private timer: ReturnType<typeof setInterval> | undefined;

    constructor(private readonly onTick: () => void) {}

    /**
     * Stops a running interval and starts a new one when the icon blinks.
     *
     * @param active true if the payload has a second icon colour
     */
    restart(active: boolean): void {
        this.stop();
        if (active) {
            this.timer = setInterval(this.onTick, ICON_BLINK_MS);
        }
    }

    /** Stops the interval */
    stop(): void {
        if (this.timer !== undefined) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }

    /** true while the interval runs */
    get running(): boolean {
        return this.timer !== undefined;
    }
}
