import React from 'react';
import { Buzzer } from './audio/buzzer';
import { registry } from './cards/registry';
import { cardStage } from './cards/stageLayout';
import { ConnectingScreen } from './components/ConnectingScreen';
import { DeviceFrame } from './components/DeviceFrame';
import { loadIconPaths } from './icons/iconData';
import { ALARM_INPUTS, type AlarmInput } from './knob/alarm';
import { KnobEngine } from './knob/KnobEngine';
import { KnobPanel } from './knob/KnobPanel';
import { CanvasMeasure } from './knob/KnobRenderer';
import { hardwareButtonEvent } from './protocol/commands';
import type { AnyPanelModel, ConnectionStatus, HelloFrame } from './protocol/types';
import { helloAllowsExtensions, helloShowsButtons, isCardModel, isPanelModel } from './protocol/types';
import { PanelStore, type StoreSnapshot } from './store/PanelStore';
import type { PanelTransport } from './transport/Transport';
import { WsTransport } from './transport/WsTransport';
import { isKnobModel } from '../../src/lib/types/knob';

export interface MockPanel {
    /** feeds one raw CustomSend payload into the store (`seq` optional, the mock records acks without it) */
    dispatch: (raw: string, seq?: number) => void;
    /** every event / ack the frontend sent, in order (`ack` or `event,…`) - acks stay the plain string `ack` */
    sent: string[];
    hello: HelloFrame;
}

declare global {
    interface Window {
        __panel?: MockPanel;
    }
}

export interface AppProps {
    /** topic or id of the panel, from the url */
    topic: string;
    /** `?mock=1`: no websocket, `window.__panel` drives the store (tests, screenshots) */
    mock?: boolean;
    /** overrides for the mock hello */
    mockModel?: AnyPanelModel;
    /** `buttons` of the mock hello (`?buttons=0` hides the hardware buttons), default true */
    mockButtons?: boolean;
    /** `extensions` of the mock hello (`?extensions=1` allows the web panel extensions), default false */
    mockExtensions?: boolean;
    /** how a code is entered on the alarm page of the mock `knob` */
    mockAlarmInput?: AlarmInput;
}

interface AppState {
    status: ConnectionStatus;
    /** reason of the `bye` frame that ended the connection, undefined while it is alive */
    byeReason: string | undefined;
    hello: HelloFrame | undefined;
    snapshot: StoreSnapshot;
    iconsLoaded: boolean;
    /** the model of the hello is the round `knob`: it has a user interface of its own instead of the cards */
    knob: KnobParts | undefined;
}

interface KnobParts {
    engine: KnobEngine;
    measure: CanvasMeasure;
}

/** Transport of the mock mode: records everything, delivers nothing */
class MockTransport implements PanelTransport {
    readonly sent: string[] = [];
    private statusCb: ((status: ConnectionStatus) => void) | undefined;
    connect(): void {
        this.statusCb?.('open');
    }
    disconnect(): void {}
    onHello(): void {}
    onCommand(): void {}
    onBuzzer(): void {}
    onStatus(cb: (status: ConnectionStatus) => void): void {
        this.statusCb = cb;
    }
    onBye(): void {}
    ack(): void {
        // the seq is not recorded: screenshot.mjs and the card workers compare against the plain string
        this.sent.push('ack');
    }
    recv(payload: string): void {
        this.sent.push(payload);
    }
}

/**
 * The topic (or id) of the panel is the whole path: Tasmota topics may contain slashes
 * (`nspanel/ns_panel6`), so `/nspanel/ns_panel6` and `/nspanel%2Fns_panel6` both work.
 *
 * @param location the page location
 */
export function topicFromLocation(location: Location = window.location): string {
    const path = location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
    try {
        return decodeURIComponent(path);
    } catch {
        return path;
    }
}

export function mockFromLocation(location: Location = window.location): boolean {
    const mock = new URLSearchParams(location.search).get('mock');
    return mock !== null && mock !== '0' && mock !== 'false';
}

/** `?model=us-p` (or `web-p`, `web-l`, `knob`, …) - model of the mock hello, `eu` by default */
export function mockModelFromLocation(location: Location = window.location): AnyPanelModel {
    const model = new URLSearchParams(location.search).get('model');
    return isPanelModel(model) ? model : 'eu';
}

/** `?buttons=0` (or `false`) - the mock hello hides the hardware buttons, shown by default */
export function mockButtonsFromLocation(location: Location = window.location): boolean {
    const buttons = new URLSearchParams(location.search).get('buttons');
    return buttons !== '0' && buttons !== 'false';
}

/** `?extensions=1` (or `true`) - the mock hello allows the web panel extensions, off by default like the option */
export function mockExtensionsFromLocation(location: Location = window.location): boolean {
    const extensions = new URLSearchParams(location.search).get('extensions');
    return extensions === '1' || extensions === 'true';
}

/**
 * `?alarmInput=0|1|2` - how a code is entered on the alarm page of the mock `knob`, whatever `knobCfg` says;
 * undefined without a valid value.
 */
export function mockAlarmInputFromLocation(location: Location = window.location): AlarmInput | undefined {
    const value = new URLSearchParams(location.search).get('alarmInput');
    return value === null || value === '' ? undefined : ALARM_INPUTS[Number(value)];
}

export class App extends React.Component<AppProps, AppState> {
    private readonly transport: PanelTransport;
    private readonly store: PanelStore;
    private readonly buzzer = new Buzzer();
    /** takes the commands instead of the store while the model is `knob` */
    private knob: KnobParts | undefined;
    private unsubscribe: (() => void) | undefined;

    constructor(props: AppProps) {
        super(props);
        const transport = props.mock ? new MockTransport() : new WsTransport(props.topic);
        this.transport = transport;
        this.store = new PanelStore({
            registry,
            recv: payload => this.transport.recv(payload),
            ack: seq => this.transport.ack(seq),
            log: message => console.debug(`[panel] ${message}`),
        });
        this.state = {
            status: 'connecting',
            byeReason: undefined,
            hello: undefined,
            snapshot: this.store.getSnapshot(),
            iconsLoaded: false,
            knob: undefined,
        };
        if (props.mock && transport instanceof MockTransport) {
            const model = props.mockModel ?? 'eu';
            const hello: HelloFrame = {
                t: 'hello',
                model,
                topic: props.topic,
                name: 'mock',
                friendlyName: 'Mock panel',
                tftVersion: isKnobModel(model) ? '0.0.9' : '5.1.1',
                kind: 'web',
                buttons: props.mockButtons ?? true,
                extensions: props.mockExtensions ?? false,
            };
            window.__panel = {
                dispatch: this.dispatch,
                sent: transport.sent,
                hello,
            };
            this.onHello(hello);
            // setState is not applied in the constructor: keep the mock hello in the initial state
            this.state = { ...this.state, hello, snapshot: this.store.getSnapshot(), knob: this.knob };
        }
    }

    componentDidMount(): void {
        this.unsubscribe = this.store.subscribe(() => this.setState({ snapshot: this.store.getSnapshot() }));
        this.transport.onStatus(status => this.setState({ status }));
        this.transport.onHello(hello => this.onHello(hello));
        this.transport.onBye(reason => this.setState({ byeReason: reason }));
        this.transport.onCommand(this.dispatch);
        this.transport.onBuzzer(payload => this.buzzer.play(payload));
        void loadIconPaths().then(() => this.setState({ iconsLoaded: true }));
        this.transport.connect();
    }

    componentWillUnmount(): void {
        this.unsubscribe?.();
        this.transport.disconnect();
        this.store.destroy();
    }

    /** a command of the adapter, for the knob or for the cards */
    private readonly dispatch = (raw: string, seq?: number): void => {
        if (this.knob) {
            this.knob.engine.dispatch(raw, seq);
        } else {
            this.store.dispatch(raw, seq);
        }
    };

    private createKnob(): KnobParts {
        const measure = new CanvasMeasure();
        const engine = new KnobEngine({
            recv: payload => this.transport.recv(payload),
            ack: seq => this.transport.ack(seq),
            measure: measure.width,
            log: message => console.debug(`[knob] ${message}`),
        });
        if (this.props.mock && this.props.mockAlarmInput) {
            engine.alarmInput = this.props.mockAlarmInput;
        }
        return { engine, measure };
    }

    private onHello(hello: HelloFrame): void {
        // resets to the startup page and sends the startup event (tftVersion may be 1.0.0)
        if (isKnobModel(hello.model)) {
            this.knob ??= this.createKnob();
            this.knob.engine.reset(hello.tftVersion);
        } else {
            this.knob = undefined;
            const model = isCardModel(hello.model) ? hello.model : 'eu';
            this.store.reset(model, hello.tftVersion, helloAllowsExtensions(hello));
        }
        this.setState({ hello, byeReason: undefined, snapshot: this.store.getSnapshot(), knob: this.knob });
    }

    private readonly onKnobInput = (): void => this.buzzer.enable();

    private readonly onTouch = (): void => {
        // audio is only allowed after a user gesture
        this.buzzer.enable();
        this.store.touch();
    };

    private readonly onHardwareButton = (button: 1 | 2): void => {
        this.buzzer.enable();
        this.store.send(hardwareButtonEvent(button));
    };

    private renderPage(): React.ReactNode {
        const { page, global } = this.state.snapshot;
        if (!page.module) {
            return (
                <div style={{ position: 'absolute', inset: 0, padding: 16, color: '#ff8a65', fontSize: 16 }}>
                    unknown pageType: {page.pageType}
                </div>
            );
        }
        const Component = page.module.Component;
        // a card without a layout of its own for a web model is drawn in its base geometry,
        // centred horizontally at the top of the stage (see `cards/stageLayout.ts`)
        const stage = cardStage(page.pageType, global.model);
        return (
            <div
                data-card-stage={stage.model}
                style={{
                    position: 'absolute',
                    left: stage.left,
                    top: stage.top,
                    width: stage.width,
                    height: stage.height,
                    overflow: 'hidden',
                }}
            >
                <Component
                    key={page.pageType}
                    model={page.model}
                    ctx={{ pageType: page.pageType, pageArgs: page.pageArgs }}
                    global={stage.model === global.model ? global : { ...global, model: stage.model }}
                    send={this.store.send}
                    press={this.store.press}
                    openPopup={this.store.openPopup}
                />
            </div>
        );
    }

    render(): React.JSX.Element {
        const { snapshot, status, byeReason, knob, hello } = this.state;
        if (knob && hello) {
            return (
                <KnobPanel
                    engine={knob.engine}
                    measure={knob.measure}
                    hello={hello}
                    iconsLoaded={this.state.iconsLoaded}
                    status={status}
                    byeReason={byeReason}
                    onInput={this.onKnobInput}
                />
            );
        }
        if (!hello) {
            // the model is not known yet: no display of another model that jumps into the right one
            return (
                <ConnectingScreen
                    status={status}
                    byeReason={byeReason}
                />
            );
        }
        return (
            <DeviceFrame
                model={snapshot.global.model}
                brightness={this.store.brightness}
                status={status}
                byeReason={byeReason}
                onTouch={this.onTouch}
                onHardwareButton={this.onHardwareButton}
                showButtons={helloShowsButtons(this.state.hello)}
            >
                {this.state.iconsLoaded ? this.renderPage() : null}
            </DeviceFrame>
        );
    }
}
