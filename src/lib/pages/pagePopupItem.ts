import type { PageInterface } from '../classes/PageInterface';
import { Page } from '../classes/Page';
import { isKnobModel } from '../types/knob';
import type * as pages from '../types/pages';
import type * as types from '../types/types';
import { isPopupPageItemType } from '../types/adminShareConfig';
import type { PageItem } from './pageItem';
import { PagePopup } from './pagePopup';
import { itemPopup } from './popup-page';

/**
 * Page type `popupPage`: the light or the timer popup of one item as a page. The adapter opens the popup itself, like the
 * long press of an indicator does. From then on everything works as with every popup: the panel asks for the content
 * (`pageOpenDetail`, the page sleeps below the popup) and the item draws every change itself.
 *
 * - X (`bExit`) leads to the page shown before ({@link Panel.leavePopupPage}), there is no navigation.
 * - The HMI presses X itself when its timeout is over. That could not be told from a press, so the adapter switches the
 *   timeout of the HMI off and counts itself: every event of the user starts the time again, a running timer holds it, in
 *   the end the screensaver is shown. A knob tells its timeout (`sleepReached`), there nothing is counted.
 */
export class PagePopupItem extends Page {
    items: pages.PageBase['items'];
    /** the page X leads to, undefined = the start page */
    private previousPage: Page | undefined;
    /** the popup on the display, '' = none yet */
    private popup = '';
    private idleTimer: ioBroker.Timeout | undefined;
    /** seconds of the running count, 0 = nothing is counted */
    private idleSeconds = 0;
    /** the timer of the item runs: nothing is counted until it stands still */
    private timerRuns = false;

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        if (options.config?.card !== 'popupPage') {
            throw new Error('Missing config!');
        }
        this.config = options.config;
        this.minUpdateInterval = 1000;
    }

    async init(): Promise<void> {
        const config = structuredClone(this.config);
        if (config?.card !== 'popupPage') {
            throw new Error('PagePopupItem: invalid configuration');
        }
        const items: Partial<pages.popupPageDataItems> = await this.basePanel.statesControler.createDataItems(
            config,
            this,
        );
        this.items = { card: 'popupPage', data: items.data ?? {} };
        await super.init();
    }

    private get isKnob(): boolean {
        return isKnobModel(this.basePanel.info?.nspanel?.model);
    }

    /** the page X leads to, undefined = the start page */
    get backPage(): Page | undefined {
        return this.previousPage;
    }

    /**
     * Remembers the page shown before. Only a normal page counts: behind another page of this type stands the one it
     * would lead to, after a notification the one below it. The screensaver and a start leave nothing behind.
     *
     * @param p the page shown before
     */
    setLastPage(p: Page | undefined): void {
        if (p === this) {
            return;
        }
        if (p instanceof PagePopup) {
            // back from a notification on top of this page - otherwise the page the notification lay on
            if (!this.previousPage) {
                const below = p.getLastPage();
                if (below && below !== this && !(below instanceof PagePopup)) {
                    this.setLastPage(below);
                }
            }
            return;
        }
        this.previousPage = p instanceof PagePopupItem ? p.previousPage : p?.isScreensaver ? undefined : p;
        if (this.previousPage === this) {
            this.previousPage = undefined;
        }
    }

    /** The page is left for good, not for a notification: the next visit has its own way back. */
    forgetBackPage(): void {
        this.previousPage = undefined;
    }

    /**
     * @param id id of a `bExit` event
     * @returns true for X of the popup of this page, false for a popup on top of it (the scenes of a lamp)
     */
    isOwnPopup(id: string): boolean {
        // popupLight2 tells its events as popupLight
        return id === this.popup || (this.popup === 'popupLight2' && id === 'popupLight');
    }

    /**
     * The popup is opened with its content ({@link update}), `pageType~popupPage` does not exist.
     *
     * @param _force see {@link Page.sendType}
     */
    sendType(_force?: boolean): void {}

    /**
     * Nothing to do: the item handles its events ({@link Page.onPopupRequest}), and the press that led here ends with this
     * call, too.
     *
     * @param _event the event
     */
    async onButtonEvent(_event: types.IncomingEvent): Promise<void> {}

    /** Opens the popup on the display. */
    public async update(): Promise<void> {
        if (!this.visibility || this.unload || this.adapter.unload) {
            return;
        }
        const item = this.pageItems?.[0];
        const payload = item ? await item.getPageItemPayload(true) : '';
        const title = this.items?.card === 'popupPage' ? await this.items.data.headline?.getString() : undefined;
        const popup = itemPopup(payload, item?.id ?? '', title || undefined);
        if (!this.visibility) {
            return;
        }
        if (!popup || !isPopupPageItemType(popup.type)) {
            this.log.error(`Page ${this.name}: the item has neither a light nor a timer popup - nothing shown.`);
            return;
        }
        this.popup = popup.popup;
        // the same message again after a popup on top of it, and the next page needs its pageType
        this.resetLastMessage();
        this.basePanel.lastCard = '';
        this.basePanel.lastTypePage = this;
        this.sendToPanel(popup.payload, false);
    }

    protected async onVisibilityChange(val: boolean): Promise<void> {
        if (!val) {
            this.stopIdle();
            this.timerRuns = false;
            await super.onVisibilityChange(false);
            return;
        }
        if (!this.pageItems || this.pageItems.length === 0) {
            this.pageItems = await this.createPageItems(this.pageItemConfig?.slice(0, 1));
        }
        await this.update();
        if (!this.isKnob && (this.alwaysOn === 'action' || this.alwaysOn === 'ignore')) {
            // these two send no timeout now: the one of the page before must not press X
            this.basePanel.sendScreensaverTimeout(this.alwaysOn === 'ignore' ? this.basePanel.timeout : 0, this);
        }
    }

    /** The item draws its popup itself; before the panel asked for it there is nothing to draw. */
    protected async onStateTrigger(): Promise<void> {
        return Promise.resolve();
    }

    goLeft(_short: boolean): void {
        void this.basePanel.leavePopupPage(this);
    }

    /**
     * There is no next page, only the long press of a hardware button (home) leads to the start page.
     *
     * @param short short press
     */
    goRight(short: boolean): void {
        if (!short) {
            void this.basePanel.navigation.setTargetPageByName(this.basePanel.navigation.getCurrentMainPoint());
        }
    }

    /**
     * Counts the time until the screensaver in place of the HMI.
     *
     * @param seconds seconds without an event of the user, 0 = never
     */
    startIdle(seconds: number): void {
        this.stopIdle();
        this.idleSeconds = seconds;
        if (seconds <= 0 || this.timerRuns || this.unload || this.adapter.unload) {
            return;
        }
        this.idleTimer = this.adapter.setTimeout(() => {
            this.idleTimer = undefined;
            if (this.visibility && !this.unload && !this.adapter.unload && this.basePanel.getActivePage() === this) {
                void this.basePanel.showScreensaverNow();
            }
        }, seconds * 1000);
    }

    /** An event of the user: the time starts again, also in place of the short one after a start. */
    onUserInput(): void {
        if (this.idleSeconds > 0) {
            this.startIdle(this.basePanel.timeout);
        }
    }

    private stopIdle(): void {
        if (this.idleTimer) {
            this.adapter.clearTimeout(this.idleTimer);
            this.idleTimer = undefined;
        }
        this.idleSeconds = 0;
    }

    /**
     * A running timer keeps the page on the display, the time until the screensaver starts when it stands still.
     *
     * @param item the item
     * @param on true while it runs
     */
    setTimerTick(item: PageItem, on: boolean): void {
        super.setTimerTick(item, on);
        if (on === this.timerRuns) {
            return;
        }
        this.timerRuns = on;
        const seconds = this.idleSeconds;
        if (on) {
            this.stopIdle();
            this.idleSeconds = seconds;
        } else if (seconds > 0) {
            this.startIdle(this.basePanel.timeout);
        }
    }

    async delete(): Promise<void> {
        this.stopIdle();
        await super.delete();
    }
}
