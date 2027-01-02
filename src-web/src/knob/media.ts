/**
 * The media page (`cardMedia`) of the knob: what its `entityUpd` says plus everything the knob keeps by itself - the
 * volume and the state it set a moment ago, the position it counts on, the levels (unfocused, selection, setting the
 * volume) and the time of the scrolling texts. Behaviour and numbers are those of the firmware (`nlui_ui.h`).
 */
import {
    KNOB_MEDIA_HOLD_MS,
    KNOB_MEDIA_ICONS,
    KNOB_MEDIA_VOLUME_SHOW_MS,
    type KnobMedia,
    type KnobMediaOption,
    knobMediaOptionKey,
    knobMediaRing,
    type KnobMode,
    type KnobText,
    parseKnobColors,
    parseKnobMedia,
} from '../../../src/lib/types/knob';
import { color565ToRgb } from '../protocol/color';
import { COLORS, onMetal, type RGB } from './colors';
import { type Follow, FOLLOW_SPAN, followPos, followReport, followRest, followTurn, newFollow } from './follow';
import { clamp, smooth } from './motion';

/** geometry of the page, the numbers of the draft (`sim/seiten/media.html`) */
export const MEDIA = {
    /** cover without and with the arch: radius and middle */
    cover: { radius: 56, y: 96, radiusArch: 37, yArch: 118 },
    /** headline */
    head: { y: 31, width: 94 },
    /** times left and right of the cover, without and with the arch */
    times: { x: 39, y: 142, xArch: 56, yArch: 130, width: 52 },
    /** title and artist: middle of the line and width of its field */
    lines: [
        { y: 169, size: 16, field: 182 },
        { y: 187, size: 12, field: 158 },
    ],
    /** third line */
    volume: { y: 204, width: 118 },
    /** volume scale at the top of the rim */
    scale: { half: 60, radius: 104, width: 10 },
    /** progress in the rim: starts bottom left, runs over the bottom, degrees */
    progress: { from: 246, span: 132 },
    /** scrolling text: px per second, seconds it stands at both ends, seconds of the way back */
    scroll: { speed: 24, stand: 2, back: 0.6 },
} as const;

/**
 * How long one run of a scrolling line takes.
 *
 * @param over px the line is wider than its field
 * @returns seconds, 0 for a line that fits
 */
export function marqueeTurn(over: number): number {
    const { speed, stand, back } = MEDIA.scroll;
    return over > 0 ? 2 * stand + back + over / speed : 0;
}

/**
 * Where a scrolling line stands: 2 s at its start, with 24 px/s to its end, 2 s there, softly back in 0.6 s.
 *
 * @param t seconds since the run began
 * @param over px the line is wider than its field
 * @returns px the line is moved to the left, whole ones: the text stays sharp
 */
export function marqueeOffset(t: number, over: number): number {
    const { speed, stand, back } = MEDIA.scroll;
    if (over <= 0 || t < stand || t >= marqueeTurn(over)) {
        return 0;
    }
    const run = over / speed;
    const u = t - stand;
    return Math.floor(u < run ? u * speed : u < run + stand ? over : over * (1 - smooth((u - run - stand) / back)));
}

/**
 * The offsets of title and artist: first the title runs, then the artist, never both.
 *
 * @param time seconds the texts are running
 * @param over px each line is wider than its field
 * @returns px per line
 */
export function marqueeOffsets(time: number, over: readonly [number, number]): [number, number] {
    const first = marqueeTurn(over[0]);
    const round = first + marqueeTurn(over[1]);
    if (round <= 0) {
        return [0, 0];
    }
    const t = time % round;
    return [marqueeOffset(t, over[0]), marqueeOffset(t - first, over[1])];
}

/** an option as it is drawn on the arch */
export interface MediaOptionView {
    /** stays the same from message to message */
    key: string;
    option: KnobMediaOption;
    /** character of the icon font */
    icon: string;
    text: string;
    color: RGB;
    top?: RGB;
}

/** what the engine tells the page every frame */
export interface MediaTick {
    /** the page of the engine is a media page, shown or behind the screensaver */
    page: boolean;
    /** it is shown */
    shown: boolean;
    browse: boolean;
    direct: boolean;
    /** nothing moves and nothing lies above the page: the texts may scroll */
    still: boolean;
    /** the focus timeout is over */
    timeout: boolean;
    /** the page stands completely behind the page selection: entered again the texts start at their beginning */
    damped: boolean;
}

export class MediaDeck {
    media: KnobMedia = parseKnobMedia([]);
    /** the volume that is shown, undefined = the player has none */
    volume: number | undefined;
    playing = false;
    /** seconds, counted on while it plays */
    position = 0;
    /** seconds, 0 = unknown: no times and no progress */
    duration = 0;
    /** the arch with the options is there */
    selecting = false;
    /** "select at once": the option volume was pressed, turning sets it */
    adjusting = false;
    /** seconds the volume display still stays */
    volumeOpen = 0;
    /** 0-1: part of the arch and of the volume display */
    arch = 0;
    scale = 0;
    /** 0-1, the end of the volume scale on its way */
    volumeShown = 0;
    /** seconds the texts are scrolling */
    scroll = 0;
    /** counts everything that changes the picture at once */
    serial = 0;
    /** the unrounded place of the volume scale (`follow.ts`) */
    follow: Follow = newFollow();
    private volumeHold = 0;
    private playHold = 0;
    private textKey = '';

    /**
     * New content. Volume and state do not count while an input of its own is held.
     *
     * @param media what the message says
     */
    content(media: KnobMedia): void {
        const key = `${media.title}\n${media.artist}`;
        if (key !== this.textKey) {
            // a new title starts at its beginning
            this.textKey = key;
            this.scroll = 0;
        }
        this.media = media;
        this.duration = media.duration ?? 0;
        this.position = media.position ?? 0;
        if (this.playHold <= 0) {
            this.playing = media.playing;
        }
        if (this.volumeHold <= 0) {
            this.volume = media.volume;
            followReport(this.follow, media.volume ?? 0);
            if (this.volumeOpen <= 0) {
                // while the scale is to be seen it glides there
                this.volumeShown = this.volumePart;
            }
        }
        this.serial++;
    }

    /** where the volume scale ends, 0-1: the place the wheel put it at as long as it counts */
    get volumePart(): number {
        return this.volume !== undefined && this.volume > 0 ? followPos(this.follow, this.volume) / 100 : 0;
    }

    /**
     * The same page got new content: the scale stays where the wheel put it.
     *
     * @param follow the place before the content was taken over
     */
    keepFollow(follow: Follow): void {
        this.follow = follow;
        if (this.volumeHold <= 0) {
            followReport(this.follow, this.volume ?? 0);
        }
        if (this.volumeHold <= 0 && this.volumeOpen <= 0) {
            this.volumeShown = this.volumePart;
        }
    }

    /**
     * Another page or the page entered again: levels and hold times start anew.
     *
     * @param direct operating mode "select at once"
     */
    fresh(direct: boolean): void {
        this.volumeHold = 0;
        this.playHold = 0;
        this.enter(direct);
        // what was held back counts now; the position goes on as it was counted
        this.playing = this.media.playing;
        this.volume = this.media.volume;
        this.volumeShown = this.volumePart;
        this.serial++;
    }

    /**
     * The page at rest: unfocused, with "select at once" the selection.
     *
     * @param direct operating mode "select at once"
     */
    enter(direct: boolean): void {
        this.selecting = direct;
        this.adjusting = false;
        this.volumeOpen = 0;
        this.scale = 0;
        this.arch = direct ? 1 : 0;
    }

    /** turning sets the volume instead of selecting */
    get turnsVolume(): boolean {
        return !this.selecting || this.adjusting;
    }

    /** `` = unfocused, `select` = the arch, `volume` = setting the volume with "select at once" */
    get level(): '' | 'select' | 'volume' {
        return this.adjusting ? 'volume' : this.selecting ? 'select' : '';
    }

    /** progress 0-1, -1 = none */
    get part(): number {
        return this.duration > 0 ? clamp(this.position / this.duration, 0, 1) : -1;
    }

    /**
     * A step of the encoder while it sets the volume.
     *
     * @param dir 1 = right, louder
     * @param steps steps of the volume with the turn acceleration; 0 = it is off, the scale follows the wheel: it takes
     *   120 degrees for 0 to 100 %, so a step is 5 %
     * @returns the volume to send, undefined when nothing changed
     */
    turn(dir: 1 | -1, steps: number): number | undefined {
        if (this.volume === undefined) {
            // a player without a volume: turning does nothing
            return undefined;
        }
        let next: number;
        if (steps <= 0) {
            next = Math.round(followTurn(this.follow, dir, this.volume, 0, 100, FOLLOW_SPAN.volume, 1));
        } else {
            this.follow.on = false;
            next = clamp(this.volume + dir * steps, 0, 100);
        }
        this.volumeOpen = KNOB_MEDIA_VOLUME_SHOW_MS / 1000;
        // the time starts again with every step
        this.volumeHold = KNOB_MEDIA_HOLD_MS / 1000;
        if (next === this.volume) {
            return undefined;
        }
        this.volume = next;
        return next;
    }

    /** everything turning changes, see `slip.ts` */
    stand(): () => void {
        const { volume, volumeHold, volumeOpen } = this;
        const follow = { ...this.follow };
        return () => {
            this.volume = volume;
            this.volumeHold = volumeHold;
            this.volumeOpen = volumeOpen;
            this.follow = follow;
        };
    }

    /** pause / play was pressed: the other state is shown at once, the one of the adapter does not count for a while */
    togglePlay(): void {
        this.playing = !this.playing;
        this.playHold = KNOB_MEDIA_HOLD_MS / 1000;
        this.serial++;
    }

    /** the option volume was pressed */
    adjust(): void {
        this.adjusting = true;
        this.volumeOpen = KNOB_MEDIA_VOLUME_SHOW_MS / 1000;
    }

    /**
     * One level back.
     *
     * @param direct operating mode "select at once"
     * @returns false when there is none: the page selection follows
     */
    back(direct: boolean): boolean {
        if (this.adjusting) {
            this.adjusting = false;
            this.volumeOpen = 0;
            return true;
        }
        if (this.selecting && !direct) {
            this.selecting = false;
            return true;
        }
        return false;
    }

    /**
     * Time goes on.
     *
     * @param dt seconds
     * @param c what the engine shows
     * @returns true when the selection has to go back to its rest position
     */
    tick(dt: number, c: MediaTick): boolean {
        if (!c.page) {
            this.volumeHold = 0;
            this.playHold = 0;
            return false;
        }
        if (this.volumeHold > 0) {
            this.volumeHold -= dt;
            if (this.volumeHold <= 0) {
                // from now on the adapter counts again
                this.volumeHold = 0;
                this.volume = this.media.volume;
                followReport(this.follow, this.volume ?? 0);
            }
        }
        if (this.playHold > 0) {
            this.playHold -= dt;
            if (this.playHold <= 0) {
                this.playHold = 0;
                if (this.playing !== this.media.playing) {
                    this.playing = this.media.playing;
                    this.serial++;
                }
            }
        }
        if (this.playing && this.duration > 0) {
            // also dimmed and behind the screensaver
            this.position = Math.min(this.position + dt, this.duration);
        }
        followRest(this.follow, dt);
        const wanted = this.volumePart;
        const shown = this.volumeShown + (wanted - this.volumeShown) * (1 - Math.exp(-dt / 0.045));
        this.volumeShown = Math.abs(shown - wanted) < 0.002 ? wanted : shown;
        if (!c.shown) {
            return false;
        }
        if (c.browse) {
            if (c.damped) {
                this.scroll = 0;
            }
            this.enter(c.direct);
            return false;
        }
        if (this.volumeOpen > 0) {
            this.volumeOpen -= dt;
            if (this.volumeOpen <= 0) {
                // 4 s after the last step
                this.volumeOpen = 0;
                this.adjusting = false;
            }
        }
        if (this.volume === undefined) {
            this.volumeOpen = 0;
            this.adjusting = false;
        }
        let home = false;
        if (c.timeout && this.selecting && !this.adjusting) {
            if (c.direct) {
                home = true;
            } else {
                this.selecting = false;
            }
        }
        // never both at once: when the selection opens while the volume display is there, the display fades out first
        // (0.08 s), then the arch comes and the cover shrinks. The other way round the arch goes first
        const arch = this.selecting && !this.adjusting;
        const open = this.volumeOpen > 0;
        this.scale = clamp(this.scale + (open ? (this.arch <= 0 ? dt / 0.2 : 0) : -dt / (arch ? 0.08 : 0.2)), 0, 1);
        this.arch = clamp(this.arch + (!arch ? -dt : this.scale <= 0 ? dt : 0) / 0.22, 0, 1);
        if (c.still && this.volumeOpen <= 0 && this.scale <= 0) {
            this.scroll += dt;
        }
        return home;
    }

    /**
     * The options by their place in the ring: pause/play, previous, ..., next.
     *
     * @param mode operating mode
     * @param text texts of the user interface
     * @returns the options as they are drawn
     */
    options(mode: KnobMode, text: (key: KnobText) => string): MediaOptionView[] {
        const { media } = this;
        const white = COLORS.white;
        return knobMediaRing(media, mode).map((option): MediaOptionView => {
            const key = knobMediaOptionKey(option);
            switch (option.kind) {
                case 'pause': {
                    const own = this.playing ? KNOB_MEDIA_ICONS.pause : KNOB_MEDIA_ICONS.play;
                    // the icon of the adapter as long as it says the same as the knob
                    const icon =
                        this.playing === media.playing && this.playHold <= 0 && media.playIcon ? media.playIcon : own;
                    return { key, option, icon, text: text(this.playing ? 'pause' : 'play'), color: white };
                }
                case 'next':
                    return { key, option, icon: KNOB_MEDIA_ICONS.next, text: text('next'), color: white };
                case 'previous':
                    return { key, option, icon: KNOB_MEDIA_ICONS.previous, text: text('previous'), color: white };
                case 'volume':
                    return { key, option, icon: KNOB_MEDIA_ICONS.volume, text: text('volume'), color: white };
                case 'off':
                    return { key, option, icon: KNOB_MEDIA_ICONS.power, text: text('off'), color: COLORS.red };
                case 'shuffle':
                    return {
                        key,
                        option,
                        icon: media.shuffleIcon,
                        text: text('shuffle'),
                        color: media.shuffle ? COLORS.blue : COLORS.off,
                    };
                case 'item': {
                    const { item } = option;
                    const colors = parseKnobColors(item.color);
                    const view: MediaOptionView = {
                        key,
                        option,
                        icon: item.icon || KNOB_MEDIA_ICONS.music,
                        // a text item shows its value
                        text: item.type === 'text' && item.value !== '' ? item.value : item.name,
                        color: onMetal(colors ? color565ToRgb(colors.bottom) : white, 2.5),
                    };
                    if (colors?.top !== undefined) {
                        view.top = onMetal(color565ToRgb(colors.top), 2.5);
                    }
                    return view;
                }
            }
            return { key, option, icon: '', text: '', color: white };
        });
    }
}
