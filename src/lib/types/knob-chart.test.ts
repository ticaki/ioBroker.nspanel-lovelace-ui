import { expect } from 'chai';
import fs from 'node:fs';
import path from 'node:path';
import { knobTexts } from '../const/knob-texts';
import {
    isKnobChartCard,
    isKnobChartEmpty,
    KNOB_CHART_BARS,
    KNOB_CHART_MAX_BARS,
    KNOB_CHART_MAX_POINTS,
    KNOB_CHART_MAX_TICKS,
    KNOB_DAY_TEXTS,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_PIE_MAX_SLICES,
    KNOB_PIE_SUM_FIELD,
    KNOB_TEXTS,
    knobChartLabel,
    knobChartNumber,
    knobChartTail,
    knobChartTime,
    knobWeekMinute,
    parseKnobBarChart,
    parseKnobChart,
    parseKnobChartLabel,
    parseKnobChartTail,
    parseKnobLineChart,
    parseKnobPieChart,
} from './knob';

const EXAMPLES = path.join(__dirname, '../../../src-web/scripts/examples');
const HEAD = 'entityUpd~Titel~button~bSubPrev~~65535~~~button~bSubNext~~65535~~';

/** the `entityUpd` messages of an example, split into fields */
function example(name: string): string[][] {
    return fs
        .readFileSync(path.join(EXAMPLES, `knob-${name}.txt`), 'utf8')
        .split('\n')
        .filter(line => line.startsWith('entityUpd~'))
        .map(line => line.split('~'));
}

describe('lib/types/knob - chart pages', () => {
    it('knows the three chart cards', () => {
        expect(['cardChart', 'cardLChart', 'cardPChart'].every(isKnobChartCard)).to.equal(true);
        expect(isKnobChartCard('cardPower')).to.equal(false);
    });

    it('text 25 is "no data", the texts 26 to 32 are the days from Monday on, in every language', () => {
        expect(KNOB_TEXTS[24]).to.equal('noData');
        expect(KNOB_TEXTS.slice(25, 32)).to.deep.equal([...KNOB_DAY_TEXTS]);
        expect(knobTexts('de').noData).to.equal('Keine Daten');
        expect(KNOB_DAY_TEXTS.map(day => knobTexts('de')[day])).to.deep.equal([
            'Mo',
            'Di',
            'Mi',
            'Do',
            'Fr',
            'Sa',
            'So',
        ]);
        for (const language of ['en', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'ru', 'uk', 'zh-cn'] as const) {
            for (const key of KNOB_TEXTS) {
                expect(knobTexts(language)[key], `${language} ${key}`).to.match(/^[^?~]+$/);
            }
        }
    });

    it('builds and reads the label of a bar: value, rim, middle', () => {
        expect(knobChartLabel(3)).to.equal('3');
        expect(knobChartLabel(3, '0:00')).to.equal('3^0:00');
        expect(knobChartLabel(2, '', '1:00')).to.equal('2^^1:00');
        expect(knobChartLabel(84, 'Mo', 'Montag')).to.equal('84^Mo^Montag');
        expect(knobChartLabel(84, 'Mo', 'Mo')).to.equal('84^Mo');
        expect(parseKnobChartLabel('3')).to.deep.equal({ value: 3, rim: '', center: '' });
        expect(parseKnobChartLabel('3^0:00')).to.deep.equal({ value: 3, rim: '0:00', center: '0:00' });
        expect(parseKnobChartLabel('2^^1:00')).to.deep.equal({ value: 2, rim: '', center: '1:00' });
        expect(parseKnobChartLabel('-84^Mo^Montag')).to.deep.equal({ value: -84, rim: 'Mo', center: 'Montag' });
        expect(parseKnobChartLabel('')).to.deep.equal({ value: 0, rim: '', center: '' });
        expect(parseKnobChartLabel('x^a^b^c')).to.deep.equal({ value: 0, rim: 'a', center: 'b^c' });
        // cut hard at the limits of the knob
        expect(parseKnobChartLabel('1^123456789^1234567890123')).to.deep.equal({
            value: 1,
            rim: '12345678',
            center: '123456789012',
        });
    });

    it('the fields behind the values: always an empty one first', () => {
        expect(knobChartTail(true, KNOB_CHART_BARS.outward)).to.deep.equal(['', '1', '1']);
        expect(knobChartTail(false)).to.deep.equal(['', '0', '']);
        expect(knobChartTail(true, 7035)).to.deep.equal(['', '1', '7035']);
        expect(parseKnobChartTail(['1', '7035'])).to.deep.equal({ ring: true, second: '7035' });
        expect(parseKnobChartTail([])).to.deep.equal({ ring: false, second: '' });
        expect(parseKnobChartTail(['2', 'x'])).to.deep.equal({ ring: false, second: 'x' });
    });

    it('minute of the week: Monday 00:00 is 0, Sunday 23:59 is 10079', () => {
        expect(knobWeekMinute(new Date(2027, 0, 4, 0, 0))).to.equal(0);
        expect(knobWeekMinute(new Date(2027, 0, 3, 23, 59))).to.equal(10_079);
        expect(knobWeekMinute(new Date(2027, 0, 1, 21, 15))).to.equal(7035);
    });

    it('numbers and times as the knob shows them', () => {
        expect([21, 20, 0, 99, 100, 120, 126, 23_505, -5, -120].map(knobChartNumber)).to.deep.equal([
            '2,1',
            '2,0',
            '0,0',
            '9,9',
            '10',
            '12',
            '12,6',
            '2350,5',
            '-0,5',
            '-12',
        ]);
        expect(knobChartTime(7035, 0)).to.equal('21:15');
        expect(knobChartTime(7035, 1440)).to.equal('21:15');
        expect(knobChartTime(5595, 165)).to.equal('00:00');
        const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
        expect(knobChartTime(7035, 0, days)).to.equal('Fr 21:15');
        expect(knobChartTime(7035, 3045, days)).to.equal('Mo 00:00');
        expect(knobChartTime(0, -1, days)).to.equal('So 23:59');
    });

    it('reads bars: labels, ring, direction; a message without the new fields is open and inwards', () => {
        const chart = parseKnobBarChart(`${HEAD}~65095~kWh~0:10:20~10^^21:00~3^0:00~7~~1~1`.split('~'));
        expect(chart).to.deep.equal({
            kind: 'bar',
            color: 65_095,
            unit: 'kWh',
            ticks: [0, 10, 20],
            bars: [
                { value: 10, rim: '', center: '21:00' },
                { value: 3, rim: '0:00', center: '0:00' },
                { value: 7, rim: '', center: '' },
            ],
            ring: true,
            outward: true,
            dropped: 0,
        });
        const old = parseKnobBarChart(`${HEAD}~65095~kWh~0:10:20~10~3^0:00`.split('~'));
        expect(old).to.include({ ring: false, outward: false });
        expect(old.bars).to.have.length(2);
        expect(parseKnobBarChart(`${HEAD}~x~kWh~~5~~7~2`.split('~'))).to.include({
            color: undefined,
            ring: false,
            outward: false,
        });
    });

    it('keeps the last 60 of 1000 bars and counts the rest', () => {
        const bars = Array.from({ length: 1000 }, (_, i) => String(i));
        const chart = parseKnobBarChart([...HEAD.split('~'), '1', 'W', '', ...bars, '', '1', '0']);
        expect(chart.bars).to.have.length(KNOB_CHART_MAX_BARS);
        expect(chart.bars[0].value).to.equal(940);
        expect(chart.dropped).to.equal(940);
        expect(chart.ring).to.equal(true);
    });

    it('reads a line: ticks, points, ring, time; keeps the first 240 points and 32 ticks', () => {
        const chart = parseKnobLineChart(`${HEAD}~65095~kWh~0:10~0^Mo^Montag+10+20^^x~0:84~10:-79~~1~7035`.split('~'));
        expect(chart.marks).to.deep.equal([
            { value: 0, rim: 'Mo', center: 'Montag' },
            { value: 10, rim: '', center: '' },
            { value: 20, rim: '', center: 'x' },
        ]);
        expect(chart.points).to.deep.equal([
            { x: 0, y: 84 },
            { x: 10, y: -79 },
        ]);
        expect(chart).to.include({ ring: true, time: 7035, dropped: 0 });
        expect(parseKnobLineChart(`${HEAD}~1~kWh~0:10~0~0:1~1:2~~1~10080`.split('~')).time).to.equal(undefined);
        expect(parseKnobLineChart(`${HEAD}~1~kWh~0:10~0~0:1~1:2`.split('~'))).to.include({
            ring: false,
            time: undefined,
        });
        const marks = Array.from({ length: 50 }, (_, i) => String(i)).join('+');
        const points = Array.from({ length: 1000 }, (_, i) => `${i}:${i}`);
        const many = parseKnobLineChart([...HEAD.split('~'), '1', 'W', '0:10', marks, ...points, '', '0', '']);
        expect(many.points).to.have.length(KNOB_CHART_MAX_POINTS);
        expect(many.marks).to.have.length(KNOB_CHART_MAX_TICKS);
        expect(many.dropped).to.equal(760);
    });

    it('reads a pie: mode, sum in field 16, four fields per slice, at most 8', () => {
        const chart = parseKnobPieChart(`${HEAD}~~1~7,30 kWh~Heizung~575342~4,20 kWh~58148~Auto~-5~x~63488`.split('~'));
        expect(chart).to.deep.equal({
            kind: 'pie',
            mode: 1,
            sum: '7,30 kWh',
            slices: [
                { name: 'Heizung', value: 575_342, text: '4,20 kWh', color: 58_148 },
                { name: 'Auto', value: 0, text: 'x', color: 63_488 },
            ],
            dropped: 0,
        });
        expect(KNOB_PIE_SUM_FIELD).to.equal(16);
        const slices = Array.from({ length: 20 }, (_, i) => `S${i}~1~1~1`).join('~');
        const many = parseKnobPieChart(`${HEAD}~~9~~${slices}`.split('~'));
        expect(many.slices).to.have.length(KNOB_PIE_MAX_SLICES);
        expect(many).to.include({ mode: 3, sum: '', dropped: 12 });
    });

    it('an empty chart: no bars, less than two points, no slice with an area', () => {
        for (const name of ['cardChart-empty', 'cardLChart-empty', 'cardPChart-empty']) {
            const card = name.split('-')[0];
            const chart = parseKnobChart(card, example(name)[0]);
            expect(chart && isKnobChartEmpty(chart), name).to.equal(true);
        }
        // the error page of the adapter for an NSPanel
        const error = parseKnobChart('cardChart', `${HEAD}~65535~~~~~`.split('~'));
        expect(error && isKnobChartEmpty(error)).to.equal(true);
        expect(parseKnobChart('cardGrid', HEAD.split('~'))).to.equal(undefined);
    });

    describe('examples (src-web/scripts/examples/knob-card*Chart*.txt)', () => {
        const names = fs
            .readdirSync(EXAMPLES)
            .filter(file => /^knob-card[LP]?Chart/.test(file))
            .map(file => file.replace(/^knob-|\.txt$/g, ''));

        it('every chart is one message within the limit and nothing is dropped', () => {
            expect(names.length).to.be.at.least(23);
            for (const name of names) {
                for (const fields of example(name)) {
                    expect(Buffer.byteLength(fields.join('~'), 'utf8'), name).to.be.at.most(KNOB_MAX_PAYLOAD_BYTES);
                    const chart = parseKnobChart(name.split('-')[0], fields);
                    expect(chart?.dropped, name).to.equal(0);
                }
            }
        });

        it('bars: 24 hours as a ring with a label for every bar, 7 days open, outwards, negative, 60, a week', () => {
            const day = parseKnobBarChart(example('cardChart')[0]);
            expect(day).to.include({ ring: true, outward: false, unit: 'kWh', color: 65_095 });
            expect(day.bars).to.have.length(24);
            expect(day.bars.every(bar => /^\d{1,2}:00$/.test(bar.center))).to.equal(true);
            expect(day.bars.filter(bar => bar.rim !== '').map(bar => bar.rim)).to.deep.equal([
                '0:00',
                '4:00',
                '8:00',
                '12:00',
                '16:00',
                '20:00',
            ]);
            expect(Buffer.byteLength(example('cardChart')[0].join('~'), 'utf8')).to.equal(315);
            expect(parseKnobBarChart(example('cardChart-outward')[0]).outward).to.equal(true);
            const week = parseKnobBarChart(example('cardChart-7')[0]);
            expect(week).to.include({ ring: false, outward: false });
            expect(week.bars.map(bar => bar.center).join(' ')).to.equal('Mo Di Mi Do Fr Sa So');
            expect(Buffer.byteLength(example('cardChart-7')[0].join('~'), 'utf8')).to.equal(144);
            const negative = parseKnobBarChart(example('cardChart-negative')[0]);
            expect(negative.bars[0]).to.deep.equal({ value: -412, rim: 'Jan', center: 'Januar' });
            expect(parseKnobBarChart(example('cardChart-60')[0]).bars).to.have.length(60);
            const long = parseKnobBarChart(example('cardChart-week')[0]);
            expect(long.bars).to.have.length(56);
            expect(long.bars[1]).to.deep.equal({ value: 2, rim: 'Sa', center: 'Sa 0:00' });
        });

        it('line: 97 points with a time, 7 points without, 24 and 25 points, five digits, a week', () => {
            const day = parseKnobLineChart(example('cardLChart')[0]);
            expect(day.points).to.have.length(97);
            expect(day).to.include({ ring: true, time: 5595 });
            expect(day.marks).to.have.length(12);
            expect(day.marks[1]).to.deep.equal({ value: 165, rim: '00:00', center: '00:00' });
            // every tick stands on a full hour
            expect(day.marks.every(mark => (5595 + mark.value) % 60 === 0)).to.equal(true);
            const seven = parseKnobLineChart(example('cardLChart-7')[0]);
            expect(seven).to.include({ ring: false, time: undefined });
            expect(seven.points).to.have.length(7);
            expect(Buffer.byteLength(example('cardLChart-7')[0].join('~'), 'utf8')).to.equal(181);
            expect(parseKnobLineChart(example('cardLChart-24')[0]).points).to.have.length(24);
            expect(parseKnobLineChart(example('cardLChart-25')[0]).points).to.have.length(25);
            const big = parseKnobLineChart(example('cardLChart-big')[0]);
            expect(Math.max(...big.points.map(p => p.y))).to.be.above(9999);
            const week = parseKnobLineChart(example('cardLChart-week')[0]);
            expect(week).to.include({ ring: true, time: 7035 });
            expect(week.marks.map(mark => mark.rim).join(' ')).to.equal('Sa So Mo Di Mi Do Fr');
        });

        it('pie: the sum in the modes 1 and 3, none in 0 and 2 and with different units', () => {
            const pie = parseKnobPieChart(example('cardPChart')[0]);
            expect(pie).to.include({ mode: 3, sum: '11,50 kWh' });
            expect(pie.slices).to.have.length(5);
            expect(pie.slices[0]).to.deep.equal({ name: 'Heizung', value: 365_217, text: '4,20 kWh', color: 58_148 });
            expect(Buffer.byteLength(example('cardPChart')[0].join('~'), 'utf8')).to.equal(238);
            expect(parseKnobPieChart(example('cardPChart-mode0')[0])).to.include({ mode: 0, sum: '' });
            expect(parseKnobPieChart(example('cardPChart-mode1')[0])).to.include({ mode: 1, sum: '11,50 kWh' });
            expect(parseKnobPieChart(example('cardPChart-mode2')[0])).to.include({ mode: 2, sum: '' });
            expect(parseKnobPieChart(example('cardPChart-nosum')[0]).sum).to.equal('');
            const zero = parseKnobPieChart(example('cardPChart-zero')[0]);
            expect(zero.slices.map(slice => slice.value > 0)).to.deep.equal([true, false, true, false, true]);
            expect(zero.slices[3].text).to.equal('-1,30 kWh');
            expect(example('cardPChart-update').map(fields => parseKnobPieChart(fields).slices.length)).to.deep.equal([
                5, 5, 4,
            ]);
        });
    });
});
