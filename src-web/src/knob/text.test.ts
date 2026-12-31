import { describe, expect, it } from 'vitest';
import { circleWidth, lineLength, MESSAGE_RADIUS, messageSections, newsPages, noteFrame, wrapText } from './text';
import { measure } from './testing';

const LONG =
    'Die Waschmaschine ist seit 30 Minuten fertig. Bitte die Wäsche aufhängen, danach den Wasserhahn zudrehen und die Tür einen Spalt offen lassen.';

describe('texts of the knob', () => {
    it('breaks between words and cuts only a word that is too long alone', () => {
        expect(lineLength(measure, 16, 'eins zwei drei', 90, true)).toEqual({ length: 9, cut: false });
        expect(lineLength(measure, 16, 'Donaudampfschifffahrt', 90, true)).toEqual({ length: 9, cut: true });
        expect(lineLength(measure, 16, 'Donaudampfschifffahrt', 90, false).length).toBe(21);
        expect(wrapText(measure, 16, 'eins zwei drei vier', 2, () => 90, true)).toEqual(['eins zwei', 'drei vier']);
    });

    it('splits a message into sections of about the same length, nothing gets lost', () => {
        const sections = messageSections(measure, LONG);
        expect(sections.length).toBeGreaterThan(3);
        expect(sections.join(' ')).toBe(LONG);
        const limit = (MESSAGE_RADIUS * 160 * Math.PI) / 180;
        const widths = sections.map(s => measure(s, 16));
        expect(Math.max(...widths)).toBeLessThanOrEqual(limit);
        expect(Math.min(...widths)).toBeGreaterThan(Math.max(...widths) / 3);
        expect(messageSections(measure, '')).toEqual(['']);
        expect(messageSections(measure, 'kurz')).toEqual(['kurz']);
    });

    it('wraps a headline into the circle, a long one gets several pages', () => {
        const [page, ...more] = newsPages(measure, 'Müllabfuhr', 'Morgen wird die Biotonne abgeholt.');
        expect(more).toEqual([]);
        expect(page?.size).toBe(24);
        for (const line of page?.lines ?? []) {
            expect(measure(line.text, 16)).toBeLessThanOrEqual(circleWidth(line.y, 7, 109));
        }
        const pages = newsPages(measure, 'Unwetterwarnung', `${LONG} ${LONG} ${LONG}`);
        expect(pages.length).toBeGreaterThan(1);
        expect(pages.flatMap(p => p.lines.map(l => l.text)).join(' ')).toBe(`${LONG} ${LONG} ${LONG}`);
        expect(pages.every(p => p.heading.length > 0)).toBe(true);
    });

    it('a message like a headline stays above its buttons, with an icon below it', () => {
        for (const icon of [false, true]) {
            const frame = noteFrame(icon);
            for (const page of newsPages(measure, 'Waschmaschine', `${LONG} ${LONG}`, frame)) {
                const lines = [
                    ...page.heading.map(l => [l, page.size] as const),
                    ...page.lines.map(l => [l, 16] as const),
                ];
                for (const [line, size] of lines) {
                    expect(measure(line.text, size)).toBeLessThanOrEqual(frame.width(line.y, 5) + 4);
                    expect(line.y - size / 2).toBeGreaterThanOrEqual(frame.top - 2);
                    expect(line.y + size / 2).toBeLessThanOrEqual(frame.top + frame.height + 2);
                }
            }
        }
    });
});
