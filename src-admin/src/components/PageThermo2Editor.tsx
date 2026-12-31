/**
 * Editor for thermostat pages (cardThermo2) in the PageConfig tab.
 *
 * The page is drawn like the panel shows it: headline, the ring with the three value lines and the
 * mode text, nine slots around it (four left, four right, one between - and +). Every area opens a
 * dialog with the settings of that area
 * (ConfigGeneric pattern of PageChartEditor: alive-gated fields, main-page lock). The slots are
 * filled the way the adapter does it at runtime (pageThermo2.ts): selector icons of the circuits
 * when there is more than one, then the buttons the adapter generates from the alias states, then
 * the configured items of the circuit, nine per page in the stored sort order.
 */
import { DEEP_LINK_OUTLINE } from '../deepLinkHighlight';
import React from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    FormLabel,
    IconButton,
    InputLabel,
    MenuItem,
    Radio,
    RadioGroup,
    Select,
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutlined';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutlined';
import LockIcon from '@mui/icons-material/Lock';
import ClearIcon from '@mui/icons-material/Clear';
import { I18n } from '@iobroker/gui-components';
import { rawItemListLabel } from './RawItemConfigDialog';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { EntitySelector } from './EntitySelector';
import { HeadlineFontSelect } from './HeadlineFontSelect';
import { DocHelp } from './DocHelp';
import { PanelTextField } from './PanelTextField';
import { withIconFont } from '../iconFontFamily';
import type { DocTopicKey } from '../docTopics';
import ChannelConfigDialog from './ChannelConfigDialog';
import { assignedPanels } from '../knobAdmin';
import { isKnobModel } from '../../../src/lib/types/knob';
import { assignedPanelName, itemTransferFileName } from '../itemTransfer';
import IconSelect from '../IconSelect';
import icons from '../icons.json';
import { getPageItemDefaultsByRole, getPageNaviItemDefaultsByRole } from '../../../src/lib/const/page-item-defaults';
import {
    type Thermo2Entry,
    type Thermo2CircuitConfig,
    type Thermo2SortOrder,
    type AdminPageItemConfig,
    type AdminPanelConfig,
    ADAPTER_NAME,
    thermo2MaxCircuits,
    thermo2Defaults,
    thermo2SortOrders,
    emptyThermo2Circuit,
    isMainPageEntry,
    normalizeChannelId,
    emptyChannelValueConfig,
    requiredScriptDataPoints,
    thermo2CircuitNames,
    thermo2CircuitUsable,
    thermo2ExpandedCircuits,
    type Thermo2ExpandedCircuit,
} from '../../../src/lib/types/adminShareConfig';
import { CardTypeBadge } from './CardTypeBadge';
import { Thermo2CircuitSelect, objectName } from './Thermo2CircuitSelect';

export interface PageThermo2EditorProps {
    entry: Thermo2Entry;
    onEntryChange: (updated: Thermo2Entry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: any;
    /** Expert-Mode aus dem json-config-System (Native-Toggle im Item-Dialog) */
    expertMode?: boolean;
    /** Alle verfügbaren Seiten (aus sendTo) – Navigationsziele im Item-Dialog */
    pagesList?: string[];
    /** configured panels - the name of the panel for the file name of an exported item */
    panels?: AdminPanelConfig[];
    /** item a deep link of the objects tab points to (index in `pageItems`): its circuit and page are shown, marked */
    highlightIndex?: number;
}

/** channel roles the adapter accepts for a heat circuit (pageThermo2.ts getPage) */
const CIRCUIT_ROLES: readonly string[] = ['thermostat', 'airCondition'];

/** slots per page on the panel (pageMenu.ts maxItems of cardThermo2): 0-3 left, 4-7 right, 8 between - and + */
const SLOTS = 9;

/**
 * slot i shows visible item SORT[order][i] (pageThermo2.ts update). With a sort order other than `V`
 * the adapter sorts eight entries only, slot 8 is not sent (-1).
 */
const SORT: Record<Thermo2SortOrder, number[]> = {
    V: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    H: [0, 4, 1, 5, 2, 6, 3, 7, -1],
    HM: [1, 5, 2, 6, 0, 4, 3, 7, -1],
    VM: [3, 0, 1, 2, 7, 4, 5, 6, -1],
    HB: [0, 5, 7, 2, 1, 4, 6, 3, -1],
    VB: [0, 4, 5, 1, 2, 6, 7, 3, -1],
};

/**
 * buttons the adapter generates from the alias states, in the order and with the icons of
 * pageThermo2.ts getPage (indicators: the icon of the inactive state, as the panel shows it mostly)
 */
const AUTO_STATES: readonly [string, string][] = [
    ['POWER', 'power-standby'],
    ['BOOST', 'fast-forward-60'],
    ['WINDOWOPEN', 'window-closed-variant'],
    ['PARTY', 'party-popper'],
    ['MAINTAIN', 'account-wrench'],
    ['UNREACH', 'wifi'],
    ['LOWBAT', 'battery-high'],
    ['ERROR', 'alert-circle'],
    ['VACATION', 'palm-tree'],
    ['WORKING', 'briefcase-check'],
];

type DialogKind = 'circuit' | 'limits' | 'display' | 'mode' | 'heat';
type LimitField = 'minValue' | 'maxValue' | 'stepValue';
type TextField2 = 'name' | 'name2' | 'unit' | 'unit2' | 'setState' | 'actualState' | 'humidityState' | 'modeState';
type IconField = 'icon' | 'icon2' | 'iconHeatCycle' | 'iconHeatCycle2';
type ColorField =
    | 'onColor'
    | 'onColor2'
    | 'iconHeatCycleOnColor'
    | 'iconHeatCycleOffColor'
    | 'iconHeatCycleOnColor2'
    | 'iconHeatCycleOffColor2';

/** a circuit as the panel counts it: an airCondition channel is heating and cooling */
type ExpandedCircuit = Thermo2ExpandedCircuit;

/** what a slot of the mock shows */
type SlotContent =
    | { kind: 'selector'; icon: string; label: string; active: boolean }
    | { kind: 'auto'; icon: string; label: string }
    | { kind: 'item'; icon: string; label: string; index: number; filter: number | undefined }
    /** an empty slot the user keeps on purpose (stored as placeholder item, config-manager type `empty`) */
    | { kind: 'gap'; index: number; filter: number | undefined };

/** channel id of a placeholder item (config-manager turns it into an empty slot) */
const GAP_ID = 'empty';

/**
 * placeholder item = reserved empty slot
 *
 * @param item stored item
 */
function isGapItem(item: AdminPageItemConfig | undefined | null): boolean {
    return !!item && !item.useNative && normalizeChannelId(item.channelId).valueStateId === GAP_ID;
}

/**
 * a placeholder item for one circuit (or all)
 *
 * @param filter expanded circuit index, undefined = all circuits
 */
function gapItem(filter: number | undefined): AdminPageItemConfig {
    return { channelId: emptyChannelValueConfig(GAP_ID), filter };
}

interface PageThermo2EditorState extends ConfigGenericState {
    alive: boolean;
    /** common.role per channel id; null = object not found */
    roles: Record<string, string | null>;
    /** common.name per object id */
    objectNames: Record<string, string>;
    /** data point keys the adapter will find below a channel (ACTUAL, SET, MODESET, ...), matched by role like the adapter */
    childKeys: Record<string, string[]>;
    /** selected expanded circuit (tab) */
    tab: number;
    /** page of the slots */
    page: number;
    /** index into pageItems while the item dialog is open; equal to the length when adding */
    editingIndex: number | null;
    /** placeholders to insert before a new item so that it lands on the clicked slot */
    pendingGaps: number;
    /** drop target under the dragged item: s<storedIndex> or f<visiblePos> */
    dragOverKey: string | null;
    /** stored index of the item being dragged (drawn transparent like in PageMenuEditor) */
    dragSource: number | null;
    /** open settings dialog */
    dialog: DialogKind | null;
    /** copy of the circuit while a dialog is open */
    draft: Thermo2CircuitConfig | null;
}

let iconMap: Map<string, string> | null = null;

/**
 * base64 source of an icon of the icon list
 *
 * @param name icon name
 */
function iconSrc(name: string): string {
    if (!name) {
        return '';
    }
    if (!iconMap) {
        iconMap = new Map();
        for (const icon of icons as { name: string; base64: string }[]) {
            iconMap.set(icon.name, icon.base64);
        }
    }
    return iconMap.get(name) ?? '';
}

/**
 * channel-like objects with a role the adapter accepts for a circuit
 *
 * @param obj object from the browser
 */
/** object types a circuit channel may have (also the `types` of the SelectID, which shows states only by default) */
const CIRCUIT_OBJECT_TYPES: ioBroker.ObjectType[] = ['channel', 'device', 'folder'];

function isCircuitObject(obj: ioBroker.Object): boolean {
    return !!obj && CIRCUIT_OBJECT_TYPES.includes(obj.type) && CIRCUIT_ROLES.includes(String(obj.common?.role ?? ''));
}

/**
 * number states (set, actual, humidity)
 *
 * @param obj object from the browser
 */
function isNumberState(obj: ioBroker.Object): boolean {
    return !!obj && obj.type === 'state' && obj.common?.type === 'number';
}

/**
 * writable number states (set temperature)
 *
 * @param obj object from the browser
 */
function isWritableNumberState(obj: ioBroker.Object): boolean {
    return isNumberState(obj) && obj.common?.write !== false;
}

/**
 * mode states: number (index into the list) or string (shown as is)
 *
 * @param obj object from the browser
 */
function isModeState(obj: ioBroker.Object): boolean {
    return !!obj && obj.type === 'state' && (obj.common?.type === 'number' || obj.common?.type === 'string');
}

/**
 * data point keys of the alias definition that the states below a channel satisfy - matched by
 * common.role (and common.type) like the adapter's searchDatapointsForItems, the state names do not matter
 *
 * @param channelRole role of the channel (thermostat, airCondition)
 * @param states objects one level below the channel
 */
function foundKeys(channelRole: string, states: ioBroker.Object[]): string[] {
    const def = (
        requiredScriptDataPoints as unknown as Record<
            string,
            { data: Record<string, { role?: string | string[]; type?: string | string[]; useKey?: boolean }> }
        >
    )[channelRole];
    if (!def) {
        return [];
    }
    const out: string[] = [];
    for (const [key, want] of Object.entries(def.data)) {
        const roles = Array.isArray(want.role) ? want.role : want.role ? [want.role] : [];
        const types = Array.isArray(want.type) ? want.type : want.type ? [want.type] : [];
        const hit = states.some(st => {
            // useKey: the adapter takes only the data point named exactly like the key (searchDatapointsForItems)
            if (want.useKey && String(st._id).split('.').pop() !== key) {
                return false;
            }
            const role = String(st.common?.role ?? '');
            const type = String(st.common?.type ?? '');
            return (roles.length === 0 || roles.includes(role)) && (types.length === 0 || types.includes(type));
        });
        if (hit) {
            out.push(key);
        }
    }
    return out;
}

/**
 * buttons the adapter will generate for an alias circuit (mirrors pageThermo2.ts getPage)
 *
 * @param keys state keys below the channel
 */
function autoItems(keys: string[]): { key: string; icon: string }[] {
    const has = (k: string): boolean => keys.includes(k);
    const out: { key: string; icon: string }[] = [];
    if (has('MODESET')) {
        out.push({ key: 'MODESET', icon: 'heat-wave' });
    } else {
        if (has('AUTOMATIC') || has('MANUAL')) {
            out.push(
                { key: 'AUTOMATIC', icon: 'alpha-a-circle-outline' },
                { key: 'MANUAL', icon: 'alpha-m-circle-outline' },
            );
        }
        if (has('OFF')) {
            out.push({ key: 'OFF', icon: 'power-off' });
        }
    }
    for (const [key, icon] of AUTO_STATES) {
        if (has(key)) {
            out.push({ key, icon });
        }
    }
    return out;
}

const EMPTY_COMMON: ioBroker.InstanceCommon = {} as ioBroker.InstanceCommon;

export class PageThermo2Editor extends ConfigGeneric<
    ConfigGenericProps & PageThermo2EditorProps,
    PageThermo2EditorState
> {
    private dialogRef = React.createRef<ChannelConfigDialog>();

    constructor(props: ConfigGenericProps & PageThermo2EditorProps) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            roles: {},
            objectNames: {},
            childKeys: {},
            tab: 0,
            page: 0,
            editingIndex: null,
            pendingGaps: 0,
            dragOverKey: null,
            dragSource: null,
            dialog: null,
            draft: null,
        };
    }

    componentWillUnmount(): void {
        const instance = this.props.oContext.instance ?? '0';
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
            this.onAliveChanged,
        );
    }

    async componentDidMount(): Promise<void> {
        const instance = this.props.oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;
        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            this.setState({ alive: !!state?.val });
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PageThermo2Editor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }
        this.showHighlightedItem();
        await this.loadObjects();
        // the automatic items of the circuit are known now - they move the item to another page
        this.showHighlightedItem();
    }

    async componentDidUpdate(prevProps: Readonly<ConfigGenericProps & PageThermo2EditorProps>): Promise<void> {
        if (
            prevProps.highlightIndex !== this.props.highlightIndex ||
            prevProps.entry.uniqueName !== this.props.entry.uniqueName
        ) {
            this.showHighlightedItem();
        }
        if (prevProps.entry !== this.props.entry) {
            await this.loadObjects();
        }
    }

    /**
     * Deep link of the objects tab: selects the circuit of the marked item (`filter`) and the page of the slots it is
     * on - the item dialog stays closed.
     */
    private showHighlightedItem(): void {
        const index = this.props.highlightIndex;
        const item = index !== undefined ? this.props.entry.pageItems?.[index] : undefined;
        if (index === undefined || !item) {
            return;
        }
        const tab = typeof item.filter === 'number' ? item.filter : this.state.tab;
        this.setState({ tab, page: 0 }, () => {
            const cur = this.current();
            if (!cur) {
                return;
            }
            const pos = this.visibleContents(cur, this.expanded()).findIndex(
                c => c.kind === 'item' && c.index === index,
            );
            if (pos >= 0) {
                this.setState({ page: Math.floor(pos / SLOTS) });
            }
        });
    }

    private onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const isAlive = state ? !!state.val : false;
        if (isAlive !== this.state.alive) {
            this.setState({ alive: isAlive });
        }
    };

    getText(key: string): string {
        return this.props.getText(key);
    }

    /** ids of the alias circuits (trimmed, non-empty) */
    private circuitIds(): string[] {
        return (this.props.entry.thermoItems ?? [])
            .filter(c => c && c.source !== 'states')
            .map(c => (c.channelId ?? '').trim())
            .filter(id => !!id);
    }

    /** roles, names and child states of the circuit channels, names of items that are not loaded yet */
    /**
     * @param extraIds channel ids to load in addition (a channel just selected in the circuit dialog -
     * the draft in the state is not updated yet when the selector commits)
     */
    private async loadObjects(extraIds: string[] = []): Promise<void> {
        const socket = this.props.oContext?.socket;
        if (!socket) {
            return;
        }
        const lang: string = (I18n as any).getLanguage?.() ?? 'en';
        const circuits = new Set<string>(this.circuitIds());
        // the channel of an open circuit dialog is not stored yet, but its role decides the plausibility
        const draft = this.state.draft;
        const draftId = draft && draft.source !== 'states' ? (draft.channelId ?? '').trim() : '';
        if (draftId) {
            circuits.add(draftId);
        }
        for (const id of extraIds) {
            if (id) {
                circuits.add(id);
            }
        }
        const wanted = new Set<string>(circuits);
        for (const item of this.props.entry.pageItems ?? []) {
            const id = normalizeChannelId(item?.channelId).valueStateId;
            if (item && !item.name && id) {
                wanted.add(id);
            }
        }
        const roles: Record<string, string | null> = { ...this.state.roles };
        const objectNames: Record<string, string> = { ...this.state.objectNames };
        const childKeys: Record<string, string[]> = { ...this.state.childKeys };
        let changed = false;
        for (const id of wanted) {
            if (id in roles) {
                continue;
            }
            try {
                const obj: ioBroker.Object | null | undefined = await socket.getObject(id);
                roles[id] = obj ? String(obj.common?.role ?? '') : null;
                const name = objectName(obj, lang);
                if (name) {
                    objectNames[id] = name;
                }
                if (circuits.has(id) && obj) {
                    const prefix = `${id}.`;
                    const states: Record<string, ioBroker.Object> =
                        (await socket.getObjectViewSystem('state', prefix, `${prefix}香`)) ?? {};
                    const below = Object.entries(states)
                        .filter(([sid]) => sid.startsWith(prefix) && !sid.slice(prefix.length).includes('.'))
                        .map(([, st]) => st);
                    childKeys[id] = foundKeys(String(obj.common?.role ?? ''), below);
                }
            } catch {
                roles[id] = null;
            }
            changed = true;
        }
        if (changed) {
            this.setState({ roles, objectNames, childKeys });
        }
    }

    /**
     * the role, name and states of a channel are read again after it was changed
     *
     * @param id channel id as typed or selected
     */
    private forgetObject(id: string): void {
        const trimmed = id.trim();
        if (!trimmed) {
            return;
        }
        if (!(trimmed in this.state.roles)) {
            // not loaded yet (e.g. just selected for a new circuit) - load it
            void this.loadObjects([trimmed]);
            return;
        }
        const roles = { ...this.state.roles };
        const objectNames = { ...this.state.objectNames };
        const childKeys = { ...this.state.childKeys };
        delete roles[trimmed];
        delete objectNames[trimmed];
        delete childKeys[trimmed];
        this.setState({ roles, objectNames, childKeys }, () => void this.loadObjects([trimmed]));
    }

    /**
     * whether a stored circuit is usable by the adapter (alias with channel or states with set + actual)
     *
     * @param circuit stored circuit
     */
    private circuitUsable(circuit: Thermo2CircuitConfig): boolean {
        return thermo2CircuitUsable(circuit);
    }

    /**
     * the circuits as the panel counts them: unusable ones are skipped by the adapter, an airCondition
     * channel takes two places (heating and cooling); the index is the `filter` value of the items
     */
    private expanded(): ExpandedCircuit[] {
        return this.expandedOf(this.props.entry.thermoItems ?? []);
    }

    /**
     * the expanded circuits of a given list of stored circuits (shared with the default circuit selection)
     *
     * @param thermoItems stored circuits
     */
    private expandedOf(thermoItems: Thermo2CircuitConfig[]): ExpandedCircuit[] {
        return thermo2ExpandedCircuits(thermoItems, this.state.roles, this.state.objectNames);
    }

    /** labels of the expanded circuits for the item dialog */
    private circuitLabels(): string[] {
        return this.expanded().map(c => c.label);
    }

    /**
     * the stored circuit the editor currently works on: the selected tab, or - when no circuit is
     * usable yet - the first stored one
     */
    private current(): {
        circuit: Thermo2CircuitConfig;
        stored: number;
        expandedIndex: number;
        cooling: boolean;
    } | null {
        const items = this.props.entry.thermoItems ?? [];
        const expanded = this.expanded();
        if (expanded.length > 0) {
            const tab = Math.min(this.state.tab, expanded.length - 1);
            const e = expanded[tab];
            return { circuit: items[e.stored], stored: e.stored, expandedIndex: tab, cooling: e.cooling };
        }
        if (items.length > 0) {
            return { circuit: items[0], stored: 0, expandedIndex: -1, cooling: false };
        }
        return null;
    }

    /**
     * everything the panel shows around the ring for the selected circuit, in runtime order
     *
     * @param cur current circuit
     * @param expanded expanded circuits
     */
    private visibleContents(
        cur: NonNullable<ReturnType<PageThermo2Editor['current']>>,
        expanded: ExpandedCircuit[],
    ): SlotContent[] {
        const out: SlotContent[] = [];
        if (expanded.length > 1) {
            expanded.forEach((e, i) => {
                const c = this.props.entry.thermoItems[e.stored];
                const icon =
                    (e.cooling ? c.iconHeatCycle2 : c.iconHeatCycle)?.trim() || `numeric-${i + 1}-circle-outline`;
                out.push({
                    kind: 'selector',
                    icon,
                    label: this.getText('thermo2_selectorItem').replace('%s', `${i + 1}: ${e.label}`),
                    active: i === cur.expandedIndex,
                });
            });
        }
        if (cur.circuit.source !== 'states') {
            const keys = this.state.childKeys[(cur.circuit.channelId ?? '').trim()] ?? [];
            for (const a of autoItems(keys)) {
                out.push({ kind: 'auto', icon: a.icon, label: this.getText('thermo2_autoItem').replace('%s', a.key) });
            }
        }
        (this.props.entry.pageItems ?? []).forEach((item, index) => {
            if (!item) {
                // hole in the array: the adapter sends an empty slot for every circuit
                out.push({ kind: 'gap', index, filter: undefined });
                return;
            }
            const filter = typeof item.filter === 'number' ? item.filter : undefined;
            if (filter !== undefined && filter !== cur.expandedIndex) {
                return;
            }
            if (isGapItem(item)) {
                out.push({ kind: 'gap', index, filter });
                return;
            }
            const channelId = normalizeChannelId(item.channelId).valueStateId;
            const label = item.useNative
                ? rawItemListLabel(item.native)
                : item.name || this.state.objectNames[channelId] || channelId || String(index + 1);
            out.push({ kind: 'item', icon: this.itemIcon(item), label, index, filter });
        });
        return out;
    }

    /**
     * icon name of an item: the explicit one or the default of its role
     *
     * @param item stored item
     */
    private itemIcon(item: AdminPageItemConfig): string {
        // raw item: the raw data alone count - kept standard fields (icons, role) are not shown
        if (item.useNative) {
            return '';
        }
        if (item.trueIcon) {
            return item.trueIcon;
        }
        const role = item.role ?? '';
        if (item.isNavigation) {
            const d = getPageNaviItemDefaultsByRole(role);
            if (d) {
                return d.iconOn;
            }
        }
        const d = getPageItemDefaultsByRole(role);
        return d ? d.iconOn : '';
    }

    // ---------- circuits ----------

    private updateCircuits(thermoItems: Thermo2CircuitConfig[]): void {
        this.props.onEntryChange({ ...this.props.entry, thermoItems });
    }

    /** opens the circuit dialog for a new circuit; it is stored with "Apply" only, so cancel leaves nothing behind */
    private handleCircuitAdd = (): void => {
        if ((this.props.entry.thermoItems ?? []).length >= thermo2MaxCircuits) {
            return;
        }
        this.draftStored = -1;
        this.setState({ draft: emptyThermo2Circuit(), dialog: 'circuit' });
    };

    /**
     * a circuit may be applied: an alias channel with a circuit role (object loaded), or the set and
     * actual data points - this keeps circuits without data source out of the configuration
     *
     * @param c circuit draft
     */
    private circuitPlausible(c: Thermo2CircuitConfig): boolean {
        if (c.source === 'states') {
            return this.circuitUsable(c);
        }
        const id = (c.channelId ?? '').trim();
        const role = id ? this.state.roles[id] : undefined;
        return !!id && typeof role === 'string' && CIRCUIT_ROLES.includes(role);
    }

    /** removes the circuits without data source (older configurations); the items keep their circuits */
    private removeUnusableCircuits = (): void => {
        const oldItems = this.props.entry.thermoItems ?? [];
        const keep = oldItems.map(c => !!c && this.circuitUsable(c));
        const thermoItems = oldItems.filter((_c, i) => keep[i]);
        const newIndex: number[] = [];
        let n = 0;
        keep.forEach(k => newIndex.push(k ? n++ : -1));
        const pageItems = this.remapItems(oldItems, thermoItems, st => newIndex[st] ?? -1);
        this.props.onEntryChange({ ...this.props.entry, thermoItems, pageItems });
        this.setState({ tab: 0, page: 0 });
    };

    /** stored index the open dialog belongs to */
    private draftStored = 0;

    private openDialog(kind: DialogKind): void {
        const cur = this.current();
        if (!cur) {
            return;
        }
        this.draftStored = cur.stored;
        this.setState({ dialog: kind, draft: { ...cur.circuit, modeList: [...(cur.circuit.modeList ?? [])] } });
    }

    private closeDialog = (): void => {
        this.setState({ dialog: null, draft: null });
    };

    private applyDialog = (): void => {
        const { draft } = this.state;
        if (!draft) {
            return;
        }
        if (this.state.dialog === 'circuit' && !this.circuitPlausible(draft)) {
            return;
        }
        const thermoItems = [...(this.props.entry.thermoItems ?? [])];
        const isNew = this.draftStored < 0;
        if (isNew) {
            thermoItems.push(draft);
        } else {
            thermoItems[this.draftStored] = draft;
        }
        this.updateCircuits(thermoItems);
        if (isNew) {
            const tab = this.expandedOf(thermoItems).findIndex(e => e.stored === thermoItems.length - 1);
            this.setState({ dialog: null, draft: null, tab: Math.max(0, tab), page: 0 });
        } else {
            this.setState({ dialog: null, draft: null });
        }
    };

    /**
     * page items after a change of the stored circuits: `filter` follows its circuit, items bound only
     * to a removed circuit are dropped. `filter` is the expanded index, so the mapping goes through
     * stored index + cooling half.
     *
     * @param oldItems circuits before the change
     * @param newItems circuits after the change
     * @param storedMap old stored index to new stored index, -1 = removed
     */
    private remapItems(
        oldItems: Thermo2CircuitConfig[],
        newItems: Thermo2CircuitConfig[],
        storedMap: (stored: number) => number,
    ): NonNullable<Thermo2Entry['pageItems']> {
        const before = this.expandedOf(oldItems);
        const after = this.expandedOf(newItems);
        const out: NonNullable<Thermo2Entry['pageItems']> = [];
        for (const item of this.props.entry.pageItems ?? []) {
            if (!item || typeof item.filter !== 'number' || !before[item.filter]) {
                out.push(item);
                continue;
            }
            const e = before[item.filter];
            const stored = storedMap(e.stored);
            if (stored < 0) {
                continue;
            }
            const filter = after.findIndex(a => a.stored === stored && a.cooling === e.cooling);
            out.push(filter >= 0 ? { ...item, filter } : item);
        }
        return out;
    }

    private deleteCurrentCircuit = (): void => {
        const oldItems = this.props.entry.thermoItems ?? [];
        const del = this.draftStored;
        if (del < 0) {
            this.setState({ dialog: null, draft: null });
            return;
        }
        const thermoItems = oldItems.filter((_c, i) => i !== del);
        const pageItems = this.remapItems(oldItems, thermoItems, s => (s === del ? -1 : s > del ? s - 1 : s));
        this.props.onEntryChange({ ...this.props.entry, thermoItems, pageItems });
        this.setState({ dialog: null, draft: null, tab: 0 });
    };

    private moveCurrentCircuit(delta: -1 | 1): void {
        const oldItems = this.props.entry.thermoItems ?? [];
        const from = this.draftStored;
        const target = from + delta;
        if (target < 0 || target >= oldItems.length) {
            return;
        }
        const thermoItems = [...oldItems];
        [thermoItems[from], thermoItems[target]] = [thermoItems[target], thermoItems[from]];
        const pageItems = this.remapItems(oldItems, thermoItems, s => (s === from ? target : s === target ? from : s));
        this.draftStored = target;
        this.props.onEntryChange({ ...this.props.entry, thermoItems, pageItems });
        this.setState({ tab: Math.max(0, this.state.tab + delta) });
    }

    private setDraft<K extends keyof Thermo2CircuitConfig>(field: K, value: Thermo2CircuitConfig[K]): void {
        if (!this.state.draft) {
            return;
        }
        this.setState({ draft: { ...this.state.draft, [field]: value } });
    }

    /**
     * empty or invalid input clears the field; the adapter then uses its default
     *
     * @param field limit field
     * @param raw text of the input
     */
    private setDraftLimit(field: LimitField, raw: string): void {
        const n = parseFloat(raw);
        this.setDraft(field, Number.isFinite(n) ? n : undefined);
    }

    // ---------- items ----------

    private updateItems(pageItems: (AdminPageItemConfig | undefined)[]): void {
        // trailing empty slots carry no position - the adapter drops them as well
        while (
            pageItems.length &&
            (pageItems[pageItems.length - 1] == null || isGapItem(pageItems[pageItems.length - 1]))
        ) {
            pageItems.pop();
        }
        this.props.onEntryChange({ ...this.props.entry, pageItems });
    }

    /**
     * opens the item dialog
     *
     * @param index stored index (length = new item)
     * @param filter preset circuit of a new item
     * @param pendingGaps placeholders to insert before a new item (free slot further back was clicked)
     */
    private openItem(index: number, filter?: number, pendingGaps = 0): void {
        const items = this.props.entry.pageItems ?? [];
        const stored = items[index];
        const item =
            stored && !isGapItem(stored)
                ? stored
                : filter !== undefined
                  ? ({ filter } as Partial<AdminPageItemConfig>)
                  : undefined;
        this.setState({ editingIndex: index, pendingGaps });
        this.dialogRef.current?.openWith(item, true);
    }

    private handleItemSave = (config: AdminPageItemConfig): void => {
        const { editingIndex, pendingGaps } = this.state;
        if (editingIndex === null) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        if (editingIndex >= pageItems.length && pendingGaps > 0) {
            const filter = typeof config.filter === 'number' ? config.filter : undefined;
            for (let i = 0; i < pendingGaps; i++) {
                pageItems.push(gapItem(filter));
            }
            pageItems.push(config);
        } else {
            while (pageItems.length <= editingIndex) {
                pageItems.push(undefined);
            }
            pageItems[editingIndex] = config;
        }
        this.setState({ editingIndex: null, pendingGaps: 0 });
        this.updateItems(pageItems);
    };

    /**
     * an item leaves its slot empty (the items behind keep their places); an empty slot is removed
     *
     * @param index stored index
     */
    private deleteItem(index: number): void {
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        const item = pageItems[index];
        if (item && !isGapItem(item)) {
            pageItems[index] = gapItem(typeof item.filter === 'number' ? item.filter : undefined);
        } else {
            pageItems.splice(index, 1);
        }
        this.updateItems(pageItems);
    }

    /**
     * number of leading slots the adapter fills itself (selectors, generated buttons)
     *
     * @param visible
     */
    private prefixLength(visible: SlotContent[]): number {
        return visible.filter(v => v.kind !== 'item' && v.kind !== 'gap').length;
    }

    /**
     * stored indices that show up for a circuit (items and empty slots), in stored order
     *
     * @param pageItems stored items
     * @param expandedIndex circuit
     */
    private visibleItemIndices(pageItems: (AdminPageItemConfig | undefined)[], expandedIndex: number): number[] {
        const out: number[] = [];
        pageItems.forEach((item, index) => {
            const filter = item && typeof item.filter === 'number' ? item.filter : undefined;
            if (!item || filter === undefined || filter === expandedIndex) {
                out.push(index);
            }
        });
        return out;
    }

    /**
     * new item on a free slot: the slots before it get placeholders when the item is saved
     *
     * @param visiblePos position of the clicked slot in the visible list of the circuit
     * @param visible visible list
     * @param cur current circuit
     */
    private addItemAt(
        visiblePos: number,
        visible: SlotContent[],
        cur: NonNullable<ReturnType<PageThermo2Editor['current']>>,
    ): void {
        const pageItems = this.props.entry.pageItems ?? [];
        const have = this.visibleItemIndices(pageItems, cur.expandedIndex).length;
        const wanted = visiblePos - this.prefixLength(visible);
        this.openItem(pageItems.length, cur.expandedIndex, Math.max(0, wanted - have));
    }

    /**
     * moves a stored item onto a free slot; placeholders fill the slots in between
     *
     * @param index stored index of the item
     * @param visiblePos position of the free slot in the visible list
     * @param visible visible list
     * @param cur current circuit
     */
    private placeAtVisible(
        index: number,
        visiblePos: number,
        visible: SlotContent[],
        cur: NonNullable<ReturnType<PageThermo2Editor['current']>>,
    ): void {
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        const moved = pageItems[index];
        if (!moved) {
            return;
        }
        pageItems.splice(index, 1);
        const wanted = visiblePos - this.prefixLength(visible);
        let have = this.visibleItemIndices(pageItems, cur.expandedIndex).length;
        while (have < wanted) {
            pageItems.push(gapItem(cur.expandedIndex));
            have++;
        }
        pageItems.push(moved);
        this.updateItems(pageItems);
    }

    // ---------- drag & drop (as in PageMenuEditor) ----------

    private dragSource: number | null = null;

    private onDragStart(index: number, e: React.DragEvent): void {
        this.dragSource = index;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
        this.setState({ dragSource: index });
    }

    private onDragOver(key: string, e: React.DragEvent): void {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this.state.dragOverKey !== key) {
            this.setState({ dragOverKey: key });
        }
    }

    private onDragLeave = (): void => {
        this.setState({ dragOverKey: null });
    };

    private onDragEnd = (): void => {
        this.dragSource = null;
        this.setState({ dragOverKey: null, dragSource: null });
    };

    /**
     * drop on an item or empty slot: the two change places
     *
     * @param target
     * @param e
     */
    private onDropStored(target: number, e: React.DragEvent): void {
        e.preventDefault();
        const src = this.dragSource;
        this.onDragEnd();
        if (src === null || src === target) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        [pageItems[src], pageItems[target]] = [pageItems[target], pageItems[src]];
        this.updateItems(pageItems);
    }

    /**
     * drop on a free slot further back
     *
     * @param visiblePos
     * @param visible
     * @param cur
     * @param e
     */
    private onDropFree(
        visiblePos: number,
        visible: SlotContent[],
        cur: NonNullable<ReturnType<PageThermo2Editor['current']>>,
        e: React.DragEvent,
    ): void {
        e.preventDefault();
        const src = this.dragSource;
        this.onDragEnd();
        if (src === null) {
            return;
        }
        this.placeAtVisible(src, visiblePos, visible, cur);
    }

    /**
     * hover actions of an item or empty slot: move earlier/later, delete
     *
     * @param index stored index
     * @param visible visible list
     */
    private renderActions(index: number, visible: SlotContent[]): React.JSX.Element {
        const movable = visible.filter(v => v.kind === 'item' || v.kind === 'gap');
        const vpos = movable.findIndex(v => (v.kind === 'item' || v.kind === 'gap') && v.index === index);
        return (
            <Box
                className="t2-actions"
                sx={{
                    display: 'none',
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0,0,0,0.7)',
                }}
            >
                <IconButton
                    size="small"
                    sx={{ color: '#fff', p: 0.25 }}
                    disabled={vpos <= 0}
                    onClick={e => {
                        e.stopPropagation();
                        this.moveItem(index, -1, visible);
                    }}
                >
                    <ChevronLeftIcon sx={{ fontSize: 16 }} />
                </IconButton>
                <IconButton
                    size="small"
                    sx={{ color: '#fff', p: 0.25 }}
                    disabled={vpos >= movable.length - 1}
                    onClick={e => {
                        e.stopPropagation();
                        this.moveItem(index, 1, visible);
                    }}
                >
                    <ChevronRightIcon sx={{ fontSize: 16 }} />
                </IconButton>
                <IconButton
                    size="small"
                    sx={{ color: '#f66', p: 0.25 }}
                    onClick={e => {
                        e.stopPropagation();
                        this.deleteItem(index);
                    }}
                >
                    <DeleteIcon sx={{ fontSize: 16 }} />
                </IconButton>
            </Box>
        );
    }

    /**
     * moves an item before/after its visible neighbour (the stored order decides the slot)
     *
     * @param index stored index
     * @param delta -1 earlier, 1 later
     * @param visible the visible items of the current circuit
     */
    private moveItem(index: number, delta: -1 | 1, visible: SlotContent[]): void {
        const itemsVisible = visible.filter(
            (v): v is Extract<SlotContent, { kind: 'item' | 'gap' }> => v.kind === 'item' || v.kind === 'gap',
        );
        const pos = itemsVisible.findIndex(v => v.index === index);
        const neighbour = itemsVisible[pos + delta];
        if (pos < 0 || !neighbour) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        [pageItems[index], pageItems[neighbour.index]] = [pageItems[neighbour.index], pageItems[index]];
        this.updateItems(pageItems);
    }

    // ---------- rendering: dialogs ----------

    /**
     * Text field of the circuit dialog.
     *
     * @param field config field
     * @param labelKey translation key of the label
     * @param placeholder shown in the empty field
     * @param panelText `${icon:<name>}` replacement and icon font (circuit name = headline of the page)
     */
    private renderTextField(
        field: TextField2,
        labelKey: string,
        placeholder = '',
        panelText = false,
    ): React.JSX.Element {
        const { draft } = this.state;
        const value = draft?.[field] ?? '';
        if (panelText) {
            return (
                <PanelTextField
                    fullWidth
                    variant="standard"
                    autoComplete="off"
                    label={this.getText(labelKey)}
                    value={value}
                    placeholder={placeholder}
                    onChange={v => this.setDraft(field, v)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ mb: 2 }}
                />
            );
        }
        return (
            <TextField
                fullWidth
                variant="standard"
                type="text"
                autoComplete="off"
                label={this.getText(labelKey)}
                value={value}
                placeholder={placeholder}
                onChange={e => this.setDraft(field, e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ mb: 2 }}
            />
        );
    }

    private renderLimitField(field: LimitField, labelKey: string): React.JSX.Element {
        const { draft } = this.state;
        return (
            <TextField
                variant="standard"
                type="number"
                label={this.getText(labelKey)}
                value={draft?.[field] ?? ''}
                placeholder={String(thermo2Defaults[field])}
                onChange={e => this.setDraftLimit(field, e.target.value)}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 'any', min: 0 } }}
                sx={{ width: 160, mr: 2, mb: 2 }}
            />
        );
    }

    private renderStateField(
        field: 'setState' | 'actualState' | 'humidityState' | 'modeState',
        labelKey: string,
        filterFunc: (obj: ioBroker.Object) => boolean,
    ): React.JSX.Element {
        const { oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        return (
            <Box sx={{ mb: 2 }}>
                <EntitySelector
                    label={this.getText(labelKey)}
                    value={this.state.draft?.[field] ?? ''}
                    onChange={(v: string) => this.setDraft(field, v)}
                    socket={oContext.socket}
                    theme={theme}
                    themeType={themeType}
                    dialogName={`selectThermo2_${field}`}
                    filterFunc={filterFunc}
                />
            </Box>
        );
    }

    private renderIconField(field: IconField, labelKey: string, placeholder: string): React.JSX.Element {
        const { oContext, themeName } = this.props;
        const value = this.state.draft?.[field] ?? '';
        const label = placeholder
            ? `${this.getText(labelKey)} (${this.getText('thermo2_defaultIs').replace('%s', placeholder)})`
            : this.getText(labelKey);
        return (
            <Box sx={{ mb: 2, pt: 1 }}>
                <IconSelect
                    oContext={oContext}
                    alive={true}
                    changed={false}
                    themeName={themeName}
                    common={EMPTY_COMMON}
                    attr={field}
                    data={{ [field]: value }}
                    originalData={{ [field]: value }}
                    onError={() => {}}
                    schema={{ type: 'custom', name: 'IconSelect', url: '', label, i18n: false }}
                    custom
                    onChange={(attrOrData, val, cb): void => {
                        let icon = '';
                        if (typeof attrOrData === 'object') {
                            icon = (attrOrData as Record<string, string>)[field] ?? '';
                        } else if (typeof val === 'string') {
                            icon = val;
                        }
                        this.setDraft(field, icon);
                        if (cb) {
                            cb();
                        }
                    }}
                />
            </Box>
        );
    }

    private renderColorField(field: ColorField, labelKey: string, defaultColor: string): React.JSX.Element {
        const value = this.state.draft?.[field];
        return (
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, mb: 2 }}>
                <TextField
                    variant="standard"
                    type="color"
                    label={this.getText(labelKey)}
                    value={value || defaultColor}
                    onChange={e => this.setDraft(field, e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ width: 160 }}
                />
                <Tooltip title={this.getText('thermo2_resetDefault')}>
                    <span>
                        <IconButton
                            size="small"
                            disabled={!value}
                            onClick={() => this.setDraft(field, undefined)}
                        >
                            <ClearIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>
                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    {value ? value : this.getText('thermo2_defaultIs').replace('%s', defaultColor)}
                </Typography>
            </Box>
        );
    }

    private renderDialog(): React.JSX.Element | null {
        const { dialog, draft } = this.state;
        if (!dialog || !draft) {
            return null;
        }
        const { oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        const id = (draft.channelId ?? '').trim();
        const role = draft.source !== 'states' && id ? this.state.roles[id] : undefined;
        const isAir = role === 'airCondition';
        let problem: string | undefined;
        if (draft.source !== 'states' && id && role === null) {
            problem = this.getText('thermo2_channelMissing').replace('%s', id);
        } else if (draft.source !== 'states' && id && typeof role === 'string' && !CIRCUIT_ROLES.includes(role)) {
            problem = this.getText('thermo2_wrongRole')
                .replace('%s', id)
                .replace('%s', role || '-');
        }
        const count = (this.props.entry.thermoItems ?? []).length;
        const titles: Record<DialogKind, string> = {
            circuit: 'thermo2_dialogCircuit',
            limits: 'thermo2_dialogLimits',
            display: 'thermo2_dialogDisplay',
            mode: 'thermo2_dialogMode',
            heat: 'thermo2_dialogHeat',
        };
        const helpTopics: Record<DialogKind, DocTopicKey> = {
            circuit: 'pages2.thermo2Circuit',
            limits: 'pages2.thermo2Limits',
            display: 'pages2.thermo2Display',
            mode: 'pages2.thermo2Mode',
            heat: 'pages2.thermo2HeatIcon',
        };

        let content: React.JSX.Element;
        switch (dialog) {
            case 'circuit':
                content = (
                    <Box>
                        <FormControl
                            component="fieldset"
                            sx={{ mb: 2 }}
                        >
                            <FormLabel component="legend">{this.getText('thermo2_source')}</FormLabel>
                            <RadioGroup
                                row
                                value={draft.source === 'states' ? 'states' : 'alias'}
                                onChange={e =>
                                    this.setDraft('source', e.target.value === 'states' ? 'states' : 'alias')
                                }
                            >
                                <FormControlLabel
                                    value="alias"
                                    control={<Radio />}
                                    label={this.getText('thermo2_sourceAlias')}
                                />
                                <FormControlLabel
                                    value="states"
                                    control={<Radio />}
                                    label={
                                        <>
                                            {this.getText('thermo2_sourceStates')}
                                            <DocHelp topic="pages2.thermo2States" />
                                        </>
                                    }
                                />
                            </RadioGroup>
                        </FormControl>
                        {draft.source !== 'states' && (
                            <Box sx={{ mb: 2 }}>
                                <EntitySelector
                                    label={this.getText('thermo2_channel')}
                                    value={draft.channelId ?? ''}
                                    onChange={(v: string) => this.setDraft('channelId', v)}
                                    onCommit={(v: string) => this.forgetObject(v)}
                                    socket={oContext.socket}
                                    theme={theme}
                                    themeType={themeType}
                                    dialogName="selectThermo2Channel"
                                    filterFunc={isCircuitObject}
                                    types={CIRCUIT_OBJECT_TYPES}
                                />
                                {problem && (
                                    <Alert
                                        severity="warning"
                                        sx={{ mt: 1 }}
                                    >
                                        {problem}
                                    </Alert>
                                )}
                                {!problem && typeof role === 'string' && (
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        {this.getText('thermo2_roleIs').replace('%s', role)}
                                        {' · '}
                                        {this.getText('thermo2_autoStates').replace(
                                            '%s',
                                            autoItems(this.state.childKeys[id] ?? [])
                                                .map(a => a.key)
                                                .join(', ') || '–',
                                        )}
                                        <DocHelp topic="pages2.thermo2AliasButtons" />
                                    </Typography>
                                )}
                            </Box>
                        )}
                        {draft.source === 'states' && (
                            <Box>
                                {this.renderStateField('setState', 'thermo2_setState', isWritableNumberState)}
                                {this.renderStateField('actualState', 'thermo2_actualState', isNumberState)}
                                {this.renderStateField('humidityState', 'thermo2_humidityState', isNumberState)}
                                {this.renderStateField('modeState', 'thermo2_modeState', isModeState)}
                            </Box>
                        )}
                        <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                            {this.renderTextField(
                                'name',
                                'thermo2_name',
                                id ? this.state.objectNames[id] || '' : '',
                                true,
                            )}
                            <DocHelp
                                topic="pages2.thermo2CircuitName"
                                sx={{ mt: 2.5 }}
                            />
                        </Box>
                        {isAir && this.renderTextField('name2', 'thermo2_name2', 'COOLING', true)}
                        {!this.circuitPlausible(draft) && (
                            <Alert
                                severity="info"
                                sx={{ mb: 2 }}
                            >
                                {this.getText('thermo2_applyBlocked')}
                            </Alert>
                        )}
                        {this.draftStored >= 0 && (
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Button
                                    size="small"
                                    startIcon={<ChevronLeftIcon />}
                                    disabled={this.draftStored === 0}
                                    onClick={() => this.moveCurrentCircuit(-1)}
                                >
                                    {this.getText('thermo2_moveLeft')}
                                </Button>
                                <Button
                                    size="small"
                                    endIcon={<ChevronRightIcon />}
                                    disabled={this.draftStored >= count - 1}
                                    onClick={() => this.moveCurrentCircuit(1)}
                                >
                                    {this.getText('thermo2_moveRight')}
                                </Button>
                                <DocHelp topic="pages2.thermo2CircuitOrder" />
                                <Box sx={{ flex: 1 }} />
                                <Button
                                    size="small"
                                    color="error"
                                    startIcon={<DeleteIcon />}
                                    onClick={this.deleteCurrentCircuit}
                                >
                                    {this.getText('thermo2_removeCircuit')}
                                </Button>
                            </Box>
                        )}
                    </Box>
                );
                break;
            case 'limits':
                content = (
                    <Box>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 2 }}
                        >
                            {this.getText('thermo2_valuesHint')}
                        </Typography>
                        {this.renderLimitField('minValue', 'thermo2_minValue')}
                        {this.renderLimitField('maxValue', 'thermo2_maxValue')}
                        {this.renderLimitField('stepValue', 'thermo2_stepValue')}
                    </Box>
                );
                break;
            case 'display':
                content = (
                    <Box>
                        <Typography
                            variant="subtitle2"
                            sx={{ mb: 1 }}
                        >
                            {this.getText('thermo2_line1')}
                        </Typography>
                        {this.renderIconField('icon', 'thermo2_icon', thermo2Defaults.icon)}
                        {this.renderColorField('onColor', 'thermo2_color', thermo2Defaults.onColor)}
                        {this.renderTextField('unit', 'thermo2_unit', thermo2Defaults.unit)}
                        <Typography
                            variant="subtitle2"
                            sx={{ mb: 1, mt: 2 }}
                        >
                            {this.getText('thermo2_line2')}
                        </Typography>
                        {this.renderIconField('icon2', 'thermo2_icon', thermo2Defaults.icon2)}
                        {this.renderColorField('onColor2', 'thermo2_color', thermo2Defaults.onColor2)}
                        {this.renderTextField('unit2', 'thermo2_unit', thermo2Defaults.unit2)}
                    </Box>
                );
                break;
            case 'mode':
                content = (
                    <Box>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 2 }}
                        >
                            {this.getText('thermo2_modeListHint').replace('%s', thermo2Defaults.modeList.join(', '))}
                        </Typography>
                        <TextField
                            fullWidth
                            multiline
                            minRows={4}
                            variant="standard"
                            label={this.getText('thermo2_modeListLabel')}
                            value={(draft.modeList ?? []).join('\n')}
                            onChange={e => this.setDraft('modeList', e.target.value.split('\n'))}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                    </Box>
                );
                break;
            case 'heat':
            default:
                content = (
                    <Box>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 2 }}
                        >
                            {this.getText('thermo2_heatHint')}
                        </Typography>
                        {this.renderIconField('iconHeatCycle', 'thermo2_heatIcon', 'numeric-N-circle-outline')}
                        {this.renderColorField(
                            'iconHeatCycleOnColor',
                            'thermo2_heatOnColor',
                            thermo2Defaults.iconHeatCycleOnColor,
                        )}
                        {this.renderColorField(
                            'iconHeatCycleOffColor',
                            'thermo2_heatOffColor',
                            thermo2Defaults.iconHeatCycleOffColor,
                        )}
                        {isAir && (
                            <Box sx={{ mt: 2 }}>
                                <Typography
                                    variant="subtitle2"
                                    sx={{ mb: 1 }}
                                >
                                    {this.getText('thermo2_heatCooling')}
                                </Typography>
                                {this.renderIconField('iconHeatCycle2', 'thermo2_heatIcon', 'numeric-N-circle-outline')}
                                {this.renderColorField(
                                    'iconHeatCycleOnColor2',
                                    'thermo2_heatOnColor',
                                    thermo2Defaults.iconHeatCycleOnColor2,
                                )}
                                {this.renderColorField(
                                    'iconHeatCycleOffColor2',
                                    'thermo2_heatOffColor',
                                    thermo2Defaults.iconHeatCycleOffColor2,
                                )}
                            </Box>
                        )}
                    </Box>
                );
                break;
        }

        return (
            <Dialog
                open
                maxWidth="sm"
                fullWidth
                onClose={this.closeDialog}
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {this.getText(titles[dialog])}
                    <DocHelp topic={helpTopics[dialog]} />
                </DialogTitle>
                <DialogContent dividers>{content}</DialogContent>
                <DialogActions>
                    <Button onClick={this.closeDialog}>{this.getText('thermo2_cancel')}</Button>
                    <Button
                        variant="contained"
                        disabled={dialog === 'circuit' && !this.circuitPlausible(draft)}
                        onClick={this.applyDialog}
                    >
                        {this.getText('thermo2_apply')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    // ---------- rendering: the panel ----------

    /**
     * one of the nine slots around the ring
     *
     * @param slot slot number 0-8 (0-3 left column, 4-7 right column, 8 between - and +)
     * @param content what the panel shows there
     * @param visible all visible items (for moving)
     * @param cur current circuit
     * @param notSent name of the sort order with which the adapter does not send this slot
     * @param visiblePos position of the slot in the visible list of the circuit (drop target, new item)
     */
    private renderSlot(
        slot: number,
        content: SlotContent | undefined,
        visible: SlotContent[],
        cur: NonNullable<ReturnType<PageThermo2Editor['current']>>,
        notSent?: string,
        visiblePos = -1,
    ): React.JSX.Element {
        const { alive, dragOverKey, dragSource } = this.state;
        const left = slot < 4;
        const row = slot % 4;
        const pos =
            slot === 8
                ? { position: 'absolute' as const, bottom: '4%', left: '44%', width: '12%', height: '13%' }
                : {
                      position: 'absolute' as const,
                      top: `${15 + row * 19.5}%`,
                      [left ? 'left' : 'right']: '2%',
                      width: '15%',
                      height: '17%',
                  };
        const base = {
            display: 'flex',
            flexDirection: 'column' as const,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 1,
            overflow: 'hidden',
            border: '1px dashed rgba(255,255,255,0.25)',
            color: '#ddd',
            fontSize: 11,
            lineHeight: 1.1,
            textAlign: 'center' as const,
        };
        if (notSent) {
            const shown = content && content.kind !== 'gap' ? content : undefined;
            const src = shown ? iconSrc(shown.icon) : '';
            return (
                <Tooltip
                    key={slot}
                    title={`${this.getText('thermo2_slotNotSorted').replace('%s', notSent)}${shown ? ` · ${shown.label}` : ''}`}
                >
                    <Box sx={{ ...pos, ...base, opacity: 0.35, cursor: 'default' }}>
                        {src ? (
                            <img
                                src={src}
                                alt=""
                                style={{ width: 22, height: 22, filter: 'invert(1)' }}
                            />
                        ) : null}
                        <LockIcon sx={{ fontSize: 11, color: '#777', position: 'absolute', top: 2, right: 2 }} />
                    </Box>
                </Tooltip>
            );
        }
        if (!content) {
            const canAdd = alive && cur.expandedIndex >= 0 && visiblePos >= 0;
            const over = dragOverKey === `f${visiblePos}`;
            return (
                <Tooltip
                    key={slot}
                    title={canAdd ? this.getText('thermo2_emptySlotHint') : ''}
                >
                    <Box
                        sx={{
                            ...pos,
                            ...base,
                            cursor: canAdd ? 'pointer' : 'default',
                            opacity: over ? 1 : 0.6,
                            border: over ? '2px dashed #4da3ff' : '1px dashed rgba(255,255,255,0.25)',
                            backgroundColor: over ? 'rgba(77,163,255,0.15)' : undefined,
                            transition: 'border-color 0.15s, background-color 0.15s',
                            '&:hover': canAdd ? { borderColor: '#fff', opacity: 1 } : {},
                        }}
                        onClick={canAdd ? () => this.addItemAt(visiblePos, visible, cur) : undefined}
                        onDragOver={canAdd ? e => this.onDragOver(`f${visiblePos}`, e) : undefined}
                        onDragLeave={this.onDragLeave}
                        onDrop={canAdd ? e => this.onDropFree(visiblePos, visible, cur, e) : undefined}
                    >
                        <AddIcon sx={{ fontSize: 18, color: '#888' }} />
                    </Box>
                </Tooltip>
            );
        }
        if (content.kind === 'gap') {
            // an empty slot kept on purpose looks like any free slot (PageMenuEditor): click fills it, drops land here
            const key = `s${content.index}`;
            const over = dragOverKey === key;
            return (
                <Tooltip
                    key={slot}
                    title={alive ? this.getText('thermo2_emptySlotHint') : ''}
                >
                    <Box
                        sx={{
                            ...pos,
                            ...base,
                            cursor: alive ? 'pointer' : 'default',
                            opacity: over ? 1 : 0.6,
                            border: over ? '2px dashed #4da3ff' : '1px dashed rgba(255,255,255,0.25)',
                            backgroundColor: over ? 'rgba(77,163,255,0.15)' : undefined,
                            transition: 'border-color 0.15s, background-color 0.15s',
                            '&:hover': alive ? { borderColor: '#fff', opacity: 1 } : {},
                        }}
                        onClick={alive ? () => this.openItem(content.index, content.filter) : undefined}
                        onDragOver={alive ? e => this.onDragOver(key, e) : undefined}
                        onDragLeave={this.onDragLeave}
                        onDrop={alive ? e => this.onDropStored(content.index, e) : undefined}
                    >
                        <AddIcon sx={{ fontSize: 18, color: '#888' }} />
                    </Box>
                </Tooltip>
            );
        }
        const src = iconSrc(content.icon);
        const icon = src ? (
            <img
                src={src}
                alt={content.icon}
                style={{
                    width: 26,
                    height: 26,
                    filter: 'invert(1)',
                    opacity: content.kind === 'selector' && !content.active ? 0.45 : 1,
                }}
            />
        ) : (
            <Typography sx={{ fontSize: 10, color: '#bbb' }}>{content.icon || '?'}</Typography>
        );
        if (content.kind !== 'item') {
            return (
                <Tooltip
                    key={slot}
                    title={content.label}
                >
                    <Box
                        sx={{
                            ...pos,
                            ...base,
                            borderStyle: 'solid',
                            borderColor: 'rgba(255,255,255,0.12)',
                            cursor: 'default',
                        }}
                    >
                        {icon}
                        <LockIcon sx={{ fontSize: 11, color: '#777', position: 'absolute', top: 2, right: 2 }} />
                    </Box>
                </Tooltip>
            );
        }
        const itemKey = `s${content.index}`;
        return (
            <Tooltip
                key={slot}
                title={`${content.label} · ${this.getText('thermo2_circuitLabel')}: ${
                    content.filter === undefined
                        ? this.getText('thermo2_circuitAll')
                        : `${content.filter + 1}: ${this.expanded()[content.filter]?.label ?? '?'}`
                }`}
            >
                <Box
                    sx={{
                        ...pos,
                        ...base,
                        borderStyle: 'solid',
                        borderWidth: 3,
                        borderColor: content.filter === undefined ? '#8ab4f8' : '#7cd992',
                        outline: dragOverKey === itemKey ? '2px solid #4da3ff' : 'none',
                        opacity: dragSource === content.index ? 0.4 : 1,
                        cursor: alive ? (dragSource === content.index ? 'grabbing' : 'grab') : 'default',
                        transition: 'opacity 0.15s, outline 0.1s',
                        ...(content.index === this.props.highlightIndex && dragOverKey !== itemKey
                            ? DEEP_LINK_OUTLINE
                            : {}),
                        '&:hover .t2-actions': { display: 'flex' },
                    }}
                    onClick={alive ? () => this.openItem(content.index) : undefined}
                    draggable={alive}
                    onDragStart={alive ? e => this.onDragStart(content.index, e) : undefined}
                    onDragEnd={this.onDragEnd}
                    onDragOver={alive ? e => this.onDragOver(itemKey, e) : undefined}
                    onDragLeave={this.onDragLeave}
                    onDrop={alive ? e => this.onDropStored(content.index, e) : undefined}
                >
                    {icon}
                    <Box
                        sx={{
                            px: 0.5,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {content.label}
                    </Box>
                    {this.renderActions(content.index, visible)}
                </Box>
            </Tooltip>
        );
    }

    /**
     * a clickable area of the panel mock
     *
     * @param key react key
     * @param sx position and look
     * @param tooltipKey i18n key of the tooltip
     * @param kind dialog to open
     * @param children content
     */
    private renderArea(
        key: string,
        sx: Record<string, unknown>,
        tooltipKey: string,
        kind: DialogKind,
        children: React.ReactNode,
    ): React.JSX.Element {
        const enabled = this.state.alive && !!this.current();
        return (
            <Tooltip
                key={key}
                title={enabled ? this.getText(tooltipKey) : ''}
            >
                <Box
                    sx={{
                        position: 'absolute',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.5,
                        borderRadius: 1,
                        cursor: enabled ? 'pointer' : 'default',
                        border: '1px dashed transparent',
                        '&:hover': enabled
                            ? { borderColor: 'rgba(255,255,255,0.5)', backgroundColor: 'rgba(255,255,255,0.06)' }
                            : {},
                        ...sx,
                    }}
                    onClick={enabled ? () => this.openDialog(kind) : undefined}
                >
                    {children}
                </Box>
            </Tooltip>
        );
    }

    private renderPanel(): React.JSX.Element {
        const { entry } = this.props;
        const cur = this.current();
        const expanded = this.expanded();
        const visible = cur ? this.visibleContents(cur, expanded) : [];
        // one free slot is always reachable, so a page item can be added when the slots are taken
        const pages = Math.max(1, Math.ceil((visible.length + 1) / SLOTS));
        const page = Math.min(this.state.page, pages - 1);
        const sortOrder: Thermo2SortOrder =
            entry.sortOrder && thermo2SortOrders.includes(entry.sortOrder) ? entry.sortOrder : 'V';
        const order = SORT[sortOrder];
        const pageItems = visible.slice(page * SLOTS, page * SLOTS + SLOTS);
        const c = cur?.circuit;
        const headline = cur
            ? cur.expandedIndex >= 0
                ? expanded[cur.expandedIndex].label
                : this.getText('thermo2_noSource')
            : '';
        const unit = c?.unit?.trim() || thermo2Defaults.unit;
        const unit2 = c?.unit2?.trim() || thermo2Defaults.unit2;
        const icon1 = iconSrc(c?.icon?.trim() || thermo2Defaults.icon);
        const icon2 = iconSrc(c?.icon2?.trim() || thermo2Defaults.icon2);
        const color1 = c?.onColor || thermo2Defaults.onColor;
        const color2 = c?.onColor2 || thermo2Defaults.onColor2;
        const mode = (c?.modeList ?? []).map(m => m.trim()).filter(m => !!m)[0] || 'MANUAL';
        const min = c?.minValue ?? thermo2Defaults.minValue;
        const max = c?.maxValue ?? thermo2Defaults.maxValue;
        const step = c?.stepValue ?? thermo2Defaults.stepValue;

        return (
            <Box
                sx={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: 720,
                    aspectRatio: '3 / 2',
                    backgroundColor: '#000',
                    borderRadius: 2,
                    border: '6px solid #222',
                    boxSizing: 'border-box',
                    userSelect: 'none',
                    fontFamily: 'Roboto, sans-serif',
                }}
            >
                {/* navigation arrows (fixed by the panel) */}
                <ArrowBackIcon sx={{ position: 'absolute', top: '3%', left: '3%', color: '#eee', fontSize: 28 }} />
                <ArrowDownwardIcon
                    sx={{ position: 'absolute', top: '3%', right: '3%', color: '#4da3ff', fontSize: 28 }}
                />

                {/* headline → circuit dialog */}
                {this.renderArea(
                    'head',
                    { top: '2%', left: '22%', width: '56%', height: '12%', color: '#fff', fontSize: 20 },
                    'thermo2_clickHeadline',
                    'circuit',
                    <span
                        style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontFamily: withIconFont('Roboto, sans-serif'),
                        }}
                    >
                        {headline}
                    </span>,
                )}

                {/* the ring */}
                <Box
                    sx={{
                        position: 'absolute',
                        left: '29%',
                        top: '19%',
                        width: '42%',
                        aspectRatio: '1 / 1',
                        borderRadius: '50%',
                        background:
                            'conic-gradient(from 215deg, #3a86ff 0deg, #35c4f0 60deg, #ffd000 150deg, #ff3b3b 215deg, #444 215deg, #444 290deg, transparent 290deg)',
                    }}
                >
                    <Box sx={{ position: 'absolute', inset: '9%', borderRadius: '50%', backgroundColor: '#000' }} />
                </Box>

                {/* line 1 → display dialog */}
                {this.renderArea(
                    'line1',
                    { top: '28%', left: '36%', width: '28%', height: '11%', color: color1, fontSize: 15 },
                    'thermo2_clickDisplay',
                    'display',
                    <>
                        {icon1 ? (
                            <img
                                src={icon1}
                                alt=""
                                style={{ width: 18, height: 18, filter: 'invert(1)' }}
                            />
                        ) : null}
                        <span>24.0 {unit}</span>
                    </>,
                )}
                {/* set temperature → limits dialog */}
                {this.renderArea(
                    'set',
                    {
                        top: '39%',
                        left: '34%',
                        width: '32%',
                        height: '16%',
                        color: '#fff',
                        fontSize: 30,
                        fontWeight: 700,
                    },
                    'thermo2_clickLimits',
                    'limits',
                    <>
                        <span>{(min + Math.floor((max - min) / step / 2) * step).toFixed(1)}</span>
                        <span style={{ fontSize: 13, fontWeight: 400, alignSelf: 'flex-start', marginTop: 10 }}>
                            {unit}
                        </span>
                    </>,
                )}
                {/* line 3 → display dialog */}
                {this.renderArea(
                    'line2',
                    { top: '55%', left: '36%', width: '28%', height: '11%', color: color2, fontSize: 15 },
                    'thermo2_clickDisplay',
                    'display',
                    <>
                        {icon2 ? (
                            <img
                                src={icon2}
                                alt=""
                                style={{ width: 18, height: 18, filter: 'invert(1)' }}
                            />
                        ) : null}
                        <span>30.0 {unit2}</span>
                    </>,
                )}
                {/* mode text → mode dialog */}
                {this.renderArea(
                    'mode',
                    { top: '67%', left: '36%', width: '28%', height: '9%', color: '#ffe066', fontSize: 14 },
                    'thermo2_clickMode',
                    'mode',
                    <span>{mode}</span>,
                )}
                {/* - / + (fixed by the panel), slot 8 lies between them */}
                <RemoveCircleOutlineIcon
                    sx={{ position: 'absolute', bottom: '6%', left: '33%', color: '#fff', fontSize: 30 }}
                />
                <AddCircleOutlineIcon
                    sx={{ position: 'absolute', bottom: '6%', right: '33%', color: '#fff', fontSize: 30 }}
                />
                {/* the nine slots; -1 = slot the adapter does not send with this sort order */}
                {cur &&
                    order.map((visibleIndex, slot) =>
                        this.renderSlot(
                            slot,
                            pageItems[visibleIndex < 0 ? slot : visibleIndex],
                            visible,
                            cur,
                            visibleIndex < 0 ? sortOrder : undefined,
                            page * SLOTS + (visibleIndex < 0 ? slot : visibleIndex),
                        ),
                    )}

                {/* paging */}
                {pages > 1 && (
                    <Box
                        sx={{
                            position: 'absolute',
                            bottom: '1%',
                            left: '2%',
                            display: 'flex',
                            alignItems: 'center',
                            color: '#aaa',
                            fontSize: 11,
                        }}
                    >
                        <IconButton
                            size="small"
                            sx={{ color: '#aaa' }}
                            disabled={page === 0}
                            onClick={() => this.setState({ page: page - 1 })}
                        >
                            <ChevronLeftIcon fontSize="small" />
                        </IconButton>
                        {this.getText('thermo2_page').replace('%s', `${page + 1}/${pages}`)}
                        <IconButton
                            size="small"
                            sx={{ color: '#aaa' }}
                            disabled={page >= pages - 1}
                            onClick={() => this.setState({ page: page + 1 })}
                        >
                            <ChevronRightIcon fontSize="small" />
                        </IconButton>
                    </Box>
                )}
            </Box>
        );
    }

    render(): React.JSX.Element {
        const { entry, oContext, theme } = this.props;
        const { alive } = this.state;
        const expanded = this.expanded();
        const thermoItems = entry.thermoItems ?? [];
        const unusable = thermoItems.filter(c => !c || !this.circuitUsable(c)).length;
        const tab = Math.min(this.state.tab, Math.max(0, expanded.length - 1));
        const labels = this.circuitLabels();

        return (
            <Box>
                {/* UniqueName display */}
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

                {/* circuit tabs */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Tabs
                        value={expanded.length ? tab : false}
                        onChange={(_e, v: number) => this.setState({ tab: v, page: 0 })}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{ flex: 1, minHeight: 36 }}
                    >
                        {expanded.map((e, i) => (
                            <Tab
                                key={i}
                                label={`${i + 1}: ${e.label}`}
                                sx={theme => ({
                                    minHeight: 36,
                                    textTransform: 'none',
                                    // the name may hold an icon character (`${icon:name}`)
                                    fontFamily: withIconFont(theme.typography.fontFamily),
                                })}
                                disabled={!alive}
                            />
                        ))}
                    </Tabs>
                    <HeadlineFontSelect
                        value={entry.headlineFont}
                        onChange={v => this.props.onEntryChange({ ...entry, headlineFont: v })}
                        disabled={!alive}
                    />
                    <Tooltip
                        title={
                            thermoItems.length >= thermo2MaxCircuits
                                ? this.getText('thermo2_maxCircuits')
                                : this.getText('thermo2_addCircuit')
                        }
                    >
                        <span>
                            <IconButton
                                size="small"
                                disabled={!alive || thermoItems.length >= thermo2MaxCircuits}
                                onClick={this.handleCircuitAdd}
                            >
                                <AddIcon />
                            </IconButton>
                        </span>
                    </Tooltip>
                    <DocHelp
                        topic="pages2.thermo2Editor"
                        sx={{ ml: 0 }}
                    />
                </Box>
                {unusable > 0 && (
                    <Alert
                        severity="warning"
                        sx={{ mb: 1.5 }}
                        action={
                            <Button
                                size="small"
                                color="inherit"
                                disabled={!alive}
                                onClick={this.removeUnusableCircuits}
                            >
                                {this.getText('thermo2_removeUnusable')}
                            </Button>
                        }
                    >
                        {this.getText('thermo2_unusableCircuits').replace('%s', String(unusable))}
                    </Alert>
                )}
                {expanded.length === 0 && (
                    <Alert
                        severity="info"
                        sx={{ mb: 1.5 }}
                        action={
                            <Button
                                size="small"
                                disabled={!alive}
                                onClick={() =>
                                    thermoItems.length ? this.openDialog('circuit') : this.handleCircuitAdd()
                                }
                            >
                                {this.getText('thermo2_dialogCircuit')}
                            </Button>
                        }
                    >
                        {this.getText('thermo2_noCircuit')}
                    </Alert>
                )}

                {/* the panel */}
                {this.renderPanel()}

                {/* below the panel: sort order, hints */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 1.5, flexWrap: 'wrap' }}>
                    <FormControl
                        variant="standard"
                        sx={{ minWidth: 260 }}
                        disabled={!alive}
                    >
                        <InputLabel>{this.getText('thermo2_sortOrder')}</InputLabel>
                        <Select
                            value={
                                entry.sortOrder && thermo2SortOrders.includes(entry.sortOrder) ? entry.sortOrder : 'V'
                            }
                            onChange={e => this.props.onEntryChange({ ...entry, sortOrder: e.target.value })}
                        >
                            {thermo2SortOrders.map(o => (
                                <MenuItem
                                    key={o}
                                    value={o}
                                >
                                    {`${o} – ${this.getText(`thermo2_sort_${o}`)}`}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <DocHelp
                        topic="pages2.thermo2SortOrder"
                        sx={{ ml: -1.5 }}
                    />
                    {expanded.length >= 2 && (
                        <Thermo2CircuitSelect
                            id="thermo2-default-circuit-label"
                            label={this.getText('thermo2_defaultCircuit')}
                            emptyLabel={this.getText('thermo2_defaultCircuitLast')}
                            helperText={this.getText('thermo2_defaultCircuitHint')}
                            names={thermo2CircuitNames(entry, this.state.roles, this.state.objectNames)}
                            value={entry.defaultCircuit}
                            disabled={!alive}
                            onChange={v => this.props.onEntryChange({ ...entry, defaultCircuit: v })}
                        />
                    )}
                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<AddIcon />}
                        disabled={!alive || this.expanded().length === 0}
                        onClick={() => {
                            const cur = this.current();
                            if (cur) {
                                this.openItem((entry.pageItems ?? []).length, cur.expandedIndex);
                            }
                        }}
                    >
                        {this.getText('thermo2_addItem')}
                    </Button>
                    <Tooltip title={this.getText('thermo2_dialogHeat')}>
                        <span>
                            <Button
                                size="small"
                                variant="outlined"
                                disabled={!alive || !this.current()}
                                onClick={() => this.openDialog('heat')}
                            >
                                {this.getText('thermo2_dialogHeat')}
                            </Button>
                        </span>
                    </Tooltip>
                </Box>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1 }}
                >
                    {this.getText('thermo2_panelHint')} {this.getText('thermo2_moveHint')}
                    <DocHelp topic="pages2.thermo2Items" />
                </Typography>

                {this.renderDialog()}

                {/* ChannelConfigDialog – ohne Trigger-Button, per ref gesteuert */}
                <ChannelConfigDialog
                    ref={this.dialogRef}
                    socket={oContext?.socket}
                    adapterName={oContext?.adapterName}
                    instance={oContext?.instance}
                    theme={theme}
                    themeType={oContext?.themeType}
                    oContext={oContext}
                    pagesList={this.props.pagesList ?? []}
                    currentPageName={entry.uniqueName}
                    currentPageCard="cardThermo2"
                    knob={assignedPanels(entry.navigationAssignment, this.props.panels ?? []).some(p =>
                        isKnobModel(p.model),
                    )}
                    exportFileName={itemTransferFileName(
                        assignedPanelName(
                            (this.props.entry.navigationAssignment ?? []).map(a => a.topic),
                            this.props.panels ?? [],
                        ),
                        this.props.entry.uniqueName,
                        String((this.state.editingIndex ?? 0) + this.state.pendingGaps + 1),
                    )}
                    heatCircuits={labels}
                    hideTriggerButton
                    onSave={this.handleItemSave}
                />
            </Box>
        );
    }
}
