/**
 * The store of a list that comes in several messages (`doc/web-panel/KNOB.md`, "Listen"): every part tells which
 * entries it carries and how long the whole list is. The store has a place per entry and overwrites what a part
 * brings; a place no part has filled yet is unknown. The same logic as in the firmware, so both show the same.
 *
 * One store belongs to the list page, one to the selection popup.
 */
import { KNOB_LIST_MAX_ENTRIES } from '../../../src/lib/types/knob';

/** what a part says about the list, see `parseKnobListPart` and `parseKnobSelectPart` */
export interface ListPart<T> {
    /** false = the position of the part is wrong: the store stays as it is */
    valid: boolean;
    /** length of the whole list */
    total: number;
    /** the entries of the part with their number in the whole list */
    entries: readonly { index: number; value: T }[];
}

/** what a part changed */
export interface ListChange {
    /** the list has another length now */
    resized: boolean;
    /** numbers of the entries the part has written */
    written: readonly number[];
}

export class ListStore<T> {
    private places: (T | undefined)[] = [];

    /** length of the list, never more than {@link KNOB_LIST_MAX_ENTRIES} */
    get total(): number {
        return this.places.length;
    }

    /** number of entries a part has brought */
    get known(): number {
        return this.places.reduce((count, place) => count + (place === undefined ? 0 : 1), 0);
    }

    /** every place of the list, undefined = unknown */
    get entries(): readonly (T | undefined)[] {
        return this.places;
    }

    /**
     * @param index number of the entry in the whole list
     * @returns the entry, undefined when it is unknown or behind the end
     */
    at(index: number): T | undefined {
        return this.places[index];
    }

    /** an empty list: the page before is gone, nothing of the coming one is there */
    clear(): void {
        this.places = [];
    }

    /**
     * Takes over a part: the length counts at once, entries behind a new end are dropped, new places are unknown, the
     * entries of the part overwrite their places. Everything else stays.
     *
     * @param part what the message says
     * @returns what changed
     */
    apply(part: ListPart<T>): ListChange {
        if (!part.valid) {
            return { resized: false, written: [] };
        }
        const total = Math.max(0, Math.min(KNOB_LIST_MAX_ENTRIES, Math.trunc(part.total)));
        const resized = total !== this.places.length;
        if (total < this.places.length) {
            this.places.length = total;
        }
        while (this.places.length < total) {
            this.places.push(undefined);
        }
        const written: number[] = [];
        for (const { index, value } of part.entries) {
            if (Number.isInteger(index) && index >= 0 && index < total) {
                this.places[index] = value;
                written.push(index);
            }
        }
        return { resized, written };
    }
}
