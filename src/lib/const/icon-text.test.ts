import { expect } from 'chai';
import { replaceIconExpressions } from './icon-text';
import { panelIconGlyph, removePanelIcons, resolvePanelIcons } from './panel-icon-text';
import { Icons } from './icon_mapping';

const lookup = (name: string): string | undefined => ({ water: 'W', home: 'H' })[name];

describe('lib/const/icon-text', () => {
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

describe('lib/const/panel-icon-text', () => {
    const water = Icons.iconMap.get('water');

    it('replaces known names with the character of Icons.iconMap, unknown names stay', () => {
        expect(water).to.be.a('string');
        expect(resolvePanelIcons('Pool ${icon:WATER} ${icon:nope}')).to.equal(`Pool ${water} \${icon:nope}`);
        expect(resolvePanelIcons('Pool')).to.equal('Pool');
    });

    it('logo-* entries are no characters', () => {
        expect(Icons.iconMap.has('logo-alexa')).to.equal(true);
        expect(panelIconGlyph('logo-alexa')).to.equal(undefined);
        expect(resolvePanelIcons('${icon:logo-alexa}')).to.equal('${icon:logo-alexa}');
    });

    it('removes known icons without replacement and names them, unknown names stay', () => {
        expect(removePanelIcons('a ${icon:water}b${icon:nope}${icon:home}')).to.deep.equal({
            text: 'a b${icon:nope}',
            removed: ['water', 'home'],
        });
        expect(removePanelIcons(`a ${water}`)).to.deep.equal({ text: `a ${water}`, removed: [] });
    });
});
