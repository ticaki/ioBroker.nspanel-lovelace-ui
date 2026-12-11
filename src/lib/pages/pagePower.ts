import { Page } from '../classes/Page';
import { type PageInterface } from '../classes/PageInterface';
import { Color } from '../const/Color';
import {
    deepAssign,
    getEntryTextOnOff,
    getIconEntryColor,
    getIconEntryValue,
    getPayload,
    getPayloadRemoveTilde,
    getValueAutoUnit,
    getValueEntryNumber,
    getValueEntryString,
} from '../const/tools';
import type { NSPanel } from '../types/NSPanel';
import type * as pages from '../types/pages';
import type { IncomingEvent, nsPanelState } from '../types/types';
import type { ConfigManager } from '../classes/config-manager';
import type * as ShareConfig from '../types/adminShareConfig';
import { isIconColorScaleElement } from '../types/adminShareConfig';

/**
 * From this TFT on cardPower reads the bit mask of the value tiles, field 70 of entityUpd
 * (HMI/tools/power_value_tiles.py): such a tile hides its flow line, its dot and its name and shows the value on
 * the line of the icon. Older TFTs ignore the field, the adapter does not send it to them.
 */
export const POWER_VALUE_TILE_MASK_MIN_VERSION = '6.4.0';

/**
 * Bit mask of the value tiles for field 70 of entityUpd: bit N = tile N in the order of the payload
 * (leftTop 1, leftMiddle 2, leftBottom 4, rightTop 8, rightMiddle 16, rightBottom 32).
 *
 * @param valueOnly per tile: shows icon and value only
 * @returns the mask, 0 = every tile a flow tile
 */
export function powerValueTileMask(valueOnly: readonly boolean[]): number {
    let mask = 0;
    for (let i = 0; i < valueOnly.length; i++) {
        if (valueOnly[i]) {
            mask += 2 ** i;
        }
    }
    return mask;
}

const PagePowerMessageDefault: pages.PagePowerMessage = {
    event: 'entityUpd',
    headline: 'Power Grid',
    navigation: 'button~bSubPrev~~~~~button~bSubNext~~~~',
    homeValueTop: '',
    homeIcon: '',
    homeColor: '',
    homeName: '',
    homeValueBot: '',
    leftTop: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
    leftMiddle: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
    leftBottom: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
    rightTop: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
    rightMiddle: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
    rightBottom: {
        icon: '',
        iconColor: '',
        value: '',
        speed: 0,
        name: '',
    },
};

/** the HMI moves the flow dot with a speed of -120 … 120 (HMI/Readme.md, page `cardPower`) */
export const MAX_POWER_SPEED = 120;

/**
 * Speed of a flow dot of the `cardPower` from the measured power.
 *
 * The two limits of the speed scale describe the **amount** of the power, the sign of the measurement
 * alone gives the direction: zero power always means a standing dot, and a negative measurement always
 * runs the dot the other way round. A limit entered as a negative number (a battery with -4000 … 4000 is
 * the obvious case) therefore no longer shifts the zero point - it counts with its amount.
 *
 * The result is limited to the range the HMI understands (see {@link MAX_POWER_SPEED}); the panel gets
 * a whole number.
 *
 * @param value the measured power (already multiplied by the factor)
 * @param min lower limit of the speed scale, `null` when not configured
 * @param max upper limit of the speed scale, `null` when not configured
 * @returns speed for the panel: 0 … ±120, the sign is the direction
 */
export function powerSpeedFromValue(value: number, min: number | null, max: number | null): number {
    const amount = Math.abs(value);
    let percent: number;
    if (min === null || max === null) {
        // without a scale the raw value is the speed, as before
        percent = amount;
    } else {
        // both limits count with their amount; a dead band only exists when both are above zero
        const high = Math.max(Math.abs(min), Math.abs(max));
        const low = min > 0 && max > 0 ? Math.min(Math.abs(min), Math.abs(max)) : 0;
        percent = high > low ? Color.scale(amount, low, high, 0, 100) : amount > low ? 100 : 0;
    }
    percent = Math.min(MAX_POWER_SPEED, Math.max(0, Math.round(percent)));
    return value < 0 ? -percent : percent;
}

/**
 * Reads the speed item of a tile and turns it into the speed for the panel. Same data item as the
 * generic scaled number uses, but with the rules of {@link powerSpeedFromValue}; the checkbox
 * Reverse flow direction* (`negate`) turns the result around at the end.
 *
 * @param i the `speed` item of a tile
 * @returns speed for the panel or `null` when the state has no number
 */
export async function getPowerSpeed(
    i: NonNullable<pages.cardPowerDataItems['data']['leftBottom']>['speed'],
): Promise<number | null> {
    if (!i) {
        return null;
    }
    const raw = i.value && (await i.value.getNumber());
    if (raw == null) {
        return null;
    }
    const value = raw * ((i.factor && (await i.factor.getNumber())) ?? 1);
    const min = i.minScale ? await i.minScale.getNumber() : null;
    const max = i.maxScale ? await i.maxScale.getNumber() : null;
    let speed = powerSpeedFromValue(value, min, max);
    if (i.negate && (await i.negate.getBoolean())) {
        speed = -speed;
    }
    return speed;
}

/**
 * untested
 */
export class PagePower extends Page {
    //items: pages.PageBaseConfig['items'];
    items: pages.cardPowerDataItems | undefined;
    index: number = 0;
    private autoUnit: (number | undefined)[] = [];
    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        if (options.config && options.config.card == 'cardPower') {
            this.config = options.config;
            this.index = this.config.index;
        }
        this.minUpdateInterval = 2000;
    }

    /**
     * Internal state of the internal sum. Keyed by the topic of the panel instance: the internal states
     * are shared by all panels, and the same page can exist on several panels (e.g. a hardware panel and
     * its web clone, which has the same name).
     *
     * @returns `///<topic>/<page>/powerSum`
     */
    private get powerSumId(): string {
        return `///${this.basePanel.topic}/${this.name}/powerSum`;
    }

    async init(): Promise<void> {
        await this.basePanel.statesControler.setInternalState(
            this.powerSumId,
            0,
            true,
            { name: '', type: 'number', role: '', read: true, write: true },
            this.onInternalCommand,
        );
        const config = structuredClone(this.config);
        // search states for mode auto
        const tempConfig: Partial<pages.cardPowerDataItemOptions> =
            this.enums || this.dpInit
                ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, undefined, this.enums)
                : config;
        // the page configuration only knows the page (`///<page>/powerSum`) - use the state of this panel
        const sumValue = tempConfig.data?.homeValueBot?.value;
        if (sumValue && sumValue.type === 'internal' && sumValue.dp === `///${this.name}/powerSum`) {
            sumValue.dp = this.powerSumId;
        }
        // create Dataitems
        //this.log.debug(JSON.stringify(tempConfig));
        const tempItem: Partial<pages.cardPowerDataItems> = await this.basePanel.statesControler.createDataItems(
            tempConfig,
            this,
        );
        this.items = tempItem as pages.cardPowerDataItems;
        // set card because we lose it
        this.items.card = 'cardPower';
        await super.init();
    }

    onInternalCommand = async (id: string, _state: nsPanelState | undefined): Promise<ioBroker.StateValue> => {
        if (id === this.powerSumId) {
            const items = this.items;
            if (!items || items.card !== 'cardPower') {
                return null;
            }
            const data = items.data;
            const l1 = await this.getElementSum(data.leftTop, 0);
            const l2 = await this.getElementSum(data.leftMiddle, 0);
            const l3 = await this.getElementSum(data.leftBottom, 0);
            const r1 = await this.getElementSum(data.rightTop, 0);
            const r2 = await this.getElementSum(data.rightMiddle, 0);
            const r3 = await this.getElementSum(data.rightBottom, 0);

            let gesamt = 0;
            let angepasst: number[] = [];

            // Prüfen, ob die interne Berechnung aktiviert ist
            if (this.adapter.config.pagePowerdata[this.index].power8_selInternalCalculation) {
                const negativValue = this.adapter.config.pagePowerdata[this.index].power8_selPowerSupply; // Indexe (1-basiert) der Slots, die in die Summe eingehen - alle anderen zählen 0
                const werte = [l1, l2, l3, r1, r2, r3];
                if (Array.isArray(negativValue) && negativValue.length > 0) {
                    // Nur die ausgewählten Slots behalten ihren Wert, negiert wird nichts
                    angepasst = werte.map((wert, index) => (negativValue.includes(index + 1) ? wert : 0));
                } else {
                    angepasst = werte;
                }
                // Gesamtsumme berechnen
                gesamt = angepasst.reduce((summe, wert) => summe + wert, 0);
                this.log.debug(`Angepasste Summe: ${gesamt}`);
                return String(gesamt);
            }
        }
        return null;
    };

    /**
     * Removes the internal state of the sum (callback {@link onInternalCommand}) - a new page of the
     * same panel registers it again.
     */
    async delete(): Promise<void> {
        await this.basePanel.statesControler.deletePageLoop(this.onInternalCommand);
        await super.delete();
    }

    /**
     * Page config of a script page `cardPower` from a migrated entry of the page config
     * (deprecated transition after the migration of the table "Page Power"): the entry delivers the
     * content, the script the navigation. The page keeps the script name as id, so prev/next in the
     * script still match even if the migration renamed the entry.
     *
     * @param configManager the running ConfigManager
     * @param entry power entry of the page config
     * @param gridItem page base to extend
     * @param page the script page definition
     */
    static getPowerPageConfigFromEntry(
        configManager: ConfigManager,
        entry: ShareConfig.PowerEntry,
        gridItem: pages.PageBase,
        page: ScriptConfig.PagePower,
    ): pages.PageBase {
        const { config } = buildPowerPage(entry, configManager.adapter, page.uniqueName);
        return {
            ...gridItem,
            uniqueID: page.uniqueName,
            alwaysOn: gridItem.alwaysOn === 'always' || entry.alwaysOn === 'always' ? 'always' : 'none',
            hidden: !!(gridItem.hidden || entry.hidden),
            ...(config ? { config } : {}),
            pageItems: [],
        };
    }

    public async update(): Promise<void> {
        if (!this.visibility) {
            return;
        }
        await super.update();
        const message: Partial<pages.PagePowerMessage> = {};
        let valueMask = 0;
        const config = this.adapter.config.pagePowerdata[this.index];
        if (this.items && config != null) {
            const items = this.items;
            message.headline = this.library.getTranslation(
                (items.data.headline && (await items.data.headline.getString())) ?? config.headline ?? '',
            );
            message.navigation = this.getNavigation();

            const data = items.data;

            message.homeIcon = await getIconEntryValue(data.homeIcon, true, '');
            message.homeColor = await getIconEntryColor(data.homeIcon, true, Color.White);
            message.homeValueTop = (await getValueEntryString(data.homeValueTop)) ?? '';
            message.homeValueBot = (await getValueEntryString(data.homeValueBot)) ?? '';

            // to much work to change types to partial in getMessage we assign a full object to this.
            message.leftTop = (await this.getElementUpdate(data.leftTop, 0)) as pages.PagePowerMessageItem;
            message.leftMiddle = (await this.getElementUpdate(data.leftMiddle, 1)) as pages.PagePowerMessageItem;
            message.leftBottom = (await this.getElementUpdate(data.leftBottom, 2)) as pages.PagePowerMessageItem;
            message.rightTop = (await this.getElementUpdate(data.rightTop, 3)) as pages.PagePowerMessageItem;
            message.rightMiddle = (await this.getElementUpdate(data.rightMiddle, 4)) as pages.PagePowerMessageItem;
            message.rightBottom = (await this.getElementUpdate(data.rightBottom, 5)) as pages.PagePowerMessageItem;
            if (this.sendsValueTileMask()) {
                const slots = [
                    data.leftTop,
                    data.leftMiddle,
                    data.leftBottom,
                    data.rightTop,
                    data.rightMiddle,
                    data.rightBottom,
                ];
                valueMask = powerValueTileMask(await Promise.all(slots.map(slot => this.isValueTile(slot))));
            }
        }
        this.sendToPanel(this.getMessage(message, valueMask), false);
    }

    /**
     * Whether the panel reads the bit mask of the value tiles (field 70): the web panel always, a TFT from
     * {@link POWER_VALUE_TILE_MASK_MIN_VERSION} on.
     */
    private sendsValueTileMask(): boolean {
        return this.basePanel.isVirtual || this.basePanel.meetsVersion(POWER_VALUE_TILE_MASK_MIN_VERSION);
    }

    /**
     * Whether a tile shows icon and value only.
     *
     * @param item the data items of the tile
     */
    private async isValueTile(item: pages.cardPowerDataItems['data']['leftBottom']): Promise<boolean> {
        return !!(item?.valueOnly && (await item.valueOnly.getBoolean()));
    }

    private async getElementSum(item: pages.cardPowerDataItems['data']['leftBottom'], num: number): Promise<number> {
        if (item === undefined) {
            return num;
        }
        // a tile that shows a value alone never counts: its number is no power (daily energy, state of charge)
        if (item.valueOnly && (await item.valueOnly.getBoolean())) {
            return num;
        }
        const value = await getValueEntryNumber(item.value);
        return value !== null ? value + num : num;
    }

    /**
     * What the color of a tile is computed from. With a color scale the number runs along the scale. Without one
     * the two colors are meant as "positive" and "negative" (docs: switch point 0, color Min empty = color Max) -
     * a number would make the scale function return color Max for every value but 0, so the sign decides.
     *
     * @param value the value of the tile
     * @param hasScale true when the tile has a color scale
     * @returns the number for the scale, else the sign as boolean (true = positive or 0)
     */
    static colorInput(value: number, hasScale: boolean): number | boolean {
        return hasScale ? value : value >= 0;
    }

    private async getElementUpdate(
        item: pages.cardPowerDataItems['data']['leftBottom'],
        index: number,
    ): Promise<undefined | Partial<pages.PagePowerMessageItem>> {
        if (item === undefined) {
            return undefined;
        }

        const message: Partial<pages.PagePowerMessageItem> = {};

        const value = await getValueEntryNumber(item.value);
        if (value === null) {
            return undefined;
        }
        const valueOnly = await this.isValueTile(item);

        message.icon = (await getIconEntryValue(item.icon, value >= 0, '')) ?? undefined;
        message.iconColor =
            (await getIconEntryColor(item.icon, PagePower.colorInput(value, !!item.icon?.scale), Color.White)) ??
            undefined;
        message.name = (await getEntryTextOnOff(item.text, value >= 0)) ?? undefined;
        message.speed = (await getPowerSpeed(item.speed)) ?? undefined;
        if ((await item.autoUnit?.getBoolean()) ?? true) {
            if (this.autoUnit[index] === undefined) {
                const unitEntry = await item.targetUnit?.getNumber();
                if (unitEntry != null) {
                    this.autoUnit[index] = unitEntry;
                }
            }
            const {
                value: newValue,
                unit,
                endFactor,
            } = await getValueAutoUnit(item.value, null, 6, null, this.autoUnit[index]);
            this.autoUnit[index] = endFactor || 0;
            message.value = `${newValue}${unit ? ` ${unit}` : ''}`;
            this.log.debug(`getElementUpdate ${value} ${newValue} ${unit} ${endFactor}`);
        } else {
            // no automatic step: the raw value with its decimals and the unit as it was typed (kWh, %, m³ ...)
            message.value = (await getValueEntryString(item.value)) ?? '';
        }
        if (valueOnly && this.sendsValueTileMask() && this.portraitValueTile()) {
            // the value text of a value tile is 80 px wide in portrait: number and unit in two lines (CR LF, the
            // HMI breaks a text only at CR LF; `isbr` would break inside a word)
            message.value = message.value.replace(/ (?=[^ ]*$)/, '\r\n');
        }

        return message;
    }

    /** portrait models draw the value of a value tile in the narrow column of the icon (us-p, web-p) */
    private portraitValueTile(): boolean {
        const model = this.basePanel.info.nspanel.model;
        return model === 'us-p' || model === 'web-p';
    }

    /**
     * The entityUpd payload; the mask of the value tiles (field 70) is appended only when a bit is set, so the
     * payload of a page without value tiles stays the one every TFT knows.
     *
     * @param message the message
     * @param valueMask bit mask of the value tiles ({@link powerValueTileMask}), 0 = not appended
     */
    private getMessage(message: Partial<pages.PagePowerMessage>, valueMask: number = 0): string {
        let result: pages.PagePowerMessage = PagePowerMessageDefault;
        result = deepAssign(result, message) as pages.PagePowerMessage;
        const payload = getPayload(
            getPayloadRemoveTilde('entityUpd', this.shortHeadline(result.headline)),
            result.navigation,
            getPayloadRemoveTilde(
                '',
                '',
                result.homeIcon,
                result.homeColor,
                result.homeName,
                result.homeValueBot,
                '',
                '',
                '',
                '',
                '',
                '',
                result.homeValueTop,
                '',
            ),
            getPayload(
                this.getMessageItem(result.leftTop),
                this.getMessageItem(result.leftMiddle),
                this.getMessageItem(result.leftBottom),
                this.getMessageItem(result.rightTop),
                this.getMessageItem(result.rightMiddle),
                this.getMessageItem(result.rightBottom),
            ),
        );
        return valueMask > 0 ? getPayload(payload, String(valueMask)) : payload;
    }

    private getMessageItem(i: pages.PagePowerMessageItem | undefined): string {
        if (!i) {
            return getPayloadRemoveTilde('', '', '', '', '', '', '');
        }
        this.log.debug(`${i.icon} ${i.iconColor} ${i.name}  ${i.value} ${String(i.speed)}`);
        return getPayloadRemoveTilde(
            '',
            '',
            i.icon ?? '',
            i.iconColor ?? '',
            i.name ?? '',
            i.value ?? '',
            String(i.speed ?? ''),
        );
    }
    protected async onStateTrigger(): Promise<void> {
        await this.update();
    }
    protected onVisibilityChange(val: boolean): Promise<void> {
        if (val) {
            this.autoUnit = [];
        }
        return super.onVisibilityChange(val);
    }
    async onButtonEvent(_event: IncomingEvent): Promise<void> {
        //if (event.page && event.id && this.pageItems) {
        //    this.pageItems[event.id as any].setPopupAction(event.action, event.opt);
        //}
    }
}

/**
 * Map a 'W'|'kW'|'MW' selection to the internal targetUnit index used by PagePower.
 *
 * @param unit Display unit string from the React form
 */
function mapPowerTargetUnit(unit: string | undefined): number | undefined {
    switch (unit) {
        case 'kW':
            return 1;
        case 'MW':
            return 2;
        case 'W':
            return 0;
        default:
            return undefined;
    }
}

/**
 * Build the per-slot data block for cardPower from a PowerSlotConfig.
 * Mirrors the structure produced by PagePower.getPowerPageConfig() for one slot.
 *
 * The React editor only stores a scale bound once the user has typed into its field; a slot whose
 * bounds were never touched carries no minColorScale/maxColorScale/bestColorScale at all. The scale
 * is therefore built from the same defaults the classic jsonConfig accordion materialises (0 / 10000 / 0)
 * whenever useColorScale is set, instead of silently leaving the icon white.
 *
 * Exported for the unit test only.
 *
 * @param slot Per-slot configuration from the React PowerEntry
 */
export function buildPowerSlotData(slot: ShareConfig.PowerSlotConfig | undefined): any {
    const s = slot ?? {};
    const stateId = (s.state || '').trim();
    // the full scale of the color dialog wins; the three bounds are how pages saved before store their scale
    const fullScale = isIconColorScaleElement(s.scale) ? s.scale : undefined;
    const useColorScale = fullScale !== undefined || !!s.useColorScale;
    // the classic scale draws red-yellow-green and ignores the static color; the full scale needs both colors
    // as its ends (modes mixed / hue / cie), so they are handed through
    const iconColor = fullScale ? s.iconColor || '' : useColorScale ? '' : s.iconColor || '';
    const falseIcon = s.falseIcon || '';
    const falseColor = s.falseColor || '';
    const unitSuffix = s.valueUnit ? ` ${s.valueUnit}` : '';
    // a value tile: icon and value alone - no flow (speed), no name, never part of the internal sum
    const valueOnly = s.view === 'value';
    const autoUnit = s.autoUnit !== false;

    const icon: any = {
        true: {
            value: { type: 'const', constVal: s.icon || '' },
            color: { type: 'const', constVal: iconColor },
        },
        // icon / color of a negative value (the runtime asks for value >= 0); missing parts fall back to `true`
        false:
            falseIcon || falseColor
                ? {
                      value: { type: 'const', constVal: falseIcon },
                      color: { type: 'const', constVal: falseColor },
                  }
                : undefined,
    };
    if (fullScale) {
        icon.scale = { type: 'const', constVal: { ...fullScale } };
    } else if (useColorScale) {
        icon.scale = {
            type: 'const',
            constVal: {
                val_min: s.minColorScale ?? 0,
                val_max: s.maxColorScale ?? 10_000,
                val_best: s.bestColorScale ?? 0,
                mode: 'triGrad',
            },
        };
    }

    const value = stateId
        ? {
              value: { type: 'triggered', dp: stateId },
              decimal: { type: 'const', constVal: s.valueDecimal ?? 0 },
              unit: { type: 'const', constVal: unitSuffix },
          }
        : undefined;

    const speed =
        stateId && !valueOnly
            ? {
                  value: { type: 'triggered', dp: stateId },
                  minScale: { type: 'const', constVal: s.minSpeedScale ?? 0 },
                  maxScale: { type: 'const', constVal: s.maxSpeedScale ?? 10_000 },
                  negate: { type: 'const', constVal: !!s.reverse },
              }
            : undefined;

    // the start step of the automatic unit; without the automatic step the unit is a plain text
    const targetUnit = autoUnit ? mapPowerTargetUnit(s.valueUnit) : undefined;

    return {
        icon,
        value,
        speed,
        text: { true: { type: 'const', constVal: valueOnly ? '' : s.entityHeadline || '' } },
        targetUnit: targetUnit ? { type: 'const', constVal: targetUnit } : undefined,
        valueOnly: { type: 'const', constVal: valueOnly },
        autoUnit: { type: 'const', constVal: autoUnit },
    };
}

/**
 * Convert a PowerEntry from the React admin tab into a runtime page config for cardPower.
 *
 * Side effect: ensures `adapter.config.pagePowerdata` contains a flat-field record for this
 * page (under its page name). PagePower.update() and onInternalCommand read
 * `adapter.config.pagePowerdata[index]` at runtime for the internal-sum calculation, so the
 * synthetic record must be present and `index` must point at it. If a record with the same
 * pageName already exists (legacy jsonConfig source), it is replaced — the React tab takes
 * precedence by user request.
 *
 * @param entry    PowerEntry as built by the React admin editor
 * @param adapter  Adapter instance (for mutating `adapter.config.pagePowerdata`)
 * @param pageName name of the page at runtime - differs from uniqueName for a migrated entry that is
 *                 still shown by its script page (see {@link PagePower.getPowerPageConfigFromEntry})
 * @param stateHeadline headline state of the admin page (see AdminConfiguration), undefined = fixed text of the entry
 */
export function buildPowerPage(
    entry: ShareConfig.PowerEntry,
    adapter: any,
    pageName = entry.uniqueName,
    stateHeadline?: NSPanel.DataItemsOptions,
): pages.PageBase {
    const cfg: any = adapter.config || {};
    if (!Array.isArray(cfg.pagePowerdata)) {
        cfg.pagePowerdata = [];
    }
    const slotMap: Array<[number, ShareConfig.PowerSlotConfig | undefined]> = [
        [1, entry.leftTop],
        [2, entry.leftMiddle],
        [3, entry.leftBottom],
        [4, entry.rightTop],
        [5, entry.rightMiddle],
        [6, entry.rightBottom],
    ];
    const synth: Record<string, unknown> = {
        pageName,
        headline: entry.headline || '',
        alwaysOnDisplay: entry.alwaysOn === 'always',
        hiddenByTrigger: !!entry.hidden,
        power7_state: entry.homeTop?.state || '',
        power7_valueDecimal: entry.homeTop?.valueDecimal ?? 0,
        power7_valueUnit: entry.homeTop?.valueUnit || 'W',
        power8_state: entry.homeBot?.state || '',
        power8_valueDecimal: entry.homeBot?.valueDecimal ?? 0,
        power8_valueUnit: entry.homeBot?.valueUnit || 'W',
        power8_selInternalCalculation: !!entry.homeBot?.selInternalCalculation,
        power8_selPowerSupply: Array.isArray(entry.homeBot?.selPowerSupply) ? entry.homeBot.selPowerSupply : [],
    };
    for (const [i, s] of slotMap) {
        const cur = s ?? {};
        synth[`power${i}_state`] = cur.state || '';
        synth[`power${i}_icon`] = cur.icon || '';
        synth[`power${i}_iconColor`] = cur.iconColor || '';
        synth[`power${i}_valueDecimal`] = cur.valueDecimal ?? 0;
        synth[`power${i}_valueUnit`] = cur.valueUnit || 'W';
        synth[`power${i}_entityHeadline`] = cur.entityHeadline || '';
        // the flat record knows only the classic scale: mirror the bounds of the full scale into it
        const fullScale = isIconColorScaleElement(cur.scale) ? cur.scale : undefined;
        synth[`_power${i}_useColorScale`] = fullScale !== undefined || !!cur.useColorScale;
        synth[`power${i}_minColorScale`] = fullScale?.val_min ?? cur.minColorScale ?? 0;
        synth[`power${i}_maxColorScale`] = fullScale?.val_max ?? cur.maxColorScale ?? 10_000;
        synth[`power${i}_bestColorScale`] = fullScale?.val_best ?? cur.bestColorScale ?? 0;
        synth[`power${i}_minSpeedScale`] = cur.minSpeedScale ?? 0;
        synth[`power${i}_maxSpeedScale`] = cur.maxSpeedScale ?? 10_000;
        synth[`power${i}_reverse`] = !!cur.reverse;
        synth[`power${i}_view`] = cur.view === 'value' ? 'value' : 'flow';
        synth[`power${i}_autoUnit`] = cur.autoUnit !== false;
    }

    // Replace existing record (jsonConfig or earlier React run) — React takes precedence.
    const existingIdx = cfg.pagePowerdata.findIndex((p: any) => p && typeof p === 'object' && p.pageName === pageName);
    let index: number;
    if (existingIdx >= 0) {
        cfg.pagePowerdata[existingIdx] = synth;
        index = existingIdx;
    } else {
        index = cfg.pagePowerdata.length;
        cfg.pagePowerdata.push(synth);
    }

    const homeBotInternal = !!entry.homeBot?.selInternalCalculation;
    const homeBotState = (entry.homeBot?.state || '').trim();
    const homeBotUnitSuffix = entry.homeBot?.valueUnit ? ` ${entry.homeBot.valueUnit}` : '';
    const homeValueBot: any = homeBotInternal
        ? {
              value: { type: 'internal', dp: `///${pageName}/powerSum` },
              decimal: { type: 'const', constVal: entry.homeBot?.valueDecimal ?? 0 },
              unit: { type: 'const', constVal: homeBotUnitSuffix },
          }
        : homeBotState
          ? {
                value: { type: 'triggered', dp: homeBotState },
                decimal: { type: 'const', constVal: entry.homeBot?.valueDecimal ?? 0 },
                unit: { type: 'const', constVal: homeBotUnitSuffix },
            }
          : undefined;

    const homeTopState = (entry.homeTop?.state || '').trim();
    const homeTopUnitSuffix = entry.homeTop?.valueUnit ? ` ${entry.homeTop.valueUnit}` : '';
    const homeValueTop = homeTopState
        ? {
              value: { type: 'triggered', dp: homeTopState },
              decimal: { type: 'const', constVal: entry.homeTop?.valueDecimal ?? 0 },
              unit: { type: 'const', constVal: homeTopUnitSuffix },
          }
        : undefined;

    return {
        uniqueID: pageName,
        hidden: !!entry.hidden,
        alwaysOn: entry.alwaysOn ?? 'none',
        dpInit: '',
        config: {
            card: 'cardPower',
            index,
            data: {
                headline: stateHeadline ?? { type: 'const', constVal: entry.headline || entry.uniqueName },
                homeIcon: { true: { value: { type: 'const', constVal: 'home' } }, false: undefined },
                homeValueTop,
                homeValueBot,
                leftTop: buildPowerSlotData(entry.leftTop),
                leftMiddle: buildPowerSlotData(entry.leftMiddle),
                leftBottom: buildPowerSlotData(entry.leftBottom),
                rightTop: buildPowerSlotData(entry.rightTop),
                rightMiddle: buildPowerSlotData(entry.rightMiddle),
                rightBottom: buildPowerSlotData(entry.rightBottom),
            },
        },
        pageItems: [],
    } as unknown as pages.PageBase;
}
