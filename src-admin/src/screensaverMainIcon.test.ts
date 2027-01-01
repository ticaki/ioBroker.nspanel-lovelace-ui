import { expect } from 'chai';
import { emptyScreensaverEntry, panelModels, screensaverModes } from '../../src/lib/types/adminShareConfig';
import { parseScreensaverItemFile, screensaverItemFile } from './itemTransfer';
import { screensaverEntryObjectIds } from './screensaverItemLabel';
import {
    editorAreas,
    editorItemFields,
    editorMaxEntries,
    mainIconOf,
    templateFitsArea,
    withMainIcon,
} from './screensaverMainIcon';

describe('screensaverMainIcon', () => {
    it('only the knob has a place for it', () => {
        for (const mode of screensaverModes) {
            for (const model of panelModels) {
                expect(editorMaxEntries(mode, 'mainIcon', model), `${mode}/${model}`).to.equal(
                    mode === 'tiles' && model === 'knob' ? 1 : 0,
                );
            }
        }
        expect(editorMaxEntries('tiles', 'bottom', 'knob')).to.equal(5);
        expect(editorAreas.filter(area => area === 'mainIcon')).to.have.length(1);
    });

    it('is stored next to the other items', () => {
        const entry = emptyScreensaverEntry('knob', 'tiles');
        expect(mainIconOf(entry)).to.equal(undefined);
        const item = { state: 'a.0.b', iconOn: 'home' };
        const out = withMainIcon(entry, item);
        expect(out).to.deep.equal({ ...entry, mainIcon: item });
        expect(mainIconOf(out)).to.equal(item);
        expect(screensaverEntryObjectIds(out)).to.deep.equal(['a.0.b']);
        expect(withMainIcon(out, undefined)).to.deep.equal(entry);
        expect(mainIconOf(Object.assign({}, entry, { mainIcon: 'x' }))).to.equal(undefined);
    });

    it('has a name and a value, but never an action', () => {
        expect(editorItemFields('mainIcon')).to.deep.equal({ headline: true, value: true, text: true, action: false });
        const file = JSON.stringify(
            screensaverItemFile(
                { state: 'a.0.b', action: { kind: 'button', state: 'a.0.c' }, pinned: true },
                'indicator',
            ),
        );
        expect(parseScreensaverItemFile(file, 'mainIcon', undefined)).to.deep.equal({
            ok: true,
            item: { item: { state: 'a.0.b' }, from: 'indicator' },
        });
        const own = JSON.stringify(screensaverItemFile({ state: 'a.0.b', headline: 'Name' }, 'mainIcon'));
        expect(parseScreensaverItemFile(own, 'favorit', undefined)).to.deep.equal({
            ok: true,
            item: { item: { state: 'a.0.b' }, from: 'mainIcon' },
        });
    });

    it('takes the templates of the favorite', () => {
        expect(templateFitsArea({ areas: ['favorit', 'alternate'] }, 'mainIcon')).to.equal(true);
        expect(templateFitsArea({ areas: ['bottom'] }, 'mainIcon')).to.equal(false);
        expect(templateFitsArea({ areas: ['bottom'] }, 'bottom')).to.equal(true);
    });
});
