import { Page } from '../classes/Page';
import type { PageInterface } from '../classes/PageInterface';
import { Color, type RGB } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import { getPayload, getPayloadArray, getPayloadRemoveTilde, getRegExp, menuMaxItems } from '../const/tools';
import type * as pages from '../types/pages';
import * as globals from '../types/function-and-const';
import type { IncomingEvent, nsPanelState, nsPanelStateVal } from '../types/types';
import { handleCardRole } from './data-collection-functions';
import type { PageItem } from './pageItem';
import { arrangeEnumListGroup, enumListRanks, enumListSortOf, placeEnumListGroups } from './enum-list';
import type { EnumListConfig } from '../types/enumList';
import {
    isKnobListCard,
    isKnobModel,
    KNOB_LIST_MAX_ENTRIES,
    knobPageEntryType,
    knobSecondFunctionMask,
    type KnobListKind,
} from '../types/knob';
import { fitKnobItems, hasKnobSecondFunction, splitKnobList } from './knob-message';

export class PageMenu extends Page {
    declare config: pages.PageMenuConfig;
    protected autoLoopTimeout: ioBroker.Timeout | undefined;
    /** number of items the page had when it was shown last, 0 = never shown (see {@link knobPagesItself}) */
    private knobItemTotal: number = 0;
    protected maxItems: number = 4;
    protected step: number = 0;
    protected iconLeft: string = '';
    protected iconRight: string = '';
    protected iconLeftP: string = '';
    protected iconRightP: string = '';
    protected lastdirection: null | 'left' | 'right' = null;

    /** Optional arrow item used when scrollPresentation === 'arrow'. */
    protected arrowPageItem?: PageItem;

    private nextArrow: boolean = false;

    private tempItems: (PageItem | undefined)[] | undefined;

    /** the item of every place of the last {@link getOptions}, undefined = empty place or arrow */
    private placedItems: (PageItem | undefined)[] = [];

    /**
     * The shown items of the lists of room enums (src/lib/pages/enum-list.ts) with their place in their list: filtered
     * by min / max, sorted and limited to maxItems when the page is shown (the first getOptions after
     * onVisibilityChange(true)) - later values change neither which items are shown nor their order (the values
     * themselves are updated); undefined = take it
     */
    private enumListShown: Map<PageItem, number> | undefined;

    /**
     * List page of a knob: the parts it got last, by the number of their first entry, and the number of entries per
     * part. Empty whenever the page is shown: then all parts go out.
     */
    private knobListMemo?: { layout: number[]; sent: Map<number, string> };

    /** list page of a knob: the numbers of entries the cut list was reported with */
    private knobListCutReported?: Set<number>;

    /**
     * The page is on the display. Closing a popup wakes the page below it and shows it again without hiding it first
     * (`setVisibility(true)` on a visible page) - the scroll position stays then, only a page that was hidden starts
     * at the first items.
     */
    protected shown: boolean = false;

    constructor(config: PageInterface, options: pages.PageBase) {
        if (!globals.isPageMenuConfig(config)) {
            throw new Error(`PageMenu: invalid config (card=${(config as any).card})`);
        }
        super(config, options);
        if (options.config) {
            switch (options.config.card) {
                case 'cardSchedule':
                case 'cardGrid':
                case 'cardGrid2':
                case 'cardGrid3':
                case 'cardEntities':
                case 'cardThermo2':
                case 'cardMedia':
                    this.maxItems = menuMaxItems(options.config.card, this.basePanel.info.nspanel.model);
                    break;
                case 'cardChart':
                case 'cardLChart':
                case 'cardPChart':
                case 'cardThermo':
                case 'cardQR':
                case 'cardAlarm':
                case 'cardPower':
                case 'screensaver':
                case 'screensaver2':
                case 'screensaver3':
                case 'screensaver5':
                case 'popupNotify':
                default:
                    this.log.warn(
                        `PageMenu: ${config.card} is not supported in this class. Please use the correct class for this card.`,
                    );
                    break;
            }
        }
    }

    public async init(): Promise<void> {
        await super.init();
        const temp = await this.createPageItems([
            {
                type: 'button',
                dpInit: '',
                role: 'button',
                data: {
                    icon: {
                        true: {
                            value: { type: 'const', constVal: 'arrow-right-bold-circle-outline' },
                            color: { type: 'const', constVal: Color.navRight },
                        },
                    },
                    entity1: { value: { type: 'const', constVal: true } },
                    additionalId: { type: 'const', constVal: '-NextPageArrow' },
                    text: { true: { type: 'const', constVal: 'more' } },
                },
            },
        ]);
        if (!temp || !temp[0]) {
            throw new Error('PageMenu: unable to create arrowPageItem');
        }
        this.arrowPageItem = temp[0];
    }

    /**
     * The page shows other items of its list next. A knob gets a `pageType` for it like for another page: it holds back
     * the presses until the new items are there.
     */
    private announceOtherItems(): void {
        if (isKnobModel(this.basePanel.info.nspanel.model)) {
            this.sendType(true);
        }
    }

    /**
     * A knob shows `cardEntities` and `cardSchedule` as a list it rolls through itself: it gets all entries in several
     * messages. Paging, the paging arrow and the automatic advance do not exist there, the navigation always shows the
     * neighbour pages.
     *
     * @returns true for a list page on a knob
     */
    protected isKnobList(): boolean {
        return isKnobListCard(this.card) && isKnobModel(this.basePanel.info.nspanel.model);
    }

    /**
     * @returns the page type in the page list of a knob: a list shown as ellipse carries its kind behind the card
     */
    public getKnobPageType(): string {
        return knobPageEntryType(this.card, this.isKnobList() && this.config?.knobListEllipse === true);
    }

    /**
     * @returns true when the arrows page through the items of this page first: more items than the page shows, no
     *          list of a knob and no paging arrow. Before the page was shown the configured items count.
     */
    public knobPagesItself(): boolean {
        if (
            this.isKnobList() ||
            !this.config ||
            !globals.isPageMenuConfig(this.config) ||
            (this.config.scrollPresentation && ['arrow', 'auto'].indexOf(this.config.scrollPresentation) !== -1)
        ) {
            return false;
        }
        const shown = this.tempItems?.length || this.pageItems?.length || 0;
        if (shown) {
            // the items exist only while the page is shown: afterwards their number is the best guess
            this.knobItemTotal = shown;
        }
        const total = shown || this.knobItemTotal || this.pageItemConfig?.length || 0;
        const maxItems = Math.max(0, this.maxItems | 0);
        return maxItems > 0 && total > maxItems;
    }

    protected nextTick(): void {
        this.step++;
        this.announceOtherItems();
        void this.update();
    }
    protected autoLoop(): void {
        if (this.autoLoopTimeout) {
            this.adapter.clearTimeout(this.autoLoopTimeout);
        }
        if (!this.config || this.config.scrollPresentation !== 'auto' || this.isKnobList()) {
            return;
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.autoLoopTimeout = this.adapter.setTimeout(
            () => {
                if ((this.visibility && !this.sleep && !this.unload) || this.adapter.unload) {
                    this.nextTick();
                }

                this.autoLoop();
            },
            (this.config.scrollAutoTiming < 2 ? 3000 : this.config.scrollAutoTiming * 1000) || 15_000,
        );
    }

    /**
     * Build the list of payload strings for the current view.
     *
     * Modes:
     * - "classic": windowed paging using `this.maxItems`.
     *     - Respects `config.scrollType`: "page" (full page) or "half" (half page).
     *     - "half" is only effective for grid/thermo cards; otherwise falls back to "page".
     * - "arrow": always returns exactly `this.maxItems` slots; the last slot is optionally
     *     replaced by `arrowPageItem`. Now also shows on the last page to wrap to the first.
     *
     * Order is preserved (sequential awaits). Resets `this.step` if it points beyond the list.
     *
     * @param result Pre-allocated result array to fill with payload strings.
     * @returns Filled `result`.
     */
    public async getOptions(result: string[]): Promise<string[]> {
        if (!this.pageItems || !this.config) {
            return result;
        }

        // refresh enabled items
        this.tempItems = (await this.getEnabledPageItems()) || [];

        // filtering
        if (this.config.filterType === true || this.config.filterType === false) {
            const wantTrue = this.config.filterType === true;
            const filtered: typeof this.tempItems = [];
            for (const p of this.tempItems) {
                if (
                    p?.dataItems?.data &&
                    'entity1' in p.dataItems.data &&
                    p.dataItems.data.entity1?.value &&
                    wantTrue === (await p.dataItems.data.entity1.value.getBoolean())
                ) {
                    filtered.push(p);
                }
            }
            this.tempItems = filtered;
        } else if (typeof this.config.filterType === 'number') {
            const filtered: typeof this.tempItems = [];
            for (const p of this.tempItems) {
                if (
                    p?.dataItems &&
                    (p.dataItems.filter == null ||
                        p.dataItems.filter === this.config.filterType ||
                        (typeof p.dataItems.filter === 'number' &&
                            p.dataItems.filter < 0 &&
                            p.dataItems.filter !== -this.config.filterType))
                ) {
                    filtered.push(p);
                }
            }
            this.tempItems = filtered;
        } else if (typeof this.config.filterType === 'string') {
            const filtered: typeof this.tempItems = [];
            const filter = this.config.filterType.split(',');
            for (const p of this.tempItems) {
                if (
                    p?.dataItems &&
                    (typeof p.dataItems.filter !== 'string' || filter.indexOf(String(p.dataItems.filter)) !== -1)
                ) {
                    filtered.push(p);
                }
            }
            this.tempItems = filtered;
        }

        this.tempItems = await this.arrangeEnumLists(this.tempItems);

        if (this.isKnobList()) {
            return this.getKnobListOptions(result, this.tempItems);
        }

        const items = this.tempItems ?? [];
        const total = items.length;
        const maxItems = Math.max(0, this.maxItems | 0);
        this.placedItems = [];

        // prefill with placeholders
        for (let i = 0; i < maxItems; i++) {
            result[i] = result[i] ?? '~~~~~';
        }

        // classic paging
        // normalize presentation: "auto" behaves exactly like "classic"
        const rawStyle = this.config.scrollPresentation ?? 'classic';
        const style: 'classic' | 'arrow' = rawStyle === 'auto' ? 'classic' : rawStyle;

        // classic paging
        if (style === 'classic') {
            const requestedScrollType = this.config.scrollType === 'half' ? 'half' : 'page';
            const cardAllowsHalf = globals.isCardMenuHalfPageScrollType(this.config.card);
            const effectiveScrollType: 'page' | 'half' =
                requestedScrollType === 'half' && cardAllowsHalf ? 'half' : 'page';

            const stride =
                total > maxItems
                    ? effectiveScrollType === 'page'
                        ? maxItems
                        : Math.max(1, Math.floor(maxItems / 2))
                    : 0;

            let start = stride > 0 ? this.step * stride : 0;
            if (start >= total) {
                this.step = 0;
                start = 0;
            }

            const end = Math.min(start + maxItems, total);

            let outIdx = 0;
            const tasks: Promise<string>[] = [];

            for (let i = start; i < end; i++, outIdx++) {
                const item = items[i];
                this.placedItems[outIdx] = item;
                if (item) {
                    tasks.push(
                        item
                            .getPageItemPayload()
                            .then(p => p ?? '~~~~~')
                            .catch(() => '~~~~~'),
                    );
                } else {
                    tasks.push(Promise.resolve('~~~~~'));
                }
            }

            const results = await Promise.all(tasks);

            // Ergebnisse in die Slots einfügen
            for (let j = 0; j < results.length; j++) {
                result[j] = results[j];
            }
            while (outIdx < maxItems) {
                result[outIdx++] = '~~~~~';
            }

            return result;
        }

        // arrow paging (with wrap-around arrow on the last page)
        if (style === 'arrow') {
            if (maxItems <= 0) {
                return result;
            }
            const multiplePages = total > maxItems;

            let start = this.step * (maxItems - (multiplePages ? 1 : 0));
            if (start >= total) {
                this.step = 0;
                start = 0;
            }

            const moreAfterWindow = start + maxItems < total;
            const moreBeforeWindow = start > 0;

            // show arrow if there are multiple pages and either we can go forward OR we are on the last page (wrap)
            const shouldShowArrow = multiplePages && (moreAfterWindow || moreBeforeWindow);

            const tasks: Promise<string>[] = [];

            for (let i = 0; i < maxItems - (shouldShowArrow ? 1 : 0); i++) {
                const idx = start + i;
                const item = items[idx];
                this.placedItems[i] = item;
                if (item) {
                    tasks.push(
                        item
                            .getPageItemPayload()
                            .then(p => p ?? '~~~~~')
                            .catch(() => '~~~~~'),
                    );
                } else {
                    tasks.push(Promise.resolve('~~~~~'));
                }
            }

            const results = await Promise.all(tasks);

            for (let i = 0; i < maxItems - (shouldShowArrow ? 1 : 0); i++) {
                result[i] = results[i];
            }

            if (shouldShowArrow) {
                this.nextArrow = true;
                result[maxItems - 1] = this.arrowPageItem
                    ? ((await this.arrowPageItem.getPageItemPayload()) ?? '~~~~~')
                    : '~~~~~';
            } else {
                this.nextArrow = false;
            }

            return result;
        }

        return result;
    }

    /**
     * The entries of a list page of a knob: all items after filter and sorting, the ones without content left out, at
     * most {@link KNOB_LIST_MAX_ENTRIES}. `scrollPresentation`, `scrollType` and the scroll position do not count.
     *
     * @param result array to fill with the entries, without gaps
     * @param items the items after enabled / filterType and the lists of room enums
     * @returns `result`
     */
    private async getKnobListOptions(result: string[], items: (PageItem | undefined)[]): Promise<string[]> {
        this.placedItems = [];
        this.nextArrow = false;
        this.step = 0;
        result.length = 0;
        let next = 0;
        while (result.length < KNOB_LIST_MAX_ENTRIES && next < items.length) {
            const batch = items.slice(next, next + KNOB_LIST_MAX_ENTRIES - result.length);
            next += batch.length;
            const payloads = await Promise.all(
                batch.map(item => (item ? item.getPageItemPayload().catch(() => '') : Promise.resolve(''))),
            );
            payloads.forEach((payload, i) => {
                if (payload && payload.split('~', 1)[0] !== '') {
                    this.placedItems.push(batch[i]);
                    result.push(payload);
                }
            });
        }
        const more = items.slice(next).filter(item => item !== undefined).length;
        if (more > 0) {
            const count = result.length + more;
            this.knobListCutReported ??= new Set();
            if (!this.knobListCutReported.has(count)) {
                this.knobListCutReported.add(count);
                this.log.warn(
                    `Page ${this.name} has ${count} entries, the knob shows the first ${KNOB_LIST_MAX_ENTRIES}`,
                );
            }
        }
        return result;
    }

    /**
     * Sends the list page of a knob in its parts ({@link splitKnobList}): every part with the mask of the second
     * functions of its entries (`cardSchedule` has none) and the kind of the list from the setting of the page. With
     * the parts divided as before only the changed ones go out. With another number of entries, or when a part does
     * not fit any more, the waiting parts leave the queue and all parts go out, ascending.
     *
     * @param message the page
     * @param message.headline headline
     * @param message.navigation both directions
     * @param message.options the entries of {@link getOptions}
     */
    protected sendKnobList(message: { headline: string; navigation: string; options: readonly string[] }): void {
        const head = getPayload(
            getPayloadRemoveTilde('entityUpd', this.shortHeadline(message.headline)),
            message.navigation,
        );
        const secondFunctions =
            this.card === 'cardEntities'
                ? message.options.map((payload, i) => hasKnobSecondFunction(payload, this.placedItems[i]?.knobTraits))
                : [];
        const kind: KnobListKind = this.config.knobListEllipse === true ? 'ellipse' : 'roller';
        const split = splitKnobList(head, message.options, secondFunctions, kind, {
            layout: this.knobListMemo?.layout,
        });
        let memo = this.knobListMemo;
        if (
            !memo ||
            memo.layout.length !== split.layout.length ||
            memo.layout.some((count, i) => count !== split.layout[i])
        ) {
            this.basePanel.panelSend.dropWaitingParts('list');
            memo = { layout: split.layout, sent: new Map() };
            this.knobListMemo = memo;
        }
        for (const part of split.parts) {
            if (memo.sent.get(part.first) !== part.payload) {
                memo.sent.set(part.first, part.payload);
                this.sendPartToPanel(part.payload);
            }
        }
    }

    resetLastMessage(): void {
        super.resetLastMessage();
        this.knobListMemo = undefined;
    }

    protected onPageTypeSent(): void {
        this.knobListMemo = undefined;
    }

    /**
     * @param item an item of the page
     * @returns its list of room enums (number on the page and configuration), undefined for any other item
     */
    private static enumListGroupOf(item: PageItem | undefined): { group: number; list: EnumListConfig } | undefined {
        const d = item?.dataItems;
        return d && d.listGroup !== undefined && d.list ? { group: d.listGroup, list: d.list } : undefined;
    }

    /**
     * Compare value of an item of a list: the number of entity1 (a low battery indicator gives 5 / 100 by its read
     * script), a boolean list true = 1 / false = 0; null = no value.
     *
     * @param item the item
     * @param list its list
     * @returns the value
     */
    private static async enumListValueOf(item: PageItem | undefined, list: EnumListConfig): Promise<number | null> {
        const data = item?.dataItems?.data;
        const value = data && 'entity1' in data ? data.entity1?.value : undefined;
        if (!value) {
            return null;
        }
        if (list.kind === 'boolean') {
            const state = await value.getState();
            if (!state || state.val == null) {
                return null;
            }
            return (await value.getBoolean()) ? 1 : 0;
        }
        return await value.getNumber();
    }

    /**
     * Lists of room enums: per list the items within min / max, sorted, at most maxItems - taken when the page is
     * shown and kept while it is open; on the places of the list, the other items stay (src/lib/pages/enum-list.ts).
     *
     * @param items the items after enabled / filterType
     * @returns the items
     */
    private async arrangeEnumLists(items: (PageItem | undefined)[]): Promise<(PageItem | undefined)[]> {
        if (!items.some(item => PageMenu.enumListGroupOf(item) !== undefined)) {
            return items;
        }
        if (!this.enumListShown) {
            // the items of the lists after enabled / filterType at the call of the page - maxItems counts these
            const shown = new Map<PageItem, number>();
            const all = new Map<number, { list: EnumListConfig; items: PageItem[] }>();
            for (const item of items) {
                const g = PageMenu.enumListGroupOf(item);
                if (item && g) {
                    const entry = all.get(g.group) ?? { list: g.list, items: [] };
                    entry.items.push(item);
                    all.set(g.group, entry);
                }
            }
            for (const { list, items: groupItems } of all.values()) {
                const values = await Promise.all(groupItems.map(i => PageMenu.enumListValueOf(i, list)));
                const ranks = enumListRanks(values, enumListSortOf(list));
                const arranged = arrangeEnumListGroup(
                    groupItems.map((item, index) => ({ item, value: values[index], rank: ranks[index] })),
                    list,
                );
                arranged.forEach((item, place) => shown.set(item, place));
            }
            this.enumListShown = shown;
        }
        const shown = this.enumListShown;
        const arranged = new Map<number, (PageItem | undefined)[]>();
        for (const item of items) {
            const g = PageMenu.enumListGroupOf(item);
            if (item && g && shown.has(item)) {
                const list = arranged.get(g.group) ?? [];
                list.push(item);
                arranged.set(g.group, list);
            }
        }
        for (const list of arranged.values()) {
            list.sort((a, b) => (a ? (shown.get(a) ?? 0) : 0) - (b ? (shown.get(b) ?? 0) : 0));
        }
        return placeEnumListGroups(items, item => PageMenu.enumListGroupOf(item)?.group, arranged);
    }

    protected async onVisibilityChange(val: boolean): Promise<void> {
        // the lists of room enums are filtered and sorted again on every call of the page
        this.enumListShown = undefined;
        if (val) {
            if (this.directParentPage) {
                const dp = this.directParentPage.getdpInitForChild();
                if (dp) {
                    if (typeof dp === 'string') {
                        const v = getRegExp(`^${dp.replace(/\./g, '\\.').replace(/\*/g, '.*')}`);
                        if (v) {
                            this.dpInit = v;
                        }
                    } else {
                        this.dpInit = dp;
                    }
                }
            }
            if (this.config && globals.isPageMenuConfig(this.config)) {
                const card = this.config.card;
                switch (this.config.card) {
                    case 'cardSchedule':
                    case 'cardGrid':
                    case 'cardGrid2':
                    case 'cardGrid3':
                    case 'cardEntities':
                    case 'cardThermo2':
                    case 'cardMedia':
                        this.maxItems = menuMaxItems(this.config.card, this.basePanel.info.nspanel.model);
                        break;
                    default:
                        this.log.error(`PageMenu: ${card} is not supported in onVisibilityChange!`);
                        break;
                }
                const temp = await handleCardRole(this.adapter, this.config.cardRole, this, this.config?.options);
                if (temp) {
                    this.pageItemConfig = temp;
                }
            }
            if (!this.shown) {
                this.step = 0;
            }
            this.shown = true;
            this.autoLoop();
        } else {
            this.shown = false;
            if (this.autoLoopTimeout) {
                this.adapter.clearTimeout(this.autoLoopTimeout);
            }
            this.tempItems = [];
        }
        await super.onVisibilityChange(val);
    }

    goLeft(short: boolean = false): void {
        if (
            this.isKnobList() ||
            (this.config.scrollPresentation && ['arrow', 'auto'].indexOf(this.config.scrollPresentation) !== -1)
        ) {
            super.goLeft(short);
            return;
        }
        if (!this.config || !globals.isPageMenuConfig(this.config)) {
            return;
        }

        if (!short) {
            super.goLeft(short);
            return;
        }

        const total = (this.tempItems && this.tempItems.length) || (this.pageItems && this.pageItems.length) || 0;

        const maxItems = Math.max(0, this.maxItems | 0);
        const requested: 'page' | 'half' = this.config.scrollType === 'half' ? 'half' : 'page';
        const effective: 'page' | 'half' =
            requested === 'half' && globals.isCardMenuHalfPageScrollType(this.config.card) ? 'half' : 'page';
        const stride = effective === 'page' ? maxItems : Math.max(1, Math.floor(maxItems / 2));

        // wenn es gar keine weitere Seite gibt, delegiere nach links
        if (stride === 0 || total <= maxItems) {
            super.goLeft(short);
            return;
        }

        const prevStart = (this.step - 1) * stride;

        if (prevStart < 0) {
            // wir sind auf der ersten Seite -> nach außen navigieren
            super.goLeft(short);
        } else {
            this.step -= 1;
            this.announceOtherItems();
            void this.update();
        }
    }

    goRight(short: boolean = false): void {
        if (
            this.isKnobList() ||
            (this.config.scrollPresentation && ['arrow', 'auto'].indexOf(this.config.scrollPresentation) !== -1)
        ) {
            super.goRight(short);
            return;
        }
        if (!this.config || !globals.isPageMenuConfig(this.config)) {
            return;
        }

        if (!short) {
            super.goRight(short);
            return;
        }

        const total = (this.tempItems && this.tempItems.length) || (this.pageItems && this.pageItems.length) || 0;

        const maxItems = Math.max(0, this.maxItems | 0);
        const requested: 'page' | 'half' = this.config.scrollType === 'half' ? 'half' : 'page';
        const effective: 'page' | 'half' =
            requested === 'half' && globals.isCardMenuHalfPageScrollType(this.config.card) ? 'half' : 'page';
        const stride = effective === 'page' ? maxItems : Math.max(1, Math.floor(maxItems / 2));

        const nextStart = (this.step + 1) * stride;
        if (nextStart >= total) {
            super.goRight(short);
        } else {
            this.step += 1;
            this.announceOtherItems();
            void this.update();
        }
    }
    protected getNavigation(): string {
        // Arrow-Präsentation nutzt eigene Navigation, a list of a knob always shows the neighbour pages
        if (
            this.isKnobList() ||
            (this.config.scrollPresentation && ['arrow', 'auto'].indexOf(this.config.scrollPresentation) !== -1)
        ) {
            return super.getNavigation();
        }

        const total = (this.tempItems && this.tempItems.length) || (this.pageItems && this.pageItems.length) || 0;

        const maxItems = Math.max(0, this.maxItems | 0);
        if (maxItems === 0 || total <= maxItems) {
            return super.getNavigation();
        }

        // Scrolltyp wie in getOptions() bestimmen
        const requested: 'page' | 'half' = this.config.scrollType === 'half' ? 'half' : 'page';
        const cardAllowsHalf = globals.isCardMenuHalfPageScrollType(this.config.card);
        const effective: 'page' | 'half' = requested === 'half' && cardAllowsHalf ? 'half' : 'page';

        const stride = effective === 'page' ? maxItems : Math.max(1, Math.floor(maxItems / 2));
        const start = this.step * stride;

        const hasPrev = start > 0;
        const hasNext = start + maxItems < total;

        let left = hasPrev ? '' : super.getNavigation('left');
        let right = hasNext ? '' : super.getNavigation('right');

        if (!left) {
            left = getPayloadRemoveTilde(
                'button',
                'bSubPrev',
                effective === 'page' ? Icons.GetIcon('arrow-up-bold-outline') : Icons.GetIcon('arrow-up-bold'),
                String(Color.rgb_dec565(Color.navDown as RGB)),
                '',
                '',
            );
        }

        if (!right) {
            right = getPayloadRemoveTilde(
                'button',
                'bSubNext',
                effective === 'page' ? Icons.GetIcon('arrow-down-bold-outline') : Icons.GetIcon('arrow-down-bold'),
                String(Color.rgb_dec565(Color.navDown as RGB)),
                '',
                '',
            );
        }

        return getPayload(left, right);
    }
    async onButtonEvent(event: IncomingEvent): Promise<void> {
        if (this.nextArrow && event.id.endsWith('-NextPageArrow')) {
            this.step++;
            this.announceOtherItems();
            await this.update();
        }
    }
    removeTempItems(): void {
        this.tempItems = undefined; // statt [] um Referenzen zu lösen
        this.tempItems = [];
    }

    async reset(): Promise<void> {
        this.step = 0;
    }

    protected getMessage(message: any): string {
        const head = getPayload(
            getPayloadRemoveTilde('entityUpd', this.shortHeadline(message.headline)),
            message.navigation,
        );
        if (isKnobModel(this.basePanel.info.nspanel.model)) {
            return this.getKnobMessage(head, message.options);
        }
        return getPayload(head, getPayloadArray(message.options));
    }

    /**
     * The ring for the panel model `knob`: shortened to one message, on the grid pages with the mask of the second
     * functions behind the last place. The list pages go another way ({@link sendKnobList}).
     *
     * @param head command, headline and navigation
     * @param options the items of all places
     * @returns the message
     */
    private getKnobMessage(head: string, options: readonly string[]): string {
        const mask = globals.isCardGridType(this.card)
            ? [
                  String(
                      knobSecondFunctionMask(
                          options.map((payload, i) => hasKnobSecondFunction(payload, this.placedItems[i]?.knobTraits)),
                      ),
                  ),
              ]
            : [];
        return fitKnobItems(head, options, mask);
    }
    onInternalCommand = async (_id: string, _state: nsPanelState | undefined): Promise<nsPanelStateVal> => {
        throw new Error('Method not implemented.');
    };

    async delete(): Promise<void> {
        this.unload = true;

        if (this.autoLoopTimeout) {
            this.adapter.clearTimeout(this.autoLoopTimeout);
            this.autoLoopTimeout = undefined;
        }
        if (this.arrowPageItem) {
            await this.arrowPageItem.delete();
            this.arrowPageItem = undefined;
        }
        await this.basePanel.statesControler.deletePageLoop(this.onInternalCommand);
        this.tempItems = undefined; // statt [] um Referenzen zu lösen
        await super.delete();
    }
}
