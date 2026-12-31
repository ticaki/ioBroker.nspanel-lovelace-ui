/**
 * A press on the screensaver (interface document 5.5):
 *
 * - The favorit is place 0 of the ring and the place it rests at. It never has an id, so a press on it always leaves
 *   the screensaver. The place exists without a favorit as well, with a clock as icon.
 * - A press on an indicator, an entry with an id, goes to the adapter. It triggers the action, or it leaves the
 *   screensaver for an indicator without one.
 * - A press on any other entry leaves the screensaver.
 *
 * What happens is decided by the adapter: the display waits, only a page takes it to the page selection.
 */
import { buttonPress2 } from '../protocol/commands';
import { COLORS } from './colors';
import type { KnobItem, KnobSaver } from './messages';

/** glyph of `clock-outline` */
const CLOCK_ICON = '\uE14F';

/** the places of the ring: the favorit, then the entries */
export function saverRing(saver: KnobSaver): readonly KnobItem[] {
    const { favorit } = saver;
    const first: KnobItem = favorit
        ? { ...favorit, id: '', second: false }
        : { kind: 'text', id: '', icon: CLOCK_ICON, color: COLORS.white, name: '', value: '', second: false };
    return [first, ...saver.items];
}

/** what a press on the screensaver is for */
export type SaverPress = 'wake' | 'dismiss' | 'leave' | 'indicator';

/**
 * The number behind a press. It counts like on the NSPanel since the display was dimmed or loaded: a press that only
 * woke the dark display is the first one, after it every number is one higher.
 *
 * @param press what the press is for
 * @param woken the dark display (standby brightness 0) was woken since it was dimmed or loaded
 */
export function saverPressCount(press: SaverPress, woken: boolean): number {
    if (press === 'wake') {
        return 1;
    }
    return (press === 'dismiss' ? 1 : 2) + (woken ? 1 : 0);
}

/** a press that belongs to no indicator */
export function saverExitEvent(press: Exclude<SaverPress, 'indicator'>, woken: boolean): string {
    return buttonPress2('screensaver', 'bExit', saverPressCount(press, woken));
}

/**
 * A press on an indicator.
 *
 * @param id of the indicator
 * @param woken see {@link saverPressCount}
 * @param second its second function, the long press of the NSPanel
 */
export function saverIndicatorEvent(id: string, woken: boolean, second = false): string {
    const event = buttonPress2(id, 'button', saverPressCount('indicator', woken));
    return second ? event.replace('buttonPress2', 'buttonPress3') : event;
}
