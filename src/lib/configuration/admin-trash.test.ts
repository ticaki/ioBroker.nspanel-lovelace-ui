/**
 * The page items of a trash card (`dataForcardTrash`): their read functions run against the dates of
 * `///pageTrash_<page>`, a source that can hold fewer dates than the page has items - a waste calendar running
 * out of dates, a waste type without a further pickup, the empty value before the first run. None of that may
 * reach the log or the panel.
 */
import { expect } from 'chai';
import { Color } from '../const/Color';
import { dataForcardTrash } from './admin';
import type * as ShareConfig from '../types/adminShareConfig';

type TrashMessage = { icon: string; color: { r: number; g: number; b: number }; text: string; text1: string };

const yellow: TrashMessage = {
    icon: 'trash-can',
    color: { r: 255, g: 251, b: 0 },
    text: 'Gelber Sack',
    text1: 'today',
};
const brown: TrashMessage = { icon: 'recycle', color: { r: 169, g: 104, b: 0 }, text: 'Bio-Tonne', text1: 'tomorrow' };

/** the read strings of one page item, as `dataForcardTrash` built them */
type ItemReads = {
    enabled: { read: string };
    icon: { true: { value: { read: string }; color: { read: string } } };
    text: { true: { read: string } };
    text1: { true: { read: string } };
};

/**
 * The trash page of a configuration with `countItems` items, as the admin stores it.
 *
 * @param countItems number of items of the page
 * @returns the page items with their read strings
 */
function pageReads(countItems: number): ItemReads[] {
    const entry = {
        card: 'cardTrash',
        uniqueName: 'Abfalltermine',
        headline: 'Abfalltermine',
        countItems,
        trashImport: false,
        trashFile: 'muellkalender.ics',
        items: [
            {
                textTrash: 'Welsestraße - Gelber Sack',
                customTrash: 'Gelber Sack',
                iconColor: '#fffb00',
                icon: 'trash-can',
            },
            { textTrash: 'Welsestraße - Biomüll', customTrash: 'Bio-Tonne', iconColor: '#a96800', icon: 'recycle' },
        ],
    } as unknown as ShareConfig.TrashEntry;
    const items = dataForcardTrash(entry).pageItems ?? [];
    return items.map(item => item.data as unknown as ItemReads);
}

/**
 * Runs a read string the way Dataitem does.
 *
 * @param code the read string
 * @param val value of the internal datapoint `///pageTrash_<page>`
 * @returns the value the item gets
 */
function read(code: string, val: unknown): unknown {
    return new Function('val', 'Color', 'language', 'lc', 'options', code)(val, Color, 'de', 0, undefined);
}

/**
 * All four values of one item plus its enabled flag.
 *
 * @param item the page item
 * @param val value of the internal datapoint
 * @returns icon, color, text, text1 and enabled
 */
function valuesOf(item: ItemReads, val: unknown): Record<string, unknown> {
    return {
        enabled: read(item.enabled.read, val),
        icon: read(item.icon.true.value.read, val),
        color: read(item.icon.true.color.read, val),
        text: read(item.text.true.read, val),
        text1: read(item.text1.true.read, val),
    };
}

describe('lib/configuration - dataForcardTrash', () => {
    it('builds one item per configured date', () => {
        expect(pageReads(6)).to.have.length(6);
        expect(pageReads(2)).to.have.length(2);
    });

    it('reads the date of its own position', () => {
        const items = pageReads(6);
        expect(valuesOf(items[0], [yellow, brown])).to.deep.equal({
            enabled: true,
            icon: yellow.icon,
            color: yellow.color,
            text: yellow.text,
            text1: yellow.text1,
        });
        expect(valuesOf(items[1], [yellow, brown])).to.deep.equal({
            enabled: true,
            icon: brown.icon,
            color: brown.color,
            text: brown.text,
            text1: brown.text1,
        });
    });

    it('hides an item without a date instead of throwing - a calendar with fewer dates than the page has items', () => {
        const empty = { enabled: false, icon: null, color: null, text: null, text1: null };
        for (const item of pageReads(6).slice(2)) {
            expect(() => valuesOf(item, [yellow, brown])).to.not.throw();
            expect(valuesOf(item, [yellow, brown])).to.deep.equal(empty);
        }
    });

    it('survives the value before the first run and a value that is no array', () => {
        const empty = { enabled: false, icon: null, color: null, text: null, text1: null };
        for (const val of ['', null, undefined, {}, 'no array']) {
            for (const item of pageReads(6)) {
                expect(valuesOf(item, val)).to.deep.equal(empty);
            }
        }
    });
});
