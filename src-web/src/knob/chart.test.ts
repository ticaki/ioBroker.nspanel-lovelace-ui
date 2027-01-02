import { describe, expect, it } from 'vitest';
import { knobChartNumber, parseKnobChart, type KnobChart } from '../../../src/lib/types/knob';
import {
    barAngle,
    barLayout,
    gridTicks,
    lineLayout,
    lineTicks,
    norm180,
    ownTicks,
    pchip,
    pieAngles,
    piePercent,
    pieRotation,
    pieSliceAt,
    valueRadius,
} from './chart';
import { parsePage, placeholderOf } from './messages';
import { Bench, example, exampleLine, exampleLines } from './testing';

const CFG = exampleLine('cfg', 'knobCfg');
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** the chart of an example */
function chartOf(name: string, n = 0): KnobChart {
    const card = name.split('-')[0] ?? '';
    const chart = parseKnobChart(card, (exampleLines(name, 'entityUpd')[n] ?? '').split('~'));
    if (!chart) {
        throw new Error(`no chart in ${name}`);
    }
    return chart;
}

/** started, the chart page of an example is shown and entered */
function chartPage(name: string): Bench {
    const b = new Bench();
    b.engine.reset('0.0.9');
    b.send(CFG, ...example(name).slice(0, 4)).run(4);
    b.took();
    return b;
}

/** what the middle shows */
function center(b: Bench): { value: string; label: string } {
    const { value, label } = b.engine.charts.center(b.engine.charts.selected, DAYS);
    return { value, label };
}

/** degrees the chart is turned against its rest */
function turned(b: Bench): number {
    const deck = b.engine.charts;
    return norm180(deck.pose(true).rotation - deck.pose(false).rotation);
}

describe('knob charts: messages', () => {
    it('the three cards are chart pages with the placeholder of a chart, no notice', () => {
        for (const card of ['cardChart', 'cardLChart', 'cardPChart']) {
            // bars, line and pie have their own stand-in each, as on the device
            expect(placeholderOf(card)).toBe({ cardChart: 'bar', cardLChart: 'line', cardPChart: 'chart' }[card]);
            const page = parsePage(card, exampleLine(card, 'entityUpd').split('~').slice(1));
            expect(page.view).toBe('chart');
            expect(page.chart?.kind).toBe(card === 'cardChart' ? 'bar' : card === 'cardLChart' ? 'line' : 'pie');
        }
        const b = chartPage('cardChart');
        expect(b.engine).toMatchObject({ isChart: true, isNotice: false, stateName: 'page', title: 'Stromverbrauch' });
    });

    it('reads every example', () => {
        expect(chartOf('cardChart')).toMatchObject({ kind: 'bar', ring: true, outward: false });
        expect(chartOf('cardChart-outward')).toMatchObject({ outward: true });
        expect(chartOf('cardChart-7')).toMatchObject({ ring: false });
        expect(chartOf('cardLChart')).toMatchObject({ kind: 'line', ring: true, time: 5595 });
        expect(chartOf('cardLChart-7')).toMatchObject({ ring: false, time: undefined });
        expect(chartOf('cardPChart')).toMatchObject({ kind: 'pie', mode: 3, sum: '11,50 kWh' });
    });
});

describe('knob charts: layout', () => {
    it('bars: a ring divides the circle by the bars, an open row keeps one place free for the seam', () => {
        const day = chartOf('cardChart');
        const week = chartOf('cardChart-7');
        const most = chartOf('cardChart-60');
        if (day.kind !== 'bar' || week.kind !== 'bar' || most.kind !== 'bar') {
            throw new Error('bars expected');
        }
        expect(barLayout(day)).toMatchObject({ count: 24, places: 24, slot: 15, seam: 0 });
        expect(barLayout(day).wedge).toBeCloseTo(11.4);
        expect(barLayout(week)).toMatchObject({ count: 7, places: 8, slot: 45, wedge: 20, seam: 337.5 });
        expect(barLayout(most)).toMatchObject({ slot: 6 });
        expect(barAngle(barLayout(day), 0)).toBe(7.5);
        expect(barAngle(barLayout(week), 6)).toBe(292.5);
    });

    it('bars: the knob computes the scale itself, at most four steps, around 0 with negative values', () => {
        expect(ownTicks([3, 29])).toEqual([0, 10, 20, 30]);
        expect(ownTicks([79, 142])).toEqual([0, 50, 100, 150]);
        expect(ownTicks([-412, 342])).toEqual([-500, 0, 500]);
        expect(ownTicks([-120, -5])).toEqual([-150, -100, -50, 0]);
        expect(ownTicks([0, 0])).toEqual([0, 1]);
        expect(ownTicks([23_505]).length).toBeLessThanOrEqual(5);
        // inwards a large value comes close to the middle, outwards it is the other way round
        expect(valueRadius([0, 10, 20, 30], 30, true)).toBe(52);
        expect(valueRadius([0, 10, 20, 30], 0, true)).toBe(95);
        expect(valueRadius([0, 10, 20, 30], 30, false)).toBe(95);
        expect(valueRadius([-500, 0, 500], 0, true)).toBeCloseTo(73.5);
    });

    it('line: the ticks of the message, own ones when they do not fit; close circles are thinned out', () => {
        const day = chartOf('cardLChart');
        if (day.kind !== 'line') {
            throw new Error('line expected');
        }
        expect(lineTicks(day)).toEqual([0, 10, 20, 30]);
        expect(lineTicks({ ...day, ticks: [0, 10] })).toEqual([0, 10, 20, 30]);
        expect(lineTicks({ ...day, ticks: [] })).toEqual([0, 10, 20, 30]);
        expect(gridTicks([0, 10, 20, 30])).toEqual([0, 10, 20, 30]);
        expect(gridTicks([0, 1, 2, 3, 4, 5])).toEqual([0, 1, 2, 3, 4, 5]);
        expect(gridTicks([0, 1, 2, 3, 4, 5, 6])).toEqual([0, 2, 4, 6]);
        expect(gridTicks([0, 1, 2, 3, 4, 5, 6, 7])).toEqual([0, 2, 4, 6, 7]);
    });

    it('line with a time: the places stand on round times, 30 minutes for a day, and on the new end', () => {
        const day = chartOf('cardLChart');
        const week = chartOf('cardLChart-week');
        if (day.kind !== 'line' || week.kind !== 'line') {
            throw new Error('line expected');
        }
        const layout = lineLayout(day);
        expect(layout).toMatchObject({ span: 360, gap: 0, seam: 0, straight: false, days: false });
        // 21:30, 22:00 … 21:00 and the end at 21:15: the place at 21:00 is 3.75 degrees away and stays
        expect(layout.stops).toHaveLength(49);
        expect(layout.stops[0]).toEqual({ x: 15, angle: 3.75 });
        expect(layout.stops.at(-1)).toEqual({ x: 1440, angle: 360 });
        expect(layout.stops.every(stop => stop.x === 1440 || (5595 + stop.x) % 30 === 0)).toBe(true);
        // seven days: every three hours
        const long = lineLayout(week);
        expect(long.days).toBe(true);
        expect(long.stops.slice(0, 2).map(stop => stop.x)).toEqual([165, 345]);
    });

    it('line without a time: every point is a place, an open row keeps a free place; straight up to 24 points', () => {
        const seven = chartOf('cardLChart-7');
        const straight = chartOf('cardLChart-24');
        const smooth = chartOf('cardLChart-25');
        if (seven.kind !== 'line' || straight.kind !== 'line' || smooth.kind !== 'line') {
            throw new Error('line expected');
        }
        const layout = lineLayout(seven);
        expect(layout).toMatchObject({ span: 315, gap: 45, seam: 337.5, straight: true });
        expect(layout.stops.map(stop => stop.angle)).toEqual([0, 52.5, 105, 157.5, 210, 262.5, 315]);
        expect(lineLayout(straight)).toMatchObject({ straight: true, gap: 14.4 });
        expect(lineLayout(smooth)).toMatchObject({ straight: false, gap: 30 });
    });

    it('the smooth curve runs through every point, is flat at peaks and never leaves its two neighbours', () => {
        const xs = [0, 10, 20, 30, 40, 55];
        const ys = [5, 9, 9, 2, 14, 14];
        const curve = pchip(xs, ys);
        for (let i = 0; i < xs.length - 1; i++) {
            expect(curve.at(i, 0)).toBeCloseTo(ys[i] ?? 0);
            expect(curve.at(i, 1)).toBeCloseTo(ys[i + 1] ?? 0);
            for (let t = 0; t <= 1; t += 0.05) {
                const y = curve.at(i, t);
                expect(y).toBeGreaterThanOrEqual(Math.min(ys[i] ?? 0, ys[i + 1] ?? 0) - 1e-9);
                expect(y).toBeLessThanOrEqual(Math.max(ys[i] ?? 0, ys[i + 1] ?? 0) + 1e-9);
            }
        }
        // flat between two equal values and at the valley
        expect(curve.at(1, 0.5)).toBeCloseTo(9);
        expect(curve.at(2, 0.98)).toBeCloseTo(2, 1);
    });

    it('pie: the angles follow the numbers, a narrow slice gets 5 degrees, one of 0 has no area', () => {
        const pie = chartOf('cardPChart');
        const zero = chartOf('cardPChart-zero');
        if (pie.kind !== 'pie' || zero.kind !== 'pie') {
            throw new Error('pie expected');
        }
        const values = pie.slices.map(slice => slice.value);
        const angles = pieAngles(values);
        expect(angles[0]?.[0]).toBe(0);
        expect(angles.at(-1)?.[1]).toBeCloseTo(360);
        // 1.7 % would be 6.3 degrees, 0.4 % are widened
        const narrow = pieAngles([610, 350, 20, 4, 16]);
        expect((narrow[3]?.[1] ?? 0) - (narrow[3]?.[0] ?? 0)).toBeCloseTo(5);
        expect(narrow.at(-1)?.[1]).toBeCloseTo(360);
        expect(piePercent(values, 4)).toBe('2 %');
        expect(piePercent([610, 350, 20, 4, 16], 3)).toBe('<1 %');
        expect(piePercent([999, 1], 0)).toBe('>99 %');
        const none = pieAngles(zero.slices.map(slice => slice.value));
        expect(none[1]?.[0]).toBe(none[1]?.[1]);
        expect(
            piePercent(
                zero.slices.map(slice => slice.value),
                1,
            ),
        ).toBe('0 %');
        expect(pieAngles([0, 0])).toEqual([]);
    });

    it('pie: a half position has the seam at the top, turning right brings the slice left of it up', () => {
        const angles = pieAngles([50, 25, 25]);
        expect(pieRotation(angles, 0.5)).toBe(0);
        expect(pieSliceAt(1, 3)).toBe(2);
        expect(pieSliceAt(0, 3)).toBe(0);
        // the middle of the last slice (315 degrees) comes to the top clockwise
        expect(pieRotation(angles, 1)).toBe(45);
        expect(pieRotation(angles, 0)).toBe(-90);
        expect(pieRotation(angles, 2)).toBe(135);
    });
});

describe('knob charts: bars are selected like the entries of a menu', () => {
    it('at rest the newest bar stands at the top, the middle shows its value and label', () => {
        const b = chartPage('cardChart');
        expect(b.engine.charts).toMatchObject({ selected: 23, atRest: true, empty: false });
        expect(center(b)).toEqual({ value: '1,7', label: '20:00' });
        expect(b.engine.charts.center(23, DAYS)).toMatchObject({ min: '0,2', max: '2,9' });
    });

    it('three steps per bar: turning right leads to older values, the chart turns with the wheel', () => {
        const b = chartPage('cardChart');
        b.turn(3, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(22);
        expect(center(b)).toEqual({ value: '2,3', label: '19:00' });
        // one place of 15 degrees clockwise: what stood left of the top is there now
        expect(turned(b)).toBeCloseTo(-15);
        b.turn(6, 0.02).run(1.5);
        expect(center(b)).toEqual({ value: '1,3', label: '17:00' });
        b.turn(-9, 0.02).run(1.5);
        expect(b.engine.charts).toMatchObject({ selected: 23, atRest: true });
        expect(b.took()).toEqual([]);
    });

    it('runs along while turning and catches the next bar after a rest', () => {
        const b = chartPage('cardChart');
        b.turn(1, 0.05);
        expect(turned(b)).toBeLessThan(-2);
        expect(turned(b)).toBeGreaterThan(-6);
        // a single step falls back, two steps go on to the next bar
        b.run(1.5);
        expect(b.engine.charts.selected).toBe(23);
        b.turn(2, 0.05).run(1.5);
        expect(b.engine.charts.selected).toBe(22);
        expect(turned(b)).toBeCloseTo(-15);
    });

    it('a ring goes over the seam without a stop', () => {
        const b = chartPage('cardChart');
        b.turn(-3, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(0);
        expect(center(b)).toEqual({ value: '1,0', label: '21:00' });
        b.turn(3, 0.02).run(1.5);
        expect(b.engine.charts).toMatchObject({ selected: 23, atRest: true });
    });

    it('an open row: nothing catches in the free place, turning goes on to the other end', () => {
        const b = chartPage('cardChart-7');
        expect(center(b)).toEqual({ value: '11', label: 'So' });
        b.turn(3, 0.02).run(1.5);
        expect(center(b)).toEqual({ value: '14,2', label: 'Sa' });
        expect(turned(b)).toBeCloseTo(-45);
        b.turn(-3, 0.02).run(1.5);
        b.turn(-3, 0.02).run(2.5);
        // over the free place to Monday: two places of 45 degrees
        expect(center(b)).toEqual({ value: '8,4', label: 'Mo' });
        expect(turned(b)).toBeCloseTo(90);
        b.turn(3, 0.02).run(2.5);
        expect(center(b)).toEqual({ value: '11', label: 'So' });
    });

    it('a label of the middle of its own: the month in full', () => {
        const b = chartPage('cardChart-negative');
        expect(center(b)).toEqual({ value: '-39', label: 'Dezember' });
        expect(b.engine.charts.barLayout?.ticks).toEqual([-500, 0, 500]);
    });

    it('a click leads back to rest, nothing is sent', () => {
        const b = chartPage('cardChart');
        b.turn(12, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(19);
        b.press().run(1.5);
        expect(b.engine.charts).toMatchObject({ selected: 23, atRest: true });
        b.double().run(1);
        expect(b.took()).toEqual([]);
        expect(b.engine.stateName).toBe('page');
    });

    it('after 30 seconds without an input the chart is back at rest', () => {
        const b = chartPage('cardChart');
        b.send('timeout~0').turn(30, 0.02).run(28);
        expect(b.engine.charts.selected).toBe(13);
        b.run(4);
        expect(b.engine.charts).toMatchObject({ selected: 23, atRest: true });
    });

    it('new values at rest are shown at once and fade in', () => {
        const b = chartPage('cardChart');
        const next = exampleLine('cardChart', 'entityUpd').replace('~17^20:00~~1~0', '~25^20:00~~1~0');
        b.send(next).run(0.05);
        expect(center(b)).toEqual({ value: '2,5', label: '20:00' });
        expect(b.engine.fade).toBeGreaterThan(0.5);
        expect(b.engine.chartHeld).toBe(false);
    });

    it('new values while the chart is turned wait until it is back at rest', () => {
        const b = chartPage('cardChart');
        const next = exampleLine('cardChart', 'entityUpd')
            .replace('~17^20:00~~1~0', '~25^20:00~~1~0')
            .replace('~23^^19:00', '~99^^19:00');
        b.turn(3, 0.02).run(1.5);
        b.send(next).run(5);
        expect(center(b)).toEqual({ value: '2,3', label: '19:00' });
        expect(b.engine.charts).toMatchObject({ heldCount: 1, atRest: false });
        expect(b.engine.fade).toBe(0);
        b.press().run(1);
        expect(center(b)).toEqual({ value: '2,5', label: '20:00' });
        expect(b.engine.chartHeld).toBe(false);
        b.turn(3, 0.02).run(1.5);
        expect(center(b)).toEqual({ value: '9,9', label: '19:00' });
    });

    it('a long press leads to the page selection with the chart at rest, another one to the screensaver', () => {
        const b = chartPage('cardChart');
        b.turn(6, 0.02).run(1.5).hold().run(1);
        expect(b.engine.stateName).toBe('browse');
        expect(b.engine.charts.atRest).toBe(true);
        b.hold();
        expect(b.took()).toEqual(['sleepReached,cardChart']);
        const c = chartPage('cardPChart');
        c.hold().run(1).turn(2);
        expect(c.took()).toEqual(['buttonPress2,bSubNext,button']);
    });

    it('an empty chart: nothing to turn, nothing to press', () => {
        for (const name of ['cardChart-empty', 'cardLChart-empty', 'cardPChart-empty']) {
            const b = chartPage(name);
            b.turn(9).rest().press().run(0.5);
            expect(b.engine.charts, name).toMatchObject({ empty: true, selected: -1, atRest: true });
            expect(b.took(), name).toEqual([]);
            expect(b.engine.text('noData')).toBe('Keine Daten');
        }
    });
});

describe('knob charts: a line follows the wheel by the same angle', () => {
    it('at rest the new end stands at the top with its value and time', () => {
        const b = chartPage('cardLChart');
        const chart = chartOf('cardLChart');
        expect(b.engine.charts.atRest).toBe(true);
        expect(center(b)).toEqual({
            value: knobChartNumber(chart.kind === 'line' ? (chart.points.at(-1)?.y ?? 0) : 0),
            label: '21:15',
        });
    });

    it('6 degrees per step; a whole turn of the wheel turns the chart once round', () => {
        const b = chartPage('cardLChart');
        b.turn(5, 0.02).run(0.06);
        // right = clockwise: older values come to the top
        expect(turned(b)).toBeLessThan(-24);
        expect(turned(b)).toBeGreaterThanOrEqual(-30.01);
        b.turn(25, 0.02).run(0.06);
        expect(Math.abs(turned(b))).toBeGreaterThan(170);
        b.turn(30, 0.02).run(1);
        expect(b.engine.charts.atRest).toBe(true);
        expect(b.took()).toEqual([]);
    });

    it('catches softly on the grid: the middle shows the value of the curve and the time of that place', () => {
        const b = chartPage('cardLChart');
        const chart = chartOf('cardLChart');
        if (chart.kind !== 'line') {
            throw new Error('line expected');
        }
        // 4 steps = 24 degrees; the places lie 3.75, 11.25, 18.75, 26.25 … degrees before the end: 19:30 is the nearest
        b.turn(4, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(-26.25);
        expect(b.engine.charts.lineX).toBe(1335);
        const point = chart.points.find(p => p.x === 1335);
        expect(center(b)).toEqual({ value: knobChartNumber(point?.y ?? 0), label: '19:30' });
        // one step more: the wheel stands at 30 degrees, exactly between two places, the older one counts
        b.turn(1, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(-33.75);
        expect(center(b).label).toBe('19:00');
        // to the left over the seam: the oldest place
        b.turn(-6, 0.03).run(1);
        expect(center(b).label).toBe('21:30');
        expect(turned(b)).toBeCloseTo(3.75);
    });

    it('a click and 30 seconds lead back to the new end on the shorter way', () => {
        const b = chartPage('cardLChart');
        b.send('timeout~0').turn(-20, 0.02).run(1).press().run(1.5);
        expect(b.engine.charts.atRest).toBe(true);
        b.turn(20, 0.02).run(29);
        expect(b.engine.charts.atRest).toBe(false);
        b.run(3);
        expect(b.engine.charts.atRest).toBe(true);
    });

    it('seven points: every point is a place, the label comes from its x tick', () => {
        const b = chartPage('cardLChart-7');
        expect(center(b)).toEqual({ value: '11', label: 'So' });
        // 9 steps = 54 degrees, the points are 52.5 degrees apart
        b.turn(9, 0.02).run(1);
        expect(center(b)).toEqual({ value: '14,2', label: 'Sa' });
        expect(turned(b)).toBeCloseTo(-52.5);
        // in the free place nothing catches: the nearer end counts
        b.turn(-12, 0.02).run(1);
        expect(['So', 'Mo']).toContain(center(b).label);
    });

    it('a window of more than a day shows the day in front of the time', () => {
        const b = chartPage('cardLChart-week');
        expect(center(b).label).toBe('Fr 21:15');
        b.turn(2, 0.02).run(1);
        expect(center(b).label).toBe('Fr 15:00');
    });

    it('new values while the line is turned wait, at rest they are shown at once', () => {
        const b = chartPage('cardLChart');
        const next = exampleLine('cardLChart', 'entityUpd').replace(/~1440:\d+~~1~5595$/, '~1440:27~~1~5610');
        b.turn(10, 0.02).run(1).send(next).run(1);
        expect(b.engine.charts.heldCount).toBe(1);
        expect(center(b).label).toBe('17:00');
        b.press().run(1);
        expect(center(b)).toEqual({ value: '2,7', label: '21:30' });
    });
});

describe('knob charts: pie', () => {
    it('the overview has no selection; the first step brings the neighbour of the seam under the bump', () => {
        const right = chartPage('cardPChart');
        expect(right.engine.charts).toMatchObject({ selected: -1, atRest: true, selecting: false });
        right.turn(1).run(1.5);
        expect(right.engine.charts).toMatchObject({ selected: 4, selecting: true });
        const left = chartPage('cardPChart');
        left.turn(-1).run(1.5);
        expect(left.engine.charts.selected).toBe(0);
        expect(left.took()).toEqual([]);
    });

    it('three steps per slice, the middle of the slice stands at the top', () => {
        const b = chartPage('cardPChart');
        const chart = chartOf('cardPChart');
        if (chart.kind !== 'pie') {
            throw new Error('pie expected');
        }
        const angles = pieAngles(chart.slices.map(slice => slice.value));
        b.turn(1).run(1.5).turn(3, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(3);
        const [from = 0, to = 0] = angles[3] ?? [];
        expect(norm180((from + to) / 2 + b.engine.charts.pose(true).rotation)).toBeCloseTo(0);
        b.turn(-6, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(0);
    });

    it('a click selects the first slice, another one leads back to the overview, so do 30 seconds', () => {
        const b = chartPage('cardPChart');
        b.send('timeout~0').press().run(1);
        expect(b.engine.charts.selected).toBe(0);
        b.press().run(1);
        expect(b.engine.charts).toMatchObject({ selected: -1, atRest: true });
        b.turn(-1).run(1).turn(-3, 0.02).run(28);
        expect(b.engine.charts.selected).toBe(1);
        b.run(3);
        expect(b.engine.charts).toMatchObject({ selected: -1, atRest: true });
        expect(b.took()).toEqual([]);
    });

    it('a slice of 0 can be selected: the pie catches on its border', () => {
        const b = chartPage('cardPChart-zero');
        b.turn(-1).run(1).turn(-3, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(1);
        const chart = b.engine.charts.chart;
        expect(chart?.kind === 'pie' && chart.slices[1]).toMatchObject({ name: 'Auto', value: 0, text: '0,00 kWh' });
    });

    it('new values glide, the selected slice stays; another number of slices is a new chart', () => {
        const b = chartPage('cardPChart-update');
        const [, second = '', third = ''] = exampleLines('cardPChart-update', 'entityUpd');
        b.turn(1).run(1).turn(3, 0.02).run(1.5);
        expect(b.engine.charts.selected).toBe(3);
        b.send(second).run(0.1);
        const during = b.engine.charts.pose(true).values[1] ?? 0;
        expect(during).toBeGreaterThan(269_565);
        expect(during).toBeLessThan(388_889);
        b.run(1);
        expect(b.engine.charts.pose(true).values[1]).toBe(388_889);
        expect(b.engine.charts).toMatchObject({ selected: 3, selecting: true });
        b.send(third).run(1);
        expect(b.engine.charts).toMatchObject({ selected: -1, atRest: true });
    });
});

describe('knob charts: any operation at any time', () => {
    it('never sends anything from inside of a chart and never breaks', () => {
        let seed = 7;
        const random = (n: number): number => {
            seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
            return seed % n;
        };
        for (const name of [
            'cardChart',
            'cardChart-7',
            'cardLChart',
            'cardLChart-7',
            'cardPChart',
            'cardPChart-zero',
        ]) {
            const b = chartPage(name);
            b.send('timeout~0');
            const line = exampleLine(name, 'entityUpd');
            for (let i = 0; i < 300; i++) {
                switch (random(6)) {
                    case 0:
                        b.turn(random(9) + 1, 0.01 + random(8) / 100);
                        break;
                    case 1:
                        b.turn(-random(9) - 1, 0.01 + random(8) / 100);
                        break;
                    case 2:
                        b.press();
                        break;
                    case 3:
                        b.send(line);
                        break;
                    default:
                        b.run(random(20) / 10);
                }
                const pose = b.engine.charts.pose(true);
                expect(Number.isFinite(pose.rotation), name).toBe(true);
                expect(b.engine.stateName, name).toBe('page');
            }
            expect(b.took(), name).toEqual([]);
            expect(b.log, name).toEqual([]);
            b.run(35);
            expect(b.engine.charts.atRest, name).toBe(true);
        }
    });
});

describe('knob charts: like the firmware 0.0.21', () => {
    it('line: the steps count from where the wheel stands, there and back lands on the same place', () => {
        const b = chartPage('cardLChart');
        b.turn(4, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(-26.25);
        // the wheel stands at 30 degrees, exactly between two places: the older one
        b.turn(1, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(-33.75);
        // back: 24 degrees on the wheel again, so the place before and not the one 6 degrees beside the caught one
        b.turn(-1, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(-26.25);
        b.turn(-4, 0.03).run(1);
        expect(turned(b)).toBeCloseTo(0);
        expect(b.engine.charts.atRest).toBe(true);
        // however often: it never drifts
        for (let i = 0; i < 5; i++) {
            b.turn(7, 0.03).run(0.6).turn(-7, 0.03).run(0.6);
        }
        expect(b.engine.charts.atRest).toBe(true);
    });

    it('line with few points: a single step falls back, five lead to the next point', () => {
        const b = chartPage('cardLChart-7');
        b.turn(1, 0.02).run(1);
        expect(center(b).label).toBe('So');
        expect(b.engine.charts.atRest).toBe(true);
        b.turn(5, 0.02).run(1);
        expect(center(b).label).toBe('Sa');
        expect(turned(b)).toBeCloseTo(-52.5);
    });

    it('line: the places of a long row without a time are 60 with both ends, none doubles the new end', () => {
        const points = Array.from({ length: 100 }, (_, i) => `${i}:${10 + (i % 7)}`).join('~');
        const line = `entityUpd~Reihe~button~bSubPrev~~65535~~~button~bSubNext~~65535~~~65504~W~0:10:20~~${points}~~0~`;
        const chart = parseKnobChart('cardLChart', line.split('~'));
        if (chart?.kind !== 'line') {
            throw new Error('line expected');
        }
        const layout = lineLayout(chart);
        expect(layout.stops).toHaveLength(60);
        expect(layout.stops[0]?.x).toBe(0);
        expect(layout.stops.at(-1)).toEqual({ x: 99, angle: layout.span });
        // a ring of points: the first one lies on the angle of the new end and is no place of its own
        const ring = parseKnobChart('cardLChart', line.replace(/~~0~$/, '~~1~').split('~'));
        if (ring?.kind !== 'line') {
            throw new Error('line expected');
        }
        const round = lineLayout(ring);
        expect(round.stops.some(stop => stop.angle < 3)).toBe(false);
        expect(round.stops.at(-1)?.x).toBe(99);
    });

    it('bars and line are at rest as soon as the newest place stands at the top, a chart at rest does not go home', () => {
        const b = chartPage('cardChart');
        b.turn(3, 0.02).turn(-3, 0.02).run(0.3);
        expect(b.engine.charts.atRest).toBe(true);
        const { pos, target } = b.engine.charts.ring;
        b.press().run(0.5);
        expect(b.engine.charts.ring).toMatchObject({ pos, target, tauHome: 0 });
    });

    it('pie: turning while it goes back to the overview takes the slice that is nearest to the top', () => {
        const b = chartPage('cardPChart');
        b.turn(1).run(1).turn(3, 0.02).run(1.5);
        const slice = b.engine.charts.selected;
        expect(slice).toBeGreaterThanOrEqual(0);
        // the click sends it home, a step comes right away
        b.press().run(0.03);
        expect(b.engine.charts.selecting).toBe(false);
        b.turn(1, 0.02).run(1.5);
        expect(b.engine.charts).toMatchObject({ selecting: true, selected: slice });
        // from the overview at rest the first step takes the neighbour of the seam as before
        b.press().run(1.5);
        expect(b.engine.charts).toMatchObject({ atRest: true, selected: -1 });
        b.turn(-1).run(1);
        expect(b.engine.charts.selected).toBe(0);
    });

    it('a message that is held back keeps its headline too; only the last one counts', () => {
        const b = chartPage('cardChart');
        const line = exampleLine('cardChart', 'entityUpd');
        b.turn(3, 0.02).run(1.5);
        b.send(line.replace('Stromverbrauch', 'Erste')).run(0.5);
        b.send(line.replace('Stromverbrauch', 'Zweite').replace('~17^20:00~~1~0', '~25^20:00~~1~0')).run(0.5);
        expect(b.engine).toMatchObject({ title: 'Stromverbrauch', chartHeld: true, charts: { heldCount: 2 } });
        expect(b.engine.page.title).toBe('Stromverbrauch');
        b.press().run(1);
        expect(b.engine).toMatchObject({ title: 'Zweite', chartHeld: false });
        expect(center(b)).toEqual({ value: '2,5', label: '20:00' });
        expect(b.engine.fade).toBeGreaterThanOrEqual(0);
    });

    it('in the page selection nothing is held back, the bright page shows the chart as it was left', () => {
        const b = chartPage('cardChart');
        const line = exampleLine('cardChart', 'entityUpd');
        b.turn(6, 0.02).run(1.5);
        const left = b.engine.charts.pose(true);
        const rest = b.engine.charts.pose(false).rotation;
        expect(left.rotation).not.toBeCloseTo(rest);
        b.hold().run(0.1);
        expect(b.engine.stateName).toBe('browse');
        expect(b.engine.charts.atRest).toBe(true);
        expect(b.engine.charts.pose(false, true)).toEqual(left);
        expect(b.engine.charts.pose(false).rotation).toBeCloseTo(rest);
        b.send(line.replace('Stromverbrauch', 'Neu')).run(0.1);
        expect(b.engine).toMatchObject({ title: 'Neu', chartHeld: false, charts: { heldCount: 0 } });
        // completely behind the page selection: entered again the chart is at rest
        b.run(1.5);
        expect(b.engine.charts.pose(false, true).rotation).toBeCloseTo(rest);
    });

    it('a page change drops a message that was held back', () => {
        const b = chartPage('cardChart');
        b.turn(3, 0.02).run(1.5);
        b.send(exampleLine('cardChart', 'entityUpd').replace('Stromverbrauch', 'Alt')).run(0.2);
        expect(b.engine.chartHeld).toBe(true);
        b.send(...example('cardLChart').slice(2, 4)).run(1.5);
        expect(b.engine).toMatchObject({ chartHeld: false, title: 'Stromverbrauch' });
        expect(b.engine.page.card).toBe('cardLChart');
    });

    it('the knob keeps the last 60 bars, the first 32 x ticks and 8 slices', () => {
        const head = 'entityUpd~Viele~button~bSubPrev~~65535~~~button~bSubNext~~65535~~~65504~';
        const bars = parseKnobChart(
            'cardChart',
            `${head}W~0:10~${Array.from({ length: 70 }, (_, i) => i).join('~')}~~1~0`.split('~'),
        );
        expect(bars).toMatchObject({ kind: 'bar', dropped: 10 });
        expect(bars?.kind === 'bar' && bars.bars.map(bar => bar.value)).toEqual(
            Array.from({ length: 60 }, (_, i) => i + 10),
        );
        const marks = Array.from({ length: 40 }, (_, i) => `${i}^${i}`).join('+');
        const line = parseKnobChart('cardLChart', `${head}W~0:10~${marks}~0:1~39:5~~0~`.split('~'));
        expect(line?.kind === 'line' && line.marks.map(mark => mark.value)).toEqual(
            Array.from({ length: 32 }, (_, i) => i),
        );
        const slices = Array.from({ length: 10 }, (_, i) => `S${i}~${i + 1}~${i + 1} W~65504`).join('~');
        const pie = parseKnobChart('cardPChart', `${head.replace(/65504~$/, '')}~1~~${slices}`.split('~'));
        expect(pie?.kind === 'pie' && pie.slices.map(slice => slice.name)).toEqual(
            Array.from({ length: 8 }, (_, i) => `S${i}`),
        );
    });

    it('without text 25 an empty chart says "No data"', () => {
        const b = new Bench();
        b.engine.reset('0.0.21');
        b.send(...example('cardChart-empty').filter(line => !line.startsWith('knobCfg'))).run(4);
        expect(b.engine.charts.empty).toBe(true);
        expect(b.engine.text('noData')).toBe('No data');
        // with 24 texts as well
        const texts = exampleLine('cfg', 'knobCfg').split('~');
        texts[4] = (texts[4] ?? '').split('?').slice(0, 24).join('?');
        b.send(texts.join('~'));
        expect(b.engine.text('noEntries')).toBe('Keine Einträge');
        expect(b.engine.text('noData')).toBe('No data');
    });
});
