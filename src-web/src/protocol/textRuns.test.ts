import { describe, expect, it } from 'vitest';
import glyphMap from '../icons/glyph-map.json';
import { inlineIconSize, splitRuns } from './textRuns';

/** the glyph of a MDI icon as the adapter sends it */
function glyphOf(name: string): string {
    const entry = Object.entries(glyphMap).find(([, n]) => n === name);
    if (!entry) {
        throw new Error(`no glyph for ${name}`);
    }
    return entry[0];
}

const BULB = glyphOf('lightbulb');
/** MDI 7 glyph in U+F900-U+FD3F (CJK compatibility range of Unicode) */
const BADGE = glyphOf('account-badge');
/** an own icon at U+FD40 and above */
const OWN = Object.keys(glyphMap).find(g => (g.codePointAt(0) ?? 0) >= 0xfd40 && [...g].length === 1) ?? '';

describe('text runs', () => {
    it('splits an MR icon field into glyphs and text', () => {
        expect(splitRuns(`${BULB} 19.0°`)).toEqual([
            { kind: 'icon', glyph: BULB },
            { kind: 'text', text: ' 19.0°' },
        ]);
        expect(splitRuns('\u{F045E}')).toEqual([{ kind: 'icon', glyph: '\u{F045E}' }]);
        expect(splitRuns('')).toEqual([]);
    });

    it('takes the glyphs of U+F900-U+FD3F and the own icons from U+FD40 as icons', () => {
        expect(BADGE.codePointAt(0)).toBe(0xfb09);
        expect(OWN).not.toBe('');
        expect(splitRuns(`Wash ${BADGE} ${OWN}!`)).toEqual([
            { kind: 'text', text: 'Wash ' },
            { kind: 'icon', glyph: BADGE },
            { kind: 'text', text: ' ' },
            { kind: 'icon', glyph: OWN },
            { kind: 'text', text: '!' },
        ]);
    });

    it('keeps the icons in the fonts with icons (1, 3, 4) and without a font', () => {
        const text = `${BADGE}Küche${BULB}`;
        const all = [
            { kind: 'icon', glyph: BADGE },
            { kind: 'text', text: 'Küche' },
            { kind: 'icon', glyph: BULB },
        ];
        expect(splitRuns(text)).toEqual(all);
        expect(splitRuns(text, 1)).toEqual(all);
        expect(splitRuns(text, 3)).toEqual(all);
        expect(splitRuns(text, 4)).toEqual(all);
    });

    it('leaves the icons out in the text fonts (0, 2, 5), the text stays as it is', () => {
        const text = `${BADGE} Küche ${BULB}${OWN}°`;
        expect(splitRuns(text, 0)).toEqual([{ kind: 'text', text: ' Küche °' }]);
        expect(splitRuns(text, 2)).toEqual([{ kind: 'text', text: ' Küche °' }]);
        // only the icons: font 5 keeps its non-ASCII characters here, nothing else changes
        expect(splitRuns(text, 5)).toEqual([{ kind: 'text', text: ' Küche °' }]);
        expect(splitRuns(BULB, 2)).toEqual([]);
    });

    it('scales the icon of the font to the size of the text', () => {
        expect(inlineIconSize(25, 1)).toBe(27);
        expect(inlineIconSize(24, 2)).toBe(29);
        expect(inlineIconSize(36, 3)).toBe(43);
        expect(inlineIconSize(30, undefined)).toBe(30);
    });
});
