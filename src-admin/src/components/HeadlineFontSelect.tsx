/**
 * Compact choice of the font of a page headline: "Standard" (font of the page, nothing is sent), "Icons"
 * (font 1, Latin-1 only) and "All characters" (font 2, no icons). The adapter appends `¬1` / `¬2` to the headline
 * (TFT 6.4.0).
 */
import React from 'react';
import { Box, MenuItem, Select, Typography, type SelectChangeEvent } from '@mui/material';
import { I18n } from '@iobroker/gui-components';
import { headlineFontOf, type HeadlineFont } from '../../../src/lib/types/adminShareConfig';
import { DocHelp } from './DocHelp';

export interface HeadlineFontSelectProps {
    /** stored font, undefined = standard */
    value: HeadlineFont | undefined;
    /** new font, undefined = standard */
    onChange: (value: HeadlineFont | undefined) => void;
    disabled?: boolean;
}

/** value of the select for the standard font */
const STANDARD = 'standard';

/** Narrow select "Font" with a help link, placed next to a headline field. */
export class HeadlineFontSelect extends React.Component<HeadlineFontSelectProps> {
    private handleChange = (event: SelectChangeEvent): void => {
        this.props.onChange(headlineFontOf(event.target.value));
    };

    render(): React.ReactNode {
        const { value, disabled } = this.props;
        return (
            <Box sx={{ mb: 1, flex: '0 0 auto', minWidth: 130 }}>
                <Typography
                    variant="body2"
                    sx={{ mb: 0.5, color: 'text.secondary', fontSize: '0.875rem', whiteSpace: 'nowrap' }}
                >
                    {I18n.t('headline_font')}
                    <DocHelp topic="pages1.headlineFont" />
                </Typography>
                <Select
                    variant="standard"
                    fullWidth
                    value={value === undefined ? STANDARD : String(value)}
                    onChange={this.handleChange}
                    disabled={disabled}
                >
                    <MenuItem value={STANDARD}>{I18n.t('headline_font_standard')}</MenuItem>
                    <MenuItem value="1">{I18n.t('headline_font_icons')}</MenuItem>
                    <MenuItem value="2">{I18n.t('headline_font_all')}</MenuItem>
                </Select>
            </Box>
        );
    }
}
