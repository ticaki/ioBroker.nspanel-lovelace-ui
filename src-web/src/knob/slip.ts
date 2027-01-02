/**
 * Who presses the button turns it a little along. So everywhere on the knob: what counts for a press is how everything
 * stood {@link SLIP_TIME} before it. The selection goes back there, a value that was set in this time as well, as long
 * as it was not sent yet. Once something is out the value that was sent last stays: display and adapter say the same.
 *
 * The {@link SlipGuard} keeps the stands in front of the last steps, the engine says what belongs to one and how it is
 * put back.
 */
import type { RingState } from './motion';

/** seconds in front of a press in which steps do not count */
export const SLIP_TIME = 0.3;

/**
 * Puts a stand back.
 *
 * @param undone the steps that were made since, the sign is the direction
 * @returns what the one who took it back has to know: a step in this time has lit a dimmed page
 */
export type SlipBack = (undone: number) => boolean;

interface Stand {
    /** time it was kept at */
    at: number;
    /** what was shown, another view has nothing to do with it */
    view: string;
    /** values that had been sent */
    sent: number;
    /** sum of the steps before it */
    steps: number;
    back: SlipBack;
}

export class SlipGuard {
    private stands: Stand[] = [];
    private time = 0;
    private sent = 0;
    private steps = 0;

    /** @param dt seconds */
    tick(dt: number): void {
        this.time += dt;
        const last = this.stands.at(-1);
        if (last && this.time - last.at >= SLIP_TIME) {
            // also nothing of a code stays longer than needed
            this.stands = [];
        }
    }

    /** a value that was set by turning has just been sent */
    valueSent(): void {
        this.sent++;
    }

    /**
     * In front of every step. Steps of the same moment share one stand.
     *
     * @param dir the step that follows
     * @param view text that is the same as long as the same thing is shown
     * @param stand keeps everything turning can change
     */
    keep(dir: 1 | -1, view: string, stand: () => SlipBack): void {
        const { time, sent, steps } = this;
        this.steps += dir;
        this.stands = this.stands.filter(q => time - q.at < SLIP_TIME);
        const last = this.stands.at(-1);
        if (last?.at !== time || last.view !== view || last.sent !== sent) {
            this.stands.push({ at: time, view, sent, steps, back: stand() });
        }
    }

    /**
     * The button goes down: the oldest stand of the last {@link SLIP_TIME} that still belongs to what is shown, and since
     * which nothing was sent, is put back.
     *
     * @param view what is shown now
     * @returns true = the page was dimmed then
     */
    take(view: string): boolean {
        const stand = this.stands.find(q => this.time - q.at < SLIP_TIME && q.view === view && q.sent === this.sent);
        this.stands = [];
        return stand ? stand.back(this.steps - stand.steps) : false;
    }
}

/**
 * The target of an endless ring in the turn the picture is in now: meanwhile both can have been moved by whole turns.
 *
 * @param target the target that was kept
 * @param pos where the picture is now
 * @param places places of a turn, 0 = the ring has two ends
 */
export function sameTurn(target: number, pos: number, places: number): number {
    return places > 0 ? target + places * Math.round((pos - target) / places) : target;
}

/**
 * A ring goes back to where it stood: the picture glides there from where it is, only a long way is skipped.
 *
 * @param now the ring as it is
 * @param before the ring as it was kept
 * @param places places of a turn, 0 = it has two ends
 */
export function ringBack(now: RingState, before: RingState, places: number): RingState {
    const target = sameTurn(before.target, now.pos, places);
    return { ...before, target, pos: Math.abs(now.pos - target) > 6 ? target : now.pos, speed: now.speed };
}
