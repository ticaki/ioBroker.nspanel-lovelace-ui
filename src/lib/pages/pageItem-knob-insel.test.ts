import { expect } from 'chai';
import { BaseTriggeredPage } from '../classes/baseClassPage';
import { Page } from '../classes/Page';
import { Dataitem } from '../controller/data-item';
import {
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_SELECT_FIELD_COUNT,
    knobPartKey,
    parseKnobSelectPart,
    type KnobSelectPart,
} from '../types/knob';
import { PageItem } from './pageItem';

/** what the fake states of an item hold; a test changes them between two calls */
interface Source {
    /** entries of the list from the states of the item (`getListFromStates`), undefined = the plain value list */
    list?: string[];
    /** the current value of the list from the states */
    value?: string;
    /** what the entries write, same order as `list` */
    states?: string[];
    /** the plain value list, separated by `?` */
    valueList: string;
    /** numeric value of the selection */
    selected: number;
}

interface Harness {
    item: PageItem;
    source: Source;
    /** everything handed to the queue */
    sent: string[];
    /** calls of PanelSend.dropWaitingParts('select') */
    drops: () => number;
    /** what the selection wrote */
    written: unknown[];
}

const playlist = (n: number): string => `Die schönsten Hörspiele für Kinder ${n + 1}`;

/**
 * A selection item without constructor.
 *
 * @param model the panel model
 * @param source its states
 * @param type type of the item
 * @returns the item and what it did
 */
function inSelItem(model: string, source: Source, type: 'input_sel' | 'light' = 'input_sel'): Harness {
    const noop = (): void => undefined;
    const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
    const controller = { statesControler: { activateTrigger: async (): Promise<void> => undefined } };
    const adapter: unknown = { log, controller, config: {} };
    const sent: string[] = [];
    const written: unknown[] = [];
    let drops = 0;
    const c = (v: string | number): Dataitem =>
        new Dataitem(adapter, { type: 'const', constVal: v }, {} as never, {} as never);
    const basePanel = {
        isOnline: true,
        overrideLightPopup: false,
        info: { nspanel: { model } },
        panelSend: {
            addMessage: (payload: string): void => void sent.push(payload),
            dropWaitingParts: (kind?: string): void => {
                if (kind === 'select') {
                    drops++;
                }
            },
        },
    };
    const item = Object.create(PageItem.prototype) as PageItem;
    const selection = {
        getNumber: async (): Promise<number> => Promise.resolve(source.selected),
        getBoolean: async (): Promise<boolean> => Promise.resolve(true),
        getString: async (): Promise<string> => Promise.resolve(String(source.selected)),
        getState: async (): Promise<{ val: number }> => Promise.resolve({ val: source.selected }),
        writeable: true,
        common: { type: 'string' },
        type: 'number',
        options: {},
        setState: async (value: unknown): Promise<void> => {
            written.push(value);
            return Promise.resolve();
        },
    };
    Object.assign(item, {
        id: '12?4',
        name: 'item',
        log,
        config: { role: '' },
        adapter,
        basePanel,
        filterDuplicateMessages: true,
        lastMessage: '',
        sendToPanel: (payload: string): void => void sent.push(payload),
        library: { getTranslation: (k: string): string => k },
        parent: { card: 'cardEntities', basePanel, sleep: true, getVisibility: (): boolean => true },
        isEnabled: async (): Promise<boolean> => true,
        getListFromStates: async (): Promise<{ list?: string[]; value?: string; states?: string[] }> =>
            Promise.resolve(source.list ? { list: [...source.list], value: source.value, states: source.states } : {}),
        dataItems: {
            type,
            role: '',
            data: {
                entity1: { value: c(1) },
                entityInSel: { value: selection },
                valueList: {
                    getObject: async (): Promise<null> => Promise.resolve(null),
                    getString: async (): Promise<string> => Promise.resolve(source.valueList),
                },
                text: { true: c('a'), false: undefined },
                headline: c('Playlist'),
            },
        },
    });
    return { item, source, sent, drops: () => drops, written };
}

/**
 * @param payloads messages
 * @returns what they say, read like the knob reads them
 */
function parts(payloads: string[]): KnobSelectPart[] {
    return payloads.map(payload => parseKnobSelectPart(payload.split('~')));
}

const LONG = Array.from({ length: 60 }, (_unused, n) => playlist(n));

describe('lib/pages/pageItem - selection popup of a knob', () => {
    it('all 48 entries on one line in several messages, the part with the active entry first', async () => {
        const { item, drops } = inSelItem('knob', { valueList: LONG.join('?'), selected: 30 });
        const popup = await item.generatePopupMessages('popupInSel', true);
        expect(popup?.parts).to.equal(true);
        const messages = popup?.messages ?? [];
        expect(messages.map(knobPartKey)).to.deep.equal(['select 12?4 22', 'select 12?4 0', 'select 12?4 44']);
        for (const payload of messages) {
            const fields = payload.split('~');
            expect(fields.length - 1).to.equal(KNOB_SELECT_FIELD_COUNT);
            expect(Buffer.byteLength(payload, 'utf8')).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            expect(payload).to.not.match(/[\r\n]/);
            expect(fields.slice(0, 6)).to.deep.equal([
                'entityUpdateDetail2',
                '12?4',
                '',
                fields[3],
                'Playlist',
                playlist(30),
            ]);
            expect(fields[3]).to.match(/^\d+$/);
            expect(fields[7]).to.equal('30');
            expect(fields[8]).to.match(/^(0|22|44)\?48$/);
        }
        const all = parts(messages);
        expect(all.every(part => part.valid && part.total === 48 && part.active === 30)).to.equal(true);
        const texts = all
            .flatMap(part => part.entries)
            .sort((a, b) => a.index - b.index)
            .map(entry => entry.text);
        // nothing is cut at 900 characters, nothing is shortened: the first 48 entries of the list as they are
        expect(texts).to.deep.equal(LONG.slice(0, 48));
        expect(drops()).to.equal(1);
    });

    it('the list of the states: the active entry is the one with the current value', async () => {
        const { item } = inSelItem('knob', {
            list: ['Küche', 'Wohn_zimmer', 'Schlafzimmer Echo Show', 'Bad?', 'Terrasse und Garten'],
            value: 'Schlafzimmer Echo Show',
            valueList: '',
            selected: 0,
        });
        const popup = await item.generatePopupMessages('popupInSel', true);
        expect(popup?.messages).to.have.length(1);
        const fields = (popup?.messages[0] ?? '').split('~');
        expect(fields.slice(5)).to.deep.equal([
            'Schlafzimmer Echo Show',
            'Küche?Wohn zimmer?Schlafzimmer Echo Show?Bad?Terrasse und Garten',
            '2',
            '0?5',
        ]);
    });

    it('a value that is no entry: no entry is active, the value stands as text', async () => {
        const { item } = inSelItem('knob', { list: ['a', 'b'], value: 'other', valueList: '', selected: 1 });
        const popup = await item.generatePopupMessages('popupInSel', true);
        expect((popup?.messages[0] ?? '').split('~').slice(5)).to.deep.equal(['other', 'a?b', '', '0?2']);

        const plain = inSelItem('knob', { valueList: 'a?b', selected: 7 });
        const second = await plain.item.generatePopupMessages('popupInSel', true);
        expect((second?.messages[0] ?? '').split('~').slice(6)).to.deep.equal(['a?b', '', '0?2']);
    });

    it('an update sends only what changed; the popup opened again gets everything', async () => {
        const { item, source, drops } = inSelItem('knob', {
            list: LONG.slice(0, 48),
            value: playlist(30),
            valueList: '',
            selected: 0,
        });
        const open = await item.generatePopupMessages('popupInSel', true);
        expect(open?.messages).to.have.length(3);

        // nothing changed
        expect(await item.generatePopupMessages('popupInSel', false)).to.deep.equal({ messages: [], parts: true });

        // one entry of the last part got another text
        source.list = [...LONG.slice(0, 47), 'Neu'];
        let update = await item.generatePopupMessages('popupInSel', false);
        expect(update?.messages.map(knobPartKey)).to.deep.equal(['select 12?4 44']);
        expect(drops()).to.equal(1);

        // another entry is active: field 7 stands in every part, the part with the active entry goes first
        source.value = playlist(2);
        update = await item.generatePopupMessages('popupInSel', false);
        expect(update?.messages.map(knobPartKey)).to.deep.equal(['select 12?4 0', 'select 12?4 22', 'select 12?4 44']);
        expect(parts(update?.messages ?? []).every(part => part.active === 2)).to.equal(true);
        expect(drops()).to.equal(1);

        // the number of entries changed: the waiting parts are dropped, all parts go out
        source.list = LONG.slice(0, 40);
        update = await item.generatePopupMessages('popupInSel', false);
        expect(parts(update?.messages ?? []).map(part => [part.first, part.total])).to.deep.equal([
            [0, 40],
            [22, 40],
        ]);
        expect(drops()).to.equal(2);

        // opened again without any change
        const again = await item.generatePopupMessages('popupInSel', true);
        expect(again?.messages).to.deep.equal(update?.messages);
        expect(drops()).to.equal(3);
    });

    it('the scenes of a lamp open the same popup', async () => {
        const { item } = inSelItem('knob', { valueList: 'Lesen?Kino?Hell', selected: 1 }, 'light');
        const popup = await item.generatePopupMessages('popupInSel', true);
        expect((popup?.messages[0] ?? '').split('~').slice(5)).to.deep.equal(['Kino', 'Lesen?Kino?Hell', '1', '0?3']);
    });

    it('the popup of a lamp with scenes offers them (field 11), like on every other model', async () => {
        for (const model of ['knob', 'eu']) {
            const { item } = inSelItem(model, { valueList: 'Lesen?Kino?Hell', selected: 1 }, 'light');
            const fields = ((await item.GeneratePopup('popupLight')) ?? '').split('~');
            expect(fields[0], model).to.equal('entityUpdateDetail');
            expect(fields[11], model).to.equal('enable');
        }
    });

    it('mode-insel carries the number in the whole list', async () => {
        const states = LONG.map((_text, n) => `key${n}`);
        const fromStates = inSelItem('knob', { list: LONG, value: playlist(0), states, valueList: '', selected: 0 });
        await fromStates.item.generatePopupMessages('popupInSel', true);
        expect(await fromStates.item.onCommand('mode-insel', '30')).to.equal(true);
        expect(await fromStates.item.onCommand('mode-insel', '47')).to.equal(true);
        expect(fromStates.written).to.deep.equal(['key30', 'key47']);

        const plain = inSelItem('knob', { valueList: LONG.join('?'), selected: 0 });
        await plain.item.generatePopupMessages('popupInSel', true);
        expect(await plain.item.onCommand('mode-insel', '30')).to.equal(true);
        expect(plain.written).to.deep.equal(['30']);
    });

    it('a change of the states while the popup is open sends the changed parts, nothing without a change', async () => {
        const { item, source, sent } = inSelItem('knob', { valueList: LONG.join('?'), selected: 30 });
        await item.generatePopupMessages('popupInSel', true);
        await item['onStateTrigger']();
        expect(sent).to.deep.equal([]);
        source.selected = 31;
        await item['onStateTrigger']();
        expect(sent.map(knobPartKey)).to.deep.equal(['select 12?4 22', 'select 12?4 0', 'select 12?4 44']);
    });
});

describe('lib/pages/pageItem - selection popup of the other models stays as it is', () => {
    for (const model of ['eu', 'us-p', 'web-p']) {
        it(`${model}: one message with six fields, entries wrapped, cut at 48 entries and 900 characters`, async () => {
            const { item, drops, source } = inSelItem(model, { valueList: LONG.join('?'), selected: 30 });
            const popup = await item.generatePopupMessages('popupInSel', true);
            expect(popup?.parts).to.equal(false);
            expect(popup?.messages).to.have.length(1);
            let payload = popup?.messages[0] ?? '';
            expect(payload).to.equal(await item.GeneratePopup('popupInSel'));
            let fields = payload.split('~');
            expect(fields).to.have.length(7);
            expect(fields.slice(0, 3)).to.deep.equal(['entityUpdateDetail2', '12?4', '']);
            expect(fields[4]).to.equal('Playlist');
            expect(fields[5]).to.equal('Die\r\nschönsten...');
            expect(fields[6]).to.equal(new Array<string>(48).fill('Die\r\nschönsten...').join('?'));
            expect(knobPartKey(payload)).to.equal(undefined);

            source.valueList = LONG.map((_text, n) => `abcdefghijkl abcdefghijkl ${n}`).join('?');
            payload = (await item.generatePopupMessages('popupInSel', false))?.messages[0] ?? '';
            fields = payload.split('~');
            expect(fields).to.have.length(7);
            expect(fields[6]).to.have.length(900);
            expect(fields[6].startsWith('abcdefghijkl\r\nabcdefghi...?abcdefghijkl\r\nabcdefghi...?')).to.equal(true);
            expect(drops()).to.equal(0);
        });

        it(`${model}: the list of the states in one message, no fields 7 and 8`, async () => {
            const { item, sent } = inSelItem(model, {
                list: ['Küche', 'Wohnzimmer', 'Schlafzimmer Echo Show'],
                value: 'Schlafzimmer Echo Show',
                valueList: '',
                selected: 0,
            });
            const popup = await item.generatePopupMessages('popupInSel', true);
            expect(popup).to.deep.equal({
                parts: false,
                messages: [
                    `entityUpdateDetail2~12?4~~${(popup?.messages[0] ?? '').split('~')[3]}~Playlist~Schlafzimmer\r\nEcho Show~Küche\r\n?Wohnzimmer\r\n?Schlafzimmer\r\nEcho Show`,
                ],
            });
            // every update goes to the filter for the last message as before
            await item['onStateTrigger']();
            expect(sent).to.deep.equal(popup?.messages);
        });
    }
});

describe('lib/classes/Page - the panel asks for the selection popup', () => {
    /**
     * A page with the real onPopupRequest and one item.
     *
     * @param item the item
     * @param sent what the item sends; the page sends to the same place
     * @returns the page
     */
    function pageOf(item: PageItem, sent: string[]): Page {
        const noop = (): void => undefined;
        const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
        const adapter = { unload: false, log, controller: {}, setTimeout: (): number => 1, clearTimeout: noop };
        const panel = {
            name: 'p1',
            friendlyName: 'p1',
            lastCard: 'cardEntities',
            info: item.basePanel.info,
            panelSend: {
                addMessage: (payload: string): void => void sent.push(payload),
                dropWaitingParts: noop,
            },
        };
        const base = new BaseTriggeredPage({ adapter, name: 'page', panel }, 'ignore');
        Object.setPrototypeOf(base, Page.prototype);
        const page = base as unknown as Page;
        Object.assign(page, { card: 'cardEntities', pageItems: [item] });
        return page;
    }

    it('knob: every pageOpenDetail is answered with all parts, the active one first', async () => {
        const { item, sent } = inSelItem('knob', { valueList: LONG.join('?'), selected: 30 });
        const page = pageOf(item, sent);
        await page.onPopupRequest('0', 'popupInSel', undefined, undefined);
        expect(sent.map(knobPartKey)).to.deep.equal(['select 12?4 22', 'select 12?4 0', 'select 12?4 44']);
        expect(page.sleep).to.equal(true);
        expect(page.basePanel.lastCard).to.equal('');
        await page.onPopupRequest('0', 'popupInSel', undefined, undefined);
        expect(sent).to.have.length(6);
        expect(sent.slice(3)).to.deep.equal(sent.slice(0, 3));
    });

    it('eu: one message as before, the same one again is left out by the filter for the last message', async () => {
        const { item, sent } = inSelItem('eu', { valueList: 'a?b', selected: 1 });
        const page = pageOf(item, sent);
        await page.onPopupRequest('0', 'popupInSel', undefined, undefined);
        await page.onPopupRequest('0', 'popupInSel', undefined, undefined);
        expect(sent).to.have.length(1);
        expect(sent[0].split('~').slice(4)).to.deep.equal(['Playlist', 'b\r\n', 'a\r\n?b\r\n']);
    });
});
