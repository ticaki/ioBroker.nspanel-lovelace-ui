import { describe, expect, it } from 'vitest';
import { isCardModel, isPanelModel, isServerFrame } from '../protocol/types';
import { knobSize, shownBrightness } from './KnobPanel';

describe('KnobPanel', () => {
    it('is drawn in the resolution of the screen', () => {
        expect(knobSize(600, 500, 1)).toEqual({ css: 500, pixels: 500 });
        expect(knobSize(360, 640, 2)).toEqual({ css: 360, pixels: 720 });
        // not bigger than useful, and never fewer pixels than the device has
        expect(knobSize(2000, 1400, 2)).toEqual({ css: 720, pixels: 960 });
        expect(knobSize(150, 150, 1)).toEqual({ css: 150, pixels: 240 });
        expect(knobSize(300, 300, 0)).toEqual({ css: 300, pixels: 300 });
    });

    it('a dimmed display can still be read, only 0 is dark', () => {
        expect(shownBrightness(0)).toBe(0);
        expect(shownBrightness(3)).toBe(12);
        expect(shownBrightness(60)).toBe(60);
    });

    it('no picture is ever read back from a canvas: protection against fingerprinting returns stripes', () => {
        const sources = import.meta.glob<string>(['./*.ts', './*.tsx', '!./*.test.ts'], {
            query: '?raw',
            import: 'default',
            eager: true,
        });
        expect(Object.keys(sources).length).toBeGreaterThan(8);
        for (const [file, text] of Object.entries(sources)) {
            expect(/getImageData|toDataURL|toBlob|readPixels/.test(text), file).toBe(false);
            // the browser claims to be English as well
            expect(/navigator\.language|\blanguage\(\)/.test(text), file).toBe(false);
        }
    });

    it('the model is known in the hello, but is not drawn with the cards', () => {
        expect(isPanelModel('knob')).toBe(true);
        expect(isCardModel('knob')).toBe(false);
        expect(isPanelModel('knob2')).toBe(false);
        expect(isServerFrame({ t: 'hello', model: 'knob', kind: 'web' })).toBe(true);
    });
});
