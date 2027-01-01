/**
 * Chart pages of the panel model `knob` (src/lib/types/knob.ts, "chart pages"): what the adapter sends differently
 * from an NSPanel. Pure functions - the pages (pageChart*.ts) only collect the data.
 *
 * - bars: every bar has its label for the middle, more than 60 hours are joined, the texts are shortened until the
 *   chart fits into one message ({@link fitKnobBars});
 * - line: the real values without a factor, x ticks on full hours, the points are thinned out to one message;
 * - pie: names up to 32 characters, value texts with a comma, the sum in field 16.
 */
import {
    cutKnobChartText,
    cutKnobListText,
    KNOB_CHART_BARS,
    KNOB_CHART_CENTER_CHARS,
    KNOB_CHART_CENTER_CHARS_SHORT,
    KNOB_CHART_MAX_BARS,
    KNOB_CHART_MAX_TICKS,
    KNOB_CHART_RIM_CHARS,
    KNOB_CHART_RIM_CHARS_SHORT,
    KNOB_CHART_TICK_SEPARATOR,
    KNOB_MAX_PAYLOAD_BYTES,
    KNOB_PIE_NAME_CHARS,
    KNOB_PIE_NAME_CHARS_SHORT,
    KNOB_PIE_TEXT_CHARS,
    KNOB_PIE_TEXT_CHARS_SHORT,
    knobChartLabel,
    knobChartTail,
    knobWeekMinute,
    parseKnobChartLabel,
    type KnobChartLabel,
} from '../types/knob';
import { PCHART_MAX_SLICES } from '../types/adminShareConfig';
import { buildKnobLineScale } from './chart-scale';
import { thinLinePoints, type LinePoint } from './chart-thin';
import { formatPieValueText, sanitizePieText, scalePieValues, type PieSlice, type PieSliceInput } from './pie-scale';

const byteLength = (text: string): number => Buffer.byteLength(text, 'utf8');

const HOUR_MS = 3_600_000;

/** a row of `getHistory` */
export type HistoryRow = { ts: number; val: number | null };

/**
 * The rows of a history answer that carry a time and a number.
 *
 * @param rows what `getHistory` returned
 */
export function historyRows(rows: readonly unknown[]): HistoryRow[] {
    const result: HistoryRow[] = [];
    for (const row of rows) {
        if (row && typeof row === 'object' && 'ts' in row && typeof row.ts === 'number') {
            const val = 'val' in row && row.val != null ? Number(row.val) : null;
            result.push({ ts: row.ts, val: val !== null && Number.isFinite(val) ? val : null });
        }
    }
    return result;
}

/**
 * The y ticks of a chart as the knob reads them: whole numbers separated by `:`, everything else is left out (the
 * empty chart of the NSPanel carries `~` here).
 *
 * @param ticks ticks of the page
 */
export function knobChartTicks(ticks: readonly unknown[]): string {
    return ticks
        .map(tick => String(tick).trim())
        .filter(tick => /^-?\d+$/.test(tick))
        .join(':');
}

// ---------------------------------------------------------------------------------------------------------------
// bars

/** hours joined to one bar: the smallest block that gives at most 60 bars */
const BAR_BLOCKS = [1, 2, 3, 4, 6, 12, 24];

/**
 * Hours per bar for a window: 1 up to 60 hours, above the smallest of 2, 3, 4, 6, 12 and 24 hours that gives at most
 * {@link KNOB_CHART_MAX_BARS} bars, for more than 60 days as many whole days as needed.
 *
 * @param hours length of the window in hours
 */
export function knobBarBlock(hours: number): number {
    const block = BAR_BLOCKS.find(b => Math.ceil(hours / b) <= KNOB_CHART_MAX_BARS);
    return block ?? 24 * Math.ceil(hours / 24 / KNOB_CHART_MAX_BARS);
}

/** the bars of a window of the history and the y ticks the page sends with them */
export interface KnobBars {
    /** `<value>^<rim>^<center>` per bar, the oldest first */
    bars: string[];
    ticks: string[];
    /** hours per bar */
    block: number;
}

/**
 * The bars of a rolling window for a knob: one value per hour like for the NSPanel (the last average before the hour
 * begins, 0 without one), more than 60 hours joined to blocks (their average). Every bar is labelled for the middle
 * with the time it begins at; at the rim stands what the NSPanel shows (every `maxLabels` hours), in a window of more
 * than a day the day where it begins.
 *
 * @param rows averages per hour from the history, ascending
 * @param now end of the window in ms
 * @param options the settings of the page
 * @param options.hours length of the window in hours
 * @param options.maxLabels a label at the rim every this many hours
 * @param options.factor the values are divided by it
 * @param options.days short names of the days, Monday first
 */
export function knobBarsFromHistory(
    rows: readonly HistoryRow[],
    now: number,
    options: { hours: number; maxLabels: number; factor: number; days: readonly string[] },
): KnobBars {
    const { hours, maxLabels, factor, days } = options;
    const scaled = rows
        .filter((row): row is { ts: number; val: number } => row.val !== null)
        .map(row => ({ ts: row.ts, value: Math.round((row.val / factor) * 10) }));
    // value of every hour: the last row that is not later than its begin
    const perHour: number[] = [];
    let at = 0;
    let last = 0;
    for (let i = 0; i < hours; i++) {
        const begin = now - (hours - i) * HOUR_MS;
        while (at < scaled.length && scaled[at].ts <= begin) {
            last = scaled[at].value;
            at++;
        }
        perHour.push(last);
    }
    const block = knobBarBlock(hours);
    const bars: string[] = [];
    // blocks are counted from the end: the newest bar is always a whole one
    for (let end = hours; end > 0; end -= block) {
        const first = Math.max(0, end - block);
        const part = perHour.slice(first, end);
        const value = Math.round(part.reduce((a, b) => a + b, 0) / part.length);
        const begin = new Date(now - (hours - first) * HOUR_MS);
        const hour = begin.getHours();
        const clock = `${hour}:00`;
        let rim = '';
        let center = clock;
        if (hours <= 24) {
            rim = hour % maxLabels === 0 ? clock : '';
        } else {
            const day = days[(begin.getDay() + 6) % 7] ?? '';
            const date = `${begin.getDate()}.${begin.getMonth() + 1}.`;
            center = block < 24 ? `${day} ${clock}`.trim() : `${day} ${date}`.trim();
            // the day at the rim where it begins, for bars of whole days the date of every Monday
            rim = block < 24 ? (hour < block ? day : '') : begin.getDay() === 1 ? date : '';
        }
        bars.unshift(knobChartLabel(value, rim, center));
    }
    // the y ticks like the NSPanel gets them; the knob computes its own scale for bars
    const max = Math.max(0, ...scaled.map(row => row.value));
    const fixInterval = max > 50 ? 10 : max > 20 ? 5 : 2;
    const interval = Math.max(Number((max / 5).toFixed()), fixInterval);
    const ticks: string[] = [];
    let tick = 0;
    while (tick < max + interval) {
        ticks.push(String(tick));
        tick += interval;
    }
    ticks.push(String(tick));
    return { bars, ticks, block };
}

/** what {@link knobBarsPayload} made of the values */
export interface KnobBarsPayload {
    payload: string;
    /** bars that were left out because there were more than 60 */
    dropped: number;
}

/**
 * Reads the value string of a bar chart (`<value>^<rim>^<center>~…`) as the knob gets it: an empty value becomes 0,
 * the labels are cut to what the knob keeps, of more than 60 bars the last ones stay.
 *
 * @param values the value string of the page, `~` or empty = no bars
 */
export function knobBarsOf(values: string): { bars: KnobChartLabel[]; dropped: number } {
    const fields = values === '' || values === '~' ? [] : values.split('~');
    const bars = fields.map(field => parseKnobChartLabel(field.trim()));
    return { bars: bars.slice(-KNOB_CHART_MAX_BARS), dropped: Math.max(0, bars.length - KNOB_CHART_MAX_BARS) };
}

/**
 * The `entityUpd` of a bar chart for a knob that fits into one message. Shortened only as far as needed, in this
 * order: labels of the middle to 8 characters, labels of the rim to 4, no label of the middle where the rim has one,
 * the label of the rim only at every second and then at every fourth bar (the others keep it for the middle), no
 * labels of the middle, at last no labels at all. The values always stay.
 *
 * @param head the fields in front of the bars: command, headline, navigation, color, unit, y ticks
 * @param bars the bars, at most 60
 * @param tail the fields behind them ({@link knobChartTail})
 * @param maxBytes largest message
 * @returns the message; longer than `maxBytes` only if the values alone do not fit
 */
export function fitKnobBars(
    head: readonly string[],
    bars: readonly KnobChartLabel[],
    tail: readonly string[],
    maxBytes: number = KNOB_MAX_PAYLOAD_BYTES,
): string {
    const build = (list: readonly KnobChartLabel[]): string =>
        [...head, ...list.map(bar => knobChartLabel(bar.value, bar.rim, bar.center)), ...tail].join('~');
    const cut = (list: readonly KnobChartLabel[], rim: number, center: number): KnobChartLabel[] =>
        list.map(bar => ({
            value: bar.value,
            rim: cutKnobChartText(bar.rim, rim).trimEnd(),
            center: cutKnobChartText(bar.center, center).trimEnd(),
        }));
    const steps: ((list: KnobChartLabel[]) => KnobChartLabel[])[] = [
        list => cut(list, KNOB_CHART_RIM_CHARS, KNOB_CHART_CENTER_CHARS_SHORT),
        list => cut(list, KNOB_CHART_RIM_CHARS_SHORT, KNOB_CHART_CENTER_CHARS_SHORT),
        list => list.map(bar => (bar.rim === '' ? bar : { ...bar, center: bar.rim })),
        list => thinRim(list, 2),
        list => thinRim(list, 2),
        list => list.map(bar => ({ ...bar, center: bar.rim })),
        list => list.map(bar => ({ value: bar.value, rim: '', center: '' })),
    ];
    let list = cut(bars, KNOB_CHART_RIM_CHARS, KNOB_CHART_CENTER_CHARS);
    let payload = build(list);
    for (const step of steps) {
        if (byteLength(payload) <= maxBytes) {
            break;
        }
        list = step(list);
        payload = build(list);
    }
    return payload;
}

/**
 * Of the bars with a label at the rim only every `keep`-th keeps it there, the others keep it for the middle.
 *
 * @param list the bars
 * @param keep 2 = every second one; applied twice every fourth one
 */
function thinRim(list: readonly KnobChartLabel[], keep: number): KnobChartLabel[] {
    let count = 0;
    return list.map(bar => {
        if (bar.rim === '') {
            return bar;
        }
        const stays = count++ % keep === 0;
        return stays ? bar : { value: bar.value, rim: '', center: bar.center === '' ? bar.rim : bar.center };
    });
}

/**
 * The `entityUpd` of a bar chart for a knob: bars, the empty field, "ring" and "direction".
 *
 * @param head the fields in front of the bars: command, headline, navigation, color, unit, y ticks
 * @param values the value string of the page
 * @param ring the row is a circle (data of a rolling window)
 * @param outward the bars grow from the middle to the rim
 * @param maxBytes largest message
 */
export function knobBarsPayload(
    head: readonly string[],
    values: string,
    ring: boolean,
    outward: boolean,
    maxBytes: number = KNOB_MAX_PAYLOAD_BYTES,
): KnobBarsPayload {
    const { bars, dropped } = knobBarsOf(values);
    const tail = knobChartTail(ring, outward ? KNOB_CHART_BARS.outward : KNOB_CHART_BARS.inward);
    return { payload: fitKnobBars(head, bars, tail, maxBytes), dropped };
}

// ---------------------------------------------------------------------------------------------------------------
// line

/** one point of the value string: `x:y` with integers */
const POINT_PATTERN = /^(-?\d+):(-?\d+)$/;

/** what a line chart from the history sends to a knob */
export interface KnobLine {
    /** y ticks in tenths */
    ticks: string[];
    /** x ticks and points: `<x>^<rim>+…~<x>:<y>~…` */
    values: string;
    /** minute of the week at x = 0 */
    time: number;
}

/**
 * The line of a rolling window for a knob: the real values in tenths without a factor, x in minutes since the start of
 * the window, the x ticks on full hours (every `maxTicks` hours, labelled every `maxLabels` hours). In a window of
 * more than a day a tick with the short name of the day stands at every midnight, up to four days with ticks every six
 * hours between them.
 *
 * @param rows averages from the history, ascending
 * @param end end of the window in ms, a full minute
 * @param options the settings of the page
 * @param options.hours length of the window in hours
 * @param options.maxTicks an x tick every this many hours
 * @param options.maxLabels a label every this many hours
 * @param options.days short names of the days, Monday first
 */
export function knobLineFromHistory(
    rows: readonly HistoryRow[],
    end: number,
    options: { hours: number; maxTicks: number; maxLabels: number; days: readonly string[] },
): KnobLine {
    const { hours, days } = options;
    const maxTicks = Math.max(1, Math.round(options.maxTicks));
    const maxLabels = Math.max(1, Math.round(options.maxLabels));
    const start = end - hours * HOUR_MS;
    const maxX = hours * 60;
    const points: LinePoint[] = [];
    for (const row of rows) {
        if (row.val === null) {
            continue;
        }
        const x = Math.round((row.ts - start) / 60_000);
        if (x >= 0 && x <= maxX) {
            points.push({ x, y: Math.round(row.val * 10) });
        }
    }
    const scale = buildKnobLineScale(points.map(p => p.y));
    const marks: string[] = [];
    const long = hours > 24;
    const every = long ? Math.max(1, Math.ceil(hours / 24 / KNOB_CHART_MAX_TICKS)) : 1;
    let midnights = 0;
    // the first full hour in the window
    const first = new Date(start);
    first.setMinutes(0, 0, 0);
    for (let t = first.getTime(); t <= end; t += HOUR_MS) {
        if (t < start) {
            continue;
        }
        const date = new Date(t);
        const hour = date.getHours();
        const x = Math.round((t - start) / 60_000);
        if (!long) {
            if (hour % maxTicks === 0) {
                const clock = `${String(hour).padStart(2, '0')}:00`;
                marks.push(hour % maxLabels === 0 ? knobChartLabel(x, clock) : String(x));
            }
        } else if (hour === 0) {
            if (midnights++ % every === 0) {
                marks.push(knobChartLabel(x, days[(date.getDay() + 6) % 7] ?? ''));
            }
        } else if (hours <= 96 && hour % 6 === 0) {
            marks.push(String(x));
        }
    }
    return {
        ticks: scale.ticks.map(String),
        values: [marks.join(KNOB_CHART_TICK_SEPARATOR), ...points.map(p => `${p.x}:${p.y}`)].join('~'),
        time: knobWeekMinute(new Date(start)),
    };
}

/**
 * The `entityUpd` of a line chart for a knob: x ticks, points, the empty field, "ring" and "time". Too many points are
 * thinned out until the message fits (chart-thin.ts); a value string in another form is passed on as it is.
 *
 * @param head the fields in front of the x ticks: command, headline, navigation, color, unit, y ticks
 * @param values the value string of the page: `<x ticks>~x:y~x:y…`, `~` or empty = no points
 * @param ring the curve is a circle (data of a rolling window)
 * @param time minute of the week at x = 0, undefined = x is no time
 * @param maxBytes largest message
 */
export function knobLinePayload(
    head: readonly string[],
    values: string,
    ring: boolean,
    time: number | undefined,
    maxBytes: number = KNOB_MAX_PAYLOAD_BYTES,
): { payload: string; points: number; sent: number } {
    const [marks = '', ...rest] = values === '~' ? [] : values.split('~');
    const fields = rest.map(field => field.trim()).filter(field => field !== '');
    const tail = knobChartTail(ring, time ?? '');
    const build = (list: readonly string[]): string => [...head, marks, ...list, ...tail].join('~');
    const payload = build(fields);
    if (byteLength(payload) <= maxBytes) {
        return { payload, points: fields.length, sent: fields.length };
    }
    const points: LinePoint[] = [];
    for (const field of fields) {
        const match = POINT_PATTERN.exec(field);
        if (!match) {
            // not the expected form - the message is dropped with an error when it is sent
            return { payload, points: fields.length, sent: fields.length };
        }
        points.push({ x: Number(match[1]), y: Number(match[2]) });
    }
    const thinned = thinLinePoints(points, maxBytes - byteLength(build([])));
    return {
        payload: build(thinned.map(p => `${p.x}:${p.y}`)),
        points: points.length,
        sent: thinned.length,
    };
}

// ---------------------------------------------------------------------------------------------------------------
// pie

/** `<number> <unit>` as a script writes a value text */
const VALUE_TEXT_PATTERN = /^\s*-?\d+(?:([.,])(\d+))?\s*(.*)$/;

/** what the slices of a pie have in common, so that their sum means something */
interface PieCommon {
    unit: string;
    decimals: number;
    /** decimal separator of the texts */
    comma: boolean;
}

/**
 * The value text of a slice for a knob: the number with a comma.
 *
 * @param value raw number
 * @param decimals decimal places
 * @param unit unit, empty = none
 * @param comma false = with a point
 */
export function formatKnobPieValue(value: number, decimals: number, unit: string | undefined, comma = true): string {
    const text = formatPieValueText(value, decimals, unit);
    const point = text.indexOf('.');
    const blank = text.indexOf(' ');
    return comma && point >= 0 && (blank < 0 || point < blank)
        ? `${text.slice(0, point)},${text.slice(point + 1)}`
        : text;
}

/**
 * Unit and decimals all slices share, undefined when they differ. Slot source (`decimals` given): the units of the
 * slots. Script source: every value text has to be `<number> <unit>` with the same unit, the decimals are the most
 * the texts have.
 *
 * @param slices the slices
 * @param decimals decimals of the page (slot source), undefined = script source
 */
function pieCommon(slices: readonly PieSliceInput[], decimals: number | undefined): PieCommon | undefined {
    if (slices.length === 0) {
        return undefined;
    }
    if (decimals !== undefined) {
        const unit = sanitizePieText(slices[0].unit);
        return slices.every(s => sanitizePieText(s.unit) === unit) ? { unit, decimals, comma: true } : undefined;
    }
    let unit: string | undefined;
    let most = 0;
    let point = false;
    for (const slice of slices) {
        const match = VALUE_TEXT_PATTERN.exec(slice.text);
        if (!match || (unit !== undefined && match[3].trim() !== unit)) {
            return undefined;
        }
        unit = match[3].trim();
        most = Math.max(most, match[2]?.length ?? 0);
        point ||= match[1] === '.';
    }
    return { unit: unit ?? '', decimals: most, comma: !point };
}

/** the pie of a knob: field 16 and the slices */
export interface KnobPie {
    /** the sum as a finished text, empty = none */
    sum: string;
    slices: PieSlice[];
}

/**
 * The pie chart for a knob: names up to 32 characters (then `...`), value texts up to 20 characters, at most five
 * slices - the rest is summed up as `otherName` and gets a value text when all slices share a unit. The sum of field
 * 16 exists in the legend modes 1 and 3 when all slices share a unit; negative values count as 0, like their slices.
 *
 * @param slices slices with raw numbers
 * @param options how to build it
 * @param options.legendMode legend mode 0-3
 * @param options.otherName translated name of the summary slice
 * @param options.decimals slot source: decimals of the page, the value texts are built here with a comma; undefined =
 *   script source, its texts stay as they are
 */
export function knobPie(
    slices: readonly PieSliceInput[],
    options: { legendMode: number; otherName: string; decimals?: number },
): KnobPie {
    const { legendMode, otherName, decimals } = options;
    const common = pieCommon(slices, decimals);
    const positive = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);
    const format = (value: number): string =>
        common ? formatKnobPieValue(value, common.decimals, common.unit, common.comma) : '';
    let list: PieSliceInput[] = slices.map(slice => ({
        ...slice,
        text: decimals === undefined ? slice.text : formatKnobPieValue(slice.value, decimals, slice.unit),
    }));
    if (list.length > PCHART_MAX_SLICES) {
        const rest = list.slice(PCHART_MAX_SLICES - 1);
        const sum = rest.reduce((a, s) => a + positive(s.value), 0);
        list = list.slice(0, PCHART_MAX_SLICES - 1);
        list.push({ name: otherName, value: sum, text: format(sum), color: rest[0].color });
    }
    const values = scalePieValues(list.map(s => s.value));
    const total = slices.reduce((a, s) => a + positive(s.value), 0);
    return {
        sum:
            common && (legendMode === 1 || legendMode === 3)
                ? cutKnobChartText(format(total), KNOB_PIE_TEXT_CHARS)
                : '',
        slices: list.map((s, i) => ({
            name: cutKnobListText(sanitizePieText(s.name), KNOB_PIE_NAME_CHARS),
            value: values[i],
            text: cutKnobChartText(sanitizePieText(s.text), KNOB_PIE_TEXT_CHARS).trimEnd(),
            color: s.color,
        })),
    };
}

/**
 * The `entityUpd` of a pie chart for a knob that fits into one message: first the names are shortened to 20
 * characters, then the value texts to 12.
 *
 * @param head the fields in front of the sum: command, headline, navigation, an empty field, legend mode
 * @param pie sum and slices
 * @param maxBytes largest message
 */
export function fitKnobPie(head: readonly string[], pie: KnobPie, maxBytes: number = KNOB_MAX_PAYLOAD_BYTES): string {
    const build = (slices: readonly PieSlice[]): string =>
        [...head, pie.sum, ...slices.map(s => `${s.name}~${s.value}~${s.text}~${s.color}`)].join('~');
    let slices: PieSlice[] = pie.slices;
    let payload = build(slices);
    if (byteLength(payload) > maxBytes) {
        slices = slices.map(s => ({ ...s, name: cutKnobListText(s.name, KNOB_PIE_NAME_CHARS_SHORT) }));
        payload = build(slices);
    }
    if (byteLength(payload) > maxBytes) {
        slices = slices.map(s => ({ ...s, text: cutKnobChartText(s.text, KNOB_PIE_TEXT_CHARS_SHORT).trimEnd() }));
        payload = build(slices);
    }
    return payload;
}
