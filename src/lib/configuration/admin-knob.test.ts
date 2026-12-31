/** Fields of the panel model `knob` on their way from the admin into the configuration of the panel */
import { expect } from 'chai';
import { emptyScreensaverEntry, type AdminPageItemConfig, type ScreensaverItemConfig } from '../types/adminShareConfig';
import type { KnobPageItemFields, KnobScreensaverItemFields } from '../types/knob';
import type { PageBase } from '../types/pages';
import { exportMiscOfPanel } from '../types/panelConfigExport';
import { adminPageItemToScriptItem } from './admin-page-item';
import { applyScreensaverEntry } from './admin-screensaver';
import { screensaverItemToScript } from './admin-screensaver-item';

const pageItem = (fields: KnobPageItemFields): AdminPageItemConfig & KnobPageItemFields => ({
    channelId: { valueStateId: 'a.0.b', unit: '', prefix: '', suffix: '', dateFormat: '' },
    trueColor: '#ff0000',
    ...fields,
});
const saverItem = (fields: KnobScreensaverItemFields): ScreensaverItemConfig & KnobScreensaverItemFields => ({
    state: 'a.0.b',
    ...fields,
});

describe('lib/configuration - admin fields of the knob', () => {
    it('second colors of a page item', () => {
        const both = adminPageItemToScriptItem(pageItem({ trueColor2: '#00ff00', falseColor2: '#0000ff' }));
        expect(both).to.have.deep.property('onColor2', { red: 0, green: 255, blue: 0 });
        expect(both).to.have.deep.property('offColor2', { red: 0, green: 0, blue: 255 });
        const one = adminPageItemToScriptItem(pageItem({ trueColor2: '#00ff00' }));
        expect(one).to.have.property('onColor2');
        expect(one).to.not.have.property('offColor2');
    });

    it('second colors of a screensaver item', () => {
        const element = screensaverItemToScript(saverItem({ colorOn2: '#00ff00', colorOff2: '#0000ff' }), 'bottom');
        expect(element).to.have.deep.property('ScreensaverEntityOnColor2', { red: 0, green: 255, blue: 0 });
        expect(element).to.have.deep.property('ScreensaverEntityOffColor2', { red: 0, green: 0, blue: 255 });
    });

    it('an item without them stays as it was', () => {
        expect(adminPageItemToScriptItem(pageItem({}))).to.not.have.any.keys('onColor2', 'offColor2');
        expect(screensaverItemToScript(saverItem({}), 'favorit')).to.not.have.any.keys(
            'ScreensaverEntityOnColor2',
            'ScreensaverEntityOffColor2',
        );
    });

    it('the picture of the screensaver, only a valid one', () => {
        for (const [knobImage, expected] of [
            ['none', 'none'],
            ['u-1a2b3c4d', 'u-1a2b3c4d'],
            ['u-../secret', undefined],
            [undefined, undefined],
        ] as const) {
            const page = { uniqueID: '', pageItems: [], config: {} } as unknown as PageBase;
            applyScreensaverEntry(page, { ...emptyScreensaverEntry('x', 'tiles'), knobImage });
            expect(page.config && 'knobImage' in page.config ? page.config.knobImage : undefined).to.equal(expected);
        }
    });

    it('the export of a panel takes the settings of a knob along', () => {
        const knob = { mode: 'direct', focusTimeout: 5 } as const;
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'knob', knob }, {}).knob).to.deep.equal(knob);
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'eu', knob }, {})).to.not.have.property('knob');
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'knob' }, {})).to.not.have.property('knob');
    });
});
