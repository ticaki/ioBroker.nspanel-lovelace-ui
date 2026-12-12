import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import glyphMap from '../../icons/glyph-map.json';
import { setIconPaths } from '../../icons/iconData';
import { parseCommand } from '../../protocol/commands';
import { initialGlobalState } from '../../store/PanelStore';
import { Screensaver } from './Screensaver';
import { initial, parseColor, parseWeatherUpdate, tilesIconSize, type ScreensaverModel } from './parse';

// the MDI paths are loaded at runtime, the test only needs the icon of the items
setIconPaths({ lightbulb: 'M0 0h24v24H0z' });

const BULB = Object.entries(glyphMap).find(([, n]) => n === 'lightbulb')?.[0] ?? '';

/** entity as `Screensaver.getData()` normalises it */
function e(icon: string, name = '', value = '', id = ''): string {
    return `~${id}~${icon}~65535~${name}~${value}`;
}

/**
 * markup of the tiles screensaver for 5 bottom and 7 indicator entities
 *
 * @param bottom icon fields of the bottom entities
 * @param indicator icon fields of the indicators
 * @param values value fields of the indicators
 * @param longPressMask long press mask of the weatherUpdate
 * @param panel model of the panel
 * @param color fields of a `color~` message, empty = no colours received
 */
function render(
    bottom: string[],
    indicator: string[],
    values: string[] = [],
    longPressMask = 0,
    panel: Parameters<typeof initialGlobalState>[0] = 'eu',
    color: string[] = [],
): string {
    const entities = [
        ...bottom.map((icon, i) => e(icon, `b${i + 1}`, `${i + 1}`)),
        ...indicator.map((icon, i) => e(icon, '', values[i] ?? '', `0?${i + 10}`)),
    ];
    const model: ScreensaverModel = {
        ...initial(),
        entities: parseWeatherUpdate(parseCommand(['weatherUpdate', ...entities].join('~')).args),
        longPressMask,
        colors: color.length ? parseColor(color) : undefined,
    };
    return renderToStaticMarkup(
        React.createElement(Screensaver, {
            model,
            ctx: { pageType: 'screensaver5', pageArgs: [] },
            global: initialGlobalState(panel),
            send: () => undefined,
            press: () => undefined,
            openPopup: () => undefined,
        }),
    );
}

/**
 * markup of the element with `data-role="<role>"` up to the next one
 *
 * @param html markup of the card
 * @param role data-role
 */
function part(html: string, role: string): string {
    const start = html.indexOf(`data-role="${role}"`);
    expect(start).toBeGreaterThan(-1);
    const next = html.indexOf('data-role="', start + 1);
    return html.slice(start, next === -1 ? undefined : next);
}

describe('screensaver tiles with an icon font ¬<n>', () => {
    it('scales from the font of the HMI field, without suffix or in that font the size stays', () => {
        expect(tilesIconSize(BULB, 66, 4)).toBe(66);
        expect(tilesIconSize(`${BULB}¬4`, 66, 4)).toBe(66);
        expect(tilesIconSize(`${BULB}¬3`, 66, 4)).toBe(43);
        expect(tilesIconSize(`${BULB}¬1`, 66, 4)).toBe(27);
    });

    it('draws indicators in the chosen font, bottom icons keep their size, the suffix is never shown', () => {
        const html = render([`${BULB}¬3`, BULB, '', '', ''], [`${BULB}¬1`, BULB, `${BULB}¬3`, '', '', '', '']);
        expect(BULB).not.toBe('');
        expect(html).not.toContain('¬');
        expect(part(html, 'indicator1')).toContain('width="27"');
        expect(part(html, 'indicator2')).toContain('width="66"');
        expect(part(html, 'indicator3')).toContain('width="43"');
        expect(part(html, 'bottom1')).toContain('width="30"');
        expect(part(html, 'bottom2')).toContain('width="30"');
    });

    it('keeps the centre of the icon', () => {
        const html = render([BULB, '', '', '', ''], [`${BULB}¬3`, '', '', '', '', '', '']);
        // 66 px at 14/12, 43 px shifted by (66 - 43) / 2 = 11.5 -> 12
        expect(part(html, 'indicator1')).toContain('top:26px;left:24px');
    });
});

describe('screensaver tiles: indicators with text below the icon (text bit 256)', () => {
    const icons = [BULB, BULB, BULB, BULB, BULB, BULB, BULB];
    const values = ['21.5 °C', '', 'open', '', '', 'f6', 'f7'];

    it('without the bit: icon centred, no text - also when the value field is filled', () => {
        const html = render(['', '', '', '', ''], icons, values, 1);
        expect(part(html, 'indicator1')).toContain('top:14px');
        expect(html).not.toContain('data-role="indicator-text"');
    });

    it('with the bit: f1-f5 icon top aligned in a 68 px box, text below in font 0; f6/f7 unchanged', () => {
        const html = render(['', '', '', '', ''], icons, values, 256 + 1);
        const first = part(html, 'indicator1');
        expect(first).toContain('height:68px;overflow:hidden');
        expect(first).toContain('top:1px');
        const text = html.slice(html.indexOf('data-role="indicator-text"'));
        expect(text).toContain('font-size:18px');
        // the 24 px line of font 0 starts at the lower edge of the icon box: capitals at 68 + 5
        expect(text).toContain('top:71px');
        expect(text).toContain('text-overflow:clip');
        expect(text).toContain('21.5 °C');
        // an empty text draws nothing, the icon moves up anyway
        expect(part(html, 'indicator2')).toContain('top:1px');
        expect(part(html, 'indicator6')).toContain('top:14px');
        expect(part(html, 'indicator6')).not.toContain('f6');
    });

    it('us-l follows eu: 68 px box and font 0', () => {
        const html = render(['', '', '', '', ''], icons, values, 256, 'us-l');
        expect(part(html, 'indicator1')).toContain('height:68px;overflow:hidden');
        expect(html.slice(html.indexOf('data-role="indicator-text"'))).toContain('font-size:18px');
    });

    it('us-p keeps the first layout: 80 px box and font 2, all 8 indicators', () => {
        const html = render(['', '', '', ''], [...icons, BULB], [...values, 'f8'], 256, 'us-p');
        expect(part(html, 'indicator1')).toContain('height:80px;overflow:hidden');
        expect(part(html, 'indicator8')).toContain('height:80px;overflow:hidden');
        const text = html.slice(html.indexOf('data-role="indicator-text"'));
        expect(text).toContain('font-size:24px');
        expect(text).toContain('top:84px');
    });

    it('the text takes the colour of the bottom value of its column (color~ 10..13), like the HMI', () => {
        // color~: 9 fields before the four value colours - 31 (blue), 2016 (green), 63488 (red), 65504 (yellow)
        const color = ['0', '0', '0', '0', '0', '0', '0', '0', '0', '31', '2016', '63488', '65504'];
        const texts = (html: string): string[] =>
            html
                .split('data-role="indicator-text"')
                .slice(1)
                .map(t => /color:([^;"]+)/.exec(t)?.[1] ?? '');
        const all = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
        const eu = texts(render(['', '', '', '', ''], icons, all, 256, 'eu', color));
        expect(eu).toHaveLength(5);
        // f1..f4 -> e1..e4Val, f5 -> e5Val = colour 13 like e4Val
        expect(new Set(eu).size).toBe(4);
        expect(eu[4]).toBe(eu[3]);
        const usp = texts(render(['', '', '', ''], [...icons, BULB], all, 256, 'us-p', color));
        expect(usp).toHaveLength(8);
        // f5..f8 take the colours of f1..f4 (same column)
        expect(usp.slice(4)).toEqual(usp.slice(0, 4));
        expect(new Set(usp.slice(0, 4)).size).toBe(4);
    });
});

describe('screensaver info icon next to the clock', () => {
    /**
     * markup of the standard screensaver
     *
     * @param timeIcon glyph of `time~HH:MM~icon`
     */
    function standard(timeIcon: string): string {
        return renderToStaticMarkup(
            React.createElement(Screensaver, {
                model: initial(),
                ctx: { pageType: 'screensaver', pageArgs: [] },
                global: { ...initialGlobalState('eu'), time: '12:34', timeIcon },
                send: () => undefined,
                press: () => undefined,
                openPopup: () => undefined,
            }),
        );
    }

    it('is a touch area of its own only while an icon is shown', () => {
        expect(standard(BULB)).toContain('data-role="infoIcon"');
        expect(standard('')).not.toContain('data-role="infoIcon"');
    });
});

describe('screensaver text with icons', () => {
    const glyphOf = (name: string): string => Object.entries(glyphMap).find(([, n]) => n === name)?.[0] ?? '';
    /** MDI 7 glyph at U+FB09 (CJK compatibility range of Unicode) */
    const BADGE = glyphOf('account-badge');
    /** an own icon from U+FD40 */
    const OWN = Object.keys(glyphMap).find(g => (g.codePointAt(0) ?? 0) >= 0xfd40 && [...g].length === 1) ?? '';
    setIconPaths({ lightbulb: 'M0 0h24v24H0z', 'account-badge': 'M1 1h22v22H1z' });

    function renderModel(model: Partial<ScreensaverModel>): string {
        return renderToStaticMarkup(
            React.createElement(Screensaver, {
                model: { ...initial(), ...model },
                ctx: { pageType: 'screensaver', pageArgs: [] },
                global: initialGlobalState('eu'),
                send: () => undefined,
                press: () => undefined,
                openPopup: () => undefined,
            }),
        );
    }

    it('draws the icons of the notification heading, also from U+F900-U+FD3F and U+FD40', () => {
        const html = part(
            renderModel({ notify: { heading: `${BULB} ${BADGE} ${OWN} Wäsche`, text: 'fertig' } }),
            'notify',
        );
        expect(html).toContain('aria-label="lightbulb"');
        expect(html).toContain('aria-label="account-badge"');
        // the own icon is an icon (its path is not loaded in the test: placeholder), not text
        expect(html).not.toContain(OWN);
        expect(html).toContain('Wäsche');
    });

    it('draws an MR icon with a value as icon and text', () => {
        const html = part(
            renderModel({
                status: [
                    { icon: `${BADGE} 19.0°`, color: 65535, big: false },
                    { icon: '', color: 65535, big: false },
                ],
            }),
            'mrIcon1',
        );
        expect(html).toContain('aria-label="account-badge"');
        expect(html).toContain(' 19.0°');
    });
});
