import { DEEP_LINK_OUTLINE, scrollDeepLinkTarget } from '../deepLinkHighlight';
import React from 'react';
import type { DeviceDetailsLearned } from '../../../src/lib/types/deviceDetails';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    TextField,
    FormControl,
    FormHelperText,
    FormLabel,
    RadioGroup,
    FormControlLabel,
    Radio,
    Typography,
    Paper,
    IconButton,
    Tooltip,
    Menu,
    MenuItem,
    ListItemIcon,
    ListItemText,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import WidgetsIcon from '@mui/icons-material/Widgets';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import SubdirectoryArrowRightIcon from '@mui/icons-material/SubdirectoryArrowRight';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
    type MenuEntry,
    type AdminPageItemConfig,
    type AdminPanelConfig,
    type PanelModel,
    isPanelModel,
    menuCardGridColumns,
    menuCardItemLimits,
    normalizeChannelId,
    ADAPTER_NAME,
    ALL_PANELS_SPECIAL_ID,
    isMainPageEntry,
} from '../../../src/lib/types/adminShareConfig';
import ChannelConfigDialog from './ChannelConfigDialog';
import { knobListCanAdd, knobListEntryCount, knobListExcess, knobListUse, withKnobListEllipse } from '../knobAdmin';
import {
    KNOB_LIST_MAX_ENTRIES,
    KNOB_MAX_ITEMS,
    KNOB_MAX_PAYLOAD_BYTES,
    isKnobListCard,
    isKnobModel,
} from '../../../src/lib/types/knob';
import { assignedPanelName, itemTransferFileName } from '../itemTransfer';
import { DocHelp } from './DocHelp';
import icons from '../icons.json';
import { I18n, type IobTheme, type ThemeName, type ThemeType } from '@iobroker/gui-components';
import { rawItemListLabel } from './RawItemConfigDialog';
import { getPageItemDefaultsByRole, getPageNaviItemDefaultsByRole } from '../../../src/lib/const/page-item-defaults';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';
import { CardTypeBadge } from './CardTypeBadge';
import { PageHeadlineField } from './PageHeadlineField';

/** Elementzahl einer Karte für ein Panel-Modell */
interface ModelItemCount {
    model: PanelModel;
    count: number;
}

/** Slot-Auswertung einer Karte für die zugewiesenen Panels */
interface CardSlotInfo {
    /** Elementzahl je zugewiesenem Modell (leer = kein Panel zugewiesen, es gilt eu) */
    counts: ModelItemCount[];
    /** angezeigte Slots pro Seite: das Maximum der zugewiesenen Modelle */
    slots: number;
    /** Spalten der Vorschau (Listenkarten: 1) */
    columns: number;
    /** die zugewiesenen Modelle zeigen unterschiedlich viele Elemente */
    mixed: boolean;
    /** a list only knobs show: it has no pages, `slots` is the longest list */
    unpaged: boolean;
}

/** rows of a list only knobs show, as long as it is shorter - one of them is always free for the next entry */
const KNOB_LIST_MIN_ROWS = 4;

/** columns of the preview of a grid for the knob - its ring has no columns, one tile per row would be too long */
const KNOB_PREVIEW_COLUMNS = 5;

/**
 * Spalten einer Karte für ein Modell; Listenkarten haben eine Spalte.
 *
 * @param card Kartentyp
 * @param model Panel-Modell
 */
function columnsOf(card: MenuEntry['card'], model: PanelModel): number {
    switch (card) {
        case 'cardGrid':
        case 'cardGrid2':
        case 'cardGrid3':
            return isKnobModel(model) ? KNOB_PREVIEW_COLUMNS : menuCardGridColumns[card][model];
        default:
            return 1;
    }
}

export interface PageMenuEditorProps {
    entry: MenuEntry;
    onEntryChange: (updated: MenuEntry) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: IobTheme;
    themeType?: ThemeType;
    themeName?: ThemeName;
    /** Alle konfigurierten Panels aus den Adapter-Native-Daten */
    panels?: AdminPanelConfig[];
    /** Expert-Mode aus dem json-config-System */
    expertMode?: boolean;
    /** Alle verfügbaren Seiten (aus sendTo) – wird an ChannelConfigDialog weitergegeben */
    pagesList?: string[];
    /** Vom übergeordneten PageConfigManager bereitgestellt – navigationNodes pro panelTopic */
    panelPagesMap?: Record<string, string[]>;
    /** device with details: the learned ticks per adapter (native `deviceDetailsLearned`) */
    deviceDetailsLearned?: DeviceDetailsLearned;
    /** device with details: a saved item changed the learned ticks */
    onDeviceDetailsLearnedChange?: (learned: DeviceDetailsLearned) => void;
    /** item a deep link of the objects tab points to (index in `pageItems`): marked and scrolled into view */
    highlightIndex?: number;
}

interface PageMenuEditorState extends ConfigGenericState {
    alive: boolean;
    editingSlotIndex: number | null;
    dragOverIndex: number | null;
    extraPages: number;
    /** Gefilterte Seiten basierend auf den zugewiesenen Panels */
    filteredPagesList: string[];
    /** Gecachte common.name-Werte pro Channel-ID */
    channelNames: Record<string, string>;
    /** Kontextmenü: Anker-Element und betroffener Slot-Index */
    contextMenuEl: HTMLElement | null;
    contextMenuIndex: number | null;
    /** Zwischenablage für Kopieren/Einfügen von PageItems */
    clipboard: AdminPageItemConfig | null;
}

export class PageMenuEditor extends ConfigGeneric<ConfigGenericProps & PageMenuEditorProps, PageMenuEditorState> {
    private dialogRef = React.createRef<ChannelConfigDialog>();
    /** the slot of {@link PageMenuEditorProps.highlightIndex} */
    private highlightRef = React.createRef<HTMLDivElement>();
    private static iconMap: Map<string, string> | null = null;
    /** Instanzvariable: synchroner Zugriff beim Drop ohne async-setState-Verzögerung */
    private dragSourceIndex: number | null = null;

    constructor(props: ConfigGenericProps & PageMenuEditorProps) {
        super(props);
        this.state = {
            ...this.state,
            alive: false,
            editingSlotIndex: null,
            dragOverIndex: null,
            extraPages: 0,
            filteredPagesList: [],
            channelNames: {},
            contextMenuEl: null,
            contextMenuIndex: null,
            clipboard: null,
        };
    }

    /**
     * Berechnet die gefilterte Seitenliste synchron aus dem vom Parent gelieferten panelPagesMap.
     * Bildet die Schnittmenge der Seiten über alle zugewiesenen Panels.
     *
     * @param panelPagesMap
     */
    private computeFilteredPagesFromMap(panelPagesMap: Record<string, string[]>): string[] {
        const assignment = this.props.entry.navigationAssignment;
        const pagesList = this.props.pagesList ?? [];

        if (!assignment || assignment.length === 0) {
            return [...pagesList].sort((a, b) => a.localeCompare(b));
        }

        // ALL_PANELS_SPECIAL_ID bedeutet "alle Panels" → kein Filter
        if (assignment.some(a => a.topic === ALL_PANELS_SPECIAL_ID)) {
            return [...pagesList].sort((a, b) => a.localeCompare(b));
        }

        const pageSets = assignment
            .map(a => panelPagesMap[a.topic])
            .filter((pages): pages is string[] => pages !== undefined)
            .map(pages => new Set(pages));

        const nonEmpty = pageSets.filter(s => s.size > 0);
        if (nonEmpty.length === 0) {
            return pagesList;
        }

        const intersection = nonEmpty.reduce((acc, cur) => {
            const result = new Set<string>();
            for (const s of acc) {
                if (cur.has(s)) {
                    result.add(s);
                }
            }
            return result;
        });

        return [...intersection].sort((a, b) => {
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
     * Modelle der zugewiesenen Panels (ohne Doppelte, in Zuweisungsreihenfolge).
     * „Alle Panels“ nimmt alle konfigurierten Panels; ein Panel ohne gültiges Modell zählt als eu.
     */
    private getAssignedModels(): PanelModel[] {
        const panels = this.props.panels ?? [];
        const assignment = this.props.entry.navigationAssignment ?? [];
        const activePanels = assignment.some(a => a.topic === ALL_PANELS_SPECIAL_ID)
            ? panels
            : assignment
                  .map(a => panels.find(p => p.topic === a.topic))
                  .filter((p): p is AdminPanelConfig => p !== undefined);
        const models: PanelModel[] = [];
        for (const panel of activePanels) {
            const model: PanelModel = isPanelModel(panel.model) ? panel.model : 'eu';
            if (!models.includes(model)) {
                models.push(model);
            }
        }
        return models;
    }

    /**
     * Elementzahl einer Karte je zugewiesenem Modell. Die Vorschau zeigt das Maximum (bei gleichen Modellen
     * also deren Zahl); ohne Zuweisung gilt eu.
     *
     * @param card Kartentyp
     * @param models Modelle der zugewiesenen Panels
     */
    private getCardSlotInfo(card: MenuEntry['card'], models: PanelModel[]): CardSlotInfo {
        const knobList = knobListUse(card, models);
        if (knobList === 'all') {
            // a knob gets all entries of a list at once and never pages
            return { counts: [], slots: KNOB_LIST_MAX_ENTRIES, columns: 1, mixed: false, unpaged: true };
        }
        // on a shared list page only the other models page
        const paging = knobList === 'some' ? models.filter(model => !isKnobModel(model)) : models;
        const counts = paging.map(model => ({ model, count: menuCardItemLimits[card][model] }));
        if (counts.length === 0) {
            return {
                counts,
                slots: menuCardItemLimits[card].eu,
                columns: columnsOf(card, 'eu'),
                mixed: false,
                unpaged: false,
            };
        }
        const widest = counts.reduce((acc, cur) => (cur.count > acc.count ? cur : acc));
        return {
            counts,
            slots: widest.count,
            columns: columnsOf(card, widest.model),
            mixed: counts.some(c => c.count !== widest.count),
            unpaged: false,
        };
    }

    /** a list only knobs show is full: an empty place takes no entry any more */
    private isKnobListFull(): boolean {
        const { entry } = this.props;
        return (
            knobListUse(entry.card, this.getAssignedModels()) === 'all' &&
            !knobListCanAdd(knobListEntryCount(entry.pageItems))
        );
    }

    /**
     * Beschriftung einer Karte in der Auswahl: Name und Slot-/Zeilenzahl für die zugewiesenen Panels.
     *
     * @param card Kartentyp
     * @param models Modelle der zugewiesenen Panels
     */
    private cardLabel(card: MenuEntry['card'], models: PanelModel[]): string {
        const { slots, mixed, unpaged } = this.getCardSlotInfo(card, models);
        const list = card === 'cardEntities' || card === 'cardSchedule';
        const count = this.getText(list ? 'pageMenu_rows' : 'pageMenu_slots').replace(
            '%s',
            `${mixed || unpaged ? '≤ ' : ''}${slots}`,
        );
        return `${this.getText(`pageMenu_name_${card}`)} (${count})`;
    }

    /**
     * Hinweissymbol neben der Slot-Anzeige: Elementzahl je zugewiesenem Modell, Warnung bei unterschiedlichen Zahlen.
     *
     * @param info Slot-Auswertung der Karte
     */
    private renderModelHint(info: CardSlotInfo): React.JSX.Element {
        const perModel = info.counts.map(c => `${c.model}: ${c.count}`).join(', ');
        const text =
            info.counts.length === 0
                ? this.getText('pageMenu_items_no_panel')
                : this.getText('pageMenu_items_per_model').replace('%s', perModel);
        const title = info.mixed ? `${text} ${this.getText('pageMenu_items_models_differ')}` : text;
        return (
            <Tooltip title={title}>
                <Box
                    component="span"
                    data-menu="model-hint"
                    sx={{ display: 'inline-flex', alignItems: 'center', ml: 0.5, verticalAlign: 'middle' }}
                >
                    {info.mixed ? (
                        <WarningAmberIcon
                            fontSize="small"
                            color="warning"
                        />
                    ) : (
                        <InfoOutlinedIcon
                            fontSize="small"
                            color="action"
                        />
                    )}
                </Box>
            </Tooltip>
        );
    }

    /**
     * Callback für Object-Änderungen an Panel-Objekten
     *
     * @param _id
     * @param _obj
     */
    private onPanelObjectChanged = (_id: string, _obj: ioBroker.Object | null | undefined): void => {
        void this.loadFilteredPages();
    };

    /** Aktuell abonnierte Panel-Objekt-IDs */
    private subscribedPanelObjectIds: Set<string> = new Set();

    private async updatePanelObjectSubscriptions(): Promise<void> {
        const socket = this.props.oContext?.socket;
        if (!socket) {
            return;
        }
        const instance = this.props.oContext?.instance ?? '0';
        const panels = this.props.panels ?? [];
        const assignment = this.props.entry.navigationAssignment ?? [];

        const newIds: Set<string> = new Set(
            assignment
                .map(a => panels.find(p => p.topic === a.topic)?.id)
                .filter((id): id is string => !!id)
                .map(id => `${ADAPTER_NAME}.${instance}.panels.${id}`),
        );

        // Alte abmelden
        for (const id of this.subscribedPanelObjectIds) {
            if (!newIds.has(id)) {
                try {
                    await socket.unsubscribeObject(id, this.onPanelObjectChanged);
                } catch (e) {
                    console.warn(`[PageMenuEditor] unsubscribeObject failed for ${id}`, e);
                }
            }
        }
        // Neue anmelden
        for (const id of newIds) {
            if (!this.subscribedPanelObjectIds.has(id)) {
                try {
                    await socket.subscribeObject(id, this.onPanelObjectChanged);
                } catch (e) {
                    console.warn(`[PageMenuEditor] subscribeObject failed for ${id}`, e);
                }
            }
        }
        this.subscribedPanelObjectIds = newIds;
    }

    /**
     * Lädt common.name für alle Channel-IDs in den pageItems, die noch keinen Eintrag im Cache haben.
     */
    private async loadChannelNames(): Promise<void> {
        const socket = this.props.oContext?.socket;
        if (!socket) {
            return;
        }
        const items = this.props.entry.pageItems ?? [];
        const toLoad = [
            ...new Set(
                items
                    .filter(item => {
                        const cid = normalizeChannelId(item?.channelId).valueStateId;
                        return item != null && !item.name && cid && !this.state.channelNames[cid];
                    })
                    .map(item => normalizeChannelId(item!.channelId).valueStateId),
            ),
        ];
        if (toLoad.length === 0) {
            return;
        }
        const names: Record<string, string> = { ...this.state.channelNames };
        for (const channelId of toLoad) {
            try {
                const obj: ioBroker.Object | null | undefined = await socket.getObject(channelId);
                const rawName: unknown = (obj as any)?.common?.name;
                let name = '';
                if (typeof rawName === 'string') {
                    name = rawName;
                } else if (rawName && typeof rawName === 'object') {
                    const nameMap = rawName as Record<string, string>;
                    const lang: string = (I18n as any).getLanguage?.() ?? 'en';
                    name = nameMap[lang] || nameMap.en || Object.values(nameMap)[0] || '';
                }
                if (name) {
                    names[channelId] = name;
                }
            } catch {
                // Ignorieren – Fallback auf Index
            }
        }
        this.setState({ channelNames: names });
    }

    private handleContextMenu = (index: number, e: React.MouseEvent<HTMLElement>): void => {
        e.preventDefault();
        e.stopPropagation();
        this.setState({ contextMenuEl: e.currentTarget, contextMenuIndex: index });
    };

    private handleContextMenuClose = (): void => {
        this.setState({ contextMenuEl: null, contextMenuIndex: null });
    };

    private handleCopyItem = (): void => {
        const { contextMenuIndex } = this.state;
        if (contextMenuIndex === null) {
            return;
        }
        const item = (this.props.entry.pageItems ?? [])[contextMenuIndex];
        this.setState({ clipboard: item ?? null, contextMenuEl: null, contextMenuIndex: null });
    };

    private handlePasteItem = (): void => {
        const { contextMenuIndex, clipboard } = this.state;
        if (contextMenuIndex === null || clipboard === null) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        if (pageItems[contextMenuIndex] == null && this.isKnobListFull()) {
            this.setState({ contextMenuEl: null, contextMenuIndex: null });
            return;
        }
        while (pageItems.length <= contextMenuIndex) {
            pageItems.push(undefined);
        }
        // a copy is another item: it gets its own id when it is written
        pageItems[contextMenuIndex] = { ...clipboard, itemId: undefined };
        this.props.onEntryChange({ ...this.props.entry, pageItems });
        this.setState({ contextMenuEl: null, contextMenuIndex: null });
    };

    componentWillUnmount(): void {
        const instance = this.props.oContext.instance ?? '0';
        this.props.oContext.socket.unsubscribeState(
            `system.adapter.${ADAPTER_NAME}.${instance}.alive`,
            this.onAliveChanged,
        );
        // Panel-Objekt-Subscriptions nur aufräumen, wenn wir sie selbst verwaltet haben
        if (!this.props.panelPagesMap) {
            const socket = this.props.oContext?.socket;
            if (socket) {
                for (const id of this.subscribedPanelObjectIds) {
                    void socket.unsubscribeObject(id, this.onPanelObjectChanged);
                }
            }
        }
        this.subscribedPanelObjectIds.clear();
    }

    componentDidUpdate(prevProps: PageMenuEditorProps): void {
        if (this.props.panelPagesMap) {
            // Parent verwaltet Subscriptions: gefilterte Seiten synchron neu berechnen
            if (
                this.props.panelPagesMap !== prevProps.panelPagesMap ||
                prevProps.entry.navigationAssignment !== this.props.entry.navigationAssignment ||
                prevProps.pagesList !== this.props.pagesList
            ) {
                this.setState({
                    filteredPagesList: this.computeFilteredPagesFromMap(this.props.panelPagesMap),
                });
            }
        } else {
            // Fallback: eigene Subscription-Logik
            if (
                prevProps.entry.navigationAssignment !== this.props.entry.navigationAssignment ||
                prevProps.pagesList !== this.props.pagesList
            ) {
                void this.updatePanelObjectSubscriptions();
                void this.loadFilteredPages();
            }
        }
        if (prevProps.entry.pageItems !== this.props.entry.pageItems) {
            void this.loadChannelNames();
        }
        if (
            this.props.highlightIndex !== undefined &&
            (prevProps.highlightIndex !== this.props.highlightIndex ||
                prevProps.entry.uniqueName !== this.props.entry.uniqueName)
        ) {
            scrollDeepLinkTarget(this.highlightRef.current);
        }
    }

    async componentDidMount(): Promise<void> {
        scrollDeepLinkTarget(this.highlightRef.current);
        const instance = this.props.oContext.instance ?? '0';
        const aliveStateId = `system.adapter.${ADAPTER_NAME}.${instance}.alive`;
        try {
            const state = await this.props.oContext.socket.getState(aliveStateId);
            this.setState({ alive: !!state?.val });
            await this.props.oContext.socket.subscribeState(aliveStateId, this.onAliveChanged);
        } catch (error) {
            console.error('[PageMenuEditor] Failed to get alive state or subscribe:', error);
            this.setState({ alive: false });
        }

        if (this.props.panelPagesMap) {
            // Parent stellt panelPagesMap bereit – keine eigenen Subscriptions nötig
            this.setState({ filteredPagesList: this.computeFilteredPagesFromMap(this.props.panelPagesMap) });
        } else {
            void this.loadFilteredPages();
            void this.updatePanelObjectSubscriptions();
        }
        void this.loadChannelNames();
    }

    /**
     * Lädt die Seiten der zugewiesenen Panels via native.navigationNodes aus den ioBroker-Objekten.
     * Ohne Zuweisung wird pagesList direkt übernommen.
     */
    private async loadFilteredPages(): Promise<void> {
        const assignment = this.props.entry.navigationAssignment;
        const pagesList = this.props.pagesList ?? [];

        if (!assignment || assignment.length === 0) {
            this.setState({ filteredPagesList: [...pagesList].sort((a, b) => a.localeCompare(b)) });
            return;
        }

        // ALL_PANELS_SPECIAL_ID bedeutet "alle Panels" → kein Filter
        if (assignment.some(a => a.topic === ALL_PANELS_SPECIAL_ID)) {
            this.setState({ filteredPagesList: [...pagesList].sort((a, b) => a.localeCompare(b)) });
            return;
        }

        const socket = this.props.oContext?.socket;
        const instance = this.props.oContext?.instance ?? '0';
        const panels = this.props.panels ?? [];

        if (!socket) {
            this.setState({ filteredPagesList: pagesList });
            return;
        }

        try {
            const pageSets: Set<string>[] = await Promise.all(
                assignment.map(async a => {
                    const panel = panels.find(p => p.topic === a.topic);
                    if (!panel?.id) {
                        return new Set<string>();
                    }
                    const objectId = `${ADAPTER_NAME}.${instance}.panels.${panel.id}`;
                    try {
                        const obj: ioBroker.Object | null | undefined = await socket.getObject(objectId);
                        const nodes: string[] = Array.isArray(obj?.native?.navigationNodes)
                            ? (obj.native.navigationNodes as string[])
                            : [];
                        return new Set<string>(nodes);
                    } catch (e) {
                        console.warn(`[PageMenuEditor] getObject failed for ${objectId}`, e);
                        return new Set<string>();
                    }
                }),
            );

            // Nur nicht-leere Sets intersecten; wenn alle leer → leere Liste
            const nonEmpty = pageSets.filter(s => s.size > 0);
            const intersection =
                nonEmpty.length === 0
                    ? new Set<string>()
                    : nonEmpty.reduce((acc, cur) => {
                          const result = new Set<string>();
                          for (const s of acc) {
                              if (cur.has(s)) {
                                  result.add(s);
                              }
                          }
                          return result;
                      });

            const sorted = [...intersection].sort((a, b) => {
                if (a === 'main') {
                    return -1;
                }
                if (b === 'main') {
                    return 1;
                }
                return a.localeCompare(b);
            });

            this.setState({ filteredPagesList: sorted });
        } catch (e) {
            console.warn('[PageMenuEditor] loadFilteredPages failed', e);
            this.setState({ filteredPagesList: pagesList });
        }
    }

    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const isAlive = state ? !!state.val : false;
        if (this.state.alive !== isAlive) {
            this.setState({ alive: isAlive });
        }
    };

    getText(key: string): string {
        return this.props.getText(key);
    }

    private static getIconSrc(name: string): string {
        if (!name) {
            return '';
        }
        if (!PageMenuEditor.iconMap) {
            PageMenuEditor.iconMap = new Map();
            for (const icon of icons as { name: string; base64: string }[]) {
                PageMenuEditor.iconMap.set(icon.name, icon.base64);
            }
        }
        return PageMenuEditor.iconMap.get(name) ?? '';
    }

    /**
     * Gibt die base64-Bildquelle für ein PageItem zurück.
     * Ist kein explizites Icon gesetzt, wird das Role-Default-Icon verwendet.
     *
     * @param item
     * @param forTrue
     */
    private getItemIconSrc(item: AdminPageItemConfig | null | undefined, forTrue = true): string {
        // raw item: the raw data alone count - kept standard fields (icons, role) are not shown
        if (item == null || item.useNative) {
            return '';
        }
        const explicit = forTrue ? item.trueIcon : item.falseIcon;
        if (explicit) {
            return PageMenuEditor.getIconSrc(explicit);
        }
        // Fallback: Role-Default – bei Navigation zuerst pageNaviItemDefaults
        const role = item.role ?? '';
        const isNav = item.isNavigation === true;
        if (isNav) {
            const d = getPageNaviItemDefaultsByRole(role);
            if (d) {
                return PageMenuEditor.getIconSrc(forTrue ? d.iconOn : d.iconOff);
            }
        }
        const d = getPageItemDefaultsByRole(role);
        if (d) {
            return PageMenuEditor.getIconSrc(forTrue ? d.iconOn : d.iconOff);
        }
        return '';
    }

    private handleCardTypeChange(card: MenuEntry['card']): void {
        this.setState({ extraPages: 0 });
        this.props.onEntryChange({ ...this.props.entry, card });
    }

    private handleSlotClick = (index: number, isGridCard: boolean): void => {
        const item = (this.props.entry.pageItems ?? [])[index];
        this.setState({ editingSlotIndex: index });
        this.dialogRef.current?.openWith(item, isGridCard);
    };

    private handleItemSave = (config: AdminPageItemConfig): void => {
        const { editingSlotIndex } = this.state;
        if (editingSlotIndex === null) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        while (pageItems.length <= editingSlotIndex) {
            pageItems.push(undefined);
        }
        pageItems[editingSlotIndex] = config;
        this.props.onEntryChange({ ...this.props.entry, pageItems });
    };

    private handleItemDelete = (index: number, e: React.MouseEvent): void => {
        e.stopPropagation();
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        pageItems[index] = undefined;
        this.props.onEntryChange({ ...this.props.entry, pageItems });
    };

    private handleDragStart = (index: number, e: React.DragEvent): void => {
        this.dragSourceIndex = index;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
    };

    private handleDragOver = (index: number, e: React.DragEvent): void => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this.state.dragOverIndex !== index) {
            this.setState({ dragOverIndex: index });
        }
    };

    private handleDragLeave = (): void => {
        this.setState({ dragOverIndex: null });
    };

    private handleDragEnd = (): void => {
        this.dragSourceIndex = null;
        this.setState({ dragOverIndex: null });
    };

    private handleDrop = (targetIndex: number, e: React.DragEvent): void => {
        e.preventDefault();
        const src = this.dragSourceIndex;
        this.dragSourceIndex = null;
        this.setState({ dragOverIndex: null });
        if (src === null || src === targetIndex) {
            return;
        }
        const pageItems = [...(this.props.entry.pageItems ?? [])];
        const maxIdx = Math.max(src, targetIndex);
        while (pageItems.length <= maxIdx) {
            pageItems.push(undefined);
        }
        [pageItems[src], pageItems[targetIndex]] = [pageItems[targetIndex], pageItems[src]];
        this.props.onEntryChange({ ...this.props.entry, pageItems });
    };

    private getGridConfig(card: MenuEntry['card'], columns: number): { columns: string; wide: boolean } {
        if (card === 'cardEntities' || card === 'cardSchedule') {
            return { columns: '1fr', wide: true };
        }
        return { columns: `repeat(${columns}, 1fr)`, wide: false };
    }

    private renderSlot(index: number, totalSlots: number, wide: boolean, isGridCard: boolean): React.JSX.Element {
        const pageItems = this.props.entry.pageItems ?? [];
        const item = pageItems[index] ?? undefined;
        const isDragSource = this.dragSourceIndex === index;
        const isDragOver = this.state.dragOverIndex === index;
        const isLastSlot = index === totalSlots - 1;
        const alive = this.state.alive;

        if (item == null) {
            const hasClipboard = this.state.clipboard !== null;
            // a full list of a knob takes no entry more: the place only receives drops (moving an entry)
            const full = this.isKnobListFull();
            const canAdd = alive && !full;
            // Leerer Slot – klickbar, empfängt Drops
            return (
                <Tooltip
                    key={index}
                    title={
                        full
                            ? this.getText('knob_list_full').replace('%s', String(KNOB_LIST_MAX_ENTRIES))
                            : alive
                              ? this.getText('pageMenu_add_item')
                              : ''
                    }
                >
                    <Paper
                        elevation={0}
                        aria-disabled={full || undefined}
                        data-knob={full ? 'list-full' : undefined}
                        onClick={canAdd ? () => this.handleSlotClick(index, isGridCard) : undefined}
                        onDragOver={alive ? e => this.handleDragOver(index, e) : undefined}
                        onDragLeave={alive ? this.handleDragLeave : undefined}
                        onDrop={alive ? e => this.handleDrop(index, e) : undefined}
                        onContextMenu={canAdd && hasClipboard ? e => this.handleContextMenu(index, e) : undefined}
                        sx={{
                            width: '100%',
                            height: wide ? 44 : 96,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: isDragOver ? '2px dashed' : '1px dashed',
                            borderColor: isDragOver ? 'primary.main' : 'divider',
                            backgroundColor: isDragOver ? 'action.hover' : 'transparent',
                            cursor: canAdd ? 'pointer' : 'not-allowed',
                            opacity: canAdd ? (isLastSlot ? 0.5 : 0.35) : 0.2,
                            transition: 'border-color 0.15s, background-color 0.15s',
                            '&:hover': canAdd ? { opacity: 0.8, borderColor: 'primary.light' } : {},
                        }}
                    >
                        <AddIcon sx={{ color: 'text.disabled', fontSize: 20 }} />
                    </Paper>
                </Tooltip>
            );
        }

        const iconSrc = this.getItemIconSrc(item, true);
        const channelName = item.channelId
            ? (this.state.channelNames[normalizeChannelId(item.channelId).valueStateId] ?? '')
            : '';
        const isNativeItem = item.useNative === true;
        const isNavigationItem = !isNativeItem && item.isNavigation === true;
        const role = item.role ?? '';
        // a list item has neither role nor channel: the kind names it
        const fallbackLabel = item.enumList
            ? `${index + 1}: (${this.getText('channelConfigDialog_kindEnumList')})`
            : role
              ? `${index + 1}: (${role})`
              : String(index + 1);
        // raw item: the raw data alone count, name and channel of the dialog are not used
        const label = isNativeItem ? rawItemListLabel(item.native) : item.name || channelName || fallbackLabel;
        const isNameFromChannel = !isNativeItem && !item.name && !!channelName;

        if (wide) {
            // Listenansicht (cardEntities / cardSchedule)
            return (
                <Tooltip
                    key={index}
                    title={(!isNativeItem && normalizeChannelId(item.channelId).valueStateId) || label}
                >
                    <Paper
                        elevation={isDragSource ? 0 : 2}
                        draggable={alive}
                        onDragStart={alive ? e => this.handleDragStart(index, e) : undefined}
                        onDragEnd={alive ? this.handleDragEnd : undefined}
                        onDragOver={alive ? e => this.handleDragOver(index, e) : undefined}
                        onDragLeave={alive ? this.handleDragLeave : undefined}
                        onDrop={alive ? e => this.handleDrop(index, e) : undefined}
                        onClick={alive ? () => this.handleSlotClick(index, isGridCard) : undefined}
                        onContextMenu={alive ? e => this.handleContextMenu(index, e) : undefined}
                        sx={{
                            width: '100%',
                            height: 44,
                            display: 'flex',
                            flexDirection: 'row',
                            alignItems: 'center',
                            px: 1,
                            gap: 1,
                            cursor: alive ? (isDragSource ? 'grabbing' : 'grab') : 'not-allowed',
                            userSelect: 'none',
                            opacity: isDragSource ? 0.4 : alive ? 1 : 0.45,
                            outline: isDragOver ? '2px solid' : 'none',
                            outlineColor: 'primary.main',
                            transition: 'opacity 0.15s, outline 0.1s',
                            ...(index === this.props.highlightIndex && !isDragOver ? DEEP_LINK_OUTLINE : {}),
                            '&:hover': alive ? { backgroundColor: 'action.hover' } : {},
                        }}
                    >
                        <Box
                            sx={{
                                width: 28,
                                height: 28,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}
                        >
                            {iconSrc ? (
                                <img
                                    src={iconSrc}
                                    alt={label}
                                    style={{
                                        width: 24,
                                        height: 24,
                                        filter: this.props.themeType === 'dark' ? 'invert(1) brightness(2)' : undefined,
                                    }}
                                />
                            ) : (
                                <WidgetsIcon sx={{ fontSize: 24, color: 'text.secondary' }} />
                            )}
                        </Box>
                        <Typography
                            variant="body2"
                            sx={{
                                flex: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                fontStyle: isNameFromChannel ? 'italic' : 'normal',
                                color: isNameFromChannel ? 'text.secondary' : 'text.primary',
                            }}
                        >
                            {label}
                        </Typography>
                        {isNavigationItem && (
                            <SubdirectoryArrowRightIcon
                                sx={{ fontSize: 14, color: 'primary.main', opacity: 0.85, flexShrink: 0 }}
                            />
                        )}
                        <IconButton
                            size="small"
                            onClick={alive ? e => this.handleItemDelete(index, e) : undefined}
                            disabled={!alive}
                            color="error"
                            sx={{ p: 0.25 }}
                        >
                            <DeleteIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                    </Paper>
                </Tooltip>
            );
        }

        // Kachelansicht (Grid-Typen)
        return (
            <Tooltip
                key={index}
                title={(!isNativeItem && normalizeChannelId(item.channelId).valueStateId) || label}
            >
                <Paper
                    elevation={isDragSource ? 0 : 2}
                    draggable={alive}
                    onDragStart={alive ? e => this.handleDragStart(index, e) : undefined}
                    onDragEnd={alive ? this.handleDragEnd : undefined}
                    onDragOver={alive ? e => this.handleDragOver(index, e) : undefined}
                    onDragLeave={alive ? this.handleDragLeave : undefined}
                    onDrop={alive ? e => this.handleDrop(index, e) : undefined}
                    onClick={alive ? () => this.handleSlotClick(index, isGridCard) : undefined}
                    onContextMenu={alive ? e => this.handleContextMenu(index, e) : undefined}
                    sx={{
                        width: '100%',
                        height: 96,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        p: 0.5,
                        position: 'relative',
                        cursor: alive ? (isDragSource ? 'grabbing' : 'grab') : 'not-allowed',
                        userSelect: 'none',
                        opacity: isDragSource ? 0.4 : alive ? 1 : 0.45,
                        outline: isDragOver ? '2px solid' : 'none',
                        outlineColor: 'primary.main',
                        transition: 'opacity 0.15s, outline 0.1s',
                        ...(index === this.props.highlightIndex && !isDragOver ? DEEP_LINK_OUTLINE : {}),
                        '&:hover': alive ? { backgroundColor: 'action.hover' } : {},
                    }}
                >
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {iconSrc ? (
                            <img
                                src={iconSrc}
                                alt={label}
                                style={{
                                    width: 32,
                                    height: 32,
                                    filter: this.props.themeType === 'dark' ? 'invert(1) brightness(2)' : undefined,
                                }}
                            />
                        ) : (
                            <WidgetsIcon sx={{ fontSize: 32, color: 'text.secondary' }} />
                        )}
                    </Box>
                    <Typography
                        variant="caption"
                        sx={{
                            width: '100%',
                            textAlign: 'center',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            px: 0.5,
                            fontStyle: isNameFromChannel ? 'italic' : 'normal',
                            color: isNameFromChannel ? 'text.secondary' : 'text.primary',
                        }}
                    >
                        {label}
                    </Typography>
                    {isNavigationItem && (
                        <SubdirectoryArrowRightIcon
                            sx={{
                                position: 'absolute',
                                bottom: 2,
                                right: 2,
                                fontSize: 13,
                                color: 'primary.main',
                                opacity: 0.85,
                                pointerEvents: 'none',
                            }}
                        />
                    )}
                    <Box sx={{ display: 'flex', mt: 0.25 }}>
                        <IconButton
                            size="small"
                            onClick={alive ? e => this.handleItemDelete(index, e) : undefined}
                            disabled={!alive}
                            color="error"
                            sx={{ p: 0.25 }}
                        >
                            <DeleteIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                    </Box>
                </Paper>
            </Tooltip>
        );
    }

    private renderPage(
        pageIndex: number,
        totalPages: number,
        baseSlots: number,
        effectiveSlots: number,
        arrowMode: boolean,
        card: MenuEntry['card'],
        gridColumns: number,
        totalRealSlots: number,
        isGridCard: boolean,
        onRemovePage?: () => void,
    ): React.JSX.Element {
        const { columns, wide } = this.getGridConfig(card, gridColumns);
        const startIdx = pageIndex * effectiveSlots;

        return (
            <Box
                key={pageIndex}
                sx={{
                    mb: pageIndex < totalPages - 1 ? 2 : 0,
                    pb: pageIndex < totalPages - 1 ? 1 : 0,
                    borderBottom: pageIndex < totalPages - 1 ? '1px dashed' : 'none',
                    borderColor: 'divider',
                }}
            >
                {totalPages > 1 && (
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ flex: 1 }}
                        >
                            {`${this.getText('pageMenu_page')} ${pageIndex + 1} / ${totalPages}`}
                        </Typography>
                        {onRemovePage && (
                            <Tooltip title={this.getText('pageMenu_remove_page')}>
                                <IconButton
                                    size="small"
                                    onClick={onRemovePage}
                                    disabled={!this.state.alive}
                                >
                                    <DeleteIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        )}
                    </Box>
                )}
                <Box sx={{ display: 'grid', gridTemplateColumns: columns, gap: 1 }}>
                    {Array.from({ length: baseSlots }, (_, localIdx) => {
                        const isArrowSlot = arrowMode && localIdx === effectiveSlots;

                        if (isArrowSlot) {
                            return (
                                <Box key={`arrow-p${pageIndex}`}>
                                    <Paper
                                        elevation={0}
                                        sx={{
                                            width: '100%',
                                            height: 96,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            border: '1px solid',
                                            borderColor: 'divider',
                                            opacity: 0.45,
                                            userSelect: 'none',
                                        }}
                                    >
                                        <ArrowForwardIcon sx={{ color: 'text.disabled', fontSize: 32 }} />
                                    </Paper>
                                </Box>
                            );
                        }

                        const globalIdx = startIdx + localIdx;
                        return (
                            <Box
                                key={globalIdx}
                                ref={globalIdx === this.props.highlightIndex ? this.highlightRef : undefined}
                            >
                                {this.renderSlot(globalIdx, totalRealSlots, wide, isGridCard)}
                            </Box>
                        );
                    })}
                </Box>
            </Box>
        );
    }

    render(): React.JSX.Element {
        const { entry } = this.props;

        // Elementzahl je zugewiesenem Panel-Modell (Slot-Anzahl, Spalten und Hinweis)
        const models = this.getAssignedModels();
        const slotInfo = this.getCardSlotInfo(entry.card, models);
        const baseSlots = slotInfo.slots;
        const isGridCard = ['cardGrid', 'cardGrid2', 'cardGrid3'].includes(entry.card);
        const knob = models.some(isKnobModel);
        // a knob shows a list page in one go: `all` = only knobs show this page, `some` = other models page through it
        const knobList = knobListUse(entry.card, models);
        const unpaged = slotInfo.unpaged;
        // adapter default is classic, the setting itself lives in the page details
        const scrollPresentation = entry.scrollPresentation ?? 'classic';
        // the panel reserves the arrow on every scroll card (pageMenu.ts), not only on the grids
        const potentialArrow = scrollPresentation === 'arrow';
        const pageItems = entry.pageItems ?? [];

        // Letzter tatsächlich befüllter Index – trailing undefineds durch Drag/Drop ignorieren
        const lastFilledIdx = pageItems.reduceRight<number>((acc, v, i) => (acc === -1 && v != null ? i : acc), -1);
        const filledLength = lastFilledIdx + 1;

        // Erst ohne Pfeil schätzen: Pfeil reserviert erst wenn mehrere Seiten tatsächlich nötig sind
        const basePagesNoArrow = Math.max(1, Math.ceil(filledLength / baseSlots));

        const totalPagesEst = Math.max(basePagesNoArrow, 1 + this.state.extraPages);
        // Pfeilmodus nur aktivieren wenn Seiten wirklich vorhanden oder durch "Seite hinzufügen" erzwungen
        const arrowMode = potentialArrow && totalPagesEst > 1;
        const effectiveSlots = arrowMode ? Math.max(1, baseSlots - 1) : baseSlots;
        // Endgültige Seitenanzahl (Pfeilmodus kann durch weniger Slots pro Seite mehr Seiten erzwingen)
        const basePagesFinal = Math.max(1, Math.ceil(filledLength / effectiveSlots));
        const totalPages = Math.max(basePagesFinal, totalPagesEst);
        const filledCount = knobListEntryCount(pageItems);
        // a list only knobs show: one list without pages, with a free row as long as the knob shows one entry more
        const knobRows = knobListCanAdd(filledCount) ? Math.max(filledLength + 1, KNOB_LIST_MIN_ROWS) : filledLength;
        const totalRealSlots = unpaged ? knobRows : effectiveSlots * totalPages;
        const knobExcess = knobList === 'none' ? 0 : knobListExcess(filledCount);

        return (
            <Box>
                {/* UniqueName */}
                <Box sx={{ mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover', position: 'relative' }}>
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
                                sx: { backgroundColor: 'transparent', px: 1, fontWeight: 600, width: '50%' },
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

                {/* Überschrift */}
                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={v => this.props.onEntryChange({ ...entry, headlineFont: v })}
                    onChange={v => this.props.onEntryChange({ ...entry, headline: v })}
                    getText={key => this.getText(key)}
                    oContext={this.props.oContext}
                    theme={this.props.theme}
                    labelExtra={<DocHelp topic="pages1.menuHeadline" />}
                    disabled={!this.state.alive}
                />

                {/* Card-Typ Auswahl – 2-spaltig */}
                <Box sx={{ mb: 2 }}>
                    <FormControl
                        component="fieldset"
                        disabled={!this.state.alive}
                    >
                        <FormLabel component="legend">
                            {this.getText('pageMenu_card_type')}
                            <DocHelp topic="pages1.menuVariants" />
                        </FormLabel>
                        {/* die Modellangabe im Text darf die Auswahl nicht auseinanderziehen: nicht umbrechen */}
                        <Box
                            sx={{
                                display: 'flex',
                                gap: 4,
                                mt: 1,
                                alignItems: 'flex-start',
                                '& .MuiFormControlLabel-label': { whiteSpace: 'nowrap' },
                            }}
                        >
                            {/* Linke Spalte: Grid-Varianten */}
                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ mb: 0.5, display: 'block' }}
                                >
                                    {this.getText('pageMenu_group_grid')}
                                </Typography>
                                <RadioGroup
                                    value={
                                        ['cardGrid', 'cardGrid2', 'cardGrid3'].includes(entry.card) ? entry.card : ''
                                    }
                                    onChange={(_e, val) => {
                                        this.handleCardTypeChange(val as MenuEntry['card']);
                                    }}
                                >
                                    <FormControlLabel
                                        value="cardGrid"
                                        control={<Radio />}
                                        label={this.cardLabel('cardGrid', models)}
                                    />
                                    <FormControlLabel
                                        value="cardGrid2"
                                        control={<Radio />}
                                        label={this.cardLabel('cardGrid2', models)}
                                    />
                                    <FormControlLabel
                                        value="cardGrid3"
                                        control={<Radio />}
                                        label={this.cardLabel('cardGrid3', models)}
                                    />
                                </RadioGroup>
                            </Box>

                            {/* Rechte Spalte: Entities & Schedule */}
                            <Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ mb: 0.5, display: 'block' }}
                                >
                                    {this.getText('pageMenu_group_list')}
                                </Typography>
                                <RadioGroup
                                    value={['cardEntities', 'cardSchedule'].includes(entry.card) ? entry.card : ''}
                                    onChange={(_e, val) => {
                                        this.handleCardTypeChange(val as MenuEntry['card']);
                                    }}
                                >
                                    <FormControlLabel
                                        value="cardEntities"
                                        control={<Radio />}
                                        label={this.cardLabel('cardEntities', models)}
                                    />
                                    <FormControlLabel
                                        value="cardSchedule"
                                        control={<Radio />}
                                        label={this.cardLabel('cardSchedule', models)}
                                    />
                                </RadioGroup>
                            </Box>
                        </Box>
                    </FormControl>
                    {knobList !== 'none' && (
                        <Box data-knob="list-ellipse">
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        size="small"
                                        checked={entry.knobListEllipse === true}
                                        onChange={(_e, checked) =>
                                            this.props.onEntryChange(withKnobListEllipse(entry, checked))
                                        }
                                        disabled={!this.state.alive}
                                    />
                                }
                                label={this.getText('knob_list_ellipse')}
                            />
                            <FormHelperText sx={{ mt: 0 }}>{this.getText('knob_list_ellipseHelp')}</FormHelperText>
                        </Box>
                    )}
                </Box>

                {/* Items */}
                <Paper
                    variant="outlined"
                    sx={{ p: 2, mt: 1 }}
                >
                    <Typography
                        variant="subtitle2"
                        sx={{ mb: 1 }}
                    >
                        {this.getText('pageMenu_items')} ({filledCount}/
                        {unpaged ? KNOB_LIST_MAX_ENTRIES : totalRealSlots})
                        {unpaged ? null : this.renderModelHint(slotInfo)}
                        <DocHelp topic="pages1.menuTiles" />
                    </Typography>
                    {knobList !== 'none' && (
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 1 }}
                            data-knob="list-limit"
                        >
                            {this.getText('knob_list_limits').replace('%s', String(KNOB_LIST_MAX_ENTRIES))}
                        </Typography>
                    )}
                    {knobExcess > 0 && (
                        <Alert
                            severity="warning"
                            sx={{ mb: 1 }}
                            data-knob="list-excess"
                        >
                            {this.getText('knob_list_tooMany')
                                .replace('%s', String(KNOB_LIST_MAX_ENTRIES))
                                .replace('%s', String(filledCount))}
                        </Alert>
                    )}
                    {unpaged && knobExcess === 0 && !knobListCanAdd(filledCount) && (
                        <Alert
                            severity="info"
                            sx={{ mb: 1 }}
                            data-knob="list-full"
                        >
                            {this.getText('knob_list_full').replace('%s', String(KNOB_LIST_MAX_ENTRIES))}
                        </Alert>
                    )}
                    {knob && !isKnobListCard(entry.card) && (
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', mb: 1 }}
                            data-knob="item-limit"
                        >
                            {this.getText('knob_page_limits')
                                .replace('%s', String(KNOB_MAX_ITEMS))
                                .replace('%s', String(KNOB_MAX_PAYLOAD_BYTES))}
                        </Typography>
                    )}
                    {unpaged &&
                        this.renderPage(
                            0,
                            1,
                            knobRows,
                            knobRows,
                            false,
                            entry.card,
                            slotInfo.columns,
                            knobRows,
                            isGridCard,
                        )}
                    {Array.from({ length: unpaged ? 0 : totalPages }, (_, pageIdx) => {
                        const startIdx = pageIdx * effectiveSlots;
                        const pageHasItems = (entry.pageItems ?? [])
                            .slice(startIdx, startIdx + effectiveSlots)
                            .some(p => p != null);
                        const canRemove = totalPages > 1 && !pageHasItems && pageIdx === totalPages - 1;
                        const onRemovePage = canRemove
                            ? (): void => {
                                  // extraPages dekrementieren wenn der Nutzerwunsch die Seite erzeugt hat;
                                  // sonst trailing pageItems trimmen.
                                  if (1 + this.state.extraPages > basePagesNoArrow) {
                                      this.setState(s => ({ extraPages: Math.max(0, s.extraPages - 1) }));
                                  } else {
                                      const trimmed = [...(entry.pageItems ?? [])];
                                      while (trimmed.length > 0 && trimmed[trimmed.length - 1] == undefined) {
                                          trimmed.pop();
                                      }
                                      // Auf Seitengrenze kürzen
                                      const keepSlots = Math.max(
                                          effectiveSlots,
                                          Math.ceil(trimmed.length / effectiveSlots) * effectiveSlots,
                                      );
                                      this.props.onEntryChange({ ...entry, pageItems: trimmed.slice(0, keepSlots) });
                                  }
                              }
                            : undefined;
                        return this.renderPage(
                            pageIdx,
                            totalPages,
                            baseSlots,
                            effectiveSlots,
                            arrowMode,
                            entry.card,
                            slotInfo.columns,
                            totalRealSlots,
                            isGridCard,
                            onRemovePage,
                        );
                    })}
                </Paper>

                {/* Weitere Seite hinzufügen - a list only knobs show has no pages */}
                {unpaged ? null : (
                    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', mt: 1 }}>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<AddIcon />}
                            onClick={() => this.setState(s => ({ extraPages: s.extraPages + 1 }))}
                            disabled={!this.state.alive}
                        >
                            {this.getText('pageMenu_add_page')}
                        </Button>
                        <DocHelp topic="pages1.menuMorePages" />
                    </Box>
                )}

                {/* Kontextmenü für Kopieren / Einfügen */}
                <Menu
                    open={this.state.contextMenuEl !== null}
                    anchorEl={this.state.contextMenuEl}
                    onClose={this.handleContextMenuClose}
                >
                    {this.state.contextMenuIndex !== null &&
                        (this.props.entry.pageItems ?? [])[this.state.contextMenuIndex] != null && (
                            <MenuItem onClick={this.handleCopyItem}>
                                <ListItemIcon>
                                    <ContentCopyIcon fontSize="small" />
                                </ListItemIcon>
                                <ListItemText>{I18n.t('pageMenu_copy_item')}</ListItemText>
                                <DocHelp
                                    topic="pages1.menuCopy"
                                    sx={{ ml: 1 }}
                                />
                            </MenuItem>
                        )}
                    <MenuItem
                        onClick={this.handlePasteItem}
                        disabled={this.state.clipboard === null}
                    >
                        <ListItemIcon>
                            <ContentPasteIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText>{I18n.t('pageMenu_paste_item')}</ListItemText>
                    </MenuItem>
                </Menu>

                {/* ChannelConfigDialog – ohne Trigger-Button, per ref gesteuert */}
                <ChannelConfigDialog
                    ref={this.dialogRef}
                    deviceDetailsLearned={this.props.deviceDetailsLearned}
                    onDeviceDetailsLearnedChange={this.props.onDeviceDetailsLearnedChange}
                    socket={this.props.oContext?.socket}
                    adapterName={this.props.oContext?.adapterName}
                    instance={this.props.oContext?.instance}
                    theme={this.props.theme}
                    themeType={this.props.oContext?.themeType}
                    oContext={this.props.oContext}
                    pagesList={this.state.filteredPagesList}
                    currentPageName={this.props.entry.uniqueName}
                    currentPageCard={this.props.entry.card}
                    knob={knob}
                    exportFileName={itemTransferFileName(
                        assignedPanelName(
                            (this.props.entry.navigationAssignment ?? []).map(a => a.topic),
                            this.props.panels ?? [],
                        ),
                        this.props.entry.uniqueName,
                        String((this.state.editingSlotIndex ?? 0) + 1),
                    )}
                    hideTriggerButton
                    onSave={this.handleItemSave}
                />
            </Box>
        );
    }
}
