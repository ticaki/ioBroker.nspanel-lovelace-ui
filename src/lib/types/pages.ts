import type { RGB } from '../const/Color';
import type * as dataItem from '../controller/data-item';
import type { PageItem } from '../pages/pageItem';
import type { KnobImageSetting, KnobLargeImageId, KnobZenithValue } from './knob';
import type { AdminCardTypes, HeadlineFont, MediaHeadlineMode, ScreensaverClockTimer } from './adminShareConfig';
import type { NSPanel } from './NSPanel';

export type CardRole = 'AdapterConnection' | 'AdapterStopped' | 'AdapterUpdates' | 'SonosSpeaker' | 'SqueezeboxSpeaker';

export type cardEntitiesTypes = Extract<AdminCardTypes, 'cardEntities' | 'cardSchedule'>;
export type cardGridTypes = Extract<
    AdminCardTypes,
    'cardGrid' | 'cardGrid2' | 'cardGrid3' | 'cardThermo2' | 'cardMedia'
>;

export type PageTypeCards = NSPanel.PageTypeCards; // besonders, interne Card zum verwalten von pageItems

export type StateRole =
    | 'date.sunrise,forecast.0'
    | 'date.sunset.forecast.0'
    | 'media.station'
    | 'media.mode.crossfade'
    | 'level.volume.group'
    | 'indicator.connected'
    | 'indicator'
    | 'value.mode.thermostat'
    | 'value.mode.airconditioner'
    | 'value.speed.wind'
    | 'value.direction.wind'
    | 'value.uv'
    | 'weather.icon.name'
    | 'weather.icon'
    | 'date.sunrise'
    | 'date.sunset'
    | 'sensor.switch'
    | 'indicator.reachable'
    | 'sensor.alarm.flood'
    | 'level.mode'
    | 'value.timer'
    | 'level.timer'
    | 'level.mode.select'
    | 'value.mode.select'
    | 'button'
    | 'button.close'
    | 'button.close.blind'
    | 'button.close.tilt'
    | 'button.next'
    | 'button.open'
    | 'button.open.blind'
    | 'button.open.tilt'
    | 'button.pause'
    | 'button.play'
    | 'button.prev'
    | 'button.press'
    | 'button.stop'
    | 'button.stop.blind'
    | 'button.stop.tilt'
    | 'button.volume.down'
    | 'button.volume.up'
    | 'date'
    | 'date.sunrise.forecast.0'
    | 'date.sunrise.forecast.1'
    | 'date.sunset.forecast.1'
    | 'indicator.error'
    | 'indicator.lowbat'
    | 'indicator.maintenance'
    | 'indicator.maintenance.lowbat'
    | 'indicator.maintenance.unreach'
    | 'indicator.working'
    | 'level'
    | 'level.blind'
    | 'level.brightness'
    | 'level.color.blue'
    | 'level.color.cie'
    | 'level.color.green'
    | 'level.color.hue'
    | 'level.color.name'
    | 'level.color.red'
    | 'level.color.rgb'
    | 'level.color.temperature'
    | 'level.color.white'
    | 'level.dimmer'
    | 'level.mode.airconditioner'
    | 'level.mode.fan'
    | 'level.mode.swing'
    | 'level.mode.thermostat'
    | 'level.speed'
    | 'level.temperature'
    | 'level.tilt'
    | 'level.value'
    | 'level.volume'
    | 'media.album'
    | 'media.artist'
    | 'media.duration'
    | 'media.elapsed'
    | 'media.elapsed.text'
    | 'media.mode.repeat'
    | 'media.mode.shuffle'
    | 'media.mute'
    | 'media.playlist'
    | 'media.seek'
    | 'media.state'
    | 'media.title'
    | 'sensor.door'
    | 'sensor.gate'
    | 'sensor.light'
    | 'sensor.lock'
    | 'sensor.motion'
    | 'sensor.open'
    | 'sensor.window'
    | 'state'
    | 'state.light'
    | 'switch'
    | 'switch.gate'
    | 'switch.light'
    | 'switch.lock'
    | 'switch.mode.auto'
    | 'switch.mode.boost'
    | 'switch.boost'
    | 'switch.mode.manual'
    | 'switch.mode.party'
    | 'switch.mode.swing'
    | 'switch.power'
    | 'text'
    | 'timestamp'
    | 'value'
    | 'value.battery'
    | 'value.blind'
    | 'value.gate'
    | 'value.dimmer'
    | 'value.humidity'
    | 'value.power'
    | 'value.rgb'
    | 'value.temperature'
    | 'value.tilt'
    | 'value.volume'
    | 'value.warning'
    | 'weather.icon.forecast'
    | 'weather.title'
    | 'weather.title.short'
    | '';

export type DeviceRole =
    | 'text.states'
    | 'volume.mute'
    /**
     * Defines the datapoints to write to depending on the current read of entity1 state.
     * If the read value is `true`, setValue1 is written with true,
     * if the read value is `false`, setValue2 is written with true.
     */
    | 'writeTargetByValue'
    /* selectGrid erzeugt im parent ein GridPage mit den items aus entity3 das muß dort auch zerstört werden */
    | 'selectGrid'
    | 'isDismissiblePerEvent'
    | 'repeatValue'
    | 'spotify-playlist'
    | 'spotify-tracklist'
    | 'spotify-speaker'
    | 'alexa-playlist'
    | 'alexa-speaker'
    /** toolbar item of an alexa2 media page: switches PageMedia.moveMusic (music moves along with the speaker) */
    | 'alexa-move-music'
    | 'squeezebox-favorites'
    | 'squeezebox-playlist'
    | '2values'
    | '2valuesIsValue'
    | '4values'
    | 'arrow'
    | 'battery'
    /** battery whose power (entity3) decides: negative = charging (icon true), color charging / discharging / neither */
    | 'battery.power'
    | 'blind'
    | 'button'
    | 'buttonSensor'
    | 'cie'
    | 'combined'
    | 'ct'
    | 'dimmer'
    | 'door'
    | 'gate'
    | 'hue'
    | 'iconNotText'
    | 'indicator'
    | 'light'
    | 'media.repeat'
    | 'motion'
    | 'rgb.hex'
    | 'rgbSingle'
    | 'rgbThree'
    | 'socket'
    | 'test'
    | 'text'
    | 'text.list'
    | 'textNotIcon'
    /** text item whose value is a name (e.g. a page name): shown as it is, not looked up in the translations */
    | 'textRawValue'
    /** a generated row of the detail page of a device (device-details.ts): a tap on a button row writes true */
    | 'deviceDetail'
    /** the info icon of the device page of a device (device-page.ts): a tap opens the detail page */
    | 'devicePageInfo'
    /** a progress slot of the device page (device-page.ts): field 6 is the value scaled to 0-100 */
    | 'devicePageProgress'
    | 'timer'
    | 'window'
    | 'info'
    | 'humidity'
    | 'temperature'
    | 'fan'
    | 'value.uv'
    | 'heatcycle'
    | ''
    | CardRole;

export type PageBaseConfig = PageMenuConfig | PageOthersConfigs | screensaverDataItemOptions;
export type allCards =
    | AdminCardTypes
    | 'cardUnlock'
    | 'screensaver'
    | 'screensaver2'
    | 'screensaver3'
    | 'screensaver5'
    | 'cardItemSpecial';

export type AlarmButtonEvents = 'A1' | 'A2' | 'A3' | 'A4' | 'D1' | 'D2' | 'D3' | 'D4' | 'U1' | '';
/** status of cardAlarm, the number of the status state is the index in this order (5 = triggered, disarm with PIN possible) */
export type AlarmStates = 'disarmed' | 'armed' | 'arming' | 'pending' | 'triggered' | 'triggeredDisarmable';

export type PageMenuConfig = (
    | cardThermo2DataItemOptions
    | cardGridDataItemOptions
    | cardEntitiesDataItemOptions
    | cardMediaDataItemOptions
) & {
    options?: {
        cardRoleList?: string[];
        indentifier?: string;
        min?: number;
        max?: number;
    };
};

export type PageOthersConfigs =
    | cardPowerDataItemOptions
    | cardMediaDataItemOptions
    | cardThermoDataItemOptions
    | cardAlarmDataItemOptions
    | cardNotifyDataItemOptions
    | cardPopup2DataItemOptions
    | cardQRDataItemOptions
    | cardChartDataItemOptions
    | cardChartPieDataItemOptions
    | cardDeviceDataItemOptions
    | popupPageDataItemOptions;

/** the light or the timer popup of one item as a page (pagePopupItem.ts) */
export type popupPageDataItemOptions = {
    card: Extract<AdminCardTypes, 'popupPage'>;
    data: { headline?: NSPanel.DataItemsOptions };
};
export type popupPageDataItems = {
    card: Extract<AdminCardTypes, 'popupPage'>;
    data: { headline?: dataItem.Dataitem };
};

/** the HMI pages of the device page (device-page.ts) */
export type cardDeviceTypes = Extract<PageTypeCards, 'cardDevice1' | 'cardDevice2' | 'cardDevice3'>;

/**
 * device page of a device item (device-page.ts buildDevicePage): its page items are the elements - main, the slots of
 * the layout (the card says the layout), info, the hidden status item and the places of the status icon grid (an
 * empty item = empty slot / no info / no status / a place the stage does not show), behind them the extra slots of
 * the web models when the page has them
 */
export type cardDeviceDataItemOptions = {
    card: cardDeviceTypes;
    /** name of the device as const headline */
    data: { headline: NSPanel.DataItemsOptions };
    /**
     * index of the slots (0 = slot 1, N = extra slot 1) that show an alias channel: their field 6 is fitted to the
     * kind of the slot
     */
    channelSlots?: number[];
    /** the stage of the status icon grid (deviceDetails.ts devicePageStageOf), missing = 0: no grid */
    statusStage?: 0 | 1 | 2 | 3;
};

type PageBaseTemplate = {
    uniqueID: string;
    template: NSPanel.PageTemplateIdent;
    dpInit: string | RegExp;
    hidden?: boolean;
} & Partial<Omit<PageBaseConfigTemplate, 'template'>>;

export type PageBase = (
    | {
          uniqueID: string;
          //template?: NSPanel.PageTemplateIdent;
          dpInit?: string | RegExp; // ''
          enums?: string | string[];
          device?: string;
          alwaysOn: 'none' | 'always' | 'action' | 'ignore';
          hidden?: boolean;
          cardRole?: CardRole;
          pageItems: NSPanel.PageItemDataItemsOptions[];
          //    mediaNamespace: string;
          config: PageMenuConfig | PageOthersConfigs | screensaverDataItemOptions;
      }
    | PageBaseTemplate
) & {
    /** font of the headline chosen in the admin (1 icons, 2 all characters), missing = the font of the page */
    headlineFont?: HeadlineFont;
    items?:
        | undefined
        | cardEntitiesDataItems
        | cardPowerDataItems
        | cardMediaDataItems
        | cardGridDataItems
        | cardThermoDataItems
        | cardThermo2DataItems
        | cardAlarmDataItems
        | cardPopupDataItems
        | cardQRDataItems
        | popupPageDataItems
        | cardChartDataItems
        | cardChartPieDataItems;
};

export type PageBaseConfigTemplate = {
    card: Exclude<PageTypeCards, 'screensaver' | 'screensaver2' | 'screensaver3' | 'screensaver5'>;
    adapter: string;
    alwaysOn: 'none' | 'always' | 'action' | 'ignore';
    pageItems: NSPanel.PageItemDataItemsOptions[];

    //    mediaNamespace: string;
    config: undefined | PageBaseConfig | screensaverDataItemOptions;
    items: undefined;
};

type PagePopupConfig = {
    details: string;
    setStateYes?: string;
    setStateMid?: string;
    setStateNo?: string;
    setStateID?: string;
    setGlobalYes?: string;
    setGlobalMid?: string;
    setGlobalNo?: string;
    setGlobalID?: string;
};

type PopupDetailsType = 'information' | 'acknowledge';

export type PagePopupDataDetails = {
    priority: number;
    type: PopupDetailsType;
    id?: string;
    global?: boolean;
    headline: string;
    /** font of the headline of popupNotify (TFT 6.4.0, suffix `¬<font>`): 1 icons, 2 all characters, missing = standard */
    headlineFont?: HeadlineFont;
    colorHeadline?: RGB;
    buttonLeft?: string;
    colorButtonLeft?: RGB;
    buttonMid?: string;
    colorButtonMid?: RGB;
    buttonRight: string;
    colorButtonRight?: RGB;
    text: string;
    colorText?: RGB;
    //timeout?: number;
    //closingBehaviour?: string;
    /** popupNotify 0..5; popupNotify3: 0 = 24 px, 1/2 = 32 px, 3..5 = 48 px (default) */
    textSize?: string;
    /** MDI name: small icon in front of the headline, with largeIcon the big icon of popupNotify3 */
    icon?: AllIcons;
    iconColor?: RGB;
    /** second icon colour: the icon alternates between iconColor and this colour every second (TFT 6.4.0+, web panels) */
    iconBlinkColor?: RGB;
    /** true: show the entry with the big icon (popupNotify3, TFT 6.2.0+ and web panels), otherwise classic */
    largeIcon?: boolean;
    /** popupNotify3: MDI name of the icon on the left button (button1), empty = button hidden */
    buttonLeftIcon?: string;
    /** popupNotify3: MDI name of the icon on the right button (button3), empty = button hidden */
    buttonRightIcon?: string;
    /**
     * true: show the entry as popupNotify4 (knob only) - the whole display in `color1`/`color2` with the `icon`, a press
     * is the right button. Every other model ignores the field and shows the entry as before.
     */
    signal?: boolean;
    /** popupNotify4: the ground changes every second, otherwise it stays in `color1` */
    blink?: boolean;
    /** popupNotify4: color of the ground, default red */
    color1?: RGB;
    /** popupNotify4: color of the icon, without an icon the second color of the ground, default black */
    color2?: RGB;
    alwaysOn?: boolean;
    buzzer?: boolean | string;
};

export type PopupNotificationVal =
    | {
          headline?: string;
          colorHeadline?: { r: number; g: number; b: number };
          buttonLeft?: string;
          colorButtonLeft?: { r: number; g: number; b: number };
          buttonMid?: string;
          colorButtonMid?: { r: number; g: number; b: number };
          buttonRight?: string;
          colorButtonRight?: { r: number; g: number; b: number };
          text?: string;
          colorText?: { r: number; g: number; b: number };
          timeout?: number;
      }
    | string
    | null
    | undefined;

export type cardNotifyDataItemOptions = {
    card: Extract<AdminCardTypes, 'popupNotify'>;
    data: ChangeTypeOfKeys<PagePopupConfig, NSPanel.DataItemsOptions | undefined>;
};

export type closingBehaviour = 'both' | 'yes' | 'no' | 'none';

export type cardPopupDataItems = {
    card: Extract<AdminCardTypes, 'popupNotify'>;
    data: ChangeTypeOfKeys<PagePopupConfig, dataItem.Dataitem | undefined>;
};

export type cardPopup2DataItemOptions = {
    card: Extract<AdminCardTypes, 'popupNotify'>;
    data: ChangeTypeOfKeys<PagePopupConfig, NSPanel.DataItemsOptions | undefined>;
};

type PageChartConfig = {
    headline: string;
    text: string;
    color: NSPanel.ColorEntryTypeBooleanStandard;
    ticks: string; // script source: state with the y-axis ticks (array)
    value: string; // script source: state with the chart values
    /** DB source: JSON string of ChartDetailsExternal (instance, state, hours, maxTicks, factor, maxLabels) */
    dbData?: string;
};

export type cardChartDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardChart' | 'cardLChart'>;
    data: ChangeTypeOfKeys<PageChartConfig, NSPanel.DataItemsOptions | undefined>;
    /** panel model `knob`, bar chart: the bars grow from the middle to the rim, not set = from the rim to the middle */
    knobBarsOutward?: boolean;
};
export type cardChartDataItems = {
    card: Extract<AdminCardTypes, 'cardChart' | 'cardLChart'>;
    data: ChangeTypeOfKeys<PageChartConfig, dataItem.Dataitem | undefined>;
};

/** one slice of the pie chart (slot source): the state with the number plus name, unit and color */
export type PageChartPieSliceConfig = {
    /** legend name; missing = common.name of the value state */
    name: string;
    /** numeric state; `triggered` for the current value, `state` (no trigger) when averaged over a range */
    value: string;
    /** unit behind the value text; missing = common.unit of the value state */
    unit: string;
    /** hex color, sent as RGB565 */
    color: string;
};

type PageChartPieConfig = {
    headline: string;
    /** legend of the panel 0-3, see PChartEntry.legendMode */
    legendMode: number;
    /** decimal places of the value text */
    decimals: number;
    /** script source: state a script writes `Name~Number~Value text~Color~…` into */
    value?: string;
    /** slot source: the configured slices in legend order */
    slices?: PageChartPieSliceConfig[];
    /** slot source averaged over a range: JSON string of PChartDetailsExternal (instance, hours) */
    dbData?: string;
};

export type cardChartPieDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardPChart'>;
    data: ChangeTypeOfKeys<PageChartPieConfig, NSPanel.DataItemsOptions | undefined>;
};
export type cardChartPieDataItems = {
    card: Extract<AdminCardTypes, 'cardPChart'>;
    data: ChangeTypeOfKeys<PageChartPieConfig, dataItem.Dataitem | undefined>;
};

type PageAlarmConfig = {
    alarmType?: string; //alarm unlock
    headline: string;
    entity1: NSPanel.ValueEntryType;
    button1: string;
    button2: string;
    button3: string;
    button4: string;
    button5: string;
    button6: string;
    button7: string;
    button8: string;
    icon: NSPanel.IconEntryType;
    pin: number;
    approved?: boolean;
    approveState: string;
    statusState: string;
    global: boolean;
    setNavi?: string;
};
export type cardAlarmDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardAlarm'>;
    data: ChangeTypeOfKeys<PageAlarmConfig, NSPanel.DataItemsOptions | undefined>;
};
export type cardAlarmDataItems = {
    card: Extract<AdminCardTypes, 'cardAlarm'>;
    data: ChangeTypeOfKeys<PageAlarmConfig, dataItem.Dataitem | undefined>;
};

type PageQRBaseConfig = {
    headline: string;
    ssidUrlTel?: string;
    selType?: number;
    wlantype?: string;
    wlanhidden?: boolean;
    password?: string;
    pwdhidden?: boolean;
    setState?: string;
};
export type cardQRDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardQR'>;
    data: ChangeTypeOfKeys<PageQRBaseConfig, NSPanel.DataItemsOptions | undefined>;
};
export type cardQRDataItems = {
    card: Extract<AdminCardTypes, 'cardQR'>;
    data: ChangeTypeOfKeys<PageQRBaseConfig, dataItem.Dataitem | undefined>;
};
export type QRButtonEvent = 'OnOff';

export type cardPowerDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardPower'>;
    index: number;
    data: ChangeTypeOfKeys<PageGridPowerConfig, NSPanel.DataItemsOptions | undefined>;
};
export type cardPowerDataItems = {
    card: Extract<AdminCardTypes, 'cardPower'>;
    data: ChangeTypeOfKeys<PageGridPowerConfig, dataItem.Dataitem | undefined>;
};

export type cardGridDataItemOptions = {
    card: Extract<cardGridTypes, 'cardGrid' | 'cardGrid2' | 'cardGrid3'>;
    cardRole?: CardRole;

    data: ChangeTypeOfKeys<PageGridBaseConfig, NSPanel.DataItemsOptions | undefined>;
} & PageMenuBaseConfig;

export type cardGridDataItems = {
    card: Extract<cardGridTypes, 'cardGrid' | 'cardGrid2' | 'cardGrid3'>;
    data: ChangeTypeOfKeys<PageGridBaseConfig, dataItem.Dataitem | undefined>;
};

export type cardEntitiesDataItemOptions = {
    card: Extract<cardEntitiesTypes, 'cardEntities' | 'cardSchedule'>;
    cardRole?: CardRole;
    data: ChangeTypeOfKeys<PageEntitiesBaseConfig, NSPanel.DataItemsOptions | undefined>;
} & PageMenuBaseConfig;

export type cardEntitiesDataItems = {
    card: Extract<cardEntitiesTypes, 'cardEntities' | 'cardSchedule'>;
    data: ChangeTypeOfKeys<PageEntitiesBaseConfig, dataItem.Dataitem | undefined>;
};

type PageMenuBaseConfig = {
    cardRole?: CardRole;
    /**
     * Defines how many items are scrolled at once.
     * - `"page"`: Scroll by a full page (all visible items).
     * - `"half"`: Scroll by half a page (only supported by certain card types).
     */
    scrollType?: 'page' | 'half';

    /**
     * Filters which items are shown.
     * - `"true"`: Show only items whose primary entity resolves to `true`.
     * - `"false"`: Show only items whose primary entity resolves to `false`.
     * - `number`: Show only items matching the given numeric filter value.
     */
    filterType?: NSPanel.filterType;

    /**
     * Panel model `knob`, `cardEntities` and `cardSchedule`: the list is drawn as an ellipse with the entries on the
     * rim, not set = as a roller. A knob gets all entries of such a page, the scroll settings do not count there.
     */
    knobListEllipse?: boolean;
} &
    /**
     * Standard scroll presentations.
     * - `"classic"`: Windowed paging with optional `"half"`/`"page"` stride.
     * - `"arrow"`: Fixed number of slots, last slot can show a paging arrow.
     * Defaults to `"classic"`.
     */
    (
        | { scrollPresentation?: 'classic' | 'arrow' }
        | {
              /**
               * Special mode that behaves like `"classic"`,
               * including `"half"`/`"page"` support.
               * Pages automatically advance after a fixed interval.
               */
              scrollPresentation: 'auto';

              /**
               * Interval (in seconds) to automatically advance to the next page.
               * Always required in `"auto"` mode.
               * Defaults to `15` seconds if not specified.
               */
              scrollAutoTiming: number;
          }
    );

export type cardThermoDataItemOptions = {
    card: Extract<AdminCardTypes, 'cardThermo'>;
    data: ChangeTypeOfKeys<PageThermoBaseConfig, NSPanel.DataItemsOptions | undefined>;
};
export type cardThermoDataItems = {
    card: Extract<AdminCardTypes, 'cardThermo'>;
    data: ChangeTypeOfKeys<PageThermoBaseConfig, dataItem.Dataitem | undefined>;
};

export type cardMediaDataItemOptions = {
    card: Extract<cardGridTypes, 'cardMedia'>;
    ident?: string;
    /** automatic headline while the page has no own one, missing = 'title' */
    headlineMode?: MediaHeadlineMode;
    /**
     * alexa2 only: start value of PageMedia.moveMusic - the speaker list moves the playing music to the new Echo.
     * Missing = true
     */
    moveMusic?: boolean;
    logo?: NSPanel.PageItemDataItemsOptions | undefined;
    data: ChangeTypeOfKeys<PageMediaBaseConfig, NSPanel.DataItemsOptions | undefined>;
} & PageMenuBaseConfig;

export type cardMediaDataItems = {
    card: Extract<cardGridTypes, 'cardMedia'>;
    dpInit?: string | RegExp; // ''
    ident?: string;
    logo?: NSPanel.PageItemDataItemsOptions | undefined;
    logoItem?: PageItem | undefined;

    data: ChangeTypeOfKeys<PageMediaBaseConfig, dataItem.Dataitem | undefined>;
};

// Screensaver Types - optimiert mit const assertion
export type screenSaverCardType = 'screensaver' | 'screensaver2' | 'screensaver3' | 'screensaver5';

export type screensaverDataItemOptions = {
    card: Extends<PageTypeCards, screenSaverCardType>;
    mode: NSPanel.ScreensaverModeType;
    rotationTime: number;
    model: NSPanel.NSpanelModel;
    screensaverSwipe: boolean;
    /** panel model `knob`: picture in the middle (ScreensaverEntry.knobImage) */
    knobImage?: KnobImageSetting;
    /** panel model `knob`: address or state the picture comes from (ScreensaverEntry.knobImageSource) */
    knobImageSource?: string;
    /** panel model `knob`: the own picture in the size of the analog clock (ScreensaverEntry.knobImageLarge) */
    knobImageLarge?: KnobLargeImageId;
    /** only from the admin: timer instead of the clock */
    clockTimer?: ScreensaverClockTimer;
    data: undefined;
};
type Extends<T, U extends T> = U;
export type ChangeDeepPartial<Obj> = Obj extends
    | object
    | listItem
    | PageTypeCards
    | NSPanel.IconBoolean
    | NSPanel.TextEntryType
    | NSPanel.ValueEntryType
    | NSPanel.IconEntryType
    | NSPanel.ScaledNumberType
    | PageGridPowerConfigElement
    | NSPanel.RGB
    | NSPanel.ColorEntryType
    | PageMediaBaseConfig
    | NSPanel.SerialTypePageElements
    ? Obj extends NSPanel.DataItemsOptions
        ? NSPanel.DataItemsOptions | null
        : {
              [K in keyof Obj]?: ChangeDeepPartial<Obj[K]> | null;
          }
    : NSPanel.DataItemsOptions | null;

export type ChangeTypeOfKeys<Obj, N> = Obj extends
    | object
    | listItem
    | PageTypeCards
    | NSPanel.IconBoolean
    | NSPanel.TextEntryType
    | NSPanel.ValueEntryType
    | NSPanel.IconEntryType
    | NSPanel.ScaledNumberType
    | PageGridPowerConfigElement
    | NSPanel.RGB
    | NSPanel.ColorEntryType
    | PageMediaBaseConfig
    | NSPanel.SerialTypePageElements
    ? Obj extends NSPanel.RGB | NSPanel.IconScaleElement | NSPanel.DataItemsOptions
        ? N
        : {
              [K in keyof Obj]?: ChangeTypeOfKeys<Obj[K], N>;
          }
    : N;

export type ChangeTypeOfKeysGeneric<Obj, N> = Obj extends object
    ? Obj extends NSPanel.RGB
        ? N
        : {
              [K in keyof Obj]: ChangeTypeOfKeysGeneric<Obj[K], N>;
          }
    : N;

export type PageMediaBaseConfig = {
    headline: string;
    alwaysOnDisplay?: boolean;
    album?: string;
    title?: NSPanel.ValueEntryTypeWithColor;
    duration?: string;
    elapsed?: string;
    station?: boolean;
    artist?: NSPanel.ValueEntryTypeWithColor;
    shuffle?: NSPanel.ScaledNumberType;
    volume?: NSPanel.ScaledNumberType;
    useGroupVolume?: boolean;
    volumeGroup?: NSPanel.ScaledNumberType;
    icon?: string;
    play?: string;
    onOffColor?: NSPanel.ColorEntryTypeBooleanStandard;
    mediaState?: string;
    isPlaying?: boolean;
    stop?: string;
    pause?: string;
    forward?: string;
    backward?: string;
    coordinator?: boolean;
    /** power state of the player, toggled by the on/off button if present */
    power?: boolean;
    /**
     * address (http, https) or ioBroker file (`/<adapter>/<path>`) of the cover of the current title - only a NSKnob
     * shows it (knob-cover.ts)
     */
    cover?: string;
};

type PageGridBaseConfig = {
    headline: string;
    list: string;
};

type PageEntitiesBaseConfig = {
    headline: string;
    list?: string;
};

type PageGridPowerConfig = {
    headline: string;
    homeValueTop: NSPanel.ValueEntryType;
    homeIcon: NSPanel.IconEntryType;
    homeValueBot: NSPanel.ValueEntryType;
    leftTop: PageGridPowerConfigElement;
    leftMiddle: PageGridPowerConfigElement;
    leftBottom: PageGridPowerConfigElement;
    rightTop: PageGridPowerConfigElement;
    rightMiddle: PageGridPowerConfigElement;
    rightBottom: PageGridPowerConfigElement;
};

export type PageGridPowerConfigElement =
    | {
          icon?: NSPanel.IconEntryType;
          value?: NSPanel.ValueEntryType;
          speed?: NSPanel.ScaledNumberType;
          text?: NSPanel.TextEntryType;
          targetUnit?: string;
          /** the tile shows icon and value alone: no speed, no name, never part of the internal sum */
          valueOnly?: boolean;
          /** automatic unit step of the value; false = raw value with the configured decimals and unit */
          autoUnit?: boolean;
      }
    | undefined;

export type cardThermo2DataItemOptions = {
    card: Extract<cardGridTypes, 'cardThermo2'>;

    sortOrder?: 'H' | 'V' | 'HM' | 'VM' | 'HB' | 'VB';
    /**
     * 0-based index into `data` (airCondition = heating and cooling) of the heating circuit selected when the page
     * becomes visible; undefined = the one chosen last
     */
    defaultCircuit?: number;
    cardRole?: CardRole;
    data: ChangeTypeOfKeys<PageThermo2BaseConfig, NSPanel.DataItemsOptions | undefined>;
} & PageMenuBaseConfig;
export type cardThermo2DataItems = {
    card: Extract<cardGridTypes, 'cardThermo2'>;
    data: ChangeTypeOfKeys<PageThermo2BaseConfig, dataItem.Dataitem | undefined>;
};

type PageThermo2BaseConfig = Thermo2DataSetBase | Thermo2DataSetBase[];

type Thermo2DataSetBase = {
    entity3?: NSPanel.ValueEntryType; // Thermostat
    entity1: NSPanel.ValueEntryType; // sensor
    icon1?: NSPanel.IconEntryType;
    entity2?: NSPanel.ValueEntryType; // humidity
    icon2?: NSPanel.IconEntryType;
    icon4?: NSPanel.IconEntryType;
    icon5?: NSPanel.IconEntryType;
    headline?: string;
    minValue?: number;
    maxValue?: number;
    stepValue?: number;
    power?: boolean;
    mode?: string;
};

/*type ThermoDataSetBase = {
    entity1: NSPanel.ValueEntryType;
    humidity?: NSPanel.ValueEntryType;
    set: boolean;
    unit: string;
    headline: string;
    minTemp: number; // *10
    maxTemp: number; // *10
    tempStep: number; // *10
    power: boolean;
};*/

type PageThermoBaseConfig = {
    auto?: boolean;
    boost?: boolean;
    error?: boolean;
    humidity?: number;
    manual?: boolean;
    //mode?: string;
    party?: boolean;
    unreach?: boolean;
    windowopen?: boolean;
    cool?: boolean;
    heat?: boolean;
    lowbat?: boolean;
    maintain?: boolean;
    power?: boolean;
    set1: boolean;
    set2?: boolean;
    speed?: number;
    swing?: number;
    unit: string;
    headline: string;
    mixed1: NSPanel.ValueEntryType;
    mixed2: NSPanel.ValueEntryType;
    mixed3: NSPanel.ValueEntryType;
    mixed4: NSPanel.ValueEntryType;
    minTemp: number; // *10
    maxTemp: number; // *10
    tempStep: number; // *10
    icon?: string;
    color?: string;
};

export type PageMediaBaseConfigWrite = {
    pplay: writeItem;
    pause: writeItem;
    forward: writeItem;
    backward: writeItem;
    stop: writeItem;
    off: writeItem;
    shuffle: writeItem;
    tracklist: writeItem;
    playlist: writeItem;
    equalizerList: writeItem;
    repeat: writeItem;
    toolstring: writeItem;
};
export type PageMediaMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    id: string;
    name: string;
    titelColor: string;
    artist: string;
    artistColor: string;
    volume: string;
    iconplaypause: AllIcons;
    onoffbuttonColor: string;
    shuffle_icon: AllIcons;
    logo: string;
    /** one payload per slot, `maxItems` of the card and model */
    options: string[];
};

export type PagePowerMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    homeValueTop: string;
    homeIcon: string;
    homeColor: string;
    homeName: string;
    homeValueBot: string;
    leftTop: PagePowerMessageItem;
    leftMiddle: PagePowerMessageItem;
    leftBottom: PagePowerMessageItem;
    rightTop: PagePowerMessageItem;
    rightMiddle: PagePowerMessageItem;
    rightBottom: PagePowerMessageItem;
};

export type PageAlarmMessage = {
    event: 'entityUpd';
    intNameEntity: string;
    headline: string;
    navigation: string;
    button1: string;
    status1: AlarmButtonEvents;
    button2: string;
    status2: AlarmButtonEvents;
    button3: string;
    status3: AlarmButtonEvents;
    button4: string;
    status4: AlarmButtonEvents;
    icon: string;
    iconColor: string;
    numpad: 'enable' | 'disable';
    flashing: 'enable' | 'disable';
};

export type PageQRMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    textQR: string;
    type1: string;
    internalName1: string;
    iconId1: string;
    iconColor1: string;
    displayName1: string;
    optionalValue1: string;
    type2: string;
    internalName2: string;
    iconId2: string;
    iconColor2: string;
    displayName2: string;
    optionalValue2: string;
};

export type PageChartMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    color: string;
    text: string;
    ticks: string[];
    value: string;
};

export type PagePowerMessageItem = {
    icon: string;
    iconColor: string;
    name: string;
    value: string;
    speed: number;
};

export type PageGridMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    /** one payload per slot, `maxItems` of the card and model */
    options: string[];
};

export type PageNotifyMessage = {
    event: 'entityUpd';
    headline: string;
    hColor: string;
    blText: string;
    blColor: string;
    bmText: string;
    bmColor: string;
    brText: string;
    brColor: string;
    text: string;
    textColor: string;
    timeout: number;
    fontSet: string;
    icon: string;
    iconColor: string;
    /** second icon colour (field 16), only sent when set */
    iconBlinkColor: string;
    placeholder: string;
};
/*+ getState(popupNotifyInternalName).val + '~'
                + heading + '~'
                + v_popupNotifyHeadingColor + '~'
                + getState(popupNotifyButton1Text).val + '~'
                + v_popupNotifyButton1TextColor + '~'
                + getState(popupNotifyButton2Text).val + '~'
                + v_popupNotifyButton2TextColor + '~'
                + text + '~'
                + v_popupNotifyTextColor + '~'
                + getState(popupNotifySleepTimeout).val;*/
export type screensaverMessage = {
    options: Record<NSPanel.ScreenSaverPlaces, string[]>;
    /** per indicator slot of `options.indicator` as sent: true when its indicator has a long press (long press mask) */
    indicatorLongPress?: boolean[];
    /**
     * true when an indicator of the text slots shows its value below the icon (screensaver5): the long press mask gets
     * the text bit (Screensaver indicatorTextBit)
     */
    indicatorText?: boolean;
    /**
     * analog clock of a knob: the value of the main icon for the rim and the text of the date window - the fields 87
     * to 96 of `weatherUpdate`. Never set for the ring or another panel model.
     */
    knob?: { zenith?: KnobZenithValue; dateWindow: string };
};

export type PageEntitiesMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    /** one payload per slot, `maxItems` of the card and model */
    options: string[];
};

export type PageScheduleMessage = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    /** one payload per slot, `maxItems` of the card and model */
    options: string[];
};
export type PageThermo2Message = {
    event: 'entityUpd';
    headline: string;
    navigation: string;
    internalName: string;
    dstTemp: number | string; // *10
    minTemp: number | string; // *10
    maxTemp: number | string; // *10
    tempStep: string; // *10
    unit: string;
    power: boolean;
    /** 7 info entities, then `maxItems` (9) page item slots: 0-3 left, 4-7 right, 8 between minus and plus */
    options: string[];
};

export type PageThermoMessage = {
    event: 'entityUpd';
    headline: string;
    intNameEntity: string;
    navigation: string;
    currentTemp: number | string;
    dstTemp: number | string; // *10
    status: string;
    minTemp: number | string; // *10
    maxTemp: number | string; // *10
    tempStep: string; // *10
    options: [string, string, string, string, string, string, string, string];
    tCurTempLbl: string;
    tStateLbl: string;
    tALbl: ''; // ignored
    tCF: string;
    temp2: number | string; // *10
    btDetail: '0' | '1'; // 1 ist aus
};

type writeItem = { dp: string } | undefined;
export type listItem = NSPanel.listItem;

export type toolboxItem = ChangeTypeOfKeys<listItem, NSPanel.DataItemsOptions | undefined> & {
    action: NSPanel.MediaToolBoxAction;
};
export type toolboxItemDataItem = ChangeTypeOfKeys<NSPanel.listItem, dataItem.Dataitem | undefined> & {
    action: NSPanel.MediaToolBoxAction;
};

export type placeholderType = Record<
    string,
    {
        text?: string;
        dp?: string;
    }
>;
