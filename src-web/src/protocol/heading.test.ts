import { describe, expect, it } from 'vitest';
import { defaultHeadingFont, notify3ButtonFont, notifyButtonFont, notifyHeadingFont, splitHeading } from './heading';

describe('heading font', () => {
    it('eu and web-l: font 2, only cardGrid2 font 1', () => {
        for (const model of ['eu', 'web-l'] as const) {
            expect(defaultHeadingFont('cardGrid2', model)).toBe(1);
            for (const page of ['cardGrid', 'cardGrid3', 'cardEntities', 'cardMedia', 'cardSchedule', 'cardThermo2']) {
                expect(defaultHeadingFont(page, model), `${model} ${page}`).toBe(2);
            }
        }
    });

    it('us-p and web-p: font 1 for cardMedia, cardSchedule, cardThermo2, else font 2 (also cardGrid2)', () => {
        for (const model of ['us-p', 'web-p'] as const) {
            for (const page of ['cardMedia', 'cardSchedule', 'cardThermo2']) {
                expect(defaultHeadingFont(page, model), `${model} ${page}`).toBe(1);
            }
            for (const page of ['cardGrid', 'cardGrid2', 'cardEntities', 'cardThermo', 'cardPower', 'cardDevice1']) {
                expect(defaultHeadingFont(page, model), `${model} ${page}`).toBe(2);
            }
        }
    });

    it('us-l: font 1 for cardGrid2, cardSchedule, cardMedia, cardPower and the charts, cardThermo2', () => {
        const font1 = [
            'cardGrid2',
            'cardSchedule',
            'cardMedia',
            'cardPower',
            'cardChart',
            'cardLChart',
            'cardPChart',
            'cardThermo2',
        ];
        for (const page of font1) {
            expect(defaultHeadingFont(page, 'us-l'), page).toBe(1);
        }
        const font2 = ['cardGrid', 'cardGrid3', 'cardEntities', 'cardThermo', 'cardAlarm', 'cardQR', 'cardDevice1'];
        for (const page of [...font2, 'cardDevice2', 'cardDevice3']) {
            expect(defaultHeadingFont(page, 'us-l'), page).toBe(2);
        }
    });

    it('popupNotify heading and buttons: us-l font 1, else font 2; popupNotify3 buttons eu/us-l 4, us-p 3', () => {
        for (const model of ['eu', 'web-l', 'us-p', 'web-p'] as const) {
            expect(notifyHeadingFont(model), model).toBe(2);
            expect(notifyButtonFont(model), model).toBe(2);
        }
        expect(notifyHeadingFont('us-l')).toBe(1);
        expect(notifyButtonFont('us-l')).toBe(1);
        expect(notify3ButtonFont('us-l')).toBe(4);
        expect(notify3ButtonFont('eu')).toBe(4);
        expect(notify3ButtonFont('web-l')).toBe(4);
        expect(notify3ButtonFont('us-p')).toBe(3);
        expect(notify3ButtonFont('web-p')).toBe(3);
    });

    it('takes the font from the suffix and removes it, without one the default', () => {
        expect(splitHeading('Küche¬1', 2)).toEqual({ body: 'Küche', font: 1 });
        expect(splitHeading('Küche¬2', 1)).toEqual({ body: 'Küche', font: 2 });
        expect(splitHeading('Küche', 2)).toEqual({ body: 'Küche', font: 2 });
        expect(splitHeading('Küche', 1)).toEqual({ body: 'Küche', font: 1 });
        expect(splitHeading('', 2)).toEqual({ body: '', font: 2 });
        expect(splitHeading('¬1', 2)).toEqual({ body: '', font: 1 });
    });
});
