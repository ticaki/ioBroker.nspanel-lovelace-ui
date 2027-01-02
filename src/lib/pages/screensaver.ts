import * as Definition from '../const/definition';
import type * as Types from '../types/types';
import * as globals from '../types/function-and-const';
import { Icons } from '../const/icon_mapping';

//import dayjs from 'dayjs';
//import moment from 'moment';
//import parseFormat from 'moment-parseformat';
import { Page } from '../classes/Page';
import type * as pages from '../types/pages';
import * as tools from '../const/tools';
import { PageItem } from './pageItem';
import type { PageInterface } from '../classes/PageInterface';
import type { BaseTriggeredPage } from '../classes/baseClassPage';
import { Color, type RGB } from '../const/Color';
import type { NSPanel } from '../types/NSPanel';
import type { IClientPublishOptions } from 'mqtt';
import {
    SCREENSAVER_CLOCK_BLINK_MIN_VERSION,
    SCREENSAVER_INFO_ICON_TEXTS,
    screensaverInfoColor,
    screensaverInfoFont,
    screensaverInfoNotification,
    SCREENSAVER_INFO_FONT_DEFAULT,
    type ScreensaverInfoFont,
    type ScreensaverInfoIcon,
} from './screensaver-info-icon';
import {
    checkClockTimerPatterns,
    clockTimerUsesAlexa,
    clockTimerUsesPageItem,
    clockTimerUsesSlots,
    isClockTimerComplete,
    screensaverNotifyLines,
    type ScreensaverClockTimer,
} from '../types/adminShareConfig';
import {
    isKnobImageSourceKind,
    isKnobLargeImageId,
    isKnobModel,
    KNOB_SCREENSAVER_SLOTS,
    KNOB_ZENITH_RANGE_DEFAULT,
    knobDateWindow,
    knobFullMoon,
    knobImageSizeOf,
    knobWeatherImage,
    knobZenithFields,
    knobZenithStep,
    knobZenithTarget,
    type KnobImageSize,
    type KnobZenithValue,
} from '../types/knob';
import { itemPopup } from './popup-page';
import { fitKnobItems } from './knob-message';
import type { KnobUserImage } from '../tools/knob-user-image';
import {
    applyScreensaverNotify,
    mergeScreensaverNotify,
    screensaverNotifyQueueCandidate,
    screensaverNotifyQueueId,
    type ScreensaverNotifyCandidate,
    type ScreensaverNotifyCustomColors,
    type ScreensaverNotifyDetails,
    type ScreensaverNotifyQueueEntry,
} from './screensaver-notify-queue';
import {
    isCountdownCommon,
    isTimerOn,
    nextTimerWakeMs,
    selectTimer,
    stepTimerItem,
    stepTimerSlot,
    TIMER_OFF,
    timerSlotKey,
    orderTimerSlotKeys,
    timerActiveValue,
    timerStartValue,
    type ClockTimerAccess,
    type TimerSelection,
    type TimerSlotMemory,
    type TimerStatus,
    type TimerCountdownView,
} from './screensaver-timer';
import type { AlexaTimer } from '../classes/alexa-timer';

/** one timer as read from its two states */
type TimerSource = { activeId: string; dataId: string; activeVal: unknown; dataVal: unknown };

/**
 * an item that wants a slot of a screensaver place (getData): shown (append), filler (hidden, fills free slots) or
 * hidden pinned indicator / bottom item (keeps its slot empty)
 */
export type ScreensaverSlotCandidate<T = PageItem> = {
    /** order of the item */
    idx: number;
    payload: string;
    isFiller: boolean;
    item: T;
    /** slot of a pinned indicator / bottom item (page item `pinnedSlot`) */
    pinnedSlot?: number;
    /** hidden pinned item without filler */
    hidden?: boolean;
};

/**
 * true for the config of a screensaver page, including cards of other adapter versions (screensaver4)
 *
 * @param config config of a page
 */
function isScreensaverConfig(
    config: NonNullable<pages.PageBase['config']>,
): config is pages.screensaverDataItemOptions {
    return typeof config.card === 'string' && config.card.startsWith('screensaver');
}

/**
 * Replaces a screensaver mode or card this adapter version does not know (branch or downgrade, e.g.
 * `tiles`) by the standard screensaver. The page gets its own copy of the config, so the given one -
 * and with it the stored configuration - stays as it is and the mode applies again after an upgrade.
 * Anything else is returned untouched, a config that is no screensaver stays an error of the constructor.
 *
 * @param options configuration of the page
 * @returns the page to use and, after a fallback, the rejected mode and card
 */
export function resolveScreensaverOptions(options: pages.PageBase): {
    options: pages.PageBase;
    rejected?: { mode: unknown; card: unknown };
} {
    const config = options.config;
    if (!config || !isScreensaverConfig(config)) {
        return { options };
    }
    const mode: unknown = config.mode;
    const card: unknown = config.card;
    if (globals.isScreenSaverMode(mode) && typeof card === 'string' && globals.isScreenSaverCardType(card)) {
        return { options };
    }
    return {
        options: { ...options, config: { ...config, card: 'screensaver', mode: 'standard' } },
        rejected: { mode, card },
    };
}

/**
 * TFT version from which on screensaver2/screensaver5 read the long press mask at the end of `weatherUpdate`
 * (`HMI/tools/indicator_long_press_mask.py`): only the marked indicators start the long press and let the clock blink.
 */
export const INDICATOR_LONG_PRESS_MASK_MIN_VERSION = '6.2.0';

/**
 * TFT version from which on the screensavers read field 5 of `notify~`, the background of the notification
 * (`HMI/tools/notify_background.py`). Fields 3/4 (headline/text color) are read by every TFT the adapter supports.
 */
export const NOTIFY_BACKGROUND_MIN_VERSION = '6.2.0';

/** The colors of the notification on the screensaver as the color theme holds them (a missing key is a string). */
export interface ScreensaverNotifyColors {
    /** headline (`tNotifyHead.pco`), field 3 */
    head: unknown;
    /** text (`tNotifyText.pco`), field 4 */
    text: unknown;
    /** background of both (`bco`), field 5 */
    background: unknown;
    /**
     * second background as RGB565, field 6: with field 5 the HMI alternates both every second (TFT 6.2.0+, web panel);
     * undefined = no blinking. Only sent together with the background.
     */
    blink?: number;
}

/**
 * `notify~<headline>~<text>~<headline color>~<text color>~<background>~<second background>` - the colors as RGB565. A
 * color that is no RGB stays empty (the HMI keeps its color, the background then is the one of the screensaver); empty
 * fields at the end are left out. The second background (blinking) only goes with a background. Line breaks of the
 * text (`\n`, `\r\n`, `/r/n`) become CR LF ({@link tools.toPanelLineBreaks}).
 *
 * @param heading headline
 * @param text text
 * @param colors colors of the theme
 * @param withBackground true when the panel reads field 5 ({@link NOTIFY_BACKGROUND_MIN_VERSION}, web panel)
 * @returns the message
 */
export function screensaverNotifyPayload(
    heading: string,
    text: string,
    colors: ScreensaverNotifyColors,
    withBackground: boolean,
): string {
    const fields = [colors.head, colors.text, ...(withBackground ? [colors.background] : [])].map(c =>
        Color.isRGB(c) ? String(Color.rgb_dec565(c)) : '',
    );
    if (withBackground && fields[2] !== '' && colors.blink !== undefined) {
        fields.push(String(colors.blink));
    }
    while (fields.length > 0 && fields[fields.length - 1] === '') {
        fields.pop();
    }
    // the text may have several lines (CR LF for the display), the headline is one line and stays as it is
    return tools.getPayload(tools.getPayloadRemoveTilde('notify', heading, tools.toPanelLineBreaks(text)), ...fields);
}

/**
 * The long press mask of the indicator slots as the HMI reads it: bit (N-1) for indicator N (1 -> 1, 3 -> 4, 7 -> 64).
 *
 * @param supported per indicator slot as sent: true when its indicator has a long press
 * @returns the mask as a decimal number
 */
export function indicatorLongPressMask(supported: readonly boolean[]): number {
    let mask = 0;
    for (let i = 0; i < supported.length; i++) {
        if (supported[i]) {
            mask += 2 ** i;
        }
    }
    return mask;
}

/**
 * Number of indicator slots (from the first one on) of the screensaver `tiles` that can show a text below the icon
 * (ScreensaverEntityShowText): the top row of the landscape models (eu / us-l f1-f5, web-l 7 columns), every slot of
 * the portrait models (us-p, web-p) and of the knob. The others (eu f6/f7 beside the clock) stay icon only.
 *
 * @param model model of the panel
 * @param slots indicator slots of the model
 * @returns the number of slots
 */
export function indicatorTextSlotCount(model: string, slots: number): number {
    if (model === 'us-p' || model === 'web-p' || isKnobModel(model)) {
        return slots;
    }
    return Math.min(slots, model === 'web-l' ? 7 : 5);
}

/**
 * The bit of the long press mask of `weatherUpdate` (screensaver5) that switches the indicators with text to the
 * layout icon on top + text below: bit 8 (256) behind the 8 indicator bits of the HMIs. web-l has 11 indicators with a
 * long press bit each, there it is the first bit behind them (2048) - the web panel reads it the same way.
 *
 * @param slots indicator slots of the model
 * @returns the value of the bit
 */
export function indicatorTextBit(slots: number): number {
    return 2 ** Math.max(8, slots);
}

/** Messages of the screensaver that are only sent when their content changed */
type FilteredMessage = 'weatherUpdate' | 'color' | 'statusUpdate' | 'notify';

/**
 * What a touch of the screensaver background (`bExit`) does, see {@link Screensaver.onExitTap}:
 * - `wake`: it only woke the dark display, the tap is done.
 * - `dismiss`: it takes the notification away (dismissible ones are dismissed), no navigation.
 * - `leave`: it leaves the screensaver, whatever the double click option says.
 * - `normal`: the usual way (timer tap, notification, gesture, double click).
 */
export type ScreensaverExitTap = 'wake' | 'dismiss' | 'leave' | 'normal';

export class Screensaver extends Page {
    items: undefined;
    private step: number = 0;
    private blockButtons: ioBroker.Timeout | undefined;
    rotationTime: number = 300_000;
    public screensaverSwipe: boolean = false;
    private _infoIcon: any = '';
    private timeoutRotation: ioBroker.Timeout | undefined = undefined;
    /** Minimum pause between two weatherUpdate/color bursts - protects the Nextion serial buffer */
    private static readonly minUpdateInterval = 1000;
    /** time of the last burst that was really sent, a press on an item sets it back to 0 */
    private lastUpdateTs: number = 0;
    private updateThrottle: ioBroker.Timeout | undefined = undefined;
    /** counts the runs of update(): only the newest may send, an older one read older values */
    private updateRun: number = 0;
    /** counts the runs of HandleScreensaverStatusIcons(): only the newest goes on after the pause */
    private statusIconsRun: number = 0;
    /** how often update() read the values since the last {@link hourlyRefresh} */
    private updateCount: number = 0;
    /**
     * ms update() and HandleScreensaverStatusIcons() wait before they read the values: changes that arrive right
     * after the trigger (e.g. the real value after an outdated one) are taken along
     */
    private static readonly collectDelay = 5;
    /** running pauses of {@link waitForCollect}: delete() clears the timers and ends the waits */
    private collectWaits: Set<{ timer: ioBroker.Timeout | undefined; resolve: () => void }> = new Set();
    /** places update() reads and sends (also status icons and notification): their waiting triggers are dropped */
    private static readonly updatePlaces: ReadonlySet<string> = new Set([
        'left',
        'bottom',
        'indicator',
        'alternate',
        'favorit',
        'mainIcon',
        'mricon',
        'notify',
    ]);
    /** last sent message per type, see {@link sendIfChanged} */
    private lastSent: Map<FilteredMessage, string> = new Map();
    /** analog clock of a knob: what the last `weatherUpdate` told about the value of the main icon */
    private knobZenith: KnobZenithValue | undefined;
    /** analog clock of a knob: the value written last after a `rotate`, the same one is not written again */
    private knobZenithWritten: number | boolean | undefined;
    /** knob: the picture in the middle, when it comes from an address or a state ({@link initKnobUserImage}) */
    private knobUserImage: KnobUserImage | undefined;
    /** a touch cleared the active notification on the HMI: it takes `weatherUpdate` and `color~` again */
    private notifyHidden: boolean = false;
    public headingNotification: string = '';
    public textNotification: string = '';
    public customNotification: boolean = false;
    /** notifications of the sendTo `screensaverNotify` with an id, see screensaver-notify-queue */
    private notifyQueue: ScreensaverNotifyQueueEntry[] = [];
    private notifyQueueSeq: number = 0;
    /** text of the popup a tap on the icon of the user opens (`cmd.screenSaver.infoText`), empty: no popup */
    public infoText: string = '';
    /** font of {@link infoText} in the popup (`cmd.screenSaver.infoTextFont`), see {@link screensaverInfoFont} */
    private _infoTextFont: ScreensaverInfoFont = SCREENSAVER_INFO_FONT_DEFAULT;
    /** color of the icon of the user (`cmd.screenSaver.infoColor`), undefined: `Color.fgTimeAdd` */
    private _infoColor: RGB | undefined = undefined;
    /** the clock blinks red/white (`cmd.screenSaver.clockBlink`), see {@link sendsClockBlink} */
    private _clockBlink: boolean = false;
    /** the info icon of the last `time~`, undefined: none */
    private shownInfoIcon: ScreensaverInfoIcon | undefined = undefined;
    private activeNotification: boolean = false;
    private activeNotifyId: string = '';
    /**
     * id of the configured notification whose content is on the HMI, '' when none is (nothing shown, a custom one or
     * a reload with `pageType~`). Only a new content of this notification is throttled, see {@link notifyContentInterval}.
     */
    private shownNotifyId: string = '';
    /**
     * A configured notification sends a new content of the notification that is shown at most this often: a value
     * that changes every second must not flood the panel. Showing, hiding and a change to another notification
     * (enabled, priority) are not throttled, nor the custom notification of sendTo/cmd.
     */
    private static readonly notifyContentInterval = 30_000;
    /** time of the last send of a configured notification, the start of the throttle window */
    private notifyContentTs: number = 0;
    /** sends the content that waited for the end of the throttle window */
    private notifyContentTimer: ioBroker.Timeout | undefined = undefined;
    /**
     * The page item whose popup a long press of an indicator opened ({@link openIndicatorPopup}), until the screensaver
     * is shown again ({@link onVisibilityChange}).
     */
    private indicatorPopup: PageItem | undefined = undefined;
    /**
     * The current run of the tap counter of the HMI (`vaTap`, the opt of `bExit`) began with a tap on a dark display
     * (standby brightness 0) while a notification stood on it, see {@link onExitTap}. Decided once with opt 1 and kept
     * for the following taps of the run: the notification is gone after the second one, the third must still leave.
     */
    private wakeTapRun: boolean = false;
    /**
     * A tap that follows a tap on the timer is still the same double click up to this long after it (and the one
     * before, for more than two taps). The HMI has no limit of its own - all screensaver pages: `tc0` press does
     * `vaTap.val+=1` and prepares `bExit,<vaTap>`, its release sends it. Only `tmSleep` sets `vaTap.val=0` when the
     * display dims after `sleepTimeout`, or a reload of the page. So every later tap arrives with opt > 1 and this
     * limit must come from here: a quick double tap is over within it, even with the way over Tasmota and MQTT.
     */
    private static readonly timerTapWindow = 1000;
    /** timer instead of the clock, undefined = none or not usable */
    private clockTimer: ScreensaverClockTimer | undefined = undefined;
    private timerSources: Map<string, TimerSource> = new Map();
    private timerMemory: Map<string, TimerSlotMemory> = new Map();
    /** unit and kind of the data states as far as read */
    private timerCommon: Map<string, { unit?: string; countdownState: boolean }> = new Map();
    private timerPatterns: string[] = [];
    private timerSelection: TimerSelection = TIMER_OFF;
    /** the timer was tapped away, the clock is shown - only at runtime */
    private timerTappedAway: boolean = false;
    private lastTimerTap: number = 0;
    private timerTick: ioBroker.Timeout | undefined = undefined;
    /** page items of this panel that use this timer, see {@link addClockTimerListener} */
    private clockTimerListeners: Set<() => void> = new Set();
    /** a page item is the source of the timer, see {@link connectClockTimerItem} */
    private timerItem: PageItem | undefined = undefined;
    /** an Echo device is the source of the timer (clockTimer.alexa), see {@link initClockTimer} */
    private alexaTimer: AlexaTimer | undefined = undefined;
    /** last timer message on the display, the time trigger of the clock must not repeat it */
    private lastTimerPayload: string = '';
    /** timer status of the last `color~` */
    private colorTimerStatus: TimerStatus = 'off';
    /** the last `color~` was for a shown timer */
    private colorTimerShown: boolean = false;
    /** color of the info icon (tTimeAdd) of the last `color~`, -1 = none sent yet */
    private colorTimeAdd: number = -1;
    /** the HMI drops `color~` while a notification is shown */
    private colorsDropped: boolean = false;
    /** the HMI drops `weatherUpdate` while a notification is shown */
    private weatherDropped: boolean = false;
    /**
     * The page was loaded again (`pageType~`): `time~` follows the content of the next update(), behind `color~` and
     * `weatherUpdate~` - the HMI sets the clock from a global variable while loading the page, it is not urgent.
     */
    private timeAfterRender: boolean = false;
    //readonly mode: Types.ScreensaverModeType = 'standard';
    constructor(config: PageInterface, pageOptions: pages.PageBase) {
        const { options, rejected } = resolveScreensaverOptions(pageOptions);
        if (rejected) {
            config.adapter.log.warn(
                `Screensaver '${config.name}' of panel '${config.panel.friendlyName || config.panel.name}': mode '${String(rejected.mode)}' (card '${String(rejected.card)}') is not known to this adapter version - using 'standard' instead. The stored configuration stays unchanged.`,
            );
        }
        if (
            !options.config ||
            (options.config.card !== 'screensaver' &&
                options.config.card !== 'screensaver2' &&
                options.config.card !== 'screensaver3' &&
                options.config.card !== 'screensaver5')
        ) {
            config.adapter.log.error(
                `Invalid card for screensaver: ${options ? JSON.stringify(options) : 'undefined'}`,
            );
            // a derived class cannot return before super(), that threw a ReferenceError
            throw new Error('Screensaver: invalid config card');
        }
        switch (options.config.mode) {
            case 'standard':
            case 'alternate': {
                config.card = 'screensaver';
                break;
            }
            case 'advanced': {
                config.card = 'screensaver2';
                break;
            }
            case 'easyview': {
                config.card = 'screensaver3';
                break;
            }
            case 'tiles': {
                config.card = 'screensaver5';
                break;
            }
        }
        options.alwaysOn = 'none';
        // flag the page as screensaver - the page items ask for it (indicator taps)
        super(config, options, true);
        this.screensaverSwipe = options.config.screensaverSwipe ?? false;
        this.clockTimer = options.config.clockTimer?.enabled ? options.config.clockTimer : undefined;
        this.rotationTime =
            options.config.rotationTime !== 0 && options.config.rotationTime < 3
                ? 3000
                : options.config.rotationTime * 1000;
        this.neverDeactivateTrigger = true;
        // time, date, notify ... are handled per source - a throttled time trigger must not get lost
        this.replayTriggerPerSource = true;
    }

    async init(): Promise<void> {
        await super.init();
        this.pageItems = await this.createPageItems(this.pageItemConfig);
        await this.basePanel.setScreensaverSwipe(this.screensaverSwipe);
        if (this.pageItems) {
            const indicators = this.pageItems.filter(x => x && x.config && x.config.modeScr === 'indicator');
            for (let a = 0; a < indicators.length; a++) {
                await this.library.writedp(
                    `panels.${this.basePanel.name}.buttons.indicator-${a + 1}`,
                    undefined,
                    Definition.genericStateObjects.panel.panels.buttons.indicator,
                );
                await this.library.writedp(
                    `panels.${this.basePanel.name}.buttons.indicatorLong-${a + 1}`,
                    undefined,
                    Definition.genericStateObjects.panel.panels.buttons.indicatorLong,
                );
            }
        }
        await this.initClockTimer();
        await this.initKnobUserImage();
    }

    /** Knob: the picture from an address or a state, in the size of the screensaver this panel shows */
    private async initKnobUserImage(): Promise<void> {
        const config = this.config;
        if (!this.isKnob || this.knobUserImage || !config || !('knobImage' in config)) {
            return;
        }
        const { knobImage: kind, knobImageSource: source } = config;
        if (!isKnobImageSourceKind(kind) || !source) {
            return;
        }
        if (kind === 'state' && (source.includes('*') || source.startsWith(`${this.adapter.namespace}.`))) {
            this.log.warn(
                `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}': the state '${source}' cannot be the source of the picture - it must be one state outside of this adapter.`,
            );
            return;
        }
        this.knobUserImage = await this.adapter.knobImages?.openUserImage({
            kind,
            source,
            size: knobImageSizeOf(this.basePanel.knobSaverKind),
            states: this.controller.statesControler,
            onChange: () => void this.update(),
        });
        // in case the screensaver was opened meanwhile
        this.knobUserImage?.setActive(this.visibility);
    }

    /**
     * Connects the states of the timer. A timer that can not run is dropped with one warning, the clock stays.
     */
    private async initClockTimer(): Promise<void> {
        const timer = this.clockTimer;
        if (!timer || this.timerSources.size > 0 || this.timerPatterns.length > 0 || this.alexaTimer) {
            return;
        }
        const label = `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}'`;
        if (clockTimerUsesPageItem(timer) && isClockTimerComplete(timer)) {
            // needs the pages, see connectClockTimerItem
            return;
        }
        if (timer.alexa && clockTimerUsesAlexa(timer) && isClockTimerComplete(timer)) {
            this.alexaTimer = this.controller.alexaTimers.get(timer.alexa);
            this.alexaTimer.addListener(this.onTimerItemChange);
            await this.alexaTimer.ready;
            return;
        }
        if (!isClockTimerComplete(timer)) {
            const reason = clockTimerUsesAlexa(timer)
                ? 'no alexa2 instance or Echo device is chosen'
                : clockTimerUsesPageItem(timer)
                  ? 'no page item is chosen'
                  : clockTimerUsesSlots(timer)
                    ? `invalid slot patterns (${checkClockTimerPatterns(timer.activePattern ?? '', timer.dataPattern ?? '')}): '${timer.activePattern ?? ''}', '${timer.dataPattern ?? ''}' - both need exactly one * after a path`
                    : 'the on/off state and the data state are both required';
            this.log.warn(`${label}: timer is ignored, ${reason}.`);
            this.clockTimer = undefined;
            return;
        }
        const states = this.controller.statesControler;
        try {
            if (clockTimerUsesSlots(timer)) {
                const patterns = [(timer.activePattern ?? '').trim(), (timer.dataPattern ?? '').trim()];
                if (patterns.some(p => p.startsWith(`${this.adapter.namespace}.`))) {
                    throw new Error(`patterns must not refer to the adapter's own namespace: ${patterns.join(', ')}`);
                }
                this.timerPatterns = patterns;
                for (const pattern of patterns) {
                    await states.subscribePattern(pattern, this.onTimerPatternState);
                }
                for (const pattern of patterns) {
                    const found = await this.adapter.getForeignStatesAsync(pattern);
                    for (const [id, state] of Object.entries(found)) {
                        this.applyTimerPatternState(id, state);
                    }
                }
            } else {
                const activeId = timer.activeState.trim();
                const dataId = timer.dataState.trim();
                await states.setTrigger(activeId, this);
                await states.setTrigger(dataId, this);
                this.timerSources.set('', {
                    activeId,
                    dataId,
                    activeVal: await states.getStateVal(activeId),
                    dataVal: await states.getStateVal(dataId),
                });
            }
        } catch (err: unknown) {
            this.log.warn(`${label}: timer is ignored: ${String(err)}`);
            await this.releaseTimerPatterns();
            this.timerSources.clear();
            this.clockTimer = undefined;
        }
    }

    /**
     * Connects a page item as the source of the timer, also while its page was never shown. No item, no countdown or
     * a circle (the item uses this screensaver): one warning and the clock stays, the states of the item are not read.
     */
    async connectClockTimerItem(): Promise<void> {
        const itemId = this.clockTimer && clockTimerUsesPageItem(this.clockTimer) ? this.clockTimer.itemId : undefined;
        if (!itemId || this.timerItem) {
            return;
        }
        const found = this.basePanel.findPageItemsById(itemId);
        const item = found.length === 1 ? await found[0].page.getPageItemAt(found[0].index) : undefined;
        let problem = '';
        if (found.length > 1) {
            problem = `the id is used by ${found.length} items of this panel`;
        } else if (!item) {
            problem = 'this panel has no such item';
        } else if (item.usesScreensaverTimer) {
            problem =
                "the item itself uses the timer of the screensaver, that is a circle: remove 'use the timer of the screensaver' from the item or choose another source";
        } else if (!item.isCountdownSource()) {
            problem = 'the item shows no countdown (alarm clock or display without STATUS)';
        }
        if (problem || !item) {
            this.log.warn(
                `Screensaver '${this.name}' of panel '${this.basePanel.friendlyName || this.basePanel.name}': timer from page item '${itemId}' is ignored: ${problem}.`,
            );
            this.clockTimer = undefined;
            await item?.delete();
            return;
        }
        this.timerItem = item;
        await item.useAsClockTimerSource(this.onTimerItemChange);
    }

    private onTimerItemChange = (): void => {
        this.clockTimerListeners.forEach(listener => listener());
        void this.onStateTriggerSuperDoNotOverride('timer', this);
    };

    /**
     * ends the subscriptions by pattern
     */
    private async releaseTimerPatterns(): Promise<void> {
        const patterns = this.timerPatterns;
        this.timerPatterns = [];
        for (const pattern of patterns) {
            try {
                await this.controller.statesControler.unsubscribePattern(pattern, this.onTimerPatternState);
            } catch (err: unknown) {
                this.log.debug(`Timer: unsubscribe of ${pattern} failed: ${String(err)}`);
            }
        }
    }

    /**
     * takes the value of a slot state; a slot of which both states are deleted is gone
     *
     * @param id state id
     * @param state the state, null when it was deleted
     * @returns true when something changed
     */
    private applyTimerPatternState(id: string, state: Types.nsPanelState | ioBroker.State | null): boolean {
        const [activePattern, dataPattern] = this.timerPatterns;
        const val: unknown = state ? state.val : undefined;
        let changed = false;
        for (const [pattern, field] of [
            [activePattern, 'activeVal'],
            [dataPattern, 'dataVal'],
        ] as const) {
            const key = timerSlotKey(pattern, id);
            if (key === undefined) {
                continue;
            }
            let source = this.timerSources.get(key);
            if (!source) {
                if (val === undefined) {
                    continue;
                }
                source = {
                    activeId: activePattern.replace('*', key),
                    dataId: dataPattern.replace('*', key),
                    activeVal: undefined,
                    dataVal: undefined,
                };
                this.timerSources.set(key, source);
            }
            if (source[field] !== val) {
                source[field] = val;
                changed = true;
            }
            if (source.activeVal === undefined && source.dataVal === undefined) {
                this.timerSources.delete(key);
            }
        }
        return changed;
    }

    private onTimerPatternState = (id: string, state: Types.nsPanelState | ioBroker.State | null): void => {
        // a state matched by another subscription as well can arrive twice
        if (this.applyTimerPatternState(id, state)) {
            this.clockTimerListeners?.forEach(listener => listener());
            void this.onStateTriggerSuperDoNotOverride(id, this);
        }
    };

    /**
     * the values of the two states of a simple timer; the trigger follows
     *
     * @param dp state id
     * @param state old and new state
     * @param state.old old state
     * @param state.new new state
     */
    async onStateChange(dp: string, state: { old: Types.nsPanelState; new: Types.nsPanelState }): Promise<void> {
        const source = this.timerSources?.get('');
        if (source?.activeId === dp) {
            source.activeVal = state.new.val;
        }
        if (source?.dataId === dp) {
            source.dataVal = state.new.val;
        }
        if (source?.activeId === dp || source?.dataId === dp) {
            this.clockTimerListeners?.forEach(listener => listener());
        }
        return Promise.resolve();
    }

    /**
     * unit and kind of a data state, read once
     *
     * @param id data state
     * @returns what the object says
     */
    private async timerCommonOf(id: string): Promise<{ unit?: string; countdownState: boolean }> {
        const known = this.timerCommon.get(id);
        if (known) {
            return known;
        }
        const obj = await this.controller.statesControler.getObjectAsync(id);
        if (!obj || obj.type !== 'state') {
            return { countdownState: false };
        }
        const common = { unit: obj.common.unit, countdownState: isCountdownCommon(obj.common) };
        this.timerCommon.set(id, common);
        return common;
    }

    /**
     * The next memory of all slots, the current one stays as it is.
     *
     * @param now current time in ms
     * @returns the memory per slot and whether a new timer began
     */
    private async evaluateTimerSlots(now: number): Promise<{ memory: Map<string, TimerSlotMemory>; started: boolean }> {
        const memory = new Map<string, TimerSlotMemory>();
        let started = false;
        const view = await this.timerSourceView();
        if (view) {
            const key = 'item';
            const step = stepTimerItem(this.timerMemory.get(key), view);
            memory.set(key, step.memory);
            return { memory, started: step.started };
        }
        for (const [key, source] of this.timerSources) {
            const common = await this.timerCommonOf(source.dataId);
            const step = stepTimerSlot(
                this.timerMemory.get(key),
                {
                    on: isTimerOn(source.activeVal),
                    value: source.dataVal,
                    unit: common.unit,
                    countdownState: common.countdownState,
                },
                now,
            );
            memory.set(key, step.memory);
            started = started || step.started;
        }
        return { memory, started };
    }

    /**
     * @returns the countdown of a page item or an Echo device as source, undefined for states as source
     */
    private async timerSourceView(): Promise<TimerCountdownView | undefined> {
        if (this.timerItem) {
            return this.timerItem.getCountdownView();
        }
        return this.alexaTimer?.getView();
    }

    /**
     * What a page item of this panel can do with the timer (`useScreensaverTimer`). Only reads: the evaluation of the
     * display - and with it a tapped away timer and the sending of the display - stays with {@link refreshTimer}.
     *
     * @returns undefined when this screensaver has no usable timer
     */
    async getClockTimerAccess(): Promise<ClockTimerAccess | undefined> {
        if (!this.clockTimer) {
            return undefined;
        }
        const now = Date.now();
        const { memory } = await this.evaluateTimerSlots(now);
        const selection = selectTimer(memory, now);
        const view = await this.timerSourceView();
        if (view) {
            return {
                selection,
                ticking: nextTimerWakeMs(memory, selection, false, now) !== undefined,
                canStart: view.status === 'off' && view.canStart,
                canStop: view.status !== 'off' && view.canStop,
            };
        }
        const shown = selection.key === undefined ? undefined : this.timerSources.get(selection.key);
        const free = await this.findTimerStartSlot();
        return {
            selection,
            ticking: nextTimerWakeMs(memory, selection, false, now) !== undefined,
            canStart: !!free && free.activeCommon.write !== false && free.dataCommon.write !== false,
            canStop: !!shown && (await this.timerStateCommon(shown.activeId))?.write !== false,
        };
    }

    /**
     * Starts the timer in the lowest free slot: first the data, so that switching on never sees the old one.
     *
     * @param seconds duration
     * @returns true when it was written
     */
    async startClockTimer(seconds: number): Promise<boolean> {
        if (this.timerItem) {
            return this.timerItem.startAsClockTimerSource(seconds);
        }
        if (this.alexaTimer) {
            return this.alexaTimer.getView().status === 'off' && this.alexaTimer.start(seconds);
        }
        const slot = await this.findTimerStartSlot();
        if (!slot || seconds <= 0 || slot.activeCommon.write === false || slot.dataCommon.write === false) {
            return false;
        }
        const value = timerStartValue(slot.dataCommon, seconds, Date.now());
        return (
            (await this.writeTimerState(slot.source.dataId, value)) &&
            (await this.writeTimerState(slot.source.activeId, timerActiveValue(slot.activeCommon, true)))
        );
    }

    /**
     * Switches off the slot that is shown.
     *
     * @returns true when it was written
     */
    async stopClockTimer(): Promise<boolean> {
        if (this.timerItem) {
            return this.timerItem.stopAsClockTimerSource();
        }
        if (this.alexaTimer) {
            return this.alexaTimer.stop();
        }
        const access = await this.getClockTimerAccess();
        const shown = access?.selection.key === undefined ? undefined : this.timerSources.get(access.selection.key);
        const common = shown && (await this.timerStateCommon(shown.activeId));
        if (!shown || !common || common.write === false) {
            return false;
        }
        return this.writeTimerState(shown.activeId, timerActiveValue(common, false));
    }

    /**
     * A page item is told about every change of the states of the timer.
     *
     * @param listener called on a change, must not throw
     */
    addClockTimerListener(listener: () => void): void {
        this.clockTimerListeners.add(listener);
    }

    /**
     * @param listener as given to {@link addClockTimerListener}
     */
    removeClockTimerListener(listener: () => void): void {
        this.clockTimerListeners?.delete(listener);
    }

    /**
     * @returns the slot a start takes: the lowest one that is off and whose two states exist
     */
    private async findTimerStartSlot(): Promise<
        { source: TimerSource; activeCommon: ioBroker.StateCommon; dataCommon: ioBroker.StateCommon } | undefined
    > {
        for (const key of orderTimerSlotKeys(this.timerSources.keys())) {
            const source = this.timerSources.get(key);
            if (!source || isTimerOn(source.activeVal)) {
                continue;
            }
            const activeCommon = await this.timerStateCommon(source.activeId);
            const dataCommon = await this.timerStateCommon(source.dataId);
            if (activeCommon && dataCommon) {
                return { source, activeCommon, dataCommon };
            }
        }
        return undefined;
    }

    /**
     * @param id state id
     * @returns common of the state, undefined when it does not exist
     */
    private async timerStateCommon(id: string): Promise<ioBroker.StateCommon | undefined> {
        const obj = await this.controller.statesControler.getObjectAsync(id);
        return obj?.type === 'state' ? obj.common : undefined;
    }

    /**
     * @param id state id
     * @param value value to write, as a command - only states of the adapter are written confirmed
     * @returns false when it failed, that is logged
     */
    private async writeTimerState(id: string, value: ioBroker.StateValue): Promise<boolean> {
        try {
            await this.adapter.setForeignStateAsync(id, value, id.startsWith(`${this.adapter.namespace}.`));
            return true;
        } catch (err: unknown) {
            this.log.warn(`Timer: cannot write ${id}: ${String(err)}`);
            return false;
        }
    }

    /**
     * Evaluates all slots for now. A new timer, or another slot on the display, brings a tapped away timer back.
     *
     * @returns what the display has to show
     */
    private async refreshTimer(): Promise<TimerSelection> {
        if (!this.clockTimer) {
            return TIMER_OFF;
        }
        const now = Date.now();
        const { memory, started } = await this.evaluateTimerSlots(now);
        this.timerMemory = memory;
        const selection = selectTimer(this.timerMemory, now);
        if (
            started ||
            selection.status === 'off' ||
            (selection.key !== undefined && selection.key !== this.timerSelection.key)
        ) {
            this.timerTappedAway = false;
        }
        this.timerSelection = selection;
        return selection;
    }

    /**
     * a state of the timer changed: without a timer before and after it there is nothing to send
     */
    private async onTimerStatesChanged(): Promise<void> {
        const before = this.timerSelection.status;
        const selection = await this.refreshTimer();
        if (before !== 'off' || selection.status !== 'off') {
            await this.HandleTime();
        }
    }

    private clearTimerTick(): void {
        if (this.timerTick) {
            this.adapter.clearTimeout(this.timerTick);
            this.timerTick = undefined;
        }
    }

    /**
     * Wakes up for the next change of the display that comes without a state change.
     *
     * @param selection what the display shows
     */
    private scheduleTimerTick(selection: TimerSelection): void {
        this.clearTimerTick();
        if (!this.visibility || this.unload || this.adapter.unload) {
            return;
        }
        const wait = nextTimerWakeMs(this.timerMemory, selection, this.timerTappedAway, Date.now());
        if (wait !== undefined) {
            this.timerTick = this.adapter.setTimeout(() => {
                this.timerTick = undefined;
                void this.HandleTime();
            }, wait);
        }
    }

    /**
     * The slots of a place (indicator, bottom) with pinned items (admin `pinned`, page item `pinnedSlot`): a pinned
     * item stands on its slot on every window, hidden it leaves the slot empty (no filler takes it). The other items
     * (shown ones, then fillers up to the free slots) fill the remaining slots in their order and skip every pinned slot - with more
     * of them than free slots they page through the free slots (window `step % windows`, windows = ceil(items /
     * free slots)). A numeric `enabled` (overwrite) wins on its slot of every window. A pin outside the slots
     * counts as no pin.
     *
     * @param candidates shown, filler and hidden pinned items of the place, sorted by their order
     * @param max slots of the place on this model
     * @param overwrite payloads of the items with a numeric `enabled`, by slot
     * @param overwriteItems their page items, by slot
     * @param step paging step of the screensaver
     * @returns payloads and page items by slot of the window to send, null without a pin or with an overwrite
     *          outside the slots (the caller works as without pins)
     */
    static placePinnedItems<T>(
        candidates: readonly ScreensaverSlotCandidate<T>[],
        max: number,
        overwrite: readonly string[],
        overwriteItems: readonly (T | undefined)[],
        step: number = 0,
    ): { payloads: string[]; items: (T | undefined)[] } | null {
        const pins = new Map<number, ScreensaverSlotCandidate<T>>();
        for (const entry of candidates) {
            const slot = entry.pinnedSlot;
            if (slot != null && Number.isInteger(slot) && slot >= 0 && slot < max && !pins.has(slot)) {
                pins.set(slot, entry);
            }
        }
        if (pins.size === 0 || overwrite.length > max) {
            return null;
        }
        const pinnedEntries = new Set(pins.values());
        const rest = candidates.filter(e => !pinnedEntries.has(e) && !e.hidden);
        const free = max - pins.size;
        let fillersLeft = Math.max(0, free - rest.filter(e => !e.isFiller).length);
        let sequence: ScreensaverSlotCandidate<T>[] = [];
        for (const entry of rest) {
            if (!entry.isFiller) {
                sequence.push(entry);
            } else if (fillersLeft > 0) {
                sequence.push(entry);
                fillersLeft--;
            }
        }
        if (free > 0 && sequence.length > free) {
            // paging: only the items that are not pinned move through the free slots
            const windows = Math.ceil(sequence.length / free);
            const windowIdx = step % windows;
            sequence = sequence.slice(free * windowIdx, free * (windowIdx + 1));
        }
        const payloads: string[] = [];
        const items: (T | undefined)[] = [];
        let next = 0;
        for (let slot = 0; slot < max; slot++) {
            const pin = pins.get(slot);
            if (pin) {
                // a hidden pin (also one that would fill) keeps the slot empty
                const shown = !pin.hidden && !pin.isFiller;
                payloads[slot] = shown ? pin.payload : '';
                items[slot] = shown ? pin.item : undefined;
            } else if (next < sequence.length) {
                payloads[slot] = sequence[next].payload;
                items[slot] = sequence[next].item;
                next++;
            } else {
                payloads[slot] = '';
                items[slot] = undefined;
            }
        }
        Object.assign(payloads, overwrite);
        Object.assign(items, overwriteItems);
        return { payloads, items };
    }

    /**
     * Build the screensaver message for requested places (order-preserving, parallel).
     *
     * - Runs only for screensaver cards.
     * - Keeps configured order by collecting (place, index, payload) and sorting by index per place.
     * - Numeric `enabled` → overwrite by index; boolean `enabled=false` → skip.
     *
     * @param places Places to include in the message.
     */
    async getData(places: NSPanel.ScreenSaverPlaces[]): Promise<pages.screensaverMessage | null> {
        const config = this.config;
        if (!config || !globals.isScreenSaverCardType(config.card)) {
            return null;
        }

        const message: pages.screensaverMessage = {
            options: {
                indicator: [],
                left: [],
                time: [],
                date: [],
                bottom: [],
                mricon: [],
                favorit: [],
                mainIcon: [],
                alternate: [],
                notify: [],
            },
        };
        const overwrite: Record<NSPanel.ScreenSaverPlaces, string[]> = {
            indicator: [],
            left: [],
            time: [],
            date: [],
            bottom: [],
            mricon: [],
            favorit: [],
            mainIcon: [],
            alternate: [],
            notify: [],
        };

        if (!this.pageItems) {
            return message;
        }

        const model = 'model' in config ? config.model : 'eu';
        const layout = this.mode;

        type AppendResult = {
            kind: 'append';
            place: NSPanel.ScreenSaverPlaces;
            idx: number;
            payload: string;
            item: PageItem;
            pinnedSlot?: number;
        };
        type OverwriteResult = {
            kind: 'overwrite';
            place: NSPanel.ScreenSaverPlaces;
            enabledIndex: number;
            payload: string;
            item: PageItem;
        };
        type FillerResult = {
            kind: 'filler';
            place: NSPanel.ScreenSaverPlaces;
            idx: number;
            payload: string;
            item: PageItem;
            pinnedSlot?: number;
        };
        /** a hidden pinned indicator / bottom item - keeps its slot empty, nothing else */
        type HiddenResult = {
            kind: 'hidden';
            place: NSPanel.ScreenSaverPlaces;
            idx: number;
            item: PageItem;
            pinnedSlot: number;
        };
        type Result = AppendResult | OverwriteResult | FillerResult | HiddenResult | null;

        // Collect results in parallel, but tagged with original index
        const results: Result[] = await Promise.all(
            this.pageItems.map(async (pageItem, idx): Promise<Result> => {
                const place = pageItem?.config?.modeScr;
                if (!place) {
                    return null;
                }

                if (place === 'alternate' && this.mode !== 'alternate') {
                    return null;
                }
                if (!places.includes(place)) {
                    return null;
                }

                const max = Definition.ScreenSaverConst[layout][place].maxEntries[model];
                if (max === 0) {
                    return null;
                }

                // Overwrite via numeric enabled index
                if (place !== 'notify') {
                    const enabledNum = await tools.getEnabledNumber(pageItem.dataItems?.data?.enabled);
                    if (enabledNum != null) {
                        if (enabledNum >= 0) {
                            const payload = await pageItem.getPageItemPayload();
                            if (payload !== '') {
                                return { kind: 'overwrite', place, enabledIndex: enabledNum, payload, item: pageItem };
                            }
                        }
                        return null;
                    }
                }

                // indicator / bottom item pinned to its slot (admin) - checked against the slots in the build below
                const pinnedSlot =
                    place === 'indicator' || place === 'bottom' ? pageItem.config?.pinnedSlot : undefined;

                // Skip via boolean enabled=false
                const enabledBool = await pageItem.isEnabled();
                if (enabledBool === false) {
                    if (pageItem.config?.fillIfBelowMin) {
                        const payload = await pageItem.getPageItemPayload(true);
                        return { kind: 'filler', place, idx, payload, item: pageItem, pinnedSlot };
                    }
                    if (pinnedSlot != null) {
                        return { kind: 'hidden', place, idx, item: pageItem, pinnedSlot };
                    }
                    return null;
                }

                // Default: append with original index
                const payload = await pageItem.getPageItemPayload();
                return { kind: 'append', place, idx, payload, item: pageItem, pinnedSlot };
            }),
        );

        // Apply overwrites and collect appends/fillers grouped by place
        const combinedByPlace: Record<NSPanel.ScreenSaverPlaces, ScreensaverSlotCandidate[]> = {
            indicator: [],
            left: [],
            time: [],
            date: [],
            bottom: [],
            mricon: [],
            favorit: [],
            mainIcon: [],
            alternate: [],
            notify: [],
        };

        // the page item of every indicator slot, parallel to message.options.indicator (long press mask)
        const indicatorOverwrite: PageItem[] = [];
        for (const r of results) {
            if (!r) {
                continue;
            }
            if (r.kind === 'overwrite') {
                overwrite[r.place][r.enabledIndex] = r.payload;
                if (r.place === 'indicator') {
                    indicatorOverwrite[r.enabledIndex] = r.item;
                }
            } else if (r.kind === 'hidden') {
                combinedByPlace[r.place].push({
                    idx: r.idx,
                    payload: '',
                    isFiller: false,
                    item: r.item,
                    pinnedSlot: r.pinnedSlot,
                    hidden: true,
                });
            } else {
                combinedByPlace[r.place].push({
                    idx: r.idx,
                    payload: r.payload,
                    isFiller: r.kind === 'filler',
                    item: r.item,
                    pinnedSlot: r.pinnedSlot,
                });
            }
        }
        let indicatorItems: (PageItem | undefined)[] = [];

        // Build message.options per place in original order, then apply overwrites
        for (const key in message.options) {
            const place = key as NSPanel.ScreenSaverPlaces;
            if (!places.includes(place)) {
                continue;
            }

            const maxForFill =
                Definition.ScreenSaverConst[layout][place].maxEntries[model] ??
                Definition.ScreenSaverConst[layout][place].maxEntries.eu;

            // Sort all candidates by original index
            const candidates = combinedByPlace[place].sort((a, b) => a.idx - b.idx);
            // hidden pinned items only keep their slot empty - without the pins they do not exist
            const combined = candidates.filter(e => !e.hidden);
            const regularCount = combined.filter(e => !e.isFiller).length;
            // How many fillers are needed to reach max
            let fillersLeft = Math.max(0, maxForFill - regularCount);

            // Insert items in original order; fillers only where there is still a slot needed
            const slotItems: (PageItem | undefined)[] = [];
            for (const entry of combined) {
                if (entry.isFiller) {
                    if (fillersLeft > 0) {
                        message.options[place].push(entry.payload);
                        slotItems.push(entry.item);
                        fillersLeft--;
                    }
                } else {
                    message.options[place].push(entry.payload);
                    slotItems.push(entry.item);
                }
            }

            // Apply overwrites (sparse assignment is fine)
            Object.assign(message.options[place], overwrite[place]);
            if (place === 'indicator') {
                Object.assign(slotItems, indicatorOverwrite);
                // pinned indicators keep their slot on every window, the others page through the free slots
                const pinned = Screensaver.placePinnedItems(
                    candidates,
                    maxForFill,
                    overwrite.indicator,
                    indicatorOverwrite,
                    this.step,
                );
                if (pinned) {
                    message.options.indicator = pinned.payloads;
                    slotItems.length = 0;
                    slotItems.push(...pinned.items);
                }
            } else if (place === 'bottom') {
                // pinned bottom items keep their slot on every window, the others page through the free slots
                const pinned = Screensaver.placePinnedItems(candidates, maxForFill, overwrite.bottom, [], this.step);
                if (pinned) {
                    message.options.bottom = pinned.payloads;
                }
            }

            // Windowing/paging
            let max = Definition.ScreenSaverConst[layout][place].maxEntries[model];
            if (max == null) {
                max = Definition.ScreenSaverConst[layout][place].maxEntries.eu;
            }
            if (place === 'notify') {
                message.options[place] = message.options[place].filter(n => n && n !== '~~~~~');
                max = message.options[place].length;
            }
            let items = message.options[place] || [];
            if (items.length > max) {
                const windows = Math.ceil(items.length / max);
                const windowIdx = this.step % windows;
                items = items.slice(max * windowIdx, max * (windowIdx + 1));
                message.options[place] = items;
                if (place === 'indicator') {
                    indicatorItems = slotItems.slice(max * windowIdx, max * (windowIdx + 1));
                }
            } else if (place === 'indicator') {
                indicatorItems = slotItems;
            }

            // Normalize payload fields per slot
            for (let i = 0; i < max; i++) {
                const msg = message.options[place][i];
                if (!msg) {
                    message.options[place][i] = tools.getPayload('', '', '', '', '', '');
                } else {
                    const arr = msg.split('~');
                    arr[0] = '';
                    if (place !== 'indicator' && place !== 'notify') {
                        arr[1] = '';
                    }
                    if (place !== 'notify' && arr.length > 2) {
                        if (!this.readsIconFont(place)) {
                            // only screensaver5 reads the font suffix of an icon, the other pages would show it
                            arr[2] = tools.stripIconFontSuffix(arr[2]);
                        } else {
                            // an icon in a font without icon glyphs (e.g. `¬2` of the battery templates)
                            // stays empty - without the suffix the field draws it in its default font 4
                            arr[2] = tools.dropIconFontWithoutGlyphs(arr[2]);
                        }
                    }
                    message.options[place][i] = tools.getPayloadArrayRemoveTilde(arr);
                }
            }
            if (place === 'indicator') {
                const sent = message.options.indicator;
                message.indicatorLongPress = sent.map(
                    (payload, i) => !!payload.replace(/~/g, '') && this.supportsIndicatorLongPress(indicatorItems[i]),
                );
                // the text layout as soon as one indicator of the text slots wants it - also with an empty text
                const textSlots = indicatorTextSlotCount(model, sent.length);
                message.indicatorText = sent.some(
                    (payload, i) =>
                        i < textSlots && !!payload.replace(/~/g, '') && this.showsIndicatorText(indicatorItems[i]),
                );
            }
        }

        return message;
    }

    /**
     * Send (or clear) a screensaver notification to the panel if the panel is online.
     *
     * @param enabled When true, send heading + text; otherwise clear the notify.
     */
    public sendNotify(enabled: boolean): void {
        if (!this.basePanel.isOnline) {
            return;
        }
        this.customNotification = enabled && (this.headingNotification !== '' || this.textNotification !== '');

        void this.HandleNotification();
    }

    /**
     * @param enabled When true, send heading + text; otherwise clear the notify.
     * @param heading heading of the notification
     * @param text text of the notification
     * @param blink second background (RGB565) of a notification of the admin list, undefined = no blinking
     * @param colors headline/text colors instead of the ones of the theme (queue of the sendTo)
     * @returns true when a message went out
     */
    #sendNotify(
        enabled: boolean,
        heading: string = '',
        text: string = '',
        blink?: number,
        colors?: ScreensaverNotifyCustomColors,
    ): boolean {
        if (!this.basePanel.isOnline) {
            return false;
        }
        const wasActive = this.activeNotification;
        this.activeNotification = enabled && (heading !== '' || text !== '');
        if (!this.activeNotification) {
            this.shownNotifyId = '';
        }
        // no notification is what the HMI starts with: an empty message only clears one that was shown
        if (!this.activeNotification && !wasActive) {
            return false;
        }

        const sent = this.sendIfChanged(
            'notify',
            this.notifyPayload(this.activeNotification, heading, text, blink, colors),
        );
        if (sent) {
            this.notifyHidden = false;
        }
        if (!this.activeNotification) {
            this.resendDropped();
        }
        return sent;
    }

    /**
     * Sends a configured notification. A new content of the notification that is already shown goes out at most every
     * {@link Screensaver.notifyContentInterval} ms: at once when the last send is longer ago, otherwise once at the end
     * of the window with the values of then (HandleNotification reads them again). Nothing goes out for it while a
     * touch has cleared it on the HMI ({@link notifyHidden}) - it comes back with the next `pageType~`. Another
     * notification (enabled, priority) and one after a reload are sent at once.
     *
     * @param id id of the page item of the notification
     * @param heading heading of the notification
     * @param text text of the notification
     * @param blink second background (RGB565) of the notification, undefined = no blinking. Like the colors of the
     * theme it is part of the payload: a new color of the shown notification counts as a new content.
     * @param colors headline/text colors instead of the ones of the theme (queue of the sendTo)
     */
    private sendConfiguredNotify(
        id: string,
        heading: string,
        text: string,
        blink?: number,
        colors?: ScreensaverNotifyCustomColors,
    ): void {
        if (this.shownNotifyId === id && this.activeNotification) {
            if (
                this.notifyHidden ||
                this.lastSent.get('notify') === this.notifyPayload(true, heading, text, blink, colors)
            ) {
                return;
            }
            const wait = this.notifyContentTs + Screensaver.notifyContentInterval - Date.now();
            if (wait > 0) {
                this.scheduleNotifyContent(wait);
                return;
            }
        }
        this.clearNotifyContentTimer();
        if (this.#sendNotify(true, heading, text, blink, colors)) {
            this.notifyContentTs = Date.now();
        }
        this.shownNotifyId = this.activeNotification ? id : '';
    }

    /**
     * Starts the timer for the end of the throttle window of the notification content, unless it runs already.
     *
     * @param wait ms up to the end of the window
     */
    private scheduleNotifyContent(wait: number): void {
        if (this.notifyContentTimer || this.unload || this.adapter.unload) {
            return;
        }
        this.notifyContentTimer = this.adapter.setTimeout(() => {
            this.notifyContentTimer = undefined;
            if (this.unload || this.adapter.unload || !this.visibility) {
                // a screensaver shown again sends everything with its pageType
                return;
            }
            void this.HandleNotification();
        }, wait);
    }

    private clearNotifyContentTimer(): void {
        if (this.notifyContentTimer) {
            this.adapter.clearTimeout(this.notifyContentTimer);
            this.notifyContentTimer = undefined;
        }
    }

    /**
     * @param enabled false: the message that clears the notification
     * @param heading headline
     * @param text text
     * @param blink second background (RGB565) of a notification of the admin list, undefined = no blinking
     * @param custom headline/text colors instead of the ones of the theme (queue of the sendTo)
     */
    private notifyPayload(
        enabled: boolean,
        heading: string,
        text: string,
        blink?: number,
        custom?: ScreensaverNotifyCustomColors,
    ): string {
        if (!enabled) {
            return tools.getPayload('notify', '', '');
        }
        const colors = {
            head: custom?.head ?? Color.fgNotifyHead,
            text: custom?.text ?? Color.fgNotifyText,
            background: Color.bgNotify,
            blink,
        };
        return screensaverNotifyPayload(heading, text, colors, this.sendsNotifyBackground());
    }

    /**
     * true when `notify~` carries the background (field 5): a web panel or a TFT {@link NOTIFY_BACKGROUND_MIN_VERSION}+
     */
    private sendsNotifyBackground(): boolean {
        return this.basePanel.isVirtual || this.basePanel.meetsVersion(NOTIFY_BACKGROUND_MIN_VERSION);
    }

    /**
     * Sends a message of a filtered type when it differs from the last one of that type.
     *
     * @param kind type of the message
     * @param payload the message
     * @returns true when it was sent
     */
    private sendIfChanged(kind: FilteredMessage, payload: string): boolean {
        if (this.lastSent.get(kind) === payload) {
            return false;
        }
        this.lastSent.set(kind, payload);
        // this memory decides, the filter of the base class only knows the very last message of any type
        super.resetLastMessage();
        this.sendToPanel(payload, false);
        return true;
    }

    /**
     * Sends again what the HMI dropped while a notification was shown (`tNotifyHead`/`tNotifyText` not empty): the
     * memory holds these messages as sent. Only useful as soon as the notification is gone from the display.
     */
    private resendDropped(): void {
        const weather = this.lastSent.get('weatherUpdate');
        if (this.weatherDropped && weather !== undefined) {
            this.lastSent.delete('weatherUpdate');
            this.weatherDropped = false;
            this.sendWeather(weather);
        }
        if (this.colorsDropped) {
            this.lastSent.delete('color');
            this.sendColors();
        }
    }

    private sendWeather(payload: string): void {
        if (this.sendIfChanged('weatherUpdate', payload)) {
            this.weatherDropped = this.dropsValues();
        }
    }

    /**
     * Any touch makes the HMI clear a notification by itself (`tc0` press, unless the display is off) - and the adapter
     * only hears of `bExit` or of the indicator. The notification stays active here and is not sent again, also not
     * with a new content of the same notification: it comes back with the next `pageType~` (or another notification
     * takes its place). What the HMI dropped behind it can go out now. With a standby
     * brightness of 0 the touch may have hit a dark display and cleared nothing: then what follows still counts as
     * dropped and is repeated with the next touch or the end of the notification. A tap with a counter above 1 always
     * hit an awake display (the first tap of the run woke it), so the HMI cleared the notification then.
     *
     * @param taps taps counted by the HMI since it dimmed last (opt of the event), undefined when not known
     */
    private onTouch(taps?: number): void {
        if (!this.activeNotification) {
            return;
        }
        this.notifyHidden = (taps !== undefined && taps > 1) || !this.standbyDark();
        this.resendDropped();
    }

    /**
     * A press of the screensaver that is no touch of the background (`buttonPress2`/`buttonPress3` of an indicator,
     * the info icon): the HMI clears a shown notification with every touch, so the press takes it away like the tap of
     * `bExit` does (onScreensaverTouch of the panel): the touch is noted ({@link onTouch}),
     * `cmd.screenSaver.activateNotification` is set to false and the notification is dismissed
     * ({@link deactivateNotify}). Without a notification nothing happens. A press that only woke the dark display
     * ({@link onIndicatorWakeTap}) does not come here; the action of the press runs after this as before.
     *
     * @param opt opt of the event, the taps counted by the HMI
     */
    private async onNotifyPress(opt: string): Promise<void> {
        if (!this.activeNotification) {
            return;
        }
        this.onTouch(Screensaver.tapCount(opt));
        await this.library.writedp(
            `panels.${this.basePanel.name}.cmd.screenSaver.activateNotification`,
            false,
            Definition.genericStateObjects.panel.panels.cmd.screenSaver.activateNotification,
        );
        await this.deactivateNotify();
    }

    /**
     * @returns true when the active standby brightness (day or night) is 0: the display is dark in standby
     */
    private standbyDark(): boolean {
        const dim = this.basePanel.dim;
        return (dim.dayMode ? dim.standby : dim.nightStandby) <= 0;
    }

    /**
     * @param opt opt of the event, the taps counted by the HMI
     * @returns the number of taps, undefined when the event has none
     */
    private static tapCount(opt: string): number | undefined {
        const taps = parseInt(opt, 10);
        return isNaN(taps) ? undefined : taps;
    }

    /**
     * Decides what a touch of the screensaver background (`bExit,<taps>`, also a tile that is no key) does when the
     * standby brightness is 0. The HMI (`tc0` press) clears a shown notification by itself only when `dim!=0`, wakes
     * the display and counts `vaTap` up to the next dimming. So on a dark display the first tap shows the notification
     * that stood there unseen - it must not dismiss it at once.
     *
     * State: {@link wakeTapRun} is decided with every tap of opt 1 (the start of a run of the counter): standby
     * brightness of the current mode is 0 and a notification stands on the HMI (active, not cleared by an earlier
     * touch - configured or manual). Within such a run:
     * - opt 1: `wake` - nothing is dismissed, no state is written, no navigation.
     * - opt 2: `dismiss` - the tap on the notification of today, but never a navigation, also with double click.
     * - opt 3 and more: `leave` - to the main page like a tap without notification, also with double click.
     *
     * The run is kept for its taps even when the notification is gone after opt 2 (dismissed, or cleared by the HMI
     * when it cannot be dismissed). A tap without a number, a new run with opt 1 under other conditions and every
     * `pageType~` (the HMI sets `vaTap` back with a reload) end it. Outside a run the result is `normal`.
     * For `dismiss` and `leave` the touch is noted here ({@link onTouch}) - {@link onTimerTap} is not used for them.
     *
     * On a knob opt 1 always is `wake` with standby brightness 0, also without a notification.
     *
     * @param opt opt of the event, the taps counted by the HMI
     * @returns what the tap does
     */
    onExitTap(opt: string): ScreensaverExitTap {
        const taps = Screensaver.tapCount(opt);
        if (taps === undefined) {
            this.wakeTapRun = false;
            return 'normal';
        }
        if (taps <= 1) {
            this.wakeTapRun = this.standbyDark() && this.activeNotification && !this.notifyHidden;
            return this.wakeTapRun || (this.isKnob && this.standbyDark()) ? 'wake' : 'normal';
        }
        if (!this.wakeTapRun) {
            return 'normal';
        }
        this.onTouch(taps);
        return taps === 2 ? 'dismiss' : 'leave';
    }

    /**
     * A press of an indicator tile (TFT 6.0.8+, `<page>?<n>,button,<taps>`, tap or long press) on a dark display
     * (standby brightness 0): the first touch of a run of the tap counter (opt 1) only wakes the display - no
     * `buttons.indicator(Long)-N`, no command, no popup, no long press. Independent of a notification; `dismiss` and
     * `leave` of {@link onExitTap} do not apply to indicators. Like a `bExit` with opt 1 the touch decides
     * {@link wakeTapRun}: a notification that stood on the dark display is shown now and the next background tap
     * (opt 2) takes it away. A press without a tap count (TFT before 6.0.8) is never a wake tap.
     *
     * On a knob the double click option decides with a standby brightness of 1 and more: with it the first press only
     * wakes as well, without it the press acts.
     *
     * @param opt opt of the event, the taps counted by the HMI
     * @returns true when the press only woke the display and is done
     */
    onIndicatorWakeTap(opt: string): boolean {
        const taps = Screensaver.tapCount(opt);
        if (taps === undefined || taps > 1) {
            return false;
        }
        // the start of a run of the counter, the same decision as a background tap with opt 1
        this.onExitTap(opt);
        return this.standbyDark() || (this.isKnob && this.basePanel.screenSaverDoubleClick);
    }

    /**
     * The knob counts its presses anew without a press of opt 1: it was dimmed, or turned on the screensaver (that
     * wakes the display and counts as the first press, so the next one comes with opt 2). An old {@link wakeTapRun}
     * must not take that press for its own.
     */
    endWakeTapRun(): void {
        this.wakeTapRun = false;
    }

    /**
     * @returns true while the HMI drops `weatherUpdate` and `color~`
     */
    private dropsValues(): boolean {
        return this.activeNotification && !this.notifyHidden;
    }

    /**
     * The memory of the filtered messages goes with the one of the base class.
     */
    resetLastMessage(): void {
        super.resetLastMessage();
        this.lastSent.clear();
    }

    /**
     * A wanted `pageType~` must reach the panel, also when it is the last message: nothing else was sent since then.
     *
     * @param force see {@link Page.sendType}
     */
    sendType(force?: boolean): void {
        if (force || this.basePanel.lastCard !== this.card) {
            super.resetLastMessage();
        }
        super.sendType(force);
    }

    /**
     * The screensaver takes its first colors along with the pageType: `pageType~<card>~~<bg>?<time>?<ampm>?<date>`
     * (the values of the fields 1-4 of `color~`). TFT 6.1.0+ sets them while loading the page, before it is drawn the
     * first time - without them `color~` draws the whole page again. Older TFTs only read field 1 and keep field 3 in
     * a variable the screensavers do not use. `color~` still follows for all other colors.
     *
     * @returns the pageType message with the colors
     */
    protected getPageTypePayload(): string {
        const payload = super.getPageTypePayload();
        if (!globals.isScreenSaverCardType(this.card)) {
            return payload;
        }
        return `${payload}~~${this.pageTypeColors()}`;
    }

    /**
     * @returns background, time, AM/PM and date color as RGB565, separated by `?`
     */
    private pageTypeColors(): string {
        return [Color.background as RGB, this.timeColor(), Color.fgTimeAmPm as RGB, Color.fgDate as RGB]
            .map(color => Color.rgb_dec565(color))
            .join('?');
    }

    /**
     * Every `pageType~` loads the page again on the HMI: empty values, default colors and no notification
     * (`vscope` 0, `txt` empty in tNotifyHead and tNotifyText, `load` hides both), whoever asked for it.
     * Everything follows with the next update(), each way that sends a pageType runs one.
     *
     * @param payload the message
     * @param ackForType see {@link BaseTriggeredPage.sendToPanelClass}
     * @param force see {@link BaseTriggeredPage.sendToPanelClass}
     * @param opt see {@link BaseTriggeredPage.sendToPanelClass}
     */
    protected sendToPanelClass(
        payload: string,
        ackForType: boolean,
        force?: boolean,
        opt?: IClientPublishOptions,
    ): void {
        // the popup of a long press lies on top: what the screensaver sends meanwhile comes again with its next pageType
        if (
            this.indicatorPopup &&
            this.sleep &&
            !payload.startsWith('entityUpdateDetail') &&
            !payload.startsWith('pageType~popup')
        ) {
            return;
        }
        if (payload.startsWith('pageType~')) {
            this.lastSent.clear();
            this.activeNotification = false;
            this.colorsDropped = false;
            this.weatherDropped = false;
            this.lastTimerPayload = '';
            this.notifyHidden = false;
            this.shownNotifyId = '';
            this.wakeTapRun = false;
            this.lastUpdateTs = 0;
            this.timeAfterRender = true;
        }
        super.sendToPanelClass(payload, ackForType, force, opt);
    }

    /** Current info icon (readonly property wrapper). */
    get infoIcon(): string {
        return this._infoIcon;
    }

    /**
     * Update the info icon and trigger time handling refresh.
     */
    set infoIcon(infoIcon: string) {
        this._infoIcon = infoIcon;
        void this.HandleTime();
    }

    /**
     * Update the screensaver view with data for selected places.
     * - Prepends an empty payload to 'alternate' if it contains entries
     * - Sends a 'weatherUpdate' payload with concatenated place arrays and the colors, only when they changed: the same
     *   content sends nothing and starts no pause
     * - Waits {@link Screensaver.collectDelay} ms first, only the newest run goes on; then the trigger throttle starts
     *   again and the waiting triggers of the places sent here are dropped.
     * - At most one burst every 1 s: a change arriving earlier waits for one deferred update, which reads the values
     *   again. Time/date updates are not affected, a press on an item ends the pause.
     * - Status icons and notifications come along with every update that is not deferred, only when they changed.
     * - After a `pageType~` the order is `color~` (draws the empty page with its background), `weatherUpdate~`,
     *   `time~` and then everything else.
     */
    async update(): Promise<void> {
        if (!this.visibility) {
            return;
        }
        const run = ++this.updateRun;
        if (!(await this.waitForCollect()) || run !== this.updateRun) {
            return;
        }
        // from here the values are read: a trigger arriving from now on runs again after the throttle
        this.restartTriggerThrottle(from => Screensaver.updatePlaces.has(this.placeOf(from) ?? ''));
        this.updateCount++;
        await super.update();

        // the analog clock of a knob has no items at its rim: favorit and main icon only
        const analog = this.knobAnalog;
        const places: NSPanel.ScreenSaverPlaces[] = analog
            ? ['favorit']
            : ['left', 'bottom', 'indicator', 'alternate', 'favorit'];
        if (this.isKnob) {
            places.push('mainIcon');
        }
        const message = await this.getData(places);
        if (message && analog) {
            message.knob = {
                zenith: message.options.mainIcon[0] ? await this.readKnobZenith() : undefined,
                dateWindow: knobDateWindow(new Date(), this.library.getLocalLanguage()),
            };
        }
        if (run !== this.updateRun || !this.visibility) {
            // a newer update takes over, also the time after a pageType
            return;
        }
        if (message === null) {
            await this.sendTimeAfterRender();
            return;
        }

        const msg = this.weatherPayload(message);
        this.knobZenith = message.knob?.zenith;
        if (this.knobZenith?.value !== this.knobZenithWritten) {
            // the state went somewhere else: turning back to the value written last writes it again
            this.knobZenithWritten = undefined;
        }
        if (this.lastSent.get('weatherUpdate') !== msg || this.lastSent.get('color') !== this.colorPayload()) {
            const now = Date.now();
            const wait = this.lastUpdateTs + Screensaver.minUpdateInterval - now;
            if (wait > 0) {
                if (!this.updateThrottle && !this.unload && !this.adapter.unload) {
                    this.updateThrottle = this.adapter.setTimeout(() => {
                        this.updateThrottle = undefined;
                        void this.update();
                    }, wait);
                }
                await this.sendTimeAfterRender();
                return;
            }
            this.lastUpdateTs = now;
            // the color first: with a colored background it draws the whole page - on the empty page that is cheap
            this.sendColors();
            this.sendWeather(msg);
        }
        await this.sendTimeAfterRender();
        // not all of their data has a trigger: the filter of these messages sends only what changed
        await this.sendStatusIcons();
        await this.HandleNotification();
    }

    /**
     * Called every hour: when update() did not read the values since the last call, it runs now - values of read
     * functions without a trigger are read again. update() also sends the status icons. Then the counter starts again at 0.
     */
    async hourlyRefresh(): Promise<void> {
        if (this.updateCount === 0) {
            await this.update();
        }
        this.updateCount = 0;
    }

    /**
     * Waits {@link Screensaver.collectDelay} ms.
     *
     * @returns false when the page or the adapter unloads or the page is no longer visible
     */
    private async waitForCollect(): Promise<boolean> {
        if (this.unload || this.adapter.unload) {
            return false;
        }
        await new Promise<void>(resolve => {
            const wait: { timer: ioBroker.Timeout | undefined; resolve: () => void } = {
                timer: undefined,
                resolve: (): void => {
                    this.collectWaits.delete(wait);
                    resolve();
                },
            };
            this.collectWaits.add(wait);
            wait.timer = this.adapter.setTimeout(wait.resolve, Screensaver.collectDelay);
        });
        return !this.unload && !this.adapter.unload && this.visibility;
    }

    /**
     * The place (modeScr) of the item that sent a trigger.
     *
     * @param from the source of the trigger
     * @returns the place, undefined for anything but an item of this page (e.g. the time/timer of the page itself)
     */
    private placeOf(from: BaseTriggeredPage): string | undefined {
        if (!(from instanceof PageItem) || !this.pageItems) {
            return undefined;
        }
        const index = parseInt(from.id.split('?')[1]);
        return this.pageItems[index]?.config?.modeScr;
    }

    /**
     * Sends `time~` once after a `pageType~`, see {@link timeAfterRender}.
     */
    private async sendTimeAfterRender(): Promise<void> {
        if (!this.timeAfterRender) {
            return;
        }
        this.timeAfterRender = false;
        await this.HandleTime();
    }

    public async createPageItems(
        pageItemsConfig: (NSPanel.PageItemDataItemsOptions | undefined)[] | undefined,
    ): Promise<(PageItem | undefined)[] | undefined> {
        return await super.createPageItems(pageItemsConfig);
    }

    public sendColors(): void {
        const colorPayload = this.colorPayload();
        this.colorTimerStatus = this.timerSelection?.status ?? 'off';
        this.colorTimerShown = this.isTimerShown();
        this.colorTimeAdd = Color.rgb_dec565(this.timeAddColor());
        if (this.sendIfChanged('color', colorPayload)) {
            this.colorsDropped = this.dropsValues();
        }
    }

    private colorPayload(): string {
        return `color~${Color.rgb_dec565(Color.background as RGB)}~${
            Color.rgb_dec565(this.timeColor()) // tTime
        }~${
            Color.rgb_dec565(Color.fgTimeAmPm as RGB) // timeAMPM
        }~${
            Color.rgb_dec565(Color.fgDate as RGB) // tDate
        }~${
            Color.rgb_dec565(Color.fgMain as RGB) // tMainText
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast1
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast2
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast3
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast4
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast1Val
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast2Val
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast3Val
        }~${
            Color.rgb_dec565(Color.fgForecast as RGB) // tForecast4Val
        }~${
            Color.rgb_dec565(Color.fgBar as RGB) // bar
        }~${
            Color.rgb_dec565(Color.fgMainAlt as RGB) // tMainTextAlt2
        }~${
            Color.rgb_dec565(this.timeAddColor()) // tTimeAdd
        }`;
    }

    /**
     * @returns color of the info icon: the timer overrides it as long as it is active, the icon of the user has
     * the color of `cmd.screenSaver.infoColor`
     */
    private timeAddColor(): RGB {
        switch (this.timerSelection?.status) {
            case 'running':
            case 'paused':
                return Color.Orange;
            case 'expired':
                return Color.Red;
            default:
                return (this.shownInfoIcon?.user && this._infoColor) || (Color.fgTimeAdd as RGB);
        }
    }

    /**
     * @returns color of the time: the one of the timer while it is on the display - after a tap to the clock only the
     * icon keeps it
     */
    private timeColor(): RGB {
        return this.isTimerShown() ? this.timeAddColor() : (Color.fgTime as RGB);
    }

    /**
     * @returns true while the display shows the timer instead of the clock
     */
    private isTimerShown(): boolean {
        const status = this.timerSelection?.status ?? 'off';
        return status !== 'off' && !this.timerTappedAway;
    }

    async onVisibilityChange(v: boolean): Promise<void> {
        //await super.onVisibilityChange(v);
        this.closeIndicatorPopup();
        this.knobUserImage?.setActive(v);
        this.step = 0;
        if (v) {
            // a freshly shown screensaver must be rendered immediately and completely
            this.lastUpdateTs = 0;
            this.resetLastMessage();
            this.timerTappedAway = false;
            this.lastTimerTap = 0;
            this.lastTimerPayload = '';
            // also without a pageType (same card as before) the time follows the content of the update
            this.timeAfterRender = true;
            this.sendType();
            await this.restartRotationLoop();
            // in case the update could not send it
            await this.sendTimeAfterRender();
        } else {
            if (this.timeoutRotation) {
                this.adapter.clearTimeout(this.timeoutRotation);
            }
            this.clearTimerTick();
        }
    }
    async restartRotationLoop(): Promise<void> {
        if (this.timeoutRotation) {
            this.adapter.clearTimeout(this.timeoutRotation);
        }
        await this.rotationLoop();
    }
    rotationLoop = async (): Promise<void> => {
        // only use this if screensaver is activated
        if (!this.visibility) {
            return;
        }
        await this.update();

        if (this.rotationTime === 0) {
            this.step = 0;
            return;
        }
        this.step = this.step > 10_000 ? 0 : this.step + 1;
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.timeoutRotation = this.adapter.setTimeout(
            this.rotationLoop,
            this.rotationTime < 3000 ? 3000 : this.rotationTime,
        );
    };

    /**
     * ..
     *
     * @param _dp - the dp that triggered the state
     * @param from - the class that triggered the state
     */
    onStateTrigger = async (_dp: string, from: BaseTriggeredPage): Promise<void> => {
        const config = this.config;
        if (!config || !globals.isScreenSaverCardType(config.card)) {
            return;
        }
        if (from === this) {
            await this.onTimerStatesChanged();
            return;
        }
        const place = this.placeOf(from);
        if (place !== undefined) {
            switch (place) {
                case 'bottom':
                case 'indicator': {
                    // the analog clock of a knob shows none of them
                    if (!this.knobAnalog) {
                        await this.update();
                    }
                    break;
                }
                case 'left':
                case 'alternate':
                case 'favorit': {
                    await this.update();
                    break;
                }
                case 'mricon': {
                    await this.HandleScreensaverStatusIcons();
                    break;
                }
                case 'time': {
                    await this.HandleTime();
                    break;
                }
                case 'date': {
                    await this.HandleDate();
                    if (this.knobAnalog) {
                        // change of the day: the date window is a field of `weatherUpdate`
                        await this.update();
                    }
                    break;
                }
                case 'notify': {
                    await this.HandleNotification();
                    break;
                }
                case 'mainIcon': {
                    // a place of the knob only
                    if (this.isKnob) {
                        await this.update();
                    }
                    break;
                }
            }
        }
    };
    async HandleTime(): Promise<void> {
        if (this.basePanel.isOnline === false) {
            return;
        }
        const timer = await this.refreshTimer();
        const timerActive = timer.status !== 'off';
        if (timerActive && !this.visibility) {
            // onVisibilityChange brings it up to date
            return;
        }
        // the hands of the analog clock of a knob cannot show a remaining time: always the time of day
        const showTimer = timerActive && !this.timerTappedAway && !this.knobAnalog;
        let text = timer.text;
        if (!showTimer) {
            const message = await this.getData(['time']);

            if (message === null || !message.options.time[0]) {
                this.log.debug('HandleTime: no message, no time or panel is offline');
                return;
            }
            text = message.options.time[0].split('~')[5];
        }
        // order: timer, the icon of the user, the system icons (development firmware before firmware update)
        let infoIcon: ScreensaverInfoIcon | undefined = this.infoIcon ? { name: this.infoIcon, user: true } : undefined;
        if (timerActive) {
            // stays while the timer is active, also after a tap to the clock - before everything else
            const iconName =
                timer.status === 'expired' ? 'timer-alert' : timer.status === 'paused' ? 'timer-pause' : 'timer-sand';
            infoIcon = { name: iconName, user: false };
        } else if (infoIcon || this.basePanel.isVirtual) {
            // the icon of the user stays; a web panel has no TFT firmware - no development and no update symbol
        } else if (this.basePanel.info.nspanel.displayVersion === '0.0.0') {
            // only for development firmware - never the update symbol, also not with hideDeveloperSymbols
            if (!this.adapter.config.hideDeveloperSymbols) {
                infoIcon = { name: 'cog-refresh-outline', user: false };
            }
        } else if (
            tools.isVersionOlder(this.basePanel.info.nspanel.displayVersion, this.basePanel.info.nspanel.onlineVersion)
        ) {
            // only if a newer firmware is available - not for a newer TFT on the display or an unknown version
            infoIcon = { name: 'wrench-clock', user: false };
        }
        const icon = infoIcon ? `~${Icons.GetIcon(infoIcon.name)}` : '';
        // what a tap on the icon explains, see onInfoIconTap
        this.shownInfoIcon = icon ? infoIcon : undefined;

        // time and icon get their color from color~, only sent when it changes: with the same background the HMI just
        // sets the font colors of its elements, the page is not drawn again
        const colorsChanged =
            this.visibility &&
            ((!!this.clockTimer && (this.colorTimerStatus !== timer.status || this.colorTimerShown !== showTimer)) ||
                // e.g. the color of the icon of the user (-1: the page sends color~ when it is drawn)
                (this.colorTimeAdd !== -1 && this.colorTimeAdd !== Color.rgb_dec565(this.timeAddColor())));
        const payload = `time~${text}${icon}`;
        this.scheduleTimerTick(timer);
        // the way to the clock: first the color, no moment of an orange or red clock
        if (colorsChanged && !showTimer) {
            this.sendColors();
        }
        if (!showTimer || payload !== this.lastTimerPayload) {
            this.lastTimerPayload = showTimer ? payload : '';
            this.sendToPanel(payload, false);
        }
        // a timer on the display: first the text, at its end 0.1 must not turn red before it shows 0.0
        if (colorsChanged && showTimer) {
            this.sendColors();
        }
    }
    async HandleDate(): Promise<void> {
        if (this.basePanel.isOnline === false) {
            return;
        }
        const message = await this.getData(['date']);
        if (message === null || !message.options.date[0]) {
            this.log.debug('HandleDate: no message, no date or panel is offline');
            return;
        }
        this.sendToPanel(`date~${message.options.date[0].split('~')[5]}`, false);
    }

    async HandleScreensaverStatusIcons(): Promise<void> {
        if (!this.visibility) {
            return;
        }
        const run = ++this.statusIconsRun;
        if (!(await this.waitForCollect()) || run !== this.statusIconsRun) {
            return;
        }
        // from here the values are read: a trigger arriving from now on runs again after the throttle
        this.restartTriggerThrottle(from => this.placeOf(from) === 'mricon');
        await this.sendStatusIcons();
    }

    /**
     * Reads the status icons and sends `statusUpdate~` when it changed - without a pause, see
     * {@link HandleScreensaverStatusIcons}.
     */
    private async sendStatusIcons(): Promise<void> {
        if (!this.visibility) {
            return;
        }

        const message = await this.getData(['mricon']);
        if (message === null) {
            return;
        }
        const mrIcon1 = (message.options.mricon[0] ?? '').split('~');
        const mrIcon2 = (message.options.mricon[1] ?? '').split('~');
        const msgArray: string[] = [
            'statusUpdate',
            mrIcon1[2] ?? '',
            mrIcon1[3] ?? '',
            mrIcon2[2] ?? '',
            mrIcon2[3] ?? '',
            this.basePanel.info.nspanel.bigIconLeft ? '1' : '',
            this.basePanel.info.nspanel.bigIconRight ? '1' : '',
        ];
        if (this._clockBlink && this.sendsClockBlink()) {
            // field 7: the clock blinks red/white, see SCREENSAVER_CLOCK_BLINK_MIN_VERSION
            msgArray.push('1');
        }
        const msg = tools.getPayloadArrayRemoveTilde(msgArray);
        this.sendIfChanged('statusUpdate', msg);
    }

    /**
     * true when the panel reads the blink flag of the clock (field 7 of `statusUpdate`): a web panel or a TFT
     * {@link SCREENSAVER_CLOCK_BLINK_MIN_VERSION}+ - older TFTs get the message as before.
     */
    private sendsClockBlink(): boolean {
        return this.basePanel.isVirtual || this.basePanel.meetsVersion(SCREENSAVER_CLOCK_BLINK_MIN_VERSION);
    }

    /** the clock blinks red/white until it is set to false (`cmd.screenSaver.clockBlink`) */
    get clockBlink(): boolean {
        return this._clockBlink;
    }

    /**
     * Starts or ends the blinking of the clock: the next `statusUpdate~` carries the flag, also after every
     * `pageType~` of the screensaver (it clears the memory of the sent messages).
     */
    set clockBlink(blink: boolean) {
        if (this._clockBlink === blink) {
            return;
        }
        this._clockBlink = blink;
        void this.sendStatusIcons();
    }

    /** font of the text of the user icon in the popup of the info icon */
    get infoTextFont(): ScreensaverInfoFont {
        return this._infoTextFont;
    }

    /**
     * Sets the font of the text of the user icon from `cmd.screenSaver.infoTextFont`.
     *
     * @param value value of the state: 0..5, anything else gives {@link SCREENSAVER_INFO_FONT_DEFAULT}
     * @returns the font used
     */
    setInfoTextFont(value: unknown): ScreensaverInfoFont {
        this._infoTextFont = screensaverInfoFont(value);
        return this._infoTextFont;
    }

    /**
     * Sets the color of the icon of the user from `cmd.screenSaver.infoColor`: a visible screensaver gets a new
     * `color~` when the color of the shown icon changes.
     *
     * @param value value of the state: `#rrggbb` or an RGB object, anything else gives `Color.fgTimeAdd`
     * @returns the color used as `#rrggbb`, empty for the default color
     */
    setInfoColor(value: unknown): string {
        this._infoColor = screensaverInfoColor(value);
        void this.HandleTime();
        return this._infoColor ? Color.ConvertRGBtoHex(this._infoColor.r, this._infoColor.g, this._infoColor.b) : '';
    }

    /**
     * A tap on the info icon next to the clock (TFT 6.2.0+ and web panels, `buttonPress2,bInfo,button,<taps>`):
     * - standby brightness 0: the first touch only wakes the display ({@link onIndicatorWakeTap}), nothing else.
     * - an icon of the adapter (timer, development firmware, firmware update): a popup with the small icon and a
     *   translated explanation.
     * - the icon of the user (`cmd.screenSaver.infoIcon`): `buttons.infoIcon` is always written, the popup with the
     *   icon and {@link infoText} opens only when the text is not empty.
     * The popup closes like any notification (cross or timeout) and brings the screensaver back.
     *
     * @param event the event of the panel
     */
    async onInfoIconTap(event: Types.IncomingEvent): Promise<void> {
        if (this.unload || this.adapter.unload) {
            return;
        }
        if (this.onIndicatorWakeTap(event.opt)) {
            return;
        }
        // the HMI clears a shown notification with every touch, as with a key of an indicator
        await this.onNotifyPress(event.opt);
        const icon = this.shownInfoIcon;
        if (!icon) {
            this.log.debug('Tap on the info icon of the screensaver, but no icon is shown');
            return;
        }
        let text = '';
        let font = SCREENSAVER_INFO_FONT_DEFAULT;
        if (icon.user) {
            await this.library.writedp(
                `panels.${this.basePanel.name}.buttons.infoIcon`,
                true,
                Definition.genericStateObjects.panel.panels.buttons.infoIcon,
            );
            text = this.infoText;
            font = this._infoTextFont;
        } else {
            const key = SCREENSAVER_INFO_ICON_TEXTS[icon.name];
            text = key ? this.library.getTranslation(key) : '';
        }
        if (!text) {
            return;
        }
        await this.basePanel.statesControler.setInternalState(
            `${this.basePanel.name}/cmd/popupNotificationCustom`,
            JSON.stringify(
                screensaverInfoNotification({
                    icon: icon.name,
                    // the color the icon has on the screensaver (color~ field tTimeAdd)
                    iconColor: this.timeAddColor(),
                    text,
                    font,
                    model: this.basePanel.info.nspanel.model,
                }),
            ),
            false,
        );
    }

    async HandleNotification(): Promise<void> {
        if (this.basePanel.isOnline === false) {
            return;
        }
        const message = await this.getData(['notify']);
        if (message === null) {
            return;
        }
        // only use valid notify entries
        // format: type~int~icon~color~heading<sp!it>prio<sp!it>buzzer<sp!it>blink~text
        // lower prio = higher priority
        const adminList: ScreensaverNotifyCandidate[] = message.options.notify
            .map(n => n.split('~'))
            .filter(n => n[4] !== '' || n[5] !== '')
            .map(n => {
                const s = n[5].split('<sp!it>');
                const { heading, text } = screensaverNotifyLines({ icon: n[2], headline: s[0], text: n[4] });
                const prio = !isNaN(parseInt(s[1], 10)) ? parseInt(s[1], 10) : 99;
                const buzzer = s[2];
                const blinkValue = parseInt(s[3] ?? '', 10);
                const blink = Number.isInteger(blinkValue) && blinkValue >= 0 ? blinkValue : undefined;
                const id = n[1];
                return { heading, text, prio, id, buzzer, blink };
            })
            .sort((a, b) => (a.prio === b.prio ? 0 : a.prio > b.prio ? 1 : -1));
        // the queue of the sendTo with an id: wins a tie against the admin list
        const notifyList = mergeScreensaverNotify(
            this.notifyQueue.map(screensaverNotifyQueueCandidate).filter(n => n.heading !== '' || n.text !== ''),
            adminList,
        );

        if (this.customNotification === true) {
            // set by sendTo/cmd, not configured: not throttled
            this.clearNotifyContentTimer();
            this.shownNotifyId = '';
            this.#sendNotify(this.customNotification, this.headingNotification, this.textNotification);
        } else if (notifyList.length > 0) {
            const heading = notifyList[0].heading;
            const text = notifyList[0].text;
            if (heading !== '' || text !== '') {
                // the same text after a touch is no news
                if (
                    this.activeNotifyId != notifyList[0].id &&
                    this.lastSent.get('notify') !==
                        this.notifyPayload(true, heading, text, notifyList[0].blink, notifyList[0].colors) &&
                    notifyList[0].buzzer &&
                    this.basePanel.dim.dayMode &&
                    this.basePanel.isBuzzerAllowed
                ) {
                    this.basePanel.sendToTasmota(`${this.basePanel.topic}/cmnd/Buzzer`, notifyList[0].buzzer.trim());
                }
                this.activeNotifyId = notifyList[0].id;
                this.sendConfiguredNotify(notifyList[0].id, heading, text, notifyList[0].blink, notifyList[0].colors);
            }
        } else {
            this.activeNotifyId = '';
            this.clearNotifyContentTimer();
            this.#sendNotify(false);
        }
    }

    /**
     * A notification of the sendTo `screensaverNotify` with an id: into the queue (or out of it), then the
     * notification to show is chosen again.
     *
     * @param details the details of the sendTo
     */
    async setQueuedNotify(details: ScreensaverNotifyDetails): Promise<void> {
        this.notifyQueue = applyScreensaverNotify(this.notifyQueue, details, ++this.notifyQueueSeq);
        await this.HandleNotification();
    }

    /**
     * A tap acknowledged an entry of the queue: it leaves the queue of this panel and of a web clone with the same
     * name, with `global` of all panels.
     *
     * @param entry the acknowledged entry
     */
    private async removeQueuedNotify(entry: ScreensaverNotifyQueueEntry): Promise<void> {
        this.notifyQueue = this.notifyQueue.filter(e => e.id !== entry.id);
        const names = new Set<string>([this.basePanel.name]);
        if (entry.global) {
            for (const panel of this.basePanel.controller.panels) {
                if (!panel.unload) {
                    names.add(panel.name);
                }
            }
        }
        for (const name of names) {
            await this.basePanel.statesControler.setInternalState(
                `${name}/cmd/screensaverNotificationCustom`,
                JSON.stringify({ id: entry.id, priority: -1 }),
                false,
            );
        }
    }

    async setGlobalNotificationDismiss(id: string): Promise<void> {
        if (!id) {
            return;
        }
        for (const item of this.pageItems || []) {
            if (item && item.config?.role === 'isDismissiblePerEvent') {
                const gId = item.getGlobalDismissibleID();
                if (gId === id && (await item.isEnabled())) {
                    item.setDismissiblePerEvent();
                }
            }
        }
        await this.HandleNotification();
    }

    /**
     * Reports the id of a dismissed notification to `panels.<name>.screensaverNotify.id` and to the global
     * `screensaverNotify.id`. Written with every dismiss - also when the same id comes again - so scripts see an update.
     *
     * @param id global id of the dismissed notification
     */
    private async reportNotifyDismiss(id: string): Promise<void> {
        const definition = Definition.genericStateObjects.panel.panels.screensaverNotify;
        await this.library.writedp(`panels.${this.basePanel.name}.screensaverNotify.id`, id, definition.id, true, true);
        await this.library.writedp(`screensaverNotify.id`, id, definition.id, true, true);
    }

    /**
     * A tap on the shown notification dismisses it when it can be dismissed.
     *
     * @returns true when the tap did something - it dismissed the notification or nothing is left to show.
     *          A notification that cannot be dismissed stays and the tap goes on to the navigation.
     */
    async deactivateNotify(): Promise<boolean> {
        if (this.activeNotifyId) {
            let dismissed = false;
            const queueId = screensaverNotifyQueueId(this.activeNotifyId);
            const id = queueId === undefined ? this.activeNotifyId.split('?')[1] : undefined;
            if (queueId !== undefined) {
                // an entry of the sendTo: only `acknowledge` leaves with the tap, `information` stays like before
                const entry = this.notifyQueue.find(e => e.id === queueId);
                if (entry?.acknowledge) {
                    dismissed = true;
                    await this.removeQueuedNotify(entry);
                }
            } else if (id && !isNaN(parseInt(id, 10))) {
                const item = this.pageItems?.[parseInt(id, 10)];
                if (item && item.config?.role === 'isDismissiblePerEvent') {
                    item.setDismissiblePerEvent();
                    dismissed = true;
                    const globalId = item.getGlobalDismissibleID();
                    if (globalId) {
                        await this.controller.setGlobalNotificationDismiss(globalId);
                        await this.reportNotifyDismiss(globalId);
                    }
                }
            }
            this.activeNotifyId = '';
            // HandleNotification fills activeNotifyId again when a notification still stands
            await this.HandleNotification();
            return dismissed || this.activeNotifyId === '';
        }
        return false;
    }

    /**
     * The first tap on a shown timer switches to the clock: no gesture, no notification, no page change. Taps of the
     * same double click that follow are swallowed, see {@link Screensaver.timerTapWindow}. Not on a knob: there the press
     * on the main icon is the way out of the screensaver, a timer must not use it up.
     *
     * @param action action of the event
     * @param opt taps counted by the HMI
     * @returns true when the tap is done
     */
    async onTimerTap(action: string, opt: string): Promise<boolean> {
        // the first thing the panel does with each touch of the screensaver itself
        this.onTouch(Screensaver.tapCount(opt));
        if (action !== 'bExit' || !this.clockTimer || this.isKnob) {
            return false;
        }
        const now = Date.now();
        const timer = await this.refreshTimer();
        if (timer.status !== 'off' && !this.timerTappedAway) {
            this.timerTappedAway = true;
            this.lastTimerTap = now;
            await this.HandleTime();
            // the HMI clears a notification by itself with every touch - it was not dismissed: shown again at once
            this.lastSent.delete('notify');
            this.shownNotifyId = '';
            await this.HandleNotification();
            return true;
        }
        if (
            this.basePanel.screenSaverDoubleClick &&
            now - this.lastTimerTap < Screensaver.timerTapWindow &&
            parseInt(opt) > 1
        ) {
            this.lastTimerTap = now;
            return true;
        }
        return false;
    }

    async onScreensaverTap(): Promise<boolean> {
        const result = await this.deactivateNotify();
        if (result) {
            return true;
        }
        return false;
    }

    /**
     * A tap on a screensaver item (`event,buttonPress2,<page>?<n>,button`) is handled by
     * {@link onButtonEvent} alone: it writes `buttons.indicator-N` and runs the command of the item
     * once. The base implementation would run the command here already - with the option
     * "indicators act as buttons" off that navigates to the main page before the panel reaches
     * `onButtonEvent` of this page (the indicator state was never written), with the option on the
     * command ran twice (a switch was flipped back at once). Everything else (popups) stays as is.
     *
     * @param id item id
     * @param popup popup type
     * @param action button action
     * @param value value of the action
     * @param event the incoming event
     */
    public async onPopupRequest(
        id: number | string,
        popup: Types.PopupType | undefined,
        // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
        action: Types.ButtonActionType | undefined | string,
        value: string | undefined,
        event: Types.IncomingEvent | null = null,
    ): Promise<void> {
        if (action === 'button') {
            return;
        }
        // a blind on the screensaver shows its position only - it opens no shutter popup; the popup a long press of an
        // indicator opened is the page item of the blind channel
        const item = this.pageItems?.[Number(id)];
        if (
            (popup === 'popupShutter' || popup === 'popupShutter2') &&
            item?.dataItems?.role === 'blind' &&
            !this.isLongPressPopupItem(item)
        ) {
            return;
        }
        await super.onPopupRequest(id, popup, action, value, event);
    }

    async onButtonEvent(event: Types.IncomingEvent): Promise<void> {
        // the popup of a long press: onPopupRequest ran its command already
        if (this.isLongPressPopupItem(this.pageItems?.[Number(event.id)])) {
            return;
        }
        // page is the index of the page in the configuration - 0 is a valid page (screensaver first)
        if (event.page !== undefined && event.id && this.pageItems && this.pageItems[event.id as any]) {
            if (this.blockButtons || this.unload || this.adapter.unload) {
                return;
            }
            // before the first await: the HMI repeats a tap on an indicator when the finger is lifted
            // (a knob sends one event per press)
            if (!this.isKnob) {
                this.blockButtons = this.adapter.setTimeout(() => {
                    this.blockButtons = undefined;
                }, 500);
            }
            await this.onNotifyPress(event.opt);
            // the result of this press goes out at once, also with a burst or a trigger just before it
            this.lastUpdateTs = 0;
            await this.releaseTriggerThrottle();
            await this.writeIndicatorButton(this.pageItems[event.id as any]);
            await this.pageItems[event.id as any]!.onCommand(event.action, event.opt);
        }
    }

    /**
     * Writes `buttons.indicator-N` (tap) or `buttons.indicatorLong-N` (long press) for an indicator item (nothing for
     * other items)
     *
     * @param item the pressed item
     * @param state `indicator` for a tap, `indicatorLong` for a long press
     */
    private async writeIndicatorButton(
        item: PageItem | undefined,
        state: 'indicator' | 'indicatorLong' = 'indicator',
    ): Promise<void> {
        if (!item || !this.pageItems) {
            return;
        }
        const indicators = this.pageItems.filter(x => x && x.config && x.config.modeScr === 'indicator');
        for (let a = 0; a < indicators.length; a++) {
            if (indicators[a] === item) {
                await this.library.writedp(
                    `panels.${this.basePanel.name}.buttons.${state}-${a + 1}`,
                    true,
                    Definition.genericStateObjects.panel.panels.buttons[state],
                );
            }
        }
    }

    /**
     * true for an event of an item of this screensaver (`<page>?<n>,button`)
     *
     * @param event the event of the panel
     */
    isIndicatorEvent(event: Types.IncomingEvent): boolean {
        return event.page !== undefined && !!event.id && !!this.pageItems?.[Number(event.id)];
    }

    /**
     * true when a tap on the indicator does something itself: an action configured at the item - button, switch,
     * cycle values, page or popup. `confirm` only guards such an action, alone it is none; a state that is merely
     * writable is no action either (a blind never moves). On a knob only the indicators can be keys, whatever a script
     * gives the main icon, the favorit or another item: a press there leaves the screensaver.
     *
     * @param item the indicator item
     */
    isIndicatorKey(item: PageItem | undefined): boolean {
        if (this.isKnob && item?.config?.modeScr !== 'indicator') {
            return false;
        }
        const entry = item?.dataItems;
        if (!entry || (entry.type !== 'button' && entry.type !== 'switch')) {
            return false;
        }
        const data = entry.data;
        return !!(
            data.setNavi ||
            data.setValue1?.writeable ||
            data.setValue2?.writeable ||
            (entry.type === 'button' && data.setValue3?.writeable && data.valueList) ||
            data.popup
        );
    }

    /**
     * A short tap on a tile of the TFT 6.0.8+ (`<page>?<n>,button,<taps>`, the taps counted together with the
     * background): `buttons.indicator-N` is always written, a key runs its command.
     *
     * @param event the event of the panel
     * @returns true when the item is a key and ran its command, false: the caller treats the tap like a touch of the
     *     background
     */
    async onIndicatorTap(event: Types.IncomingEvent): Promise<boolean> {
        const item = this.pageItems?.[Number(event.id)];
        if (!item || this.unload || this.adapter.unload) {
            return false;
        }
        await this.writeIndicatorButton(item);
        if (!this.isIndicatorKey(item)) {
            return false;
        }
        await this.onNotifyPress(event.opt);
        // the result of this press goes out at once, also with a burst or a trigger just before it
        this.lastUpdateTs = 0;
        await this.releaseTriggerThrottle();
        await item.onCommand(event.action, event.opt);
        return true;
    }

    /**
     * The page item whose popup a long press of the indicator opens (`longPressPopup`, config-manager
     * getScreensaverIndicatorPopup)
     *
     * @param item the indicator item
     * @returns the page item, undefined when the indicator has none
     */
    longPressPopupItem(item: PageItem | undefined): PageItem | undefined {
        const index = item?.config?.longPressPopup;
        if (typeof index !== 'number' || !this.pageItems) {
            return undefined;
        }
        const popupItem = this.pageItems[index];
        // never an item that is drawn on the screensaver
        if (!popupItem || popupItem.config?.modeScr) {
            return undefined;
        }
        return popupItem;
    }

    /**
     * true for a page item whose popup a long press of an indicator opens
     *
     * @param item an item of this screensaver
     */
    private isLongPressPopupItem(item: PageItem | undefined): boolean {
        return !!item && !!this.pageItems?.some(p => p !== undefined && this.longPressPopupItem(p) === item);
    }

    /**
     * Opens the popup of a page item from the screensaver like a card page does: `pageType~<popup>~<name>~<id>~<icon>`
     * - the HMI takes name, id and icon into the popup and asks for its content (`pageOpenDetail`, answered by
     * {@link onPopupRequest}). Back (`bExit`, also after the timeout) shows the screensaver again with a new pageType.
     *
     * @param popupItem the page item of the popup
     * @param opt opt of the event, the taps counted by the HMI
     * @returns false when the item has no popup (then a long press acts like a tap)
     */
    private async openIndicatorPopup(popupItem: PageItem, opt: string): Promise<boolean> {
        const payload = await popupItem.getPageItemPayload(true);
        const popup = itemPopup(payload, popupItem.id);
        if (!popup) {
            this.log.warn(
                `Screensaver indicator: the page item ${popupItem.id} (type ${payload.split('~', 1)[0]}) has no popup - a long press acts like a tap`,
            );
            return false;
        }
        // before the pageType of the popup, which ends the notification on the HMI
        await this.onNotifyPress(opt);
        this.indicatorPopup = popupItem;
        // like a popup of a card page: the screensaver sleeps below it, the next pageType must reach the panel
        this.sleep = true;
        this.basePanel.lastCard = '';
        this.sendToPanel(popup.payload, false);
        return true;
    }

    /**
     * The popup of a long press is gone (the screensaver is shown again or left): the page item no longer draws it.
     */
    private closeIndicatorPopup(): void {
        if (this.indicatorPopup) {
            this.indicatorPopup.lastPopupType = undefined;
            this.indicatorPopup = undefined;
        }
    }

    /**
     * true when the indicator has a long press of its own (`setNaviLongPress` or `longPress`,
     * config-manager getScreensaverIndicatorLongPress, or a popup: {@link longPressPopupItem})
     *
     * @param item the indicator item
     */
    hasIndicatorLongPress(item: PageItem | undefined): boolean {
        if (this.isKnob && item?.config?.modeScr !== 'indicator') {
            return false;
        }
        if (this.longPressPopupItem(item)) {
            return true;
        }
        const entry = item?.dataItems;
        if (!entry || (entry.type !== 'button' && entry.type !== 'switch')) {
            return false;
        }
        return !!(entry.data.setNaviLongPress || entry.data.longPress);
    }

    /**
     * The `weatherUpdate` of a message of {@link getData}: favorit, left, bottom, alternate (behind an empty slot) and
     * indicator slots, then the long press mask when the panel reads it ({@link sendsLongPressMask}); for a knob also the
     * picture and the main icon.
     *
     * @param message the places favorit, left, bottom, alternate and indicator; alternate gets its empty slot here
     * @returns the message
     */
    weatherPayload(message: pages.screensaverMessage): string {
        if (message.options.alternate.length > 0) {
            message.options.alternate.unshift(tools.getPayload('', '', '', '', '', ''));
        }

        const arr: string[] = [
            ...(message.options.favorit || []),
            ...(message.options.left || []),
            ...(message.options.bottom || []),
            ...(message.options.alternate || []),
            ...(message.options.indicator || []),
        ];

        const knob = this.isKnob ? message.knob : undefined;
        if (knob) {
            // analog clock: favorit, no items at the rim, then the value of the main icon and the date window
            const empty = KNOB_SCREENSAVER_SLOTS.bottom + KNOB_SCREENSAVER_SLOTS.indicator;
            return fitKnobItems(
                'weatherUpdate',
                [message.options.favorit[0] ?? '', ...new Array<string>(empty).fill('')],
                ['0', this.knobImageId(message, 'large')],
                {
                    behind: [message.options.mainIcon[0] ?? ''],
                    end: knobZenithFields(knob.zenith, knob.dateWindow),
                },
            );
        }
        if (this.isKnob) {
            // mask, picture and the main icon always follow, shortened to one message
            return fitKnobItems(
                'weatherUpdate',
                arr,
                [String(indicatorLongPressMask(message.indicatorLongPress ?? [])), this.knobImageId(message)],
                { behind: [message.options.mainIcon[0] ?? ''] },
            );
        }
        const msg = tools.getPayload('weatherUpdate', tools.getPayloadArray(arr));
        if (!this.sendsLongPressMask()) {
            return msg;
        }
        // one more field behind the last indicator slot, see INDICATOR_LONG_PRESS_MASK_MIN_VERSION
        let mask = indicatorLongPressMask(message.indicatorLongPress ?? []);
        if (message.indicatorText) {
            mask += indicatorTextBit(message.options.indicator.length);
        }
        return tools.getPayload(msg, String(mask));
    }

    /** the panel is a NSKnob or its browser twin */
    private get isKnob(): boolean {
        return isKnobModel(this.basePanel?.info?.nspanel?.model);
    }

    /** a knob that shows the analog clock instead of the ring (`knob.screensaver` of the panel) */
    private get knobAnalog(): boolean {
        return this.isKnob && this.basePanel?.knobSaverKind === 'analog';
    }

    /**
     * The picture in the middle of a knob: the one set for the screensaver, otherwise the weather picture of the icon
     * that is shown; the photos of the night follow the moon. An own picture without a file in the size of the analog
     * clock is replaced by the weather picture there, as is a picture from an address or a state that never was there.
     *
     * @param message the places of the screensaver
     * @param size size of the picture: `large` for the analog clock
     * @returns id of the picture, '' = none
     */
    private knobImageId(message: pages.screensaverMessage, size: KnobImageSize = knobImageSizeOf('ring')): string {
        const config = this.config;
        const setting = config && 'knobImage' in config ? config.knobImage : undefined;
        if (setting === 'none') {
            return '';
        }
        if (isKnobImageSourceKind(setting)) {
            // empty while the first one is on its way: no weather picture that would be replaced at once
            const id = this.knobUserImage?.id;
            return id ?? this.knobWeatherImageId(message, size);
        }
        if (setting && size === 'small') {
            return setting;
        }
        const large = config && 'knobImageLarge' in config ? config.knobImageLarge : undefined;
        if (setting && isKnobLargeImageId(large)) {
            return large;
        }
        return this.knobWeatherImageId(message, size);
    }

    /**
     * @param message the places of the screensaver
     * @param size size of the picture
     * @returns id of the weather picture of the icon of the favorit, '' = none
     */
    private knobWeatherImageId(message: pages.screensaverMessage, size: KnobImageSize): string {
        const glyph = tools.stripIconFontSuffix(message.options.favorit[0]?.split('~')[2] ?? '');
        const image = knobWeatherImage(glyph);
        return (image && this.adapter.knobImages?.weatherImageId(image, size, knobFullMoon(new Date()))) || '';
    }

    /** the item on top of the screensaver of a knob */
    private get knobMainIcon(): PageItem | undefined {
        return this.pageItems?.find(item => item?.config?.modeScr === 'mainIcon');
    }

    /**
     * The value of the main icon for the rim of the analog clock: a number with its range and step or a switch with
     * its colors and texts, by the type of the state. Numbers in the unit that is shown (factor, scale of the item).
     * The step is 0 unless the adapter sets the state itself (`knobRotateSet`) and may write it.
     *
     * @returns the value, undefined for a state that is neither a number nor a boolean or has no value
     */
    private async readKnobZenith(): Promise<KnobZenithValue | undefined> {
        const item = this.knobMainIcon;
        const entry = item?.dataItems;
        if (!item || !entry || (entry.type !== 'text' && entry.type !== 'button')) {
            return undefined;
        }
        const source = entry.data.entity1;
        const state = source?.value;
        if (!source || !state) {
            return undefined;
        }
        const sets = item.config?.knobRotateSet === true && (source.set?.writeable || state.writeable);
        const type = state.trueType();
        if (type === 'boolean') {
            const value = (await tools.getValueEntryBoolean(source)) ?? false;
            const zenith: KnobZenithValue = { kind: 'boolean', value, step: sets ? 1 : 0 };
            const on = Number(await tools.getIconEntryColor(entry.data.icon, true, Color.HMIOn));
            const off = Number(await tools.getIconEntryColor(entry.data.icon, false, Color.HMIOn));
            if (Number.isFinite(on) && Number.isFinite(off)) {
                zenith.colors = { on, off };
            }
            if (entry.data.text1) {
                const text = async (state: boolean): Promise<string> =>
                    this.library.getTranslation((await tools.getEntryTextOnOff(entry.data.text1, state)) ?? '');
                const texts = { on: await text(true), off: await text(false) };
                if (texts.on || texts.off) {
                    zenith.texts = texts;
                }
            }
            return zenith;
        }
        if (type !== 'number') {
            return undefined;
        }
        const value = await tools.getValueEntryNumber(source, true, { ignoreDecimal: true });
        if (value === null || !Number.isFinite(value)) {
            return undefined;
        }
        const factor = (await source.factor?.getNumber()) ?? 1;
        const scaleMin = source.minScale ? await source.minScale.getNumber() : null;
        const scaleMax = source.maxScale ? await source.maxScale.getNumber() : null;
        const common = state.common;
        const rawStep = typeof common.step === 'number' && common.step > 0 ? common.step * Math.abs(factor) : null;
        let min: number;
        let max: number;
        let step: number | null;
        if (scaleMin !== null && scaleMax !== null && scaleMin !== scaleMax) {
            // the item scales its value to 0 - 100
            min = 0;
            max = 100;
            step = rawStep === null ? null : (rawStep * 100) / Math.abs(scaleMax - scaleMin);
        } else {
            const ends = [
                (typeof common.min === 'number' ? common.min : KNOB_ZENITH_RANGE_DEFAULT.min) * factor,
                (typeof common.max === 'number' ? common.max : KNOB_ZENITH_RANGE_DEFAULT.max) * factor,
            ];
            min = Math.min(...ends);
            max = Math.max(...ends);
            step = rawStep;
        }
        if (!(max > min)) {
            return undefined;
        }
        return {
            kind: 'number',
            value,
            min,
            max,
            step: sets ? knobZenithStep(min, max, step) : 0,
            unit: (await source.unit?.getString()) ?? common.unit ?? '',
        };
    }

    /**
     * A knob with the analog clock was turned and tells the value it shows now (`event,rotate,<steps>,<value>`): it is
     * written into the state of the main icon, limited to the range and on the grid of the steps, converted back into
     * the unit of the state. Only while the screensaver is shown, only for a main icon the knob was told to set
     * (step above 0) and only a value other than the one written last. The way back is the normal `weatherUpdate`.
     *
     * @param value second field of the event
     */
    async onKnobRotate(value: number): Promise<void> {
        if (!this.visibility) {
            this.log.debug(`rotate: value ${value} ignored, the screensaver is not shown`);
            return;
        }
        const zenith = this.knobZenith;
        const target = knobZenithTarget(zenith, value);
        if (target === undefined) {
            this.log.debug(`rotate: value ${value} ignored, the knob does not set the main icon or it is no value`);
            return;
        }
        if (target === this.knobZenithWritten) {
            return;
        }
        const entry = this.knobMainIcon?.dataItems;
        const source = entry && (entry.type === 'text' || entry.type === 'button') ? entry.data.entity1 : undefined;
        if (!source?.value || !(source.set?.writeable || source.value.writeable)) {
            this.log.debug(`rotate: value ${value} ignored, the state of the main icon cannot be written`);
            return;
        }
        this.knobZenithWritten = target;
        try {
            await tools.setValueEntry(source, target);
        } catch (e) {
            this.log.warn(`rotate: the state of the main icon cannot be written: ${String(e)}`);
        }
    }

    /**
     * true when a long press of the indicator does something: a long press of its own, a popup
     * ({@link hasIndicatorLongPress}) or only `buttons.indicatorLong-N` (`longPressTrigger`). From TFT 6.2.0 on only
     * these indicators start the long press on the panel (long press mask of `weatherUpdate`).
     *
     * @param item the indicator item
     */
    supportsIndicatorLongPress(item: PageItem | undefined): boolean {
        return this.hasIndicatorLongPress(item) || item?.config?.longPressTrigger === true;
    }

    /**
     * true when the indicator shows its value as text below the icon - the same rule as
     * {@link PageItem.screensaverShowsIndicatorText}: option `screensaverShowText` on the page screensaver5
     *
     * @param item the indicator item of the slot
     */
    private showsIndicatorText(item: PageItem | undefined): boolean {
        return item?.config?.screensaverShowText === true && this.config?.card === 'screensaver5';
    }

    /**
     * true when `weatherUpdate` carries the long press mask: screensaver2 / screensaver5 on a web panel or a TFT
     * {@link INDICATOR_LONG_PRESS_MASK_MIN_VERSION}+ (older TFTs and the other screensavers do not read it)
     */
    private sendsLongPressMask(): boolean {
        const card = this.config?.card;
        if (card !== 'screensaver2' && card !== 'screensaver5') {
            return false;
        }
        return this.basePanel.isVirtual || this.basePanel.meetsVersion(INDICATOR_LONG_PRESS_MASK_MIN_VERSION);
    }

    /**
     * A long press on a tile of the TFT 6.0.9+ (`buttonPress3,<page>?<n>,button,<taps>`; TFT 6.0.9 to 6.1.x send it
     * while the finger is still down, the TFT 6.2.0 and the web panel when it is lifted): `buttons.indicatorLong-N` is
     * always written; with `longPressTrigger` that is all; an indicator with a long press of its own runs it
     * ({@link PageItem.onCommandLongPress}) or opens its popup ({@link openIndicatorPopup}) - the short press is not
     * run then.
     *
     * @param event the event of the panel
     * @returns true when the long press of the item ran, false: the caller treats it like a tap
     *     ({@link onIndicatorTap})
     */
    async onIndicatorLongPress(event: Types.IncomingEvent): Promise<boolean> {
        const item = this.pageItems?.[Number(event.id)];
        if (!item || this.unload || this.adapter.unload) {
            return false;
        }
        await this.writeIndicatorButton(item, 'indicatorLong');
        if (item.config?.longPressTrigger === true) {
            // "only trigger the state": nothing else, also no tap - the press takes the notification away
            await this.onNotifyPress(event.opt);
            return true;
        }
        const popupItem = this.longPressPopupItem(item);
        if (popupItem) {
            return this.openIndicatorPopup(popupItem, event.opt);
        }
        if (!this.hasIndicatorLongPress(item)) {
            return false;
        }
        await this.onNotifyPress(event.opt);
        // the result of this press goes out at once, also with a burst or a trigger just before it
        this.lastUpdateTs = 0;
        await this.releaseTriggerThrottle();
        await item.onCommandLongPress(event.action, event.opt);
        return true;
    }

    async delete(): Promise<void> {
        await super.delete();
        if (this.timeoutRotation) {
            this.adapter.clearTimeout(this.timeoutRotation);
        }
        if (this.updateThrottle) {
            this.adapter.clearTimeout(this.updateThrottle);
        }
        this.clearNotifyContentTimer();
        if (this.blockButtons) {
            this.adapter.clearTimeout(this.blockButtons);
        }
        // unload is set: the waiting update()/HandleScreensaverStatusIcons() end without sending
        for (const wait of [...this.collectWaits]) {
            if (wait.timer) {
                this.adapter.clearTimeout(wait.timer);
            }
            wait.resolve();
        }
        this.clearTimerTick();
        this.clockTimerListeners.clear();
        this.timerItem?.removeClockTimerSource(this.onTimerItemChange);
        this.timerItem = undefined;
        this.alexaTimer?.removeListener(this.onTimerItemChange);
        this.alexaTimer = undefined;
        await this.releaseTimerPatterns();
        const userImage = this.knobUserImage;
        this.knobUserImage = undefined;
        if (userImage) {
            await this.adapter.knobImages?.closeUserImage(userImage);
        }
    }
    goLeft(): void {}
    goRight(): void {}

    /**
     * true when the HMI page of this screensaver reads the font suffix `¬<id>` of the icons of a place:
     * screensaver5 (`tiles`) in its indicator fields
     *
     * @param place place of the items
     */
    private readsIconFont(place: NSPanel.ScreenSaverPlaces): boolean {
        return this.config?.card === 'screensaver5' && place === 'indicator';
    }

    get mode(): Types.ScreensaverModeType {
        if (
            !this.config ||
            (this.config.card !== 'screensaver' &&
                this.config.card !== 'screensaver2' &&
                this.config.card !== 'screensaver3' &&
                this.config.card !== 'screensaver5')
        ) {
            return 'standard';
        }
        return this.config.mode;
    }
    set mode(mode: Types.ScreensaverModeType) {
        if (
            !this.config ||
            (this.config.card !== 'screensaver' &&
                this.config.card !== 'screensaver2' &&
                this.config.card !== 'screensaver3' &&
                this.config.card !== 'screensaver5')
        ) {
            return;
        }
        if (globals.isScreenSaverMode(mode)) {
            this.config.mode = mode;
        } else {
            globals.exhaustiveCheck(mode);
            // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
            this.log.error(`Invalid mode: ${mode}`);
        }
    }

    overwriteModel(mode: Types.ScreensaverModeTypeAsNumber, init: boolean = false): void {
        if (mode === Screensaver.mapModeToNumber(this.mode)) {
            return;
        }
        if (this.isKnob) {
            if (!init) {
                this.log.warn(`A NSKnob shows the screensaver 'tiles' only - ${mode} is ignored.`);
            }
            return;
        }
        switch (mode) {
            case 0:
            case 1: {
                // overwrite readonly property
                (this.card as any) = 'screensaver';
                if (this.config) {
                    this.config.card = 'screensaver';
                }
                break;
            }
            case 2: {
                // overwrite readonly property
                (this.card as any) = 'screensaver2';
                if (this.config) {
                    this.config.card = 'screensaver2';
                }
                break;
            }
            case 3: {
                // overwrite readonly property
                (this.card as any) = 'screensaver3';
                if (this.config) {
                    this.config.card = 'screensaver3';
                }
                break;
            }
            case 4: {
                // overwrite readonly property
                (this.card as any) = 'screensaver5';
                if (this.config) {
                    this.config.card = 'screensaver5';
                }
                break;
            }
            default: {
                globals.exhaustiveCheck(mode);
                // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
                this.log.error(`Invalid mode: ${mode}`);
                return;
            }
        }
        this.mode = Screensaver.mapNumberToMode(mode);
        if (!init && this.visibility) {
            // the HMI loads another page, the info icon is empty there: time~ follows the content of the update
            this.sendType();
            void this.update();
        }
    }

    static mapModeToNumber(mode: Types.ScreensaverModeType): Types.ScreensaverModeTypeAsNumber {
        const index = globals.arrayOfScreensaverModes.findIndex(x => x === mode);
        return Math.min(
            Math.max(index, 0),
            globals.arrayOfScreensaverModes.length - 1,
        ) as Types.ScreensaverModeTypeAsNumber;
    }

    static mapNumberToMode(mode: Types.ScreensaverModeTypeAsNumber): Types.ScreensaverModeType {
        return globals.arrayOfScreensaverModes[mode];
    }
}
