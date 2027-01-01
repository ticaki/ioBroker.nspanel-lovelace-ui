import type { Panel } from '../controller/panel';
import { BaseClass, type AdapterClassDefinition } from '../controller/library';
import { Color, type RGB } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import type { Page } from './Page';
import { getPayload, getPayloadRemoveTilde } from '../const/tools';
import { genericStateObjects } from '../const/definition';
import { mainPageName } from '../const/default-pages';
import { navigationErrorPageName, screensaverTargetPage } from '../types/adminShareConfig';
import { isKnobModel, knobNavigationPair } from '../types/knob';
import { LOCKED_PAGE_TEXT_KEY, lockedPageNotification } from './navigation-locked';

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

    async setPageByIndex(index: number | undefined, d?: 'left' | 'right'): Promise<void> {
        if (index === SCREENSAVER_NAV_INDEX) {
            // the position stays what the screensaver makes of it, also the way back
            this.infityCounter = 0;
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
                    this.go(d, true);
                    return;
                }
                this.infityCounter = 0;
                await this.panel.setActivePage(item.page);
                await this.optionalActions(item);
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
        if (n === screensaverTargetPage) {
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
        this.go('left', short);
    }
    goRight(short: boolean): void {
        this.go('right', short);
    }
    private go(d: 'left' | 'right', single: boolean = false): void {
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
            void this.setPageByIndex(index, d);
            // erster Klick und check obs ein Ziel für den 1. und 2. Klick gibt.
        } else {
            // shortpress
            if (i[d].single !== undefined) {
                const index = i[d].single;
                void this.setPageByIndex(index, d);
                this.log.debug(`Navigation single click with target ${i[d].single} done.`);
                return;
            } else if (i[d].double !== undefined) {
                const index = i[d].double;
                void this.setPageByIndex(index, d);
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

    buildNavigationString(side?: 'left' | 'right'): string {
        const item = this.database[this.currentItem];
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
        const index = this.database.findIndex(item => item?.page === page);
        if (index !== -1) {
            this.currentItem = index;
        }
        await this.panel.setActivePage(page);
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
    async delete(): Promise<void> {
        await super.delete();
        this.navigationConfig = [];
        this.database = [];
        this.panel = {} as Panel;
    }
}
