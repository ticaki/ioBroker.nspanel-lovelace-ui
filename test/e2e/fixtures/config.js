'use strict';

/**
 * Test configuration of the E2E run: the admin configuration of the instance (`system.adapter.<ns>.native`:
 * panel table, pages, screensaver, MQTT broker, web panel server) and the test states below `0_userdata.0.e2e`.
 * Both panels use no script (`noScript`) - everything comes from the admin configuration.
 */

const knob = require('./knob');
const popupPage = require('./popup-page');

const NSPANEL = {
    name: 'E2E NSPanel',
    topic: 'e2e/nspanel',
    mac: 'A0:B7:A5:E2:E0:01',
    /** the panel id of the admin table = cleaned MAC = name of the states tree `panels.<id>` */
    id: 'A0_B7_A5_E2_E0_01',
    model: 'eu',
};

const WEBPANEL = {
    name: 'E2E Web',
    topic: 'e2e/web',
    id: 'web_e2e0000000a1',
    model: 'eu',
};

const MQTT = { username: 'e2e', password: 'e2e-secret' };

const BASE = '0_userdata.0.e2e';

/** ids of the test states */
const IDS = {
    socket: `${BASE}.socket`,
    socketSet: `${BASE}.socket.SET`,
    socket2: `${BASE}.socket2`,
    socket2Set: `${BASE}.socket2.SET`,
    light: `${BASE}.light`,
    lightOn: `${BASE}.light.ON_SET`,
    lightDimmer: `${BASE}.light.SET`,
    blind: `${BASE}.blind`,
    blindActual: `${BASE}.blind.ACTUAL`,
    blindSet: `${BASE}.blind.SET`,
    blindOpen: `${BASE}.blind.OPEN`,
    blindClose: `${BASE}.blind.CLOSE`,
    blindStop: `${BASE}.blind.STOP`,
    temperature: `${BASE}.temperature`,
    humidity: `${BASE}.humidity`,
    power: `${BASE}.power`,
    window: `${BASE}.window`,
    /** channel of role battery: charge level and power (negative = charging) */
    battery: `${BASE}.battery`,
    batteryActual: `${BASE}.battery.ACTUAL`,
    batteryPower: `${BASE}.battery.POWER`,
    /** switches the notification of the admin list (scenario 08) - not in STATES, so not in the snapshots */
    notifyAdmin: `${BASE}.notifyAdmin`,
    /** shows the pinned indicator (scenario 09) - not in STATES, so not in the snapshots */
    pinShown: `${BASE}.pinShown`,
    /** shows the two indicators behind the pinned one (scenario 09) - not in STATES */
    pinExtra: `${BASE}.pinExtra`,
    /** scenario 11 (knob) - not in STATES */
    knobButton: `${BASE}.knobButton`,
    knobLong: `${BASE}.knobLong`,
    knobTarget: `${BASE}.knobTarget`,
    /** scenario 11: what the main icon of the analog clock shows and sets - not in STATES */
    knobDim: `${BASE}.knobDim`,
    knobSwitch: `${BASE}.knobSwitch`,
    /** picture of the analog clock (scenario 11), empty until the scenario writes one - not in STATES */
    knobPicture: `${BASE}.knobPicture`,
    /** scenario 11: headline of a page, the page list follows it every 10 minutes only - not in STATES */
    knobHeadline: `${BASE}.knobHeadline`,
    /** scenario 11: the sockets of the list pages, one for all entries but one - not in STATES */
    knobList: `${BASE}.knobList`,
    knobListSet: `${BASE}.knobList.SET`,
    knobListOwn: `${BASE}.knobListOwn`,
    knobListOwnSet: `${BASE}.knobListOwn.SET`,
    /** scenario 11: the script data points of the chart pages and the slices of the pie - not in STATES */
    knobChartTicks: `${BASE}.knobChartTicks`,
    knobChartBars: `${BASE}.knobChartBars`,
    knobChartLine: `${BASE}.knobChartLine`,
    knobPieHeat: `${BASE}.knobPieHeat`,
    knobPieCar: `${BASE}.knobPieCar`,
    knobPieHome: `${BASE}.knobPieHome`,
    /** channels of the popups of a knob (scenario 11), the timer also of scenario 12 - not in STATES */
    timer: `${BASE}.timer`,
    fan: `${BASE}.fan`,
    slider: `${BASE}.slider`,
    volume: `${BASE}.volume`,
    select: `${BASE}.select`,
    gate: `${BASE}.gate`,
    lock: `${BASE}.lock`,
};

/** display names - the tests find the items of a page by them */
const NAMES = {
    socket: 'E2E Socket',
    socket2: 'E2E Socket 2',
    light: 'E2E Light',
    blind: 'E2E Blind',
    battery: 'E2E Battery',
    toSub: 'E2E To Sub',
};

/** headlines - the tests recognize the pages by them */
const HEADLINES = {
    main: 'E2E Main',
    entities: 'E2E Entities',
    sub: 'E2E Sub',
};

/**
 * @param {string} name display name of the channel
 * @param {string} role channel role
 * @returns {ioBroker.SettableObject} channel object
 */
function channel(name, role) {
    return { type: 'channel', common: { name, role }, native: {} };
}

/**
 * @param {string} name display name
 * @param {'boolean' | 'number' | 'string'} type common.type
 * @param {string} role common.role
 * @param {boolean} write writeable
 * @param {object} [extra] more common fields
 * @returns {ioBroker.SettableObject} state object
 */
function state(name, type, role, write, extra = {}) {
    return {
        type: 'state',
        common: { name, type, role, read: true, write, ...extra },
        native: {},
    };
}

/** objects of the test states (alias-like channels, see ALIAS.md), created before the adapter starts */
const OBJECTS = {
    [BASE]: { type: 'folder', common: { name: 'e2e' }, native: {} },
    [IDS.socket]: channel(NAMES.socket, 'socket'),
    [IDS.socketSet]: state('switch', 'boolean', 'switch', true),
    [IDS.socket2]: channel(NAMES.socket2, 'socket'),
    [IDS.socket2Set]: state('switch', 'boolean', 'switch', true),
    [IDS.light]: channel(NAMES.light, 'dimmer'),
    [IDS.lightOn]: state('on', 'boolean', 'switch.light', true),
    [IDS.lightDimmer]: state('brightness', 'number', 'level.dimmer', true, { min: 0, max: 100, unit: '%' }),
    [IDS.blind]: channel(NAMES.blind, 'blind'),
    [IDS.blindActual]: state('actual', 'number', 'value.blind', false, { min: 0, max: 100, unit: '%' }),
    [IDS.blindSet]: state('position', 'number', 'level.blind', true, { min: 0, max: 100, unit: '%' }),
    [IDS.blindOpen]: state('open', 'boolean', 'button.open.blind', true),
    [IDS.blindClose]: state('close', 'boolean', 'button.close.blind', true),
    [IDS.blindStop]: state('stop', 'boolean', 'button.stop.blind', true),
    [IDS.temperature]: state('Temperature', 'number', 'value.temperature', false, { unit: '°C' }),
    [IDS.humidity]: state('Humidity', 'number', 'value.humidity', false, { unit: '%' }),
    [IDS.power]: state('Power', 'number', 'value.power', false, { unit: 'W' }),
    [IDS.window]: state('Window', 'boolean', 'sensor.window', false),
    [IDS.battery]: channel(NAMES.battery, 'battery'),
    [IDS.batteryActual]: state('charge level', 'number', 'value.battery', false, { min: 0, max: 100, unit: '%' }),
    [IDS.batteryPower]: state('power', 'number', 'value.power', false, { unit: 'W' }),
    [IDS.notifyAdmin]: state('Notify admin', 'boolean', 'switch', true),
    [IDS.pinShown]: state('Pin shown', 'boolean', 'switch', true),
    [IDS.pinExtra]: state('Pin extra', 'boolean', 'switch', true),
    [IDS.knobButton]: state('Knob button', 'boolean', 'switch', true),
    [IDS.knobLong]: state('Knob long press', 'boolean', 'button', true),
    [IDS.knobTarget]: state('Knob target', 'number', 'level.temperature', true, { unit: '°C' }),
    [IDS.knobDim]: state('Knob dimmer', 'number', 'level.dimmer', true, { min: 0, max: 100, step: 5, unit: '%' }),
    [IDS.knobSwitch]: state('Knob switch', 'boolean', 'switch', true),
    [IDS.knobPicture]: state('Knob picture', 'string', 'text', true),
    [IDS.knobHeadline]: state('Knob headline', 'string', 'text', true),
    [IDS.knobList]: channel('E2E List', 'socket'),
    [IDS.knobListSet]: state('switch', 'boolean', 'switch', true),
    [IDS.knobListOwn]: channel('E2E List own', 'socket'),
    [IDS.knobListOwnSet]: state('switch', 'boolean', 'switch', true),
    [IDS.knobChartTicks]: state('Chart ticks', 'string', 'json', true),
    [IDS.knobChartBars]: state('Chart bars', 'string', 'text', true),
    [IDS.knobChartLine]: state('Chart line', 'string', 'text', true),
    [IDS.knobPieHeat]: state('Heizung', 'number', 'value.power.consumption', true, { unit: 'kWh' }),
    [IDS.knobPieCar]: state('Auto', 'number', 'value.power.consumption', true, { unit: 'kWh' }),
    [IDS.knobPieHome]: state('Haushalt', 'number', 'value.power.consumption', true, { unit: 'kWh' }),
    // the player of the media page of the knobs: an instance that never runs
    [`system.adapter.${knob.MEDIA.instance}`]: {
        type: 'instance',
        common: { name: 'spotify-premium', enabled: false, mode: 'daemon', version: '0.0.0', platform: 'Javascript/Node.js' },
        native: {},
    },
    [knob.MEDIA.instance]: { type: 'meta', common: { name: knob.MEDIA.name, type: 'meta.folder' }, native: {} },
    [`${knob.MEDIA.instance}.player`]: channel('player', ''),
    ...Object.fromEntries(
        Object.entries(knob.MEDIA_STATES).map(([name, value]) => [
            knob.mediaState(name),
            state(name, typeof value, name === 'volume' ? 'level.volume' : 'state', true),
        ]),
    ),
    // without states: a timer of the adapter itself
    [IDS.timer]: channel('E2E Timer', 'level.timer'),
    [IDS.fan]: channel('E2E Fan', 'level.mode.fan'),
    [`${IDS.fan}.SET`]: state('on', 'boolean', 'switch', true),
    [`${IDS.fan}.SPEED`]: state('speed', 'number', 'level.speed', true, { min: 0, max: 3 }),
    [`${IDS.fan}.MODE`]: state('mode', 'number', 'level.mode.fan', true, { states: { 0: 'Auto', 1: 'Night' } }),
    [IDS.slider]: channel('E2E Slider', 'slider'),
    [`${IDS.slider}.SET`]: state('bass', 'number', 'level', true, { min: 0, max: 100 }),
    [`${IDS.slider}.SET2`]: state('treble', 'number', 'level', true, { min: 0, max: 100 }),
    [IDS.volume]: channel('E2E Volume', 'volume'),
    [`${IDS.volume}.SET`]: state('volume', 'number', 'level.volume', true, { min: 0, max: 100 }),
    [IDS.select]: channel('E2E Select', 'select'),
    [`${IDS.select}.ACTUAL`]: state('mode', 'number', 'value.mode.select', false, { states: { 0: 'A', 1: 'B' } }),
    [`${IDS.select}.SET`]: state('mode', 'number', 'level.mode.select', true, { states: { 0: 'A', 1: 'B' } }),
    [IDS.gate]: channel('E2E Gate', 'gate'),
    [`${IDS.gate}.ACTUAL`]: state('position', 'number', 'value.blind', false, { min: 0, max: 100, unit: '%' }),
    [`${IDS.gate}.SET`]: state('open', 'boolean', 'switch.gate', true),
    [`${IDS.gate}.STOP`]: state('stop', 'boolean', 'button.stop', true),
    [IDS.lock]: channel('E2E Lock', 'lock'),
    [`${IDS.lock}.ACTUAL`]: state('locked', 'boolean', 'sensor.lock', false),
    [`${IDS.lock}.SET`]: state('lock', 'boolean', 'switch.lock', true),
};

/** start values of the test states */
const STATES = {
    [IDS.socketSet]: false,
    [IDS.socket2Set]: false,
    [IDS.lightOn]: false,
    [IDS.lightDimmer]: 40,
    [IDS.blindActual]: 50,
    [IDS.blindSet]: 50,
    [IDS.blindOpen]: false,
    [IDS.blindClose]: false,
    [IDS.blindStop]: false,
    [IDS.temperature]: 21.5,
    [IDS.humidity]: 48,
    [IDS.power]: 1234,
    [IDS.window]: false,
};

/**
 * Start values of states that are not part of the snapshots (a new entry in STATES would change every snapshot).
 * Set before the adapter starts like STATES; the scenario that uses one sets it back itself.
 */
const EXTRA_STATES = {
    ...Object.fromEntries(Object.entries(knob.MEDIA_STATES).map(([name, value]) => [knob.mediaState(name), value])),
    [IDS.notifyAdmin]: false,
    [IDS.pinShown]: false,
    [IDS.pinExtra]: false,
    // battery (scenario 10): half full, neither charging nor discharging
    [IDS.batteryActual]: 54,
    [IDS.batteryPower]: 0,
    [IDS.knobButton]: false,
    [IDS.knobLong]: false,
    [IDS.knobTarget]: 21,
    [IDS.knobDim]: 35,
    [IDS.knobSwitch]: false,
    [IDS.knobHeadline]: knob.HEADLINES.fromState,
    [IDS.knobListSet]: false,
    [IDS.knobListOwnSet]: false,
    [IDS.knobChartTicks]: JSON.stringify(knob.CHARTS.ticks),
    [IDS.knobChartBars]: knob.CHARTS.barValues,
    [IDS.knobChartLine]: knob.CHARTS.lineValues,
    [IDS.knobPieHeat]: knob.CHARTS.slices[0].value,
    [IDS.knobPieCar]: knob.CHARTS.slices[1].value,
    [IDS.knobPieHome]: knob.CHARTS.slices[2].value,
    [`${IDS.fan}.SET`]: true,
    [`${IDS.fan}.SPEED`]: 2,
    [`${IDS.fan}.MODE`]: 1,
    [`${IDS.slider}.SET`]: 40,
    [`${IDS.slider}.SET2`]: 20,
    [`${IDS.volume}.SET`]: 35,
    [`${IDS.select}.ACTUAL`]: 1,
    [`${IDS.select}.SET`]: 1,
    [`${IDS.gate}.ACTUAL`]: 30,
    [`${IDS.gate}.SET`]: false,
    [`${IDS.gate}.STOP`]: false,
    [`${IDS.lock}.ACTUAL`]: true,
    [`${IDS.lock}.SET`]: true,
};

/** notification of the admin list (`native.screensaverNotify`), switched on by IDS.notifyAdmin (scenario 08) */
const ADMIN_NOTIFY = {
    id: 'e2e-admin-notify',
    name: 'E2E admin notification',
    headline: 'Admin',
    text: 'from the list',
    /** same as the default of sendTo - for the tie of sendTo and admin list */
    priority: 50,
};

/**
 * @param {string} id state / channel id
 * @param {string} name display name
 * @returns {object} admin page item (AdminPageItemConfig)
 */
function item(id, name) {
    return { channelId: { valueStateId: id, unit: '', prefix: '', suffix: '', dateFormat: '' }, name };
}

/**
 * @param {Record<string, string>} navigation prev/next/parent/home
 * @returns {object[]} navigationAssignment for both panels
 */
function assign(navigation) {
    return [
        { topic: NSPANEL.topic, navigation },
        { topic: WEBPANEL.topic, navigation },
    ];
}

/** `native.pageConfig`: main grid ⇄ entities (next/prev), sub grid below main (parent) */
const PAGE_CONFIG = [
    {
        card: 'cardGrid',
        uniqueName: 'e2e_main',
        headline: HEADLINES.main,
        isMainPage: true,
        pageItems: [
            item(IDS.socket, NAMES.socket),
            item(IDS.light, NAMES.light),
            item(IDS.blind, NAMES.blind),
            {
                ...item('', NAMES.toSub),
                isNavigation: true,
                targetPage: 'e2e_sub',
            },
        ],
        navigationAssignment: assign({ next: 'e2e_entities' }),
    },
    {
        card: 'cardEntities',
        uniqueName: 'e2e_entities',
        headline: HEADLINES.entities,
        pageItems: [item(IDS.socket, NAMES.socket), item(IDS.blind, NAMES.blind), item(IDS.battery, NAMES.battery)],
        navigationAssignment: assign({ prev: 'main' }),
    },
    {
        card: 'cardGrid',
        uniqueName: 'e2e_sub',
        headline: HEADLINES.sub,
        pageItems: [item(IDS.socket2, NAMES.socket2)],
        navigationAssignment: assign({ parent: 'main' }),
    },
];

/**
 * Texts and icons of the screensaver items - every slot shows something else, so a shifted field or slot shows up in
 * the tests (scenarios 05 and 06).
 */
const SCREENSAVER = {
    /** headlines of the bottom items, in this order */
    bottom: ['Hum', 'Temp', 'Pow', 'Win'],
    /** headlines of the left items (advanced only) */
    left: ['LPow', 'LHum'],
    alternate: 'Alt',
    windowText: { on: 'open', off: 'closed' },
    /** icon names of the indicators: socket and window */
    socketIcons: { on: 'power', off: 'power-off' },
    windowIcons: { on: 'window-open', off: 'window-closed' },
    /** colors of the window indicator */
    windowColors: { on: '#ff0000', off: '#00ff00' },
    /**
     * pinned indicator (scenario 09): index 3 of the admin list (index 2 is an empty place), behind it two items
     * that are not pinned. All three are hidden at the start, so the other scenarios see the two indicators only.
     */
    pinSlot: 3,
    pinIcons: { pinned: 'pin', extraA: 'alpha-a-box', extraB: 'alpha-b-box' },
};

/** `native.screensaverConfig`: one admin screensaver for both panels, all areas used */
const SCREENSAVER_CONFIG = [
    {
        name: 'e2e',
        mode: 'standard',
        panels: [NSPANEL.topic, WEBPANEL.topic],
        favorit: { state: IDS.temperature, unit: '°C', decimals: 1 },
        left: [
            { state: IDS.power, headline: SCREENSAVER.left[0], unit: 'W', decimals: 0 },
            { state: IDS.humidity, headline: SCREENSAVER.left[1], unit: '%', decimals: 0 },
        ],
        bottom: [
            { state: IDS.humidity, headline: SCREENSAVER.bottom[0], unit: '%', decimals: 0 },
            { state: IDS.temperature, headline: SCREENSAVER.bottom[1], unit: '°C', decimals: 1 },
            { state: IDS.power, headline: SCREENSAVER.bottom[2], unit: 'W', decimals: 0 },
            {
                state: IDS.window,
                headline: SCREENSAVER.bottom[3],
                textOn: SCREENSAVER.windowText.on,
                textOff: SCREENSAVER.windowText.off,
            },
        ],
        alternate: [{ state: IDS.humidity, headline: SCREENSAVER.alternate, unit: '%', decimals: 0 }],
        indicator: [
            { state: IDS.socketSet, iconOn: SCREENSAVER.socketIcons.on, iconOff: SCREENSAVER.socketIcons.off },
            {
                state: IDS.window,
                iconOn: SCREENSAVER.windowIcons.on,
                iconOff: SCREENSAVER.windowIcons.off,
                colorOn: SCREENSAVER.windowColors.on,
                colorOff: SCREENSAVER.windowColors.off,
            },
            // an empty place, then the pinned item on index 3 (SCREENSAVER.pinSlot)
            null,
            { state: IDS.pinShown, iconOn: SCREENSAVER.pinIcons.pinned, enabled: IDS.pinShown, pinned: true },
            { state: IDS.pinExtra, iconOn: SCREENSAVER.pinIcons.extraA, enabled: IDS.pinExtra },
            { state: IDS.pinExtra, iconOn: SCREENSAVER.pinIcons.extraB, enabled: IDS.pinExtra },
        ],
        weatherEntity: '',
        rotationTime: 0,
        notify: [ADMIN_NOTIFY.id],
    },
];

/**
 * The admin configuration of the instance.
 *
 * @param {{ mqtt: number, web: number, knob: number }} ports ports of the MQTT broker, the web panel server and the
 *   pictures of the knobs
 * @returns {Record<string, unknown>} native
 */
function nativeConfig(ports) {
    const knobs = knob.knobConfig(IDS, item);
    const popups = popupPage.popupConfig(IDS, item);
    return {
        mqttServer: true,
        mqttPort: ports.mqtt,
        mqttUsername: MQTT.username,
        mqttPassword: MQTT.password,
        mqttIp: '',
        webEnabled: true,
        webPort: ports.web,
        webBind: '127.0.0.1',
        webHost: '127.0.0.1',
        webPin: '',
        pw1: '1234',
        weatherEntity: '',
        panels: [
            {
                name: NSPANEL.name,
                topic: NSPANEL.topic,
                id: NSPANEL.id,
                ip: '127.0.0.1',
                model: NSPANEL.model,
                noScript: true,
            },
            {
                name: WEBPANEL.name,
                topic: WEBPANEL.topic,
                id: WEBPANEL.id,
                ip: '',
                model: WEBPANEL.model,
                kind: 'web',
                noScript: true,
            },
            {
                name: knob.KNOB.name,
                topic: knob.KNOB.topic,
                id: knob.KNOB.id,
                ip: '127.0.0.1',
                model: knob.KNOB.model,
                noScript: true,
                knob: { mode: 'direct', focusTimeout: 45, manualScreensaver: true },
            },
            {
                name: knob.KNOB_WEB.name,
                topic: knob.KNOB_WEB.topic,
                id: knob.KNOB_WEB.id,
                ip: '',
                model: knob.KNOB_WEB.model,
                kind: 'web',
                noScript: true,
            },
            {
                name: knob.KNOB_CLOCK.name,
                topic: knob.KNOB_CLOCK.topic,
                id: knob.KNOB_CLOCK.id,
                ip: '127.0.0.1',
                model: knob.KNOB_CLOCK.model,
                noScript: true,
                knob: { screensaver: 'analog' },
            },
            {
                name: knob.KNOB_CLOCK_WEB.name,
                topic: knob.KNOB_CLOCK_WEB.topic,
                id: knob.KNOB_CLOCK_WEB.id,
                ip: '',
                model: knob.KNOB_CLOCK_WEB.model,
                kind: 'web',
                noScript: true,
                knob: { screensaver: 'analog' },
            },
            {
                name: popupPage.POPUP.name,
                topic: popupPage.POPUP.topic,
                id: popupPage.POPUP.id,
                ip: '127.0.0.1',
                model: popupPage.POPUP.model,
                noScript: true,
            },
            {
                name: popupPage.POPUP_WEB.name,
                topic: popupPage.POPUP_WEB.topic,
                id: popupPage.POPUP_WEB.id,
                ip: '',
                model: popupPage.POPUP_WEB.model,
                kind: 'web',
                noScript: true,
            },
        ],
        knobPort: ports.knob,
        knobHost: knob.HOST,
        pageConfig: [...PAGE_CONFIG, ...knobs.pages, ...popups.pages, knobs.mediaPage, ...knobs.listPages, ...knobs.chartPages, ...knobs.alarmPages, ...knobs.qrPages, knobs.headlinePage],
        screensaverConfig: [...SCREENSAVER_CONFIG, knobs.screensaver, ...knobs.clockScreensavers, popups.screensaver],
        screensaverNotify: [
            {
                id: ADMIN_NOTIFY.id,
                name: ADMIN_NOTIFY.name,
                enabled: [IDS.notifyAdmin],
                headline: ADMIN_NOTIFY.headline,
                text: ADMIN_NOTIFY.text,
                priority: ADMIN_NOTIFY.priority,
            },
        ],
    };
}

module.exports = {
    NSPANEL,
    WEBPANEL,
    knob,
    popupPage,
    MQTT,
    IDS,
    NAMES,
    HEADLINES,
    OBJECTS,
    STATES,
    EXTRA_STATES,
    SCREENSAVER,
    ADMIN_NOTIFY,
    nativeConfig,
};
