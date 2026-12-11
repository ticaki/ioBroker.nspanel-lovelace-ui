/**
 * The icon font of the admin (`NSPanel Icons`, built by script/build-icon-font.ts): one glyph per panel icon
 * character (U+E000..U+FDFF), so a text with such a character shows the icon instead of a box.
 *
 * The font is embedded in the bundle (the url of an asset is not reliable in the module federation bundle of
 * json-config) and registered once with the FontFace API. It only covers the icon range, the text keeps its font.
 */
import fontDataUrl from './fonts/nspanel-icons.woff2?inline';
import { ICON_FONT_FAMILY } from './iconFontFamily';

/**
 * Registers the icon font in the document - once, also when the bundle is loaded twice.
 */
export function installIconFont(): void {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined') {
        return;
    }
    const root = document.documentElement;
    if (root.dataset.nspanelIconFont) {
        return;
    }
    root.dataset.nspanelIconFont = '1';
    const face = new FontFace(ICON_FONT_FAMILY, `url(${fontDataUrl}) format("woff2")`, {
        unicodeRange: 'U+E000-FDFF',
        display: 'block',
    });
    document.fonts.add(face);
    face.load().catch((e: unknown) => console.warn(`${ICON_FONT_FAMILY}: font not loaded`, e));
}
