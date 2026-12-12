/**
 * sx of panel text inputs (PanelTextField, EntitySelector with `panelText`) - kept apart from panelTextInput.ts,
 * because MUI is only available in the admin build, not in the root check of the tests.
 */
import type { SxProps, Theme } from '@mui/material';
import { withIconFont } from './iconFontFamily';

/**
 * sx of the input element: the icon font as fallback of the text font
 *
 * @param theme MUI theme
 */
export const PANEL_TEXT_SX: SxProps<Theme> = (theme: Theme) => ({
    '& .MuiInputBase-input': { fontFamily: withIconFont(theme.typography.fontFamily) },
});
