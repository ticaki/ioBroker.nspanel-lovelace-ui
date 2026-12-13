import React from 'react';
import { Box, Typography, TextField, Button } from '@mui/material';
import { SelectID, type ThemeType } from '@iobroker/gui-components';
import { convertPanelText, IconCursorKeeper } from '../panelTextInput';
import { PANEL_TEXT_SX } from '../panelTextSx';
import { StateLinkTooltip } from './StateLinkTooltip';

interface EntitySelectorProps {
    label: string;
    /** shown right after the label, e.g. a help link (`DocHelp`) */
    labelExtra?: React.ReactNode;
    value: string | undefined;
    onChange: (value: string) => void;
    /** Wird beim Verlassen des Textfelds (blur) und bei Enter ausgelöst – auch nach SelectID-Auswahl. */
    onCommit?: (value: string) => void;
    socket: any;
    theme: any;
    themeType: ThemeType;
    dialogName: string;
    filterFunc?: (obj: ioBroker.Object) => boolean;
    /**
     * Object types the SelectID shows and lets select (default of the dialog: states only).
     * Needed when channels or devices are to be picked: without it the browser hides every
     * non-state node even if filterFunc keeps it.
     */
    types?: ioBroker.ObjectType[];
    /**
     * Wird nach der Auswahl im SelectID-Dialog aufgerufen und erlaubt die
     * gewählte ID zu transformieren (z. B. auf den übergeordneten Channel kürzen).
     * Rückwärtskompatibel – ohne Prop wird die ID unverändert übernommen.
     */
    onTransformSelectedId?: (id: string) => string;
    /**
     * Own selection dialog: the "..." button calls this instead of opening the SelectID; the caller
     * shows its dialog and reports the choice through onChange/onCommit itself.
     */
    onOpenDialog?: () => void;
    disabled?: boolean;
    /** shown in the empty text field */
    placeholder?: string;
    /** shown below the text field */
    helperText?: React.ReactNode;
    /**
     * The text is shown on the panel: `${icon:<name>}` is replaced by the icon character while typing, icon
     * characters are shown with the icon font (like PanelTextField).
     */
    panelText?: boolean;
}

interface EntitySelectorState {
    showSelectDialog: boolean;
}

/**
 * EntitySelector - Reusable component for entity/state selection
 * Combines a TextField for manual input with a SelectID button dialog
 */
export class EntitySelector extends React.Component<EntitySelectorProps, EntitySelectorState> {
    constructor(props: EntitySelectorProps) {
        super(props);
        this.state = {
            showSelectDialog: false,
        };
    }

    private input: HTMLInputElement | HTMLTextAreaElement | null = null;
    private cursor = new IconCursorKeeper();

    componentDidUpdate(): void {
        if (this.props.panelText) {
            this.cursor.apply(this.input);
        }
    }

    private setInput = (el: HTMLInputElement | HTMLTextAreaElement | null): void => {
        this.input = el;
    };

    private handleTextChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
        if (!this.props.panelText) {
            this.props.onChange(event.target.value);
            return;
        }
        const { text, cursor } = convertPanelText(event.target.value, event.target.selectionStart);
        this.cursor.set(text, cursor);
        this.props.onChange(text);
    };

    render(): React.ReactNode {
        const {
            label,
            value,
            labelExtra,
            onChange,
            onCommit,
            socket,
            theme,
            themeType,
            dialogName,
            filterFunc,
            types,
            onTransformSelectedId,
            onOpenDialog,
            disabled,
            placeholder,
            helperText,
            panelText,
        } = this.props;
        const { showSelectDialog } = this.state;

        return (
            <Box sx={{ mb: 1 }}>
                <Typography
                    variant="body2"
                    sx={{ mb: 0.5, color: 'text.secondary', fontSize: '0.875rem' }}
                >
                    {label}
                    {labelExtra}
                </Typography>
                {/* with a helper text below the field the button stays next to the field, not centred on both */}
                <Box sx={{ display: 'flex', gap: 1, alignItems: helperText ? 'flex-start' : 'center' }}>
                    <StateLinkTooltip
                        id={value}
                        socket={socket}
                    >
                        <TextField
                            fullWidth
                            variant="standard"
                            value={value || ''}
                            onChange={this.handleTextChange}
                            inputRef={this.setInput}
                            sx={panelText ? PANEL_TEXT_SX : undefined}
                            onBlur={() => onCommit?.(value || '')}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    onCommit?.(value || '');
                                }
                            }}
                            disabled={disabled}
                            placeholder={placeholder}
                            helperText={helperText}
                        />
                    </StateLinkTooltip>
                    <Button
                        variant="outlined"
                        onClick={() => (onOpenDialog ? onOpenDialog() : this.setState({ showSelectDialog: true }))}
                        sx={{ minWidth: 48 }}
                        disabled={disabled}
                    >
                        ...
                    </Button>

                    {showSelectDialog && (
                        <SelectID
                            socket={socket}
                            selected={value || ''}
                            onOk={(selectedId: string | string[] | undefined) => {
                                const raw = Array.isArray(selectedId) ? selectedId[0] : selectedId;
                                const id = onTransformSelectedId ? onTransformSelectedId(raw || '') : raw || '';
                                onChange(id);
                                onCommit?.(id);
                                this.setState({ showSelectDialog: false });
                            }}
                            onClose={() => this.setState({ showSelectDialog: false })}
                            filterFunc={filterFunc ?? ((obj: ioBroker.Object): boolean => !!(obj?.type === 'state'))}
                            types={types}
                            dialogName={dialogName}
                            theme={theme}
                            themeType={themeType}
                        />
                    )}
                </Box>
            </Box>
        );
    }
}
