/**
 * The page list of a knob (interface document 4.11): the store of its parts and the page selection that pages through
 * the list itself - nothing is sent while the wheel turns, the page the selection stops on is asked for after 200 ms.
 */
import { describe, expect, it } from 'vitest';
import {
    KNOB_PAGE_LIST_MAX_ENTRIES,
    knobPageListPayloads,
    parseKnobPageListPart,
    type KnobPageList,
    type KnobPageListPart,
} from '../../../src/lib/types/knob';
import { KnobPageListStore, pageSideNavigation } from './pageList';
import { Bench, example, exampleLine, exampleLines } from './testing';

const part = (line: string): KnobPageListPart => {
    const read = parseKnobPageListPart(line.split('~').slice(1));
    if (!read) {
        throw new Error(`invalid part ${line}`);
    }
    return read;
};
const parts = (name: string): KnobPageListPart[] => exampleLines(`pageList-${name}`, 'pageList').map(part);

const THERMO = exampleLine('cardThermo2', 'entityUpd');
const GRID = exampleLine('cardGrid-nav2', 'entityUpd');

/** only what the page selection sends */
const asked = (b: Bench): string[] => b.took().filter(e => !e.startsWith('renderCurrentPage'));

/**
 * A knob that holds the list of an example and shows the page of one of its entries, in the page selection.
 *
 * @param list name of the example of the list
 * @param position field 2 of the `pageType` of the shown page, empty = none
 * @param lines the list, if not the one of the example
 * @param content the content of the shown page, if not the one of the example (one target per direction)
 */
function selection(list: string, position: string, lines?: string[], content?: string): Bench {
    const b = new Bench();
    b.engine.reset('0.0.22');
    const page = example('cardGrid-6').map(line =>
        line.startsWith('pageType~') && position ? `${line}~${position}` : line,
    );
    b.send(...(lines ?? exampleLines(`pageList-${list}`, 'pageList')), ...page).run(4);
    if (content) {
        b.send(content);
    }
    b.hold().run(1);
    b.took();
    expect(b.engine.stateName).toBe('browse');
    return b;
}

describe('store of the page list', () => {
    it('one message: the list counts at once', () => {
        const store = new KnobPageListStore();
        expect(store.list).toBeUndefined();
        expect(store.apply(parts('ring')[0])).toBe(true);
        expect(store.list).toMatchObject({ generation: 7, position: 0, level: 6, ring: true });
        expect(store.list?.entries.map(e => e.headline)).toEqual([
            'Wohnzimmer',
            'Heizung',
            'Küche',
            'Musik',
            'Akkus',
            'Verbrauch',
        ]);
    });

    it('several messages in any order: valid with the last part, until then the old list stays', () => {
        const store = new KnobPageListStore();
        store.apply(parts('ring')[0]);
        const [a, b, c] = parts('parts');
        expect(store.apply(c)).toBe(false);
        expect(store.apply(a)).toBe(false);
        expect(store.list?.generation).toBe(7);
        expect(store.apply(b)).toBe(true);
        expect(store.list).toMatchObject({ generation: 9, position: 12, level: 30, ring: true });
        expect(store.list?.entries.length).toBe(31);
        expect(store.list?.entries[30]).toMatchObject({ headline: 'Haus', type: 'cardGrid' });
    });

    it('a part of another generation drops what was started', () => {
        const store = new KnobPageListStore();
        const [a, b, c] = parts('parts');
        store.apply(a);
        store.apply(b);
        expect(store.apply(parts('ring')[0])).toBe(true);
        expect(store.list?.generation).toBe(7);
        // the rest of the dropped one alone makes no list
        expect(store.apply(c)).toBe(false);
        expect(store.list?.generation).toBe(7);
    });

    it('a list without entries never counts, a position that is no entry is none', () => {
        const store = new KnobPageListStore();
        store.apply(parts('ring')[0]);
        expect(store.apply(part('pageList~8~0?0~0~0~0'))).toBe(false);
        expect(store.list?.generation).toBe(7);
        const [ring] = exampleLines('pageList-ring', 'pageList');
        expect(store.apply(part(ring.replace('pageList~7~0?6~0~', 'pageList~8~0?6~6~')))).toBe(true);
        expect(store.list).toMatchObject({ generation: 8, position: -1 });
    });

    it('keeps 96 entries and counts the rest', () => {
        const store = new KnobPageListStore();
        const all = parts('overflow');
        expect(all.map(p => store.apply(p))).toEqual([false, false, false, false, true]);
        expect(store.list?.entries.length).toBe(KNOB_PAGE_LIST_MAX_ENTRIES);
        expect(store.dropped).toBe(4);
        expect(store.list?.level).toBe(KNOB_PAGE_LIST_MAX_ENTRIES);
        expect(store.list?.entries[95].right?.first.entry).toBeUndefined();
    });

    it('the arrow of an entry: icon and color of both targets', () => {
        const entry = parts('ring')[0].entries[3];
        expect(pageSideNavigation(entry.right)).toMatchObject({
            there: true,
            first: { icon: '\uE733', color: { r: 255, g: 255, b: 255 } },
            second: { icon: '\uE2DB' },
        });
        expect(pageSideNavigation(entry.left).second).toBeUndefined();
        expect(pageSideNavigation(undefined).there).toBe(false);
    });
});

describe('page selection with the page list', () => {
    it('takes list and entry: the page selection stands on the entry of the shown page', () => {
        const b = selection('ring', '7?0');
        expect(b.engine).toMatchObject({ pageListGeneration: 7, pageListTotal: 6, pageSelection: 0 });
        expect(b.log).toEqual([]);
    });

    it('six pages turned quickly: no event, headline and stand-in of the page type at once', () => {
        const b = selection('parts', '9?12');
        b.turn(12, 0.02);
        expect(b.took()).toEqual([]);
        expect(b.engine).toMatchObject({
            pageSelection: 18,
            title: 'Raum 19 Erdgeschoss links',
            placeholder: 'grid',
            titleAlpha: 1,
            stateName: 'browse',
        });
        // the selection rests for 200 ms: exactly one request, for the page it stands on
        b.run(0.15);
        expect(b.took()).toEqual([]);
        b.run(0.15);
        expect(b.took()).toEqual(['pageGo,9,18']);
        b.run(1);
        expect(b.took()).toEqual([]);
    });

    it('the stand-in follows the page type of every entry on the way', () => {
        const b = selection('ring', '7?0');
        const seen: (string | undefined)[] = [];
        for (let i = 0; i < 5; i++) {
            b.turn(2, 0.02);
            seen.push(`${b.engine.title} ${b.engine.placeholder}`);
        }
        // a list has its own stand-in (roller), so have the bars
        expect(seen).toEqual(['Heizung thermo', 'Küche grid', 'Musik media', 'Akkus list', 'Verbrauch bar']);
        expect(b.took()).toEqual([]);
        // the ring closes: back on the shown page it is there at once and nothing is asked
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, placeholder: undefined, loading: false });
        b.run(1);
        expect(b.took()).toEqual([]);
    });

    it('the answer shows the page, its pageType names the entry', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        b.send('pageType~cardThermo2~7?1').run(0.05);
        expect(b.engine).toMatchObject({ placeholder: 'thermo', loading: true });
        b.send(THERMO).run(1);
        expect(b.engine).toMatchObject({
            pageSelection: 1,
            placeholder: undefined,
            loading: false,
            title: 'Bad',
            stateName: 'browse',
        });
        expect(asked(b)).toEqual([]);
        // on from there, to the left again: the shown page is entry 1 now
        b.turn(-2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,0']);
    });

    it('a click enters the page as soon as its content is there, the page is asked for only once', () => {
        // entry 0 has one target per direction: the click does not wait for a second one
        const b = selection('ring', '7?1');
        b.turn(-2, 0.02).rest().press();
        b.run(0.02);
        expect(asked(b)).toEqual(['pageGo,7,0']);
        expect(b.engine.stateName).toBe('browse');
        b.send('pageType~cardThermo2~7?0', THERMO).run(1);
        expect(b.engine).toMatchObject({ stateName: 'page', isThermo: true, pageSelection: 0 });
        expect(asked(b)).toEqual([]);
        // where a double click does something the click waits 300 ms as before
        const c = selection('ring', '7?0');
        c.turn(2, 0.02).rest().press();
        c.run(0.4);
        expect(asked(c)).toEqual(['pageGo,7,1']);
        c.send('pageType~cardThermo2~7?1', THERMO).run(1);
        expect(c.engine).toMatchObject({ stateName: 'page', pageSelection: 1 });
    });

    it('a press right after turning counts for the page before', () => {
        // back to the shown page: it is entered at once, nothing is asked
        const b = selection('ring', '7?0');
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 1, title: 'Heizung' });
        b.press().run(0.5);
        expect(b.engine).toMatchObject({ stateName: 'page', pageSelection: 0, title: 'Wohnen', loading: false });
        expect(asked(b)).toEqual([]);
        // two pages on, the second one right before the press: the first one comes
        const c = selection('ring', '7?0');
        c.turn(2, 0.02).run(0.25).turn(2, 0.02);
        expect(c.engine.pageSelection).toBe(2);
        c.run(0.03).press();
        // its request went out while it rested, it is not sent twice
        c.run(0.4);
        expect(c.engine).toMatchObject({ pageSelection: 1, title: 'Heizung' });
        expect(asked(c)).toEqual(['pageGo,7,1']);
        c.send('pageType~cardThermo2~7?1', THERMO).run(1);
        expect(c.engine).toMatchObject({ stateName: 'page', isThermo: true });
        // once the request is out (200 ms) the page it asked for stays, also within the 300 ms of a slip
        const e = selection('ring', '7?0');
        e.turn(2, 0.02).run(0.23);
        expect(asked(e)).toEqual(['pageGo,7,1']);
        e.press().run(0.1);
        expect(e.engine.pageSelection).toBe(1);
        expect(asked(e)).toEqual([]);
        // a step that was only started
        const d = selection('ring', '7?0');
        d.turn(1, 0.02).press().run(0.5);
        expect(d.engine).toMatchObject({ stateName: 'page', pageSelection: 0 });
        expect(asked(d)).toEqual([]);
    });

    it('a press right after turning: what the shown page missed meanwhile is asked for again', () => {
        const b = selection('ring', '7?0');
        b.turn(2, 0.02).send(GRID).press().run(0.4);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: true });
        expect(asked(b)).toEqual(['pageGo,7,0']);
        b.send('pageType~cardGrid~7?0', GRID).run(1);
        expect(b.engine).toMatchObject({ stateName: 'page', loading: false });
    });

    it('only one request on its way; an overtaken answer is taken but not shown, the next request follows', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        // on to the next page while the first one is on its way
        b.turn(2).run(0.8);
        expect(asked(b)).toEqual([]);
        expect(b.engine).toMatchObject({ pageSelection: 2, title: 'Küche', placeholder: 'grid' });
        b.send('pageType~cardThermo2~7?1').run(0.02);
        // the stand-in of the selection stays, not the one of the answer
        expect(b.engine.placeholder).toBe('grid');
        b.send(THERMO).run(0.05);
        expect(b.engine).toMatchObject({ pageSelection: 2, title: 'Küche', placeholder: 'grid', loading: true });
        // the knob has taken the page all the same
        expect(b.engine.page.card).toBe('cardThermo2');
        expect(asked(b)).toEqual(['pageGo,7,2']);
        b.send('pageType~cardGrid2~7?2', GRID).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 2, placeholder: undefined, loading: false, title: 'Wohnen' });
        expect(asked(b)).toEqual([]);
    });

    it('a page that was not asked for takes the selection with it', () => {
        const b = selection('ring', '7?0');
        b.turn(4, 0.02);
        expect(b.engine.pageSelection).toBe(2);
        // a jump from ioBroker
        b.send('pageType~cardThermo2~7?1', THERMO).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 1, placeholder: undefined, title: 'Bad', loading: false });
        expect(asked(b)).toEqual([]);
    });

    it('no answer within 3 s: the selection falls back onto the shown page', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        b.run(2.8);
        expect(b.engine.loading).toBe(true);
        b.run(0.4);
        expect(b.engine).toMatchObject({
            pageSelection: 0,
            loading: false,
            placeholder: undefined,
            hintText: 'noAnswer',
        });
        expect(asked(b)).toEqual([]);
    });

    it('a message instead of the page ("page locked"): the request is done, the selection falls back', () => {
        const b = selection('ring', '7?0');
        b.turn(-4, 0.02).run(0.35);
        expect(b.engine.title).toBe('Akkus');
        expect(asked(b)).toEqual(['pageGo,7,4']);
        b.send(...example('popupNotify').filter(line => !/^(timeout|dimmode)~/.test(line))).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: false, stateName: 'note' });
        b.run(4);
        expect(asked(b)).toEqual([]);
    });

    it('second targets: the double click switches, turning follows the second target, then the first count again', () => {
        const b = selection('ring', '7?1');
        b.turn(2, 0.02).rest();
        expect(b.engine).toMatchObject({ pageSelection: 2, hasSecondTarget: true });
        expect(asked(b)).toEqual(['pageGo,7,2']);
        // in the preview: the second target on the right of entry 2 is the start page
        b.double().run(0.1);
        expect(b.engine.second).toBe(true);
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, title: 'Wohnzimmer', second: false });
        // the start page has one target per direction: no arc, no waiting for a second click
        expect(b.engine.hasSecondTarget).toBe(false);
        // only one request at a time: the one for the target follows the answer
        b.run(0.35);
        expect(asked(b)).toEqual([]);
        b.send('pageType~cardGrid~7?2', GRID).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,0']);
        expect(b.engine).toMatchObject({ pageSelection: 0, title: 'Wohnzimmer', placeholder: 'grid' });
    });

    it('a double click right after turning counts for the page before, a later one does not ask again', () => {
        // the page before has one target per direction: the first click enters it
        const a = selection('ring', '7?1');
        a.turn(2, 0.02).run(0.1);
        a.double().run(0.2);
        expect(a.engine).toMatchObject({ stateName: 'page', pageSelection: 1, second: false, loading: false });
        expect(asked(a)).toEqual([]);
        const b = selection('ring', '7?1');
        b.turn(2, 0.02).rest();
        expect(asked(b)).toEqual(['pageGo,7,2']);
        b.double().run(0.5);
        expect(b.engine).toMatchObject({ pageSelection: 2, second: true });
        expect(asked(b)).toEqual([]);
        // an entry with one target per direction: the double click does nothing, it is two clicks
        const c = selection('ring', '7?1');
        c.turn(-2, 0.02).rest();
        expect(c.engine).toMatchObject({ pageSelection: 0, hasSecondTarget: false });
        c.double().run(0.05);
        expect(c.engine.second).toBe(false);
        expect(asked(c)).toEqual(['pageGo,7,0']);
    });

    it('the arc of the two targets comes and goes in 0.2 s, in the color that counts', () => {
        const b = selection('ring', '7?0');
        expect(b.engine.secondSeen).toBe(0);
        b.turn(2, 0.02);
        // headline and arrows are there with the step, the arc has begun
        expect(b.engine).toMatchObject({ title: 'Heizung', titleAlpha: 1, hasSecondTarget: true });
        expect(b.engine.secondSeen).toBeGreaterThan(0);
        b.run(0.25);
        expect(b.engine.secondSeen).toBe(1);
        b.turn(-2, 0.02).run(0.25);
        expect(b.engine).toMatchObject({ pageSelection: 0, secondSeen: 0 });
    });

    it('a double click on the shown page counts for the first step as well', () => {
        // the shown page says itself that it has two targets
        const b = selection('ring', '7?3', undefined, GRID);
        expect(b.engine.hasSecondTarget).toBe(true);
        b.double().run(0.1);
        expect(b.engine.second).toBe(true);
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, second: false });
    });

    it('an extra entry: headline and stand-in, asked for after 200 ms; turning on does nothing, back leads back', () => {
        const b = selection('chain', '8?1');
        b.turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(0);
        // the only target on the left of the first page is the page above, entry 7
        b.turn(-2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 7, title: 'Übersicht', placeholder: 'grid' });
        // an extra entry has no targets: only the arrow that leads back is bright, as on the device
        expect(b.engine.canBrowse(-1)).toBe(false);
        expect(b.engine.canBrowse(1)).toBe(true);
        expect(b.engine.navigation(1).first.color).toBe(pageSideNavigation(undefined).first.color);
        b.turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(7);
        b.turn(2, 0.02);
        expect(b.engine.pageSelection).toBe(0);
        b.turn(-2, 0.02).run(0.35);
        expect(asked(b)).toEqual(['pageGo,8,7']);
        // the adapter sends the list of that level, then the page
        b.send(...exampleLines('pageList-ring', 'pageList'), 'pageType~cardGrid~7?0', GRID).run(1);
        expect(b.engine).toMatchObject({ pageListGeneration: 7, pageSelection: 0, loading: false, title: 'Wohnen' });
    });

    it('an extra entry reached to the right: only the left arrow leads back', () => {
        const b = selection('chain', '8?6');
        b.turn(2, 0.02);
        expect(b.engine.pageSelection).toBe(9);
        expect(b.engine.canBrowse(1)).toBe(false);
        expect(b.engine.canBrowse(-1)).toBe(true);
        b.turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(6);
    });

    it('a jump onto an extra entry: the way the selection came does not count any more', () => {
        const b = selection('chain', '8?1');
        b.turn(-2, 0.02).turn(-2, 0.02);
        expect(b.engine.canBrowse(1)).toBe(true);
        // not asked for: the selection falls onto the page, from there is no way back
        b.send('pageType~cardGrid~8?8');
        expect(b.engine.pageSelection).toBe(8);
        expect(b.engine.canBrowse(-1)).toBe(false);
        expect(b.engine.canBrowse(1)).toBe(false);
        b.turn(2, 0.02).turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(8);
    });

    it('an extra entry as the shown page: turning asks the adapter, whatever was selected before', () => {
        const b = selection('chain', '8?1');
        b.turn(-2, 0.02).turn(-2, 0.02);
        b.send('pageType~cardGrid~8?7', GRID).run(1);
        expect(b.engine.pageSelection).toBe(7);
        b.took();
        b.turn(2, 0.02);
        expect(asked(b)).toEqual([expect.stringMatching(/^buttonPress2,/)]);
    });

    it('a shown page of the level: bright only where header and list both name a target', () => {
        const b = selection('chain', '8?1', undefined, GRID.replace(/^entityUpd~([^~]*)~[^~]*~/, 'entityUpd~$1~~'));
        expect(b.engine.canBrowse(-1)).toBe(false);
    });

    it('the screensaver as a target: asked for like a page', () => {
        const b = selection('chain', '8?6');
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 9, title: '', placeholder: 'unknown' });
        b.run(0.35);
        expect(asked(b)).toEqual(['pageGo,8,9']);
        b.send('pageType~screensaver5').run(2);
        expect(b.engine.stateName).toBe('saver');
    });

    it('no target ("-", a number beyond the list, an empty field): pale arrow, the step is ignored', () => {
        const to = (entry: number | undefined): { entry: number | undefined; icon: string; color: string } => ({
            entry,
            icon: '',
            color: '65535',
        });
        const list: KnobPageList = {
            generation: 10,
            position: 0,
            level: 2,
            ring: false,
            entries: [
                {
                    headline: 'Eins',
                    type: 'cardGrid',
                    flags: 0,
                    right: { first: to(1) },
                },
                {
                    headline: 'Zwei',
                    type: 'cardGrid',
                    flags: 0,
                    left: { first: to(0) },
                    // first assignment: no target; second: a number that is no entry of the list
                    right: { first: to(undefined), second: to(50) },
                },
            ],
        };
        const b = selection('', '10?1', knobPageListPayloads(list));
        expect(b.engine.canBrowse(1)).toBe(false);
        expect(b.engine.canBrowse(-1)).toBe(true);
        b.turn(2, 0.02).run(0.5);
        expect(asked(b)).toEqual([]);
        expect(b.engine).toMatchObject({ pageSelection: 1, loading: false });
        // the second assignment, the shown page has two targets itself
        const c = selection('', '10?1', knobPageListPayloads(list), GRID);
        c.double().run(0.1);
        expect(c.engine.canBrowse(1)).toBe(false);
        c.turn(2, 0.02).run(0.5);
        expect(asked(c)).toEqual([]);
        // the same in the preview: entry 0 has no target on the left
        b.turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(0);
        expect(b.engine.canBrowse(-1)).toBe(false);
        b.turn(-2, 0.02);
        expect(b.engine.pageSelection).toBe(0);
        expect(pageSideNavigation({ first: to(undefined) }).there).toBe(false);
    });

    it('a page that pages through its own items: turning on it asks the adapter as without a list', () => {
        const b = new Bench();
        b.engine.reset('0.0.22');
        // entry 2 of the chain pages by itself
        b.send(...exampleLines('pageList-chain', 'pageList'), 'pageType~cardGrid3~8?2', GRID).run(4);
        b.hold().run(1);
        b.took();
        b.turn(2);
        expect(asked(b)).toEqual(['buttonPress2,bSubNext,button']);
        expect(b.engine.pageSelection).toBe(2);
        // passing it in the list it counts like any other entry
        const c = selection('chain', '8?1');
        c.turn(4, 0.02);
        expect(c.engine).toMatchObject({ pageSelection: 3, title: 'Temperatur', placeholder: 'line' });
        expect(c.took()).toEqual([]);
    });

    it('without a list and on a page without an entry every step asks as before', () => {
        const none = new Bench().toPage('cardGrid-6');
        none.send(GRID).hold().run(1);
        none.took();
        none.turn(2);
        expect(asked(none)).toEqual(['buttonPress2,bSubNext,button']);
        expect(none.engine).toMatchObject({ pageListGeneration: 0, pageSelection: undefined });
        // a list is there, the page names no entry (generated below another page)
        const b = selection('ring', '');
        b.send(GRID).run(0.5);
        b.took();
        expect(b.engine).toMatchObject({ pageListGeneration: 7, pageSelection: undefined });
        b.turn(2);
        expect(asked(b)).toEqual(['buttonPress2,bSubNext,button']);
    });

    it('a pageType with a generation the knob does not have: asks for the list once, the page has no entry', () => {
        const b = selection('ring', '9?3');
        expect(b.engine.pageSelection).toBeUndefined();
        const start = new Bench();
        start.engine.reset('0.0.22');
        start.took();
        start.send('pageType~cardGrid~9?3').run(0.1);
        expect(asked(start)).toEqual(['pageList,0']);
        start.send(GRID, 'pageType~cardGrid~9?3', GRID).run(0.1);
        expect(asked(start)).toEqual([]);
        // with a list of another generation it names the one it has
        const other = selection('ring', '7?0');
        other.send('pageType~cardGrid~9?3').run(0.1);
        expect(asked(other)).toEqual(['pageList,7']);
        // the list arrives: the shown page is the entry the adapter stands on, as the list says
        const late = new Bench();
        late.engine.reset('0.0.22');
        late.send('pageType~cardGrid~7?2', GRID).run(4);
        expect(late.engine.pageSelection).toBeUndefined();
        late.send(...exampleLines('pageList-ring', 'pageList')).run(0.1);
        expect(late.engine.pageSelection).toBe(0);
        // a page without field 2 (generated subpage) stays without an entry
        const sub = new Bench();
        sub.engine.reset('0.0.22');
        sub.send('pageType~cardGrid', GRID).run(4);
        sub.send(...exampleLines('pageList-ring', 'pageList')).run(0.1);
        expect(sub.engine.pageSelection).toBeUndefined();
    });

    it('a new list with other content only: the selection stays, its request goes out again with the new generation', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        b.send(...exampleLines('pageList-update', 'pageList')).run(0.05);
        expect(b.engine).toMatchObject({ pageListGeneration: 12, pageSelection: 1, title: 'Heizung 21,5°C' });
        b.run(0.1);
        expect(asked(b)).toEqual([]);
        b.run(0.15);
        expect(asked(b)).toEqual(['pageGo,12,1']);
        b.send('pageType~cardThermo2~12?1', THERMO).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 1, loading: false });
    });

    it('a new list where only the position differs, or the same list again: the selection stays', () => {
        const moved = exampleLines('pageList-ring', 'pageList').map(line =>
            line.replace('pageList~7~0?6~0~', 'pageList~13~0?6~3~'),
        );
        const b = selection('ring', '7?0');
        b.turn(4, 0.02);
        b.send(...moved).run(0.05);
        expect(b.engine).toMatchObject({ pageListGeneration: 13, pageSelection: 2, title: 'Küche', loading: true });
        // nothing was on its way: the 200 ms run on
        b.run(0.2);
        expect(asked(b)).toEqual(['pageGo,13,2']);
        // the same generation once more while the request is on its way: it goes out again
        b.send(...moved).run(0.05);
        expect(b.engine).toMatchObject({ pageSelection: 2, loading: true });
        b.run(0.3);
        expect(asked(b)).toEqual(['pageGo,13,2']);
        // the page has answered: the list does not disturb it
        b.send('pageType~cardGrid2~13?2');
        b.send(...moved).run(0.4);
        expect(asked(b)).toEqual([]);
        b.send(GRID).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 2, loading: false, placeholder: undefined });
    });

    it('a new list of another shape while a request is on its way: the stand-in stays on the entry of the adapter', () => {
        const b = selection('chain', '8?1');
        // up to the page above, an extra entry
        b.turn(-4, 0.02).run(0.35);
        expect(asked(b)).toEqual(['pageGo,8,7']);
        // the list of its level comes first, the adapter stands on its entry 1
        const level = exampleLines('pageList-ring', 'pageList').map(line =>
            line.replace('pageList~7~0?6~0~', 'pageList~7~0?6~1~'),
        );
        b.send(...level).run(0.05);
        expect(b.engine).toMatchObject({ pageSelection: 1, title: 'Heizung', placeholder: 'thermo', loading: true });
        b.run(0.5);
        expect(asked(b)).toEqual([]);
        b.send('pageType~cardThermo2~7?1', THERMO).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 1, loading: false, placeholder: undefined });
        expect(asked(b)).toEqual([]);
    });

    it('a new state of the shown page behind the preview: only a list takes it, everything else is asked for again', () => {
        const b = selection('ring', '7?0');
        b.turn(2, 0.02);
        const changed = exampleLine('cardGrid-6', 'entityUpd').replace('Wohnen', 'Wohnen neu');
        b.send(changed).run(0.02);
        // not taken
        expect(b.engine.page.title).not.toBe('Wohnen neu');
        expect(b.engine).toMatchObject({ pageSelection: 1, title: 'Heizung' });
        // back on the shown page: it stays a preview and is asked for with its own entry
        b.turn(-2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: true, placeholder: 'grid', title: 'Wohnzimmer' });
        b.run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,0']);
        b.send('pageType~cardGrid~7?0', changed).run(1);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: false, placeholder: undefined });
        expect(b.engine.page.title).toBe('Wohnen neu');
        // with its content the page is complete again: back on it, it is there at once
        b.turn(2, 0.02).turn(-2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: false, placeholder: undefined });
        b.run(1);
        expect(asked(b)).toEqual([]);
    });

    it('a list page behind the preview takes its new state and is there at once', () => {
        const b = new Bench();
        b.engine.reset('0.0.22');
        const page = example('cardEntities').map(line => (line.startsWith('pageType~') ? `${line}~7?4` : line));
        b.send(...exampleLines('pageList-ring', 'pageList'), ...page).run(4);
        b.hold().run(1);
        b.took();
        expect(b.engine).toMatchObject({ stateName: 'browse', pageSelection: 4 });
        b.turn(2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 5, placeholder: 'bar' });
        b.send(...exampleLines('cardEntities', 'entityUpd')).run(0.02);
        b.turn(-2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 4, loading: false, placeholder: undefined });
        b.run(1);
        expect(asked(b)).toEqual([]);
    });

    it('back on the shown page while a request is on its way: it stays a preview and is asked for after the answer', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        b.turn(-2, 0.02);
        expect(b.engine).toMatchObject({ pageSelection: 0, loading: true, placeholder: 'grid' });
        // the next request waits until the page of the first one is taken, not only for its pageType
        b.send('pageType~cardThermo2~7?1').run(0.5);
        expect(asked(b)).toEqual([]);
        b.send(THERMO).run(0.05);
        expect(asked(b)).toEqual(['pageGo,7,0']);
    });

    it('the page has answered but its content does not come: "no answer" after 3 s, the late page is entered', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        expect(asked(b)).toEqual(['pageGo,7,1']);
        b.send('pageType~cardThermo2~7?1').run(2.5);
        expect(b.engine).toMatchObject({ loading: true, placeholder: 'thermo' });
        b.run(0.4);
        expect(b.engine).toMatchObject({ loading: false, placeholder: undefined, hintText: 'noAnswer' });
        b.send(THERMO).run(1.5);
        expect(b.engine).toMatchObject({ stateName: 'page', pageSelection: 1 });
        expect(b.engine.page.card).toBe('cardThermo2');
    });

    it('a long press while the page of the preview is arriving does nothing', () => {
        const b = selection('ring', '7?0');
        b.turn(2).run(0.35);
        asked(b);
        b.send('pageType~cardThermo2~7?1').run(0.05);
        b.hold();
        expect(asked(b)).toEqual([]);
        expect(b.engine).toMatchObject({ stateName: 'browse', pageSelection: 1, loading: true });
    });

    it('the stand-ins of the firmware: roller, ellipse, bars, line, pie; the list says which list it is', () => {
        const b = selection('chain', '8?1');
        const seen: string[] = [];
        for (let i = 0; i < 5; i++) {
            b.turn(2, 0.02);
            seen.push(`${b.engine.title} ${b.engine.placeholder}`);
        }
        expect(seen).toEqual([
            'Rollläden grid',
            'Temperatur line',
            'Strom heute chart',
            'Termine list',
            'Sensoren ellipse',
        ]);
        // the pageType of the list only says cardEntities: the entry knows that it is an ellipse
        b.run(0.35);
        expect(asked(b)).toEqual(['pageGo,8,6']);
        b.send('pageType~cardEntities~8?6').run(0.05);
        expect(b.engine.placeholder).toBe('ellipse');
        // without a list the type alone decides
        const plain = new Bench().toPage('cardGrid-6');
        plain.hold().run(1);
        plain.turn(2).send('pageType~cardEntities').run(0.3);
        expect(plain.engine.placeholder).toBe('list');
    });

    it('a new list of another shape: the selection falls back, the preview ends', () => {
        const b = selection('ring', '7?0');
        b.turn(4, 0.02);
        expect(b.engine.pageSelection).toBe(2);
        b.send(...exampleLines('pageList-chain', 'pageList')).run(0.5);
        expect(b.engine).toMatchObject({ pageListGeneration: 8, loading: false, placeholder: undefined });
        expect(asked(b)).toEqual([]);
    });

    it('a long press counts for the shown page: back to the screensaver, the preview ends', () => {
        const b = selection('ring', '7?0');
        b.turn(4, 0.02).hold();
        expect(asked(b)).toEqual(['sleepReached,cardGrid']);
        // the request is out, its page is not there yet
        const c = selection('ring', '7?0');
        c.turn(4, 0.02).rest().hold();
        expect(asked(c)).toEqual(['pageGo,7,2', 'sleepReached,cardGrid']);
    });

    it('a restart of the knob forgets the list', () => {
        const b = selection('ring', '7?0');
        b.engine.reset('0.0.22');
        expect(b.engine).toMatchObject({ pageListGeneration: 0, pageSelection: undefined });
    });

    it('every part is acknowledged', () => {
        const b = new Bench();
        b.engine.reset('0.0.22');
        const before = b.acks.length;
        b.send(...exampleLines('pageList-parts', 'pageList'));
        expect(b.acks.length - before).toBe(3);
        expect(b.took().filter(e => e !== 'startup,1,knob,0.0.22')).toEqual([]);
    });
});
