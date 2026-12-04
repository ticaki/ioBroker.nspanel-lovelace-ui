import React from 'react';
import { FormControl, FormHelperText, InputLabel, MenuItem, Select } from '@mui/material';

export interface Thermo2CircuitSelectProps {
    /** id of the label element, unique on the page */
    id: string;
    label: string;
    /** text of the empty entry at the top (value undefined) */
    emptyLabel: string;
    helperText: string;
    /** names of the circuits by index in `thermoItems`, '' = no name */
    names: string[];
    /** stored 0-based index; an index outside {@link names} is shown as the empty entry */
    value: number | undefined;
    disabled: boolean;
    onChange: (value: number | undefined) => void;
    getText: (key: string) => string;
}

/**
 * Selection of a heat circuit of a cardThermo2 page by its index in `thermoItems`, with an empty
 * entry at the top. A circuit without name is shown as "Heating circuit n" (1-based).
 */
export class Thermo2CircuitSelect extends React.Component<Thermo2CircuitSelectProps> {
    render(): React.JSX.Element {
        const { id, label, emptyLabel, helperText, names, value, disabled } = this.props;
        const valid = typeof value === 'number' && value >= 0 && value < names.length;
        return (
            <FormControl
                variant="standard"
                sx={{ minWidth: 260 }}
                disabled={disabled}
            >
                <InputLabel
                    id={id}
                    shrink
                >
                    {label}
                </InputLabel>
                <Select
                    labelId={id}
                    displayEmpty
                    value={valid ? String(value) : ''}
                    onChange={e => {
                        const v = e.target.value;
                        this.props.onChange(v === '' ? undefined : Number(v));
                    }}
                >
                    <MenuItem value="">
                        <em>{emptyLabel}</em>
                    </MenuItem>
                    {names.map((name, i) => (
                        <MenuItem
                            key={i}
                            value={String(i)}
                        >
                            {name || this.props.getText('thermo2_circuitNumber').replace('%s', String(i + 1))}
                        </MenuItem>
                    ))}
                </Select>
                <FormHelperText>{helperText}</FormHelperText>
            </FormControl>
        );
    }
}
