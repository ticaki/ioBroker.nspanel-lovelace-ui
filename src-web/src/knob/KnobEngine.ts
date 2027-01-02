/**
 * State and operation of the round `knob` panel: reads the messages of the adapter, turns steps and presses into the
 * events of the protocol and holds everything the {@link KnobRenderer} draws. No DOM and no clock of its own: the
 * time comes with {@link KnobEngine.tick}, so every sequence can be tested.
 *
 * The behaviour is the one of the firmware (`doc/web-panel/KNOB.md`): start screen, screensaver, page selection and
 * page as levels, popups, headline and message on top of them.
 */
import {
    KNOB_MODEL,
    isKnobListCard,
    KNOB_ROTATE_INTERVAL_MS,
    KNOB_ROTATE_METHOD,
    knobAcceleratedSteps,
    KNOB_MEDIA_ACTIONS,
    KNOB_MEDIA_ID,
    KNOB_PAGE_FLAGS,
    KNOB_PAGE_GO_DELAY_MS,
    KNOB_PAGE_GO_TIMEOUT_MS,
    knobPageGoEvent,
    knobPageListEvent,
    knobPageTarget,
    parseKnobPageEntryType,
    parseKnobPageListPart,
    parseKnobPageTypePosition,
    type KnobPageEntry,
    type KnobListKind,
    type KnobSaverKind,
    type KnobText,
    KNOB_ZENITH_HOLD_MS,
} from '../../../src/lib/types/knob';
import { isScreensaverPage, parseCommand, renderCurrentPageEvent, startupEvent } from '../protocol/commands';
import { toNumber } from '../protocol/split';
import { AlarmDeck, type AlarmInput } from './alarm';
import { COLORS, mixColor, pureHue, type RGB } from './colors';
import { DIAL, readClock } from './dial';
import {
    FOLLOW_SPAN,
    followEach,
    followPos,
    followReport,
    followRest,
    followTolerance,
    followTurn,
    newFollow,
    SNAP_REST,
} from './follow';
import { ChartDeck, CHART_TIMES } from './chart';
import { listField, ListRoll } from './list';
import { ListStore } from './listStore';
import {
    accentColor,
    cleanText,
    EMPTY_PAGE,
    EMPTY_SAVER,
    isOn,
    KNOB_SETTINGS_DEFAULT,
    type KnobItem,
    type KnobLightDetail,
    type KnobNews,
    type KnobNote,
    type KnobNoteButton,
    type KnobPage,
    type KnobPlaceholder,
    type KnobSaver,
    type KnobSettings,
    parseLight,
    parseNews,
    parseLargeNote,
    parseNote,
    parsePage,
    parseSaver,
    parseSignal,
    parseSettings,
    placeholderOf,
    tenthsText,
} from './messages';
import {
    CATCH,
    clamp,
    type RingParam,
    ringParam,
    ringSelected,
    ringSnap,
    type RingState,
    ringState,
    ringStep,
    ringTick,
    ringWrap,
    STEPS,
} from './motion';
import { marqueeOffsets, MEDIA, MediaDeck, type MediaOptionView } from './media';
import { type KnobNavigation, navigationEvent } from './navigation';
import { KnobPageListStore, pageSideNavigation } from './pageList';
import {
    createPopup,
    isKnobPopupName,
    type KnobPopup,
    type KnobPopupName,
    type PopupHost,
    type PopupItem,
    SelectPopup,
    type ShutterMove,
    TimerPopup,
    type TimerWatch,
    timerWatch,
} from './popups';
import { saverExitEvent, saverIndicatorEvent, saverRing } from './saverEvents';
import { ringBack, type SlipBack, SlipGuard } from './slip';
import { listName, messageSections, type NewsPage, newsPages, noteFrame, type TextMeasure } from './text';

export type KnobScene = 'start' | 'saver' | 'page';

/** the pages of a message and how their `entityUpdateDetail` is read */
const NOTE_PAGES = { popupNotify: parseNote, popupNotify3: parseLargeNote, popupNotify4: parseSignal } as const;
type KnobNotePage = keyof typeof NOTE_PAGES;

function isNotePage(pageType: string): pageType is KnobNotePage {
    return Object.hasOwn(NOTE_PAGES, pageType);
}

/** the page a message came with */
function notePage(note: KnobNote | undefined): KnobNotePage {
    return note?.look === 'large' ? 'popupNotify3' : note?.look === 'signal' ? 'popupNotify4' : 'popupNotify';
}

/** `popup` = shutter, timer, fan or slider */
export type KnobOverlay = 'none' | 'light' | 'popup' | 'note' | 'news';
/** levels of the light popup */
export type LampLevel = 'brightness' | 'options' | 'adjust';
export type LampAdjust = 'white' | 'hue' | 'saturation';
export type LampOption = 'brightness' | 'power' | 'white' | 'color' | 'close';

const LONG_PRESS = 0.6;
const DOUBLE_CLICK = 0.3;
/** seconds until the ring of the screensaver goes back to the main icon */
const HOME = 10;
/** seconds without an answer of the adapter until the old page is back */
const LOAD_TIMEOUT = 3;
/** seconds without the content of a popup until it closes or asks again */
const CONTENT_TIMEOUT = 2;
/** seconds after which a page is reported as drawn even if the browser did not draw */
const DRAW_LIMIT = 0.3;
/** duration of the way from the page selection into a page */
const ENTER_TIME = 0.8;
/** placeholder to content */
const REVEAL_TIME = 0.5;
/** seconds per text of the picture between start screen and first page */
export const READY_TIME = 0.75;
export const READY_TEXTS = 3;
/** seconds per section of a message */
const MESSAGE_TIME = 3;
/** own changes win over values of the adapter this long */
const OWN_VALUE_TIME = 2.5;
const VALUE_INTERVAL = 0.25;
/** a value is sent before the switch, which follows after this time */
const SWITCH_DELAY = 0.2;
const TEMPERATURE_DELAY = 0.8;
/** seconds the picture of the screensaver before stays while the other one waits for its picture */
const KIND_HOLD = 0.8;
/** seconds the information on the start screen stays */
const INFO_TIME = 10;
/** the start picture shows the title, later "waiting for content" and at last "taking longer than usual" */
const START_TITLE = 4.8;
const START_LONGER = 11.2;

export interface Lamp {
    id: string;
    name: string;
    on: boolean;
    /** 1-100 */
    value: number;
    /** the brightness that is taken when it is switched on in the menu */
    keep: number;
    /** 0 cold - 100 warm */
    warm: number;
    hue: number;
    saturation: number;
    /** shows a color, not a tone of white */
    colored: boolean;
    /** the color was set here, otherwise the one of the adapter counts */
    own: boolean;
    /** the tone of white was set in this popup: it stays a tone of white, whatever color the adapter reports */
    whiteOwn: boolean;
    /** the color that was shown last, "color" leads back to it from the tone of white */
    kept: { hue: number; saturation: number } | undefined;
    shown: RGB;
    /** the content has arrived */
    ready: boolean;
    canSwitch: boolean;
    canDim: boolean;
    canWhite: boolean;
    canColor: boolean;
}

/** page selection with a page list: the entry the selection stands on while it is not the shown page */
interface PagePick {
    /** number of the entry */
    at: number;
    /**
     * the entry the selection came from and the direction it was turned in, the only way back from an extra entry.
     * It counts for the running selection only: where the selection falls without a step, there is none
     */
    from?: { at: number; dir: 1 | -1 };
    /** seconds the selection rests on this entry */
    rest: number;
}

export interface KnobEngineOptions {
    /** sends a display event (`event,…`) */
    recv: (payload: string) => void;
    /** acknowledges a command with the `seq` of its frame */
    ack: (seq: number | undefined) => void;
    /** widths of texts, decides how many sections a message has */
    measure: TextMeasure;
    /** 0 to below 1, where the wheel of the alarm page starts */
    random?: () => number;
    log?: (message: string) => void;
}

/** the page an entry belongs to, the part of its id in front of the `?` */
function pageNumber(id: string): string {
    return id.split('?')[0] ?? '';
}

function newLamp(item: Pick<KnobItem, 'id' | 'name' | 'color'>, on: boolean): Lamp {
    return {
        id: item.id,
        name: item.name,
        on,
        value: 100,
        keep: 100,
        warm: 50,
        hue: 0,
        saturation: 0,
        colored: false,
        own: false,
        whiteOwn: false,
        kept: undefined,
        shown: item.color,
        ready: false,
        canSwitch: true,
        canDim: false,
        canWhite: false,
        canColor: false,
    };
}

/** a tone of white, 0 cold - 1 warm */
export function whiteTone(v: number): RGB {
    const middle = { r: 255, g: 243, b: 226 };
    return v < 0.5
        ? mixColor({ r: 176, g: 208, b: 255 }, middle, v * 2)
        : mixColor(middle, { r: 255, g: 170, b: 84 }, v * 2 - 1);
}

/** the color a lamp shows, on or off */
export function lampColor(lamp: Lamp): RGB {
    if (!lamp.own) {
        // a tone of white that was set here stays as it was chosen
        return lamp.whiteOwn && !lamp.colored && lamp.canWhite ? whiteTone(lamp.warm / 100) : lamp.shown;
    }
    if (lamp.colored) {
        return mixColor(COLORS.pureWhite, pureHue(lamp.hue), lamp.saturation);
    }
    return lamp.canWhite ? whiteTone(lamp.warm / 100) : lamp.shown;
}

/**
 * `colorWheel` of the HMI: a point on a disc of 160 px, red on the right, counterclockwise.
 *
 * @param hue degrees
 * @param saturation 0-1
 */
export function colorWheelValue(hue: number, saturation: number): string {
    const w = (hue * Math.PI) / 180;
    const x = Math.round(80 + 79 * saturation * Math.cos(w));
    const y = Math.round(80 - 79 * saturation * Math.sin(w));
    return `${x}|${y}|160`;
}

function hueOf(c: RGB): { hue: number; saturation: number } {
    const hi = Math.max(c.r, c.g, c.b);
    const d = hi - Math.min(c.r, c.g, c.b);
    if (d < 1) {
        return { hue: 0, saturation: 0 };
    }
    const sector = hi === c.r ? (c.g - c.b) / d : hi === c.g ? 2 + (c.b - c.r) / d : 4 + (c.r - c.g) / d;
    return { hue: (sector * 60 + 360) % 360, saturation: d / hi };
}

export class KnobEngine {
    private readonly options: KnobEngineOptions;
    private version = '1.0.0';

    // ---- what is shown -------------------------------------------------------------------------------------------
    scene: KnobScene = 'start';
    overlay: KnobOverlay = 'none';
    /** page selection: the page is dimmed, turning browses */
    browse = false;
    page: KnobPage = EMPTY_PAGE;
    saver: KnobSaver = EMPTY_SAVER;
    private saverItems: readonly KnobItem[] = saverRing(EMPTY_SAVER);
    settings: KnobSettings = KNOB_SETTINGS_DEFAULT;
    /** set with {@link alarmInput}, undefined = the one of `knobCfg` */
    private alarmInputFixed: AlarmInput | undefined;
    /**
     * Language of the few texts the adapter does not send: German, English only if the texts of the adapter are. The
     * browser is not asked, protection against fingerprinting makes it claim to be English.
     */
    language: 'de' | 'en' = 'de';
    time = '--:--';
    date = '';
    /** for the hands of the analog clock: 0-11, -1 = no time that can be read came yet */
    hour = -1;
    minute = 0;
    /** the screensaver that is drawn; the one of `knobCfg` takes its place between two screensavers */
    saverKind: KnobSaverKind = 'ring';
    /** the clock is red right now */
    clockRed = false;
    /** ring, menu or buttons */
    ring: RingState = ringState();

    /** page selection: the second targets of the navigation count, a double click switches */
    second = false;
    /** 0 = first, 1 = second targets, on its way for the color of the arc */
    secondFade = 0;
    /** 0 to 1: the arc of the two targets is to be seen */
    secondSeen = 0;

    /** 1 = page selection, 0 = entered */
    enter = 0;
    /** 1 = the place at the top is highlighted */
    focus = 1;
    /** the change to another scene: `out` until the old one is gone, then `in` */
    change: 'none' | 'out' | 'in' = 'none';
    changeTime = 0;
    /** cross-fade from the picture before, 1 = still the old one */
    fade = 0;
    private fadeTime = 0.2;
    /** counts the moments whose picture has to be kept for {@link fade} */
    fadeSerial = 0;
    /** counts the moments the colors change at once instead of gliding */
    snapSerial = 0;
    /** counts new pages of the same scene */
    contentSerial = 0;
    /** blurred stand-in, undefined = the page itself */
    placeholder: KnobPlaceholder | undefined;
    title = '';
    titleAlpha = 1;
    /** a page is requested, its content is not there yet */
    loading = false;
    /** arrow that kicks out after a page change, 1 = just now */
    kick = 0;
    kickDir: 1 | -1 = 1;
    /** a started page change pushes arrow and title, -1..1 */
    pushPos = 0;
    /** place of the ring when the page was left */
    holdPos = 0;
    /** seconds the name in the middle of the screensaver, the number of a long list and a hint still stay */
    showName = 0;
    showList = 0;
    hint = 0;
    hintText: KnobText = 'notDisplayable';
    /** circle behind a pressed entry, seconds, -1 = none */
    pulse = -1;
    pulseColor: RGB = COLORS.white;

    // start screen
    startTime = 0;
    /** picture between start screen and first page: number of its text, -1 = not yet */
    ready = -1;
    readyTime = 0;
    /** 1 = the start animation is still to be seen */
    readyFade = 0;
    info = false;
    infoFade = 0;
    private infoTime = 0;

    // popups, message, headline
    /** 0 closed - 1 open */
    open = 0;
    closing = false;
    /** counts the moments the picture below an overlay has to be kept */
    overlaySerial = 0;
    note: KnobNote | undefined;
    noteLeft = 0;
    /** curved lines of the look with the big icon */
    noteSections: string[] = [''];
    /** pages of the looks like a headline */
    notePages: NewsPage[] = [];
    news: KnobNews | undefined;
    newsPages: NewsPage[] = [];
    textPage = 0;
    textTime = 0;
    /** cross-fade between two sections of a message */
    textFade = 0;
    textSerial = 0;
    /** seconds since the overlay opened, icons and rims blink with it */
    overlayTime = 0;

    /** the popup of a shutter, timer, fan or slider, the last one while none is open */
    popup: KnobPopup | undefined;
    /** the popup is a page of its own: it always stands below everything else */
    pagePopup: 'light' | 'popup' | undefined;
    /** seconds the adapter still has to answer the way out of a popup page */
    private leaving = 0;
    /** seconds since the content of a popup page was requested */
    private askedFor = 0;
    /** number of the screensaver in the ids of its indicators */
    private saverNumber: string | undefined;
    /** the popup page was left by hand, the page before is shown in the page selection */
    private leftByHand = false;
    private readonly timerTotals = new Map<string, number>();
    private readonly shutterMoves = new Map<string, ShutterMove>();
    private readonly timerWatch: TimerWatch = timerWatch();

    lamp: Lamp = newLamp({ id: '', name: '', color: COLORS.white }, false);
    level: LampLevel = 'brightness';
    adjust: LampAdjust = 'white';
    lampOptions: LampOption[] = [];
    /** cross-fade between the levels */
    cross = 0;
    crossSerial = 0;
    /** values on their way: brightness 0-1, white 0-1, saturation 0-1, hue in degrees (without a limit) */
    lampShown = 0;
    whiteShown = 0;
    saturationShown = 0;
    hueShown = 0;
    private hueTarget = 0;
    /** the unrounded places of brightness, tone of white and saturation (`follow.ts`) */
    private readonly fBright = newFollow();
    private readonly fWhite = newFollow();
    private readonly fSat = newFollow();
    /** the unrounded place of the target temperature */
    private fTemp = newFollow();

    // thermostat
    /** target in tenths of a degree, as set here */
    heatSet = 0;
    heatFocus = false;
    heatFade = 0;
    heatShown = 0;

    /** media page: what the knob keeps by itself */
    readonly deck = new MediaDeck();

    // list page: the entries come in parts, see `listStore.ts`
    /** the list of the shown page */
    list = new ListStore<KnobItem>();
    /** the list of the page that is coming, empty since its `pageType` */
    private nextList = new ListStore<KnobItem>();
    /** a part for the coming page has arrived */
    private listComing = false;
    /** where the list stands */
    readonly roll = new ListRoll();
    /** counts the parts the shown list got */
    listSerial = 0;

    /** QR page: its entries are shown, one at a time, instead of the code */
    qrInfo = false;
    /** alarm and unlock page: wheel, code and what the adapter answered, see `alarm.ts` */
    readonly alarm: AlarmDeck;
    /** the page that follows an open door is there and waits until its bolts are in */
    private alarmNext = false;
    /** chart page: the chart and where it stands, see `chart.ts` */
    readonly charts = new ChartDeck();
    /**
     * New values of bars or a line that wait until the chart is back at rest: the whole message with headline and
     * navigation, only the last one.
     */
    private heldChart: KnobPage | undefined;

    /** chart page: new values wait until the chart is back at rest */
    get chartHeld(): boolean {
        return this.heldChart !== undefined;
    }

    // analog clock: the value of the main icon in the rim
    /** 0-1, the end of the value arc on its way */
    dialShown = 0;
    /** 0 = off, 1 = on, the cross-fade of a switch */
    dialSwitch = 0;
    /** 0-1, the panel with name and value while turning */
    dialPanel = 0;
    /** the value was set here and is not confirmed yet: value, text and color of the adapter do not count */
    private zOwn = false;
    private zValue = 0;
    private zText = '';
    private zColor: RGB = COLORS.white;
    private zKind: 'number' | 'boolean' | undefined;
    /** the main icon was there with the last content */
    private zHome = false;
    /** the unrounded place of the end of the value arc and whether it counts (like `Follow`) */
    private zPos = 0;
    private zFine = false;
    /** seconds the picture before a change of the screensaver still stands: the new one waits for its picture */
    private kindHold = 0;
    /** seconds the own value still holds, and whether the adapter sent something in that time */
    private zHold = 0;
    private zGot = false;
    /** steps since the last event, direction of the last one, a value waits to be sent, seconds until it may */
    private zRot = 0;
    private zLast: 1 | -1 = 1;
    private zDue = false;
    private zGap = 0;
    private zSent = '';
    /** seconds since the last step */
    private zTurn = 9;

    // ---- operation -----------------------------------------------------------------------------------------------
    private idle = 0;
    private lock = 0;
    private slip = 0;
    private down = false;
    /** the press is used up, nothing happens on release */
    private downDone = false;
    private downMute = false;
    private downWake = false;
    downTime = 0;
    /** seconds since a click that waits for a second one, -1 = none */
    clickWait = -1;
    private clickSecond = false;
    private rushed = false;
    /** steps right in front of a press do not count */
    private readonly slips = new SlipGuard();
    /** times of the last steps in ms */
    private stepTimes: number[] = [];
    private pushCount = 0;
    private pushIdle = 0;
    private rotation = 0;
    private rotationIn = 0;
    private savedRing: RingState = ringState();

    // ---- messages ------------------------------------------------------------------------------------------------
    private timeout = 0;
    private standby = 20;
    private active = 100;
    private awake = false;
    /** presses since the screensaver was dimmed or loaded, counted like on the NSPanel: 1 = it was still dimmed */
    private presses = 0;
    /** the count of the press that is being handled */
    private pressCount = 0;
    /** a page is dimmed instead of the change to the screensaver: turning works at once, a press only wakes */
    private dimmed = false;
    /** seconds a page still counts as the answer to a press on the screensaver */
    private pageExpected = 0;
    private blinkClock = false;
    private blinkTime = 0;
    private nextCard = '';
    private nextPage: KnobPage = EMPTY_PAGE;
    /** `pageType` of a card is there, its content is not */
    private awaiting = false;
    private contentReady = false;
    private sameCard = false;
    private popupBack = false;
    /** page type of a message whose content is not there yet */
    private noteDue: KnobNotePage | undefined;
    private newsDue = false;
    private saverFresh = false;
    private typeKnown: KnobPlaceholder | undefined;
    /** the pages of the level, sent by the adapter (`pageList`) */
    private readonly pageLists = new KnobPageListStore();
    /** entry of the shown page in the page list, undefined = it is none: there the page selection asks per step */
    private shownAt: number | undefined;
    /** entry of the page the last `pageType` of a card named, undefined = none of the list the knob held then */
    private nextAt: number | undefined;
    /** the last `pageType` of a card had no field 2: a page that is no entry (generated subpage) */
    private noPlace = false;
    /** the local selection of the page selection (preview), undefined = it stands on the shown page */
    private pick: PagePick | undefined;
    /**
     * the request for a page that is on its way (`pageGo`), only one at a time, until its content is taken
     */
    private asked: { at: number } | undefined;
    /** behind the preview a new state of the shown page was not taken: turned back onto it, it is asked for again */
    private missed = false;
    /** the list was asked for because a `pageType` named a generation the knob does not have */
    private listAsked = false;
    /** counts the page lists that became valid */
    private pageListSerial = 0;
    private queued = 0;
    private wantClick = false;
    private loadTime = 0;
    private changeScene: KnobScene = 'saver';
    private changeBrowse = false;
    private changeSwap = false;
    private startTarget: KnobScene = 'saver';
    /** the first content after the start is there */
    private seen = false;
    /** pages that are reported once their picture is drawn, with their age in seconds */
    private undrawn: { event: string; age: number }[] = [];

    // ---- values to send ------------------------------------------------------------------------------------------
    private valueText = '';
    private valueGap = 0;
    private switchText = '';
    private switchIn = 0;
    private temperatureIn = -1;
    private heatOwn = 0;
    /** the adapter sent the page again while the own target was held */
    private heatGot = false;
    private lampRest = 9;
    private lampWait = 0;
    private popupSerial = 0;
    private heldDetail: KnobLightDetail | undefined;
    private levelTime = 0;

    constructor(options: KnobEngineOptions) {
        this.options = options;
        this.alarm = new AlarmDeck({
            send: event => this.send(event),
            lock: seconds => {
                this.lock = Math.max(this.lock, seconds);
            },
            random: options.random ?? Math.random,
        });
    }

    // ---- information ---------------------------------------------------------------------------------------------

    text(key: KnobText): string {
        return this.settings.texts[key];
    }

    get direct(): boolean {
        return this.settings.mode === 'direct';
    }

    get isThermo(): boolean {
        return this.scene === 'page' && this.page.view === 'thermo';
    }

    get isMedia(): boolean {
        return this.scene === 'page' && this.page.view === 'media';
    }

    /** a list page: roller or ellipse */
    get isList(): boolean {
        return this.scene === 'page' && this.page.view === 'list';
    }

    /** a chart page: bars, line or pie */
    get isChart(): boolean {
        return this.scene === 'page' && this.page.view === 'chart';
    }

    /** a QR page: the code or its entries, see {@link qrInfo} */
    get isQr(): boolean {
        return this.scene === 'page' && this.page.view === 'qr';
    }

    /** an alarm or unlock page */
    get isAlarm(): boolean {
        return this.scene === 'page' && this.page.view === 'alarm';
    }

    /** alarm page: how a code is entered, as `knobCfg` says unless it was set here */
    get alarmInput(): AlarmInput {
        return this.alarm.input;
    }

    /** the mock and the tests choose the way themselves, `knobCfg` does not change it then */
    set alarmInput(how: AlarmInput) {
        this.alarmInputFixed = how;
        this.alarm.setInput(how, !this.isAlarm || this.browse);
    }

    /** the way of `knobCfg` counts from now on; a code that was started is only dropped when the way changes */
    private useAlarmInput(): void {
        const how = this.alarmInputFixed ?? this.settings.alarmInput;
        if (how !== this.alarm.input) {
            this.alarm.setInput(how, !this.isAlarm || this.browse);
        }
    }

    /** the alarm page gets the input */
    private get alarmLive(): boolean {
        return this.isAlarm && !this.browse && this.overlay === 'none';
    }

    /** list page: how it is drawn */
    get listKind(): KnobListKind {
        return this.roll.kind;
    }

    /** list page: length of the whole list and how many of its entries have arrived */
    get listTotal(): number {
        return this.list.total;
    }

    get listKnown(): number {
        return this.list.known;
    }

    /** list page: number of the selected entry; undefined in the gap of the ellipse and in an empty list */
    get listSelected(): number | undefined {
        return this.roll.selected;
    }

    /** list page: px the last line of the name of the selected entry has scrolled */
    get listScroll(): number {
        const at = this.roll.selected;
        const item = at === undefined ? undefined : this.list.at(at);
        if (!item || !this.isList || this.browse) {
            return 0;
        }
        return this.roll.scroll(listName(this.options.measure, item.name, listField(this.roll.kind)).over);
    }

    /** the entry a press counts for, undefined = none or not known yet */
    private get chosen(): KnobItem | undefined {
        if (this.isList) {
            const at = this.roll.selected;
            return at === undefined ? undefined : this.list.at(at);
        }
        return this.items[this.selected];
    }

    /** a card the knob cannot show, it can only be passed */
    get isNotice(): boolean {
        return this.scene === 'page' && this.page.view === 'notice';
    }

    /** the button is held and still counts */
    get pressed(): boolean {
        return this.down && !this.downDone && !this.downMute;
    }

    /** part of the long press that is over, 0 = nothing to show */
    get holdPart(): number {
        if (!this.pressed || (this.overlay === 'none' && this.scene !== 'page')) {
            return 0;
        }
        return clamp((this.downTime - 0.15) / (LONG_PRESS - 0.15), 0, 1);
    }

    /** 0 = title, 1 = waiting for content, 2 = taking longer than usual */
    get startPhase(): 0 | 1 | 2 {
        return this.startTime < START_TITLE ? 0 : this.startTime < START_TITLE + START_LONGER ? 1 : 2;
    }

    /**
     * Entries of the ring. On the screensaver the first one is the main icon, the place the ring rests at. On a
     * thermostat with "select at once" the target temperature is the first one.
     */
    get items(): readonly KnobItem[] {
        if (this.scene !== 'page') {
            return this.saverItems;
        }
        if (this.page.view === 'media') {
            return this.mediaOptions.map(({ key, icon, text, color, top }) => ({
                kind: 'button',
                id: key,
                icon,
                color,
                ...(top ? { top } : {}),
                name: text,
                value: '',
                second: false,
            }));
        }
        if (this.page.view === 'list') {
            // what has arrived so far, the color of the page comes from it
            return this.list.entries.filter(item => item !== undefined);
        }
        return this.hasSetItem ? [this.setItem(), ...this.page.items] : this.page.items;
    }

    /** media page: the options by their place in the ring, place 0 = pause / play is the rest position */
    get mediaOptions(): MediaOptionView[] {
        return this.deck.options(this.settings.mode, key => this.text(key));
    }

    /** media page: px title and artist are moved to the left right now */
    get mediaOffsets(): [number, number] {
        const { title, artist } = this.page.media;
        const [first, second] = MEDIA.lines;
        const over = (text: string, line: typeof first | typeof second): number =>
            Math.max(0, Math.ceil(this.options.measure(text, line.size)) - line.field);
        return title === '' ? [0, 0] : marqueeOffsets(this.deck.scroll, [over(title, first), over(artist, second)]);
    }

    /**
     * The place the ring shows at rest (page selection, entering). Thermostat: the mode that is valid right now;
     * otherwise and without such a mode the first one.
     */
    get restPlace(): number {
        if (!this.isThermo || this.hasSetItem) {
            return 0;
        }
        return Math.max(0, this.items.findIndex(isOn));
    }

    private get hasSetItem(): boolean {
        return this.direct && this.isThermo;
    }

    private setItem(): KnobItem {
        const { unit } = this.page.heat;
        return {
            kind: 'number',
            id: '',
            icon: '\uE392',
            color: COLORS.orange,
            name: `${tenthsText(this.heatSet)} ${unit}`,
            value: '',
            second: false,
        };
    }

    /** number of places, never 0 */
    private get count(): number {
        return Math.max(1, this.items.length);
    }

    get selected(): number {
        return ringSelected(this.ring, this.count);
    }

    /** the entry at the top; exactly between two the one the ring will catch */
    get topIndex(): number {
        const n = this.count;
        const near =
            Math.abs(this.ring.pos - this.ring.target) < 0.01 ? ringSnap(this.ring) : Math.round(this.ring.pos);
        return ((near % n) + n) % n;
    }

    /** a lamp switches or the brightness is set: turning changes a value, every step counts */
    private get valueMode(): boolean {
        return this.overlay === 'light'
            ? this.level !== 'options'
            : this.overlay === 'popup'
              ? this.popup?.level !== 'options'
              : this.overlay === 'none' &&
                !this.browse &&
                ((this.isThermo && !this.heatFocus) || (this.isMedia && this.deck.turnsVolume));
    }

    /** the analog clock is the screensaver, whatever is shown right now */
    get dialMode(): boolean {
        return this.saverKind === 'analog';
    }

    /** the analog clock is shown */
    get analog(): boolean {
        return this.scene === 'saver' && this.dialMode;
    }

    /** the knob sets the value of the main icon itself: a number or a switch with a step above 0 */
    private get dialSets(): boolean {
        const { zenith } = this.saver;
        return this.analog && this.overlay === 'none' && this.saverFresh && zenith !== undefined && zenith.step > 0;
    }

    private get dialValue(): number {
        return this.zOwn ? this.zValue : Number(this.saver.zenith?.value ?? 0);
    }

    /** a switch is on */
    get dialOn(): boolean {
        return this.dialValue !== 0;
    }

    /** the text in the tab and on the panel */
    get dialText(): string {
        return this.zOwn ? this.zText : (this.saver.mainIcon?.value ?? '');
    }

    /** the color of the value arc and the icon */
    get dialColor(): RGB {
        return this.zOwn ? this.zColor : (this.saver.mainIcon?.color ?? COLORS.white);
    }

    /** value of one step of the wheel: the value arc is 332 degrees long */
    private get dialEach(): number {
        const { zenith } = this.saver;
        return zenith?.kind === 'number' ? followEach(zenith.min, zenith.max, FOLLOW_SPAN.dial) : 0;
    }

    /**
     * The unrounded place of the arc counts: as long as the own value does, and afterwards while the adapter reports
     * the rounded value or one that is at most a step of the wheel or a level of the grid beside it.
     */
    private get dialFine(): boolean {
        const { zenith } = this.saver;
        if (!this.zFine || zenith?.kind !== 'number') {
            return false;
        }
        const tolerance = followTolerance(this.dialEach, zenith.step);
        return (
            this.zOwn ||
            Math.abs(zenith.value - this.zValue) <= tolerance * 1.000001 + 1e-9 * (1 + Math.abs(this.zValue))
        );
    }

    private get dialPart(): number {
        const { zenith } = this.saver;
        const at = this.dialFine ? this.zPos : this.dialValue;
        return zenith?.kind === 'number' ? clamp((at - zenith.min) / (zenith.max - zenith.min), 0, 1) : 0;
    }

    /** the screensaver or its headline gets the input, no popup stands above it */
    private get onSaver(): boolean {
        return this.scene === 'saver' && (this.overlay === 'none' || this.overlay === 'news');
    }

    /**
     * Brightness (0-100) relative to the active one, like `PanelStore.brightness`: only the screensaver that nobody
     * touched is dimmed.
     */
    get brightness(): number {
        if (this.dimmed) {
            return this.standbyPart;
        }
        if (this.scene !== 'saver' || this.awake || (this.overlay !== 'none' && this.overlay !== 'news')) {
            return 100;
        }
        return this.standbyPart;
    }

    private get standbyPart(): number {
        return clamp(Math.round((this.standby / Math.max(this.active, 1)) * 100), 0, 100);
    }

    /** the adapter is already at another page than the display: no event about an entry, its number would be wrong */
    get changing(): boolean {
        return (
            this.loading ||
            this.awaiting ||
            this.alarmNext ||
            this.noteDue !== undefined ||
            this.changeSwap ||
            this.leaving > 0 ||
            (this.scene === 'saver' && !this.saverFresh)
        );
    }

    /** a direction of the page has two targets */
    get hasSecondTarget(): boolean {
        if (this.scene !== 'page') {
            return false;
        }
        if (this.pick) {
            const entry = this.pickEntry;
            return !!(entry?.left?.second ?? entry?.right?.second);
        }
        return !!(this.page.left.second ?? this.page.right.second);
    }

    /** the arc of the two targets is shown: in the page selection, not while a page without a preview is loading */
    private get showsSecondTarget(): boolean {
        return this.browse && (this.pick !== undefined || !this.loading) && this.hasSecondTarget;
    }

    /**
     * @param entry an entry of the level
     * @param dir 1 = right
     * @returns the entry the chosen assignment of this direction leads to, undefined = no target (`-`, a number that
     *          is no entry of the list)
     */
    private pageTargetOf(entry: KnobPageEntry | undefined, dir: 1 | -1): number | undefined {
        const to = knobPageTarget(dir > 0 ? entry?.right : entry?.left, this.second)?.entry;
        return to !== undefined && this.pageLists.list?.entries[to] ? to : undefined;
    }

    /**
     * Where a step of the local selection leads, for the arrows as for the step itself. An extra entry has no targets
     * of its own: from there it only goes back to where the selection came from.
     *
     * @param pick the local selection
     * @param dir 1 = right
     * @returns the entry, undefined = nowhere
     */
    private pickTargetOf(pick: PagePick, dir: 1 | -1): number | undefined {
        const list = this.pageLists.list;
        if (list && pick.at >= list.level) {
            return pick.from?.dir === -dir ? pick.from.at : undefined;
        }
        return this.pageTargetOf(list?.entries[pick.at], dir);
    }

    /** where turning goes nowhere the arrow is pale */
    canBrowse(dir: 1 | -1): boolean {
        if (this.pick) {
            return this.pickTargetOf(this.pick, dir) !== undefined;
        }
        if (this.loading) {
            return true;
        }
        // on an entry of the level header and list both have to name a target, on every other page only the header -
        // a page that pages by itself asks the adapter
        const there = dir > 0 ? this.page.right.there : this.page.left.there;
        const list = this.pageLists.list;
        const at = this.shownAt;
        const entry = list && at !== undefined && at < list.level ? list.entries[at] : undefined;
        if (entry && (entry.flags & KNOB_PAGE_FLAGS.pagesItself) === 0) {
            return there && this.pageTargetOf(entry, dir) !== undefined;
        }
        return there;
    }

    /** the entry of the page list the local selection stands on */
    private get pickEntry(): KnobPageEntry | undefined {
        return this.pick ? this.pageLists.list?.entries[this.pick.at] : undefined;
    }

    /**
     * What the arrow of a direction shows in the page selection: the navigation of the shown page, or the one of the
     * entry of the page list the selection stands on.
     *
     * @param dir 1 = right
     */
    navigation(dir: 1 | -1): KnobNavigation {
        if (!this.pick) {
            return dir > 0 ? this.page.right : this.page.left;
        }
        const entry = this.pickEntry;
        return pageSideNavigation(dir > 0 ? entry?.right : entry?.left);
    }

    /** the entry of the page list the page selection stands on, undefined without a list or on a page that is none */
    get pageSelection(): number | undefined {
        return this.pick ? this.pick.at : this.shownAt;
    }

    /** generation of the page list the knob holds, 0 = none */
    get pageListGeneration(): number {
        return this.pageLists.list?.generation ?? 0;
    }

    /** number of entries of the page list the knob holds */
    get pageListTotal(): number {
        return this.pageLists.list?.entries.length ?? 0;
    }

    /**
     * Name of the shown state, also for the tests: `start`, `ready`, `saver`, `browse`, `page`, `light`, `shutter`,
     * `timer`, `fan`, `slider`, `select`, `note`, `news`.
     */
    get stateName(): string {
        if (this.overlay === 'popup' && this.popup) {
            return this.popup.kind;
        }
        if (this.overlay !== 'none') {
            return this.overlay;
        }
        if (this.scene === 'start') {
            return this.ready >= 0 ? 'ready' : 'start';
        }
        return this.browse ? 'browse' : this.scene;
    }

    /**
     * Everything the picture depends on, rounded: the same text = the same picture.
     */
    get signature(): string {
        const r = (v: number): number => Math.round(v * 1000);
        const m = this.ring;
        const parts: (string | number | boolean | undefined)[] = [
            ...[this.scene, this.overlay, this.browse, this.contentSerial, this.change, this.placeholder, this.title],
            ...[r(m.pos), r(m.target), r(m.speed), r(this.enter), r(this.focus), r(this.changeTime), r(this.fade)],
            ...[
                this.second,
                r(this.secondFade),
                r(this.secondSeen),
                this.time,
                this.date,
                this.clockRed,
                r(this.titleAlpha),
                this.loading,
                r(this.kick),
                r(this.pushPos),
                this.pick ? (this.pick.at ?? -1) : '',
                this.pageListSerial,
            ],
            ...[r(this.showName), r(this.showList), r(this.hint), r(this.pulse), this.pressed, r(this.holdPart)],
            ...[this.clickWait >= 0, r(this.heatShown), r(this.heatFade), this.heatSet, this.heatFocus],
        ];
        if (this.scene === 'start') {
            parts.push(r(this.startTime), this.ready, r(this.readyTime), r(this.infoFade));
        }
        if (this.isMedia) {
            const d = this.deck;
            parts.push(d.serial, d.volume, d.playing, r(d.arch), r(d.scale), r(d.volumeShown), this.settings.mode);
            // what runs by itself: the texts, the position by the second, the head in the rim by the pixel
            parts.push(...this.mediaOffsets, d.duration > 0 ? Math.floor(d.position) : -1, Math.round(d.part * 270));
        }
        if (this.isList) {
            parts.push(this.listSerial, this.roll.signature, this.listScroll);
        }
        if (this.isChart) {
            parts.push(this.charts.signature);
        }
        if (this.isQr) {
            parts.push(this.qrInfo);
        }
        if (this.isAlarm) {
            parts.push(this.alarm.signature);
        }
        if (this.dialMode) {
            parts.push(this.hour, this.minute, r(this.dialShown), r(this.dialSwitch), r(this.dialPanel));
            parts.push(this.zOwn ? this.zText : '');
        }
        if (this.overlay !== 'none') {
            const seconds = Math.floor(this.overlayTime);
            parts.push(r(this.open), this.textPage, r(this.textFade), seconds, Math.ceil(this.noteLeft * 4));
            parts.push(this.overlay === 'news' ? r(Math.min(1, this.textTime)) : 0);
        }
        if (this.overlay === 'light') {
            const l = this.lamp;
            parts.push(this.level, this.adjust, l.on, l.value, l.ready, r(l.warm), r(l.hue), r(l.saturation), l.own);
            parts.push(l.whiteOwn);
            parts.push(r(this.lampShown), r(this.whiteShown), r(this.saturationShown), r(this.hueShown), r(this.cross));
            parts.push(this.lampOptions.join('+'), l.shown.r, l.shown.g, l.shown.b);
        }
        if (this.overlay === 'popup' && this.popup) {
            parts.push(this.popup.signature, r(this.cross));
        }
        return parts.join('|');
    }

    // ---- start ---------------------------------------------------------------------------------------------------

    /**
     * A new connection: start screen and startup event.
     *
     * @param version version of the knob firmware the adapter expects (`tftVersion` of the hello)
     */
    reset(version: string): void {
        this.version = version;
        this.settings = KNOB_SETTINGS_DEFAULT;
        this.down = false;
        this.toStart();
        this.useSaverKind();
        this.useAlarmInput();
        this.sendStartup();
    }

    /** `event,startup,1,knob,<version>` */
    private sendStartup(): void {
        this.options.recv(startupEvent(1, KNOB_MODEL, this.version));
    }

    private toStart(): void {
        this.pagePopup = undefined;
        this.saverNumber = undefined;
        this.leaving = 0;
        this.leftByHand = false;
        this.closeNow();
        this.dropValues();
        this.temperatureIn = -1;
        this.awaiting = false;
        this.noteDue = undefined;
        this.newsDue = false;
        this.dimmed = false;
        this.popupBack = false;
        // a knob that starts has no page list
        this.pageLists.clear();
        this.shownAt = undefined;
        this.nextAt = undefined;
        this.noPlace = false;
        this.missed = false;
        this.listAsked = false;
        this.enterScene('start', false);
        this.startTime = 0;
        this.info = false;
        this.infoFade = 0;
        this.seen = false;
        this.undrawn = [];
        this.startTarget = 'saver';
    }

    // ---- input ---------------------------------------------------------------------------------------------------

    /**
     * One step of the encoder.
     *
     * @param dir 1 = right
     * @param time time stamp of the step in ms, the speed comes from it
     */
    step(dir: 1 | -1, time: number): void {
        // over several steps: some browsers round the time so much that two steps seem to come at once
        const first = this.stepTimes.at(-3) ?? this.stepTimes[0] ?? 0;
        const steps = Math.max(1, Math.min(3, this.stepTimes.length));
        const gap = (time - (this.stepTimes.at(-1) ?? 0)) / 1000;
        const dt = gap > 0.25 ? gap : Math.max(0.001, (time - first) / 1000 / steps);
        this.stepTimes = gap > 0.25 ? [time] : [...this.stepTimes.slice(-2), time];
        this.idle = 0;
        // on a dimmed page the first step wakes and already counts
        const woke = this.wakePage();
        if (this.change === 'out') {
            this.finishOut();
        }
        if (this.scene === 'start' && this.overlay === 'none') {
            return;
        }
        this.slips.keep(dir, this.slipView, () => this.stand(woke));
        if (this.scene === 'saver') {
            this.awake = true;
            this.presses = Math.max(1, this.presses);
            // where the knob sets the value itself it reports the steps with the value (turnDial)
            if (this.overlay === 'none' && !this.dialSets) {
                this.rotation += dir;
            }
        }
        // pressing moves the ring by a step easily: only the second one counts as turning
        this.slip += dir;
        const slipped = Math.abs(this.slip) < 2;
        if (!slipped) {
            this.rushed = true;
            if (this.clickWait >= 0) {
                this.clickWait = -1;
                this.clickSecond = false;
                this.click();
            }
            if (this.down) {
                this.downDone = true;
            }
        }
        if (this.changing && this.isDialog) {
            // on the way to another page
        } else if (woke && this.overlay === 'popup' && !this.popup?.turnsInDark) {
            // nothing to set here: it only wakes
        } else if (this.overlay === 'note') {
            this.turnNote(dir, dt);
        } else if (this.overlay === 'news') {
            this.push(dir);
        } else if (this.down && this.valueMode && slipped) {
            // slipped while pressing: leave the value alone
        } else if (this.overlay === 'light') {
            if (!this.closing) {
                this.turnLamp(dir, dt);
            }
        } else if (this.overlay === 'popup') {
            if (!this.closing) {
                this.popup?.turn(dir, dt);
            }
        } else if (this.isThermo && !this.browse && !this.heatFocus) {
            if (this.wheelRule) {
                this.turnTemperature(dir);
            } else {
                for (let i = 0, many = knobAcceleratedSteps(this.settings.acceleration, dt); i < many; i++) {
                    this.turnTemperature(dir);
                }
            }
        } else if (this.isMedia && !this.browse && this.deck.turnsVolume) {
            this.turnVolume(dir, dt);
        } else if (this.scene === 'page' && this.browse) {
            this.push(dir);
        } else if (this.isList) {
            // three steps per entry, never accelerated
            this.roll.step(dir, dt);
            this.hint = 0;
        } else if (this.isAlarm) {
            this.alarm.step(dir, dt, { down: this.down, slipped, changing: this.changing });
            this.hint = 0;
        } else if (this.isChart) {
            // the chart turns with the wheel, nothing is sent
            this.charts.step(dir, dt);
            this.hint = 0;
        } else if (this.isQr) {
            // only between the entries, like in a menu; the code stands still
            if (this.qrInfo && this.items.length > 1) {
                ringStep(this.ring, ringParam(), dir, dt);
            }
        } else if (this.analog) {
            // no ring: turning sets the value of the main icon
            this.turnDial(dir, dt);
        } else {
            ringStep(this.ring, ringParam(), dir, dt);
            this.showName = 3;
            this.showList = 1.5;
            this.hint = 0;
        }
    }

    private turnNote(dir: 1 | -1, dt: number): void {
        const buttons = this.note?.buttons.length ?? 0;
        if (this.closing) {
            return;
        }
        const target = this.ring.target + dir / STEPS.place;
        const beyond = target < -0.01 || target > Math.max(1, buttons) - 0.99;
        if (beyond && this.canTurnText(dir)) {
            this.push(dir);
            return;
        }
        this.pushCount = 0;
        if (buttons > 1) {
            ringStep(this.ring, ringParam(buttons - 1), dir, dt);
        }
    }

    /**
     * The button goes down or up.
     *
     * @param pressed true = down
     */
    key(pressed: boolean): void {
        if (pressed) {
            if (this.down) {
                return;
            }
            this.slip = 0;
            if (this.change === 'out') {
                this.finishOut();
            }
            this.idle = 0;
            // nobody knows what a press hits on a dimmed display: the whole gesture only wakes, also when a step that
            // slipped in front of it has lit the page already
            const dimmed = this.slips.take(this.slipView);
            this.downWake = this.wakePage() || dimmed;
            if (this.downWake) {
                this.clickWait = -1;
            }
            if (this.onSaver) {
                this.awake = true;
                this.presses++;
                this.pressCount = this.presses;
            }
            this.down = true;
            this.downTime = 0;
            this.downDone = this.downWake;
            this.downMute = this.lock > 0;
            if (!this.downMute && this.scene === 'page' && !this.browse && this.enter > 0) {
                this.rushed = true;
            }
            if (this.clickWait >= 0) {
                this.clickSecond = true;
            }
            if (!this.downDone && !this.downMute && this.alarmLive) {
                this.alarm.press();
            }
            if (this.overlay === 'popup' && this.popup instanceof SelectPopup) {
                this.popup.hold();
            } else if (this.overlay === 'none' && this.isList && !this.browse) {
                this.roll.hold();
            } else if (this.overlay !== 'note') {
                const ring = this.overlay === 'popup' && this.popup ? this.popup.ring : this.ring;
                ring.target = ringSnap(ring);
                ring.settling = true;
            }
            return;
        }
        if (!this.down) {
            return;
        }
        this.down = false;
        if (this.downWake) {
            // also the second press of a double click
            this.downWake = false;
            this.lock = Math.max(this.lock, DOUBLE_CLICK);
        }
        if (this.alarm.release(this.downDone || this.downMute)) {
            return;
        }
        if (this.downDone || this.downMute) {
            return;
        }
        if (this.clickWait >= 0) {
            this.clickWait = -1;
            this.clickSecond = false;
            this.doubleClick();
        } else if (this.waitsForSecond) {
            this.clickWait = 0;
            this.clickSecond = false;
        } else {
            this.shortClick();
        }
    }

    /** the button is let go without any effect (window left, connection lost) */
    cancelKey(): void {
        this.down = false;
        this.clickWait = -1;
        this.clickSecond = false;
    }

    /** a long press at once (key "back") */
    longPressNow(): void {
        if (this.down || this.lock > 0) {
            return;
        }
        this.idle = 0;
        const dimmed = this.slips.take(this.slipView);
        if (this.wakePage() || dimmed) {
            return;
        }
        if (this.onSaver) {
            this.awake = true;
            this.presses++;
            return;
        }
        this.longPress();
    }

    // ---- steps in front of a press -------------------------------------------------------------------------------

    /**
     * What a stand belongs to (`slip.ts`): if any of it changed it does not count any more. Only what a place or a value
     * means, not where it stands.
     */
    private get slipView(): string {
        const { popup } = this;
        const shown = this.overlay === 'popup' && popup;
        return JSON.stringify([
            ...[this.scene, this.overlay, this.closing, this.browse, this.change, this.page.card, this.page.title],
            ...[this.awaiting, this.contentReady, this.asked?.at, this.shownAt, this.pageListGeneration],
            ...[this.overlay === 'note' && this.note?.id, this.overlay === 'light' && [this.lamp.id, this.lamp.ready]],
            this.overlay === 'light' && [this.level, this.adjust, this.lampOptions],
            shown && [popup.id, popup.ready, popup.level, popup.serial, popup.options.map(option => option.key)],
            shown instanceof SelectPopup && shown.store.total,
            ...[this.heatFocus, this.deck.level, this.qrInfo, this.saverKind],
            this.isList ? this.list.total : this.isChart ? this.charts.serial : this.items.map(item => item.id),
            // from "code missing" a step leads back to the input
            this.isAlarm && (this.alarm.state === 'empty' ? 'input' : this.alarm.state),
        ]);
    }

    /**
     * Keeps everything turning can change.
     *
     * @param woke the step that follows has just lit a dimmed page
     */
    private stand(woke: boolean): SlipBack {
        const { presses, pushCount, textPage, valueText, switchText, switchIn } = this;
        const shown = this.standShown();
        return undone => {
            if (this.rotation * undone > 0) {
                this.rotation = Math.abs(this.rotation) > Math.abs(undone) ? this.rotation - undone : 0;
            }
            this.presses = presses;
            this.pushCount = pushCount;
            if ((this.overlay === 'note' || this.overlay === 'news') && this.textPage !== textPage) {
                this.showText(textPage);
            }
            shown();
            this.valueText = valueText;
            this.switchText = switchText;
            this.switchIn = switchIn;
            return woke;
        };
    }

    /** the part of {@link stand} that differs: the selection or the value of what is shown */
    private standShown(): () => void {
        if (this.overlay === 'light') {
            return this.standLamp();
        }
        if (this.overlay === 'popup') {
            return this.popup?.stand() ?? (() => {});
        }
        if (this.overlay === 'none') {
            if (this.scene === 'page' && this.browse) {
                return this.standPick();
            }
            if (this.isList) {
                return this.roll.stand();
            }
            if (this.isChart) {
                return this.charts.stand();
            }
            if (this.isAlarm) {
                return this.alarm.stand();
            }
            if (this.analog) {
                return this.standDial();
            }
        }
        const ring = { ...this.ring };
        const { heatSet, heatOwn, heatGot, temperatureIn } = this;
        const temperature = { ...this.fTemp };
        const volume = this.overlay === 'none' && this.isMedia ? this.deck.stand() : undefined;
        return () => {
            this.ring = ringBack(this.ring, ring, this.overlay === 'none' ? this.count : 0);
            if (this.overlay === 'none' && this.isThermo) {
                this.heatSet = heatSet;
                this.heatOwn = heatOwn;
                this.heatGot = heatGot;
                this.temperatureIn = temperatureIn;
                this.fTemp = temperature;
            }
            volume?.();
        };
    }

    private standLamp(): () => void {
        const ring = { ...this.ring };
        const lamp = { ...this.lamp };
        const { hueTarget } = this;
        const follows = [this.fBright, this.fWhite, this.fSat].map(follow => [follow, { ...follow }] as const);
        return () => {
            const places = this.lampOptions.length;
            this.ring = ringBack(this.ring, ring, places > 2 ? places : 0);
            this.lamp = lamp;
            this.hueTarget = hueTarget;
            for (const [follow, before] of follows) {
                Object.assign(follow, before);
            }
        };
    }

    private standDial(): () => void {
        const { zValue, zPos, zOwn, zFine, zDue, zRot, zHold, zGot } = this;
        return () => {
            this.zValue = zValue;
            this.zPos = zPos;
            this.zOwn = zOwn;
            this.zFine = zFine;
            this.zDue = zDue;
            this.zRot = zRot;
            this.zHold = zHold;
            this.zGot = zGot;
            if (zOwn) {
                this.setDialText();
            }
        };
    }

    /** page selection: where it stood in the page list. Without a list every page was already asked for */
    private standPick(): () => void {
        const { queued, second } = this;
        const pick = this.pick && { ...this.pick };
        return () => {
            const now = this.pick;
            if (now && !pick && this.missed && this.shownAt !== undefined) {
                // the shown page got a new state meanwhile: it stays a preview and is asked for again
                this.pick = { at: this.shownAt, rest: 0 };
                this.showPick();
            } else if (now && !pick) {
                this.endPick(false);
            } else if (pick && now?.at !== pick.at) {
                if (!now) {
                    this.loading = true;
                    this.loadTime = 0;
                    this.contentReady = false;
                }
                this.pick = { ...pick, rest: 0 };
                this.showPick();
            }
            this.queued = queued;
            this.second = second;
        };
    }

    // ---- one frame -----------------------------------------------------------------------------------------------

    /**
     * Time goes on.
     *
     * @param dt seconds since the last call
     */
    tick(dt: number): void {
        const less = (v: number, by = dt): number => Math.max(0, v - by);
        this.idle += dt;
        this.slips.tick(dt);
        this.lock = less(this.lock);
        this.showName = less(this.showName);
        this.showList = less(this.showList);
        this.hint = less(this.hint);
        this.pageExpected = less(this.pageExpected);
        if (this.leaving > 0) {
            this.leaving = less(this.leaving);
            if (this.leaving <= 0) {
                // no answer: the popup page stays and works again
                this.leftByHand = false;
            }
        }
        for (const move of this.shutterMoves.values()) {
            move.age += dt;
        }
        this.kick = less(this.kick, dt / 0.25);
        if (this.kindHold > 0 && (this.fade < 1 || this.scene !== 'saver' || this.overlay !== 'none')) {
            // something else took over the picture
            this.kindHold = 0;
        }
        if (this.kindHold > 0) {
            this.kindHold -= dt;
            if (this.kindHold <= 0) {
                this.endKindHold();
            }
        } else {
            this.fade = less(this.fade, dt / this.fadeTime);
        }
        if (this.pulse >= 0) {
            this.pulse += dt;
            if (this.pulse > 0.2) {
                this.pulse = -1;
            }
        }
        this.tickKey(dt);
        this.tickRing(dt);
        if (this.page.view === 'list') {
            // the scrolling text only runs on the bright page while nothing else happens
            const quiet =
                this.isList &&
                !this.browse &&
                this.enter <= 0 &&
                this.overlay === 'none' &&
                !this.dimmed &&
                this.change === 'none' &&
                this.chosen !== undefined;
            this.roll.tick(dt, quiet);
        }
        if (this.page.view === 'chart') {
            // the 30 s until a chart is back at rest only run on the entered page
            this.charts.tick(dt, this.isChart && !this.browse && this.overlay === 'none' && this.change === 'none');
            if (this.browse && this.enter >= 1) {
                // completely behind the page selection: entered again the chart is at rest
                this.charts.forget();
            }
            if (this.heldChart && (this.browse || this.charts.atRest)) {
                this.releaseChart();
            }
            if (this.charts.takeFade() && this.isChart && this.overlay === 'none' && this.change === 'none') {
                this.keepPicture(CHART_TIMES.fade);
            }
        }
        this.tickChange(dt);
        this.tickPick(dt);
        // 1 = page selection, 0 = entered. Who already operates does not wait: the rest runs three times as fast
        const way = this.browse ? 1 : this.rushed ? -3 : -1;
        this.enter = clamp(this.enter + (way * dt) / ENTER_TIME, 0, 1);
        this.tickLoad(dt);
        this.tickPush(dt);
        if (this.browse || this.enter === 0) {
            this.rushed = false;
        }
        const { focusTimeout } = this.settings;
        if (this.second && (!this.hasSecondTarget || (focusTimeout > 0 && this.idle > focusTimeout))) {
            this.second = false;
        }
        this.secondSeen = clamp(this.secondSeen + (this.showsSecondTarget ? dt : -dt) / 0.2, 0, 1);
        if (this.secondSeen <= 0) {
            // not to be seen: it appears in the color that counts
            this.secondFade = this.second ? 1 : 0;
        }
        this.secondFade = clamp(this.secondFade + (this.second ? dt : -dt) / 0.2, 0, 1);
        const focused = this.scene !== 'page' || !this.browse;
        this.focus = clamp(this.focus + ((focused ? 1 : -1) * dt) / 0.2, 0, 1);
        if (this.scene === 'start') {
            this.tickStart(dt);
        }
        this.tickSend(dt);
        this.tickPagePopup(dt);
        this.tickThermo(dt);
        this.tickMedia(dt);
        this.tickAlarm(dt);
        if (this.overlay === 'light') {
            this.tickLamp(dt);
        } else if (this.overlay === 'popup') {
            this.tickPopup(dt);
        }
        if (this.overlay !== 'none') {
            this.tickOverlay(dt);
        } else if (
            !this.down &&
            this.scene === 'saver' &&
            this.idle > HOME &&
            this.ring.settling &&
            this.ring.target !== 0
        ) {
            this.ringHome();
        }
        if (
            this.newsDue &&
            this.scene === 'saver' &&
            this.saverFresh &&
            this.change === 'none' &&
            this.fade <= 0 &&
            (this.overlay === 'none' || this.overlay === 'news')
        ) {
            this.showNews();
        }
        this.tickUndrawn(dt);
        this.blinkTime += dt;
        this.clockRed = this.blinkClock && this.blinkTime % 1 < 0.5;
        this.tickRotation(dt);
        this.tickDial(dt);
        this.tickTimeout();
    }

    private tickKey(dt: number): void {
        if (this.down && !this.downDone) {
            this.downTime += dt;
            if (this.downTime >= LONG_PRESS) {
                this.downDone = true;
                this.clickWait = -1;
                if (!this.downMute) {
                    this.longPress();
                }
            }
        }
        if (this.clickWait >= 0 && !this.clickSecond) {
            this.clickWait += dt;
            if (this.clickWait >= DOUBLE_CLICK) {
                this.clickWait = -1;
                this.shortClick();
            }
        }
    }

    private tickRing(dt: number): void {
        if (this.overlay === 'note') {
            ringTick(this.ring, ringParam(Math.max(0, (this.note?.buttons.length ?? 0) - 1)), dt);
        } else if (this.overlay === 'light') {
            const p = this.lampParam();
            ringTick(this.ring, p, dt);
            if (!p.bounded) {
                ringWrap(this.ring, this.lampOptions.length);
            }
        } else if (this.overlay !== 'popup') {
            ringTick(this.ring, ringParam(), dt);
            ringWrap(this.ring, this.count);
        }
    }

    private tickChange(dt: number): void {
        if (this.change === 'none') {
            return;
        }
        this.changeTime += dt;
        if (this.change === 'out' && this.changeTime >= 0.12) {
            this.finishOut();
        } else if (this.change === 'in' && this.changeTime >= 0.18) {
            this.change = 'none';
        }
    }

    /** the sum of the steps on the screensaver, at most every 250 ms */
    private tickRotation(dt: number): void {
        if (this.rotation === 0 && this.rotationIn <= 0) {
            this.rotationIn = 0;
            return;
        }
        this.rotationIn += dt;
        if (this.rotationIn >= KNOB_ROTATE_INTERVAL_MS / 1000) {
            this.rotationIn = 0;
            this.flushRotation();
        }
    }

    private flushRotation(): void {
        if (this.rotation !== 0) {
            this.send(`${KNOB_ROTATE_METHOD},${this.rotation}`);
            this.rotation = 0;
        }
    }

    // ---- analog clock ---------------------------------------------------------------------------------------------

    /** the kind of `knobCfg` counts from now on */
    private useSaverKind(): void {
        if (this.saverKind === this.settings.saverKind) {
            return;
        }
        this.saverKind = this.settings.saverKind;
        // the other screensaver needs its own picture, which comes after the next `weatherUpdate`. Until then what is
        // shown stays (at most 0.8 s), then it fades over in one go
        if (this.scene === 'saver' && this.overlay === 'none' && this.change === 'none') {
            if (this.fade > 0) {
                this.keepPicture(0.5);
            } else {
                this.fadeSerial++;
                this.fade = 1;
                this.kindHold = KIND_HOLD;
            }
        }
        this.zOwn = false;
        this.zDue = false;
        this.zFine = false;
        this.zHold = 0;
        this.zRot = 0;
        this.zTurn = 9;
        this.dialPanel = 0;
        this.saverItems = this.ringOf(this.saver);
        if (this.scene === 'saver') {
            if (this.overlay === 'none') {
                this.ring = ringState();
            } else {
                this.savedRing = ringState();
            }
            this.snapSerial++;
        }
        this.readDial(true);
        this.contentSerial++;
    }

    /** the places of the screensaver: the analog clock has only the main icon */
    private ringOf(saver: KnobSaver): readonly KnobItem[] {
        const ring = saverRing(saver);
        return this.dialMode ? ring.slice(0, 1) : ring;
    }

    /**
     * After every `weatherUpdate`. In the time after a step of its own value, text and color of the adapter do not
     * count (fields 84, 86 and 89).
     *
     * @param first the first content of this screensaver: arc and switch stand right at once
     */
    private readDial(first: boolean): void {
        const { zenith } = this.saver;
        if (this.zOwn) {
            if (zenith?.kind !== this.zKind || !zenith || zenith.step <= 0) {
                this.zOwn = false;
                this.zHold = 0;
            } else if (this.zHold > 0) {
                this.zGot = true;
                if (zenith.kind === 'number') {
                    this.zValue = clamp(this.zValue, zenith.min, zenith.max);
                }
            } else {
                this.zOwn = false;
            }
        }
        // another kind at the main icon (number, switch, text only, none): arc, arc pieces and tab fade over
        const home = this.saver.mainIcon !== undefined;
        const other = zenith?.kind !== this.zKind || home !== this.zHome;
        let fresh = first;
        if (other && !first && this.analog && this.overlay === 'none' && this.change === 'none' && this.kindHold <= 0) {
            this.keepPicture(DIAL.switchTime);
            fresh = true;
        }
        if (other || zenith?.kind !== 'number' || (!this.zOwn && !this.dialFine)) {
            // the adapter reports another value: the arc stands on the grid again
            this.zFine = false;
        }
        this.zKind = zenith?.kind;
        this.zHome = home;
        if (fresh) {
            this.dialShown = this.dialPart;
            this.dialSwitch = zenith?.kind === 'boolean' && this.dialOn ? 1 : 0;
        }
    }

    /** the text of a value that was set here */
    private setDialText(): void {
        const { zenith, mainIcon, stepDecimals } = this.saver;
        if (zenith?.kind !== 'number') {
            const on = this.zValue !== 0;
            this.zText = (on ? zenith?.texts?.on : zenith?.texts?.off) || this.text(on ? 'on' : 'off');
            return;
        }
        const shown = mainIcon?.value ?? '';
        // as many decimals as the step; a calculated step has more than three, then as many as the text of the adapter
        const places = stepDecimals > 3 ? Math.min(3, /^\D*\d*[.,](\d*)/.exec(shown)?.[1]?.length ?? 0) : stepDecimals;
        const number = (Math.abs(this.zValue) < 1e-9 ? 0 : this.zValue).toFixed(places);
        this.zText = `${shown.includes(',') ? number.replace('.', ',') : number}${zenith.unit}`;
    }

    /**
     * One step on the analog clock. A number: the value arc follows the wheel; with the turn acceleration steps by it,
     * first on to the grid. The end of the range is the end. A switch: right = on, left = off.
     */
    private turnDial(dir: 1 | -1, dt: number): void {
        const { zenith } = this.saver;
        if (!zenith) {
            return;
        }
        const sets = this.dialSets;
        if (sets && this.down && Math.abs(this.slip) < 2) {
            // slipped while pressing: nothing is set
            return;
        }
        // the panel also appears where the knob only shows
        this.zTurn = 0;
        if (!sets) {
            return;
        }
        const fine = this.zFine && this.dialFine;
        if (!this.zOwn) {
            this.zValue = Number(zenith.value);
            this.zColor = this.saver.mainIcon?.color ?? COLORS.white;
        }
        if (zenith.kind === 'boolean') {
            this.zValue = dir > 0 ? 1 : 0;
        } else if (this.wheelRule) {
            // the arc follows the wheel (`follow.ts`): 332 degrees for the whole range. Shown and sent is the nearest
            // value on the grid of the step, at the ends exactly minimum and maximum
            const { min, max, step } = zenith;
            if (!fine) {
                this.zPos = clamp(Number(zenith.value), min, max);
            }
            this.zPos += dir * this.dialEach;
            let value = Number((min + Math.floor((this.zPos - min) / step + 0.5) * step).toFixed(6));
            if (this.zPos <= min) {
                this.zPos = min;
                value = min;
            } else if (this.zPos >= max) {
                this.zPos = max;
                value = max;
            }
            value = clamp(value, min, max);
            this.zFine = true;
            const same = Math.abs(value - this.zValue) < 1e-9 * (1 + Math.abs(value));
            this.zValue = value;
            this.zOwn = true;
            this.zHold = KNOB_ZENITH_HOLD_MS / 1000;
            this.zGot = false;
            if (same) {
                // the same value: only the rotate state, `rotate` without a value
                this.rotation += dir;
                this.setDialText();
                return;
            }
        } else {
            this.zFine = false;
            const n = dir * knobAcceleratedSteps(this.settings.acceleration, dt);
            let k = (this.zValue - zenith.min) / zenith.step;
            const whole = Math.floor(k + 0.5);
            // beside the grid: first to the next value of the grid
            k = Math.abs(k - whole) < 0.01 ? whole + n : dir > 0 ? Math.ceil(k) + (n - 1) : Math.floor(k) + (n + 1);
            this.zValue = clamp(Number((zenith.min + k * zenith.step).toFixed(6)), zenith.min, zenith.max);
        }
        this.setDialText();
        this.zOwn = true;
        this.zHold = KNOB_ZENITH_HOLD_MS / 1000;
        this.zGot = false;
        this.zRot += dir;
        this.zLast = dir;
        this.zDue = true;
        if (this.zGap <= 0) {
            // the first step at once, then at most every 250 ms
            this.flushDial();
        }
    }

    /**
     * `event,rotate,<steps>,<value>`. The last value always goes out. If the steps since the last event cancel each
     * other, the first field has the direction of the last step: the adapter drops a 0 together with its value.
     */
    private flushDial(): void {
        if (!this.zDue) {
            return;
        }
        this.zDue = false;
        const value =
            this.saver.zenith?.kind === 'boolean'
                ? this.zValue !== 0
                    ? '1'
                    : '0'
                : (Math.abs(this.zValue) < 1e-9 ? 0 : this.zValue).toFixed(3).replace(/\.?0+$/, '');
        if (this.zRot !== 0 || value !== this.zSent) {
            this.slips.valueSent();
            this.send(`${KNOB_ROTATE_METHOD},${this.zRot || this.zLast},${value}`);
            this.zSent = value;
            this.zGap = KNOB_ROTATE_INTERVAL_MS / 1000;
        }
        this.zRot = 0;
    }

    private tickDial(dt: number): void {
        this.zGap = Math.max(0, this.zGap - dt);
        if (this.zDue && this.zGap <= 0) {
            this.flushDial();
        }
        if (this.zHold > 0) {
            this.zHold -= dt;
            if (this.zHold <= 0) {
                this.zHold = 0;
                // what the adapter sent last counts again; without any answer the own value stays
                if (this.zGot) {
                    this.zOwn = false;
                }
            }
        }
        if (!this.dialMode) {
            return;
        }
        const approach = (value: number, to: number, k: number, end: number): number => {
            const next = value + (to - value) * k;
            return Math.abs(next - to) < end ? to : next;
        };
        const { zenith } = this.saver;
        this.zTurn += dt;
        if (this.zFine && zenith && this.zTurn > SNAP_REST && zenith.step >= 2 * this.dialEach) {
            // a coarse grid: the arc glides on to the level
            this.zPos = this.zValue;
        }
        const panel = this.analog && zenith !== undefined && this.zTurn < DIAL.panelTime;
        this.dialPanel = approach(this.dialPanel, panel ? 1 : 0, 1 - Math.exp(-dt / 0.1), 0.01);
        this.dialShown = approach(this.dialShown, this.dialPart, 1 - Math.exp(-dt / 0.08), 0.0015);
        const on = zenith?.kind === 'boolean' && this.dialOn;
        this.dialSwitch = clamp(this.dialSwitch + (on ? dt : -dt) / DIAL.switchTime, 0, 1);
    }

    private tickStart(dt: number): void {
        this.startTime += dt;
        if (this.info) {
            this.infoTime += dt;
            if (this.infoTime > INFO_TIME) {
                this.info = false;
            }
        }
        this.infoFade = clamp(this.infoFade + (this.info ? dt : -dt) / 0.25, 0, 1);
        if (this.ready < 0) {
            if (this.seen && this.overlay === 'none') {
                this.keepPicture(0.2);
                this.fade = 0;
                this.info = false;
                this.infoFade = 0;
                this.ready = 0;
                this.readyTime = 0;
                this.readyFade = 1;
            }
            return;
        }
        this.readyTime += dt;
        this.readyFade = Math.max(0, this.readyFade - dt / 0.25);
        if (this.readyTime < READY_TIME || this.overlay !== 'none') {
            return;
        }
        if (this.ready < READY_TEXTS - 1) {
            this.ready++;
            this.readyTime = 0;
            return;
        }
        // softly into what the adapter sent last
        this.keepPicture(0.7);
        const { fade } = this;
        if (this.pagePopup) {
            this.enterScene('page', false);
            this.showPagePopup();
            if (this.settings.manualScreensaver) {
                this.restDialog();
            }
        } else {
            this.enterScene(this.startTarget, this.startTarget === 'page' && this.page.view === 'notice');
            if (this.settings.manualScreensaver) {
                this.heatFocus = false;
            }
        }
        this.fade = fade;
    }

    /** the timeout is counted by the display, every input starts it again */
    private tickTimeout(): void {
        if (this.timeout <= 0 || this.idle <= this.timeout || this.down) {
            return;
        }
        if (this.scene === 'saver' && !this.isDialog) {
            if (this.awake && this.overlay !== 'note') {
                this.sleepDim();
            }
            return;
        }
        const { manualScreensaver } = this.settings;
        if (this.isDialog) {
            if (this.closing || this.dimmed || this.changing) {
                return;
            }
            if (!this.pagePopup) {
                this.closeDialog();
                this.idle = 0;
            } else if (manualScreensaver) {
                this.restDialog();
                this.dimPage();
            } else {
                this.toSaver();
            }
            return;
        }
        if (this.scene !== 'page' || this.overlay !== 'none' || this.changing || this.change !== 'none') {
            return;
        }
        if (!manualScreensaver) {
            this.toSaver();
        } else if (!this.dimmed) {
            this.restPage();
            this.dimPage();
        }
    }

    // ---- page without an automatic screensaver -------------------------------------------------------------------

    /** the page as it waits for the next turn: entered, nothing focused, a ring back at its first entry */
    private restPage(): void {
        this.second = false;
        this.pushCount = 0;
        this.hint = 0;
        this.clickWait = -1;
        this.heatFocus = false;
        this.deck.enter(this.direct);
        if (this.qrInfo) {
            this.showQr(false);
        }
        this.alarm.abort();
        if (this.browse && this.page.view !== 'notice') {
            this.browse = false;
            this.ring = ringState(this.restPlace);
            this.listHome();
            this.charts.rest();
        } else if (this.page.view === 'chart') {
            this.charts.home();
        } else if (this.page.view === 'list') {
            this.roll.home();
        } else if (this.ring.target !== 0) {
            this.ringHome();
        }
    }

    /** a list stands at its first entry */
    private listHome(): void {
        if (this.page.view === 'list') {
            this.roll.start(this.roll.kind, this.list.total);
        }
    }

    private dimPage(): void {
        this.dimmed = true;
        this.send(`standby,${this.page.card},1,${this.standby}`);
    }

    /**
     * Full brightness again, true if the page was dimmed.
     *
     * @param card the page it was
     */
    private wakePage(card = this.page.card): boolean {
        if (!this.dimmed) {
            return false;
        }
        this.dimmed = false;
        this.send(`standby,${card},0,${this.active}`);
        return true;
    }

    /** slowly back to the first entry, the short way round */
    private ringHome(): void {
        if (this.ring.target > this.count / 2) {
            this.ring.target -= this.count;
            this.ring.pos -= this.count;
        }
        this.ring.target = 0;
        this.ring.settling = true;
        this.ring.tauHome = 0.18;
    }

    // ---- ring ----------------------------------------------------------------------------------------------------

    /** from three options on in a circle, with two the same one would be there twice */
    private lampParam(): RingParam {
        return ringParam(this.lampOptions.length > 2 ? undefined : this.lampOptions.length - 1);
    }

    // ---- browsing ------------------------------------------------------------------------------------------------

    /**
     * Pages and texts change only in the moment the second step comes. A single one pushes the arrow and is dropped
     * after a second, the shown page stays.
     */
    private push(dir: 1 | -1): void {
        this.pushIdle = 0;
        this.pushCount += dir;
        if (Math.abs(this.pushCount) < (this.overlay === 'none' ? STEPS.page : STEPS.place)) {
            return;
        }
        this.pushCount = 0;
        if (this.overlay !== 'none') {
            if (this.canTurnText(dir)) {
                this.showText(this.textPage + dir);
            }
        } else if (this.scene === 'page' && this.browse) {
            this.browseTo(dir);
        }
    }

    private tickPush(dt: number): void {
        if (this.pushCount !== 0) {
            this.pushIdle += dt;
            if (this.pushIdle > CATCH) {
                this.pushCount = 0;
            }
        }
        const to = this.overlay === 'none' ? this.pushCount / STEPS.page : 0;
        this.pushPos += (to - this.pushPos) * (1 - Math.exp(-dt / (this.pushCount ? 0.03 : 0.09)));
        if (Math.abs(this.pushPos - to) < 0.01) {
            this.pushPos = to;
        }
    }

    /** asks for the next or previous page; only one request is on its way, further steps are counted */
    private browseTo(dir: 1 | -1): void {
        this.kick = 1;
        this.kickDir = dir;
        this.enter = 1;
        if (this.pickStep(dir)) {
            return;
        }
        if (this.loading) {
            this.queued = clamp(this.queued + dir, -9, 9);
            this.wantClick = false;
            return;
        }
        const target = dir > 0 ? this.page.right : this.page.left;
        if (!target.there || this.changing) {
            this.kick = 0;
            return;
        }
        this.flushTemperature();
        this.slips.valueSent();
        this.send(navigationEvent(target, this.second));
        this.startLoad();
    }

    // ---- page selection with the page list ----------------------------------------------------------------------
    // As the firmware does it (`pageStep()`, `previewShow()`, `previewEnd()`, `tickPages()`, `onPageList()` in
    // `nlui_ui.h`): `pick` is its preview with the selection, `asked` the request on its way, `shownAt` the entry of
    // the shown page.

    /**
     * One step of the page selection within the page list: the selection moves to the target of the entry it stands
     * on, nothing is sent. Headline, arrows and the blurred stand-in of the page type are there at once.
     *
     * @param dir 1 = right
     * @returns false when the step is not one of the list: without a list, on a page that is no entry of it and on a
     *          page that pages through its own items - there every step asks the adapter
     */
    private pickStep(dir: 1 | -1): boolean {
        const list = this.pageLists.list;
        const { pick } = this;
        if (!list) {
            return false;
        }
        if (pick && this.contentReady) {
            // the page of the selection has just arrived and the selection moves on before it was drawn: the knob
            // takes it, it is the shown page from now on
            this.takePage();
        }
        const from = pick ? pick.at : this.shownAt;
        if (!pick && (from === undefined || from >= list.level || this.loading || this.changing)) {
            return false;
        }
        const entry = from === undefined ? undefined : list.entries[from];
        if (!entry || from === undefined) {
            return false;
        }
        if (!pick && (entry.flags & KNOB_PAGE_FLAGS.pagesItself) !== 0) {
            // only the adapter knows whether the shown page pages on by itself
            return false;
        }
        const to = pick ? this.pickTargetOf(pick, dir) : this.pageTargetOf(entry, dir);
        if (to === undefined) {
            this.kick = 0;
            return true;
        }
        // from an extra entry back there is no way back to it
        const back: PagePick['from'] = from < list.level ? { at: from, dir } : undefined;
        this.flushTemperature();
        // after every step the first targets count again
        this.second = false;
        this.wantClick = false;
        this.idle = 0;
        if (!pick) {
            this.loading = true;
            this.loadTime = 0;
            this.contentReady = false;
            this.queued = 0;
        }
        this.pick = { at: to, from: back, rest: 0 };
        if (to === this.shownAt && !this.missed && !this.awaiting && !this.contentReady && !this.asked) {
            // back on the shown page: it is there at once, nothing is asked
            this.endPick(false);
            return true;
        }
        this.showPick();
        return true;
    }

    /** the stand-in of an entry of the page list: the screensaver as a target has none of its own */
    private entryPlaceholder(entry: KnobPageEntry): KnobPlaceholder {
        const { card, ellipse } = parseKnobPageEntryType(entry.type);
        return placeholderOf(card, ellipse);
    }

    /** headline and stand-in of the entry the selection stands on, in the same picture */
    private showPick(): void {
        const entry = this.pickEntry;
        this.typeKnown = entry ? this.entryPlaceholder(entry) : 'unknown';
        this.title = entry ? cleanText(entry.headline) : '';
        this.titleAlpha = 1;
        if (this.placeholder !== this.typeKnown && this.scene === 'page' && this.browse && this.change !== 'out') {
            this.keepPicture(0.2);
            this.placeholder = this.typeKnown;
        }
    }

    /**
     * The preview ends: the shown page is there again.
     *
     * @param lost without an answer: "no answer"
     */
    private endPick(lost: boolean): void {
        if (!this.pick) {
            return;
        }
        this.pick = undefined;
        this.asked = undefined;
        this.loading = false;
        this.contentReady = false;
        this.wantClick = false;
        this.typeKnown = undefined;
        if (this.placeholder !== undefined) {
            this.keepPicture(0.2);
            this.placeholder = undefined;
        }
        this.second = false;
        this.title = this.page.title;
        this.titleAlpha = 0;
        if (lost) {
            this.hint = 2;
            this.hintText = 'noAnswer';
        }
    }

    /** the preview ends unless a page is just arriving: that one is shown as without a list */
    private dropPick(): void {
        if (this.awaiting || this.contentReady) {
            this.pick = undefined;
            this.asked = undefined;
            return;
        }
        this.endPick(false);
    }

    /** an answer the selection has left since: the knob takes the page, to be seen is the preview of the selection */
    private takePage(): void {
        this.contentReady = false;
        this.asked = undefined;
        this.loadTime = 0;
        this.swapPage();
        this.alarm.fresh();
    }

    /**
     * The selection rests: after 300 ms, or at once after a click, the knob asks for its page. Only one request is on
     * its way, the next one follows when its page is taken. The 3 s without an answer are counted in `tickLoad()`.
     *
     * @param dt seconds since the last call
     */
    private tickPick(dt: number): void {
        const { pick } = this;
        const list = this.pageLists.list;
        if (!pick) {
            return;
        }
        if (!list || this.scene !== 'page' || !this.browse || this.overlay !== 'none') {
            this.dropPick();
            return;
        }
        pick.rest += dt;
        if (this.asked || this.awaiting || this.contentReady) {
            return;
        }
        // the 3 s only count from the request on
        this.loadTime = 0;
        // while the button is down the press decides: a click asks at once, a long press leaves the selection
        if (this.down) {
            return;
        }
        if (pick.rest >= KNOB_PAGE_GO_DELAY_MS / 1000) {
            this.asked = { at: pick.at };
            this.options.recv(knobPageGoEvent(list.generation, pick.at));
        }
    }

    /**
     * A part of the page list. The list counts once all parts are there, also when it is the same generation again.
     * With as many entries and the same level as before only its content changed: a local selection stays and a
     * request that is on its way goes out again. Otherwise the selection falls onto the entry the adapter stands on.
     *
     * @param args the fields behind the command
     */
    private onPageList(args: readonly string[]): void {
        const part = parseKnobPageListPart(args);
        if (!part) {
            this.options.log?.('pageList: invalid head');
            return;
        }
        const old = this.pageLists.list;
        if (!this.pageLists.apply(part)) {
            return;
        }
        const list = this.pageLists.list;
        if (!list) {
            return;
        }
        this.listAsked = false;
        this.pageListSerial++;
        const { pick } = this;
        const position = list.position >= 0 ? list.position : undefined;
        if (!pick) {
            if (!this.noPlace || this.scene !== 'page') {
                // a page without an entry (subpage) stays without
                this.shownAt = position;
            }
            return;
        }
        // where the adapter stands meanwhile does not count. On an extra entry the new list is the one of its level
        const same =
            old !== undefined &&
            old.entries.length === list.entries.length &&
            old.level === list.level &&
            !(pick.at >= old.level);
        if (same) {
            if (this.asked && !this.awaiting && !this.contentReady) {
                // what was asked with the old generation counts as lost
                this.asked = undefined;
                pick.rest = 0;
            }
            this.showPick();
            return;
        }
        this.shownAt = position;
        if (position === undefined) {
            this.endPick(false);
            return;
        }
        pick.at = position;
        pick.from = undefined;
        if (this.asked || this.awaiting || this.contentReady) {
            // the page for it is on its way: the stand-in stays
            if (this.asked) {
                this.asked = { at: position };
            }
            this.showPick();
            return;
        }
        this.endPick(false);
    }

    private startLoad(): void {
        this.loading = true;
        this.loadTime = 0;
        this.typeKnown = undefined;
        this.contentReady = false;
        this.awaiting = false;
        this.wantClick = false;
    }

    /**
     * Type of the page: placeholder, content: page. Until the type is there the old picture stays, a placeholder for
     * an unknown page in between would only flicker, it comes after 0.35 s.
     */
    private tickLoad(dt: number): void {
        if (this.loading && this.overlay === 'none') {
            this.loadTime += dt;
            if (this.scene === 'page' && this.browse && this.change !== 'out') {
                if (this.contentReady) {
                    this.showContent();
                } else {
                    const late = this.placeholder === undefined && this.loadTime > 0.35;
                    const want = this.typeKnown ?? (late ? 'unknown' : this.placeholder);
                    if (want !== this.placeholder) {
                        this.keepPicture(0.2);
                        this.placeholder = want;
                    }
                    // once the type is there the adapter is at the new page: its content is waited for. A preview
                    // ends in any case, as on the device
                    if (this.pick) {
                        if (this.loadTime > KNOB_PAGE_GO_TIMEOUT_MS / 1000) {
                            this.giveUp();
                        }
                    } else if (this.loadTime > LOAD_TIMEOUT && this.typeKnown === undefined) {
                        this.giveUp();
                    }
                }
            }
        }
        // the headline of an entry of the page list is there while its page is not
        this.titleAlpha = clamp(this.titleAlpha + (this.loading && !this.pick ? -dt / 0.1 : dt / 0.15), 0, 1);
    }

    /** the content of the requested page is there */
    private showContent(): void {
        this.keepPicture(this.placeholder === undefined ? 0.2 : REVEAL_TIME);
        // the headline of the entry stood there already: it stays when the page has the same
        const headline = this.pick ? this.title : undefined;
        this.pick = undefined;
        this.asked = undefined;
        this.loading = false;
        this.contentReady = false;
        this.placeholder = undefined;
        this.swapPage();
        this.alarm.fresh();
        this.second = false;
        this.secondFade = 0;
        this.title = this.page.title;
        if (headline !== this.title) {
            this.titleAlpha = 0;
        }
        this.holdPos = this.restPlace;
        this.ring = ringState(this.restPlace);
        this.snapSerial++;
        this.idle = 0;
        if (this.queued !== 0) {
            const dir = this.queued > 0 ? 1 : -1;
            this.queued -= dir;
            this.browseTo(dir);
        } else if (this.wantClick) {
            this.wantClick = false;
            this.click();
        }
    }

    /** no answer: the old page again */
    private giveUp(): void {
        if (this.pick) {
            // the preview: back to the shown page. A page that still arrives is entered like a jump
            this.queued = 0;
            this.endPick(true);
            return;
        }
        this.asked = undefined;
        this.loading = false;
        this.wantClick = false;
        this.queued = 0;
        if (this.placeholder !== undefined) {
            this.keepPicture(0.2);
            this.placeholder = undefined;
        }
        this.hint = 2;
        this.hintText = 'noAnswer';
    }

    /** the picture before a change of the screensaver has stood long enough: it fades into the new one */
    private endKindHold(): void {
        if (this.kindHold > 0) {
            this.kindHold = 0;
            this.fade = 1;
            this.fadeTime = 0.5;
        }
    }

    /** a new picture of the favorit fades in, if nothing else moves */
    fadePicture(): void {
        if (this.kindHold > 0) {
            // the picture the new screensaver waited for
            this.endKindHold();
            this.snapSerial++;
            return;
        }
        if (this.scene === 'saver' && this.overlay === 'none' && this.change === 'none' && this.fade <= 0) {
            this.keepPicture(0.5);
            this.snapSerial++;
        }
    }

    /** a new cover of the media page fades in, if nothing else moves */
    fadeCover(): void {
        if (this.isMedia && this.overlay === 'none' && !this.browse && this.change === 'none' && this.enter <= 0) {
            if (this.fade <= 0) {
                this.keepPicture(0.4);
            }
        }
    }

    /** the picture that is shown now is faded into the next one */
    private keepPicture(seconds: number): void {
        this.fadeSerial++;
        this.fade = 1;
        this.fadeTime = seconds;
        this.kindHold = 0;
    }

    // ---- scenes --------------------------------------------------------------------------------------------------

    private enterScene(scene: KnobScene, browse: boolean): void {
        this.scene = scene;
        this.qrInfo = false;
        this.browse = browse && scene === 'page';
        this.pick = undefined;
        this.asked = undefined;
        this.second = false;
        this.secondFade = 0;
        this.enter = this.browse ? 1 : 0;
        this.focus = this.browse ? 0 : 1;
        this.fade = 0;
        this.kick = 0;
        this.ring = ringState(this.restPlace);
        this.showName = 0;
        this.showList = 0;
        this.hint = 0;
        this.clickWait = -1;
        this.pulse = -1;
        this.idle = 0;
        this.change = 'none';
        this.ready = -1;
        this.loading = false;
        this.contentReady = false;
        this.queued = 0;
        this.wantClick = false;
        this.pushCount = 0;
        this.pushPos = 0;
        this.placeholder = undefined;
        this.holdPos = 0;
        if (scene === 'page') {
            this.title = this.page.title;
            this.snapSerial++;
        }
        this.titleAlpha = 1;
        this.heatFocus = this.direct && this.isThermo && !this.browse;
        this.deck.fresh(this.direct);
        this.alarm.fresh();
    }

    /**
     * Change of the scene: the old one goes out, then the new one comes in.
     *
     * @param scene the new one
     * @param browse start in the page selection
     * @param swap the page that was just read is shown with it
     */
    private go(scene: KnobScene, browse: boolean, swap = false): void {
        if (this.overlay === 'news' && scene !== 'saver') {
            this.closeNow();
        }
        this.flushTemperature();
        this.flushRotation();
        if (this.change === 'out') {
            this.finishOut();
        }
        this.pick = undefined;
        this.asked = undefined;
        this.alarmNext = false;
        this.alarm.wipe();
        this.loading = false;
        this.change = 'out';
        this.changeTime = 0;
        this.changeScene = scene;
        this.changeBrowse = browse;
        this.changeSwap = swap;
    }

    private finishOut(): void {
        const { loading, contentReady, queued } = this;
        if (this.changeSwap) {
            this.swapPage();
            this.changeSwap = false;
        }
        this.enterScene(this.changeScene, this.changeBrowse);
        if (loading) {
            // the page is requested but not there yet
            this.loading = true;
            this.contentReady = contentReady;
            this.queued = queued;
            this.titleAlpha = 0;
            this.title = '';
            this.placeholder = this.typeKnown ?? 'unknown';
        }
        this.change = 'in';
        this.changeTime = 0;
    }

    /**
     * The page that was read is the shown one from now on.
     *
     * @param keep it is the same page with new content: a list stays where it stands
     */
    private swapPage(keep = false): void {
        this.page = this.nextPage;
        this.alarm.content(this.page.alarm);
        this.heldChart = undefined;
        this.contentSerial++;
        if (this.listComing) {
            [this.list, this.nextList] = [this.nextList, this.list];
            this.nextList.clear();
            this.listComing = false;
        }
        if (this.page.list && !keep) {
            this.roll.start(this.page.list.kind, this.list.total);
            this.listSerial++;
        }
        if (this.page.view === 'chart') {
            if (keep) {
                // below a message the chart stays turned as it is
                this.charts.update(this.page.chart, this.overlay !== 'none' && !this.browse);
            } else {
                this.charts.show(this.page.chart);
            }
        }
        this.heatOwn = 0;
        this.heatSet = this.page.heat.set;
        this.fTemp.on = false;
        this.deck.follow.on = false;
        if (this.page.view === 'media') {
            this.deck.content(this.page.media);
        }
    }

    /** the same page with new content: the selection stays at its entry */
    private keepPlace(): void {
        if (this.page.view === 'chart' && this.nextPage.card === this.page.card) {
            // bars and line wait until the chart is back at rest, the slices of a pie glide. Nothing waits in the page
            // selection and below a message
            const free = this.browse || this.overlay !== 'none';
            if (this.charts.holds(this.nextPage.chart, free)) {
                this.heldChart = this.nextPage;
                return;
            }
            this.swapPage(true);
            this.title = this.page.title;
            return;
        }
        if (this.page.view === 'list' && this.nextPage.view === 'list') {
            // its parts are in the store already, the selected number stays
            this.swapPage(true);
            this.title = this.page.title;
            return;
        }
        const at = this.selected;
        const id = this.items[at]?.id;
        const { heatSet, heatOwn } = this;
        // the same page: the displays stay where the wheel put them
        const temperature = { ...this.fTemp };
        const volume = { ...this.deck.follow };
        this.swapPage();
        this.fTemp = temperature;
        if (heatOwn <= 0) {
            followReport(this.fTemp, this.heatSet);
        }
        this.deck.keepFollow(volume);
        if (heatOwn > 0) {
            this.heatSet = clamp(heatSet, this.page.heat.low, this.page.heat.high);
            this.heatOwn = heatOwn;
            this.heatGot = true;
        }
        const now = Math.max(
            0,
            this.items.findIndex(item => item.id === id),
        );
        if (now !== at) {
            this.ring = ringState(now);
        }
        if (!this.items.length) {
            this.qrInfo = false;
        }
        this.title = this.page.title;
    }

    /** the open alarm page got a new state: input, wheel and everything that moves stay */
    private updateAlarm(args: readonly string[]): void {
        const before = this.page.alarm;
        const { rest } = this.alarm;
        this.nextPage = parsePage(this.page.card, args);
        this.swapPage(true);
        this.alarm.update(before, rest);
        this.title = this.page.title;
        if (this.browse || this.enter > 0) {
            this.snapSerial++;
            if (this.browse) {
                this.alarm.settle();
            }
        }
    }

    private tickAlarm(dt: number): void {
        if (!this.isAlarm) {
            this.alarm.wipe();
            return;
        }
        const over = this.alarm.tick(dt, {
            down: this.down,
            leaving: this.change === 'out',
            awaiting: this.awaiting,
        });
        if (!over) {
            return;
        }
        if (!this.alarmNext) {
            this.alarm.done();
        } else if (this.overlay === 'none' && this.change === 'none') {
            this.go('page', this.nextPage.view === 'notice', true);
        }
    }

    /** the chart is back at rest: the message that was held back counts, with its headline and navigation */
    private releaseChart(): void {
        const held = this.heldChart;
        this.heldChart = undefined;
        if (!held || this.page.view !== 'chart' || held.card !== this.page.card || this.changing) {
            return;
        }
        this.nextPage = held;
        this.swapPage(true);
        this.title = this.page.title;
    }

    /** asks for the screensaver and shows it at once */
    private toSaver(): void {
        this.flushTemperature();
        this.flushValues();
        this.send(`sleepReached,${this.page.card}`);
        this.saverFresh = false;
        this.awake = false;
        this.presses = 0;
        if (this.pagePopup) {
            this.leavePopupPage('saver');
        } else {
            this.go('saver', false);
        }
    }

    // ---- messages ------------------------------------------------------------------------------------------------

    /**
     * Processes one command, acknowledges it with its `seq` and sends what the display would send.
     *
     * @param payload the CustomSend payload
     * @param seq running number of the frame
     */
    dispatch(payload: string, seq?: number): void {
        const { cmd, args } = parseCommand(payload);
        const after: (() => void)[] = [];
        switch (cmd) {
            case 'pageType':
                this.onPageType(args, after);
                break;
            case 'entityUpd':
                this.onPage(args);
                break;
            case 'pageList':
                this.onPageList(args);
                break;
            case 'entityUpdateDetail':
                this.onDetail(args);
                break;
            case 'entityUpdateDetail2':
                this.onSelection(args);
                break;
            case 'weatherUpdate':
                this.onWeather(args);
                break;
            case 'notify':
                this.onNotify(args);
                break;
            case 'time': {
                this.time = args[0] ?? '';
                const clock = readClock(this.time);
                if (clock) {
                    ({ hour: this.hour, minute: this.minute } = clock);
                }
                break;
            }
            case 'date':
                this.date = args[0] ?? '';
                break;
            case 'timeout':
                this.timeout = Math.max(0, toNumber(args[0], 0));
                this.idle = 0;
                break;
            case 'dimmode':
                this.standby = clamp(toNumber(args[0], this.standby), 0, 100);
                this.active = clamp(toNumber(args[1], this.active), 0, 100);
                if (this.scene === 'saver' && !this.awake) {
                    after.push(() => this.sendStandby());
                } else if (this.dimmed) {
                    after.push(() => this.send(`standby,${this.page.card},1,${this.standby}`));
                }
                break;
            case 'statusUpdate': {
                const blink = args[6] === '1';
                if (blink && !this.blinkClock) {
                    this.blinkTime = 0;
                }
                this.blinkClock = blink;
                break;
            }
            case 'knobCfg':
                this.settings = parseSettings(args, this.settings);
                this.useAlarmInput();
                if (this.isMedia && !this.browse && !this.deck.selecting && this.direct) {
                    // "select at once" counts there at once
                    this.deck.enter(true);
                    this.ring = ringState();
                }
                // on the screensaver a changed kind counts from the next `pageType` on
                if (this.scene !== 'saver' && !(this.change === 'out' && this.changeScene === 'saver')) {
                    this.useSaverKind();
                }
                if (args[3]) {
                    this.language = this.settings.texts.off === KNOB_SETTINGS_DEFAULT.texts.off ? 'en' : 'de';
                }
                this.contentSerial++;
                break;
            case 'color':
                // colors of the NSPanel screensaver, the knob takes them from the picture
                break;
            default:
                this.options.log?.(`${cmd} not handled`);
                break;
        }
        this.options.ack(seq);
        for (const fn of after) {
            fn();
        }
    }

    /** the picture with everything that has arrived so far is on the display */
    drawn(): void {
        for (const { event } of this.undrawn.splice(0)) {
            this.options.recv(event);
        }
    }

    /** a browser in the background draws nothing: reported after 300 ms all the same */
    private tickUndrawn(dt: number): void {
        for (const page of this.undrawn) {
            page.age += dt;
        }
        if (this.undrawn.some(page => page.age >= DRAW_LIMIT)) {
            this.drawn();
        }
    }

    /** sends an event, without the leading `event,` */
    private send(event: string): void {
        this.options.recv(`event,${event}`);
    }

    private onPageType(args: readonly string[], after: (() => void)[]): void {
        const pageType = args[0] ?? '';
        // a value that is not sent yet is dropped: the adapter is not at the same entry any more
        this.zDue = false;
        this.zRot = 0;
        if (pageType === 'pageStartup') {
            if (this.scene !== 'start' || this.ready >= 0) {
                this.toStart();
            }
            this.seen = false;
            after.push(() => this.sendStartup());
            return;
        }
        if (isScreensaverPage(pageType)) {
            this.closePopup();
            this.popupBack = false;
            this.awaiting = false;
            this.saverFresh = false;
            this.useSaverKind();
            this.awake = false;
            this.presses = 0;
            this.dimmed = false;
            this.undrawn.push({ event: renderCurrentPageEvent(pageType), age: 0 });
            after.push(() => this.sendStandby());
            if (this.overlay === 'news') {
                this.closeOverlay();
            }
            if (this.scene === 'start') {
                this.startTarget = 'saver';
                this.pagePopup = undefined;
            } else if (this.pagePopup) {
                this.leavePopupPage('saver');
            } else if (this.scene === 'saver' && this.change === 'out') {
                // it was just being left: stays
                this.change = 'none';
                this.loading = false;
            } else if (this.scene !== 'saver' && !(this.change === 'out' && this.changeScene === 'saver')) {
                this.go('saver', false);
            }
            return;
        }
        if (pageType.startsWith('card')) {
            const back = this.popupBack && pageType === this.page.card;
            after.push(() => this.wakePage());
            this.closePopup();
            this.popupBack = false;
            this.sameCard = back && this.scene === 'page';
            this.nextCard = pageType;
            this.alarmNext = false;
            if (this.alarmLive && pageType !== this.page.card) {
                // another page after an input: the door opens
                this.alarm.leaves();
            }
            // the list of the coming page is empty; a part of the page before cannot come any more
            this.nextList.clear();
            this.listComing = false;
            if (this.scene === 'saver' && this.pageExpected > 0 && this.change === 'none') {
                this.go('page', true);
                this.startLoad();
            }
            this.pageExpected = 0;
            this.awaiting = true;
            // values for an entry of the page before must not reach the new one
            this.dropValues();
            this.temperatureIn = -1;
            // field 2 `<generation>?<entry>`: the page is an entry of the page list. Without it, it is none
            const typeAt = parseKnobPageTypePosition(args[1]);
            const list = this.pageLists.list;
            const at =
                list && typeAt && typeAt.generation === list.generation && typeAt.position < list.entries.length
                    ? typeAt.position
                    : undefined;
            this.nextAt = at;
            this.noPlace = !typeAt;
            if (typeAt && at === undefined && !this.listAsked) {
                // a generation the knob does not have: the page counts as one without an entry, the list is asked for
                this.listAsked = true;
                const generation = this.pageListGeneration;
                after.push(() => this.options.recv(knobPageListEvent(generation)));
            }
            // roller or ellipse: only the list knows
            const entry = at === undefined ? undefined : list?.entries[at];
            const kind = entry && isKnobListCard(pageType) ? this.entryPlaceholder(entry) : placeholderOf(pageType);
            const { pick, asked } = this;
            if (!pick) {
                this.typeKnown = kind;
            } else if (at === pick.at) {
                // the answer to the selection
                this.showPick();
                this.typeKnown = kind;
            } else if (at === undefined) {
                // a page that is no entry (subpage, a page cut off the list): the preview ends, the page is shown
                this.dropPick();
                this.typeKnown = kind;
            } else if (!asked || asked.at !== at) {
                // not asked for (jump from ioBroker): the selection falls onto this page
                pick.at = at;
                pick.from = undefined;
                this.asked = undefined;
                this.showPick();
                this.typeKnown = kind;
            }
            // otherwise the answer to a request the selection has left since: taken, not shown
            this.undrawn.push({ event: renderCurrentPageEvent(pageType), age: 0 });
            return;
        }
        if (isNotePage(pageType)) {
            after.push(() => this.wakePage());
            // a message instead of the page that was asked for ("page locked"): the selection falls back
            if (!this.awaiting && !this.contentReady) {
                this.endPick(false);
            }
            this.noteDue = pageType;
            return;
        }
        const name = pageType.startsWith('popupLight') ? 'popupLight' : pageType;
        const id = args[2] ?? '';
        if ((name === 'popupLight' || isKnobPopupName(name)) && id !== '') {
            const title = cleanText(args[1] ?? '');
            if (this.isPopupPage(name, id)) {
                const { card } = this.page;
                after.push(() => this.wakePage(card));
                this.openPopupPage(pageType, name, id, title);
            } else if (name === 'popupLight') {
                // long press of an indicator, the adapter opens the popup
                this.openLamp({ id, name: title, color: COLORS.white }, true);
            } else {
                this.openPopup(name, { id, name: title, icon: cleanText(args[3] ?? '') });
            }
            after.push(() => this.send(`pageOpenDetail,${name},${id}`));
            return;
        }
        if (pageType === 'popupThermo') {
            // it does not exist here; without an answer the page of the adapter would go on sleeping
            this.hint = 2;
            this.hintText = 'notDisplayable';
            after.push(() => this.send(`buttonPress2,${pageType},bExit`));
            return;
        }
        this.options.log?.(`pageType ${pageType} not handled`);
    }

    /**
     * Takes the part of a list an `entityUpd` carries: into the store of the coming page, which is empty since its
     * `pageType`, or into the one of the shown page, where it overwrites its entries and everything else stays.
     *
     * @param page the message
     * @param coming it belongs to the page that is not shown yet
     */
    private takeList(page: KnobPage, coming: boolean): void {
        const { list } = page;
        if (!list) {
            return;
        }
        if (coming) {
            if (!this.listComing) {
                this.nextList.clear();
                this.listComing = true;
            }
            this.nextList.apply(list);
            return;
        }
        const name = (): string | undefined => {
            const at = this.roll.selected;
            return at === undefined ? undefined : this.list.at(at)?.name;
        };
        const before = name();
        this.list.apply(list);
        this.listSerial++;
        // the selected number stays; behind a new end the list glides to the last entry
        this.roll.fit(list.kind, this.list.total);
        if (name() !== before) {
            // another name: its scrolling text starts again, a new value lets it run on
            this.roll.rest = 0;
        }
    }

    private onPage(args: readonly string[]): void {
        if (this.scene === 'start' || this.loading || this.awaiting) {
            this.idle = 0;
        }
        if (this.scene === 'start') {
            const coming = this.awaiting;
            this.nextPage = parsePage(coming ? this.nextCard : this.page.card, args);
            this.takeList(this.nextPage, coming);
            this.awaiting = false;
            this.pagePopup = undefined;
            this.startTarget = 'page';
            if (coming) {
                this.shownAt = this.nextAt;
            }
            this.swapPage(!coming);
            this.seen = true;
            return;
        }
        if (this.pagePopup) {
            if (this.awaiting) {
                this.awaiting = false;
                this.shownAt = this.nextAt;
                this.missed = false;
                this.nextPage = parsePage(this.nextCard, args);
                this.takeList(this.nextPage, true);
                this.leavePopupPage('page');
            }
            return;
        }
        if (!this.awaiting) {
            if (this.changeSwap || this.contentReady || this.alarmNext) {
                // new state of the page that is just coming
                this.nextPage = parsePage(this.nextCard, args);
                this.takeList(this.nextPage, true);
            } else if (this.scene === 'page' && this.pick && this.page.view !== 'list') {
                // behind the preview only a list takes its new state. Everything else remembers that something is
                // missing: turned back onto this page, it stays a preview and is asked for again
                this.missed = true;
            } else if (this.isAlarm) {
                if (!this.loading) {
                    this.updateAlarm(args);
                }
            } else if (this.scene === 'page' && (!this.loading || this.pick)) {
                this.nextPage = parsePage(this.page.card, args);
                this.takeList(this.nextPage, false);
                this.keepPlace();
                if (this.pick) {
                    this.showPick();
                }
            }
            return;
        }
        this.awaiting = false;
        // from here on it is the page of the knob, shown or not
        this.shownAt = this.nextAt;
        this.missed = false;
        this.nextPage = parsePage(this.nextCard, args);
        if (this.isAlarm && !this.browse && !this.loading && this.nextCard === this.page.card) {
            if (this.nextPage.alarm.id === this.page.alarm.id) {
                // the same page again: the answer to the code, or back from a message
                this.updateAlarm(args);
                return;
            }
            if (this.alarmLive) {
                this.alarm.leaves();
            }
        }
        if (this.loading) {
            this.takeList(this.nextPage, true);
            if (this.pick && this.pick.at !== this.shownAt) {
                // the answer to a request the selection has left since: the knob takes the page, to be seen is the
                // selection
                this.takePage();
                this.showPick();
                return;
            }
            this.contentReady = true;
        } else if (this.sameCard && this.nextPage.title === this.page.title) {
            // back from a popup: level and selection stay, a list keeps what it has
            this.takeList(this.nextPage, false);
            this.keepPlace();
        } else {
            // the page changed on its own: entered at once
            this.takeList(this.nextPage, true);
            if (this.alarmLive && this.alarm.opening) {
                // the bolts are just going in: the page comes after them, see `tickAlarm()`
                this.alarmNext = true;
                return;
            }
            this.go('page', this.nextPage.view === 'notice', true);
        }
    }

    private onWeather(args: readonly string[]): void {
        const first = !this.saverFresh;
        this.saverFresh = true;
        const at = this.scene === 'saver' ? this.selected : 0;
        const before = this.saverItems[at];
        this.saver = parseSaver(args);
        this.saverItems = this.ringOf(this.saver);
        this.readDial(first);
        const indicator = this.saver.items.find(item => item.id !== '');
        if (indicator) {
            this.saverNumber = pageNumber(indicator.id);
        }
        const now = this.saverItems[at];
        if (this.scene === 'saver' && at > 0 && (now?.id !== before?.id || now?.name !== before?.name)) {
            this.ring = ringState();
        }
        this.contentSerial++;
        if (this.scene === 'start') {
            this.startTarget = 'saver';
            this.seen = true;
        }
    }

    private sendStandby(): void {
        this.send(`standby,screensaver5,1,${this.standby}`);
    }

    private sleepDim(): void {
        this.awake = false;
        this.presses = 0;
        if (this.overlay !== 'news' && this.ring.target !== 0) {
            this.ringHome();
        }
        this.sendStandby();
    }

    // ---- press ---------------------------------------------------------------------------------------------------

    /** the click waits 300 ms only where a second one does something */
    private get waitsForSecond(): boolean {
        if (this.overlay !== 'none' || this.change !== 'none') {
            return false;
        }
        if (this.pick) {
            // a local selection: the double click chooses between the targets of its entry
            return this.scene === 'page' && this.browse && this.hasSecondTarget;
        }
        if (this.changing) {
            return false;
        }
        if (this.scene === 'page' && this.browse) {
            return this.hasSecondTarget;
        }
        if (this.isAlarm) {
            return this.alarm.waits;
        }
        const item = this.chosen;
        if (!item?.second) {
            return false;
        }
        if (this.scene === 'saver') {
            // a press that brightens is sent at once
            return item.id !== '' && this.pressCount > 1;
        }
        if (this.scene !== 'page' || (this.isThermo && !this.heatFocus)) {
            return false;
        }
        return !(item.kind === 'shutter' || item.kind === 'select' || item.kind === 'timer');
    }

    private shortClick(): void {
        const state = (): string =>
            [
                this.overlay,
                this.scene,
                this.browse,
                this.change,
                this.isMedia ? this.deck.level : '',
                this.qrInfo,
            ].join();
        const before = state();
        this.click();
        if (this.closing || this.loading || before !== state()) {
            // after a change of the level a hasty second click does not count
            this.lock = DOUBLE_CLICK;
        }
    }

    private click(): void {
        if (this.closing || (this.isDialog && this.changing)) {
            return;
        }
        switch (this.overlay) {
            case 'note':
                this.clickNote();
                return;
            case 'news':
                // only the press that wakes from darkness leaves it there
                if (this.pressCount > 1 || this.standby > 0) {
                    this.closeOverlay();
                }
                this.pageExpected = LOAD_TIMEOUT;
                this.options.recv(saverExitEvent(this.pressCount));
                return;
            case 'light':
                this.clickLamp();
                return;
            case 'popup':
                this.popup?.click();
                return;
            default:
                break;
        }
        if (this.scene === 'start') {
            if (this.ready < 0) {
                this.info = !this.info;
                this.infoTime = 0;
            }
            return;
        }
        if (this.scene === 'saver') {
            this.pressSaver(false);
            return;
        }
        if (this.changing) {
            // entering is remembered, everything else is dropped
            this.wantClick = this.browse && this.loading;
            if (this.pick) {
                // the page of the local selection is asked for at once
                this.pick.rest = KNOB_PAGE_GO_DELAY_MS / 1000;
            }
            return;
        }
        this.pushCount = 0;
        if (this.browse) {
            if (this.page.view !== 'notice') {
                this.browse = false;
                this.second = false;
                this.idle = 0;
                this.rushed = false;
                this.ring = ringState(this.restPlace);
                this.listHome();
                this.charts.rest();
                this.heatFocus = this.direct && this.isThermo;
                this.deck.enter(this.direct);
            }
            return;
        }
        if (this.isChart) {
            // stays on the device: back to rest, a pie changes between overview and slice
            this.charts.click();
            return;
        }
        if (this.isMedia) {
            this.clickMedia();
            return;
        }
        if (this.isQr) {
            this.clickQr();
            return;
        }
        if (this.isAlarm) {
            this.alarm.click();
            return;
        }
        if (this.isThermo && !this.heatFocus) {
            this.focusThermo(true);
        } else if (this.hasSetItem && this.selected === 0) {
            this.focusThermo(false);
        } else {
            this.clickItem(false);
        }
    }

    /** QR page: a switch is set, anything else changes between the code and its entries - if it has some */
    private clickQr(): void {
        const item = this.qrInfo ? this.items[this.selected] : undefined;
        if (item?.kind === 'switch') {
            this.send(`buttonPress2,${item.id},OnOff,${isOn(item) ? 0 : 1}`);
        } else if (this.qrInfo || this.items.length > 0) {
            this.showQr(!this.qrInfo);
        }
    }

    /**
     * @param info the entries, always from the first one on; false = the code
     */
    private showQr(info: boolean): void {
        this.keepPicture(0.2);
        this.qrInfo = info;
        this.ring = ringState();
    }

    /**
     * Every press is sent with its count, an indicator with its id, any other entry and always the main icon as
     * `bExit`. The adapter decides whether it only brightened, triggers an action or leaves: a page that follows is
     * shown in the page selection, otherwise the screensaver stays.
     */
    private pressSaver(second: boolean): void {
        const item = this.items[this.selected];
        if (item?.id && this.changing) {
            return;
        }
        this.flushRotation();
        // the last value that was set goes out before the press
        this.flushDial();
        this.pageExpected = LOAD_TIMEOUT;
        if (this.pressCount > 1) {
            this.pulse = 0;
            this.pulseColor = item ? accentColor(item) : COLORS.white;
        }
        this.options.recv(
            item?.id ? saverIndicatorEvent(item.id, this.pressCount, second) : saverExitEvent(this.pressCount),
        );
    }

    private clickItem(second: boolean): void {
        // in a list: nothing in the gap and for an entry that has not arrived yet
        const item = this.chosen;
        if (!item || this.changing) {
            return;
        }
        this.flushTemperature();
        // the resistance at the end of a list is gone
        this.roll.release();
        this.pulse = 0;
        this.pulseColor = accentColor(item);
        if (item.popup && (second || item.kind === 'shutter' || item.kind === 'timer' || item.kind === 'select')) {
            this.openPopup(item.popup, item);
            this.send(`pageOpenDetail,${item.popup},${item.id}`);
        } else if (second && item.kind === 'light') {
            this.openLamp(item, isOn(item));
            this.send(`pageOpenDetail,popupLight,${item.id}`);
        } else {
            this.send(`${second ? 'buttonPress3' : 'buttonPress2'},${item.id},button`);
        }
    }

    private doubleClick(): void {
        if (this.pick && this.overlay === 'none') {
            // the targets of the entry the selection stands on. The 300 ms start again: after switching only the
            // request for the target goes out
            if (this.showsSecondTarget) {
                this.second = !this.second;
                this.pushCount = 0;
                this.idle = 0;
                this.pick.rest = 0;
            }
            return;
        }
        if (this.changing) {
            return;
        }
        if (this.scene === 'saver') {
            this.pressSaver(true);
            return;
        }
        if (this.browse) {
            // a page change that was started belongs to the targets before
            this.second = !this.second;
            this.pushCount = 0;
            return;
        }
        if (this.isChart) {
            this.charts.click();
            return;
        }
        if (this.isAlarm) {
            this.alarm.double();
            return;
        }
        this.clickItem(true);
    }

    /** always exactly one level back */
    private longPress(): void {
        if (this.closing || (this.isDialog && this.changing)) {
            return;
        }
        if (this.overlay === 'light') {
            this.backLamp();
            return;
        }
        if (this.overlay === 'popup') {
            if (!this.popup?.back()) {
                this.closeDialog();
            }
            return;
        }
        if (this.overlay === 'note') {
            this.exitNote();
            return;
        }
        // on the screensaver a long press only brightens
        if (this.pick && this.scene === 'page' && this.change !== 'out' && !this.awaiting && !this.contentReady) {
            // it counts for the shown page: a local selection ends
            this.endPick(false);
        }
        if (
            this.scene !== 'page' ||
            (this.loading && (this.pick !== undefined || this.loadTime < LOAD_TIMEOUT)) ||
            this.change === 'out'
        ) {
            return;
        }
        if (this.isThermo && !this.browse && this.heatFocus && !this.direct) {
            this.focusThermo(false);
            return;
        }
        if (this.isMedia && !this.browse && this.deck.back(this.direct)) {
            // setting the volume -> selection -> unfocused -> page selection
            this.idle = 0;
            return;
        }
        if (this.browse) {
            this.toSaver();
            return;
        }
        if (this.isAlarm && (this.alarmNext || this.alarm.back())) {
            // the page behind the door is there already, or from the roller back to the input
            return;
        }
        if (this.qrInfo) {
            // entries -> code -> page selection
            this.showQr(false);
            return;
        }
        this.browse = true;
        this.heatFocus = false;
        this.deck.enter(this.direct);
        this.hint = 0;
        this.holdPos = this.page.view === 'list' ? this.roll.pos : this.ring.pos;
        this.ring = ringState(this.restPlace);
        this.listHome();
        this.charts.leave();
    }

    // ---- overlays ------------------------------------------------------------------------------------------------

    private openOverlay(overlay: KnobOverlay): void {
        if (this.overlay === 'none' || this.overlay === this.pagePopup) {
            this.savedRing = this.ring;
            this.ring = ringState();
            this.overlaySerial++;
        }
        this.overlay = overlay;
        this.pushCount = 0;
        this.textFade = 0;
        this.fade = 0;
        this.closing = false;
        this.open = 0;
        this.textPage = 0;
        this.textTime = 0;
        this.overlayTime = 0;
        this.clickWait = -1;
        this.idle = 0;
        this.cross = 0;
    }

    private closeOverlay(): void {
        if (this.overlay !== 'none' && !this.closing) {
            this.closing = true;
            // the timeout of the page starts again
            this.idle = 0;
        }
    }

    /** after `bExit` the adapter sends the card again */
    private leavePopup(): void {
        this.popupBack = true;
        this.closeOverlay();
    }

    /** the adapter shows something else: closed without `bExit` */
    private closePopup(): void {
        this.noteDue = undefined;
        if (this.overlay === 'note' || (this.isDialog && !this.pagePopup)) {
            this.closeOverlay();
        }
    }

    /** the overlay is gone, below it stands the scene or a popup page */
    private closeNow(): void {
        if (this.overlay === (this.pagePopup ?? 'none')) {
            return;
        }
        this.overlay = this.pagePopup ?? 'none';
        this.closing = false;
        this.open = this.pagePopup ? 1 : 0;
        this.ring = this.savedRing;
        this.contentSerial++;
        this.snapSerial++;
    }

    private tickOverlay(dt: number): void {
        const duration = this.overlay === 'news' ? 0.35 : this.closing ? 0.16 : 0.22;
        if (this.closing) {
            this.open -= dt / duration;
            if (this.open <= 0) {
                this.closeNow();
                this.lock = 0.3;
                return;
            }
        } else {
            this.open = Math.min(1, this.open + dt / duration);
        }
        this.textTime += dt;
        this.overlayTime += dt;
        this.textFade = Math.max(0, this.textFade - dt / 0.4);
        if (this.textPages > 1 && !this.closing) {
            const large = this.overlay === 'note' && this.note?.look === 'large';
            const pages = this.overlay === 'news' ? this.newsPages : this.notePages;
            const show = large ? MESSAGE_TIME : Math.max(4, 1 + (pages[this.textPage]?.length ?? 0) / 15);
            if (this.textTime > show) {
                this.showText((this.textPage + 1) % this.textPages);
            }
        }
        if (this.overlay === 'note' && !this.closing && this.note && this.note.seconds > 0) {
            this.noteLeft -= dt;
            if (this.noteLeft <= 0) {
                this.noteLeft = 0;
                this.exitNote();
            }
        }
    }

    /** the buttons of the message; without any there is one that closes it */
    get noteButtons(): readonly KnobNoteButton[] {
        return this.note?.buttons.length
            ? this.note.buttons
            : [{ text: this.text('close'), icon: '', color: COLORS.gray, number: 0 }];
    }

    private layoutNote(note: KnobNote): void {
        const { measure } = this.options;
        if (note.look === 'signal') {
            // shows no text
            this.notePages = [];
        } else if (note.look === 'large') {
            this.noteSections = messageSections(measure, note.text);
        } else {
            this.notePages = newsPages(measure, note.heading, note.text, noteFrame(note.look === 'icon'));
        }
    }

    /** sections of the shown text */
    get textPages(): number {
        if (this.overlay === 'news') {
            return this.newsPages.length;
        }
        if (this.overlay === 'note') {
            if (this.note?.look === 'signal') {
                return 1;
            }
            return this.note?.look === 'large' ? this.noteSections.length : this.notePages.length;
        }
        return 1;
    }

    private canTurnText(dir: 1 | -1): boolean {
        const to = this.textPage + dir;
        return to >= 0 && to < this.textPages;
    }

    private showText(page: number): void {
        if (this.overlay === 'note' && this.note?.look === 'large') {
            this.textSerial++;
            this.textFade = 1;
        }
        this.textPage = page;
        this.textTime = 0;
    }

    /** the fonts are loaded only now: the texts are wrapped again */
    relayout(): void {
        if (this.note) {
            this.layoutNote(this.note);
        }
        if (this.news) {
            this.newsPages = newsPages(this.options.measure, this.news.heading, this.news.text);
        }
        this.textPage = Math.min(this.textPage, Math.max(0, this.textPages - 1));
        this.contentSerial++;
    }

    // message

    private onDetail(args: readonly string[]): void {
        const id = args[0] ?? '';
        if (this.noteDue !== undefined) {
            const page = this.noteDue;
            this.noteDue = undefined;
            this.showNote(NOTE_PAGES[page](args), true);
        } else if (this.overlay === 'note' && !this.closing && id === this.note?.id) {
            this.showNote(NOTE_PAGES[notePage(this.note)](args), false);
        } else if ((this.overlay === 'light' || this.pagePopup === 'light') && id === this.lamp.id) {
            this.onLight(parseLight(args));
            this.seen = true;
        } else if (this.popup instanceof SelectPopup) {
            // its content comes with `entityUpdateDetail2`
        } else if ((this.overlay === 'popup' || this.pagePopup === 'popup') && id === this.popup?.id) {
            this.onPopup(args);
            this.seen = true;
        }
    }

    /**
     * Shows a message or its new content.
     *
     * @param note the message
     * @param fresh it is another one: a press that is on its way must not hit it, the right button is selected
     */
    private showNote(note: KnobNote, fresh: boolean): void {
        const before = fresh ? undefined : this.note;
        this.note = note;
        this.noteLeft = note.seconds;
        this.contentSerial++;
        if (this.overlay === 'note') {
            // the next message in the place of the one before, below it still stands the same picture
            this.closing = false;
        } else {
            this.closeNow();
            if (this.change === 'out') {
                this.finishOut();
            }
            this.openOverlay('note');
        }
        if (fresh) {
            this.lock = 0.5;
            this.overlayTime = 0;
        }
        if (note.text !== before?.text || note.heading !== before.heading || note.look !== before.look) {
            this.layoutNote(note);
            this.textPage = 0;
            this.textTime = 0;
            this.textFade = 0;
        }
        if (note.buttons.length !== before?.buttons.length) {
            this.ring = ringState(Math.max(0, note.buttons.length - 1));
        }
    }

    private clickNote(): void {
        const buttons = this.noteButtons;
        const button = buttons[clamp(ringSnap(this.ring), 0, buttons.length - 1)];
        if (button?.number) {
            this.send(`buttonPress2,${this.note?.id ?? ''},notifyAction,button${button.number}`);
            this.leavePopup();
        } else {
            this.exitNote();
        }
    }

    /** closes the message without an answer */
    private exitNote(): void {
        this.send(`buttonPress2,${notePage(this.note)},bExit`);
        this.leavePopup();
    }

    // headline

    private onNotify(args: readonly string[]): void {
        const news = parseNews(args);
        if (!news) {
            if (this.overlay === 'news') {
                this.closeOverlay();
            }
            this.newsDue = false;
            return;
        }
        const toSaver = this.change === 'out' && this.changeScene === 'saver';
        if (this.scene === 'page' && !toSaver) {
            // like the NSPanel: a headline belongs to the screensaver, the adapter sends it again there
            return;
        }
        this.news = news;
        // shown as soon as the screensaver stands
        this.newsDue = true;
    }

    private showNews(): void {
        if (!this.news) {
            return;
        }
        this.newsDue = false;
        this.newsPages = newsPages(this.options.measure, this.news.heading, this.news.text);
        const open = this.overlay === 'news' ? this.open : 0;
        this.openOverlay('news');
        this.open = open;
        this.lock = 0.35;
        this.contentSerial++;
    }

    // ---- popups: light, shutter, timer, fan, slider ------------------------------------------------------------------

    /** a popup of an entry gets the input */
    private get isDialog(): boolean {
        return this.overlay === 'light' || this.overlay === 'popup';
    }

    /** closes the popup; on a popup page the adapter decides which page follows, until then it stays */
    private closeDialog(): void {
        this.flushValues();
        this.send(`buttonPress2,${this.overlay === 'popup' && this.popup ? this.popup.name : 'popupLight'},bExit`);
        if (this.pagePopup) {
            this.leaving = LOAD_TIMEOUT;
            this.leftByHand = true;
        } else {
            this.leavePopup();
        }
    }

    /** the popup as it waits for the next turn: nothing focused, turning sets the value if there is one */
    private restDialog(): void {
        if (this.overlay === 'popup') {
            this.popup?.toRest();
        } else if (this.lamp.ready) {
            const rest = this.lamp.canDim ? 'brightness' : 'options';
            if (this.level !== rest) {
                this.setLevel(rest);
            }
        }
    }

    /** a popup without an answer closes by itself */
    private waitForContent(dt: number): void {
        this.lampWait += dt;
        if (this.lampWait > CONTENT_TIMEOUT && !this.pagePopup) {
            if (this.overlay === 'popup' && this.popup instanceof SelectPopup) {
                // no answer: said on the page below
                this.hint = 2;
                this.hintText = 'noAnswer';
            }
            this.closeDialog();
        }
    }

    private openPopup(name: KnobPopupName, item: PopupItem): void {
        this.flushValues();
        this.closeNow();
        this.newPopup(name, item);
        this.openOverlay('popup');
        this.lock = 0.35;
    }

    private newPopup(name: KnobPopupName, item: PopupItem): void {
        const { timerTotals, shutterMoves, timerWatch: watch, settings } = this;
        const host: PopupHost = {
            send: event => {
                this.slips.valueSent();
                this.send(`buttonPress2,${event}`);
            },
            value: event => this.sendValue(`buttonPress2,${event}`),
            toggle: event => this.sendSwitch(`buttonPress2,${event}`),
            flush: () => this.flushValues(),
            drop: () => {
                this.valueText = '';
            },
            close: () => this.closeDialog(),
            text: key => this.text(key),
            steps: dt => knobAcceleratedSteps(this.settings.acceleration, dt),
            wheel: () => this.wheelRule,
            direct: settings.mode === 'direct',
            asPage: this.pagePopup === 'popup',
            timerTotals,
            shutterMoves,
            timerWatch: watch,
            clock: () => this.time,
            measure: this.options.measure,
        };
        this.popup = createPopup(name, item, host);
        this.popupSerial = this.popup.serial;
        this.lampWait = 0;
    }

    /** `entityUpdateDetail2`: a part of the list of the selection popup; for a closed popup it is ignored */
    private onSelection(args: readonly string[]): void {
        const { popup } = this;
        if (this.overlay !== 'popup' || this.closing || !(popup instanceof SelectPopup) || args[0] !== popup.id) {
            return;
        }
        popup.receive(args);
        this.seen = true;
    }

    private onPopup(args: readonly string[]): void {
        const { popup } = this;
        if (!popup) {
            return;
        }
        const { ready, serial } = popup;
        popup.receive(args);
        if (!(popup instanceof TimerPopup)) {
            return;
        }
        if (ready && popup.serial !== serial) {
            // a press that is on its way must not hit the new button
            this.lock = Math.max(this.lock, 0.35);
        }
        // like the HMI (sleepValue=0 with every message): a running timer reports every second and so keeps what it
        // shows. Its end wakes nothing, afterwards the adapter is silent and the time runs out
        this.idle = 0;
    }

    private tickPopup(dt: number): void {
        const { popup } = this;
        if (!popup) {
            return;
        }
        if (popup.serial !== this.popupSerial) {
            this.popupSerial = popup.serial;
            this.crossSerial++;
            this.cross = 1;
        }
        this.cross = Math.max(0, this.cross - dt / 0.18);
        popup.tick(dt);
        if (this.closing) {
            return;
        }
        if (!popup.ready) {
            this.waitForContent(dt);
            return;
        }
        const { focusTimeout } = this.settings;
        if (!this.dimmed && focusTimeout > 0 && this.idle > focusTimeout) {
            popup.toBase();
        }
    }

    // popup pages: light or timer as a page, there is neither a page selection nor another page below it

    /**
     * The adapter shows a popup as a page.
     *
     * @param pageType its type, for `sleepReached` and `standby`
     * @param name name of the popup in the events
     * @param id of the entry
     * @param title its name
     */
    private openPopupPage(pageType: string, name: 'popupLight' | KnobPopupName, id: string, title: string): void {
        const kind = name === 'popupLight' ? 'light' : 'popup';
        const shown = kind === 'light' ? this.lamp.id : this.popup?.id;
        const starting = this.scene === 'start';
        this.noteDue = undefined;
        this.awaiting = false;
        this.leaving = 0;
        this.leftByHand = false;
        this.pageExpected = 0;
        if (!starting && this.pagePopup === kind && this.page.card === pageType && shown === id) {
            // back from a message: it still stands there
            this.closePopup();
            return;
        }
        if (!starting) {
            this.flushRotation();
            if (this.change === 'out') {
                this.finishOut();
            }
            this.keepPicture(0.3);
        }
        // the adapter is at the new page already
        this.dropValues();
        this.temperatureIn = -1;
        this.pagePopup = undefined;
        this.closeNow();
        this.nextPage = { ...EMPTY_PAGE, card: pageType, title };
        this.swapPage();
        this.pagePopup = kind;
        if (name === 'popupLight') {
            this.newLamp({ id, name: title, color: COLORS.white }, true);
        } else {
            this.newPopup(name, { id, name: title, icon: '' });
        }
        if (starting) {
            this.startTarget = 'page';
            return;
        }
        const { fade } = this;
        this.enterScene('page', false);
        this.fade = fade;
        this.showPagePopup();
    }

    /**
     * A popup the adapter opens is a page. The only other one is the popup of an indicator, its long press is handled by
     * the adapter: the number in front of the `?` of an id is the page an entry belongs to, here the screensaver.
     */
    private isPopupPage(name: 'popupLight' | KnobPopupName, id: string): boolean {
        return (name === 'popupLight' || name === 'popupTimer') && pageNumber(id) !== this.saverNumber;
    }

    /** nothing stands below a popup page: without an answer its content is requested again */
    private tickPagePopup(dt: number): void {
        const content = this.pagePopup === 'light' ? this.lamp : this.popup;
        if (!this.pagePopup || !content || content.ready) {
            this.askedFor = 0;
            return;
        }
        this.askedFor += dt;
        if (this.askedFor > CONTENT_TIMEOUT) {
            this.askedFor = 0;
            const name = this.pagePopup === 'popup' && this.popup ? this.popup.name : 'popupLight';
            this.send(`pageOpenDetail,${name},${content.id}`);
        }
    }

    private showPagePopup(): void {
        const { fade, pagePopup } = this;
        if (!pagePopup) {
            return;
        }
        this.openOverlay(pagePopup);
        this.open = 1;
        this.fade = fade;
        this.lock = 0.35;
        if (pagePopup === 'light') {
            this.setLevel(this.baseLevel);
        }
        this.cross = 0;
    }

    /** another page or the screensaver takes the place of a popup page */
    private leavePopupPage(scene: 'page' | 'saver'): void {
        const browse = scene === 'page' && (this.leftByHand || this.nextPage.view === 'notice');
        this.keepPicture(0.3);
        const { fade } = this;
        this.dropValues();
        this.pagePopup = undefined;
        this.leaving = 0;
        this.leftByHand = false;
        this.closeNow();
        if (scene === 'page') {
            this.swapPage();
        }
        this.enterScene(scene, browse);
        this.fade = fade;
    }

    // ---- light popup ---------------------------------------------------------------------------------------------

    /** the level the popup starts with and the focus timeout goes back to */
    private get baseLevel(): LampLevel {
        return this.direct || !this.lamp.canDim ? 'options' : 'brightness';
    }

    /** shows at once what the ring knows, the rest comes with `entityUpdateDetail` */
    private openLamp(item: Pick<KnobItem, 'id' | 'name' | 'color'>, on: boolean): void {
        this.flushValues();
        this.closeNow();
        this.newLamp(item, on);
        this.openOverlay('light');
        this.lock = 0.35;
        this.setLevel(this.direct ? 'options' : 'brightness');
        this.cross = 0;
    }

    private newLamp(item: Pick<KnobItem, 'id' | 'name' | 'color'>, on: boolean): void {
        this.lamp = newLamp(item, on);
        for (const f of [this.fBright, this.fWhite, this.fSat]) {
            f.on = false;
        }
        this.lampWait = 0;
        this.heldDetail = undefined;
        this.lampRest = 9;
        this.lampShown = on ? 1 : 0;
    }

    /**
     * Some adapters report the old value once more before they take a new one. After an own change only what is shown
     * here counts for a while, then the last report.
     */
    private onLight(detail: KnobLightDetail): void {
        // below a message the ring belongs to its buttons, the content waits as well
        if ((this.lamp.ready && this.lampRest < OWN_VALUE_TIME) || this.overlay === 'note') {
            this.heldDetail = detail;
        } else {
            this.heldDetail = undefined;
            this.readLamp(detail);
        }
    }

    private readLamp(detail: KnobLightDetail): void {
        const l = this.lamp;
        const first = !l.ready;
        l.canSwitch = detail.on !== undefined;
        l.canDim = detail.brightness !== undefined;
        l.canWhite = detail.white !== undefined;
        l.canColor = detail.tint;
        if (detail.color) {
            l.shown = detail.color;
            l.own = false;
        }
        l.on = detail.on ?? true;
        if (detail.brightness !== undefined) {
            if (detail.brightness < 1) {
                l.on = l.on && !l.canSwitch;
            } else {
                l.value = detail.brightness;
                l.keep = detail.brightness;
            }
        }
        l.warm = detail.white ?? l.warm;
        followReport(this.fBright, l.value);
        followReport(this.fWhite, l.warm);
        if (this.level !== 'adjust') {
            const { hue, saturation } = hueOf(l.shown);
            l.hue = hue;
            l.saturation = saturation;
            l.colored = l.canColor && !(l.canWhite && saturation < 0.5);
            if (l.colored) {
                l.kept = { hue, saturation };
                l.whiteOwn = false;
            }
        }
        l.ready = true;
        if (first) {
            this.lampShown = this.lampPart;
            if (this.level !== this.baseLevel) {
                this.setLevel(this.baseLevel);
                this.cross = 0;
            } else {
                this.buildOptions();
            }
        } else if (this.level === 'options') {
            this.buildOptions();
        }
    }

    /** brightness 0-1 as it is drawn */
    private get lampPart(): number {
        const l = this.lamp;
        return l.on ? (l.canDim ? followPos(this.fBright, l.value) / 100 : 1) : 0;
    }

    /**
     * The display follows the wheel (`follow.ts`). With the turn acceleration (`knobCfg` field 6 above 0) a step is a
     * level and the display stands on the value.
     */
    private get wheelRule(): boolean {
        return this.settings.acceleration <= 0;
    }

    private setLevel(level: LampLevel): void {
        this.crossSerial++;
        this.cross = 1;
        this.level = level;
        this.levelTime = 0;
        if (level === 'options') {
            this.lampOptions = [];
            this.buildOptions();
        }
    }

    private buildOptions(): void {
        const l = this.lamp;
        const options: LampOption[] = [];
        if (this.direct && l.canDim) {
            options.push('brightness');
        }
        if (l.canSwitch) {
            options.push('power');
        }
        if (l.canWhite) {
            options.push('white');
        }
        if (l.canColor) {
            options.push('color');
        }
        options.push('close');
        if (options.join() !== this.lampOptions.join()) {
            this.lampOptions = options;
            this.ring = ringState();
        }
    }

    /** the option at the top */
    get lampOption(): LampOption {
        return this.lampOptions[ringSelected(this.ring, Math.max(1, this.lampOptions.length))] ?? 'close';
    }

    private turnLamp(dir: 1 | -1, dt: number): void {
        const l = this.lamp;
        if (!l.ready) {
            return;
        }
        this.levelTime = 0;
        if (this.level === 'options') {
            ringStep(this.ring, this.lampParam(), dir, dt);
            return;
        }
        // fast turning takes bigger steps, as far as the user wants it
        const step = dir * knobAcceleratedSteps(this.settings.acceleration, dt);
        const wheel = this.wheelRule;
        if (this.level === 'brightness') {
            this.turnBrightness(dir, step);
        } else {
            if (this.adjust === 'white') {
                // the ring takes 270 degrees for cold to warm
                const was = l.own && l.whiteOwn && !l.colored ? Math.round(l.warm) : -1;
                if (wheel) {
                    l.warm = followTurn(this.fWhite, dir, l.warm, 0, 100, FOLLOW_SPAN.arc, 1);
                } else {
                    this.fWhite.on = false;
                    l.warm = clamp(l.warm + step, 0, 100);
                }
                l.colored = false;
                l.own = true;
                l.whiteOwn = true;
                if (!wheel || Math.round(l.warm) !== was) {
                    this.sendValue(`buttonPress2,${l.id},colorTempSlider,${Math.round(l.warm)}`);
                }
            } else if (this.adjust === 'hue') {
                // one turn of the knob is once through all colors, the circle turns exactly with it
                this.hueTarget += 6 * step;
                l.hue = ((this.hueTarget % 360) + 360) % 360;
                l.own = true;
                l.kept = { hue: l.hue, saturation: l.saturation };
                this.sendValue(`buttonPress2,${l.id},colorWheel,${colorWheelValue(l.hue, l.saturation)}`);
            } else {
                const was = l.own ? l.saturation : -1;
                l.own = true;
                if (wheel) {
                    l.saturation = followTurn(this.fSat, dir, l.saturation, 0, 1, FOLLOW_SPAN.arc, 0.01);
                } else {
                    this.fSat.on = false;
                    l.saturation = clamp(l.saturation + step / 100, 0, 1);
                }
                l.kept = { hue: l.hue, saturation: l.saturation };
                if (!wheel || l.saturation !== was) {
                    this.sendValue(`buttonPress2,${l.id},colorWheel,${colorWheelValue(l.hue, l.saturation)}`);
                }
            }
            if (!l.on) {
                this.switchLamp(true);
            }
        }
        this.lampRest = 0;
    }

    private turnBrightness(dir: 1 | -1, step: number): void {
        const l = this.lamp;
        if (!l.on) {
            // turning up switches on at 1 %: first the value, then the switch, or it would flash with the old one
            if (step > 0) {
                l.on = true;
                l.value = 1;
                this.fBright.on = false;
                this.sendValue(`buttonPress2,${l.id},brightnessSlider,1`);
                this.sendSwitch(`buttonPress2,${l.id},OnOff,1`);
            }
            return;
        }
        if (this.wheelRule) {
            // the ring takes 270 degrees for 0 to 100 %, below 1 % the lamp is off
            const low = l.canSwitch ? 0 : 1;
            const value = Math.round(followTurn(this.fBright, dir, l.value, low, 100, FOLLOW_SPAN.arc, 1));
            if (value < 1) {
                l.on = false;
                this.fBright.on = false;
                this.valueText = '';
                this.sendSwitch(`buttonPress2,${l.id},OnOff,0`);
            } else if (value !== l.value) {
                l.value = value;
                this.sendValue(`buttonPress2,${l.id},brightnessSlider,${l.value}`);
            }
            return;
        }
        this.fBright.on = false;
        const value = l.value + step;
        if (value >= 1) {
            l.value = Math.min(100, value);
            this.sendValue(`buttonPress2,${l.id},brightnessSlider,${l.value}`);
        } else if (l.canSwitch) {
            l.on = false;
            this.valueText = '';
            this.sendSwitch(`buttonPress2,${l.id},OnOff,0`);
        }
    }

    private switchLamp(on: boolean): void {
        const l = this.lamp;
        if (on === l.on || !l.canSwitch) {
            return;
        }
        l.on = on;
        if (on) {
            l.value = l.keep;
        } else {
            this.valueText = '';
        }
        this.sendSwitch(`buttonPress2,${l.id},OnOff,${on ? 1 : 0}`);
        this.lampRest = 0;
    }

    private clickLamp(): void {
        const l = this.lamp;
        if (!l.ready) {
            return;
        }
        if (this.level === 'brightness') {
            this.setLevel('options');
            return;
        }
        if (this.level === 'adjust') {
            if (this.adjust === 'hue') {
                this.adjust = 'saturation';
                this.saturationShown = followPos(this.fSat, l.saturation);
                this.setLevel('adjust');
            } else {
                this.setLevel('options');
            }
            return;
        }
        switch (this.lampOption) {
            case 'brightness':
                this.setLevel('brightness');
                break;
            case 'power': {
                this.switchLamp(!l.on);
                // press, press: switches and is back at the brightness
                if (this.levelTime < 0.6 && this.baseLevel === 'brightness') {
                    this.setLevel('brightness');
                } else {
                    this.levelTime = 1;
                }
                break;
            }
            case 'white':
                this.adjust = 'white';
                l.colored = false;
                l.own = true;
                l.whiteOwn = true;
                this.whiteShown = followPos(this.fWhite, l.warm) / 100;
                this.lampRest = 0;
                this.setLevel('adjust');
                break;
            case 'color':
                this.adjust = 'hue';
                if (!l.colored && l.kept) {
                    // back from the tone of white: the color that was shown last
                    l.hue = l.kept.hue;
                    l.saturation = l.kept.saturation;
                } else if (!l.colored || l.saturation < 0.1) {
                    l.saturation = 1;
                }
                l.colored = true;
                l.own = true;
                l.whiteOwn = false;
                l.hue = (6 * Math.round(l.hue / 6)) % 360;
                this.hueTarget = l.hue;
                this.hueShown = l.hue;
                this.lampRest = 0;
                this.setLevel('adjust');
                break;
            default:
                this.closeDialog();
                break;
        }
    }

    private backLamp(): void {
        if (this.level === 'adjust') {
            this.setLevel('options');
        } else if (this.level === this.baseLevel) {
            this.closeDialog();
        } else {
            this.setLevel(this.baseLevel);
        }
    }

    private tickLamp(dt: number): void {
        const l = this.lamp;
        this.lampRest += dt;
        if (this.heldDetail && this.lampRest >= OWN_VALUE_TIME && !this.valueText && !this.switchText) {
            this.onLight(this.heldDetail);
        }
        if (this.lampRest > 1 && l.on) {
            // the last brightness is one that stood for a moment
            l.keep = l.value;
        }
        this.levelTime += dt;
        this.cross = Math.max(0, this.cross - dt / 0.18);
        const near = (from: number, to: number, tau: number, end: number): number => {
            const v = from + (to - from) * (1 - Math.exp(-dt / tau));
            return Math.abs(v - to) < end ? to : v;
        };
        this.lampShown = near(this.lampShown, this.lampPart, 0.045, 0.002);
        for (const f of [this.fBright, this.fWhite, this.fSat]) {
            followRest(f, dt);
        }
        this.whiteShown = near(this.whiteShown, followPos(this.fWhite, l.warm) / 100, 0.045, 0.002);
        this.saturationShown = near(this.saturationShown, followPos(this.fSat, l.saturation), 0.045, 0.002);
        this.hueShown = near(this.hueShown, this.hueTarget, 0.03, 0.2);
        if (this.closing) {
            return;
        }
        const { focusTimeout } = this.settings;
        if (!this.dimmed && l.ready && this.level !== this.baseLevel && focusTimeout > 0 && this.idle > focusTimeout) {
            this.setLevel(this.baseLevel);
        }
        if (!l.ready) {
            this.waitForContent(dt);
        }
    }

    // values: at once, then at most every 250 ms, the last one always

    private sendValue(event: string): void {
        this.valueText = event;
    }

    private sendSwitch(event: string): void {
        this.switchText = event;
        this.switchIn = this.valueGap > VALUE_INTERVAL - SWITCH_DELAY || this.valueText !== '' ? SWITCH_DELAY : 0;
    }

    private tickSend(dt: number): void {
        this.valueGap = Math.max(0, this.valueGap - dt);
        if (this.valueText !== '') {
            if (this.valueGap <= 0) {
                this.slips.valueSent();
                this.send(this.valueText);
                this.valueText = '';
                this.valueGap = VALUE_INTERVAL;
            }
        } else if (this.switchText !== '') {
            this.switchIn -= dt;
            if (this.switchIn <= 0) {
                this.slips.valueSent();
                this.send(this.switchText);
                this.switchText = '';
            }
        }
    }

    private flushValues(): void {
        this.popup?.flush();
        for (const event of [this.valueText, this.switchText]) {
            if (event !== '') {
                this.send(event);
            }
        }
        this.valueText = '';
        this.switchText = '';
    }

    private dropValues(): void {
        this.popup?.drop();
        this.valueText = '';
        this.switchText = '';
    }

    // ---- media page ----------------------------------------------------------------------------------------------

    /** turning sets the volume: the scale follows the wheel, with the acceleration 1 a step and faster; the first value at once */
    private turnVolume(dir: 1 | -1, dt: number): void {
        if (this.changing) {
            return;
        }
        const steps = this.wheelRule ? 0 : knobAcceleratedSteps(this.settings.acceleration, dt);
        const volume = this.deck.turn(dir, steps);
        if (volume !== undefined) {
            this.sendValue(`buttonPress2,${this.mediaId},${KNOB_MEDIA_ACTIONS.volume},${volume}`);
        }
    }

    private get mediaId(): string {
        return this.page.media.id || KNOB_MEDIA_ID;
    }

    private clickMedia(): void {
        const d = this.deck;
        if (d.adjusting) {
            // done, back to the selection
            d.back(this.direct);
            return;
        }
        if (!d.selecting) {
            // always with the rest position at the top
            d.selecting = true;
            d.volumeOpen = 0;
            this.ring = ringState();
            this.idle = 0;
            return;
        }
        const chosen = this.mediaOptions[this.selected];
        if (!chosen) {
            return;
        }
        this.pulse = 0;
        this.pulseColor = chosen.color;
        const { option } = chosen;
        switch (option.kind) {
            case 'pause':
                // the other state is shown at once
                d.togglePlay();
                this.send(`buttonPress2,${this.mediaId},${KNOB_MEDIA_ACTIONS.pause}`);
                return;
            case 'next':
            case 'previous':
            case 'shuffle':
            case 'off':
                this.send(`buttonPress2,${this.mediaId},${KNOB_MEDIA_ACTIONS[option.kind]}`);
                return;
            case 'volume':
                d.adjust();
                return;
            case 'item': {
                // a place of the toolbar: by its type
                const { item } = option;
                if (item.action === 'button') {
                    this.send(`buttonPress2,${item.id},button`);
                } else {
                    this.openPopup(item.action, {
                        id: item.id,
                        name: cleanText(item.name),
                        icon: cleanText(item.icon),
                    });
                    this.send(`pageOpenDetail,${item.action},${item.id}`);
                }
            }
        }
    }

    private tickMedia(dt: number): void {
        const { focusTimeout } = this.settings;
        const shown = this.isMedia;
        const { ring } = this;
        const home = this.deck.tick(dt, {
            page: this.page.view === 'media',
            shown,
            browse: this.browse,
            direct: this.direct,
            still: this.overlay === 'none' && ring.speed === 0 && ring.settling && ring.pos === ring.target,
            timeout: this.overlay === 'none' && !this.dimmed && focusTimeout > 0 && this.idle > focusTimeout,
            damped: this.enter >= 1,
        });
        if (home && this.ring.target !== 0) {
            this.ringHome();
        }
    }

    // ---- thermostat ----------------------------------------------------------------------------------------------

    /** a value as part of the scale, 0-1 */
    heatPart(value: number): number {
        const { low, high } = this.page.heat;
        return clamp((value - low) / (high - low), 0, 1);
    }

    private turnTemperature(dir: 1 | -1): void {
        const { step, low, high, off } = this.page.heat;
        if (off || this.changing) {
            return;
        }
        if (this.wheelRule) {
            // the arc takes 252 degrees for the whole range, the grid is the step
            const to = Math.round(followTurn(this.fTemp, dir, this.heatSet, low, high, FOLLOW_SPAN.heat, step));
            if (to === this.heatSet) {
                return;
            }
            this.heatSet = to;
        } else {
            // a step is a level: onto the grid of the steps, odd values vanish
            this.fTemp.on = false;
            const next =
                dir > 0 ? (Math.floor(this.heatSet / step) + 1) * step : (Math.ceil(this.heatSet / step) - 1) * step;
            this.heatSet = clamp(next, low, high);
        }
        this.heatOwn = OWN_VALUE_TIME;
        this.heatGot = false;
        this.temperatureIn = TEMPERATURE_DELAY;
    }

    private flushTemperature(): void {
        if (this.temperatureIn >= 0) {
            this.temperatureIn = -1;
            this.heatOwn = OWN_VALUE_TIME;
            this.slips.valueSent();
            this.send(`buttonPress2,${this.page.heat.id},tempUpd,${this.heatSet}`);
        }
    }

    private focusThermo(on: boolean): void {
        if (on && !this.items.length) {
            return;
        }
        this.heatFocus = on;
        this.idle = 0;
        this.ring = ringState(this.selected);
    }

    private tickThermo(dt: number): void {
        if (this.temperatureIn >= 0) {
            this.temperatureIn -= dt;
            if (this.temperatureIn <= 0) {
                this.temperatureIn = 0;
                this.flushTemperature();
            }
        }
        if (this.heatOwn > 0) {
            this.heatOwn -= dt;
            // what the adapter sent last counts again; without any answer the own value stays
            if (this.heatOwn <= 0 && this.isThermo && this.heatGot) {
                this.heatSet = this.page.heat.set;
                followReport(this.fTemp, this.heatSet);
            }
        }
        followRest(this.fTemp, dt);
        const part = this.page.heat.off ? 0 : this.heatPart(followPos(this.fTemp, this.heatSet));
        if (!this.isThermo) {
            this.heatFocus = false;
            this.heatFade = 0;
            this.heatShown = part;
            return;
        }
        const { focusTimeout } = this.settings;
        if (this.browse) {
            this.heatFocus = false;
        } else if (
            !this.dimmed &&
            this.heatFocus !== this.direct &&
            focusTimeout > 0 &&
            this.idle > focusTimeout &&
            this.overlay === 'none'
        ) {
            this.focusThermo(this.direct);
        }
        this.heatFade = clamp(this.heatFade + (this.heatFocus ? dt : -dt) / 0.2, 0, 1);
        const shown = this.heatShown + (part - this.heatShown) * (1 - Math.exp(-dt / 0.045));
        this.heatShown = Math.abs(shown - part) < 0.002 ? part : shown;
    }
}
