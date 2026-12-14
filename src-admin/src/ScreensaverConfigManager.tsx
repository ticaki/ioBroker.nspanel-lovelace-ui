/**
 * Admin tab "Screensaver": the table native.screensaverConfig - a list of screensavers on the left,
 * the editor of the selected one on the right (same pattern as PageConfigManager, but the
 * screensaver is no page: no navigation, no start page, exactly one per panel).
 */
import React from 'react';
import { Box, Button, Divider, IconButton, Paper, TextField, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import ConfirmDialog from './components/ConfirmDialog';
import { ScreensaverEditor, type ScreensaverHighlight } from './components/ScreensaverEditor';
import { DocButton, DocHelp } from './components/DocHelp';
import type {
    AdminPanelConfig,
    ScreensaverEntry,
    ScreensaverNotifyConfig,
    PageItemTemplateInfo,
} from '../../src/lib/types/adminShareConfig';
import {
    migrateScreensaverNotify,
    normalizeScreensaverEntry,
    ADAPTER_NAME,
    SENDTO_GET_PAGES_All_COMMAND,
    SENDTO_GET_WEATHER_ENTITY_COMMAND,
    SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND,
    emptyScreensaverEntry,
} from '../../src/lib/types/adminShareConfig';

import { takeConfigDeepLink } from './pageConfigLink';
import { SCREENSAVER_TAB, type ConfigDeepLink } from '../../src/lib/types/stateUsages';

interface ScreensaverConfigManagerState extends ConfigGenericState {
    entries: ScreensaverEntry[];
    /** notifications shared by all screensavers (native.screensaverNotify) */
    notifyList: ScreensaverNotifyConfig[];
    selected: string;
    newName: string;
    confirmDeleteName: string | null;
    alive: boolean;
    pagesList: string[];
    /** installed instances of the supported weather adapters, undefined until the adapter answered */
    weatherEntities?: { value: string; label: string }[];
    /** page item templates of the adapter (item dialog, source "template"), undefined until the adapter answered */
    templates?: PageItemTemplateInfo[];
    /** item a deep link of the objects tab ("Used in") points to, cleared when another entry is selected */
    highlight?: ScreensaverHighlight;
}

const PAGES_RETRY_MS = 3000;

/**
 * What the screensaver editor marks for a deep link of the objects tab ("Used in").
 *
 * @param link the link to a screensaver entry
 * @returns the place or weather item, undefined for a link to the entry only
 */
function highlightOf(link: ConfigDeepLink): ScreensaverHighlight | undefined {
    if (link.tab !== SCREENSAVER_TAB) {
        return undefined;
    }
    if (link.weather !== undefined) {
        // the current weather of the adapter stands on the favorit place
        return link.weather === 'favorit' ? { area: 'favorit', index: 0 } : { weather: link.weather };
    }
    return link.area !== undefined && link.index !== undefined ? { area: link.area, index: link.index } : undefined;
}

/** attribute of the shared notification list in native */
const NOTIFY_ATTR = 'screensaverNotify';

class ScreensaverConfigManager extends ConfigGeneric<
    ConfigGenericProps & { theme?: any },
    ScreensaverConfigManagerState
> {
    private pagesRetryTimeout?: NodeJS.Timeout;
    /** notifications of the first version were moved out of the entries - the list is saved with the next change */
    private notifyMigrated = false;

    constructor(props: ConfigGenericProps & { theme?: any }) {
        super(props);
        const saved = ConfigGeneric.getValue(props.data, props.attr);
        const savedNotify = ConfigGeneric.getValue(props.data, NOTIFY_ATTR);
        const migrated = migrateScreensaverNotify(
            // entries saved before `alternate` became a list hold a single item there
            Array.isArray(saved) ? (saved as ScreensaverEntry[]).map(e => normalizeScreensaverEntry(e)) : [],
            Array.isArray(savedNotify) ? (savedNotify as ScreensaverNotifyConfig[]) : [],
        );
        this.notifyMigrated = migrated.changed;
        const entries = migrated.entries;
        // a deep link of the objects tab ("Used in"): entry and item
        const link = takeConfigDeepLink(SCREENSAVER_TAB);
        const linked = link?.tab === SCREENSAVER_TAB && entries.some(e => e.name === link.name) ? link : undefined;
        this.state = {
            ...(this.state as ConfigGenericState),
            entries,
            notifyList: migrated.list,
            selected: linked ? linked.name : (entries[0]?.name ?? ''),
            highlight: linked ? highlightOf(linked) : undefined,
            newName: '',
            confirmDeleteName: null,
            alive: false,
            pagesList: [],
        };
    }

    private aliveStateId(): string {
        const instance = this.props.oContext.instance ?? '0';
        return `system.adapter.${ADAPTER_NAME}.${instance}.alive`;
    }

    /** retry of {@link scrollToSelected} */
    private rowScrollTimeout?: ReturnType<typeof setTimeout>;

    /**
     * Scrolls the list to the selected screensaver (after a deep link) - tried again until the row is rendered.
     *
     * @param attempt number of the try
     */
    private scrollToSelected(attempt = 0): void {
        if (this.rowScrollTimeout) {
            clearTimeout(this.rowScrollTimeout);
            this.rowScrollTimeout = undefined;
        }
        const selected = this.state.selected;
        if (!selected || typeof document === 'undefined') {
            return;
        }
        const row = document.querySelector(`[data-screensaver-row="${CSS.escape(selected)}"]`);
        if (row) {
            row.scrollIntoView({ block: 'nearest' });
        } else if (attempt < 30) {
            this.rowScrollTimeout = setTimeout(() => this.scrollToSelected(attempt + 1), 300);
        }
    }

    /**
     * A deep link while the tab is open already (another link of the objects tab).
     */
    private onHashChange = (): void => {
        const link = takeConfigDeepLink(SCREENSAVER_TAB);
        if (link?.tab !== SCREENSAVER_TAB || !this.state.entries.some(e => e.name === link.name)) {
            return;
        }
        this.setState(
            {
                selected: link.name,
                highlight: highlightOf(link),
            },
            () => this.scrollToSelected(),
        );
    };

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        window.addEventListener('hashchange', this.onHashChange);
        if (this.state.highlight) {
            this.scrollToSelected();
        }
        try {
            const state = await this.props.oContext.socket.getState(this.aliveStateId());
            const alive = !!state?.val;
            this.setState({ alive } as ScreensaverConfigManagerState);
            await this.props.oContext.socket.subscribeState(this.aliveStateId(), this.onAliveChanged);
            if (alive) {
                void this.loadPagesList();
                void this.loadWeatherEntities();
                void this.loadTemplates();
            }
        } catch (error) {
            console.error('[ScreensaverConfig] alive state failed:', error);
            this.setState({ alive: false } as ScreensaverConfigManagerState);
        }
    }

    componentWillUnmount(): void {
        window.removeEventListener('hashchange', this.onHashChange);
        if (this.rowScrollTimeout) {
            clearTimeout(this.rowScrollTimeout);
        }
        if (this.pagesRetryTimeout) {
            clearTimeout(this.pagesRetryTimeout);
        }
        this.props.oContext.socket.unsubscribeState(this.aliveStateId(), this.onAliveChanged);
    }

    private onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const alive = state ? !!state.val : false;
        if (alive !== this.state.alive) {
            this.setState({ alive } as ScreensaverConfigManagerState);
            if (alive && !this.state.weatherEntities) {
                void this.loadWeatherEntities();
                void this.loadTemplates();
            }
            if (alive && this.state.pagesList.length === 0) {
                void this.loadPagesList();
            }
            if (!alive && this.pagesRetryTimeout) {
                clearTimeout(this.pagesRetryTimeout);
                this.pagesRetryTimeout = undefined;
            }
        }
    };

    /** pages the adapter knows - navigation targets of the item dialog; retried while the adapter starts */
    private async loadPagesList(): Promise<void> {
        if (!this.state.alive) {
            return;
        }
        const instance = this.props.oContext.instance ?? '0';
        let list: string[] = [];
        try {
            const raw = await this.props.oContext.socket.sendTo(
                `${ADAPTER_NAME}.${instance}`,
                SENDTO_GET_PAGES_All_COMMAND,
                null,
            );
            list = Array.isArray(raw) ? raw : Array.isArray(raw?.result) ? raw.result : [];
        } catch (e) {
            console.warn('[ScreensaverConfig] getAllPages failed', e);
        }
        if (list.length === 0) {
            if (this.pagesRetryTimeout) {
                clearTimeout(this.pagesRetryTimeout);
            }
            this.pagesRetryTimeout = setTimeout(() => void this.loadPagesList(), PAGES_RETRY_MS);
            return;
        }
        this.setState({ pagesList: Array.from(new Set(list)) } as ScreensaverConfigManagerState);
    }

    /** page item templates the adapter knows (main.ts getPageItemTemplates) - the admin must not import them */
    private async loadTemplates(): Promise<void> {
        if (!this.state.alive) {
            return;
        }
        const instance = this.props.oContext.instance ?? '0';
        try {
            const raw = await this.props.oContext.socket.sendTo(
                `${ADAPTER_NAME}.${instance}`,
                SENDTO_GET_PAGE_ITEM_TEMPLATES_COMMAND,
                {},
            );
            const list: PageItemTemplateInfo[] = Array.isArray(raw)
                ? raw
                : Array.isArray(raw?.result)
                  ? raw.result
                  : [];
            this.setState({
                templates: list.filter(t => t && typeof t.name === 'string' && t.name !== ''),
            } as ScreensaverConfigManagerState);
        } catch (e) {
            console.warn('[ScreensaverConfig] getPageItemTemplates failed', e);
        }
    }

    /** installed instances of the supported weather adapters (main.ts getWeatherEntity, like the global settings page) */
    private async loadWeatherEntities(): Promise<void> {
        if (!this.state.alive) {
            return;
        }
        const instance = this.props.oContext.instance ?? '0';
        try {
            const raw = await this.props.oContext.socket.sendTo(
                `${ADAPTER_NAME}.${instance}`,
                SENDTO_GET_WEATHER_ENTITY_COMMAND,
                {},
            );
            const list: { value: string; label: string }[] = Array.isArray(raw)
                ? raw
                : Array.isArray(raw?.result)
                  ? raw.result
                  : [];
            // the first entry of the adapter is "custom" (no instance) - the editor has its own choices for that
            this.setState({
                weatherEntities: list.filter(e => e && typeof e.value === 'string' && e.value !== ''),
            } as ScreensaverConfigManagerState);
        } catch (e) {
            console.warn('[ScreensaverConfig] getWeatherEntity failed', e);
        }
    }

    private save(entries: ScreensaverEntry[]): void {
        this.setState({ entries } as ScreensaverConfigManagerState);
        void this.saveAsync(entries, this.notifyMigrated ? this.state.notifyList : undefined);
    }

    /**
     * stores the table and - when given - the shared notification list in one change: onChange copies the data
     * of the props, a second call right after the first would drop the first value
     *
     * @param entries screensaver table
     * @param notifyList shared notification list, undefined = unchanged
     */
    private async saveAsync(entries: ScreensaverEntry[], notifyList?: ScreensaverNotifyConfig[]): Promise<void> {
        if (!notifyList) {
            await this.onChange(this.props.attr, entries);
            return;
        }
        this.notifyMigrated = false;
        const data = JSON.parse(JSON.stringify(this.props.data ?? {}));
        ConfigGeneric.setValue(data, this.props.attr, entries);
        ConfigGeneric.setValue(data, NOTIFY_ATTR, notifyList);
        await new Promise<void>(resolve => this.props.onChange(data, undefined, resolve));
    }

    /**
     * the notification dialog of a screensaver was applied: the shared list and the notifications the entry uses;
     * ids of deleted notifications are removed from all entries
     *
     * @param updated the entry with its notification ids
     * @param notifyList the edited shared list
     */
    private handleNotifyChange = (updated: ScreensaverEntry, notifyList: ScreensaverNotifyConfig[]): void => {
        const known = new Set(notifyList.map(n => n.id));
        const entries = this.state.entries.map(e => {
            const source = e.name === updated.name ? updated : e;
            if (!source.notify) {
                return source;
            }
            const notify = source.notify.filter(id => known.has(id));
            if (notify.length === source.notify.length) {
                return source;
            }
            const out: ScreensaverEntry = { ...source, notify };
            if (!notify.length) {
                delete out.notify;
            }
            return out;
        });
        this.setState({ entries, notifyList } as ScreensaverConfigManagerState);
        void this.saveAsync(entries, notifyList);
    };

    private handleAdd = (): void => {
        const name = this.state.newName.trim();
        if (!name || this.state.entries.some(e => e.name === name)) {
            return;
        }
        const entries = [...this.state.entries, emptyScreensaverEntry(name, 'standard')];
        this.save(entries);
        this.setState({ selected: name, newName: '' } as ScreensaverConfigManagerState);
    };

    private handleDeleteConfirm = (): void => {
        const name = this.state.confirmDeleteName;
        if (name === null) {
            return;
        }
        const entries = this.state.entries.filter(e => e.name !== name);
        this.save(entries);
        this.setState({
            confirmDeleteName: null,
            selected: this.state.selected === name ? (entries[0]?.name ?? '') : this.state.selected,
        } as ScreensaverConfigManagerState);
    };

    private handleEntryChange = (updated: ScreensaverEntry): void => {
        this.save(this.state.entries.map(e => (e.name === updated.name ? updated : e)));
    };

    private handleNameChange = (oldName: string, newName: string): void => {
        if (!newName.trim()) {
            return;
        }
        this.save(this.state.entries.map(e => (e.name === oldName ? { ...e, name: newName } : e)));
        this.setState({ selected: newName } as ScreensaverConfigManagerState);
    };

    private panels(): AdminPanelConfig[] {
        return Array.isArray(this.props.data?.panels) ? this.props.data.panels : [];
    }

    /** configured panels no entry is assigned to - they keep the screensaver of the script */
    private unassignedPanels(): string[] {
        const used = new Set(this.state.entries.flatMap(e => e.panels ?? []));
        return this.panels()
            .filter(p => p.topic && !used.has(p.topic))
            .map(p => p.name || p.topic!);
    }

    private renderList(): React.JSX.Element {
        const { entries, selected, newName, alive } = this.state;
        const nameTaken = entries.some(e => e.name === newName.trim());
        return (
            <Box
                sx={{
                    width: { xs: '100%', md: '22%' },
                    pr: { xs: 0, md: 1 },
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                }}
            >
                <Typography
                    variant="h6"
                    sx={{ fontWeight: 600, color: 'primary.main', fontSize: '1rem' }}
                >
                    {this.getText('screensaver_tab_title')}
                    <DocHelp topic="screensaver.create" />
                </Typography>
                <Paper
                    sx={{ p: 0, backgroundColor: 'transparent' }}
                    elevation={0}
                >
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-end' }}>
                        <TextField
                            fullWidth
                            disabled={!alive}
                            variant="standard"
                            label={this.getText('screensaver_new')}
                            value={newName}
                            onChange={e => this.setState({ newName: e.target.value } as ScreensaverConfigManagerState)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    this.handleAdd();
                                }
                            }}
                            error={nameTaken}
                            helperText={nameTaken ? this.getText('screensaver_name_exists') : undefined}
                            slotProps={{ input: { sx: { px: 1 } } }}
                        />
                        <Button
                            size="small"
                            variant="contained"
                            onClick={this.handleAdd}
                            disabled={!alive || !newName.trim() || nameTaken}
                        >
                            +
                        </Button>
                    </Box>
                </Paper>
                <Paper
                    sx={{ overflow: 'auto', p: 0, backgroundColor: 'transparent', mt: 1 }}
                    elevation={0}
                >
                    {entries.length === 0 ? (
                        <Typography
                            variant="body2"
                            color="text.secondary"
                        >
                            {this.getText('no_screensavers')}
                        </Typography>
                    ) : (
                        entries.map(e => (
                            <Box
                                key={e.name}
                                data-screensaver-row={e.name}
                                onClick={() => this.setState({ selected: e.name, highlight: undefined })}
                                sx={{
                                    p: 1,
                                    borderRadius: 1,
                                    cursor: 'pointer',
                                    backgroundColor: selected === e.name ? 'action.selected' : 'transparent',
                                    mb: 0.5,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    '&:hover .delete-icon': { opacity: 1 },
                                }}
                            >
                                <Box sx={{ flex: 1, overflow: 'hidden' }}>
                                    <Typography
                                        variant="body2"
                                        sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                    >
                                        {e.name}
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        sx={{
                                            display: 'block',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {this.getText(`screensaver_mode_${e.mode}`)}
                                        {' · '}
                                        {(e.panels ?? []).length
                                            ? (e.panels ?? [])
                                                  .map(t => this.panels().find(p => p.topic === t)?.name || t)
                                                  .join(', ')
                                            : this.getText('screensaver_panels_none_short')}
                                    </Typography>
                                </Box>
                                <Tooltip title={this.getText('Delete')}>
                                    <span>
                                        <IconButton
                                            disabled={!alive}
                                            className="delete-icon"
                                            edge="end"
                                            size="small"
                                            onClick={ev => {
                                                ev.stopPropagation();
                                                this.setState({
                                                    confirmDeleteName: e.name,
                                                } as ScreensaverConfigManagerState);
                                            }}
                                            sx={{
                                                color: 'error.main',
                                                opacity: { xs: 1, md: 0 },
                                                transition: 'opacity 0.2s',
                                            }}
                                        >
                                            <DeleteOutlineIcon fontSize="small" />
                                        </IconButton>
                                    </span>
                                </Tooltip>
                            </Box>
                        ))
                    )}
                </Paper>
                {this.unassignedPanels().length > 0 && (
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_unassigned_panels').replace(
                            '%s',
                            this.unassignedPanels().join(', '),
                        )}
                    </Typography>
                )}
                <Divider sx={{ my: 1 }} />
                <DocButton topic="screensaver.page" />
            </Box>
        );
    }

    private renderEditor(): React.JSX.Element {
        const { entries, selected, alive, pagesList } = this.state;
        const entry = entries.find(e => e.name === selected);
        if (!entry) {
            return (
                <Box>
                    <Typography variant="h6">{this.getText('screensaver_select_item')}</Typography>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 2 }}
                    >
                        {this.getText('screensaver_select_description')}
                    </Typography>
                </Box>
            );
        }
        const data = this.props.data ?? {};
        return (
            <ScreensaverEditor
                entry={entry}
                entries={entries}
                panels={this.panels()}
                globalFormats={{
                    weekdayFormat: data.weekdayFormat,
                    monthFormat: data.monthFormat,
                    yearFormat: data.yearFormat,
                }}
                onEntryChange={this.handleEntryChange}
                notifyList={this.state.notifyList}
                onNotifyChange={this.handleNotifyChange}
                onNameChange={this.handleNameChange}
                getText={key => this.getText(key)}
                oContext={this.props.oContext}
                theme={this.props.theme}
                themeName={this.props.themeName}
                alive={alive}
                pagesList={pagesList}
                pageEntries={Array.isArray(data.pageConfig) ? data.pageConfig : []}
                weatherEntities={this.state.weatherEntities}
                templates={this.state.templates}
                highlight={this.state.highlight}
                globalWeatherEntity={typeof data.weatherEntity === 'string' ? data.weatherEntity : ''}
            />
        );
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        return (
            <Box
                sx={{
                    height: 'calc(100vh - 64px)',
                    display: 'flex',
                    flexDirection: { xs: 'column', md: 'row' },
                    p: 1,
                }}
            >
                {this.renderList()}
                <ConfirmDialog
                    open={this.state.confirmDeleteName !== null}
                    onClose={() => this.setState({ confirmDeleteName: null } as ScreensaverConfigManagerState)}
                    onConfirm={this.handleDeleteConfirm}
                    title={this.getText('screensaver_delete_confirm_title')}
                    description={`${this.getText('screensaver_delete_confirm_text')}: ${this.state.confirmDeleteName ?? ''}`}
                    cancelText={this.getText('Cancel1')}
                    confirmText={this.getText('Delete')}
                    ariaTitleId="screensaver-delete-confirm-title"
                    ariaDescId="screensaver-delete-confirm-description"
                />
                <Box
                    sx={{
                        width: { xs: '100%', md: '78%' },
                        pl: { xs: 0, md: 2 },
                        mt: { xs: 2, md: 0 },
                        borderLeft: { xs: 'none', md: '1px solid' },
                        borderColor: 'divider',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    <Paper
                        sx={{ height: '100%', p: 2, overflow: 'auto', display: 'flex', flexDirection: 'column' }}
                        elevation={1}
                    >
                        {this.renderEditor()}
                    </Paper>
                </Box>
            </Box>
        );
    }
}

export default ScreensaverConfigManager;
