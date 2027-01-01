import { expect } from 'chai';
import type { PageBase } from '../types/pages';
import { applyScrollFields } from './admin';

/**
 * @param card card of the page
 * @returns a page as admin.ts builds it before the scroll fields are set
 */
function page(card: 'cardEntities' | 'cardSchedule' | 'cardGrid'): PageBase {
    return {
        uniqueID: 'p',
        alwaysOn: 'none',
        dpInit: '',
        config: { card, data: { headline: { type: 'const', constVal: 'Akkus' } } },
        pageItems: [],
    } as PageBase;
}

describe('lib/configuration/admin - how a knob draws a list page', () => {
    it('the setting of the admin entry reaches the page config of cardEntities and cardSchedule', () => {
        for (const card of ['cardEntities', 'cardSchedule'] as const) {
            const ellipse = page(card);
            applyScrollFields(ellipse, { knobListEllipse: true });
            expect(ellipse.config).to.include({ knobListEllipse: true, scrollPresentation: 'classic' });
        }
    });

    it('not set or false is the roller: the page config carries nothing', () => {
        for (const entry of [{}, { knobListEllipse: false }]) {
            const roller = page('cardEntities');
            applyScrollFields(roller, entry);
            expect(roller.config).to.not.have.property('knobListEllipse');
        }
    });

    it('a grid is a ring, whatever the entry says', () => {
        const grid = page('cardGrid');
        applyScrollFields(grid, { knobListEllipse: true });
        expect(grid.config).to.not.have.property('knobListEllipse');
    });
});
