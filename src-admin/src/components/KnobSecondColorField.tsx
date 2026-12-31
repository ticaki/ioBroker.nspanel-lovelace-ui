/**
 * The optional second color of an icon (upper end), only for pages and screensavers of a knob: a button to set it, then
 * a color field and a button to remove it.
 */
import React from 'react';
import { Box, Button, TextField, Typography } from '@mui/material';

/** color of the field when the icon has no first color either */
const START_COLOR = '#ffffff';

interface KnobSecondColorFieldProps {
    /** `#rrggbb`, '' = one color */
    value: string;
    /** first color of the icon, the second one starts with it */
    firstColor: string;
    /** i18n key of the label */
    labelKey: string;
    onChange: (value: string) => void;
    getText: (key: string) => string;
}

export class KnobSecondColorField extends React.Component<KnobSecondColorFieldProps> {
    render(): React.JSX.Element {
        const { value, firstColor, labelKey, onChange, getText } = this.props;
        return (
            <Box
                sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                data-knob="second-color"
            >
                {value === '' ? (
                    <>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ flex: 1 }}
                        >
                            {getText(labelKey)}
                        </Typography>
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={() => onChange(firstColor || START_COLOR)}
                        >
                            {getText('knob_secondColor_set')}
                        </Button>
                    </>
                ) : (
                    <>
                        <TextField
                            variant="standard"
                            type="color"
                            label={getText(labelKey)}
                            value={value}
                            onChange={e => onChange(e.target.value)}
                            slotProps={{ inputLabel: { shrink: true } }}
                            sx={{ flex: 1, minWidth: 120 }}
                        />
                        <Button
                            size="small"
                            variant="text"
                            onClick={() => onChange('')}
                        >
                            {getText('knob_secondColor_remove')}
                        </Button>
                    </>
                )}
            </Box>
        );
    }
}
