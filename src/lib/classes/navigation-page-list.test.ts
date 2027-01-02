/**
 * Panel model `knob`, E9: the navigation sends the pages of the level as a list (`pageList`) in front of the `pageType`
 * of a page of another level, names the entry in every `pageType`, jumps to an entry on `pageGo` without showing a
 * page between and keeps the headlines of the list up to date. Every other panel model gets none of it.
 */
import { expect } from 'chai';
import { HEADLINE_READ_INTERVAL, Navigation } from './navigation';
import { Page } from './Page';
import { LOCKED_PAGE_TEXT_KEY } from './navigation-locked';
import { navigationErrorPageName, screensaverTargetPage } from '../types/adminShareConfig';
import {
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_PAGE_FLAGS,
    KNOB_PAGE_LIST_MAX_ENTRIES,
    knobByteLength,
    parseKnobPageListPart,
    type KnobPageEntry,
    type KnobPageListPart,
} from '../types/knob';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

const noop = (): void => undefined;
const POPUP_STATE = 'p/cmd/popupNotificationCustom';

type Links = { single?: string; double?: string };
type Node = { name: string; page: string; left?: Links; right?: Links };

type FakePage = {
    name: string;
    card: string;
    hidden: boolean;
    headline: string;
    fromState: boolean;
    pagesItself: boolean;
    type?: string;
    readListHeadline(): Promise<{ text: string; fromState: boolean }>;
    getKnobPageType(): string;
    knobPagesItself(): boolean;
};

type Bench = {
    nav: any;
    /** everything sent to the panel, in order: the parts of the page list and the `pageType` of a shown page */
    sent: string[];
    pages: Record<string, FakePage>;
    popups: unknown[];
    warnings: string[];
    errors: string[];
    panel: { hideCards: boolean };
    /** runs the regular reading of the headlines */
    hour(): Promise<void>;
    saver: number;
};

/**
 * A navigation with a faked panel: showing a page sends its `pageType` the way `Page.sendType` does.
 *
 * @param nodes navigation nodes
 * @param model panel model
 * @param setup changes the pages before the navigation reads them
 */
async function bench(nodes: Node[], model = 'knob', setup?: (pages: Record<string, FakePage>) => void): Promise<Bench> {
    const sent: string[] = [];
    const popups: unknown[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];
    const pages: Record<string, FakePage> = {};
    const timers: (() => void)[] = [];
    const result: Bench = {
        nav: undefined,
        sent,
        pages,
        popups,
        warnings,
        errors,
        panel: { hideCards: false },
        hour: async () => {
            timers.forEach(run => run());
            await new Promise(resolve => setImmediate(resolve));
        },
        saver: 0,
    };
    const page = (name: string): FakePage => {
        pages[name] ??= {
            name,
            card: 'cardGrid',
            hidden: false,
            headline: `H ${name}`,
            fromState: false,
            pagesItself: false,
            async readListHeadline() {
                return Promise.resolve({ text: this.headline, fromState: this.fromState });
            },
            getKnobPageType() {
                return this.type ?? this.card;
            },
            knobPagesItself() {
                return this.pagesItself;
            },
        };
        return pages[name];
    };
    const panel: any = {
        name: 'p',
        friendlyName: 'p',
        get hideCards(): boolean {
            return result.panel.hideCards;
        },
        info: { nspanel: { model } },
        getPagebyUniqueID: (id: string): unknown => (id.startsWith('missing') ? null : page(id)),
        activateScreensaver: async (): Promise<void> => {
            result.saver++;
            return Promise.resolve();
        },
        setActivePage: async (p: FakePage): Promise<void> => {
            const field = result.nav.knobPageTypeField(p);
            sent.push(field ? `pageType~${p.card}~${field}` : `pageType~${p.card}`);
            return Promise.resolve();
        },
        panelSend: { addMessage: (payload: string): number => sent.push(payload) },
        statesControler: {
            setInternalState: async (id: string, val: unknown): Promise<boolean> => {
                if (id === POPUP_STATE) {
                    popups.push(JSON.parse(String(val)));
                }
                return Promise.resolve(true);
            },
        },
    };
    const log = {
        silly: noop,
        debug: noop,
        info: noop,
        warn: (m: string) => warnings.push(m),
        error: (m: string) => errors.push(m),
    };
    const library = {
        writedp: async (): Promise<void> => Promise.resolve(),
        getTranslation: (key: string): string => (key === LOCKED_PAGE_TEXT_KEY ? 'Seite gesperrt' : key),
    };
    const adapter: any = {
        log,
        library,
        config: {},
        getObjectAsync: async (): Promise<unknown> => Promise.resolve({ native: {} }),
        setObject: async (): Promise<void> => Promise.resolve(),
        setInterval: (run: () => void, ms: number): number => {
            expect(ms).to.equal(HEADLINE_READ_INTERVAL);
            return timers.push(run);
        },
        clearInterval: noop,
    };
    const nav: any = new Navigation({ adapter, panel, navigationConfig: structuredClone(nodes) as any });
    nav.log = log;
    nav.library = library;
    result.nav = nav;
    await nav.init();
    setup?.(pages);
    nav.resetPosition(true);
    await nav.preparePageList();
    return result;
}

/**
 * @param count number of pages: main and p001 ff. joined with next / prev
 * @param second second target on the right of a page, by its number
 * @returns an open level
 */
function chainOf(count: number, second: Record<number, string> = {}): Node[] {
    const name = (i: number): string => (i === 0 ? 'main' : `p${String(i).padStart(3, '0')}`);
    return Array.from({ length: count }, (_, i): Node => {
        const right = {
            ...(i < count - 1 ? { single: name(i + 1) } : {}),
            ...(second[i] ? { double: second[i] } : {}),
        };
        return {
            name: name(i),
            page: name(i),
            ...(i > 0 ? { left: { single: name(i - 1) } } : {}),
            right,
        };
    });
}

/** the parts of the page lists among the sent messages */
function listParts(sent: readonly string[]): KnobPageListPart[] {
    return sent
        .filter(m => m.startsWith('pageList~'))
        .map(m => {
            const part = parseKnobPageListPart(m.split('~').slice(1));
            if (!part) {
                throw new Error(`invalid part ${m}`);
            }
            return part;
        });
}

/** the entries of the newest list among the sent messages */
function lastList(sent: readonly string[]): {
    head: KnobPageListPart;
    entries: KnobPageEntry[];
} {
    const parts = listParts(sent);
    const head = parts[parts.length - 1];
    const own = parts.filter(p => p.generation === head.generation);
    // a list that went out twice with the same generation: the last run counts
    const from = own.map(p => p.first).lastIndexOf(0);
    return { head, entries: own.slice(from).flatMap(p => p.entries) };
}

const targets = (e: KnobPageEntry, d: 'left' | 'right'): (number | undefined)[] => {
    const side = e[d];
    return side ? [side.first.entry, ...(side.second ? [side.second.entry] : [])] : [];
};

/** main <-> a <-> b <-> c <-> main, every page but main with the start page as second target on the right */
const RING: Node[] = [
    { name: 'main', page: 'main', left: { single: 'c' }, right: { single: 'a' } },
    { name: 'a', page: 'a', left: { single: 'main' }, right: { single: 'b', double: 'main' } },
    { name: 'b', page: 'b', left: { single: 'a' }, right: { single: 'c', double: 'main' } },
    { name: 'c', page: 'c', left: { single: 'b' }, right: { single: 'main', double: 'main' } },
];

/** main with a sub level s1 - s2 - s3 below it: parent on the left, start page as second target on the right */
const CHAIN: Node[] = [
    { name: 'main', page: 'main', right: { single: 'other' } },
    { name: 'other', page: 'other', left: { single: 'main' } },
    { name: 's1', page: 's1', left: { double: 'main' }, right: { single: 's2', double: 'main' } },
    { name: 's2', page: 's2', left: { single: 's1', double: 'other' }, right: { single: 's3', double: 'main' } },
    { name: 's3', page: 's3', left: { single: 's2' }, right: { single: screensaverTargetPage } },
];

describe('knob page list: getHeadlinesAndTypes', () => {
    it('a ring: all pages in paging order, targets as entry numbers, both assignments', async () => {
        const b = await bench(RING);
        const list = b.nav.getHeadlinesAndTypes();
        expect(list.entries.map((e: KnobPageEntry) => e.headline)).to.deep.equal(['H main', 'H a', 'H b', 'H c']);
        expect(list).to.include({ position: 0, level: 4, ring: true });
        expect(list.entries.map((e: KnobPageEntry) => targets(e, 'left'))).to.deep.equal([[3], [0], [1], [2]]);
        expect(list.entries.map((e: KnobPageEntry) => targets(e, 'right'))).to.deep.equal([
            [1],
            [2, 0],
            [3, 0],
            [0, 0],
        ]);
        // icons and colors are the ones of the navigation of that page: one value, or first:second
        const right = list.entries[1].right;
        expect(b.nav.buildNavigationString('right', 1).split('~').slice(2, 4)).to.deep.equal([
            `${right.first.icon}:${right.second.icon}`,
            `${right.first.color}:${right.second.color}`,
        ]);
        expect(list.entries[0].right.second).to.equal(undefined);
    });

    it('the order of a ring does not depend on the page it was entered at', async () => {
        const b = await bench(RING);
        await b.nav.setTargetPageByName('b');
        // the list sent at the start holds: no second one
        expect(listParts(b.sent).length).to.equal(1);
        expect(b.sent[b.sent.length - 1]).to.equal('pageType~cardGrid~1?2');
    });

    it('a chain: the level ends where next / prev end, targets outside follow as extra entries', async () => {
        const b = await bench(CHAIN);
        await b.nav.setTargetPageByName('s2');
        const { head, entries } = lastList(b.sent);
        expect(head).to.include({ position: 1, level: 3, ring: false, total: 6 });
        expect(entries.map(e => e.headline)).to.deep.equal(['H s1', 'H s2', 'H s3', 'H main', 'H other', '']);
        expect(entries.map(e => e.type)).to.deep.equal([
            'cardGrid',
            'cardGrid',
            'cardGrid',
            'cardGrid',
            'cardGrid',
            'screensaver',
        ]);
        // only the page above on the left of s1: one target for both assignments
        expect(targets(entries[0], 'left')).to.deep.equal([3]);
        expect(targets(entries[0], 'right')).to.deep.equal([1, 3]);
        expect(targets(entries[1], 'left')).to.deep.equal([0, 4]);
        expect(targets(entries[2], 'right')).to.deep.equal([5]);
        // extra entries have no targets
        expect(entries.slice(3).every(e => !e.left && !e.right)).to.equal(true);
    });

    it('a single page is a level of one', async () => {
        const b = await bench([{ name: 'main', page: 'main' }]);
        const list = b.nav.getHeadlinesAndTypes();
        expect(list).to.include({ position: 0, level: 1, ring: false });
        expect(list.entries).to.deep.equal([{ headline: 'H main', type: 'cardGrid', flags: 0 }]);
    });

    it('links that do not match: the level follows next first, then prev from its first page', async () => {
        const b = await bench([
            { name: 'main', page: 'main', right: { single: 'a' } },
            // prev of a is not main but x
            { name: 'a', page: 'a', left: { single: 'x' }, right: { single: 'b' } },
            { name: 'b', page: 'b', left: { single: 'a' } },
            { name: 'x', page: 'x', right: { single: 'main' } },
        ]);
        const list = b.nav.getHeadlinesAndTypes();
        expect(list.entries.map((e: KnobPageEntry) => e.headline)).to.deep.equal(['H main', 'H a', 'H b', 'H x']);
        expect(list.level).to.equal(3);
        expect(list.ring).to.equal(false);
        // x is not reached from main by paging: it is an extra entry
        expect(targets(list.entries[1], 'left')).to.deep.equal([3]);
    });

    it('page type, lock and own paging of a page', async () => {
        const b = await bench(RING, 'knob', pages => {
            pages.a.card = 'cardEntities';
            pages.a.type = 'cardEntities?1';
            pages.b.hidden = true;
            pages.c.pagesItself = true;
        });
        expect(b.nav.getHeadlinesAndTypes().entries.map((e: KnobPageEntry) => [e.type, e.flags])).to.deep.equal([
            ['cardGrid', 0],
            ['cardEntities?1', 0],
            // hidden alone locks nothing
            ['cardGrid', 0],
            ['cardGrid', KNOB_PAGE_FLAGS.pagesItself],
        ]);
        b.panel.hideCards = true;
        expect(b.nav.getHeadlinesAndTypes().entries[2].flags).to.equal(KNOB_PAGE_FLAGS.locked);
    });

    it('a target without page is the system page that names it', async () => {
        const b = await bench([
            { name: 'main', page: 'main', right: { double: 'gone' } },
            { name: 'gone', page: 'missing1' },
            { name: navigationErrorPageName, page: navigationErrorPageName },
        ]);
        const list = b.nav.getHeadlinesAndTypes();
        expect(list.level).to.equal(1);
        expect(list.entries[1]).to.deep.equal({ headline: `H ${navigationErrorPageName}`, type: 'cardGrid', flags: 0 });
        expect(targets(list.entries[0], 'right')).to.deep.equal([1]);
        // asking for it shows the system page
        await b.nav.setCurrentPage();
        const { head } = lastList(b.sent);
        b.sent.length = 0;
        await b.nav.onPageGo({ generation: head.generation, position: 1 });
        expect(b.sent.filter(m => m.startsWith('pageType~')).length).to.equal(1);
        expect(b.nav.navigationConfig[b.nav.currentItem].name).to.equal(navigationErrorPageName);
    });

    it('100 pages: the list is cut after 96, no window, one error; targets to the rest are no target', async () => {
        const b = await bench(chainOf(100, { 95: 'main' }));
        await b.nav.setCurrentPage();
        const { head, entries } = lastList(b.sent);
        expect(entries.length).to.equal(KNOB_PAGE_LIST_MAX_ENTRIES);
        expect(head).to.include({ level: 96, position: 0, ring: false, total: 96 });
        // the last entry: next is cut off, the second target (start page) is still there
        expect(targets(entries[95], 'right')).to.deep.equal([undefined, 0]);
        expect(entries[95].left?.first.entry).to.equal(94);
        for (const payload of b.sent.filter(m => m.startsWith('pageList~'))) {
            expect(knobByteLength(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        }
        expect(b.errors.length).to.equal(1);
        expect(b.errors[0]).to.include('Panel "p"').and.include('100 pages').and.include('96');
        expect(b.warnings).to.deep.equal([]);
        // a page that is cut off: no entry in pageType, no other list, no second error
        b.sent.length = 0;
        await b.nav.setTargetPageByName('p099');
        expect(b.sent).to.deep.equal(['pageType~cardGrid']);
        await b.nav.setTargetPageByName('p099');
        expect(b.sent).to.deep.equal(['pageType~cardGrid', 'pageType~cardGrid']);
        // asked for again: the same entries, the position is none of them
        b.sent.length = 0;
        b.nav.resendPageList();
        expect(lastList(b.sent).head).to.include({ position: 96, total: 96 });
        expect(b.errors.length).to.equal(1);
    });

    it('96 pages and a target outside of them: the extra entry is cut, the direction stays empty', async () => {
        const nodes = chainOf(96, { 95: 'other' });
        delete nodes[95].right?.single;
        nodes.push({ name: 'other', page: 'other' });
        const b = await bench(nodes);
        await b.nav.setCurrentPage();
        const { head, entries } = lastList(b.sent);
        expect(head).to.include({ level: 96, total: 96 });
        expect(entries[95].right).to.equal(undefined);
        expect(b.errors.length).to.equal(1);
    });

    it('96 pages fit: nothing is cut, no error', async () => {
        const b = await bench(chainOf(96));
        await b.nav.setCurrentPage();
        expect(lastList(b.sent).head).to.include({ level: 96, total: 96 });
        expect(b.errors).to.deep.equal([]);
    });
});

describe('knob page list: when it is sent', () => {
    it('start: the list goes out in front of the first pageType, which names generation and entry', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        expect(b.sent.map(m => m.split('~').slice(0, 2).join('~'))).to.deep.equal(['pageList~1', 'pageType~cardGrid']);
        expect(b.sent[1]).to.equal('pageType~cardGrid~1?0');
    });

    it('within the level: no list, only the entry in pageType', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        b.nav.goRight(true);
        await new Promise(resolve => setImmediate(resolve));
        await b.nav.setTargetPageByName('c');
        await b.nav.setCurrentPage();
        expect(b.sent).to.deep.equal(['pageType~cardGrid~1?1', 'pageType~cardGrid~1?3', 'pageType~cardGrid~1?3']);
    });

    it('another level: new list with a new generation first, then pageType; back again the same', async () => {
        const b = await bench(CHAIN);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        await b.nav.setTargetPageByName('s1');
        expect(b.sent.map(m => m.split('~').slice(0, 2).join('~'))).to.deep.equal(['pageList~2', 'pageType~cardGrid']);
        expect(b.sent[1]).to.equal('pageType~cardGrid~2?0');
        // main is an extra entry of that list, not a page of its level
        b.sent.length = 0;
        await b.nav.setTargetPageByName('main');
        expect(b.sent.map(m => m.split('~').slice(0, 2).join('~'))).to.deep.equal(['pageList~3', 'pageType~cardGrid']);
        expect(b.sent[1]).to.equal('pageType~cardGrid~3?0');
    });

    it('a page shown without its node gets no field and no list', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        // generated below the start page: the navigation still stands on main
        expect(b.nav.knobPageTypeField({ name: 'child', card: 'cardEntities' })).to.equal('');
        expect(b.nav.knobPageTypeField(b.pages.b)).to.equal('');
        expect(b.sent).to.deep.equal([]);
    });

    it('the generation runs from 1 to 65535 and starts at 1 again', async () => {
        const b = await bench(CHAIN);
        b.nav.pageListGeneration = 65_534;
        await b.nav.setTargetPageByName('s1');
        expect(lastList(b.sent).head.generation).to.equal(65_535);
        await b.nav.setTargetPageByName('main');
        expect(lastList(b.sent).head.generation).to.equal(1);
    });

    it('a restart of the knob: the list goes out again', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        await b.nav.preparePageList();
        await b.nav.setCurrentPage();
        expect(b.sent.map(m => m.split('~')[0])).to.deep.equal(['pageList', 'pageType']);
    });
});

describe('knob page list: events', () => {
    it('pageGo with the valid generation jumps to the entry: exactly one pageType, no page between', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        await b.nav.onPageGo({ generation: 1, position: 3 });
        expect(b.sent).to.deep.equal(['pageType~cardGrid~1?3']);
        expect(b.nav.currentItem).to.equal(3);
        // the entry the navigation stands on: the page goes out once more
        await b.nav.onPageGo({ generation: 1, position: 3 });
        expect(b.sent).to.deep.equal(['pageType~cardGrid~1?3', 'pageType~cardGrid~1?3']);
    });

    it('pageGo to an extra entry changes the level: list, then pageType', async () => {
        const b = await bench(CHAIN);
        await b.nav.setTargetPageByName('s2');
        const generation = lastList(b.sent).head.generation;
        b.sent.length = 0;
        // entry 4 = other
        await b.nav.onPageGo({ generation, position: 4 });
        expect(b.sent.map(m => m.split('~').slice(0, 2).join('~'))).to.deep.equal([
            `pageList~${generation + 1}`,
            'pageType~cardGrid',
        ]);
        expect(b.sent[1]).to.equal(`pageType~cardGrid~${generation + 1}?1`);
    });

    it('pageGo to the screensaver entry shows the screensaver', async () => {
        const b = await bench(CHAIN);
        await b.nav.setTargetPageByName('s3');
        const generation = lastList(b.sent).head.generation;
        b.sent.length = 0;
        await b.nav.onPageGo({ generation, position: 5 });
        expect(b.saver).to.equal(1);
        expect(b.sent).to.deep.equal([]);
    });

    it('pageGo with another generation or an entry beyond the list: stays and sends the list again', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        for (const go of [{ generation: 9, position: 2 }, { generation: 1, position: 4 }, undefined]) {
            b.sent.length = 0;
            await b.nav.onPageGo(go);
            expect(b.nav.currentItem).to.equal(0);
            expect(b.sent.length).to.equal(1);
            // the same list, the generation stays
            expect(listParts(b.sent)[0]).to.include({ generation: 1, position: 0, total: 4 });
        }
    });

    it('event pageList: the list once more, with the entry the navigation stands on now', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        await b.nav.setTargetPageByName('b');
        b.sent.length = 0;
        b.nav.resendPageList();
        expect(b.sent.length).to.equal(1);
        expect(listParts(b.sent)[0]).to.include({ generation: 1, position: 2 });
    });

    it('a locked page stands in the list; asking for it shows "page locked" and no page', async () => {
        const b = await bench(RING, 'knob', pages => {
            pages.b.hidden = true;
        });
        b.panel.hideCards = true;
        await b.nav.setCurrentPage();
        const { entries } = lastList(b.sent);
        expect(entries[2]).to.include({ headline: 'H b', flags: KNOB_PAGE_FLAGS.locked });
        b.sent.length = 0;
        await b.nav.onPageGo({ generation: 1, position: 2 });
        expect(b.sent).to.deep.equal([]);
        expect(b.popups.length).to.equal(1);
        expect(b.nav.currentItem).to.equal(0);
    });
});

describe('knob page list: kept up to date by the adapter', () => {
    it('a page shows another headline than its entry: new generation, list without pageType', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        b.nav.onHeadlineShown(b.pages.a, 'Heizung 21,5°C');
        expect(b.sent.length).to.equal(1);
        const { head, entries } = lastList(b.sent);
        expect(head).to.include({ generation: 2, position: 0, level: 4 });
        expect(entries[1].headline).to.equal('Heizung 21,5°C');
        // the same headline again: nothing
        b.sent.length = 0;
        b.nav.onHeadlineShown(b.pages.a, 'Heizung 21,5°C');
        expect(b.sent).to.deep.equal([]);
        // the next pageType names the new generation
        await b.nav.setTargetPageByName('a');
        expect(b.sent).to.deep.equal(['pageType~cardGrid~2?1']);
    });

    it('the headline is cut like the entry: a long one that stays the same sends nothing', async () => {
        const b = await bench(RING);
        await b.nav.setCurrentPage();
        b.nav.onHeadlineShown(b.pages.a, 'x'.repeat(60));
        b.sent.length = 0;
        b.nav.onHeadlineShown(b.pages.a, `${'x'.repeat(45)}y`);
        expect(b.sent).to.deep.equal([]);
    });

    it('the headline of a page outside the list changes nothing now, the next list of its level has it', async () => {
        const b = await bench(CHAIN);
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        b.nav.onHeadlineShown(b.pages.s2, 'Neu');
        expect(b.sent).to.deep.equal([]);
        await b.nav.setTargetPageByName('s1');
        expect(lastList(b.sent).entries[1].headline).to.equal('Neu');
    });

    it('headlines from a state are read every 10 minutes, the others are not', async () => {
        let reads = 0;
        const b = await bench(RING, 'knob', pages => {
            pages.a.fromState = true;
            const read = pages.b.readListHeadline.bind(pages.b);
            pages.b.readListHeadline = async () => {
                reads++;
                return read();
            };
        });
        await b.nav.setCurrentPage();
        expect(reads).to.equal(1);
        b.sent.length = 0;
        await b.hour();
        expect(b.sent).to.deep.equal([]);
        b.pages.a.headline = 'Heizung 22°C';
        b.pages.b.headline = 'not read';
        await b.hour();
        expect(reads).to.equal(1);
        const { head, entries } = lastList(b.sent);
        expect(head.generation).to.equal(2);
        expect(entries.map(e => e.headline)).to.deep.equal(['H main', 'Heizung 22°C', 'H b', 'H c']);
    });

    it('the value of a state headline on the open page sends no list, the entry follows with the next reading', async () => {
        expect(HEADLINE_READ_INTERVAL).to.equal(600_000);
        const b = await bench(RING, 'knob', pages => {
            pages.a.fromState = true;
        });
        await b.nav.setTargetPageByName('a');
        b.sent.length = 0;
        for (let i = 0; i < 50; i++) {
            b.pages.a.headline = `${i} W`;
            b.nav.onHeadlineShown(b.pages.a, `${i} W`);
        }
        expect(b.sent).to.deep.equal([]);
        // neither does a pageType or a jump bring it
        await b.nav.setTargetPageByName('b');
        b.nav.refreshPageList();
        expect(b.sent).to.deep.equal(['pageType~cardGrid~1?2']);
        b.sent.length = 0;
        await b.hour();
        expect(b.sent).to.have.length(1);
        expect(lastList(b.sent).head.generation).to.equal(2);
        expect(lastList(b.sent).entries[1].headline).to.equal('49 W');
        // nothing new: nothing sent
        b.sent.length = 0;
        await b.hour();
        expect(b.sent).to.deep.equal([]);
    });

    it('a structural change still goes out at once, also on a page with a state headline', async () => {
        const b = await bench(RING, 'knob', pages => {
            pages.a.fromState = true;
        });
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        b.pages.a.pagesItself = true;
        b.nav.onHeadlineShown(b.pages.a, 'H a');
        expect(lastList(b.sent).entries[1].flags).to.equal(KNOB_PAGE_FLAGS.pagesItself);
    });

    it('delete stops the reading', async () => {
        const b = await bench(RING);
        const cleared: unknown[] = [];
        b.nav.adapter.clearInterval = (timer: unknown): number => cleared.push(timer);
        const timer = b.nav.headlineInterval;
        expect(timer).to.not.equal(undefined);
        await b.nav.delete();
        expect(cleared).to.deep.equal([timer]);
    });

    it('what a page has shown stays until its state says something new', async () => {
        const b = await bench(RING, 'knob', pages => {
            pages.a.fromState = true;
        });
        await b.nav.setCurrentPage();
        // the page translates its headline another way than the reading does
        b.nav.onHeadlineShown(b.pages.a, 'shown');
        await b.hour();
        expect(lastList(b.sent).entries[1].headline).to.equal('shown');
        b.sent.length = 0;
        await b.hour();
        expect(b.sent).to.deep.equal([]);
        b.pages.a.headline = 'new value';
        await b.hour();
        expect(lastList(b.sent).entries[1].headline).to.equal('new value');
    });

    it('lock and own paging of an entry changed: new list', async () => {
        const b = await bench(RING, 'knob', pages => {
            pages.b.hidden = true;
        });
        await b.nav.setCurrentPage();
        b.sent.length = 0;
        b.panel.hideCards = true;
        b.nav.refreshPageList();
        expect(lastList(b.sent).head.generation).to.equal(2);
        expect(lastList(b.sent).entries[2].flags).to.equal(KNOB_PAGE_FLAGS.locked);
        b.sent.length = 0;
        b.nav.refreshPageList();
        expect(b.sent).to.deep.equal([]);
        b.pages.c.pagesItself = true;
        b.nav.onHeadlineShown(b.pages.c, 'H c');
        expect(lastList(b.sent).entries[3].flags).to.equal(KNOB_PAGE_FLAGS.pagesItself);
    });
});

describe('knob page list: only for the knob', () => {
    for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p']) {
        it(`${model}: no list, no field in pageType, no reading of headlines, the navigation fields as before`, async () => {
            let reads = 0;
            const b = await bench(CHAIN, model, pages => {
                for (const page of Object.values(pages)) {
                    page.readListHeadline = async () => {
                        reads++;
                        return Promise.resolve({ text: '', fromState: true });
                    };
                }
            });
            await b.nav.setCurrentPage();
            await b.nav.setTargetPageByName('s2');
            b.nav.onHeadlineShown(b.pages.s2, 'Neu');
            b.nav.refreshPageList();
            b.nav.resendPageList();
            await b.nav.onPageGo({ generation: 1, position: 0 });
            await b.hour();
            expect(b.sent).to.deep.equal(['pageType~cardGrid', 'pageType~cardGrid']);
            expect(reads).to.equal(0);
            expect(b.nav.currentItem).to.equal(b.nav.navigationConfig.findIndex((n: Node) => n.name === 's2'));
            // one icon and one color per direction, the double target alone
            const fields = b.nav.buildNavigationString().split('~');
            expect(fields.length).to.equal(12);
            expect(fields[2]).to.not.include(':');
            expect(fields[3]).to.match(/^\d+$/);
            expect(fields[1]).to.equal('bUp');
            expect(fields[7]).to.equal('bHome');
        });
    }
});

describe('knob page list: pageType of a page', () => {
    const isAdapter = (v: unknown): v is NspanelLovelaceUi =>
        typeof v === 'object' && v !== null && 'namespace' in v && 'log' in v;

    /** a page built by the constructor of Page, on a panel whose navigation stands on it */
    function newPage(model: string, field: string, card = 'cardGrid'): { page: any; shown: (string | undefined)[] } {
        const shown: (string | undefined)[] = [];
        const adapter = {
            namespace: 'nspanel-lovelace-ui.0',
            unload: false,
            language: 'de',
            controller: {},
            library: { getTranslation: (s: string): string => s },
            config: {},
            log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
            setInterval: (): undefined => undefined,
            clearInterval: noop,
            setTimeout: (): undefined => undefined,
            clearTimeout: noop,
        };
        if (!isAdapter(adapter)) {
            throw new Error('fake adapter incomplete');
        }
        const panel = {
            name: 'p',
            friendlyName: 'p',
            topic: 'nspanel/p',
            info: { nspanel: { model } },
            navigation: {
                knobPageTypeField: (): string => field,
                onHeadlineShown: (_page: unknown, text: string | undefined): number => shown.push(text),
            },
        };
        const page = new Page(
            { card, panel: panel as any, id: '1', name: 'grid', adapter } as any,
            { uniqueID: 'grid', alwaysOn: 'none', pageItems: [], config: undefined } as any,
        );
        return { page, shown };
    }

    it('knob: field 2 behind the card when the page is an entry, none otherwise', () => {
        expect(newPage('knob', '7?3').page.getPageTypePayload()).to.equal('pageType~cardGrid~7?3');
        expect(newPage('knob', '').page.getPageTypePayload()).to.equal('pageType~cardGrid');
    });

    it('every other model: pageType~<card> as before, the navigation is not asked', () => {
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p']) {
            const { page, shown } = newPage(model, '7?3');
            expect(page.getPageTypePayload(), model).to.equal('pageType~cardGrid');
            page.shortHeadline('Bad');
            expect(shown, model).to.deep.equal([]);
        }
    });

    it('knob: the headline of the content goes to the navigation as shown, not shortened', () => {
        const { page, shown } = newPage('knob', '');
        const long = 'Wohnzimmer oben links hinten rechts';
        page.shortHeadline(long);
        expect(shown).to.deep.equal([long]);
    });

    it('reads the headline of a page that is not shown from its data item', async () => {
        const { page } = newPage('knob', '');
        expect(await page.readListHeadline()).to.deep.equal({ text: '', fromState: false });
        page.items = { data: { headline: { getString: async () => 'Bad', options: { type: 'const' } } } };
        expect(await page.readListHeadline()).to.deep.equal({ text: 'Bad', fromState: false });
        page.items = { data: [{ headline: { getString: async () => 'Kreis 1', options: { type: 'triggered' } } }] };
        expect(await page.readListHeadline()).to.deep.equal({ text: 'Kreis 1', fromState: true });
        // the headline of another circuit is a state
        const fixed = { getString: async () => 'Kreis 1', options: { type: 'const' } };
        const state = { getString: async () => 'Kreis 2', options: { type: 'triggered' } };
        page.items = { data: [{ headline: fixed }, { headline: state }] };
        expect(await page.readListHeadline()).to.deep.equal({ text: 'Kreis 1', fromState: true });
        expect(page.getKnobPageType()).to.equal('cardGrid');
        expect(page.knobPagesItself()).to.equal(false);
    });
});
