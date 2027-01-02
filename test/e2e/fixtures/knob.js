'use strict';

/**
 * Pages and screensaver of the two knob panels (scenario 11): a NSKnob and its browser twin, both with the model `knob`.
 * Only these two panels show them, the panels of the other scenarios keep their configuration.
 */

const KNOB = {
    name: 'E2E Knob',
    topic: 'e2e/knob',
    mac: 'A0:B7:A5:E2:E0:0B',
    id: 'A0_B7_A5_E2_E0_0B',
    model: 'knob',
};

const KNOB_WEB = {
    name: 'E2E Knob Web',
    topic: 'e2e/knobweb',
    id: 'web_e2e0000000b1',
    model: 'knob',
};

/** a NSKnob with the analog clock as screensaver: its main icon is a number the adapter sets when the knob is turned */
const KNOB_CLOCK = {
    name: 'E2E Knob Clock',
    topic: 'e2e/knobclock',
    mac: 'A0:B7:A5:E2:E0:0D',
    id: 'A0_B7_A5_E2_E0_0D',
    model: 'knob',
};

/** its browser twin, with a switch as main icon */
const KNOB_CLOCK_WEB = {
    name: 'E2E Knob Clock Web',
    topic: 'e2e/knobclockweb',
    id: 'web_e2e0000000d1',
    model: 'knob',
};

const HEADLINES = {
    main: 'Knob Main',
    many: 'Knob Many',
    thermo: 'Knob Thermo',
    popups: 'Knob Popups',
    clock: 'Knob Clock',
    list: 'Knob List',
    ellipse: 'Knob Ellipse',
    bars: 'Knob Bars',
    line: 'Knob Line',
    pie: 'Knob Pie',
    door: 'Knob Door',
    alarm: 'Knob Alarm',
    qr: 'Knob QR',
    qrSwitch: 'Knob Guest',
    /** start value of the state that is the headline of its page */
    fromState: 'Knob 1 W',
};
/** the lamp as a page */
const LAMP = { page: 'knob_lamp', title: 'Knob Lamp' };

/**
 * The media page: a player of an instance `spotify-premium.0` that does not run - only its objects and states exist
 * (fixtures/config.js). Reached with `cmd.goToNavigationPoint`, no other page leads to it.
 */
const MEDIA = {
    page: 'knob_media',
    instance: 'spotify-premium.0',
    /** name of the instance object, the headline of the page on a knob */
    name: 'E2E Player',
    title: 'A very long title of a song that no display of a NSPanel could show in one line',
    artist: 'The E2E Band',
    album: 'Snapshots',
    durationMs: 245_000,
    progressMs: 61_000,
    volume: 35,
};
/**
 * The volume presets of the media page: a place with a selection list in its toolbar, the list too long for one
 * message. Every preset has a volume of its own, so the tests see which entry was taken.
 */
const PRESETS = Array.from({ length: 30 }, (_, i) => ({
    name: `Lautstaerke fuer das Wohnzimmer Nummer ${i + 1}`,
    value: 5 + i * 3,
}));
/** states of the player below `<instance>.player.` with their start values */
const MEDIA_STATES = {
    trackName: MEDIA.title,
    artistName: MEDIA.artist,
    album: MEDIA.album,
    albumImageUrl: '',
    durationMs: MEDIA.durationMs,
    progressMs: MEDIA.progressMs,
    progressPercentage: 25,
    volume: MEDIA.volume,
    isPlaying: false,
    shuffle: 'off',
    repeat: 'off',
    play: false,
    pause: false,
    skipPlus: false,
    skipMinus: false,
};
const mediaState = name => `${MEDIA.instance}.player.${name}`;

/** address of the ioBroker for the knobs (TEST-NET-1, nothing connects to it) */
const HOST = '192.0.2.1';

/** more items than one page has, with names too long for one message */
const MANY = 25;
const manyName = i => `Verbraucher im Wohnzimmer Nummer ${i + 1}`;

/**
 * The two list pages (`cardEntities`): more entries than one message has places, all but one show the same socket.
 * The entry `own` lies in the second message and has a socket of its own.
 */
const LIST = {
    page: 'knob_list',
    ellipsePage: 'knob_ellipse',
    count: 30,
    own: 24,
    name: i => `Steckdose im Obergeschoss Nummer ${i + 1}`,
};

/**
 * The three chart pages: bars and line from a script data point (seven days, an open row), the bars from the middle to
 * the rim, and a pie of three slots with the same unit. Reached with `cmd.goToNavigationPoint`.
 */
const CHARTS = {
    bars: 'knob_bars',
    line: 'knob_line',
    pie: 'knob_pie',
    unit: 'kWh',
    ticks: ['0', '50', '100', '150'],
    barValues: '84^Mo^Montag~79^Di~91^Mi~126^Do~88^Fr~142^Sa~110^So',
    lineValues: '0^Mo+10^Di+20^Mi+30^Do+40^Fr+50^Sa+60^So~0:84~10:79~20:91~30:126~40:88~50:142~60:110',
    slices: [
        { name: 'Heizung', value: 4.2, color: '#e76624' },
        { name: 'Auto', value: 3.1, color: '#338ced' },
        { name: 'Haushalt', value: 2.6, color: '#d28e05' },
    ],
    /** the sum of the slices as the knob gets it in field 16 */
    sum: '9,90 kWh',
};

/**
 * The two pages of `cardAlarm`: a door with a code and without a target, an alarm system without a code. Reached with
 * `cmd.goToNavigationPoint`.
 */
const ALARM = { door: 'knob_door', alarm: 'knob_alarm', pin: 1234, arm: 'Away', disarm: 'Off' };

/** The two QR pages: a wifi with its password, one with a switch. Reached with `cmd.goToNavigationPoint`. */
const QR = { wifi: 'knob_qr', guest: 'knob_guest', ssid: 'Guest Net', password: 'abc 1l0O-xyz' };

/** The page with its headline from a state. Reached with `cmd.goToNavigationPoint`. */
const HEADLINE_PAGE = 'knob_headline';

const COLORS = { on: '#ff0000', on2: '#ffff00', off: '#0000ff', off2: '#00ffff' };

/**
 * @param {Record<string, string>} IDS state ids of fixtures/config.js
 * @param {(id: string, name: string) => object} item admin page item
 * @returns {{ pages: object[], mediaPage: object, listPages: object[], chartPages: object[], alarmPages: object[], qrPages: object[], headlinePage: object, screensaver: object, clockScreensavers: object[] }}
 *   additions to the admin configuration
 */
function knobConfig(IDS, item) {
    const assign = navigation => [KNOB, KNOB_WEB].map(p => ({ topic: p.topic, navigation }));
    const pages = [
        {
            card: 'cardGrid',
            uniqueName: 'knob_main',
            headline: HEADLINES.main,
            isMainPage: true,
            pageItems: [
                item(IDS.light, 'Lamp'),
                {
                    ...item(IDS.socket, 'Two colors'),
                    trueColor: COLORS.on,
                    trueColor2: COLORS.on2,
                    falseColor: COLORS.off,
                    falseColor2: COLORS.off2,
                },
                item(IDS.blind, 'Blind'),
                { ...item(IDS.knobButton, 'Long press'), type: 'custom', longPress: IDS.knobLong },
            ],
            navigationAssignment: assign({ next: 'knob_many' }),
        },
        {
            card: 'cardGrid',
            uniqueName: 'knob_many',
            headline: HEADLINES.many,
            pageItems: Array.from({ length: MANY }, (_, i) => ({
                ...item(IDS.socket2, manyName(i)),
                falseColor: COLORS.off,
                falseColor2: COLORS.off2,
            })),
            navigationAssignment: assign({ prev: 'main', next: 'knob_thermo' }),
        },
        {
            card: 'cardThermo2',
            uniqueName: 'knob_thermo',
            headline: HEADLINES.thermo,
            sortOrder: 'H',
            thermoItems: [
                {
                    source: 'states',
                    channelId: '',
                    name: HEADLINES.thermo,
                    setState: IDS.knobTarget,
                    actualState: IDS.temperature,
                    humidityState: IDS.humidity,
                },
            ],
            pageItems: ['A', 'B', 'C'].map(name => item(IDS.socket, name)),
            navigationAssignment: assign({ prev: 'knob_many' }),
        },
        {
            // an item for every popup, two targets on the left
            card: 'cardGrid',
            uniqueName: 'knob_popups',
            headline: HEADLINES.popups,
            pageItems: [
                item(IDS.blind, 'Blind'),
                item(IDS.timer, 'Timer'),
                item(IDS.fan, 'Fan'),
                item(IDS.slider, 'Slider'),
                item(IDS.volume, 'Volume'),
                item(IDS.gate, 'Gate'),
                item(IDS.lock, 'Lock'),
                item(IDS.select, 'Select'),
                { ...item('', 'To lamp'), isNavigation: true, targetPage: LAMP.page },
            ],
            navigationAssignment: assign({ prev: 'knob_thermo', parent: 'main' }),
        },
        {
            card: 'popupPage',
            uniqueName: LAMP.page,
            headline: LAMP.title,
            pageItems: [item(IDS.light, 'Lamp')],
            // no links, like the admin stores it
            navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
        },
        {
            // the only page of the two knobs with the analog clock
            card: 'cardGrid',
            uniqueName: 'knob_clock',
            headline: HEADLINES.clock,
            isMainPage: true,
            pageItems: [item(IDS.light, 'Lamp')],
            navigationAssignment: [KNOB_CLOCK, KNOB_CLOCK_WEB].map(p => ({ topic: p.topic })),
        },
    ];
    /**
     * the media page, the last page of the whole configuration: a page in front of others would change the numbers in
     * the ids of their items. Without the clock in its toolbar, a snapshot would show the time of the run
     * (the list pages of the knobs follow it for the same reason)
     */
    const mediaPage = {
        card: 'cardMedia',
        uniqueName: MEDIA.page,
        mediaId: MEDIA.instance,
        // five places: without the track list the volume presets and the button for repeat both have one
        toolbar: { clock: { enabled: false }, trackList: { enabled: false } },
        volumePresets: PRESETS,
        pageItems: [],
        hidden: false,
        alwaysOn: 'none',
        navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
    };
    /** the same list as roller (the default) and as ellipse, neighbours of each other */
    const listItems = Array.from({ length: LIST.count }, (_, i) =>
        item(i === LIST.own ? IDS.knobListOwn : IDS.knobList, LIST.name(i)),
    );
    const listPages = [
        {
            card: 'cardEntities',
            uniqueName: LIST.page,
            headline: HEADLINES.list,
            pageItems: listItems,
            navigationAssignment: assign({ next: LIST.ellipsePage }),
        },
        {
            card: 'cardEntities',
            uniqueName: LIST.ellipsePage,
            headline: HEADLINES.ellipse,
            knobListEllipse: true,
            pageItems: listItems,
            navigationAssignment: assign({ prev: LIST.page }),
        },
    ];
    /** the chart pages, behind all other pages like the lists */
    const chart = (uniqueName, headline, selChartType, setStateForValues) => ({
        card: 'cardChart',
        uniqueName,
        headline,
        selChartType,
        selInstanceDataSource: 0,
        chartColor: '#FFC83C',
        txtLabelYAchse: CHARTS.unit,
        setStateForTicks: IDS.knobChartTicks,
        setStateForValues,
        hidden: false,
        alwaysOn: 'none',
        navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
    });
    const pieStates = [IDS.knobPieHeat, IDS.knobPieCar, IDS.knobPieHome];
    const chartPages = [
        { ...chart(CHARTS.bars, HEADLINES.bars, 'cardChart', IDS.knobChartBars), knobBarsOutward: true },
        chart(CHARTS.line, HEADLINES.line, 'cardLChart', IDS.knobChartLine),
        {
            card: 'cardPChart',
            uniqueName: CHARTS.pie,
            headline: HEADLINES.pie,
            legendMode: 3,
            decimals: 2,
            selInstanceDataSource: 0,
            slots: CHARTS.slices.map((slice, i) => ({
                name: slice.name,
                state: pieStates[i],
                unit: CHARTS.unit,
                color: slice.color,
            })),
            hidden: false,
            alwaysOn: 'none',
            navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
        },
    ];
    /** the pages of `cardAlarm`, behind all other pages like the lists */
    const alarm = (uniqueName, headline, alarmType, pin) => ({
        card: 'cardAlarm',
        uniqueName,
        headline,
        alarmType,
        pin,
        button1: alarmType === 'alarm' ? ALARM.arm : '',
        button2: '',
        button3: '',
        button4: '',
        button5: alarmType === 'alarm' ? ALARM.disarm : '',
        button6: '',
        button7: '',
        button8: '',
        approved: false,
        global: false,
        hidden: false,
        alwaysOn: 'none',
        navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
    });
    const alarmPages = [
        alarm(ALARM.door, HEADLINES.door, 'unlock', ALARM.pin),
        alarm(ALARM.alarm, HEADLINES.alarm, 'alarm', undefined),
    ];
    /** the pages of `cardQR`, behind all other pages like the lists */
    const qr = (uniqueName, headline, setState) => ({
        card: 'cardQR',
        uniqueName,
        headline,
        selType: 1,
        ssidUrlTel: QR.ssid,
        wlantype: 'WPA2',
        wlanhidden: false,
        qrPass: QR.password,
        pwdhidden: false,
        setState,
        hidden: false,
        alwaysOn: 'none',
        navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
    });
    const qrPages = [qr(QR.wifi, HEADLINES.qr, ''), qr(QR.guest, HEADLINES.qrSwitch, IDS.knobSwitch)];
    /** a page with its headline from a state, behind all other pages like the lists */
    const headlinePage = {
        card: 'cardGrid',
        uniqueName: HEADLINE_PAGE,
        headline: IDS.knobHeadline,
        pageItems: [item(IDS.knobList, 'Socket')],
        navigationAssignment: [KNOB, KNOB_WEB].map(p => ({ topic: p.topic })),
    };
    /** what the two clocks share: items at the rim are configured and never sent */
    const clock = {
        mode: 'tiles',
        favorit: { state: IDS.temperature, unit: '°C', decimals: 1, iconOn: 'weather-sunny', iconOff: 'weather-sunny' },
        left: [],
        bottom: [{ state: IDS.humidity, headline: 'Hum', unit: '%', decimals: 0 }],
        alternate: [],
        indicator: [{ state: IDS.socketSet, headline: 'Socket', iconOn: 'power', iconOff: 'power-off' }],
        weatherEntity: '',
        rotationTime: 0,
        notify: [],
    };
    const clockScreensavers = [
        {
            ...clock,
            name: 'knobclock',
            panels: [KNOB_CLOCK.topic],
            // empty at first: the weather picture
            knobImage: 'state',
            knobImageSource: IDS.knobPicture,
            mainIcon: {
                state: IDS.knobDim,
                headline: 'Dimmer',
                unit: '%',
                decimals: 0,
                iconOn: 'floor-lamp',
                iconOff: 'floor-lamp',
                colorOn: COLORS.on,
                knobRotate: 'set',
            },
        },
        {
            ...clock,
            name: 'knobclockweb',
            panels: [KNOB_CLOCK_WEB.topic],
            mainIcon: {
                state: IDS.knobSwitch,
                headline: 'Switch',
                iconOn: 'floor-lamp',
                iconOff: 'floor-lamp',
                colorOn: COLORS.on,
                colorOff: COLORS.off,
                textOn: 'on',
                textOff: 'off',
                knobRotate: 'set',
            },
        },
    ];
    const screensaver = {
        name: 'knob',
        // a knob shows `tiles` only, whatever is configured
        mode: 'standard',
        panels: [KNOB.topic, KNOB_WEB.topic],
        // empty at first: the weather picture
        knobImage: 'state',
        knobImageSource: IDS.knobPicture,
        favorit: { state: IDS.temperature, unit: '°C', decimals: 1, iconOn: 'weather-sunny', iconOff: 'weather-sunny' },
        mainIcon: {
            state: IDS.temperature,
            headline: 'Main icon',
            unit: '°C',
            decimals: 1,
            iconOn: 'home-thermometer',
            iconOff: 'home-thermometer',
            colorOn: COLORS.on,
            colorOn2: COLORS.on2,
        },
        left: [],
        bottom: [
            { state: IDS.humidity, headline: 'Hum', unit: '%', decimals: 0 },
            { state: IDS.power, headline: 'Pow', unit: 'W', decimals: 0 },
        ],
        alternate: [],
        indicator: [
            {
                state: IDS.socketSet,
                headline: 'Socket',
                iconOn: 'power',
                iconOff: 'power-off',
                colorOn: COLORS.on,
                colorOff: COLORS.off,
                colorOff2: COLORS.off2,
            },
            {
                state: IDS.power,
                headline: 'Power',
                unit: 'W',
                decimals: 0,
                iconOn: 'flash',
                longPress: { kind: 'button', state: IDS.knobLong },
            },
            {
                state: IDS.socket2Set,
                headline: 'Switch',
                iconOn: 'power',
                iconOff: 'power-off',
                textOn: 'on',
                textOff: 'off',
                action: { kind: 'switch', state: IDS.socket2Set },
            },
        ],
        weatherEntity: '',
        rotationTime: 0,
        notify: [],
    };
    return { pages, mediaPage, listPages, chartPages, alarmPages, qrPages, headlinePage, screensaver, clockScreensavers };
}

module.exports = {
    KNOB,
    KNOB_WEB,
    KNOB_CLOCK,
    KNOB_CLOCK_WEB,
    HEADLINES,
    LAMP,
    MEDIA,
    MEDIA_STATES,
    PRESETS,
    LIST,
    CHARTS,
    ALARM,
    QR,
    HEADLINE_PAGE,
    mediaState,
    HOST,
    MANY,
    manyName,
    COLORS,
    knobConfig,
};
