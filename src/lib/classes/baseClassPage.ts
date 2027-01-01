import type { PageInterface } from './PageInterface';
import type { PageItem } from '../pages/pageItem';
import type { Panel } from '../controller/panel';
import { BaseClass } from '../controller/library';
import { genericStateObjects } from '../const/definition';
import type { Controller } from '../controller/controller';
import type { IClientPublishOptions } from 'mqtt';
import type { AlwaysOnMode, nsPanelState } from '../types/types';
import type { NSPanel } from '../types/NSPanel';

/** the content of a popup as it goes to the panel */
export interface PopupMessages {
    /** the messages in the order they are sent; none = the panel has everything already */
    messages: string[];
    /**
     * true = the parts of a list of a knob, compared by their sender already ({@link BaseTriggeredPage.sendPartToPanel});
     * false = the one message of the popup, it goes the way of every message
     */
    parts: boolean;
}

/**
 * Basisklasse für alles das auf Statestriggern soll - also jede card / popup
 * übernimmt auch die Sichtbarkeitssteuerung das triggern wird pausiert wenn nicht sichtbar
 * mit async onStateTrigger(): Promise<void> {} können abgeleitete Klassen auf Triggerereignisse reagieren
 */
export class BaseTriggeredPage extends BaseClass {
    private updateTimeout: ioBroker.Timeout | undefined;
    /** triggers that arrived while updateTimeout was running: source -> last dp */
    private pendingTriggers: Map<BaseTriggeredPage, string> = new Map();
    /**
     * true: onStateTrigger depends on the source of a trigger (e.g. screensaver - time, date, notify),
     * so a throttled trigger is replayed once per source. false: only the last trigger is replayed.
     */
    protected replayTriggerPerSource: boolean = false;
    protected minUpdateInterval: number;
    protected visibility: boolean = false;
    public alwaysOn: AlwaysOnMode;
    private alwaysOnState: ioBroker.Timeout | undefined;
    private lastMessage: string = '';
    readonly basePanel: Panel;
    protected filterDuplicateMessages: boolean = true;
    neverDeactivateTrigger: boolean = false;
    sleep: boolean = false;
    parent: BaseTriggeredPage | undefined = undefined;
    canBeHidden: boolean = false;
    triggerParent: boolean = false;
    dpInit: string | RegExp = '';
    protected blockUpdateUntilTime: Date | null = null;
    protected enums: string | string[] = '';
    protected device: string = '';
    protected sendToPanel: (
        payload: string,
        ackForType: boolean,
        force?: boolean,
        opt?: IClientPublishOptions,
    ) => void = (payload: string, ackForType: boolean, force?: boolean, opt?: IClientPublishOptions) => {
        if (this.filterDuplicateMessages && payload == this.lastMessage) {
            return;
        }
        this.lastMessage = payload;
        this.sendToPanelClass(payload, ackForType, force, opt);
    };
    resetLastMessage(): void {
        this.lastMessage = '';
    }
    /**
     * One message of a list that goes out in several messages, the parts (panel model `knob`). Whoever sends parts
     * compares them itself, each with the part it sent last for the same entries: the filter of sendToPanel knows one
     * message only and would take the second of two parts for new every time. The part counts as the last message all
     * the same, so whatever is sent after it is never taken for a repetition.
     *
     * @param payload the part
     */
    protected sendPartToPanel(payload: string): void {
        this.lastMessage = payload;
        this.sendToPanelClass(payload, false);
    }
    /**
     * Sends the content of a popup ({@link PageItem.generatePopupMessages}).
     *
     * @param popup the messages of the popup
     */
    protected sendPopupToPanel(popup: PopupMessages): void {
        for (const payload of popup.messages) {
            if (popup.parts) {
                this.sendPartToPanel(payload);
            } else {
                this.sendToPanel(payload, false);
            }
        }
    }
    /**
     * @param payload a message
     * @returns true when sendToPanel would drop it: the same as the last message and the duplicate filter is on
     */
    protected isLastMessage(payload: string): boolean {
        return this.filterDuplicateMessages && payload == this.lastMessage;
    }

    constructor(card: BaseTriggeredPageInterface, alwaysOn: AlwaysOnMode = 'none') {
        super(card.adapter, card.name);
        // about 0.85 s per message reach the panel: more only fills the queue
        this.minUpdateInterval = 1000;
        if (!this.adapter.controller) {
            throw new Error('No controller! bye bye');
        }
        this.alwaysOn = alwaysOn;
        this.basePanel = card.panel;
    }

    protected sendToPanelClass(
        payload: string,
        ackForType: boolean,
        force?: boolean,
        opt?: IClientPublishOptions,
    ): void {
        this.basePanel.panelSend.addMessage(payload, ackForType, force, opt);
    }
    get controller(): Controller {
        // checked in constructor
        return this.adapter.controller!;
    }
    async reset(): Promise<void> {}

    async onStateChange(
        _dp: string,
        _state: {
            old: nsPanelState;
            new: nsPanelState;
        },
    ): Promise<void> {
        return;
    }

    readonly onStateTriggerSuperDoNotOverride = async (dp: string, from: BaseTriggeredPage): Promise<boolean> => {
        if (this.unload || this.adapter.unload || !this.basePanel.isOnline) {
            return false;
        }
        if (
            !this.visibility &&
            !(
                this.neverDeactivateTrigger ||
                (this.canBeHidden && this.parent?.visibility) ||
                from.neverDeactivateTrigger
            )
        ) {
            this.log.debug(`[${this.basePanel.friendlyName} ${this.name}] Page not visible, ignore trigger!`);
            return false;
        }

        if (this.sleep && !this.neverDeactivateTrigger) {
            return false;
        }

        if (this.blockUpdateUntilTime) {
            if (this.blockUpdateUntilTime.getTime() > new Date().getTime()) {
                if (this.updateTimeout) {
                    this.adapter.clearTimeout(this.updateTimeout);
                }
                this.updateTimeout = this.adapter.setTimeout(
                    async () => {
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.updateTimeout = undefined;
                        await this.runPendingTriggers();
                    },
                    this.blockUpdateUntilTime.getTime() - new Date().getTime() + 20,
                );
            }
            this.blockUpdateUntilTime = null;
        }
        if (this.updateTimeout) {
            if (!this.replayTriggerPerSource) {
                this.pendingTriggers.clear();
            }
            // re-insert so the replay order follows the arrival of the last trigger
            this.pendingTriggers.delete(from);
            this.pendingTriggers.set(from, dp);
            return false;
        }

        this.startThrottleTimer();
        if (this.alwaysOnState) {
            this.adapter.clearTimeout(this.alwaysOnState);
        }
        if (this.alwaysOn === 'action') {
            if (this.unload || this.adapter.unload) {
                return false;
            }
            this.alwaysOnState = this.adapter.setTimeout(
                () => {
                    this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
                },
                this.basePanel.timeout * 1000 || 5000,
            );
        }
        await this.onStateTrigger(dp, from);
        return true;
    };

    /**
     * Starts the throttle: for minUpdateInterval triggers wait in pendingTriggers, then they run.
     */
    private startThrottleTimer(): void {
        if (this.minUpdateInterval > 0) {
            this.updateTimeout = this.adapter.setTimeout(async () => {
                if (this.unload || this.adapter.unload) {
                    return;
                }
                this.updateTimeout = undefined;
                if (this.pendingTriggers.size > 0) {
                    if (this.alwaysOnState) {
                        this.adapter.clearTimeout(this.alwaysOnState);
                    }
                    if (this.alwaysOn === 'action') {
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.alwaysOnState = this.adapter.setTimeout(
                            () => {
                                this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
                            },
                            this.basePanel.timeout * 1000 || 5000,
                        );
                    }
                    await this.runPendingTriggers();
                }
            }, this.minUpdateInterval);
        }
    }

    /**
     * Starts the throttle again for the full minUpdateInterval and drops the waiting triggers the caller is
     * about to handle anyway - the other ones stay.
     *
     * @param isDone true for a source whose waiting trigger is handled by the caller
     */
    protected restartTriggerThrottle(isDone: (from: BaseTriggeredPage) => boolean): void {
        if (this.unload || this.adapter.unload) {
            return;
        }
        for (const from of [...this.pendingTriggers.keys()]) {
            if (isDone(from)) {
                this.pendingTriggers.delete(from);
            }
        }
        if (this.updateTimeout) {
            this.adapter.clearTimeout(this.updateTimeout);
            this.updateTimeout = undefined;
        }
        this.startThrottleTimer();
    }

    private async runPendingTriggers(): Promise<void> {
        const pending = [...this.pendingTriggers];
        this.pendingTriggers.clear();
        for (const [from, dp] of pending) {
            if (this.unload || this.adapter.unload) {
                return;
            }
            await this.onStateTrigger(dp, from);
        }
    }

    /**
     * Ends the pause between two triggers: what waited runs now, the next trigger comes through at once.
     */
    protected async releaseTriggerThrottle(): Promise<void> {
        if (!this.updateTimeout) {
            return;
        }
        this.adapter.clearTimeout(this.updateTimeout);
        this.updateTimeout = undefined;
        await this.runPendingTriggers();
    }

    protected async onStateTrigger(_dp: string, _from: BaseTriggeredPage): Promise<void> {
        this.adapter.log.warn(
            `<- instance of [${Object.getPrototypeOf(this)}] is triggert but dont react or call super.onStateTrigger()`,
        );
    }

    private stopTriggerTimeout(): void {
        if (this.updateTimeout) {
            this.adapter.clearTimeout(this.updateTimeout);
            this.updateTimeout = undefined;
        }
        this.pendingTriggers.clear();
    }
    async delete(): Promise<void> {
        this.unload = true;
        await this.setVisibility(false);
        if (this.alwaysOnState) {
            this.adapter.clearTimeout(this.alwaysOnState);
        }
        this.stopTriggerTimeout();
        await super.delete();
    }
    getVisibility = (): boolean => {
        return this.visibility;
    };
    setVisibility = async (v: boolean): Promise<void> => {
        if (v !== this.visibility) {
            this.visibility = v;
            if (this.visibility) {
                if (this.unload || this.adapter.unload) {
                    return;
                }

                this.log.debug(`[${this.basePanel.friendlyName}] Switch page to visible!`);
                this.resetLastMessage();
                this.controller && (await this.controller.statesControler.activateTrigger(this));

                this.basePanel.info.nspanel.currentPage = this.name;
                void this.library.writedp(
                    `panels.${this.basePanel.name}.info.nspanel.currentPage`,
                    this.name,
                    genericStateObjects.panel.panels.info.nspanel.currentPage,
                );
            } else {
                if (this.alwaysOnState) {
                    this.adapter.clearTimeout(this.alwaysOnState);
                }
                this.log.debug(`[${this.basePanel.friendlyName}] Switch page to invisible!`);
                if (!this.neverDeactivateTrigger) {
                    this.stopTriggerTimeout();
                    this.controller && (await this.controller.statesControler.deactivateTrigger(this));
                }
            }
            if (this.unload || this.adapter.unload) {
                return;
            }
            await this.onVisibilityChange(v);
            if (this.visibility) {
                if (this.alwaysOn != 'ignore') {
                    if (this.alwaysOn != 'none') {
                        if (this.alwaysOn === 'action') {
                            if (this.unload || this.adapter.unload) {
                                return;
                            }
                            this.alwaysOnState = this.adapter.setTimeout(
                                async () => {
                                    this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
                                },
                                this.basePanel.timeout * 2 * 1000 || 5000,
                            );
                        } else {
                            this.basePanel.sendScreensaverTimeout(0, this);
                        }
                    } else {
                        this.basePanel.sendScreensaverTimeout(this.basePanel.timeout, this);
                    }
                }
            }
        } else {
            this.visibility = v;
            // bin mir nicht sicher ob das für alles passt.
            if (this.unload || this.adapter.unload) {
                return;
            }
            if (this.visibility) {
                await this.onVisibilityChange(v);
            }
        }
    };
    /**
     * Event when visibility is on Change.
     *
     * @param val true/false
     */
    protected async onVisibilityChange(val: boolean): Promise<void> {
        val;
        this.adapter.log.warn(
            `<- instance of [${this.name}] not react on onVisibilityChange(), or call super.onVisibilityChange()`,
        );
    }
}
export class BaseClassPage extends BaseTriggeredPage {
    pageItemConfig: (NSPanel.PageItemDataItemsOptions | undefined)[] | undefined;
    pageItems: (PageItem | undefined)[] | undefined;
    constructor(
        card: PageInterface,
        alwaysOn: AlwaysOnMode = 'none',
        pageItemsConfig: (NSPanel.PageItemDataItemsOptions | undefined)[] | undefined,
    ) {
        super(card, alwaysOn);
        this.pageItemConfig = pageItemsConfig;
    }
    async getEnabledPageItems(): Promise<(PageItem | undefined)[] | undefined> {
        if (this.pageItems) {
            const pageItems = [];
            for (let a = 0; a < this.pageItems.length; a++) {
                if (this.pageItems[a] == null) {
                    continue;
                }
                if (await this.pageItems[a]!.isEnabled()) {
                    pageItems.push(this.pageItems[a]);
                }
            }
            return pageItems;
        }
        return this.pageItems;
    }
}
