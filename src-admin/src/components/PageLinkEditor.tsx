import React from 'react';
import { Alert, Box, Button, FormControl, InputLabel, MenuItem, Select, TextField, Typography } from '@mui/material';
import { Link as LinkIcon } from '@mui/icons-material';
import type { PageConfigEntry, PageLinkEntry } from '../../../src/lib/types/adminShareConfig';
import {
    isMainPageEntry,
    isPageLinkEntry,
    pageLinkProblem,
    thermo2CircuitNames,
} from '../../../src/lib/types/adminShareConfig';
import { getDisplayName } from './PageConfigLayout';
import { DocHelp } from './DocHelp';
import { CardTypeBadge } from './CardTypeBadge';
import { I18n, type IobTheme } from '@iobroker/gui-components';
import type { ConfigGenericProps } from '@iobroker/json-config';
import {
    Thermo2CircuitSelect,
    loadThermo2CircuitObjects,
    type Thermo2CircuitObjects,
    type Thermo2CircuitSocket,
} from './Thermo2CircuitSelect';
import { PageHeadlineField } from './PageHeadlineField';
import { isPopupPageCard } from '../popupPage';

export interface PageLinkEditorProps {
    entry: PageLinkEntry;
    /** all admin pages, the targets are taken from them */
    entries: PageConfigEntry[];
    alive: boolean;
    onEntryChange: (updated: PageLinkEntry) => void;
    /** selects another page of the list */
    onSelectPage: (uniqueName: string) => void;
    getText: (key: string) => string;
    /** admin connection - roles and names of the circuit channels of a cardThermo2 target */
    socket?: Thermo2CircuitSocket;
    /** admin context - object dialog of the headline field */
    oContext?: ConfigGenericProps['oContext'];
    theme?: IobTheme;
}

/** roles and names of the circuit channels of the target, as the cardThermo2 editor counts its tabs */
type PageLinkEditorState = Thermo2CircuitObjects;

/**
 * Editor of a page link: name, headline and the linked page. Navigation, hidden and alwaysOn are
 * set in the navigation panel on the right like on every other page.
 */
export class PageLinkEditor extends React.Component<PageLinkEditorProps, PageLinkEditorState> {
    private unmounted = false;

    constructor(props: PageLinkEditorProps) {
        super(props);
        this.state = { roles: {}, objectNames: {} };
    }

    componentDidMount(): void {
        void this.loadCircuitObjects();
    }

    componentDidUpdate(prevProps: Readonly<PageLinkEditorProps>): void {
        if (prevProps.entry.target !== this.props.entry.target || prevProps.entries !== this.props.entries) {
            void this.loadCircuitObjects();
        }
    }

    componentWillUnmount(): void {
        this.unmounted = true;
    }

    /** reads the roles of the circuit channels of a cardThermo2 target - an airCondition is two circuits */
    private async loadCircuitObjects(): Promise<void> {
        const { socket, entry, entries } = this.props;
        const target = entries.find(e => e && !isPageLinkEntry(e) && e.uniqueName === entry.target);
        if (!socket || !target || target.card !== 'cardThermo2') {
            return;
        }
        const loaded = await loadThermo2CircuitObjects(
            socket,
            target.thermoItems ?? [],
            this.state,
            I18n.getLanguage(),
        );
        if (
            !this.unmounted &&
            (Object.keys(loaded.roles).length !== Object.keys(this.state.roles).length ||
                Object.keys(loaded.objectNames).length !== Object.keys(this.state.objectNames).length)
        ) {
            this.setState(loaded);
        }
    }

    private getText(key: string): string {
        return this.props.getText(key);
    }

    private handleFieldChange<K extends keyof PageLinkEntry>(field: K, value: PageLinkEntry[K]): void {
        this.props.onEntryChange({ ...this.props.entry, [field]: value });
    }

    render(): React.JSX.Element {
        const { entry, entries, alive } = this.props;
        const targets = entries
            .filter(
                e =>
                    e &&
                    !isPageLinkEntry(e) &&
                    e.uniqueName !== entry.uniqueName &&
                    // a light / timer page has no navigation a link could replace; a stored target stays
                    (!isPopupPageCard(e.card) || e.uniqueName === entry.target),
            )
            .sort((a, b) => a.uniqueName.localeCompare(b.uniqueName));
        const target = targets.find(e => e.uniqueName === entry.target);
        const problem = pageLinkProblem(entry, entries);
        const targetHeadline = target ? ('headline' in target && target.headline) || target.uniqueName : '';
        const circuitNames =
            target && target.card === 'cardThermo2'
                ? thermo2CircuitNames(target, this.state.roles, this.state.objectNames)
                : [];
        // the roles decide how many circuits there are - no warning before they are read
        const circuitsPending =
            !!this.props.socket &&
            !!target &&
            target.card === 'cardThermo2' &&
            (target.thermoItems ?? []).some(
                c =>
                    !!c &&
                    c.source !== 'states' &&
                    !!(c.channelId ?? '').trim() &&
                    !((c.channelId ?? '').trim() in this.state.roles),
            );
        const circuitInvalid =
            !!target &&
            !circuitsPending &&
            entry.defaultCircuit !== undefined &&
            !(
                Number.isInteger(entry.defaultCircuit) &&
                entry.defaultCircuit >= 0 &&
                entry.defaultCircuit < circuitNames.length
            );

        return (
            <Box>
                <Box
                    sx={{
                        mb: 1,
                        p: 1,
                        borderRadius: 1,
                        backgroundColor: 'action.hover',
                        position: 'relative',
                    }}
                >
                    <CardTypeBadge
                        card={entry.card}
                        getText={key => this.getText(key)}
                    />
                    <TextField
                        fullWidth
                        required
                        variant="standard"
                        type="text"
                        label={this.getText('unique_label')}
                        value={entry.uniqueName}
                        slotProps={{
                            input: {
                                readOnly: true,
                                sx: {
                                    backgroundColor: 'transparent',
                                    px: 1,
                                    fontWeight: 600,
                                    width: '50%',
                                },
                            },
                        }}
                        helperText={
                            <>
                                {isMainPageEntry(entry)
                                    ? this.getText('page_name_main_locked')
                                    : this.getText('page_name_locked')}
                                <DocHelp topic="pages1.nameFixed" />
                            </>
                        }
                    />
                </Box>

                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={v => this.handleFieldChange('headlineFont', v)}
                    onChange={v => this.handleFieldChange('headline', v)}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    placeholder={targetHeadline}
                    helperText={
                        <>
                            {this.getText('page_link_headline_hint')}
                            <DocHelp topic="pages1.linkFields" />
                        </>
                    }
                    disabled={!alive}
                />

                <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 2, mb: 2 }}>
                    <FormControl
                        variant="standard"
                        required
                        error={!!problem}
                        sx={{ minWidth: 250 }}
                    >
                        <InputLabel id="page-link-target-label">{this.getText('page_link_target')}</InputLabel>
                        <Select
                            labelId="page-link-target-label"
                            value={target ? entry.target : ''}
                            disabled={!alive}
                            onChange={e => {
                                // the circuits belong to the old target
                                this.props.onEntryChange({
                                    ...this.props.entry,
                                    target: e.target.value,
                                    defaultCircuit: undefined,
                                });
                            }}
                        >
                            {targets.map(t => (
                                <MenuItem
                                    key={t.uniqueName}
                                    value={t.uniqueName}
                                >
                                    {getDisplayName(t)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    {target && (
                        <Button
                            size="small"
                            startIcon={<LinkIcon />}
                            onClick={() => {
                                this.props.onSelectPage(target.uniqueName);
                            }}
                        >
                            {this.getText('page_link_open_target')}
                        </Button>
                    )}
                    <DocHelp
                        topic="pages1.linkFields"
                        sx={{ ml: -1.5, mb: 0.5 }}
                    />
                </Box>

                {circuitNames.length >= 2 && (
                    <Box sx={{ mb: 2 }}>
                        <Thermo2CircuitSelect
                            id="page-link-circuit-label"
                            label={this.getText('page_link_circuit')}
                            emptyLabel={this.getText('page_link_circuitTarget')}
                            helperText={this.getText('page_link_circuitHint')}
                            names={circuitNames}
                            value={entry.defaultCircuit}
                            disabled={!alive}
                            onChange={v => this.handleFieldChange('defaultCircuit', v)}
                        />
                    </Box>
                )}

                {circuitInvalid && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2 }}
                    >
                        {this.getText('page_link_circuitInvalid').replace(
                            '%s',
                            String((entry.defaultCircuit ?? 0) + 1),
                        )}
                    </Alert>
                )}

                {problem && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 2 }}
                    >
                        {entry.target
                            ? this.getText('page_link_target_missing').replace('%s', entry.target)
                            : this.getText('page_link_target_required')}
                        <DocHelp topic="pages1.linkErrors" />
                    </Alert>
                )}

                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    {this.getText('page_link_description')}
                    <DocHelp topic="pages1.linkPurpose" />
                </Typography>
            </Box>
        );
    }
}
