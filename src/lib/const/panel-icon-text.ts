/**
 * `${icon:<name>}` in texts the adapter gets (constants of the configuration, notifications set by state or sendTo):
 * replaced once, when the text is set, by the icon character of the panel from `Icons.iconMap`.
 */
import { Icons } from './icon_mapping';
import { ICON_EXPRESSION_START, replaceIconExpressions } from './icon-text';

/**
 * The icon character of the panel for an icon name. The `logo-*` entries of the map are pictures of the web panel,
 * no characters - they count as unknown.
 *
 * @param name icon name (trimmed, lower case)
 * @returns the character, undefined for an unknown name
 */
export function panelIconGlyph(name: string): string | undefined {
    if (name.startsWith('logo-')) {
        return undefined;
    }
    return Icons.iconMap.get(name);
}

/**
 * Whether a text contains an icon expression at all - the cheap test before any replacement.
 *
 * @param text the text
 * @returns true when `${icon:` occurs
 */
export function hasIconExpression(text: string): boolean {
    return text.includes(ICON_EXPRESSION_START);
}

/**
 * Replaces every `${icon:<name>}` with a known name by the icon character; unknown names stay as they are.
 *
 * @param text the text
 * @returns the text with the icons
 */
export function resolvePanelIcons(text: string): string {
    if (!hasIconExpression(text)) {
        return text;
    }
    return replaceIconExpressions(text, panelIconGlyph).text;
}

/** result of removePanelIcons */
export interface RemovedIcons {
    /** the text without the expressions of known icons */
    text: string;
    /** names of the removed icons, in order */
    removed: string[];
}

/**
 * Removes every `${icon:<name>}` with a known name without replacement - for a field whose font has no icons.
 * Unknown names stay as they are (they are no icon, but text).
 *
 * @param text the text
 * @returns the text and the names of the removed icons
 */
export function removePanelIcons(text: string): RemovedIcons {
    const removed: string[] = [];
    if (!hasIconExpression(text)) {
        return { text, removed };
    }
    const result = replaceIconExpressions(text, name => {
        if (panelIconGlyph(name) === undefined) {
            return undefined;
        }
        removed.push(name);
        return '';
    });
    return { text: result.text, removed };
}
