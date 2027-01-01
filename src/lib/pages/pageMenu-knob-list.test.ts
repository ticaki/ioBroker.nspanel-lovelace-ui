import { expect } from 'chai';
import { BaseTriggeredPage } from '../classes/baseClassPage';
import {
    KNOB_LIST_FIELD_COUNT,
    KNOB_LIST_MAX_ENTRIES,
    KNOB_MAX_PAYLOAD_BYTES,
    parseKnobListPart,
    type KnobListPart,
} from '../types/knob';
import { PageEntities } from './pageEntities';
import { PageGrid } from './pageGrid';
import { PageSchedule } from './pageSchedule';

type Card = 'cardEntities' | 'cardSchedule' | 'cardGrid';

/** a fake page item: the six fields of its place and what the knob needs for the mask */
interface FakeItem {
    type: string;
    name: string;
    value: string;
    longPress?: boolean;
    role?: string;
    enabled?: boolean;
}

interface Harness {
    page: PageEntities;
    /** everything handed to the queue, in order */
    sent: string[];
    warnings: string[];
    /** number of calls of PanelSend.dropWaitingParts('list') */
    drops: () => number;
    items: FakeItem[];
    /** what the navigation of the neighbour pages went through */
    went: string[];
}

const NAVIGATION = 'button~bSubPrev~<~65535~~~button~bSubNext~>~65535~~';

/**
 * A menu page with the real code of Page, PageMenu and its card, without panel: the items are fakes, the queue is an
 * array.
 *
 * @param card the card
 * @param model the panel model
 * @param items the items of the page
 * @param config more of the page config
 * @returns the page and what it did
 */
function makePage(card: Card, model: string, items: FakeItem[], config: Record<string, unknown> = {}): Harness {
    const noop = (): void => undefined;
    const sent: string[] = [];
    const warnings: string[] = [];
    const went: string[] = [];
    let drops = 0;
    const log = { debug: noop, warn: (text: string) => warnings.push(text), error: noop, info: noop, silly: noop };
    const adapter: Record<string, unknown> = {
        unload: false,
        log,
        library: { writedp: async (): Promise<void> => Promise.resolve() },
        controller: {
            statesControler: {
                activateTrigger: async (): Promise<void> => Promise.resolve(),
                deactivateTrigger: async (): Promise<void> => Promise.resolve(),
            },
        },
        setTimeout: (): number => 1,
        clearTimeout: noop,
    };
    const panel = {
        name: 'p1',
        friendlyName: 'p1',
        isOnline: true,
        timeout: 0,
        info: { nspanel: { model, currentPage: '' } },
        lastCard: '',
        lastTypePage: undefined,
        lastSendTypeDate: 0,
        blockTouchEventsForMs: 0,
        sendScreensaverTimeout: noop,
        navigation: {
            buildNavigationString: (side?: 'left' | 'right'): string =>
                side === 'left'
                    ? 'button~bSubPrev~<~65535~~'
                    : side === 'right'
                      ? 'button~bSubNext~>~65535~~'
                      : NAVIGATION,
            goLeft: (short: boolean): void => void went.push(`left ${short}`),
            goRight: (short: boolean): void => void went.push(`right ${short}`),
            // the page list of a knob: these pages are no entry of it
            knobPageTypeField: (): string => '',
            onHeadlineShown: noop,
        },
        panelSend: {
            addMessage: (payload: string): void => void sent.push(payload),
            dropWaitingParts: (kind?: string): void => {
                if (kind === 'list') {
                    drops++;
                }
            },
        },
    };
    // the constructor of BaseTriggeredPage creates setVisibility and sendToPanel (arrow functions of the instance)
    const base = new BaseTriggeredPage({ adapter, name: 'page', panel }, 'ignore');
    const proto =
        card === 'cardEntities'
            ? PageEntities.prototype
            : card === 'cardSchedule'
              ? PageSchedule.prototype
              : PageGrid.prototype;
    Object.setPrototypeOf(base, proto);
    const page = base as unknown as PageEntities;
    const pageItems = (): unknown[] =>
        items.map((item, n) => ({
            isEnabled: async (): Promise<boolean> => Promise.resolve(item.enabled !== false),
            getPageItemPayload: async (): Promise<string> =>
                Promise.resolve(
                    item.type ? [item.type, `7?${n}`, 'i', '65535', item.name, item.value].join('~') : '~~~~~',
                ),
            knobTraits: { role: item.role, longPress: item.longPress === true },
            delete: async (): Promise<void> => Promise.resolve(),
        }));
    Object.assign(page, {
        card,
        id: '7',
        config: { card, data: {}, ...config },
        items: { card, data: { headline: { getString: async (): Promise<string> => Promise.resolve('Akkus') } } },
        step: 0,
        maxItems: {
            cardEntities: { knob: 48, eu: 4 },
            cardSchedule: { knob: 48, eu: 6 },
            cardGrid: { knob: 20, eu: 6 },
        }[card][model === 'knob' ? 'knob' : 'eu'],
        placedItems: [],
        pageItemConfig: [],
        minUpdateInterval: 0,
        refreshInterval: 1000,
        library: { getTranslation: (text: string): string => text, writedp: async (): Promise<void> => undefined },
        createPageItems: async (): Promise<unknown[]> => Promise.resolve(pageItems()),
        // the page items follow the fakes on every update
        getEnabledPageItems: async (): Promise<unknown[]> =>
            Promise.resolve(pageItems().filter((_item, n) => items[n].enabled !== false)),
        shortHeadline: (text: string): string => text,
    });
    return { page, sent, warnings, drops: () => drops, items, went };
}

/**
 * @param count number of entries
 * @param name name of entry n
 * @returns the fake items
 */
function texts(count: number, name: (n: number) => string = n => `Bewegungsmelder Flur OG ${n}`): FakeItem[] {
    return Array.from({ length: count }, (_unused, n) => ({ type: 'text', name: name(n), value: '100 %' }));
}

/**
 * @param payloads messages
 * @returns what the list messages among them say
 */
function parts(payloads: string[]): KnobListPart[] {
    return payloads.filter(payload => payload.startsWith('entityUpd~')).map(p => parseKnobListPart(p.split('~')));
}

describe('lib/pages/pageMenu - list pages of a knob', () => {
    it('a shown page sends pageType and then all parts ascending, every part a whole message', async () => {
        const { page, sent, drops } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        expect(sent[0]).to.equal('pageType~cardEntities');
        expect(sent).to.have.length(3);
        for (const payload of sent.slice(1)) {
            expect(payload.split('~').length - 1).to.equal(KNOB_LIST_FIELD_COUNT);
            expect(Buffer.byteLength(payload, 'utf8')).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            expect(payload.startsWith(`entityUpd~Akkus~${NAVIGATION}~text~7?`)).to.equal(true);
        }
        const list = parts(sent);
        expect(list.map(part => [part.first, part.total, part.kind])).to.deep.equal([
            [0, 30, 'roller'],
            [18, 30, 'roller'],
        ]);
        expect(list.flatMap(part => part.entries.map(e => e.entry.id))).to.deep.equal(
            Array.from({ length: 30 }, (_unused, n) => `7?${n}`),
        );
        expect(drops()).to.equal(1);
    });

    it('one value changed: one part; nothing changed: nothing', async () => {
        const { page, sent, items, drops } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        sent.length = 0;
        await page.update();
        expect(sent).to.deep.equal([]);

        items[20].value = '12 %';
        await page.update();
        expect(parts(sent).map(part => part.first)).to.deep.equal([18]);
        expect(parts(sent)[0].entries[2].entry.value).to.equal('12 %');

        sent.length = 0;
        items[3].value = '55 %';
        items[29].name = 'Fenster';
        await page.update();
        expect(parts(sent).map(part => part.first)).to.deep.equal([0, 18]);
        // the parts stayed as they were divided: the queue was only emptied when the page was shown
        expect(drops()).to.equal(1);
    });

    it('the number of entries changed: the waiting parts are dropped, all parts go out', async () => {
        const { page, sent, items, drops } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        sent.length = 0;
        items[29].enabled = false;
        items[28].enabled = false;
        await page.update();
        expect(parts(sent).map(part => [part.first, part.total])).to.deep.equal([
            [0, 28],
            [18, 28],
        ]);
        expect(drops()).to.equal(2);

        sent.length = 0;
        await page.update();
        expect(sent).to.deep.equal([]);
    });

    it('a text grows beyond the limit of its part: all parts go out in a new division', async () => {
        const { page, sent, items, drops } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        sent.length = 0;
        for (let n = 0; n < 6; n++) {
            items[n].name = `Bewegungsmelder im Flur des Obergeschosses ${n}`;
        }
        await page.update();
        const list = parts(sent);
        expect(list.map(part => part.total)).to.deep.equal([30, 30]);
        expect(list[0].first).to.equal(0);
        expect(list[1].first).to.be.below(18);
        expect(list[0].entries.length + list[1].entries.length).to.equal(30);
        expect(drops()).to.equal(2);
    });

    it('the page shown again sends all parts again, also after a popup', async () => {
        const { page, sent } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        sent.length = 0;
        await page.setVisibility(false);
        // another page was shown in between
        page.basePanel.lastCard = 'cardGrid';
        await page.setVisibility(true);
        expect(sent[0]).to.equal('pageType~cardEntities');
        expect(parts(sent).map(part => part.first)).to.deep.equal([0, 18]);

        // a popup closes: the page that is still visible is shown again (Panel.setActivePage), lastCard was emptied
        sent.length = 0;
        page.basePanel.lastCard = '';
        await page.setVisibility(true);
        expect(sent[0]).to.equal('pageType~cardEntities');
        expect(parts(sent).map(part => part.first)).to.deep.equal([0, 18]);
    });

    it('a pageType sent again empties what the page remembers', async () => {
        const { page, sent } = makePage('cardEntities', 'knob', texts(30));
        await page.setVisibility(true);
        sent.length = 0;
        page.sendType(true);
        await page.update();
        expect(sent[0]).to.equal('pageType~cardEntities');
        expect(parts(sent).map(part => part.first)).to.deep.equal([0, 18]);
    });

    it('an empty list is one message with 0?0, entries without content are left out', async () => {
        const empty = makePage('cardEntities', 'knob', []);
        await empty.page.setVisibility(true);
        expect(parts(empty.sent).map(part => [part.valid, part.first, part.total, part.entries.length])).to.deep.equal([
            [true, 0, 0, 0],
        ]);
        expect(empty.sent[1].endsWith('~0~0?0~0')).to.equal(true);

        const items = texts(5);
        items[1].type = '';
        items[3].type = '';
        const gaps = makePage('cardEntities', 'knob', items);
        await gaps.page.setVisibility(true);
        const list = parts(gaps.sent);
        expect(list.map(part => part.total)).to.deep.equal([3]);
        expect(list[0].entries.map(e => e.entry.id)).to.deep.equal(['7?0', '7?2', '7?4']);
    });

    it('the list is cut at 48 entries with one warning per page and number', async () => {
        const { page, sent, warnings, items } = makePage('cardEntities', 'knob', texts(63));
        await page.setVisibility(true);
        const list = parts(sent);
        expect(list.every(part => part.total === KNOB_LIST_MAX_ENTRIES && part.dropped === 0)).to.equal(true);
        expect(list.reduce((sum, part) => sum + part.entries.length, 0)).to.equal(KNOB_LIST_MAX_ENTRIES);
        expect(list.at(-1)?.entries.at(-1)?.entry.id).to.equal('7?47');
        expect(warnings).to.deep.equal(['[page] Page page has 63 entries, the knob shows the first 48']);

        items[0].value = '1 %';
        await page.update();
        await page.setVisibility(false);
        await page.setVisibility(true);
        expect(warnings).to.have.length(1);

        items[62].enabled = false;
        await page.update();
        expect(warnings).to.deep.equal([
            '[page] Page page has 63 entries, the knob shows the first 48',
            '[page] Page page has 62 entries, the knob shows the first 48',
        ]);
    });

    it('48 entries and no more: no warning', async () => {
        const { page, warnings, sent } = makePage('cardEntities', 'knob', texts(48));
        await page.setVisibility(true);
        expect(warnings).to.deep.equal([]);
        expect(parts(sent)[0].total).to.equal(48);
    });

    it('the mask of the second functions counts per part, a selection never has one', async () => {
        const items = texts(30);
        items[0] = { type: 'light', name: 'Lampe', value: '1' };
        items[1] = { type: 'input_sel', name: 'Modus', value: 'Auto', longPress: true };
        items[2] = { type: 'button', name: 'Gerät', value: 'ok', longPress: true };
        items[19] = { type: 'number', name: 'Sollwert', value: '21|5|30' };
        items[29] = { type: 'fan', name: 'Lüfter', value: '0' };
        const { page, sent } = makePage('cardEntities', 'knob', items);
        await page.setVisibility(true);
        const list = parts(sent);
        const second = list.flatMap(part => part.entries.filter(e => e.entry.secondFunction).map(e => e.index));
        expect(second).to.deep.equal([0, 2, 19, 29]);
        // bit k belongs to place k of its own message
        const masks = sent.slice(1).map(payload => Number(payload.split('~')[134]));
        const bits = (first: number, end: number): number =>
            [0, 2, 19, 29].filter(n => n >= first && n < end).reduce((mask, n) => mask | (1 << (n - first)), 0);
        expect(list).to.have.length(2);
        expect(masks).to.deep.equal([bits(0, list[1].first), bits(list[1].first, 30)]);
    });

    it('cardSchedule: the same parts, the mask is always 0', async () => {
        const items = texts(30, n => `Zahnarzt Dr. Sommer ${n}`);
        items[0] = { type: 'light', name: 'Lampe', value: '1', longPress: true };
        const { page, sent } = makePage('cardSchedule', 'knob', items);
        await page.setVisibility(true);
        expect(sent[0]).to.equal('pageType~cardSchedule');
        expect(sent.slice(1).map(payload => payload.split('~')[134])).to.deep.equal(['0', '0']);
        expect(parts(sent).map(part => part.total)).to.deep.equal([30, 30]);
    });

    it('the kind of the list comes from the setting of the page', async () => {
        const ellipse = makePage('cardEntities', 'knob', texts(30), { knobListEllipse: true });
        await ellipse.page.setVisibility(true);
        expect(parts(ellipse.sent).map(part => part.kind)).to.deep.equal(['ellipse', 'ellipse']);
        expect(ellipse.sent.slice(1).every(payload => payload.endsWith('?30~1'))).to.equal(true);

        const roller = makePage('cardEntities', 'knob', texts(3), { knobListEllipse: false });
        await roller.page.setVisibility(true);
        expect(roller.sent[1].endsWith('~0?3~0')).to.equal(true);
    });

    for (const config of [
        { scrollPresentation: 'classic', scrollType: 'page' },
        { scrollPresentation: 'classic', scrollType: 'half' },
        { scrollPresentation: 'arrow' },
        { scrollPresentation: 'auto', scrollAutoTiming: 5 },
    ]) {
        it(`never pages (${config.scrollPresentation} ${config.scrollType ?? ''}): the navigation shows the neighbour pages`, async () => {
            const { page, sent, went } = makePage('cardEntities', 'knob', texts(30), config);
            await page.setVisibility(true);
            expect(sent.slice(1).every(payload => payload.startsWith(`entityUpd~Akkus~${NAVIGATION}~`))).to.equal(true);
            expect(sent.join('~')).to.not.include('NextPageArrow');
            sent.length = 0;
            page.goRight(true);
            page.goLeft(true);
            expect(went).to.deep.equal(['right true', 'left true']);
            // nothing was sent: the page did not move in its list
            expect(sent).to.deep.equal([]);
            await page.update();
            expect(sent).to.deep.equal([]);
        });
    }
});

describe('lib/pages/pageMenu - list pages of the other models and the grid of a knob stay as they are', () => {
    it('48 items on an eu panel page as before: one message, four places, the arrows of the list', async () => {
        const { page, sent, went, drops } = makePage('cardEntities', 'eu', texts(48));
        await page.setVisibility(true);
        expect(sent).to.have.length(2);
        expect(sent[0]).to.equal('pageType~cardEntities');
        let fields = sent[1].split('~');
        // command, headline, 12 fields of the navigation, 4 places of 6 fields
        expect(fields).to.have.length(2 + 12 + 4 * 6);
        expect(fields.slice(2, 4)).to.deep.equal(['button', 'bSubPrev']);
        expect(fields[9]).to.equal('bSubNext');
        expect(fields[15]).to.equal('7?0');
        expect(fields[33]).to.equal('7?3');

        page.goRight(true);
        await Promise.resolve();
        await new Promise(resolve => setImmediate(resolve));
        expect(went).to.deep.equal([]);
        fields = sent.at(-1)?.split('~') ?? [];
        expect(fields).to.have.length(2 + 12 + 4 * 6);
        expect(fields[15]).to.equal('7?4');
        expect(drops()).to.equal(0);
    });

    it('the grid of a knob: one message with 20 places and the mask, no position, paging as before', async () => {
        const items = texts(30);
        items[1] = { type: 'light', name: 'Lampe', value: '1' };
        const { page, sent, went, drops } = makePage('cardGrid', 'knob', items);
        Object.assign(page, {
            update: async function (this: PageGrid): Promise<void> {
                const options = (await this.getOptions([])).slice(0, 20);
                const message = { headline: 'Akkus', navigation: this['getNavigation'](), options };
                this['sendToPanel'](this['getMessage'](message), false);
            },
        });
        await page.setVisibility(true);
        expect(sent).to.have.length(2);
        expect(sent[0]).to.equal('pageType~cardGrid');
        const fields = sent[1].split('~');
        expect(fields.length - 1).to.equal(134);
        expect(fields[134]).to.equal('2');
        expect(fields[15]).to.equal('7?0');
        expect(fields[14 + 19 * 6 + 1]).to.equal('7?19');
        // more than 20: the right direction pages in the list
        expect(fields[9]).to.equal('bSubNext');
        expect(fields[10]).to.not.equal('>');
        page.goRight(true);
        await new Promise(resolve => setImmediate(resolve));
        expect(went).to.deep.equal([]);
        expect(sent.at(-1)?.split('~')[15]).to.equal('7?20');
        expect(drops()).to.equal(0);
    });
});
