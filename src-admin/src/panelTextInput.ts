/**
 * Input handling of panel texts (PanelTextField, EntitySelector with `panelText`): `${icon:<name>}` replaced while
 * typing or pasting, cursor kept behind the inserted icon, icon font as fallback of the input font.
 */
import type { SxProps, Theme } from '@mui/material';
import { replaceIconExpressions } from '../../src/lib/const/icon-text';
import { iconGlyph } from './iconGlyphs';
import { withIconFont } from './iconFontFamily';

/**
 * Lookup of the icon character, the name is already trimmed and in lower case.
 *
 * @param name icon name
 */
function lookupIcon(name: string): string | undefined {
    return iconGlyph(name);
}

/**
 * sx of the input element: the icon font as fallback of the text font
 *
 * @param theme MUI theme
 */
export const PANEL_TEXT_SX: SxProps<Theme> = (theme: Theme) => ({
    '& .MuiInputBase-input': { fontFamily: withIconFont(theme.typography.fontFamily) },
});

/**
 * Replaces the icon expressions of a typed or pasted value and moves the cursor along.
 *
 * @param value the raw value of the input
 * @param cursor selectionStart of the input
 * @returns the value to store and the cursor in it (undefined: nothing replaced)
 */
export function convertPanelText(value: string, cursor: number | null): { text: string; cursor: number | undefined } {
    const result = replaceIconExpressions(value, lookupIcon, cursor ?? undefined);
    return result.text === value ? { text: value, cursor: undefined } : result;
}

/** the part of an input / textarea element the cursor keeper uses */
export interface CursorInput {
    value: string;
    setSelectionRange(start: number, end: number): void;
}

/**
 * Remembers the cursor for a replaced value and puts it into the input once the new value is rendered -
 * a controlled input would otherwise put the cursor at the end of the text.
 */
export class IconCursorKeeper {
    private pending: { text: string; cursor: number } | undefined;

    /**
     * Note the cursor for a replaced value.
     *
     * @param text the new value
     * @param cursor cursor position in it
     */
    set(text: string, cursor: number | undefined): void {
        this.pending = cursor === undefined ? undefined : { text, cursor };
    }

    /**
     * Applies the noted cursor when the input shows the new value (call after every update).
     *
     * @param input the input element
     */
    apply(input: CursorInput | null): void {
        const pending = this.pending;
        if (!pending || !input || input.value !== pending.text) {
            return;
        }
        this.pending = undefined;
        input.setSelectionRange(pending.cursor, pending.cursor);
    }
}
