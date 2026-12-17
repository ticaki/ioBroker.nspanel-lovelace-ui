import { BUTTON_DOUBLE_PRESS_WINDOW_MS } from '../types/adminShareConfig';

/** What a press turned out to be. */
export type PressKind = 'single' | 'double';

/** The timer functions the detector uses - the adapter timers in the panel, fakes in the tests. */
export interface PressTimers<H> {
    setTimeout: (callback: () => void, ms: number) => H;
    clearTimeout: (handle: H) => void;
}

/**
 * Tells a single from a double press, per key (a button and the source of its presses).
 *
 * Without a double press configured ({@link press} with `waitForDouble` false) the press is a single press at
 * once. With one the first press waits `windowMs`: no second press in that time = single press (reported by the
 * timer), a second press in time = double press (reported at once, the first press is dropped). A third press
 * starts a new detection.
 */
export class DoublePressDetector<K extends string, H> {
    private readonly pending = new Map<K, H>();

    /**
     * @param timers timer functions
     * @param onTimeout called with the key when the first press was not followed by a second one in time
     * @param windowMs time a second press may follow the first one
     */
    constructor(
        private readonly timers: PressTimers<H>,
        private readonly onTimeout: (key: K) => void,
        private readonly windowMs: number = BUTTON_DOUBLE_PRESS_WINDOW_MS,
    ) {}

    /**
     * A press arrived.
     *
     * @param key button and source of the press
     * @param waitForDouble a double press is configured for this button
     * @returns 'single' / 'double' when the press is decided now, null when it waits for a second press
     * (the single press then comes through `onTimeout`)
     */
    press(key: K, waitForDouble: boolean): PressKind | null {
        const handle = this.pending.get(key);
        if (handle !== undefined) {
            this.timers.clearTimeout(handle);
            this.pending.delete(key);
            if (waitForDouble) {
                return 'double';
            }
        }
        if (!waitForDouble) {
            return 'single';
        }
        this.pending.set(
            key,
            this.timers.setTimeout(() => {
                this.pending.delete(key);
                this.onTimeout(key);
            }, this.windowMs),
        );
        return null;
    }

    /** Drops every waiting press without reporting it (unload, panel deleted). */
    clear(): void {
        for (const handle of this.pending.values()) {
            this.timers.clearTimeout(handle);
        }
        this.pending.clear();
    }
}
