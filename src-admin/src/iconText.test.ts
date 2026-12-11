import { expect } from 'chai';
import { replaceIconExpressions } from './iconText';
import { iconGlyph, iconGlyphEntries } from './iconGlyphs';
import { ICON_FONT_FAMILY, withIconFont } from './iconFontFamily';
import { convertPanelText, IconCursorKeeper } from './panelTextInput';
import { Icons } from '../../src/lib/const/icon_mapping';

const lookup = (name: string): string | undefined => ({ water: 'W', home: 'H' })[name];

describe('src-admin/iconText', () => {
    it('replaces a complete expression with a known name', () => {
        expect(replaceIconExpressions('${icon:water}', lookup).text).to.equal('W');
        expect(replaceIconExpressions('Pool ${icon:water} 24°', lookup).text).to.equal('Pool W 24°');
    });

    it('compares the name trimmed and in lower case', () => {
        expect(replaceIconExpressions('${icon: Water }', lookup).text).to.equal('W');
    });

    it('replaces several expressions (paste)', () => {
        expect(replaceIconExpressions('${icon:home}-${icon:water}${icon:home}', lookup).text).to.equal('H-WH');
    });

    it('leaves unknown names, incomplete expressions and other ${…} alone', () => {
        for (const text of ['${icon:nope}', '${icon:water', '${ icon:water}', '${water}', '$icon:water}', '${icon:}']) {
            expect(replaceIconExpressions(text, lookup).text).to.equal(text);
        }
        expect(replaceIconExpressions('${icon:nope} ${icon:water}', lookup).text).to.equal('${icon:nope} W');
        expect(replaceIconExpressions('${icon:a${icon:water}', lookup).text).to.equal('${icon:aW');
    });

    it('puts the cursor behind the inserted icon, also mid text', () => {
        // typed the closing brace in the middle: cursor right behind it
        const text = 'ab${icon:water}cd';
        expect(replaceIconExpressions(text, lookup, 15)).to.deep.equal({ text: 'abWcd', cursor: 3 });
        // cursor behind the text is shifted by the saved length
        expect(replaceIconExpressions(text, lookup, 17)).to.deep.equal({ text: 'abWcd', cursor: 5 });
        // cursor before the expression stays
        expect(replaceIconExpressions(text, lookup, 1)).to.deep.equal({ text: 'abWcd', cursor: 1 });
        // cursor inside the expression: behind the icon
        expect(replaceIconExpressions(text, lookup, 8)).to.deep.equal({ text: 'abWcd', cursor: 3 });
        // two expressions, cursor after the second
        expect(replaceIconExpressions('${icon:home}x${icon:water}y', lookup, 26).cursor).to.equal(3);
    });

    it('keeps the cursor unchanged without a replacement', () => {
        expect(replaceIconExpressions('abc', lookup, 2)).to.deep.equal({ text: 'abc', cursor: 2 });
        expect(replaceIconExpressions('${icon:nope}', lookup, 3)).to.deep.equal({ text: '${icon:nope}', cursor: 3 });
    });
});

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
