declare namespace ConfigManager {
    interface DeviceState {
        /**
         * The Type of the device like shutter, light, etc.
         */
        device: string;

        /**
         * States connected to the device..
         */
        configStates: ConfigState[];
    }

    interface ConfigState {
        /**
         * Datapoint id.
         */
        id: string;

        /**
         * The role this id has in the device.
         */
        role: string;

        /**
         * function() function to transform the value.
         */
        read?: string;

        /**
         * The type of the value. This is used to determine how the value should be displayed in the UI.
         */
        type?: string;
    }

    interface CustomTemplate {
        /**
         * The name of the template.
         */
        device: string;

        /**
         * the states to use in the template.
         */
        states: Partial<Record<ioBrokerRoles, true | null>>[];
    }
}
declare namespace ScriptConfig {
    /**
     * What a hardware button does, in the form of the configuration script (state ids as strings). It mirrors
     * `ConfigButtonFunction` of `script/example_sendTo_script_iobroker.ts`; the adapter form with data items is
     * `ConfigButtonFunction` in `types.ts`. Defined here without imports, the admin checks this file too.
     */
    type ConfigButtonFunction =
        | {
              /** Mode for navigating to a page. */
              mode: 'page';
              /** The page to navigate to. */
              page?: string;
          }
        | {
              /** Mode for toggling a datapoint. */
              mode: 'switch';
              /** The state of the datapoint to toggle. */
              state: string;
          }
        | {
              /** Mode for triggering a button datapoint. */
              mode: 'button';
              /** The state of the button datapoint to trigger. */
              state: string;
          }
        | {
              /** Mode for triggering a button datapoint and flip back to false. */
              mode: 'buttonOnDelayOff' | 'buttonOffDelayOn' | 'buttonDelayOn' | 'buttonDelayOff';
              /**
               * delay in seconds used for the timed state change:
               * - buttonOnDelayOff: immediately sets true, reverts to false after delay
               * - buttonOffDelayOn: immediately sets false, reverts to true after delay
               * - buttonDelayOn: sets true after delay
               * - buttonDelayOff: sets false after delay
               * Default is 0.25s, must be between 0.001 and 2147483 (~24 days)
               */
              delay?: number;
              /** The state of the button datapoint to trigger. */
              state: string;
          }
        | {
              /**
               * Mode for acting like a navigation arrow of the page shown:
               * next = right arrow short, prev = left arrow short, home = right arrow long, parent = left arrow long.
               * An open popup is closed first, on the screensaver nothing happens.
               */
              mode: 'navigation';
              target: 'next' | 'prev' | 'home' | 'parent';
          }
        | {
              /** Mode for showing the screensaver: an open popup is closed first, on the screensaver nothing happens. */
              mode: 'screensaver';
          }
        | null;
    export type PopupType =
        | 'popupFan'
        | 'popupInSel'
        | 'popupLight'
        | 'popupLightNew'
        | 'popupNotify'
        | 'popupShutter'
        | 'popupThermo'
        | 'popupTimer';

    export type EventMethod =
        | 'startup'
        | 'sleepReached'
        | 'standby'
        | 'pageOpenDetail'
        | 'buttonPress2'
        | 'buttonPress3'
        | 'renderCurrentPage'
        | 'ack'
        | 'button1'
        | 'button2';
    export type panelRecvType = {
        event: 'event';
        method: EventMethod;
    };

    export type NavigationItemConfig = {
        name: string;
        left?: {
            single?: string;
            double?: string;
        };
        right?: {
            single?: string;
            double?: string;
        };
        page: string;
        optional?: never;
    } | null;

    export type SerialType = 'button' | 'light' | 'shutter' | 'text' | 'input_sel' | 'timer' | 'number' | 'fan';

    /**
     * Defines the possible roles for entities in the NSPanel.
     *
     * This type represents the various roles that entities can have within the NSPanel system.
     *
     */
    export type roles =
        | 'airCondition'
        | 'battery'
        | 'blind'
        | 'button'
        | 'buttonSensor'
        | 'cie'
        | 'dimmer'
        | 'door'
        | 'gate'
        | 'humidity'
        | 'info'
        | 'level.mode.fan'
        | 'level.timer'
        | 'light'
        | 'lock'
        | 'media'
        | 'motion'
        | 'rgb'
        | 'rgbSingle'
        | 'slider'
        | 'socket'
        | 'switch.mode.wlan'
        | 'temperature'
        | 'thermostat'
        | 'timeTable'
        | 'value.alarmtime'
        | 'value.humidity'
        | 'value.temperature'
        | 'value.time'
        | 'warning'
        | 'window'
        | 'volume';

    export type channelRoles =
        | 'airCondition'
        | 'battery'
        | 'blind'
        | 'button'
        //| 'buttonSensor'
        | 'select'
        //| 'cie'
        | 'ct'
        | 'dimmer'
        | 'door'
        | 'gate'
        | 'hue'
        | 'humidity'
        | 'info'
        | 'level.mode.fan'
        | 'level.timer'
        | 'light'
        | 'lock'
        | 'media'
        //| 'fan'
        | 'motion'
        | 'rgb'
        | 'rgbSingle'
        | 'sensor.alarm.flood'
        | 'slider'
        | 'socket'
        //| 'switch.mode.wlan'
        | 'temperature'
        | 'thermostat'
        | 'timeTable'
        //| 'value.alarmtime'
        | 'value.humidity'
        | 'value.temperature'
        //| 'value.time'
        | 'warning'
        | 'window'
        | 'volume';

    export type ButtonActionType =
        | 'bExit'
        | 'bUp'
        | 'bNext'
        | 'bSubNext'
        | 'bPrev'
        | 'bSubPrev'
        | 'bHome'
        | 'notifyAction'
        | 'OnOff'
        | 'button'
        | 'up'
        | 'stop'
        | 'down'
        | 'positionSlider'
        | 'tiltOpen'
        | 'tiltStop'
        | 'tiltSlider'
        | 'tiltClose'
        | 'brightnessSlider'
        | 'colorTempSlider'
        | 'colorWheel'
        | 'tempUpd'
        | 'tempUpdHighLow'
        | 'media-back'
        | 'media-pause'
        | 'media-next'
        | 'media-shuffle'
        | 'volumeSlider'
        | 'mode-speakerlist'
        | 'mode-playlist'
        | 'mode-tracklist'
        | 'mode-repeat'
        | 'mode-equalizer'
        | 'mode-seek'
        | 'mode-crossfade'
        | 'mode-favorites'
        | 'mode-insel'
        | 'media-OnOff'
        | 'timer-start'
        | 'timer-pause'
        | 'timer-cancle'
        | 'timer-finish'
        | 'hvac_action'
        | 'mode-modus1'
        | 'mode-modus2'
        | 'mode-modus3'
        | 'number-set'
        | 'mode-preset_modes'
        | 'A1'
        | 'A2'
        | 'A3'
        | 'A4'
        | 'D1'
        | 'U1'
        | 'f1Icon'
        | 'f2Icon'
        | 'f3Icon'
        | 'f4Icon'
        | 'f5Icon';

    export type RGB = {
        red: number;
        green: number;
        blue: number;
    };

    export type Payload = {
        payload: string;
    };

    export type PageBaseType = {
        type: PagetypeType;
        uniqueName: string;
        heading: string;
        items: PageItem[];
        /* 
        @deprecated not used 
        */
        useColor?: boolean;
        subPage?: boolean;
        parent?: string;
        parentIcon?: string;
        parentIconColor?: RGB;
        prev?: string;
        prevIcon?: string;
        prevIconColor?: RGB;
        next?: string;
        nextIcon?: string;
        nextIconColor?: RGB;
        home?: string;
        homeIcon?: string;
        homeIconColor?: RGB;
        hiddenByTrigger?: boolean;
        alwaysOnDisplay?: boolean | 'action' | null;
    };

    export type PagetypeType =
        | 'cardChart'
        | 'cardLChart'
        | 'cardEntities'
        | 'cardSchedule'
        | 'cardGrid'
        | 'cardGrid2'
        | 'cardGrid3'
        | 'cardThermo'
        | 'cardThermo2'
        | 'cardMedia'
        | 'cardUnlock'
        | 'cardQR'
        | 'cardAlarm'
        | 'cardPower' //| 'cardBurnRec'
        | 'popupPage';

    export type PageTypeGlobal =
        | PageChart
        | PageEntities
        | PageSchedule
        | PageGrid
        | PageGrid2
        | PageGrid3
        | PageThermo
        | PageThermo2
        | PageMedia
        | PageUnlock
        | PageQR
        | PageAlarm
        | PagePower
        | PagePopupItem
        | PageNative
        | PageLink;

    export type PageType =
        | PageChart
        | PageEntities
        | PageSchedule
        | PageGrid
        | PageGrid2
        | PageGrid3
        | PageThermo
        | PageThermo2
        | PageMedia
        | PageUnlock
        | PageQR
        | PageAlarm
        | PagePower
        | PagePopupItem
        | PageNative;

    export type PageLink = {
        heading?: string;
        globalLink: string;
    } & Partial<Pick<PageBaseType, 'prev' | 'next' | 'home' | 'parent' | 'uniqueName'>>;

    export type PageNative = {
        type: undefined;
        heading?: string;
        native: any;
    } & Pick<PageBaseType, 'uniqueName' | 'prev' | 'next' | 'home' | 'parent'>;

    export type PageEntities = {
        type: 'cardEntities';
        items: PageItem[]; //4
    } & PageBaseType &
        PageMenuBaseConfig;
    export type PageSchedule = {
        type: 'cardSchedule';
        items: PageItem[]; //5
    } & PageBaseType &
        PageMenuBaseConfig;

    export type PageGrid = {
        type: 'cardGrid';
        items: PageItem[]; // 6
    } & PageBaseType &
        PageMenuBaseConfig;

    export type PageGrid2 = {
        type: 'cardGrid2';
        items: PageItem[]; // 8
    } & PageBaseType &
        PageMenuBaseConfig;

    export type PageGrid3 = {
        type: 'cardGrid3';
        items: PageItem[]; //4
    } & PageBaseType &
        PageMenuBaseConfig;

    export type PageThermo = {
        type: 'cardThermo';
        items: [PageThermoItem];
    } & Omit<PageBaseType, 'useColor'>;

    export type PageThermo2 = {
        type: 'cardThermo2';
        thermoItems: PageThermo2Item[];
        items: PageThermo2PageItems[];
        sortOrder?: 'H' | 'V' | 'HM' | 'VM' | 'HB' | 'VB';
    } & Omit<PageBaseType, 'useColor'> &
        PageMenuBaseConfig;

    export type PageMedia = {
        type: 'cardMedia';
        media: PageMediaItem;
        items: PageItem[];
    } & Omit<PageBaseType, 'useColor' | 'autoCreateAlias'> &
        PageMenuBaseConfig;

    /**
     * The light or the timer popup of one item as a page, only in `subPages`. X leads to the page shown before. The page has
     * no navigation: open it as target of an item, an indicator or a hardware button, or make it the start page.
     */
    export type PagePopupItem = {
        type: 'popupPage';
        /** exactly one: a lamp, a switch or a timer */
        items: [PageItem];
        /** there is no navigation on this page */
        prev?: undefined;
        next?: undefined;
        home?: undefined;
        parent?: undefined;
    } & Omit<PageBaseType, 'useColor' | 'type' | 'items' | 'prev' | 'next' | 'home' | 'parent'>;

    export type PageAlarm = {
        type: 'cardAlarm';
        items: [PageItem];
    } & Omit<PageBaseType, 'useColor'>;

    export type PageUnlock = {
        type: 'cardUnlock';
        items: [PageItem];
    } & Omit<PageBaseType, 'useColor'>;

    export type PageQR = {
        type: 'cardQR';
    } & Omit<PageBaseType, 'useColor' | 'heading' | 'items'> &
        Partial<Pick<PageBaseType, 'heading' | 'items'>>;

    export type PagePower = {
        type: 'cardPower';
        items: [PageItem];
    } & Omit<PageBaseType, 'useColor' | 'heading' | 'items'> &
        Partial<Pick<PageBaseType, 'heading' | 'items'>>;

    export type PageChart = {
        type: 'cardChart' | 'cardLChart';
        items: PageItem[];
    } & Omit<PageBaseType, 'useColor' | 'heading' | 'items'> &
        Partial<Pick<PageBaseType, 'heading' | 'items'>>;

    export type PageItem = PageBaseItem | PageItemNative | PageBaseCustomItem;

    /**
     * Base configuration for page menus.
     * Controls scroll behavior, filtering and presentation mode.
     */
    type PageMenuBaseConfig = {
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
        filterType?: 'true' | 'false' | number;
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
                  scrollPresentation?: 'auto';

                  /**
                   * Interval (in seconds) to automatically advance to the next page.
                   * Always required in `"auto"` mode.
                   * Defaults to `15` seconds if not specified.
                   */
                  scrollAutoTiming?: number;
              }
        );
    export type PageMediaItem = {
        /**
         * The media dp to use, most a folder, device or channel. Not a state.
         * - squeezeboxrpc: `squeezeboxrpc.0.Players.<name>`
         */
        id: string;
        name?: string;
        /**
         * Automatic headline while `name` is empty.
         * - `"title"`: song title, without title service and device (default)
         * - `"device"`: always the name of the active device
         */
        headlineMode?: 'title' | 'device';
        mediaDevice?: string; //???
        colorMediaIcon?: RGB;
        colorMediaArtist?: RGB;
        colorMediaTitle?: RGB;
        speakerList?: string[];
        /**
         * Only alexa2. Default true: when the Echo is switched in the speaker list while music plays, the music is
         * moved to the new Echo. false = the playing music is not moved, only the panel switches to the new Echo.
         * Start value of the item activateDefaultItems.moveMusic, which switches it on the panel.
         */
        speakerMoveMusic?: boolean;
        /**
         * Optional list of predefined volume presets.
         * Each entry must be a string formatted as "name?value",
         * e.g. ["quiet?5", "loud?95"].
         *
         * - `name`: Label shown in the UI.
         * - `value`: Volume level (as stringified number).
         *  Notes:
         * - The effective volume will be clamped to `minValue` and `maxValue`.
         *   For example, with minValue = 40 and maxValue = 60,
         *   "loud?100" will result in volume = 60.
         */
        volumePresets?: string[];
        /**
         * List of favorite playlists (whitelist).
         * - If present and non-empty, only the playlists in this list are shown.
         * - If empty or undefined, all available playlists are shown.
         */
        favoriteList?: string[];

        /**
         * List of available playlists.
         * - Alexa & Spotify: contains the playlists provided by the adapter.
         * - Sonos: contains user-defined playlists, since Sonos playlists cannot be read by the adapter.
         * - Squeezebox: read from the LMS, the list here is a whitelist (empty = all).
         */
        playList?: string[];
        equalizerList?: string[];

        repeatList?: string[];
        globalTracklist?: string[];

        /* Volume */
        minValue?: number;
        /* Volume */
        maxValue?: number;
        /** detailed configuration */
        itemsColorOn?: {
            trackList?: RGB;
            speakerList?: RGB;
            repeat?: RGB;
            equalizer?: RGB;
            playList?: RGB;
            online?: RGB;
            reminder?: RGB;
            crossfade?: RGB;
            favoriteList?: RGB;
            clock?: RGB;
            volumePresets?: RGB;
            /** alexa2 only, see activateDefaultItems */
            timer?: RGB;
            /** alexa2 only, see activateDefaultItems */
            moveMusic?: RGB;
        };
        itemsColorOff?: {
            trackList?: RGB;
            speakerList?: RGB;
            repeat?: RGB;
            equalizer?: RGB;
            playList?: RGB;
            online?: RGB;
            reminder?: RGB;
            crossfade?: RGB;
            favoriteList?: RGB;
            clock?: RGB;
            volumePresets?: RGB;
            /** alexa2 only, see activateDefaultItems */
            moveMusic?: RGB;
        };
        deactivateDefaultItems?: {
            trackList?: boolean;
            speakerList?: boolean;
            repeat?: boolean;
            equalizer?: boolean;
            playList?: boolean;
            online?: boolean;
            reminder?: boolean;
            clock?: boolean;
            favoriteList?: boolean;
            crossfade?: boolean;
        };
        /**
         * order of the standard items in the bar, names as in deactivateDefaultItems / activateDefaultItems
         * (e.g. ['clock', 'speakerList']); unknown and repeated names are ignored, missing items follow in the
         * order of the backend. Own page items stay behind the standard items.
         */
        itemsOrder?: string[];
        /** standard items that are only added when switched on here */
        activateDefaultItems?: {
            /**
             * alexa2: timer item (popupTimer) of the Echo device the page currently controls - follows a change
             * through the speaker list
             */
            timer?: boolean;
            /**
             * alexa2: switch on the panel whether the music moves along when the speaker is changed in the speaker
             * list. Starts with speakerMoveMusic and keeps the switched value until the adapter restarts.
             */
            moveMusic?: boolean;
        };
    };

    export type PageThermo2PageItems = {
        heatCycleIndex?: number;
    } & PageBaseItem;

    export type PageThermoItem = {
        popupThermoMode1?: string[];
        popupThermoMode2?: string[];
        popupThermoMode3?: string[];
        popUpThermoName?: string[];
        setThermoAlias?: string[];
        setThermoDestTemp2?: string;
    } & PageBaseItem;

    export type PageThermo2Item = (
        | {
              thermoId1: string;
              thermoId2?: string;
              modeId?: string;
              set: string;
          }
        | {
              id: string;
              name2?: string;
          }
    ) & {
        icon?: AllIcons | '';
        icon2?: AllIcons | '';

        iconHeatCycle?: AllIcons | '';
        iconHeatCycleOnColor?: RGB;
        iconHeatCycleOffColor?: RGB;

        iconHeatCycle2?: AllIcons | '';
        iconHeatCycleOnColor2?: RGB;
        iconHeatCycleOffColor2?: RGB;

        name?: string;
        minValue?: number;
        maxValue?: number;
        stepValue?: number;
        /**
         * The unit of the 2. line. can string, icon or state
         */
        power: string;
        unit: string;
        onColor?: RGB;
        unit2?: string;
        onColor2?: RGB;
        modeList?: string[];
    };

    // mean string start with getState(' and end with ').val
    type getStateID = string;
    export type PageItemNative = {
        /**
         * Native configuration no validation
         */
        native: any;
        /** cardThermo2: heat circuit of the item (0-based), undefined = every circuit - wins over `native.filter` */
        filter?: number;
    } & ({ navigate: boolean; targetPage: string } | { navigate?: undefined; targetPage?: undefined });

    export type PageBaseCustomItem = {
        type: 'custom';
        id: string;
        /** see {@link PageBaseItemSimple.itemId} */
        itemId?: string;
        navigate?: boolean | null | undefined;
        targetPage?: string | null | undefined;
        targetPageLongPress?: string | null | undefined;
        longPress?: string | undefined;
        icon?: string;
        icon2?: string;
        fontSize?: 0 | 1 | 2 | 3 | 4 | 5;
        name?: string;
        onColor?: RGB | string;
        offColor?: RGB | string;
        /** panel model `knob` only: second color of the icon, bottom to top (admin `trueColor2` / `falseColor2`) */
        onColor2?: RGB;
        offColor2?: RGB;
        colorScale?: IconScaleElement;
        buttonText?: string;
        /** cardThermo2: heat circuit of the item (0-based), undefined = every circuit */
        filter?: number;
    };

    export type PageBaseItem = (
        | {
              navigate: true;
              targetPage: string;
              /**
               * The data point with the data to be used.
               */
              id?: string | null;
          }
        | {
              /**
               * The data point with the data to be used.
               */
              id: string;
              navigate?: false | null | undefined;
              targetPage?: string | null | undefined;
          }
    ) & {
        type?: undefined | null;
        uniqueName?: string;
        role?: string;
        /**
         * The icon that is used in the standard case or if ID is true
         */
        icon?: AllIcons;
        /**
         * The icon that is used when id is false
         */
        icon2?: AllIcons;
        /**
         * Used with blinds for partially open.
         */
        icon3?: AllIcons;
        /**
         * The color that is used in the standard case or if ID is true
         */
        onColor?: RGB;
        /**
         * The color that is used when id is false
         */
        shutterIcons?: [shutterIcons?, shutterIcons?, shutterIcons?] | null;
        colorScale?: IconScaleElement;
        offColor?: RGB;
        /** panel model `knob` only: second color of the icon, bottom to top (admin `trueColor2` / `falseColor2`) */
        onColor2?: RGB;
        offColor2?: RGB;

        /**
         * Wird vom Skript verwendet um zu entscheiden welches Popup verwendet wird.
         * Adapter verwendet immer die neuen Popups außer wenn beim popupShutter tilt vorhanden ist
         * dann wird das alte verwendet!
         *
         * @deprecated unused in adapter
         */
        popupVersion?: number;
        shutterType?: string;
        sliderItems?: [sliderItems?, sliderItems?, sliderItems?] | null;
        filter?: number;
        enabled?: boolean | string;
        // erstmal für media mit id keine erstellung einer mediaCard - nur schalten
        asControl?: boolean;
        /* role 'button' only */
        confirm?: string | { text?: string; icon?: string; color?: RGB | { r: number; g: number; b: number } | string };
    } & PageBaseItemSimple;

    type PageBaseItemSimple = {
        useColor?: boolean;
        targetPageLongPress?: string;
        longPress?: string;
        interpolateColor?: boolean;
        minValueBrightness?: number;
        maxValueBrightness?: number;
        minValueColorTemp?: number;
        maxValueColorTemp?: number;
        minValueLevel?: number;
        maxValueLevel?: number;
        minValueTilt?: number;
        maxValueTilt?: number;
        minValue?: number;
        maxValue?: number;
        stepValue?: number;
        prefixName?: string;
        suffixName?: string;
        prefixValue?: string;
        suffixValue?: string;
        name?: string;
        secondRow?: string;
        buttonText?: string;
        buttonTextOff?: string;
        unit?: string;
        colormode?: string;
        modeList?: string[];
        hidePassword?: boolean;
        autoCreateALias?: boolean;
        yAxis?: string;
        yAxisTicks?: number[] | string;
        xAxisDecorationId?: string;
        useValue?: boolean;
        monobutton?: boolean;
        inSel_ChoiceState?: boolean; //deprecated
        inSel_Alias?: string;
        iconArray?: string[];
        customIcons?: any[];
        fontSize?: 0 | 1 | 2 | 3 | 4 | 5;
        actionStringArray?: string[];
        alwaysOnDisplay?: boolean;
        useValueConditions?: string | null | undefined;
        /** role level.timer: use the timer of the screensaver of this panel (clockTimer) instead of own states */
        useScreensaverTimer?: boolean;
        /**
         * timer of an Echo device of the alexa2 adapter instead of the states of a channel (src/lib/classes/alexa-timer.ts):
         * `instance` e.g. `alexa2.0`, `serial` the serial number below `Echo-Devices`; `id` stays empty then.
         * `show: 'alarm'` shows an alarm instead (`alarmId` = uuid of a fixed alarm, without it the next active one)
         */
        alexaTimer?: { instance: string; serial: string; show?: 'timer' | 'alarm'; alarmId?: string };
        /**
         * list item (with {@link list}): ids of the room enums (`enum.rooms.*`) whose members the list searches;
         * missing / empty = no room restriction (every state with a matching role), all rooms = `list.allRooms`
         */
        enums?: string[];
        /**
         * list item of room enums (`EnumListConfig` of src/lib/types/enumList.ts): one read only item per matching state, named after its device, of the members of
         * {@link enums}, created at the start of the adapter; `id` stays empty. Icon, colors and colorScale of the
         * item apply to number / boolean lists.
         */
        list?: {
            kind: 'battery' | 'number' | 'boolean';
            roles?: string[];
            sort?: 'asc' | 'desc';
            minValue?: number;
            maxValue?: number;
            maxItems?: number;
            /** only states whose id matches, `*` = any characters (e.g. `alias.0.*`), empty = all */
            pathFilter?: string;
            /** true = the members of all room enums (`enums` is ignored then) */
            allRooms?: boolean;
        };
        /** id of this item, unique in the instance: the screensaver can use it as the source of its timer (clockTimer.itemId) */
        itemId?: string;
    };
    type sliderItems = {
        heading: string;
        icon1?: string;
        icon2?: string;
        minValue?: number;
        maxValue?: number;
        stepValue?: number;
        zeroValue?: boolean;
        id?: string; // writeable overwrite actual and set
    };
    type shutterIcons = {
        id: string;
        icon: string;
        icon2?: string;
        iconOnColor?: RGB;
        iconOffColor?: RGB;
        buttonType: string;
    };

    export type DimMode = {
        dimmodeOn: boolean | undefined;
        brightnessDay: number | undefined;
        brightnessNight: number | undefined;
        timeDay: string | undefined;
        timeNight: string | undefined;
    };

    export type globalPagesConfig = {
        version: string;
        type: 'globalConfig';
        subPages: PageType[];
        nativePageItems?: any[];
        navigation?: NavigationItemConfig[];
        maxNavigationAdjustRuns?: number;
    };

    export type Config = {
        version: string;
        panelName?: string;
        scriptName: string;
        /**
         * The topic to receive and send messages to the panel.
         */
        panelTopic: string;
        /**
         * The weather adapter and instance to use.
         * example: accuweather.0
         * supported: accuweather
         */
        weatherEntity: string;
        /**
         * Steuert, welche Standard-Wetter-Items automatisch hinzugefügt werden.
         * - `true`  → alle Items hinzufügen
         * - Objekt  → nur die explizit auf `true` gesetzten Items hinzufügen
         * - `undefined` → keine Items hinzufügen
         */
        weatherAddDefaultItems?: WeatherAddDefaultItemsJson | boolean;
        /**
         * NSKnob only: the item on top of the ring (at most one), where the screensaver rests. A press on it always leaves
         * the screensaver. Without it a clock stands there.
         */
        mainIconScreensaverEntity?: ScreenSaverElement[];
        favoritScreensaverEntity: ScreenSaverElement[];
        alternateScreensaverEntity: ScreenSaverElement[];
        leftScreensaverEntity: ScreenSaverElementWithUndefined[];
        bottomScreensaverEntity: (ScreenSaverElementWithUndefined | ScreenSaverWeatherElement)[];
        indicatorScreensaverEntity: ScreenSaverElementWithUndefined[];
        mrIcon1ScreensaverEntity: ScreenSaverMRElement;
        mrIcon2ScreensaverEntity: ScreenSaverMRElement;
        notifyScreensaverEntity?: ScreenSaverNotifyElement[];
        defaultOnColor: RGB;
        defaultOffColor: RGB;
        defaultBackgroundColor: RGB;
        pages: PageType[];
        subPages: PageType[];
        /* Represents the configuration for a button function.
         * This type can be one of the following modes:
         * - 'page': Navigates to a specified page.
         * - 'toggle': Toggles the state of a datapoint.
         * - 'push': Triggers a button datapoint with a true value.
         * - null: Represents no configuration.
         */
        buttonLeft: ConfigButtonFunction;
        /**
         * Represents the configuration for a button function.
         * This type can be one of the following modes:
         * - 'page': Navigates to a specified page.
         * - 'toggle': Toggles the state of a datapoint.
         * - 'push': Triggers a button datapoint with a true value.
         * - null: Represents no configuration.
         */
        buttonRight: ConfigButtonFunction;
        nativePageItems?: any[];
        navigation?: NavigationItemConfig[];
        advancedOptions?: {
            screensaverSwipe?: boolean;
            extraConfigLogging?: boolean;
        };
    };

    export type ScreenSaverElementWithUndefined = null | undefined | ScreenSaverElement;
    /**
     * admin only, bottom list: a default weather item at its place in the list (the admin item with `weather`) -
     * the weather instance that applies gives template and data points, an item the adapter does not offer is left
     * out (the other items move up). `weatherAddDefaultItems` appends the same items behind the list instead.
     */
    export type ScreenSaverWeatherElement = {
        type: 'weather';
        weatherItem: keyof WeatherAddDefaultItemsJson;
        /** index of the item in the bottom list of the admin entry, for the links of getStateUsages */
        adminIndex?: number;
    };
    /** what an element does when tapped - indicator place only, the first of button, switch, cycle and page counts */
    export type ScreenSaverIndicatorAction = {
        ScreensaverEntityNaviToPage?: string | null;
        ScreensaverEntityButton?: string | null;
        ScreensaverEntitySwitch?: string | null;
        /** state that gets the next value of ScreensaverEntityCycleValues on each tap */
        ScreensaverEntityCycle?: string | null;
        /** values of ScreensaverEntityCycle in the order they are written, after the last one the first follows */
        ScreensaverEntityCycleValues?: (string | number | boolean)[] | null;
    };
    /**
     * what an element does when held (TFT 6.0.9+) - indicator place only, the first of button, switch, page, popup and
     * trigger counts.
     * Without one a long press acts like a tap.
     */
    export type ScreenSaverIndicatorLongPress = {
        /** page opened on a long press */
        ScreensaverEntityLongPressNaviToPage?: string | null;
        /** state set to true on a long press */
        ScreensaverEntityLongPressButton?: string | null;
        /** state toggled on a long press */
        ScreensaverEntityLongPressSwitch?: string | null;
        /**
         * true: a long press opens the popup of the channel / device of the element (script element:
         * ScreensaverEntity, template element: dpInit): the object itself when it is a channel / device, else the
         * one above the state - built like a page item of that channel; only a light,
         * shutter, fan, selection or timer has one. Counts after button, switch and page.
         */
        ScreensaverEntityLongPressPopup?: boolean | null;
        /**
         * true: a long press only writes `buttons.indicatorLong-N` and does nothing else (from TFT 6.2.0 on the
         * indicator knows a long press only with one of these fields). Counts after button, switch, page and popup.
         */
        ScreensaverEntityLongPressTrigger?: boolean | null;
    };
    export type ScreenSaverElement = {
        type: ScreenSaverType;
        /** admin only: index of the item in its area of the screensaver entry, for the links of getStateUsages */
        adminIndex?: number;
        /**
         * indicator and bottom only, set by the admin (`pinned` of the item): the item keeps its place in the list
         * `indicatorScreensaverEntity` / `bottomScreensaverEntity` (empty places included). Hidden it leaves the
         * slot empty, the other items skip the slot.
         */
        ScreensaverEntityPinned?: boolean;
        /**
         * indicator only: the icon moves up and the value is shown as text below it - formatted like the value of a
         * bottom item (unit, decimal places, on / off text of a boolean). Only the screensaver `tiles` (HMI page
         * screensaver5) shows it, on eu / us-l the indicators of the top row (1-5), on us-p all of them.
         * A non-empty ScreensaverEntityText of a script element is shown instead of the value: a text, or the id of
         * a state whose value is shown with the unit of its object (at most 14 bytes).
         */
        ScreensaverEntityShowText?: boolean;
        /** panel model `knob` only: second color of the icon, bottom to top (admin `colorOn2` / `colorOff2`) */
        ScreensaverEntityOnColor2?: RGB;
        ScreensaverEntityOffColor2?: RGB;
        /**
         * panel model `knob` only, main icon (`mainIconScreensaverEntity`): `set` = the adapter writes the value the
         * knob was turned to into the state of the element (admin `knobRotate`), else the knob only reports the steps in
         * `buttons.rotate`
         */
        ScreensaverEntityKnobRotate?: 'state' | 'set';
    } & (
        | ({
              type: 'script';
              ScreensaverEntity: string;
              ScreensaverEntityText: string;
              /**
               * Value wird mit diesem Factor multipliziert.
               */
              ScreensaverEntityFactor?: number;
              ScreensaverEntityDecimalPlaces?: number;
              ScreensaverEntityDateFormat?: Intl.DateTimeFormatOptions;
              ScreensaverEntityIconOn?: string | null;
              ScreensaverEntityIconOff?: string | null;
              ScreensaverEntityUnitText?: string;
              ScreensaverEntityIconColor?: RGB | IconScaleElement | string;
              ScreensaverEntityOnColor?: RGB;
              ScreensaverEntityOffColor?: RGB;
              ScreensaverEntityOnText?: string | null;
              ScreensaverEntityOffText?: string | null;
              ScreensaverEntityNaviToPage?: string | null;
              ScreensaverEntityButton?: string | null;
              ScreensaverEntitySwitch?: string | null;
              ScreensaverEntityCycle?: string | null;
              ScreensaverEntityCycleValues?: (string | number | boolean)[] | null;
              /**
               * To show different icons for different values in the screensaver
               * 
               * Value is the threshold for the icon. Lower values are first.
               * Example:
               * [
                    {icon: 'sun-thermometer', value:40},
                    {icon: 'sun-thermometer-outline', value: 35},
                    {icon: 'thermometer-high', value: 30},
                    {icon: 'thermometer', value: 25},
                    {icon: 'thermometer-low', value: 15},
                    {icon: 'snowflake-alert', value: 2},
                    {icon: 'snowflake-thermometer', value: -2},
                    {icon: 'snowflake', value: -10},
                    ]
               */
              ScreensaverEntityIconSelect?: { icon: string; value: number }[] | null;
          } & {
              /**
               * Optional state ID that controls whether the ScreensaverEntity is visible.
               *
               * - The state must exist, otherwise the configuration is rejected.
               * - Without `ScreensaverEntityVisibleCondition` the value of this state is used directly
               *   (truthy → shown, falsy → hidden).
               * - With `ScreensaverEntityVisibleCondition` the condition is evaluated against the value
               *   of **this** state (`val` = value of `ScreensaverEntityEnabled`, not of `ScreensaverEntity`).
               *
               * Example: show the free space in GB only when the raid usage is above 98 %,
               * otherwise show the usage in % (second entity with the inverted condition):
               * ```ts
               * {
               *     type: 'script',
               *     ScreensaverEntityEnabled: '0_userdata.0.ZFS.pve4.ubs-raid1', // usage in %
               *     ScreensaverEntityVisibleCondition: "!isNaN(val) && val > 98",
               *     ScreensaverEntity: '0_userdata.0.ZFS.pve4.ubs-raid1_frei_gb', // displayed value
               *     ScreensaverEntityUnitText: 'GB',
               * },
               * {
               *     type: 'script',
               *     ScreensaverEntityVisibleCondition: "!(!isNaN(val) && val > 98)",
               *     ScreensaverEntity: '0_userdata.0.ZFS.pve4.ubs-raid1', // val = this state
               *     ScreensaverEntityUnitText: '%',
               * },
               * ```
               */
              ScreensaverEntityEnabled?: string;
              /**
               * Optional condition that determines whether a ScreensaverEntity should be visible.
               *
               * - If `undefined`, the entity is always shown (`true`) — or, if `ScreensaverEntityEnabled`
               *   is set, its state value decides.
               * - If provided, the adapter prepends `return` to the string and evaluates it.
               *   `val` is the value of `ScreensaverEntityEnabled` if set, otherwise of `ScreensaverEntity`.
               *   The result must be a boolean:
               *   - `true` → the entity is shown.
               *   - `false` → the entity is hidden.
               *
               * Example:
               * ```ts
               * ScreensaverEntityVisibleCondition: "val.length > 0 && val !== 'OFF'"
               * ```
               */
              ScreensaverEntityVisibleCondition?: string;
              ScreensaverEntityFillIfBelowMin?: boolean;
              /**
               * font id of the icon field (1, 3 or 4 - the fonts with the icon glyphs), sent as suffix `¬<id>` of
               * the icon. Only the screensaver `tiles` (HMI page screensaver5) reads it, place indicator.
               */
              ScreensaverEntityIconTextSize?: number;
          } & ScreenSaverIndicatorLongPress)
        | { type: 'native'; native: any }
        | ({
              type: 'template';
              template: string;
              dpInit: string;
              enabled?: string;
              visibleCondition?: string;
              /** options of the template, its `read` functions get them as `options` */
              readOptions?: Record<string, string | number>;
              /** font id of the icon field, see the script element */
              ScreensaverEntityIconTextSize?: number;
              modeScr: 'left' | 'bottom' | 'indicator' | 'favorit' | 'mainIcon' | 'alternate';
          } & ScreenSaverIndicatorAction &
              ScreenSaverIndicatorLongPress &
              ({ enabled: string; visibleCondition?: string } | { enabled?: string }))
    );

    export type ScreenSaverNotifyElement = { type: ScreenSaverType } & (
        | ({
              type: 'script';
              /**
               * Lower number = higher priority
               */
              Priority: number;
              Headline: string;
              HeadlinePrefix?: string;
              HeadlineUnit?: string;
              Text: string;
              TextSuffix?: string;
              TextPrefix?: string;
              HeadlineIcon?: string | null;
              isDismissiblePerEvent?: boolean;
              dismissibleIDGlobal?: string;
              buzzer?: boolean | string;
              /** second background colour `#rrggbb`: the background blinks (TFT 6.2.0+, web panel) */
              BackgroundBlink?: string;
          } & (
              | {
                    Enabled?: string | null | string[];
                }
              | {
                    /**
                     *  Condition that determines whether a Notify should be visible.
                     *
                     * - If `undefined`, the entity is always shown (`true`).
                     * - If provided, the adapter prepends `return` to the string and evaluates it.
                     *   The result must be a boolean:
                     *   - `true` → the entity is shown.
                     *   - `false` → the entity is hidden.
                     *
                     * Example:
                     * ```ts
                     * VisibleCondition: "val.length > 0 && val !== 'OFF'"
                     * ```
                     */
                    Enabled: string | string[];
                    VisibleCondition?: string;
                }
          ))
        | { type: 'native'; native: any }
        | {
              type: 'template';
              template: string;
              dpInit: string;
              modeScr: 'notify';
          }
    );

    export type WeatherAddDefaultItemsJson = {
        sunriseSet?: boolean; // Sunrise/Sunset
        forecastToday?: boolean; // Forecast today (pirate-weather, brightsky) - not part of `true`, only when set
        forecastDay1?: boolean; // Forecast Day 1
        forecastDay2?: boolean; // Forecast Day 2
        forecastDay3?: boolean; // Forecast Day 3
        forecastDay4?: boolean; // Forecast Day 4
        forecastDay5?: boolean; // Forecast Day 5
        forecastDay6?: boolean; // Forecast Day 6 (falls vom Adapter unterstützt)
        windSpeed?: boolean; // Windgeschwindigkeit
        windGust?: boolean; // Böen
        windDirection?: boolean; // Windrichtung
        uvIndex?: boolean; // UV-Index (falls vom Adapter unterstützt)
        solar?: boolean; // Solarstrahlung (falls vom Adapter unterstützt)
    };

    export type ScreenSaverMRElement = { type: ScreenSaverType } & (
        | {
              type: 'script';
              ScreensaverEntity: string | null;
              ScreensaverEntityIconOn: string | null;
              ScreensaverEntityIconSelect?: { [key: string]: string } | null | undefined;
              ScreensaverEntityIconOff: string | null;
              ScreensaverEntityValue: string | null;
              ScreensaverEntityValueDecimalPlace: number | null;
              ScreensaverEntityValueUnit: string | null;
              ScreensaverEntityOnColor: RGB;
              ScreensaverEntityOffColor: RGB;
          }
        | { type: 'native'; native: any }
        | {
              type: 'template';
              template: string;
              dpInit: string;
              modeScr: 'bottom';
          }
    );

    type ScreenSaverType = 'template' | 'script' | 'native';
    export type IconScaleElement = IconColorElement | IconSelectElement;

    export type IconSelectElement = {
        valIcon_min: number;
        valIcon_max: number;
        valIcon_best?: number;
    };
    export type IconColorElement = {
        val_min: number;
        val_max: number;
        val_best?: number;
        /**
         * Optional best-color (nur wirksam, wenn `val_best` gesetzt ist).
         * `{red, green, blue}` wie die anderen Farben des Skripts; `{r, g, b}` (Form des Admins) wird ebenfalls angenommen.
         */
        color_best?: RGB | { r: number; g: number; b: number };
        /**
         * Color scale mode. Default is 'mixed'.
         * - 'mixed': interpolate linearly between two RGB colors.
         * - 'cie': interpolate using CIE color table.
         * - 'hue': interpolate via hue/saturation/brightness.
         * - 'triGrad': three-color gradient red→yellow→green, ignores custom colors.
         * - 'triGradAnchor': like triGrad but anchors yellow to val_best.
         * - 'quadriGrad': four-color gradient red→yellow→green→blue, ignores custom colors.
         * - 'quadriGradAnchor': like quadriGrad but anchors green to val_best.
         */
        mode?: 'mixed' | 'hue' | 'cie' | 'triGrad' | 'triGradAnchor' | 'quadriGrad' | 'quadriGradAnchor';
        /**
         * Apply logarithmic scaling. Use 'max' or 'min'.
         * Undefined = linear scaling.
         */
        log10?: 'max' | 'min';
    };
    /** we need this to have a nice order when using switch() */
    export type adapterPlayerInstanceType =
        | 'alexa2.0.'
        | 'alexa2.1.'
        | 'alexa2.2.'
        | 'alexa2.3.'
        | 'alexa2.4.'
        | 'alexa2.5.'
        | 'alexa2.6.'
        | 'alexa2.7.'
        | 'alexa2.8.'
        | 'alexa2.9.'
        | 'sonos.0.'
        | 'sonos.1.'
        | 'sonos.2.'
        | 'sonos.3.'
        | 'sonos.4.'
        | 'sonos.5.'
        | 'sonos.6.'
        | 'sonos.7.'
        | 'sonos.8.'
        | 'sonos.9.'
        | 'spotify-premium.0.'
        | 'spotify-premium.1.'
        | 'spotify-premium.2.'
        | 'spotify-premium.3.'
        | 'spotify-premium.4.'
        | 'spotify-premium.5.'
        | 'spotify-premium.6.'
        | 'spotify-premium.7.'
        | 'spotify-premium.8.'
        | 'spotify-premium.9.'
        | 'volumio.0.'
        | 'volumio.1.'
        | 'volumio.2.'
        | 'volumio.3.'
        | 'volumio.4.'
        | 'volumio.5.'
        | 'volumio.6.'
        | 'volumio.7.'
        | 'volumio.8.'
        | 'volumio.9.'
        | 'squeezeboxrpc.0.'
        | 'squeezeboxrpc.1.'
        | 'squeezeboxrpc.2.'
        | 'squeezeboxrpc.3.'
        | 'squeezeboxrpc.4.'
        | 'squeezeboxrpc.5.'
        | 'squeezeboxrpc.6.'
        | 'squeezeboxrpc.7.'
        | 'squeezeboxrpc.8.'
        | 'squeezeboxrpc.9.'
        | 'bosesoundtouch.0.'
        | 'bosesoundtouch.1.'
        | 'bosesoundtouch.2.'
        | 'bosesoundtouch.3.'
        | 'bosesoundtouch.4.'
        | 'bosesoundtouch.5.'
        | 'bosesoundtouch.6.'
        | 'bosesoundtouch.7.'
        | 'bosesoundtouch.8.'
        | 'bosesoundtouch.9.';

    export type PlayerType = _PlayerTypeWithMediaDevice | _PlayerTypeWithOutMediaDevice;

    export type _PlayerTypeWithOutMediaDevice = 'spotify-premium' | 'volumio' | 'bosesoundtouch';
    export type _PlayerTypeWithMediaDevice = 'alexa2' | 'sonos' | 'squeezeboxrpc';

    export type notSortedPlayerType =
        | `${PlayerType}.0.`
        | `${PlayerType}.1.`
        | `${PlayerType}.2.`
        | `${PlayerType}.3.`
        | `${PlayerType}.4.`
        | `${PlayerType}.5.`
        | `${PlayerType}.6.`
        | `${PlayerType}.7.`
        | `${PlayerType}.8.`
        | `${PlayerType}.9.`;

    export type mediaOptional =
        | 'seek'
        | 'crossfade'
        | 'speakerlist'
        | 'playlist'
        | 'tracklist'
        | 'equalizer'
        | 'repeat'
        | 'favorites';
}
