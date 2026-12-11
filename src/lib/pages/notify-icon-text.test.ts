/**
 * `${icon:<name>}` in popup notifications (popupNotify without/with small icon, popupNotify3): resolved once when an
 * entry is set; a field whose font draws no icons on the model loses the icon and the log gets a warning.
 */
import { expect } from 'chai';
import sinon from 'sinon';
import { Icons } from '../const/icon_mapping';
import { Page } from '../classes/Page';
import { PagePopup } from './pagePopup';
import {
    fontDrawsIcons,
    notifyFieldFont,
    POPUP_NOTIFY3_BUTTON_FONTS,
    POPUP_NOTIFY_FONTS,
    resolveNotifyIcons,
} from './notify-icon-text';
import type { PagePopupDataDetails } from '../types/pages';
import type { NSpanelModel } from '../types/types';

const WATER = Icons.iconMap.get('water') ?? '';
const HOME = Icons.iconMap.get('home') ?? '';

/**
 * @param extra fields of the entry
 * @returns an entry with an icon expression in every text field
 */
function entry(extra: Partial<PagePopupDataDetails> = {}): PagePopupDataDetails {
    return {
        id: 'n1',
        priority: 50,
        type: 'information',
        headline: 'H ${icon:water}',
        text: 'T ${icon:water}',
        buttonLeft: 'L ${icon:home}',
        buttonMid: 'M ${icon:home}',
        buttonRight: 'R ${icon:home}',
        ...extra,
    };
}

describe('lib/pages/notify-icon-text - fonts', () => {
    it('table of the fixed fonts (HMI 6.4.0)', () => {
        expect(POPUP_NOTIFY_FONTS).to.deep.equal({
            eu: { headline: 2, button: 2 },
            'us-l': { headline: 1, button: 1 },
            'us-p': { headline: 2, button: 2 },
        });
        expect(POPUP_NOTIFY3_BUTTON_FONTS).to.deep.equal({ eu: 4, 'us-l': 4, 'us-p': 3 });
    });

    it('fonts 1, 3, 4 draw icons, 0, 2, 5, 8 do not', () => {
        expect([0, 1, 2, 3, 4, 5, 8].filter(fontDrawsIcons)).to.deep.equal([1, 3, 4]);
    });

    it('popupNotify: headline by model or chosen font, buttons by model, text = textSize, none = 0', () => {
        const cases: [NSpanelModel, number, number][] = [
            ['eu', 2, 2],
            ['us-l', 1, 1],
            ['us-p', 2, 2],
            ['web-l', 2, 2],
            ['web-p', 2, 2],
        ];
        for (const [model, headline, button] of cases) {
            expect(notifyFieldFont('headline', entry(), model, false), model).to.equal(headline);
            expect(notifyFieldFont('buttonMid', entry(), model, false), model).to.equal(button);
            expect(notifyFieldFont('headline', entry({ headlineFont: 1 }), model, false)).to.equal(1);
            expect(notifyFieldFont('headline', entry({ headlineFont: 2 }), model, false)).to.equal(2);
        }
        expect(notifyFieldFont('text', entry(), 'eu', false)).to.equal(0);
        expect(notifyFieldFont('text', entry({ textSize: '' }), 'eu', false)).to.equal(0);
        expect(notifyFieldFont('text', entry({ textSize: '3' }), 'eu', false)).to.equal(3);
        expect(notifyFieldFont('text', entry({ textSize: '7' }), 'eu', false)).to.equal(3);
        expect(notifyFieldFont('text', entry({ textSize: '2' }), 'eu', false)).to.equal(2);
    });

    it('popupNotify3: text by textSize (none = 3), buttons 4 / us-p 3, headline and middle button not shown', () => {
        expect(notifyFieldFont('text', entry(), 'eu', true)).to.equal(3);
        expect(notifyFieldFont('text', entry({ textSize: '1' }), 'eu', true)).to.equal(2);
        expect(notifyFieldFont('buttonLeft', entry(), 'eu', true)).to.equal(4);
        expect(notifyFieldFont('buttonRight', entry(), 'us-l', true)).to.equal(4);
        expect(notifyFieldFont('buttonRight', entry(), 'us-p', true)).to.equal(3);
        expect(notifyFieldFont('buttonRight', entry(), 'web-p', true)).to.equal(3);
        expect(notifyFieldFont('headline', entry(), 'eu', true)).to.equal(undefined);
        expect(notifyFieldFont('buttonMid', entry(), 'eu', true)).to.equal(undefined);
    });
});

describe('lib/pages/notify-icon-text - resolveNotifyIcons', () => {
    it('eu / us-p / web: headline, buttons and a text without textSize lose the icon', () => {
        for (const model of ['eu', 'us-p', 'web-l', 'web-p'] as const) {
            const { details, removed } = resolveNotifyIcons(entry(), model, false);
            expect(details, model).to.deep.include({
                headline: 'H ',
                text: 'T ',
                buttonLeft: 'L ',
                buttonMid: 'M ',
                buttonRight: 'R ',
            });
            expect(removed.map(r => [r.field, r.font, r.names])).to.deep.equal([
                ['headline', 2, ['water']],
                ['text', 0, ['water']],
                ['buttonLeft', 2, ['home']],
                ['buttonMid', 2, ['home']],
                ['buttonRight', 2, ['home']],
            ]);
        }
    });

    it('us-l: headline and buttons (font 1) keep the icon, the text with textSize 3 too', () => {
        const { details, removed } = resolveNotifyIcons(entry({ textSize: '3' }), 'us-l', false);
        expect(details).to.deep.include({
            headline: `H ${WATER}`,
            text: `T ${WATER}`,
            buttonLeft: `L ${HOME}`,
            buttonMid: `M ${HOME}`,
            buttonRight: `R ${HOME}`,
        });
        expect(removed).to.deep.equal([]);
    });

    it('the chosen headline font decides: 1 keeps the icon on eu, 2 removes it on us-l', () => {
        expect(resolveNotifyIcons(entry({ headlineFont: 1 }), 'eu', false).details.headline).to.equal(`H ${WATER}`);
        const allChars = resolveNotifyIcons(entry({ headlineFont: 2 }), 'us-l', false);
        expect(allChars.details.headline).to.equal('H ');
        expect(allChars.removed[0]).to.deep.equal({ field: 'headline', font: 2, names: ['water'] });
    });

    it('popupNotify3: text font 3 and button fonts keep the icons, font 0 of the text removes it', () => {
        expect(resolveNotifyIcons(entry(), 'eu', true).removed).to.deep.equal([]);
        expect(resolveNotifyIcons(entry(), 'us-p', true).details.buttonLeft).to.equal(`L ${HOME}`);
        const small = resolveNotifyIcons(entry({ textSize: '0' }), 'eu', true);
        expect(small.details.text).to.equal('T ');
        expect(small.removed).to.deep.equal([{ field: 'text', font: 0, names: ['water'] }]);
    });

    it('unknown names, typed icon characters and the icon field stay untouched', () => {
        const details = entry({
            headline: `x ${WATER} \${icon:nope}`,
            text: 'plain',
            icon: 'water',
            buttonLeft: undefined,
        });
        const result = resolveNotifyIcons(details, 'eu', false);
        expect(result.details).to.deep.include({ headline: `x ${WATER} \${icon:nope}`, text: 'plain', icon: 'water' });
        expect(result.details.buttonLeft).to.equal(undefined);
        expect(result.removed.map(r => r.field)).to.deep.equal(['buttonMid', 'buttonRight']);
        // the input is not changed
        expect(details.buttonMid).to.equal('M ${icon:home}');
    });
});

describe('lib/pages/pagePopup - icons when an entry is set', () => {
    afterEach(() => sinon.restore());

    /**
     * A PagePopup without constructor; the details state returns `value`.
     *
     * @param model panel model
     * @param value the entry (or entries) of the state
     * @returns the page and its warnings
     */
    function popup(model: NSpanelModel, value: unknown): { page: any; warns: string[] } {
        const warns: string[] = [];
        const page: any = Object.create(PagePopup.prototype);
        Object.assign(page, {
            detailsArray: [],
            step: 0,
            log: { debug: (): void => undefined, warn: (m: string): void => void warns.push(m) },
            adapter: { clearTimeout: (): void => undefined },
            basePanel: {
                name: 'kitchen',
                isVirtual: false,
                webExtensionsAllowed: false,
                info: { nspanel: { model, displayVersion: '6.4.0' } },
            },
            items: {
                data: {
                    details: {
                        options: { dp: 'kitchen/cmd/popupNotificationCustom' },
                        getObject: async (): Promise<unknown> => Promise.resolve(value),
                    },
                },
            },
            debouceUpdate: (): void => undefined,
        });
        return { page, warns };
    }

    it('eu: replaced where the font has icons, removed with one warning per field elsewhere', async () => {
        const { page, warns } = popup('eu', entry({ textSize: '3' }));
        await page.onStateTrigger('kitchen/cmd/popupNotificationCustom');
        const stored: PagePopupDataDetails = page.detailsArray[0];
        expect(stored).to.deep.include({ headline: 'H ', text: `T ${WATER}`, buttonLeft: 'L ' });
        expect(warns).to.have.length(4);
        expect(warns[0]).to.include('kitchen').and.include('headline').and.include('${icon:water}');
        expect(warns.join('\n')).to.not.include('field text');
        // drawing again does not warn again
        await page.onStateTrigger('kitchen/cmd/other');
        expect(warns).to.have.length(4);
    });

    it('us-l: no warning, every icon replaced', async () => {
        const { page, warns } = popup('us-l', entry({ textSize: '1' }));
        await page.onStateTrigger('kitchen/cmd/popupNotificationCustom');
        expect(page.detailsArray[0]).to.deep.include({ headline: `H ${WATER}`, buttonRight: `R ${HOME}` });
        expect(warns).to.deep.equal([]);
    });

    it('a large-icon entry goes to popupNotify3: no headline warning, buttons keep the icons', async () => {
        const { page, warns } = popup('us-p', entry({ largeIcon: true, icon: 'water' }));
        await page.onStateTrigger('kitchen/cmd/popupNotificationCustom');
        expect(page.detailsArray[0]).to.deep.include({ headline: `H ${WATER}`, buttonLeft: `L ${HOME}` });
        expect(warns).to.deep.equal([]);
    });

    it('the headline of the classic popup gets the font suffix only with a chosen font', async () => {
        sinon.stub(Page.prototype, 'update').resolves();
        for (const [font, expected] of [
            [1, `H ${WATER}¬1`],
            [undefined, 'H '],
        ] as const) {
            const sent: string[] = [];
            const { page } = popup('eu', entry({ headlineFont: font }));
            await page.onStateTrigger('kitchen/cmd/popupNotificationCustom');
            Object.assign(page, {
                id: '1',
                visibility: true,
                library: { getTranslation: (s: string): string => s },
                sendToPanel: (payload: string): void => void sent.push(payload),
            });
            Object.assign(page.basePanel, { lastCard: 'popupNotify', timeout: 15, isBuzzerAllowed: false });
            await page.update();
            expect(sent).to.have.length(1);
            expect(sent[0].split('~')[2]).to.equal(expected);
        }
    });
});
