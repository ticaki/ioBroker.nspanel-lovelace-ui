/**
 * Text field for a text that is shown on the panel: `${icon:<name>}` is replaced by the icon character of the
 * panel while typing or pasting (iconText.ts), and icon characters are shown with the icon font of the admin.
 * Otherwise a plain MUI TextField - every other prop is passed on unchanged.
 */
import React from 'react';
import { TextField, type TextFieldProps } from '@mui/material';
import { convertPanelText, IconCursorKeeper } from '../panelTextInput';
import { PANEL_TEXT_SX } from '../panelTextSx';

export type PanelTextFieldProps = Omit<TextFieldProps, 'value' | 'onChange' | 'inputRef'> & {
    /** the stored text */
    value: string | undefined;
    /** receives the text with the icon expressions replaced */
    onChange: (value: string) => void;
};

/** Text field for panel texts with `${icon:<name>}` replacement. */
export class PanelTextField extends React.Component<PanelTextFieldProps> {
    private input: HTMLInputElement | HTMLTextAreaElement | null = null;
    private cursor = new IconCursorKeeper();

    componentDidUpdate(): void {
        this.cursor.apply(this.input);
    }

    private setInput = (el: HTMLInputElement | HTMLTextAreaElement | null): void => {
        this.input = el;
    };

    private handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
        const { text, cursor } = convertPanelText(event.target.value, event.target.selectionStart);
        this.cursor.set(text, cursor);
        this.props.onChange(text);
    };

    render(): React.ReactNode {
        const { value, onChange: _onChange, sx, ...rest } = this.props;
        const sxList = Array.isArray(sx) ? sx : sx ? [sx] : [];
        return (
            <TextField
                {...rest}
                value={value ?? ''}
                onChange={this.handleChange}
                inputRef={this.setInput}
                sx={[PANEL_TEXT_SX, ...sxList]}
            />
        );
    }
}
