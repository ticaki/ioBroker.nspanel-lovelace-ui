import type { PageInterface } from '../classes/PageInterface';
import { getStringFromStringOrTranslated } from '../const/tools';
import type { Dataitem } from '../controller/data-item';
import {
    isPChartRangeKey,
    PCHART_CUSTOM_HOURS_DEFAULT,
    PCHART_MAX_SLICES,
    PCHART_SOURCE_SCRIPT,
    pchartDefaults,
    resolveRange,
    type PChartDetailsExternal,
    type PChartEntry,
} from '../types/adminShareConfig';
import type { NSPanel } from '../types/NSPanel';
import type * as pages from '../types/pages';
import { fitKnobPie, knobPie, type KnobPie } from './knob-chart';
import { PageChart } from './pageChart';
import {
    finishPieSlices,
    formatPieValueText,
    parsePieScriptString,
    pieColorToDec,
    pieLegendMode,
    pieSlicesToPayload,
    type PieSliceInput,
} from './pie-scale';

/** translation key of the summary slice (admin/i18n/<lang>/translations.json) */
export const PCHART_OTHER_KEY = 'pchart_other';

/** the page reloads the averages this often while it is visible (no state triggers in that mode) */
const PIE_DB_REFRESH_INTERVAL = 5 * 60_000;

/**
 * Page config of a pie chart page from a PageConfig entry.
 * - slot source: the configured slots with a state become `slices`; with a range (`rangeKey` other than
 *   `current`) the query travels as JSON in the const item `dbData` and the value items are plain `state`
 *   items (read on refresh, no trigger), without a range they are `triggered` and every change redraws the pie;
 * - script source: only `value`, the state with the finished panel text.
 *
 * @param entry pie chart entry as stored by the PageConfig editor
 * @param stateHeadline headline state of the admin page (see AdminConfiguration), undefined = fixed text of the entry
 */
export function buildPChartPageConfig(
    entry: PChartEntry,
    stateHeadline?: NSPanel.DataItemsOptions,
): pages.cardChartPieDataItemOptions {
    const d = pchartDefaults;
    const scriptSource = entry.selInstanceDataSource === PCHART_SOURCE_SCRIPT;
    const rangeKey = isPChartRangeKey(entry.rangeKey) ? entry.rangeKey : 'current';
    let dbData: PChartDetailsExternal | undefined;
    if (!scriptSource && rangeKey !== 'current') {
        dbData = { instance: entry.selInstance || '', rangeKey };
        if (rangeKey === 'custom') {
            dbData.hours = entry.rangeHours && entry.rangeHours > 0 ? entry.rangeHours : PCHART_CUSTOM_HOURS_DEFAULT;
        }
    }
    let slices: pages.cardChartPieDataItemOptions['data']['slices'];
    if (!scriptSource) {
        slices = [];
        (entry.slots ?? []).forEach((slot, index) => {
            if (!slot || !slot.state || slices!.length >= PCHART_MAX_SLICES) {
                return;
            }
            slices!.push({
                name: slot.name ? { type: 'const', constVal: slot.name } : undefined,
                value: dbData ? { type: 'state', dp: slot.state } : { type: 'triggered', dp: slot.state },
                unit: slot.unit ? { type: 'const', constVal: slot.unit } : undefined,
                color: { type: 'const', constVal: slot.color || d.slotColors[index % d.slotColors.length] },
            });
        });
    }
    return {
        card: 'cardPChart',
        data: {
            headline: stateHeadline ?? { type: 'const', constVal: entry.headline || 'Page PChart' },
            legendMode: { type: 'const', constVal: pieLegendMode(entry.legendMode ?? d.legendMode) },
            decimals: { type: 'const', constVal: entry.decimals ?? d.decimals },
            value: scriptSource ? { type: 'triggered', dp: entry.setStateForValues || '' } : undefined,
            slices,
            dbData: dbData ? { type: 'const', constVal: JSON.stringify(dbData) } : undefined,
        },
    };
}

/**
 * Pie chart (cardPChart). Field 15 carries the legend mode, field 16 stays empty, from field 17 on every
 * slice takes `Name~Number~Value text~Color` (see pie-scale.ts for the contract of the panel).
 *
 * The slices come from getPieSlices(): the slot states (current value or average over a range read via
 * getHistory) or the script data point. A later source only has to extend that method.
 */
export class PageChartPie extends PageChart {
    pieItems: Partial<pages.cardChartPieDataItems> | undefined;
    /** set when the slot values are averaged over a range */
    protected pieDetails?: PChartDetailsExternal;
    /** true = the page reads the finished text of the script data point */
    protected scriptSource = false;
    /** name and unit of the slot states (`common.name` / `common.unit`), read once per state */
    private sliceMeta: Map<string, { name: string; unit: string }> = new Map();
    /** states (or the instance) a warning was logged for - logged once until a value arrives again */
    private warned: Set<string> = new Set();
    /**
     * The entityUpd sent last. The panel redraws the whole pie on every entityUpd and is blind for touch
     * meanwhile, so an unchanged payload is not sent again. Reset when the page becomes visible (the
     * panel then shows another page or the screensaver) and on delete.
     */
    private lastPayload: string | undefined;
    /** panel model `knob`: sum and slices of the message that is being built */
    private knobSlices: KnobPie | undefined;

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
    }

    protected headlineItems(): unknown {
        return this.pieItems;
    }

    async init(): Promise<void> {
        const config = structuredClone(this.config);
        this.scriptSource = !!(config && config.card === 'cardPChart' && config.data.value);
        const tempItem: Partial<pages.cardChartPieDataItems> | undefined =
            await this.basePanel.statesControler.createDataItems(config, this);
        if (tempItem) {
            tempItem.card = 'cardPChart';
            this.log.debug(`init Card: ${this.card}`);
        }
        this.pieItems = tempItem;
        const dbData = this.pieItems?.data?.dbData;
        if (dbData) {
            const details = await dbData.getObject();
            if (isPChartDetailsExternal(details)) {
                this.pieDetails = details;
                this.refreshInterval = PIE_DB_REFRESH_INTERVAL;
            }
        }
        await super.init();
    }

    protected shouldSend(payload: string): boolean {
        if (payload === this.lastPayload) {
            return false;
        }
        this.lastPayload = payload;
        return true;
    }

    protected async onVisibilityChange(val: boolean): Promise<void> {
        if (val) {
            // the page is drawn from scratch: whatever was sent before is gone from the panel
            this.lastPayload = undefined;
        }
        await super.onVisibilityChange(val);
    }

    async delete(): Promise<void> {
        this.lastPayload = undefined;
        await super.delete();
    }

    protected async getUpdateMessage(): Promise<Partial<pages.PageChartMessage>> {
        this.knobSlices = undefined;
        const message: Partial<pages.PageChartMessage> = {
            navigation: this.getNavigation(),
            headline: this.name,
            // field 14 is not read by the panel for this card
            color: '',
            text: String(pieLegendMode(pchartDefaults.legendMode)),
            ticks: [],
            value: '',
        };
        const data = this.pieItems?.data;
        if (!data) {
            return message;
        }
        message.headline = (data.headline && (await data.headline.getTranslatedString())) ?? this.name;
        const legendMode = pieLegendMode((data.legendMode && (await data.legendMode.getNumber())) ?? null);
        message.text = String(legendMode);
        const otherName = this.library.getTranslation(PCHART_OTHER_KEY);
        if (this.isKnob) {
            // longer names, value texts with a comma and the sum in field 16 (knob-chart.ts)
            const decimals = this.scriptSource
                ? undefined
                : ((data.decimals && (await data.decimals.getNumber())) ?? pchartDefaults.decimals);
            const pie = knobPie(await this.getPieSlices(), { legendMode, otherName, decimals });
            message.ticks = [pie.sum];
            message.value = pieSlicesToPayload(pie.slices);
            this.knobSlices = pie;
            return message;
        }
        message.value = pieSlicesToPayload(finishPieSlices(await this.getPieSlices(), legendMode, otherName));
        return message;
    }

    /**
     * The entityUpd of a knob: the sum in field 16, behind it the slices; names and value texts are shortened when the
     * message would not fit.
     *
     * @param head command, headline, navigation, the empty field 14 and the legend mode
     */
    protected getKnobMessage(head: readonly string[]): string {
        return fitKnobPie(head, this.knobSlices ?? { sum: '', slices: [] });
    }

    /**
     * The slices in legend order with their unscaled numbers, not yet limited to what the panel reads
     * (finishPieSlices sums the rest up). Script source: the parsed text of the data point. Slot source:
     * one slice per configured state, current value or average over the range - the slots are read in
     * parallel (the history keeps a timeout per state); a slot without a value shows 0.
     */
    async getPieSlices(): Promise<PieSliceInput[]> {
        const data = this.pieItems?.data;
        if (!data) {
            return [];
        }
        if (this.scriptSource) {
            const text = data.value ? await data.value.getString() : null;
            return parsePieScriptString(text);
        }
        const decimals = (data.decimals && (await data.decimals.getNumber())) ?? pchartDefaults.decimals;
        const dbAlive = this.pieDetails ? await this.isDbAlive(this.pieDetails.instance) : false;
        const slices = (data.slices ?? []).filter(
            (slice): slice is NonNullable<typeof slice> & { value: Dataitem } => !!slice && !!slice.value,
        );
        return Promise.all(
            slices.map(async (slice): Promise<PieSliceInput> => {
                const meta = await this.getSliceMeta(slice.value);
                const name = (slice.name && (await slice.name.getTranslatedString())) || meta.name;
                const unit = (slice.unit && (await slice.unit.getString())) ?? meta.unit;
                const color = (slice.color && (await slice.color.getRGBDec())) ?? pieColorToDec(undefined);
                const value = this.pieDetails
                    ? await this.getSliceAverage(slice.value, this.pieDetails, dbAlive)
                    : ((await slice.value.getNumber()) ?? 0);
                return { name, value, text: formatPieValueText(value, decimals, unit), color, unit };
            }),
        );
    }

    /**
     * Average of a slot state over the configured range via getHistory: the window comes from
     * resolveRange (rolling ranges end now, calendar ranges have a fixed start and end). Without a usable
     * value (instance not alive, no rows, timeout) the slice shows 0 and a warning is logged once for that state.
     *
     * @param item value item of the slice (its dp is queried)
     * @param details DB instance and range
     * @param dbAlive result of the alive check of this refresh
     */
    protected async getSliceAverage(item: Dataitem, details: PChartDetailsExternal, dbAlive: boolean): Promise<number> {
        const dp = dpOf(item);
        if (!dp || !dbAlive) {
            return 0;
        }
        try {
            const { start, end } = resolveRange(details.rangeKey, Date.now(), details.hours);
            const rows = await this.getDataFromDBWindow(dp, start, end, details.instance, {
                aggregate: 'average',
                count: 1,
                removeBorderValues: true,
                round: 6,
            });
            // a row with `val: null` (nothing logged in the window) is no value
            const values = (rows ?? [])
                .map(row => (row && typeof row === 'object' && 'val' in row && row.val != null ? Number(row.val) : NaN))
                .filter(v => Number.isFinite(v));
            if (values.length > 0) {
                this.warned.delete(dp);
                return values.reduce((a, b) => a + b, 0) / values.length;
            }
            this.warnOnce(dp, `PageChartPie: ${this.name} - no history value for ${dp} in ${details.instance}`);
        } catch (error) {
            this.warnOnce(dp, `PageChartPie: ${this.name} - history of ${dp} failed: ${String(error)}`);
        }
        return 0;
    }

    /**
     * True if the DB instance runs; logs once if not (the slots then show 0 instead of an error page).
     *
     * @param instance `influxdb.0` or `system.adapter.influxdb.0`
     */
    private async isDbAlive(instance: string): Promise<boolean> {
        if (!instance) {
            this.warnOnce('instance', `PageChartPie: ${this.name} - a range is set but no DB instance`);
            return false;
        }
        const instanceId = instance.startsWith('system.adapter.') ? instance : `system.adapter.${instance}`;
        const alive = await this.adapter.getForeignStateAsync(`${instanceId}.alive`);
        if (!alive || !alive.val) {
            this.warnOnce('instance', `PageChartPie: ${this.name} - DB instance ${instance} is not alive`);
            return false;
        }
        this.warned.delete('instance');
        return true;
    }

    private warnOnce(key: string, text: string): void {
        if (this.warned.has(key)) {
            return;
        }
        this.warned.add(key);
        this.log.warn(text);
    }

    /**
     * `common.name` (in the adapter language, translated) and `common.unit` of the state behind a value item.
     *
     * @param item value item of the slice
     */
    private async getSliceMeta(item: Dataitem): Promise<{ name: string; unit: string }> {
        const dp = dpOf(item);
        const cached = this.sliceMeta.get(dp);
        if (cached) {
            return cached;
        }
        const meta = { name: '', unit: '' };
        if (dp) {
            const obj = await this.adapter.getForeignObjectAsync(dp);
            if (obj && obj.common) {
                const name = obj.common.name ? getStringFromStringOrTranslated(this.adapter, obj.common.name) : '';
                meta.name = name ? this.library.getTranslation(name) : '';
                meta.unit = typeof obj.common.unit === 'string' ? obj.common.unit : '';
            }
            this.sliceMeta.set(dp, meta);
        }
        return meta;
    }
}

/**
 * State id behind a data item, '' for a const item.
 *
 * @param item data item
 */
function dpOf(item: Dataitem): string {
    return 'dp' in item.options && typeof item.options.dp === 'string' ? item.options.dp : '';
}

export function isPChartDetailsExternal(obj: unknown): obj is PChartDetailsExternal {
    if (!obj || typeof obj !== 'object') {
        return false;
    }
    const o = obj as Record<string, unknown>;
    return (
        typeof o.instance === 'string' &&
        isPChartRangeKey(o.rangeKey) &&
        o.rangeKey !== 'current' &&
        (o.hours === undefined || typeof o.hours === 'number')
    );
}
