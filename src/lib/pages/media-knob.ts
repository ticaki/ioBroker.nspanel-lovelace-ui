/**
 * What the media page does differently for the panel model `knob` (src/lib/types/knob.ts): the position goes out as a
 * number and only when it jumps, the knob counts it on by itself.
 */
import { KNOB_MEDIA_POSITION_JUMP_S, knobMediaPositionAt, knobMediaTimes } from '../types/knob';

/** duration and position of a player in seconds, undefined = unknown */
export interface KnobMediaClock {
    duration: number;
    position: number;
}

/**
 * The position of a player now: the value of its state counted on by the age of the state while it plays. Media
 * adapters report the position every few seconds only, a page update in between would jump back otherwise.
 *
 * @param clock what the states say
 * @param clock.durationMs length in ms
 * @param clock.elapsedMs position in ms at the time of `ts`
 * @param clock.ts timestamp of the position, undefined = unknown
 * @param clock.playing true while it plays
 * @param now the time now
 * @returns duration and position in seconds (not rounded), undefined without a valid pair
 */
export function knobMediaClock(
    clock: { durationMs: number | null; elapsedMs: number | null; ts?: number; playing: boolean },
    now: number,
): KnobMediaClock | undefined {
    const { durationMs, elapsedMs, ts, playing } = clock;
    if (
        typeof durationMs !== 'number' ||
        typeof elapsedMs !== 'number' ||
        !(durationMs > 0) ||
        !(elapsedMs >= 0) ||
        // the player reports a new title and still the length of the one before
        elapsedMs > durationMs
    ) {
        return undefined;
    }
    const duration = durationMs / 1000;
    const age = playing && typeof ts === 'number' && now > ts ? now - ts : 0;
    // a state older than the title is no position, the player only did not report yet
    const position = Math.min(duration, elapsedMs / 1000 + (age < durationMs ? age / 1000 : 0));
    return knobMediaTimes(duration, position) ? { duration, position } : undefined;
}

/**
 * A position as text `[h:]m:ss` in ms, for players that report it as text.
 *
 * @param text the text
 * @returns ms, null for anything else
 */
export function parseMediaTime(text: string | null | undefined): number | null {
    const match = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})$/.exec((text ?? '').trim());
    if (!match) {
        return null;
    }
    return (Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000;
}

/**
 * Remembers what the knob was told about the position and tells whether it has to hear it again.
 */
export class KnobMediaPosition {
    private sent: { clock: KnobMediaClock | undefined; playing: boolean; at: number } | undefined;

    /** The page is shown again or the knob got nothing yet */
    reset(): void {
        this.sent = undefined;
    }

    /**
     * The times to send. As long as the player is where the knob counts it, these are the ones of the last message:
     * a message that is the same as the last one is not sent again.
     *
     * @param clock where the player is now, undefined = no times
     * @param playing true while it plays
     * @param now the time now
     * @returns `last` = the times of the last message (the knob is right), `now` = the current ones
     */
    times(
        clock: KnobMediaClock | undefined,
        playing: boolean,
        now: number,
    ): { last: KnobMediaClock | undefined; now: KnobMediaClock | undefined; jumped: boolean } {
        const sent = this.sent;
        if (!sent) {
            return { last: clock, now: clock, jumped: true };
        }
        let jumped = playing !== sent.playing || (clock === undefined) !== (sent.clock === undefined);
        if (!jumped && clock && sent.clock) {
            const counted = knobMediaPositionAt(sent.clock.position, sent.clock.duration, sent.playing, now - sent.at);
            jumped =
                Math.floor(clock.duration) !== Math.floor(sent.clock.duration) ||
                Math.abs(clock.position - counted) >= KNOB_MEDIA_POSITION_JUMP_S;
        }
        return { last: jumped ? clock : sent.clock, now: clock, jumped };
    }

    /**
     * A message went out.
     *
     * @param clock the times in it
     * @param playing the state in it
     * @param now the time now
     */
    told(clock: KnobMediaClock | undefined, playing: boolean, now: number): void {
        this.sent = { clock, playing, at: now };
    }
}
