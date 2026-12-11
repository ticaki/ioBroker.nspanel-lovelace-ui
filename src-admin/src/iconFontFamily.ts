/**
 * Font-family helpers for the icon font of the admin (registered by iconFont.ts) - without the font data, so they
 * can be tested alone.
 */

/** family name of the icon font */
export const ICON_FONT_FAMILY = 'NSPanel Icons';

const GENERIC_FAMILIES = new Set([
    'serif',
    'sans-serif',
    'monospace',
    'cursive',
    'fantasy',
    'system-ui',
    'ui-sans-serif',
    'ui-serif',
    'ui-monospace',
    'ui-rounded',
]);

/**
 * A CSS font-family list with the icon font as fallback: behind the named families, before a generic one
 * (a generic family would otherwise draw the icon characters with a system font).
 *
 * @param family the font-family of the text, e.g. the one of the MUI theme
 * @returns the list with the icon font added
 */
export function withIconFont(family: string | undefined): string {
    const parts = (family || 'Roboto, Helvetica, Arial, sans-serif')
        .split(',')
        .map(p => p.trim())
        .filter(p => p);
    if (parts.some(p => p.replace(/["']/g, '') === ICON_FONT_FAMILY)) {
        return parts.join(', ');
    }
    const last = parts[parts.length - 1];
    const icon = `"${ICON_FONT_FAMILY}"`;
    if (last !== undefined && GENERIC_FAMILIES.has(last.replace(/["']/g, '').toLowerCase())) {
        return [...parts.slice(0, -1), icon, last].join(', ');
    }
    return [...parts, icon].join(', ');
}
