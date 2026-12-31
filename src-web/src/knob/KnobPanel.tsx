import React from 'react';
import './knob.css';
import { DeviceFrame, language, offlineNotice, OVERLAY_DELAY_MS } from '../components/DeviceFrame';
import type { ConnectionStatus, HelloFrame } from '../protocol/types';
import { theme } from '../style/theme';
import { KnobImages, loadBundledWeather } from './images';
import type { KnobEngine } from './KnobEngine';
import { type CanvasMeasure, KnobRenderer } from './KnobRenderer';
import { SIZE } from './mount';
import { cssFont } from './text';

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

/**
 * Scale of the round display: a whole number of screen pixels per pixel of the display, so it stays as sharp as the
 * device.
 *
 * @param width free width in css px
 * @param height free height in css px
 * @param ratio screen pixels per css px
 */
export function knobScale(width: number, height: number, ratio: number): number {
    const dpr = ratio > 0 ? ratio : 1;
    return Math.max(1, Math.floor((Math.min(width, height) * dpr) / SIZE)) / dpr;
}

/**
 * The browser twin of the round `knob` panel: canvas with the display, the encoder on wheel, keys and mouse button,
 * and a help below it. Nothing on the display can be tapped, the device has no touch screen.
 */
export class KnobPanel extends React.Component<KnobPanelProps, KnobPanelState> {
    private readonly canvas = React.createRef<HTMLCanvasElement>();
    private renderer: KnobRenderer | undefined;
    private images: KnobImages | undefined;
    private frame = 0;
    private interval: ReturnType<typeof setInterval> | undefined;
    private overlayTimer: ReturnType<typeof setTimeout> | undefined;
    private repeat: ReturnType<typeof setTimeout> | undefined;
    private last = 0;
    private wheelRest = 0;

    constructor(props: KnobPanelProps) {
        super(props);
        this.state = {
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            brightness: 100,
            overlay: false,
        };
    }

    componentDidMount(): void {
        const context = this.canvas.current?.getContext('2d', { willReadFrequently: true });
        if (context) {
            const renderer = new KnobRenderer(context, this.props.measure.width);
            renderer.language = language();
            this.renderer = renderer;
            const images = new KnobImages({
                onChange: () => {
                    this.props.engine.fadePicture();
                    renderer.setPicture(images.picture);
                },
                loadWeather: loadBundledWeather,
            });
            this.images = images;
            this.setInfo();
        }
        // a canvas does not wait for its fonts: everything is measured and drawn again when they are there
        document.fonts.addEventListener('loadingdone', this.onFonts);
        void Promise.all([document.fonts.load(cssFont(12)), document.fonts.load(cssFont(14))]).then(this.onFonts);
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

    componentDidUpdate(prev: KnobPanelProps): void {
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
        if (engine.brightness !== this.state.brightness) {
            this.setState({ brightness: engine.brightness });
        }
        if (this.renderer?.render(engine, dt)) {
            this.describe();
        }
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
        canvas.dataset.selected = engine.overlay === 'light' ? engine.lampOption : String(engine.selected);
        canvas.dataset.level =
            engine.overlay === 'light' ? engine.level : engine.heatFocus ? 'focus' : engine.second ? 'second' : '';
        canvas.dataset.loading = String(engine.changing);
        canvas.dataset.look = engine.overlay === 'note' ? (engine.note?.look ?? '') : '';
        canvas.dataset.picture = String(this.images?.picture !== undefined);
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

    private readonly onWheel = (event: WheelEvent): void => {
        event.preventDefault();
        if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(event.deltaY) < WHEEL_STEP) {
            this.wheelRest += event.deltaY;
            if (Math.abs(this.wheelRest) < WHEEL_STEP) {
                return;
            }
            this.turn(this.wheelRest > 0 ? 1 : -1, event.timeStamp);
            this.wheelRest = 0;
        } else if (event.deltaY !== 0) {
            this.turn(event.deltaY > 0 ? 1 : -1, event.timeStamp);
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
        const text = HELP[language()];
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

    render(): React.JSX.Element {
        const { viewportWidth, viewportHeight, brightness, overlay } = this.state;
        const scale = knobScale(
            viewportWidth - 2 * HOUSING,
            viewportHeight - HELP_HEIGHT - 2 * HOUSING,
            window.devicePixelRatio,
        );
        const size = SIZE * scale;
        const offline = overlay && this.offline;
        const filter = DeviceFrame.dimFilter(brightness);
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
                        width={SIZE}
                        height={SIZE}
                        style={{
                            display: 'block',
                            width: size,
                            height: size,
                            imageRendering: 'pixelated',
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
                                fontSize: Math.max(12, 14 * scale * 0.7),
                                lineHeight: 1.3,
                            }}
                        >
                            <span>{offlineNotice(this.props.status, this.props.byeReason, language())}</span>
                        </div>
                    ) : null}
                </div>
                {this.renderHelp()}
            </div>
        );
    }
}
