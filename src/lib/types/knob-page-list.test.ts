/**
 * Panel model `knob`, E9: the page list (`pageList`), field 2 of `pageType` and the events `pageGo` and `pageList`.
 * The examples of `src-web/scripts/examples/knob-pageList-*.txt` are the ones of the interface document.
 */
import { expect } from 'chai';
import fs from 'node:fs';
import path from 'node:path';
import {
    cutKnobPageHeadline,
    isKnobPageWay,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_PAGE_FLAGS,
    KNOB_PAGE_LIST,
    KNOB_PAGE_LIST_ENTRY_FIELDS,
    KNOB_PAGE_LIST_FIRST_FIELD,
    KNOB_PAGE_LIST_HEADLINE_BYTES,
    KNOB_PAGE_LIST_MAX_ENTRIES,
    knobByteLength,
    knobPageEntryType,
    knobPageGoEvent,
    knobPageListEvent,
    knobPageListPayloads,
    knobPageSideField,
    knobPageTarget,
    knobPageTypePosition,
    knobPartKey,
    parseKnobPageEntryType,
    parseKnobPageGo,
    parseKnobPageListPart,
    parseKnobPageSide,
    parseKnobPageTypePosition,
    type KnobPageEntry,
    type KnobPageList,
    type KnobPageListPart,
} from './knob';

const EXAMPLES = path.join(__dirname, '../../../src-web/scripts/examples');

/** the lines of an example without comments */
function lines(name: string): string[] {
    return fs
        .readFileSync(path.join(EXAMPLES, `knob-pageList-${name}.txt`), 'utf8')
        .split('\n')
        .filter(line => line !== '' && !line.startsWith('#'));
}

/** the parts of the page list of an example */
function parts(name: string): KnobPageListPart[] {
    return lines(name)
        .filter(line => line.startsWith(`${KNOB_PAGE_LIST}~`))
        .map(line => {
            const part = parseKnobPageListPart(line.split('~').slice(1));
            if (!part) {
                throw new Error(`invalid part in ${name}`);
            }
            return part;
        });
}

/** the whole list of an example */
function listOf(name: string): KnobPageList {
    const all = parts(name);
    const { generation, position, level, ring } = all[0];
    return { generation, position, level, ring, entries: all.flatMap(part => part.entries) };
}

describe('knob page list: message', () => {
    it('reads the ring of the example', () => {
        const [part] = parts('ring');
        expect(part).to.include({ generation: 7, first: 0, total: 6, position: 0, level: 6, ring: true, dropped: 0 });
        expect(part.entries.map(e => e.headline)).to.deep.equal([
            'Wohnzimmer',
            'Heizung',
            'Küche',
            'Musik',
            'Akkus',
            'Verbrauch',
        ]);
        expect(part.entries.map(e => e.type)).to.deep.equal([
            'cardGrid',
            'cardThermo2',
            'cardGrid2',
            'cardMedia',
            'cardEntities',
            'cardChart',
        ]);
        // the first page: prev is the last one, next the second one, both simple
        expect(part.entries[0].left).to.deep.equal({ first: { entry: 5, icon: '\uE730', color: '65535' } });
        expect(part.entries[0].right).to.deep.equal({ first: { entry: 1, icon: '\uE733', color: '65535' } });
        // the others: right is next page and start page
        expect(part.entries[3].right).to.deep.equal({
            first: { entry: 4, icon: '\uE733', color: '65535' },
            second: { entry: 0, icon: '\uE2DB', color: '65535' },
        });
        expect(part.entries.map(e => e.flags)).to.deep.equal([0, 0, 0, 0, KNOB_PAGE_FLAGS.locked, 0]);
    });

    it('reads the chain with its extra entries', () => {
        const [part] = parts('chain');
        expect(part).to.include({ generation: 8, total: 10, position: 2, level: 7, ring: false });
        // the only target on the left of the first page is the page above: one target, it holds for both assignments
        expect(part.entries[0].left?.first.entry).to.equal(7);
        expect(part.entries[0].left?.second).to.equal(undefined);
        expect(knobPageTarget(part.entries[0].left, true)?.entry).to.equal(7);
        expect(knobPageTarget(part.entries[1].left, false)?.entry).to.equal(0);
        expect(knobPageTarget(part.entries[1].left, true)?.entry).to.equal(7);
        expect(knobPageTarget(undefined, false)).to.equal(undefined);
        expect(part.entries[2].flags).to.equal(KNOB_PAGE_FLAGS.pagesItself);
        expect(parseKnobPageEntryType(part.entries[6].type)).to.deep.equal({ card: 'cardEntities', ellipse: true });
        // extra entries carry no targets
        for (const extra of part.entries.slice(part.level)) {
            expect(extra.left).to.equal(undefined);
            expect(extra.right).to.equal(undefined);
        }
        expect(part.entries[9]).to.deep.equal({ headline: '', type: 'screensaver', flags: 0 });
    });

    for (const name of ['ring', 'chain', 'parts', 'update']) {
        it(`builds the messages of the example ${name} byte for byte`, () => {
            const expected = lines(name).filter(line => line.startsWith(`${KNOB_PAGE_LIST}~`));
            expect(knobPageListPayloads(listOf(name))).to.deep.equal(expected);
        });
    }

    it('divides by bytes: whole entries, the whole head in every part, nothing over the limit', () => {
        const all = parts('parts');
        expect(all.map(p => p.first)).to.deep.equal([0, 11, 22]);
        expect(all.every(p => p.total === 31 && p.generation === 9 && p.position === 12 && p.level === 30)).to.equal(
            true,
        );
        const worst: KnobPageEntry = {
            headline: 'ä'.repeat(30),
            type: 'cardEntities?1',
            left: {
                first: { entry: 95, icon: '\uE730', color: '65535' },
                second: { entry: 95, icon: '\uE736', color: '65535' },
            },
            right: {
                first: { entry: 95, icon: '\uE733', color: '65535' },
                second: { entry: 95, icon: '\uE2DB', color: '65535' },
            },
            flags: 3,
        };
        const list: KnobPageList = {
            generation: 65_535,
            position: 95,
            level: 96,
            ring: true,
            entries: new Array<KnobPageEntry>(KNOB_PAGE_LIST_MAX_ENTRIES).fill(worst),
        };
        const payloads = knobPageListPayloads(list);
        expect(payloads.length).to.equal(11);
        let count = 0;
        for (const payload of payloads) {
            expect(knobByteLength(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            const fields = payload.split('~');
            expect((fields.length - KNOB_PAGE_LIST_FIRST_FIELD) % KNOB_PAGE_LIST_ENTRY_FIELDS).to.equal(0);
            const part = parseKnobPageListPart(fields.slice(1));
            expect(part?.first).to.equal(count);
            count += part?.entries.length ?? 0;
        }
        expect(count).to.equal(KNOB_PAGE_LIST_MAX_ENTRIES);
    });

    it('an empty list is one message', () => {
        expect(knobPageListPayloads({ generation: 1, position: 0, level: 0, ring: false, entries: [] })).to.deep.equal([
            'pageList~1~0?0~0~0~0',
        ]);
        expect(parseKnobPageListPart('1~0?0~0~0~0'.split('~'))?.entries).to.deep.equal([]);
    });

    it('keeps no more than 96 entries and counts the rest', () => {
        const all = parts('overflow');
        expect(all.reduce((n, p) => n + p.entries.length, 0)).to.equal(KNOB_PAGE_LIST_MAX_ENTRIES);
        expect(all.reduce((n, p) => n + p.dropped, 0)).to.equal(4);
        expect(all[0].total).to.equal(100);
        // a target beyond the list counts as "-"
        const last = all.flatMap(p => p.entries)[95];
        expect(last.right?.first.entry).to.equal(undefined);
        expect(last.left?.first.entry).to.equal(94);
    });

    it('rejects an invalid head', () => {
        expect(parseKnobPageListPart('0~0?1~0~1~0~a~cardGrid~~~'.split('~'))).to.equal(undefined);
        expect(parseKnobPageListPart('70000~0?1~0~1~0'.split('~'))).to.equal(undefined);
        expect(parseKnobPageListPart('1~~0~1~0'.split('~'))).to.equal(undefined);
        expect(parseKnobPageListPart('1~3?3~0~1~0'.split('~'))).to.equal(undefined);
        expect(parseKnobPageListPart([])).to.equal(undefined);
    });

    it('is no part of a list page in the send queue', () => {
        expect(knobPartKey(lines('ring')[0])).to.equal(undefined);
    });
});

describe('knob page list: fields', () => {
    it('cuts the headline to 39 bytes at a character, without dots and without ~', () => {
        expect(cutKnobPageHeadline('Bad')).to.equal('Bad');
        expect(cutKnobPageHeadline(undefined)).to.equal('');
        expect(cutKnobPageHeadline('a~b')).to.equal('a-b');
        const cut = cutKnobPageHeadline('ä'.repeat(30));
        expect(cut).to.equal('ä'.repeat(19));
        expect(knobByteLength(cut)).to.be.at.most(KNOB_PAGE_LIST_HEADLINE_BYTES);
        expect(cutKnobPageHeadline('x'.repeat(50))).to.equal('x'.repeat(39));
        // a surrogate pair stays whole
        expect(cutKnobPageHeadline(`${'x'.repeat(37)}😀`)).to.equal('x'.repeat(37));
    });

    it('writes and reads a direction', () => {
        expect(knobPageSideField(undefined)).to.equal('');
        expect(parseKnobPageSide('')).to.equal(undefined);
        expect(parseKnobPageSide(undefined)).to.equal(undefined);
        const single = { first: { entry: 3, icon: 'I', color: '65535' } };
        expect(knobPageSideField(single)).to.equal('3?I?65535');
        expect(parseKnobPageSide('3?I?65535')).to.deep.equal(single);
        const double = {
            first: { entry: 1, icon: 'A', color: '1' },
            second: { entry: undefined, icon: 'B', color: '2' },
        };
        expect(knobPageSideField(double)).to.equal('1:-?A:B?1:2');
        expect(parseKnobPageSide('1:-?A:B?1:2')).to.deep.equal(double);
        expect(parseKnobPageSide('-?A?1')).to.deep.equal({ first: { entry: undefined, icon: 'A', color: '1' } });
        // a target beyond the list counts as "-"
        expect(parseKnobPageSide('96?A?1')?.first.entry).to.equal(undefined);
        expect(parseKnobPageSide('x?A?1')).to.equal(undefined);
        expect(parseKnobPageSide('3')).to.equal(undefined);
        expect(parseKnobPageSide('1:2:3?A?1')).to.equal(undefined);
    });

    it('names the page type of a list as ellipse', () => {
        expect(knobPageEntryType('cardGrid')).to.equal('cardGrid');
        expect(knobPageEntryType('cardEntities', true)).to.equal('cardEntities?1');
        expect(knobPageEntryType('cardEntities', false)).to.equal('cardEntities');
        expect(knobPageEntryType('cardGrid', true)).to.equal('cardGrid');
        expect(parseKnobPageEntryType('cardSchedule')).to.deep.equal({ card: 'cardSchedule', ellipse: false });
    });

    it('field 2 of pageType', () => {
        expect(knobPageTypePosition(7, 3)).to.equal('7?3');
        expect(parseKnobPageTypePosition('7?3')).to.deep.equal({ generation: 7, position: 3 });
        expect(parseKnobPageTypePosition(undefined)).to.equal(undefined);
        expect(parseKnobPageTypePosition('')).to.equal(undefined);
        expect(parseKnobPageTypePosition('0?3')).to.equal(undefined);
        expect(parseKnobPageTypePosition('Name')).to.equal(undefined);
        for (const name of ['ring', 'chain', 'parts']) {
            const type = lines(name).find(line => line.startsWith('pageType~'));
            const list = listOf(name);
            expect(parseKnobPageTypePosition(type?.split('~')[2])).to.deep.equal({
                generation: list.generation,
                position: list.position,
            });
        }
    });

    it('events', () => {
        expect(lines('events')).to.deep.equal([
            knobPageGoEvent(7, 4),
            knobPageGoEvent(10, 95, 'r1'),
            knobPageListEvent(7),
            knobPageListEvent(0),
        ]);
        expect(parseKnobPageGo('7', '4')).to.deep.equal({ generation: 7, position: 4 });
        expect(parseKnobPageGo('7', '4', '')).to.deep.equal({ generation: 7, position: 4 });
        expect(parseKnobPageGo('10', '95', 'r1')).to.deep.equal({ generation: 10, position: 95, way: 'r1' });
        expect(parseKnobPageGo('10', '95', 'x1')).to.equal(undefined);
        expect(parseKnobPageGo('a', '1')).to.equal(undefined);
        expect(parseKnobPageGo('1', undefined)).to.equal(undefined);
        expect(['l1', 'r1', 'l2', 'r2'].every(isKnobPageWay)).to.equal(true);
        expect(isKnobPageWay('l3')).to.equal(false);
    });
});
