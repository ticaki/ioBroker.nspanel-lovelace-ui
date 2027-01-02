import { Page } from '../classes/Page';
import type { PageInterface } from '../classes/PageInterface';
import type { RGB } from '../const/Color';
import { Color } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import {
    getPayloadRemoveTilde,
    notifyLines,
    popupTextSize,
    setTriggeredToState,
    toPanelLineBreaks,
} from '../const/tools';
import type * as pages from '../types/pages';
import type { IncomingEvent } from '../types/types';
import type { PageItem } from './pageItem';
import { POPUP_NOTIFY3, popupNotify3Message, usePopupNotify3, type Notify3Target } from './popupNotify3';
import { POPUP_NOTIFY4, popupNotify4Message, usePopupNotify4 } from './popupNotify4';
import { removedNotifyIconsWarning, resolveNotifyIcons } from './notify-icon-text';
import { withHeadlineFont } from '../const/headline-font';
import { isHeadlineFont } from '../types/adminShareConfig';
import { isKnobModel } from '../types/knob';
import { fitKnobText } from './knob-message';

/** the HMI page an entry is shown on */
type NotifyHmiPage = 'popupNotify' | typeof POPUP_NOTIFY3 | typeof POPUP_NOTIFY4;

// siehe typ PopupNotificationValue in src/lib/types/types.ts
export class PagePopup extends Page {
    config: pages.PageBase['config'];
    private lastpage: Page[] = [];
    private step: number = 0;
    private rotationTimeout: ioBroker.Timeout | undefined;
    private detailsArray: pages.PagePopupDataDetails[] = [];
    private reminderTimeout: ioBroker.Timeout | undefined;
    private debouceUpdateTimeout: ioBroker.Timeout | undefined;
    /** warnings of popupNotify3 and popupNotify4 already logged (update runs again and again for the same entry) */
    private notify3Warnings = new Set<string>();
    tempItem: PageItem | undefined;
    items: pages.cardPopupDataItems | undefined;

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        this.config = options.config;
        if (options.items && isCardPopupDataItems(options.items)) {
            this.items = options.items;
        }
        this.minUpdateInterval = 0;
        this.neverDeactivateTrigger = true;
    }

    async init(): Promise<void> {
        const config = structuredClone(this.config);
        // search states for mode auto
        const tempConfig: Partial<pages.cardNotifyDataItemOptions> =
            this.enums || this.dpInit
                ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, undefined, this.enums)
                : config;
        setTriggeredToState(tempConfig, ['entity1', 'optionalValue']);
        // create Dataitems

        const tempItem: Partial<pages.cardPopupDataItems> = await this.basePanel.statesControler.createDataItems(
            tempConfig,
            this,
        );
        this.items = tempItem as any;
        if (!this.items?.data) {
            throw new Error(`PopupNotification page ${this.name} has no data items configured`);
        }
        // set card because we lose it
        this.items.card = this.card as any;
        await super.init();
        await this.basePanel.statesControler.activateTrigger(this);
    }

    setLastPage(p: Page | undefined): void {
        if (p !== this) {
            if (p !== undefined) {
                this.lastpage.push(p);
            } else {
                this.lastpage = [];
            }
        }
    }
    removeLastPage(_p: Page | undefined): void {
        this.lastpage = this.lastpage.filter(a => a !== _p);
        this.lastpage.forEach(a => a.removeLastPage(_p));
    }

    /**
     *
     * @returns Build the view for nspanel.
     */
    public async update(): Promise<void> {
        const message: Partial<pages.PageNotifyMessage> = {};
        const items = this.items;
        if (!items || !this.visibility) {
            return;
        }
        await super.update();
        const details = this.detailsArray[0];
        if (!details) {
            this.detailsArray = [];
            const page = this.getLastPage();
            if (page) {
                await this.basePanel.setActivePage(page);
                this.removeLastPage(page);
            }
            return;
        }
        if (details.buzzer) {
            if (this.basePanel.isBuzzerAllowed) {
                this.basePanel.sendToTasmota(
                    `${this.basePanel.topic}/cmnd/Buzzer`,
                    details.buzzer === true ? '1,2,3,0xF54' : details.buzzer,
                );
            }
            details.buzzer = false;
        }

        const hmiPage = this.hmiPageFor(details, true);
        if (this.basePanel.lastCard !== hmiPage) {
            // the entry needs another HMI page (popupNotify, popupNotify3, popupNotify4)
            this.sendType();
        }
        if (hmiPage !== 'popupNotify') {
            if (this.rotationTimeout) {
                this.adapter.clearTimeout(this.rotationTimeout);
                this.rotationTimeout = undefined;
            }
            const { payload, warnings } =
                hmiPage === POPUP_NOTIFY4
                    ? popupNotify4Message(this.id, details)
                    : popupNotify3Message({
                          id: this.id,
                          details,
                          queueLength: this.detailsArray.length,
                          timeout: details.alwaysOn ? 0 : this.basePanel.timeout,
                          target: this.notify3Target(),
                      });
            this.warnOnce(warnings);
            this.sendToPanel(payload, false);
            return;
        }

        const convertToDec = (rgb: RGB | undefined | null, def: RGB): string => {
            return String(rgb ? Color.rgb_dec565(rgb) : def ? Color.rgb_dec565(def) : '');
        };
        this.log.debug('update notification page!');

        message.headline = withHeadlineFont(
            details.headline ?? '',
            isHeadlineFont(details.headlineFont) ? details.headlineFont : undefined,
        );
        message.hColor = convertToDec(details.colorHeadline, Color.Yellow);
        const blText = details.buttonLeft || (this.detailsArray.length > 1 ? 'Next' : '');
        message.blText = this.library.getTranslation(blText);
        message.blColor = blText ? convertToDec(details.colorButtonLeft, Color.Yellow) : '';

        message.bmText = this.library.getTranslation(details.buttonMid);
        message.bmColor = details.buttonMid ? convertToDec(details.colorButtonMid, Color.Red) : '';

        message.brText = this.library.getTranslation(details.buttonRight);
        message.brColor = details.buttonRight ? convertToDec(details.colorButtonRight, Color.Green) : '';

        message.text = details.text;
        message.textColor = convertToDec(details.colorText, Color.White);
        message.timeout = details.alwaysOn ? 0 : this.basePanel.timeout;

        if (message.text) {
            message.text = toPanelLineBreaks(message.text);
        }
        // visible lines per textSize and model (web-p shows more lines, see notifyLines)
        // 6/7 and other invalid values -> 3, missing -> undefined (HMI default)
        const textSize = popupTextSize(details.textSize);
        const maxLineCount = notifyLines(textSize ?? Number.NaN, this.basePanel.info.nspanel.model);
        let lines = 0;
        if (message.text && (lines = message.text.split('\r\n').length) > maxLineCount) {
            let test = 0;
            let counter = 0;
            let pos = 0;
            this.step = this.step % (lines + 1);

            const currentPos = this.step;
            const text = `${message.text}\r\n` + `${message.text}`;
            message.text = '';
            while (test++ < 100) {
                const pos2 = text.indexOf('\r\n', pos) + 2;
                if (pos2 == -1) {
                    message.text += text.slice(pos);
                    break;
                }
                if (counter >= currentPos) {
                    message.text = message.text + text.slice(pos, pos2);
                }
                counter++;
                if (counter >= currentPos + maxLineCount) {
                    break;
                }
                pos = pos2;
            }
            if (!this.rotationTimeout) {
                if (this.unload || this.adapter.unload) {
                    return;
                }
                this.rotationTimeout = this.adapter.setTimeout(this.rotation, 3000);
            }
        }
        message.fontSet = textSize !== undefined ? String(textSize) : '';
        if (!Icons.GetIcon(this.detailsArray[0].icon || '')) {
            this.sendToPanel(this.getMessage(message), false);
            return;
        }
        message.icon = Icons.GetIcon(details.icon || '');
        message.iconColor = convertToDec(details.iconColor, Color.White);
        if (details.iconBlinkColor) {
            message.iconBlinkColor = String(Color.rgb_dec565(details.iconBlinkColor));
        }
        this.sendToPanel(this.getMessage(message), false);
    }
    /**
     * @returns model, web/hardware and TFT version of the panel - what decides about popupNotify3
     */
    private notify3Target(): Notify3Target {
        return {
            model: this.basePanel.info.nspanel.model,
            isVirtual: this.basePanel.isVirtual,
            allowWebExtensions: this.basePanel.webExtensionsAllowed,
            displayVersion: this.basePanel.info.nspanel.displayVersion,
        };
    }

    /**
     * The HMI page for an entry: popupNotify4 for a signal on a knob, popupNotify3 for an entry with icon when the panel
     * has it, else popupNotify.
     *
     * @param details the entry, undefined = classic
     * @param log log why an entry with icon stays classic (once per reason)
     */
    private hmiPageFor(details: pages.PagePopupDataDetails | undefined, log = false): NotifyHmiPage {
        if (usePopupNotify4(details, this.basePanel.info.nspanel.model)) {
            return POPUP_NOTIFY4;
        }
        const choice = usePopupNotify3(details, this.notify3Target());
        if (log && choice.warning) {
            this.warnOnce([choice.warning]);
        }
        return choice.use ? POPUP_NOTIFY3 : 'popupNotify';
    }

    private warnOnce(warnings: string[]): void {
        for (const warning of warnings) {
            if (!this.notify3Warnings.has(warning)) {
                this.notify3Warnings.add(warning);
                this.log.warn(warning);
            }
        }
    }

    /**
     * `pageType~popupNotify3` or `pageType~popupNotify4` for an entry shown there, `pageType~popupNotify` otherwise.
     *
     * @returns the pageType message of the first entry
     */
    protected getPageTypePayload(): string {
        return `pageType~${this.hmiPageFor(this.detailsArray[0])}`;
    }

    /**
     * Loads the HMI page of the first entry. popupNotify as every page; popupNotify3 and popupNotify4 are no cards of their
     * own, so `lastCard` holds the HMI page name and a change between the pages always loads the page.
     *
     * @param force load the page even if the panel shows it already
     */
    sendType(force?: boolean): void {
        const hmiPage = this.hmiPageFor(this.detailsArray[0]);
        if (hmiPage === 'popupNotify') {
            super.sendType(force);
            return;
        }
        if (force || this.basePanel.lastCard !== hmiPage) {
            this.basePanel.lastSendTypeDate = Date.now();
            this.resetLastMessage();
            this.sendToPanel(this.getPageTypePayload(), false);
        }
        this.basePanel.lastCard = hmiPage;
    }

    private getMessage(message: Partial<pages.PageNotifyMessage>): string {
        const fields = [
            'entityUpdateDetail',
            this.id,
            message.headline ?? '',
            message.hColor ?? '',
            message.blText ?? '',
            message.blColor ?? '',
            message.bmText ?? '',
            message.bmColor ?? '',
            message.brText ?? '',
            message.brColor ?? '',
            message.text ?? '',
            message.textColor ?? '',
            String(message.timeout ?? 0),
            message.fontSet ?? '0',
            message.icon ?? '',
            message.iconColor ?? '',
        ];
        // field 16 (TFT 6.4.0): second icon colour, the icon blinks - only when set, older TFTs ignore it
        if (message.iconBlinkColor) {
            fields.push(message.iconBlinkColor);
        }
        if (isKnobModel(this.basePanel.info.nspanel.model)) {
            // the knob gets the whole text at once, as far as it fits into one message
            const textField = 10;
            return fitKnobText(text => getPayloadRemoveTilde(...fields.with(textField, text)), fields[textField]);
        }
        return getPayloadRemoveTilde(...fields);
    }

    /**
     * Rotate text in view
     *
     * @returns void
     */
    private rotation = async (): Promise<void> => {
        if (!this.visibility) {
            this.rotationTimeout = undefined;
            return;
        }
        this.step++;
        await this.update();
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.rotationTimeout = this.adapter.setTimeout(this.rotation, 1500);
    };

    async delete(): Promise<void> {
        await super.delete();
        if (this.rotationTimeout) {
            this.adapter.clearTimeout(this.rotationTimeout);
        }
        this.rotationTimeout = undefined;
        if (this.reminderTimeout) {
            this.adapter.clearTimeout(this.reminderTimeout);
        }
        this.reminderTimeout = undefined;
        if (this.debouceUpdateTimeout) {
            this.adapter.clearTimeout(this.debouceUpdateTimeout);
        }
        this.debouceUpdateTimeout = undefined;
    }

    protected async onStateTrigger(_dp: string): Promise<void> {
        if (!this.items?.data.details?.options.dp || !_dp.endsWith(this.items.data.details.options.dp)) {
            return;
        }
        this.step = 0;
        if (this.rotationTimeout) {
            this.adapter.clearTimeout(this.rotationTimeout);
        }
        this.rotationTimeout = undefined;
        this.log.debug(`state triggerd ${_dp}`);
        const detailsArr: pages.PagePopupDataDetails | pages.PagePopupDataDetails[] | null | undefined =
            (await this.items?.data.details?.getObject()) as any;
        if (detailsArr && Array.isArray(detailsArr)) {
            this.detailsArray = [];
        }
        for (const details of Array.isArray(detailsArr) ? detailsArr : detailsArr ? [detailsArr] : []) {
            if (details) {
                const index = this.detailsArray.findIndex(d => d.id === details.id);
                // wenn priority 0 oder undefined dann entfernen
                if (details.id && (details.priority == undefined || details.priority <= 0)) {
                    const id = details.id;
                    if (id && details.priority != undefined && details.priority <= -100) {
                        this.detailsArray = this.detailsArray.filter(d => !d.id?.startsWith(id));
                        this.log.debug(`remove notification id start with ${details.id}`);
                    } else {
                        this.detailsArray = this.detailsArray.filter(d => d.id !== details.id);
                        this.log.debug(`remove notification id ${details.id}`);
                    }

                    // wenn Eintrag aktiv ist dann neues anzeigen
                    if (this.detailsArray.length > 0) {
                        if (!this.reminderTimeout) {
                            this.debouceUpdate();
                        }
                        return;
                    }
                    // sonst gehe in den alles löschen zweig und letzte Seite anzeigen
                    details.id = '';
                }
                // wenn keine id dann alles löschen und letzte Seite anzeigen
                if (!details.id) {
                    this.log.debug('clear all notifications');
                    if (this.reminderTimeout) {
                        this.adapter.clearTimeout(this.reminderTimeout);
                    }
                    this.reminderTimeout = undefined;
                    this.detailsArray = [];
                    if (this.visibility) {
                        this.debouceUpdate();
                    }
                    return;
                }
                if (details.type === 'acknowledge') {
                    details.buttonRight = details.buttonRight || 'ok';
                }
                const entry = this.resolveIcons(details);
                if (index !== -1) {
                    this.log.debug(`update notification id ${details.id}`);
                    this.detailsArray[index] = { ...entry, priority: entry.priority || 50 };
                } else {
                    this.log.debug(`add notification id ${details.id}`);
                    this.detailsArray.unshift({ ...entry, priority: entry.priority || 50 });
                }
                this.detailsArray.sort((a, b) => a.priority - b.priority);
                this.detailsArray.splice(10);
                const index2 = this.detailsArray.findIndex(d => d.id === details.id);
                // wenn neu dann anzeigen, ansonsten sollte ein timeout laufen
                if (index2 == 0) {
                    this.log.debug(`notification id ${details.id} is first in queue, updating view`);
                    if (this.reminderTimeout) {
                        this.adapter.clearTimeout(this.reminderTimeout);
                    }
                    this.reminderTimeout = undefined;
                    this.debouceUpdate();
                } else {
                    this.log.debug(`notification id ${details.id} not first in queue (${index2}), not updating view`);
                }
            }
        }
        /*if (_dp.includes('popupNotification'))*/
    }

    /**
     * `${icon:<name>}` in headline, text and button texts of a new entry: resolved once here, removed with a
     * warning from a field whose font draws no icons on the model of this panel.
     *
     * @param details the new entry
     * @returns the entry with the icons
     */
    private resolveIcons(details: pages.PagePopupDataDetails): pages.PagePopupDataDetails {
        const model = this.basePanel.info.nspanel.model;
        const hmiPage = this.hmiPageFor(details);
        if (hmiPage === POPUP_NOTIFY4) {
            // shows no text
            return details;
        }
        const { details: resolved, removed } = resolveNotifyIcons(details, model, hmiPage === POPUP_NOTIFY3);
        for (const r of removed) {
            this.log.warn(removedNotifyIconsWarning(this.basePanel.name, model, details.id, r));
        }
        return resolved;
    }

    showPopup(): boolean {
        if (this.detailsArray.length > 0) {
            if (this.reminderTimeout) {
                this.adapter.clearTimeout(this.reminderTimeout);
            }
            this.reminderTimeout = undefined;
            this.debouceUpdate();
            return true;
        }
        return false;
    }

    debouceUpdate(goLastPage?: boolean): void {
        if (this.debouceUpdateTimeout) {
            this.adapter.clearTimeout(this.debouceUpdateTimeout);
        }
        if (this.unload || this.adapter.unload) {
            return;
        }

        if (goLastPage || this.detailsArray.length === 0) {
            const page = this.getLastPage();
            if (!page) {
                return;
            }

            this.basePanel.log.debug(`Popup notify '${this.name}' going back to last page '${page?.name}'`);
            this.removeLastPage(page);
            void this.basePanel.setActivePage(page);
            return;
        }
        this.debouceUpdateTimeout = this.adapter.setTimeout(async () => {
            try {
                // this.basePanel.getActivePage() can be undefined if the panel is not ready yet
                // in this case we get an error here, so we catch it and do nothing
                if (this.basePanel.getActivePage() !== this) {
                    //await this.basePanel.setActivePage(this.basePanel.navigation.getCurrentMainPage());
                    await this.basePanel.setActivePage(this);
                } else {
                    await this.update();
                }
            } catch {
                // do nothing
            }
        }, 200);
    }

    /**
     * Handle button events for the notify popup.
     *
     * Behavior:
     * - Only processes events when this page is a `popupNotify` (HMI page popupNotify, popupNotify3 or popupNotify4 - same
     *   events, popupNotify3 sends no button2, a press on popupNotify4 is button3).
     * - Reacts to `action === "notifyAction"`.
     *   - If `setValue2` exists: writes `true` to `setValue1` on "yes", otherwise to `setValue2`.
     *   - Else: writes boolean to `setValue1` based on `opt === "yes"`.
     * - Evaluates optional `closingBehaviour`:
     *   - "none"  → keep popup open
     *   - "both"  → close always
     *   - "yes" / "no" → close only if it matches `opt`
     * - When closing, returns to the last page (stack) or the current navigation page.
     *
     * Side effects:
     * - May write states via Dataitem setters.
     * - May change the active page on the panel.
     *
     * @param _event Incoming event from the panel (must contain `action`, may contain `opt`).
     * @returns Promise that resolves when the event has been handled.
     */
    async onButtonEvent(_event: IncomingEvent): Promise<void> {
        this.log.debug(`Popup notify button event: ${JSON.stringify(_event)}`);
        if (_event.action !== 'notifyAction') {
            return;
        }
        this.step = 0;
        if (this.rotationTimeout) {
            this.adapter.clearTimeout(this.rotationTimeout);
        }
        this.rotationTimeout = undefined;
        if (isKnobModel(this.basePanel.info.nspanel.model)) {
            // a knob closes the message itself with the press: the next one in the queue has to load its page again
            this.basePanel.lastCard = '';
        }
        switch (_event.opt) {
            case 'button3':
                {
                    const entry = this.detailsArray.shift();
                    if (this.items?.data.setStateID && entry?.id != null) {
                        await this.items.data.setStateID.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalID) {
                            await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
                        }
                    }
                    if (this.items?.data.setStateYes && entry?.id != null) {
                        await this.items.data.setStateYes.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalYes) {
                            await this.items.data.setGlobalYes.setState(`${entry.id}`);
                        }
                    }
                    if (entry?.global) {
                        await this.removeGlobalNotifications(entry);
                    }
                    this.log.debug(
                        `Popup notify '${this.name}' button3 pressed, remaining entries: ${this.detailsArray.length}`,
                    );
                    this.debouceUpdate();
                }
                break;
            case 'button2':
                {
                    const entry = this.detailsArray.shift();
                    if (this.items?.data.setStateID && entry?.id != null) {
                        await this.items.data.setStateID.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalID) {
                            await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
                        }
                    }
                    if (this.items?.data.setStateMid && entry?.id != null) {
                        await this.items.data.setStateMid.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalMid) {
                            await this.items.data.setGlobalMid.setState(`${entry.id}`);
                        }
                    }

                    this.log.debug(
                        `Popup notify '${this.name}' button2 pressed, remaining entries: ${this.detailsArray.length}`,
                    );
                    this.debouceUpdate(true);
                }
                break;
            case 'button1':
                {
                    // aktuell ein weiterschalten im array
                    const entry = this.detailsArray.shift();
                    if (entry && entry.type !== 'information') {
                        this.detailsArray.push(entry);
                    } else if (entry) {
                        await this.removeGlobalNotifications(entry);
                    }
                    if (this.items?.data.setStateID && entry?.id != null) {
                        await this.items.data.setStateID.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalID) {
                            await this.items.data.setGlobalID.setState(`${this.basePanel.name}.${entry.id}`);
                        }
                    }
                    if (this.items?.data.setStateNo && entry?.id != null) {
                        await this.items.data.setStateNo.setState(entry.id);
                        if (entry?.global && this.items?.data.setGlobalNo) {
                            await this.items.data.setGlobalNo.setState(`${entry.id}`);
                        }
                    }
                    this.log.debug(
                        `Popup notify '${this.name}' button1 pressed, remaining entries: ${this.detailsArray.length}`,
                    );
                    this.debouceUpdate();
                }
                break;
        }
    }

    async removeGlobalNotifications(entry: pages.PagePopupDataDetails): Promise<void> {
        if (entry?.global) {
            // a web clone shares name and internal states with its hardware panel - once per name
            const names = new Set<string>();
            for (const panel of this.basePanel.controller.panels) {
                if (panel.unload || panel.name === this.basePanel.name) {
                    continue;
                }
                names.add(panel.name);
            }
            for (const name of names) {
                await this.basePanel.statesControler.setInternalState(
                    `${name}/cmd/popupNotificationCustom`,
                    JSON.stringify({ id: entry.id, priority: -1 }),
                    false,
                );
            }
        }
    }

    public startReminder(): void {
        if (this.reminderTimeout) {
            this.adapter.clearTimeout(this.reminderTimeout);
        }
        if (this.detailsArray?.[0]?.type === 'information') {
            this.detailsArray.shift();
            if (this.detailsArray.length === 0) {
                return;
            }
        }
        const remind = this.detailsArray[0]?.alwaysOn && this.detailsArray[0]?.type === 'acknowledge';

        if (remind) {
            this.reminderTimeout = this.adapter.setTimeout(() => {
                this.debouceUpdate();
            }, 300_000);
        }
    }

    protected async onVisibilityChange(val: boolean): Promise<void> {
        if (val) {
            if (!this.pageItems || this.pageItems.length === 0) {
                this.pageItems = await this.createPageItems(this.pageItemConfig);
            }
            this.sendType();
            await this.update();
        }
    }

    getLastPage(): Page | undefined {
        return this.lastpage.length > 0 ? this.lastpage[this.lastpage.length - 1] : undefined;
    }
}

export function isCardPopupDataItems(obj: any): obj is pages.cardPopupDataItems {
    return obj && obj.card === 'popupNotify';
}
