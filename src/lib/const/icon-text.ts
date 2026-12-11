/**
 * `${icon:<name>}` in texts: the expression is replaced by the icon character of the panel (U+E000..U+FDFF, the
 * glyph of the icon in the panel fonts 1, 3 and 4).
 *
 * Pure functions without the icon list - the lookup is passed in, so they can be tested alone and the admin can use
 * them with its own list (src-admin iconGlyphs.ts, typing in a field) while the adapter takes Icons.iconMap
 * (panel-icon-text.ts: constants of the configuration, notifications).
 */

/** marker of an expression - a text without it needs no work */
export const ICON_EXPRESSION_START = '${icon:';

/** a complete expression; the name must not contain `$`, `{` or `}` - so `${icon:a${icon:b}` still finds `${icon:b}` */
const ICON_EXPRESSION = /\$\{icon:([^${}]*)\}/g;

/** result of replaceIconExpressions */
export interface IconTextResult {
    /** the text with every known expression replaced */
    text: string;
    /** the cursor position in the new text, undefined when no cursor was given */
    cursor: number | undefined;
}

/**
 * Replaces every complete `${icon:<name>}` with a known name by the icon character. The name is compared trimmed
 * and in lower case. An unknown name or an incomplete expression stays as it is; nothing else with `${…}` is touched.
 *
 * @param text the text of the field
 * @param lookup icon character of a (trimmed, lower case) name, undefined when there is no such icon
 * @param cursor cursor position in `text` (e.g. selectionStart), moved along with the replacements
 * @returns the new text and the cursor position in it: behind the icon when the cursor was at the end of or
 * inside a replaced expression
 */
export function replaceIconExpressions(
    text: string,
    lookup: (name: string) => string | undefined,
    cursor?: number,
): IconTextResult {
    if (!text.includes(ICON_EXPRESSION_START)) {
        return { text, cursor };
    }
    let out = '';
    let last = 0;
    let newCursor = cursor;
    for (const match of text.matchAll(ICON_EXPRESSION)) {
        const start = match.index;
        const glyph = lookup(match[1].trim().toLowerCase());
        if (glyph === undefined) {
            continue;
        }
        const end = start + match[0].length;
        out += text.slice(last, start) + glyph;
        last = end;
        if (cursor !== undefined && newCursor !== undefined && cursor > start) {
            // at the end of or inside the expression: behind the icon; after it: shift by the saved length
            newCursor = cursor >= end ? newCursor - (match[0].length - glyph.length) : out.length;
        }
    }
    if (last === 0) {
        return { text, cursor };
    }
    return { text: out + text.slice(last), cursor: newCursor };
}
