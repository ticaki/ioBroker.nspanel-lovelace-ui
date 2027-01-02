import React from 'react';
import './knob.css';
import { DeviceFrame, offlineNotice, OVERLAY_DELAY_MS } from '../components/DeviceFrame';
import type { ConnectionStatus, HelloFrame } from '../protocol/types';
import { theme } from '../style/theme';
import { KnobCoverImages, KnobImages } from './images';
import type { KnobEngine } from './KnobEngine';
import { type CanvasMeasure, KnobRenderer } from './KnobRenderer';
import { SIZE } from './mount';
import { SelectPopup } from './popups';
import { cssFont, monoFont } from './text';

export interface KnobPanelProps {
    engine: KnobEngine;
    measure: CanvasMeasure;
    hello: HelloFrame;
    iconsLoaded: boolean;
    status: ConnectionStatus;
    byeReason: string | undefined;
    /** any input of the user, audio is only allowed after one */
    onInput: () => void;
}

interface KnobPanelState {
    viewportWidth: number;
    viewportHeight: number;
    brightness: number;
    language: 'de' | 'en';
    /** the connection is not open for a moment already */
    overlay: boolean;
}

/** height of the help below the display and the housing around it, css px */
const HELP_HEIGHT = 96;
const HOUSING = 10;
/** longest step of the engine in s, a longer pause (hidden tab) is made up for in several ones */
const MAX_TICK = 0.05;
const MAX_CATCH_UP = 300;
/** a hidden tab draws nothing, but timeouts and values to send go on */
const HIDDEN_INTERVAL_MS = 250;
/** a touch pad sends many small steps, this many px are one of the wheel */
const WHEEL_STEP = 40;
/** after this rest the next amount is a new movement */
const WHEEL_REST_MS = 120;
/** a button of the help that is held turns on */
const REPEAT_DELAY_MS = 400;
const REPEAT_MS = 70;

const HELP = {
    de: {
        turn: 'Mausrad oder ← → drehen',
        press: 'Maustaste oder Leertaste drücken, auch doppelt',
        hold: '0,6 s halten oder ⌫: eine Ebene zurück',
        left: 'Nach links drehen',
        button: 'Drücken',
        right: 'Nach rechts drehen',
    },
    en: {
        turn: 'Mouse wheel or ← → turns',
        press: 'Mouse button or space presses, also twice',
        hold: 'Hold for 0.6 s or ⌫: one level back',
        left: 'Turn left',
        button: 'Press',
        right: 'Turn right',
    },
} as const;

/** biggest display in css px, it has only 240 x 240 px to show */
const MAX_SIZE = 720;
/** most pixels of the canvas per side, the browser enlarges it beyond that */
const MAX_PIXELS = 960;
/** a backlight of a few percent can still be read, a monitor at a few percent cannot */
const DIMMED_MIN = 12;

/**
 * Size of the round display in the browser. It is drawn in the resolution of the screen, not enlarged pixel by pixel:
 * on the device nobody sees the pixels either.
 *
 * @param width free width in css px
 * @param height free height in css px
 * @param ratio screen pixels per css px
 * @returns width in css px and pixels of the canvas
 */
export function knobSize(width: number, height: number, ratio: number): { css: number; pixels: number } {
    const css = Math.max(120, Math.min(MAX_SIZE, Math.floor(Math.min(width, height))));
    const pixels = Math.round(css * (ratio > 0 ? ratio : 1));
    return { css, pixels: Math.max(SIZE, Math.min(MAX_PIXELS, pixels)) };
}

/**
 * Brightness for the filter of the stage.
 *
 * @param brightness 0-100 of the engine, 0 = the display is off
 */
export function shownBrightness(brightness: number): number {
    return brightness > 0 ? Math.max(DIMMED_MIN, brightness) : 0;
}

/**
 * The browser twin of the round `knob` panel: canvas with the display, the encoder on wheel, keys and mouse button,
 * and a help below it. Nothing on the display can be tapped, the device has no touch screen.
 */
export class KnobPanel extends React.Component<KnobPanelProps, KnobPanelState> {
    private readonly canvas = React.createRef<HTMLCanvasElement>();
    private renderer: KnobRenderer | undefined;
    private images: KnobImages | undefined;
    private covers: KnobCoverImages | undefined;
    private frame = 0;
    private interval: ReturnType<typeof setInterval> | undefined;
    private overlayTimer: ReturnType<typeof setTimeout> | undefined;
    private repeat: ReturnType<typeof setTimeout> | undefined;
    private last = 0;
    private wheelRest = 0;
    private lastWheel = 0;

    constructor(props: KnobPanelProps) {
        super(props);
        this.state = {
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            brightness: 100,
            language: props.engine.language,
            overlay: false,
        };
    }

    componentDidMount(): void {
        const images = new KnobImages({
            onChange: () => {
                this.props.engine.fadePicture();
                this.renderer?.setPicture(images.picture, images.size);
            },
        });
        this.images = images;
        const covers = new KnobCoverImages({
            onChange: () => {
                this.props.engine.fadeCover();
                this.renderer?.setCover(covers.picture);
            },
        });
        this.covers = covers;
        this.createRenderer();
        // a canvas does not wait for its fonts: everything is measured and drawn again when they are there
        document.fonts.addEventListener('loadingdone', this.onFonts);
        void Promise.all([cssFont(12), cssFont(14), monoFont(18)].map(font => document.fonts.load(font))).then(
            this.onFonts,
        );
        window.addEventListener('resize', this.onResize);
        window.addEventListener('wheel', this.onWheel, { passive: false });
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('pointerup', this.onPointerUp);
        window.addEventListener('pointercancel', this.onCancel);
        window.addEventListener('blur', this.onCancel);
        this.last = performance.now();
        this.frame = requestAnimationFrame(this.onFrame);
        this.interval = setInterval(this.onHiddenTick, HIDDEN_INTERVAL_MS);
        this.syncOverlay();
    }

    /** the layers have the resolution of the canvas, another size needs new ones */
    private createRenderer(): void {
        const canvas = this.canvas.current;
        if (canvas) {
            this.renderer = new KnobRenderer(canvas, this.props.measure.width);
            this.renderer.setPicture(this.images?.picture, this.images?.size);
            this.renderer.setCover(this.covers?.picture);
            this.setInfo();
        }
    }

    componentDidUpdate(prev: KnobPanelProps, prevState: KnobPanelState): void {
        if (this.size(prevState).pixels !== this.size().pixels) {
            this.createRenderer();
        }
        if (prev.iconsLoaded !== this.props.iconsLoaded) {
            this.renderer?.invalidate();
        }
        if (prev.status !== this.props.status || prev.byeReason !== this.props.byeReason) {
            this.syncOverlay();
        }
        if (prev.hello !== this.props.hello || prev.status !== this.props.status) {
            this.setInfo();
        }
    }

    componentWillUnmount(): void {
        document.fonts.removeEventListener('loadingdone', this.onFonts);
        window.removeEventListener('resize', this.onResize);
        window.removeEventListener('wheel', this.onWheel);
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('pointerup', this.onPointerUp);
        window.removeEventListener('pointercancel', this.onCancel);
        window.removeEventListener('blur', this.onCancel);
        cancelAnimationFrame(this.frame);
        clearInterval(this.interval);
        clearTimeout(this.overlayTimer);
        this.stopRepeat();
        this.images?.stop();
        this.covers?.stop();
    }

    // ---- time ----------------------------------------------------------------------------------------------------

    private readonly onFrame = (now: number): void => {
        this.frame = requestAnimationFrame(this.onFrame);
        const dt = this.advance(now);
        this.draw(dt);
    };

    private readonly onHiddenTick = (): void => {
        if (document.hidden) {
            this.advance(performance.now());
        }
    };

    private advance(now: number): number {
        const passed = Math.max(0, (now - this.last) / 1000);
        this.last = Math.max(this.last, now);
        for (let rest = Math.min(passed, MAX_CATCH_UP); rest > 0; rest -= MAX_TICK) {
            this.props.engine.tick(Math.min(rest, MAX_TICK));
        }
        return Math.min(passed, MAX_TICK);
    }

    private draw(dt: number): void {
        const { engine } = this.props;
        this.images?.want(engine.settings.imageBase, engine.saver.picture);
        // the cover belongs to the media page, also while the screensaver lies above it
        this.covers?.want(engine.settings.imageBase, engine.page.view === 'media' ? engine.page.media.cover : '');
        if (engine.brightness !== this.state.brightness || engine.language !== this.state.language) {
            this.setState({ brightness: engine.brightness, language: engine.language });
        }
        if (this.renderer?.render(engine, dt)) {
            this.describe();
        }
        engine.drawn();
    }

    /** the state as attributes: a canvas cannot be read by tests and screen readers */
    private describe(): void {
        const canvas = this.canvas.current;
        const { engine } = this.props;
        if (!canvas) {
            return;
        }
        canvas.dataset.page = engine.stateName;
        canvas.dataset.card = engine.scene === 'page' ? engine.page.card : engine.scene;
        canvas.dataset.title = engine.title;
        const popup = engine.overlay === 'popup' ? engine.popup : undefined;
        if (engine.overlay === 'light') {
            canvas.dataset.selected = engine.lampOption;
            canvas.dataset.level = engine.level;
        } else if (popup instanceof SelectPopup) {
            canvas.dataset.selected = String(popup.selected ?? '');
            canvas.dataset.level = '';
        } else if (popup) {
            canvas.dataset.selected = popup.option?.key ?? '';
            canvas.dataset.level = popup.level;
        } else if (engine.isList) {
            // the number of the selected entry, empty in the gap of the ellipse and in an empty list
            canvas.dataset.selected = String(engine.listSelected ?? '');
            canvas.dataset.level = '';
        } else if (engine.isMedia) {
            canvas.dataset.selected = engine.mediaOptions[engine.selected]?.key ?? '';
            canvas.dataset.level = engine.deck.level;
        } else if (engine.isAlarm) {
            // the state, never what is entered: the digit at the top would give the code away
            canvas.dataset.selected = '';
            canvas.dataset.level = engine.alarm.state;
        } else {
            canvas.dataset.selected = String(engine.selected);
            canvas.dataset.level = engine.heatFocus ? 'focus' : engine.second ? 'second' : '';
        }
        // a list: how it is drawn, its length and how many of its entries have arrived, for the page and for the popup
        const select = popup instanceof SelectPopup ? popup : undefined;
        canvas.dataset.listKind = select ? 'roller' : engine.isList ? engine.listKind : '';
        canvas.dataset.listTotal = select ? String(select.store.total) : engine.isList ? String(engine.listTotal) : '';
        canvas.dataset.listKnown = select ? String(select.store.known) : engine.isList ? String(engine.listKnown) : '';
        canvas.dataset.listActive = String(select?.active ?? '');
        // where the list stands, in entries
        const roll = select ? select.roll : engine.isList ? engine.roll : undefined;
        canvas.dataset.listPos = roll ? roll.pos.toFixed(2) : '';
        canvas.dataset.cover = engine.isMedia ? (this.covers?.id ?? '') : '';
        canvas.dataset.volume = engine.isMedia ? String(engine.deck.volume ?? '') : '';
        canvas.dataset.playing = engine.isMedia ? String(engine.deck.playing) : '';
        canvas.dataset.loading = String(engine.changing);
        // the page list: its generation (0 = none), its length and the entry the page selection stands on
        canvas.dataset.pageList = String(engine.pageListGeneration);
        canvas.dataset.pageTotal = String(engine.pageListTotal);
        canvas.dataset.pageSelection = String(engine.pageSelection ?? '');
        canvas.dataset.look = engine.overlay === 'note' ? (engine.note?.look ?? '') : '';
        canvas.dataset.picture = String(this.images?.picture !== undefined);
        canvas.dataset.saver = engine.scene === 'saver' ? engine.saverKind : '';
    }

    private readonly onFonts = (): void => {
        this.props.measure.clear();
        this.props.engine.relayout();
        this.renderer?.invalidate();
    };

    private setInfo(): void {
        if (this.renderer) {
            const { hello, status } = this.props;
            this.renderer.info = [
                ['Adapter', status],
                ['Name', hello.friendlyName || hello.name],
                ['Firmware', hello.tftVersion],
                ['Topic', hello.topic],
            ];
        }
    }

    // ---- input ---------------------------------------------------------------------------------------------------

    /** without a connection every input is dropped */
    private get offline(): boolean {
        return DeviceFrame.isOffline(this.props);
    }

    private turn(dir: 1 | -1, time: number): void {
        if (!this.offline) {
            this.props.onInput();
            this.props.engine.step(dir, time);
        }
    }

    private key(pressed: boolean): void {
        if (!pressed) {
            this.props.engine.key(false);
        } else if (!this.offline) {
            this.props.onInput();
            this.props.engine.key(true);
        }
    }

    /**
     * One notch of the wheel is one step. Touch pads, and the wheel on a Mac, send small amounts instead: the first one
     * after a rest is a step, in a flood of them every {@link WHEEL_STEP} px are one.
     */
    private readonly onWheel = (event: WheelEvent): void => {
        event.preventDefault();
        if (event.deltaY === 0) {
            return;
        }
        const dir = event.deltaY > 0 ? 1 : -1;
        const rested = event.timeStamp - this.lastWheel > WHEEL_REST_MS;
        this.lastWheel = event.timeStamp;
        const big = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || Math.abs(event.deltaY) >= WHEEL_STEP;
        if (big || rested) {
            this.wheelRest = 0;
            this.turn(dir, event.timeStamp);
            return;
        }
        this.wheelRest += event.deltaY;
        if (Math.abs(this.wheelRest) >= WHEEL_STEP) {
            this.wheelRest = 0;
            this.turn(dir, event.timeStamp);
        }
    };

    private readonly onKeyDown = (event: KeyboardEvent): void => {
        if (event.ctrlKey || event.altKey || event.metaKey) {
            return;
        }
        switch (event.key) {
            case 'ArrowRight':
                this.turn(1, event.timeStamp);
                break;
            case 'ArrowLeft':
                this.turn(-1, event.timeStamp);
                break;
            case ' ':
                if (!event.repeat) {
                    this.key(true);
                }
                break;
            case 'Backspace':
                if (!event.repeat && !this.offline) {
                    this.props.onInput();
                    this.props.engine.longPressNow();
                }
                break;
            default:
                return;
        }
        event.preventDefault();
    };

    private readonly onKeyUp = (event: KeyboardEvent): void => {
        if (event.key === ' ') {
            event.preventDefault();
            this.key(false);
        }
    };

    private readonly onPointerDown = (event: React.PointerEvent): void => {
        if (event.button === 0) {
            this.key(true);
        }
    };

    private readonly onPointerUp = (): void => {
        this.stopRepeat();
        this.key(false);
    };

    private readonly onCancel = (): void => {
        this.stopRepeat();
        this.props.engine.cancelKey();
    };

    private readonly onContextMenu = (event: React.MouseEvent): void => event.preventDefault();

    /** a button of the help turns once, and on while it is held */
    private startRepeat(dir: 1 | -1, wait: number): void {
        this.turn(dir, performance.now());
        this.repeat = setTimeout(() => this.startRepeat(dir, REPEAT_MS), wait);
    }

    private stopRepeat(): void {
        clearTimeout(this.repeat);
        this.repeat = undefined;
    }

    // ---- frame ---------------------------------------------------------------------------------------------------

    private readonly onResize = (): void =>
        this.setState({ viewportWidth: window.innerWidth, viewportHeight: window.innerHeight });

    /** the notice comes after a moment, the first connect does not flash it */
    private syncOverlay(): void {
        clearTimeout(this.overlayTimer);
        this.overlayTimer = undefined;
        if (!this.offline) {
            if (this.state.overlay) {
                this.setState({ overlay: false });
            }
            return;
        }
        this.props.engine.cancelKey();
        this.overlayTimer = setTimeout(() => this.setState({ overlay: true }), OVERLAY_DELAY_MS);
    }

    private renderHelpButton(label: string, sign: string, onDown: () => void): React.JSX.Element {
        return (
            <button
                type="button"
                tabIndex={-1}
                aria-label={label}
                title={label}
                onPointerDown={event => {
                    if (event.button === 0) {
                        onDown();
                    }
                }}
                style={{
                    width: 56,
                    height: 34,
                    borderRadius: 17,
                    border: '1px solid #3a3f46',
                    background: '#1b1e23',
                    color: '#dfe4ea',
                    font: `600 16px ${theme.fontFamily}`,
                    cursor: 'pointer',
                    touchAction: 'none',
                }}
            >
                {sign}
            </button>
        );
    }

    private renderHelp(): React.JSX.Element {
        const text = HELP[this.state.language];
        return (
            <div
                data-knob-help=""
                style={{
                    height: HELP_HEIGHT,
                    boxSizing: 'border-box',
                    padding: '10px 8px 0',
                    textAlign: 'center',
                    color: '#8b96a3',
                    fontSize: 12,
                    lineHeight: 1.35,
                }}
            >
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 6 }}>
                    {this.renderHelpButton(text.left, '↺', () => this.startRepeat(-1, REPEAT_DELAY_MS))}
                    {this.renderHelpButton(text.button, '●', () => this.key(true))}
                    {this.renderHelpButton(text.right, '↻', () => this.startRepeat(1, REPEAT_DELAY_MS))}
                </div>
                <div>
                    {text.turn} · {text.press}
                </div>
                <div>{text.hold}</div>
            </div>
        );
    }

    private size(state: KnobPanelState = this.state): { css: number; pixels: number } {
        return knobSize(
            state.viewportWidth - 2 * HOUSING,
            state.viewportHeight - HELP_HEIGHT - 2 * HOUSING,
            window.devicePixelRatio,
        );
    }

    render(): React.JSX.Element {
        const { brightness, overlay } = this.state;
        const { css: size, pixels } = this.size();
        const offline = overlay && this.offline;
        const filter = DeviceFrame.dimFilter(shownBrightness(brightness));
        return (
            <div
                data-device=""
                onContextMenu={this.onContextMenu}
                style={{
                    width: '100vw',
                    height: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#000',
                    overflow: 'hidden',
                    fontFamily: theme.fontFamily,
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                }}
            >
                <div
                    data-stage=""
                    onPointerDown={this.onPointerDown}
                    style={{
                        position: 'relative',
                        flex: '0 0 auto',
                        width: size,
                        height: size,
                        margin: HOUSING,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        background: '#000',
                        boxShadow: `0 0 0 ${HOUSING - 2}px #17191d`,
                        cursor: 'pointer',
                        touchAction: 'none',
                    }}
                >
                    <canvas
                        ref={this.canvas}
                        data-page="start"
                        width={pixels}
                        height={pixels}
                        style={{
                            display: 'block',
                            width: size,
                            height: size,
                            filter: offline ? DeviceFrame.offlineFilter(filter) : filter,
                            transition: 'filter 0.4s ease',
                        }}
                    />
                    {offline ? (
                        <div
                            data-overlay=""
                            style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '12%',
                                boxSizing: 'border-box',
                                textAlign: 'center',
                                color: '#ffb300',
                                fontSize: Math.max(12, size / 24),
                                lineHeight: 1.3,
                            }}
                        >
                            <span>{offlineNotice(this.props.status, this.props.byeReason, this.state.language)}</span>
                        </div>
                    ) : null}
                </div>
                {this.renderHelp()}
            </div>
        );
    }
}
