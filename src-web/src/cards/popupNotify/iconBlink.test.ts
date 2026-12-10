import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { color565ToCss } from '../../protocol/color';
import { initialGlobalState } from '../../store/PanelStore';
import type { CardProps } from '../CardContract';
import { PopupNotify3 } from '../popupNotify3/PopupNotify3';
import { initial as initial3, type PopupNotify3Model } from '../popupNotify3/parse';
import { blinkIconColor, ICON_BLINK_MS, IconBlinkTimer, optionalColor } from './iconBlink';
import { PopupNotify } from './PopupNotify';
import { initial, type PopupNotifyModel } from './parse';

describe('icon blink helpers', () => {
    it('optionalColor: empty, missing or no number = undefined', () => {
        expect(optionalColor(undefined)).toBeUndefined();
        expect(optionalColor('')).toBeUndefined();
        expect(optionalColor(' ')).toBeUndefined();
        expect(optionalColor('x')).toBeUndefined();
        expect(optionalColor('0')).toBe(0);
        expect(optionalColor('63488')).toBe(63488);
    });

    it('blinkIconColor: even phases the icon colour, odd ones the second colour', () => {
        expect(blinkIconColor(1, 2, 0)).toBe(1);
        expect(blinkIconColor(1, 2, 1)).toBe(2);
        expect(blinkIconColor(1, 2, 2)).toBe(1);
        expect(blinkIconColor(1, undefined, 1)).toBe(1);
    });

    describe('IconBlinkTimer', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('ticks every second while active, restart(false) and stop end it', () => {
            const tick = vi.fn();
            const timer = new IconBlinkTimer(tick);
            timer.restart(true);
            vi.advanceTimersByTime(ICON_BLINK_MS * 3);
            expect(tick).toHaveBeenCalledTimes(3);
            timer.restart(false);
            expect(timer.running).toBe(false);
            vi.advanceTimersByTime(ICON_BLINK_MS * 3);
            expect(tick).toHaveBeenCalledTimes(3);
            timer.restart(true);
            timer.stop();
            vi.advanceTimersByTime(ICON_BLINK_MS * 3);
            expect(tick).toHaveBeenCalledTimes(3);
        });
    });
});

type Card<M> = React.Component<CardProps<M>, { iconPhase: number }> & {
    componentDidMount: () => void;
    componentDidUpdate: (prev: CardProps<M>) => void;
    componentWillUnmount: () => void;
};

/**
 * An unmounted popup card whose setState applies at once (like notify.test.ts of the screensaver)
 *
 * @param make creates the card
 * @param model the first model
 */
function harness<M>(
    make: (props: CardProps<M>) => Card<M>,
    model: M,
): { card: Card<M>; color: () => string; update: (model: M) => void } {
    const props: CardProps<M> = {
        model,
        ctx: { pageType: 'popupNotify', pageArgs: [] },
        global: initialGlobalState('eu'),
        send: () => undefined,
        press: () => undefined,
        openPopup: () => undefined,
    };
    const card = make(props);
    card.setState = (update: unknown): void => {
        const patch: unknown =
            typeof update === 'function' ? (update as (s: { iconPhase: number }) => object)(card.state) : update;
        card.state = { ...card.state, ...(patch as object) };
    };
    card.componentDidMount();
    return {
        card,
        color: (): string => {
            const m = /data-icon=""[^>]*>.*?color:\s*([^;"]+)/.exec(
                renderToStaticMarkup(card.render() as React.ReactElement),
            );
            return m?.[1] ?? '';
        },
        update: (next: M): void => {
            const prev = card.props;
            Object.assign(card, { props: { ...prev, model: next } });
            card.componentDidUpdate(prev);
        },
    };
}

const RED = 63488;
const BLUE = 31;

describe('popups with a blinking icon', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('popupNotify: the icon alternates every second, a payload without field 16 stops it', () => {
        const model = (over: Partial<PopupNotifyModel>): PopupNotifyModel => ({
            ...initial(),
            icon: '\uE5D8',
            iconColor: RED,
            ...over,
        });
        const h = harness(
            p => new PopupNotify(p) as unknown as Card<PopupNotifyModel>,
            model({ iconBlinkColor: BLUE, updates: 1 }),
        );
        expect(h.color()).toBe(color565ToCss(RED));
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.color()).toBe(color565ToCss(BLUE));
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.color()).toBe(color565ToCss(RED));
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.color()).toBe(color565ToCss(BLUE));
        // a new payload without the second colour: steady in the icon colour
        h.update(model({ updates: 2 }));
        expect(h.color()).toBe(color565ToCss(RED));
        vi.advanceTimersByTime(ICON_BLINK_MS * 3);
        expect(h.color()).toBe(color565ToCss(RED));
        h.card.componentWillUnmount();
    });

    it('popupNotify3: the big icon alternates every second, without field 12 it stays', () => {
        const model = (over: Partial<PopupNotify3Model>): PopupNotify3Model => ({
            ...initial3(),
            icon: '\uE5D8',
            iconColor: RED,
            ...over,
        });
        const h = harness(p => new PopupNotify3(p) as unknown as Card<PopupNotify3Model>, model({ updates: 1 }));
        vi.advanceTimersByTime(ICON_BLINK_MS * 3);
        expect(h.color()).toBe(color565ToCss(RED));
        h.update(model({ iconBlinkColor: BLUE, updates: 2 }));
        expect(h.color()).toBe(color565ToCss(RED));
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.color()).toBe(color565ToCss(BLUE));
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.color()).toBe(color565ToCss(RED));
        h.card.componentWillUnmount();
        vi.advanceTimersByTime(ICON_BLINK_MS);
        expect(h.card.state.iconPhase).toBe(2);
    });
});
