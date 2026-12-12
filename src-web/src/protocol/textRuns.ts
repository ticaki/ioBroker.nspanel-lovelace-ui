import { NEXTION_FONTS, isIconChar } from './fonts';

export type TextRun = { kind: 'icon'; glyph: string } | { kind: 'text'; text: string };

/**
 * Splits a text that may contain icon glyphs (a heading `<glyph> Washing machine`, an MR icon with a value next to
 * it) into icon and text runs. An icon is every character of the icon table ({@link isIconChar}).
 *
 * With a font the runs follow what that font draws on the HMI: the fonts with icons (1, 3, 4) draw them, the text
 * fonts (0, 2, 5) leave them out. Without a font every icon is drawn. Nothing else is removed or shortened.
 *
 * @param value the text
 * @param font the Nextion font of the field, undefined: a field that draws every icon
 */
export function splitRuns(value: string, font?: number): TextRun[] {
    const drawIcons = font === undefined || (NEXTION_FONTS[font]?.icons ?? true);
    const runs: TextRun[] = [];
    for (const ch of value) {
        if (isIconChar(ch)) {
            if (drawIcons) {
                runs.push({ kind: 'icon', glyph: ch });
            }
            continue;
        }
        const last = runs[runs.length - 1];
        if (last && last.kind === 'text') {
            last.text += ch;
        } else {
            runs.push({ kind: 'text', text: ch });
        }
    }
    return runs;
}

/**
 * Size of an icon inside a text of css size `textSize`: the icon of the Nextion font at the scale of that text
 * (`iconSize` : `fontSize` of {@link NEXTION_FONTS}); without a known font as high as the text.
 *
 * @param textSize css font size of the text
 * @param font the Nextion font of the text
 */
export function inlineIconSize(textSize: number, font: number | undefined): number {
    const nf = font === undefined ? undefined : NEXTION_FONTS[font];
    return nf ? Math.round((textSize * nf.iconSize) / nf.fontSize) : textSize;
}
