import React from 'react';
import { Box, Typography } from '@mui/material';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import type {
    PageConfigEntry,
    NavigationAssignmentList,
    MenuEntry,
    AdminPanelConfig,
    PowerEntry,
    ScrollCard,
} from '../../src/lib/types/adminShareConfig';
import { closeNavigationChain } from '../../src/lib/types/navigationEdit';
import { deviceDetailsLearnedOf, type DeviceDetailsLearned } from '../../src/lib/types/deviceDetails';
import {
    ADAPTER_NAME,
    assignMissingItemIds,
    dropScriptNavigation,
    emptyChartEntry,
    emptyPChartEntry,
    emptyThermo2Entry,
    emptyThermoEntry,
    emptyMediaEntry,
    emptyPowerSlot,
    isMainPageEntry,
    isPageLinkEntry,
    isScrollCard,
    mainPageName,
    normalizeTrashItems,
    pageLinkCard,
    SENDTO_GET_PAGES_All_COMMAND,
    popupPageCard,
    emptyPopupPageEntry,
    isPopupPageEntry,
} from '../../src/lib/types/adminShareConfig';
import {
    PageConfigLayout,
    canCreateForCardType,
    filterEntriesByCardType,
    type PageCardType,
} from './components/PageConfigLayout';
import { PageAlarmEditor } from './components/PageAlarmEditor';
import { PageMenuEditor } from './components/PageMenuEditor';
import { PagePowerEditor } from './components/PagePowerEditor';
import { PageQREditor } from './components/PageQREditor';
import { PageTrashEditor } from './components/PageTrashEditor';
import { takeConfigDeepLink, takeRequestedPageConfig } from './pageConfigLink';
import { PAGE_CONFIG_TAB } from '../../src/lib/types/stateUsages';
import { PageChartEditor } from './components/PageChartEditor';
import { PagePChartEditor } from './components/PagePChartEditor';
import { PageThermo2Editor } from './components/PageThermo2Editor';
import { PageThermoEditor } from './components/PageThermoEditor';
import { PageMediaEditor } from './components/PageMediaEditor';
import type { PageCommonFields } from './components/NavigationAssignmentPanel';
import { PageLinkEditor } from './components/PageLinkEditor';
import { KnobPageNotice } from './components/KnobPageNotice';
import { PopupPageEditor } from './components/PopupPageEditor';
import { DocHelp } from './components/DocHelp';

/**
 * @param entry a page of the configuration
 * @returns true for a page that pages through its items and has the settings for it
 */
function hasScrollFields(entry: PageConfigEntry): entry is Extract<PageConfigEntry, { card: ScrollCard }> {
    return isScrollCard(entry.card);
}

interface PageConfigManagerState extends ConfigGenericState {
    entries: PageConfigEntry[];
    selected: string;
    selectedCardType: PageCardType;
    pagesList: string[];
    alive: boolean;
    pagesRetryCount: number;
    /** Enthält navigationNodes pro panelTopic – wird an Kindkomponenten weitergegeben */
    panelPagesMap: Record<string, string[]>;
    /**
     * Item of the selected page a deep link of the objects tab ("Used in") points to: marked and scrolled into
     * view, cleared when another page is selected
     */
    highlightIndex?: number;
}

class PageConfigManager extends ConfigGeneric<ConfigGenericProps & { theme?: any }, PageConfigManagerState> {
    private pagesRetryTimeout?: NodeJS.Timeout;
    /** retry of {@link scrollToSelectedPage} */
    private rowScrollTimeout?: ReturnType<typeof setTimeout>;
    private _subscribedPanelObjectIds = new Set<string>();

    constructor(props: ConfigGenericProps & { theme?: any }) {
        super(props);
        const saved = ConfigGeneric.getValue(props.data, props.attr);
        const entries: PageConfigEntry[] = Array.isArray(saved) ? (saved as PageConfigEntry[]) : [];
        // A page requested from the navigation flow is preselected - it may have been deleted
        // meanwhile, then the list opens as usual.
        const requested = takeRequestedPageConfig();
        // a deep link of the objects tab ("Used in") wins: page and item
        const link = takeConfigDeepLink(PAGE_CONFIG_TAB);
        const linked =
            link?.tab === PAGE_CONFIG_TAB && entries.some(e => e.uniqueName === link.page) ? link : undefined;
        this.state = {
            ...(this.state as ConfigGenericState),
            entries,
            selected: linked
                ? linked.page
                : requested && entries.some(e => e.uniqueName === requested)
                  ? requested
                  : '',
            highlightIndex: linked?.index,
            selectedCardType: 'all', // Default: alle anzeigen
            pagesList: [],
            alive: false,
            pagesRetryCount: 0,
            panelPagesMap: {},
        };
    }

    componentWillUnmount(): void {
        window.removeEventListener('hashchange', this.onHashChange);
        if (this.rowScrollTimeout) {
            clearTimeout(this.rowScrollTimeout);
        }
        if (this.pagesRetryTimeout) {
            clearTimeout(this.pagesRetryTimeout);
        }
        const instance = this.props.oContext.instance ?? '0';
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
            this.onAliveChanged,
        );
        // Panel-Objekt-Subscriptions aufräumen
        const socket = this.props.oContext?.socket;
        if (socket) {
            for (const id of this._subscribedPanelObjectIds) {
                void socket.unsubscribeObject(id, this.onPanelObjectChanged);
            }
        }
        this._subscribedPanelObjectIds.clear();
    }

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        window.addEventListener('hashchange', this.onHashChange);
        if (this.state.highlightIndex !== undefined || this.state.selected) {
            this.scrollToSelectedPage();
        }

        const instance = this.props.oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;

        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            const isAlive = !!state?.val;
            this.setState({ alive: isAlive } as PageConfigManagerState);

            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);

            if (isAlive) {
                await this.loadPagesList();
            }
        } catch (error) {
            console.error('[PageConfig] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false } as PageConfigManagerState);
        }
        // Panel-Objekt-Subscriptions für navigationNodes (einmalig beim Mount)
        await this.updatePanelObjectSubscriptions();
        // a configuration that already lost a top button must not be saved again unnoticed
        this.checkAlarmButtons(this.state.entries);
    }

    componentDidUpdate(prevProps: Readonly<ConfigGenericProps & { theme?: any }>): void {
        const prevPanels = prevProps.data?.panels;
        const nextPanels = this.props.data?.panels;
        const prevInstance = prevProps.oContext?.instance;
        const nextInstance = this.props.oContext?.instance;
        if (prevPanels !== nextPanels || prevInstance !== nextInstance) {
            void this.updatePanelObjectSubscriptions();
        }
    }

    /**
     * Wird aufgerufen, wenn sich ein Panel-Objekt (panels.${id}) ändert.
     * Liest navigationNodes und aktualisiert panelPagesMap.
     *
     * @param id
     * @param obj
     */
    private onPanelObjectChanged = (id: string, obj: ioBroker.Object | null | undefined): void => {
        const nodes: string[] = Array.isArray(obj?.native?.navigationNodes)
            ? (obj.native.navigationNodes as string[])
            : [];
        const instance = this.props.oContext?.instance ?? '0';
        const panels: AdminPanelConfig[] = Array.isArray(this.props.data?.panels) ? this.props.data.panels : [];
        const panel = panels.find(p => p.id && `${ADAPTER_NAME}.${instance}.panels.${p.id}` === id);
        if (!panel?.topic) {
            return;
        }
        this.setState(prev => ({
            panelPagesMap: { ...prev.panelPagesMap, [panel.topic!]: nodes },
        }));
    };

    /**
     * Synchronisiert die Objekt-Subscriptions mit den konfigurierten Panels.
     * Beim ersten Abonnieren wird der aktuelle Wert sofort geladen.
     */
    private async updatePanelObjectSubscriptions(): Promise<void> {
        const socket = this.props.oContext?.socket;
        if (!socket) {
            return;
        }
        const instance = this.props.oContext?.instance ?? '0';
        const panels: AdminPanelConfig[] = Array.isArray(this.props.data?.panels) ? this.props.data.panels : [];
        const wantedIds = new Set(panels.filter(p => p.id).map(p => `${ADAPTER_NAME}.${instance}.panels.${p.id}`));

        // Nicht mehr benötigte abmelden
        for (const id of this._subscribedPanelObjectIds) {
            if (!wantedIds.has(id)) {
                try {
                    await socket.unsubscribeObject(id, this.onPanelObjectChanged);
                } catch (e) {
                    console.warn(`[PageConfigManager] unsubscribeObject failed for ${id}`, e);
                }
                this._subscribedPanelObjectIds.delete(id);
            }
        }

        // Neue abonnieren + Initialwert laden
        for (const id of wantedIds) {
            if (!this._subscribedPanelObjectIds.has(id)) {
                try {
                    await socket.subscribeObject(id, this.onPanelObjectChanged);
                    this._subscribedPanelObjectIds.add(id);
                    const obj: ioBroker.Object | null | undefined = await socket.getObject(id);
                    const nodes: string[] = Array.isArray(obj?.native?.navigationNodes)
                        ? (obj.native.navigationNodes as string[])
                        : [];
                    const panel = panels.find(p => p.id && `${ADAPTER_NAME}.${instance}.panels.${p.id}` === id);
                    if (panel?.topic) {
                        this.setState(prev => ({
                            panelPagesMap: { ...prev.panelPagesMap, [panel.topic!]: nodes },
                        }));
                    }
                } catch (e) {
                    console.warn(`[PageConfigManager] subscribeObject/getObject failed for ${id}`, e);
                }
            }
        }
    }

    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            this.setState({ alive: isAlive } as PageConfigManagerState);

            if (!wasAlive && isAlive && (!this.state.pagesList || this.state.pagesList.length === 0)) {
                void this.loadPagesList();
            }

            if (wasAlive && !isAlive && this.pagesRetryTimeout) {
                clearTimeout(this.pagesRetryTimeout);
                this.pagesRetryTimeout = undefined;
            }
        }
    };

    private async loadPagesList(): Promise<void> {
        if (!this.state.alive) {
            console.log('[PageConfig] Adapter not alive, skipping pages load');
            return;
        }

        const pages: string[] = [];
        if (this.props.oContext && this.props.oContext.socket) {
            const instance = this.props.oContext.instance ?? '0';
            const target = `${ADAPTER_NAME}.${instance}`;
            try {
                const rawPages = await this.props.oContext.socket.sendTo(target, SENDTO_GET_PAGES_All_COMMAND, null);
                let list: string[] = [];
                if (Array.isArray(rawPages)) {
                    list = rawPages;
                } else if (rawPages && Array.isArray(rawPages.result)) {
                    list = rawPages.result;
                }
                for (const name of list) {
                    pages.push(name);
                }

                if (list.length === 0) {
                    const currentRetryCount = this.state.pagesRetryCount || 0;
                    const retryDelay = 3000;

                    console.log(
                        `[PageConfig] Got empty pages array, retrying in ${retryDelay}ms (attempt ${currentRetryCount + 1})`,
                    );

                    this.setState({ pagesRetryCount: currentRetryCount + 1 } as PageConfigManagerState);

                    if (this.pagesRetryTimeout) {
                        clearTimeout(this.pagesRetryTimeout);
                    }

                    this.pagesRetryTimeout = setTimeout(() => {
                        if (this.state.alive) {
                            void this.loadPagesList();
                        } else {
                            console.log('[PageConfig] Adapter went offline, cancelling pages retry');
                        }
                    }, retryDelay);

                    return;
                } else if (list.length > 0) {
                    console.log(
                        `[PageConfig] Successfully loaded ${list.length} pages after ${this.state.pagesRetryCount || 0} retries`,
                    );
                    this.setState({ pagesRetryCount: 0 } as PageConfigManagerState);
                    if (this.pagesRetryTimeout) {
                        clearTimeout(this.pagesRetryTimeout);
                        this.pagesRetryTimeout = undefined;
                    }
                }
            } catch (error) {
                const currentRetryCount = this.state.pagesRetryCount || 0;
                const retryDelay = 3000;

                console.log(
                    `[PageConfig] Error loading pages, retrying in ${retryDelay}ms (attempt ${currentRetryCount + 1}): ${String(error)}`,
                );

                this.setState({ pagesRetryCount: currentRetryCount + 1 } as PageConfigManagerState);

                if (this.pagesRetryTimeout) {
                    clearTimeout(this.pagesRetryTimeout);
                }

                this.pagesRetryTimeout = setTimeout(() => {
                    if (this.state.alive) {
                        void this.loadPagesList();
                    } else {
                        console.log('[PageConfig] Adapter went offline, cancelling pages retry after error');
                    }
                }, retryDelay);

                return;
            }
        } else {
            console.log('[PageConfig] No socket available for sendTo');
            return;
        }

        this.setState({ pagesList: Array.from(new Set(pages)) } as PageConfigManagerState);
    }

    /**
     * The one way the pages of this table are written: page items without an id get one here, so they do when they are
     * created and all older ones with the first change. Opening the admin writes nothing.
     *
     * @param updated the new table
     */
    private commitEntries(updated: PageConfigEntry[]): void {
        const stamped = [...assignMissingItemIds(updated)];
        this.setState({ entries: stamped } as PageConfigManagerState);
        void this.onChange(this.props.attr, stamped);
    }

    private handleAdd = (name: string, cardType: PageCardType): void => {
        if (!canCreateForCardType(cardType)) {
            return; // Sollte nicht vorkommen (Button ist disabled)
        }
        if (name.trim() === mainPageName) {
            return; // Reservierter Name - Button ist disabled, hier nur zur Sicherheit
        }

        let newEntry: PageConfigEntry;

        if (cardType === 'cardAlarm') {
            // an alarm system is the common case and needs both top buttons from the start,
            // otherwise the new page stays without any button in one of its two states
            newEntry = {
                card: 'cardAlarm',
                uniqueName: name,
                headline: name,
                alarmType: 'alarm',
                button1: this.getText('unlock_button_default_arm'),
                button2: '',
                button3: '',
                button4: '',
                button5: this.getText('unlock_button_default_disarm'),
                button6: '',
                button7: '',
                button8: '',
                pin: 0,
            };
        } else if (cardType === 'cardQR') {
            newEntry = {
                card: 'cardQR',
                uniqueName: name,
                headline: name,
                ssidUrlTel: '',
                wlantype: 'WPA2',
                wlanhidden: false,
                pwdhidden: false,
                setState: '',
                selType: 0,
            };
        } else if (cardType === 'cardTrash') {
            newEntry = {
                card: 'cardTrash',
                uniqueName: name,
                headline: name,
                countItems: 4, // Default: 4 Müllarten
                trashImport: true, // Default: Import from iCal Adapter
                trashState: '',
                trashFile: '',
                items: normalizeTrashItems(undefined),
            };
        } else if (cardType === 'cardPower') {
            newEntry = {
                card: 'cardPower',
                uniqueName: name,
                headline: name,
                leftTop: emptyPowerSlot(),
                leftMiddle: emptyPowerSlot(),
                leftBottom: emptyPowerSlot(),
                rightTop: emptyPowerSlot(),
                rightMiddle: emptyPowerSlot(),
                rightBottom: emptyPowerSlot(),
                homeTop: { state: '', valueDecimal: 0, valueUnit: 'W' },
                homeBot: {
                    state: '',
                    valueDecimal: 0,
                    valueUnit: 'W',
                    selInternalCalculation: false,
                    selPowerSupply: [],
                },
            } satisfies PowerEntry;
        } else if (cardType === 'cardChart') {
            newEntry = emptyChartEntry(name);
        } else if (cardType === 'cardPChart') {
            newEntry = emptyPChartEntry(name);
        } else if (cardType === 'cardThermo2') {
            newEntry = emptyThermo2Entry(name);
        } else if (cardType === 'cardThermo') {
            newEntry = emptyThermoEntry(name);
        } else if (cardType === 'cardMedia') {
            newEntry = emptyMediaEntry(name);
        } else if (cardType === popupPageCard) {
            newEntry = emptyPopupPageEntry(name);
        } else if (cardType === pageLinkCard) {
            newEntry = { card: pageLinkCard, uniqueName: name, headline: '', target: '' };
        } else if (
            cardType === 'pageMenu' ||
            cardType === 'cardGrid' ||
            cardType === 'cardGrid2' ||
            cardType === 'cardGrid3' ||
            cardType === 'cardEntities' ||
            cardType === 'cardSchedule'
        ) {
            const menuCard: MenuEntry['card'] = cardType === 'pageMenu' ? 'cardGrid' : cardType;
            newEntry = {
                card: menuCard,
                uniqueName: name,
                headline: name,
                pageItems: [],
            } satisfies MenuEntry;
        } else {
            return; // Unbekannter Typ
        }

        const updated = [...this.state.entries, newEntry];
        this.commitEntries(updated);
        this.checkAlarmButtons(updated);
    };

    /**
     * Deletes a page. With `closeChain` the pages that swipe to it take over its prev/next first,
     * so the chain of every panel closes instead of ending at a page that no longer exists.
     *
     * @param name `uniqueName` of the page.
     * @param closeChain Whether the prev/next gap is closed, asked in the confirmation.
     */
    private handleDelete = (name: string, closeChain: boolean): void => {
        const entries = closeChain ? closeNavigationChain(this.state.entries, name) : this.state.entries;
        const updated = entries.filter(e => e.uniqueName !== name);
        this.commitEntries(updated);
        this.checkAlarmButtons(updated);

        const filteredAfterDelete = filterEntriesByCardType(updated, this.state.selectedCardType);

        const newSelected = filteredAfterDelete.length > 0 ? filteredAfterDelete[0].uniqueName : '';
        this.setState({ selected: newSelected } as PageConfigManagerState);
    };

    private handleAssign = (uniqueName: string, assignments: NavigationAssignmentList): void => {
        const updated = this.state.entries.map(it =>
            it.uniqueName === uniqueName ? dropScriptNavigation({ ...it, navigationAssignment: assignments }) : it,
        );
        this.commitEntries(updated);
    };

    /**
     * Blocks saving while an alarm system misses one of its two top buttons.
     *
     * The panel shows `button1` while the page is disarmed and `button5` while it is armed. Without
     * them the card has no button at all in that state and the user cannot leave it, so the empty
     * field is reported to the admin and the save button stays disabled. Type `unlock` needs one
     * button only and is not checked.
     *
     * @param entries Current page configuration.
     */
    private checkAlarmButtons(entries: PageConfigEntry[]): void {
        const broken = entries.find(
            entry => entry.card === 'cardAlarm' && entry.alarmType === 'alarm' && (!entry.button1 || !entry.button5),
        );
        if (broken) {
            this.props.onError(this.props.attr, this.getText('unlock_buttons_required'));
        } else {
            this.props.onError(this.props.attr);
        }
    }

    /**
     * Device with details: a saved item changed the learned ticks of its adapter - an own attribute of the native
     * configuration, it stays when items are deleted. Written a moment after the page item (json-config writes one
     * attribute per change, like its own dependent changes).
     *
     * @param learned the learned ticks per adapter
     */
    private handleDeviceDetailsLearnedChange = (learned: DeviceDetailsLearned): void => {
        setTimeout(() => void this.onChange('deviceDetailsLearned', learned), 50);
    };

    private handleEntryChange = (updatedEntry: PageConfigEntry): void => {
        const updated = this.state.entries.map(it => (it.uniqueName === updatedEntry.uniqueName ? updatedEntry : it));
        this.commitEntries(updated);
        this.checkAlarmButtons(updated);
    };

    /**
     * Selects a page of the list. A page hidden by the page type filter switches the filter to
     * all pages, otherwise the selection would not be visible.
     *
     * @param selected uniqueName of the page
     */
    /**
     * A deep link while the tab is open already (another link of the objects tab).
     */
    private onHashChange = (): void => {
        const link = takeConfigDeepLink(PAGE_CONFIG_TAB);
        if (link?.tab !== PAGE_CONFIG_TAB || !this.state.entries.some(e => e.uniqueName === link.page)) {
            return;
        }
        this.setState({ selected: link.page, selectedCardType: 'all', highlightIndex: link.index }, () =>
            this.scrollToSelectedPage(),
        );
    };

    /**
     * Scrolls the page list to the selected page (after a deep link). The list shows its rows only once the
     * configuration is loaded - tried again for a few seconds until the row is there.
     *
     * @param attempt number of the try
     */
    private scrollToSelectedPage(attempt = 0): void {
        const selected = this.state.selected;
        if (this.rowScrollTimeout) {
            clearTimeout(this.rowScrollTimeout);
            this.rowScrollTimeout = undefined;
        }
        if (!selected || typeof document === 'undefined') {
            return;
        }
        const row = document.querySelector(`[data-page-row="${CSS.escape(selected)}"]`);
        if (row) {
            row.scrollIntoView({ block: 'nearest' });
        } else if (attempt < 30) {
            this.rowScrollTimeout = setTimeout(() => this.scrollToSelectedPage(attempt + 1), 300);
        }
    }

    private handleSelectPage = (selected: string): void => {
        // a page that was just added is not in the state yet - it matches the current filter anyway
        const known = this.state.entries.some(e => e.uniqueName === selected);
        const visible =
            !known ||
            filterEntriesByCardType(this.state.entries, this.state.selectedCardType).some(
                e => e.uniqueName === selected,
            );
        if (visible) {
            this.setState({ selected, highlightIndex: undefined });
        } else {
            this.setState({ selected, highlightIndex: undefined, selectedCardType: 'all' });
        }
    };

    private handleCardTypeChange = (cardType: PageCardType): void => {
        // Beim Wechsel des Card-Typs: filtere Einträge und wähle ersten passenden aus
        const filteredEntries = filterEntriesByCardType(this.state.entries, cardType);
        const newSelected = filteredEntries.length > 0 ? filteredEntries[0].uniqueName : '';
        this.setState({ selectedCardType: cardType, selected: newSelected } as PageConfigManagerState);
    };

    private handleCommonFieldsChange = (uniqueName: string, fields: Partial<PageCommonFields>): void => {
        const updated = this.state.entries.map(it =>
            it.uniqueName === uniqueName ? dropScriptNavigation({ ...it, ...fields }) : it,
        );
        this.commitEntries(updated);
    };

    private renderMiddlePanel(): React.JSX.Element {
        const { selected, entries, pagesList } = this.state;

        if (!selected) {
            return (
                <Box>
                    <Typography variant="h6">
                        {this.getText('select_item')}
                        <DocHelp topic="pages1.overview" />
                    </Typography>
                    <Box sx={{ mt: 2 }}>
                        <Typography
                            variant="body2"
                            color="text.secondary"
                        >
                            {this.getText('select_description')}
                        </Typography>
                    </Box>
                </Box>
            );
        }

        const currentEntry = entries.find(e => e.uniqueName === selected);
        if (!currentEntry) {
            return (
                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    {this.getText('Entry not found')}
                </Typography>
            );
        }

        if (isPageLinkEntry(currentEntry)) {
            return (
                <PageLinkEditor
                    entry={currentEntry}
                    entries={entries}
                    alive={this.state.alive}
                    onEntryChange={this.handleEntryChange}
                    onSelectPage={this.handleSelectPage}
                    getText={key => this.getText(key)}
                    socket={this.props.oContext?.socket}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (isPopupPageEntry(currentEntry)) {
            return (
                <PopupPageEditor
                    // another page starts without the name of the item of the one before
                    key={currentEntry.uniqueName}
                    entry={currentEntry}
                    onEntryChange={updated => this.handleEntryChange(updated)}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    alive={this.state.alive}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    pagesList={pagesList}
                    highlight={this.state.highlightIndex === 0}
                />
            );
        }

        // Render different panels based on card type
        if (currentEntry.card === 'cardAlarm') {
            return (
                <PageAlarmEditor
                    entry={currentEntry}
                    pagesList={pagesList}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (
            currentEntry.card === 'cardGrid' ||
            currentEntry.card === 'cardGrid2' ||
            currentEntry.card === 'cardGrid3' ||
            currentEntry.card === 'cardEntities' ||
            currentEntry.card === 'cardSchedule'
        ) {
            return (
                <PageMenuEditor
                    {...this.props}
                    entry={currentEntry}
                    highlightIndex={this.state.highlightIndex}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    expertMode={this.props.expertMode ?? false}
                    pagesList={pagesList}
                    panelPagesMap={this.state.panelPagesMap}
                    deviceDetailsLearned={deviceDetailsLearnedOf(this.props.data?.deviceDetailsLearned)}
                    onDeviceDetailsLearnedChange={this.handleDeviceDetailsLearnedChange}
                />
            );
        }

        if (currentEntry.card === 'cardQR') {
            return (
                <PageQREditor
                    {...this.props}
                    entry={currentEntry}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (currentEntry.card === 'cardTrash') {
            return (
                <PageTrashEditor
                    {...this.props}
                    entry={currentEntry}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (currentEntry.card === 'cardPower') {
            return (
                <PagePowerEditor
                    {...this.props}
                    entry={currentEntry}
                    onEntryChange={this.handleEntryChange}
                    theme={this.props.theme}
                    themeType={this.props.oContext?.themeType}
                />
            );
        }

        if (currentEntry.card === 'cardChart') {
            return (
                <PageChartEditor
                    {...this.props}
                    entry={currentEntry}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (currentEntry.card === 'cardPChart') {
            return (
                <PagePChartEditor
                    {...this.props}
                    entry={currentEntry}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (currentEntry.card === 'cardThermo2') {
            return (
                <PageThermo2Editor
                    {...this.props}
                    entry={currentEntry}
                    highlightIndex={this.state.highlightIndex}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    expertMode={this.props.expertMode ?? false}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    pagesList={pagesList}
                />
            );
        }

        if (currentEntry.card === 'cardThermo') {
            return (
                <PageThermoEditor
                    {...this.props}
                    entry={currentEntry}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                />
            );
        }

        if (currentEntry.card === 'cardMedia') {
            return (
                <PageMediaEditor
                    {...this.props}
                    entry={currentEntry}
                    highlightIndex={this.state.highlightIndex}
                    onEntryChange={this.handleEntryChange}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    expertMode={this.props.expertMode ?? false}
                    panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                    pagesList={pagesList}
                />
            );
        }

        return (
            <Typography variant="body2">
                {currentEntry.card} - {this.getText('coming_soon')}
            </Typography>
        );
    }

    /** service PIN of the instance, '' without one */
    private get servicePin(): string {
        const pin: unknown = this.props.data?.pw1;
        return typeof pin === 'string' ? pin : '';
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        const currentEntry = this.state.entries.find(e => e.uniqueName === this.state.selected);

        return (
            <PageConfigLayout
                entries={this.state.entries}
                selected={this.state.selected}
                selectedCardType={this.state.selectedCardType}
                onSelectedChange={this.handleSelectPage}
                onCardTypeChange={this.handleCardTypeChange}
                onAdd={this.handleAdd}
                onDelete={this.handleDelete}
                onAssign={this.handleAssign}
                oContext={this.props.oContext}
                getText={(key: string) => this.getText(key)}
                panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                servicePin={this.servicePin}
                pagesList={this.state.pagesList}
                navigationPanelProps={{
                    ...this.props,
                    data: this.props.data,
                    onChange: this.props.onChange,
                    onError: this.props.onError,
                    panelPagesMap: this.state.panelPagesMap,
                    allEntries: this.state.entries,
                    // Gemeinsame Felder für aktuellen Eintrag
                    commonFields: currentEntry
                        ? {
                              hidden: (currentEntry as any).hidden,
                              alwaysOn: (currentEntry as any).alwaysOn,
                              navigationAssignment: (currentEntry as any).navigationAssignment,
                              // Ohne dieses Feld bleibt die Startseiten-Checkbox immer leer und eine
                              // gesetzte Startseite lässt sich nicht wieder abwählen.
                              isMainPage: isMainPageEntry(currentEntry),
                              ...(hasScrollFields(currentEntry)
                                  ? {
                                        scrollPresentation: currentEntry.scrollPresentation,
                                        scrollType: currentEntry.scrollType,
                                        scrollAutoTiming: currentEntry.scrollAutoTiming,
                                    }
                                  : {}),
                          }
                        : undefined,
                    popupPage: isPopupPageEntry(currentEntry),
                    scrollCard: currentEntry && isScrollCard(currentEntry.card) ? currentEntry.card : undefined,
                    onCommonFieldsChange: currentEntry
                        ? (fields: Partial<PageCommonFields>) => {
                              this.handleCommonFieldsChange(currentEntry.uniqueName, fields);
                          }
                        : undefined,
                }}
            >
                {currentEntry && (
                    <KnobPageNotice
                        entry={currentEntry}
                        entries={this.state.entries}
                        panels={Array.isArray(this.props.data?.panels) ? this.props.data.panels : []}
                        servicePin={this.servicePin}
                        getText={(key: string) => this.getText(key)}
                        variant="alert"
                    />
                )}
                {this.renderMiddlePanel()}
            </PageConfigLayout>
        );
    }
}

export default PageConfigManager;
