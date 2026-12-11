/**
 * The headline of an admin page (`AdminConfiguration.createPagesFromConfig`): like the heading of a script page
 * (`ConfigManager.getFieldAsDataItemConfig`) the id of an existing state is read from the state, anything else
 * is fixed text, an empty headline takes the fallback of the card. Page links pass their own headline or the one
 * of the target through.
 */
import { expect } from 'chai';
import type * as ShareConfig from '../types/adminShareConfig';
import type { PageBase } from '../types/pages';
import { AdminConfiguration } from './admin';

const topic = 'nspanel/test';
const STATE = '0_userdata.0.Headline';

/**
 * Adapter stub with one string state `STATE`.
 *
 * @param pageConfig Admin page entries.
 * @returns An object usable as adapter for AdminConfiguration.
 */
function fakeAdapter(pageConfig: unknown[]): any {
    const noop = (): void => undefined;
    const objects: Record<string, ioBroker.Object> = {
        [STATE]: {
            _id: STATE,
            type: 'state',
            common: { name: 'Headline', type: 'string', role: 'text', read: true, write: true },
            native: {},
        },
        '0_userdata.0.Folder': { _id: '0_userdata.0.Folder', type: 'folder', common: { name: 'Folder' }, native: {} },
    };
    return {
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        library: {},
        config: { pageConfig, adminOverridesScriptPages: false },
        getForeignObjectAsync: async (id: string): Promise<ioBroker.Object | null> =>
            Promise.resolve(objects[id] ?? null),
        setInterval: (): undefined => undefined,
        clearInterval: (): undefined => undefined,
    };
}

/**
 * Builds the admin pages of the entries for the test panel.
 *
 * @param entries Admin entries without navigation assignment.
 * @returns The pages of the panel.
 */
async function build(entries: object[]): Promise<PageBase[]> {
    const pageConfig = entries.map(e => ({ ...e, navigationAssignment: [{ topic, navigation: {} }] }));
    const option: any = { name: 'test', topic, pages: [], navigation: [] };
    await new AdminConfiguration(fakeAdapter(pageConfig)).processentrys(option);
    return option.pages;
}

/**
 * The headline data item of the page.
 *
 * @param pages Built pages.
 * @param id Id of the page.
 * @returns The headline options.
 */
function headlineOf(pages: PageBase[], id: string): unknown {
    const page = pages.find(p => p.uniqueID === id);
    expect(page, `page ${id}`).to.not.equal(undefined);
    const data = page?.config?.data as { headline?: unknown } | undefined;
    return data?.headline;
}

/** one admin entry per card that takes its headline as data item, fallback = text of an empty headline */
const cards: { card: string; extra: Record<string, unknown>; fallback: (uniqueName: string) => string }[] = [
    { card: 'cardGrid', extra: { pageItems: [] }, fallback: n => n },
    { card: 'cardGrid2', extra: { pageItems: [] }, fallback: n => n },
    { card: 'cardGrid3', extra: { pageItems: [] }, fallback: n => n },
    { card: 'cardEntities', extra: { pageItems: [] }, fallback: n => n },
    { card: 'cardSchedule', extra: { pageItems: [] }, fallback: n => n },
    { card: 'cardAlarm', extra: { alarmType: 'unlock' }, fallback: () => 'Unlock' },
    { card: 'cardQR', extra: { selType: 0, ssidUrlTel: 'https://example.com' }, fallback: () => 'Page QR' },
    { card: 'cardTrash', extra: { countItems: 6, items: [] }, fallback: () => 'Trash' },
    { card: 'cardTrash', extra: { countItems: 3, items: [] }, fallback: () => 'Trash' },
    { card: 'cardChart', extra: { selChartType: 'cardChart' }, fallback: () => 'Page Chart' },
    { card: 'cardPChart', extra: {}, fallback: () => 'Page PChart' },
    { card: 'cardPower', extra: {}, fallback: n => n },
];

describe('lib/configuration - headline of an admin page: text or state', () => {
    for (const { card, extra, fallback } of cards) {
        const label = `${card}${typeof extra.countItems === 'number' ? ` (${extra.countItems} items)` : ''}`;

        it(`${label}: the id of an existing state is read from the state`, async () => {
            const pages = await build([{ card, uniqueName: 'p', headline: STATE, ...extra }]);
            expect(headlineOf(pages, 'p')).to.deep.equal({ type: 'state', dp: STATE });
        });

        it(`${label}: text, an id without state or of no state stays text, empty takes the fallback`, async () => {
            const pages = await build([
                { card, uniqueName: 'text', headline: 'Wohnzimmer', ...extra },
                { card, uniqueName: 'missing', headline: '0_userdata.0.Missing', ...extra },
                { card, uniqueName: 'folder', headline: '0_userdata.0.Folder', ...extra },
                { card, uniqueName: 'empty', headline: '', ...extra },
            ]);
            expect(headlineOf(pages, 'text')).to.deep.equal({ type: 'const', constVal: 'Wohnzimmer' });
            expect(headlineOf(pages, 'missing')).to.deep.equal({ type: 'const', constVal: '0_userdata.0.Missing' });
            expect(headlineOf(pages, 'folder')).to.deep.equal({ type: 'const', constVal: '0_userdata.0.Folder' });
            expect(headlineOf(pages, 'empty')).to.deep.equal({ type: 'const', constVal: fallback('empty') });
        });
    }

    it('page link: an own state headline, else the state headline of the target', async () => {
        const target: ShareConfig.MenuEntry = {
            card: 'cardGrid',
            uniqueName: 'target',
            headline: STATE,
            pageItems: [],
        };
        const pages = await build([
            target,
            { card: 'pageLink', uniqueName: 'inherits', headline: '', target: 'target' },
            { card: 'pageLink', uniqueName: 'own', headline: STATE, target: 'textTarget' },
            { card: 'pageLink', uniqueName: 'ownText', headline: 'Eigener Text', target: 'target' },
            { card: 'cardGrid', uniqueName: 'textTarget', headline: 'Text', pageItems: [] },
        ]);
        expect(headlineOf(pages, 'target')).to.deep.equal({ type: 'state', dp: STATE });
        expect(headlineOf(pages, 'inherits')).to.deep.equal({ type: 'state', dp: STATE });
        expect(headlineOf(pages, 'own')).to.deep.equal({ type: 'state', dp: STATE });
        expect(headlineOf(pages, 'ownText')).to.deep.equal({ type: 'const', constVal: 'Eigener Text' });
    });
});

describe('lib/configuration - font of the headline of an admin page', () => {
    /**
     * @param pages Built pages.
     * @param id Id of the page.
     * @returns The headline font of the page.
     */
    const fontOf = (pages: PageBase[], id: string): unknown => pages.find(p => p.uniqueID === id)?.headlineFont;

    for (const { card, extra } of cards) {
        const label = `${card}${typeof extra.countItems === 'number' ? ` (${extra.countItems} items)` : ''}`;
        it(`${label}: the chosen font goes to the page, none or an invalid value stays unset`, async () => {
            const pages = await build([
                { card, uniqueName: 'icons', headline: 'A', headlineFont: 1, ...extra },
                { card, uniqueName: 'all', headline: 'A', headlineFont: 2, ...extra },
                { card, uniqueName: 'standard', headline: 'A', ...extra },
                { card, uniqueName: 'invalid', headline: 'A', headlineFont: 3, ...extra },
            ]);
            expect(fontOf(pages, 'icons')).to.equal(1);
            expect(fontOf(pages, 'all')).to.equal(2);
            expect(fontOf(pages, 'standard')).to.equal(undefined);
            expect(fontOf(pages, 'invalid')).to.equal(undefined);
        });
    }

    it('page link: an own font, else the font of the target', async () => {
        const pages = await build([
            { card: 'cardGrid', uniqueName: 'target', headline: 'T', headlineFont: 1, pageItems: [] },
            { card: 'pageLink', uniqueName: 'inherits', headline: '', target: 'target' },
            { card: 'pageLink', uniqueName: 'own', headline: '', target: 'target', headlineFont: 2 },
            { card: 'cardGrid', uniqueName: 'plain', headline: 'P', pageItems: [] },
            { card: 'pageLink', uniqueName: 'plainLink', headline: '', target: 'plain' },
        ]);
        expect(fontOf(pages, 'target')).to.equal(1);
        expect(fontOf(pages, 'inherits')).to.equal(1);
        expect(fontOf(pages, 'own')).to.equal(2);
        expect(fontOf(pages, 'plain')).to.equal(undefined);
        expect(fontOf(pages, 'plainLink')).to.equal(undefined);
    });
});
