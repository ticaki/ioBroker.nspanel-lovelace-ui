/**
 * A press on the screensaver (interface document 5.5):
 *
 * - The main icon is place 0 of the ring and the place it rests at. It never has an id, so a press on it always leaves
 *   the screensaver. The place exists without a main icon as well, with a clock. The favorit is not part of the ring.
 * - A press on an indicator, an entry with an id, goes to the adapter. It triggers the action, or it leaves the
 *   screensaver for an indicator without one.
 * - A press on any other entry leaves the screensaver.
 *
 * What happens is decided by the adapter, also whether a press on the dimmed display only brightened it: the display
 * sends every press with its count and waits, only a page takes it to the page selection.
 */
import { buttonPress2 } from '../protocol/commands';
import { COLORS } from './colors';
import type { KnobItem, KnobSaver } from './messages';

/** glyph of `clock-outline` */
const CLOCK_ICON = '\uE14F';

/** the places of the ring: the main icon, then the entries */
export function saverRing(saver: KnobSaver): readonly KnobItem[] {
    const { mainIcon } = saver;
    const first: KnobItem = mainIcon
        ? { ...mainIcon, id: '', second: false }
        : { kind: 'text', id: '', icon: CLOCK_ICON, color: COLORS.white, name: '', value: '', second: false };
    return [first, ...saver.items];
}

/**
 * A press that belongs to no indicator.
 *
 * @param count presses since the screensaver was dimmed or loaded, this one included: 1 = it was still dimmed
 */
export function saverExitEvent(count: number): string {
    return buttonPress2('screensaver', 'bExit', count);
}

/**
 * A press on an indicator.
 *
 * @param id of the indicator
 * @param count see {@link saverExitEvent}
 * @param second its second function, the long press of the NSPanel
 */
export function saverIndicatorEvent(id: string, count: number, second = false): string {
    const event = buttonPress2(id, 'button', count);
    return second ? event.replace('buttonPress2', 'buttonPress3') : event;
}
