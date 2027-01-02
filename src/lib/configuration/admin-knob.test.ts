/** Fields of the panel model `knob` on their way from the admin into the configuration of the panel */
import { expect } from 'chai';
import { emptyScreensaverEntry, type AdminPageItemConfig, type ScreensaverItemConfig } from '../types/adminShareConfig';
import type { PageBase } from '../types/pages';
import { exportMiscOfPanel } from '../types/panelConfigExport';
import { adminPageItemToScriptItem } from './admin-page-item';
import { applyScreensaverEntry } from './admin-screensaver';
import { screensaverItemToScript } from './admin-screensaver-item';

const pageItem = (fields: Partial<AdminPageItemConfig>): AdminPageItemConfig => ({
    channelId: { valueStateId: 'a.0.b', unit: '', prefix: '', suffix: '', dateFormat: '' },
    trueColor: '#ff0000',
    ...fields,
});
const saverItem = (fields: Partial<ScreensaverItemConfig>): ScreensaverItemConfig => ({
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

    it('the large picture of the analog clock, only a valid one', () => {
        for (const [knobImageLarge, expected] of [
            ['u197-1a2b3c4d', 'u197-1a2b3c4d'],
            ['u-1a2b3c4d', undefined],
            ['u197-../secret', undefined],
            [undefined, undefined],
        ] as const) {
            const page = { uniqueID: '', pageItems: [], config: {} } as unknown as PageBase;
            applyScreensaverEntry(page, {
                ...emptyScreensaverEntry('x', 'tiles'),
                knobImageLarge: knobImageLarge as never,
            });
            expect(page.config && 'knobImageLarge' in page.config ? page.config.knobImageLarge : undefined).to.equal(
                expected,
            );
        }
    });

    it('the source of a picture that may change, only for an address and a state', () => {
        for (const [knobImage, knobImageSource, expected] of [
            ['url', ' http://cam/a.jpg ', 'http://cam/a.jpg'],
            ['state', '0_userdata.0.picture', '0_userdata.0.picture'],
            ['none', 'http://cam/a.jpg', undefined],
            [undefined, 'http://cam/a.jpg', undefined],
            ['url', undefined, undefined],
        ] as const) {
            const page = { uniqueID: '', pageItems: [], config: {} } as unknown as PageBase;
            applyScreensaverEntry(page, { ...emptyScreensaverEntry('x', 'tiles'), knobImage, knobImageSource });
            const config = page.config ?? {};
            expect('knobImageSource' in config ? config.knobImageSource : undefined).to.equal(expected);
            expect('knobImage' in config ? config.knobImage : undefined).to.equal(knobImage);
        }
    });

    it('what turning does with the main icon: only "set", only on the main icon, also for a template', () => {
        expect(screensaverItemToScript(saverItem({ knobRotate: 'set' }), 'mainIcon')).to.include({
            ScreensaverEntityKnobRotate: 'set',
        });
        expect(
            screensaverItemToScript(saverItem({ knobRotate: 'set', template: 'text.battery' }), 'mainIcon'),
        ).to.include({ ScreensaverEntityKnobRotate: 'set' });
        expect(screensaverItemToScript(saverItem({ knobRotate: 'state' }), 'mainIcon')).to.not.have.property(
            'ScreensaverEntityKnobRotate',
        );
        expect(screensaverItemToScript(saverItem({}), 'mainIcon')).to.not.have.property('ScreensaverEntityKnobRotate');
        for (const area of ['favorit', 'bottom', 'indicator'] as const) {
            expect(screensaverItemToScript(saverItem({ knobRotate: 'set' }), area), area).to.not.have.property(
                'ScreensaverEntityKnobRotate',
            );
        }
    });

    it('the export of a panel takes the settings of a knob along', () => {
        const analog = { screensaver: 'analog' } as const;
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'knob', knob: analog }, {}).knob).to.deep.equal(analog);
        const knob = { mode: 'direct', focusTimeout: 5 } as const;
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'knob', knob }, {}).knob).to.deep.equal(knob);
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'eu', knob }, {})).to.not.have.property('knob');
        expect(exportMiscOfPanel({}, { topic: 'a', model: 'knob' }, {})).to.not.have.property('knob');
    });
});
