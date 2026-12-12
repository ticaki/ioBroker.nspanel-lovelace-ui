/**
 * Builds the icon web font of the admin from `script/icons.json`.
 *
 * The panel shows an icon as a character of its icon fonts (glyph `hex`, U+E000..U+FDFF). Texts of the admin
 * can contain such characters (`${icon:name}` in a text field is replaced by the character). The admin shows
 * them with this font: one glyph per `hex`, drawn from the svg path (24x24 viewBox) of the first name of the
 * glyph. The font family is `NSPanel Icons`, the admin adds it as fallback family behind its text fonts.
 *
 * Metrics: 1000 units per em, the 24x24 box of an icon is 1 em wide and high and reaches 200 units below
 * the baseline - in a text line the icon is about as high as a capital letter plus descender, like an MDI
 * icon in running text.
 *
 * The output is deterministic (fixed timestamp, sorted glyphs): two runs give the same file.
 *
 * Writes: src-admin/src/fonts/nspanel-icons.woff2
 *
 * Usage: `npx tsx script/build-icon-font.ts` (dev dependencies `svg2ttf`, `svgpath`, `wawoff2`).
 * `script/update-icons.ts` names this script - run it after every icon update.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import svg2ttf from 'svg2ttf';
import svgpath from 'svgpath';
import wawoff2 from 'wawoff2';

interface IconEntry {
    name: string;
    data: string;
    hex: string;
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsFile = path.join(root, 'script', 'icons.json');
const fontFile = path.join(root, 'src-admin', 'src', 'fonts', 'nspanel-icons.woff2');

const FAMILY = 'NSPanel Icons';
const UNITS_PER_EM = 1000;
const DESCENT = 200;
const ASCENT = UNITS_PER_EM - DESCENT;
const SCALE = UNITS_PER_EM / 24;
/** fixed creation date of the font (2026-01-01) - keeps the output deterministic */
const TIMESTAMP = 1767225600;

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * SVG path of an icon in font units: y axis up, baseline at y = 0.
 *
 * @param data svg path of the icon (24x24 viewBox, y axis down)
 * @returns the path for the glyph
 */
function glyphPath(data: string): string {
    return svgpath(data).scale(SCALE, -SCALE).translate(0, ASCENT).round(1).toString();
}

async function main(): Promise<void> {
    const icons = JSON.parse(fs.readFileSync(iconsFile, 'utf8')) as IconEntry[];
    const byGlyph = new Map<number, IconEntry>();
    for (const icon of [...icons].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
        const glyph = parseInt(icon.hex, 16);
        if (!(glyph >= 0xe000 && glyph <= 0xfdff)) {
            throw new Error(`icon ${icon.name}: glyph U+${icon.hex} out of range`);
        }
        if (!byGlyph.has(glyph)) {
            byGlyph.set(glyph, icon);
        }
    }
    const glyphs = [...byGlyph.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(
            ([glyph, icon]) =>
                `<glyph unicode="&#x${glyph.toString(16).toUpperCase()};" d="${escapeXml(glyphPath(icon.data))}"/>`,
        );
    const svgFont =
        `<?xml version="1.0" standalone="no"?>\n` +
        `<svg xmlns="http://www.w3.org/2000/svg"><defs>\n` +
        `<font id="NSPanelIcons" horiz-adv-x="${UNITS_PER_EM}">\n` +
        `<font-face font-family="${FAMILY}" font-weight="400" font-style="normal" units-per-em="${UNITS_PER_EM}" ascent="${ASCENT}" descent="${-DESCENT}"/>\n` +
        `<missing-glyph horiz-adv-x="0"/>\n` +
        `${glyphs.join('\n')}\n` +
        `</font></defs></svg>\n`;
    const ttf = svg2ttf(svgFont, {
        ts: TIMESTAMP,
        version: '1.0',
        familyname: FAMILY,
        fullname: FAMILY,
        description: 'Icons of the NSPanel Lovelace UI (Material Design Icons, Pictogrammers, Apache 2.0)',
        url: 'https://github.com/ticaki/ioBroker.nspanel-lovelace-ui',
    });
    const woff2 = await wawoff2.compress(Buffer.from(ttf.buffer));
    fs.mkdirSync(path.dirname(fontFile), { recursive: true });
    fs.writeFileSync(fontFile, woff2);
    console.log(
        `${path.relative(root, fontFile)}: ${byGlyph.size} glyphs (${icons.length} names), ttf ${ttf.buffer.length} bytes, woff2 ${woff2.length} bytes`,
    );
}

void main();
