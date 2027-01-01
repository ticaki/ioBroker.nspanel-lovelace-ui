import { describe, expect, it } from 'vitest';
import { KNOB_LIST_MAX_ENTRIES } from '../../../src/lib/types/knob';
import { type ListPart, ListStore } from './listStore';

/** a part with the entries `first` to `first + count - 1` of a list of `total` */
function part(first: number, count: number, total: number, text = 'e'): ListPart<string> {
    return {
        valid: true,
        total,
        entries: Array.from({ length: count }, (_, k) => ({ index: first + k, value: `${text}${first + k}` })),
    };
}

describe('knob list store', () => {
    it('the first part gives the length, what it does not carry is unknown', () => {
        const store = new ListStore<string>();
        expect(store.apply(part(0, 19, 30))).toEqual({
            resized: true,
            written: Array.from({ length: 19 }, (_, i) => i),
        });
        expect(store).toMatchObject({ total: 30, known: 19 });
        expect(store.at(18)).toBe('e18');
        expect(store.at(19)).toBeUndefined();
        expect(store.entries).toHaveLength(30);
    });

    it('a part overwrites its entries, everything else stays', () => {
        const store = new ListStore<string>();
        store.apply(part(0, 19, 30));
        store.apply(part(19, 11, 30));
        expect(store.known).toBe(30);
        expect(store.apply(part(19, 11, 30, 'new'))).toMatchObject({ resized: false });
        expect(store.at(18)).toBe('e18');
        expect(store.at(19)).toBe('new19');
        expect(store.at(29)).toBe('new29');
    });

    it('the parts may come in any order', () => {
        const store = new ListStore<string>();
        store.apply(part(19, 11, 30));
        expect(store).toMatchObject({ total: 30, known: 11 });
        expect(store.at(0)).toBeUndefined();
        store.apply(part(0, 19, 30));
        expect(store.known).toBe(30);
    });

    it('a shorter list drops what lies behind its end, a longer one gets unknown places', () => {
        const store = new ListStore<string>();
        store.apply(part(0, 19, 30));
        store.apply(part(19, 11, 30));
        expect(store.apply(part(0, 19, 25))).toMatchObject({ resized: true });
        // behind the part still stand the old entries on their numbers
        expect(store).toMatchObject({ total: 25, known: 25 });
        expect(store.at(24)).toBe('e24');
        expect(store.at(25)).toBeUndefined();
        store.apply(part(0, 5, 28));
        expect(store).toMatchObject({ total: 28, known: 25 });
        expect(store.at(27)).toBeUndefined();
    });

    it('never has more than 48 entries, whatever a message claims', () => {
        const store = new ListStore<string>();
        store.apply(part(0, 20, 1000));
        expect(store.total).toBe(KNOB_LIST_MAX_ENTRIES);
        expect(store.apply(part(40, 20, 1000)).written).toEqual([40, 41, 42, 43, 44, 45, 46, 47]);
        store.apply({
            valid: true,
            total: 3,
            entries: [
                { index: -1, value: 'x' },
                { index: 7, value: 'y' },
            ],
        });
        expect(store).toMatchObject({ total: 3, known: 3 });
    });

    it('an invalid part changes nothing, an empty list has no places', () => {
        const store = new ListStore<string>();
        store.apply(part(0, 5, 5));
        expect(store.apply({ valid: false, total: 0, entries: [] })).toEqual({ resized: false, written: [] });
        expect(store.total).toBe(5);
        store.apply(part(0, 0, 0));
        expect(store).toMatchObject({ total: 0, known: 0 });
        store.apply(part(0, 2, 2));
        store.clear();
        expect(store.entries).toEqual([]);
    });
});
