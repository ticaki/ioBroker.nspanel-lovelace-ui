import { AsyncLocalStorage } from 'node:async_hooks';
import type { Panel } from '../controller/panel';
import { BaseClass, type AdapterClassDefinition } from '../controller/library';
import { Color, type RGB } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import type { Page } from './Page';
import { getPayload, getPayloadRemoveTilde } from '../const/tools';
import { genericStateObjects } from '../const/definition';
import { mainPageName } from '../const/default-pages';
import { navigationErrorPageName, screensaverTargetPage } from '../types/adminShareConfig';
import {
    cutKnobPageHeadline,
    isKnobModel,
    KNOB_PAGE_FLAGS,
    KNOB_PAGE_LIST_MAX_ENTRIES,
    KNOB_PAGE_LIST_MAX_GENERATION,
    KNOB_PAGE_LIST_SCREENSAVER,
    knobNavigationPair,
    knobPageEntryFields,
    knobPageListPayloads,
    knobPageTypePosition,
    parseKnobNavigationPair,
    type KnobPageEntry,
    type KnobPageGo,
    type KnobPageList,
    type KnobPageSide,
    type KnobPageTarget,
} from '../types/knob';
import { LOCKED_PAGE_TEXT_KEY, lockedPageNotification } from './navigation-locked';

/** a page switch that waits for the one before goes on after this time anyway, a hanging page must not block the panel */
export const PAGE_SWITCH_MAX_WAIT_MS = 10_000;

/** a page switch of the navigation in its queue */
interface PageSwitch {
    /** running number of the request */
    nr: number;
    /** what was asked for, for the log */
    label: string;
}

/** index of the reserved target in the links of the database: it is no node of the navigation */
export const SCREENSAVER_NAV_INDEX = -2;
/** the arrow of the panel that leads to the screensaver */
const SCREENSAVER_NAV_ICON = 'power-sleep';
type optionalActionsType = 'notifications';
export type NavigationItemConfig = {
    name: string;
    left?: {
        single?: string;
        double?: string;
    };
    right?: {
        single?: string;
        double?: string;
    };
    page: string;
    optional?: optionalActionsType;
} | null;

export function isNavigationItemConfigArray(a: any[]): a is NavigationItemConfig[] {
    if (!a) {
        return false;
    }
    for (const n of a) {
        if (!isNavigationItemConfig(n)) {
            return false;
        }
    }
    return true;
}
export function isNavigationItemConfig(a: any): a is NavigationItemConfig {
    if (a === undefined) {
        return false;
    }
    if (a === null) {
        return true;
    }
    if (typeof a !== 'object' || !a.name || typeof a.name !== 'string') {
        return false;
    }
    if (a.left && typeof a.left !== 'object') {
        return false;
    }
    if (a.right && typeof a.right !== 'object') {
        return false;
    }
    if (!a.page || typeof a.page !== 'string') {
        return false;
    }
    if (
        a.right &&
        ((a.right.single && typeof a.right.single !== 'string') ||
            (a.right.double && typeof a.right.double !== 'string'))
    ) {
        return false;
    }
    if (
        a.left &&
        ((a.left.single && typeof a.left.single !== 'string') || (a.left.double && typeof a.left.double !== 'string'))
    ) {
        return false;
    }

    return true;
}
export type NavigationItemConfigNonNull = NonNullable<NavigationItemConfig>;
type NavigationItem = {
    left: {
        single?: number;
        double?: number;
    };
    right: {
        single?: number;
        double?: number;
    };
    page: Page;
    index: number;
} | null;

/** the headline of a page as the page list of a knob knows it */
type PageHeadline = {
    /** the field of the entry */
    text: string;
    /** what the page has shown since, from a state: the entry takes it over with the next reading */
    shown: string | undefined;
    /** what the data item of the headline said last, undefined = never read */
    read: string | undefined;
    /** the headline comes from a state: it is read again every {@link HEADLINE_READ_INTERVAL} */
    fromState: boolean;
    /** the flags the page had when its headline was taken over */
    flags: number;
};

/** The pages of a level for a knob: what {@link Navigation.getHeadlinesAndTypes} builds */
export type NavigationPageList = Omit<KnobPageList, 'generation'> & {
    /** node of every entry: its index in the navigation, {@link SCREENSAVER_NAV_INDEX} for the screensaver */
    nodes: number[];
    /** all nodes of the level in paging order - more than the entries of the level when the list was cut */
    levelNodes: number[];
};

/** the page list a knob got last */
type SentPageList = NavigationPageList & {
    generation: number;
    /** the entries as sent, to tell a changed list */
    content: string;
};

/**
 * The page list of a knob follows a headline that comes from a state only this often (ms). There is no subscription for
 * it and a page that shows a new value does not bring a new list either.
 */
export const HEADLINE_READ_INTERVAL = 600_000;

export interface NavigationConfig {
    adapter: AdapterClassDefinition;
    panel: Panel;
    navigationConfig: NavigationItemConfig[];
}

export class Navigation extends BaseClass {
    panel: Panel;
    private database: NavigationItem[] = [];
    private navigationConfig: NavigationItemConfigNonNull[];
    private mainPage: string = mainPageName;
    private _currentItem: number = 0;
    /** object definition of `cmd.goToNavigationPoint` of this panel, built with its states on the first write */
    private navigationPointObject: ioBroker.StateObject | undefined;
    private infityCounter = 0;
    /** links to a node without page that were already reported (`<origin>\u0000<target>`) - one warning per start */
    private reportedMissingTargets = new Set<string>();
    /** panel model `knob`: the headlines of the pages, for the page list */
    private pageHeadlines = new Map<Page, PageHeadline>();
    /** panel model `knob`: the page list sent last, undefined = none since the start of the knob */
    private sentPageList: SentPageList | undefined;
    /** generation of the page list sent last, 0 = none yet */
    private pageListGeneration = 0;
    private pageListCutReported = false;
    private headlineInterval: ioBroker.Interval | undefined;
    public get currentItem(): number {
        return this._currentItem;
    }
    public set currentItem(value: number) {
        const c = this.navigationConfig[value];
        if (c) {
            // always hand over the object definition: two startups of a web panel can set the position
            // before the first write has created the state, and writedp throws for an unknown state without it
            if (!this.navigationPointObject) {
                const obj = structuredClone(genericStateObjects.panel.panels.cmd.goToNavigationPoint);
                obj.common.states = this.buildCommonStates();
                this.navigationPointObject = obj;
            }
            // a page deleted from the configuration is removed from the stored list by the panel start
            // (`Library.setCommonStates`) - extendObject in writedp only adds entries
            this.library
                .writedp(`panels.${this.panel.name}.cmd.goToNavigationPoint`, c.name, this.navigationPointObject)
                .catch((e: unknown) => {
                    this.log.error(`Cannot write navigation position: ${e instanceof Error ? e.message : String(e)}`);
                });
        }
        this._currentItem = value;
    }
    constructor(config: NavigationConfig) {
        super(config.adapter, `${config.panel.friendlyName}-navigation`);
        this.panel = config.panel;
        // Deep copy: the system nodes (e.g. `///service`) are module-level objects shared by all panels,
        // and init() patches nodes - a panel must never change what another panel reads.
        this.navigationConfig = structuredClone(config.navigationConfig).filter(
            (a): a is NavigationItemConfigNonNull => a != null,
        );
    }

    async init(): Promise<void> {
        this.database = [];
        this.sentPageList = undefined;
        this.pageHeadlines.clear();
        let serviceLeft = '';
        let serviceRight = '';
        let serviceID: number | null = null;

        // Sortiere so, dass "main" zuerst kommt
        this.navigationConfig.sort((a, b) => {
            if (a.name === b.name) {
                return 0;
            }
            if (a.name === mainPageName) {
                return -1;
            }
            if (b.name === mainPageName) {
                return 1;
            }
            return a.name.localeCompare(b.name);
        });

        // Determine the effective start page. Links pointing to "main" must not dangle, so a
        // configuration without such a node falls back to the first regular navigation node.
        const effectiveMain = this.getMainNodeName();
        if (this.mainPage === mainPageName && effectiveMain !== mainPageName) {
            this.mainPage = effectiveMain;
        }

        // Erzeuge Datenbank-Einträge
        for (let a = 0; a < this.navigationConfig.length; a++) {
            const c = this.navigationConfig[a];
            if (!c) {
                continue;
            }

            if (c.left?.single === '///service') {
                serviceRight = c.name;
            }
            if (c.right?.single === '///service') {
                serviceLeft = c.name;
            }
            if (c.name === '///service') {
                if (serviceID !== null) {
                    this.log.warn(`Multiple "///service" nodes detected (at least at indices ${serviceID} and ${a}).`);
                }
                serviceID = a;
            }

            const pageID = this.panel.getPagebyUniqueID(c.page);
            if (pageID !== null) {
                this.database[a] = { page: pageID, left: {}, right: {}, index: a };
            }
        }

        // Service-Knoten patchen
        if (serviceID !== null) {
            const c = this.navigationConfig[serviceID];
            if (c) {
                // Without a node pointing here, fall back to the template default (back to the start
                // page), never to whatever the node object held before.
                c.left = { single: serviceLeft || mainPageName };
                if (serviceRight) {
                    c.right = { single: serviceRight };
                } else {
                    delete c.right;
                }
            }
        }

        // Verknüpfungen auflösen
        for (let a = 0; a < this.database.length; a++) {
            const c = this.navigationConfig[a];
            const i = this.database[a];
            if (!c || !i) {
                continue;
            }

            for (const nk of ['left', 'right'] as const) {
                const r = c[nk];
                if (!r) {
                    continue;
                }

                for (const nk2 of ['single', 'double'] as const) {
                    const r2 = r[nk2];
                    if (!r2) {
                        continue;
                    }

                    if (r2 === screensaverTargetPage) {
                        i[nk][nk2] = SCREENSAVER_NAV_INDEX;
                        continue;
                    }
                    let found = this.navigationConfig.find(entry => entry && entry.name === r2);
                    if (!found && r2 === mainPageName && effectiveMain !== mainPageName) {
                        // Hard coded links to the start page (e.g. the service pages) are
                        // redirected to the node that actually acts as start page.
                        found = this.navigationConfig.find(entry => entry && entry.name === effectiveMain);
                    }
                    if (found) {
                        const idx = this.navigationConfig.indexOf(found);
                        i[nk][nk2] = idx;
                        if (!this.database[idx]) {
                            // the arrow stays: it leads to the system page that names the missing page
                            this.reportMissingTarget(c.name, found.name);
                        }
                    } else {
                        this.log.warn(`Didn't find a navigation node with name "${r2}".`);
                    }
                }
            }
        }

        const db = this.getDatabase();
        const names: string[] = [];
        if (db) {
            for (const p of db) {
                if (p?.page) {
                    names.push(p.page.name);
                }
            }
            const o = await this.adapter.getObjectAsync(`panels.${this.panel.name}`);
            if (!o) {
                this.log.error(`Panel object not found: panels.${this.panel.name}`);
                return;
            }
            if (!o.native) {
                o.native = {};
            }
            o.native.navigationNodes = names;
            await this.adapter.setObject(`panels.${this.panel.name}`, o);
        }
    }

    // -----------------------------------------------------------------------------------------------------------
    // page switches run one after the other

    /** the page switch that is running; what it calls itself belongs to it and does not wait */
    private readonly switchContext = new AsyncLocalStorage<PageSwitch>();
    private runningSwitch: PageSwitch | undefined;
    /** the page switch asked for last, undefined when it is done: nothing to wait for */
    private lastSwitch: PageSwitch | undefined;
    /** ends with the page switch asked for last */
    private switchQueue: Promise<void> = Promise.resolve();
    /** number of the page switch asked for last */
    private switchRequested = 0;
    /** a page that was not shown because a newer switch followed; shown after all if that one shows nothing */
    private skippedPage: { page: Page; nr: number } | undefined;
    /** ends the waiting of the switches in the queue */
    private readonly switchWaits = new Set<() => void>();

    /**
     * Every page switch of the navigation goes through here. They run strictly one after the other: a new one waits
     * until the running one is done (its page is registered, its content sent), otherwise two quick steps overlap in
     * `panel.setActivePage`. A switch that is running calls other switches directly (e.g. the skip of a locked page).
     * A failing switch does not stop the ones behind it.
     *
     * @param label what is asked for, for the log
     * @param run the switch
     * @returns when the switch is done
     */
    private async queuePageSwitch(label: string, run: () => Promise<void>): Promise<void> {
        const own = this.switchContext.getStore();
        if (own && own === this.runningSwitch) {
            // part of the running switch, it would wait for itself
            await run();
            return;
        }
        const current: PageSwitch = { nr: ++this.switchRequested, label };
        const before = this.lastSwitch;
        const previous = this.switchQueue;
        this.lastSwitch = current;
        let done: () => void = () => undefined;
        this.switchQueue = new Promise<void>(resolve => (done = resolve));
        try {
            if (before) {
                const start = Date.now();
                const inTime = await this.waitForPageSwitch(previous);
                if (this.unload) {
                    return;
                }
                // Preliminary diagnosis, deliberately on warn: shows whether and how often page switches collide.
                this.log.warn(
                    `Page switch #${current.nr} (${label}) waited ${Date.now() - start} ms for #${before.nr} (${before.label})${inTime ? '' : ' and goes on without its end'}.`,
                );
            }
            this.runningSwitch = current;
            await this.switchContext.run(current, async () => {
                await run();
                if (this.skippedPage && !this.isSuperseded(current)) {
                    // the last switch showed no page (e.g. no target in this direction): the skipped one is the page now
                    await this.showSkippedPage();
                }
            });
        } finally {
            if (this.runningSwitch === current) {
                this.runningSwitch = undefined;
            }
            if (this.lastSwitch === current) {
                this.lastSwitch = undefined;
            }
            done();
        }
    }

    /**
     * Waits for the end of the page switch before, at most {@link PAGE_SWITCH_MAX_WAIT_MS}.
     *
     * @param previous ends with the page switch before
     * @returns false if the time ran out
     */
    private async waitForPageSwitch(previous: Promise<void>): Promise<boolean> {
        return new Promise<boolean>(resolve => {
            const wait: { timer?: ioBroker.Timeout; release: () => void } = { release: () => undefined };
            const finish = (inTime: boolean): void => {
                this.switchWaits.delete(wait.release);
                if (wait.timer !== undefined) {
                    this.adapter.clearTimeout(wait.timer);
                    wait.timer = undefined;
                }
                resolve(inTime);
            };
            wait.release = (): void => finish(false);
            wait.timer = this.adapter.setTimeout(wait.release, PAGE_SWITCH_MAX_WAIT_MS);
            this.switchWaits.add(wait.release);
            void previous.then(() => finish(true));
        });
    }

    /**
     * @param current a page switch, not given = the running one
     * @returns true if a newer page switch was asked for meanwhile
     */
    private isSuperseded(current: PageSwitch | undefined = this.switchContext.getStore()): boolean {
        return current !== undefined && current.nr < this.switchRequested;
    }

    /** Shows the page a superseded switch left out, if no page was shown since. */
    private async showSkippedPage(): Promise<void> {
        const skipped = this.skippedPage;
        this.skippedPage = undefined;
        if (skipped) {
            await this.panel.setActivePage(skipped.page);
        }
    }

    /**
     * Makes the page of a node the active one. If a newer page switch is already asked for, the page is left out: it
     * is neither registered nor sent, only the position moved on. A node with actions of its own is always shown.
     *
     * @param item the node
     */
    private async activateItem(item: NonNullable<NavigationItem>): Promise<void> {
        const current = this.switchContext.getStore();
        if (current && this.isSuperseded(current) && !this.navigationConfig[item.index]?.optional) {
            // Preliminary diagnosis, deliberately on warn (see queuePageSwitch).
            this.log.warn(
                `Page switch #${current.nr} to "${item.page.name}" skipped, #${this.switchRequested} followed.`,
            );
            this.skippedPage = { page: item.page, nr: current.nr };
            return;
        }
        this.skippedPage = undefined;
        await this.panel.setActivePage(item.page);
        await this.optionalActions(item);
    }

    async setPageByIndex(index: number | undefined, d?: 'left' | 'right'): Promise<void> {
        await this.queuePageSwitch(`node ${this.navigationConfig[index ?? -1]?.name ?? index}`, () =>
            this.switchToIndex(index, d),
        );
    }

    private async switchToIndex(index: number | undefined, d?: 'left' | 'right'): Promise<void> {
        if (index === SCREENSAVER_NAV_INDEX) {
            // the position stays what the screensaver makes of it, also the way back
            this.infityCounter = 0;
            this.skippedPage = undefined;
            await this.panel.activateScreensaver();
            return;
        }
        if (index !== -1 && index !== undefined) {
            const item = this.database[index];
            if (!item && this.navigationConfig[index]) {
                this.infityCounter = 0;
                await this.showNavigationError(index);
                return;
            }
            if (item) {
                if (this.panel.hideCards && item.page.hidden && !d) {
                    // targeted: the position stays on the page shown, the locked page is not entered
                    await this.showSkippedPage();
                    await this.showLockedPage(item.page.name);
                    return;
                }
                // swiping goes on from the skipped page, so the position moves onto it first
                this.currentItem = index;
                if (this.panel.hideCards && item.page.hidden && d) {
                    this.infityCounter++;
                    if (this.infityCounter > 10) {
                        this.log.error(
                            `Infinite loop detected in navigation: hidden - ${item.page.id} - ${item.page.name} - set navigation to main page.`,
                        );
                        await this.setTargetPageByName(this.mainPage);
                        this.infityCounter = 0;
                        return;
                    }
                    // always the simple target (next/prev) of the skipped page, never its long-press target
                    await this.go(d, true);
                    return;
                }
                this.infityCounter = 0;
                await this.activateItem(item);
            }
        }
    }
    getDatabase(): NavigationItem[] {
        return this.database;
    }

    /**
     * A targeted navigation to a locked page (`hidden` while the panel hides pages): the page stays closed,
     * the panel shows the notification "page locked" instead.
     *
     * @param name Name of the locked page.
     */
    private async showLockedPage(name: string): Promise<void> {
        this.log.debug(`Navigation to "${name}" is locked (hidden + hideCards).`);
        const text = this.library.getTranslation(LOCKED_PAGE_TEXT_KEY);
        await this.panel.statesControler.setInternalState(
            `${this.panel.name}/cmd/popupNotificationCustom`,
            JSON.stringify(lockedPageNotification(text, this.panel.info.nspanel.model)),
            false,
        );
    }

    /**
     * Logs a link to a node without page once per origin and target.
     *
     * @param origin Name of the node the link belongs to.
     * @param target Name of the node without page.
     */
    private reportMissingTarget(origin: string, target: string): void {
        const key = `${origin}\u0000${target}`;
        if (this.reportedMissingTargets.has(key)) {
            return;
        }
        this.reportedMissingTargets.add(key);
        this.log.warn(
            `Navigation of page "${origin}": target "${target}" has no page (script page dropped or admin page missing).`,
        );
    }

    /**
     * Shows the system page {@link navigationErrorPageName} for a link to a node without page: it names the
     * missing target and the page the link came from, its back arrow leads to that page. Without the system
     * page (or when the link comes from the system page itself) nothing happens but the warning.
     *
     * @param targetIndex Index of the node without page.
     */
    private async showNavigationError(targetIndex: number): Promise<void> {
        const target = this.navigationConfig[targetIndex]?.name ?? String(targetIndex);
        const errorIndex = this.navigationConfig.findIndex(a => a && a.name === navigationErrorPageName);
        const errorItem = errorIndex === -1 ? undefined : this.database[errorIndex];
        const originIndex = this.currentItem;
        const origin = this.navigationConfig[originIndex]?.name ?? '';
        this.reportMissingTarget(origin, target);
        if (!errorItem) {
            this.log.debug(`Navigation target "${target}" has no page and there is no system page to show it.`);
            return;
        }
        // from the error page itself (e.g. its home without page) the way back stays the one it had
        if (originIndex !== errorIndex && this.database[originIndex]) {
            errorItem.left = { single: originIndex };
            await this.panel.statesControler.setInternalState(
                `${this.panel.name}/info/navigationErrorOrigin`,
                origin,
                false,
            );
        }
        await this.panel.statesControler.setInternalState(
            `${this.panel.name}/info/navigationErrorTarget`,
            target,
            false,
        );
        this.currentItem = errorIndex;
        this.skippedPage = undefined;
        await this.panel.setActivePage(errorItem.page);
    }

    /**
     * @param n name of a navigation target
     * @returns true when {@link setTargetPageByName} finds it: a node of this panel or the screensaver
     */
    hasTarget(n: string): boolean {
        return n === screensaverTargetPage || this.navigationConfig.some(a => a && a.name === n);
    }

    async setTargetPageByName(n: string): Promise<void> {
        await this.queuePageSwitch(`target ${n}`, () => this.switchToName(n));
    }

    private async switchToName(n: string): Promise<void> {
        if (n === screensaverTargetPage) {
            this.skippedPage = undefined;
            await this.panel.activateScreensaver();
            return;
        }
        const index = this.navigationConfig.findIndex(a => a && a.name === n);
        if (index !== -1) {
            await this.setPageByIndex(index);
        } else {
            this.log.warn(`Dont find navigation target for ${n}`);
        }
    }
    setMainPageByName(n: string): void {
        const index = this.navigationConfig.findIndex(a => a && a.name === n);
        if (index !== -1 && this.database[index]) {
            this.mainPage = this.navigationConfig[index].name;
        } else {
            this.log.warn(`Dont find navigation main page for ${n}`);
        }
    }

    buildCommonStates(): Record<string, string> {
        const result: Record<string, string> = {};
        const clone = structuredClone(this.navigationConfig);
        clone.sort((a, b) => {
            const aName = a.name.toLowerCase();
            const bName = b.name.toLowerCase();
            if (!(bName.startsWith('///') && aName.startsWith('///'))) {
                if (bName.startsWith('///')) {
                    return -1;
                }
                if (aName.startsWith('///')) {
                    return 1;
                }
            }
            if (aName > bName) {
                return 1;
            }
            if (aName < bName) {
                return -1;
            }
            return 0;
        });
        for (const n of clone) {
            if (n) {
                result[n.name] = n.name;
            }
        }
        return result;
    }
    goLeft(short: boolean): void {
        void this.go('left', short);
    }
    goRight(short: boolean): void {
        void this.go('right', short);
    }

    /**
     * A step in a direction. The target is read when the step is at the turn: two quick steps lead two nodes on.
     *
     * @param d direction
     * @param single the simple target also when there is one for the long press
     * @returns when the page switch is done
     */
    private async go(d: 'left' | 'right', single: boolean = false): Promise<void> {
        try {
            await this.queuePageSwitch(`${single ? 'step' : 'long step'} ${d}`, () => this.step(d, single));
        } catch (e) {
            this.log.error(`Navigation ${d} failed: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    private async step(d: 'left' | 'right', single: boolean): Promise<void> {
        const i = this.database[this.currentItem];
        if (!i) {
            this.log.warn(`No navigation item found for current index ${this.currentItem}`);
            return;
        }
        if (!i[d]) {
            this.log.debug(`No navigation direction ${d} found for current index ${this.currentItem}`);
            return;
        }
        // longpress
        if (i[d].double !== undefined && i[d].single !== undefined && !single) {
            const index = i[d].double;
            await this.setPageByIndex(index, d);
            // erster Klick und check obs ein Ziel für den 1. und 2. Klick gibt.
        } else {
            // shortpress
            if (i[d].single !== undefined) {
                const index = i[d].single;
                await this.setPageByIndex(index, d);
                this.log.debug(`Navigation single click with target ${i[d].single} done.`);
                return;
            } else if (i[d].double !== undefined) {
                const index = i[d].double;
                await this.setPageByIndex(index, d);
                this.log.debug(`Navigation single click (use double target) with target ${i[d].double} done.`);
                return;
            }
            this.log.debug('Navigation single click - failed.');
        }
    }

    async optionalActions(item: NavigationItem): Promise<void> {
        if (!item) {
            return;
        }
        const nItem = this.navigationConfig[item.index];
        if (!nItem) {
            return;
        }
        if (nItem.optional === 'notifications') {
            if (this.panel.controller.systemNotification.getCount() !== 0) {
                await this.panel.statesControler.setInternalState(
                    `${this.panel.name}/cmd/NotificationNext`,
                    true,
                    false,
                );
            }
        }
    }

    /**
     * Icon and color field of a direction with a double target. The NSPanel shows only this one; a knob gets the single
     * target in front of it when there are both, it switches between them with a double click.
     *
     * @param single the single target, undefined when there is none
     * @param double icon and color of the double target
     * @param arrow icon and color of a direction with the single target only
     * @returns the two fields
     */
    private doubleTarget(
        single: number | undefined,
        double: { icon: string; color: RGB },
        arrow: { icon: string; color: RGB },
    ): { icon: string; color: string } {
        const icon = Icons.GetIcon(double.icon);
        const color = Color.rgb_dec565(double.color);
        if (single === undefined || !isKnobModel(this.panel?.info?.nspanel?.model)) {
            return { icon, color: String(color) };
        }
        const first = Icons.GetIcon(single === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : arrow.icon);
        return {
            icon: knobNavigationPair(first, icon),
            color: knobNavigationPair(Color.rgb_dec565(arrow.color), color),
        };
    }

    /**
     * The navigation fields of a page: per direction type, id, icon, color and two empty fields.
     *
     * @param side only this direction, not given = both
     * @param index node of the navigation, not given = the node the navigation stands on
     * @returns the fields, joined with `~`
     */
    buildNavigationString(side?: 'left' | 'right', index: number = this.currentItem): string {
        const item = this.database[index];
        if (!item) {
            return '';
        }
        let navigationString = '';
        if (!side || side === 'left') {
            if (item.left.single !== undefined && item.left.double === undefined) {
                navigationString = getPayloadRemoveTilde(
                    'button',
                    'bSubPrev',
                    item.left.single === SCREENSAVER_NAV_INDEX
                        ? Icons.GetIcon(SCREENSAVER_NAV_ICON)
                        : item.left.double === undefined
                          ? Icons.GetIcon('arrow-left-bold')
                          : Icons.GetIcon('arrow-top-left-bold-outline'),
                    item.left.double === undefined
                        ? String(Color.rgb_dec565(Color.navLeft as RGB))
                        : String(Color.rgb_dec565(Color.navDownLeft as RGB)),
                    '',
                    '',
                );
            } else if (item.left.double !== undefined) {
                const double = {
                    icon: item.left.double === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : 'arrow-up-bold',
                    color: Color.navParent as RGB,
                };
                const { icon, color } = this.doubleTarget(item.left.single, double, {
                    icon: 'arrow-left-bold',
                    color: Color.navLeft as RGB,
                });
                navigationString = getPayloadRemoveTilde('button', 'bUp', icon, color, '', '');
            } else {
                navigationString = getPayload('', '', '', '', '', '');
            }
        }
        let navigationString2 = '';
        //Right icon
        if (!side || side === 'right') {
            if (item.right.single !== undefined && item.right.double === undefined) {
                navigationString2 = getPayloadRemoveTilde(
                    'button',
                    'bSubNext',
                    item.right.single === SCREENSAVER_NAV_INDEX
                        ? Icons.GetIcon(SCREENSAVER_NAV_ICON)
                        : item.right.double === undefined
                          ? Icons.GetIcon('arrow-right-bold')
                          : Icons.GetIcon('arrow-top-right-bold-outline'),
                    item.right.double === undefined
                        ? String(Color.rgb_dec565(Color.navRight as RGB))
                        : String(Color.rgb_dec565(Color.navDownRight as RGB)),
                    '',
                    '',
                );
            } else if (item.right.double !== undefined) {
                const double = {
                    icon: item.right.double === SCREENSAVER_NAV_INDEX ? SCREENSAVER_NAV_ICON : 'home',
                    color: Color.navHome as RGB,
                };
                const { icon, color } = this.doubleTarget(item.right.single, double, {
                    icon: 'arrow-right-bold',
                    color: Color.navRight as RGB,
                });
                navigationString2 = getPayloadRemoveTilde('button', 'bHome', icon, color, '', '');
            } else {
                navigationString2 = getPayload('', '', '', '', '', '');
            }
        }
        if (side === 'left') {
            return navigationString;
        } else if (side === 'right') {
            return navigationString2;
        }
        return getPayload(navigationString, navigationString2);
    }

    resetPosition(force: boolean = false): void {
        if (!force && this.adapter.config.rememberLastSite === true) {
            return;
        }
        const index = this.navigationConfig.findIndex(a => a && a.name === this.mainPage);
        if (index !== -1 && this.database[index]) {
            this.currentItem = index;
        }
    }
    getCurrentMainPoint(): string {
        const index = this.navigationConfig.findIndex(a => a && a.name === this.mainPage);
        if (index === -1) {
            return this.getMainNodeName();
        }
        const item = this.navigationConfig[index];
        return item ? item.name : this.getMainNodeName();
    }

    /**
     * @returns name and page of the node that acts as start page, undefined when it has no page
     */
    getMainNode(): { name: string; page: Page } | undefined {
        const name = this.getMainNodeName();
        const page = this.database[this.navigationConfig.findIndex(a => a.name === name)]?.page;
        return page ? { name, page } : undefined;
    }

    /**
     * Shows a page and moves the position onto its node, so its arrows lead on from there. A page without a node of its
     * own (generated below another page) is only shown.
     *
     * @param page the page
     */
    async showPage(page: Page): Promise<void> {
        await this.queuePageSwitch(`page ${page.name}`, async () => {
            const index = this.database.findIndex(item => item?.page === page);
            if (index !== -1) {
                this.currentItem = index;
            }
            this.skippedPage = undefined;
            await this.panel.setActivePage(page);
        });
    }

    /**
     * Name of the node that acts as start page.
     *
     * Prefers the node named {@link mainPageName}; if the configuration has none, the first
     * regular (non service) node is used so that links to the start page stay resolvable.
     *
     * @returns Name of the start page node.
     */
    private getMainNodeName(): string {
        if (this.navigationConfig.some(a => a && a.name === mainPageName)) {
            return mainPageName;
        }
        const first = this.navigationConfig.find(a => a && !a.name.startsWith('///'));
        return first ? first.name : mainPageName;
    }
    getCurrentMainPage(): Page | undefined {
        const index = this.navigationConfig.findIndex(a => a && a.name === this.mainPage);
        if (index === -1 || this.database[index] == null) {
            if (this.database[0]?.page == null) {
                return undefined;
            }
            return this.database[0]?.page;
        }
        return this.database[index]?.page;
    }
    getCurrentPage(): Page | undefined {
        const page = this.database[this.currentItem];
        if (page == null) {
            const index = this.database.findIndex(a => a && a.page !== null);
            if (index === -1) {
                this.log.error('No valid page found in navigation database.');
                return undefined;
            }
            return this.database[index]!.page;
        }
        return page.page;
    }

    async setCurrentPage(): Promise<void> {
        let page = this.database[this.currentItem];
        if (page == null) {
            const index = this.database.findIndex(a => a && a.page !== null);
            if (index === -1) {
                this.log.error('No valid page found in navigation database.');
                return;
            }
            page = this.database[index];
        }
        if (page) {
            await this.setPageByIndex(page.index);
        }
    }
    // -----------------------------------------------------------------------------------------------------------
    // panel model `knob`: the pages of the level as a list (`pageList`), the knob pages through it itself

    private get isKnob(): boolean {
        return isKnobModel(this.panel?.info?.nspanel?.model);
    }

    /**
     * The level of a node: all nodes reached from it with the simple targets (next / prev) alone. Forwards until there
     * is no target, the screensaver, a node without page or a node already taken, then from the first one backwards
     * with the same ends.
     *
     * @param start node to start from, it has a page
     * @returns the nodes in paging order, a ring from the start page on
     */
    private collectLevel(start: number): number[] {
        const level = [start];
        const walk = (from: number, d: 'left' | 'right'): number | undefined => {
            const target = this.database[from]?.[d].single;
            return target === undefined ||
                target === SCREENSAVER_NAV_INDEX ||
                !this.database[target] ||
                level.includes(target)
                ? undefined
                : target;
        };
        for (let next = walk(start, 'right'); next !== undefined; next = walk(next, 'right')) {
            level.push(next);
        }
        for (let prev = walk(level[0], 'left'); prev !== undefined; prev = walk(level[0], 'left')) {
            level.unshift(prev);
        }
        if (level.length > 1 && this.isRing(level)) {
            // a ring has no first page: it starts with the start page or, without it, with its first node, so the
            // list is the same wherever the ring was entered
            const main = this.navigationConfig.findIndex(a => a && a.name === this.mainPage);
            const first = level.includes(main) ? level.indexOf(main) : level.indexOf(Math.min(...level));
            return [...level.slice(first), ...level.slice(0, first)];
        }
        return level;
    }

    /**
     * @param level nodes of a level in paging order
     * @returns true when the level closes: next of the last one is the first one and prev of the first one the last one
     */
    private isRing(level: readonly number[]): boolean {
        const first = level[0];
        const last = level[level.length - 1];
        return this.database[last]?.right.single === first && this.database[first]?.left.single === last;
    }

    /**
     * The targets of a direction, by the rule of {@link go}: the first assignment is the simple target or, without
     * one, the double one; a second assignment exists only with both.
     *
     * @param index node
     * @param d direction
     * @returns the nodes, undefined without a target
     */
    private targetsOf(index: number, d: 'left' | 'right'): { first: number; second?: number } | undefined {
        const links = this.database[index]?.[d];
        if (!links) {
            return undefined;
        }
        if (links.single !== undefined) {
            return links.double !== undefined ? { first: links.single, second: links.double } : { first: links.single };
        }
        return links.double !== undefined ? { first: links.double } : undefined;
    }

    /**
     * @param nodes nodes of the level that become entries
     * @param level all nodes of the level
     * @returns the targets of these nodes outside the level, every node once, in the order they are met
     */
    private extraNodesOf(nodes: readonly number[], level: ReadonlySet<number>): number[] {
        const extra: number[] = [];
        for (const node of nodes) {
            for (const d of ['left', 'right'] as const) {
                const targets = this.targetsOf(node, d);
                for (const target of targets ? [targets.first, targets.second] : []) {
                    if (target !== undefined && !level.has(target) && !extra.includes(target)) {
                        extra.push(target);
                    }
                }
            }
        }
        return extra;
    }

    /**
     * The entries of a level: its nodes in paging order, behind them the targets outside of it. More than
     * {@link KNOB_PAGE_LIST_MAX_ENTRIES} is a configuration error: it is reported once and the list is cut there.
     *
     * @param level all nodes of the level in paging order
     * @param current node the navigation stands on
     * @returns the nodes that become entries and how many of them are nodes of the level
     */
    private entryNodesOf(level: readonly number[], current: number): { nodes: number[]; level: number } {
        const nodes = [...level, ...this.extraNodesOf(level, new Set(level))];
        if (nodes.length > KNOB_PAGE_LIST_MAX_ENTRIES && !this.pageListCutReported) {
            this.pageListCutReported = true;
            this.log.error(
                `Panel "${this.panel.friendlyName}": the level of page "${this.navigationConfig[current]?.name}" has ${level.length} pages (${nodes.length} with the targets outside of it), a knob takes at most ${KNOB_PAGE_LIST_MAX_ENTRIES}. Split the level, the pages beyond the limit are cut off.`,
            );
        }
        return {
            nodes: nodes.slice(0, KNOB_PAGE_LIST_MAX_ENTRIES),
            level: Math.min(level.length, KNOB_PAGE_LIST_MAX_ENTRIES),
        };
    }

    /**
     * @param page a page
     * @returns the flags of its entry in the page list
     */
    private pageFlags(page: Page): number {
        return (
            (this.panel.hideCards && page.hidden ? KNOB_PAGE_FLAGS.locked : 0) |
            (page.knobPagesItself() ? KNOB_PAGE_FLAGS.pagesItself : 0)
        );
    }

    /**
     * @param index node of the navigation or {@link SCREENSAVER_NAV_INDEX}
     * @returns headline, page type and flags of its entry; a node without page is the system page that names it
     */
    private pageEntryOf(index: number): KnobPageEntry {
        if (index === SCREENSAVER_NAV_INDEX) {
            return { headline: '', type: KNOB_PAGE_LIST_SCREENSAVER, flags: 0 };
        }
        const page =
            this.database[index]?.page ??
            this.database[this.navigationConfig.findIndex(a => a && a.name === navigationErrorPageName)]?.page;
        if (!page) {
            return { headline: this.navigationConfig[index]?.name ?? '', type: '', flags: 0 };
        }
        return {
            headline: this.pageHeadlines.get(page)?.text ?? '',
            type: page.getKnobPageType(),
            flags: this.pageFlags(page),
        };
    }

    /**
     * @param index node of the level
     * @param d direction
     * @param entryOf number of the entry of a node, undefined for a node that is no entry
     * @returns the field of this direction: targets, icons and colors as the page shows them
     */
    private pageSideOf(
        index: number,
        d: 'left' | 'right',
        entryOf: (node: number) => number | undefined,
    ): KnobPageSide | undefined {
        const targets = this.targetsOf(index, d);
        if (
            !targets ||
            (entryOf(targets.first) === undefined &&
                (targets.second === undefined || entryOf(targets.second) === undefined))
        ) {
            // no target, or only targets cut off the list
            return undefined;
        }
        const fields = this.buildNavigationString(d, index).split('~');
        const icons = parseKnobNavigationPair(fields[2] ?? '');
        const colors = parseKnobNavigationPair(fields[3] ?? '');
        const first: KnobPageTarget = { entry: entryOf(targets.first), icon: icons.first, color: colors.first };
        if (targets.second === undefined) {
            return { first };
        }
        return {
            first,
            second: {
                entry: entryOf(targets.second),
                icon: icons.second ?? icons.first,
                color: colors.second ?? colors.first,
            },
        };
    }

    /**
     * @param list nodes of the entries and of the level
     * @param list.nodes nodes of the entries
     * @param list.levelNodes all nodes of the level
     * @param current node the navigation stands on
     * @param otherwise position when `current` is no node of the level and no entry
     * @returns the entry of `current`; a page of the level that is cut off has none, that is the number of entries
     */
    private static pagePosition(
        list: { nodes: readonly number[]; levelNodes: readonly number[] },
        current: number,
        otherwise: number,
    ): number {
        const entry = list.nodes.indexOf(current);
        if (entry !== -1) {
            return entry;
        }
        return list.levelNodes.includes(current) ? list.nodes.length : otherwise;
    }

    /**
     * @param levelNodes all nodes of the level in paging order
     * @param current node the navigation stands on
     * @param otherwise entry to name when `current` is none
     * @returns the list
     */
    private buildPageList(levelNodes: readonly number[], current: number, otherwise: number = 0): NavigationPageList {
        const { nodes, level } = this.entryNodesOf(levelNodes, current);
        const entryOf = (node: number): number | undefined => {
            const entry = nodes.indexOf(node);
            return entry === -1 ? undefined : entry;
        };
        const entries = nodes.map((node, entry): KnobPageEntry => {
            const base = this.pageEntryOf(node);
            if (entry >= level) {
                // an extra entry: from there the knob goes on with the list of the new level
                return base;
            }
            const left = this.pageSideOf(node, 'left', entryOf);
            const right = this.pageSideOf(node, 'right', entryOf);
            return { ...base, ...(left ? { left } : {}), ...(right ? { right } : {}) };
        });
        return {
            position: Navigation.pagePosition({ nodes, levelNodes }, current, otherwise),
            level,
            ring: this.isRing(nodes.slice(0, level)),
            entries,
            nodes,
            levelNodes: [...levelNodes],
        };
    }

    /**
     * Panel model `knob`: headline and page type of all pages of the level the navigation stands on, with the targets
     * of both directions and both assignments. Level = all nodes reached from the current page with next / prev alone;
     * targets outside of it (page above, start page, screensaver) follow as extra entries. The headlines are the ones
     * the adapter knows ({@link readPageHeadlines}, {@link onHeadlineShown}), no page is shown for it.
     *
     * @returns the list, undefined while the navigation stands on a node without page
     */
    getHeadlinesAndTypes(): NavigationPageList | undefined {
        const current = this.currentItem;
        if (!this.database[current]) {
            return undefined;
        }
        return this.buildPageList(this.collectLevel(current), current);
    }

    /**
     * @param list a list
     * @returns its entries as one text: two lists with the same text have the same content
     */
    private static pageListContent(list: NavigationPageList): string {
        return [list.level, list.ring ? 1 : 0, ...list.entries.map(entry => knobPageEntryFields(entry).join('~'))].join(
            '~',
        );
    }

    /**
     * Sends a page list to the knob, every part as a message of its own.
     *
     * @param list the list
     * @param generation its generation
     */
    private sendPageList(list: NavigationPageList, generation: number): void {
        this.sentPageList = { ...list, generation, content: Navigation.pageListContent(list) };
        const payloads = knobPageListPayloads({ ...list, generation });
        this.log.debug(
            `Page list ${generation}: ${list.entries.length} entries (${list.level} of the level) in ${payloads.length} message(s), position ${list.position}.`,
        );
        for (const payload of payloads) {
            this.panel.panelSend.addMessage(payload, false);
        }
    }

    /**
     * Sends the list of the level the navigation stands on, with a new generation.
     *
     * @returns the list, undefined when there is none
     */
    private sendNewPageList(): SentPageList | undefined {
        const list = this.getHeadlinesAndTypes();
        if (!list) {
            return undefined;
        }
        this.pageListGeneration =
            this.pageListGeneration >= KNOB_PAGE_LIST_MAX_GENERATION ? 1 : this.pageListGeneration + 1;
        this.sendPageList(list, this.pageListGeneration);
        return this.sentPageList;
    }

    /**
     * The list the knob has, built again with what the adapter knows now.
     *
     * @param sent the list sent last
     * @returns the same level and the same entries with their present content
     */
    private rebuildPageList(sent: SentPageList): NavigationPageList {
        return this.buildPageList(sent.levelNodes, this.currentItem, sent.position);
    }

    /**
     * Something an entry shows may have changed (headline, lock, flags, a target): when the list the knob has differs
     * from what the adapter knows now, it goes out again with a new generation. Nothing happens before the first list.
     */
    refreshPageList(): void {
        const sent = this.sentPageList;
        if (!this.isKnob || !sent) {
            return;
        }
        const list = this.rebuildPageList(sent);
        if (Navigation.pageListContent(list) === sent.content) {
            return;
        }
        this.pageListGeneration =
            this.pageListGeneration >= KNOB_PAGE_LIST_MAX_GENERATION ? 1 : this.pageListGeneration + 1;
        this.sendPageList(list, this.pageListGeneration);
    }

    /**
     * Panel model `knob`: field 2 of the `pageType` of a card. A page that is the page of the node the navigation
     * stands on gets generation and entry of the page list; when the node is not in the level of the list sent last
     * (another level, the first page after a start), the list of its level goes out first. Every other page (generated
     * below another page, shown without its node) gets no field and no list.
     *
     * @param page the page whose `pageType` is sent
     * @returns `<generation>?<position>`, empty for a page without an entry and for every other panel model
     */
    knobPageTypeField(page: Page): string {
        if (!this.isKnob || this.database[this.currentItem]?.page !== page) {
            return '';
        }
        let sent = this.sentPageList;
        // a page of the level that is cut off the list brings no new list: it would be the same one again
        if (sent && sent.levelNodes.includes(this.currentItem)) {
            this.refreshPageList();
            sent = this.sentPageList;
        } else {
            sent = this.sendNewPageList();
        }
        if (!sent) {
            return '';
        }
        const position = sent.nodes.indexOf(this.currentItem);
        return position === -1 || position >= sent.level ? '' : knobPageTypePosition(sent.generation, position);
    }

    /**
     * The knob asks for the list (`event,pageList,<generation>`), or it named a generation it does not have: the list
     * sent last goes out again, with the entry the navigation stands on now. Without one the list of the level is sent.
     */
    resendPageList(): void {
        if (!this.isKnob) {
            return;
        }
        const sent = this.sentPageList;
        if (!sent) {
            this.sendNewPageList();
            return;
        }
        const position = Navigation.pagePosition(sent, this.currentItem, sent.position);
        this.sendPageList({ ...sent, position }, sent.generation);
    }

    /**
     * The knob asks for a page of its list (`event,pageGo,<generation>,<position>`): the navigation jumps to the node
     * of the entry, no page between is shown. With another generation than the one of the list sent last, or an entry
     * beyond it, the navigation stays where it is and the list goes out again.
     *
     * @param go the event, undefined for invalid fields
     */
    async onPageGo(go: KnobPageGo | undefined): Promise<void> {
        if (!this.isKnob) {
            return;
        }
        const sent = this.sentPageList;
        const node = go && sent && go.generation === sent.generation ? sent.nodes[go.position] : undefined;
        if (node === undefined) {
            this.log.debug(
                `pageGo ${go ? `${go.generation}/${go.position}` : '(invalid)'} does not fit page list ${sent?.generation ?? 'none'} - send the list again.`,
            );
            this.resendPageList();
            return;
        }
        await this.setPageByIndex(node);
    }

    /**
     * A page sends its content with this headline (panel model `knob`). The list goes out again at once when the flags of
     * its entry changed, or a headline that is no state (text of another device, translation). The value of a state is
     * only kept: the entry follows with the next reading ({@link HEADLINE_READ_INTERVAL}).
     *
     * @param page the page
     * @param headline its headline as shown, before it is shortened for the title line
     */
    onHeadlineShown(page: Page, headline: string | undefined): void {
        if (!this.isKnob) {
            return;
        }
        const text = cutKnobPageHeadline(headline);
        const flags = this.pageFlags(page);
        const known = this.pageHeadlines.get(page);
        // never read = it may be a state
        if (known && (known.fromState || known.read === undefined)) {
            known.shown = text;
            if (known.flags !== flags) {
                known.flags = flags;
                this.refreshPageList();
            }
            return;
        }
        if (known && known.text === text && known.flags === flags) {
            return;
        }
        this.pageHeadlines.set(page, {
            text,
            shown: undefined,
            read: known?.read,
            fromState: known?.fromState ?? false,
            flags,
        });
        this.refreshPageList();
    }

    /**
     * Reads the headlines of the pages of the navigation without showing them. A headline a page has shown since stays
     * until its data item says something new.
     *
     * @param onlyStates only the headlines that come from a state
     */
    async readPageHeadlines(onlyStates: boolean = false): Promise<void> {
        for (const item of [...this.database]) {
            const page = item?.page;
            const known = page ? this.pageHeadlines.get(page) : undefined;
            if (!page || (onlyStates && known && known.read !== undefined && !known.fromState)) {
                continue;
            }
            let read: { text: string; fromState: boolean };
            try {
                read = await page.readListHeadline();
            } catch (e: unknown) {
                this.log.debug(`Cannot read the headline of page "${page.name}": ${String(e)}`);
                continue;
            }
            if (known && known.read === undefined) {
                // the page has shown its headline already: that one stays until the data item says something new
                known.text = known.shown ?? known.text;
                known.shown = undefined;
                known.read = read.text;
                known.fromState = read.fromState;
            } else if (!known || known.read !== read.text) {
                this.pageHeadlines.set(page, {
                    text: cutKnobPageHeadline(read.text),
                    shown: undefined,
                    read: read.text,
                    fromState: read.fromState,
                    flags: this.pageFlags(page),
                });
            } else {
                known.text = known.shown ?? known.text;
                known.shown = undefined;
                known.fromState = read.fromState;
            }
        }
    }

    /**
     * Start of a knob: it has no page list any more. Reads the headlines of all pages, so the first `pageType` can send
     * the list, and from now on the ones from a state every {@link HEADLINE_READ_INTERVAL}. Nothing for any other
     * panel model.
     */
    async preparePageList(): Promise<void> {
        if (!this.isKnob) {
            return;
        }
        this.sentPageList = undefined;
        await this.readPageHeadlines();
        if (this.headlineInterval === undefined && !this.unload && !this.adapter.unload) {
            this.headlineInterval = this.adapter.setInterval(() => {
                void this.readPageHeadlines(true).then(() => this.refreshPageList());
            }, HEADLINE_READ_INTERVAL);
        }
    }

    async delete(): Promise<void> {
        await super.delete();
        // page switches that wait go on and do nothing
        for (const release of [...this.switchWaits]) {
            release();
        }
        this.skippedPage = undefined;
        if (this.headlineInterval !== undefined) {
            this.adapter.clearInterval(this.headlineInterval);
            this.headlineInterval = undefined;
        }
        this.pageHeadlines.clear();
        this.sentPageList = undefined;
        this.navigationConfig = [];
        this.database = [];
        this.panel = {} as Panel;
    }
}
