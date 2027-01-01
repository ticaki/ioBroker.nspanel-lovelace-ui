import { expect } from 'chai';
import {
    KNOB_LIST_FIELD_COUNT,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_SELECT_FIELD_COUNT,
    parseKnobListPart,
    parseKnobSelectPart,
} from '../types/knob';
import { knobSelectText, splitKnobList, splitKnobSelection, type KnobSplit } from './knob-message';

/** head of a list page: headline and a navigation with two targets on the left, 78 bytes */
const HEAD = 'entityUpd~Service~button~bUp~\uE05C:\uE72F~65535:65535~~~button~bSubNext~\uE733~65535~~';

/** entries with a name and a value text of a given form */
function entries(
    count: number,
    name: (n: number) => string,
    value: (n: number) => string,
    id: (n: number) => string = n => `12?${n}`,
    color = '65535',
): string[] {
    return Array.from({ length: count }, (_unused, n) => ['text', id(n), '\uE2DB', color, name(n), value(n)].join('~'));
}

const none = (count: number): boolean[] => new Array<boolean>(count).fill(false);
const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');
const pad = (n: number): string => String(n).padStart(2, '0');

/** checks what holds for every list and gives the numbers of entries per part */
function checked(split: KnobSplit, total: number): number[] {
    let next = 0;
    expect(split.total).to.equal(total);
    for (const { first, payload } of split.parts) {
        const fields = payload.split('~');
        expect(fields.length - 1).to.equal(KNOB_LIST_FIELD_COUNT);
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        const part = parseKnobListPart(fields);
        expect(part).to.deep.include({ valid: true, first, total, dropped: 0 });
        expect(first).to.equal(next);
        expect(part.entries.length).to.be.at.most(20);
        next += part.entries.length;
    }
    expect(next).to.equal(total);
    expect(split.layout).to.deep.equal(split.parts.map(p => parseKnobListPart(p.payload.split('~')).entries.length));
    return split.layout;
}

describe('lib/pages/knob-message - a list in several messages', () => {
    it('fills every part with as many entries as fit, at most 20', () => {
        const kinds: [string, string[], number[]][] = [
            [
                'service',
                entries(
                    48,
                    n => `Steckdose Terrasse ${pad(n)}`,
                    () => 'nicht erreichbar',
                ),
                [15, 14, 14, 5],
            ],
            [
                'short',
                entries(
                    48,
                    n => `Tür ${n}`,
                    () => 'zu',
                ),
                [20, 20, 8],
            ],
            [
                'cyrillic',
                entries(
                    48,
                    n => `Датчик движения ${pad(n)}`,
                    () => 'не в сети',
                ),
                [12, 12, 12, 12],
            ],
            [
                'at the limit',
                entries(
                    48,
                    n => `${'Rauchmelder Schlafzimmer Dachgeschoss links'.padEnd(46, 'x')}${pad(n)}`,
                    () => 'x'.repeat(32),
                ),
                [8, 8, 8, 8, 8, 8],
            ],
        ];
        for (const [name, items, layout] of kinds) {
            expect(checked(splitKnobList(HEAD, items, none(48), 'roller'), 48), name).to.deep.equal(layout);
        }
    });

    it('0, 1, 20, 21, 48, 49 and 1000 entries', () => {
        const items = (count: number): string[] =>
            entries(
                count,
                n => `Tür ${n}`,
                () => 'zu',
            );
        const layouts = [0, 1, 20, 21, 48, 49, 1000].map(count =>
            checked(splitKnobList(HEAD, items(count), none(count), 'roller'), Math.min(48, count)),
        );
        expect(layouts).to.deep.equal([[0], [1], [20], [20, 1], [20, 20, 8], [20, 20, 8], [20, 20, 8]]);
        const empty = splitKnobList(HEAD, [], [], 'ellipse').parts;
        expect(empty).to.have.length(1);
        expect(empty[0].payload).to.equal(`${HEAD}${'~'.repeat(120)}~0~0?0~1`);
    });

    it('leaves out empty items before it counts, their second functions with them', () => {
        const items = entries(
            6,
            n => `Name ${n}`,
            () => 'an',
        );
        items[1] = '';
        items[4] = '~~~~~';
        const split = splitKnobList(HEAD, items, [true, true, false, false, true, true], 'roller');
        expect(checked(split, 4)).to.deep.equal([4]);
        const part = parseKnobListPart(split.parts[0].payload.split('~'));
        expect(part.entries.map(e => e.entry.name)).to.deep.equal(['Name 0', 'Name 2', 'Name 3', 'Name 5']);
        expect(part.entries.map(e => e.entry.secondFunction)).to.deep.equal([true, false, false, true]);
    });

    it('the mask of a part counts the places of this part, the kind stands in every part', () => {
        const items = entries(
            45,
            n => `Lampe im Wohnzimmer ${pad(n)}`,
            () => 'eingeschaltet',
        );
        const second = items.map((_item, n) => n % 3 === 0);
        const split = splitKnobList(HEAD, items, second, 'ellipse');
        expect(checked(split, 45).length).to.be.greaterThan(2);
        for (const { payload } of split.parts) {
            const part = parseKnobListPart(payload.split('~'));
            expect(part.kind).to.equal('ellipse');
            expect(part.entries.map(e => e.entry.secondFunction)).to.deep.equal(
                part.entries.map(e => e.index % 3 === 0),
            );
        }
    });

    it('shortens names to 48 and value texts to 32 characters, never a state or a number', () => {
        const items = [
            ['text', '1?0', 'i', '1', 'N'.repeat(60), 'W'.repeat(40)].join('~'),
            ['text', '1?1', 'i', '1', 'Ж'.repeat(48), 'Ж'.repeat(32)].join('~'),
            ['number', '1?2', 'i', '1', 'Zahl', '123456789012345678901234567890|0|99999999'].join('~'),
            ['switch', '1?3', 'i', '1', 'Schalter', '1'].join('~'),
        ];
        const part = parseKnobListPart(splitKnobList(HEAD, items, none(4), 'roller').parts[0].payload.split('~'));
        expect(part.entries[0].entry.name).to.equal(`${'N'.repeat(45)}...`);
        expect(part.entries[0].entry.value).to.equal(`${'W'.repeat(29)}...`);
        expect(part.entries[1].entry).to.deep.include({ name: 'Ж'.repeat(48), value: 'Ж'.repeat(32) });
        expect(part.entries[2].entry.value).to.equal('123456789012345678901234567890|0|99999999');
        expect(part.entries[3].entry.value).to.equal('1');
    });

    describe('keeps its parts', () => {
        const names = (n: number): string => `Bewegungsmelder Flur OG ${pad(n)}`;
        const items = entries(30, names, () => '100 %');
        const before = splitKnobList(HEAD, items, none(30), 'roller');

        it('a changed value changes exactly one part', () => {
            expect(checked(before, 30)).to.deep.equal([17, 13]);
            const changed = items.with(20, items[20].replace('100 %', '7 %'));
            const after = splitKnobList(HEAD, changed, none(30), 'roller', { layout: before.layout });
            expect(after.layout).to.deep.equal(before.layout);
            expect(after.parts.map((p, i) => p.payload === before.parts[i].payload)).to.deep.equal([true, false]);
            const same = splitKnobList(HEAD, items, none(30), 'roller', { layout: before.layout });
            expect(same.parts).to.deep.equal(before.parts);
        });

        it('a layout that would not be chosen again stays as long as it fits', () => {
            // the first entries got shorter: a fresh split would take more, the parts stay
            const shorter = items.map((item, n) => (n < 6 ? item.replace('Bewegungsmelder Flur OG', 'Tür') : item));
            expect(splitKnobList(HEAD, shorter, none(30), 'roller').layout).to.deep.equal([19, 11]);
            expect(splitKnobList(HEAD, shorter, none(30), 'roller', { layout: before.layout }).layout).to.deep.equal(
                before.layout,
            );
        });

        it('another number of entries and a part that does not fit any more split anew', () => {
            const fewer = splitKnobList(HEAD, items.slice(0, 25), none(25), 'roller', { layout: before.layout });
            expect(checked(fewer, 25)).to.deep.equal([17, 8]);
            const more = splitKnobList(
                HEAD,
                [
                    ...items,
                    ...entries(
                        3,
                        n => `Neu ${n}`,
                        () => '1 %',
                        n => `12?${30 + n}`,
                    ),
                ],
                none(33),
                'roller',
                { layout: before.layout },
            );
            expect(checked(more, 33)).to.deep.equal([17, 16]);
            const longer = items.with(3, items[3].replace('100 %', 'seit gestern nicht erreichbar'));
            const grown = splitKnobList(HEAD, longer, none(30), 'roller', { layout: before.layout });
            expect(checked(grown, 30)).to.deep.equal([16, 14]);
            // nonsense as a layout is no layout
            for (const layout of [[], [30], [0, 30], [17, 12], [17, 13, 0], [17.5, 12.5]]) {
                expect(checked(splitKnobList(HEAD, items, none(30), 'roller', { layout }), 30)).to.deep.equal([17, 13]);
            }
        });
    });

    it('a single entry that is too long for a message is shortened, the number of fields stays', () => {
        const long = ['text', '1?0', 'i', '1', 'N'.repeat(48), 'W'.repeat(32)].join('~');
        const split = splitKnobList(HEAD, [long, long], none(2), 'roller', { maxBytes: 280 });
        expect(split.layout).to.deep.equal([1, 1]);
        for (const { payload } of split.parts) {
            expect(bytes(payload)).to.be.at.most(280);
            expect(payload.split('~').length - 1).to.equal(KNOB_LIST_FIELD_COUNT);
        }
    });
});

describe('lib/pages/knob-message - the selection popup in several messages', () => {
    const head = { id: '12?3', color: '65535', headline: 'Lautsprecher' };
    const read = (split: KnobSplit): ReturnType<typeof parseKnobSelectPart>[] =>
        split.parts.map(({ first, payload }) => {
            const fields = payload.split('~');
            expect(fields.length - 1).to.equal(KNOB_SELECT_FIELD_COUNT);
            expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            expect(payload).to.not.match(/[\r\n]/);
            const part = parseKnobSelectPart(fields);
            expect(part).to.deep.include({ valid: true, first, id: '12?3', headline: 'Lautsprecher', dropped: 0 });
            return part;
        });

    it('one message for a short list: the entries as they are, the active one in the fields 5 and 7', () => {
        const split = splitKnobSelection(head, ['Küche', 'Wohnzimmer', 'Bad'], 1);
        expect(split.parts.map(p => p.payload)).to.deep.equal([
            'entityUpdateDetail2~12?3~~65535~Lautsprecher~Wohnzimmer~Küche?Wohnzimmer?Bad~1~0?3',
        ]);
        expect(splitKnobSelection(head, ['a', 'b'], undefined).parts[0].payload).to.equal(
            'entityUpdateDetail2~12?3~~65535~Lautsprecher~~a?b~~0?2',
        );
        expect(splitKnobSelection(head, ['a', 'b'], 7).parts[0].payload).to.match(/~~a\?b~~0\?2$/);
        expect(splitKnobSelection({ ...head, current: 'Eco_Modus' }, ['a', 'b'], 0).parts[0].payload).to.equal(
            'entityUpdateDetail2~12?3~~65535~Lautsprecher~Eco Modus~a?b~0~0?2',
        );
        expect(splitKnobSelection(head, [], undefined).parts[0].payload).to.equal(
            'entityUpdateDetail2~12?3~~65535~Lautsprecher~~~~0?0',
        );
    });

    it('texts: one line, no separator, at most 48 characters, an empty entry keeps its place', () => {
        expect(knobSelectText('Eco_Modus')).to.equal('Eco Modus');
        expect(knobSelectText('Wer? Ich~du\r\nwir')).to.equal('Wer Ich-du wir');
        expect(knobSelectText(null)).to.equal('');
        expect(knobSelectText('x'.repeat(60))).to.equal(`${'x'.repeat(45)}...`);
        const [part] = read(splitKnobSelection(head, ['a', '', 'Komfort\r\n', 'd?e'], 2));
        expect(part.entries.map(e => e.text)).to.deep.equal(['a', '', 'Komfort', 'd e']);
        expect(part.active).to.equal(2);
    });

    it('several messages: nothing is cut off, the part with the active entry comes first', () => {
        const lists: [string[], number[]][] = [
            [Array.from({ length: 48 }, (_unused, n) => `Meine Lieblingslieder ${pad(n)}`), [37, 11]],
            [Array.from({ length: 48 }, (_unused, n) => `Die schönsten Hörspiele für Kinder ${pad(n)}`), [22, 22, 4]],
            [Array.from({ length: 48 }, (_unused, n) => `${'Ж'.repeat(46)}${pad(n)}`), [9, 9, 9, 9, 9, 3]],
        ];
        for (const [texts, layout] of lists) {
            const split = splitKnobSelection(head, texts, 40);
            expect(split.layout, texts[0]).to.deep.equal(layout);
            const parts = read(split);
            expect(parts[0].entries.some(e => e.index === 40)).to.equal(true);
            expect(parts.slice(1).map(p => p.first)).to.deep.equal(
                parts
                    .slice(1)
                    .map(p => p.first)
                    .sort((a, b) => a - b),
            );
            const all = parts.flatMap(p => p.entries).sort((a, b) => a.index - b.index);
            expect(all.map(e => e.text)).to.deep.equal(texts);
            expect(parts.every(p => p.active === 40 && p.total === 48)).to.equal(true);
        }
    });

    it('at most 48 entries; a layout is kept, another active entry changes every part', () => {
        const texts = Array.from({ length: 60 }, (_unused, n) => `Die schönsten Hörspiele für Kinder ${pad(n)}`);
        const before = splitKnobSelection(head, texts, 2);
        expect(before.total).to.equal(48);
        expect(before.parts.map(p => p.first)).to.deep.equal([0, 22, 44]);
        const after = splitKnobSelection(head, texts, 30, { layout: before.layout });
        expect(after.layout).to.deep.equal(before.layout);
        expect(after.parts.map(p => p.first)).to.deep.equal([22, 0, 44]);
        expect(after.parts.every(p => before.parts.every(b => b.payload !== p.payload))).to.equal(true);
        expect(splitKnobSelection(head, texts.slice(0, 30), 2, { layout: before.layout }).layout).to.deep.equal([
            22, 8,
        ]);
    });
});
