import { expect } from 'chai';
import sinon from 'sinon';
import {
    KNOB_MAX_PAYLOAD_BYTES,
    knobChartBarBlock,
    parseKnobBarChart,
    parseKnobLineChart,
    parseKnobPieChart,
    type KnobChartLabel,
} from '../types/knob';
import { buildKnobLineScale, niceStepUnbounded } from './chart-scale';
import {
    fitKnobBars,
    fitKnobPie,
    formatKnobPieValue,
    knobBarsFromHistory,
    knobBarsPayload,
    knobLineFromHistory,
    knobLinePayload,
    knobPie,
} from './knob-chart';
import { buildChartPageConfig } from './pageChart';
import { PageChartBar } from './pageChartBar';
import { PageChartLine } from './pageChartLine';
import { PageChartPie } from './pageChartPie';
import type { PieSliceInput } from './pie-scale';

const NAV = 'button~bSubPrev~~65535~~~button~bSubNext~~65535~~';
const HEAD = ['entityUpd', 'Stromverbrauch', NAV, '65095', 'kWh', '0:10:20:30'];
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const HOUR = 3_600_000;
/** Friday 2027-01-01 21:15 local time */
const NOW = new Date(2027, 0, 1, 21, 15, 0, 0).getTime();
const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');

/**
 * One average per hour like the history delivers them: the row of an hour carries the time the hour ends at.
 *
 * @param hours length of the window
 * @param value value of the hour that begins `back` hours before now
 */
function hourly(hours: number, value: (back: number) => number): { ts: number; val: number }[] {
    const rows = [];
    for (let back = hours + 1; back >= 0; back--) {
        rows.push({ ts: NOW - back * HOUR, val: value(back) });
    }
    return rows;
}

describe('lib/pages/knob-chart - bars', () => {
    it('24 hours: every bar with its hour for the middle, the rim like on the NSPanel', () => {
        const { bars, block } = knobBarsFromHistory(
            hourly(24, back => back / 10),
            NOW,
            { hours: 24, maxLabels: 4, factor: 1, days: DAYS },
        );
        expect(block).to.equal(1);
        expect(bars).to.have.length(24);
        expect(bars.slice(0, 5)).to.deep.equal(['24^^21:00', '23^^22:00', '22^^23:00', '21^0:00', '20^^1:00']);
        expect(bars.at(-1)).to.equal('1^20:00');
        expect(bars.filter(bar => !bar.includes('^^')).map(bar => bar.split('^')[1])).to.deep.equal([
            '0:00',
            '4:00',
            '8:00',
            '12:00',
            '16:00',
            '20:00',
        ]);
    });

    it('an hour without a value is 0, never empty; the factor divides', () => {
        const { bars } = knobBarsFromHistory([{ ts: NOW - 2 * HOUR, val: 500 }], NOW, {
            hours: 4,
            maxLabels: 4,
            factor: 100,
            days: DAYS,
        });
        expect(bars.map(bar => bar.split('^')[0])).to.deep.equal(['0', '0', '50', '50']);
    });

    it('more than 60 hours are joined: the smallest block of 2, 3, 4, 6, 12, 24 hours with at most 60 bars', () => {
        expect([24, 60, 61, 120, 168, 180, 240, 360, 720, 1440, 1441, 4000].map(knobChartBarBlock)).to.deep.equal([
            1, 1, 2, 2, 3, 3, 4, 6, 12, 24, 48, 72,
        ]);
        const { bars, block } = knobBarsFromHistory(
            hourly(168, back => (back % 24 < 3 ? 9 : 3)),
            NOW,
            { hours: 168, maxLabels: 4, factor: 1, days: DAYS },
        );
        expect(block).to.equal(3);
        expect(bars).to.have.length(56);
        // the newest bar: Friday 18:00 to 21:00 (begins 18:15), labelled with the day and the hour it begins at
        expect(bars.at(-1)).to.match(/^\d+\^\^Fr 18:00$/);
        expect(bars[0]).to.match(/^\d+\^\^Fr 21:00$/);
        // the day at the rim where it begins
        expect(bars[1]).to.match(/^\d+\^Sa\^Sa 0:00$/);
        expect(bars.filter(bar => !bar.includes('^^')).map(bar => bar.split('^')[1])).to.deep.equal([
            'Sa',
            'So',
            'Mo',
            'Di',
            'Mi',
            'Do',
            'Fr',
        ]);
        const payload = knobBarsPayload(HEAD, bars.join('~'), true, false).payload;
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(parseKnobBarChart(payload.split('~')).bars).to.have.length(56);
    });

    it('builds the message: bars, an empty field, ring and direction', () => {
        expect(knobBarsPayload(HEAD, '10^^21:00~3^0:00', true, false)).to.deep.equal({
            payload: `${HEAD.join('~')}~10^^21:00~3^0:00~~1~0`,
            dropped: 0,
        });
        expect(knobBarsPayload(HEAD, '84^Mo~79^Di', false, true).payload).to.equal(
            `${HEAD.join('~')}~84^Mo~79^Di~~0~1`,
        );
        // a script may leave a value out: the knob gets 0, never an empty field in the middle of the bars
        expect(knobBarsPayload(HEAD, '5~~7^x', false, false).payload).to.equal(`${HEAD.join('~')}~5~0~7^x~~0~0`);
        // no values: the empty field ends them at once
        for (const empty of ['', '~']) {
            expect(knobBarsPayload(HEAD, empty, false, false).payload).to.equal(`${HEAD.join('~')}~~0~0`);
        }
    });

    it('keeps the last 60 of 61 and of 1000 bars of a script', () => {
        for (const count of [61, 1000]) {
            const values = Array.from({ length: count }, (_, i) => String(i)).join('~');
            const { payload, dropped } = knobBarsPayload(HEAD, values, false, false);
            const chart = parseKnobBarChart(payload.split('~'));
            expect(dropped).to.equal(count - 60);
            expect(chart.bars).to.have.length(60);
            expect(chart.bars[0].value).to.equal(count - 60);
            expect(chart.dropped).to.equal(0);
        }
    });

    describe('fitKnobBars', () => {
        const tail = ['', '0', '0'];
        const head = ['entityUpd', 'Заголовок страницы из тридцати ', `${NAV}:bHome:bUp`, '65095', 'kWh', '0:10'];
        const make = (rim: string, center: string, value = -12_345): KnobChartLabel[] =>
            Array.from({ length: 60 }, (_, i) => ({ value: value - i, rim, center }));
        const values = (payload: string): number[] => parseKnobBarChart(payload.split('~')).bars.map(bar => bar.value);

        it('leaves a message that fits untouched', () => {
            const bars = make('', '').map((bar, i) => ({ ...bar, center: `${i % 24}:00` }));
            const payload = fitKnobBars(HEAD, bars, tail);
            expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            expect(parseKnobBarChart(payload.split('~')).bars.map(bar => bar.center)).to.deep.equal(
                bars.map(bar => bar.center),
            );
        });

        it('60 five-digit negative values without labels always fit', () => {
            const payload = fitKnobBars(head, make('', ''), tail);
            expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        });

        it('shortens the label of the middle to 8 characters first', () => {
            const bars = make('', 'Dienstag 18').map(bar => ({ ...bar, value: 5 }));
            const payload = fitKnobBars(HEAD, bars, tail, 900);
            const chart = parseKnobBarChart(payload.split('~'));
            expect(bytes(payload)).to.be.at.most(900);
            expect(chart.bars[0]).to.deep.equal({ value: 5, rim: '', center: 'Dienstag' });
        });

        it('then the rim to 4 characters, then no own label of the middle where the rim has one', () => {
            const four = fitKnobBars(HEAD, make('Montags', 'Montag', 5), tail, 1100);
            expect(parseKnobBarChart(four.split('~')).bars[0]).to.deep.equal({
                value: 5,
                rim: 'Mont',
                center: 'Montag',
            });
            const same = fitKnobBars(HEAD, make('Montags', 'Montag', 5), tail, 700);
            expect(parseKnobBarChart(same.split('~')).bars[0]).to.deep.equal({ value: 5, rim: 'Mont', center: 'Mont' });
        });

        it('then the rim only at every fourth bar and no labels of the middle, at last no labels at all', () => {
            const fourth = parseKnobBarChart(fitKnobBars(HEAD, make('Montags', 'Montag', 5), tail, 560).split('~'));
            expect(fourth.bars.slice(0, 6).map(bar => `${bar.rim}|${bar.center}`)).to.deep.equal([
                'Mont|Mont',
                '|',
                '|',
                '|',
                'Mont|Mont',
                '|',
            ]);
            const none = parseKnobBarChart(fitKnobBars(HEAD, make('Montags', 'Montag', 5), tail, 350).split('~'));
            expect(none.bars.every(bar => bar.rim === '' && bar.center === '')).to.equal(true);
        });

        it('12 cyrillic characters at the rim and in the middle of 60 bars: shortened until it fits, all values stay', () => {
            const bars = make('Понедельник1', 'Понедельник2');
            const payload = fitKnobBars(head, bars, tail);
            expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
            expect(values(payload)).to.deep.equal(bars.map(bar => bar.value));
            // the rim stays at every fourth bar
            const chart = parseKnobBarChart(payload.split('~'));
            expect(chart.bars.filter(bar => bar.rim !== '')).to.have.length(15);
            expect(chart.bars[0].rim).to.equal('Поне');
        });

        it('never changes a value, whatever the limit', () => {
            const bars = make('Montag', 'Montag der 1.');
            for (const limit of [2000, 1017, 800, 600, 400, 100]) {
                expect(values(fitKnobBars(head, bars, tail, limit)), String(limit)).to.deep.equal(
                    bars.map(bar => bar.value),
                );
            }
        });
    });
});

describe('lib/pages/knob-chart - line', () => {
    /**
     * Averages on the 5-minute grid.
     *
     * @param hours length of the window
     * @param value value at a minute of the window
     */
    const grid = (hours: number, value: (minute: number) => number): { ts: number; val: number }[] =>
        Array.from({ length: hours * 12 + 1 }, (_, i) => ({ ts: NOW - hours * HOUR + i * 300_000, val: value(i * 5) }));

    it('keeps the values without a factor, ticks in 1-2-5 steps without the limit of two characters', () => {
        expect([10, 50, 51, 400, 26_000, 400_000].map(niceStepUnbounded)).to.deep.equal([
            10, 10, 20, 100, 10_000, 100_000,
        ]);
        expect(buildKnobLineScale([120, 23_505])).to.deep.equal({
            factor: 1,
            values: [120, 23_505],
            ticks: [0, 5000, 10_000, 15_000, 20_000, 25_000],
        });
        const line = knobLineFromHistory(
            grid(24, minute => 152 + minute / 10),
            NOW,
            { hours: 24, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        const points = line.values.split('~').slice(1);
        expect(points).to.have.length(289);
        expect(points[0]).to.equal('0:1520');
        expect(points.at(-1)).to.equal('1440:2960');
        expect(line.ticks).to.deep.equal(['1500', '2000', '2500', '3000']);
    });

    it('x ticks stand on full hours, labelled like the bars; the time is the minute of the week at x = 0', () => {
        const line = knobLineFromHistory(
            grid(24, () => 1),
            NOW,
            { hours: 24, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        expect(line.values.split('~')[0]).to.equal(
            '45+165^00:00+285+405^04:00+525+645^08:00+765+885^12:00+1005+1125^16:00+1245+1365^20:00',
        );
        // Thursday 21:15
        expect(line.time).to.equal(3 * 1440 + 21 * 60 + 15);
    });

    it('a window of seven days: the day at every midnight, the time of a Friday', () => {
        const line = knobLineFromHistory(
            grid(168, () => 1),
            NOW,
            { hours: 168, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        expect(line.values.split('~')[0]).to.equal('165^Sa+1605^So+3045^Mo+4485^Di+5925^Mi+7365^Do+8805^Fr');
        expect(line.time).to.equal(7035);
        const two = knobLineFromHistory(
            grid(48, () => 1),
            NOW,
            { hours: 48, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        expect(two.values.split('~')[0]).to.equal('165^Do+525+885+1245+1605^Fr+1965+2325+2685');
    });

    it('builds the message: ticks, points, an empty field, ring and time', () => {
        expect(knobLinePayload(HEAD, '0^Mo+10^Di~0:84~10:79', false, undefined).payload).to.equal(
            `${HEAD.join('~')}~0^Mo+10^Di~0:84~10:79~~0~`,
        );
        expect(knobLinePayload(HEAD, '45~0:1~15:2', true, 7035).payload).to.equal(
            `${HEAD.join('~')}~45~0:1~15:2~~1~7035`,
        );
        for (const empty of ['', '~']) {
            expect(knobLinePayload(HEAD, empty, false, undefined).payload).to.equal(`${HEAD.join('~')}~~~0~`);
        }
    });

    it('288 points with five-digit values are thinned out to one message, the protected points stay', () => {
        const line = knobLineFromHistory(
            grid(24, minute => 1000 + 900 * Math.sin(minute / 90) + (minute === 700 ? 1400 : 0)),
            NOW,
            { hours: 24, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        const all = line.values
            .split('~')
            .slice(1)
            .map(point => point.split(':').map(Number))
            .map(([x, y]) => ({ x, y }));
        const { payload, points, sent } = knobLinePayload(HEAD, line.values, true, line.time);
        expect(points).to.equal(289);
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(bytes(payload)).to.be.above(KNOB_MAX_PAYLOAD_BYTES - 15);
        const chart = parseKnobLineChart(payload.split('~'));
        expect(chart.points).to.have.length(sent);
        expect(sent).to.be.within(60, 100);
        expect(chart).to.include({ ring: true, time: line.time });
        expect(chart.points[0]).to.deep.equal(all[0]);
        expect(chart.points.at(-1)).to.deep.equal(all.at(-1));
        const ys = chart.points.map(p => p.y);
        expect(Math.max(...ys)).to.equal(Math.max(...all.map(p => p.y)));
        expect(Math.min(...ys)).to.equal(Math.min(...all.map(p => p.y)));
    });

    it('values up to 99.9 keep about 120 of 289 points', () => {
        const line = knobLineFromHistory(
            grid(24, minute => 5 + 4 * Math.sin(minute / 70)),
            NOW,
            { hours: 24, maxTicks: 2, maxLabels: 4, days: DAYS },
        );
        const { payload, sent } = knobLinePayload(HEAD, line.values, true, line.time);
        expect(bytes(payload)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(sent).to.be.within(100, 140);
    });
});

describe('lib/pages/knob-chart - pie', () => {
    const slice = (name: string, value: number, unit = 'kWh', text?: string): PieSliceInput => ({
        name,
        value,
        unit,
        text: text ?? `${value.toFixed(2)} ${unit}`,
        color: '63488',
    });
    const five = [
        slice('Heizung', 4.2),
        slice('Auto', 3.1),
        slice('Haushalt', 2.6),
        slice('Wasser', 1.4),
        slice('Server', 0.2),
    ];

    it('value texts with a comma', () => {
        expect(formatKnobPieValue(4.2, 2, 'kWh')).to.equal('4,20 kWh');
        expect(formatKnobPieValue(-1.3, 1, '')).to.equal('-1,3');
        expect(formatKnobPieValue(12, 0, 'l/h v1.2')).to.equal('12 l/h v1.2');
        expect(formatKnobPieValue(4.2, 2, 'kWh', false)).to.equal('4.20 kWh');
    });

    it('slot source: the sum in the modes 1 and 3 when all slices share the unit', () => {
        const pie = knobPie(five, { legendMode: 3, otherName: 'Sonstiges', decimals: 2 });
        expect(pie.sum).to.equal('11,50 kWh');
        expect(pie.slices.map(s => s.text)).to.deep.equal(['4,20 kWh', '3,10 kWh', '2,60 kWh', '1,40 kWh', '0,20 kWh']);
        expect(pie.slices[0].value).to.equal(365_217);
        expect(knobPie(five, { legendMode: 1, otherName: 'x', decimals: 1 }).sum).to.equal('11,5 kWh');
        expect(knobPie(five, { legendMode: 0, otherName: 'x', decimals: 2 }).sum).to.equal('');
        expect(knobPie(five, { legendMode: 2, otherName: 'x', decimals: 2 }).sum).to.equal('');
        // all without a unit
        const plain = five.map(s => ({ ...s, unit: '' }));
        expect(knobPie(plain, { legendMode: 3, otherName: 'x', decimals: 0 }).sum).to.equal('12');
    });

    it('no sum with different units; negative values count as 0 and keep their text', () => {
        const mixed = [slice('Strom', 4.2), slice('Gas', 3.1, 'm³')];
        expect(knobPie(mixed, { legendMode: 3, otherName: 'x', decimals: 2 }).sum).to.equal('');
        const pie = knobPie([slice('Bezug', 4.2), slice('Einspeisung', -1.3)], {
            legendMode: 3,
            otherName: 'x',
            decimals: 2,
        });
        expect(pie.sum).to.equal('4,20 kWh');
        expect(pie.slices[1]).to.include({ value: 0, text: '-1,30 kWh' });
    });

    it('more than five slices: the rest as one slice with its value text when the units match', () => {
        const seven = [...five, slice('Licht', 0.3), slice('Pumpe', 0.5)];
        const pie = knobPie(seven, { legendMode: 3, otherName: 'Sonstiges', decimals: 2 });
        expect(pie.slices).to.have.length(5);
        expect(pie.slices[4]).to.include({ name: 'Sonstiges', text: '1,00 kWh' });
        expect(pie.sum).to.equal('12,30 kWh');
        const mixed = [...five, slice('Licht', 0.3, 'm³')];
        expect(knobPie(mixed, { legendMode: 3, otherName: 'Sonstiges', decimals: 2 }).slices[4].text).to.equal('');
    });

    it('names up to 32 characters, then dots; value texts up to 20', () => {
        const long = [slice('Wärmepumpe im Keller hinten links und rechts', 1, 'kWh')];
        const pie = knobPie(long, { legendMode: 3, otherName: 'x', decimals: 2 });
        expect(pie.slices[0].name).to.equal('Wärmepumpe im Keller hinten l...');
        expect(Array.from(pie.slices[0].name)).to.have.length(32);
        const text = knobPie([slice('a', 1, '', '1 Kilowattstunde pro Tag und Jahr')], {
            legendMode: 3,
            otherName: 'x',
        });
        expect(text.slices[0].text).to.equal('1 Kilowattstunde pro');
    });

    it('script source: texts stay; the sum of the numbers when every text is a number with the same unit', () => {
        const script = [slice('A', 5.2, '', '5.20 kWh'), slice('B', 3.1, '', '3.1 kWh')];
        const pie = knobPie(script, { legendMode: 3, otherName: 'x' });
        expect(pie.slices.map(s => s.text)).to.deep.equal(['5.20 kWh', '3.1 kWh']);
        expect(pie.sum).to.equal('8.30 kWh');
        const comma = [slice('A', 5.2, '', '5,2 kWh'), slice('B', 3, '', '3 kWh')];
        expect(knobPie(comma, { legendMode: 1, otherName: 'x' }).sum).to.equal('8,2 kWh');
        const none = [slice('A', 5, '', '5'), slice('B', 3, '', '3')];
        expect(knobPie(none, { legendMode: 3, otherName: 'x' }).sum).to.equal('8');
        const words = [slice('A', 5, '', 'viel'), slice('B', 3, '', '3 kWh')];
        expect(knobPie(words, { legendMode: 3, otherName: 'x' }).sum).to.equal('');
        const units = [slice('A', 5, '', '5 kWh'), slice('B', 3, '', '3 m³')];
        expect(knobPie(units, { legendMode: 3, otherName: 'x' }).sum).to.equal('');
        expect(knobPie([], { legendMode: 3, otherName: 'x' })).to.deep.equal({ sum: '', slices: [] });
    });

    it('a message that is too long: names to 20 characters, then value texts to 12', () => {
        const head = ['entityUpd', 'Titel', NAV, '', '3'];
        const long = Array.from({ length: 5 }, (_, i) =>
            slice(`Очень длинное название куска ${i} пирога`, i + 1, '', '1234,56 киловатт-час'),
        );
        const pie = knobPie(long, { legendMode: 3, otherName: 'x' });
        const whole = fitKnobPie(head, pie);
        expect(bytes(whole)).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
        expect(parseKnobPieChart(whole.split('~')).slices[0].name).to.equal(pie.slices[0].name);
        const names = parseKnobPieChart(fitKnobPie(head, pie, 600).split('~')).slices[0];
        expect(Array.from(names.name)).to.have.length(20);
        expect(names.text).to.equal('1234,56 киловатт-час');
        const texts = parseKnobPieChart(fitKnobPie(head, pie, 450).split('~')).slices[0];
        expect(texts.text).to.equal('1234,56 кило');
    });
});

describe('lib/pages - chart pages for a knob and for an NSPanel', () => {
    type FakeItem = {
        options: { type: string; dp?: string };
        getNumber: () => Promise<number | null>;
        getString: () => Promise<string | null>;
        getTranslatedString: () => Promise<string | null>;
        getRGBDec: () => Promise<string | null>;
        getObject: () => Promise<unknown>;
    };
    /**
     * A data item as the pages read it.
     *
     * @param value the value it delivers
     * @param dp state id, missing = a const item
     */
    const item = (value: string | number | string[] | null, dp?: string): FakeItem => ({
        options: { type: dp ? 'state' : 'const', dp },
        getNumber: () => Promise.resolve(typeof value === 'number' ? value : null),
        getString: () => Promise.resolve(value == null ? null : String(value)),
        getTranslatedString: () => Promise.resolve(value == null ? null : String(value)),
        getRGBDec: () => Promise.resolve(typeof value === 'string' && /^\d+$/.test(value) ? value : null),
        getObject: () => Promise.resolve(value),
    });

    /**
     * A chart page around its prototype: only what the update path touches.
     *
     * @param proto the class
     * @param model model of the panel
     * @param card the card
     * @param data data items of the page
     */
    function fake(proto: object, model: string, card: string, data: Record<string, unknown>): any {
        const page = Object.create(proto);
        page.name = 'chart';
        page.card = card;
        page.config = { card, data: {} };
        page.items = { card, data };
        page.pieItems = { card, data };
        page.scriptSource = false;
        page.warnings = [];
        page.log = { warn: (t: string) => page.warnings.push(t), debug: () => undefined, error: () => undefined };
        page.library = { getTranslation: (key: string) => key, getLocalLanguage: () => 'de' };
        page.adapter = { getForeignObjectAsync: async () => null };
        page.basePanel = { info: { nspanel: { model } } };
        page.getNavigation = (): string => NAV;
        page.sliceMeta = new Map();
        page.warned = new Set();
        return page;
    }
    const send = async (page: any): Promise<string> => page.getMessage(await page.getUpdateMessage());
    const color = { true: { color: item('65095') } };
    const script = (ticks: string[] | null, value: string | null): Record<string, unknown> => ({
        headline: item('Woche'),
        text: item('kWh'),
        color,
        ticks: item(ticks),
        value: item(value),
    });

    let clock: sinon.SinonFakeTimers;
    beforeEach(() => {
        clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
    });
    afterEach(() => {
        clock.restore();
    });

    it('bars of a script: the knob gets ring 0 and the direction, the NSPanel the message as before', async () => {
        const data = script(['0', '50', '100'], '84^Mo~79^Di~91^Mi');
        const nspanel = await send(fake(PageChartBar.prototype, 'eu', 'cardChart', data));
        expect(nspanel).to.match(
            /^entityUpd~Woche~button~bSubPrev~~65535~~~button~bSubNext~~65535~~~\d+~kWh~0:50:100~84\^Mo~79\^Di~91\^Mi$/,
        );
        const knob = await send(fake(PageChartBar.prototype, 'knob', 'cardChart', data));
        expect(knob).to.equal(`${nspanel}~~0~0`);
        const page = fake(PageChartBar.prototype, 'knob', 'cardChart', data);
        page.config.knobBarsOutward = true;
        expect(await send(page)).to.equal(`${nspanel}~~0~1`);
        for (const model of ['us-l', 'us-p', 'web-l', 'web-p']) {
            expect(await send(fake(PageChartBar.prototype, model, 'cardChart', data)), model).to.equal(nspanel);
        }
    });

    it('bars without data: the knob gets the empty field at once, the NSPanel its empty message', async () => {
        const data = script(null, null);
        const nspanel = await send(fake(PageChartBar.prototype, 'eu', 'cardChart', data));
        expect(nspanel.endsWith('~kWh~~~~')).to.equal(true);
        const knob = await send(fake(PageChartBar.prototype, 'knob', 'cardChart', data));
        expect(knob.endsWith('~kWh~~~0~0')).to.equal(true);
        expect(parseKnobBarChart(knob.split('~')).bars).to.have.length(0);
    });

    it('more than 60 bars of a script: the last 60, warned once', async () => {
        const values = Array.from({ length: 70 }, (_, i) => String(i)).join('~');
        const page = fake(PageChartBar.prototype, 'knob', 'cardChart', script(['0', '50'], values));
        const chart = parseKnobBarChart((await send(page)).split('~'));
        await send(page);
        expect(chart.bars).to.have.length(60);
        expect(chart.bars[0].value).to.equal(10);
        expect(page.warnings).to.have.length(1);
    });

    it('bars of the database: the knob gets a label at every bar and ring 1, the NSPanel only every fourth hour', async () => {
        const rows = hourly(24, back => back / 10);
        const make = (model: string): any => {
            const page = fake(PageChartBar.prototype, model, 'cardChart', script(null, null));
            page.dbDetails = { instance: 'sql.0', state: 'a.b', hours: 24, maxLabels: 4, factor: 1 };
            page.getDataFromDB = async (): Promise<unknown[]> => rows;
            page.getChartData = page.getChartDataDB;
            return page;
        };
        const nspanel = (await send(make('eu'))).split('~');
        expect(nspanel.slice(17, 22)).to.deep.equal(['24', '23', '22', '21^0:00', '20']);
        expect(nspanel).to.have.length(17 + 24);
        const knob = (await send(make('knob'))).split('~');
        expect(knob.slice(17, 22)).to.deep.equal(['24^^21:00', '23^^22:00', '22^^23:00', '21^0:00', '20^^1:00']);
        expect(knob.slice(-3)).to.deep.equal(['', '1', '0']);
        expect(knob).to.have.length(17 + 24 + 3);
        // what stands at the rim is the same on both
        expect(knob.slice(17, 41).map(bar => (bar.includes('^^') ? '' : bar.split('^')[1]))).to.deep.equal(
            nspanel.slice(17).map(bar => bar.split('^')[1] ?? ''),
        );
    });

    it('line of the database: the knob gets the real values, ring and time; the NSPanel the factor', async () => {
        const rows = Array.from({ length: 289 }, (_, i) => ({ ts: NOW - 24 * HOUR + i * 300_000, val: 152 + i }));
        const make = (model: string): any => {
            const page = fake(PageChartLine.prototype, model, 'cardLChart', script(null, null));
            page.items.data.text = item('W');
            page.dbDetails = { instance: 'sql.0', state: 'a.b', hours: 24, maxLabels: 4, maxTicks: 2 };
            page.getDataFromDB = async (): Promise<unknown[]> => rows;
            page.getChartData = page.getChartDataDB;
            return page;
        };
        const nspanel = (await send(make('eu'))).split('~');
        expect(nspanel[15]).to.equal('W x10');
        expect(nspanel[17].startsWith('0^21:15+120+240^01:15')).to.equal(true);
        expect(nspanel[17].endsWith('+1390^20:25')).to.equal(true);
        expect(nspanel[18]).to.equal('0:152');
        expect(Buffer.byteLength(nspanel.join('~'), 'utf8')).to.be.at.most(1000);
        const knob = (await send(make('knob'))).split('~');
        expect(knob[15]).to.equal('W');
        expect(knob[16]).to.equal('1000:2000:3000:4000:5000');
        expect(knob[17]).to.equal(
            '45+165^00:00+285+405^04:00+525+645^08:00+765+885^12:00+1005+1125^16:00+1245+1365^20:00',
        );
        expect(knob[18]).to.equal('0:1520');
        expect(knob.slice(-3)).to.deep.equal(['', '1', String(3 * 1440 + 1275)]);
        expect(Buffer.byteLength(knob.join('~'), 'utf8')).to.be.within(1000, KNOB_MAX_PAYLOAD_BYTES);
    });

    it('line of a script: unchanged for the NSPanel, ring 0 and no time for the knob', async () => {
        const data = script(['50', '100', '150'], '0^Mo+10^Di~0:84~10:79');
        const nspanel = await send(fake(PageChartLine.prototype, 'eu', 'cardLChart', data));
        expect(nspanel.endsWith('~kWh~50:100:150~0^Mo+10^Di~0:84~10:79')).to.equal(true);
        expect(await send(fake(PageChartLine.prototype, 'knob', 'cardLChart', data))).to.equal(`${nspanel}~~0~`);
    });

    it('pie: the knob gets the sum in field 16 and commas, the NSPanel an empty field 16 and points', async () => {
        const data = {
            headline: item('Energie'),
            legendMode: item(3),
            decimals: item(2),
            slices: [
                { name: item('Netzbezug'), value: item(5.2, 'a'), unit: item('kWh'), color: item('63488') },
                { name: item('Eigennutzung'), value: item(3.1, 'b'), unit: item('kWh'), color: item('2016') },
            ],
        };
        const nspanel = (await send(fake(PageChartPie.prototype, 'eu', 'cardPChart', data))).split('~');
        expect(nspanel.slice(14)).to.deep.equal([
            '',
            '3',
            '',
            'Netzbezug',
            '626506',
            '5.20 kWh',
            '63488',
            'Eigennutzung',
            '373494',
            '3.10 kWh',
            '2016',
        ]);
        const knob = (await send(fake(PageChartPie.prototype, 'knob', 'cardPChart', data))).split('~');
        expect(knob.slice(14)).to.deep.equal([
            '',
            '3',
            '8,30 kWh',
            'Netzbezug',
            '626506',
            '5,20 kWh',
            '63488',
            'Eigennutzung',
            '373494',
            '3,10 kWh',
            '2016',
        ]);
        expect(parseKnobPieChart(knob)).to.include({ mode: 3, sum: '8,30 kWh' });
    });
});

describe('lib/pages - knobBarsOutward of a chart entry', () => {
    it('goes into the page of a bar chart only', () => {
        const entry = { card: 'cardChart', uniqueName: 'c', knobBarsOutward: true } as const;
        expect(buildChartPageConfig({ ...entry, selChartType: 'cardChart' }).knobBarsOutward).to.equal(true);
        expect(buildChartPageConfig({ ...entry, selChartType: 'cardLChart' }).knobBarsOutward).to.equal(undefined);
        expect(buildChartPageConfig({ ...entry, knobBarsOutward: false }).knobBarsOutward).to.equal(undefined);
    });
});
