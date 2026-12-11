import React from 'react';
import { FitText } from '../../components/FitText';
import { Icon } from '../../components/Icon';
import { IconText } from '../../components/IconText';
import { color565ToCss } from '../../protocol/color';
import type { Entity6, GlobalState } from '../../protocol/types';
import { isPortrait, stageSize, theme } from '../../style/theme';
import type { CardProps } from '../CardContract';
import {
    CLOCK_BLINK_MS,
    INDICATOR_LONG_PRESS_MS,
    LONG_PRESS_BLINK_MS,
    NOTIFY_BLINK_MS,
    clockColor,
    indicatorLongPressAllowed,
    indicatorRelease,
    infoIconRelease,
    isDarkWakeTouch,
    longPressStillPossible,
    nextTap,
    notifyBackground,
    swipeAction,
    touchClearsNotify,
    type TapState,
} from './interaction';
import {
    ADVANCED_PORTRAIT_SEPARATOR,
    advancedIndicatorCells,
    easyviewBars,
    easyviewColumns,
    isHmiPortrait,
    isWebPortrait,
    landscapeWidth,
    notifyTextBox,
    portraitColumns,
    rowColumns,
    standardColumns,
    tilesGeometry,
    uspAdvancedColumns,
    uspEasyviewColumns,
    uspStandardColumns,
    type Box,
    type Column,
} from './layout';
import { NEXTION_FONTS } from '../../protocol/fonts';
import {
    indicatorTextColorIndex,
    indicatorTextLayout,
    isBlankEntity,
    splitAreas,
    splitTime,
    tilesIconSize,
    type ScreensaverAreas,
    type ScreensaverLayout,
    type ScreensaverModel,
    type ScreensaverNotify,
    type StatusIcon,
} from './parse';

/**
 * Distance from the top of a text box (`lineHeight: 1`) to the top of its capital letters,
 * as a fraction of the font size. Used to place text by the cap top measured on the HMI.
 */
const CAP_TOP = 0.13;

/** Size of the indicator icons of the tiles layout (in the font of the HMI fields f1Icon..) */
const TILES_ICON = 66;

/** font of the indicator fields f1Icon..f7Icon of screensaver5 */
const TILES_INDICATOR_FONT = 4;

/**
 * indicator with text (tiles, text bit of the long press mask) on the landscape models (eu, us-l, web-l): height of
 * the icon box f<n>Top of the HMI - the text box f<n>Txt starts right below it
 */
const TILES_TEXT_ICON_BOX = 68;

/** indicator with text: height of the icon box on the portrait models (us-p, web-p) */
const TILES_TEXT_ICON_BOX_PORTRAIT = 80;

/**
 * indicator with text: top of the icon in its box - the font 4 line top aligned instead of centred in the 107 px cell
 * (13 px higher than without text)
 */
const TILES_TEXT_ICON_TOP = 1;

/**
 * indicator with text: font of the text below the icon - landscape font 0 (24 px, its line top aligned in the 26 px
 * box), portrait font 2 (32 px, the line fills the 32 px box)
 */
const TILES_TEXT_FONT = 0;

/** indicator with text: font of the text below the icon on the portrait models */
const TILES_TEXT_FONT_PORTRAIT = 2;

/** web-p: the bottom rows of the standard and alternate layout (107 px each, like tiles) */
const PORTRAIT_STANDARD_ROWS: readonly number[] = [420, 527];

/** Positions of label, icon and value of a bottom column; relative to `Column.top` in the portrait layouts */
interface BottomStyle {
    labelTop: number;
    labelSize: number;
    iconTop: number;
    iconSize: number;
    valueTop: number;
    valueSize: number;
}

/** web-p: label, icon and value of a bottom column relative to its row (107 px, like the tiles bottom row) */
const PORTRAIT_BOTTOM: BottomStyle = {
    labelTop: 7,
    labelSize: 18,
    iconTop: 34,
    iconSize: 30,
    valueTop: 73,
    valueSize: 18,
};

/** Position of the heading and the text of a notification */
interface NotifyStyle {
    /** cap top of the heading */
    headingTop: number;
    headingSize: number;
    /** cap top of the first text line */
    textTop: number;
    textSize: number;
    lineHeight: number;
    lines: number;
    /** `undefined` = transparent (the notification replaces the row), otherwise drawn over the page */
    cover?: { top: number; height: number };
    /**
     * the area of `tNotifyHead` + `tNotifyText` of the HMI (full width) that takes the background of the notification
     * (field 5 of `notify~`), stage y; default: the cover
     */
    area?: { top: number; bottom: number };
    /** `true` in a portrait layout (full stage width), landscape otherwise */
    portrait?: boolean;
}

interface PointerStart {
    x: number;
    y: number;
}

/** state of the screensaver card */
interface ScreensaverState {
    /**
     * phase of the blinking clock while a held indicator tile is armed for the long press
     * ({@link longPressBlinkColor}), undefined: not armed, the clock has its colour
     */
    blinkPhase: number | undefined;
    /**
     * phase of the red/white blinking of the clock the adapter asks for (field 7 of `statusUpdate`), undefined: off.
     * A long press ({@link blinkPhase}) has priority.
     */
    alertPhase: number | undefined;
    /** phase of the blinking background of the notification (fields 5/6 of `notify~`), undefined: off */
    notifyPhase: number | undefined;
    /**
     * the notification was cleared by a touch like on the HMI ({@link touchClearsNotify}) - hidden until the next
     * `notify~` or `pageType~` gives a new one
     */
    notifyCleared: boolean;
}

/** Top of a text box whose capital letters start at `capTop` */
function textTop(capTop: number, fontSize: number): number {
    return Math.round(capTop - fontSize * CAP_TOP);
}

/**
 * The screensaver: time, date, the weather/entity areas of the five layouts, the two MR
 * icons and a notification. A tap sends `event,buttonPress2,screensaver,bExit,<taps>`,
 * a swipe `…,screensaver,swipe<Up|Down|Left|Right>`, an indicator (advanced layout)
 * `event,buttonPress2,<id>,button` - the latter only while the display is awake
 * (`global.awake`, see `interaction.ts`); in the dimmed screensaver every tap is the
 * wake-up tap and counts as a screensaver press. Waking and re-dimming is the store's job.
 *
 * Positions and sizes are measured on the pictures of the Nextion emulator
 * (`doc/web-panel/MISSING_PICTURES.md`).
 */
export class Screensaver extends React.Component<CardProps<ScreensaverModel>, ScreensaverState> {
    state: ScreensaverState = {
        blinkPhase: undefined,
        alertPhase: undefined,
        notifyPhase: undefined,
        notifyCleared: false,
    };
    private tap: TapState = { tapCount: 0 };
    private pointerStart: PointerStart | undefined;
    /** timer of the long press of a held indicator tile ({@link INDICATOR_LONG_PRESS_MS}) */
    private longPressTimer: ReturnType<typeof setTimeout> | undefined;
    /** where the held indicator tile was touched - a clear movement cancels the long press */
    private longPressStart: PointerStart | undefined;
    /** id of the held indicator tile (empty when it has none), undefined: no tile held */
    private heldIndicator: string | undefined;
    /** the hold time of the current touch is over: its release sends the long press */
    private longPressArmed = false;
    /** the current touch clears the notification on its release (`vaClear` of the HMI, {@link touchClearsNotify}) */
    private clearNotifyOnRelease = false;
    /** timer of the blinking clock while the long press is armed ({@link LONG_PRESS_BLINK_MS}) */
    private blinkTimer: ReturnType<typeof setInterval> | undefined;
    /** timer of the red/white blinking the adapter asks for ({@link CLOCK_BLINK_MS}) */
    private alertTimer: ReturnType<typeof setInterval> | undefined;
    /** timer of the blinking background of the notification ({@link NOTIFY_BLINK_MS}) */
    private notifyTimer: ReturnType<typeof setInterval> | undefined;

    componentDidMount(): void {
        this.updateAlert();
        this.updateNotifyBlink();
    }

    componentWillUnmount(): void {
        this.clearLongPress(false);
        this.stopAlert(false);
        this.stopNotifyBlink(false);
    }

    /**
     * Starts the blinking background of the notification anew with every `notify~` that has fields 5 and 6 (like
     * `tmNotBg` of the HMI), ends it with a notification without field 6 or with the clearing one.
     */
    private updateNotifyBlink(): void {
        const notify = this.props.model.notify;
        this.stopNotifyBlink(true);
        if (notify?.background !== undefined && notify.blink !== undefined) {
            this.setState({ notifyPhase: 0 });
            this.notifyTimer = setInterval(() => {
                this.setState(prev => ({ notifyPhase: (prev.notifyPhase ?? 0) + 1 }));
            }, NOTIFY_BLINK_MS);
        }
    }

    /**
     * Ends the blinking background of the notification.
     *
     * @param redraw false while unmounting - no state change then
     */
    private stopNotifyBlink(redraw: boolean): void {
        if (this.notifyTimer !== undefined) {
            clearInterval(this.notifyTimer);
            this.notifyTimer = undefined;
        }
        if (redraw && this.state.notifyPhase !== undefined) {
            this.setState({ notifyPhase: undefined });
        }
    }

    /** starts or ends the red/white blinking of the clock with field 7 of `statusUpdate` */
    private updateAlert(): void {
        if (this.props.model.clockBlink) {
            if (this.alertTimer === undefined) {
                this.setState({ alertPhase: 0 });
                this.alertTimer = setInterval(() => {
                    this.setState(prev => ({ alertPhase: (prev.alertPhase ?? 0) + 1 }));
                }, CLOCK_BLINK_MS);
            }
        } else {
            this.stopAlert(true);
        }
    }

    /**
     * Ends the red/white blinking, the clock gets its colour back.
     *
     * @param redraw false while unmounting - no state change then
     */
    private stopAlert(redraw: boolean): void {
        if (this.alertTimer !== undefined) {
            clearInterval(this.alertTimer);
            this.alertTimer = undefined;
        }
        if (redraw && this.state.alertPhase !== undefined) {
            this.setState({ alertPhase: undefined });
        }
    }

    /**
     * The display dimmed again (`global.awake` true -> false): the tap counter starts again like `vaTap` of the HMI
     * (`tmSleep` sets it to 0), so the next touch is the first one - the wake touch of a dark display.
     *
     * @param prevProps the props before the update
     */
    componentDidUpdate(prevProps: Readonly<CardProps<ScreensaverModel>>): void {
        if (prevProps.global.awake && !this.props.global.awake) {
            this.tap = { tapCount: 0 };
        }
        if (prevProps.model.clockBlink !== this.props.model.clockBlink) {
            this.updateAlert();
        }
        if (prevProps.model.notify !== this.props.model.notify) {
            // a new notify~ (or the new model of a pageType~) shows the notification again
            if (this.state.notifyCleared) {
                this.setState({ notifyCleared: false });
            }
            this.updateNotifyBlink();
        }
    }

    /**
     * Forgets the held tile: stops the long press timer and the blinking, the clock gets its colour back.
     *
     * @param redraw false while unmounting - no state change then
     */
    private clearLongPress(redraw = true): void {
        if (this.longPressTimer !== undefined) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = undefined;
        }
        if (this.blinkTimer !== undefined) {
            clearInterval(this.blinkTimer);
            this.blinkTimer = undefined;
        }
        this.longPressStart = undefined;
        this.heldIndicator = undefined;
        this.longPressArmed = false;
        if (redraw && this.state.blinkPhase !== undefined) {
            this.setState({ blinkPhase: undefined });
        }
    }

    /**
     * A touch on an indicator tile starts the long press timer like the HMI (`tmLP`): after
     * {@link INDICATOR_LONG_PRESS_MS} the long press is armed and the clock blinks yellow/green
     * ({@link LONG_PRESS_BLINK_MS} per phase) until the finger is lifted; the release sends
     * `event,buttonPress3,<id>,button,<taps>` ({@link indicatorRelease}). Only an indicator whose bit is set in the
     * long press mask starts it; any other knows no long press, its release is a tap.
     *
     * @param entityId id of the indicator entity (empty when none)
     * @param index position of the indicator in its area (bit of the long press mask)
     * @param e the pointer event of the touch
     */
    private indicatorDown(entityId: string, index: number, e: React.PointerEvent): void {
        this.clearLongPress();
        if (!indicatorLongPressAllowed(this.props.model.longPressMask, index)) {
            return;
        }
        if (isDarkWakeTouch(this.props.global.awake, this.props.global.dim.standby)) {
            // the first touch of a dark display (standby brightness 0) only wakes it: no long press
            return;
        }
        this.heldIndicator = entityId;
        this.longPressStart = { x: e.clientX, y: e.clientY };
        this.longPressTimer = setTimeout(() => {
            this.longPressTimer = undefined;
            this.longPressStart = undefined;
            this.longPressArmed = true;
            this.setState({ blinkPhase: 0 });
            this.blinkTimer = setInterval(() => {
                this.setState(prev => ({ blinkPhase: (prev.blinkPhase ?? 0) + 1 }));
            }, LONG_PRESS_BLINK_MS);
        }, INDICATOR_LONG_PRESS_MS);
    }

    /** a finger that moves clearly away (towards a swipe) does not become a long press */
    private readonly onPointerMove = (e: React.PointerEvent): void => {
        const start = this.longPressStart;
        if (start && !longPressStillPossible(e.clientX - start.x, e.clientY - start.y)) {
            this.clearLongPress();
        }
    };

    /**
     * css colour of the clock: yellow/green while the long press of a held indicator tile is armed, red/white while
     * the adapter lets it blink, otherwise its `color~` field ({@link clockColor})
     *
     * @param value the `color~` field of the clock
     */
    private timeColor(value: number | undefined): string {
        const { blinkPhase, alertPhase } = this.state;
        if (blinkPhase === undefined && alertPhase === undefined) {
            return this.color(value);
        }
        return color565ToCss(clockColor(value ?? this.props.global.dim.text, blinkPhase, alertPhase));
    }

    /** css colour of a `color~` field, the text colour of `dimmode` when the field is missing */
    private color(value: number | undefined): string {
        return color565ToCss(value ?? this.props.global.dim.text);
    }

    private readonly onPointerDown = (e: React.PointerEvent): void => {
        this.pointerStart = { x: e.clientX, y: e.clientY };
        // every touch of the page passes here (tiles and the info icon too); `global.awake` is still as before the
        // touch, the store wakes the display with the press of the release
        this.clearNotifyOnRelease = touchClearsNotify(
            this.shownNotify() !== undefined,
            this.props.global.awake,
            this.props.global.dim.standby,
        );
    };

    /**
     * The end of every touch of the page: clears the notification when the touch started on a shown one of a display
     * that was not dark (`tc0` 'up' of the HMI, behind the send) - heading, text and the blinking background.
     */
    private releaseNotify(): void {
        if (!this.clearNotifyOnRelease) {
            return;
        }
        this.clearNotifyOnRelease = false;
        this.stopNotifyBlink(true);
        this.setState({ notifyCleared: true });
    }

    /** the notification as shown: undefined when there is none or a touch cleared it */
    private shownNotify(): ScreensaverNotify | undefined {
        return this.state.notifyCleared ? undefined : this.props.model.notify;
    }

    private readonly onPointerUp = (e: React.PointerEvent): void => {
        // the release of a held indicator tile outside of it (mouse): the timer stops, an armed long press is sent
        // like the HMI does (tc0 'up' gets every release)
        const held = this.longPressArmed ? this.heldIndicator : undefined;
        this.clearLongPress();
        if (held !== undefined) {
            this.indicatorTap(held, e, true);
            this.pointerStart = undefined;
            this.releaseNotify();
            return;
        }
        const start = this.pointerStart;
        this.pointerStart = undefined;
        if (!start) {
            return;
        }
        const action = swipeAction(e.clientX - start.x, e.clientY - start.y);
        if (action) {
            this.props.press('screensaver', action);
        } else {
            this.screensaverTap();
        }
        this.releaseNotify();
    };

    /** a tap on the screensaver itself: `bExit,<taps>`, counted since the screensaver was shown */
    private screensaverTap(): void {
        this.tap = nextTap(this.tap);
        this.props.press('screensaver', 'bExit', this.tap.tapCount);
    }

    /**
     * The release of a touch that started on an indicator icon: the tile tap counts with the taps of the background
     * and sends `<id>,button,<taps>`, after the hold time the long press `event,buttonPress3,<id>,button,<taps>`, a
     * swipe from the tile is a swipe ({@link indicatorRelease}); the wake-up happens in the store with the press.
     *
     * @param entityId id of the indicator entity (empty when none)
     * @param e the pointer event of the release
     * @param long true when the long press was armed
     */
    private indicatorTap(entityId: string, e: React.PointerEvent, long: boolean): void {
        const start = this.pointerStart;
        const { tap, send } = indicatorRelease(
            this.tap,
            entityId,
            start ? e.clientX - start.x : 0,
            start ? e.clientY - start.y : 0,
            long,
        );
        this.tap = tap;
        if (send?.kind === 'press') {
            this.props.press(...send.press);
        } else if (send?.kind === 'event') {
            this.props.send(send.event);
        }
    }

    /**
     * The release of a touch that started on the info icon next to the clock: `bInfo,button,<taps>` like an indicator
     * without long press, a swipe from the icon is a swipe ({@link infoIconRelease})
     *
     * @param e the pointer event of the release
     */
    private infoIconTap(e: React.PointerEvent): void {
        const start = this.pointerStart;
        const { tap, press } = infoIconRelease(
            this.tap,
            start ? e.clientX - start.x : 0,
            start ? e.clientY - start.y : 0,
        );
        this.tap = tap;
        this.props.press(...press);
    }

    private readonly onPointerCancel = (): void => {
        this.pointerStart = undefined;
        this.clearNotifyOnRelease = false;
        this.clearLongPress();
    };

    private renderIcon(entity: Entity6, size: number, style?: React.CSSProperties): React.JSX.Element | null {
        if (entity.icon === '') {
            return null;
        }
        return (
            <Icon
                glyph={entity.icon}
                size={size}
                color={color565ToCss(entity.iconColor)}
                style={style}
            />
        );
    }

    private renderText(
        text: string,
        style: React.CSSProperties,
        key?: string,
        dataRole?: string,
    ): React.JSX.Element | null {
        if (text === '') {
            return null;
        }
        return (
            <div
                key={key}
                data-role={dataRole}
                style={{
                    position: 'absolute',
                    whiteSpace: 'nowrap',
                    lineHeight: 1,
                    ...style,
                }}
            >
                {text}
            </div>
        );
    }

    /**
     * The time with an AM/PM suffix in the `timeAMPM` colour. The icon of
     * `time~HH:MM~icon` is drawn separately (`renderTimeIcon`), it does not move the time.
     *
     * @param box position of the row
     * @param box.top top edge
     * @param box.left left edge
     * @param box.width width of the row
     * @param box.height height of the row
     * @param box.align whether the row is centred or right aligned
     * @param fontSize font size of the time
     * @param fontWeight font weight of the time
     * @param ampmBelow us-p: AM/PM centred in its own row below the time (`tAMPM` of the HMI)
     * @param ampmBelow.capTop cap top of AM/PM
     * @param ampmBelow.size font size of AM/PM
     */
    private renderTime(
        box: { top: number; left: number; width: number; height: number; align: 'center' | 'right' },
        fontSize: number,
        fontWeight?: number,
        ampmBelow?: { capTop: number; size: number },
    ): React.JSX.Element {
        const { global, model } = this.props;
        const colors = model.colors;
        const { time, ampm } = splitTime(global.time);
        const row = (
            <div
                data-role="time"
                style={{
                    position: 'absolute',
                    top: box.top,
                    left: box.left,
                    width: box.width,
                    height: box.height,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: box.align === 'center' ? 'center' : 'flex-end',
                    gap: Math.round(fontSize * 0.12),
                    whiteSpace: 'nowrap',
                }}
            >
                <span style={{ fontSize, fontWeight, lineHeight: 1, color: this.timeColor(colors?.time) }}>{time}</span>
                {ampm !== '' && !ampmBelow ? (
                    <span
                        style={{
                            fontSize: Math.round(fontSize * 0.3),
                            lineHeight: 1,
                            alignSelf: 'flex-end',
                            paddingBottom: Math.round(fontSize * 0.08),
                            color: this.color(colors?.timeAmPm),
                        }}
                    >
                        {ampm}
                    </span>
                ) : null}
            </div>
        );
        if (!ampmBelow || ampm === '') {
            return row;
        }
        return (
            <>
                {row}
                {this.renderText(
                    ampm,
                    {
                        top: textTop(ampmBelow.capTop, ampmBelow.size),
                        left: box.left,
                        width: box.width,
                        textAlign: 'center',
                        fontSize: ampmBelow.size,
                        color: this.color(colors?.timeAmPm),
                    },
                    undefined,
                    'ampm',
                )}
            </>
        );
    }

    /**
     * The info icon of `time~HH:MM~icon` (colour `tTimeAdd`): below the time in the
     * standard and alternate layout, above it in the advanced layout and left of it in
     * EasyView and tiles. A tap on it sends `bInfo,button,<taps>` ({@link infoIconTap}).
     *
     * @param top top edge of the icon box
     * @param left left edge of the icon box
     * @param size size of the icon box
     */
    private renderTimeIcon(top: number, left: number, size: number): React.JSX.Element | null {
        const { global, model } = this.props;
        if (global.timeIcon === '') {
            return null;
        }
        return (
            <div
                data-role="infoIcon"
                onPointerDown={(): void => this.clearLongPress()}
                onPointerUp={(e): void => {
                    e.stopPropagation();
                    this.clearLongPress();
                    this.infoIconTap(e);
                    this.pointerStart = undefined;
                    this.releaseNotify();
                }}
                style={{ position: 'absolute', top, left, width: size, height: size }}
            >
                <Icon
                    glyph={global.timeIcon}
                    size={size}
                    color={this.color(model.colors?.timeAdd)}
                    style={{ display: 'block' }}
                />
            </div>
        );
    }

    /**
     * The date; a long date (e.g. `Mittwoch, 11. November 2026` in a narrow layout) gets a smaller font instead of
     * running over the edge of the stage.
     *
     * @param style position and font of the date box (`width` and `fontSize` are needed)
     */
    private renderDate(style: React.CSSProperties & { fontSize: number }): React.JSX.Element | null {
        return (
            <FitText
                text={this.props.global.date}
                role="date"
                style={{ color: this.color(this.props.model.colors?.date), ...style }}
            />
        );
    }

    private renderBar(top: number, left: number, width: number): React.JSX.Element {
        return (
            <div
                data-role="bar"
                style={{
                    position: 'absolute',
                    top,
                    left,
                    width,
                    height: 2,
                    background: this.color(this.props.model.colors?.bar),
                }}
            />
        );
    }

    /** One MR icon of `statusUpdate` - a glyph, possibly followed by text */
    private renderStatusIcon(status: StatusIcon, box: React.CSSProperties, key: string): React.JSX.Element | null {
        if (status.icon === '') {
            return null;
        }
        const size = status.big ? 40 : 28;
        const color = color565ToCss(status.color);
        return (
            <div
                key={key}
                data-role={key}
                style={{
                    position: 'absolute',
                    display: 'flex',
                    alignItems: 'center',
                    whiteSpace: 'nowrap',
                    color,
                    fontSize: Math.round(size * 0.8),
                    lineHeight: 1,
                    ...box,
                }}
            >
                <IconText
                    text={status.icon}
                    iconSize={size}
                    color={color}
                />
            </div>
        );
    }

    /**
     * The two MR icons in the top corners (standard and alternate layout); us-p: at the edges beside the bar
     * (`tIcon1` / `tIcon2` at y 227).
     *
     * @param top top edge of the icons
     * @param inset distance of the icons from the left / right edge
     * @param onBar the icons sit on the line of the bar (us-p): they get the background, so an icon with a text
     *     (e.g. `<glyph>3550W`) interrupts the bar instead of being crossed by it
     */
    private renderTopStatusIcons(top = 4, inset: [number, number] = [14, 15], onBar = false): React.JSX.Element[] {
        const { status } = this.props.model;
        const result: React.JSX.Element[] = [];
        const back: React.CSSProperties = onBar ? { background: this.background(), padding: '0 3px' } : {};
        const left = this.renderStatusIcon(status[0], { top, left: inset[0], height: 28, ...back }, 'mrIcon1');
        const right = this.renderStatusIcon(status[1], { top, right: inset[1], height: 28, ...back }, 'mrIcon2');
        if (left) {
            result.push(left);
        }
        if (right) {
            result.push(right);
        }
        return result;
    }

    /** The model the card is drawn for */
    private panelModel(): GlobalState['model'] {
        return this.props.global.model;
    }

    /**
     * The bottom area: label, icon and value per column. In the portrait layouts the column carries
     * the top of its row, the style positions are relative to it.
     *
     * @param entities the bottom entities
     * @param columns position of every column
     * @param style positions and sizes of label, icon and value
     */
    private renderBottom(entities: Entity6[], columns: Column[], style: BottomStyle): React.JSX.Element[] {
        const colors = this.props.model.colors;
        const result: React.JSX.Element[] = [];
        entities.forEach((entity, i) => {
            const column = columns[i];
            if (!column || isBlankEntity(entity)) {
                return;
            }
            const rowTop = column.top ?? 0;
            const centered: React.CSSProperties = {
                left: column.left,
                width: column.width,
                textAlign: 'center',
                overflow: 'hidden',
                textOverflow: 'clip',
            };
            result.push(
                <div
                    key={i}
                    data-role={`bottom${i + 1}`}
                >
                    {this.renderText(entity.displayName, {
                        ...centered,
                        top: rowTop + textTop(style.labelTop, style.labelSize),
                        fontSize: style.labelSize,
                        color: this.color(colors?.forecast[i] ?? colors?.forecast[0]),
                    })}
                    {this.renderIcon(entity, style.iconSize, {
                        position: 'absolute',
                        top: rowTop + style.iconTop,
                        left: column.left + Math.round((column.width - style.iconSize) / 2),
                    })}
                    <FitText
                        text={entity.optionalValue}
                        style={{
                            // 2 px on each side: neighbouring values that fill their columns keep a gap
                            left: column.left + 2,
                            width: column.width - 4,
                            textAlign: 'center',
                            top: rowTop + textTop(style.valueTop, style.valueSize),
                            fontSize: style.valueSize,
                            color: this.color(colors?.forecastVal[i] ?? colors?.forecastVal[0]),
                        }}
                    />
                </div>,
            );
        });
        return result;
    }

    /**
     * Heading and text of `notify~…`: the heading centred, the text left aligned with the
     * line breaks of the payload (the HMI shows `lines` lines).
     *
     * @param style position of heading and text
     */
    private renderNotify(style: NotifyStyle): React.JSX.Element | null {
        const { colors } = this.props.model;
        const notify = this.shownNotify();
        if (!notify) {
            return null;
        }
        const stage = stageSize(this.panelModel());
        const width = style.portrait ? stage.width : landscapeWidth(this.panelModel());
        const text = notifyTextBox(width, style.portrait === true);
        const offset = style.cover?.top ?? 0;
        const area =
            style.area ?? (style.cover ? { top: style.cover.top, bottom: style.cover.top + style.cover.height } : null);
        const headColor = this.color(notify.headColor ?? colors?.mainText);
        const textColor = this.color(notify.textColor ?? colors?.mainText);
        const cover: React.CSSProperties = style.cover
            ? {
                  top: style.cover.top,
                  height: style.cover.height,
                  background: this.background(),
              }
            : { top: 0, height: stage.height, pointerEvents: 'none' };
        return (
            <div
                data-role="notify"
                style={{
                    position: 'absolute',
                    left: 0,
                    width,
                    color: textColor,
                    overflow: 'hidden',
                    ...cover,
                }}
            >
                {notify.background !== undefined && area ? (
                    <div
                        data-role="notifyBackground"
                        style={{
                            position: 'absolute',
                            top: area.top - offset,
                            left: 0,
                            width,
                            height: area.bottom - area.top,
                            background: color565ToCss(
                                notifyBackground(notify.background, notify.blink, this.state.notifyPhase),
                            ),
                        }}
                    />
                ) : null}
                <div
                    style={{
                        position: 'absolute',
                        top: textTop(style.headingTop, style.headingSize) - offset,
                        left: 8,
                        width: width - 16,
                        color: headColor,
                        fontSize: style.headingSize,
                        lineHeight: 1,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'clip',
                    }}
                >
                    {/* the heading font 3 of the HMI draws icons: a heading `<glyph> Washing machine` */}
                    <IconText
                        text={notify.heading}
                        iconSize={style.headingSize}
                        color={headColor}
                        iconStyle={{ display: 'inline-block', verticalAlign: 'top' }}
                    />
                </div>
                <div
                    style={{
                        position: 'absolute',
                        top:
                            textTop(style.textTop, style.textSize) -
                            Math.round((style.lineHeight - style.textSize) / 2) -
                            offset,
                        left: text.left,
                        width: text.width,
                        height: style.lines * style.lineHeight,
                        fontSize: style.textSize,
                        lineHeight: `${style.lineHeight}px`,
                        overflowWrap: 'anywhere',
                        whiteSpace: 'pre-wrap',
                        overflow: 'hidden',
                    }}
                >
                    {notify.text}
                </div>
            </div>
        );
    }

    private background(): string {
        const bg = this.props.model.colors?.background ?? this.props.global.dim.background;
        return color565ToCss(bg, theme.background);
    }

    /** Favorit as in the standard layout: big icon, the value below */
    private renderFavoritStacked(favorit: Entity6 | undefined): React.JSX.Element | null {
        if (!favorit || isBlankEntity(favorit)) {
            return null;
        }
        return (
            <div data-role="favorit">
                {this.renderIcon(favorit, 64, { position: 'absolute', top: 208, left: 42 })}
                {this.renderText(favorit.optionalValue, {
                    top: textTop(282, 35),
                    left: 26,
                    width: 108,
                    fontSize: 35,
                    color: this.color(this.props.model.colors?.mainText),
                })}
            </div>
        );
    }

    /**
     * An icon and a value side by side, centred in a row of the stage (web-p: favorit and alternate
     * entity of the alternate layout).
     *
     * @param entity the entity
     * @param role `data-role` of the row
     * @param top top edge of the row
     * @param iconSize size of the icon
     * @param valueSize font size of the value
     * @param color colour of the value
     */
    private renderIconValueRow(
        entity: Entity6,
        role: string,
        top: number,
        iconSize: number,
        valueSize: number,
        color: number | undefined,
    ): React.JSX.Element {
        return (
            <div
                data-role={role}
                style={{
                    position: 'absolute',
                    top,
                    left: 0,
                    width: stageSize(this.panelModel()).width,
                    height: iconSize,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    whiteSpace: 'nowrap',
                }}
            >
                {this.renderIcon(entity, iconSize)}
                {entity.optionalValue !== '' ? (
                    <span style={{ fontSize: valueSize, lineHeight: 1, color: this.color(color) }}>
                        {entity.optionalValue}
                    </span>
                ) : null}
            </div>
        );
    }

    /**
     * Time, date and bar shared by the standard and alternate layout. The notification
     * replaces everything below the bar. Landscape: eu geometry, centred on the width of the model
     * (web-l 640); web-p: same top part on 320 px, favorit and the two bottom rows below.
     *
     * @param areas the entities of the page
     * @param columns the bottom columns of the layout
     * @param favorit the favorit area (standard: icon above value; alternate: icon and value in a row)
     */
    private renderStandardLike(
        areas: ScreensaverAreas,
        columns: Column[],
        favorit: React.JSX.Element | null,
    ): React.JSX.Element {
        const portrait = isWebPortrait(this.panelModel());
        const width = portrait ? stageSize(this.panelModel()).width : landscapeWidth(this.panelModel());
        const barLeft = portrait ? 20 : 60;
        return (
            <>
                {this.renderTopStatusIcons()}
                {this.renderTime({ top: 32, left: 0, width, height: 110, align: 'center' }, 116)}
                {this.renderTimeIcon(138, Math.round(width / 2) - 14, 28)}
                {this.renderDate({ top: textTop(172, 29), left: 0, width, textAlign: 'center', fontSize: 29 })}
                {this.renderBar(201, barLeft, width - 2 * barLeft)}
                {this.shownNotify() ? (
                    this.renderNotify({
                        headingTop: 216,
                        headingSize: 38,
                        textTop: 270,
                        textSize: 17,
                        lineHeight: 24,
                        lines: portrait ? 6 : 2,
                        portrait,
                        // tNotifyHead y 207 of the eu HMI, tNotifyText down to the lower edge
                        area: { top: 207, bottom: stageSize(this.panelModel()).height },
                    })
                ) : (
                    <>
                        {favorit}
                        {this.renderBottom(
                            areas.bottom,
                            columns,
                            portrait
                                ? PORTRAIT_BOTTOM
                                : {
                                      labelTop: 221,
                                      labelSize: 18,
                                      iconTop: 248,
                                      iconSize: 30,
                                      valueTop: 289,
                                      valueSize: 18,
                                  },
                        )}
                    </>
                )}
            </>
        );
    }

    private renderStandard(areas: ScreensaverAreas): React.JSX.Element {
        if (isHmiPortrait(this.panelModel())) {
            return this.renderStandardUsp(areas, undefined);
        }
        if (isWebPortrait(this.panelModel())) {
            const favorit =
                areas.favorit && !isBlankEntity(areas.favorit) ? (
                    <div data-role="favorit">
                        {this.renderIcon(areas.favorit, 64, { position: 'absolute', top: 252, left: 128 })}
                        {this.renderText(areas.favorit.optionalValue, {
                            top: textTop(330, 35),
                            left: 0,
                            width: 320,
                            textAlign: 'center',
                            fontSize: 35,
                            color: this.color(this.props.model.colors?.mainText),
                        })}
                    </div>
                ) : null;
            return this.renderStandardLike(
                areas,
                portraitColumns(areas.bottom.length, PORTRAIT_STANDARD_ROWS),
                favorit,
            );
        }
        return this.renderStandardLike(
            areas,
            standardColumns(areas.bottom.length, false),
            this.renderFavoritStacked(areas.favorit),
        );
    }

    /**
     * Alternate layout. Without an alternate entity the page looks like the standard layout
     * with one bottom column less. With one, the favorit moves into one row (icon left, value
     * right of it), the alternate entity takes the row below and the bottom columns
     * sit in the columns 2… of the standard layout (wiki: screensaverAlt.png). web-p: favorit and
     * alternate entity as two centred rows between bar and bottom rows, the bottom rows stay 4 + 3.
     *
     * @param areas the entities of the page
     */
    private renderAlternate(areas: ScreensaverAreas): React.JSX.Element {
        const colors = this.props.model.colors;
        const alternate = areas.alternate && !isBlankEntity(areas.alternate) ? areas.alternate : undefined;
        if (!alternate) {
            return this.renderStandard(areas);
        }
        const favoritEntity = areas.favorit && !isBlankEntity(areas.favorit) ? areas.favorit : undefined;
        if (isHmiPortrait(this.panelModel())) {
            return this.renderStandardUsp(areas, alternate);
        }
        if (isWebPortrait(this.panelModel())) {
            return this.renderStandardLike(
                areas,
                portraitColumns(areas.bottom.length, PORTRAIT_STANDARD_ROWS),
                <>
                    {favoritEntity
                        ? this.renderIconValueRow(favoritEntity, 'favorit', 246, 44, 34, colors?.mainText)
                        : null}
                    {this.renderIconValueRow(alternate, 'alternate', 320, 34, 35, colors?.mainTextAlt2)}
                </>,
            );
        }
        const favorit = favoritEntity ? (
            <div data-role="favorit">
                {this.renderIcon(favoritEntity, 44, { position: 'absolute', top: 236, left: 23 })}
                {this.renderText(favoritEntity.optionalValue, {
                    top: textTop(233, 34),
                    left: 76,
                    width: 134,
                    textAlign: 'right',
                    fontSize: 34,
                    color: this.color(colors?.mainText),
                })}
            </div>
        ) : null;
        return this.renderStandardLike(
            areas,
            standardColumns(areas.bottom.length, true),
            <>
                {favorit}
                <div data-role="alternate">
                    {/* 288 (emulator picture) ran 2 px over the lower edge */}
                    {this.renderIcon(alternate, 34, { position: 'absolute', top: 284, left: 28 })}
                    {this.renderText(alternate.optionalValue, {
                        top: textTop(286, 35),
                        left: 76,
                        width: 134,
                        textAlign: 'right',
                        fontSize: 35,
                        color: this.color(colors?.mainTextAlt2),
                    })}
                </div>
            </>,
        );
    }

    /**
     * An indicator: a tap on its box sends `event,buttonPress2,<id>,button,<taps>`, a release after holding it for
     * {@link INDICATOR_LONG_PRESS_MS} `event,buttonPress3,<id>,button,<taps>` (only with its bit in the long press
     * mask) - both on release.
     *
     * @param entity the indicator
     * @param index position in the indicator area
     * @param box position of the touch area
     * @param icon content of the touch area
     */
    private renderIndicator(
        entity: Entity6,
        index: number,
        box: React.CSSProperties,
        icon: React.JSX.Element | null,
    ): React.JSX.Element | null {
        if (isBlankEntity(entity)) {
            return null;
        }
        return (
            <div
                key={index}
                data-role={`indicator${index + 1}`}
                onPointerDown={(e): void => this.indicatorDown(entity.id, index, e)}
                onPointerUp={(e): void => {
                    e.stopPropagation();
                    const long = this.longPressArmed;
                    this.clearLongPress();
                    this.indicatorTap(entity.id, e, long);
                    this.pointerStart = undefined;
                    this.releaseNotify();
                }}
                style={{
                    position: 'absolute',
                    cursor: entity.id !== '' ? 'pointer' : 'default',
                    ...box,
                }}
            >
                {icon}
            </div>
        );
    }

    /**
     * The indicators of the advanced layout: one row on eu / web-l, two rows of 4 on web-p.
     *
     * @param areas the areas of the payload
     */
    private renderAdvancedIndicators(areas: ScreensaverAreas): (React.JSX.Element | null)[] {
        const cells = advancedIndicatorCells(this.panelModel(), areas.indicator.length);
        return areas.indicator.map((entity, i) => {
            const cell: Box | undefined = cells[i];
            return cell
                ? this.renderIndicator(
                      entity,
                      i,
                      { ...cell, display: 'flex', alignItems: 'center', justifyContent: 'center' },
                      this.renderIcon(entity, 44),
                  )
                : null;
        });
    }

    /**
     * The two MR icons in the lower corners of the advanced layout, each centred in one half.
     *
     * @param top top edge of the row
     * @param width width of the layout
     */
    private renderBottomStatusIcons(top: number, width: number): (React.JSX.Element | null)[] {
        const { status } = this.props.model;
        const half = Math.round((width - 28) / 2);
        return [0, 1].map(i =>
            this.renderStatusIcon(
                status[i],
                { top, left: 6 + i * half, width: Math.round(width / 2), height: 28, justifyContent: 'center' },
                `mrIcon${i + 1}`,
            ),
        );
    }

    /**
     * The left column of the advanced layout: icon and value per row (33 px).
     *
     * @param left the left entities
     * @param top top edge of the first icon
     * @param valueWidth width of the value
     * @param iconLeft x of the icons
     * @param valueLeft x of the values
     */
    private renderLeft(
        left: Entity6[],
        top: number,
        valueWidth: number,
        iconLeft = 28,
        valueLeft = 66,
    ): (React.JSX.Element | null)[] {
        const colors = this.props.model.colors;
        return left.map((entity, i) =>
            isBlankEntity(entity) ? null : (
                <div
                    key={i}
                    data-role={`left${i + 1}`}
                >
                    {this.renderIcon(entity, 28, { position: 'absolute', top: top + i * 33, left: iconLeft })}
                    {this.renderText(entity.optionalValue, {
                        top: textTop(top + 5 + i * 33, 17),
                        left: valueLeft,
                        overflow: 'hidden',
                        textOverflow: 'clip',
                        width: valueWidth,
                        fontSize: 17,
                        color: this.color(colors?.mainText),
                    })}
                </div>
            ),
        );
    }

    /**
     * The favorit of the advanced layout: icon top left, the value right of it.
     *
     * @param favorit the favorit entity
     * @param iconLeft x of the icon
     * @param valueLeft x of the value
     */
    private renderAdvancedFavorit(
        favorit: Entity6 | undefined,
        iconLeft: number,
        valueLeft: number,
    ): React.JSX.Element | null {
        if (!favorit || isBlankEntity(favorit)) {
            return null;
        }
        return (
            <div data-role="favorit">
                {this.renderIcon(favorit, 64, { position: 'absolute', top: 15, left: iconLeft })}
                {this.renderText(favorit.optionalValue, {
                    top: textTop(58, 25),
                    left: valueLeft,
                    width: 72,
                    fontSize: 25,
                    color: this.color(this.props.model.colors?.mainText),
                })}
            </div>
        );
    }

    /**
     * The favorit of the advanced layout on web-p: the value below the icon (no room right of it
     * next to the time).
     *
     * @param favorit the favorit entity
     */
    private renderFavoritPortrait(favorit: Entity6 | undefined): React.JSX.Element | null {
        if (!favorit || isBlankEntity(favorit)) {
            return null;
        }
        return (
            <div data-role="favorit">
                {this.renderIcon(favorit, 56, { position: 'absolute', top: 6, left: 20 })}
                {this.renderText(favorit.optionalValue, {
                    top: textTop(70, 25),
                    left: 0,
                    width: 96,
                    textAlign: 'center',
                    fontSize: 25,
                    color: this.color(this.props.model.colors?.mainText),
                })}
            </div>
        );
    }

    private renderAdvanced(areas: ScreensaverAreas): React.JSX.Element {
        if (isHmiPortrait(this.panelModel())) {
            return this.renderAdvancedUsp(areas);
        }
        if (isWebPortrait(this.panelModel())) {
            return this.renderAdvancedPortrait(areas);
        }
        const width = landscapeWidth(this.panelModel());
        // web-l: time and date keep their distance to the right edge, the indicators and bottom columns grow
        const dx = width - 480;
        return (
            <>
                {this.renderTime({ top: 13, left: 180, width: 279 + dx, height: 64, align: 'right' }, 57)}
                {this.renderTimeIcon(19, 226 + dx, 28)}
                {this.renderDate({
                    top: textTop(85, 16),
                    left: 180,
                    width: 271 + dx,
                    textAlign: 'right',
                    fontSize: 16,
                })}
                {this.renderAdvancedFavorit(areas.favorit, 30, 108)}
                {this.renderLeft(areas.left, 89, 114)}
                {this.renderAdvancedIndicators(areas)}
                {this.renderBottom(areas.bottom, rowColumns(areas.bottom.length, 16, 75), {
                    labelTop: 200,
                    labelSize: 18,
                    iconTop: 225,
                    iconSize: 28,
                    valueTop: 256,
                    valueSize: 18,
                })}
                {this.renderBottomStatusIcons(284, width)}
                {/* the area of the HMI: tNotifyHead y 181, tNotifyText (2 lines) down to the MR icons (y 280) */}
                {this.renderNotify({
                    headingTop: 200,
                    headingSize: 30,
                    textTop: 234,
                    textSize: 17,
                    lineHeight: 24,
                    lines: 2,
                    cover: { top: 181, height: 99 },
                })}
            </>
        );
    }

    /**
     * Advanced layout on web-p: favorit top left, time and date top right, the left column (4 rows)
     * below with the indicators 1-4 as a 2 x 2 block right of it, the indicators 5-12 in two rows of 4,
     * a separator line, the two bottom rows and the MR icons at the lower edge.
     *
     * @param areas the areas of the payload
     */
    private renderAdvancedPortrait(areas: ScreensaverAreas): React.JSX.Element {
        const stage = stageSize(this.panelModel());
        return (
            <>
                {this.renderTime({ top: 13, left: 128, width: 180, height: 64, align: 'right' }, 57)}
                {this.renderTimeIcon(19, 100, 28)}
                {this.renderDate({ top: textTop(85, 16), left: 100, width: 200, textAlign: 'right', fontSize: 16 })}
                {this.renderFavoritPortrait(areas.favorit)}
                {/* the value ends at the 2 x 2 indicator block (x 160) */}
                {this.renderLeft(areas.left, 105, 94)}
                {this.renderAdvancedIndicators(areas)}
                {/* 1 px line where the indicators end, colour of the bar of the standard layout */}
                <div
                    data-role="separator"
                    style={{
                        position: 'absolute',
                        top: ADVANCED_PORTRAIT_SEPARATOR,
                        left: 20,
                        width: stage.width - 40,
                        height: 1,
                        background: this.color(this.props.model.colors?.bar),
                    }}
                />
                {this.renderBottom(areas.bottom, portraitColumns(areas.bottom.length, [346, 456]), {
                    labelTop: 10,
                    labelSize: 18,
                    iconTop: 35,
                    iconSize: 28,
                    valueTop: 66,
                    valueSize: 18,
                })}
                {this.renderBottomStatusIcons(stage.height - 36, stage.width)}
                {this.renderNotify({
                    headingTop: 352,
                    headingSize: 30,
                    textTop: 398,
                    textSize: 17,
                    lineHeight: 24,
                    lines: 6,
                    cover: { top: 336, height: stage.height - 336 },
                    portrait: true,
                })}
            </>
        );
    }

    /**
     * An icon with its value centred below it (favorit and alternate entity of the us-p screensaver).
     *
     * @param entity the entity
     * @param role `data-role` of the element
     * @param icon top, left and size of the icon
     * @param icon.top top edge of the icon
     * @param icon.left left edge of the icon
     * @param icon.size size of the icon
     * @param value cap top, box and font size of the value
     * @param value.capTop cap top of the value
     * @param value.left left edge of the value box
     * @param value.width width of the value box
     * @param value.size font size of the value
     * @param color colour field of the value
     */
    private renderIconAboveValue(
        entity: Entity6 | undefined,
        role: string,
        icon: { top: number; left: number; size: number },
        value: { capTop: number; left: number; width: number; size: number },
        color: number | undefined,
    ): React.JSX.Element | null {
        if (!entity || isBlankEntity(entity)) {
            return null;
        }
        return (
            <div data-role={role}>
                {this.renderIcon(entity, icon.size, { position: 'absolute', top: icon.top, left: icon.left })}
                <FitText
                    text={entity.optionalValue}
                    style={{
                        top: textTop(value.capTop, value.size),
                        left: value.left,
                        width: value.width,
                        textAlign: 'center',
                        fontSize: value.size,
                        color: this.color(color),
                    }}
                />
            </div>
        );
    }

    /**
     * Standard and alternate layout of the us-p HMI (page `screensaver`, 320 x 480): time, info icon, date and bar on
     * top, the MR icons at the edges beside the bar, the favorit in the middle (alternate: favorit left, alternate
     * entity right, both as icon above value), the bottom row of 4 (alternate 3) columns at the lower edge. A
     * notification replaces favorit and alternate entity (`tNotifyHead` y 272, `tNotifyText` y 330), the bottom row stays.
     *
     * @param areas the entities of the page
     * @param alternate the alternate entity, `undefined` for the standard layout
     */
    private renderStandardUsp(areas: ScreensaverAreas, alternate: Entity6 | undefined): React.JSX.Element {
        const { model } = this.props;
        const colors = model.colors;
        const width = stageSize(this.panelModel()).width;
        return (
            <>
                {this.renderTime({ top: 15, left: 0, width, height: 110, align: 'center' }, 116, undefined, {
                    capTop: 124,
                    size: 35,
                })}
                {this.renderTimeIcon(167, Math.round(width / 2) - 14, 28)}
                {this.renderDate({ top: textTop(202, 29), left: 0, width, textAlign: 'center', fontSize: 29 })}
                {this.renderBar(245, 53, 215)}
                {this.renderTopStatusIcons(235, [0, 0], true)}
                {this.shownNotify() ? null : alternate ? (
                    <>
                        {this.renderIconAboveValue(
                            areas.favorit,
                            'favorit',
                            { top: 257, left: 50, size: 64 },
                            { capTop: 337, left: 0, width: 160, size: 35 },
                            colors?.mainText,
                        )}
                        {this.renderIconAboveValue(
                            alternate,
                            'alternate',
                            { top: 257, left: 206, size: 64 },
                            { capTop: 337, left: 160, width: 160, size: 35 },
                            colors?.mainTextAlt2,
                        )}
                    </>
                ) : (
                    this.renderIconAboveValue(
                        areas.favorit,
                        'favorit',
                        { top: 260, left: 128, size: 64 },
                        { capTop: 334, left: 111, width: 110, size: 35 },
                        colors?.mainText,
                    )
                )}
                {this.renderBottom(areas.bottom, uspStandardColumns(areas.bottom.length), {
                    labelTop: 389,
                    labelSize: 18,
                    iconTop: 416,
                    iconSize: 30,
                    valueTop: 456,
                    valueSize: 18,
                })}
                {this.renderNotify({
                    headingTop: 281,
                    headingSize: 38,
                    textTop: 336,
                    textSize: 17,
                    lineHeight: 24,
                    lines: 2,
                    portrait: true,
                    // tNotifyHead y 272 to the end of tNotifyText (388) - the bottom row below stays
                    area: { top: 272, bottom: 388 },
                })}
            </>
        );
    }

    /**
     * Advanced layout of the us-p HMI (page `screensaver2`): favorit top left with the value below the icon, time and
     * date top right, the info icon below the date, the left entities (`d1..d3`) below, the 5 indicators
     * (`f1..f5`) as a column at the right edge, the bottom entities as 2 rows of 3 and the MR icons at the lower edge.
     *
     * @param areas the areas of the payload
     */
    private renderAdvancedUsp(areas: ScreensaverAreas): React.JSX.Element {
        const width = stageSize(this.panelModel()).width;
        return (
            <>
                {this.renderTime({ top: 13, left: 100, width: 217, height: 64, align: 'right' }, 57)}
                {this.renderTimeIcon(112, 145, 28)}
                {this.renderDate({ top: textTop(85, 16), left: 95, width: 219, textAlign: 'right', fontSize: 16 })}
                {this.renderIconAboveValue(
                    areas.favorit,
                    'favorit',
                    { top: 15, left: 17, size: 64 },
                    { capTop: 94, left: 8, width: 82, size: 25 },
                    this.props.model.colors?.mainText,
                )}
                {this.renderLeft(areas.left, 155, 195, 12, 50)}
                {this.renderAdvancedIndicators(areas)}
                {this.renderBottom(areas.bottom, uspAdvancedColumns(areas.bottom.length), {
                    labelTop: 265,
                    labelSize: 18,
                    iconTop: 290,
                    iconSize: 28,
                    valueTop: 321,
                    valueSize: 18,
                })}
                {this.renderBottomStatusIcons(444, width)}
                {this.renderNotify({
                    headingTop: 268,
                    headingSize: 30,
                    textTop: 314,
                    textSize: 17,
                    lineHeight: 24,
                    lines: 5,
                    // down to the MR icons (tIcon1/tIcon2 of the HMI from y 440)
                    cover: { top: 252, height: 188 },
                    portrait: true,
                })}
            </>
        );
    }

    /**
     * EasyView of the us-p HMI (page `screensaver3`): time, AM/PM, date and bar on top, the 4 entities as 2 x 2 big
     * boxes of 140 px, the MR icons as colour bars at the lower edge. The HMI has no room for the info icon
     * (`tTimeAdd` is 2 px wide), so it is not drawn either.
     *
     * @param areas the areas of the payload
     */
    private renderEasyviewUsp(areas: ScreensaverAreas): React.JSX.Element {
        const width = stageSize(this.panelModel()).width;
        return (
            <>
                {this.renderTime({ top: 9, left: 0, width, height: 108, align: 'center' }, 116, undefined, {
                    capTop: 110,
                    size: 26,
                })}
                {this.renderDate({
                    top: textTop(135, 36),
                    left: 4,
                    width: width - 8,
                    textAlign: 'center',
                    fontSize: 36,
                })}
                {this.renderBar(172, 20, 280)}
                {this.shownNotify()
                    ? this.renderNotify({
                          headingTop: 185,
                          headingSize: 38,
                          textTop: 239,
                          textSize: 17,
                          lineHeight: 24,
                          lines: 9,
                          portrait: true,
                          // tNotifyHead y 177 to the colour bars (tRelay1/tRelay2 y 475)
                          area: { top: 177, bottom: 475 },
                      })
                    : this.renderBottom(areas.bottom, uspEasyviewColumns(areas.bottom.length), {
                          labelTop: 184,
                          labelSize: 25,
                          iconTop: 210,
                          iconSize: 64,
                          valueTop: 284,
                          valueSize: 36,
                      })}
                {this.renderStatusBars(easyviewBars(this.panelModel()))}
            </>
        );
    }

    private renderEasyview(areas: ScreensaverAreas): React.JSX.Element {
        if (isHmiPortrait(this.panelModel())) {
            return this.renderEasyviewUsp(areas);
        }
        if (isWebPortrait(this.panelModel())) {
            return this.renderEasyviewPortrait(areas);
        }
        const width = landscapeWidth(this.panelModel());
        // the three columns of the eu panel sit at 95, 240 and 385 - narrower than a third of the width
        const columns = easyviewColumns(areas.bottom.length, width);
        return (
            <>
                {this.renderTime({ top: 6, left: 0, width, height: 108, align: 'center' }, 116)}
                {this.renderTimeIcon(45, 31 + Math.round((width - 480) / 2), 40)}
                {this.renderDate({ top: textTop(127, 36), left: 0, width, textAlign: 'center', fontSize: 36 })}
                {this.renderBar(167, 60, width - 120)}
                {this.shownNotify()
                    ? this.renderNotify({
                          headingTop: 182,
                          headingSize: 38,
                          textTop: 236,
                          textSize: 17,
                          lineHeight: 24,
                          lines: 3,
                          // tNotifyHead y 174 to the colour bars (tRelay1/tRelay2 y 315)
                          area: { top: 174, bottom: 315 },
                      })
                    : this.renderBottom(areas.bottom, columns, {
                          labelTop: 181,
                          labelSize: 25,
                          iconTop: 207,
                          iconSize: 64,
                          valueTop: 280,
                          valueSize: 36,
                      })}
                {this.renderStatusBars(easyviewBars(this.panelModel()))}
            </>
        );
    }

    /**
     * EasyView on web-p: info icon, time and date on top, two rows of 4 big entities below the bar
     * (label 20 px and value 24 px instead of 25 / 36 on eu, so they fit the 80 px columns).
     *
     * @param areas the areas of the payload
     */
    private renderEasyviewPortrait(areas: ScreensaverAreas): React.JSX.Element {
        const width = stageSize(this.panelModel()).width;
        return (
            <>
                {this.renderTimeIcon(6, Math.round(width / 2) - 20, 40)}
                {this.renderTime({ top: 44, left: 0, width, height: 108, align: 'center' }, 116)}
                {this.renderDate({
                    top: textTop(165, 36),
                    left: 4,
                    width: width - 8,
                    textAlign: 'center',
                    fontSize: 36,
                })}
                {this.renderBar(205, 20, width - 40)}
                {this.shownNotify()
                    ? this.renderNotify({
                          headingTop: 220,
                          headingSize: 38,
                          textTop: 274,
                          textSize: 17,
                          lineHeight: 24,
                          lines: 6,
                          portrait: true,
                          // like EasyView of the HMI: 9 px above the heading down to the colour bars
                          area: { top: 211, bottom: easyviewBars(this.panelModel())[0].top },
                      })
                    : this.renderBottom(areas.bottom, portraitColumns(areas.bottom.length, [212, 412]), {
                          labelTop: 14,
                          labelSize: 20,
                          iconTop: 40,
                          iconSize: 64,
                          valueTop: 113,
                          // 36 px (eu) and 30 px overflow the 80 px column with values like `2,4m/s`
                          valueSize: 24,
                      })}
                {this.renderStatusBars(easyviewBars(this.panelModel()))}
            </>
        );
    }

    /**
     * Tiles (`screensaver5`, HMI/tools/screensaver5.py): eu 3 rows x 5 columns of 90 x 107 px. Indicators f1-f5 on
     * top, f6 | time and date | f7 in the middle, the bottom items below, two status bars at the lower edge.
     * web-l: 7 columns, two indicators each left and right of the clock. us-p / web-p: 4 columns of 80 px
     * (`HMI/tools/screensaver5_usp.py`), see {@link tilesGeometry}.
     *
     * @param areas the areas of the payload
     */
    private renderTiles(areas: ScreensaverAreas): React.JSX.Element {
        const geo = tilesGeometry(this.panelModel());
        const portrait = isPortrait(this.panelModel());
        // bit of the long press mask: the indicators that can have a text (top row in landscape, all in portrait)
        // switch to icon on top + text below, also those whose text is empty
        const withText = indicatorTextLayout(this.props.model.longPressMask, areas.indicator.length);
        const textSlot = (cell: Box): boolean => withText && (portrait || cell.top === 0);
        // an icon in another font (`¬<n>`) keeps the centre of the icon in font 4 in the middle of its cell
        const iconOf = (entity: Entity6, cell: Box, index: number): React.JSX.Element | null => {
            const size = tilesIconSize(entity.icon, TILES_ICON, TILES_INDICATOR_FONT);
            const shift = Math.round((TILES_ICON - size) / 2);
            const left = Math.floor((cell.width - TILES_ICON) / 2) + shift;
            if (!textSlot(cell)) {
                return this.renderIcon(entity, size, {
                    position: 'absolute',
                    top: Math.floor((cell.height - TILES_ICON) / 2) - 6 + shift,
                    left,
                });
            }
            // icon box y 0 (landscape 68 / portrait 80 high), the font 4 line top aligned: what reaches below is cut off
            // like on the Nextion; the line of the text starts right below it (landscape font 0, portrait font 2),
            // centred and cut at the edge of the field
            const iconBox = portrait ? TILES_TEXT_ICON_BOX_PORTRAIT : TILES_TEXT_ICON_BOX;
            const font = NEXTION_FONTS[portrait ? TILES_TEXT_FONT_PORTRAIT : TILES_TEXT_FONT];
            return (
                <>
                    <div
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: cell.width,
                            height: iconBox,
                            overflow: 'hidden',
                        }}
                    >
                        {this.renderIcon(entity, size, {
                            position: 'absolute',
                            top: TILES_TEXT_ICON_TOP + shift,
                            left,
                        })}
                    </div>
                    {this.renderText(
                        entity.optionalValue,
                        {
                            top: textTop(iconBox + font.capTop, font.fontSize),
                            left: 0,
                            width: cell.width,
                            textAlign: 'center',
                            overflow: 'hidden',
                            textOverflow: 'clip',
                            fontSize: font.fontSize,
                            fontWeight: font.fontWeight,
                            // the colour of the bottom value of the same column, like the HMI
                            color: this.color(
                                this.props.model.colors?.forecastVal[indicatorTextColorIndex(index, portrait)] ??
                                    this.props.model.colors?.forecastVal[0],
                            ),
                        },
                        undefined,
                        'indicator-text',
                    )}
                </>
            );
        };
        return (
            <>
                {this.renderTime({ ...geo.clock, align: 'center' }, 86, 700)}
                {this.renderTimeIcon(geo.timeIcon.top, geo.timeIcon.left, 28)}
                {this.renderDate({
                    top: textTop(geo.date.capTop, 18),
                    left: geo.date.left,
                    width: geo.date.width,
                    textAlign: 'center',
                    fontSize: 18,
                })}
                {areas.indicator.map((entity, i) => {
                    const cell: Box | undefined = geo.indicators[i];
                    return cell ? this.renderIndicator(entity, i, cell, iconOf(entity, cell, i)) : null;
                })}
                {this.shownNotify()
                    ? this.renderNotify({
                          headingTop: geo.notify.headingTop,
                          headingSize: 38,
                          textTop: geo.notify.textTop,
                          textSize: 17,
                          lineHeight: 24,
                          lines: geo.notify.lines,
                          portrait,
                          area: geo.notify.area,
                      })
                    : this.renderBottom(areas.bottom, geo.bottom, {
                          labelTop: 7,
                          labelSize: 18,
                          iconTop: 34,
                          iconSize: 30,
                          valueTop: 73,
                          valueSize: 18,
                      })}
                {this.renderStatusBars(geo.bars)}
            </>
        );
    }

    /**
     * The MR icons as two colour bars at the lower edge (`tRelay1` / `tRelay2` of EasyView and tiles), shown
     * while the MR icon has a glyph, in its colour.
     *
     * @param bars position of the two bars
     */
    private renderStatusBars(bars: readonly Box[]): (React.JSX.Element | null)[] {
        return this.props.model.status.map((status, i) => {
            const bar: Box | undefined = bars[i];
            return status.icon === '' || !bar ? null : (
                <div
                    key={`statusBar${i}`}
                    data-role={`statusBar${i + 1}`}
                    style={{
                        position: 'absolute',
                        ...bar,
                        background: color565ToCss(status.color),
                    }}
                />
            );
        });
    }

    private renderLayout(areas: ScreensaverAreas): React.JSX.Element {
        const layout: ScreensaverLayout = areas.layout;
        switch (layout) {
            case 'alternate':
                return this.renderAlternate(areas);
            case 'advanced':
                return this.renderAdvanced(areas);
            case 'tiles':
                return this.renderTiles(areas);
            case 'easyview':
                return this.renderEasyview(areas);
            default:
                return this.renderStandard(areas);
        }
    }

    render(): React.JSX.Element {
        const { model, ctx, global } = this.props;
        const areas = splitAreas(ctx.pageType, model.entities, global.model);
        return (
            <div
                data-page={ctx.pageType}
                data-layout={areas.layout}
                onPointerDown={this.onPointerDown}
                onPointerMove={this.onPointerMove}
                onPointerUp={this.onPointerUp}
                onPointerCancel={this.onPointerCancel}
                style={{
                    position: 'absolute',
                    inset: 0,
                    background: this.background(),
                    color: this.color(undefined),
                    fontFamily: theme.fontFamily,
                    overflow: 'hidden',
                    cursor: 'pointer',
                }}
            >
                {this.renderLayout(areas)}
            </div>
        );
    }
}
