import { Color, type RGB } from '../const/Color';
import type { Page } from '../classes/Page';
import type { PageInterface, PageItemInterface } from '../classes/PageInterface';
import * as typePageItem from '../types/type-pageItem';
import * as tools from '../const/tools';
import type { nsPanelState, PopupType } from '../types/types';
import { Icons } from '../const/icon_mapping';
import { cutToUtf8Bytes } from '../const/headline-font';
import { SHUTTER_POSITION_ICON } from '../const/page-item-defaults';
import { cycleValueToState, nextCycleIndex } from '../const/screensaver-cycle';
import { isDataItem, type Dataitem } from '../controller/data-item';
import type { ChangeTypeOfKeys, DeviceRole, PageBase } from '../types/pages';
import { isCardDeviceType, isCardEntitiesType, isCardGridType } from '../types/function-and-const';
import type { Screensaver } from './screensaver';
import { BaseTriggeredPage, type PopupMessages } from '../classes/baseClassPage';
import type { PageMedia } from './pageMedia';
import { findAlexaPlaylistState } from '../types/adminShareConfig';
import type { NSPanel } from '../types/NSPanel';
import { isKnobModel, KNOB_ITEM_FIELDS, KNOB_LIST_MAX_ENTRIES, knobTwoColors } from '../types/knob';
import { splitKnobSelection, type KnobItemTraits, type KnobSelectHead } from './knob-message';
import {
    DEVICE_DETAIL_ROW_ROLE,
    DEVICE_PAGE_INFO_ROLE,
    DEVICE_PAGE_PROGRESS_ROLE,
    devicePageProgressPercent,
    type DeviceDetailsRuntime,
} from '../types/deviceDetails';
import {
    beginDeviceDetailsRun,
    DEVICE_DETAIL_PAGE_PREFIX,
    deviceDetailPageConfig,
    deviceDetailRows,
    isLatestDeviceDetailsRun,
} from './device-details';
import { reportMissingDevicePageTarget, supportsCardDevice } from './device-page';
import {
    alarmClockOf,
    isCountdownCommon,
    nextAlarmTs,
    nextTimerWakeMs,
    selectTimer,
    stepTimerItem,
    parseTimerInput,
    timerClockText,
    timerPopupButtons,
    timerPopupFields,
    timerSecondsOf,
    timerText,
    nextTextChangeMs,
    timerValueOf,
    type ClockTimerAccess,
    type TimerSelection,
    type TimerCountdownView,
    type TimerPopupButtons,
} from './screensaver-timer';
import type { AlexaTimer } from '../classes/alexa-timer';
import { alarmClockTime, isPastSingleAlarm, type AlexaAlarmEntry, type AlexaAlarms } from '../classes/alexa-alarm';

/** panels that were told once that their screensaver has no timer for a page item */
const panelsWarnedAboutClockTimer = new WeakSet<object>();

/**
 * Type guard for an alexa device entry in tempData of the alexa-speaker item.
 *
 * @param x entry to check
 * @returns true if x has a string id and a string name
 */
function isAlexaSpeaker(x: unknown): x is { id: string; name: string } {
    return (
        !!x &&
        typeof x === 'object' &&
        'id' in x &&
        typeof x.id === 'string' &&
        'name' in x &&
        typeof x.name === 'string'
    );
}

/**
 * Type guard for a page holding the switch "move the music along" (PageMedia.moveMusic).
 *
 * @param page page to check
 * @returns true if the page has a boolean moveMusic
 */
function hasMoveMusic(page: unknown): page is { moveMusic: boolean } {
    return !!page && typeof page === 'object' && 'moveMusic' in page && typeof page.moveMusic === 'boolean';
}

/**
 * Returns the ident of the current media device of a media page (currentItem, otherwise items[0]).
 *
 * @param parent page to read from
 * @returns the ident or undefined if the page has none
 */
function getMediaDeviceIdent(parent: unknown): string | undefined {
    if (!parent || typeof parent !== 'object') {
        return undefined;
    }
    const getIdent = (x: unknown): string | undefined =>
        !!x && typeof x === 'object' && 'ident' in x && typeof x.ident === 'string' && x.ident ? x.ident : undefined;
    const current = 'currentItem' in parent ? getIdent(parent.currentItem) : undefined;
    if (current) {
        return current;
    }
    return 'items' in parent && Array.isArray(parent.items) ? getIdent(parent.items[0]) : undefined;
}

/** font of the remaining time in the toolbar item of an alexa2 media page - that of the clock (text.clock) */
const MEDIA_TIMER_TEXT_SIZE = 1;

/**
 * Bytes of the text below the icon of an indicator (screensaver5 f<n>Txt, txt_maxl 14 in HMI 6.4.0): longer texts are
 * cut at a character border - the HMI would cut in the middle of a character, the tile shows ~7 characters anyway.
 */
export const SCREENSAVER_INDICATOR_TEXT_MAX_BYTES = 14;
/** shown remaining time (minutes) from which a tile takes the font of the clock: `100.0` has 5 characters */
const TILE_SMALL_FROM_MINUTES = 100;
/** key in {@link PageItem.timeouts}: next change of the remaining time a timer item shows instead of its icon */
const TIMER_ICON_TIMEOUT = 'timerIconText';

/**
 * Text a timer item with `useValue` shows instead of its icon: the remaining time as on the screensaver
 * ({@link timerText}) while a timer runs; no timer, a paused or an expired/ringing one keeps the icon.
 *
 * @param selection state and remaining time of the timer
 * @returns the text, undefined = icon
 */
export function timerIconText(
    selection: Pick<TimerSelection, 'status' | 'remainingMs'> | undefined,
): string | undefined {
    return selection?.status === 'running' ? timerText(selection.remainingMs) : undefined;
}

/** the part of `alexaTimer` of an item that names the Echo device */
type AlexaTimerItemDevice = { instance: string; serial: string; followMedia?: boolean };

/**
 * Instance and serial of an Echo device of alexa2.
 *
 * @param ident device id `alexa2.<n>.Echo-Devices.<serial>`
 * @returns undefined when the id has another form
 */
function echoDeviceOf(ident: string | undefined): { instance: string; serial: string } | undefined {
    const parts = (ident ?? '').split('.');
    if (parts.length !== 4 || parts[2] !== 'Echo-Devices' || !parts[0] || !parts[1] || !parts[3]) {
        return undefined;
    }
    return { instance: `${parts[0]}.${parts[1]}`, serial: parts[3] };
}

//light, shutter, delete, text, button, switch, number,input_sel, timer und fan types
export class PageItem extends BaseTriggeredPage {
    defaultOnColor = Color.White;
    defaultOffColor = Color.Blue;
    config: NSPanel.PageItemDataItemsOptionsWithOutTemplate | undefined;
    dataItems: NSPanel.PageItemDataItems | undefined;
    id: string;
    lastPopupType: PopupType | undefined = undefined;
    /** selection popup of a knob: what the last {@link GeneratePopup} found, for {@link generatePopupMessages} */
    private knobSelection?: { head: KnobSelectHead; texts: string[]; active: number | undefined };
    /** selection popup of a knob: the parts it got last, by the number of their first entry, and the entries per part */
    private knobSelectMemo?: { layout: number[]; sent: Map<number, string> };
    readonly parent: Page;
    tempData: any = undefined; // use this to save some data while object is active
    confirmClick: number | 'lock' | 'unlock' = 'lock';
    timeouts: Record<string, ioBroker.Timeout | undefined> = {};

    /** the screensaver this item listens to (`useScreensaverTimer`) */
    private clockTimerSaver: Screensaver | undefined;
    /** the Echo device this item shows (`alexaTimer`), see {@link getAlexaTimerAccess} */
    private alexaTimer: AlexaTimer | undefined;
    /** the alarms of the Echo device this item shows (`alexaTimer.show` alarm), see {@link getAlexaAlarmView} */
    private alexaAlarms: AlexaAlarms | undefined;
    /** the log was told once that the fixed alarm does not exist */
    private alexaAlarmMissingWarned: boolean = false;
    /** index of the value a button with a value list wrote last, see {@link writeNextCycleValue} */
    private cycleLastIndex: number | undefined;
    /** the screensaver uses this item as the source of its timer */
    private clockSourceListeners: Set<() => void> = new Set();

    constructor(
        config: Omit<PageItemInterface, 'pageItemsConfig' | 'parent'> & { parent: Page },
        options: NSPanel.PageItemDataItemsOptionsWithOutTemplate | undefined,
    ) {
        super({
            name: config.name,
            adapter: config.adapter,
            panel: config.panel,
            dpInit: config.dpInit,
        });
        this.id = config.id;
        this.config = options;
        if (!config || !config.parent) {
            throw new Error(`PageItem ${this.id} has no parent page`);
        }
        this.parent = config && config.parent;
        this.name = `${this.parent.name}.${this.id}`;
        this.sleep = false;
        this.enums = options && 'enums' in options && options.enums ? options.enums : '';
    }

    static async getPageItem(
        config: Omit<PageItemInterface, 'pageItemsConfig'>,
        options: NSPanel.PageItemDataItemsOptions | undefined,
    ): Promise<PageItem | undefined> {
        if (options === undefined) {
            return undefined;
        }
        if (config.panel.persistentPageItems[config.id]) {
            return config.panel.persistentPageItems[config.id];
        }
        const p = new PageItem(config, options as NSPanel.PageItemDataItemsOptionsWithOutTemplate);
        await p.init();
        return p;
    }

    async init(): Promise<void> {
        if (!this.config) {
            return;
        }
        const config = structuredClone(this.config);

        const tempItem: NSPanel.PageItemDataItems['data'] =
            (await this.parent.basePanel.statesControler.createDataItems(
                config.data,
                this,
                {},
                'data',
                config.readOptions,
            )) as NSPanel.PageItemDataItems['data'];
        this.dataItems = { ...config, data: tempItem } as NSPanel.PageItemDataItems;
        this.canBeHidden = !!this.dataItems.data?.enabled;
        if (this.dataItems.data && 'enabled' in this.dataItems.data && this.dataItems.data.enabled) {
            this.canBeHidden = true;
        }
        switch (this.dataItems.type) {
            case 'number':
            case 'button':
            case 'switch':
            case 'shutter2':
            case 'empty':
            case 'input_sel':
            case 'light':
            case 'light2':
            case 'text':
            case 'fan': {
                break;
            }

            case 'shutter': {
                const data = this.dataItems.data;
                this.tempData = [];
                this.tempData[0] = data.up && data.up.writeable;
                this.tempData[1] = data.stop && data.stop.writeable;
                this.tempData[2] = data.down && data.down.writeable;
                this.tempData[3] = data.up2 && data.up2.writeable;
                this.tempData[4] = data.stop2 && data.stop2.writeable;
                this.tempData[5] = data.down2 && data.down2.writeable;
                const list = await this.getListCommands(data.setList);
                if (list) {
                    for (let a = 0; a < 6; a++) {
                        const test =
                            list &&
                            list[a] &&
                            list[a].id &&
                            (await this.parent.basePanel.statesControler.getObjectAsync(list[a].id));
                        if (test && test.common && test.common.write) {
                            this.tempData[a] = true;
                        }
                    }
                }
                if (data.entity1 && data.entity1.value) {
                    if (
                        (data.entity1.value.type === 'number' &&
                            data.entity1.minScale &&
                            data.entity1.maxScale &&
                            data.entity1.value &&
                            data.entity1.value.writeable) ||
                        (data.entity1.value.type === 'boolean' && data.entity1.value && data.entity1.value.writeable)
                    ) {
                        this.tempData[1] = true;
                        this.tempData[3] = true;
                    }
                }

                if (data.entity2 && data.entity2.value) {
                    if (
                        data.entity2.value.type === 'number' &&
                        data.entity2.minScale &&
                        data.entity2.maxScale &&
                        data.entity2.value &&
                        data.entity2.value.writeable
                    ) {
                        this.tempData[3] = true;
                        this.tempData[5] = true;
                    }
                }

                break;
            }

            case 'timer': {
                if (this.dataItems.role === 'timer' && this.tempData === undefined) {
                    if (this.dataItems.alexaTimer?.show === 'alarm') {
                        // like the alarm clock mode (ex-alarm), the states are those of the alarm
                        this.tempData = { role: 'alexa-alarm' };
                        break;
                    }
                    if (this.dataItems.alexaTimer) {
                        // like the timer of the screensaver: the time set in the popup is kept until the start
                        this.tempData = { role: 'alexa-timer', editSeconds: 0 };
                        break;
                    }
                    if (this.dataItems.useScreensaverTimer) {
                        this.tempData = { role: 'ss-timer', editSeconds: 0 };
                        break;
                    }
                    const actualCommon = this.dataItems.data.entity1?.value?.common;
                    if (actualCommon?.role) {
                        // a date stays a clock time; any other role is a duration as soon as its unit says so
                        if (actualCommon.role !== 'date' && isCountdownCommon(actualCommon)) {
                            this.tempData = { status: 'pause', role: 'ex-timer' };
                            break;
                        }

                        this.tempData = { status: 'pause', role: 'ex-alarm' };
                        break;
                    }
                    this.tempData = { status: 'stop', value: 0, role: 'timer' };
                    if (!this.parent.basePanel.persistentPageItems[this.id]) {
                        this.parent.basePanel.persistentPageItems[this.id] = this;
                    }
                }
                break;
            }
        }
        if (
            ['screensaver', 'screensaver2', 'screensaver3', 'screensaver5', 'popupNotify', 'popupNotify2'].indexOf(
                this.parent.card,
            ) !== -1
        ) {
            if (!this.parent.basePanel.persistentPageItems[this.id]) {
                if (this.config.modeScr) {
                    switch (this.config.modeScr) {
                        case 'left':
                        case 'bottom':
                        case 'indicator':
                        case 'alternate':
                        case 'favorit':
                        case 'mainIcon':
                            break;
                        case 'mricon':
                            break;
                        case 'time':
                        case 'date':
                            this.neverDeactivateTrigger = true;
                            break;
                    }
                }

                this.parent.basePanel.persistentPageItems[this.id] = this;
                await this.controller.statesControler.activateTrigger(this);
            }
        }
        // search for alexa devices
        if (this.config.role === 'alexa-speaker') {
            const id = (this.parent as PageMedia).items[0].ident ?? '';
            const arr = id.split('.').slice(0, 3);
            const str = arr.join('.');
            const devices =
                str && arr.length === 3
                    ? await this.adapter.getObjectViewAsync('system', 'device', {
                          startkey: `${str}.`,
                          endkey: `${str}${String.fromCharCode(0xff_fd)}`,
                      })
                    : { rows: [] };
            this.tempData = [];
            if (devices && devices.rows && devices.rows.length > 0) {
                if (this.dataItems && this.dataItems.type === 'input_sel') {
                    const data = this.dataItems.data;
                    let filter = ((await data?.valueList?.getObject()) as string[] | null) || null;
                    filter = Array.isArray(filter) && filter.length > 0 ? filter : null;
                    for (const instance of devices.rows) {
                        if (instance && instance.value && instance.id && instance.id.split('.').length === 4) {
                            if (await this.adapter.getForeignObjectAsync(`${instance.id}.Player`)) {
                                const name =
                                    typeof instance.value.common.name === 'object'
                                        ? instance.value.common.name.en
                                        : instance.value.common.name;
                                if (!filter || filter.includes(name)) {
                                    this.log.debug(`Alexa device: ${name} deviceId: ${instance.id}`);
                                    this.tempData.push({
                                        id: instance.id,
                                        name: name,
                                    });
                                }
                            }
                        }
                    }
                }
                this.log.debug(`Alexa devices found: ${this.tempData.length} frosm ${devices.rows.length}`);
            }
        } else if (
            this.config.role === 'alexa-playlist' &&
            this.dataItems &&
            this.dataItems.type === 'input_sel' &&
            this.parent.card === 'cardMedia'
        ) {
            const states = await this.getAlexaPlaylistStates();
            if (states) {
                this.tempData = states;
            }
        }
    }

    /**
     * Reads the Music-Provider state ids of the currently selected Echo device
     * (currentItem of the media page, otherwise its first item).
     *
     * @returns the state ids, undefined if there is no device or no states
     */
    private async getAlexaPlaylistStates(): Promise<string[] | undefined> {
        const ident = getMediaDeviceIdent(this.parent);
        if (!ident) {
            return undefined;
        }
        const states = await this.adapter.getForeignStatesAsync(`${ident}.Music-Provider.*`);
        return states ? Object.keys(states) : undefined;
    }

    /**
     * Icon colour of a light. On and off colour decide on their own: a colour the user set for `icon.true` /
     * `icon.false` is used, a theme default (or no colour) keeps the automatic - lamp colour (hue), colour
     * temperature (ct) or the theme colour. The on/off state decides on or off, the dimmer only dims the on
     * colour perceptually (Color.dimPerceptual, minimum 30).
     *
     * @param item data of the light
     * @param v on/off state, null without one - then the dimmer (> 0) decides, without dimmer the lamp is on
     * @param dimmer brightness, null without dimmer
     * @param colorMode colour mode of the lamp
     * @param rgb colour of the lamp, null without one
     * @returns the icon colour as decimal RGB565 string
     */
    private async getLightIconColor(
        item: NSPanel.PageItemLightDataItems['data'],
        v: boolean | null,
        dimmer: number | null,
        colorMode: 'ct' | 'hue' | 'none',
        rgb: RGB | null,
    ): Promise<string> {
        const isOn = v ?? (dimmer != null ? dimmer > 0 : true);
        if (!isOn) {
            const offColor = item.icon?.false?.color;
            const userOff = offColor && !offColor.isThemeDefault ? await offColor.getRGBValue() : null;
            return userOff
                ? String(Color.rgb_dec565(userOff))
                : await tools.getIconEntryColor(item.icon, false, Color.Yellow);
        }
        const onColor = item.icon?.true?.color;
        const userOn = onColor && !onColor.isThemeDefault ? await onColor.getRGBValue() : null;
        if (userOn) {
            return String(Color.rgb_dec565(dimmer != null ? Color.dimPerceptual(userOn, dimmer) : userOn));
        }
        if (colorMode === 'hue' && rgb) {
            return String(Color.rgb_dec565(dimmer != null ? Color.dimPerceptual(rgb, dimmer) : rgb));
        }
        if (colorMode === 'ct') {
            const ct = await tools.getTemperaturColorFromValue(item.ct, dimmer ?? 100, 'perceptual');
            if (ct) {
                return ct;
            }
        }
        if (dimmer != null) {
            const base = (onColor && (await onColor.getRGBValue())) ?? Color.Yellow;
            return String(Color.rgb_dec565(Color.dimPerceptual(base, dimmer)));
        }
        return await tools.getIconEntryColor(item.icon, true, Color.Yellow);
    }

    /**
     * true when the screensaver shows the name (displayName) of this item. The HMIs and the web panel ignore it for
     * indicators (screensaver2/5) and for favorit/left of screensaver2 - the payload leaves it empty there, so a
     * change of it does not resend anything. Other pages and screensaver kinds: always true.
     *
     * @returns false when the name of this item is not shown
     */
    screensaverShowsName(): boolean {
        const place = this.config?.modeScr;
        if (isKnobModel(this.basePanel?.info?.nspanel?.model)) {
            // the name of the chosen item stands in the middle
            return true;
        }
        if (place === 'indicator') {
            return false;
        }
        if ((place === 'favorit' || place === 'left') && this.parent.card === 'screensaver2') {
            return false;
        }
        return true;
    }

    /**
     * true when the screensaver shows the value (optionalValue) of this item. The HMIs and the web panel ignore it
     * for indicators (screensaver2/5). Icon and color still follow the value. Other places and pages: always true.
     *
     * @returns false when the value of this item is not shown
     */
    screensaverShowsValue(): boolean {
        if (this.config?.modeScr === 'indicator') {
            return this.screensaverShowsIndicatorText();
        }
        return true;
    }

    /**
     * true when this indicator shows its value as text below the icon (ScreensaverEntityShowText): only the
     * screensaver `tiles` (HMI page screensaver5) has this layout - screensaver2 would not draw the value, so it stays
     * empty there like without the option. The value is built like the one of a bottom item, also for a button
     * indicator, and the value text of the role `combined` goes into the value field instead of the icon field.
     *
     * A knob shows every indicator with its value, there the option is not needed.
     *
     * @returns true for an indicator with the option on screensaver5
     */
    screensaverShowsIndicatorText(): boolean {
        return (
            this.config?.modeScr === 'indicator' &&
            (this.config.screensaverShowText === true || isKnobModel(this.basePanel?.info?.nspanel?.model)) &&
            this.parent.card === 'screensaver5'
        );
    }

    /**
     * The item as it is sent: 6 fields. A knob gets it with two colors ({@link getKnobPayload}).
     *
     * @param skipEnabledCheck build it also for a disabled item
     * @returns the item, '' for a disabled one
     */
    async getPageItemPayload(skipEnabledCheck: boolean = false): Promise<string> {
        const payload = await this.buildPageItemPayload(skipEnabledCheck);
        return isKnobModel(this.basePanel?.info?.nspanel?.model) ? await this.getKnobPayload(payload) : payload;
    }

    /**
     * The item for the panel model `knob`: the color field takes the second color of the icon (`color2`), the value of
     * a blind (icons and releases of its buttons) stays empty - the popup brings it.
     *
     * @param payload the item for every other panel
     * @returns the item for the knob
     */
    private async getKnobPayload(payload: string): Promise<string> {
        const fields = payload.split('~');
        if (fields.length !== KNOB_ITEM_FIELDS || !fields[0]) {
            return payload;
        }
        if (fields[0] === 'shutter' || fields[0] === 'shutter2') {
            fields[5] = '';
        }
        const top = await this.getSecondIconColor(fields[3]);
        if (top !== undefined) {
            fields[3] = knobTwoColors(fields[3], top);
        }
        return fields.join('~');
    }

    /**
     * The second color that belongs to the color the icon is shown with. A color from a scale or of a lamp (hue, color
     * temperature, dimmed) is none of the configured ones - then there is no second color.
     *
     * @param color color field of the item (RGB565)
     * @returns the second color (RGB565), undefined for none
     */
    private async getSecondIconColor(color: string): Promise<string | undefined> {
        const data = this.dataItems?.data;
        const icon = data && 'icon' in data ? data.icon : undefined;
        if (!icon || !data || (!icon.true?.color2 && !icon.false?.color2) || (await icon.scale?.getObject())) {
            return undefined;
        }
        const isOn = (await icon.true?.color?.getRGBDec()) === color;
        const isOff = (await icon.false?.color?.getRGBDec()) === color;
        if (!isOn && !isOff) {
            return undefined;
        }
        // the same color for on and off: the state decides
        const on =
            isOn && isOff && 'entity1' in data ? ((await tools.getValueEntryBoolean(data.entity1)) ?? true) : isOn;
        return (await (on ? icon.true : icon.false)?.color2?.getRGBDec()) ?? undefined;
    }

    /** What the knob needs to know about a second function of this item, see hasKnobSecondFunction */
    get knobTraits(): KnobItemTraits {
        const entry = this.dataItems;
        return {
            role: this.config?.role,
            longPress:
                !!this.config?.deviceDetails ||
                (!!entry &&
                    (entry.type === 'button' || entry.type === 'switch') &&
                    !!(entry.data.longPress || entry.data.setNaviLongPress)),
        };
    }

    private async buildPageItemPayload(skipEnabledCheck: boolean): Promise<string> {
        await this.controller.statesControler.activateTrigger(this);
        this.lastPopupType = undefined;
        if (this.dataItems && this.config) {
            this.visibility = false;
            this.triggerParent = true;
            const entry = this.dataItems;
            const message: Partial<NSPanel.MessageItem> = {};
            message.intNameEntity = this.id;
            if (!skipEnabledCheck && !(await this.isEnabled())) {
                return '';
            }
            switch (entry.type) {
                case 'light':
                case 'light2': {
                    const item = entry.data;
                    if (this.config.role === 'volume.mute') {
                        message.type = 'light';
                    } else {
                        // a plain light / socket has no popup: on the grid pages and on the device page (where a
                        // light would open popupLight when held) it is a switch
                        message.type =
                            (isCardGridType(this.parent.card) || isCardDeviceType(this.parent.card)) &&
                            (this.config.role === 'light' || this.config.role === 'socket')
                                ? 'switch'
                                : this.parent.basePanel.overrideLightPopup
                                  ? this.parent.basePanel.lightPopupV2 && this.parent.basePanel.meetsVersion('4.7.5')
                                      ? 'light2'
                                      : 'light'
                                  : entry.type;
                    }
                    const v = await tools.getValueEntryBoolean(item.entity1);
                    const dimmer = (item.dimmer && item.dimmer.value && (await item.dimmer.value.getNumber())) ?? null;
                    if (this.config.role === 'volume.mute') {
                        message.icon = await tools.getIconEntryValue(item.icon, !!v, 'volume-high');
                        message.optionalValue = v ? '1' : '0';
                        message.iconColor = await tools.getIconEntryColor(item.icon, !!v, Color.on, Color.off);
                    } else {
                        let rgb: RGB | null =
                            (await tools.getRGBfromRGBThree(item)) ??
                            (item.color && item.color.true && (await item.color.true.getRGBValue())) ??
                            null;
                        const nhue = (item.hue && (await item.hue.getNumber())) ?? null;
                        if (rgb === null && nhue) {
                            rgb = Color.hsv2RGB(nhue, 1, 1) ?? null;
                        }
                        message.icon = await tools.getIconEntryValue(item.icon, v, '', '');
                        let colorMode: 'ct' | 'hue' | 'none' = !item.colorMode
                            ? 'none'
                            : (await item.colorMode.getBoolean())
                              ? 'hue'
                              : 'ct';

                        if (colorMode === 'none') {
                            const ctState = item.ct && item.ct.value && (await item.ct.value.getState());
                            const colorState =
                                (item.Red && (await item.Red.getState())) ??
                                (item.Green && (await item.Green.getState())) ??
                                (item.Blue && (await item.Blue.getState())) ??
                                (item.color && item.color.true && (await item.color.true.getState())) ??
                                (item.hue && (await item.hue.getState())) ??
                                null;
                            if (ctState && colorState) {
                                if (ctState.ts > colorState.ts) {
                                    colorMode = 'ct';
                                } else {
                                    colorMode = 'hue';
                                }
                            } else if (ctState) {
                                colorMode = 'ct';
                            } else if (colorState) {
                                colorMode = 'hue';
                            }
                        }

                        message.iconColor = await this.getLightIconColor(item, v, dimmer, colorMode, rgb);
                        if (v) {
                            message.optionalValue = '1';
                        } else {
                            message.optionalValue = '0';
                        }
                    }
                    message.displayName = await tools.getHeadlineText(
                        item,
                        message.displayName ?? '',
                        (text: string): string => this.library.getTranslation(text),
                    );
                    return tools.getItemMesssage(message);
                }
                case 'shutter': {
                    const item = entry.data;

                    message.type = 'shutter';

                    let value: boolean | number | null = await tools.getValueEntryNumber(item.entity1);
                    if (value === null) {
                        value = await tools.getValueEntryBoolean(item.entity1);
                    } else {
                        value = !this.adapter.config.shutterClosedIsZero ? 100 - value : value;
                    }
                    if (value === null) {
                        this.log.warn(`Entity ${this.config.role} has no value! No Actual or Set`);
                        break;
                    }
                    message.icon = await tools.getIconEntryValue(item.icon, value, 'window-open');
                    message.iconColor = await tools.getIconEntryColor(item.icon, value, Color.White);
                    const optionalValue = item.valueList
                        ? await item.valueList.getObject()
                        : [
                              'arrow-up', //up
                              'stop', //stop
                              'arrow-down', //down
                          ];
                    let optionalValueC =
                        Array.isArray(optionalValue) && optionalValue.every(a => typeof a === 'string')
                            ? [...optionalValue]
                            : ['', '', ''];
                    optionalValueC = optionalValueC.splice(0, 3).map(a => (a ? Icons.GetIcon(a) : a));
                    optionalValueC.forEach((a, i) => {
                        if (a) {
                            optionalValueC[i + 3] = this.tempData[i] ? 'enable' : 'disable';
                        } else {
                            optionalValueC[i] = '';
                            optionalValueC[i + 3] = 'disable';
                        }
                    });

                    // boolean status: true = open (up disabled), false = closed (down disabled)
                    const isOpen = typeof value === 'boolean' ? value : value === 100;
                    const isClosed = typeof value === 'boolean' ? !value : value === 0;
                    optionalValueC[3] = isOpen ? 'disable' : optionalValueC[3];
                    optionalValueC[5] = isClosed ? 'disable' : optionalValueC[5];
                    message.optionalValue = optionalValueC.join('|');
                    message.displayName = await tools.getHeadlineText(
                        item,
                        message.displayName ?? '',
                        (text: string): string => this.library.getTranslation(text),
                    );
                    return tools.getItemMesssage(message);
                }
                case 'shutter2': {
                    const item = entry.data;

                    message.type = 'shutter2';

                    let value: boolean | number | null = await tools.getValueEntryNumber(item.entity1);
                    if (value === null) {
                        value = await tools.getValueEntryBoolean(item.entity1);
                    } else {
                        value = !this.adapter.config.shutterClosedIsZero ? 100 - value : value;
                    }
                    if (value === null) {
                        this.log.warn(`Entity ${this.config.role} has no value! No Actual or Set`);
                        break;
                    }
                    message.icon = await tools.getIconEntryValue(item.icon, value, 'window-open');
                    message.iconColor = await tools.getIconEntryColor(item.icon, value, Color.White);
                    const optionalValue = [
                        item?.up ? 'arrow-up' : '', //up
                        item?.stop ? 'stop' : '', //stop
                        item?.down ? 'arrow-down' : '', //down
                    ];
                    let optionalValueC =
                        Array.isArray(optionalValue) && optionalValue.every(a => typeof a === 'string')
                            ? [...optionalValue]
                            : ['', '', ''];
                    optionalValueC = optionalValueC.splice(0, 3).map(a => (a ? Icons.GetIcon(a) : a));
                    optionalValueC.forEach((a, i) => {
                        if (a) {
                            optionalValueC[i + 3] = optionalValueC[i] ? 'enable' : 'disable';
                        } else {
                            optionalValueC[i] = '';
                            optionalValueC[i + 3] = 'disable';
                        }
                    });

                    // boolean status: true = open (up disabled), false = closed (down disabled)
                    const isOpen = typeof value === 'boolean' ? value : value === 100;
                    const isClosed = typeof value === 'boolean' ? !value : value === 0;
                    optionalValueC[3] = isOpen ? 'disable' : optionalValueC[3];
                    optionalValueC[5] = isClosed ? 'disable' : optionalValueC[5];
                    message.optionalValue = optionalValueC.join('|');
                    message.displayName = await tools.getHeadlineText(
                        item,
                        message.displayName ?? '',
                        (text: string): string => this.library.getTranslation(text),
                    );
                    return tools.getItemMesssage(message);
                }
                case 'number': {
                    if (entry.type === 'number') {
                        // This code handles the 'number' type entry for the PageItem.
                        // It retrieves the necessary data and constructs a message payload for the number entry.
                        // The min and max values are used to define the range for the number display.
                        const item = entry.data;
                        message.type = 'number';
                        const number = (await tools.getValueEntryNumber(item.entity1, false)) ?? 0;
                        const value = (item.switch1 && (await item.switch1.getBoolean())) ?? null;
                        message.displayName = this.library.getTranslation(
                            (await tools.getEntryTextOnOff(item.text, true)) ?? '',
                        );
                        message.icon =
                            entry.role === 'textNotIcon'
                                ? ((await tools.getIconEntryValue(item.icon, value, '', null, true)) ?? '')
                                : ((await tools.getIconEntryValue(item.icon, value !== true, '')) ?? '');
                        message.iconColor =
                            (await tools.getIconEntryColor(item.icon, value !== true, Color.HMIOn)) ?? '';
                        let min = item.entity1 && item.entity1.value && item.entity1.value.common.min;
                        let max = item.entity1 && item.entity1.value && item.entity1.value.common.max;
                        min = (item.minValue1 && (await item.minValue1.getNumber())) ?? min ?? 0;
                        max = (item.maxValue1 && (await item.maxValue1.getNumber())) ?? max ?? 100;
                        return tools.getPayloadRemoveTilde(
                            message.type,
                            message.intNameEntity,
                            message.icon,
                            message.iconColor,
                            message.displayName,
                            `${number}|${min}|${max}`,
                        );
                    }
                    break;
                }
                /**
                 * entity1 is value to calculate color
                 * entity2 is display value
                 */
                case 'text':
                case 'button':
                case 'switch': {
                    /**
                     * Alles was einen Druckfläche sein kann. D
                     */
                    if (entry.type === 'text' || entry.type === 'button' || entry.type === 'switch') {
                        const item = entry.data;
                        let value: boolean | number | null = await tools.getValueEntryNumber(item.entity1, true);
                        if (value === null) {
                            value = await tools.getValueEntryBoolean(item.entity1);
                        }
                        if (value === null) {
                            value = true;
                        }
                        if (entry.role === 'alexa-move-music') {
                            // the switch lives in memory on the media page, not in a state
                            value = hasMoveMusic(this.parent) ? this.parent.moveMusic : true;
                        }
                        // 2values: entity1 / the mean decide the color only - 0 must not switch icon and text to false
                        const showIcon = entry.role === '2values' ? true : value;
                        // the screensaver does not show name / value everywhere: not built, sent empty (see below)
                        const showsName = this.screensaverShowsName();
                        const showsValue = this.screensaverShowsValue();
                        // indicator with text: the value like a bottom item (text), not 1/0 of a button / switch
                        const valueAsText = this.screensaverShowsIndicatorText();
                        // the block has no effect on value
                        if (showsName) {
                            if (entry.role === 'text.states') {
                                const key = value ? 'true' : 'false';
                                const dataitem = item.text?.[key]
                                    ? isDataItem(item.text[key])
                                        ? item.text[key]
                                        : item.text[key].value
                                    : null;
                                const states = dataitem ? await dataitem.getCommonStates() : null;
                                if (states && dataitem) {
                                    const v = await dataitem.getString();
                                    if (v != null && states[v]) {
                                        message.displayName = this.library.getTranslation(states[v]) ?? '';
                                    }
                                }
                            } else {
                                message.displayName = this.library.getTranslation(
                                    (await tools.getEntryTextOnOff(item.text, !!showIcon)) ?? '',
                                );
                            }
                        }
                        if (entry.type === 'switch' && !valueAsText) {
                            message.optionalValue = (value ?? true) ? '1' : '0';
                        } else if (entry.type === 'button' && !valueAsText) {
                            message.optionalValue = (value ?? true) ? '1' : '0';
                            if (isCardEntitiesType(this.parent.card)) {
                                message.optionalValue =
                                    this.library.getTranslation(await tools.getEntryTextOnOff(item.text1, !!value)) ??
                                    message.optionalValue;
                            }
                        } else {
                            switch (entry.role) {
                                case '2values': {
                                    message.optionalValue = ``;
                                    const val1 = await tools.getValueEntryNumber(item.entity1);
                                    const val2 = await tools.getValueEntryNumber(item.entity2);
                                    const unit1 =
                                        item.entity1 && item.entity1.unit && (await item.entity1.unit.getString());
                                    const unit2 =
                                        item.entity2 && item.entity2.unit && (await item.entity2.unit.getString());
                                    if (val1 !== null && val2 !== null) {
                                        message.optionalValue =
                                            String(val1) + (unit1 ?? '') + String(val2) + (unit2 ?? '');
                                        if (typeof value === 'number') {
                                            value = (val1 + val2) / 2;
                                        }
                                    }

                                    break;
                                }
                                case '4values': {
                                    let val = await tools.getValueEntryString(item.entity1);
                                    value = true;
                                    if (val === null) {
                                        value = false;
                                        val = await tools.getValueEntryString(item.entity2);
                                        if (val === null) {
                                            value = true;
                                            val = await tools.getValueEntryString(item.entity3);
                                            if (val === null) {
                                                value = false;
                                                val = await tools.getValueEntryString(item.entity4);
                                            }
                                        }
                                    }
                                    if (val) {
                                        message.optionalValue = this.library.getTranslation(val);
                                    } else {
                                        message.optionalValue = '';
                                    }
                                    break;
                                }
                                case DEVICE_PAGE_PROGRESS_ROLE: {
                                    // progress slot of the device page: the value scaled to 0-100
                                    const progress = item.entity2?.value;
                                    message.optionalValue = String(
                                        devicePageProgressPercent(
                                            progress ? await progress.getNumber() : null,
                                            progress?.common.min,
                                            progress?.common.max,
                                        ),
                                    );
                                    break;
                                }
                                default: {
                                    const optionalValue =
                                        (await tools.getValueEntryString(item.entity2)) ??
                                        (await tools.getEntryTextOnOff(item.text1, value)) ??
                                        '';
                                    // textRawValue: a name (e.g. of a page) named like a translation key stays the name
                                    message.optionalValue =
                                        entry.role === 'textRawValue'
                                            ? optionalValue
                                            : this.library.getTranslation(optionalValue);
                                }
                            }
                        }

                        /*if (
                            
                            !this.parent.card.startsWith('screensaver') &&
                            entry.type === 'button' &&
                            entry.data.entity1 &&
                            entry.data.entity1.set &&
                            entry.data.entity1.set.common &&
                            entry.data.entity1.set.common.role &&
                            entry.data.entity1.set.common.role.startsWith('switch') &&
                            entry.data.entity1.set.writeable
                        ) {
                            entry.type = 'switch';
                        }*/

                        message.icon = await tools.getIconEntryValue(item.icon, showIcon, 'home');
                        switch (entry.role) {
                            case 'textNotIcon': {
                                message.icon =
                                    (await tools.getIconEntryValue(item.icon, showIcon, '', null, true)) ?? '';

                                break;
                            }
                            case 'iconNotText': {
                                message.icon =
                                    (await tools.getIconEntryValue(item.icon, showIcon, '', null, false)) ?? '';
                                break;
                            }
                            case 'battery': {
                                const val = (await tools.getValueEntryBoolean(item.entity3)) ?? false;
                                message.icon = (await tools.getIconEntryValue(item.icon, val, '', '', false)) ?? '';

                                break;
                            }
                            case 'battery.power': {
                                // entity3 is the power: negative = charging (icon with flash), the color follows it
                                const power = await tools.getValueEntryNumber(item.entity3);
                                message.icon =
                                    (await tools.getIconEntryValue(
                                        item.icon,
                                        power !== null && power < 0,
                                        '',
                                        '',
                                        false,
                                    )) ?? '';
                                message.iconColor = await tools.getBatteryPowerColor(item.icon, power);
                                break;
                            }
                            case 'combined': {
                                message.icon =
                                    (await tools.getIconEntryValue(item.icon, showIcon, '', null, false)) ?? '';
                                const iconText =
                                    (await tools.getIconEntryValue(item.icon, showIcon, '', null, true)) ?? '';
                                if (valueAsText) {
                                    // indicator with text: the value text below the icon, the icon field only the icon
                                    message.optionalValue = iconText;
                                } else {
                                    message.icon += iconText;
                                }
                                break;
                            }
                            default: {
                                // the icon of a blind by position needs the position, not only open / closed
                                const positionIcon =
                                    typeof showIcon === 'number' &&
                                    (await item.icon?.true?.value?.getString()) === SHUTTER_POSITION_ICON;
                                message.icon =
                                    (await tools.getIconEntryValue(
                                        item.icon,
                                        positionIcon ? showIcon : !!showIcon,
                                        '',
                                        null,
                                        (!isCardEntitiesType(this.parent.card) &&
                                            !this.parent.card.startsWith('screens')) ??
                                            false,
                                    )) ?? '';
                            }
                        }
                        const additionalId = entry.data.additionalId ? await entry.data.additionalId.getString() : '';

                        // set above when the role brings its own color (battery.power)
                        message.iconColor ??= await tools.getIconEntryColor(item.icon, value ?? true, Color.HMIOn);

                        if (entry.type === 'button' && entry.data.confirm) {
                            if (this.confirmClick === 'unlock') {
                                const newValue: string | { text?: string; color?: RGB | string; icon?: string } | null =
                                    (await entry.data.confirm.getObject()) ?? (await entry.data.confirm.getString());
                                if (newValue) {
                                    const text = typeof newValue === 'object' ? newValue.text : newValue;

                                    if (isCardEntitiesType(this.parent.card)) {
                                        if (text) {
                                            message.optionalValue = text;
                                        }
                                    } else if (isCardGridType(this.parent.card)) {
                                        if (typeof newValue === 'string' && text) {
                                            message.icon = Icons.GetIcon(text);
                                        } else {
                                            if (typeof newValue === 'object') {
                                                if (newValue.icon) {
                                                    message.icon = Icons.GetIcon(newValue.icon);
                                                }
                                                if (newValue.color) {
                                                    let color = Color.White;
                                                    if (Color.isRGB(newValue.color)) {
                                                        color = newValue.color;
                                                    } else if (Color.isHex(newValue.color)) {
                                                        color = Color.ConvertHexToRgb(newValue.color);
                                                    }
                                                    message.iconColor = String(Color.rgb_dec565(color));
                                                }
                                            }
                                        }
                                    }
                                }
                                this.confirmClick = Date.now();
                            } else {
                                this.confirmClick = 'lock';
                            }
                        }
                        if (valueAsText && this.config.screensaverShowText !== true) {
                            // knob: a state without texts for on and off is no text, the name stands there instead
                            if (item.entity2?.value?.type === 'boolean' && !item.text1) {
                                message.optionalValue = '';
                            }
                        } else if (valueAsText) {
                            // own fixed text of the indicator (ScreensaverEntityText that is no state, config manager
                            // data.text) instead of the value; a state as text is the value itself (entity2)
                            const own = (await tools.getEntryTextOnOff(item.text, true)) ?? '';
                            if (own !== '') {
                                message.optionalValue = own;
                            }
                        }
                        // the optionalValue above still runs: 2values/4values change value, icon and color follow it
                        return tools.getPayloadRemoveTilde(
                            entry.type,
                            message.intNameEntity + additionalId,
                            message.icon,
                            message.iconColor,
                            showsName ? (message.displayName ?? '') : '',
                            !showsValue
                                ? ''
                                : valueAsText
                                  ? cutToUtf8Bytes(message.optionalValue, SCREENSAVER_INDICATOR_TEXT_MAX_BYTES)
                                  : message.optionalValue,
                        );
                    }

                    break;
                }

                case 'input_sel': {
                    const item = entry.data;
                    message.type = 'input_sel';
                    let value =
                        (await tools.getValueEntryNumber(item.entityInSel)) ??
                        (await tools.getValueEntryBoolean(item.entityInSel));
                    if (entry.role === 'alexa-speaker') {
                        value = (this.parent as PageMedia).currentItem === (this.parent as PageMedia).items[0];
                    }
                    message.icon = await tools.getIconEntryValue(item.icon, !!(value ?? true), 'gesture-tap-button');

                    message.iconColor =
                        (await tools.getIconEntryColor(item.icon, !!(value ?? true), Color.HMIOff)) ?? Color.HMIOn;
                    message.displayName = await tools.getHeadlineText(
                        item,
                        message.displayName ?? '',
                        (text: string): string => this.library.getTranslation(text),
                    );
                    message.optionalValue = this.library.getTranslation(
                        (await tools.getEntryTextOnOff(item.text, !!(value ?? true), true)) ?? 'PRESS',
                    );
                    return tools.getItemMesssage(message);
                }
                case 'fan':
                    {
                        if (entry.type === 'fan') {
                            const item = entry.data;
                            message.type = 'fan';
                            //const speed = (await tools.getValueEntryNumber(item.speed, true)) ?? null;
                            const value = (await tools.getValueEntryBoolean(item.entity1)) ?? null;
                            message.displayName = await tools.getHeadlineText(
                                item,
                                message.displayName ?? '',
                                (text: string): string => this.library.getTranslation(text),
                            );
                            message.icon = (await tools.getIconEntryValue(item.icon, value, '')) ?? '';
                            message.iconColor = (await tools.getIconEntryColor(item.icon, value, Color.HMIOn)) ?? '';
                            /*const min =
                        (item.entity1 && item.entity1.minScale && (await item.entity1.minScale.getNumber())) ?? 0;
                        const max =
                        (item.entity1 && item.entity1.maxScale && (await item.entity1.maxScale.getNumber())) ?? 100;
                        */
                            return tools.getPayloadRemoveTilde(
                                message.type,
                                message.intNameEntity,
                                message.icon,
                                message.iconColor,
                                message.displayName,
                                value ? '1' : '0',
                            );
                        }
                    }
                    break;

                /**
                 * 3 Funktionen
                 * 1. Countdown
                 * 2. Wecker stellen
                 * 3. Countdown anzeigen
                 */
                case 'timer': {
                    if (entry.type === 'timer') {
                        const item = entry.data;
                        message.type = 'timer';
                        const { opt, on } = await this.getTimerListValue(item);
                        // the screensaver timer does not use the STATUS of the channel
                        const s =
                            this.tempData?.role !== 'ss-timer' && item.setValue2 && (await item.setValue2.getNumber());
                        const v = typeof s === 'number' ? s > 1 : on;
                        {
                            message.iconColor = await tools.getIconEntryColor(item.icon, v, Color.White);
                            message.icon = await tools.getIconEntryValue(item.icon, v, 'gesture-tap-button');
                            if (entry.useValue) {
                                // value instead of icon: the remaining time replaces the icon, like the clock
                                const text = await this.drawTimerIconText(item);
                                if (text !== undefined) {
                                    message.icon = text + (await this.timerIconTextSuffix(entry, text));
                                }
                            }
                            message.optionalValue = this.library.getTranslation(
                                (await tools.getEntryTextOnOff(item.text, on)) ?? opt,
                            );

                            message.displayName = await tools.getHeadlineText(
                                item,
                                message.displayName ?? '',
                                (text: string): string => this.library.getTranslation(text),
                            );
                            return tools.getPayloadRemoveTilde(
                                message.type,
                                message.intNameEntity,
                                message.icon,
                                message.iconColor,
                                message.displayName,
                                message.optionalValue,
                            );
                        }
                    }
                    break;
                }
                case 'empty': {
                    return tools.getPayloadRemoveTilde('', 'delete', '', '', '', '');
                }
            }
        }
        this.log.warn(
            `Something went wrong on ${this.id} type: ${this.config && this.config.type} role: ${this.dataItems && this.dataItems.role} dataitems.type: ${this.dataItems && this.dataItems.type}!`,
        );
        return '~~~~~';
    }

    getDetailPayload(message: Partial<NSPanel.entityUpdateDetailMessage>): string {
        this.triggerParent = false;
        if (!message.type) {
            return '';
        }
        switch (message.type) {
            case '2Sliders': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: '2Sliders',
                    icon: '',
                    entityName: 'test',
                    slidersColor: 'disable',
                    buttonState: 'disable',
                    slider1Pos: 'disable',
                    slider2Pos: 'disable',
                    hueMode: false,
                    hue_translation: '',
                    slider2Translation: '',
                    slider1Translation: '',
                    popup: false,
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    result.icon ?? '',
                    result.slidersColor,
                    result.buttonState === 'disable' ? 'disable' : result.buttonState ? '1' : '0',
                    String(result.slider1Pos),
                    String(result.slider2Pos),
                    result.hueMode ? 'enable' : 'disable',
                    result.hue_translation,
                    result.slider2Translation,
                    result.slider1Translation,
                    result.popup ? 'enable' : 'disable',
                );
            }
            case 'insel': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'insel',
                    entityName: '',
                    headline: '',
                    textColor: String(Color.rgb_dec565(Color.White)),
                    currentState: '',
                    list: '',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail2',
                    result.entityName,
                    '',
                    result.textColor,
                    result.headline,
                    result.currentState,
                    result.list,
                );
            }
            case 'popupThermo': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupThermo',
                    entityName: '',
                    headline: '',
                    currentState: '',
                    list: '',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    result.headline,
                    result.entityName,
                    result.currentState,
                    result.list,
                );
            }
            case 'popupFan': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupFan',
                    entityName: '',
                    icon: '',
                    iconColor: '',
                    buttonstate: '',
                    slider1: '',
                    slider1Max: '',
                    speedText: '',
                    mode: '',
                    modeList: '',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    result.icon,
                    result.iconColor,
                    result.buttonstate,
                    result.slider1,
                    result.slider1Max,
                    result.speedText,
                    result.mode,
                    result.modeList,
                );
            }
            case 'popupTimer': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupTimer',
                    entityName: '',
                    iconColor: '',
                    minutes: '',
                    seconds: '',
                    editable: '0',
                    action1: '',
                    action2: '',
                    action3: '',
                    text1: '',
                    text2: '',
                    text3: '',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    '',
                    result.iconColor,
                    result.entityName,
                    result.minutes,
                    result.seconds,
                    result.editable,
                    result.action1,
                    result.action2,
                    result.action3,
                    result.text1,
                    result.text2,
                    result.text3,
                );
            }
            case 'popupShutter': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupShutter',
                    entityName: '',
                    pos1: '',
                    text2: '',
                    pos1text: '',
                    icon: '',
                    iconL1: '',
                    iconM1: '',
                    iconR1: '',
                    statusL1: 'disable',
                    statusM1: 'disable',
                    statusR1: 'disable',
                    pos2text: '',
                    iconL2: '',
                    iconM2: '',
                    iconR2: '',
                    statusL2: 'disable',
                    statusM2: 'disable',
                    statusR2: 'disable',
                    pos2: 'disable',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    result.pos1,
                    result.text2,
                    result.pos1text,
                    result.icon,
                    result.iconL1,
                    result.iconM1,
                    result.iconR1,
                    result.statusL1,
                    result.statusM1,
                    result.statusR1,
                    result.pos2text,
                    result.iconL2,
                    result.iconM2,
                    result.iconR2,
                    result.statusL2,
                    result.statusM2,
                    result.statusR2,
                    result.pos2,
                );
            }
            case 'popupShutter2': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupShutter2',
                    entityName: '',
                    pos1: '',
                    text2: '',
                    pos1text: '',
                    icon: '',
                    iconT1: '',
                    iconM1: '',
                    iconB1: '',
                    statusT1: 'disable',
                    statusM1: 'disable',
                    statusB1: 'disable',
                    iconT2: '',
                    iconT2Color: '',
                    iconT2Enable: 'disable',
                    iconM2: '',
                    iconM2Color: '',
                    iconM2Enable: 'disable',
                    iconB2: '',
                    iconB2Color: '',
                    iconB2Enable: 'disable',
                    shutterTyp: 'shutter',
                    shutterClosedIsZero: this.adapter.config.shutterClosedIsZero ? '1' : '0',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    result.pos1,
                    result.text2,
                    result.pos1text,
                    result.icon,
                    result.iconT1,
                    result.iconM1,
                    result.iconB1,
                    result.statusT1,
                    result.statusM1,
                    result.statusB1,
                    result.iconT2,
                    result.iconT2Color,
                    result.iconT2Enable,
                    result.iconM2,
                    result.iconM2Color,
                    result.iconM2Enable,
                    result.iconB2,
                    result.iconB2Color,
                    result.iconB2Enable,
                    result.shutterTyp,
                    result.shutterClosedIsZero,
                );
            }
            case 'popupSlider': {
                let result: NSPanel.entityUpdateDetailMessage = {
                    type: 'popupSlider',
                    entityName: '',
                    tSlider1: '',
                    tIconS1M: '',
                    tIconS1P: '',
                    hSlider1CurVal: '',
                    hSlider1MinVal: '',
                    hSlider1MaxVal: '',
                    hSlider1ZeroVal: '',
                    hSlider1Step: '',
                    hSlider1Visibility: 'disable',
                    tSlider2: '',
                    tIconS2M: '',
                    tIconS2P: '',
                    hSlider2CurVal: '',
                    hSlider2MinVal: '',
                    hSlider2MaxVal: '',
                    hSlider2ZeroVal: '',
                    hSlider2Step: '',
                    hSlider2Visibility: 'disable',
                    tSlider3: '',
                    tIconS3M: '',
                    tIconS3P: '',
                    hSlider3CurVal: '',
                    hSlider3MinVal: '',
                    hSlider3MaxVal: '',
                    hSlider3ZeroVal: '',
                    hSlider3Step: '',
                    hSlider3Visibility: 'disable',
                };
                result = {
                    ...result,
                    ...Object.fromEntries(Object.entries(message).filter(([_, v]) => v !== undefined)),
                };
                return tools.getPayloadRemoveTilde(
                    'entityUpdateDetail',
                    result.entityName,
                    result.tSlider1,
                    result.tIconS1M,
                    result.tIconS1P,
                    result.hSlider1CurVal,
                    result.hSlider1MinVal,
                    result.hSlider1MaxVal,
                    result.hSlider1ZeroVal,
                    result.hSlider1Step,
                    result.hSlider1Visibility,
                    result.tSlider2,
                    result.tIconS2M,
                    result.tIconS2P,
                    result.hSlider2CurVal,
                    result.hSlider2MinVal,
                    result.hSlider2MaxVal,
                    result.hSlider2ZeroVal,
                    result.hSlider2Step,
                    result.hSlider2Visibility,
                    result.tSlider3,
                    result.tIconS3M,
                    result.tIconS3P,
                    result.hSlider3CurVal,
                    result.hSlider3MinVal,
                    result.hSlider3MaxVal,
                    result.hSlider3ZeroVal,
                    result.hSlider3Step,
                    result.hSlider3Visibility,
                );
            }
        }
        return '';
    }
    async isEnabled(): Promise<boolean> {
        if (this.config && this.dataItems) {
            const entry = this.dataItems;
            if (entry.data?.enabled) {
                if (this.config?.role === 'isDismissiblePerEvent') {
                    if (this.tempData?.isDismissiblePerEvent) {
                        return false;
                    }
                }
                const val = await tools.getEnabled(entry.data.enabled);
                return val ?? true;
            }
        }
        return true;
    }
    async onStateChange(_dp: string, _state: { old: nsPanelState; new: nsPanelState }): Promise<void> {
        if (this.tempData?.role === 'timer') {
            await this.onInternalTimerState(_dp, _state.new.val);
        }
        // the states of this item already read the new value
        this.notifyClockSource();
        if (_state.old.val !== _state.new.val) {
            if (this.config?.role === 'isDismissiblePerEvent') {
                if (this.dataItems?.data?.enabled) {
                    if (Array.isArray(this.dataItems.data.enabled)) {
                        let found = false;
                        for (const en of this.dataItems.data.enabled) {
                            if (en && 'dp' in en.options && en.options.dp === _dp) {
                                found = true;
                            }
                        }
                        if (found) {
                            const val = await tools.getEnabled(this.dataItems.data.enabled);
                            if (!val) {
                                this.tempData = { ...this.tempData, isDismissiblePerEvent: false };
                            }
                        }
                    } else {
                        const en = this.dataItems.data.enabled;
                        if ('dp' in en.options && en.options.dp === _dp) {
                            const val = await tools.getEnabled(en);
                            if (!val) {
                                this.tempData = { ...this.tempData, isDismissiblePerEvent: false };
                            }
                        }
                    }
                }
            }
        }
    }

    getGlobalDismissibleID(): string | null {
        if (this.config?.role === 'isDismissiblePerEvent') {
            return this.config?.dismissibleIDGlobal || null;
        }
        return null;
    }

    setDismissiblePerEvent(): void {
        if (this.config?.role === 'isDismissiblePerEvent') {
            this.tempData = { ...this.tempData, isDismissiblePerEvent: true };
        }
    }

    /**
     * @returns true when this item uses the timer of the screensaver
     */
    get usesScreensaverTimer(): boolean {
        return this.tempData?.role === 'ss-timer';
    }

    /**
     * Only a real countdown can be the source of the screensaver: counted here, or outside with a STATUS.
     *
     * @returns true when it is one
     */
    isCountdownSource(): boolean {
        return (
            this.tempData?.role === 'timer' ||
            (this.tempData?.role === 'ex-timer' && this.dataItems?.type === 'timer' && !!this.dataItems.data?.setValue2)
        );
    }

    /**
     * Keeps this item while its page is not shown and reports its changes.
     *
     * @param listener called on every change, must not throw
     */
    async useAsClockTimerSource(listener: () => void): Promise<void> {
        this.clockSourceListeners.add(listener);
        this.parent.basePanel.persistentPageItems[this.id] = this;
        await this.controller.statesControler.activateTrigger(this);
    }

    /**
     * @param listener as given to {@link useAsClockTimerSource}
     */
    removeClockTimerSource(listener: () => void): void {
        this.clockSourceListeners.delete(listener);
    }

    private notifyClockSource(): void {
        this.clockSourceListeners.forEach(listener => listener());
    }

    /**
     * @returns the countdown for the screensaver
     */
    async getCountdownView(): Promise<TimerCountdownView> {
        const data = this.dataItems?.type === 'timer' ? this.dataItems.data : undefined;
        if (this.tempData?.role === 'timer') {
            const seconds = this.internalSeconds();
            const base = { remainingMs: seconds * 1000, canStart: true, canStop: true };
            switch (this.tempData.status) {
                case 'run':
                    return { ...base, status: 'running', endTs: this.tempData.endTs };
                case 'expired':
                    return { ...base, status: 'expired' };
                default:
                    return { ...base, status: this.tempData.status === 'pause' && seconds > 0 ? 'paused' : 'off' };
            }
        }
        const status = data?.setValue2 ? await data.setValue2.getNumber() : null;
        const seconds = data ? timerSecondsOf(await this.getTimerActual(data), data.entity1?.value?.common.unit) : 0;
        const view = {
            remainingMs: seconds * 1000,
            canStart: !!data?.setValue2?.writeable && !!data && !!this.getTimerWriteState(data),
            canStop: !!data?.setValue2?.writeable,
        };
        if (status === 2) {
            return { ...view, status: seconds > 0 ? 'running' : 'expired' };
        }
        return { ...view, status: status === 1 && seconds > 0 ? 'paused' : 'off' };
    }

    /**
     * @param seconds duration
     * @returns true when the item was told to start
     */
    async startAsClockTimerSource(seconds: number): Promise<boolean> {
        const view = await this.getCountdownView();
        if (seconds <= 0 || view.status !== 'off' || !view.canStart) {
            return false;
        }
        await this.onCommand('timer-start', timerClockText(seconds));
        await this.onCommand('timer-begin', '');
        return true;
    }

    /**
     * @returns true when the item was told to stop
     */
    async stopAsClockTimerSource(): Promise<boolean> {
        const view = await this.getCountdownView();
        if (view.status === 'off' || !view.canStop) {
            return false;
        }
        await this.onCommand(view.status === 'expired' ? 'timer-finish' : 'timer-clear', '');
        return true;
    }

    /**
     * The internal timer is up and listens to its SET and STATUS, also while its page was never shown. It does not
     * count after a restart: a STATUS left over from before is corrected.
     */
    async activateControlledTimer(): Promise<void> {
        await this.controller.statesControler.activateTrigger(this);
        await this.mirrorInternalStatus();
    }

    /**
     * @returns the STATUS that fits the internal timer: 2 also while expired - the external timer says the same with
     * ACTUAL 0 at STATUS 2, and it stays so until finish
     */
    private internalStatusValue(): number {
        switch (this.tempData?.status) {
            case 'run':
            case 'expired':
                return 2;
            case 'pause':
                return this.tempData.value > 0 ? 1 : 0;
            default:
                return 0;
        }
    }

    /**
     * Writes STATUS only when it differs. The state of the timer is changed before, so the echo of this write is the
     * value {@link onInternalStatus} expects and does nothing.
     */
    private async mirrorInternalStatus(): Promise<void> {
        const status = this.dataItems?.type === 'timer' ? this.dataItems.data?.setValue2 : undefined;
        if (status?.writeable && (await status.getNumber()) !== this.internalStatusValue()) {
            await status.setState(this.internalStatusValue());
        }
    }

    /**
     * After every change of the internal timer: STATUS, source of the screensaver and popup follow.
     */
    private async onInternalTimerChanged(): Promise<void> {
        await this.mirrorInternalStatus();
        this.notifyClockSource();
        await this.drawTimer();
    }

    /**
     * Something other than the time changed: at once the popup or the line of the list, whichever is visible.
     */
    private async drawTimer(): Promise<void> {
        if (this.lastPopupType) {
            await this.onStateTrigger();
        } else if (!this.parent.sleep && this.parent.getVisibility()) {
            await this.parent.onStateTriggerSuperDoNotOverride('timer', this);
        }
    }

    /**
     * One second of the ticker of the page.
     *
     * @returns true when the line of the list has to show more than a new time
     */
    async onTimerTick(): Promise<boolean> {
        let changed = false;
        if (this.tempData?.role === 'ss-timer') {
            const access = await this.parent.basePanel.screenSaver?.getClockTimerAccess();
            changed = access?.selection.status !== this.tempData.lastStatus;
        } else if (this.tempData?.role === 'alexa-timer') {
            const before: unknown = this.tempData.lastStatus;
            changed = (await this.getAlexaTimerAccess())?.selection.status !== before;
        }
        if (this.lastPopupType) {
            await this.onStateTrigger();
            return false;
        }
        return changed;
    }

    /**
     * Starts or continues the internal timer; with no time left it starts from SET. Nothing to count: nothing happens,
     * the first tick would report a finished timer.
     */
    private async startInternalTimer(): Promise<void> {
        const data = this.dataItems?.type === 'timer' ? this.dataItems.data : undefined;
        if (!(this.tempData.value > 0) && data?.entity1?.set) {
            this.tempData.value = timerSecondsOf(await data.entity1.set.getNumber(), data.entity1.set.common.unit);
        }
        if (!(this.tempData.value > 0)) {
            await this.mirrorInternalStatus();
            return;
        }
        this.tempData.status = 'run';
        this.tempData.endTs = Date.now() + this.tempData.value * 1000;
        this.scheduleInternalEnd();
        await this.onInternalTimerChanged();
    }

    /**
     * @returns the time of the internal timer: while it runs out of its end - as every other view of this timer does
     */
    private internalSeconds(): number {
        if (this.tempData?.status === 'run' && this.tempData.endTs) {
            return Math.max(0, Math.ceil((this.tempData.endTs - Date.now()) / 1000));
        }
        return Number(this.tempData?.value) || 0;
    }

    private clearInternalEnd(): void {
        if (this.timeouts.internalEnd) {
            this.adapter.clearTimeout(this.timeouts.internalEnd);
            this.timeouts.internalEnd = undefined;
        }
    }

    /**
     * The end of the internal timer, also while nothing of it is visible: no counting in between.
     */
    private scheduleInternalEnd(): void {
        this.clearInternalEnd();
        // long waits go in steps, larger values overflow the timers of node
        const wait = Math.min(this.tempData.endTs - Date.now(), 86_400_000);
        this.timeouts.internalEnd = this.adapter.setTimeout(
            () => {
                this.timeouts.internalEnd = undefined;
                this.onInternalEnd().catch((err: unknown) => this.log.warn(`${this.name}: timer: ${String(err)}`));
            },
            Math.max(0, wait),
        );
    }

    private async onInternalEnd(): Promise<void> {
        if (this.unload || this.tempData?.status !== 'run') {
            return;
        }
        if (this.internalSeconds() > 0) {
            this.scheduleInternalEnd();
            return;
        }
        // stays expired until finish is pressed - the end is reported now
        this.tempData.value = 0;
        this.tempData.status = 'expired';
        if (this.dataItems && this.dataItems.type == 'timer' && this.dataItems.data) {
            this.dataItems.data.setValue1 && (await this.dataItems.data.setValue1.setStateTrue());
        }
        await this.onInternalTimerChanged();
    }

    /**
     * A state of the channel of an internal timer changed.
     *
     * @param dp state id
     * @param val new value
     */
    private async onInternalTimerState(dp: string, val: unknown): Promise<void> {
        const data = this.dataItems?.type === 'timer' ? this.dataItems.data : undefined;
        const isState = (item: Dataitem | undefined): boolean =>
            !!item && 'dp' in item.options && item.options.dp === dp;
        if (isState(data?.setValue2)) {
            await this.onInternalStatus(Number(val));
        } else if (isState(data?.entity1?.set)) {
            await this.onInternalSet(val, data?.entity1?.set?.common.unit);
        }
    }

    /**
     * STATUS from outside: 2 starts or continues, 1 pauses, 0 cancels. The value of this timer already: nothing to do
     * (that also is the echo of an own write). What can not be done is answered with the value that is true.
     *
     * @param value new value
     */
    private async onInternalStatus(value: number): Promise<void> {
        if (value === this.internalStatusValue()) {
            return;
        }
        if (value === 2) {
            await this.onCommand('timer-begin', '');
        } else if (value === 1 && this.tempData.status === 'run') {
            await this.onCommand('timer-pause', '');
        } else if (value === 0) {
            await this.onCommand('timer-clear', '');
        } else {
            await this.mirrorInternalStatus();
        }
    }

    /**
     * SET from outside: sets the time, a running timer goes on with it, a standing one does not start. 0 cancels.
     *
     * @param val new value
     * @param unit common.unit of SET
     */
    private async onInternalSet(val: unknown, unit: unknown): Promise<void> {
        if (this.tempData.ownSet !== undefined && this.tempData.ownSet === val) {
            // the echo of the time set in the popup
            this.tempData.ownSet = undefined;
            return;
        }
        this.tempData.ownSet = undefined;
        const seconds = timerSecondsOf(typeof val === 'number' ? val : Number(val), unit);
        if (seconds <= 0) {
            await this.onCommand('timer-clear', '');
            return;
        }
        this.tempData.value = seconds;
        if (this.tempData.status === 'run') {
            this.tempData.endTs = Date.now() + seconds * 1000;
            this.scheduleInternalEnd();
        } else if (this.tempData.status === 'expired') {
            this.tempData.status = 'stop';
        }
        await this.onInternalTimerChanged();
    }

    /**
     * The timer of the screensaver of this panel; changes of its states update this item from now on.
     *
     * @returns undefined when there is none, the panel is told once
     */
    private async getScreensaverTimer(): Promise<ClockTimerAccess | undefined> {
        const panel = this.parent.basePanel;
        const saver = panel.screenSaver;
        if (saver !== this.clockTimerSaver) {
            this.clockTimerSaver?.removeClockTimerListener(this.onClockTimerChange);
            saver?.addClockTimerListener(this.onClockTimerChange);
            this.clockTimerSaver = saver;
        }
        const access = await saver?.getClockTimerAccess();
        if (!access && !panelsWarnedAboutClockTimer.has(panel)) {
            panelsWarnedAboutClockTimer.add(panel);
            this.log.warn(
                `${this.name}: 'use the timer of the screensaver' is set, but the screensaver of panel '${panel.friendlyName || panel.name}' has no complete timer. The item stays without buttons.`,
            );
        }
        this.tempData.lastStatus = access?.selection.status;
        this.parent.setTimerTick(this, access?.ticking ?? false);
        return access;
    }

    private onClockTimerChange = (): void => {
        this.refreshClockTimer().catch((err: unknown) => this.log.warn(`${this.name}: timer: ${String(err)}`));
    };

    /**
     * The timer of the Echo device of this item, in the form the timer of the screensaver has; changes of the device
     * update this item from now on.
     *
     * @returns undefined without a device
     */
    private async getAlexaTimerAccess(): Promise<ClockTimerAccess | undefined> {
        const config = this.dataItems?.type === 'timer' ? this.dataItems.alexaTimer : undefined;
        if (!config) {
            return undefined;
        }
        const timer = await this.useAlexaTimer(config);
        const view = timer.getView();
        const now = Date.now();
        const memory = new Map([['alexa', stepTimerItem(undefined, view).memory]]);
        const selection = selectTimer(memory, now);
        const access: ClockTimerAccess = {
            selection,
            ticking: nextTimerWakeMs(memory, selection, false, now) !== undefined,
            canStart: view.status === 'off' && view.canStart,
            canStop: view.status !== 'off' && view.canStop,
        };
        this.tempData.lastStatus = selection.status;
        this.parent.setTimerTick(this, access.ticking);
        return access;
    }

    /**
     * The timer of the Echo device of this item ({@link alexaTimer}), changes of the device update this item from now on.
     * With `followMedia` the device is the one the media page currently controls: after a change the listener moves
     * from the timer of the old device to the one of the new device.
     *
     * @param config `alexaTimer` of the item
     * @returns the timer, its states are read
     */
    private async useAlexaTimer(config: AlexaTimerItemDevice): Promise<AlexaTimer> {
        const device = (config.followMedia && echoDeviceOf(getMediaDeviceIdent(this.parent))) || config;
        if (this.alexaTimer && this.alexaTimer.deviceId !== `${device.instance}.Echo-Devices.${device.serial}`) {
            this.alexaTimer.removeListener(this.onClockTimerChange);
            this.alexaTimer = undefined;
            this.scheduleTimerIconRedraw(undefined);
        }
        if (!this.alexaTimer) {
            this.alexaTimer = this.controller.alexaTimers.get(device);
            this.alexaTimer.addListener(this.onClockTimerChange);
        }
        const timer = this.alexaTimer;
        await timer.ready;
        return timer;
    }

    /**
     * The remaining time a timer item with `useValue` shows instead of its icon, see {@link timerIconText}. The page
     * is sent as a whole only, so it is not redrawn by the ticker of the page each second but once the shown text
     * changes ({@link scheduleTimerIconRedraw}); an open popup keeps the ticker.
     *
     * @param item data of the item
     * @returns the text, undefined = icon
     */
    private async drawTimerIconText(item: NSPanel.PageItemTimerDataItems['data']): Promise<string | undefined> {
        let selection: Pick<TimerSelection, 'status' | 'remainingMs'> | undefined;
        let timed = true;
        switch (this.tempData?.role) {
            case 'alexa-timer':
            case 'ss-timer': {
                selection = (await this.getSharedTimerAccess())?.selection;
                break;
            }
            case 'timer': {
                const endTs = Number(this.tempData.endTs) || 0;
                selection =
                    this.tempData.status === 'run' && endTs > 0
                        ? { status: 'running', remainingMs: endTs - Date.now() }
                        : undefined;
                break;
            }
            case 'ex-timer': {
                // counted outside: every new value of ACTUAL draws the page anyway, STATUS 1 = paused, 0 = off
                timed = false;
                const seconds = timerSecondsOf(await this.getTimerActual(item), item.entity1?.value?.common.unit);
                const status = item.setValue2 ? await item.setValue2.getNumber() : null;
                selection =
                    seconds > 0 && (typeof status !== 'number' || status === 2)
                        ? { status: 'running', remainingMs: seconds * 1000 }
                        : undefined;
                break;
            }
        }
        const text = timerIconText(selection);
        this.parent.setTimerTick(this, false);
        this.scheduleTimerIconRedraw(
            text !== undefined && timed && selection ? nextTextChangeMs(Math.max(1, selection.remainingMs)) : undefined,
        );
        return text;
    }

    /**
     * The font of the remaining time in the icon field - decided only here. The toolbar item of a media page takes that
     * of the clock. On the tiles the font of the item, as items with value instead of icon (textNotIcon) show their
     * value (the text size of the admin, without one the font of the HMI) - but from `100.0` on (5 characters, also
     * `1000` and more) the tile is too narrow for it, then the font of the clock as well.
     *
     * @param entry the timer item
     * @param text the shown remaining time ({@link timerIconText})
     * @returns `¬<font>`, or '' for the font of the HMI
     */
    private async timerIconTextSuffix(entry: NSPanel.PageItemTimerDataItems, text: string): Promise<string> {
        const small = entry.alexaTimer?.followMedia || Number(text) >= TILE_SMALL_FROM_MINUTES;
        const size = small
            ? MEDIA_TIMER_TEXT_SIZE
            : entry.data.icon?.textSize
              ? await entry.data.icon.textSize.getNumber()
              : null;
        return size != null ? `¬${size}` : '';
    }

    /**
     * Next redraw of the page for the remaining time a timer item shows instead of its icon; replaces the one waiting
     * so far. The page draws the item again, which schedules the next one.
     *
     * @param waitMs ms until the shown text changes, undefined = no redraw (no running timer, popup open, device change)
     */
    private scheduleTimerIconRedraw(waitMs: number | undefined): void {
        const waiting = this.timeouts[TIMER_ICON_TIMEOUT];
        if (waiting) {
            this.adapter.clearTimeout(waiting);
            this.timeouts[TIMER_ICON_TIMEOUT] = undefined;
        }
        if (waitMs === undefined || this.unload) {
            return;
        }
        this.timeouts[TIMER_ICON_TIMEOUT] = this.adapter.setTimeout(() => {
            this.timeouts[TIMER_ICON_TIMEOUT] = undefined;
            if (
                this.unload ||
                this.adapter.unload ||
                this.lastPopupType ||
                this.parent.sleep ||
                !this.parent.getVisibility()
            ) {
                return;
            }
            void this.parent
                .onStateTriggerSuperDoNotOverride('timer', this)
                .catch((err: unknown) => this.log.warn(`${this.name}: timer: ${String(err)}`));
        }, waitMs + 1);
    }

    /**
     * The alarm of the Echo device of this item in the form of the alarm clock mode (`ex-alarm`); changes of the alarms
     * update this item from now on. A fixed alarm that does not exist is told once in the log.
     *
     * @returns the alarm, its time and what the popup may do
     */
    private async getAlexaAlarmView(): Promise<{
        entry: AlexaAlarmEntry | undefined;
        hour: number;
        minute: number;
        status: number | undefined;
        canStatus: boolean;
        canSet: boolean;
    }> {
        const none = { entry: undefined, hour: 0, minute: 0, status: undefined, canStatus: false, canSet: false };
        const config = this.dataItems?.type === 'timer' ? this.dataItems.alexaTimer : undefined;
        if (!config) {
            return none;
        }
        if (!this.alexaAlarms) {
            this.alexaAlarms = this.controller.alexaTimers.getAlarms(config);
            this.alexaAlarms.addListener(this.onClockTimerChange);
            await this.alexaAlarms.ready;
        }
        const selection = this.alexaAlarms.select(config.alarmId);
        if (selection.missing && !this.alexaAlarmMissingWarned) {
            this.alexaAlarmMissingWarned = true;
            this.log.warn(
                `${this.name}: the Alexa alarm '${config.alarmId ?? ''}' of ${this.alexaAlarms.prefix}* does not exist (any more) - the item stays without buttons.`,
            );
        }
        const entry = selection.entry;
        if (!entry) {
            return none;
        }
        const fixed = config.alarmId !== undefined;
        // a single alarm in the past can not be changed any more (alexa2): like a state that can not be written
        const past = isPastSingleAlarm(entry, Date.now());
        const clock = alarmClockTime(entry) ?? { hour: 0, minute: 0 };
        return {
            entry,
            ...clock,
            status: entry.enabled ? 2 : 0,
            canStatus: entry.enabled || (fixed && !past),
            canSet: fixed && !entry.enabled && !past,
        };
    }

    /**
     * @returns the timer an item of the screensaver or of an Echo device shows, undefined for other timers
     */
    private async getSharedTimerAccess(): Promise<ClockTimerAccess | undefined> {
        return this.tempData?.role === 'alexa-timer' ? this.getAlexaTimerAccess() : this.getScreensaverTimer();
    }

    /**
     * Draws the popup or the line of the list again, whichever is visible.
     */
    private async refreshClockTimer(): Promise<void> {
        if (!this.unload && !this.adapter.unload) {
            await this.drawTimer();
        }
    }

    /**
     * @param item data of the item
     * @returns where a time set in the popup goes: SET, without a writeable SET a writeable ACTUAL
     */
    private getTimerWriteState(item: NSPanel.PageItemTimerDataItems['data']): Dataitem | undefined {
        const entity = item.entity1;
        return entity?.set?.writeable ? entity.set : entity?.value?.writeable ? entity.value : undefined;
    }

    /**
     * @param item data of the item
     * @returns the value of ACTUAL, 0 without it
     */
    private async getTimerActual(item: NSPanel.PageItemTimerDataItems['data']): Promise<number> {
        return (item.entity1 && item.entity1.value && (await tools.getValueEntryNumber(item.entity1))) ?? 0;
    }

    /**
     * @param item data of the item
     * @returns the text of the list and whether the timer counts as on
     */
    private async getTimerListValue(
        item: NSPanel.PageItemTimerDataItems['data'],
    ): Promise<{ opt: string; on: boolean }> {
        switch (this.tempData?.role) {
            case 'alexa-timer':
            case 'ss-timer': {
                const selection = (await this.getSharedTimerAccess())?.selection;
                return {
                    opt: timerClockText(Math.ceil((selection?.remainingMs ?? 0) / 1000)),
                    on: !!selection && selection.status !== 'off',
                };
            }
            case 'timer': {
                const seconds = this.internalSeconds();
                this.parent.setTimerTick(this, this.tempData.status === 'run');
                return { opt: timerClockText(seconds), on: seconds > 0 || this.tempData.status === 'expired' };
            }
            case 'ex-timer': {
                const seconds = timerSecondsOf(await this.getTimerActual(item), item.entity1?.value?.common.unit);
                return { opt: timerClockText(seconds), on: seconds > 0 };
            }
            case 'ex-alarm': {
                const value = await this.getTimerActual(item);
                const { hour, minute } = alarmClockOf(value);
                return {
                    opt: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
                    on: value > 0,
                };
            }
            case 'alexa-alarm': {
                const { entry, hour, minute } = await this.getAlexaAlarmView();
                return {
                    opt: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
                    on: !!entry?.enabled,
                };
            }
            default: {
                return { opt: '', on: (await this.getTimerActual(item)) !== 0 };
            }
        }
    }

    /**
     * The content of a popup of this item as it goes to the panel: one message ({@link GeneratePopup}) - except the
     * selection popup of a knob. That one gets the whole list in parts ({@link splitKnobSelection}), the part with the
     * active entry first, and the item remembers the parts it sent: with the parts divided as before only the changed
     * ones go out, with another division the waiting parts leave the queue and all parts go out.
     *
     * @param mode the popup
     * @param opened true when the panel asks for a popup it just opened: it has nothing of it yet, all parts go out
     * @returns the messages, null without a popup
     */
    async generatePopupMessages(mode: PopupType, opened: boolean): Promise<PopupMessages | null> {
        this.takeKnobSelection();
        const msg = await this.GeneratePopup(mode);
        const selection = this.takeKnobSelection();
        if (msg === null) {
            return null;
        }
        if (!selection) {
            return { messages: [msg], parts: false };
        }
        if (opened) {
            this.knobSelectMemo = undefined;
        }
        const split = splitKnobSelection(selection.head, selection.texts, selection.active, {
            layout: this.knobSelectMemo?.layout,
        });
        let memo = this.knobSelectMemo;
        if (
            !memo ||
            memo.layout.length !== split.layout.length ||
            memo.layout.some((count, i) => count !== split.layout[i])
        ) {
            this.basePanel.panelSend.dropWaitingParts('select');
            memo = { layout: split.layout, sent: new Map() };
            this.knobSelectMemo = memo;
        }
        const messages: string[] = [];
        for (const part of split.parts) {
            if (memo.sent.get(part.first) !== part.payload) {
                memo.sent.set(part.first, part.payload);
                messages.push(part.payload);
            }
        }
        return { messages, parts: true };
    }

    /**
     * @returns what the last {@link GeneratePopup} found for the selection popup of a knob, once
     */
    private takeKnobSelection(): { head: KnobSelectHead; texts: string[]; active: number | undefined } | undefined {
        const selection = this.knobSelection;
        this.knobSelection = undefined;
        return selection;
    }

    /**
     * The selection popup of a knob: the entries in full and on one line - the knob wraps and scrolls them itself, and
     * the list goes out in as many messages as it needs. {@link generatePopupMessages} takes it from here.
     *
     * @param message the popup as far as it is known: id, color and headline
     * @param texts the entries, at most 48
     * @param active number of the active entry in the list, undefined = none
     * @param current the current value as text, shown when no entry is active
     * @returns the first message of the list
     */
    private knobSelectionPopup(
        message: { entityName?: string; textColor?: string; headline?: string },
        texts: string[],
        active: number | undefined,
        current: string,
    ): string {
        const inList = active !== undefined && Number.isInteger(active) && active >= 0 && active < texts.length;
        const head: KnobSelectHead = {
            id: message.entityName ?? this.id,
            color: message.textColor ?? String(Color.rgb_dec565(Color.White)),
            headline: message.headline ?? '',
            ...(inList ? {} : { current }),
        };
        this.knobSelection = { head, texts, active: inList ? active : undefined };
        this.triggerParent = false;
        return splitKnobSelection(head, texts, this.knobSelection.active).parts[0].payload;
    }

    /**
     * @param item data of the item
     * @returns what the popup of a timer shows
     */
    private async getTimerPopupState(
        item: NSPanel.PageItemTimerDataItems['data'],
    ): Promise<{ on: boolean; minutes: string; seconds: string } & TimerPopupButtons> {
        const none: TimerPopupButtons = { editable: false, buttons: [undefined, undefined, undefined] };
        const statusValue = item.setValue2 ? ((await item.setValue2.getNumber()) ?? 0) : undefined;
        const external = {
            status: statusValue,
            canStatus: !!item.setValue2?.writeable,
            canSet: !!this.getTimerWriteState(item),
        };
        const role: unknown = this.tempData?.role;
        switch (role) {
            case 'alexa-timer':
            case 'ss-timer': {
                const access = await this.getSharedTimerAccess();
                if (!access) {
                    return { on: false, ...timerPopupFields(0), ...none };
                }
                const running = access.selection.status !== 'off';
                const seconds = running
                    ? Math.ceil(access.selection.remainingMs / 1000)
                    : Number(this.tempData.editSeconds) || 0;
                return {
                    on: running,
                    ...timerPopupFields(seconds),
                    ...timerPopupButtons({
                        mode: 'ss-timer',
                        status: access.selection.status,
                        canStart: access.canStart,
                        canStop: access.canStop,
                    }),
                };
            }
            case 'timer': {
                const seconds = this.internalSeconds();
                this.parent.setTimerTick(this, this.tempData.status === 'run');
                return {
                    on: this.tempData.status === 'run' || this.tempData.status === 'expired',
                    ...timerPopupFields(seconds),
                    ...timerPopupButtons({ mode: 'timer', status: this.tempData.status, seconds }),
                };
            }
            case 'ex-timer': {
                const seconds = timerSecondsOf(await this.getTimerActual(item), item.entity1?.value?.common.unit);
                return {
                    on: seconds > 0,
                    ...timerPopupFields(seconds),
                    ...timerPopupButtons({ mode: 'ex-timer', ...external, seconds }),
                };
            }
            case 'ex-alarm': {
                const value = await this.getTimerActual(item);
                const { hour, minute } = alarmClockOf(value);
                return {
                    on: value > 0,
                    minutes: String(hour),
                    seconds: String(minute),
                    ...timerPopupButtons({ mode: 'ex-alarm', ...external }),
                };
            }
            case 'alexa-alarm': {
                const view = await this.getAlexaAlarmView();
                return {
                    on: !!view.entry?.enabled,
                    minutes: String(view.hour),
                    seconds: String(view.minute),
                    ...timerPopupButtons({
                        mode: 'ex-alarm',
                        status: view.status,
                        canStatus: view.canStatus,
                        canSet: view.canSet,
                    }),
                };
            }
            default: {
                return { on: false, ...timerPopupFields(0), ...none };
            }
        }
    }

    async GeneratePopup(mode: PopupType): Promise<string | null> {
        if (!this.config || !this.dataItems) {
            return null;
        }
        const entry = this.dataItems;
        let message: Partial<NSPanel.entityUpdateDetailMessage> = {};
        //const template = templatePageItems[mode][this.config.role];
        message.entityName = this.id;
        if (!this.lastPopupType && (this.tempData?.role === 'ss-timer' || this.tempData?.role === 'alexa-timer')) {
            // the time set in the popup lasts until it is opened again
            this.tempData.editSeconds = 0;
        }
        if (!this.lastPopupType && this.tempData?.role === 'alexa-alarm') {
            // an alarm deleted by voice whose states were left over is dropped now
            await this.getAlexaAlarmView();
            await this.alexaAlarms?.refresh();
        }
        this.visibility = true;
        this.lastPopupType = mode;
        if (entry.type === 'timer') {
            // the popup counts with the ticker of the page, the redraw of the remaining time in the icon waits for its end
            this.scheduleTimerIconRedraw(undefined);
        }
        switch (mode) {
            case 'popupLightNew':
            case 'popupLight': {
                switch (this.config.role) {
                    case 'light':
                    case 'socket':
                    case 'dimmer':
                    case 'hue':
                    case 'ct':
                    case 'rgbThree':
                    case 'rgbSingle':
                    case 'rgb.hex':
                    case 'volume.mute':
                    default: {
                        message.type = '2Sliders';
                        if (message.type !== '2Sliders' || entry.type !== 'light') {
                            return null;
                        }
                        const item = entry.data;
                        message.buttonState = (await tools.getValueEntryBoolean(item.entity1)) ?? 'disable';
                        const dimmer = item.dimmer && item.dimmer.value && (await item.dimmer.value.getNumber());
                        if (dimmer != null && item.dimmer) {
                            if (item.dimmer.minScale != undefined && item.dimmer.maxScale) {
                                message.slider1Pos = Math.trunc(
                                    Color.scale(
                                        dimmer,
                                        await item.dimmer.minScale.getNumber(),
                                        await item.dimmer.maxScale.getNumber(),
                                        0,
                                        100,
                                    ),
                                );
                            } else if (item.dimmer.value?.common?.min !== undefined && item.dimmer.value?.common?.max) {
                                message.slider1Pos = Math.trunc(
                                    Color.scale(
                                        dimmer,
                                        item.dimmer.value.common.min,
                                        item.dimmer.value.common.max,
                                        0,
                                        100,
                                    ),
                                );
                            } else {
                                message.slider1Pos = dimmer;
                            }
                        }
                        if (message.buttonState !== 'disable') {
                            message.icon = await tools.getIconEntryValue(item.icon, message.buttonState, '', '');
                        }
                        if (this.config.role !== 'volume.mute') {
                            message.slidersColor =
                                (await tools.getIconEntryColor(
                                    item.icon,
                                    message.slider1Pos === undefined || message.slider1Pos === 'disable'
                                        ? null
                                        : (message.slider1Pos ?? message.buttonState === true),
                                    Color.White,
                                )) ?? 'disable';
                            let rgb = null;
                            switch (this.config.role) {
                                case 'socket':
                                case 'light':
                                case 'dimmer':
                                case 'ct':
                                    break;
                                case 'hue': {
                                    const nhue = (item.hue && (await item.hue.getNumber())) ?? null;
                                    if (nhue != null) {
                                        rgb = Color.hsv2RGB(nhue, 1, 1) ?? null;
                                    }
                                    break;
                                }
                                case 'rgbThree': {
                                    rgb = (await tools.getRGBfromRGBThree(item)) ?? null;
                                    break;
                                }
                                case 'rgbSingle': {
                                    rgb =
                                        (item.color && item.color.true && (await item.color.true.getRGBValue())) ??
                                        null;
                                    break;
                                }
                                case 'rgb.hex': {
                                    rgb =
                                        (item.color && item.color.true && (await item.color.true.getRGBValue())) ??
                                        null;
                                    break;
                                }
                            }
                            message.slider2Pos = 'disable';
                            if (item.White) {
                                const val = await tools.getScaledNumber(item.White);
                                message.slider2Pos = val ?? 'disable';
                            } else if (item.ct && item.ct.value) {
                                const ct = await tools.getSliderCTFromValue(item.ct);
                                if (ct !== null) {
                                    message.slider2Pos = parseInt(ct);
                                }
                            }
                            let colorMode: 'ct' | 'hue' | 'none' = !item.colorMode
                                ? 'none'
                                : (await item.colorMode.getBoolean())
                                  ? 'hue'
                                  : 'ct';
                            if (colorMode === 'none') {
                                const ctState = item.ct && item.ct.value && (await item.ct.value.getState());
                                const colorState =
                                    (item.Red && (await item.Red.getState())) ??
                                    (item.Green && (await item.Green.getState())) ??
                                    (item.Blue && (await item.Blue.getState())) ??
                                    (item.color && item.color.true && (await item.color.true.getState())) ??
                                    (item.hue && (await item.hue.getState())) ??
                                    null;
                                if (ctState && colorState) {
                                    if (ctState.ts > colorState.ts) {
                                        colorMode = 'ct';
                                    } else {
                                        colorMode = 'hue';
                                    }
                                } else if (ctState) {
                                    colorMode = 'ct';
                                } else if (colorState) {
                                    colorMode = 'hue';
                                }
                            }
                            message.hueMode = rgb !== null;
                            if (rgb !== null && colorMode === 'hue') {
                                message.slidersColor = await tools.GetIconColor(
                                    rgb,
                                    message.slider1Pos !== 'disable' && message.slider1Pos != null
                                        ? message.slider1Pos > 30
                                            ? message.slider1Pos
                                            : 30
                                        : message.buttonState !== 'disable' && message.buttonState !== false,
                                );
                            }
                            if (message.slider2Pos !== 'disable' && colorMode === 'ct') {
                                message.slidersColor =
                                    (await tools.getTemperaturColorFromValue(item.ct, dimmer ?? 100)) ?? '';
                            }

                            message.popup = !!item.entityInSel?.value; //message.slider2Pos !== 'disable' && rgb !== null;

                            message.slider2Translation =
                                (item.text2 && item.text2.true && (await item.text2.true.getString())) ?? undefined;

                            message.hue_translation =
                                (item.text3 && item.text3.true && (await item.text3.true.getString())) ?? undefined;
                        } else {
                            message.slider2Pos = 'disable';
                            message.slidersColor =
                                (await tools.getIconEntryColor(
                                    item.icon,
                                    message.buttonState !== false,
                                    Color.White,
                                )) ?? 'disable';
                        }
                        message.slider1Translation =
                            (item.text1 && item.text1.true && (await item.text1.true.getString())) ?? undefined;

                        if (message.slider1Translation !== undefined) {
                            message.slider1Translation = this.library.getTranslation(message.slider1Translation);
                        }
                        if (message.slider2Translation !== undefined) {
                            message.slider2Translation = this.library.getTranslation(message.slider2Translation);
                        }
                        if (message.hue_translation !== undefined) {
                            message.hue_translation = this.library.getTranslation(message.hue_translation);
                        }

                        break;
                    }
                }
                break;
            }

            case 'popupFan': {
                if (entry.type === 'fan') {
                    const item = entry.data;
                    message.type = 'popupFan';
                    if (message.type !== 'popupFan') {
                        break;
                    }
                    //const speed = (await tools.getValueEntryNumber(item.speed, true)) ?? null;
                    const value = (await tools.getValueEntryBoolean(item.entity1)) ?? null;
                    message.icon = (await tools.getIconEntryValue(item.icon, value, '')) ?? '';
                    message.iconColor = (await tools.getIconEntryColor(item.icon, value, Color.HMIOn)) ?? '';
                    /*const min =
                    (item.entity1 && item.entity1.minScale && (await item.entity1.minScale.getNumber())) ?? 0;*/
                    message.slider1 = String((await tools.getScaledNumber(item.speed)) ?? '');
                    message.slider1Max = String(
                        (item.speed && item.speed.maxScale && (await item.speed.maxScale.getNumber())) ?? '100',
                    );

                    message.buttonstate = value ? '1' : '0';
                    message.speedText = this.library.getTranslation(
                        (await tools.getEntryTextOnOff(item.text, value)) ?? '',
                    );
                    // common.states is kept up to date by the states controller (object subscription)
                    const sList =
                        item.entityInSel &&
                        (await this.getListFromStates(
                            item.entityInSel,
                            item.valueList,
                            entry.role,
                            'valueList2' in item ? item.valueList2 : undefined,
                        ));
                    if (
                        sList !== undefined &&
                        sList.list !== undefined &&
                        sList.value !== undefined &&
                        sList.states !== undefined
                    ) {
                        if (sList.list.length > 0) {
                            sList.list = sList.list.slice(0, 48);
                            message.modeList = Array.isArray(sList.list)
                                ? sList.list.map((a: string) => tools.formatInSelText(a.replace('?', ''))).join('?')
                                : '';

                            message.mode = tools.formatInSelText(this.library.getTranslation(sList.value));
                        }
                    } else {
                        let list =
                            (item.valueList && (await item.valueList.getObject())) ??
                            (item.valueList && (await item.valueList.getString())) ??
                            '';
                        if (list !== null) {
                            if (typeof list === 'string') {
                                list = list.split('?');
                            }
                            if (Array.isArray(list)) {
                                list = list.slice(0, 48);
                            }
                        } else {
                            list = [];
                        }

                        list = (list as string[]).map((a: string) =>
                            tools.formatInSelText(this.library.getTranslation(a)),
                        );

                        message.modeList = (list as string[]).map(a => a.replace('?', '')).join('?');

                        if (message.modeList && message.modeList.length > 900) {
                            message.modeList = message.modeList.slice(0, 900);
                            this.log.warn('Value list has more as 900 chars!');
                        }
                        const n = (await tools.getValueEntryNumber(item.entityInSel)) ?? 0;
                        if (Array.isArray(list) && n != null && n < list.length) {
                            message.mode = list[n];
                        }
                    }
                }
                break;
            }
            case 'popupThermo':
            case 'popupInSel': {
                if (entry.type !== 'input_sel' && entry.type !== 'light' && entry.type !== 'light2') {
                    break;
                }
                const item = entry.data;
                message.type = 'insel';
                if (!(message.type === 'insel')) {
                    return null;
                }
                // a knob gets the whole list, on one line and in as many messages as it needs
                const knobSelection = mode === 'popupInSel' && isKnobModel(this.basePanel?.info?.nspanel?.model);

                let value =
                    (await tools.getValueEntryNumber(item.entityInSel)) ??
                    (await tools.getValueEntryBoolean(item.entityInSel));
                if (entry.role === 'alexa-speaker') {
                    value = (this.parent as PageMedia).currentItem === (this.parent as PageMedia).items[0];
                }
                message.textColor =
                    (await tools.getIconEntryColor(item.icon, !!(value ?? true), Color.HMIOff)) ?? Color.HMIOn;

                message.currentState =
                    mode === 'popupThermo'
                        ? this.library.getTranslation((item.headline && (await item.headline.getString())) ?? '')
                        : 'entity2' in item
                          ? ((await tools.getValueEntryString(item.entity2)) ?? '')
                          : '';
                message.headline = await tools.getHeadlineText(item, '', (text: string): string =>
                    this.library.getTranslation(text),
                );

                const sList =
                    item.entityInSel &&
                    (await this.getListFromStates(
                        item.entityInSel,
                        item.valueList,
                        entry.role,
                        'valueList2' in item ? item.valueList2 : undefined,
                    ));
                if (sList !== undefined && sList.list !== undefined && sList.value !== undefined) {
                    if (sList.list.length > 0) {
                        sList.list.splice(KNOB_LIST_MAX_ENTRIES);
                        if (knobSelection) {
                            const active = sList.list.indexOf(sList.value);
                            return this.knobSelectionPopup(
                                message,
                                sList.list,
                                active < 0 ? undefined : active,
                                this.library.getTranslation(sList.value),
                            );
                        }
                        message.list = Array.isArray(sList.list)
                            ? sList.list.map((a: string) => tools.formatInSelText(a.replace('?', ''))).join('?')
                            : '';

                        message.currentState = tools.formatInSelText(this.library.getTranslation(sList.value));
                        if (mode !== 'popupThermo') {
                            break;
                        }
                        message = { ...message, type: 'popupThermo' };
                        if (message.type === 'popupThermo') {
                            message.headline = this.library.getTranslation(
                                (await tools.getEntryTextOnOff(item.headline, true)) ?? message.headline ?? '',
                            );
                        }
                        break;
                    }
                }

                let list = (item.valueList && (await item.valueList.getObject())) ??
                    (item.valueList && (await item.valueList.getString())) ?? [
                        '1',
                        '2',
                        '3',
                        '4',
                        '5',
                        '6',
                        '7',
                        '8',
                        '9',
                        '10',
                        '11',
                        '12',
                        '13',
                    ];

                /**
                 * die Liste ist entweder ein mit ? getrennt der String oder ein Array
                 */
                if (list !== null) {
                    if (typeof list === 'string') {
                        list = list.split('?');
                    }
                    if (Array.isArray(list)) {
                        list.splice(KNOB_LIST_MAX_ENTRIES);
                    }
                } else {
                    list = [];
                }

                if (knobSelection) {
                    const texts = Array.isArray(list)
                        ? list.map((a: unknown) => this.library.getTranslation(String(a)))
                        : [];
                    return this.knobSelectionPopup(
                        message,
                        texts,
                        (await tools.getValueEntryNumber(item.entityInSel)) ?? 0,
                        message.currentState ?? '',
                    );
                }

                list = (list as string[]).map((a: string) => tools.formatInSelText(this.library.getTranslation(a)));

                message.list = (list as string[]).map(a => a.replace('?', '')).join('?');

                if (message.list && message.list.length > 900) {
                    message.list = message.list.slice(0, 900);
                    this.log.warn('Value list has more as 900 chars!');
                }
                const n = (await tools.getValueEntryNumber(item.entityInSel)) ?? 0;
                if (Array.isArray(list) && n != null && n < list.length) {
                    message.currentState = list[n];
                }

                if (mode !== 'popupThermo') {
                    break;
                }
                message = { ...message, type: 'popupThermo' };
                if (message.type === 'popupThermo') {
                    message.headline = this.library.getTranslation(
                        (await tools.getEntryTextOnOff(item.headline, true)) ?? message.headline ?? '',
                    );
                }

                break;
            }
            case 'popupNotify':
                break;
            case 'popupShutter': {
                if (entry.type !== 'shutter') {
                    break;
                }
                const item = entry.data;
                message.type = 'popupShutter';
                if (!(message.type === 'popupShutter')) {
                    break;
                }
                let pos1: 'disable' | number | boolean = (await tools.getValueEntryNumber(item.entity1)) ?? 'disable';
                if (pos1 === 'disable') {
                    pos1 = (await tools.getValueEntryBoolean(item.entity1)) ?? 'disable';
                }
                message.text2 =
                    (await tools.getEntryTextOnOff(item.text, typeof pos1 === 'boolean' ? pos1 : true)) ?? '';
                message.text2 = this.library.getTranslation(message.text2);
                let pos2 = (await tools.getValueEntryNumber(item.entity2)) ?? 'disable';
                // the tilt as the buttons write it: 100 = open (maximum), 0 = closed (minimum) - never turned around
                const tilt = pos2;
                if (pos1 !== 'disable') {
                    pos1 = !this.adapter.config.shutterClosedIsZero && typeof pos1 === 'number' ? 100 - pos1 : pos1;
                    message.icon = (await tools.getIconEntryValue(item.icon, pos1, '')) ?? '';
                } else if (typeof pos2 !== 'string') {
                    // only without a position the tilt is turned around - tiltSlider writes it back the same way
                    pos2 = tools.isTiltInverted(false, this.adapter.config.shutterClosedIsZero) ? 100 - pos2 : pos2;
                    message.icon = (await tools.getIconEntryValue(item.icon, pos2, '')) ?? '';
                }
                const optionalValue = item.valueList
                    ? await item.valueList.getObject()
                    : [
                          'arrow-up', //up
                          'stop', //stop
                          'arrow-down', //down
                          'arrow-top-right', //t-up
                          'stop', //t-stop
                          'arrow-bottom-left', //t-down
                      ];
                const arr = [pos1, pos2];
                for (let index = 0; index < arr.length; index++) {
                    const pos = arr[index];
                    if (pos == 'disable') {
                        continue;
                    }

                    const i = index * 3;

                    let optionalValueC =
                        Array.isArray(optionalValue) && optionalValue.every(a => typeof a === 'string')
                            ? [...optionalValue]
                            : ['', '', ''];
                    optionalValueC = optionalValueC.splice(i, 3).map(a => (a ? Icons.GetIcon(a) : a));
                    optionalValueC.forEach((a, i) => {
                        if (a) {
                            optionalValueC[i + 3] = this.tempData[i] ? 'enable' : 'disable';
                        } else {
                            optionalValueC[i] = '';
                            optionalValueC[i + 3] = 'disable';
                        }
                    });
                    if (index === 0) {
                        message.pos1 = typeof pos === 'boolean' ? 'disable' : String(pos);
                        message.pos1text = (await tools.getEntryTextOnOff(item.text1, true)) ?? '';
                        message.pos1text = this.library.getTranslation(message.pos1text);
                        message.iconL1 = optionalValueC[0];
                        message.iconM1 = optionalValueC[1];
                        message.iconR1 = optionalValueC[2];
                        // boolean status: true = open (up disabled), false = closed (down disabled)
                        message.statusL1 = (typeof pos === 'boolean' ? pos : pos === 100)
                            ? 'disable'
                            : optionalValueC[3];
                        message.statusM1 = (typeof pos === 'boolean' ? false : pos === 'disabled')
                            ? 'disable'
                            : optionalValueC[4];
                        message.statusR1 = (typeof pos === 'boolean' ? !pos : pos === 0)
                            ? 'disable'
                            : optionalValueC[5];
                    } else {
                        // tilt Slider
                        message.pos2 = typeof pos === 'boolean' ? 'disable' : String(pos);
                        message.pos2text = (await tools.getEntryTextOnOff(item.text2, true)) ?? '';
                        message.pos2text = this.library.getTranslation(message.pos2text);
                        message.iconL2 = optionalValueC[0];
                        message.iconM2 = optionalValueC[1];
                        message.iconR2 = optionalValueC[2];
                        // a button is disabled when the tilt already has the value the button writes
                        message.statusL2 = tools.isTiltButtonDisabled('open', tilt) ? 'disable' : optionalValueC[3];
                        message.statusM2 = optionalValueC[4];
                        message.statusR2 = tools.isTiltButtonDisabled('close', tilt) ? 'disable' : optionalValueC[5];
                    }
                }
                break;
            }
            case 'popupShutter2': {
                if (entry.type !== 'shutter2') {
                    break;
                }
                const item = entry.data;
                message.type = 'popupShutter2';
                if (!(message.type === 'popupShutter2')) {
                    break;
                }
                let pos1: null | number | boolean = await tools.getValueEntryNumber(item.entity1);
                if (pos1 == null) {
                    pos1 = await tools.getValueEntryBoolean(item.entity1);
                }
                message.pos1 =
                    pos1 == null || typeof pos1 === 'boolean'
                        ? 'disable'
                        : this.adapter.config.shutterClosedIsZero && typeof pos1 === 'number'
                          ? (100 - pos1).toFixed()
                          : pos1.toFixed();
                message.text2 =
                    (await tools.getEntryTextOnOff(item.text, typeof pos1 === 'boolean' ? pos1 : true)) ?? '';
                message.text2 = this.library.getTranslation(message.text2);

                message.iconT1 = Icons.GetIcon('arrow-up');
                message.iconM1 = Icons.GetIcon('stop');
                message.iconB1 = Icons.GetIcon('arrow-down');
                message.statusT1 = item?.up ? 'enable' : 'disable';
                message.statusM1 = item?.stop ? 'enable' : 'disable';
                message.statusB1 = item?.down ? 'enable' : 'disable';
                message.pos1text = this.library.getTranslation(message.pos1text);

                if (item.entity2) {
                    let val: number | boolean | null = await tools.getValueEntryNumber(item.entity2);
                    if (val === null || val === undefined) {
                        val = await tools.getValueEntryBoolean(item.entity2);
                    }
                    message.iconT2 = (await tools.getIconEntryValue(item.icon2, val ?? true, 'window-open')) ?? '';
                    message.iconT2Color = (await tools.getIconEntryColor(item.icon2, pos1, Color.White)) ?? '';
                    message.iconT2Enable = 'enable';
                }
                if (item.entity3) {
                    let val: number | boolean | null = await tools.getValueEntryNumber(item.entity3);
                    if (val === null || val === undefined) {
                        val = await tools.getValueEntryBoolean(item.entity3);
                    }
                    if (val === null || val === undefined) {
                        val = true;
                    }
                    message.iconM2 = (await tools.getIconEntryValue(item.icon3, val, 'window-open')) ?? '';
                    message.iconM2Color = (await tools.getIconEntryColor(item.icon3, val, Color.White)) ?? '';
                    message.iconM2Enable = 'enable';
                }
                if (item.entity4) {
                    let val: number | boolean | null = await tools.getValueEntryNumber(item.entity4);
                    if (val === null || val === undefined) {
                        val = await tools.getValueEntryBoolean(item.entity4);
                    }
                    message.iconB2 = (await tools.getIconEntryValue(item.icon4, val, 'window-open')) ?? '';
                    message.iconB2Color = (await tools.getIconEntryColor(item.icon4, val, Color.White)) ?? '';
                    message.iconB2Enable = 'enable';
                }
                break;
            }
            case 'popupTimer': {
                if (entry.type !== 'timer') {
                    break;
                }
                const item = entry.data;
                message.type = 'popupTimer';
                if (!(message.type === 'popupTimer')) {
                    break;
                }
                if (this.tempData) {
                    const popup = await this.getTimerPopupState(item);
                    message.iconColor = await tools.GetIconColor(item.icon, popup.on);
                    message.minutes = popup.minutes;
                    message.seconds = popup.seconds;
                    message.editable = popup.editable ? '1' : '0';
                    const [first, second, third] = popup.buttons;
                    message.action1 = first?.action ?? '';
                    message.action2 = second?.action ?? '';
                    message.action3 = third?.action ?? '';
                    message.text1 = first ? this.library.getTranslation(first.text) : '';
                    message.text2 = second ? this.library.getTranslation(second.text) : '';
                    message.text3 = third ? this.library.getTranslation(third.text) : '';
                }
                break;
            }
            case 'popupSlider': {
                if (entry.type !== 'number') {
                    break;
                }
                const item = entry.data;
                message.type = 'popupSlider';
                if (!(message.type === 'popupSlider')) {
                    break;
                }
                type EntityKey = '1' | '2' | '3';
                for (let a = 1; a <= 3; a++) {
                    const b = (['1', '2', '3'] as EntityKey[])[a - 1];
                    const entity = item[`entity${b}`];
                    if (!entity || !entity.value) {
                        continue;
                    }
                    let v = await tools.getScaledNumber(entity);
                    message[`hSlider${b}CurVal`] = String(v ?? '');
                    message[`hSlider${b}Visibility`] = 'enable';
                    const heading = item[`heading${b}`];
                    if (heading) {
                        message[`tSlider${b}`] = this.library.getTranslation((await heading.getString()) ?? '');
                    }
                    message[`tIconS${b}M`] = Icons.GetIcon('minus-box');
                    message[`tIconS${b}P`] = Icons.GetIcon('plus-box');

                    const minValue = item[`minValue${b}`];
                    let min = 0; // default value
                    if (minValue) {
                        min = (await minValue.getNumber()) ?? 0;
                    } else if (entity && entity.value && entity.value.common.min != undefined) {
                        min = entity.value.common.min;
                    }
                    message[`hSlider${b}MinVal`] = String(min);

                    const maxValue = item[`maxValue${b}`];
                    let max = 100;
                    if (maxValue) {
                        max = (await maxValue.getNumber()) ?? 100;
                    } else if (entity && entity.value && entity.value.common.max != undefined) {
                        max = entity.value.common.max;
                    }
                    message[`hSlider${b}MaxVal`] = String(max);
                    // only an entity that is scaled to percent is mapped to the range of the slider
                    v = tools.sliderValueFromEntity(v, min, max, tools.isScaledToPercent(entity));
                    message[`hSlider${b}CurVal`] = String(v ?? '');
                    const steps = item[`steps${b}`];
                    message[`hSlider${b}Step`] = '1'; // default value
                    if (steps) {
                        message[`hSlider${b}Step`] = String((await steps.getNumber()) ?? '1');
                    } else if (entity && entity.value && entity.value.common.step != undefined) {
                        message[`hSlider${b}Step`] = String(entity.value.common.step);
                    }

                    const zero = item[`zero${b}`];
                    if (zero) {
                        message[`hSlider${b}ZeroVal`] = String((await zero.getNumber()) ?? '');
                    }
                }
                break;
            }
            default: {
                // Exhaustiveness check
                const _exhaustiveCheck: never = mode;
                return _exhaustiveCheck;
            }
        }

        //if (template.type !== message.type) {
        //    throw new Error(`Template ${template.type} is not ${message.type} for role: ${this.config.role}`);
        //}
        return this.getDetailPayload(message);
    }

    getLogname(): string {
        return this.parent ? `${this.parent.name}.${this.id}` : this.id;
    }
    async delete(): Promise<void> {
        this.unload = true;
        this.parent.setTimerTick(this, false);
        if (this.parent.basePanel != null && this.parent.basePanel.persistentPageItems != null) {
            if (this.parent.basePanel.persistentPageItems[this.id]) {
                if (!this.parent.basePanel.unload) {
                    if (this.tempData?.role === 'timer' || this.clockSourceListeners.size > 0) {
                        // it stays alive: it keeps counting and reporting while its page is not shown
                        this.unload = false;
                    }
                    return;
                }

                delete this.parent.basePanel.persistentPageItems[this.id];
            }
        }
        for (const key of Object.keys(this.timeouts)) {
            if (this.timeouts[key] == undefined) {
                continue;
            }
            this.adapter.clearTimeout(this.timeouts[key]);
        }
        this.clearInternalEnd();
        this.clockTimerSaver?.removeClockTimerListener(this.onClockTimerChange);
        this.clockTimerSaver = undefined;
        this.alexaTimer?.removeListener(this.onClockTimerChange);
        this.alexaTimer = undefined;
        this.alexaAlarms?.removeListener(this.onClockTimerChange);
        this.alexaAlarms = undefined;
        this.visibility = false;
        this.unload = true;
        await this.controller.statesControler.deactivateTrigger(this);
        await this.controller.statesControler.deletePageLoop();
        await super.delete();
    }
    async onCommandLongPress(action: string, value: string): Promise<boolean> {
        if (value === undefined || this.dataItems === undefined) {
            return false;
        }
        // device with details: the long press opens the device page or the detail page (its own choice, independent of
        // the short tap), before every other long press of the item
        if (action === 'button' && this.config?.deviceDetails) {
            const details = this.config.deviceDetails;
            if (details.longPress === 'devicePage') {
                await this.openDeviceOf(details);
            } else {
                await this.openDeviceDetails(details);
            }
            return true;
        }
        const entry = this.dataItems;
        if (action.startsWith('mode-')) {
            action = 'mode';
        }
        let done = false;
        switch (action) {
            case 'button': {
                if (entry.type === 'button' || entry.type === 'switch') {
                    this.log.debug(`Button ${this.id} was long pressed!`);
                    const item = entry.data;
                    const value: any = (item.setNaviLongPress && (await item.setNaviLongPress.getString())) ?? null;
                    if (value !== null) {
                        await this.parent.basePanel.navigation.setTargetPageByName(value);
                        done = true;
                    }
                    if (item.longPress) {
                        // longPressMode (screensaver indicator, always a button) overrides the type of the item
                        const mode = item.longPressMode ? await item.longPressMode.getString() : null;
                        const push = mode === 'push' || (mode !== 'toggle' && entry.type === 'button');
                        if (push) {
                            await item.longPress.setStateTrue();
                        } else {
                            await item.longPress.setStateFlip();
                        }
                        // an executed long press must never trigger the short press as well
                        done = true;
                    }
                }
            }
        }
        return done;
    }

    /**
     * Opens the device page of a device item (its long press `devicePage`, its short tap `devicePage`): the device
     * page when the item has one and the panel can show it, else the detail page. The device page is a page of the panel (built at the start
     * like every other page): the navigation opens it, back leads to the page of the item (its parent).
     *
     * @param details the device part of the item
     */
    private async openDeviceOf(details: DeviceDetailsRuntime): Promise<void> {
        const name = this.config?.devicePageName;
        const navigation = this.parent.basePanel.navigation;
        if (details.devicePage && name && this.panelHasDevicePage() && navigation.hasTarget(name)) {
            await navigation.setTargetPageByName(name);
        } else {
            await this.openDeviceDetails(details);
        }
    }

    /**
     * Opens the detail page of the device of this item (doc/ideas/device-details/README.md): a cardEntities page
     * generated from the ticked states, below the page of the item (`directChildPage`, back leads here again). A
     * detail page opened before by an item of the page is replaced - after the new one is shown, never while it is
     * active. Of two long presses that overlap (two items, a quick double press) only the last one opens its page.
     *
     * The info item of a device page opens it the same way: below the device page.
     *
     * @param details the device part of the item
     */
    private async openDeviceDetails(details: DeviceDetailsRuntime): Promise<void> {
        const parent = this.parent;
        const panel = parent.basePanel;
        const run = beginDeviceDetailsRun(panel);
        const { headline, rows } = await deviceDetailRows(
            details,
            id => panel.statesControler.getObjectAsync(id),
            id => panel.statesControler.getStateVal(id),
            key => this.library.getTranslation(key),
            this.library.getLocalLanguage(),
            panel.info.nspanel.model,
        );
        if (!isLatestDeviceDetailsRun(panel, run) || panel.getActivePage() !== parent) {
            return;
        }
        if (rows.length === 0) {
            this.log.warn(`Device details of ${details.deviceId}: none of the chosen states exists (any more)!`);
        }
        // short id: the ids of the rows (<page>?<n>) must fit the id buffers of the HMI
        const id = `${DEVICE_DETAIL_PAGE_PREFIX}${parent.id}`;
        await this.showGeneratedPage(
            run,
            { id, name: `${parent.name}-details`, adapter: this.adapter, panel, card: 'cardEntities' },
            deviceDetailPageConfig(id, headline, parent.alwaysOn, rows),
        );
    }

    /**
     * @returns true if the panel of this item can show the device page (cardDevice1..3), else the detail page opens
     */
    private panelHasDevicePage(): boolean {
        const panel = this.parent.basePanel;
        return supportsCardDevice({
            model: panel.info.nspanel.model,
            isVirtual: panel.isVirtual,
            displayVersion: panel.info.nspanel.displayVersion ?? '',
        });
    }

    /**
     * Creates the generated detail page below the page of this item and shows it. The child page opened before is
     * deleted after the new one is shown, never while it is active.
     *
     * @param run the number of this opening (beginDeviceDetailsRun)
     * @param pageInterface the page
     * @param pageConfig its configuration
     */
    private async showGeneratedPage(run: number, pageInterface: PageInterface, pageConfig: PageBase): Promise<void> {
        const parent = this.parent;
        const panel = parent.basePanel;
        const page = panel.newPage(pageInterface, pageConfig);
        if (!page) {
            return;
        }
        await page.init();
        if (!isLatestDeviceDetailsRun(panel, run) || panel.getActivePage() !== parent || this.adapter.unload) {
            await page.delete();
            return;
        }
        const old = parent.directChildPage;
        parent.directChildPage = page;
        page.directParentPage = parent;
        await panel.setActivePage(page);
        if (old && old !== page && old !== panel.getActivePage()) {
            // unlink first: delete() of a child page clears directChildPage of its parent
            old.directParentPage = undefined;
            await old.delete();
        }
    }

    /**
     * @returns the target page of the short tap (`setNavi`) of an element of a device page, '' = none
     */
    private async devicePageTargetOf(): Promise<string> {
        const data = this.dataItems?.data;
        if (!isCardDeviceType(this.parent.card) || !data || !('setNavi' in data) || !data.setNavi) {
            return '';
        }
        return (await data.setNavi.getString()) ?? '';
    }

    /**
     * The tap on an element of a device page that navigates (`setNavi`): the normal way of a navigation item - the
     * navigation of the panel opens the page and takes its position, so the arrows of the target page are those of
     * its node. Nothing else happens (the state of the slot is not switched). A target that is no node of this panel
     * does nothing and is reported once per panel and target.
     *
     * @param target name of the target page
     */
    private async navigateFromDevicePage(target: string): Promise<void> {
        const panel = this.parent.basePanel;
        if (!panel.navigation.hasTarget(target)) {
            if (reportMissingDevicePageTarget(panel, target)) {
                this.log.warn(
                    `Device page ${this.parent.name}: the target page "${target}" of element ${this.id} is not assigned to panel ${panel.name} - the tap does nothing!`,
                );
            }
            return;
        }
        await panel.navigation.setTargetPageByName(target);
    }

    /**
     * A tap (`button`) on a row of the detail page of a device: a button (`read: false`) is written with true; anything
     * else does nothing - a switch (`OnOff`) and a number (`number-set`) use the normal events of cardEntities.
     */
    private async onDeviceDetailTap(): Promise<void> {
        const entry = this.dataItems;
        if (entry?.type === 'button') {
            const set = entry.data.entity1?.set;
            if (set?.writeable) {
                await set.setStateTrue();
                return;
            }
            // a button slot of the device page with a writable boolean: switched
            const value = entry.data.entity1?.value;
            if (value?.writeable) {
                await value.setStateFlip();
            }
        }
    }

    /**
     * A button with a value list (screensaver indicator): writes the next value of the list to the state, also when
     * the list has one value only or the value is already set.
     *
     * @param target state to write
     * @param list the values, a JSON array of texts
     * @returns true when the press was handled, false when the item is no such button
     */
    private async writeNextCycleValue(target: Dataitem | undefined, list: Dataitem | undefined): Promise<boolean> {
        if (!target?.writeable || !list) {
            return false;
        }
        const raw = await list.getObject();
        if (!Array.isArray(raw) || raw.length === 0) {
            return false;
        }
        const values = raw.map(v => String(v));
        const type = target.trueType();
        const current = await target.getState();
        const index = nextCycleIndex(values, current?.val, type, this.cycleLastIndex);
        const value = cycleValueToState(values[index], type);
        if (value === null) {
            this.log.warn(`Button ${this.id}: the value "${values[index]}" does not fit the state type ${type}!`);
            return true;
        }
        await target.setState(value);
        this.cycleLastIndex = index;
        return true;
    }

    async onCommand(action: string, value: string): Promise<boolean> {
        if (value === undefined || this.dataItems === undefined) {
            return false;
        }
        const entry = this.dataItems;
        /** value of the event as sent - a `case` below has its own `value` */
        const eventValue = value;
        if (action.startsWith('mode-')) {
            action = 'mode';
        }
        switch (action) {
            case 'mode-preset_modes':
            case 'mode':
                {
                    if (entry.data && !('entityInSel' in entry.data)) {
                        break;
                    }
                    await this.setListCommand(entry, value);
                }

                break;

            case 'button': {
                // an element of a device page whose tap navigates: nothing else happens
                const devicePageTarget = await this.devicePageTargetOf();
                if (devicePageTarget) {
                    await this.navigateFromDevicePage(devicePageTarget);
                    break;
                }
                if (entry.role === DEVICE_DETAIL_ROW_ROLE) {
                    await this.onDeviceDetailTap();
                    break;
                }
                // device with details, short tap "open the device page" (whatever the long press opens). The main
                // item of the device page has no device page of its own - a tap on it does nothing.
                if (this.config?.deviceDetails?.devicePage?.shortPress === 'devicePage') {
                    await this.openDeviceOf(this.config.deviceDetails);
                    break;
                }
                // the info icon of a device page: the detail page, back leads to the device page
                if (entry.role === DEVICE_PAGE_INFO_ROLE) {
                    if (this.config?.deviceDetails) {
                        await this.openDeviceDetails(this.config.deviceDetails);
                    }
                    break;
                }
                if (this.parent.isScreensaver && !(this.parent as Screensaver).isIndicatorKey(this)) {
                    // TFT 6.0.8+ sends the taps as value: the screensaver only passes keys
                    // (Screensaver.onIndicatorTap); an older TFT sends every tap here - an indicator without an
                    // action counts like a touch of the background and opens the main page, it never writes a state
                    if (eventValue === '') {
                        this.parent.basePanel.navigation.resetPosition();
                        await this.parent.basePanel.navigation.setCurrentPage();
                    }
                    break;
                }
                if (entry.type === 'button' || entry.type === 'switch') {
                    this.log.debug(`Button ${this.id} was pressed!`);
                    if (
                        entry.type === 'button' &&
                        (await this.writeNextCycleValue(entry.data.setValue3, entry.data.valueList))
                    ) {
                        break;
                    }
                    if (entry.role === 'indicator') {
                        if (this.parent.card === 'cardThermo') {
                            this.log.debug(`Button indicator ${this.id} was pressed!`);
                            await this.parent.update();
                        }
                        break;
                    }
                    if (entry.role === 'alexa-move-music') {
                        if (hasMoveMusic(this.parent)) {
                            this.parent.moveMusic = !this.parent.moveMusic;
                            this.log.debug(
                                `${this.parent.name}: move music with the speaker: ${this.parent.moveMusic}`,
                            );
                            await this.parent.update();
                        }
                        break;
                    }
                    if (entry.role === 'repeatValue') {
                        const v = await entry.data.entity1?.value?.getString();
                        if (v != null && entry.data.entity1?.set?.writeable) {
                            await entry.data.entity1.set.setState(v);
                        } else if (v != null && entry.data.entity1?.value?.writeable) {
                            await entry.data.entity1.value.setState(v);
                        }
                        break;
                    }
                    if (entry.role === 'SonosSpeaker' || entry.role === 'SqueezeboxSpeaker') {
                        if (!this.parent || !(this.parent.config?.card === 'cardMedia')) {
                            break;
                        }
                        if (this.parent.directChildPage) {
                            this.log.debug(
                                `Button with role:selectGrid id:${this.id} show Page:${this.parent.directChildPage.id}`,
                            );
                            await this.parent.basePanel.setActivePage(this.parent.directChildPage);
                        } else if (this.parent.config) {
                            this.log.debug(`Create temp page for Button with role:selectGrid id:${this.id}`);

                            const list = await entry.data.entity3?.value?.getObject();

                            const tempConfig: PageInterface = {
                                id: `temp253451_${this.parent.id}`,
                                name: `sub_${this.parent.name}`,
                                adapter: this.adapter,
                                panel: this.parent.basePanel,
                                card:
                                    list == null ||
                                    !Array.isArray(list) ||
                                    list.length == 0 ||
                                    (list.length > 4 && list.length <= 6) ||
                                    (list.length > 8 && list.length <= 12)
                                        ? 'cardGrid'
                                        : list.length <= 4
                                          ? 'cardGrid3'
                                          : 'cardGrid2',
                            };

                            const pageConfig: PageBase = {
                                uniqueID: `temp253451_${this.parent.id}`,
                                alwaysOn: this.parent.alwaysOn,
                                items: undefined,
                                dpInit: this.parent.config.ident, // important a string not regexp
                                config: {
                                    card: 'cardGrid2',
                                    cardRole: entry.role,
                                    options: {
                                        cardRoleList: list as string[],
                                    },
                                    data: {
                                        headline: {
                                            type: 'const',
                                            constVal: 'speakerList',
                                        },
                                    },
                                },
                                pageItems: [],
                            };

                            this.parent.directChildPage = this.parent.basePanel.newPage(tempConfig, pageConfig);
                            if (this.parent.directChildPage) {
                                this.parent.directChildPage.directParentPage = this.parent;
                                await this.parent.directChildPage.init();
                                await this.parent.basePanel.setActivePage(this.parent.directChildPage);
                            }
                        }
                        break;
                    }

                    const item = entry.data;
                    if (item.confirm) {
                        if (this.confirmClick === 'lock') {
                            this.confirmClick = 'unlock';
                            await this.parent.update();
                            this.timeouts.confirmTimeout = this.adapter.setTimeout(() => {
                                this.confirmClick = 'lock';
                                void this.parent.update();
                            }, 3000);
                            return true;
                        } else if (this.confirmClick === 'unlock' || this.confirmClick - 300 > Date.now()) {
                            return true;
                        }
                        if (this.timeouts.confirmTimeout) {
                            this.adapter.clearTimeout(this.timeouts.confirmTimeout);
                        }
                        this.confirmClick = 'lock';
                        await this.parent.update();
                    }
                    if (item.popup) {
                        const test = (item.popup.isActive && (await item.popup.isActive.getBoolean())) ?? true;
                        if (test && item.popup.getMessage && item.popup.setMessage) {
                            const message = await item.popup.getMessage.getString();
                            const headline =
                                (item.popup.getHeadline && (await item.popup.getHeadline.getString())) ?? '';
                            if (message) {
                                await item.popup.setMessage.setState(
                                    JSON.stringify({ headline: headline, message: message }),
                                );
                            }
                        }
                        break;
                    }
                    let value: any = (item.setNavi && (await item.setNavi.getString())) ?? null;
                    let nav = false;
                    if (value !== null) {
                        await this.parent.basePanel.navigation.setTargetPageByName(value);
                        nav = true;
                    }

                    // a screensaver indicator only runs the actions configured at it: a state that is merely
                    // writable (shown state, setTrue/setFalse) is never switched (Screensaver.isIndicatorKey)
                    const implicit = !this.parent.isScreensaver;
                    if (implicit && item.entity1 && item.entity1.set && item.entity1.set.writeable) {
                        // device with details: a button of the device (`read: false`) is pressed, not switched
                        if (this.config?.deviceDetails && item.entity1.set.common.read === false) {
                            await item.entity1.set.setStateTrue();
                        } else {
                            await item.entity1.set.setStateFlip();
                        }
                        break;
                    }
                    if (
                        implicit &&
                        item.setTrue &&
                        item.setFalse &&
                        item.setTrue.writeable &&
                        item.setFalse.writeable
                    ) {
                        value = (item.entity1 && (await item.entity1.value?.getBoolean())) ?? false;
                        if (value) {
                            await item.setFalse.setStateTrue();
                        } else {
                            await item.setTrue.setStateTrue();
                        }
                        break;
                    }

                    if (item.setValue1 && item.setValue1.writeable) {
                        await item.setValue1.setStateFlip();
                        break;
                    }
                    if (item.setValue2 && item.setValue2.writeable) {
                        await item.setValue2.setStateTrue();
                        break;
                    }
                    // a blind (screensaver item) shows its position only - a tap never moves it
                    if (nav || !implicit || entry.role === 'blind') {
                        break;
                    }
                    if (item.entity1?.value?.writeable) {
                        await item.entity1.value.setStateFlip();
                        break;
                    }
                } else if (entry.type === 'light' || entry.type === 'light2') {
                    if (entry.role === 'volume.mute') {
                        const value: boolean | null =
                            (entry.data.entity1?.value && (await entry.data.entity1.value.getBoolean())) ?? null;
                        if (value) {
                            await entry.data.setValue2?.setStateTrue();
                        } else {
                            await entry.data.setValue1?.setStateTrue();
                        }
                        break;
                    }
                    const item = entry.data;
                    item.entity1 && item.entity1.set && (await item.entity1.set.setStateFlip());
                    item.setValue1 && (await item.setValue1.setStateFlip());
                } else if (entry.type === 'number') {
                    const item = entry.data;
                    if (item && item.switch1 && item.switch1.writeable) {
                        await item.switch1.setStateFlip();
                    }
                } else if (entry.type === 'fan') {
                    const item = entry.data;
                    if (item.entity1?.set) {
                        await item.entity1.set.setStateFlip();
                    } else if (item.entity1?.value?.writeable) {
                        await item.entity1.value.setStateFlip();
                    }
                }
                break;
            }
            case 'brightnessSlider': {
                if (entry.type === 'light' || entry.type === 'light2') {
                    const item = entry.data;
                    if (this.timeouts.brightnessSlider) {
                        this.adapter.clearTimeout(this.timeouts.brightnessSlider);
                    }
                    if (this.unload || this.adapter.unload) {
                        break;
                    }
                    this.timeouts.brightnessSlider = this.adapter.setTimeout(
                        async (item, value) => {
                            if (item?.dimmer?.value?.writeable || item?.dimmer?.set?.writeable) {
                                await tools.setScaledNumber(item.dimmer, parseInt(value));
                            } else {
                                this.log.warn('Dimmer is not writeable!');
                            }
                        },
                        150,
                        item,
                        value,
                    );
                }
                break;
            }
            case 'button1Press':
            case 'button2Press':
            case 'button3Press': {
                if (entry.type === 'shutter2') {
                    const item = entry.data;
                    let entity = item.entity4;
                    if (action === 'button1Press') {
                        entity = item.entity2;
                    } else if (action === 'button2Press') {
                        entity = item.entity3;
                    }

                    if (entity && entity.set && entity.set.writeable) {
                        if (!Array.isArray(entity.set.options.role) && entity.set.options.role?.startsWith('button')) {
                            await entity.set.setStateTrue();
                        } else if (
                            !Array.isArray(entity.set.options.role) &&
                            entity.set.options.role?.startsWith('switch')
                        ) {
                            await entity.set.setStateFlip();
                        }
                    }
                }
                break;
            }
            case 'colorTempSlider': {
                if (entry.type === 'light' || entry.type === 'light2') {
                    const item = entry.data;
                    if (this.timeouts.colorTempSlider) {
                        this.adapter.clearTimeout(this.timeouts.colorTempSlider);
                    }
                    if (this.unload || this.adapter.unload) {
                        break;
                    }
                    this.timeouts.colorTempSlider = this.adapter.setTimeout(
                        async (item: typeof entry.data, value) => {
                            if (item && item.White && item.White.value) {
                                await tools.setScaledNumber(item.White, parseInt(value));
                            }
                            if (item && item.ct && item.ct.value && item.ct.value.writeable) {
                                const ct = await tools.getSliderCTFromValue(item.ct);
                                if (ct !== null && String(ct) != value) {
                                    await tools.setSliderCTFromValue(item.ct, parseInt(value));
                                }
                            } else {
                                this.log.warn(
                                    `ct ${item.ct && item.ct.value ? item.ct.value.options.dp : ''} is not writeable!`,
                                );
                            }
                        },
                        150,
                        item,
                        value,
                    );
                }
                break;
            }
            case 'OnOff': {
                if (
                    entry.type === 'light' ||
                    entry.type === 'light2' ||
                    entry.type === 'button' ||
                    entry.type === 'switch' ||
                    entry.type === 'fan'
                ) {
                    if (entry.type === 'light' && entry.role === 'volume.mute') {
                        if (value !== '1') {
                            await entry.data.setValue2?.setStateTrue();
                        } else {
                            await entry.data.setValue1?.setStateTrue();
                        }
                        break;
                    }
                    const item = entry.data;
                    if (item && item.entity1) {
                        await tools.setValueEntry(item.entity1, value === '1');
                    } else {
                        this.log.warn('entity1 is not writeable!');
                    }
                }
                break;
            }
            case 'colorWheel': {
                if (entry.type === 'light' || entry.type === 'light2') {
                    const item = entry.data;
                    if (item && this.config) {
                        switch (this.config.role) {
                            case 'socket':
                            case 'light':
                            case 'dimmer':
                            case 'ct':
                                break;
                            case 'hue':
                                await tools.setHuefromRGB(item, Color.resultToRgb(value));
                                break;
                            case 'rgbThree': {
                                const rgb = Color.resultToRgb(value);
                                await tools.setRGBThreefromRGB(item, rgb);
                                break;
                            }
                            case 'rgbSingle': {
                                const rgb = Color.resultToRgb(value);
                                if (
                                    Color.isRGB(rgb) &&
                                    item?.color?.true &&
                                    item.color.true.options.role !== 'level.color.rgb'
                                ) {
                                    await item.color.true.setState(JSON.stringify(rgb));
                                    break;
                                }
                                // jump to next case if we have a rgb.hex
                            }
                            // eslint-disable-next-line no-fallthrough
                            case 'rgb.hex': {
                                const rgb = Color.resultToRgb(value);
                                if (Color.isRGB(rgb)) {
                                    item.color &&
                                        item.color.true &&
                                        (await item.color.true.setState(Color.ConvertRGBtoHex(rgb.r, rgb.g, rgb.b)));
                                }

                                break;
                            }
                        }
                    } else {
                        this.log.warn('color value is not writeable!');
                    }
                }
                break;
            }
            case 'tiltOpen': {
                if (entry.type !== 'shutter') {
                    break;
                }
                if (entry.data.up2 && entry.data.up2.writeable) {
                    await entry.data.up2.setStateTrue();
                    break;
                }
            }

            // eslint-disable-next-line no-fallthrough
            case 'tiltClose': {
                if (entry.type !== 'shutter') {
                    break;
                }
                if (action === 'tiltClose' && entry.data.down2 && entry.data.down2.writeable) {
                    await entry.data.down2.setStateTrue();
                    break;
                }
            }
            // eslint-disable-next-line no-fallthrough
            case 'tiltStop': {
                if (entry.type !== 'shutter') {
                    break;
                }
                if (action === 'tiltStop' && entry.data.stop2 && entry.data.stop2.writeable) {
                    await entry.data.stop2.setStateTrue();
                    break;
                }
                const items = entry.data;
                const list = await this.getListCommands(items.setList);
                if (list !== null && list.length > 2) {
                    switch (action) {
                        case 'tiltOpen': {
                            await this.adapter.setForeignStateAsync(list[0].id, list[0].value);
                            break;
                        }
                        case 'tiltStop': {
                            await this.adapter.setForeignStateAsync(list[1].id, list[1].value);
                            break;
                        }
                        case 'tiltClose': {
                            await this.adapter.setForeignStateAsync(list[2].id, list[2].value);
                            break;
                        }
                    }
                } else {
                    if (items.entity2 && items.entity2.value) {
                        if (items.entity2.value.type === 'number' && items.entity2.minScale && items.entity2.maxScale) {
                            switch (action) {
                                case 'tiltOpen': {
                                    if (tools.ifValueEntryIs(items.entity2, 'number')) {
                                        // percent: setValueEntry maps it to minScale..maxScale -> the maximum
                                        await tools.setValueEntry(items.entity2, tools.TILT_OPEN_PERCENT);
                                    }
                                    break;
                                }
                                case 'tiltStop': {
                                    if (tools.ifValueEntryIs(items.entity2, 'number')) {
                                        const value = await tools.getValueEntryNumber(items.entity2);
                                        if (value !== null) {
                                            await tools.setValueEntry(items.entity2, value);
                                        }
                                    }
                                    break;
                                }
                                case 'tiltClose': {
                                    if (tools.ifValueEntryIs(items.entity2, 'number')) {
                                        // percent: setValueEntry maps it to minScale..maxScale -> the minimum
                                        await tools.setValueEntry(items.entity2, tools.TILT_CLOSED_PERCENT);
                                    }
                                    break;
                                }
                            }
                        } else if (items.entity2.value.type === 'boolean') {
                            if (action !== 'tiltStop') {
                                await items.entity2.value.setStateFlip();
                            }
                        }
                    }
                }

                break;
            }

            case 'up': {
                if (entry.type !== 'shutter' && entry.type !== 'shutter2') {
                    break;
                }
                if (entry.data.up && entry.data.up.writeable) {
                    await entry.data.up.setStateTrue();
                    break;
                }
            }
            // eslint-disable-next-line no-fallthrough
            case 'stop': {
                if (entry.type !== 'shutter' && entry.type !== 'shutter2') {
                    break;
                }
                if (action === 'stop' && entry.data.stop && entry.data.stop.writeable) {
                    await entry.data.stop.setStateTrue();
                    break;
                }
            }
            // eslint-disable-next-line no-fallthrough
            case 'down': {
                if (entry.type === 'shutter' || entry.type === 'shutter2') {
                    if (action === 'down' && entry.data.down && entry.data.down.writeable) {
                        await entry.data.down.setStateTrue();
                        break;
                    }

                    if (entry.type === 'shutter') {
                        const items = entry.data;
                        const list = await this.getListCommands(items.setList);
                        if (list !== null && list.length > 2) {
                            switch (action) {
                                case 'up': {
                                    await this.adapter.setForeignStateAsync(list[0].id, list[0].value);
                                    break;
                                }
                                case 'stop': {
                                    await this.adapter.setForeignStateAsync(list[1].id, list[1].value);
                                    break;
                                }
                                case 'down': {
                                    await this.adapter.setForeignStateAsync(list[2].id, list[2].value);
                                    break;
                                }
                            }
                        }
                    }
                    const items = entry.data;
                    if (items.entity1 && items.entity1.value && items.entity1.minScale && items.entity1.maxScale) {
                        if (items.entity1.value.type === 'number') {
                            switch (action) {
                                case 'up': {
                                    if (tools.ifValueEntryIs(items.entity1, 'number')) {
                                        const value = await items.entity1.maxScale.getNumber();
                                        if (value !== null) {
                                            await tools.setValueEntry(items.entity1, value);
                                        }
                                    }
                                    break;
                                }
                                case 'stop': {
                                    if (tools.ifValueEntryIs(items.entity1, 'number')) {
                                        const value = await tools.getValueEntryNumber(items.entity1);
                                        if (value !== null) {
                                            await tools.setValueEntry(items.entity1, value);
                                        }
                                    }
                                    break;
                                }
                                case 'down': {
                                    if (tools.ifValueEntryIs(items.entity1, 'number')) {
                                        const value = await items.entity1.minScale.getNumber();
                                        if (value !== null) {
                                            await tools.setValueEntry(items.entity1, value);
                                        }
                                    }
                                    break;
                                }
                            }
                        } else if (items.entity1.value.type === 'boolean') {
                            if (action !== 'stop') {
                                await items.entity1.value.setStateFlip();
                            }
                        }
                    }
                }
                break;
            }
            /**
             * 100 is right 0 left
             */
            case 'positionSlider': {
                if (entry.type === 'shutter') {
                    const items = entry.data;
                    if (tools.ifValueEntryIs(items.entity1, 'number')) {
                        let v = parseInt(value.trim());
                        v = !this.adapter.config.shutterClosedIsZero ? 100 - v : v;
                        await tools.setValueEntry(items.entity1, v);
                    }
                } else if (entry.type === 'shutter2') {
                    const items = entry.data;
                    if (tools.ifValueEntryIs(items.entity1, 'number')) {
                        let v = parseInt(value.trim());
                        v = this.adapter.config.shutterClosedIsZero ? 100 - v : v;
                        await tools.setValueEntry(items.entity1, v);
                    }
                }
                break;
            }
            /**
             * The tilt is written as the slider shows it. It is only turned around where popupShutter
             * turns it around for the display: without a position (see tools.isTiltInverted).
             */
            case 'tiltSlider': {
                if (entry.type === 'shutter') {
                    const items = entry.data;
                    if (tools.ifValueEntryIs(items.entity2, 'number')) {
                        let v = parseInt(value.trim());
                        const hasPosition =
                            ((await tools.getValueEntryNumber(items.entity1)) ??
                                (await tools.getValueEntryBoolean(items.entity1))) !== null;
                        v = tools.isTiltInverted(hasPosition, this.adapter.config.shutterClosedIsZero) ? 100 - v : v;
                        await tools.setValueEntry(items.entity2, v);
                    }
                }
                break;
            }
            case 'positionSlider1':
            case 'positionSlider2':
            case 'positionSlider3': {
                if (entry.type !== 'number') {
                    break;
                }
                const item = entry.data;
                type EntityKey = '1' | '2' | '3';
                for (let a = 1; a <= 3; a++) {
                    const b = (['1', '2', '3'] as EntityKey[])[a - 1];
                    if (action === `positionSlider${b}` && item[`entity${b}`]) {
                        const entity = item[`entity${b}`];
                        if (entity) {
                            {
                                const v = parseInt(value.trim());
                                const minValue = item[`minValue${b}`];
                                let min = 0; // default value
                                if (minValue) {
                                    min = (await minValue.getNumber()) ?? 0;
                                } else if (entity && entity.value && entity.value.common.min != undefined) {
                                    min = entity.value.common.min;
                                }

                                const maxValue = item[`maxValue${b}`];
                                let max = 100;
                                if (maxValue) {
                                    max = (await maxValue.getNumber()) ?? 100;
                                } else if (entity && entity.value && entity.value.common.max != undefined) {
                                    max = entity.value.common.max;
                                }

                                // the counterpart of sliderValueFromEntity in GeneratePopup
                                await tools.setScaledNumber(
                                    entity,
                                    tools.sliderValueToEntity(v, min, max, tools.isScaledToPercent(entity)),
                                );
                            }
                        }
                    }
                }
                break;
            }
            case 'number-set': {
                if (this.timeouts['number-set']) {
                    this.adapter.clearTimeout(this.timeouts['number-set']);
                }
                if (this.unload || this.adapter.unload) {
                    break;
                }

                if (entry.type === 'number') {
                    this.timeouts['number-set'] = this.adapter.setTimeout(
                        async value => {
                            await tools.setValueEntry(entry.data.entity1, parseInt(value), false);
                        },
                        150,
                        value,
                    );
                } else if (entry.type === 'fan') {
                    this.timeouts['number-set'] = this.adapter.setTimeout(
                        async value => {
                            await tools.setValueEntry(entry.data.speed, parseInt(value), false);
                        },
                        150,
                        value,
                    );
                }
                break;
            }
            case 'timer-begin': {
                if (this.tempData?.role === 'ss-timer') {
                    await this.parent.basePanel.screenSaver?.startClockTimer(this.tempData.editSeconds);
                    break;
                }
                if (this.tempData?.role === 'alexa-alarm') {
                    const view = await this.getAlexaAlarmView();
                    if (view.entry && view.status === 0 && view.canStatus) {
                        await this.alexaAlarms?.setEnabled(view.entry.id, true);
                    }
                    break;
                }
                if (this.tempData?.role === 'alexa-timer') {
                    if ((await this.getAlexaTimerAccess())?.canStart) {
                        await this.alexaTimer?.start(Number(this.tempData.editSeconds) || 0);
                    }
                    break;
                }
                if (this.tempData?.role === 'timer') {
                    await this.startInternalTimer();
                    break;
                }
                if (this.dataItems && this.dataItems.type == 'timer' && this.dataItems.data) {
                    this.dataItems.data.setValue2 && (await this.dataItems.data.setValue2.setState(2));
                }
                break;
            }

            case 'timer-start': {
                const input = parseTimerInput(value);
                if (!input || !this.tempData) {
                    break;
                }
                const seconds = input[0] * 3600 + input[1] * 60 + input[2];
                const data = this.dataItems?.type === 'timer' ? this.dataItems.data : undefined;
                const set = data && this.getTimerWriteState(data);
                switch (this.tempData.role) {
                    case 'alexa-timer':
                    case 'ss-timer': {
                        this.tempData.editSeconds = seconds;
                        if (this.visibility) {
                            await this.onStateTrigger();
                        }
                        break;
                    }
                    case 'ex-alarm': {
                        await set?.setState(nextAlarmTs(input[1], input[2], Date.now()));
                        break;
                    }
                    case 'alexa-alarm': {
                        // the fields of the popup are hour and minute, as for ex-alarm
                        const view = await this.getAlexaAlarmView();
                        if (view.entry && view.canSet) {
                            await this.alexaAlarms?.setTime(view.entry.id, input[1], input[2]);
                        }
                        break;
                    }
                    case 'ex-timer': {
                        await set?.setState(timerValueOf(seconds, set.common.unit));
                        break;
                    }
                    case 'timer': {
                        this.clearInternalEnd();
                        this.tempData.value = seconds;
                        this.tempData.status = 'stop';
                        if (set) {
                            const raw = timerValueOf(seconds, set.common.unit);
                            this.tempData.ownSet = raw;
                            await set.setState(raw);
                        }
                        await this.onInternalTimerChanged();
                        break;
                    }
                }
                break;
            }
            case 'timer-finish':
            case 'timer-clear': {
                if (this.tempData?.role === 'ss-timer') {
                    await this.parent.basePanel.screenSaver?.stopClockTimer();
                    break;
                }
                if (this.tempData?.role === 'alexa-timer') {
                    const config = this.dataItems?.type === 'timer' ? this.dataItems.alexaTimer : undefined;
                    if (config?.followMedia) {
                        // the Echo of the media page may have changed since the popup was drawn
                        await this.useAlexaTimer(config);
                    }
                    await this.alexaTimer?.stop();
                    break;
                }
                if (this.tempData?.role === 'alexa-alarm') {
                    // the popup of an alarm has no cancel or finish
                    break;
                }
                const data = this.dataItems?.type === 'timer' ? this.dataItems.data : undefined;
                // an expired internal timer reported its end already
                const reported = this.tempData?.status === 'expired';
                if (this.tempData?.role !== 'timer') {
                    await data?.setValue2?.setState(0);
                }
                switch (this.tempData?.role) {
                    case 'ex-timer': {
                        const set = data?.entity1?.set;
                        const actual = data?.entity1?.value;
                        if (set?.writeable) {
                            await set.setState(0);
                        }
                        if (actual?.writeable) {
                            await actual.setState(0);
                        }
                        break;
                    }
                    case 'timer': {
                        this.clearInternalEnd();
                        this.tempData.value = 0;
                        this.tempData.status = 'stop';
                        break;
                    }
                }
                // only finish reports the end: cancel and clear do not
                if (action === 'timer-finish' && !reported) {
                    await data?.setValue1?.setStateTrue();
                }
                if (this.tempData?.role === 'timer') {
                    await this.onInternalTimerChanged();
                } else {
                    this.notifyClockSource();
                }
                break;
            }
            case 'timer-pause': {
                if (this.tempData?.role === 'ss-timer' || this.tempData?.role === 'alexa-timer') {
                    break;
                }
                if (this.tempData?.role === 'alexa-alarm') {
                    // the button off of an alarm
                    const view = await this.getAlexaAlarmView();
                    if (view.entry && view.status === 2 && view.canStatus) {
                        await this.alexaAlarms?.setEnabled(view.entry.id, false);
                    }
                    break;
                }
                if (this.tempData?.role === 'timer') {
                    this.clearInternalEnd();
                    this.tempData.value = this.internalSeconds();
                    this.tempData.status = 'pause';
                    await this.onInternalTimerChanged();
                    break;
                }
                if (this.dataItems && this.dataItems.type == 'timer' && this.dataItems.data) {
                    this.dataItems.data.setValue2 && (await this.dataItems.data.setValue2.setState(1));
                }
                break;
            }
            default: {
                return false;
            }
        }
        return true;
    }
    protected async onStateTrigger(id: string = '', from?: BaseTriggeredPage): Promise<void> {
        if (this.lastPopupType) {
            if (this.lastPopupType === 'popupThermo') {
                await this.parent.onPopupRequest(this.id, 'popupThermo', '', '', null);
                return;
            }
            const popup = await this.generatePopupMessages(this.lastPopupType, false);
            if (popup && (popup.parts || popup.messages[0])) {
                this.sendPopupToPanel(popup);
            }
        }
        if (
            from &&
            this.parent.basePanel.isOnline &&
            this.parent === this.parent.basePanel.screenSaver &&
            this.parent.basePanel.screenSaver
        ) {
            await this.parent.basePanel.screenSaver.onStateTrigger(id, from);
        }
    }
    async getListCommands(setList: Dataitem | undefined): Promise<NSPanel.listCommand[] | null> {
        if (!setList) {
            return null;
        }
        let list: NSPanel.listCommand[] | null = (await setList.getObject()) as NSPanel.listCommand[] | null;
        if (list === null) {
            const temp = await setList.getString();
            if (temp === null) {
                return null;
            }
            list = temp.split('|').map((a: string): NSPanel.listCommand => {
                const t = a.split('?');
                return typePageItem.islistCommandUnion(t[2])
                    ? { id: t[0], value: t[1], command: t[2] }
                    : { id: t[0], value: t[1] };
            });
        }
        return list;
    }

    /**
     * Die Setzliste besteht aus 1 Arrays in Stringform mit trenner | und einem json mit trenner ? { id: t[0], value: t[1] }
     * oder { id: t[0], value: t[1], command: t[2]} command bitte in der funktion nachsehen. Hier sind meist nicht alle beschrieben
     *
     * Standardnutzung, NSPanelauswahl von z.B. Eintrag 2 benutzt das Element 2 aus diesem Array und setzt die ID auf den Wert value
     * 'flip': Liest den State mit ID ein, negiert den Wert und schreibt ihn wieder zurück. string, number, boolean möglich.
     *
     * @param entry the page item with the list
     * @param value index of the selected entry
     */
    async setListCommand(entry: NSPanel.PageItemDataItems, value: string): Promise<boolean> {
        //if (entry.type !== 'input_sel') return false;
        const item = entry.data;
        if (!item || !('entityInSel' in item)) {
            return false;
        }

        const sList =
            item.entityInSel &&
            (await this.getListFromStates(
                item.entityInSel,
                item.valueList,
                entry.role,
                'valueList2' in item ? item.valueList2 : undefined,
            ));

        if (sList) {
            if (
                (entry.role === 'spotify-speaker' ||
                    entry.role === 'spotify-playlist' ||
                    entry.role === 'spotify-tracklist') &&
                sList.list !== undefined &&
                sList.list[parseInt(value)] !== undefined &&
                sList.states !== undefined &&
                sList.states[parseInt(value)] !== undefined &&
                item.entityInSel &&
                item.entityInSel.set
            ) {
                const v = parseInt(value);
                const index = sList.states[v] || -1;
                if (index !== -1) {
                    await item.entityInSel.set.setState(sList.states[v]);
                }
            } else if (
                entry.role === 'alexa-speaker' &&
                sList.list !== undefined &&
                sList.list[parseInt(value)] !== undefined &&
                item.entityInSel &&
                item.entityInSel.set
            ) {
                const v = parseInt(value);
                // sList.list is built 1:1 from tempData, so the selected position is the tempData index
                const speaker: unknown = Array.isArray(this.tempData) ? this.tempData[v] : undefined;
                // the switch of the page (option speakerMoveMusic, toolbar item alexa-move-music), default true
                const moveMusic = hasMoveMusic(this.parent) ? this.parent.moveMusic : true;
                if (
                    moveMusic &&
                    (this.parent as PageMedia).currentItem?.ident &&
                    (await (this.parent as PageMedia).isPlaying())
                ) {
                    await this.adapter.setForeignStateAsync(
                        `${(this.parent as PageMedia).currentItem!.ident}.Commands.textCommand`,
                        `Schiebe Musik auf ${sList.list[v]}`,
                    );
                }
                if (isAlexaSpeaker(speaker) && speaker.id && this.parent.card == 'cardMedia') {
                    await (this.parent as PageMedia).updateCurrentPlayer(speaker.id, speaker.name);
                }
                const popup = await this.generatePopupMessages('popupInSel', false);
                if (popup && (popup.parts || popup.messages[0])) {
                    this.sendPopupToPanel(popup);
                }

                return true;
            } else if (
                entry.role === 'alexa-playlist' &&
                sList.list !== undefined &&
                sList.list[parseInt(value)] !== undefined &&
                sList.states &&
                sList.states[parseInt(value)] !== undefined &&
                this.tempData.length > 0
            ) {
                const v = parseInt(value);
                if (this.dataItems?.type === 'input_sel' && this.dataItems.data.valueList) {
                    const dp = sList.states[v];
                    if (dp) {
                        await this.adapter.setForeignStateAsync(dp, sList.list[v], false);
                    }
                }
            } else if (
                sList.states !== undefined &&
                sList.states[parseInt(value)] !== undefined &&
                item.entityInSel &&
                item.entityInSel.value
            ) {
                // write to the SET state when there is a writeable one (role select: ACTUAL is read-only),
                // otherwise to value – for the light roles both are the same datapoint (inSel_Alias)
                const target =
                    item.entityInSel.set && item.entityInSel.set.writeable
                        ? item.entityInSel.set
                        : item.entityInSel.value;
                if (target.common?.type === 'number') {
                    await target.setState(parseInt(sList.states[parseInt(value)]));
                } else {
                    await target.setState(sList.states[parseInt(value)]);
                }
                return true;
            }
        }
        if (!item.setList) {
            if (item.entityInSel) {
                let list: string[] | string | object = (item.valueList && (await item.valueList.getObject())) ||
                    (item.valueList && (await item.valueList.getString())) || [
                        '1',
                        '2',
                        '3',
                        '4',
                        '5',
                        '6',
                        '7',
                        '8',
                        '9',
                        '10',
                        '11',
                        '12',
                        '13',
                    ];

                /**
                 * die Liste ist entweder ein mit ? getrennt der String oder ein Array
                 */
                if (list !== null) {
                    if (typeof list === 'string') {
                        list = list.split('?');
                    }
                    if (Array.isArray(list)) {
                        list.splice(48);
                    }
                } else {
                    list = [];
                }
                if (Array.isArray(list) && list.length > parseInt(value)) {
                    if (item.entityInSel.set && item.entityInSel.set.writeable) {
                        await item.entityInSel.set.setState(value);
                    } else if (item.entityInSel.value && item.entityInSel.value.writeable) {
                        await item.entityInSel.value.setState(value);
                    }
                    return true;
                }
            }
            return false;
        }
        const list = await this.getListCommands(item.setList);
        const v = value as keyof typeof list;
        if (list && list[v]) {
            try {
                const obj = await this.parent.basePanel.statesControler.getObjectAsync(list[v].id);
                if (!obj || !obj.common || obj.type !== 'state') {
                    throw new Error('Dont get obj!');
                }

                const type = obj.common.type;
                let newValue: any = null;
                switch (list[v].command) {
                    case 'flip': {
                        const state = await this.adapter.getForeignStateAsync(list[v].id);
                        if (state) {
                            switch (typeof state.val) {
                                case 'string': {
                                    switch (
                                        state.val as 'ON' | 'OFF' | 'TRUE' | 'FALSE' | 'START' | 'STOP' | '0' | '1'
                                    ) {
                                        case 'ON': {
                                            newValue = 'OFF';
                                            break;
                                        }
                                        case 'OFF': {
                                            newValue = 'ON';
                                            break;
                                        }
                                        case 'TRUE': {
                                            newValue = 'FALSE';
                                            break;
                                        }
                                        case 'FALSE': {
                                            newValue = 'TRUE';
                                            break;
                                        }
                                        case 'START': {
                                            newValue = 'STOP';
                                            break;
                                        }
                                        case 'STOP': {
                                            newValue = 'START';
                                            break;
                                        }
                                        case '0': {
                                            newValue = '1';
                                            break;
                                        }
                                        case '1': {
                                            newValue = '0';
                                            break;
                                        }
                                    }
                                    break;
                                }
                                case 'number':
                                case 'bigint': {
                                    newValue = state.val === 1 ? 0 : 1;
                                    break;
                                }
                                case 'boolean': {
                                    newValue = !state.val;
                                    break;
                                }

                                case 'symbol':
                                case 'undefined':
                                case 'object':
                                case 'function':
                                    return false;
                            }
                        }
                        break;
                    }
                    case undefined: {
                        newValue = this.adapter.library.convertToType(list[v].value, type);
                    }
                }

                if (newValue !== null) {
                    await this.adapter.setForeignStateAsync(
                        list[v].id,
                        newValue,
                        list[v].id.startsWith(this.adapter.namespace),
                    );
                    return true;
                }
                this.log.error(`Try to set a null value to ${list[v].id}!`);
            } catch {
                this.log.error(`Id ${list[v].id} is not valid!`);
            }
        }
        return false;
    }
    /**
     * Requests the saved playlists of a squeezeboxrpc instance from the Logitech Media Server.
     *
     * @param inst - adapter instance, e.g. `squeezeboxrpc.0`
     * @returns list of playlists with id and name, empty on error
     */
    async getSqueezeboxPlaylists(inst: string): Promise<{ id: string; name: string }[]> {
        const result: { id: string; name: string }[] = [];
        let response: unknown;
        try {
            response = await this.adapter.sendToAsync(
                inst,
                'cmdGeneral',
                { playerid: '', cmdArray: ['playlists', '0', '999', 'tags:u'] },
                { timeout: 3000 },
            );
        } catch (e) {
            this.log.warn(`Squeezebox playlists from ${inst} failed: ${String(e)}`);
            return result;
        }
        const getLoop = (data: unknown): unknown => {
            if (!data || typeof data !== 'object') {
                return undefined;
            }
            if ('playlists_loop' in data) {
                return data.playlists_loop;
            }
            if ('result' in data) {
                return getLoop(data.result);
            }
            return undefined;
        };
        const loop = getLoop(response);
        if (!Array.isArray(loop)) {
            this.log.debug(`Squeezebox playlists from ${inst}: no playlists in response ${JSON.stringify(response)}`);
            return result;
        }
        for (const entry of loop) {
            if (entry && typeof entry === 'object' && 'id' in entry && 'playlist' in entry) {
                const name = typeof entry.playlist === 'string' ? entry.playlist : '';
                if (name && entry.id != null) {
                    result.push({ id: String(entry.id), name });
                }
            }
        }
        return result;
    }

    async getListFromStates(
        entityInSel: ChangeTypeOfKeys<NSPanel.ValueEntryType, Dataitem | undefined> | undefined,
        valueList: Dataitem | undefined,
        role: DeviceRole | undefined,
        valueList2: Dataitem | undefined = undefined,
    ): Promise<{ value?: string | undefined; list?: string[] | undefined; states?: string[] }> {
        const list: { value?: string | undefined; list?: string[] | undefined; states?: string[] } = {};

        if (entityInSel && entityInSel.value) {
            if (role === 'alexa-speaker') {
                // Alexa Speaker
                if (entityInSel.value.options.dp) {
                    list.list = [];
                    list.states = [];
                    for (const a in this.tempData) {
                        list.list.push(this.tempData[a].name);
                        list.states.push(this.tempData[a].name);
                    }
                    const dp = (this.parent as PageMedia).currentItem?.ident || entityInSel?.value?.options.dp || '';
                    const index = this.tempData.findIndex((a: any) => dp.includes(a.id));
                    if (index !== -1 && !list.value) {
                        list.value = this.tempData[index].name;
                    }
                }
            } else if (role === 'alexa-playlist') {
                // Alexa Playlist
                this.log.debug(`Get Alexa Playlist start`);
                // the Echo device can change on the media page - always use its current Music-Provider states
                const freshStates = await this.getAlexaPlaylistStates();
                if (freshStates) {
                    this.tempData = freshStates;
                }
                if (this.dataItems?.type === 'input_sel' && this.dataItems.data.valueList) {
                    const raw = await this.dataItems.data.valueList.getObject();

                    if (!Array.isArray(raw) || !raw.every(v => typeof v === 'string')) {
                        this.log.error('Alexa playlist: valueList must be string[].');
                    } else {
                        const source = (this.tempData ?? []) as string[];
                        const listOut: string[] = [];
                        const statesOut: string[] = [];

                        for (const entry of raw) {
                            const sep = entry.indexOf('.');
                            if (sep <= 0 || sep >= entry.length - 1) {
                                this.log.warn(`Alexa playlist entry "${entry}" is invalid (expected "state.label").`);
                                continue;
                            }

                            const stateToken = entry.slice(0, sep).trim();
                            const label = entry.slice(sep + 1).trim();

                            const matchedState = findAlexaPlaylistState(source, stateToken);
                            if (!matchedState) {
                                this.log.warn(
                                    `Alexa playlist: no matching state for token "${stateToken}" source "${source.join(', ')}".`,
                                );
                                continue;
                            }

                            listOut.push(label);
                            statesOut.push(matchedState);
                        }

                        list.list = listOut;
                        list.states = statesOut;
                        list.value = '';
                    }
                }
                this.log.debug(`Alexa Playlist list: finish`);
            } else if (role === 'squeezebox-favorites') {
                // Squeezebox favorites from squeezeboxrpc.X.Favorites.<id>.*
                const dp = 'dp' in entityInSel.value.options ? entityInSel.value.options.dp : '';
                const inst = (dp || '').split('.').slice(0, 2).join('.');
                if (inst) {
                    const filterRaw = valueList ? await valueList.getObject() : null;
                    const filter =
                        Array.isArray(filterRaw) && filterRaw.length > 0
                            ? filterRaw.filter((f): f is string => typeof f === 'string')
                            : null;
                    const states = await this.adapter.getForeignStatesAsync(`${inst}.Favorites.*`);
                    const favorites: Record<string, { name?: string; id?: string; isaudio?: boolean }> = {};
                    for (const id in states) {
                        const parts = id.split('.');
                        if (parts.length !== 5) {
                            continue;
                        }
                        const key = parts[3];
                        const prop = parts[4];
                        const val = states[id]?.val;
                        favorites[key] = favorites[key] ?? {};
                        if (prop === 'Name' && typeof val === 'string') {
                            favorites[key].name = val;
                        } else if (prop === 'id' && val != null) {
                            favorites[key].id = String(val);
                        } else if (prop === 'isaudio') {
                            favorites[key].isaudio = val === 1 || val === '1' || val === true;
                        }
                    }
                    list.list = [];
                    list.states = [];
                    for (const fav of Object.values(favorites)) {
                        if (!fav.isaudio || !fav.name || !fav.id) {
                            continue;
                        }
                        if (filter && !filter.includes(fav.name)) {
                            continue;
                        }
                        list.list.push(fav.name);
                        list.states.push(fav.id);
                    }
                    list.value = '';
                }
            } else if (role === 'squeezebox-playlist') {
                // Squeezebox saved playlists - requested from the LMS via sendTo
                const dp = 'dp' in entityInSel.value.options ? entityInSel.value.options.dp : '';
                const inst = (dp || '').split('.').slice(0, 2).join('.');
                if (inst) {
                    const filterRaw = valueList ? await valueList.getObject() : null;
                    const filter =
                        Array.isArray(filterRaw) && filterRaw.length > 0
                            ? filterRaw.filter((f): f is string => typeof f === 'string')
                            : null;
                    list.list = [];
                    list.states = [];
                    list.value = '';
                    for (const playlist of await this.getSqueezeboxPlaylists(inst)) {
                        if (filter && !filter.includes(playlist.name)) {
                            continue;
                        }
                        list.list.push(playlist.name);
                        list.states.push(playlist.id);
                    }
                }
            } else if (role === 'spotify-speaker' || role === 'spotify-playlist') {
                // Spotify Speaker
                if (entityInSel.value.options.dp) {
                    const o = await entityInSel.value.getCommonStates();
                    const v = await entityInSel.value.getString();
                    const al = await valueList?.getObject();

                    if (o) {
                        list.list = [];
                        list.states = [];
                        list.value = '';
                        for (const a in o) {
                            const str = String(o[a]).replace(/\r?\n/g, '').trim();
                            const allow = !Array.isArray(al) || al.length === 0 || al.includes(str);
                            if (allow) {
                                list.list.push(str);

                                list.states.push(a);
                                if (a === v && !list.value) {
                                    list.value = str;
                                }
                            }
                        }
                    }
                }
            } else if (role === 'spotify-tracklist') {
                // Spotify Tracklist
                if (valueList2) {
                    const arr = (await valueList2.getObject()) as NSPanel.spotifyPlaylist | null;
                    if (arr) {
                        list.list = [];
                        list.states = [];
                        const v = await entityInSel.value.getString();
                        for (let a = 0; a < arr.length; a++) {
                            if (arr[a].id === v && !list.value) {
                                list.value = `${arr[a].title}`;
                            }
                            list.list.push(`${arr[a].title}`);
                            list.states.push(String(a + 1));
                        }
                        const value = await entityInSel.value.getNumber();
                        if (value && !Number.isNaN(value) && !list.value) {
                            list.value = list.list[value - 1];
                        }
                    }
                }
            } else if (
                ['string', 'number'].indexOf(entityInSel.value.type ?? '') !== -1 &&
                ((await entityInSel.value.getCommonStates()) || valueList2 != null)
            ) {
                let states: Record<string | number, string> | string[] | null = null;
                const value = await tools.getValueEntryString(entityInSel);

                switch (role) {
                    /*case 'spotify-tracklist': {
                        if (valueList) {
                            const val = (await valueList.getObject()) as NSPanel.spotifyPlaylist | null;
                            if (val) {
                                states = {};
                                for (let a = 0; a < val.length; a++) {
                                    states[a + 1] = val[a].title;
                                }
                                list.value = value ?? undefined;
                            }
                        }
                        break;
                    }*/
                    case '2valuesIsValue': {
                        if (!valueList || !valueList2) {
                            this.log.error('2values requires both valueList and valueList2!');
                            states = [];
                            break;
                        }

                        const filter = (await valueList.getObject()) || [];
                        let fulllist = (await valueList2.getObject()) || [];

                        const isStringArray = (x: unknown): x is string[] =>
                            Array.isArray(x) && x.every(v => typeof v === 'string');

                        if (!isStringArray(filter) || !isStringArray(fulllist)) {
                            this.log.error('2values: valueList/valueList2 must be string[]!');
                            states = [];
                            break;
                        }
                        list.value = value ?? '';
                        if (filter.length > 0) {
                            fulllist = fulllist.filter(v => filter.includes(v));
                        }

                        states = fulllist as string[];
                        break;
                    }
                    default: {
                        states = await entityInSel.value.getCommonStates();
                    }
                }
                if (value !== null && states) {
                    list.list = [];
                    list.states = [];
                    if (Array.isArray(states)) {
                        for (let a = 0; a < states.length; a++) {
                            list.list.push(this.library.getTranslation(String(states[a])));
                            if (role === '2valuesIsValue') {
                                list.states.push(String(states[a]));
                            } else {
                                list.states.push(String(a));
                            }
                        }
                        if (!list.value && role !== '2valuesIsValue') {
                            list.value = states[parseInt(value)] || undefined;
                        }
                    } else {
                        for (const a in states) {
                            list.list.push(this.library.getTranslation(String(states[a])));
                            list.states.push(String(a));
                            if (!list.value) {
                                list.value = states[value];
                            }
                        }
                    }
                }
            } else if (['string', 'number'].indexOf(entityInSel.value.type ?? '') !== -1 && valueList) {
                list.list = [];
                list.states = [];
                const v = await valueList?.getObject();
                if (v && Array.isArray(v) && v.every(ve => typeof ve === 'string')) {
                    // current raw value of the state: the index for plain entries, the value part for "label?value"
                    const value = await tools.getValueEntryString(entityInSel);
                    for (let a = 0; a < v.length; a++) {
                        const arr = v[a].split('?');
                        if (arr.length >= 2) {
                            list.list.push(this.library.getTranslation(arr[0]));
                            list.states.push(String(arr[1]));
                            if (!list.value && value !== null && String(arr[1]) === value) {
                                list.value = arr[0];
                            }
                        } else {
                            list.list.push(this.library.getTranslation(v[a]));
                            list.states.push(String(a));
                            if (!list.value && value !== null && String(a) === value) {
                                list.value = v[a];
                            }
                        }
                    }
                }
                // no entry matched (e.g. a device wrote a foreign text): show the raw value
                if (!list.value) {
                    list.value = (await tools.getValueEntryString(entityInSel)) || undefined;
                }
            }
        } else {
            list.list = [];
            list.states = [];
            const v = await valueList?.getObject();
            if (v && Array.isArray(v) && v.every(ve => typeof ve === 'string')) {
                for (let a = 0; a < v.length; a++) {
                    const arr = v[a].split('?');
                    if (arr.length >= 2) {
                        list.list.push(this.library.getTranslation(arr[0]));
                        list.states.push(String(arr[1]));
                    } else {
                        list.list.push(this.library.getTranslation(v[a]));
                        list.states.push(String(a));
                    }
                }
            }
        }
        return list;
    }
    static isPageItemTextDataItems(F: any): F is NSPanel.PageItemTextDataItems {
        return F && typeof F === 'object' && 'type' in F && F.type === 'text';
    }
}
