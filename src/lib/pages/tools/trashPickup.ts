/**
 * The pickup time of a trash page: from that time on the pickup of today is over, the page and the templates
 * `text.trash.*` show the next dates. Without a pickup time a date with a time of its own (no all-day event) ends at
 * that time, an all-day date at the end of its day.
 *
 * All times are local times built from the calendar date, so a day with a DST change gets its 23 or 25 hours.
 */
import type { RGB } from '../../const/Color';

/** one date of a trash page, the value of `///pageTrash_<page>` and of `definition.trashPagesState` */
export interface TrashMessage {
    icon: string;
    color: RGB;
    /** shown name of the waste type: customTrash, else textTrash */
    text: string;
    /** date as the page shows it: 'today', 'tomorrow', a weekday or a date */
    text1: string;
    /** local midnight of the pickup day in ms - not shown on the page */
    date?: number;
    /** start of the event in ms, only for an event with a time (no all-day event) - not shown on the page */
    time?: number;
}

/** pickup time of a trash page (`pickupTime`, HH:MM) */
export interface TrashPickupTime {
    hours: number;
    minutes: number;
}

/** latest delay of one adapter timer (setTimeout takes a 32 bit signed int) */
const maxTimerDelay = 2_147_483_647;

/**
 * The pickup time of the admin: `H:MM` or `HH:MM`, 00:00 to 23:59.
 *
 * @param value configured value
 * @returns the time, undefined when empty or invalid
 */
export function parseTrashPickupTime(value: unknown): TrashPickupTime | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!match) {
        return undefined;
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours < 24 && minutes < 60 ? { hours, minutes } : undefined;
}

/**
 * Local midnight of the day of a time.
 *
 * @param time a date, its ISO text or ms
 * @returns ms, NaN for an invalid date
 */
export function trashDay(time: Date | string | number): number {
    return new Date(time).setHours(0, 0, 0, 0);
}

/**
 * @param message one date of a trash page
 * @returns true when the event has a time of its own (no all-day event)
 */
export function trashHasOwnTime(message: TrashMessage): boolean {
    return typeof message.time === 'number' && Number.isFinite(message.time);
}

/**
 * When a pickup is over: at the pickup time of the page, without one at the time of the event, for an all-day
 * event at the end of the day.
 *
 * @param message one date of a trash page
 * @param pickup pickup time of the page
 * @returns ms, undefined for a date without day
 */
export function trashPickupEnd(message: TrashMessage, pickup: TrashPickupTime | undefined): number | undefined {
    if (typeof message.date !== 'number' || !Number.isFinite(message.date)) {
        return undefined;
    }
    const day = new Date(message.date);
    if (pickup) {
        return new Date(day.getFullYear(), day.getMonth(), day.getDate(), pickup.hours, pickup.minutes).getTime();
    }
    if (trashHasOwnTime(message)) {
        return message.time;
    }
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/** most dates of a trash page: on the page, in the templates and in the states */
export const TRASH_SHOWN_MAX = 6;

/**
 * Tells when a source was read far enough: the dates of today and tomorrow can be over before the daily read at
 * 00:01, the later ones cannot. With {@link TRASH_SHOWN_MAX} later ones the shown dates stay complete until then.
 *
 * @param messages the dates read so far
 * @param now current time (ms)
 * @returns true when no further date is needed
 */
export function trashSourceComplete(messages: readonly TrashMessage[], now: number): boolean {
    const today = new Date(now);
    const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2).getTime();
    return messages.filter(m => !(m.date !== undefined && m.date < limit)).length >= TRASH_SHOWN_MAX;
}

/**
 * The dates the page and the templates `text.trash.*` show: a pickup is gone from its end on, see
 * {@link trashPickupEnd}, of the remaining ones the first {@link TRASH_SHOWN_MAX}.
 *
 * @param messages dates of the page
 * @param pickup pickup time of the page
 * @param now current time (ms)
 * @returns the dates to show
 */
export function trashMessagesAfterPickup(
    messages: readonly TrashMessage[],
    pickup: TrashPickupTime | undefined,
    now: number,
): TrashMessage[] {
    return messages
        .filter(m => {
            const end = trashPickupEnd(m, pickup);
            return end === undefined || now < end;
        })
        .slice(0, TRASH_SHOWN_MAX);
}

/**
 * The delay of the next timer: the next of the given times after now, capped for the adapter timer.
 *
 * @param times times of a change (ms)
 * @param now current time (ms)
 * @returns ms, undefined when nothing changes any more
 */
export function nextTrashChangeDelay(times: readonly number[], now: number): number | undefined {
    let next = Infinity;
    for (const t of times) {
        if (t > now && t < next) {
            next = t;
        }
    }
    return Number.isFinite(next) ? Math.min(next - now, maxTimerDelay) : undefined;
}

/** most dates of a trash page that can be written to the states `trash.<page>.<n>` */
export const TRASH_STATE_COUNT_MAX = 5;

/**
 * The number of dates written to the states `trash.<page>.<n>` (`stateCount`).
 *
 * @param value configured value
 * @returns 0 (off) to {@link TRASH_STATE_COUNT_MAX}
 */
export function parseTrashStateCount(value: unknown): number {
    const count = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return typeof count === 'number' && Number.isInteger(count) && count > 0
        ? Math.min(count, TRASH_STATE_COUNT_MAX)
        : 0;
}

/** the settings of a trash page that only apply with the import via .ics file */
export interface TrashEntrySettings {
    /** true = import via state of the iCal adapter, else via .ics file */
    trashImport?: boolean;
    pickupTime?: string;
    stateCount?: number | null;
}

/**
 * The settings in effect: with the import via state of the iCal adapter the admin hides both fields, the stored
 * values do not apply then (no pickup time, no states).
 *
 * @param entry the trash page
 * @returns pickup time and number of dates written to states
 */
export function getTrashSettings(entry: TrashEntrySettings): {
    pickup: TrashPickupTime | undefined;
    stateCount: number;
} {
    return entry.trashImport
        ? { pickup: undefined, stateCount: 0 }
        : { pickup: parseTrashPickupTime(entry.pickupTime), stateCount: parseTrashStateCount(entry.stateCount) };
}

/**
 * The time of a pickup for the state `trash.<page>.<n>.date`: the day at the pickup time of the page, without one
 * the time of the event, for an all-day event 00:00 of the day.
 *
 * @param message one date of a trash page
 * @param pickup pickup time of the page
 * @returns ms, 0 for a date without day
 */
export function trashPickupDate(message: TrashMessage, pickup: TrashPickupTime | undefined): number {
    if (typeof message.date !== 'number' || !Number.isFinite(message.date)) {
        return 0;
    }
    if (pickup) {
        const day = new Date(message.date);
        return new Date(day.getFullYear(), day.getMonth(), day.getDate(), pickup.hours, pickup.minutes).getTime();
    }
    if (typeof message.time === 'number' && Number.isFinite(message.time)) {
        return message.time;
    }
    return message.date;
}
