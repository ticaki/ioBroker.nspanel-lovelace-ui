import { expect } from 'chai';
import fs from 'node:fs';
import path from 'node:path';
import {
    cutKnobListText,
    isKnobListCard,
    KNOB_ITEMS_FIRST_FIELD,
    KNOB_LIST_FIELD_COUNT,
    KNOB_LIST_KIND,
    KNOB_LIST_KIND_FIELD,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_LIST_NAME_CHARS,
    KNOB_LIST_POSITION_FIELD,
    KNOB_LIST_VALUE_CHARS,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_POPUPS,
    KNOB_SELECT_ACTIVE_FIELD,
    KNOB_SELECT_ENTRY_CHARS,
    KNOB_SELECT_FIELD_COUNT,
    KNOB_SELECT_POSITION_FIELD,
    KNOB_TEXTS,
    knobListPlaceholderColor,
    knobListPosition,
    knobPartKey,
    parseKnobListKind,
    parseKnobListPart,
    parseKnobListPosition,
    parseKnobSelectPart,
    type KnobListPart,
    type KnobSelectPart,
} from './knob';

const EXAMPLES = path.join(__dirname, '../../../src-web/scripts/examples');

/** the messages of an example with a command */
function example(name: string, command: string): string[][] {
    return fs
        .readFileSync(path.join(EXAMPLES, `knob-${name}.txt`), 'utf8')
        .split('\n')
        .filter(line => line.startsWith(`${command}~`))
        .map(line => line.split('~'));
}

/** a list `entityUpd` with some entries and the fields 134 to 136 */
function listMessage(count: number, position?: string, kind?: string, mask = '0'): string[] {
    const fields = ['entityUpd', 'Liste', ...new Array<string>(12).fill('')];
    for (let k = 0; k < KNOB_MAX_ITEMS; k++) {
        fields.push(
            ...(k < count ? ['text', `1?${k}`, 'i', '65535', `Name ${k}`, `Wert ${k}`] : ['', '', '', '', '', '']),
        );
    }
    fields.push(mask);
    if (position !== undefined) {
        fields.push(position);
        if (kind !== undefined) {
            fields.push(kind);
        }
    }
    return fields;
}

describe('lib/types/knob - lists in several messages', () => {
    it('knows its fields and limits', () => {
        expect(KNOB_LIST_MAX_ENTRIES).to.equal(48);
        expect(KNOB_LIST_POSITION_FIELD).to.equal(135);
        expect(KNOB_LIST_KIND_FIELD).to.equal(136);
        expect(KNOB_LIST_FIELD_COUNT).to.equal(136);
        expect(KNOB_LIST_KIND).to.deep.equal({ roller: '0', ellipse: '1' });
        expect([KNOB_LIST_NAME_CHARS, KNOB_LIST_VALUE_CHARS, KNOB_SELECT_ENTRY_CHARS]).to.deep.equal([48, 32, 48]);
        expect([KNOB_SELECT_ACTIVE_FIELD, KNOB_SELECT_POSITION_FIELD, KNOB_SELECT_FIELD_COUNT]).to.deep.equal([
            7, 8, 8,
        ]);
        expect(KNOB_TEXTS[23]).to.equal('noEntries');
        expect(KNOB_POPUPS).to.include('popupInSel');
        expect(['cardEntities', 'cardSchedule', 'cardGrid', 'cardMedia', undefined].map(isKnobListCard)).to.deep.equal([
            true,
            true,
            false,
            false,
            false,
        ]);
    });

    it('writes and reads the position', () => {
        expect(knobListPosition(0, 12)).to.equal('0?12');
        expect(knobListPosition(17, 30)).to.equal('17?30');
        expect(parseKnobListPosition('17?30')).to.deep.equal({ first: 17, total: 30 });
        expect(parseKnobListPosition('0?1000')).to.deep.equal({ first: 0, total: 1000 });
        for (const field of [undefined, '', '17', '17?', '?30', 'a?b', '1?2?3', '-1?3', '1.5?3', ' 1?3']) {
            expect(parseKnobListPosition(field), String(field)).to.equal(undefined);
        }
    });

    it('reads the kind: only 1 is the ellipse', () => {
        expect(parseKnobListKind('1')).to.equal('ellipse');
        for (const field of [undefined, '', '0', '2', 'ellipse', '01']) {
            expect(parseKnobListKind(field), String(field)).to.equal('roller');
        }
    });

    it('cuts a text at a character and ends it with dots', () => {
        expect(cutKnobListText('kurz', 48)).to.equal('kurz');
        expect(cutKnobListText('x'.repeat(48), 48)).to.equal('x'.repeat(48));
        expect(cutKnobListText('x'.repeat(49), 48)).to.equal(`${'x'.repeat(45)}...`);
        expect(Array.from(cutKnobListText('Ж'.repeat(60), 32))).to.have.length(32);
        expect(cutKnobListText('😀'.repeat(40), 32)).to.equal(`${'😀'.repeat(29)}...`);
        expect(cutKnobListText(`${'x'.repeat(44)} yyyy`, 48)).to.equal(`${'x'.repeat(44)}...`);
    });

    it('the color of an unknown entry is fixed per place: hue n * 137 degrees, 70 % saturation, 60 % lightness', () => {
        expect(knobListPlaceholderColor(0)).to.deep.equal({ r: 224, g: 82, b: 82 });
        expect(knobListPlaceholderColor(1)).to.deep.equal({ r: 82, g: 224, b: 122 });
        expect(knobListPlaceholderColor(2)).to.deep.equal({ r: 163, g: 82, b: 224 });
        expect(knobListPlaceholderColor(47)).to.deep.equal(knobListPlaceholderColor(47));
        // 360 places further the hue is the same again
        expect(knobListPlaceholderColor(360 + 5)).to.deep.equal(knobListPlaceholderColor(5));
        const colors = new Set(
            Array.from({ length: 48 }, (_unused, n) => Object.values(knobListPlaceholderColor(n)).join()),
        );
        expect(colors.size).to.equal(48);
        for (let n = 0; n < 48; n++) {
            const { r, g, b } = knobListPlaceholderColor(n);
            expect(Math.max(r, g, b), String(n)).to.equal(224);
            expect(Math.min(r, g, b), String(n)).to.equal(82);
        }
    });

    describe('a part of a list page', () => {
        it('without field 135 the message is the whole list, without field 136 a roller', () => {
            const part = parseKnobListPart(listMessage(5));
            expect(part).to.deep.include({ headline: 'Liste', kind: 'roller', valid: true, first: 0, total: 5 });
            expect(part.entries.map(e => e.index)).to.deep.equal([0, 1, 2, 3, 4]);
            expect(part.entries[3].entry).to.deep.equal({
                type: 'text',
                id: '1?3',
                icon: 'i',
                color: '65535',
                name: 'Name 3',
                value: 'Wert 3',
                secondFunction: false,
            });
            expect(parseKnobListPart(listMessage(5, '')).total).to.equal(5);
        });

        it('takes the numbers of its entries from the position, the mask counts the places of the part', () => {
            const part = parseKnobListPart(listMessage(13, '17?30', '1', '5'));
            expect(part).to.deep.include({ kind: 'ellipse', valid: true, first: 17, total: 30, dropped: 0 });
            expect(part.entries.map(e => e.index)).to.deep.equal(Array.from({ length: 13 }, (_unused, k) => 17 + k));
            expect(part.entries.map(e => e.entry.secondFunction).slice(0, 4)).to.deep.equal([true, false, true, false]);
        });

        it('an empty list is valid', () => {
            expect(parseKnobListPart(listMessage(0, '0?0', '0'))).to.deep.include({
                valid: true,
                first: 0,
                total: 0,
                entries: [],
            });
        });

        it('more than 48 count as 48, entries behind the end are dropped', () => {
            const huge = parseKnobListPart(listMessage(20, '40?1000'));
            expect(huge).to.deep.include({ valid: true, first: 40, total: 48, dropped: 12 });
            expect(huge.entries.map(e => e.index)).to.deep.equal([40, 41, 42, 43, 44, 45, 46, 47]);
            const behind = parseKnobListPart(listMessage(20, '10?25'));
            expect(behind).to.deep.include({ total: 25, dropped: 5 });
            expect(behind.entries).to.have.length(15);
            // first below the total as sent, but behind the limit: valid, and nothing is left of it
            expect(parseKnobListPart(listMessage(20, '60?80'))).to.deep.include({
                valid: true,
                total: 48,
                entries: [],
                dropped: 20,
            });
        });

        it('a wrong position leaves only the head', () => {
            for (const position of ['x', '5', '30?30', '31?30', '1?0', '3?']) {
                const part = parseKnobListPart(listMessage(4, position, '1'));
                expect(part, position).to.deep.include({
                    headline: 'Liste',
                    kind: 'ellipse',
                    valid: false,
                    entries: [],
                });
            }
        });

        it('the first empty place ends the part, a 21st place is no entry', () => {
            const fields = listMessage(6, '0?6');
            fields[KNOB_ITEMS_FIRST_FIELD + 2 * 6] = '';
            expect(parseKnobListPart(fields).entries.map(e => e.index)).to.deep.equal([0, 1]);
            const long = listMessage(20, '0?21', '0');
            long.push('text', '1?20', 'i', '1', 'zu viel', '');
            expect(parseKnobListPart(long).entries).to.have.length(20);
        });
    });

    describe('a part of the selection popup', () => {
        const message = (entries: string, ...more: string[]): string[] => [
            'entityUpdateDetail2',
            '12?3',
            '',
            '65535',
            'Lautsprecher',
            'Bad',
            entries,
            ...more,
        ];

        it('without the fields 7 and 8 the message is the whole list and the text tells the active entry', () => {
            const part = parseKnobSelectPart(message('Küche\r\n?Bad\r\n?Büro\r\n?Bad\r\n'));
            expect(part).to.deep.include({
                id: '12?3',
                color: '65535',
                headline: 'Lautsprecher',
                active: 1,
                valid: true,
                first: 0,
                total: 4,
            });
            expect(part.entries.map(e => e.text)).to.deep.equal(['Küche', 'Bad', 'Büro', 'Bad']);
            expect(parseKnobSelectPart(message('')).total).to.equal(0);
            expect(parseKnobSelectPart(message('Küche?Büro')).active).to.equal(undefined);
        });

        it('takes the active entry from field 7 and the numbers from field 8', () => {
            const part = parseKnobSelectPart(message('a?b?c', '21', '20?48'));
            expect(part).to.deep.include({ active: 21, valid: true, first: 20, total: 48 });
            expect(part.entries).to.deep.equal([
                { index: 20, text: 'a' },
                { index: 21, text: 'b' },
                { index: 22, text: 'c' },
            ]);
            // field 7 empty = none active, also when the text would match; an empty entry keeps its number
            const none = parseKnobSelectPart(message('Bad??c', '', '0?3'));
            expect(none.active).to.equal(undefined);
            expect(none.entries.map(e => e.text)).to.deep.equal(['Bad', '', 'c']);
        });

        it('limits the list to 48 and drops a wrong position', () => {
            const part = parseKnobSelectPart(message('a?b?c', '50', '46?100'));
            expect(part).to.deep.include({ total: 48, dropped: 1, active: undefined });
            expect(part.entries.map(e => e.index)).to.deep.equal([46, 47]);
            expect(parseKnobSelectPart(message('a?b', '0', '7?5'))).to.deep.include({ valid: false, entries: [] });
        });
    });

    it('only the parts of a list have a key for the send queue', () => {
        const list = listMessage(3, '20?30', '0').join('~');
        expect(knobPartKey(list)).to.equal('list 20');
        expect(knobPartKey(listMessage(3, '0?0', '0').join('~'))).to.equal('list 0');
        // a grid and the list of a NSPanel have no position
        expect(knobPartKey(listMessage(3).join('~'))).to.equal(undefined);
        expect(knobPartKey(listMessage(3, 'x', '0').join('~'))).to.equal(undefined);
        expect(knobPartKey(`${list}~more`)).to.equal(undefined);
        expect(knobPartKey('entityUpd~Liste~button~bSubPrev~~~~~button~bSubNext~~~~~text~1?0~i~1~a~b')).to.equal(
            undefined,
        );
        expect(knobPartKey('entityUpdateDetail2~12?3~~65535~Titel~b~a?b?c~1~0?3')).to.equal('select 12?3 0');
        expect(knobPartKey('entityUpdateDetail2~12?4~~65535~Titel~b~a?b?c~~16?40')).to.equal('select 12?4 16');
        expect(knobPartKey('entityUpdateDetail2~4?6~~2016~Auswahl~Komfort\r\n~Aus\r\n?Eco\r\n')).to.equal(undefined);
        expect(knobPartKey('entityUpdateDetail~3?0~~64000~1~75~42~enable~Farbe')).to.equal(undefined);
        expect(knobPartKey('pageType~cardEntities')).to.equal(undefined);
        expect(knobPartKey('weatherUpdate~a~b')).to.equal(undefined);
    });

    describe('examples (src-web/scripts/examples/knob-cardEntities*.txt, knob-cardSchedule.txt, knob-popupInSel*.txt)', () => {
        const lists = (name: string): KnobListPart[] => example(name, 'entityUpd').map(parseKnobListPart);
        const selections = (name: string): KnobSelectPart[] =>
            example(name, 'entityUpdateDetail2').map(parseKnobSelectPart);
        const shape = (parts: readonly (KnobListPart | KnobSelectPart)[]): string =>
            parts.map(p => `${p.first}+${p.entries.length}/${p.total}`).join(' ');

        it('every part of a list has 136 fields, at most 20 entries and fits into one message', () => {
            let count = 0;
            for (const name of [
                'cardEntities',
                'cardEntities-ellipse',
                'cardEntities-empty',
                'cardEntities-30',
                'cardEntities-update',
                'cardEntities-shrink',
                'cardEntities-48-long',
                'cardSchedule',
            ]) {
                for (const fields of example(name, 'entityUpd')) {
                    count++;
                    expect(fields.length - 1, name).to.equal(KNOB_LIST_FIELD_COUNT);
                    expect(Buffer.byteLength(fields.join('~'), 'utf8'), name).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
                    const part = parseKnobListPart(fields);
                    expect(part.valid, name).to.equal(true);
                    expect(part.dropped, name).to.equal(0);
                    expect(knobPartKey(fields.join('~')), name).to.equal(`list ${part.first}`);
                    for (const { entry } of part.entries) {
                        expect(Array.from(entry.name).length, name).to.be.at.most(KNOB_LIST_NAME_CHARS);
                        expect(Array.from(entry.value).length, name).to.be.at.most(KNOB_LIST_VALUE_CHARS);
                    }
                }
            }
            expect(count).to.equal(18);
        });

        it('the parts follow each other without a gap', () => {
            expect(shape(lists('cardEntities'))).to.equal('0+12/12');
            expect(lists('cardEntities')[0].kind).to.equal('roller');
            expect(lists('cardEntities-ellipse')[0].kind).to.equal('ellipse');
            expect(shape(lists('cardEntities-empty'))).to.equal('0+0/0');
            expect(shape(lists('cardEntities-30'))).to.equal('0+19/30 19+11/30');
            expect(shape(lists('cardEntities-update'))).to.equal('0+19/30 19+11/30 19+11/30');
            expect(shape(lists('cardEntities-shrink'))).to.equal('0+19/30 19+11/30 0+19/25 19+6/25');
            expect(shape(lists('cardEntities-48-long'))).to.equal('0+10/48 10+10/48 20+10/48 30+10/48 40+8/48');
            expect(shape(lists('cardSchedule'))).to.equal('0+8/8');
        });

        it('the update changes one value of one part', () => {
            const [, second, update] = lists('cardEntities-update');
            const changed = update.entries.filter((e, k) => e.entry.value !== second.entries[k].entry.value);
            expect(changed.map(e => [e.index, e.entry.value])).to.deep.equal([[22, '4 %']]);
        });

        it('the mask of a part counts the places of this part', () => {
            for (const part of lists('cardEntities-48-long')) {
                expect(part.entries.map(e => e.entry.secondFunction)).to.deep.equal(
                    part.entries.map(e => e.index % 2 === 0),
                );
            }
            expect(
                lists('cardEntities')[0]
                    .entries.filter(e => e.entry.secondFunction)
                    .map(e => e.index),
            ).to.deep.equal([3, 4, 6]);
            expect(lists('cardSchedule')[0].entries.some(e => e.entry.secondFunction)).to.equal(false);
        });

        it('the selection popup: 8 fields, no line break, the part with the active entry first', () => {
            for (const name of ['popupInSel', 'popupInSel-48']) {
                for (const fields of example(name, 'entityUpdateDetail2')) {
                    expect(fields.length - 1, name).to.equal(KNOB_SELECT_FIELD_COUNT);
                    expect(fields.join('~'), name).to.not.match(/\\r|\\n|\r|\n/);
                    expect(Buffer.byteLength(fields.join('~'), 'utf8'), name).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
                }
            }
            const [one] = selections('popupInSel');
            expect(shape([one])).to.equal('0+7/7');
            expect(one.active).to.equal(2);
            expect(one.entries[2].text).to.equal('Schlafzimmer Echo Show');
            const parts = selections('popupInSel-48');
            expect(shape(parts)).to.equal('22+22/48 0+22/48 44+4/48');
            expect(parts.map(p => p.active)).to.deep.equal([30, 30, 30]);
            expect(new Set(parts.flatMap(p => p.entries.map(e => e.index))).size).to.equal(48);
        });
    });
});
