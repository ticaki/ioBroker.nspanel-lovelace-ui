import React from 'react';
import isEqual from 'lodash/isEqual';
import {
    Box,
    Select,
    MenuItem,
    Button,
    Link,
    Snackbar,
    List,
    ListItem,
    ListItemButton,
    ListItemText,
    Divider,
    Typography,
    Alert,
    CircularProgress,
    IconButton,
    FormControl,
    FormControlLabel,
    RadioGroup,
    Radio,
    Checkbox,
    Tabs,
    Tab,
    TextField,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import NavigationIcon from '@mui/icons-material/Navigation';
import SettingsIcon from '@mui/icons-material/Settings';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import Tooltip from '@mui/material/Tooltip';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { I18n } from '@iobroker/gui-components';
import { DocHelp } from './DocHelp';
import {
    KNOB_LEVEL_ISSUE_KEYS,
    KNOB_PAGE_ISSUE_KEY,
    assignedPanels,
    knobLevelIssues,
    knobListUse,
    knobPageSupport,
    type KnobPageIssue,
} from '../knobAdmin';
import { popupPageNames } from '../popupPage';
import { KNOB_PAGE_LIST_MAX_ENTRIES, isKnobModel } from '../../../src/lib/types/knob';
import type {
    PanelInfo,
    AdminPanelConfig,
    NavigationAssignmentList,
    NavigationAssignment,
    PageConfigBaseFields,
    PageConfigEntry,
    PageScrollFields,
    PanelListEntry,
    ScrollCard,
} from '../../../src/lib/types/adminShareConfig';
import {
    // SENDTO_GET_PANELS_COMMAND,
    ADAPTER_NAME,
    ALL_PANELS_SPECIAL_ID,
    SENDTO_GET_PANEL_NAVIGATION_COMMAND,
    isMainPageEntry,
    screensaverTargetPage,
    mainPageName,
    scrollAutoTimingDefault,
    scrollHalfCards,
} from '../../../src/lib/types/adminShareConfig';

/** The four links a page stores per panel. */
type NavField = 'next' | 'prev' | 'home' | 'parent';

/** Spacing a navigation field label needs at its place in the panel. */
type NavFieldLabelSx = { mr?: number; mb?: number; display?: 'block' };

/** Where a navigation link leads to in the admin: an admin page or a system page that cannot be opened. */
type NavLinkTarget = { kind: 'page'; name: string } | { kind: 'system' };

/** fields of the page details: navigation flags of every page plus the paging of the menu cards */
export type PageCommonFields = PageConfigBaseFields & PageScrollFields;

// Special panel ID that the adapter will treat specially when present in assignments

type NavigationAssignmentPanelProps = {
    widthPercent?: number; // percent of container width
    // optional custom fetch function
    fetchPanels?: () => Promise<PanelInfo[]>;
    // currently selected uniqueName from parent
    uniqueName?: string;
    // current assignments for the selected uniqueName (provided by parent)
    currentAssignments?: NavigationAssignmentList;
    // called when assignments change: (uniqueName, assignments)
    onAssign?: (uniqueName: string, assignments: NavigationAssignmentList) => void;
    // optional tooltip texts for next/prev
    // Neu: Gemeinsame Felder
    commonFields?: PageCommonFields;
    onCommonFieldsChange?: (fields: Partial<PageCommonFields>) => void;
    /** card of the selected page when it pages through its items - shows the scroll settings */
    scrollCard?: ScrollCard;
    /** the selected page is the popup of a light or timer: it has no navigation of its own */
    popupPage?: boolean;
    /** Vom übergeordneten PageConfigManager bereitgestellt – navigationNodes pro panelTopic */
    panelPagesMap?: Record<string, string[]>;
    /** Alle Admin-Seiten, für die Startseiten- und Zielprüfung */
    allEntries?: PageConfigEntry[];
    /** Opens another admin page; without it the field labels stay plain text */
    onOpenPage?: (name: string) => void;
};

interface NavigationAssignmentPanelState extends ConfigGenericState {
    available: PanelInfo[];
    selectedTopic: string;
    added: PanelInfo[];
    // which added item is selected for editing navigation
    selectedAddedTopic?: string;
    // internal assignments state
    assignments: NavigationAssignmentList;
    // pages per panelTopic
    pagesMap: Record<string, string[]>;
    alive?: boolean;
    // toggle state for collapsible panel
    isCollapsed?: boolean;
    // loading states per topic
    isLoading: Record<string, boolean>;
    // last load time per topic for retry logic
    lastLoadTime: Record<string, number>;
    // focus tracking per topic for optimization
    focusReceived: Record<string, boolean>;
    // retry tracking removed - no longer needed
    // pending delete confirmation (mobile two-step delete)
    pendingDelete?: string;
    // active tab index
    activeTab?: number;
    // show system pages (///-prefixed) in the prev/next/parent/home dropdowns; ///unlock is always shown regardless
    showSystemPages: boolean;
    // a click on a navigation label led to a system page: shows the short notice
    systemPageNoticeOpen: boolean;
    /**
     * Navigation of all panels as the adapter resolved it (`getPanelNavigation`), read when the
     * panel opens and cached. `undefined` until the adapter answered.
     */
    panelNavigation?: PanelListEntry[];
}

/**
 * Checks whether a page name is a system page.
 *
 * System pages carry the `///` prefix (e.g. `///settings`). `///unlock` is exempt from this check
 * and always treated as a regular, selectable page.
 *
 * @param name Page name to check.
 * @returns `true` if the name is a system page other than `///unlock`.
 */
function isSystemPage(name: string): boolean {
    return name.startsWith('///') && name !== '///unlock' && name !== screensaverTargetPage;
}

/**
 * Reusable navigation assignment side panel (class-based)
 * - transparent background
 * - 2px border using theme secondary color
 * - user toggleable via handle
 */

/**
 * Reusable navigation assignment side panel (class-based)
 * - transparent background
 * - 2px border using theme secondary color
 * - user toggleable via handle
 */
class NavigationAssignmentPanel extends ConfigGeneric<
    ConfigGenericProps & NavigationAssignmentPanelProps,
    NavigationAssignmentPanelState
> {
    static defaultProps = {
        widthPercent: 30,
    };

    /** Menge der aktuell abonnierten Objekt-IDs für Panel-Objekte */
    private _subscribedObjectIds = new Set<string>();

    /** False after unmount - a late answer of the adapter must not touch the state any more. */
    private _mounted = false;

    /** Timer of the restart phase - see {@link startNavigationReload} */
    private _navigationReloadTimer?: ReturnType<typeof setTimeout>;

    /** End of the restart phase (ms since epoch) - see {@link startNavigationReload} */
    private _navigationReloadDeadline = 0;

    constructor(props: ConfigGenericProps & NavigationAssignmentPanelProps) {
        super(props);
        this.state = {
            ...this.state,
            available: [],
            selectedTopic: '',
            added: [],
            assignments: props.currentAssignments || [],
            pagesMap: {},
            alive: false,
            isCollapsed: !props.uniqueName, // Start collapsed only if no card is selected
            isLoading: {},
            lastLoadTime: {},
            focusReceived: {},
            activeTab: 0,
            showSystemPages: false,
            systemPageNoticeOpen: false,
        };
    }

    componentWillUnmount(): void {
        this._mounted = false;
        this.clearNavigationReloadTimer();
        // Unsubscribe from alive state changes
        if (this.props.oContext && this.props.oContext.socket) {
            const instance = this.props.oContext.instance ?? '0';
            this.props.oContext.socket.unsubscribeState(
                `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
                this.onAliveChanged,
            );
            // Alle Panel-Objekt-Subscriptions aufräumen
            for (const id of this._subscribedObjectIds) {
                void this.props.oContext.socket.unsubscribeObject(id, this.onPanelObjectChanged);
            }
            this._subscribedObjectIds.clear();
        }
    }

    async componentDidMount(): Promise<void> {
        void super.componentDidMount();
        this._mounted = true;

        // Get initial alive state and subscribe to changes
        if (this.props.oContext && this.props.oContext.socket) {
            const instance = this.props.oContext.instance ?? '0';
            const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;

            try {
                const state = await this.props.oContext.socket.getState(aliveStateId);
                const isAlive = !!state?.val;
                this.setState({ alive: isAlive });
                if (isAlive) {
                    void this.loadPanelNavigation();
                }

                // Subscribe to alive state changes
                await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
            } catch (error) {
                console.error('[NavigationAssignmentPanel] Failed to get alive state or subscribe:', error);
                this.setState({ alive: false });
            }
        }

        // load panels but do not auto-select anything so select stays on '—'
        await this.loadPanels(false);
        // initialize from incoming props once panels are available
        await this.applyAssignmentsFromProps(this.props.currentAssignments || []);
        // Falls der Parent bereits panelPagesMap liefert, initial synchronisieren
        if (this.props.panelPagesMap) {
            this.syncPagesMapFromProp(this.props.panelPagesMap);
        }
    }

    /**
     * Synchronisiert pagesMap mit dem vom Parent gelieferten panelPagesMap.
     * Aktualisiert alle bekannten Panel-Topics sowie ALL_PANELS_SPECIAL_ID.
     *
     * @param panelPagesMap
     */
    private syncPagesMapFromProp(panelPagesMap: Record<string, string[]>): void {
        this.setState(prev => {
            const nextPagesMap = { ...prev.pagesMap };
            // Pages für alle bekannten Panels aktualisieren
            for (const p of prev.available) {
                if (p.panelTopic && panelPagesMap[p.panelTopic] !== undefined) {
                    nextPagesMap[p.panelTopic] = this.sortNodes(panelPagesMap[p.panelTopic]);
                }
            }
            // ALL_PANELS_SPECIAL_ID neu berechnen, wenn in Benutzung
            if (prev.added.some(a => a.panelTopic === ALL_PANELS_SPECIAL_ID)) {
                const allNodes = new Set<string>();
                for (const p of prev.available) {
                    const nodes = panelPagesMap[p.panelTopic] ?? [];
                    for (const n of nodes) {
                        allNodes.add(n);
                    }
                }
                nextPagesMap[ALL_PANELS_SPECIAL_ID] = this.sortNodes([...allNodes]);
            }
            return { pagesMap: nextPagesMap };
        });
    }

    /**
     * Wird aufgerufen, wenn sich ein Panel-Objekt (panels.${id}) in ioBroker ändert.
     * Liest navigationNodes neu ein und aktualisiert pagesMap für alle betroffenen Topics.
     *
     * @param id
     * @param obj
     */
    private onPanelObjectChanged = (id: string, obj: ioBroker.Object | null | undefined): void => {
        const nodes: string[] = this.sortNodes(
            Array.isArray(obj?.native?.navigationNodes) ? (obj.native.navigationNodes as string[]) : [],
        );

        // Alle Topics die auf diese panel-id zeigen aktualisieren
        const affectedTopics = this.state.available
            .filter(p => {
                if (!p.id) {
                    return false;
                }
                const instance = this.props.oContext?.instance ?? '0';
                return id === `${ADAPTER_NAME}.${instance}.panels.${p.id}`;
            })
            .map(p => p.panelTopic);

        if (affectedTopics.length === 0) {
            return;
        }

        this.setState(prev => {
            const nextPagesMap = { ...prev.pagesMap };
            for (const topic of affectedTopics) {
                nextPagesMap[topic] = nodes;
            }
            // Falls ALL_PANELS_SPECIAL_ID geladen wurde, Merge neu berechnen
            if (prev.pagesMap[ALL_PANELS_SPECIAL_ID] !== undefined) {
                const allNodes = new Set<string>();
                for (const p of prev.available) {
                    const pNodes = p.panelTopic === affectedTopics[0] ? nodes : (prev.pagesMap[p.panelTopic] ?? []);
                    for (const n of pNodes) {
                        allNodes.add(n);
                    }
                }
                nextPagesMap[ALL_PANELS_SPECIAL_ID] = this.sortNodes([...allNodes]);
            }
            return { pagesMap: nextPagesMap };
        });
    };

    /**
     * Synchronisiert die Objekt-Subscriptions mit den aktuell bekannten Panels.
     * Neue Panels werden abonniert, entfernte abgemeldet.
     *
     * @param panels
     */
    private async updateObjectSubscriptions(panels: PanelInfo[]): Promise<void> {
        // Der Parent verwaltet die Subscriptions über panelPagesMap – eigene entfallen
        if (this.props.panelPagesMap) {
            return;
        }
        if (!this.props.oContext?.socket) {
            return;
        }
        const instance = this.props.oContext.instance ?? '0';
        const wantedIds = new Set(panels.filter(p => p.id).map(p => `${ADAPTER_NAME}.${instance}.panels.${p.id}`));

        // Neue abonnieren
        for (const id of wantedIds) {
            if (!this._subscribedObjectIds.has(id)) {
                try {
                    await this.props.oContext.socket.subscribeObject(id, this.onPanelObjectChanged);
                    this._subscribedObjectIds.add(id);
                } catch (e) {
                    console.warn(`[NavigationAssignmentPanel] subscribeObject failed for ${id}`, e);
                }
            }
        }

        // Nicht mehr benötigte abmelden
        for (const id of this._subscribedObjectIds) {
            if (!wantedIds.has(id)) {
                try {
                    await this.props.oContext.socket.unsubscribeObject(id, this.onPanelObjectChanged);
                } catch (e) {
                    console.warn(`[NavigationAssignmentPanel] unsubscribeObject failed for ${id}`, e);
                }
                this._subscribedObjectIds.delete(id);
            }
        }
    }

    // Callback for alive state changes
    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const wasAlive = this.state.alive;
        const isAlive = state ? !!state.val : false;

        if (wasAlive !== isAlive) {
            this.setState({ alive: isAlive });

            // If adapter just became alive and we have assignments but no pages loaded,
            // trigger loading of pages for all assigned panels
            if (!wasAlive && isAlive && this.state.assignments.length > 0) {
                this.retryLoadingPagesForAssignments();
            }
            if (!wasAlive && isAlive) {
                this.startNavigationReload();
            }
        }
    };

    private clearNavigationReloadTimer(): void {
        if (this._navigationReloadTimer) {
            clearTimeout(this._navigationReloadTimer);
            this._navigationReloadTimer = undefined;
        }
    }

    /**
     * Starts the restart phase: the adapter came back (e.g. after "save" in the admin), but it does
     * not answer `getPanelNavigation` before its controller exists. The first read follows after
     * 3 s, then every 2 s until the adapter answers with at least one panel or 60 s are over. The
     * cached navigation stays as it is meanwhile.
     */
    private startNavigationReload(): void {
        this.clearNavigationReloadTimer();
        this._navigationReloadDeadline = Date.now() + 60000;
        this._navigationReloadTimer = setTimeout(() => void this.pollNavigationAfterRestart(), 3000);
    }

    /** One read of the restart phase - see {@link startNavigationReload} */
    private async pollNavigationAfterRestart(): Promise<void> {
        this._navigationReloadTimer = undefined;
        const result = await this.requestPanelNavigation();
        if (!this._mounted) {
            return;
        }
        if (result?.length) {
            this.setState({ panelNavigation: result });
            // The adapter answers before it finished building the navigation at times - one more
            // read follows
            this._navigationReloadTimer = setTimeout(() => {
                this._navigationReloadTimer = undefined;
                void this.loadPanelNavigation();
            }, 7000);
            return;
        }
        if (Date.now() < this._navigationReloadDeadline) {
            this._navigationReloadTimer = setTimeout(() => void this.pollNavigationAfterRestart(), 2000);
        }
    }

    /**
     * Asks the adapter for the navigation of all panels - the links as the running adapter
     * resolved them, not the stored ones.
     *
     * @returns The panel list, or `undefined` when the adapter did not answer within 3 s or sent
     * no list.
     */
    private requestPanelNavigation(): Promise<PanelListEntry[] | undefined> {
        if (!this.props.oContext?.socket) {
            return Promise.resolve(undefined);
        }
        const instance = this.props.oContext.instance ?? '0';
        const request = this.props.oContext.socket
            .sendTo(`${ADAPTER_NAME}.${instance}`, SENDTO_GET_PANEL_NAVIGATION_COMMAND, null)
            .then((res: { result?: PanelListEntry[] }): PanelListEntry[] | undefined =>
                res && Array.isArray(res.result) ? res.result : undefined,
            )
            .catch((): undefined => undefined);
        const timeout = new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 3000));
        return Promise.race([request, timeout]);
    }

    /**
     * Reads the resolved navigation of all panels into the state cache. Nothing happens while the
     * adapter is not running; a missing answer leaves the previous cache in place.
     */
    private async loadPanelNavigation(): Promise<void> {
        if (!this.state.alive) {
            return;
        }
        const result = await this.requestPanelNavigation();
        if (result && this._mounted) {
            this.setState({ panelNavigation: result });
        }
    }

    /**
     * Name of the navigation node the adapter publishes the edited page under: the start page
     * is published as `main`, any other page under its own name.
     *
     * @returns The node name, or `undefined` when no page is selected.
     */
    private getOwnNodeName(): string | undefined {
        if (!this.props.uniqueName) {
            return undefined;
        }
        return this.props.commonFields?.isMainPage ? mainPageName : this.props.uniqueName;
    }

    /**
     * Maps a page name onto the navigation node name the adapter uses: an entry flagged as start
     * page is published as `main`.
     *
     * @param name Page name as stored in the configuration.
     * @returns The node name.
     */
    private toNodeName(name: string): string {
        const entry = (this.props.allEntries ?? []).find(e => e.uniqueName === name);
        return entry && isMainPageEntry(entry) ? mainPageName : name;
    }

    /**
     * The link the running adapter resolved for the edited page on a panel.
     *
     * @param topic Panel topic; the ALL assignment has no single panel to read from.
     * @param field The link.
     * @returns The resolved target, or '' when unknown.
     */
    private getResolvedNavValue(topic: string | undefined, field: NavField): string {
        const nodeName = this.getOwnNodeName();
        if (!topic || topic === ALL_PANELS_SPECIAL_ID || !nodeName || !this.state.panelNavigation) {
            return '';
        }
        const panel = this.state.panelNavigation.find(p => p.panelTopic === topic);
        const entry = panel?.navigationMap.find(e => e.page === nodeName && e.nodeType !== 'stateRef');
        return entry?.[field] ?? '';
    }

    /**
     * The admin page a navigation link of the edited page leads to: the target the adapter resolved,
     * else the stored one - a start page's stored links are invalid and do not count.
     *
     * @param topic Panel topic or the ALL id.
     * @param field The link.
     * @returns The admin page, or the marker for a system page without admin entry; `undefined` when
     * the link is empty, its target is no admin page (script or generated page) or it is the edited
     * page itself.
     */
    private getNavLinkTarget(topic: string | undefined, field: NavField): NavLinkTarget | undefined {
        if (!topic) {
            return undefined;
        }
        const node =
            this.getResolvedNavValue(topic, field) ||
            (this.props.commonFields?.isMainPage ? '' : this.getNavValue(topic, field));
        if (!node) {
            return undefined;
        }
        const entries = this.props.allEntries ?? [];
        let target: PageConfigEntry | undefined;
        if (node === mainPageName) {
            const candidates = entries.filter(e => isMainPageEntry(e) || e.uniqueName === mainPageName);
            target =
                candidates.find(e => this.getCoveredTopics(e.navigationAssignment).includes(topic)) ??
                (topic === ALL_PANELS_SPECIAL_ID ? candidates[0] : undefined);
        } else {
            target = entries.find(e => e.uniqueName === node);
        }
        if (!target) {
            return isSystemPage(node) ? { kind: 'system' } : undefined;
        }
        return target.uniqueName !== this.props.uniqueName ? { kind: 'page', name: target.uniqueName } : undefined;
    }

    /**
     * Label of a navigation link; it opens the linked page when that is an admin page and shows a
     * short notice when that is a system page.
     *
     * @param topic Panel topic or the ALL id.
     * @param field The link.
     * @param label Text of the label.
     * @param options Additional tooltip text and spacing of the label.
     * @param options.hint Tooltip text shown in addition to the link target.
     * @param options.sx Spacing of the label.
     * @returns The label element.
     */
    private renderNavFieldLabel(
        topic: string | undefined,
        field: NavField,
        label: string,
        options: { hint?: string; sx?: NavFieldLabelSx } = {},
    ): React.JSX.Element {
        const { hint, sx } = options;
        const { onOpenPage } = this.props;
        const target = onOpenPage ? this.getNavLinkTarget(topic, field) : undefined;
        const openHint = !target
            ? ''
            : target.kind === 'page'
              ? I18n.t('nav_open_target').replace('%s', target.name)
              : I18n.t('nav_system_page_no_jump');
        const tooltip =
            hint && openHint ? (
                <>
                    {openHint}
                    <br />
                    {hint}
                </>
            ) : (
                hint || openHint
            );
        const element =
            onOpenPage && target ? (
                <Link
                    component="button"
                    type="button"
                    variant="caption"
                    color="text.secondary"
                    underline="hover"
                    onClick={() => {
                        if (target.kind === 'page') {
                            onOpenPage(target.name);
                        } else {
                            this.setState({ systemPageNoticeOpen: true });
                        }
                    }}
                    sx={{ ...sx, cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
                >
                    {label}
                </Link>
            ) : (
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={sx}
                >
                    {label}
                </Typography>
            );
        return tooltip ? <Tooltip title={tooltip}>{element}</Tooltip> : element;
    }

    /**
     * The navigation an entry stores for a panel topic, like the adapter picks it: the panel's own
     * assignment replaces the ALL assignment, an own assignment without navigation excludes the
     * panel.
     *
     * @param entry Admin page entry.
     * @param topic Panel topic or the ALL id.
     * @returns The stored links, or `undefined` when the entry is not assigned to the panel.
     */
    private getStoredNavigationFor(entry: PageConfigEntry, topic: string): NavigationAssignment['navigation'] {
        const list = entry.navigationAssignment ?? [];
        const own = list.find(a => a.topic === topic);
        if (own) {
            return own.navigation;
        }
        if (topic !== ALL_PANELS_SPECIAL_ID) {
            return list.find(a => a.topic === ALL_PANELS_SPECIAL_ID)?.navigation;
        }
        return undefined;
    }

    /**
     * Other admin pages of the same panel that store the same `prev` or `next` as the edited page.
     * Start pages are left out - the adapter ignores their own links.
     *
     * @param topic Panel topic the links are compared for.
     * @param field `prev` or `next`.
     * @returns Names of the colliding pages, in configuration order.
     */
    private getPagesWithSameTarget(topic: string | undefined, field: 'prev' | 'next'): string[] {
        if (!topic || !this.props.uniqueName) {
            return [];
        }
        const mine = this.getNavValue(topic, field);
        if (!mine) {
            return [];
        }
        const myTarget = this.toNodeName(mine);
        const result: string[] = [];
        if (mine === screensaverTargetPage) {
            // any number of pages can lead to it, it has no neighbour to fight about
            return result;
        }
        for (const other of this.props.allEntries ?? []) {
            if (other.uniqueName === this.props.uniqueName || isMainPageEntry(other)) {
                continue;
            }
            const target = this.getStoredNavigationFor(other, topic)?.[field];
            if (target && this.toNodeName(target) === myTarget) {
                result.push(other.uniqueName);
            }
        }
        return result;
    }

    /**
     * Other admin pages of the panel whose `prev` points at the edited page while the edited page
     * names a `next` that is none of them - the adapter keeps the explicit `next`, so those pages
     * only hang on by their own `prev`.
     *
     * @param topic Panel topic the links are compared for.
     * @returns Names of the pages pointing here, in configuration order.
     */
    private getPagesPointingHereByPrev(topic: string | undefined): string[] {
        const nodeName = this.getOwnNodeName();
        if (!topic || !nodeName) {
            return [];
        }
        const myNext = this.getNavValue(topic, 'next');
        if (!myNext) {
            return [];
        }
        const myNextNode = this.toNodeName(myNext);
        const result: string[] = [];
        for (const other of this.props.allEntries ?? []) {
            if (other.uniqueName === this.props.uniqueName || isMainPageEntry(other)) {
                continue;
            }
            const prev = this.getStoredNavigationFor(other, topic)?.prev;
            if (prev && this.toNodeName(prev) === nodeName && this.toNodeName(other.uniqueName) !== myNextNode) {
                result.push(other.uniqueName);
            }
        }
        return result;
    }

    /**
     * Value renderer of a prev/next/parent/home select: a stored value is shown as is, an empty
     * field shows the link the adapter resolved as a greyed, italic placeholder - it is derived
     * from the other pages and not stored.
     *
     * @param field The link the select edits.
     * @param emptyLabel What to show when neither a stored nor a resolved value exists.
     * @returns The `renderValue` callback of the select.
     */
    private renderNavSelectValue(field: NavField, emptyLabel: React.ReactNode): (value: string) => React.ReactNode {
        return (value: string): React.ReactNode => {
            if (value) {
                return this.navTargetLabel(value);
            }
            const resolved = this.getResolvedNavValue(this.state.selectedAddedTopic, field);
            if (!resolved) {
                return emptyLabel;
            }
            const placeholder = (
                <Typography
                    component="span"
                    variant="inherit"
                    sx={{ fontStyle: 'italic', color: 'text.disabled' }}
                >
                    {this.navTargetLabel(resolved)}
                </Typography>
            );
            // a start page cannot store a value here, so the "choose a value to store" hint is wrong
            if (this.props.commonFields?.isMainPage) {
                return placeholder;
            }
            return <Tooltip title={I18n.t('nav_resolved_not_stored')}>{placeholder}</Tooltip>;
        };
    }

    /**
     * Warning lines under a prev/next select about other pages colliding with the stored link.
     *
     * @param field `prev` or `next`.
     * @returns The warnings, or `null` when there are none.
     */
    private renderNavCollisions(field: 'prev' | 'next'): React.JSX.Element | null {
        if (this.props.commonFields?.isMainPage) {
            return null;
        }
        const topic = this.state.selectedAddedTopic;
        const lines: string[] = [];
        const same = this.getPagesWithSameTarget(topic, field);
        if (same.length) {
            lines.push(
                I18n.t(field === 'next' ? 'nav_collision_same_next' : 'nav_collision_same_prev', same.join(', ')),
            );
        }
        if (field === 'next') {
            const pointing = this.getPagesPointingHereByPrev(topic);
            if (pointing.length) {
                lines.push(I18n.t('nav_collision_prev_points_here', pointing.join(', ')));
            }
        }
        if (!lines.length) {
            return null;
        }
        return (
            <Box sx={{ mt: 0.5 }}>
                {lines.map((line, idx) => (
                    <Typography
                        key={`${field}-collision-${idx}`}
                        variant="caption"
                        sx={{ display: 'block', color: 'warning.main' }}
                    >
                        {line}
                    </Typography>
                ))}
            </Box>
        );
    }

    private async applyAssignmentsFromProps(nextAssignments: NavigationAssignmentList): Promise<void> {
        const addedPanels = (nextAssignments || [])
            .map(a => {
                const found = this.state.available.find(p => p.panelTopic === a.topic);
                return (
                    found || {
                        panelTopic: a.topic,
                        friendlyName: a.topic,
                    }
                );
            })
            .sort((a, b) => a.friendlyName.localeCompare(b.friendlyName));

        // console log available and added panels for debugging
        console.log(
            `[NavigationAssignmentPanel] applyAssignmentsFromProps: available=${JSON.stringify(this.state.available)}, added=${JSON.stringify(addedPanels)}`,
        );
        // Keep current selectedAddedTopic if it's still in the new assignments, otherwise pick first
        const currentSelected = this.state.selectedAddedTopic;
        const stillExists = addedPanels.find(p => p.panelTopic === currentSelected);
        const newSelected = stillExists ? currentSelected : addedPanels[0]?.panelTopic;

        this.setState({
            assignments: nextAssignments,
            added: addedPanels,
            selectedAddedTopic: newSelected,
            selectedTopic: '',
        });

        // preload pages for all topics so selects have options immediately
        // and wait for them to load before the component renders completely
        const loadPromises = addedPanels.map(p => this.loadPagesForPanel(p.panelTopic, true));
        await Promise.all(loadPromises);
    }

    componentDidUpdate(prevProps: NavigationAssignmentPanelProps): void {
        // Wenn der Parent eine aktualisierte panelPagesMap liefert, direkt in pagesMap übernehmen
        if (this.props.panelPagesMap && this.props.panelPagesMap !== prevProps.panelPagesMap) {
            this.syncPagesMapFromProp(this.props.panelPagesMap);
        }
        // if the selected uniqueName changed, update internal assignments state
        if (prevProps.uniqueName !== this.props.uniqueName) {
            const nextAssignments = this.props.currentAssignments || [];

            // Mark this as a focus event for optimization
            if (this.props.uniqueName) {
                this.setState(prev => ({
                    focusReceived: { ...prev.focusReceived, [this.props.uniqueName!]: true },
                    isCollapsed: false, // Expand when a card is selected
                }));
            } else {
                // Collapse when no card is selected
                this.setState({ isCollapsed: true });
            }

            // ensure panels are loaded so we can map topics -> friendlyName
            void this.loadPanels(false).then(() => {
                void this.applyAssignmentsFromProps(nextAssignments);
            });
            // Resolved links of the newly selected page
            void this.loadPanelNavigation();
        } else if (
            this.props.currentAssignments &&
            !isEqual(prevProps.currentAssignments || {}, this.props.currentAssignments || {})
        ) {
            // props currentAssignments changed (same uniqueName), update internal state
            const nextAssignments = this.props.currentAssignments || [];
            void this.applyAssignmentsFromProps(nextAssignments);
        }
    }

    async loadPanels(setDefaultSelected = true): Promise<void> {
        try {
            let list: PanelInfo[] = [];
            if (this.props.fetchPanels) {
                list = await this.props.fetchPanels();
            } else if (this.props.data?.panels) {
                list = (this.props.data.panels || []).map((p: { id?: string; name: string; topic: string }) => ({
                    id: p.id,
                    panelTopic: p.topic,
                    friendlyName: p.name || p.topic,
                }));
            }

            await new Promise<void>(resolve =>
                this.setState(
                    {
                        available: list,
                        selectedTopic: setDefaultSelected ? '' : '',
                    },
                    () => resolve(),
                ),
            );
            // Objekt-Subscriptions mit der neuen Panel-Liste synchronisieren
            await this.updateObjectSubscriptions(list);
        } catch {
            // ignore errors silently for now
            // console.error('Failed to load panels', e);
            this.setState({ available: [], selectedTopic: '' });
        }
    }

    // toggle/handle removed per request

    doAddSelected = (): void => {
        const { selectedTopic, available, added } = this.state;
        if (!selectedTopic) {
            return;
        }

        let panel = available.find(p => p.panelTopic === selectedTopic);
        // if the special ALL id was chosen, create a synthetic panel entry
        if (!panel && selectedTopic === ALL_PANELS_SPECIAL_ID) {
            panel = { panelTopic: ALL_PANELS_SPECIAL_ID, friendlyName: `(${I18n.t('all') || 'All'})` };
        }
        if (!panel) {
            return;
        }

        // avoid duplicates
        if (added.find(a => a.panelTopic === panel.panelTopic)) {
            return;
        }
        const updatedAdded = [...added, panel];
        const nextAssignments: NavigationAssignmentList = [...this.state.assignments, { topic: panel.panelTopic }];
        this.setState(
            {
                added: updatedAdded,
                assignments: nextAssignments,
                selectedTopic: '',
            },
            () => {
                // Aktuelle Seite in die navigationNodes des neu zugewiesenen Panels eintragen,
                // damit sie bei anderen Seiten (gleicher Panel-Zuweisung) sofort in den Dropdowns erscheint.
                if (this.props.uniqueName) {
                    void this.addPageToAssignedPanels(this.props.uniqueName);
                }
            },
        );
        // pre-load pages for this panel to populate selects
        void this.loadPagesForPanel(panel.panelTopic);
        // inform parent about new assignments (map to NavigationAssignmentList)
        if (this.props.onAssign && this.props.uniqueName) {
            this.props.onAssign(this.props.uniqueName, nextAssignments);
        }
    };

    doRemoveSelected = (): void => {
        const { added, selectedAddedTopic } = this.state;
        if (!added.length) {
            return;
        }

        if (selectedAddedTopic) {
            // Entferne das ausgewählte Panel
            const updated = added.filter(a => a.panelTopic !== selectedAddedTopic);
            const updatedAssignments = this.state.assignments.filter(a => a.topic !== selectedAddedTopic);

            // Bestimme neue Auswahl: versuche gleichen Index, ansonsten vorheriges oder erstes Element
            const removedIndex = added.findIndex(a => a.panelTopic === selectedAddedTopic);
            let newSelected: string | undefined;
            if (updated.length > 0) {
                const candidate = updated[removedIndex] ?? updated[removedIndex - 1] ?? updated[0];
                newSelected = candidate?.panelTopic;
            } else {
                newSelected = undefined;
            }

            this.setState({ added: updated, assignments: updatedAssignments, selectedAddedTopic: newSelected });
            if (this.props.onAssign && this.props.uniqueName) {
                this.props.onAssign(this.props.uniqueName, updatedAssignments);
            }
        } else {
            // Fallback: wenn nichts ausgewählt ist, entferne weiterhin das zuletzt hinzugefügte
            const updated = added.slice(0, -1);
            const updatedAssignments = this.state.assignments.slice(0, -1);
            const newSelected = updated.length ? updated[updated.length - 1].panelTopic : undefined;
            this.setState({ added: updated, assignments: updatedAssignments, selectedAddedTopic: newSelected });
            if (this.props.onAssign && this.props.uniqueName) {
                this.props.onAssign(this.props.uniqueName, updatedAssignments);
            }
        }
    };

    // select an added item to edit its navigation
    selectAdded = (topic: string): void => {
        this.setState({ selectedAddedTopic: topic });
        // always reload pages when user clicks the list element (even if already selected)
        void this.loadPagesForPanel(topic, true);
    };

    private retryLoadingPagesForAssignments(): void {
        // Retry loading pages for all assigned panels
        const topics = this.state.assignments.map(a => a.topic);
        for (const topic of topics) {
            void this.loadPagesForPanel(topic, true);
        }
    }

    /**
     * Sortiert eine Liste von Seiten-Namen: "main" zuerst, dann alphabetisch.
     *
     * @param nodes
     */
    private sortNodes(nodes: string[]): string[] {
        return [...nodes].sort((a, b) => {
            if (a === 'main') {
                return -1;
            }
            if (b === 'main') {
                return 1;
            }
            return a.localeCompare(b);
        });
    }

    /**
     * Liest navigationNodes aus dem ioBroker-Objekt eines einzelnen Panels.
     * Gibt ein leeres Array zurück, wenn kein Objekt oder keine Nodes vorhanden.
     *
     * @param panelId
     */
    private async readNavigationNodesForPanelId(panelId: string | undefined): Promise<string[]> {
        if (!this.props.oContext?.socket) {
            return [];
        }
        const instance = this.props.oContext.instance ?? '0';
        const objectId = `${ADAPTER_NAME}.${instance}.panels.${panelId}`;
        try {
            const obj = await this.props.oContext.socket.getObject(objectId);
            if (obj?.native?.navigationNodes && Array.isArray(obj.native.navigationNodes)) {
                return obj.native.navigationNodes as string[];
            }
        } catch (e) {
            console.warn(`[NavigationAssignmentPanel] getObject failed for ${objectId}`, e);
        }
        return [];
    }

    /**
     * Fügt eine neue Seite (pageName) zu den navigationNodes aller zugewiesenen Panels hinzu.
     * Bei ALL_PANELS_SPECIAL_ID werden alle bekannten Panels aktualisiert.
     * Da die Objekt-Subscriptions aktiv sind, wird onPanelObjectChanged automatisch
     * ausgelöst und die UI aktualisiert sich selbst.
     *
     * Temporäre Lösung: der Adapter sollte die navigationNodes selbst pflegen.
     *
     * @param pageName - uniqueName / id der neu angelegten Seite
     */
    async addPageToAssignedPanels(pageName: string): Promise<void> {
        if (!this.props.oContext?.socket || !pageName) {
            return;
        }
        const instance = this.props.oContext.instance ?? '0';

        // Alle Panel-IDs bestimmen die aktualisiert werden sollen
        const hasAllPanels = this.state.added.some(p => p.panelTopic === ALL_PANELS_SPECIAL_ID);
        const panels = hasAllPanels ? this.state.available.filter(p => p.id) : this.state.added.filter(p => p.id);

        await Promise.all(
            panels.map(async panel => {
                const objectId = `${ADAPTER_NAME}.${instance}.panels.${panel.id}`;
                try {
                    const obj = await this.props.oContext.socket.getObject(objectId);
                    if (!obj) {
                        console.warn(
                            `[NavigationAssignmentPanel] addPageToAssignedPanels: object not found: ${objectId}`,
                        );
                        return;
                    }
                    const currentNodes: string[] = Array.isArray(obj?.native?.navigationNodes)
                        ? (obj.native.navigationNodes as string[])
                        : [];
                    if (currentNodes.includes(pageName)) {
                        return; // schon vorhanden
                    }
                    const updatedNodes = this.sortNodes([...currentNodes, pageName]);
                    // Nur native.navigationNodes patchen - löst subscribeObject-Callback aus
                    await this.props.oContext.socket.extendObject(objectId, {
                        native: { navigationNodes: updatedNodes },
                    });
                } catch (e) {
                    console.error(`[NavigationAssignmentPanel] addPageToAssignedPanels failed for ${objectId}`, e);
                }
            }),
        );
    }

    async loadPagesForPanel(topic: string, forceReload = false): Promise<void> {
        if (!topic || !this.props.oContext?.socket) {
            return;
        }

        // Wenn der Parent panelPagesMap liefert, daraus synchron lesen
        if (this.props.panelPagesMap) {
            let list: string[];
            if (topic === ALL_PANELS_SPECIAL_ID) {
                const allNodes = new Set<string>();
                for (const nodes of Object.values(this.props.panelPagesMap)) {
                    for (const n of nodes) {
                        allNodes.add(n);
                    }
                }
                list = this.sortNodes([...allNodes]);
            } else {
                list = this.sortNodes(this.props.panelPagesMap[topic] ?? []);
            }
            this.setState(prev => ({
                pagesMap: { ...prev.pagesMap, [topic]: list },
                isLoading: { ...prev.isLoading, [topic]: false },
            }));
            return;
        }

        const now = Date.now();
        const lastLoad = this.state.lastLoadTime[topic] || 0;
        const isCurrentlyLoading = this.state.isLoading[topic];
        const hasBeenLoaded = !!this.state.pagesMap[topic];
        const needsReload = forceReload || !hasBeenLoaded || now - lastLoad > 60000; // 1 Minute Cache

        if (isCurrentlyLoading || (!needsReload && hasBeenLoaded)) {
            return;
        }

        this.setState(prev => ({
            isLoading: { ...prev.isLoading, [topic]: true },
            lastLoadTime: { ...prev.lastLoadTime, [topic]: now },
        }));

        try {
            let list: string[];

            if (topic === ALL_PANELS_SPECIAL_ID) {
                // Alle bekannten Panels abfragen und Ergebnisse zusammenführen (Duplikate entfernen)
                const allNodes = await Promise.all(
                    this.state.available.filter(p => p.id).map(p => this.readNavigationNodesForPanelId(p.id)),
                );
                list = this.sortNodes([...new Set(allNodes.flat())]);
            } else {
                // Passendes Panel über topic finden und dessen id verwenden
                const panel = this.panelInfoMap[topic];
                if (!panel?.id) {
                    console.warn(
                        `[NavigationAssignmentPanel] No panel id found for topic "${topic}", cannot load pages`,
                    );
                    list = [];
                } else {
                    list = this.sortNodes(await this.readNavigationNodesForPanelId(panel.id));
                }
            }

            console.log('[NavigationAssignmentPanel] navigationNodes loaded', { topic, pages: list });

            const prevPages = this.state.pagesMap[topic];
            const pagesEqual =
                Array.isArray(prevPages) &&
                prevPages.length === list.length &&
                prevPages.every((v, i) => v === list[i]);

            if (!pagesEqual || this.state.isLoading[topic]) {
                this.setState(prev => ({
                    pagesMap: { ...prev.pagesMap, [topic]: list },
                    isLoading: { ...prev.isLoading, [topic]: false },
                }));
            }
        } catch (error) {
            console.error('[NavigationAssignmentPanel] loadPagesForPanel error', { topic, error });
            this.setState(prev => ({
                isLoading: { ...prev.isLoading, [topic]: false },
            }));
        }
    }

    setNavigationForSelected = (nav: { next?: string; prev?: string; home?: string; parent?: string }): void => {
        const { selectedAddedTopic, assignments } = this.state;
        if (!selectedAddedTopic) {
            return;
        }

        const idx = assignments.findIndex(a => a.topic === selectedAddedTopic);
        const nextAssignments: NavigationAssignmentList = [...assignments];
        const existing = assignments[idx];

        const newAssignment: NavigationAssignment = {
            topic: selectedAddedTopic,
            navigation: { ...existing?.navigation, ...nav },
        };

        if (idx >= 0) {
            nextAssignments[idx] = newAssignment;
        } else {
            nextAssignments.push(newAssignment);
        }

        this.setState({ assignments: nextAssignments });
        if (this.props.onAssign && this.props.uniqueName) {
            this.props.onAssign(this.props.uniqueName, nextAssignments);
        }
    };

    getNavValue = (topic: string | undefined, field: 'next' | 'prev' | 'home' | 'parent'): string => {
        if (!topic) {
            return '';
        }
        const assignment = this.state.assignments.find(a => a.topic === topic);
        const result = assignment?.navigation?.[field] || '';
        return result;
    };

    /**
     * Filters the pages selectable in the prev/next/parent/home dropdowns.
     *
     * System pages (see {@link isSystemPage}) are hidden unless `showSystemPages` is enabled. An
     * already selected value is always kept in the list, even if it is a system page - otherwise
     * MUI would show the select as empty and the value would get lost on the next change.
     *
     * @param pages All pages known for the currently selected panel.
     * @param currentValue Value currently assigned to the dropdown, if any.
     * @param chain The dropdown is prev or next: a light / timer page is no part of the chain.
     * @returns Pages selectable in the dropdown.
     */
    private getSelectablePages(pages: string[], currentValue?: string, chain = false): string[] {
        const excluded = chain ? popupPageNames(this.props.allEntries) : undefined;
        const selectable = pages.filter(
            (p: string) =>
                p !== this.props.uniqueName &&
                (p === currentValue || ((this.state.showSystemPages || !isSystemPage(p)) && !excluded?.has(p))),
        );
        return selectable.includes(screensaverTargetPage) ? selectable : [...selectable, screensaverTargetPage];
    }

    /**
     * @param target target of a link
     * @returns the text of the target
     */
    private navTargetLabel(target: string): string {
        return target === screensaverTargetPage ? I18n.t('screensaver_target') : target;
    }

    /**
     * Lookup map: panelTopic → { id, friendlyName, panelTopic }
     * Provides a quick association between a panel's topic string, its unique
     * config id and its human-readable name/friendlyName.
     */
    private get panelInfoMap(): Record<string, PanelInfo> {
        const map: Record<string, PanelInfo> = {};
        for (const panel of this.state.available) {
            map[panel.panelTopic] = panel;
        }
        return map;
    }

    togglePanel = (): void => {
        const wasCollapsed = this.state.isCollapsed;

        this.setState(prevState => ({ isCollapsed: !prevState.isCollapsed }));

        // If expanding, re-apply assignments to ensure data is fresh
        if (wasCollapsed) {
            void this.applyAssignmentsFromProps(this.props.currentAssignments || []);
            void this.loadPanelNavigation();
        }
    };

    handleTabChange = (_: React.SyntheticEvent, newValue: number): void => {
        this.setState({ activeTab: newValue });
    };

    handleShowSystemPagesChange = (_event: React.ChangeEvent<HTMLInputElement>, checked: boolean): void => {
        this.setState({ showSystemPages: checked });
    };

    /**
     * Panel-Topics, die eine Zuweisungsliste tatsächlich abdeckt.
     *
     * ALL_PANELS deckt alle bekannten Panels ab, abzüglich der Panels, die per eigenem Eintrag
     * ohne Navigation ausdrücklich ausgenommen sind.
     *
     * @param assignments Zuweisungsliste einer Admin-Seite.
     * @returns Liste der abgedeckten Panel-Topics.
     */
    private getCoveredTopics(assignments: NavigationAssignmentList | undefined): string[] {
        if (!assignments || assignments.length === 0) {
            return [];
        }
        const all = assignments.find(a => a.topic === ALL_PANELS_SPECIAL_ID);
        if (all) {
            const excluded = new Set(
                assignments.filter(a => a.topic !== ALL_PANELS_SPECIAL_ID && !a.navigation).map(a => a.topic),
            );
            return this.state.available.map(p => p.panelTopic).filter(t => !!t && !excluded.has(t));
        }
        return assignments.filter(a => a.topic !== ALL_PANELS_SPECIAL_ID).map(a => a.topic);
    }

    /**
     * Whether an assignment points to a topic no configured panel has any more (e.g. after a topic change, #899).
     *
     * @param topic topic of the assignment
     * @returns true for an orphaned assignment
     */
    private isOrphanedTopic(topic: string): boolean {
        return topic !== ALL_PANELS_SPECIAL_ID && !this.state.available.some(p => p.panelTopic === topic);
    }

    /**
     * What a panel makes of the selected page, if it is a knob that cannot show it.
     *
     * @param topic topic of the panel
     * @returns undefined for every other panel and for a page the knob shows
     */
    private knobIssueOf(topic: string): KnobPageIssue['support'] | undefined {
        const panels: unknown = this.props.data?.panels;
        const isKnob =
            Array.isArray(panels) &&
            panels.some((p: { topic?: string; model?: string }) => p?.topic === topic && isKnobModel(p.model));
        const entries = this.props.allEntries ?? [];
        const entry = isKnob ? entries.find(e => e.uniqueName === this.props.uniqueName) : undefined;
        const support = entry ? knobPageSupport(entry, entries) : undefined;
        return support === 'full' ? undefined : support;
    }

    /**
     * Knobs of the selected page whose levels are too big for their page list (a configuration error).
     *
     * @returns one alert per knob
     */
    private renderKnobLevelIssues(): React.ReactNode {
        const panels: unknown = this.props.data?.panels;
        const node = this.getOwnNodeName();
        const { uniqueName } = this.props;
        if (!Array.isArray(panels) || !node || !uniqueName) {
            return null;
        }
        const configured: AdminPanelConfig[] = panels;
        const assignment = this.state.assignments;
        return knobLevelIssues(
            assignedPanels(assignment, configured),
            this.state.panelNavigation,
            this.props.allEntries ?? [],
            { uniqueName, node, assignment },
        ).map(issue => {
            const values = [issue.panel, String(issue.count), String(KNOB_PAGE_LIST_MAX_ENTRIES)];
            return (
                <Alert
                    key={issue.panel}
                    severity="error"
                    sx={{ mb: 1 }}
                    data-knob="level-issue"
                >
                    {I18n.t(KNOB_LEVEL_ISSUE_KEYS[issue.kind]).replace(/%s/g, () => values.shift() ?? '')}
                </Alert>
            );
        });
    }

    /**
     * Anzeigename eines Panels anhand seines Topics.
     *
     * @param topic Panel-Topic.
     * @returns Freundlicher Name oder das Topic selbst.
     */
    private getPanelLabel(topic: string): string {
        const panel = this.state.available.find(p => p.panelTopic === topic);
        return panel?.friendlyName || topic;
    }

    /**
     * Zustand der Startseiten-Checkbox inklusive Begründung, falls sie gesperrt ist.
     *
     * @returns Ob die Checkbox gesperrt ist und warum.
     */
    private getMainPageCheckboxState(): { disabled: boolean; reason: string } {
        if (!this.state.alive) {
            return { disabled: true, reason: I18n.t('main_page_disabled_offline') };
        }
        const mine = this.getCoveredTopics(this.state.assignments);
        if (mine.length === 0) {
            return { disabled: true, reason: I18n.t('main_page_disabled_no_panel') };
        }
        const mineSet = new Set(mine);
        for (const other of this.props.allEntries ?? []) {
            if (other.uniqueName === this.props.uniqueName) {
                continue;
            }
            // Auch Alteintraege, die woertlich 'main' heissen, belegen die Startseite eines Panels.
            const otherIsMain = ('isMainPage' in other && !!other.isMainPage) || other.uniqueName === mainPageName;
            if (!otherIsMain) {
                continue;
            }
            const conflict = this.getCoveredTopics(other.navigationAssignment).filter(t => mineSet.has(t));
            if (conflict.length > 0) {
                return {
                    disabled: true,
                    reason: I18n.t('main_page_disabled_conflict')
                        .replace('%s', other.uniqueName)
                        .replace('%p', conflict.map(t => this.getPanelLabel(t)).join(', ')),
                };
            }
        }
        return { disabled: false, reason: I18n.t('main_page_hint') };
    }

    /**
     * Prüft, ob ein Navigationsziel auf einem Panel überhaupt existiert.
     *
     * Bekannt sind die vom Adapter gemeldeten Seiten des Panels sowie alle Admin-Seiten, die
     * diesem Panel zugewiesen sind. Liegen für ein Panel keine Daten vor, wird nicht gewarnt.
     *
     * @param panelTopic Panel-Topic.
     * @param target Name des Navigationsziels.
     * @returns True, wenn das Ziel auf dem Panel verfügbar ist oder nicht beurteilt werden kann.
     */
    private isTargetAvailableOnPanel(panelTopic: string, target: string): boolean {
        if (target === screensaverTargetPage) {
            return true; // keine Seite - jedes Panel hat einen Screensaver
        }
        const known = this.props.panelPagesMap?.[panelTopic];
        if (!known || known.length === 0) {
            return true; // keine Daten - keine Aussage
        }
        if (known.includes(target)) {
            return true;
        }
        for (const entry of this.props.allEntries ?? []) {
            if (!this.getCoveredTopics(entry.navigationAssignment).includes(panelTopic)) {
                continue;
            }
            const isMain = 'isMainPage' in entry && !!entry.isMainPage;
            if (entry.uniqueName === target || (isMain && target === mainPageName)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Panels, auf denen ein Navigationsziel fehlt.
     *
     * @param rowTopic Topic der Zuweisungszeile (auch ALL_PANELS).
     * @param target Name des Navigationsziels.
     * @returns Anzeigenamen der Panels ohne dieses Ziel.
     */
    private getPanelsMissingTarget(rowTopic: string, target: string): string[] {
        const topics = rowTopic === ALL_PANELS_SPECIAL_ID ? this.getCoveredTopics(this.state.assignments) : [rowTopic];
        return topics.filter(t => !this.isTargetAvailableOnPanel(t, target)).map(t => this.getPanelLabel(t));
    }

    private handleCommonFieldChange<K extends keyof PageCommonFields>(field: K, value: PageCommonFields[K]): void {
        if (this.props.onCommonFieldsChange) {
            this.props.onCommonFieldsChange({ [field]: value });
        }
    }

    /**
     * Paging of the page items, only for the cards built on PageMenu.
     *
     * @param fields Stored fields of the selected page.
     * @param card Card of the selected page.
     * @returns The radio groups of the scroll settings.
     */
    private renderScrollFields(fields: PageCommonFields, card: ScrollCard): React.JSX.Element {
        const presentation = fields.scrollPresentation ?? 'classic';
        const halfAllowed = scrollHalfCards.includes(card);
        return (
            <Box sx={{ mt: 2 }}>
                <FormControl
                    component="fieldset"
                    disabled={!this.state.alive}
                >
                    <Typography
                        variant="subtitle2"
                        sx={{ mb: 1 }}
                    >
                        {I18n.t('scroll_presentation')}
                        <DocHelp topic="navigation.scroll" />
                    </Typography>
                    <RadioGroup
                        row
                        value={presentation}
                        onChange={(_e, val) => {
                            if (val === 'classic' || val === 'arrow' || val === 'auto') {
                                this.handleCommonFieldChange('scrollPresentation', val);
                            }
                        }}
                    >
                        <FormControlLabel
                            value="classic"
                            control={<Radio />}
                            label={I18n.t('scroll_classic')}
                        />
                        <FormControlLabel
                            value="arrow"
                            control={<Radio />}
                            label={I18n.t('scroll_arrow')}
                        />
                        <FormControlLabel
                            value="auto"
                            control={<Radio />}
                            label={I18n.t('scroll_auto')}
                        />
                    </RadioGroup>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block' }}
                    >
                        {I18n.t(`scroll_${presentation}_hint`)}
                    </Typography>
                </FormControl>
                {presentation !== 'arrow' && halfAllowed && (
                    <FormControl
                        component="fieldset"
                        disabled={!this.state.alive}
                        sx={{ mt: 1, display: 'block' }}
                    >
                        <Typography
                            variant="subtitle2"
                            sx={{ mb: 1 }}
                        >
                            {I18n.t('scroll_type')}
                        </Typography>
                        <RadioGroup
                            row
                            value={fields.scrollType ?? 'page'}
                            onChange={(_e, val) => {
                                if (val === 'page' || val === 'half') {
                                    this.handleCommonFieldChange('scrollType', val);
                                }
                            }}
                        >
                            <FormControlLabel
                                value="page"
                                control={<Radio />}
                                label={I18n.t('scroll_type_page')}
                            />
                            <FormControlLabel
                                value="half"
                                control={<Radio />}
                                label={I18n.t('scroll_type_half')}
                            />
                        </RadioGroup>
                    </FormControl>
                )}
                {presentation === 'auto' && (
                    <TextField
                        variant="standard"
                        type="number"
                        sx={{ mt: 1, width: 220 }}
                        disabled={!this.state.alive}
                        label={I18n.t('scroll_auto_timing')}
                        placeholder={String(scrollAutoTimingDefault)}
                        value={fields.scrollAutoTiming ?? ''}
                        onChange={e => {
                            const v = parseInt(e.target.value, 10);
                            this.handleCommonFieldChange(
                                'scrollAutoTiming',
                                Number.isFinite(v) && v > 0 ? v : undefined,
                            );
                        }}
                        slotProps={{ htmlInput: { min: 1 }, inputLabel: { shrink: true } }}
                    />
                )}
            </Box>
        );
    }

    /**
     * The scroll settings of the selected page. A knob never pages through a list: a list page only knobs show has no
     * scroll settings, on a shared one they count for the other panels.
     *
     * @param fields Stored fields of the selected page.
     * @returns The scroll settings, null for a page without them.
     */
    private renderScrollSection(fields: PageCommonFields): React.JSX.Element | null {
        const card = this.props.scrollCard;
        if (!card) {
            return null;
        }
        const panels: unknown = this.props.data?.panels;
        const models = assignedPanels(this.state.assignments, Array.isArray(panels) ? panels : []).map(
            p => p.model ?? '',
        );
        const knobList = knobListUse(card, models);
        if (knobList === 'all') {
            return null;
        }
        return (
            <>
                {this.renderScrollFields(fields, card)}
                {knobList === 'some' && (
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 0.5 }}
                        data-knob="list-no-scroll"
                    >
                        {I18n.t('knob_list_noScroll')}
                    </Typography>
                )}
            </>
        );
    }

    /** a light / timer page has no links: what X does, and the panels the page is not added to */
    private renderPopupPageNavigation(): React.JSX.Element {
        const { added, assignments } = this.state;
        const all = added.some(a => a.panelTopic === ALL_PANELS_SPECIAL_ID);
        const excluded = all
            ? added.filter(
                  a =>
                      a.panelTopic !== ALL_PANELS_SPECIAL_ID &&
                      assignments.find(row => row.topic === a.panelTopic)?.navigation === undefined,
              )
            : [];
        return (
            <Box
                sx={{ mt: 1 }}
                data-nav="popup-page"
            >
                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    {I18n.t('popupPage_noNavigation')}
                </Typography>
                {excluded.map(a => (
                    <Typography
                        key={a.panelTopic}
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 1, fontStyle: 'italic' }}
                    >
                        {a.friendlyName}: {I18n.t('nav_remove_from_all_notice')}
                    </Typography>
                ))}
            </Box>
        );
    }

    private renderCommonFields(): React.JSX.Element | null {
        const { commonFields } = this.props;
        if (!commonFields) {
            return (
                <Box sx={{ mt: 2 }}>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        {this.getText('select_description')}
                    </Typography>
                </Box>
            );
        }

        const mainState = this.getMainPageCheckboxState();
        const isMain = 'isMainPage' in commonFields && !!commonFields.isMainPage;

        return (
            <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                {/* Startseite (main) */}
                <Box sx={{ mb: 2 }}>
                    <Tooltip title={mainState.reason}>
                        <Box sx={{ display: 'inline-block' }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={isMain}
                                        onChange={(_e, checked) => {
                                            this.handleCommonFieldChange('isMainPage', checked);
                                        }}
                                        disabled={mainState.disabled && !isMain}
                                    />
                                }
                                label={I18n.t('main_page_label')}
                            />
                        </Box>
                    </Tooltip>
                    <Typography
                        variant="caption"
                        color={mainState.disabled && !isMain ? 'warning.main' : 'text.secondary'}
                        sx={{ display: 'block', ml: 4 }}
                    >
                        {mainState.reason}
                    </Typography>
                    {this.props.popupPage && (
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', ml: 4, mt: 0.5 }}
                        >
                            {I18n.t('popupPage_mainHint')}
                        </Typography>
                    )}
                </Box>

                {/* Hidden Checkbox */}
                <Box sx={{ mb: 2 }}>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={!!commonFields.hidden}
                                onChange={(_e, checked) => {
                                    this.handleCommonFieldChange('hidden', checked);
                                }}
                                disabled={!this.state.alive}
                            />
                        }
                        label={I18n.t('hidden')}
                    />
                </Box>

                {this.renderScrollSection(commonFields)}

                {/* AlwaysOn Radio Group */}
                <Box sx={{ mt: 2 }}>
                    <FormControl
                        component="fieldset"
                        disabled={!this.state.alive}
                    >
                        <Typography
                            variant="subtitle2"
                            sx={{ mb: 1 }}
                        >
                            {I18n.t('alwaysOn')}
                        </Typography>
                        <RadioGroup
                            row
                            value={commonFields.alwaysOn || 'none'}
                            onChange={(_e, val) => {
                                if (val === 'none' || val === 'always' || val === 'ignore' || val === 'action') {
                                    this.handleCommonFieldChange('alwaysOn', val);
                                }
                            }}
                        >
                            <FormControlLabel
                                value="none"
                                control={<Radio />}
                                label={I18n.t('alwaysOn_none')}
                            />
                            <FormControlLabel
                                value="always"
                                control={<Radio />}
                                label={I18n.t('alwaysOn_always')}
                            />
                            <FormControlLabel
                                value="ignore"
                                control={<Radio />}
                                label={I18n.t('alwaysOn_ignore')}
                            />
                        </RadioGroup>
                    </FormControl>
                </Box>
            </Box>
        );
    }

    renderItem(_error: string, _disabled: boolean, _defaultValue?: unknown): React.JSX.Element {
        const { widthPercent } = this.props;
        const { isCollapsed, activeTab } = this.state;
        const pages: string[] = this.state.selectedAddedTopic
            ? (this.state.pagesMap[this.state.selectedAddedTopic] ?? [])
            : [];
        // Strikte Bedingung: Panel darf nur geöffnet sein, wenn eine Card ausgewählt ist
        const shouldBeCollapsed = isCollapsed || !this.props.uniqueName;
        // Ist die Seite als Startseite markiert, liegen Panelzuweisung und Navigation fest:
        // die Startseite erbt die Navigation der Seite, die sie ersetzt.
        const lockAssignment = !!this.props.commonFields?.isMainPage;

        return (
            <Box
                sx={{
                    // Responsive positioning: absolute on desktop, static on mobile
                    position: { xs: 'static', md: 'absolute' },
                    right: { xs: 'auto', md: 0 },
                    top: { xs: 'auto', md: 0 },
                    height: { xs: 'auto', md: '100%' },

                    // Responsive width: full width on mobile, percentage on desktop
                    width: {
                        xs: '100%', // mobile: full width
                        md: shouldBeCollapsed ? '10px' : `${widthPercent}%`, // desktop: collapsible
                    },

                    // Mobile: min height when collapsed, auto when expanded
                    minHeight: {
                        xs: shouldBeCollapsed ? '50px' : 'auto',
                        md: 'auto',
                    },

                    transition: 'width 240ms ease, min-height 240ms ease',
                    backgroundColor: 'background.default',

                    // Mobile: border on all sides, desktop: only left and top
                    border: {
                        xs: '2px solid',
                        md: 'none',
                    },
                    borderLeft: { xs: 'none', md: '2px solid' },
                    borderTop: { xs: 'none', md: '2px solid' },
                    borderColor: 'secondary.main',

                    // Mobile: rounded corners, desktop: no rounding
                    borderRadius: { xs: 1, md: 0 },

                    // Mobile: normal overflow, desktop: visible for handle
                    overflow: { xs: 'hidden', md: 'visible' },

                    display: 'flex',
                    flexDirection: 'column',
                    zIndex: 20,

                    // Mobile: margin top for spacing
                    mt: { xs: 2, md: 0 },
                }}
            >
                {/* Toggle Handle - only visible on desktop */}
                <Box
                    sx={{
                        // Hide handle on mobile, show on desktop
                        display: { xs: 'none', md: 'flex' },
                        position: 'absolute',
                        left: '-20px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '20px',
                        height: '60px',
                        backgroundColor: 'secondary.main',
                        borderRadius: '4px 0 0 4px',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: this.props.uniqueName ? 'pointer' : 'not-allowed',
                        opacity: this.props.uniqueName ? 1 : 0.5,
                        zIndex: 21,
                        '&:hover': {
                            backgroundColor: 'secondary.dark',
                        },
                    }}
                    onClick={() => {
                        // Nur erlauben wenn eine Card ausgewählt ist
                        if (this.props.uniqueName) {
                            this.togglePanel();
                        }
                    }}
                >
                    <Typography
                        sx={{
                            color: 'secondary.contrastText',
                            fontSize: '14px',
                            fontWeight: 'bold',
                            transform: 'rotate(-90deg)',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {shouldBeCollapsed ? '⏶' : '⏷'}
                    </Typography>
                </Box>

                {/* Mobile toggle button - only visible on mobile */}
                <Box
                    sx={{
                        // Show only on mobile
                        display: { xs: 'flex', md: 'none' },
                        alignItems: 'center',
                        justifyContent: 'center',
                        p: 1,
                        backgroundColor: 'secondary.main',
                        color: 'secondary.contrastText',
                        borderRadius: '4px 4px 0 0',
                    }}
                >
                    <Typography
                        variant="subtitle2"
                        sx={{ fontWeight: 600 }}
                    >
                        {I18n.t('navigation_panel')}
                        <DocHelp
                            topic={activeTab === 1 ? 'navigation.pageDetails' : 'navigation.assignment'}
                            sx={{ color: 'inherit' }}
                        />
                    </Typography>
                </Box>

                <Box
                    sx={{
                        p: 1,
                        height: '100%',
                        // Mobile: always show, desktop: hide when collapsed
                        display: { xs: 'flex', md: shouldBeCollapsed ? 'none' : 'flex' },
                        flexDirection: 'column',
                        // Mobile: normal layout, desktop: width animation
                        width: { xs: '100%', md: shouldBeCollapsed ? '0%' : '100%' },
                        overflow: 'hidden',
                        transition: { xs: 'none', md: 'width 240ms ease' },
                    }}
                >
                    {/* Panel navigation header - hide on mobile when collapsed */}
                    <Typography
                        variant="h6"
                        sx={{
                            mb: 1,
                            fontWeight: 600,
                            color: 'primary.main',
                            fontSize: '1rem',
                            // Hide on mobile (title is in mobile toggle button)
                            display: { xs: 'none', md: 'block' },
                        }}
                    >
                        {I18n.t('navigation_panel')}
                        <DocHelp topic={activeTab === 1 ? 'navigation.pageDetails' : 'navigation.assignment'} />
                    </Typography>

                    {/* Tabs */}
                    <Tabs
                        value={activeTab ?? 0}
                        onChange={this.handleTabChange}
                        variant="scrollable"
                        scrollButtons={false}
                        sx={{
                            mb: 1,
                            minHeight: { xs: 36, md: 48 },
                            '& .MuiTab-root': {
                                minHeight: { xs: 36, md: 48 },
                                py: { xs: 0.5, md: 1.5 },
                                fontSize: { xs: '0.75rem', md: '0.875rem' },
                            },
                        }}
                        aria-label="Navigation assignment tabs"
                    >
                        <Tab
                            icon={<NavigationIcon sx={{ fontSize: { xs: 18, md: 20 } }} />}
                            iconPosition="start"
                            label={
                                <>
                                    {/* Responsive label: short on mobile */}
                                    <Box
                                        component="span"
                                        sx={{
                                            display: { xs: 'inline', md: 'none' },
                                        }}
                                    >
                                        {I18n.t('nav')}
                                    </Box>
                                    {/* Full label on desktop */}
                                    <Box
                                        component="span"
                                        sx={{
                                            display: { xs: 'none', md: 'inline' },
                                        }}
                                    >
                                        {I18n.t('navigation')}
                                    </Box>
                                </>
                            }
                            sx={{
                                minWidth: { xs: 'auto', md: 90 },
                                px: { xs: 1, md: 2 },
                            }}
                            disabled={!this.state.alive}
                        />
                        <Tab
                            icon={<SettingsIcon sx={{ fontSize: { xs: 18, md: 20 } }} />}
                            iconPosition="start"
                            label={
                                <>
                                    {/* Responsive label: short on mobile */}
                                    <Box
                                        component="span"
                                        sx={{
                                            display: { xs: 'inline', md: 'none' },
                                        }}
                                    >
                                        {I18n.t('details')}
                                    </Box>
                                    {/* Full label on desktop */}
                                    <Box
                                        component="span"
                                        sx={{
                                            display: { xs: 'none', md: 'inline' },
                                        }}
                                    >
                                        {I18n.t('pagedetails')}
                                    </Box>
                                </>
                            }
                            sx={{
                                minWidth: { xs: 'auto', md: 90 },
                                px: { xs: 1, md: 2 },
                            }}
                            disabled={!this.state.alive}
                        />
                    </Tabs>

                    {activeTab === 0 && (
                        <>
                            {lockAssignment && (
                                <Typography
                                    variant="caption"
                                    sx={{ display: 'block', mb: 1, color: 'warning.main' }}
                                >
                                    {I18n.t('main_page_locks_assignment')}
                                </Typography>
                            )}
                            {this.renderKnobLevelIssues()}
                            {/* controls: select + add button */}
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1 }}>
                                <Select
                                    size="small"
                                    variant="standard"
                                    value={this.state.selectedTopic}
                                    onOpen={() => {
                                        void this.loadPanels();
                                    }}
                                    onChange={e => this.setState({ selectedTopic: String(e.target.value) })}
                                    disabled={!this.state.alive || lockAssignment}
                                    sx={{
                                        flex: 1,
                                        backgroundColor: 'transparent',
                                        // make select one row high
                                        minHeight: 40,
                                        '& .MuiSelect-select': {
                                            backgroundColor: 'transparent',
                                            display: 'flex',
                                            alignItems: 'center',
                                            height: 40,
                                        },
                                    }}
                                    displayEmpty
                                >
                                    <MenuItem value="">{<em>—</em>}</MenuItem>
                                    {/* Special "All" option inserted at top (if not already added) */}
                                    {!this.state.added.some(a => a.panelTopic === ALL_PANELS_SPECIAL_ID) && (
                                        <MenuItem
                                            value={ALL_PANELS_SPECIAL_ID}
                                        >{`(${I18n.t('all') || 'All'})`}</MenuItem>
                                    )}
                                    {/* Only show panels that are not already added */}
                                    {this.state.available
                                        .filter(p => !this.state.added.some(a => a.panelTopic === p.panelTopic))
                                        .map(p => {
                                            // a knob is not offered for a page it cannot show
                                            const notForKnob = this.knobIssueOf(p.panelTopic) !== undefined;
                                            return (
                                                <MenuItem
                                                    key={p.panelTopic}
                                                    value={p.panelTopic}
                                                    disabled={notForKnob}
                                                >
                                                    {notForKnob
                                                        ? I18n.t('knob_assign_notOffered').replace(
                                                              '%s',
                                                              () => p.friendlyName,
                                                          )
                                                        : p.friendlyName}
                                                </MenuItem>
                                            );
                                        })}
                                </Select>
                                <Button
                                    size="small"
                                    variant="contained"
                                    sx={{ minWidth: 32, padding: '4px 8px' }}
                                    onClick={this.doAddSelected}
                                    disabled={!this.state.selectedTopic || !this.state.alive || lockAssignment}
                                >
                                    +
                                </Button>
                                <DocHelp topic="navigation.assignPanel" />
                            </Box>

                            {/* growing list of added items */}
                            {(() => {
                                return (
                                    <Box>
                                        {this.state.added.length === 0 ? (
                                            <Typography
                                                variant="body1"
                                                color="text.secondary"
                                            >
                                                {I18n.t('No panels added')}
                                            </Typography>
                                        ) : (
                                            <div style={{ overflow: 'auto' }}>
                                                <List dense>
                                                    {this.state.added.map(a => {
                                                        const topic = a.panelTopic;
                                                        const isPending = this.state.pendingDelete === topic;
                                                        // an orphaned assignment can always be removed, also from the main page
                                                        const orphaned = this.isOrphanedTopic(topic);
                                                        const locked = lockAssignment && !orphaned;
                                                        const knobIssue = this.knobIssueOf(topic);
                                                        // only render list item here; notices are shown in the lower summary
                                                        return (
                                                            <React.Fragment key={topic}>
                                                                <ListItem
                                                                    component="div"
                                                                    disablePadding
                                                                    sx={{
                                                                        '&:hover .delete-icon': {
                                                                            opacity: 1,
                                                                        },
                                                                    }}
                                                                    secondaryAction={
                                                                        <IconButton
                                                                            disabled={!this.state.alive || locked}
                                                                            className="delete-icon"
                                                                            edge="end"
                                                                            aria-label="delete"
                                                                            size="small"
                                                                            onClick={e => {
                                                                                if (!this.state.alive || locked) {
                                                                                    return;
                                                                                }
                                                                                e.stopPropagation();
                                                                                // Two-step delete on mobile (touch devices)
                                                                                if (!isPending) {
                                                                                    // First tap: mark as pending
                                                                                    this.setState({
                                                                                        pendingDelete: topic,
                                                                                    });
                                                                                    // Auto-clear after 3 seconds
                                                                                    setTimeout(() => {
                                                                                        if (
                                                                                            this.state.pendingDelete ===
                                                                                            topic
                                                                                        ) {
                                                                                            this.setState({
                                                                                                pendingDelete:
                                                                                                    undefined,
                                                                                            });
                                                                                        }
                                                                                    }, 3000);
                                                                                } else {
                                                                                    // Second tap: confirm delete
                                                                                    const updated =
                                                                                        this.state.added.filter(
                                                                                            p => p.panelTopic !== topic,
                                                                                        );
                                                                                    const updatedAssignments =
                                                                                        this.state.assignments.filter(
                                                                                            ass => ass.topic !== topic,
                                                                                        );
                                                                                    const newSelected =
                                                                                        updated.length > 0
                                                                                            ? updated[0]?.panelTopic
                                                                                            : undefined;
                                                                                    this.setState({
                                                                                        added: updated,
                                                                                        assignments: updatedAssignments,
                                                                                        selectedAddedTopic: newSelected,
                                                                                        pendingDelete: undefined,
                                                                                    });
                                                                                    if (
                                                                                        this.props.onAssign &&
                                                                                        this.props.uniqueName
                                                                                    ) {
                                                                                        this.props.onAssign(
                                                                                            this.props.uniqueName,
                                                                                            updatedAssignments,
                                                                                        );
                                                                                    }
                                                                                }
                                                                            }}
                                                                            sx={{
                                                                                color: isPending
                                                                                    ? 'error.dark'
                                                                                    : 'error.main',
                                                                                opacity: { xs: 1, md: 0 }, // Always visible on mobile
                                                                                transition: 'opacity 0.2s',
                                                                                backgroundColor: isPending
                                                                                    ? 'error.main'
                                                                                    : 'transparent',
                                                                                '&:hover': {
                                                                                    backgroundColor: isPending
                                                                                        ? 'error.dark'
                                                                                        : 'action.hover',
                                                                                },
                                                                                pointerEvents: this.state.alive
                                                                                    ? 'auto'
                                                                                    : 'none',
                                                                            }}
                                                                        >
                                                                            <DeleteOutlineIcon fontSize="small" />
                                                                        </IconButton>
                                                                    }
                                                                >
                                                                    <ListItemButton
                                                                        selected={
                                                                            this.state.selectedAddedTopic === topic
                                                                        }
                                                                        onClick={() => {
                                                                            this.selectAdded(topic);
                                                                            // Show delete icon on mobile when selecting
                                                                            this.setState({ pendingDelete: undefined });
                                                                        }}
                                                                        sx={{
                                                                            // Ensure text takes full width minus icon space
                                                                            pr: 6,
                                                                        }}
                                                                        disabled={!this.state.alive}
                                                                    >
                                                                        {orphaned && (
                                                                            <Tooltip
                                                                                title={I18n.t(
                                                                                    'nav_assignment_orphaned',
                                                                                )}
                                                                            >
                                                                                <WarningAmberIcon
                                                                                    fontSize="small"
                                                                                    sx={{
                                                                                        color: 'warning.main',
                                                                                        mr: 1,
                                                                                    }}
                                                                                />
                                                                            </Tooltip>
                                                                        )}
                                                                        {knobIssue && (
                                                                            <Tooltip
                                                                                title={I18n.t(
                                                                                    KNOB_PAGE_ISSUE_KEY,
                                                                                ).replace('%s', () => a.friendlyName)}
                                                                            >
                                                                                <WarningAmberIcon
                                                                                    fontSize="small"
                                                                                    data-knob="page-issue"
                                                                                    sx={{
                                                                                        color: 'warning.main',
                                                                                        mr: 1,
                                                                                    }}
                                                                                />
                                                                            </Tooltip>
                                                                        )}
                                                                        <ListItemText
                                                                            primary={
                                                                                topic === ALL_PANELS_SPECIAL_ID
                                                                                    ? `(${I18n.t('all') || 'All'})`
                                                                                    : a.friendlyName
                                                                            }
                                                                            slotProps={{
                                                                                primary: {
                                                                                    sx: {
                                                                                        fontSize: '1.05rem', // anpassen: z.B. '1.2rem' oder '16px'
                                                                                        lineHeight: 1.2,
                                                                                        color: orphaned
                                                                                            ? 'warning.main'
                                                                                            : undefined,
                                                                                    },
                                                                                },
                                                                            }}
                                                                            sx={{
                                                                                // Text should use full available width
                                                                                flex: 1,
                                                                                overflow: 'hidden',
                                                                                textOverflow: 'ellipsis',
                                                                            }}
                                                                        />
                                                                    </ListItemButton>
                                                                </ListItem>
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </List>
                                            </div>
                                        )}
                                    </Box>
                                );
                            })()}

                            {this.props.popupPage ? (
                                this.renderPopupPageNavigation()
                            ) : (
                                <>
                                    <Divider
                                        textAlign="right"
                                        sx={{ my: 1 }}
                                    >
                                        <DocHelp topic="navigation.targets" />
                                    </Divider>

                                    {/* navigation selectors for the selected added panel (labels only, options removed) */}
                                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1 }}>
                                        <Box>
                                            <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                                                {this.renderNavFieldLabel(
                                                    this.state.selectedAddedTopic,
                                                    'prev',
                                                    'prev',
                                                    {
                                                        hint: lockAssignment ? undefined : I18n.t('nav_prev_tooltip'),
                                                        sx: { mr: 0.5 },
                                                    },
                                                )}
                                            </Box>
                                            <Select
                                                size="small"
                                                displayEmpty
                                                aria-label="prev"
                                                value={
                                                    lockAssignment
                                                        ? ''
                                                        : this.getNavValue(this.state.selectedAddedTopic, 'prev') || ''
                                                }
                                                renderValue={this.renderNavSelectValue(
                                                    'prev',
                                                    this.state.selectedAddedTopic ? (
                                                        <em>—</em>
                                                    ) : (
                                                        <em>{I18n.t('select_panel_first')}</em>
                                                    ),
                                                )}
                                                onOpen={() => {
                                                    if (this.state.selectedAddedTopic) {
                                                        void this.loadPagesForPanel(
                                                            this.state.selectedAddedTopic,
                                                            true,
                                                        );
                                                    }
                                                    void this.loadPanelNavigation();
                                                }}
                                                onChange={e =>
                                                    this.setNavigationForSelected({
                                                        prev: String(e.target.value) || undefined,
                                                    })
                                                }
                                                sx={{ width: '100%' }}
                                                disabled={
                                                    !this.state.alive ||
                                                    lockAssignment ||
                                                    (this.state.selectedAddedTopic
                                                        ? this.state.isLoading[this.state.selectedAddedTopic] || false
                                                        : false)
                                                }
                                                endAdornment={
                                                    this.state.selectedAddedTopic &&
                                                    this.state.isLoading[this.state.selectedAddedTopic] ? (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
                                                            <CircularProgress size={16} />
                                                        </Box>
                                                    ) : null
                                                }
                                            >
                                                <MenuItem value="">
                                                    {this.state.selectedAddedTopic ? (
                                                        <em>—</em>
                                                    ) : (
                                                        <em>{I18n.t('select_panel_first')}</em>
                                                    )}
                                                </MenuItem>
                                                {this.getSelectablePages(
                                                    pages,
                                                    this.getNavValue(this.state.selectedAddedTopic, 'prev'),
                                                    true,
                                                ).map((p: string) => (
                                                    <MenuItem
                                                        key={`prev-${p}`}
                                                        value={p}
                                                    >
                                                        {this.navTargetLabel(p)}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                            {this.renderNavCollisions('prev')}
                                        </Box>
                                        <Box>
                                            <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                                                {this.renderNavFieldLabel(
                                                    this.state.selectedAddedTopic,
                                                    'next',
                                                    'next',
                                                    {
                                                        hint: lockAssignment ? undefined : I18n.t('nav_next_tooltip'),
                                                        sx: { mr: 0.5 },
                                                    },
                                                )}
                                            </Box>
                                            <Select
                                                size="small"
                                                displayEmpty
                                                aria-label="next"
                                                value={
                                                    lockAssignment
                                                        ? ''
                                                        : this.getNavValue(this.state.selectedAddedTopic, 'next') || ''
                                                }
                                                renderValue={this.renderNavSelectValue(
                                                    'next',
                                                    this.state.selectedAddedTopic ? (
                                                        <em>—</em>
                                                    ) : (
                                                        <em>{I18n.t('select_panel_first')}</em>
                                                    ),
                                                )}
                                                onOpen={() => {
                                                    if (this.state.selectedAddedTopic) {
                                                        void this.loadPagesForPanel(
                                                            this.state.selectedAddedTopic,
                                                            true,
                                                        );
                                                    }
                                                    void this.loadPanelNavigation();
                                                }}
                                                onChange={e =>
                                                    this.setNavigationForSelected({
                                                        next: String(e.target.value) || undefined,
                                                    })
                                                }
                                                sx={{ width: '100%' }}
                                                disabled={
                                                    !this.state.alive ||
                                                    lockAssignment ||
                                                    (this.state.selectedAddedTopic
                                                        ? this.state.isLoading[this.state.selectedAddedTopic] || false
                                                        : false)
                                                }
                                                endAdornment={
                                                    this.state.selectedAddedTopic &&
                                                    this.state.isLoading[this.state.selectedAddedTopic] ? (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
                                                            <CircularProgress size={16} />
                                                        </Box>
                                                    ) : null
                                                }
                                            >
                                                <MenuItem value="">
                                                    {this.state.selectedAddedTopic ? (
                                                        <em>—</em>
                                                    ) : (
                                                        <em>{I18n.t('select_panel_first')}</em>
                                                    )}
                                                </MenuItem>
                                                {this.getSelectablePages(
                                                    pages,
                                                    this.getNavValue(this.state.selectedAddedTopic, 'next'),
                                                    true,
                                                ).map((p: string) => (
                                                    <MenuItem
                                                        key={`next-${p}`}
                                                        value={p}
                                                    >
                                                        {this.navTargetLabel(p)}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                            {this.renderNavCollisions('next')}
                                        </Box>
                                        <Box>
                                            {this.renderNavFieldLabel(
                                                this.state.selectedAddedTopic,
                                                'parent',
                                                'parent',
                                                {
                                                    sx: { mb: 0.5, display: 'block' },
                                                },
                                            )}
                                            <Select
                                                size="small"
                                                displayEmpty
                                                aria-label="parent"
                                                value={
                                                    lockAssignment
                                                        ? ''
                                                        : this.getNavValue(this.state.selectedAddedTopic, 'parent') ||
                                                          ''
                                                }
                                                renderValue={this.renderNavSelectValue('parent', <em>—</em>)}
                                                onOpen={() => {
                                                    if (this.state.selectedAddedTopic) {
                                                        void this.loadPagesForPanel(
                                                            this.state.selectedAddedTopic,
                                                            true,
                                                        );
                                                    }
                                                    void this.loadPanelNavigation();
                                                }}
                                                onChange={e =>
                                                    this.setNavigationForSelected({
                                                        parent: String(e.target.value) || undefined,
                                                    })
                                                }
                                                sx={{ width: '100%' }}
                                                disabled={
                                                    !this.state.alive ||
                                                    lockAssignment ||
                                                    (this.state.selectedAddedTopic
                                                        ? this.state.isLoading[this.state.selectedAddedTopic] || false
                                                        : false)
                                                }
                                                endAdornment={
                                                    this.state.selectedAddedTopic &&
                                                    this.state.isLoading[this.state.selectedAddedTopic] ? (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
                                                            <CircularProgress size={16} />
                                                        </Box>
                                                    ) : null
                                                }
                                            >
                                                <MenuItem value="">{<em>—</em>}</MenuItem>
                                                {this.getSelectablePages(
                                                    pages,
                                                    this.getNavValue(this.state.selectedAddedTopic, 'parent'),
                                                ).map((p: string) => (
                                                    <MenuItem
                                                        key={`parent-${p}`}
                                                        value={p}
                                                    >
                                                        {this.navTargetLabel(p)}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        </Box>
                                        <Box>
                                            {this.renderNavFieldLabel(this.state.selectedAddedTopic, 'home', 'home', {
                                                sx: { mb: 0.5, display: 'block' },
                                            })}
                                            <Select
                                                size="small"
                                                displayEmpty
                                                aria-label="home"
                                                value={
                                                    lockAssignment
                                                        ? ''
                                                        : this.getNavValue(this.state.selectedAddedTopic, 'home') || ''
                                                }
                                                renderValue={this.renderNavSelectValue('home', <em>—</em>)}
                                                onOpen={() => {
                                                    if (this.state.selectedAddedTopic) {
                                                        void this.loadPagesForPanel(
                                                            this.state.selectedAddedTopic,
                                                            true,
                                                        );
                                                    }
                                                    void this.loadPanelNavigation();
                                                }}
                                                onChange={e =>
                                                    this.setNavigationForSelected({
                                                        home: String(e.target.value) || undefined,
                                                    })
                                                }
                                                sx={{ width: '100%' }}
                                                disabled={
                                                    !this.state.alive ||
                                                    lockAssignment ||
                                                    (this.state.selectedAddedTopic
                                                        ? this.state.isLoading[this.state.selectedAddedTopic] || false
                                                        : false)
                                                }
                                                endAdornment={
                                                    this.state.selectedAddedTopic &&
                                                    this.state.isLoading[this.state.selectedAddedTopic] ? (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
                                                            <CircularProgress size={16} />
                                                        </Box>
                                                    ) : null
                                                }
                                            >
                                                <MenuItem value="">{<em>—</em>}</MenuItem>
                                                {this.getSelectablePages(
                                                    pages,
                                                    this.getNavValue(this.state.selectedAddedTopic, 'home'),
                                                ).map((p: string) => (
                                                    <MenuItem
                                                        key={`home-${p}`}
                                                        value={p}
                                                    >
                                                        {this.navTargetLabel(p)}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        </Box>
                                        {lockAssignment && (
                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                                sx={{ gridColumn: '1 / -1', display: 'block' }}
                                            >
                                                {I18n.t('main_page_resolved_neighbours')}
                                            </Typography>
                                        )}
                                        <FormControlLabel
                                            control={
                                                <Checkbox
                                                    checked={this.state.showSystemPages}
                                                    onChange={this.handleShowSystemPagesChange}
                                                    size="small"
                                                />
                                            }
                                            label={I18n.t('show_system_pages')}
                                        />
                                        <Divider sx={{ my: 1 }} />
                                    </Box>

                                    {/* Notice when no next/prev is selected */}
                                    {/* Für jedes hinzugefügte Panel: Status + nav summary */}
                                    {this.state.added.length > 0
                                        ? this.state.added.map(a => {
                                              const topic = a.panelTopic;
                                              const hasAll: boolean = this.state.added.some(
                                                  p => p.panelTopic === ALL_PANELS_SPECIAL_ID,
                                              );
                                              // The stored links of a start page are invalid - the summary shows the
                                              // neighbours the adapter resolved instead, like the fields above.
                                              const summaryValue = (field: NavField): string =>
                                                  lockAssignment
                                                      ? this.getResolvedNavValue(topic, field)
                                                      : this.getNavValue(topic, field);
                                              const nextValue = summaryValue('next');
                                              const prevValue = summaryValue('prev');
                                              const homeValue = summaryValue('home');
                                              const parentValue = summaryValue('parent');

                                              const anyNavSet = !!(nextValue || prevValue || homeValue || parentValue);

                                              const isAllThis = topic === ALL_PANELS_SPECIAL_ID;
                                              const showNotice = !lockAssignment && !nextValue && !prevValue;
                                              // the adapter excludes a panel from an "all panels" row only when its row
                                              // has no navigation object at all - once a link was set, the (even empty)
                                              // object stays and the page is built on this panel
                                              const rowHasNavigation =
                                                  this.state.assignments.find(p => p.topic === topic)?.navigation !==
                                                  undefined;
                                              const noticeKey = isAllThis
                                                  ? 'nav_all_requires_prev_next'
                                                  : hasAll && !rowHasNavigation
                                                    ? 'nav_remove_from_all_notice'
                                                    : 'nav_target_only_notice';

                                              return (
                                                  <Box
                                                      key={`panel-summary-${topic}`}
                                                      data-has-all={hasAll}
                                                      sx={{ mt: 2, mb: 1 }}
                                                  >
                                                      <Box
                                                          sx={{
                                                              display: 'flex',
                                                              alignItems: 'center',
                                                              gap: 1,
                                                              mb: 0.5,
                                                          }}
                                                      >
                                                          <Box
                                                              sx={{
                                                                  width: 10,
                                                                  height: 10,
                                                                  borderRadius: '50%',
                                                                  bgcolor: anyNavSet ? 'success.main' : 'error.main',
                                                              }}
                                                          />
                                                          <Typography
                                                              variant="subtitle2"
                                                              sx={{ fontWeight: 600 }}
                                                          >
                                                              {topic === ALL_PANELS_SPECIAL_ID
                                                                  ? `(${I18n.t('all') || 'All'})`
                                                                  : a.friendlyName || topic}
                                                          </Typography>
                                                      </Box>

                                                      <Box
                                                          sx={{
                                                              display: 'flex',
                                                              alignItems: 'center',
                                                              gap: 1,
                                                              flexWrap: 'wrap',
                                                          }}
                                                      >
                                                          {(['prev', 'next', 'parent', 'home'] as const).map(
                                                              (field, idx) => {
                                                                  const val = summaryValue(field);
                                                                  // Resolved links come from the running adapter - they exist.
                                                                  const missing =
                                                                      val && !lockAssignment
                                                                          ? this.getPanelsMissingTarget(topic, val)
                                                                          : [];
                                                                  return (
                                                                      <React.Fragment key={`${topic}-${field}`}>
                                                                          <Box
                                                                              sx={{
                                                                                  display: 'flex',
                                                                                  alignItems: 'center',
                                                                                  gap: 0.5,
                                                                              }}
                                                                          >
                                                                              {this.renderNavFieldLabel(
                                                                                  topic,
                                                                                  field,
                                                                                  I18n.t(field) || field,
                                                                              )}
                                                                              {missing.length > 0 ? (
                                                                                  <Tooltip
                                                                                      title={I18n.t(
                                                                                          'nav_target_missing',
                                                                                      )
                                                                                          .replace('%s', val)
                                                                                          .replace(
                                                                                              '%p',
                                                                                              missing.join(', '),
                                                                                          )}
                                                                                  >
                                                                                      <Typography
                                                                                          variant="body2"
                                                                                          color="warning.main"
                                                                                          sx={{ fontWeight: 600 }}
                                                                                      >
                                                                                          {val} ⚠
                                                                                      </Typography>
                                                                                  </Tooltip>
                                                                              ) : lockAssignment && val ? (
                                                                                  <Tooltip
                                                                                      title={I18n.t(
                                                                                          'main_page_resolved_neighbours',
                                                                                      )}
                                                                                  >
                                                                                      <Typography
                                                                                          variant="body2"
                                                                                          sx={{
                                                                                              fontStyle: 'italic',
                                                                                              color: 'text.disabled',
                                                                                          }}
                                                                                      >
                                                                                          {val}
                                                                                      </Typography>
                                                                                  </Tooltip>
                                                                              ) : (
                                                                                  <Typography variant="body2">
                                                                                      {val || <em>—</em>}
                                                                                  </Typography>
                                                                              )}
                                                                          </Box>
                                                                          {idx < 3 && (
                                                                              <Divider
                                                                                  orientation="vertical"
                                                                                  flexItem
                                                                                  sx={{ height: 18, mx: 1 }}
                                                                              />
                                                                          )}
                                                                      </React.Fragment>
                                                                  );
                                                              },
                                                          )}
                                                      </Box>

                                                      {/* per-panel notice: shown here under the panel summary; Divider follows the notice */}
                                                      {showNotice ? (
                                                          <Box sx={{ mt: 1 }}>
                                                              <Typography
                                                                  variant="caption"
                                                                  color="text.secondary"
                                                                  sx={{ fontStyle: 'italic' }}
                                                              >
                                                                  {I18n.t(noticeKey)}
                                                              </Typography>
                                                          </Box>
                                                      ) : null}
                                                  </Box>
                                              );
                                          })
                                        : null}
                                </>
                            )}

                            {/* children area removed as requested (was rendered below the parent select) */}
                        </>
                    )}

                    {activeTab === 1 && (
                        <>
                            {/* Tab 1: Placeholder content */}
                            {this.renderCommonFields()}
                        </>
                    )}
                </Box>
                <Snackbar
                    open={this.state.systemPageNoticeOpen}
                    autoHideDuration={3000}
                    onClose={(_event, reason) => {
                        // a second click on the label must not close the notice again
                        if (reason !== 'clickaway') {
                            this.setState({ systemPageNoticeOpen: false });
                        }
                    }}
                    message={I18n.t('nav_system_page_no_jump')}
                />
            </Box>
        );
    }
}

export default NavigationAssignmentPanel;
