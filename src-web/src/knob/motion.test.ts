import { describe, expect, it } from 'vitest';
import {
    centerAlpha,
    type RingLayout,
    type RingParam,
    ringPlace,
    ringSelected,
    ringSnap,
    ringState,
    ringStep,
    ringTick,
    ringWrap,
} from './motion';

const PARAM: RingParam = {
    stepsPerUnit: 3,
    follow: 0.35,
    tauMin: 0.008,
    tauMax: 0.055,
    tauSettle: 0.12,
    stillMin: 1,
    stillMax: 1,
    bump: 0.12,
    bounded: false,
    lo: 0,
    hi: 0,
};
const LAYOUT: RingLayout = { places: 8, radius: 94, radiusTop: 86, icon: 24, iconTop: 36, iconPreview: 16 };

function run(s: ReturnType<typeof ringState>, p: RingParam, seconds: number): void {
    for (let t = 0; t < seconds; t += 1 / 60) {
        ringTick(s, p, 1 / 60);
    }
}

describe('ring motion', () => {
    it('follows the finger and catches the nearest place after a second', () => {
        const s = ringState();
        ringStep(s, PARAM, 1, 0.1);
        run(s, PARAM, 0.6);
        expect(s.pos).toBeCloseTo(1 / 3, 1);
        run(s, PARAM, 1.5);
        expect(s.pos).toBe(0);
        ringStep(s, PARAM, 1, 0.1);
        ringStep(s, PARAM, 1, 0.1);
        run(s, PARAM, 2.5);
        expect(s.pos).toBe(1);
    });

    it('stops at the ends of a bounded list', () => {
        const p = { ...PARAM, bounded: true, hi: 1 };
        const s = ringState(1);
        ringStep(s, p, 1, 0.1);
        expect(s.target).toBe(1);
        expect(s.pos).toBeCloseTo(1.12);
        run(s, p, 2);
        expect(s.pos).toBe(1);
    });

    it('stays in the range of the entries, also when turning left from the first', () => {
        const s = ringState();
        for (let i = 0; i < 3; i++) {
            ringStep(s, PARAM, -1, 0.1);
        }
        ringWrap(s, 6);
        expect(ringSnap(s)).toBe(5);
        expect(ringSelected(s, 6)).toBe(5);
    });

    it('places the entries: closed all around, open with small previews at the bottom', () => {
        expect(ringPlace(LAYOUT, 'closed', 6, 0)).toMatchObject({ icon: 36, radius: 86, focus: 1 });
        expect(ringPlace(LAYOUT, 'closed', 6, 1).angle).toBeCloseTo(-60);
        expect(ringPlace(LAYOUT, 'closed', 6, -1).angle).toBeCloseTo(60);
        expect(ringPlace(LAYOUT, 'open', 20, -1).angle).toBeCloseTo(44);
        const preview = ringPlace(LAYOUT, 'open', 20, -4);
        expect(preview.angle).toBeCloseTo(151);
        expect(preview.icon).toBe(16);
        expect(ringPlace(LAYOUT, 'open', 20, 4.7).alpha).toBe(0);
    });

    it('hides the text in the middle half way between two places', () => {
        expect(centerAlpha(2)).toBe(1);
        expect(centerAlpha(2.5)).toBe(0);
    });
});
