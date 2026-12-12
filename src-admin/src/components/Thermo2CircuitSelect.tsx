import React from 'react';
import { FormControl, FormHelperText, InputLabel, MenuItem, Select, type SxProps, type Theme } from '@mui/material';
import type { Thermo2CircuitConfig } from '../../../src/lib/types/adminShareConfig';
import { withIconFont } from '../iconFontFamily';

/**
 * The circuit names may hold icon characters (`${icon:name}`): the icon font as fallback.
 *
 * @param theme MUI theme
 */
const ICON_TEXT_SX: SxProps<Theme> = (theme: Theme) => ({ fontFamily: withIconFont(theme.typography.fontFamily) });

export interface Thermo2CircuitSelectProps {
    /** id of the label element, unique on the page */
    id: string;
    label: string;
    /** text of the empty entry at the top (value undefined) */
    emptyLabel: string;
    helperText: string;
    /** labels of the circuits as the editor tabs show them (`thermo2CircuitNames`), by their index */
    names: string[];
    /** stored 0-based index; an index outside {@link names} is shown as the empty entry */
    value: number | undefined;
    disabled: boolean;
    onChange: (value: number | undefined) => void;
}

/**
 * Selection of a heat circuit of a cardThermo2 page by its index as the editor tabs and the panel count
 * the circuits (airCondition = heating and cooling), with an empty entry at the top.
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
                    sx={ICON_TEXT_SX}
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
                            sx={ICON_TEXT_SX}
                        >
                            {name}
                        </MenuItem>
                    ))}
                </Select>
                <FormHelperText>{helperText}</FormHelperText>
            </FormControl>
        );
    }
}

/**
 * name of an object in the given language (fallback English, then the first one)
 *
 * @param obj the object
 * @param lang admin language
 * @returns the name, '' without one
 */
export function objectName(obj: ioBroker.Object | null | undefined, lang: string): string {
    const raw: unknown = obj?.common?.name;
    if (typeof raw === 'string') {
        return raw;
    }
    if (raw && typeof raw === 'object') {
        const values: string[] = [];
        let found = '';
        for (const [key, val] of Object.entries(raw)) {
            if (typeof val !== 'string') {
                continue;
            }
            values.push(val);
            if (key === lang && val) {
                found = val;
            }
        }
        if (found) {
            return found;
        }
        const en: unknown = 'en' in raw ? raw.en : undefined;
        return (typeof en === 'string' && en) || values[0] || '';
    }
    return '';
}

/** The only socket method the circuit loader uses; `AdminConnection` of the admin provides it. */
export interface Thermo2CircuitSocket {
    getObject(id: string): Promise<ioBroker.Object | null | undefined>;
}

/** roles and names of the circuit channels, the input of `thermo2ExpandedCircuits` */
export interface Thermo2CircuitObjects {
    roles: Record<string, string | null>;
    objectNames: Record<string, string>;
}

/**
 * Reads role and name of the alias channels of the given circuits that are not known yet.
 *
 * @param socket admin connection
 * @param thermoItems stored circuits
 * @param known roles and names read before
 * @param lang admin language
 * @returns the known and the new roles and names, `null` as role for a missing object
 */
export async function loadThermo2CircuitObjects(
    socket: Thermo2CircuitSocket,
    thermoItems: readonly (Thermo2CircuitConfig | null | undefined)[],
    known: Thermo2CircuitObjects,
    lang: string,
): Promise<Thermo2CircuitObjects> {
    const roles = { ...known.roles };
    const objectNames = { ...known.objectNames };
    for (const circuit of thermoItems) {
        const id = circuit && circuit.source !== 'states' ? (circuit.channelId ?? '').trim() : '';
        if (!id || id in roles) {
            continue;
        }
        try {
            const obj = await socket.getObject(id);
            roles[id] = obj ? String(obj.common?.role ?? '') : null;
            const name = objectName(obj, lang);
            if (name) {
                objectNames[id] = name;
            }
        } catch {
            roles[id] = null;
        }
    }
    return { roles, objectNames };
}
