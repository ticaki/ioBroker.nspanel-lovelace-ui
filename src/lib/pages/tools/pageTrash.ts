import { Color } from '../../const/Color';
//import * as fs from 'node:fs';
import type { CalendarComponent, VEvent } from 'node-ical';
import iCal from 'node-ical';
import { type AdapterClassDefinition } from '../../controller/library';
import type { TrashItem } from '../../types/adminShareConfig';
import { normalizeTrashItems } from '../../types/adminShareConfig';
import { trashDay, trashSourceComplete, type TrashMessage } from './trashPickup';

type ItemObject = TrashMessage;

type TrashEntry = {
    trashFile: string;
    countItems?: number;
    items: TrashItem[];
};

/**
 * The next daily update of the trash dates: the next 00:01 local time after `now`, from the calendar
 * date, so a day with a DST change gets its 23 or 25 hours. Where 00:01 does not exist on such a day, the
 * Date constructor moves it behind the gap; where it exists twice, it takes the first one.
 *
 * @param now the current time
 * @returns the time of the next update, always later than `now`
 */
export function getNextTrashRefresh(now: Date): Date {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1, 0, 0);
    return today.getTime() > now.getTime()
        ? today
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1, 0, 0);
}

export async function getTrashDataFromState(
    trashJSON: any,
    entry: TrashEntry,
): Promise<{ messages: ItemObject[]; error?: any }> {
    const items: ItemObject[] = [];
    const countItems = entry.countItems ?? 6;
    // Entries written before `items` existed carry none, a hand edited config may have too few
    const trashItems = normalizeTrashItems(entry.items);

    try {
        // Parse trashJSON wenn es ein String ist
        let trashData: any[];
        if (typeof trashJSON === 'string') {
            trashData = JSON.parse(trashJSON);
        } else if (Array.isArray(trashJSON)) {
            trashData = trashJSON;
        } else {
            return { messages: items, error: new Error('trashJSON must be a string or array ') };
        }

        // Prüfen ob trashData ein Array ist
        if (!Array.isArray(trashData)) {
            return { messages: items, error: new Error('trashData is not an  array') };
        }

        for (const trashObject of trashData) {
            if (new Date(trashObject._date).setHours(0, 0, 0, 0) < new Date().setHours(0, 0, 0, 0)) {
                continue;
            }
            // iCal adapter: `_allDay` false = an event with a time, missing (older versions) counts as all-day
            const result = getTrashItem(
                { start: trashObject._date, summary: trashObject.event },
                countItems,
                trashItems,
                trashObject._allDay === false,
            );

            if (result) {
                items.push(result);
            }

            if (trashSourceComplete(items, Date.now())) {
                break;
            }
        }

        return { messages: items };
    } catch (error) {
        return { messages: items, error };
    }
}

export async function getTrashDataFromFile(
    entry: TrashEntry,
    adapter: AdapterClassDefinition,
): Promise<{ messages: ItemObject[]; error?: any }> {
    const items: ItemObject[] = [];
    const trashFile = entry.trashFile;
    const countItems = entry.countItems ?? 6;
    // Entries written before `items` existed carry none, a hand edited config may have too few
    const trashItems = normalizeTrashItems(entry.items);

    try {
        // Prüfe ob Datei existiert
        if (!(await adapter.fileExistsAsync(adapter.namespace, trashFile))) {
            return { messages: items, error: `File ${trashFile} does not exist in ioBroker files` };
        }

        // Lese Datei
        let fileData: any;
        try {
            const { file } = await adapter.readFileAsync(adapter.namespace, trashFile);
            if (file == null) {
                throw new Error(`${trashFile} is empty`);
            }
            fileData = file.toString('utf-8');
        } catch (readError) {
            console.error(`Error reading ${trashFile} from ioBroker files:`, readError);
            return { messages: items, error: readError };
        }

        // Parse ICS-Daten (synchron mit parseICS statt parseFile)
        const data = iCal.parseICS(fileData);

        // Filter und sortiere Events nach Startdatum
        const arrayData: CalendarComponent[] = Object.values(data).filter(
            (entry): entry is CalendarComponent =>
                entry !== undefined &&
                typeof entry === 'object' &&
                entry.type === 'VEVENT' &&
                new Date(entry.start).setHours(0, 0, 0, 0) >= new Date().setHours(0, 0, 0, 0),
        );

        arrayData.sort((a: any, b: any) => {
            const dateA = new Date(a.start).getTime();
            const dateB = new Date(b.start).getTime();
            return dateA - dateB;
        });

        // Iteriere über Events
        for (const event of arrayData) {
            if (event.type === 'VEVENT') {
                // node-ical: DTSTART with a time has datetype 'date-time', an all-day event 'date'
                const result = getTrashItem(event, countItems, trashItems, event.datetype === 'date-time');
                if (result) {
                    items.push(result);
                }

                if (trashSourceComplete(items, Date.now())) {
                    break;
                }
            }
        }

        return { messages: items };
    } catch (error) {
        console.error('Error in getTrashDataFromFile:', error);
        return { messages: items, error };
    }
}

function getTrashItem(
    event: Partial<VEvent>,
    countItems: number,
    items: TrashItem[],
    withTime: boolean,
): ItemObject | null {
    const eventSummary = event.summary !== undefined ? event.summary : null;

    // Extrahiere String-Wert aus ParameterValue-Objekt oder verwende direkt den String
    const eventName = typeof eventSummary === 'string' ? eventSummary : (eventSummary as any)?.val;

    // Prüfen ob event existiert
    if (!eventName || typeof eventName !== 'string' || eventName.trim() === '') {
        return null;
    }
    let trashIndex = -1;
    for (let i = 0; i < items.length; i++) {
        const trashText = items[i].textTrash;
        const trashName = typeof trashText === 'string' ? trashText : (trashText as any)?.val;

        if (trashName && typeof trashName === 'string' && trashName.trim() !== '' && eventName.includes(trashName)) {
            trashIndex = i;
            break;
        }
    }
    if (trashIndex === -1) {
        return null;
    }
    const item = items[trashIndex];
    const trashType = item.textTrash || '';
    const customTrash = item.customTrash || '';
    const iconColor = item.iconColor || '';
    const icon = item.icon || 'calendar-month';
    const eventStartdatum = new Date(event.start || 1);
    let eventDatum = '';
    const tempDate = new Date(eventStartdatum).setHours(0, 0, 0, 0);
    if (tempDate == new Date().setHours(0, 0, 0, 0)) {
        eventDatum = 'today';
    } else if (tempDate === new Date(new Date().setDate(new Date().getDate() + 1)).setHours(0, 0, 0, 0)) {
        eventDatum = 'tomorrow';
    } else if (
        tempDate > new Date(new Date().setDate(new Date().getDate() + 1)).setHours(0, 0, 0, 0) &&
        tempDate < new Date(new Date().setDate(new Date().getDate() + 8)).setHours(0, 0, 0, 0)
    ) {
        eventDatum =
            countItems < 6
                ? eventStartdatum.toLocaleString('de-DE', { weekday: 'long' })
                : eventStartdatum.toLocaleString('de-DE', { weekday: 'short' });
    } else {
        eventDatum =
            (countItems < 6
                ? eventStartdatum.toLocaleString('de-DE', {
                      year: 'numeric',
                      month: '2-digit',
                      day: '2-digit',
                  })
                : eventStartdatum.toLocaleString('de-DE', {
                      year: '2-digit',
                      month: '2-digit',
                      day: '2-digit',
                  })) || '';
    }

    return {
        icon: icon,
        color: Color.ConvertHexToRgb(iconColor),
        text: customTrash && customTrash !== '' ? customTrash : trashType,
        text1: eventDatum,
        // the real day for the pickup time, the page shows text1
        date: trashDay(eventStartdatum),
        // an event with a time ends there when the page has no pickup time
        ...(withTime && Number.isFinite(eventStartdatum.getTime()) ? { time: eventStartdatum.getTime() } : {}),
    };
}
