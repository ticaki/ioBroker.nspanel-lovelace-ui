/**
 * Font of the page headline chosen in the admin (`headlineFont`): the adapter appends `¬1` / `¬2` to the headline
 * of every card (Page.shortHeadline, used by all entityUpd messages), cut to 39 UTF-8 bytes before; without a
 * choice the headline is sent as before.
 */
import { expect } from 'chai';
import { Page } from './Page';
import { cutToUtf8Bytes, withHeadlineFont } from '../const/headline-font';
import { PageGrid } from '../pages/pageGrid';
import { PageEntities } from '../pages/pageEntities';
import { PageSchedule } from '../pages/pageSchedule';
import { PageThermo } from '../pages/pageThermo';
import { PageThermo2 } from '../pages/pageThermo2';
import { PageMedia } from '../pages/pageMedia';
import { PageAlarm } from '../pages/pageAlarm';
import { PageQR } from '../pages/pageQR';
import { PagePower } from '../pages/pagePower';
import { PageChartBar } from '../pages/pageChartBar';
import { PageChartLine } from '../pages/pageChartLine';
import { PageChartPie } from '../pages/pageChartPie';
import { PageDevice } from '../pages/pageDevice';
import { headlineFontOf, isHeadlineFont } from '../types/adminShareConfig';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';

const ICON = ''; // 3 bytes in UTF-8

/**
 * @param v candidate
 * @returns true if it can stand in for the adapter
 */
function isAdapter(v: unknown): v is NspanelLovelaceUi {
    return typeof v === 'object' && v !== null && 'namespace' in v && 'log' in v;
}

/**
 * @returns a fake adapter with what the page constructor uses
 */
function fakeAdapter(): NspanelLovelaceUi {
    const noop = (): void => undefined;
    const fake = {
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
    if (!isAdapter(fake)) {
        throw new Error('fake adapter incomplete');
    }
    return fake;
}

/**
 * A page built by the constructor of Page.
 *
 * @param headlineFont value of the page config
 * @param model panel model
 * @returns the page
 */
function newPage(headlineFont: unknown, model = 'eu'): any {
    const adapter = fakeAdapter();
    const panel = { name: 'p', friendlyName: 'p', topic: 'nspanel/p', info: { nspanel: { model } } };
    return new Page(
        { card: 'cardGrid', panel: panel as any, id: '1', name: 'grid', adapter } as any,
        { uniqueID: 'grid', alwaysOn: 'none', pageItems: [], config: undefined, headlineFont } as any,
    );
}

describe('lib/const/headline-font', () => {
    it('appends ¬1 / ¬2, unchanged without a font or for an empty text', () => {
        expect(withHeadlineFont('Bad', 1)).to.equal('Bad¬1');
        expect(withHeadlineFont('Bad', 2)).to.equal('Bad¬2');
        expect(withHeadlineFont('Bad', undefined)).to.equal('Bad');
        expect(withHeadlineFont('', 1)).to.equal('');
    });

    it('cuts the text to 39 bytes at a character border, the whole result never exceeds 42 bytes', () => {
        const a39 = 'a'.repeat(39);
        expect(withHeadlineFont(a39, 1)).to.equal(`${a39}¬1`);
        expect(withHeadlineFont(`${a39}b`, 1)).to.equal(`${a39}¬1`);
        // umlaut: 2 bytes - 19 fit (38 bytes), the 20th would need 40
        expect(withHeadlineFont('ä'.repeat(20), 2)).to.equal(`${'ä'.repeat(19)}¬2`);
        // icon: 3 bytes - 13 fit (39 bytes), the 14th would need 42
        const icons = withHeadlineFont(ICON.repeat(14), 1);
        expect(icons).to.equal(`${ICON.repeat(13)}¬1`);
        for (const text of [icons, withHeadlineFont(`x${ICON.repeat(20)}`, 2), withHeadlineFont('€'.repeat(30), 2)]) {
            expect(Buffer.byteLength(text, 'utf8')).to.be.at.most(42);
            expect(text.endsWith('¬1') || text.endsWith('¬2')).to.equal(true);
        }
    });

    it('cutToUtf8Bytes keeps surrogate pairs whole', () => {
        expect(cutToUtf8Bytes('ab😀', 5)).to.equal('ab');
        expect(cutToUtf8Bytes('ab😀', 6)).to.equal('ab😀');
    });

    it('type guard and state/sendTo value of the font', () => {
        expect(isHeadlineFont(1)).to.equal(true);
        expect(isHeadlineFont(2)).to.equal(true);
        expect(isHeadlineFont(0)).to.equal(false);
        expect(isHeadlineFont('1')).to.equal(false);
        expect(headlineFontOf('1')).to.equal(1);
        expect(headlineFontOf(' 2 ')).to.equal(2);
        expect(headlineFontOf(2)).to.equal(2);
        for (const v of ['', 0, 3, '3', null, undefined, 'x', true]) {
            expect(headlineFontOf(v), String(v)).to.equal(undefined);
        }
    });
});

describe('lib/classes/Page - font of the headline', () => {
    it('with a font: suffix behind the shortened headline', () => {
        expect(newPage(1).shortHeadline('Bad')).to.equal('Bad¬1');
        expect(newPage(2).shortHeadline('Bad')).to.equal('Bad¬2');
        // shortened with '...' to the width of the model first (us-p: 13 characters, the dots included)
        expect(newPage(1, 'us-p').shortHeadline('Wohnzimmer oben links')).to.equal('Wohnzimmer...¬1');
        // and to the bytes in front of the suffix (39): the dots are not cut off
        expect(newPage(1).shortHeadline('ä'.repeat(30))).to.equal(`${'ä'.repeat(18)}...¬1`);
    });

    it('without (or with an invalid) font: unchanged', () => {
        expect(newPage(undefined).shortHeadline('Bad')).to.equal('Bad');
        expect(newPage(3).shortHeadline('Bad')).to.equal('Bad');
        expect(newPage('1').shortHeadline('Bad')).to.equal('Bad');
        expect(newPage(undefined, 'us-p').shortHeadline('Wohnzimmer oben links')).to.equal('Wohnzimmer...');
    });

    // every card sends its headline through Page.shortHeadline - none overrides it
    const classes: [string, { prototype: object }][] = [
        ['cardGrid', PageGrid],
        ['cardEntities', PageEntities],
        ['cardSchedule', PageSchedule],
        ['cardThermo', PageThermo],
        ['cardThermo2', PageThermo2],
        ['cardMedia', PageMedia],
        ['cardAlarm', PageAlarm],
        ['cardQR', PageQR],
        ['cardPower', PagePower],
        ['cardChart', PageChartBar],
        ['cardLChart', PageChartLine],
        ['cardPChart', PageChartPie],
        ['cardDevice', PageDevice],
    ];
    for (const [card, cls] of classes) {
        it(`${card}: with a font the suffix, without unchanged`, () => {
            const page: any = Object.create(cls.prototype);
            page.basePanel = { info: { nspanel: { model: 'eu' } } };
            page.headlineFont = 1;
            expect(page.shortHeadline('Küche')).to.equal('Küche¬1');
            page.headlineFont = undefined;
            expect(page.shortHeadline('Küche')).to.equal('Küche');
        });
    }

    // the entityUpd message itself, for the cards whose getMessage needs no more than the message
    const messages: [string, { prototype: object }, Record<string, unknown>][] = [
        ['cardGrid', PageGrid, { headline: 'Küche', navigation: 'nav', options: [] }],
        ['cardQR', PageQR, { headline: 'Küche' }],
        ['cardAlarm', PageAlarm, { headline: 'Küche' }],
        ['cardChart', PageChartBar, { headline: 'Küche' }],
    ];
    for (const [card, cls, message] of messages) {
        it(`${card}: field 1 of entityUpd carries the suffix only with a font`, () => {
            const page: any = Object.create(cls.prototype);
            page.basePanel = { info: { nspanel: { model: 'eu' } } };
            page.headlineFont = 2;
            expect(String(page.getMessage(message)).split('~')[1]).to.equal('Küche¬2');
            page.headlineFont = undefined;
            expect(String(page.getMessage(message)).split('~')[1]).to.equal('Küche');
        });
    }
});
