import { expect } from 'chai';
import { PageItem } from './pageItem';
import { Dataitem } from '../controller/data-item';
import type { NSPanel } from '../types/NSPanel';

const KITCHEN = 'alexa2.0.Echo-Devices.G000AAA';
const LIVING = { id: 'alexa2.0.Echo-Devices.G000BBB', name: 'Living room' };

/** media page as far as the items below touch it */
type FakeMedia = {
    card: string;
    name: string;
    moveMusic: boolean;
    updates: number;
    currentItem: { ident: string };
    items: { ident: string }[];
    isPlaying: () => Promise<boolean>;
    update: () => Promise<void>;
    updateCurrentPlayer: () => Promise<void>;
};

/**
 * Media page holding the switch, playing on the kitchen Echo.
 *
 * @param moveMusic start value of the switch
 * @returns the page
 */
function makePage(moveMusic: boolean): FakeMedia {
    const page: FakeMedia = {
        card: 'cardMedia',
        name: 'media',
        moveMusic,
        updates: 0,
        currentItem: { ident: KITCHEN },
        items: [{ ident: KITCHEN }],
        isPlaying: async (): Promise<boolean> => true,
        update: async (): Promise<void> => {
            page.updates++;
        },
        updateCurrentPlayer: async (): Promise<void> => undefined,
    };
    return page;
}

const noop = (): void => undefined;
const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };

/**
 * The toolbar item `alexa-move-music` as getAlexa.ts builds it, without constructor.
 *
 * @param parent media page
 * @returns the item
 */
function makeToggle(parent: FakeMedia): PageItem {
    const controller = { statesControler: { activateTrigger: async (): Promise<void> => undefined } };
    const adapter: unknown = { log, controller };
    const c = (v: string): Dataitem => new Dataitem(adapter, { type: 'const', constVal: v }, {} as never, {} as never);
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'toggle',
        log,
        config: {},
        adapter,
        library: { getTranslation: (k: string): string => k },
        parent,
        isEnabled: async (): Promise<boolean> => true,
        dataItems: {
            type: 'button',
            role: 'alexa-move-music',
            data: {
                icon: {
                    true: { value: c('music-note'), color: c('#00ff00') },
                    false: { value: c('music-note-off'), color: c('#ff0000') },
                },
            },
        },
    });
    return item;
}

/**
 * The speaker list of the same page, without constructor.
 *
 * @param parent media page
 * @returns the item, its entry and the text commands written
 */
function makeSpeakerList(parent: FakeMedia): {
    item: PageItem;
    entry: NSPanel.PageItemDataItems;
    commands: { id: string; val: unknown }[];
} {
    const commands: { id: string; val: unknown }[] = [];
    const entry = {
        type: 'input_sel',
        role: 'alexa-speaker',
        data: {
            entityInSel: {
                value: { options: { dp: `${KITCHEN}.Info.name` } },
                set: { options: { dp: `${KITCHEN}.Player.controlPlay` } },
            },
        },
    } as unknown as NSPanel.PageItemDataItems;
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'speaker',
        log,
        adapter: {
            setForeignStateAsync: async (id: string, val: unknown): Promise<void> => {
                commands.push({ id, val });
            },
        },
        parent,
        tempData: [{ id: KITCHEN, name: 'Kitchen' }, LIVING],
        GeneratePopup: async (): Promise<null> => null,
        sendToPanel: noop,
    });
    return { item, entry, commands };
}

describe('lib/pages/pageItem - alexa2 toolbar item "move the music along"', () => {
    it('shows the switch of the page: on icon/color for true, off icon/color for false', async () => {
        const on = await makeToggle(makePage(true)).getPageItemPayload();
        expect(on.split('~')).to.include('1');
        const off = await makeToggle(makePage(false)).getPageItemPayload();
        expect(off.split('~')).to.include('0');
        expect(on).to.not.equal(off);
    });

    it('a tap switches the value in memory and draws the page again at once', async () => {
        const page = makePage(true);
        const toggle = makeToggle(page);
        await toggle.onCommand('button', '');
        expect(page.moveMusic).to.equal(false);
        expect(page.updates).to.equal(1);
        expect((await toggle.getPageItemPayload()).split('~')).to.include('0');
        await toggle.onCommand('button', '');
        expect(page.moveMusic).to.equal(true);
        expect(page.updates).to.equal(2);
    });

    it('the speaker list of the page follows the switched value', async () => {
        const page = makePage(true);
        const toggle = makeToggle(page);
        const moved = makeSpeakerList(page);
        await moved.item.setListCommand(moved.entry, '1');
        expect(moved.commands).to.deep.equal([
            { id: `${KITCHEN}.Commands.textCommand`, val: 'Schiebe Musik auf Living room' },
        ]);

        await toggle.onCommand('button', '');
        const kept = makeSpeakerList(page);
        await kept.item.setListCommand(kept.entry, '1');
        expect(kept.commands).to.deep.equal([]);

        await toggle.onCommand('button', '');
        const again = makeSpeakerList(page);
        await again.item.setListCommand(again.entry, '1');
        expect(again.commands).to.have.length(1);
    });
});
