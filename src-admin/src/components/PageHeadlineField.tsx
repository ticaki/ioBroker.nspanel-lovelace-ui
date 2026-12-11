/**
 * Headline field of a page editor: fixed text or the ID of a state, in the same field. The adapter reads an
 * existing state when the page is drawn (like the heading of a script page), anything else is shown as text.
 * `${icon:<name>}` in the text is replaced by the icon character of the panel. Next to the field the font of the
 * headline can be chosen (HeadlineFontSelect).
 */
import React from 'react';
import { Box, type SxProps, type Theme } from '@mui/material';
import type { IobTheme, ThemeType } from '@iobroker/gui-components';
import type { ConfigGenericProps } from '@iobroker/json-config';
import type { HeadlineFont } from '../../../src/lib/types/adminShareConfig';
import { EntitySelector } from './EntitySelector';
import { HeadlineFontSelect } from './HeadlineFontSelect';

export interface PageHeadlineFieldProps {
    /** stored headline of the page */
    value: string | undefined;
    /** receives every change of the headline - typed, picked in the dialog or pasted */
    onChange: (value: string) => void;
    getText: (key: string) => string;
    /** admin context: socket of the object dialog and theme type */
    oContext: ConfigGenericProps['oContext'] | undefined;
    theme?: IobTheme;
    /** hint of the editor, shown above the general text-or-state hint */
    helperText?: React.ReactNode;
    /** shown in the empty field */
    placeholder?: string;
    /** shown right after the label, e.g. a help link (`DocHelp`) */
    labelExtra?: React.ReactNode;
    disabled?: boolean;
    /** stored font of the headline, undefined = standard */
    font: HeadlineFont | undefined;
    /** receives the chosen font, undefined = standard */
    onFontChange: (font: HeadlineFont | undefined) => void;
    /** layout of the surrounding box */
    sx?: SxProps<Theme>;
}

/**
 * Whether an object is a state - the object dialog offers states only.
 *
 * @param obj object of the dialog
 */
function isState(obj: ioBroker.Object): boolean {
    return obj?.type === 'state';
}

/** Headline field: text or state id in one field, with the object dialog behind the "..." button. */
export class PageHeadlineField extends React.Component<PageHeadlineFieldProps> {
    /**
     * The one place every change of the headline passes.
     *
     * @param value new headline
     */
    private handleChange = (value: string): void => {
        this.props.onChange(value);
    };

    private themeType(): ThemeType {
        const { oContext, theme } = this.props;
        return oContext?.themeType ?? theme?.palette?.mode ?? 'light';
    }

    render(): React.ReactNode {
        const {
            value,
            getText,
            oContext,
            theme,
            helperText,
            placeholder,
            labelExtra,
            disabled,
            sx,
            font,
            onFontChange,
        } = this.props;
        return (
            <Box sx={sx ?? { mb: 2, maxWidth: 600 }}>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <EntitySelector
                            label={getText('headline')}
                            labelExtra={labelExtra}
                            value={value ?? ''}
                            onChange={this.handleChange}
                            socket={oContext?.socket}
                            theme={theme}
                            themeType={this.themeType()}
                            dialogName="selectPageHeadline"
                            filterFunc={isState}
                            placeholder={placeholder}
                            helperText={
                                <>
                                    {helperText}
                                    {helperText ? <br /> : null}
                                    {getText('page_headline_stateHint')}
                                </>
                            }
                            disabled={disabled}
                            panelText
                        />
                    </Box>
                    <HeadlineFontSelect
                        value={font}
                        onChange={onFontChange}
                        disabled={disabled}
                    />
                </Box>
            </Box>
        );
    }
}
