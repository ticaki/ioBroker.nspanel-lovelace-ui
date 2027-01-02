/**
 * Popups of shutter, timer, fan and slider (interface document 4.10): what their messages say, what turning and
 * pressing does and which events that gives. Like the {@link KnobEngine}, which owns the popup that is open, without
 * DOM and clock. The light popup has its own code in the engine.
 *
 * Every popup has up to three levels: `value` (turning sets it, missing where a motor or nothing hangs on it),
 * `options` (turning selects, a click triggers) and `adjust` (one value is set and confirmed).
 */
import { knobCoverKind, type KnobCoverKind, type KnobText } from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import { field, toNumber } from '../protocol/split';
import { COLORS, hex, type RGB } from './colors';
import { type Follow, FOLLOW_SPAN, followPos, followReport, followRest, followTurn, newFollow } from './follow';
import { ListRoll, listField } from './list';
import { ListStore } from './listStore';
import { cleanText, parseSelection } from './messages';
import {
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
} from './motion';
import { ringBack } from './slip';
import { listName, type TextMeasure } from './text';

/** the names of the protocol */
export type KnobPopupName = 'popupShutter' | 'popupShutter2' | 'popupTimer' | 'popupFan' | 'popupSlider' | 'popupInSel';

const POPUP_NAMES: readonly KnobPopupName[] = [
    'popupShutter',
    'popupShutter2',
    'popupTimer',
    'popupFan',
    'popupSlider',
    'popupInSel',
];

export function isKnobPopupName(name: string): name is KnobPopupName {
    return POPUP_NAMES.some(n => n === name);
}

export type PopupLevel = 'value' | 'options' | 'adjust';

/** an option of the ring at the top */
export interface PopupOption {
    /** the same option keeps its key as long as the popup is open */
    key: string;
    /** character of the icon font or name of the icon */
    icon: string;
    text: string;
    color: RGB;
    /** `false` = it is only still there because it stands at the top, a click does nothing */
    enabled: boolean;
}

/** what a popup needs from the engine */
export interface PopupHost {
    /** sends at once, without `event,` and `buttonPress2,` */
    send: (event: string) => void;
    /** sends a value: at once, then at most every 250 ms, the last one always */
    value: (event: string) => void;
    /** sends a switch 200 ms after the last value */
    toggle: (event: string) => void;
    /** sends everything that waits */
    flush: () => void;
    /** drops a value that waits */
    drop: () => void;
    /** closes the popup */
    close: () => void;
    text: (key: KnobText) => string;
    /**
     * How many steps of a value a step of the encoder is (`knobCfg` field 6), 1 without acceleration. Only for values,
     * never for a selection.
     */
    steps: (dt: number) => number;
    /**
     * The display follows the wheel (`follow.ts`): the turn acceleration is off. Otherwise a step is a level, more by
     * {@link steps}.
     */
    wheel: () => boolean;
    /** "select at once": turning selects from the start */
    readonly direct: boolean;
    /** the popup is a page of its own, it stays when a timer is confirmed */
    readonly asPage: boolean;
    /** total time in seconds of the timer that was started here, by its id; like the firmware only the last one */
    readonly timerTotals: Map<string, number>;
    /** where the shutter was and how many seconds ago it moved, by its id; like the firmware only the last one */
    readonly shutterMoves: Map<string, ShutterMove>;
    /** what the last timer reported, it tells a countdown from a stopwatch and an alarm */
    readonly timerWatch: TimerWatch;
    /** the time of day as the adapter sent it */
    readonly clock: () => string;
    /** widths of texts: a name that is too long scrolls */
    readonly measure: TextMeasure;
}

/** the entry a popup belongs to */
export interface PopupItem {
    id: string;
    name: string;
    /** as it was sent, without a font suffix */
    icon: string;
}

export interface ShutterMove {
    /** the position as it came, -1 = none */
    position: number;
    /** seconds since the position changed */
    age: number;
}

/** the last timer that reported, it outlives its popup */
export interface TimerWatch {
    id: string;
    /** seconds that were left, -1 = nothing yet */
    left: number;
    /** how often in a row less time was left, 2 is enough */
    down: number;
    /** the end that is shown in minutes of the day, -1 = none */
    end: number;
}

export function timerWatch(): TimerWatch {
    return { id: '', left: -1, down: 0, end: -1 };
}

/** a time of day `HH:MM` in minutes, -1 = none or not readable as 24 hours (like `12:30 PM`) */
export function clockMinutes(clock: string): number {
    const match = /^\s*(\d{1,2}):\s*(\d{1,2})$/.exec(clock);
    const hours = Number(match?.[1] ?? -1);
    const minutes = Number(match?.[2] ?? -1);
    return hours < 0 || hours > 23 || minutes > 59 ? -1 : hours * 60 + minutes;
}

/** own changes win over values of the adapter this long */
const OWN_VALUE_TIME = 2.5;
/** a shutter drives as long as its position changed within this time */
export const DRIVE_TIME = 3;
/** age of a position nobody saw changing */
const STANDS = 9;
/** a target that is not confirmed is dropped after this time */
const DISCARD_TIME = 10;
/** the time of a timer is sent this long after the last step */
const TIMER_DELAY = 0.5;
/** a second press within this time after switching goes back to the value */
const HASTE = 0.6;
const CLOSE = 'close';

/** the fields by the numbers of the interface document: 1 is the id */
class Detail {
    constructor(private readonly args: readonly string[]) {}
    text(n: number): string {
        return field(this.args, n - 1);
    }
    clean(n: number): string {
        return cleanText(this.text(n));
    }
    /** undefined for an empty field and for everything that is no number, like `disable` */
    number(n: number): number | undefined {
        const text = this.text(n);
        return text !== '' && Number.isFinite(Number(text)) ? Number(text) : undefined;
    }
    /** position in percent */
    percent(n: number): number | undefined {
        const value = this.number(n);
        return value === undefined ? undefined : clamp(Math.round(value), 0, 100);
    }
    color(n: number, fallback: RGB): RGB {
        return /^\d+$/.test(this.text(n)) ? color565ToRgb(toNumber(this.text(n), 0)) : fallback;
    }
    enabled(n: number): boolean {
        return this.text(n) === 'enable';
    }
}

/** a value on its way to where it is drawn */
function near(from: number, to: number, dt: number, tau = 0.05): number {
    const v = from + (to - from) * (1 - Math.exp(-dt / tau));
    return Math.abs(v - to) < 0.002 ? to : v;
}

export abstract class KnobPopup {
    abstract readonly name: KnobPopupName;
    /** name of the shown state */
    abstract readonly kind: 'shutter' | 'timer' | 'fan' | 'slider' | 'select';
    level: PopupLevel = 'options';
    ring: RingState = ringState();
    options: readonly PopupOption[] = [];
    /** the content has arrived */
    ready = false;
    /** counts everything that changes what a press does: levels, other options */
    serial = 0;
    /** the option the order starts with, {@link CLOSE} stands in front of it */
    private origin = '';
    /** seconds since the last step or press */
    protected rest = 9;
    /** own values still count this long */
    private own = 0;
    private held: readonly string[] | undefined;

    readonly id: string;
    readonly title: string;

    constructor(
        item: PopupItem,
        protected readonly host: PopupHost,
    ) {
        this.id = item.id;
        this.title = item.name;
    }

    // ---- what differs --------------------------------------------------------------------------------------------

    /** reads the content */
    protected abstract read(f: Detail): void;
    /**
     * All options in their fixed order without "close". One that is locked now has `enabled: false`: it is only shown
     * while it stands at the top.
     */
    protected abstract list(): PopupOption[];
    /** the option a press hits without turning */
    protected abstract first(options: readonly PopupOption[]): string;
    protected abstract choose(key: string): void;
    /** part of {@link signature} */
    protected abstract state(): readonly (string | number | boolean | undefined)[];
    /** turning sets a value */
    get hasValue(): boolean {
        return false;
    }
    protected get hasClose(): boolean {
        return true;
    }
    /**
     * One step of the value.
     *
     * @param _dir direction
     * @param _wheel the display follows the wheel; otherwise a step is a level
     */
    protected turnValue(_dir: 1 | -1, _wheel: boolean): void {}
    protected turnAdjust(_dir: 1 | -1, _wheel: boolean): void {}
    /**
     * Fast turning: several steps, each one through the rule of a single step - stops and grids stay.
     *
     * @param dir direction
     * @param many steps of the value
     */
    protected turnValues(dir: 1 | -1, many: number): void {
        for (let i = 0; i < many; i++) {
            this.turnValue(dir, false);
        }
    }
    /** a click in the level `adjust` */
    protected confirm(): void {
        this.setLevel('options');
    }
    protected animate(_dt: number): void {}
    /** sends what waits for its delay */
    flush(): void {}
    /** drops what waits for its delay, the adapter is somewhere else */
    drop(): void {}
    /** a step on a dark page changes something, otherwise it only wakes */
    get turnsInDark(): boolean {
        return this.hasValue;
    }

    // ---- information ---------------------------------------------------------------------------------------------

    get baseLevel(): PopupLevel {
        return this.hasValue && !this.host.direct ? 'value' : 'options';
    }

    /** the option at the top */
    get option(): PopupOption | undefined {
        return this.options[ringSelected(this.ring, Math.max(1, this.options.length))];
    }

    /** from three options on in a circle, with two the same one would be there twice */
    private get param(): RingParam {
        return ringParam(this.options.length > 2 ? undefined : this.options.length - 1);
    }

    get signature(): string {
        const r = (v: number): number => Math.round(v * 1000);
        const options = this.options.map(
            o => `${o.key}${o.icon}${o.text}${o.enabled}${o.color.r},${o.color.g},${o.color.b}`,
        );
        return [this.ready, this.level, r(this.ring.pos), r(this.ring.speed), ...options, ...this.state()].join('|');
    }

    // ---- content -------------------------------------------------------------------------------------------------

    /**
     * New content of the adapter. Some adapters report the old value once more before they take a new one: after an own
     * change the last report counts only later.
     *
     * @param args fields behind `entityUpdateDetail`
     */
    receive(args: readonly string[]): void {
        if (this.ready && this.own > 0) {
            this.held = args;
            return;
        }
        this.held = undefined;
        const first = !this.ready;
        this.read(new Detail(args));
        this.ready = true;
        if (first) {
            this.setLevel(this.baseLevel);
        } else if (this.level === 'value' && !this.hasValue) {
            this.setLevel('options');
        } else {
            this.build(false);
        }
    }

    /** the value was changed here */
    protected touch(): void {
        this.own = OWN_VALUE_TIME;
    }

    /** the next report counts at once */
    protected trust(): void {
        this.own = 0;
    }

    /**
     * Puts the options together. The order is fixed, only where it starts depends on what is selected first.
     *
     * @param fresh start with the option a press should hit, otherwise the one at the top stays there
     */
    protected build(fresh: boolean): void {
        const before = this.option;
        const all = this.list();
        if (fresh || !this.ready || this.origin === '') {
            this.origin = this.first(all.filter(o => o.enabled));
        }
        const top = fresh ? this.origin : (before?.key ?? this.origin);
        // what was just used and is locked now stays at its place, so nothing else moves under the finger
        const shown = (o: PopupOption): boolean => o.enabled || (!fresh && o.key === before?.key);
        const there = all.filter(shown).map(o => (o.icon === '' && before ? { ...o, icon: before.icon } : o));
        // the place of the first one, also when it is gone: "close" stays between the same neighbors
        const start = all
            .slice(
                0,
                Math.max(
                    0,
                    all.findIndex(o => o.key === this.origin),
                ),
            )
            .filter(shown).length;
        const options = [...there.slice(start), ...there.slice(0, start)];
        if (this.hasClose || options.length === 0) {
            const close: PopupOption = {
                key: CLOSE,
                icon: 'close',
                text: this.host.text('close'),
                color: COLORS.gray,
                enabled: true,
            };
            // one place counterclockwise of the first one; in a list with two ends that is in front of it
            if (options.length === 1) {
                options.unshift(close);
            } else {
                options.push(close);
            }
        }
        const same = options.map(o => o.key).join('|') === this.options.map(o => o.key).join('|');
        this.options = options;
        if (fresh || !same) {
            const at = options.findIndex(o => o.key === top);
            this.ring = ringState(Math.max(0, at));
        }
    }

    /**
     * The selection runs to an option by itself, on the shorter way. Nothing happens if it is missing, locked or
     * already at the top.
     */
    protected jumpTo(key: string): void {
        const n = this.options.length;
        const at = ringSelected(this.ring, Math.max(1, n));
        const to = this.options.findIndex((o, i) => o.key === key && o.enabled && i !== at);
        if (to < 0) {
            return;
        }
        let way = to - at;
        if (n > 2) {
            const half = Math.floor(n / 2);
            way = way > half ? way - n : way < -half ? way + n : way;
        }
        this.ring.target = ringSnap(this.ring) + way;
        this.ring.settling = true;
    }

    // ---- operation -----------------------------------------------------------------------------------------------

    protected setLevel(level: PopupLevel, fresh = true): void {
        this.level = level;
        this.serial++;
        this.build(fresh && level !== 'adjust');
    }

    /** nothing focused, as the popup stands while nobody is there */
    toRest(): void {
        const level = this.hasValue ? 'value' : 'options';
        if (this.level !== level || level === 'options') {
            this.setLevel(level);
        }
    }

    /** the focus timeout is over */
    toBase(): void {
        if (this.level !== this.baseLevel) {
            this.setLevel(this.baseLevel);
        }
    }

    turn(dir: 1 | -1, dt: number): void {
        if (!this.ready) {
            return;
        }
        this.rest = 0;
        const wheel = this.host.wheel();
        if (this.level === 'value') {
            if (wheel) {
                this.turnValue(dir, true);
            } else {
                this.turnValues(dir, this.host.steps(dt));
            }
        } else if (this.level === 'adjust') {
            for (let i = 0, many = wheel ? 1 : this.host.steps(dt); i < many; i++) {
                this.turnAdjust(dir, wheel);
            }
        } else if (this.options.length > 1) {
            ringStep(this.ring, this.param, dir, dt);
        }
    }

    click(): void {
        if (!this.ready) {
            return;
        }
        if (this.level === 'value') {
            this.setLevel('options');
        } else if (this.level === 'adjust') {
            this.confirm();
        } else {
            const { option } = this;
            if (option?.key === CLOSE) {
                this.host.close();
            } else if (option?.enabled) {
                this.choose(option.key);
            }
        }
        this.rest = 0;
    }

    /** everything turning changes, see `slip.ts` */
    stand(): () => void {
        const ring = { ...this.ring };
        const values = this.standValues();
        return () => {
            this.ring = ringBack(this.ring, ring, this.options.length > 2 ? this.options.length : 0);
            values();
        };
    }

    /** the values of {@link stand} */
    protected standValues(): () => void {
        return () => {};
    }

    /** one level back, false = it was the first one */
    back(): boolean {
        if (this.level === 'adjust') {
            this.discard();
            return true;
        }
        if (this.ready && this.level !== this.baseLevel) {
            this.setLevel(this.baseLevel);
            return true;
        }
        return false;
    }

    /** leaves the level `adjust` without doing anything */
    protected discard(): void {
        this.setLevel('options', false);
    }

    tick(dt: number): void {
        this.rest += dt;
        ringTick(this.ring, this.param, dt);
        if (this.options.length > 2) {
            ringWrap(this.ring, this.options.length);
        }
        if (this.own > 0) {
            this.own -= dt;
            if (this.own <= 0 && this.held) {
                this.receive(this.held);
            }
        }
        this.animate(dt);
    }
}

// ---------------------------------------------------------------------------------------------------------------
// shutter

/** buttons in the fixed order of the ring */
const SHUTTER_EVENTS: Readonly<Record<string, string>> = {
    stop: 'stop',
    up: 'up',
    button1: 'button1Press',
    button2: 'button2Press',
    button3: 'button3Press',
    down: 'down',
    tiltStop: 'tiltStop',
    tiltOpen: 'tiltOpen',
    tiltClose: 'tiltClose',
};

/**
 * Turning never moves a motor: it selects, or it moves a target that only the next click sends.
 *
 * `popupShutter` reports the open part, `popupShutter2` the closed one. What goes back has the sense it came with.
 */
export class ShutterPopup extends KnobPopup {
    readonly kind = 'shutter';
    /** the position as it came, undefined = it has none */
    private raw: number | undefined;
    /** the shown number is `100 - raw` */
    private inverted = false;
    /** position of the slats, same sense in both directions */
    tilt: number | undefined;
    /** text of the adapter for the state */
    stateText = '';
    private main: PopupOption[] = [];
    private tiltButtons: PopupOption[] = [];
    /** the buttons of the slats instead of the ones of the shutter */
    private tiltMenu = false;
    /** what is set in the level `adjust` and its target as it is shown */
    adjusting: 'position' | 'tilt' = 'position';
    target = 0;
    /** the target that was sent, shown until the shutter stands */
    sent: number | undefined;
    private sentAge = 0;
    /** what the picture shows; another icon than the one of a shutter decides until the popup closes */
    cover: KnobCoverKind;
    /** open part 0-1 as it is drawn */
    openShown = 0;
    targetShown = 0;
    /** the unrounded place of the target (`follow.ts`) */
    private readonly follow: Follow = newFollow();
    /** the option a press hits without turning, decided once when the content arrives */
    private preselect = 'up';
    /** nobody has turned or pressed yet and the position did not change */
    private fresh = false;

    constructor(
        readonly name: 'popupShutter' | 'popupShutter2',
        item: PopupItem,
        host: PopupHost,
    ) {
        super(item, host);
        this.cover = knobCoverKind(item.icon);
    }

    /** the number that is shown */
    get position(): number | undefined {
        return this.raw === undefined ? undefined : this.inverted ? 100 - this.raw : this.raw;
    }

    /** open part of a shown number */
    openPart(shown: number): number {
        const closed = this.name === 'popupShutter2' && !this.inverted;
        return (closed ? 100 - shown : shown) / 100;
    }

    /** open part in percent, undefined without a position */
    get open(): number | undefined {
        return this.position === undefined ? undefined : Math.round(100 * this.openPart(this.position));
    }

    /** open part 0-1 for the picture: without a position the locked direction tells where it stands, otherwise half */
    private get openDrawn(): number {
        const { open } = this;
        if (open !== undefined) {
            return open / 100;
        }
        const has = (key: string): boolean => this.main.some(o => o.key === key && o.enabled);
        return has('up') === has('down') ? 0.5 : has('down') ? 1 : 0;
    }

    get drives(): boolean {
        return (this.host.shutterMoves.get(this.id)?.age ?? STANDS) < DRIVE_TIME;
    }

    /**
     * The position changed: it drives. When the popup is opened another value says nothing, it can be hours old; only
     * a change within {@link DRIVE_TIME} before still counts.
     */
    private watch(first: boolean): void {
        const moves = this.host.shutterMoves;
        const now = this.raw ?? -1;
        const move = moves.get(this.id);
        if (!move) {
            moves.clear();
            moves.set(this.id, { position: now, age: STANDS });
            return;
        }
        if (move.position !== now && !first) {
            move.age = 0;
            // it drives before anybody touched something: "stop" comes to the top
            if (this.fresh && this.level === 'options' && !this.tiltMenu) {
                this.jumpTo('stop');
            }
            this.fresh = false;
        }
        move.position = now;
    }

    protected read(f: Detail): void {
        const two = this.name === 'popupShutter2';
        const first = !this.ready;
        this.raw = f.percent(2);
        this.inverted = two && f.text(22) === '1';
        this.stateText = f.clean(3);
        // popupShutter2 has icons of its additional buttons only, they say nothing about the shutter
        if (!two && this.cover === 'shutter') {
            this.cover = knobCoverKind(f.clean(5));
        }
        const button = (
            key: string,
            icon: number,
            text: string,
            enabled: boolean,
            color: RGB = COLORS.white,
        ): PopupOption => ({
            key,
            icon: f.clean(icon),
            text,
            color,
            enabled: enabled && f.clean(icon) !== '',
        });
        const { host } = this;
        const extra = two
            ? [1, 2, 3].map(n =>
                  // these have an icon but no text
                  button(`button${n}`, 9 + 3 * n, '', f.enabled(11 + 3 * n), f.color(10 + 3 * n, COLORS.white)),
              )
            : [];
        this.main = [
            button('up', 6, host.text('up'), f.enabled(9)),
            button('stop', 7, host.text('stop'), f.enabled(10)),
            button('down', 8, host.text('down'), f.enabled(11)),
            // mostly the sun protection, so next to "down"
            ...extra,
        ];
        this.tilt = two ? undefined : f.percent(19);
        this.tiltButtons = two
            ? []
            : [
                  button('tiltStop', 14, host.text('stop'), f.enabled(17)),
                  button('tiltOpen', 13, host.text('up'), f.enabled(16)),
                  button('tiltClose', 15, host.text('down'), f.enabled(18)),
              ];
        this.watch(first);
        if (first) {
            this.openShown = this.openDrawn;
            const has = (key: string): boolean => this.main.some(o => o.key === key && o.enabled);
            const { open } = this;
            if (this.drives && has('stop')) {
                this.preselect = 'stop';
            } else if (open === undefined) {
                // e.g. a lock: always the lower button, without it the next one above
                this.preselect = has('down') ? 'down' : has('stop') ? 'stop' : 'up';
            } else if (open > 50) {
                this.preselect = has('down') ? 'down' : 'up';
            } else {
                this.preselect = has('up') ? 'up' : 'down';
            }
            this.fresh = true;
        }
        if (this.sent !== undefined && this.sent === this.position) {
            this.sent = undefined;
        }
    }

    protected list(): PopupOption[] {
        if (this.tiltMenu) {
            return [...this.tiltButtons];
        }
        const own = (key: 'tilt' | 'position', icon: string, enabled: boolean): PopupOption => ({
            key,
            icon,
            text: this.host.text(key),
            color: COLORS.blue,
            enabled,
        });
        return [
            ...this.main,
            own('position', 'arrow-up-down', this.raw !== undefined),
            own('tilt', 'blinds-horizontal', this.tilt !== undefined || this.tiltButtons.some(o => o.enabled)),
        ];
    }

    /**
     * What it is not; of a shutter between open and closed the longer way, of one that drives the stop, without a
     * position the lower button. A missing one gives its place to its neighbor.
     */
    protected first(options: readonly PopupOption[]): string {
        return this.tiltMenu ? (options[0]?.key ?? '') : this.preselect;
    }

    override turn(dir: 1 | -1, dt: number): void {
        this.fresh &&= !this.ready;
        super.turn(dir, dt);
    }

    override click(): void {
        this.fresh &&= !this.ready;
        super.click();
    }

    protected choose(key: string): void {
        if (key === 'tilt' && this.tilt === undefined) {
            this.tiltMenu = true;
            this.setLevel('options');
            return;
        }
        this.sent = undefined;
        if (key === 'position' || key === 'tilt') {
            this.adjusting = key;
            this.target = (key === 'tilt' ? this.tilt : this.position) ?? 0;
            this.follow.on = false;
            this.targetShown = this.target / 100;
            this.setLevel('adjust');
        } else {
            this.host.send(`${this.id},${SHUTTER_EVENTS[key] ?? key}`);
            if (key === 'up' || key === 'down') {
                // the next press stops it
                this.jumpTo('stop');
            }
        }
    }

    protected override turnAdjust(dir: 1 | -1, wheel: boolean): void {
        if (wheel) {
            // the arc takes 270 degrees for 0 to 100 %, the grid is 5 %. Only the target, it is sent with the click
            this.target = Math.round(followTurn(this.follow, dir, this.target, 0, 100, FOLLOW_SPAN.arc, 5));
            return;
        }
        this.follow.on = false;
        // onto the grid of five
        this.target = clamp(5 * (dir > 0 ? Math.floor(this.target / 5) + 1 : Math.ceil(this.target / 5) - 1), 0, 100);
    }

    protected override standValues(): () => void {
        const { target } = this;
        const follow = { ...this.follow };
        return () => {
            this.target = target;
            Object.assign(this.follow, follow);
        };
    }

    protected override confirm(): void {
        if (this.adjusting === 'tilt') {
            this.host.send(`${this.id},tiltSlider,${this.target}`);
        } else {
            this.host.send(`${this.id},positionSlider,${this.inverted ? 100 - this.target : this.target}`);
            this.sent = this.target === this.position ? undefined : this.target;
            this.sentAge = 0;
        }
        this.setLevel('options', false);
    }

    override back(): boolean {
        if (super.back()) {
            return true;
        }
        if (this.tiltMenu) {
            this.leaveTilt();
            return true;
        }
        return false;
    }

    private leaveTilt(): void {
        this.tiltMenu = false;
        this.options = [];
        this.build(true);
        this.ring = ringState(
            Math.max(
                0,
                this.options.findIndex(o => o.key === 'tilt'),
            ),
        );
        this.serial++;
    }

    override toBase(): void {
        if (this.tiltMenu) {
            this.leaveTilt();
        }
        super.toBase();
    }

    protected override animate(dt: number): void {
        this.openShown = near(this.openShown, this.openDrawn, dt, 0.15);
        followRest(this.follow, dt);
        this.targetShown = near(this.targetShown, followPos(this.follow, this.target) / 100, dt);
        if (this.level === 'adjust' && this.rest > DISCARD_TIME) {
            this.discard();
        }
        if (this.sent !== undefined) {
            this.sentAge += dt;
            if (this.sentAge > DRIVE_TIME && !this.drives) {
                this.sent = undefined;
            }
        }
    }

    protected state(): readonly (string | number | boolean | undefined)[] {
        const shown = [this.openShown, this.targetShown].map(v => Math.round(v * 1000));
        return [
            this.raw,
            this.tilt,
            this.stateText,
            this.cover,
            this.adjusting,
            this.target,
            this.sent,
            this.tiltMenu,
            ...shown,
        ];
    }
}

// ---------------------------------------------------------------------------------------------------------------
// timer

/** the actions in the order of their options, the main function first */
const TIMER_LOOKS: Readonly<Record<string, { icon: string; color: RGB }>> = {
    begin: { icon: 'play', color: hex(0x6fdc8c) },
    pause: { icon: 'pause', color: COLORS.white },
    finish: { icon: 'check', color: hex(0x6fdc8c) },
    clear: { icon: 'stop', color: COLORS.red },
};

export class TimerPopup extends KnobPopup {
    readonly name = 'popupTimer';
    readonly kind = 'timer';
    minutes = 0;
    seconds = 0;
    private editable = false;
    private actions: readonly { action: string; text: string }[] = [];
    /** what is set in the level `adjust` */
    part: 'minutes' | 'seconds' = 'minutes';
    /** seconds until the time is sent, -1 = nothing waits */
    private sendIn = -1;
    /** part of the circle that is left, as it is drawn */
    arcShown = 0;
    /** "ready at" in minutes of the day, only of a countdown that is sure */
    finishAt: number | undefined;

    override get hasValue(): boolean {
        return this.editable;
    }

    get left(): number {
        return this.minutes * 60 + this.seconds;
    }

    /** it cannot be set and is not over */
    private get counts(): boolean {
        return !this.editable && !this.over;
    }

    get runs(): boolean {
        return this.ready && this.counts;
    }

    /** over and not confirmed yet */
    get over(): boolean {
        return !this.editable && this.left === 0 && this.actions.some(a => a.action === 'finish');
    }

    /** stopped on its way */
    get paused(): boolean {
        return this.editable && this.left > 0 && this.host.timerTotals.has(this.id);
    }

    /** part of the whole time of a timer that was started here, otherwise a turn is an hour */
    private get arc(): number {
        const total = this.host.timerTotals.get(this.id);
        return this.over ? 1 : clamp(this.left / (total && total >= this.left ? total : 3600), 0, 1);
    }

    protected override get hasClose(): boolean {
        return !this.over;
    }

    protected read(f: Detail): void {
        const before = this.actions.map(a => a.action).join('|');
        const first = !this.ready;
        this.minutes = Math.max(0, Math.round(f.number(5) ?? 0));
        this.seconds = Math.max(0, Math.round(f.number(6) ?? 0));
        this.editable = f.text(7) === '1';
        const sent = [8, 9, 10].map(n => ({ action: f.text(n), text: f.clean(n + 3) }));
        this.actions = Object.keys(TIMER_LOOKS).flatMap(action => sent.find(a => a.action === action) ?? []);
        const total = this.host.timerTotals.get(this.id) ?? 0;
        if (this.left > total || (this.editable && this.left === 0)) {
            // set again or finished somewhere else
            this.host.timerTotals.delete(this.id);
        }
        // a countdown only if less time was left twice in a row: a stopwatch counts up, an alarm stands
        const watch = this.host.timerWatch;
        if (watch.id !== this.id) {
            watch.id = this.id;
            watch.down = 0;
            watch.end = -1;
        } else if (this.editable || this.left > watch.left) {
            watch.down = 0;
            watch.end = -1;
        } else if (this.left < watch.left && watch.down < 2) {
            watch.down++;
        }
        watch.left = this.left;
        this.findEnd();
        if (first) {
            this.arcShown = this.arc;
        } else if (before !== this.actions.map(a => a.action).join('|')) {
            // another state has other buttons: its first one is selected
            if (this.level === 'adjust' && !this.editable) {
                this.level = 'options';
            }
            if (this.level === 'options') {
                this.serial++;
                this.build(true);
            }
        }
    }

    protected list(): PopupOption[] {
        const options = this.actions.map(({ action, text }) => ({
            key: action,
            text,
            icon: TIMER_LOOKS[action]?.icon ?? '',
            color: TIMER_LOOKS[action]?.color ?? COLORS.white,
            enabled: true,
        }));
        if (this.editable) {
            const time = { key: 'time', icon: 'pencil', text: this.host.text('time'), color: COLORS.orange };
            options.push({ ...time, enabled: true });
        }
        return options;
    }

    protected first(options: readonly PopupOption[]): string {
        return options[0]?.key ?? '';
    }

    /**
     * "Ready at": the time of the knob plus what is left, rounded to the minute. The clock has no seconds, so the end
     * stays as long as the new one is not more than a minute away.
     */
    private findEnd(): void {
        const watch = this.host.timerWatch;
        const now = clockMinutes(this.host.clock());
        const sure = this.host.timerTotals.has(this.id) || watch.down >= 2;
        if (now < 0 || this.left <= 0 || !this.counts || !sure) {
            watch.end = -1;
        } else {
            const end = Math.floor((now * 60 + this.left + 30) / 60) % 1440;
            const off = watch.end < 0 ? 9 : (((end - watch.end) % 1440) + 1440) % 1440;
            if (off > 1 && off < 1439) {
                watch.end = end;
            }
        }
        this.finishAt = watch.end < 0 ? undefined : watch.end;
    }

    private set(minutes: number, seconds: number): void {
        this.minutes = minutes;
        this.seconds = seconds;
        this.host.timerTotals.delete(this.id);
        this.sendIn = TIMER_DELAY;
        this.touch();
    }

    /** a step is a minute, with and without the wheel rule: the ring takes a turn for 60 minutes */
    protected override turnValue(dir: 1 | -1): void {
        this.set(clamp(this.minutes + dir, 0, Math.max(99, this.minutes)), this.seconds);
    }

    protected override turnAdjust(dir: 1 | -1): void {
        if (this.part === 'minutes') {
            this.turnValue(dir);
        } else {
            this.set(this.minutes, (this.seconds + dir + 60) % 60);
        }
    }

    protected override standValues(): () => void {
        const { minutes, seconds, sendIn } = this;
        const totals = this.host.timerTotals;
        const total = totals.get(this.id);
        return () => {
            this.minutes = minutes;
            this.seconds = seconds;
            this.sendIn = sendIn;
            if (total === undefined) {
                totals.delete(this.id);
            } else {
                totals.set(this.id, total);
            }
        };
    }

    protected override confirm(): void {
        if (this.part === 'minutes') {
            this.part = 'seconds';
            this.serial++;
        } else {
            this.flush();
            // ready to be started
            this.setLevel('options');
        }
    }

    protected choose(key: string): void {
        if (key === 'time' || (key === 'begin' && this.left === 0)) {
            this.part = 'minutes';
            this.setLevel('adjust');
            return;
        }
        this.flush();
        const { over } = this;
        this.host.send(`${this.id},timer-${key}`);
        this.trust();
        const totals = this.host.timerTotals;
        if (key === 'begin') {
            if (!totals.has(this.id)) {
                totals.clear();
                totals.set(this.id, this.left);
            }
        } else if (key !== 'pause') {
            totals.delete(this.id);
        }
        if (over && !this.host.asPage) {
            // confirmed. A page stays
            this.host.close();
        }
    }

    override flush(): void {
        if (this.sendIn >= 0) {
            this.sendIn = -1;
            this.host.send(`${this.id},timer-start,00:${this.minutes}:${this.seconds}`);
        }
    }

    override drop(): void {
        this.sendIn = -1;
    }

    protected override animate(dt: number): void {
        this.arcShown = near(this.arcShown, this.arc, dt);
        if (this.ready) {
            this.findEnd();
        }
        if (this.sendIn >= 0) {
            this.sendIn -= dt;
            if (this.sendIn <= 0) {
                this.sendIn = 0;
                this.flush();
            }
        }
    }

    protected state(): readonly (string | number | boolean | undefined)[] {
        return [
            this.minutes,
            this.seconds,
            this.over,
            this.runs,
            this.paused,
            this.part,
            this.finishAt,
            Math.round(this.arcShown * 1000),
        ];
    }
}

// ---------------------------------------------------------------------------------------------------------------
// fan

/** icons of usual modes, any other one gets a neutral one */
const MODE_ICONS: readonly (readonly [RegExp, string])[] = [
    [/^auto/i, 'fan-auto'],
    [/^(nacht|night|schlaf|sleep)/i, 'weather-night'],
    [/^(turbo|boost)/i, 'rocket-launch'],
];

export class FanPopup extends KnobPopup {
    readonly name = 'popupFan';
    readonly kind = 'fan';
    icon = '';
    lit: RGB = COLORS.blue;
    on = false;
    speed = 0;
    max = 0;
    label = '';
    mode = '';
    private modes: readonly string[] = [];
    partShown = 0;
    /** angle of the turning icon and its speed in degrees per second */
    angle = 0;
    private spin = 0;
    /** the unrounded place of the level (`follow.ts`) */
    private readonly follow: Follow = newFollow();

    /** more than ten levels are drawn and set as a continuous value */
    get fine(): boolean {
        return this.max > 10;
    }

    override get hasValue(): boolean {
        return this.max > 0;
    }

    protected read(f: Detail): void {
        const first = !this.ready;
        this.icon = f.clean(2);
        this.lit = f.color(3, COLORS.blue);
        this.on = f.text(4) === '1';
        this.max = Math.max(0, Math.round(f.number(6) ?? 0));
        this.speed = clamp(Math.round(f.number(5) ?? 0), 0, this.max);
        this.label = f.clean(7);
        this.mode = f.clean(8);
        this.modes = f.text(9) === '' ? [] : f.text(9).split('?').map(cleanText);
        followReport(this.follow, this.speed);
        if (first) {
            this.partShown = this.amount;
        }
    }

    private get amount(): number {
        return this.on && this.max > 0 ? followPos(this.follow, this.speed) / this.max : 0;
    }

    protected list(): PopupOption[] {
        const { host } = this;
        const options: PopupOption[] = [
            {
                key: 'power',
                icon: 'power',
                text: host.text(this.on ? 'off' : 'on'),
                color: this.on ? COLORS.white : COLORS.off,
                enabled: true,
            },
        ];
        if (host.direct && this.hasValue) {
            options.push({
                key: 'level',
                icon: 'speedometer',
                text: host.text('level'),
                color: COLORS.blue,
                enabled: true,
            });
        }
        this.modes.forEach((mode, i) => {
            if (mode !== '') {
                options.push({
                    key: `mode${i}`,
                    icon: MODE_ICONS.find(([name]) => name.test(mode))?.[1] ?? 'tune',
                    text: mode,
                    color: mode === this.mode ? hex(0x6fdc8c) : COLORS.gray,
                    enabled: true,
                });
            }
        });
        return options;
    }

    protected first(): string {
        return 'power';
    }

    /** switching on is always one step, and after switching off nothing follows */
    protected override turnValues(dir: 1 | -1, many: number): void {
        for (let i = 0, n = this.on ? many : 1; i < n && (i === 0 || this.on); i++) {
            this.turnValue(dir, false);
        }
    }

    protected override turnValue(dir: 1 | -1, wheel: boolean): void {
        const step = this.fine ? 5 : 1;
        if (wheel && this.on) {
            // the arc takes 270 degrees for 0 to the highest level, below level 1 the fan is off
            const to = Math.round(followTurn(this.follow, dir, this.speed, 0, this.max, FOLLOW_SPAN.arc, step));
            if (to < 1) {
                this.follow.on = false;
                this.switchTo(false);
                return;
            }
            if (to !== this.speed) {
                this.speed = to;
                this.host.value(`${this.id},number-set,${to}`);
            }
            this.touch();
            return;
        }
        // a step is a level; switching on is always the first level
        this.follow.on = false;
        const now = this.on ? this.speed : 0;
        // onto the grid of the steps
        const next = clamp(
            dir > 0 ? (Math.floor(now / step) + 1) * step : (Math.ceil(now / step) - 1) * step,
            0,
            this.max,
        );
        if (next < 1) {
            if (this.on) {
                this.switchTo(false);
            }
            return;
        }
        const was = this.on;
        if (was && next === this.speed) {
            return;
        }
        this.speed = next;
        this.on = true;
        this.host.value(`${this.id},number-set,${next}`);
        if (!was) {
            this.host.toggle(`${this.id},OnOff,1`);
        }
        this.touch();
    }

    protected override standValues(): () => void {
        const { on, speed } = this;
        const follow = { ...this.follow };
        return () => {
            this.on = on;
            this.speed = speed;
            Object.assign(this.follow, follow);
        };
    }

    private switchTo(on: boolean): void {
        this.on = on;
        if (!on) {
            this.host.drop();
        }
        this.host.toggle(`${this.id},OnOff,${on ? 1 : 0}`);
        this.touch();
    }

    protected choose(key: string): void {
        if (key === 'power') {
            this.switchTo(!this.on);
            // press, press: switches and is back at the value
            if (this.rest < HASTE && this.baseLevel === 'value') {
                this.setLevel('value');
                return;
            }
        } else if (key === 'level') {
            this.setLevel('value');
            return;
        } else {
            const index = Number(key.slice(4));
            this.mode = this.modes[index] ?? '';
            this.host.send(`${this.id},mode-preset_modes,${index}`);
            this.touch();
        }
        this.build(false);
    }

    protected override animate(dt: number): void {
        followRest(this.follow, dt);
        this.partShown = near(this.partShown, this.amount, dt);
        const spin = this.on ? 60 + 300 * (this.max > 0 ? this.speed / this.max : 1) : 0;
        this.spin = Math.abs(this.spin - spin) < 1 ? spin : this.spin + (spin - this.spin) * (1 - Math.exp(-dt / 0.35));
        this.angle = (this.angle + this.spin * dt) % 360;
    }

    protected state(): readonly (string | number | boolean | undefined)[] {
        const shown = [this.partShown, this.angle].map(v => Math.round(v * 1000));
        return [
            this.icon,
            this.on,
            this.speed,
            this.max,
            this.mode,
            this.label,
            this.lit.r,
            this.lit.g,
            this.lit.b,
            ...shown,
        ];
    }
}

// ---------------------------------------------------------------------------------------------------------------
// slider

export interface KnobSlider {
    /** 1 to 3, part of the event */
    number: number;
    title: string;
    value: number;
    min: number;
    max: number;
    /** the arc starts here */
    zero: number;
    step: number;
    color: RGB;
    /** 0-1 as it is drawn */
    shown: number;
}

const SLIDER_COLORS: readonly RGB[] = [COLORS.blue, hex(0x6fdc8c), COLORS.orange];

/** a value as part of the scale of a slider */
export function sliderPart(slider: KnobSlider, value = slider.value): number {
    return clamp((value - slider.min) / (slider.max - slider.min), 0, 1);
}

export class SliderPopup extends KnobPopup {
    readonly name = 'popupSlider';
    readonly kind = 'slider';
    sliders: KnobSlider[] = [];
    /** index of the slider that turning sets */
    active = 0;
    /** the unrounded place of every slider by its number (`follow.ts`) */
    private readonly follows: readonly Follow[] = [newFollow(), newFollow(), newFollow()];

    /** where the arc of a slider ends: the place the wheel put it at as long as it counts */
    private at(slider: KnobSlider): number {
        const follow = this.follows[slider.number - 1];
        return follow ? followPos(follow, slider.value) : slider.value;
    }

    override get hasValue(): boolean {
        return this.sliders.length > 0;
    }

    protected read(f: Detail): void {
        const sliders: KnobSlider[] = [];
        for (let i = 0; i < 3; i++) {
            const at = 2 + 9 * i;
            if (!f.enabled(at + 8)) {
                continue;
            }
            const min = Math.round(f.number(at + 4) ?? 0);
            const max = Math.max(min + 1, Math.round(f.number(at + 5) ?? 100));
            const slider: KnobSlider = {
                number: i + 1,
                title: f.clean(at),
                // the adapter reads whole numbers only
                value: clamp(Math.round(f.number(at + 3) ?? min), min, max),
                min,
                max,
                zero: clamp(f.number(at + 6) ?? min, min, max),
                step: Math.max(1, Math.round(f.number(at + 7) ?? 1)),
                color: SLIDER_COLORS[i] ?? COLORS.blue,
                shown: 0,
            };
            const follow = this.follows[i];
            if (follow) {
                followReport(follow, slider.value);
            }
            slider.shown =
                this.sliders.find(s => s.number === slider.number)?.shown ?? sliderPart(slider, this.at(slider));
            sliders.push(slider);
        }
        this.sliders = sliders;
        this.active = Math.min(this.active, Math.max(0, sliders.length - 1));
    }

    protected list(): PopupOption[] {
        // a single one is set already, there is nothing to select
        if (this.sliders.length < 2 && !this.host.direct) {
            return [];
        }
        return this.sliders.map(s => ({
            key: `slider${s.number}`,
            icon: 'tune-vertical',
            text: s.title,
            color: s.color,
            enabled: true,
        }));
    }

    protected first(): string {
        return `slider${this.sliders[this.active]?.number ?? 1}`;
    }

    /** the slider that is shown: the active one, among the options the one at the top */
    get shown(): KnobSlider | undefined {
        const key = this.level === 'options' ? this.option?.key : undefined;
        return this.sliders.find(s => `slider${s.number}` === key) ?? this.sliders[this.active];
    }

    protected override turnValue(dir: 1 | -1, wheel: boolean): void {
        const slider = this.sliders[this.active];
        const follow = slider && this.follows[slider.number - 1];
        if (!slider || !follow) {
            return;
        }
        let value: number;
        if (wheel) {
            // the arc takes 270 degrees for the whole range, the grid is the step of the slider
            const { min, max, step } = slider;
            value = Math.round(followTurn(follow, dir, slider.value, min, max, FOLLOW_SPAN.arc, step));
            this.touch();
        } else {
            follow.on = false;
            value = clamp(slider.value + dir * slider.step, slider.min, slider.max);
        }
        if (value === slider.value) {
            return;
        }
        slider.value = value;
        this.host.value(`${this.id},positionSlider${slider.number},${slider.value}`);
        this.touch();
    }

    protected override standValues(): () => void {
        const values = this.sliders.map(slider => slider.value);
        const follows = this.follows.map(follow => ({ ...follow }));
        return () => {
            this.sliders.forEach((slider, i) => {
                slider.value = values[i] ?? slider.value;
            });
            this.follows.forEach((follow, i) => Object.assign(follow, follows[i]));
        };
    }

    protected choose(key: string): void {
        // the last value of the slider before must not be replaced by one of this
        this.host.flush();
        this.active = Math.max(
            0,
            this.sliders.findIndex(s => `slider${s.number}` === key),
        );
        this.setLevel('value');
    }

    protected override animate(dt: number): void {
        for (const follow of this.follows) {
            followRest(follow, dt);
        }
        for (const slider of this.sliders) {
            slider.shown = near(slider.shown, sliderPart(slider, this.at(slider)), dt);
        }
    }

    protected state(): readonly (string | number | boolean | undefined)[] {
        return [
            this.active,
            ...this.sliders.flatMap(s => [
                s.number,
                s.title,
                s.value,
                s.min,
                s.max,
                s.zero,
                Math.round(s.shown * 1000),
            ]),
        ];
    }
}

// ---------------------------------------------------------------------------------------------------------------
// selection

/**
 * The selection popup (`popupInSel`): a list of texts as a roller. It opens at the active entry, a click selects and
 * closes, a long press only closes. Its list may come in several `entityUpdateDetail2`, the parts.
 */
export class SelectPopup extends KnobPopup {
    readonly name = 'popupInSel';
    readonly kind = 'select';
    readonly store = new ListStore<string>();
    readonly roll = new ListRoll();
    /** stands above the list; until the content arrives the name of the entry the popup belongs to */
    headline: string;
    /** accent color, undefined until the content arrives */
    color: RGB | undefined;
    /** number of the active entry in the whole list */
    active: number | undefined;
    /** counts the parts */
    private parts = 0;

    constructor(item: PopupItem, host: PopupHost) {
        super(item, host);
        this.headline = item.name;
    }

    /** the number of the selected entry, undefined in an empty list */
    get selected(): number | undefined {
        return this.roll.selected;
    }

    /** px the last line of the name of the selected entry has scrolled */
    get scroll(): number {
        const text = this.selected === undefined ? undefined : this.store.at(this.selected);
        return text === undefined ? 0 : this.roll.scroll(listName(this.host.measure, text, listField('roller')).over);
    }

    override get signature(): string {
        return [this.ready, this.parts, this.roll.signature, this.scroll].join('|');
    }

    /** a part of the list: it overwrites its entries, the head counts as it came last */
    override receive(args: readonly string[]): void {
        const part = parseSelection(args);
        const first = !this.ready;
        const before = this.selected === undefined ? undefined : this.store.at(this.selected);
        this.headline = part.headline;
        this.color = part.color;
        this.active = part.active;
        this.store.apply(part);
        this.parts++;
        this.ready = true;
        if (first) {
            this.roll.start('roller', this.store.total, this.active ?? 0);
            return;
        }
        this.roll.fit('roller', this.store.total);
        const now = this.selected === undefined ? undefined : this.store.at(this.selected);
        if (now !== before) {
            this.roll.rest = 0;
        }
    }

    override turn(dir: 1 | -1, dt: number): void {
        if (this.ready) {
            this.roll.step(dir, dt);
        }
    }

    override stand(): () => void {
        return this.roll.stand();
    }

    /** selects and closes, also the entry that is active already; an entry that is not known yet does nothing */
    override click(): void {
        const { selected } = this;
        if (!this.ready || selected === undefined || this.store.at(selected) === undefined) {
            return;
        }
        this.host.send(`${this.id},mode-insel,${selected}`);
        this.host.close();
    }

    /** there is only one level: a long press closes */
    override back(): boolean {
        return false;
    }

    override toRest(): void {}

    override toBase(): void {}

    override tick(dt: number): void {
        const { selected } = this;
        this.roll.tick(dt, selected !== undefined && this.store.at(selected) !== undefined);
    }

    /** the button goes down: the roller stands at the entry a click will hit */
    hold(): void {
        this.roll.hold();
    }

    protected read(): void {}
    protected list(): PopupOption[] {
        return [];
    }
    protected first(): string {
        return '';
    }
    protected choose(): void {}
    protected state(): readonly string[] {
        return [];
    }
}

// ---------------------------------------------------------------------------------------------------------------

/** a popup without content, it comes with the first `entityUpdateDetail` */
export function createPopup(name: KnobPopupName, item: PopupItem, host: PopupHost): KnobPopup {
    switch (name) {
        case 'popupShutter':
        case 'popupShutter2':
            return new ShutterPopup(name, item, host);
        case 'popupTimer':
            return new TimerPopup(item, host);
        case 'popupFan':
            return new FanPopup(item, host);
        case 'popupSlider':
            return new SliderPopup(item, host);
        case 'popupInSel':
            return new SelectPopup(item, host);
    }
}
