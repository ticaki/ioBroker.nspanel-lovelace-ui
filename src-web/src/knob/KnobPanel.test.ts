import { describe, expect, it } from 'vitest';
import { isCardModel, isPanelModel, isServerFrame } from '../protocol/types';
import { knobScale } from './KnobPanel';

describe('KnobPanel', () => {
    it('scales by whole screen pixels and never below the size of the display', () => {
        expect(knobScale(600, 500, 1)).toBe(2);
        expect(knobScale(300, 719, 1)).toBe(1);
        expect(knobScale(100, 100, 1)).toBe(1);
        // phone: 360 css px are 1080 screen px
        expect(knobScale(360, 640, 3)).toBeCloseTo(4 / 3);
        expect(knobScale(480, 480, 0)).toBe(2);
    });

    it('the model is known in the hello, but is not drawn with the cards', () => {
        expect(isPanelModel('knob')).toBe(true);
        expect(isCardModel('knob')).toBe(false);
        expect(isPanelModel('knob2')).toBe(false);
        expect(isServerFrame({ t: 'hello', model: 'knob', kind: 'web' })).toBe(true);
    });
});
