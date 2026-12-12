import { expect } from 'chai';
import { iconGlyph, iconGlyphEntries } from './iconGlyphs';
import { ICON_FONT_FAMILY, withIconFont } from './iconFontFamily';
import { convertPanelText, IconCursorKeeper } from './panelTextInput';
import { Icons } from '../../src/lib/const/icon_mapping';

describe('src-admin/iconGlyphs', () => {
    it('has the same character as the adapter for every icon name, aliases included', () => {
        const entries = iconGlyphEntries();
        expect(entries.length).to.be.greaterThan(7000);
        for (const [name, glyph] of entries) {
            expect(Icons.iconMap.get(name), name).to.equal(glyph);
        }
        const admin = new Set(entries.map(e => e[0]));
        for (const name of Icons.iconMap.keys()) {
            if (!name.startsWith('logo-')) {
                expect(admin.has(name), name).to.equal(true);
            }
        }
    });

    it('knows aliases: two names, one character', () => {
        expect(iconGlyph('cloud-check')).to.be.a('string');
        expect(iconGlyph('cloud-check')).to.equal(iconGlyph('cloud-check-variant'));
    });

    it('converts typed text with the real icon list', () => {
        const water = Icons.iconMap.get('water');
        expect(convertPanelText('Pool ${icon:WATER}', 18)).to.deep.equal({ text: `Pool ${water}`, cursor: 6 });
        expect(convertPanelText('Pool', 4)).to.deep.equal({ text: 'Pool', cursor: undefined });
    });

    it('applies the noted cursor once the input shows the new value', () => {
        const calls: number[] = [];
        const input = {
            value: 'old',
            setSelectionRange: (a: number): void => {
                calls.push(a);
            },
        };
        const keeper = new IconCursorKeeper();
        keeper.set('aWb', 2);
        keeper.apply(input);
        expect(calls).to.deep.equal([]);
        input.value = 'aWb';
        keeper.apply(input);
        keeper.apply(input);
        expect(calls).to.deep.equal([2]);
    });
});

describe('src-admin/iconFontFamily', () => {
    it('adds the icon font before a generic family, once', () => {
        const icon = `"${ICON_FONT_FAMILY}"`;
        expect(withIconFont('"Roboto","Helvetica","Arial",sans-serif')).to.equal(
            `"Roboto", "Helvetica", "Arial", ${icon}, sans-serif`,
        );
        expect(withIconFont('Roboto')).to.equal(`Roboto, ${icon}`);
        expect(withIconFont(withIconFont('Roboto, sans-serif'))).to.equal(`Roboto, ${icon}, sans-serif`);
        expect(withIconFont(undefined)).to.equal(`Roboto, Helvetica, Arial, ${icon}, sans-serif`);
    });
});
