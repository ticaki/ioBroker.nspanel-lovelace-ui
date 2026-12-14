/**
 * Pinned screensaver bottom items (admin `pinned`, page item `pinnedSlot`): the same rules as for the indicators -
 * a pinned item keeps its slot, hidden it leaves the slot empty, the other items (shown ones and fillers) skip every
 * pinned slot and page through the free slots.
 */
import { expect } from 'chai';
import { Screensaver } from './screensaver';

const noop = (): void => undefined;

type ItemOptions = {
    /** slot the item is pinned to */
    pinnedSlot?: number;
    /** false: hidden */
    shown?: boolean;
    /** hidden item fills free slots */
    filler?: boolean;
    /** numeric enabled (overwrite to this slot) */
    overwrite?: number;
};

/**
 * A bottom item with the payload `type~id~icon~color~name~value` like PageItem.getPageItemPayload - the name field
 * `n<n>` identifies it, bottom sends no id
 *
 * @param n index of the item
 * @param o options of the item
 */
function item(n: number, o: ItemOptions = {}): any {
    const data: Record<string, unknown> = {};
    if (o.overwrite !== undefined) {
        const slot = o.overwrite;
        data.enabled = { getNumber: async (): Promise<number> => Promise.resolve(slot), type: 'const' };
    }
    const config: Record<string, unknown> = { type: 'text', modeScr: 'bottom' };
    if (o.pinnedSlot !== undefined) {
        config.pinnedSlot = o.pinnedSlot;
    }
    if (o.filler) {
        config.fillIfBelowMin = true;
    }
    const name = `n${n}`;
    return {
        id: `0?${n}`,
        config,
        dataItems: { type: 'text', data },
        isEnabled: async (): Promise<boolean> => Promise.resolve(o.shown !== false),
        getPageItemPayload: async (): Promise<string> => Promise.resolve(`text~0?${n}~i${n}~${n}~${name}~v${n}`),
    };
}

/**
 * A bare screensaver (eu: tiles 5 bottom slots, advanced 6)
 *
 * @param pageItems items of the page
 * @param card screensaver2 (advanced) or screensaver5 (tiles)
 */
function saver(pageItems: any[], card: 'screensaver2' | 'screensaver5' = 'screensaver5'): Screensaver {
    const s = Object.create(Screensaver.prototype) as Screensaver;
    Object.assign(s, {
        pageItems,
        card,
        config: { card, mode: card === 'screensaver2' ? 'advanced' : 'tiles', model: 'eu' },
        step: 0,
        unload: false,
        name: '#scr',
        id: '0',
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        adapter: { unload: false, setTimeout: (): number => 1, clearTimeout: noop },
        basePanel: { name: 'A0', isVirtual: false, meetsVersion: (): boolean => true },
    });
    return s;
}

/**
 * names of the bottom slots that are sent ('' = empty slot)
 *
 * @param s the screensaver
 */
async function slots(s: Screensaver): Promise<string[]> {
    const message = await s.getData(['bottom']);
    return message!.options.bottom.map(p => p.split('~')[4]);
}

describe('lib/pages/screensaver - pinned bottom items', () => {
    it('without a pin the items fill the slots from the first one on (unchanged)', async () => {
        const items = [item(0), item(1, { shown: false }), item(2), item(3, { shown: false, filler: true })];
        expect(await slots(saver(items))).to.deep.equal(['n0', 'n2', 'n3', '', '']);
    });

    it('a shown pinned item stands on its slot, a hidden one leaves it empty', async () => {
        expect(await slots(saver([item(0), item(1, { pinnedSlot: 3 })]))).to.deep.equal(['n0', '', '', 'n1', '']);
        const hidden = [item(0), item(1, { pinnedSlot: 1, shown: false }), item(2), item(3)];
        expect(await slots(saver(hidden))).to.deep.equal(['n0', '', 'n2', 'n3', '']);
    });

    it('a hidden pinned item that would fill keeps its slot empty, the other fillers skip it', async () => {
        const items = [
            item(0),
            item(1, { pinnedSlot: 1, shown: false, filler: true }),
            item(2, { shown: false, filler: true }),
        ];
        expect(await slots(saver(items))).to.deep.equal(['n0', '', 'n2', '', '']);
    });

    it('paging: the pin stands on every window, the others page through the free slots', async () => {
        // tiles eu: 5 slots, pin on 2 -> 4 free slots for 6 items, 2 windows
        const items = [item(99, { pinnedSlot: 2 })];
        for (let i = 1; i <= 6; i++) {
            items.push(item(i));
        }
        const s = saver(items);
        expect(await slots(s)).to.deep.equal(['n1', 'n2', 'n99', 'n3', 'n4']);
        (s as any).step = 1;
        expect(await slots(s)).to.deep.equal(['n5', 'n6', 'n99', '', '']);
    });

    it('a pin outside the slots of the model counts as no pin', async () => {
        const items = [item(0, { pinnedSlot: 5 }), item(1, { pinnedSlot: 6, shown: false }), item(2)];
        expect(await slots(saver(items))).to.deep.equal(['n0', 'n2', '', '', '']);
    });

    it('a numeric enabled wins over the pinned slot', async () => {
        const items = [item(0, { pinnedSlot: 3 }), item(1, { overwrite: 3 }), item(2)];
        expect(await slots(saver(items))).to.deep.equal(['n2', '', '', 'n1', '']);
    });
});
