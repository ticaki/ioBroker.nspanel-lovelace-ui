import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import glyphMap from '../icons/glyph-map.json';
import { setIconPaths } from '../icons/iconData';
import { parseNavigation } from '../protocol/split';
import type { PanelModel } from '../protocol/types';
import { TitleBar } from './TitleBar';

setIconPaths({ lightbulb: 'M0 0h24v24H0z', 'account-badge': 'M1 1h22v22H1z' });

const glyph = (name: string): string => Object.entries(glyphMap).find(([, n]) => n === name)?.[0] ?? '';
const BULB = glyph('lightbulb');
const BADGE = glyph('account-badge');

/** the title element of the bar */
function title(text: string, pageType?: string, model: PanelModel = 'eu'): string {
    const html = renderToStaticMarkup(
        React.createElement(TitleBar, {
            title: text,
            pageType,
            model,
            navigation: parseNavigation([], 0),
            press: () => undefined,
            send: () => undefined,
        }),
    );
    const start = html.indexOf('data-role="title"');
    return html.slice(start, html.indexOf('</div>', start));
}

describe('TitleBar heading font', () => {
    it('never shows the font suffix', () => {
        expect(title('Küche¬1', 'cardEntities')).toContain('>Küche');
        expect(title('Küche¬2', 'cardEntities')).toContain('>Küche');
        expect(title('Küche¬1', 'cardEntities')).not.toContain('¬');
        expect(title('Küche¬2', 'cardGrid2')).not.toContain('¬');
    });

    it('draws the icons with font 1 (suffix), font 2 leaves them out', () => {
        const withIcons = title(`${BULB} Küche ${BADGE}¬1`, 'cardEntities');
        expect(withIcons).toContain('aria-label="lightbulb"');
        expect(withIcons).toContain('aria-label="account-badge"');
        expect(withIcons).toContain('font-size:25px');
        const withoutIcons = title(`${BULB} Küche ${BADGE}¬2`, 'cardGrid2');
        expect(withoutIcons).not.toContain('<svg');
        expect(withoutIcons).toContain('> Küche ');
        expect(withoutIcons).toContain('font-size:24px');
    });

    it('takes the font of the page without a suffix', () => {
        // eu: cardGrid2 font 1, other pages font 2
        expect(title(`${BULB} A`, 'cardGrid2')).toContain('<svg');
        expect(title(`${BULB} A`, 'cardGrid')).not.toContain('<svg');
        // web-l like eu, web-p like us-p
        expect(title(`${BULB} A`, 'cardGrid2', 'web-l')).toContain('<svg');
        expect(title(`${BULB} A`, 'cardGrid2', 'web-p')).not.toContain('<svg');
        expect(title(`${BULB} A`, 'cardMedia', 'us-p')).toContain('<svg');
        expect(title(`${BULB} A`, 'cardThermo2', 'web-p')).toContain('<svg');
        expect(title(`${BULB} A`, 'cardMedia', 'eu')).not.toContain('<svg');
        // without a page: font 2
        expect(title(`${BULB} A`)).not.toContain('<svg');
    });

    it('keeps a plain title as it was', () => {
        expect(title('Wohnzimmer', 'cardEntities')).toContain('font-size:24px');
        expect(title('Wohnzimmer', 'cardEntities')).toContain('>Wohnzimmer');
    });
});
