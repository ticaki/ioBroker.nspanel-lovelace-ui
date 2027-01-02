/**
 * The page list of a knob (interface document 4.11): the pages of the level the adapter stands on, sent as
 * `pageList~…` in one or several messages. The knob holds it and pages through it itself, the adapter keeps it up to
 * date.
 */
import {
    KNOB_PAGE_LIST_MAX_ENTRIES,
    type KnobPageEntry,
    type KnobPageList,
    type KnobPageListPart,
    type KnobPageSide,
    type KnobPageTarget,
} from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import { COLORS } from './colors';
import type { KnobNavigation, KnobTarget } from './navigation';

/** a list that is arriving */
interface ComingList {
    generation: number;
    total: number;
    position: number;
    level: number;
    ring: boolean;
    entries: (KnobPageEntry | undefined)[];
}

/**
 * Holds the valid list and the one that is arriving. A list counts once all parts of its generation are there, until
 * then the old one stays. A part of another generation drops what was started.
 */
export class KnobPageListStore {
    /**
     * the valid list, undefined = none (since the start). Its `position` is -1 when the message named an entry the
     * list does not have
     */
    list: KnobPageList | undefined;
    /** entries beyond the limit that were not kept, since the start */
    dropped = 0;
    private coming: ComingList | undefined;

    clear(): void {
        this.list = undefined;
        this.coming = undefined;
        this.dropped = 0;
    }

    /**
     * Takes one message.
     *
     * @param part the part
     * @returns true when the list is complete with it: it is the valid one now
     */
    apply(part: KnobPageListPart): boolean {
        const total = Math.min(part.total, KNOB_PAGE_LIST_MAX_ENTRIES);
        this.dropped += part.dropped;
        let coming = this.coming;
        if (!coming || coming.generation !== part.generation || coming.total !== total) {
            coming = {
                generation: part.generation,
                total,
                position: part.position,
                level: part.level,
                ring: part.ring,
                entries: new Array<KnobPageEntry | undefined>(total).fill(undefined),
            };
            this.coming = coming;
        }
        part.entries.forEach((entry, k) => {
            if (part.first + k < total) {
                coming.entries[part.first + k] = entry;
            }
        });
        const entries = coming.entries.filter((entry): entry is KnobPageEntry => entry !== undefined);
        if (entries.length < total || total === 0) {
            // a list without entries never counts
            return false;
        }
        this.list = {
            generation: coming.generation,
            // a position that is no entry: the adapter stands on none, -1
            position: coming.position < total ? coming.position : -1,
            level: Math.min(coming.level, total),
            ring: coming.ring,
            entries,
        };
        this.coming = undefined;
        return true;
    }
}

function target(t: KnobPageTarget): KnobTarget {
    const color = Number(t.color);
    return { icon: t.icon, color: t.color !== '' && Number.isFinite(color) ? color565ToRgb(color) : COLORS.white };
}

/**
 * The arrow of a direction of an entry, in the form the navigation of a page has.
 *
 * @param side the direction of the entry, undefined = no target
 * @returns what the page selection draws
 */
export function pageSideNavigation(side: KnobPageSide | undefined): KnobNavigation {
    if (!side || (side.first.entry === undefined && side.second?.entry === undefined)) {
        return {
            id: '',
            there: false,
            first: { icon: '', color: COLORS.white },
            second: undefined,
        };
    }
    return { id: '', there: true, first: target(side.first), second: side.second ? target(side.second) : undefined };
}
