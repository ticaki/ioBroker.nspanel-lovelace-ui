/**
 * The pickup time of a trash page: from that time on the pickup of today is over, the page and the templates
 * `text.trash.*` show the next dates.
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
 * When a pickup is over: at the pickup time of the day, without one at the end of the day.
 *
 * @param date local midnight of the pickup day (ms)
 * @param pickup pickup time
 * @returns ms
 */
export function trashPickupEnd(date: number, pickup: TrashPickupTime | undefined): number {
    const day = new Date(date);
    return pickup
        ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), pickup.hours, pickup.minutes).getTime()
        : new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/**
 * The dates the page and the templates `text.trash.*` show: with a pickup time a pickup of today is gone from that
 * time on. Without one nothing changes.
 *
 * @param messages dates of the page
 * @param pickup pickup time
 * @param now current time (ms)
 * @returns the dates (the same array without a pickup time)
 */
export function trashMessagesAfterPickup(
    messages: readonly TrashMessage[],
    pickup: TrashPickupTime | undefined,
    now: number,
): readonly TrashMessage[] {
    if (!pickup) {
        return messages;
    }
    return messages.filter(m => typeof m.date !== 'number' || now < trashPickupEnd(m.date, pickup));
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
