/**
 * The alarm and unlock page (`cardAlarm`) as the door of a safe: a wheel with the digits 0 to 9 and a brass plate, the
 * code is entered by turning and pressing. What it does, no drawing (`alarmDrawing.ts`) and no clock of its own.
 *
 * The code stands in {@link AlarmDeck} only. It never gets into a signature, an attribute or a log: there only its length
 * counts. It is dropped when it is sent, when the page is left or dimmed and 30 s after the last input.
 */
import { KNOB_ALARM_MAX_DIGITS } from '../../../src/lib/types/knob';
import { type KnobAlarm, EMPTY_ALARM } from './messages';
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
} from './motion';
import { sameTurn } from './slip';

/** places of the wheel: the digits and the brass plate */
export const ALARM_PLACES = 11;
/** the place of the brass plate */
export const ALARM_PLATE = 10;

/**
 * How a code is entered. `random` = starts at a random digit, a press takes the digit over; `zero` = the same, always
 * from 0 on; `safe` = like a real safe: changing the direction takes the digit over, the press takes the last one and
 * sends.
 */
export const ALARM_INPUTS = ['random', 'zero', 'safe'] as const;
export type AlarmInput = (typeof ALARM_INPUTS)[number];

/**
 * `input` = a code can be entered (or nothing at all, see {@link AlarmDeck.ready}), `empty` = "code missing", `options` =
 * the roller with the actions, `wait` = the adapter has to answer, `good`, `wrong`, `silent` = its answer or none.
 */
export type AlarmState = 'input' | 'empty' | 'options' | 'wait' | 'good' | 'wrong' | 'silent';

/** seconds */
const TIMES = {
    /** without an input the code is gone */
    idle: 30,
    /** a second click deletes the last digit */
    second: 0.25,
    answer: 3,
    /** "code missing" */
    empty: 3,
    silent: 1.5,
    wrong: 0.9,
    good: 1.2,
    /** the bolts go in, only then the next page appears */
    open: 1.4,
    /** the next page has started, its content is missing: the door stays open this much longer at most */
    openMore: 3,
} as const;

/** flashes and movements that run out by themselves, seconds */
export const ALARM_FLASH = { take: 0.18, dot: 0.16, deleted: 0.6, wrong: 0.4, full: 0.25, empty: 0.2 } as const;

export interface AlarmHost {
    /** sends an event, without the leading `event,` */
    send: (event: string) => void;
    /** presses do not count for this many seconds */
    lock: (seconds: number) => void;
    /** 0 to below 1 */
    random: () => number;
}

/** what moves steadily, all of them 0-1 */
export interface AlarmLook {
    /** the wheel is dimmed */
    dim: number;
    /** the field of the code instead of the handle */
    pane: number;
    /** the roller with the actions */
    roll: number;
    /** the bolts, 1 = open */
    bolt: number;
}

/** what the engine tells every frame */
export interface AlarmTick {
    /** the button is down */
    down: boolean;
    /** the old scene is just fading out */
    leaving: boolean;
    /** the next page has started, its content is not there yet */
    awaiting: boolean;
}

/** what came for a step */
export interface AlarmStep {
    down: boolean;
    /** it is the first step since the last press */
    slipped: boolean;
    /** the adapter is at another page already */
    changing: boolean;
}

export class AlarmDeck {
    state: AlarmState = 'input';
    data: KnobAlarm = EMPTY_ALARM;
    /** the wheel and the roller with the actions */
    wheel: RingState = ringState();
    roller: RingState = ringState();
    look: AlarmLook = { dim: 0, pane: 0, roll: 0, bolt: 0 };
    /** seconds the flashes still run: digit taken, its dot, shaking, "deleted" */
    flash = 0;
    pop = 0;
    shake = 0;
    gone = 0;
    /** seconds of the lockout that are left */
    rest = 0;
    /** digits of the code that was sent */
    dots = 0;
    /** text of the action that was sent */
    sentText = '';
    /** the answer opened a door */
    opened = false;
    /** the plate shows that there are several actions; stays as it was during a lockout */
    several = false;
    private code = '';
    private how: AlarmInput = 'random';
    /** the action that is sent when "code missing" is confirmed */
    private pick = 0;
    private sentDoor = false;
    /** seconds the state still lasts, below 0 = over */
    private left = 0;
    private idle = 0;
    private blink = 0;
    /** bolts before the lockout */
    private heldBolt = 0;
    /** seconds since the last click onto a digit, undefined = a second one does not count any more */
    private clicked: number | undefined;
    private second = false;
    private before = '';
    /** `safe`: direction of turning (0 = still free) and the place the wheel was turned to furthest */
    private dir: 1 | -1 | 0 = 0;
    private edge = 0;

    constructor(private readonly host: AlarmHost) {}

    // ---- information ---------------------------------------------------------------------------------------------

    /** how many digits are entered, more nobody has to know */
    get length(): number {
        return this.code.length;
    }

    get input(): AlarmInput {
        return this.how;
    }

    /** a code can be entered */
    get ready(): boolean {
        return this.data.keys && this.data.actions.length > 0 && this.rest <= 0;
    }

    /** the adapter has locked. Counts until its next message, also when the time here is over already */
    get locked(): boolean {
        return this.data.lockSeconds > 0;
    }

    /** the place a press counts for */
    get place(): number {
        return ringSelected(this.wheel, ALARM_PLACES);
    }

    /** the place that is to be seen at the top right now */
    get top(): number {
        return ((Math.round(this.wheel.pos) % ALARM_PLACES) + ALARM_PLACES) % ALARM_PLACES;
    }

    /** the action in the middle of the roller */
    get action(): number {
        return clamp(ringSnap(this.roller), 0, Math.max(0, this.data.actions.length - 1));
    }

    /** the icon is dark at the moment. At a door it always blinks, that says nothing and is left out */
    get dark(): boolean {
        const { blinks, actions } = this.data;
        return blinks && !actions[0]?.action.startsWith('U') && this.blink > 0.5;
    }

    /** the dots of the code that was sent are gray at the moment */
    get waitingDark(): boolean {
        return this.state === 'wait' && this.left % 0.4 < 0.2;
    }

    /** the door is just opening: the next page waits for it */
    get opening(): boolean {
        return this.state === 'good' && this.left > 0;
    }

    /** the same picture = the same text. Of the code only the length */
    get signature(): string {
        const r = (v: number): number => Math.round(v * 1000);
        const { look, wheel, roller } = this;
        return [
            ...[this.state, this.length, this.dots, this.opened, this.several, this.ready, Math.ceil(this.rest)],
            ...[this.dark, this.waitingDark, this.gone > 0],
            ...[r(wheel.pos), r(roller.pos), r(look.dim), r(look.pane), r(look.roll), r(look.bolt)],
            ...[r(this.flash), r(this.pop), r(this.shake)],
        ].join(',');
    }

    /** where the look glides to */
    private get wanted(): AlarmLook {
        const { state, ready } = this;
        const pane =
            state !== 'good' &&
            (this.length > 0 ||
                this.gone > 0 ||
                (state !== 'input' && state !== 'options') ||
                !ready ||
                this.top === ALARM_PLATE);
        return {
            dim: state === 'options' ? 0.85 : !ready || (state !== 'input' && state !== 'empty') ? 0.7 : 0,
            pane: pane ? 1 : 0,
            roll: state === 'options' ? 1 : 0,
            bolt: this.bolt,
        };
    }

    /** the bolts: disarmed (actions `A…`) = open, on the way = half, otherwise closed; a lockout changes nothing */
    private get bolt(): number {
        const [first] = this.data.actions;
        if (this.state === 'good' && this.opened) {
            return 1;
        }
        if (first) {
            return first.action.startsWith('A') ? 1 : 0;
        }
        if (this.locked) {
            return this.heldBolt;
        }
        return this.data.keys || this.state === 'wait' ? 0 : 0.5;
    }

    // ---- content -------------------------------------------------------------------------------------------------

    /** a message became the shown page */
    content(data: KnobAlarm): void {
        this.data = data;
        this.rest = data.lockSeconds;
        const [first] = data.actions;
        if (first) {
            this.several = data.actions.length > 1;
            this.heldBolt = first.action.startsWith('A') ? 1 : 0;
        }
    }

    /** the page as it rests: no code, a new start, everything stands where it belongs */
    fresh(): void {
        this.wipe();
        this.state = 'input';
        this.left = 0;
        this.idle = 0;
        this.opened = false;
        this.dots = 0;
        this.flash = this.pop = this.shake = this.gone = 0;
        this.home(false);
        this.settle();
    }

    /** everything that moves stands at its end */
    settle(): void {
        this.look = this.wanted;
    }

    /**
     * The open page got a new state, {@link content} has it already. Input and wheel stay.
     *
     * @param before the state before
     * @param left seconds of the lockout that were left
     */
    update(before: KnobAlarm, left: number): void {
        const { data } = this;
        if (!data.exact && data.lockSeconds > 0 && data.lockSeconds === before.lockSeconds && left > 0) {
            // the same lockout, read from the text: it always names the whole time, the one here goes on
            this.rest = left;
        }
        if (this.state === 'wait' || (this.state === 'silent' && data.result !== undefined)) {
            // Field 32 is the answer. An adapter that fills the new fields and names no result has not answered yet, the
            // lockout can come from another knob. An older one: a wrong code is followed by a lockout, otherwise it was right
            if (data.result === 'fail' || (!data.complete && this.rest > 0)) {
                this.answer(false, false);
            } else if (data.result === 'ok' || !data.complete) {
                this.answer(true, this.sentDoor);
            }
            return;
        }
        if (this.state !== 'input' && this.state !== 'empty' && this.state !== 'options') {
            return;
        }
        const list = (alarm: KnobAlarm): string => JSON.stringify(alarm.actions);
        if (!this.ready) {
            this.wipe();
            this.state = 'input';
            this.calm();
        } else if (list(data) !== list(before)) {
            this.state = 'input';
        }
        if ((data.codeNeeded === false) !== (before.codeNeeded === false) && this.state === 'input' && !this.length) {
            this.home(true);
        }
    }

    /** after the input comes another page: the door is open */
    leaves(): void {
        if (this.state === 'wait') {
            this.answer(true, true);
        }
    }

    private answer(good: boolean, open: boolean): void {
        this.wipe();
        this.state = good ? 'good' : 'wrong';
        this.left = !good ? TIMES.wrong : open ? TIMES.open : TIMES.good;
        this.opened = good && open;
        if (!good) {
            this.shake = ALARM_FLASH.wrong;
        }
        this.home(true);
    }

    // ---- code ----------------------------------------------------------------------------------------------------

    /** the code is gone */
    wipe(): void {
        this.code = '';
        this.before = '';
        this.clicked = undefined;
        this.second = false;
    }

    private take(digit: number): boolean {
        if (this.length >= KNOB_ALARM_MAX_DIGITS) {
            this.shake = ALARM_FLASH.full;
            return false;
        }
        this.code += String(digit);
        this.flash = ALARM_FLASH.take;
        this.pop = ALARM_FLASH.dot;
        return true;
    }

    /** a code that was started is dropped, the page stays */
    abort(): void {
        this.wipe();
        this.state = 'input';
        this.home(true);
    }

    /** another way to enter a code, a started one is gone */
    setInput(how: AlarmInput, resting: boolean): void {
        this.how = how;
        if (resting) {
            this.fresh();
        } else {
            this.abort();
        }
    }

    // ---- wheel ---------------------------------------------------------------------------------------------------

    /** the actions have two ends and give way there a little more than a ring */
    private get rollerParam(): RingParam {
        return { ...ringParam(Math.max(0, this.data.actions.length - 1)), bump: 0.3 };
    }

    /** `safe`: the next direction is free again */
    private calm(): void {
        this.dir = 0;
        this.edge = this.wheel.target;
    }

    /**
     * To a new start: the plate if no code is needed, otherwise a digit.
     *
     * @param soft turns there on the shorter way
     */
    private home(soft: boolean): void {
        const to =
            this.data.codeNeeded === false
                ? ALARM_PLATE
                : this.how === 'random'
                  ? Math.min(9, Math.floor(10 * this.host.random()))
                  : 0;
        if (soft) {
            this.wheel.target = sameTurn(to, this.wheel.pos, ALARM_PLACES);
            this.wheel.tauHome = 0.13;
            this.wheel.settling = true;
        } else {
            this.wheel = ringState(to);
        }
        this.calm();
    }

    /**
     * `safe`: the wheel was moved. The first direction is free. Once it is a whole place back from where it turned round,
     * the digit that stood at the top there is taken over; a step or two of trembling do nothing, and the plate is no
     * digit.
     */
    private turned(): void {
        if (this.how !== 'safe') {
            return;
        }
        const way = this.wheel.target - this.edge;
        const whole = 1 - 1e-3;
        if (this.dir === 0) {
            if (Math.abs(way) >= whole) {
                this.dir = way > 0 ? 1 : -1;
                this.edge = this.wheel.target;
            }
        } else if (way * this.dir > 0) {
            this.edge = this.wheel.target;
        } else if (-way * this.dir >= whole) {
            const place = ((Math.round(this.edge) % ALARM_PLACES) + ALARM_PLACES) % ALARM_PLACES;
            if (place !== ALARM_PLATE) {
                this.take(place);
            }
            this.dir = this.dir > 0 ? -1 : 1;
            this.edge = this.wheel.target;
        }
    }

    /** the wheel was caught by a whole place, the turning point with it */
    private caught(before: number): void {
        if (this.how !== 'safe' || this.state !== 'input' || this.wheel.target === before) {
            return;
        }
        if (this.dir !== 0 && Math.abs(this.edge - before) < 1e-3) {
            this.edge = this.wheel.target;
        }
        this.turned();
    }

    // ---- operation -----------------------------------------------------------------------------------------------

    /**
     * One step of the encoder, 3 per place: right brings the next higher digit.
     *
     * @param dir 1 = right
     * @param dt seconds since the step before
     * @param how what came with it
     */
    step(dir: 1 | -1, dt: number, { down, slipped, changing }: AlarmStep): void {
        this.idle = 0;
        if (!slipped) {
            this.clicked = undefined;
        }
        if (this.state === 'empty') {
            if (slipped) {
                return;
            }
            this.state = 'input';
        }
        if (this.state === 'options') {
            ringStep(this.roller, this.rollerParam, dir, dt);
            return;
        }
        if (this.state !== 'input' || !this.ready || changing) {
            // blocked: it only jerks
            const { target, pos } = this.wheel;
            this.wheel.pos = clamp(pos + 0.12 * dir, target - 0.2, target + 0.2);
            return;
        }
        if (this.how === 'safe' && down && slipped) {
            return;
        }
        ringStep(this.wheel, ringParam(), dir, dt);
        this.turned();
    }

    /** the button goes down: the place a click will hit */
    press(): void {
        this.idle = 0;
        if (this.clicked !== undefined) {
            this.second = true;
        }
        if (this.state === 'options') {
            this.roller.target = ringSnap(this.roller);
            this.roller.settling = true;
        } else if (this.state === 'input' && this.ready) {
            const before = this.wheel.target;
            this.wheel.target = ringSnap(this.wheel);
            this.wheel.settling = true;
            this.caught(before);
        }
    }

    /**
     * The button goes up: was it the second click after a digit? Then the one of the first click was none, and the digit
     * before it is deleted.
     *
     * @param used the press does not count any more
     */
    release(used: boolean): boolean {
        if (!this.second) {
            return false;
        }
        this.second = false;
        this.clicked = undefined;
        if (used) {
            return false;
        }
        this.code = this.before;
        this.flash = this.pop = 0;
        this.double();
        return true;
    }

    /** a click waits for a second one only where it does something that cannot be taken back */
    get waits(): boolean {
        if (this.state === 'empty') {
            return true;
        }
        if (this.state !== 'input' || !this.ready) {
            return false;
        }
        return this.how === 'safe' ? this.length > 0 || this.dir !== 0 : this.length > 0 && this.place === ALARM_PLATE;
    }

    click(): void {
        if (this.state === 'empty') {
            // the second press sends without a code
            this.send(this.pick);
            return;
        }
        if (this.state === 'options') {
            this.send(this.action);
            return;
        }
        if (this.state !== 'input' || !this.ready) {
            return;
        }
        const { place } = this;
        if (this.how === 'safe') {
            const open = this.dir !== 0;
            this.calm();
            if (open && place !== ALARM_PLATE && !this.take(place)) {
                // the eleventh digit: refused, only the next press sends
                return;
            }
        } else if (place !== ALARM_PLATE) {
            // counts at once, a second click takes it back
            const { code } = this;
            this.take(place);
            this.before = code;
            this.clicked = 0;
            return;
        }
        if (this.data.actions.length === 1) {
            this.send(0);
            return;
        }
        this.state = 'options';
        this.roller = ringState();
        // a hasty second click would trigger the first action
        this.host.lock(TIMES.second);
    }

    /** deletes the last digit, or back from "code missing" */
    double(): void {
        if (this.state === 'empty') {
            this.state = 'input';
        } else if (this.state === 'input' && this.length > 0) {
            this.code = this.code.slice(0, -1);
            this.gone = ALARM_FLASH.deleted;
            this.calm();
        }
    }

    private send(option: number): void {
        const { id, actions, codeNeeded } = this.data;
        const chosen = actions[option];
        if (!chosen) {
            this.state = 'input';
            return;
        }
        if (!this.length && codeNeeded !== false && this.state !== 'empty') {
            // asked first: a slip must not lead to a lockout
            this.state = 'empty';
            this.left = TIMES.empty;
            this.pick = option;
            this.shake = ALARM_FLASH.empty;
            this.host.lock(0.3);
            return;
        }
        this.host.send(`buttonPress2,${id},${chosen.action},${this.code}`);
        this.sentText = chosen.text;
        this.sentDoor = chosen.action.startsWith('U');
        this.dots = this.length;
        this.wipe();
        this.calm();
        this.state = 'wait';
        this.left = TIMES.answer;
    }

    /**
     * A long press: from the roller back to the input, where the code still stands. Everywhere else the code is dropped
     * and the page is left.
     *
     * @returns true = it stays on the page
     */
    back(): boolean {
        this.clicked = undefined;
        this.second = false;
        if (this.state === 'options') {
            this.state = 'input';
            this.calm();
            return true;
        }
        this.fresh();
        return false;
    }

    /** everything turning changes, see `slip.ts`; also a digit that was taken over by turning back goes again */
    stand(): () => void {
        const { edge, dir, code, state } = this;
        const wheel = this.wheel.target;
        const roller = this.roller.target;
        return () => {
            const to = sameTurn(wheel, this.wheel.pos, ALARM_PLACES);
            this.wheel.target = to;
            this.edge = edge + to - wheel;
            this.dir = dir;
            this.roller.target = roller;
            if (this.length > code.length) {
                this.code = code;
                this.flash = this.pop = 0;
            }
            if (state === 'empty' && this.left > 0) {
                this.state = state;
            }
        };
    }

    // ---- time ----------------------------------------------------------------------------------------------------

    /**
     * Time goes on while the page is shown.
     *
     * @param dt seconds
     * @param c what the engine shows
     * @returns true = the answer was shown long enough, a page that waits for it may come
     */
    tick(dt: number, { down, leaving, awaiting }: AlarmTick): boolean {
        this.blink = (this.blink + dt) % 1;
        this.idle += dt;
        const before = this.wheel.target;
        ringTick(this.wheel, ringParam(), dt);
        this.caught(before);
        const { wheel } = this;
        if (wheel.settling && wheel.pos === wheel.target) {
            // keeps the numbers small
            const turns = Math.floor(wheel.target / ALARM_PLACES) * ALARM_PLACES;
            wheel.target -= turns;
            wheel.pos -= turns;
            this.edge -= turns;
        }
        ringTick(this.roller, this.rollerParam, dt);
        if (this.clicked !== undefined && !this.second) {
            this.clicked += dt;
            if (this.clicked >= TIMES.second) {
                this.clicked = undefined;
            }
        }
        const less = (v: number): number => Math.max(0, v - dt);
        this.flash = less(this.flash);
        this.pop = less(this.pop);
        this.shake = less(this.shake);
        this.gone = less(this.gone);
        this.rest = less(this.rest);
        let over = false;
        if (this.state !== 'input' && this.state !== 'options' && !leaving) {
            this.left -= dt;
            over = this.left <= 0;
        }
        if (this.idle > TIMES.idle && !down && (this.length > 0 || this.state === 'options' || this.dir !== 0)) {
            this.abort();
        }
        const { wanted, look } = this;
        const near = (from: number, to: number, tau: number): number => {
            const v = from + (to - from) * (1 - Math.exp(-dt / tau));
            return Math.abs(to - v) < 0.004 ? to : v;
        };
        this.look = {
            dim: near(look.dim, wanted.dim, 0.06),
            pane: near(look.pane, wanted.pane, 0.05),
            roll: near(look.roll, wanted.roll, 0.05),
            bolt: near(look.bolt, wanted.bolt, 0.13),
        };
        if (over && this.state === 'wait') {
            this.state = 'silent';
            this.left = TIMES.silent;
            this.home(true);
            return false;
        }
        return over && !(this.state === 'good' && awaiting && this.left >= -TIMES.openMore);
    }

    /** the answer was shown, nothing follows: the page is ready for the next input */
    done(): void {
        this.state = 'input';
        this.opened = false;
    }
}
