import { describe, expect, it } from 'vitest';
import {
    KNOB_LIST_KIND_FIELD,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_LIST_POSITION_FIELD,
    knobListPlaceholderColor,
} from '../../../src/lib/types/knob';
import { ELLIPSE, listField, ListRoll, ROLLER, table } from './list';
import { listValue, parsePage, parseSelection } from './messages';
import { SelectPopup } from './popups';
import { Bench, example, exampleLine, exampleLines, measure } from './testing';
import { listName } from './text';

/** the German texts */
const CFG = exampleLine('cfg', 'knobCfg');
/** the roller with 12 entries */
const SERVICE = exampleLine('cardEntities', 'entityUpd');
/** 30 entries in two parts, an ellipse */
const [PART1 = '', PART2 = ''] = exampleLines('cardEntities-30', 'entityUpd');
const SELECTION = exampleLine('popupInSel', 'entityUpdateDetail2');

/** a message with other fields, by their numbers */
function changed(line: string, fields: Readonly<Record<number, string>>): string {
    const parts = line.split('~');
    for (const [n, value] of Object.entries(fields)) {
        parts[Number(n)] = value;
    }
    return parts.join('~');
}

/** the first `count` entries of the roller of the example as a whole list */
function short(count: number): string {
    const parts = SERVICE.split('~');
    for (let at = 14 + 6 * count; at < 134; at++) {
        parts[at] = '';
    }
    parts[KNOB_LIST_POSITION_FIELD] = `0?${count}`;
    return parts.join('~');
}

/** started, the list page is shown and entered */
function listPage(...messages: string[]): Bench {
    const b = new Bench();
    b.engine.reset('0.0.9');
    b.send('timeout~20', 'dimmode~15~80~0~65535', CFG, ...messages).run(4);
    b.took();
    return b;
}

/** turns to an entry and lets the list catch it */
function toEntry(b: Bench, entries: number): Bench {
    return b.turn(3 * entries, 0.02).run(1.5);
}

const names = (b: Bench): (string | undefined)[] => b.engine.list.entries.map(item => item?.name);

describe('knob lists: messages', () => {
    it('reads every example of a list page', () => {
        const all: [string, string, number, 'roller' | 'ellipse', number][] = [
            ['cardEntities', 'cardEntities', 12, 'roller', 1],
            ['cardEntities-ellipse', 'cardEntities', 12, 'ellipse', 1],
            ['cardEntities-empty', 'cardEntities', 0, 'roller', 1],
            ['cardEntities-30', 'cardEntities', 30, 'ellipse', 2],
            ['cardEntities-update', 'cardEntities', 30, 'ellipse', 3],
            ['cardEntities-shrink', 'cardEntities', 25, 'ellipse', 4],
            ['cardEntities-48-long', 'cardEntities', 48, 'roller', 5],
            ['cardSchedule', 'cardSchedule', 8, 'roller', 1],
        ];
        for (const [name, card, total, kind, parts] of all) {
            const lines = exampleLines(name, 'entityUpd');
            expect(lines, name).toHaveLength(parts);
            for (const line of lines) {
                expect(line.split('~'), name).toHaveLength(KNOB_LIST_KIND_FIELD + 1);
                expect(parsePage(card, line.split('~').slice(1)), name).toMatchObject({ view: 'list', items: [] });
            }
            const b = listPage(...example(name));
            expect(b.engine, name).toMatchObject({
                stateName: 'page',
                isList: true,
                listKind: kind,
                listTotal: total,
                listKnown: total,
                listSelected: total > 0 ? 0 : undefined,
            });
        }
    });

    it('an entry has icon, two colors, name, value and the bit of the mask like in the grid', () => {
        const { list, title, left, right } = parsePage('cardEntities', SERVICE.split('~').slice(1));
        expect(title).toBe('Service');
        expect(left.there && right.there).toBe(true);
        expect(list).toMatchObject({ valid: true, total: 12, kind: 'roller' });
        const items = list?.entries.map(entry => entry.value) ?? [];
        expect(items.map(item => item.kind).join(' ')).toBe(
            'text switch button text number text light shutter select text text timer',
        );
        expect(items.map(item => item.second)).toEqual(Array.from({ length: 12 }, (_, k) => [3, 4, 6].includes(k)));
        expect(items[6]).toMatchObject({ id: '6?6', name: 'Stehlampe', value: '1' });
        expect(items[6]?.top).toBeDefined();
        expect(items[8]).toMatchObject({ kind: 'select', popup: 'popupInSel' });
        // what stands below the name
        const values = items.map(item => listValue(item, 'An', 'Aus'));
        expect(values.slice(0, 9)).toEqual([
            ...['6.4.1', 'An', 'Start', '21,5°C', '35', 'nicht erreichbar', 'An', '', 'Schlafzimmer Echo Show'],
        ]);
    });

    it('a message without field 135 is the whole list, without field 136 a roller', () => {
        const old = SERVICE.split('~').slice(0, KNOB_LIST_POSITION_FIELD).join('~');
        const b = listPage('pageType~cardEntities', old);
        expect(b.engine).toMatchObject({ isList: true, listKind: 'roller', listTotal: 12, listKnown: 12 });
    });

    it('a total of 1000 is 48, entries behind it are dropped', () => {
        const b = listPage('pageType~cardEntities', changed(SERVICE, { [KNOB_LIST_POSITION_FIELD]: '0?1000' }));
        expect(b.engine).toMatchObject({ listTotal: KNOB_LIST_MAX_ENTRIES, listKnown: 12 });
        b.send(changed(SERVICE, { [KNOB_LIST_POSITION_FIELD]: '40?1000' })).run(0.1);
        expect(b.engine).toMatchObject({ listTotal: 48, listKnown: 20 });
        expect(names(b)[47]).toBe('Rollladen Wohnzimmer');
    });

    it('a part with a wrong position only brings the head', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        for (const position of ['x', '12?12', '40?12', '3']) {
            b.send(changed(SERVICE, { 1: 'Anders', [KNOB_LIST_POSITION_FIELD]: position })).run(0.1);
            expect(b.engine, position).toMatchObject({ title: 'Anders', listTotal: 12, listKnown: 12 });
        }
    });

    it('reads the examples of the selection popup: entries, active entry, position', () => {
        expect(parseSelection(SELECTION.split('~').slice(1))).toMatchObject({
            id: '12?3',
            headline: 'Lautsprecher',
            active: 2,
            valid: true,
            total: 7,
        });
        const parts = exampleLines('popupInSel-48', 'entityUpdateDetail2').map(line =>
            parseSelection(line.split('~').slice(1)),
        );
        expect(parts.map(part => [part.entries[0]?.index, part.entries.length, part.total, part.active])).toEqual([
            [22, 22, 48, 30],
            [0, 22, 48, 30],
            [44, 4, 48, 30],
        ]);
    });
});

describe('knob lists: a list in several messages', () => {
    it('the first part is shown at once, the rest fills in and nothing shifts', () => {
        const b = listPage('pageType~cardEntities', PART1);
        expect(b.engine).toMatchObject({ stateName: 'page', listKind: 'ellipse', listTotal: 30, listKnown: 19 });
        const before = names(b).slice(0, 19);
        expect(before.every(name => name !== undefined)).toBe(true);
        expect(names(b).slice(19)).toEqual(Array.from({ length: 11 }, () => undefined));
        toEntry(b, 2);
        const { pos } = b.engine.roll;
        b.run(0.3).send(PART2).run(0.1);
        expect(b.engine).toMatchObject({ listTotal: 30, listKnown: 30, listSelected: 2 });
        expect(names(b).slice(0, 19)).toEqual(before);
        expect(names(b)[19]).toBe('Fensterkontakt Terrasse 2');
        expect(b.engine.roll.pos).toBe(pos);
        expect(b.took()).toEqual([]);
    });

    it('an entry that has not arrived can be reached, a click on it does nothing', () => {
        const b = listPage('pageType~cardEntities', PART1);
        toEntry(b, 19);
        expect(b.engine.listSelected).toBe(19);
        b.press().run(0.5).double().run(0.5);
        expect(b.took()).toEqual([]);
        // the part comes: the entry appears at its place and works
        b.send(PART2).run(0.1).press().run(0.5);
        expect(b.engine.listSelected).toBe(19);
        expect(b.took()).toEqual(['buttonPress2,7?19,button']);
    });

    it('a part with one changed value replaces it in place', () => {
        const [, , update = ''] = exampleLines('cardEntities-update', 'entityUpd');
        const b = listPage('pageType~cardEntities', PART1, PART2);
        toEntry(b, 21);
        const before = b.engine.list.entries.map(item => item?.value);
        const { pos } = b.engine.roll;
        b.send(update).run(0.1);
        const after = b.engine.list.entries.map(item => item?.value);
        expect(after.filter((value, i) => value !== before[i])).toHaveLength(1);
        expect(names(b)).toHaveLength(30);
        expect(b.engine).toMatchObject({ listSelected: 21, listKnown: 30 });
        expect(b.engine.roll.pos).toBe(pos);
    });

    it('30 entries become 25 while entry 28 is selected: the list glides to the last one', () => {
        const [, , first = '', second = ''] = exampleLines('cardEntities-shrink', 'entityUpd');
        const b = listPage('pageType~cardEntities', PART1, PART2);
        toEntry(b, 28);
        expect(b.engine.listSelected).toBe(28);
        b.send(first).run(1 / 60);
        // the length counts with the first new part, behind it still stand the old entries on their numbers
        // the picture still stands in the gap behind the new end: nothing is selected until it has left it
        expect(b.engine).toMatchObject({ listTotal: 25, listKnown: 25, listSelected: undefined });
        expect(b.engine.roll.pos).toBeGreaterThan(24);
        b.send(second).run(1);
        expect(b.engine).toMatchObject({ listTotal: 25, listKnown: 25, listSelected: 24 });
        expect(b.engine.roll.pos).toBe(24);
        // a selected number inside of the new list stays
        const c = listPage('pageType~cardEntities', PART1, PART2);
        toEntry(c, 7).send(first, second).run(0.5);
        expect(c.engine.listSelected).toBe(7);
    });

    it('parts in the wrong order give the same list', () => {
        const b = listPage('pageType~cardEntities', PART2);
        expect(b.engine).toMatchObject({ stateName: 'page', listTotal: 30, listKnown: 11, listSelected: 0 });
        expect(names(b)[0]).toBeUndefined();
        b.send(PART1).run(0.1);
        const c = listPage('pageType~cardEntities', PART1, PART2);
        expect(names(b)).toEqual(names(c));
        expect(b.engine.listKnown).toBe(30);
    });

    it('pageType empties the list of the coming page, the shown one stays until it is there', () => {
        const b = listPage('pageType~cardEntities', PART1, PART2);
        b.hold().run(1);
        expect(b.engine.stateName).toBe('browse');
        b.turn(2).run(0.1);
        expect(b.took()).toEqual(['buttonPress2,bSubNext,button']);
        b.send('pageType~cardEntities').run(0.1);
        expect(b.engine.listTotal).toBe(30);
        b.send(SERVICE).run(1);
        expect(b.engine).toMatchObject({ title: 'Service', listTotal: 12, listKnown: 12, listKind: 'roller' });
        // and a grid after a list is a ring again
        b.turn(2).run(0.1).send('pageType~cardGrid', exampleLine('cardGrid-6', 'entityUpd')).run(1);
        expect(b.engine).toMatchObject({ isList: false, stateName: 'browse' });
        expect(b.engine.items).toHaveLength(6);
    });

    it('the same card coming back after a popup keeps list, level and selected entry', () => {
        const b = listPage('pageType~cardEntities', PART1, PART2);
        toEntry(b, 20);
        b.send('pageType~popupNotify', exampleLine('popupNotify', 'entityUpdateDetail')).run(1);
        expect(b.engine.stateName).toBe('note');
        b.press().run(0.5);
        b.took();
        // the adapter shows the card again, part by part: nothing gets empty in between
        b.send('pageType~cardEntities', PART1).run(0.2);
        expect(b.engine).toMatchObject({ stateName: 'page', listTotal: 30, listKnown: 30, listSelected: 20 });
        b.send(PART2).run(0.2);
        expect(b.engine).toMatchObject({ stateName: 'page', listKnown: 30, listSelected: 20 });
    });

    it('in the page selection the list stands at its first entry, entering starts there', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 5);
        b.hold().run(1);
        expect(b.engine).toMatchObject({ stateName: 'browse', listSelected: 0, title: 'Service' });
        b.press().run(1);
        expect(b.engine).toMatchObject({ stateName: 'page', listSelected: 0 });
    });
});

describe('knob lists: turning and pressing', () => {
    it('three steps per entry, never accelerated, and it catches after a rest', () => {
        const b = listPage('knobCfg~0~30~~~0~100', 'pageType~cardEntities', SERVICE);
        b.turn(9, 0.005).run(1.5);
        expect(b.engine.listSelected).toBe(3);
        b.turn(2).run(1.5);
        expect(b.engine).toMatchObject({ listSelected: 4 });
        expect(b.engine.roll.pos).toBe(4);
        b.turn(-1).run(1.5);
        expect(b.engine.roll.pos).toBe(4);
        expect(b.took()).toEqual([]);
    });

    it('a click acts by the type, a double click only with the bit of the mask', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,6?0,button']);
        // without the bit: two clicks, at once
        b.run(0.5).double().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,6?0,button', 'buttonPress2,6?0,button']);
        // entry 3 has the bit: the click waits, the double click is another event
        toEntry(b, 3);
        b.press().run(0.2);
        expect(b.took()).toEqual([]);
        b.run(0.2);
        expect(b.took()).toEqual(['buttonPress2,6?3,button']);
        b.run(0.5).double().run(0.1);
        expect(b.took()).toEqual(['buttonPress3,6?3,button']);
        // the slider and the light open their popup with the double click
        toEntry(b, 1).run(0.5).double().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupSlider,6?4']);
        expect(b.engine.stateName).toBe('slider');
    });

    it('appointments have no second function', () => {
        const b = listPage(...example('cardSchedule'));
        expect(b.engine.page.card).toBe('cardSchedule');
        toEntry(b, 1).press().run(0.05);
        expect(b.took()).toEqual(['buttonPress2,9?1,button']);
    });

    it('an empty list: nothing to turn, nothing to press', () => {
        const b = listPage(...example('cardEntities-empty'));
        b.turn(9).rest().press().run(0.5).double().run(0.5);
        expect(b.took()).toEqual([]);
        expect(b.engine).toMatchObject({ stateName: 'page', listSelected: undefined, listTotal: 0 });
        expect(b.engine.text('noEntries')).toBe('Keine Einträge');
    });

    it('a long press leads to the page selection, the timeout to the screensaver', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        b.hold();
        expect(b.engine.stateName).toBe('browse');
        b.press().run(25);
        expect(b.took()).toEqual(['sleepReached,cardEntities']);
    });

    it('with the screensaver only by hand the page dims and rolls back to the first entry', () => {
        const b = listPage('knobCfg~0~30~~~1', 'pageType~cardEntities', SERVICE);
        toEntry(b, 6).run(25);
        expect(b.took()).toEqual(['standby,cardEntities,1,15']);
        expect(b.engine).toMatchObject({ stateName: 'page', listSelected: 0 });
        expect(b.engine.roll.pos).toBe(0);
    });
});

describe('knob lists: the end of the roller', () => {
    /** the roller of the example at its last entry */
    function atEnd(): Bench {
        const b = listPage('pageType~cardEntities', SERVICE);
        return toEntry(b, 11);
    }

    it('six steps over the end: it stretches and jumps to the first entry', () => {
        const b = atEnd();
        expect(b.engine.listSelected).toBe(11);
        b.turn(5, 0.1);
        // stretched: the last entry stays selected, nothing has moved on
        expect(b.engine).toMatchObject({ listSelected: 11 });
        expect(b.engine.roll).toMatchObject({ pulled: 5, jump: undefined });
        expect(b.engine.roll.pull).toBeCloseTo(5 / 6, 1);
        b.turn(1, 0.05);
        expect(b.engine.roll.jump).toMatchObject({ dir: 1 });
        b.run(0.3);
        expect(b.engine).toMatchObject({ listSelected: 0 });
        expect(b.engine.roll).toMatchObject({ pos: 0, pull: 0, pulled: 0, jump: undefined });
        // and the other way round
        b.turn(-6, 0.1).run(0.3);
        expect(b.engine.listSelected).toBe(11);
        expect(b.took()).toEqual([]);
    });

    it('three steps and waiting: after 0.6 s everything springs back', () => {
        const b = atEnd().turn(3, 0.1);
        expect(b.engine.roll.pulled).toBe(3);
        b.run(0.45);
        expect(b.engine.roll.pulled).toBe(3);
        b.run(0.6);
        expect(b.engine.roll).toMatchObject({ pulled: 0, pull: 0, pos: 11 });
        // the count starts again
        b.turn(5, 0.1);
        expect(b.engine.roll).toMatchObject({ pulled: 5, jump: undefined });
    });

    it('turning back takes the resistance out first, only then it selects again', () => {
        const b = atEnd().turn(3, 0.1).turn(-2, 0.1);
        expect(b.engine.roll.pulled).toBe(1);
        expect(b.engine.listSelected).toBe(11);
        b.turn(-1, 0.1);
        expect(b.engine.roll.pulled).toBe(0);
        expect(b.engine.roll.ring.target).toBe(11);
        b.turn(-3, 0.1).run(1.5);
        expect(b.engine.listSelected).toBe(10);
    });

    it('a click while it is stretched acts on the last entry and lets go', () => {
        const b = atEnd().turn(4, 0.1);
        b.press().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupTimer,6?11']);
        expect(b.engine.roll.pulled).toBe(0);
    });

    it('a list with two entries never jumps, it only gives way a little', () => {
        const b = listPage('pageType~cardEntities', short(2));
        expect(b.engine.listTotal).toBe(2);
        toEntry(b, 1);
        b.turn(8, 0.05);
        expect(b.engine).toMatchObject({ listSelected: 1 });
        expect(b.engine.roll).toMatchObject({ pulled: 2, jump: undefined });
        expect(b.engine.roll.pull).toBeLessThan(0.34);
        b.run(1);
        expect(b.engine.roll).toMatchObject({ pulled: 0, pull: 0, pos: 1 });
        // with four entries it jumps
        const c = listPage('pageType~cardEntities', short(4));
        toEntry(c, 3).turn(6, 0.05).run(0.3);
        expect(c.engine.listSelected).toBe(0);
    });

    it('the entry of the other end peeks in 81 px away at the fifth step', () => {
        const give = 1 - (1 - 5 / 6) ** 2;
        const far = 62 * (2 - (2 - ROLLER.pull.peek) * give);
        expect(Math.round(table(ROLLER.way, far))).toBe(81);
        expect(table(ROLLER.size, far)).toBeCloseTo(0.59, 1);
        expect(ROLLER.field).toBeCloseTo(146, 0);
        expect(listField('ellipse')).toBeCloseTo(159, 0);
        expect(ELLIPSE.track).toBe(88);
    });
});

describe('knob lists: the gap of the ellipse', () => {
    /** the ellipse of the example (12 entries) at its last entry */
    function atEnd(): Bench {
        const b = listPage(...example('cardEntities-ellipse'));
        expect(b.engine.listKind).toBe('ellipse');
        return toEntry(b, 11);
    }

    it('four steps into the gap and letting go: back to the last entry', () => {
        const b = atEnd();
        expect(b.engine.listSelected).toBe(11);
        b.turn(4, 0.05);
        // in the gap nothing is selected
        expect(b.engine.listSelected).toBeUndefined();
        b.run(2);
        expect(b.engine.listSelected).toBe(11);
        expect(b.engine.roll.pos).toBe(11);
        for (const steps of [1, 2, 3]) {
            b.turn(steps, 0.05).run(2);
            expect(b.engine.roll.pos, String(steps)).toBe(11);
        }
    });

    it('from the fifth step on it pulls over to the first entry', () => {
        const b = atEnd().turn(5, 0.05).run(2);
        expect(b.engine.listSelected).toBe(0);
        expect(b.engine.roll.pos).toBe(0);
        // six steps are the whole way, and back to the left the same
        b.turn(-6, 0.05);
        expect(b.engine.listSelected).toBe(11);
        b.run(2).turn(6, 0.05).run(2);
        expect(b.engine.listSelected).toBe(0);
        b.turn(-4, 0.05).run(2);
        expect(b.engine.listSelected).toBe(0);
        b.turn(-5, 0.05).run(2);
        expect(b.engine.listSelected).toBe(11);
        expect(b.took()).toEqual([]);
    });

    it('a click in the gap does nothing', () => {
        const b = atEnd().turn(3, 0.05).rest();
        b.press().run(0.3).double().run(0.3);
        expect(b.took()).toEqual([]);
        b.run(2).press().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupTimer,6?11']);
    });

    it('with one entry the gap leads back to it', () => {
        const b = listPage('pageType~cardEntities', changed(short(1), { [KNOB_LIST_KIND_FIELD]: '1' }));
        expect(b.engine).toMatchObject({ listKind: 'ellipse', listTotal: 1 });
        b.turn(6, 0.05).run(2);
        expect(b.engine.listSelected).toBe(0);
        b.turn(-4, 0.05).run(2);
        expect(b.engine.listSelected).toBe(0);
    });

    it('an entry that is not known has a fixed color of its own on the rim', () => {
        expect(knobListPlaceholderColor(19)).toEqual(knobListPlaceholderColor(19));
        expect(knobListPlaceholderColor(19)).not.toEqual(knobListPlaceholderColor(20));
    });
});

describe('knob lists: names that are too long', () => {
    it('wraps in one size by three rules', () => {
        const field = ROLLER.field;
        const wrap = (name: string): string[] => listName(measure, name, field).lines;
        expect(wrap('Haustür')).toEqual(['Haustür']);
        expect(wrap('Steckdose Terrasse')).toEqual(['Steckdose', 'Terrasse']);
        expect(wrap('Batterie Bewegungsmelder Flur')).toEqual(['Batterie', 'Bewegungsmelder Flur']);
        expect(wrap('Rauchmelder Schlafzimmer Dachgeschoss links')).toEqual([
            'Rauchmelder',
            'Schlafzimmer Dachgeschoss links',
        ]);
        // the first word does not fit: one line
        expect(wrap('Wohnzimmerdeckenleuchte vorn')).toEqual(['Wohnzimmerdeckenleuchte vorn']);
        expect(listName(measure, 'Haustür', field).over).toBe(0);
        expect(listName(measure, 'Steckdose Terrasse', field).over).toBe(0);
        expect(listName(measure, 'Batterie Bewegungsmelder Flur', field).over).toBeGreaterThan(20);
        expect(listName(measure, 'Wohnzimmerdeckenleuchte', field).over).toBeGreaterThan(20);
    });

    it('the last line of the selected entry scrolls after 2 s of rest, with 24 px/s', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 9);
        const { over } = listName(measure, 'Batterie Bewegungsmelder Flur', ROLLER.field);
        // 2 s after the last step, the list stands at a whole entry: toEntry has rested for 1.5 s
        expect(b.engine.listScroll).toBe(0);
        b.run(0.4);
        expect(b.engine.listScroll).toBe(0);
        b.run(0.6);
        const first = b.engine.listScroll;
        expect(first).toBeGreaterThan(0);
        b.run(0.5);
        expect(b.engine.listScroll - first).toBeGreaterThanOrEqual(11);
        expect(b.engine.listScroll - first).toBeLessThanOrEqual(13);
        // it stands at its end and comes back
        b.run(over / 24 + 0.5);
        expect(b.engine.listScroll).toBe(over);
        b.run(2.7);
        expect(b.engine.listScroll).toBe(0);
        // a name that fits never moves
        toEntry(b, -8).run(5);
        expect(b.engine.listSelected).toBe(1);
        expect(b.engine.listScroll).toBe(0);
    });

    it('the first step puts it back to its start', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 9).run(2);
        expect(b.engine.listScroll).toBeGreaterThan(0);
        b.turn(1, 0.02);
        expect(b.engine.listScroll).toBe(0);
        // back at rest it waits for 2 s again
        b.run(2.5);
        expect(b.engine.listScroll).toBe(0);
        b.run(1.5);
        expect(b.engine.listScroll).toBeGreaterThan(0);
    });

    it('a new value lets it run on, a new name starts it again', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 9).run(2);
        const before = b.engine.listScroll;
        expect(before).toBeGreaterThan(0);
        b.send(SERVICE.replace('~48 %~', '~47 %~')).run(1 / 60);
        expect(b.engine.list.at(9)?.value).toBe('47 %');
        expect(b.engine.listScroll).toBeGreaterThanOrEqual(before);
        b.send(SERVICE.replace('Batterie Bewegungsmelder Flur', 'Batterie Bewegungsmelder Keller')).run(1 / 60);
        expect(b.engine.listScroll).toBe(0);
    });

    it('it stands still in the page selection and below a popup', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 10).run(2);
        expect(b.engine.listScroll).toBeGreaterThan(0);
        b.send('pageType~popupNotify', exampleLine('popupNotify', 'entityUpdateDetail')).run(3);
        expect(b.engine.roll.rest).toBe(0);
    });
});

describe('knob lists: selection popup', () => {
    /** the roller of the example with the popup of its selection (entry 8) open */
    function opened(): Bench {
        const b = listPage('pageType~cardEntities', SERVICE);
        toEntry(b, 8).press().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupInSel,6?8']);
        expect(b.engine.stateName).toBe('select');
        return b;
    }
    const answer = SELECTION.replace('~12?3~', '~6?8~');
    const select = (b: Bench): SelectPopup => {
        const { popup } = b.engine;
        if (!(popup instanceof SelectPopup)) {
            throw new Error('no selection popup');
        }
        return popup;
    };

    it('opens at the active entry, a click selects and closes', () => {
        const b = opened();
        expect(select(b)).toMatchObject({ ready: false, headline: 'Lautsprecher' });
        b.send(answer).run(0.5);
        expect(select(b)).toMatchObject({ ready: true, selected: 2, active: 2, headline: 'Lautsprecher' });
        expect(select(b).store).toMatchObject({ total: 7, known: 7 });
        b.turn(6, 0.05).run(1.2);
        expect(select(b).selected).toBe(4);
        b.press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,6?8,mode-insel,4', 'buttonPress2,popupInSel,bExit']);
        // what the adapter sends for the closed popup is ignored, the page comes back with everything
        b.send(answer.replace('~2~0?7', '~4~0?7')).run(0.5);
        b.send('pageType~cardEntities', SERVICE).run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', listSelected: 8, listKnown: 12, overlay: 'none' });
        b.send(answer).run(0.5);
        expect(b.engine.stateName).toBe('page');
        expect(b.took()).toEqual(['renderCurrentPage,cardEntities']);
    });

    it('the entry that is active already is selected and closed as well', () => {
        const b = opened().send(answer).run(0.5).press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,6?8,mode-insel,2', 'buttonPress2,popupInSel,bExit']);
    });

    it('a long press and the timeout only close', () => {
        const b = opened().send(answer).run(0.5).turn(3).rest().hold();
        expect(b.took()).toEqual(['buttonPress2,popupInSel,bExit']);
        const c = opened().send(answer).run(25);
        expect(c.took()).toEqual(['buttonPress2,popupInSel,bExit']);
    });

    it('no answer after 2 s: the text "no answer", then it closes', () => {
        const b = opened().run(1.9);
        expect(b.took()).toEqual([]);
        b.run(0.3);
        expect(b.took()).toEqual(['buttonPress2,popupInSel,bExit']);
        expect(b.engine).toMatchObject({ hintText: 'noAnswer' });
        expect(b.engine.hint).toBeGreaterThan(0);
    });

    it('a part without field 7 and 8 is the whole list, the active entry is found by its text', () => {
        const b = opened();
        b.send(answer.split('~').slice(0, 7).join('~')).run(0.5);
        expect(select(b)).toMatchObject({ selected: 2, active: 2 });
        expect(select(b).store.total).toBe(7);
    });

    it('48 entries in three parts: opens at entry 30 before the others arrive, the click sends its number', () => {
        const [first = '', second = '', third = ''] = exampleLines('popupInSel-48', 'entityUpdateDetail2');
        const b = listPage('pageType~cardEntities', SERVICE);
        b.send('pageType~popupInSel~Playlist~12?4~').run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupInSel,12?4']);
        b.send(first).run(0.5);
        expect(select(b)).toMatchObject({ selected: 30, active: 30, headline: 'Playlist' });
        expect(select(b).store).toMatchObject({ total: 48, known: 22 });
        // an entry that has not arrived: a click does nothing
        b.turn(-27, 0.02).run(1.2);
        expect(select(b).selected).toBe(21);
        b.press().run(0.3);
        expect(b.took()).toEqual([]);
        b.send(second, third).run(0.3);
        expect(select(b).store.known).toBe(48);
        expect(select(b).selected).toBe(21);
        b.turn(27, 0.02).run(1.2).press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,12?4,mode-insel,30', 'buttonPress2,popupInSel,bExit']);
    });

    it('the popup is a roller with the heavy end, its long names scroll', () => {
        const [first = '', second = '', third = ''] = exampleLines('popupInSel-48', 'entityUpdateDetail2');
        const b = listPage('pageType~cardEntities', SERVICE);
        b.send('pageType~popupInSel~Playlist~12?4~', first, second, third).run(0.5);
        b.took();
        const popup = select(b);
        b.turn(3 * 17, 0.02).run(1.2);
        expect(popup.selected).toBe(47);
        b.turn(5, 0.1);
        expect(popup.roll.pulled).toBe(5);
        b.turn(1, 0.05).run(0.3);
        expect(popup.selected).toBe(0);
        expect(popup.scroll).toBe(0);
        b.run(3);
        expect(popup.scroll).toBeGreaterThan(0);
        expect(b.took()).toEqual([]);
    });

    it('opens from a place of the media page', () => {
        const b = listPage(...example('cardMedia-old'));
        expect(b.engine.isMedia).toBe(true);
        b.press().run(0.5);
        const place = b.engine.mediaOptions.findIndex(
            option => option.text === 'Lautsprecher' || option.key === 'item2',
        );
        expect(place).toBeGreaterThan(0);
        b.turn(3 * place, 0.03).run(1.2);
        b.took();
        b.press().run(0.1);
        expect(b.took()).toEqual(['pageOpenDetail,popupInSel,2']);
        expect(b.engine.stateName).toBe('select');
        b.send(SELECTION.replace('~12?3~', '~2~')).run(0.5).turn(-3).run(1.2).press().run(0.1);
        expect(b.took()).toEqual(['buttonPress2,2,mode-insel,1', 'buttonPress2,popupInSel,bExit']);
    });
});

describe('knob lists: the motion alone', () => {
    it('a roll starts where it is told and keeps inside of the list', () => {
        const roll = new ListRoll();
        roll.start('roller', 5, 9);
        expect(roll).toMatchObject({ selected: 4, pos: 4, still: true });
        roll.start('roller', 0);
        expect(roll.selected).toBeUndefined();
        roll.step(1, 0.05);
        roll.tick(0.1, true);
        expect(roll.pos).toBe(0);
    });

    it('the time of rest only counts while the list is shown and still', () => {
        const roll = new ListRoll();
        roll.start('roller', 5);
        roll.tick(1, true);
        expect(roll.rest).toBe(1);
        roll.tick(1, false);
        expect(roll.rest).toBe(0);
        roll.tick(3, true);
        expect(roll.scroll(48)).toBe(24);
        roll.step(1, 0.05);
        expect(roll.rest).toBe(0);
    });
});

describe('knob lists: any operation at any time', () => {
    it.each(['roller', 'ellipse'] as const)('%s: only events of the protocol, always a valid selection', kind => {
        const [, , shrunk1 = '', shrunk2 = ''] = exampleLines('cardEntities-shrink', 'entityUpd');
        const as = (line: string): string => changed(line, { [KNOB_LIST_KIND_FIELD]: kind === 'ellipse' ? '1' : '0' });
        const lists = [[PART1, PART2], [shrunk1, shrunk2], [PART2, PART1], [PART1]].map(parts => parts.map(as));
        const allowed = [
            /^buttonPress2,7\?\d+,button$/,
            /^buttonPress2,(bSubNext|bSubPrev),button$/,
            /^(sleepReached|renderCurrentPage),cardEntities$/,
            /^standby,cardEntities,[01],\d+$/,
        ];
        let seed = kind === 'roller' ? 11 : 12;
        const random = (n: number): number => {
            seed = (seed + 0x6d_2b_79_f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4_294_967_296) * n);
        };
        const b = listPage('knobCfg~0~5~~~1', 'pageType~cardEntities', ...(lists[0] ?? []));
        const wrong: string[] = [];
        for (let i = 0; i < 12_000; i++) {
            const z = random(100);
            if (z < 55) {
                b.turn(random(3) ? 1 : -1, 1 / 60);
            } else if (z < 62) {
                b.engine.key(true);
            } else if (z < 75) {
                b.engine.key(false);
            } else if (z < 78) {
                b.double();
            } else if (z === 80 && random(6) === 0) {
                // new content at any time: both parts, one part, another length
                b.send(...(lists[random(lists.length)] ?? []).slice(0, 1 + random(2)));
            }
            b.run(random(5) ? 1 / 60 : 0.4);
            for (const event of b.took()) {
                if (!allowed.some(rule => rule.test(event))) {
                    wrong.push(event);
                }
                if (/^buttonPress2,bSub/.test(event) || event.startsWith('sleepReached')) {
                    // the adapter shows the same page again
                    b.send('pageType~cardEntities', ...(lists[random(lists.length)] ?? []));
                }
            }
            const { listSelected, listTotal, roll } = b.engine;
            if (listSelected !== undefined && (listSelected < 0 || listSelected >= listTotal)) {
                wrong.push(`selected ${listSelected} of ${listTotal}`);
            }
            if (!Number.isFinite(roll.pos) || roll.pos < -1 || roll.pos > listTotal + 1) {
                wrong.push(`position ${roll.pos} of ${listTotal}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(b.engine.listKind).toBe(kind);
    });
});

describe('knob lists: like the firmware 0.0.20', () => {
    /** the ellipse of the example (12 entries) */
    function ellipse(): Bench {
        const b = listPage(...example('cardEntities-ellipse'));
        expect(b.engine.listKind).toBe('ellipse');
        return b;
    }

    it('while the picture stands in the gap nothing is selected, also when it already runs back', () => {
        const b = toEntry(ellipse(), 11).turn(3, 0.05);
        // 1 s after the last step the list turns back, the picture is still in the gap
        for (let i = 0; i < 90 && !b.engine.roll.ring.settling; i++) {
            b.run(1 / 60);
        }
        expect(b.engine.roll.ring).toMatchObject({ settling: true, target: 11 });
        expect(b.engine.roll.pos).toBeGreaterThan(11.5);
        expect(b.engine.listSelected).toBeUndefined();
        b.press().run(0.02);
        expect(b.took()).toEqual([]);
        b.run(1);
        expect(b.engine.listSelected).toBe(11);
    });

    it('the gap leads back to the entry the list caught last: four steps ahead and one back', () => {
        const b = toEntry(ellipse(), 11);
        b.turn(4, 0.05).turn(-1, 0.05).run(2);
        expect(b.engine.listSelected).toBe(11);
        // and from the first entry backwards
        const c = ellipse();
        c.turn(-4, 0.05).turn(1, 0.05).run(2);
        expect(c.engine.listSelected).toBe(0);
    });

    it('turned through from an entry in the middle the gap leads on to the end the way came from', () => {
        // 18 steps to the last entry, 3 more into the gap, without a rest
        const ahead = toEntry(ellipse(), 5).turn(21, 0.02).run(2);
        expect(ahead.engine.listSelected).toBe(11);
        const back = toEntry(ellipse(), 5).turn(-18, 0.02).run(2);
        expect(back.engine.listSelected).toBe(0);
    });

    it('the scrolling text waits for the list to stand at a whole entry and for the entry to arrive', () => {
        const b = listPage('pageType~cardEntities', SERVICE);
        // one step too few: the list first has to catch the entry, that takes 1 s more
        b.turn(26, 0.02).run(2.5);
        expect(b.engine.listSelected).toBe(9);
        expect(b.engine.listScroll).toBe(0);
        b.run(1.5);
        expect(b.engine.listScroll).toBeGreaterThan(0);
        // in the page selection and while the page is entered it stands
        b.hold().run(1).press().run(0.3);
        expect(b.engine.enter).toBeGreaterThan(0);
        expect(b.engine.roll.rest).toBe(0);
    });

    it('a short list only gives way at its end and never jumps', () => {
        const b = listPage('pageType~cardEntities', short(3));
        toEntry(b, 2).turn(8, 0.1);
        expect(b.engine.roll.pulled).toBe(2);
        expect(b.engine.roll.jump).toBeUndefined();
        b.run(1);
        expect(b.engine).toMatchObject({ listSelected: 2, roll: { pulled: 0 } });
    });
});
