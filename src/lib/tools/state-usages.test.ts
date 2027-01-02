import { expect } from 'chai';
import {
    collectStateUsages,
    fieldLabel,
    fieldsText,
    SCRIPT_INDEX_TTL,
    ScriptIndexCache,
    scriptLine,
    type ScriptRequest,
    stateUsagePlain,
    type CollectStateUsagesOptions,
    type UsagePageSource,
    type UsagePanelSource,
} from './state-usages';
import {
    buildConfigDeepLink,
    parseConfigDeepLink,
    stripConfigDeepLink,
    toStateUsagesRequest,
    type StateUsage,
} from '../types/stateUsages';

const NS = 'nspanel-lovelace-ui.0';
const TEXTS: Record<string, string> = {
    stateUsage_value: 'Wert %s',
    stateUsage_set: 'Setzen %s',
    stateUsage_screensaver: 'Screensaver',
    stateUsage_circuit: 'Heizkreis %s',
    stateUsage_setList: 'Setzliste',
    stateUsage_item: 'Element %s',
    Brightness: 'Helligkeit',
    importField_trueColor: 'Farbe an',
    importField_indicator: 'Indikator',
    importField_bottom: 'Unten',
    importField_clockTimer: 'Timer',
    importField_favorit: 'Favorit',
    screensaver_weather: 'Wetter',
    screensaver_weather_forecastToday: 'Vorhersage heute',
    screensaver_weather_forecastDay: 'Vorhersage Tag %s',
    screensaver_weather_windSpeed: 'Windgeschwindigkeit',
    'StateObjects.buttons.left': 'Linke Taste',
};
const translate = (key: string): string => TEXTS[key] ?? key;
const OPTIONS: CollectStateUsagesOptions = { namespace: NS, translate };

const triggered = (dp: string): Record<string, unknown> => ({ type: 'triggered', dp });
const state = (dp: string): Record<string, unknown> => ({ type: 'state', dp });
const constant = (constVal: unknown): Record<string, unknown> => ({ type: 'const', constVal });

function page(over: Partial<UsagePageSource> = {}): UsagePageSource {
    return {
        name: 'licht',
        kind: 'page',
        card: 'cardEntities',
        config: { card: 'cardEntities', data: { headline: constant('Licht') } },
        items: [],
        origin: { kind: 'admin', adminPage: 'licht' },
        ...over,
    };
}

function panel(label: string, pages: UsagePageSource[], over: Partial<UsagePanelSource> = {}): UsagePanelSource {
    return { label, name: label.toLowerCase(), pages, buttons: [], ...over };
}

const dimmerItem = {
    type: 'light',
    adminIndex: 2,
    data: {
        headline: constant('Dimmer'),
        dimmer: { value: triggered('alias.0.Dimmer.ACTUAL'), set: state('alias.0.Dimmer.SET') },
        entity1: { value: triggered('alias.0.Dimmer.ON'), set: state('alias.0.Dimmer.ON') },
        icon: { true: { color: triggered('alias.0.Dimmer.ON'), value: constant('lightbulb') } },
    },
};

describe('lib/tools/state-usages', () => {
    describe('fieldsText', () => {
        it('lists the fields, more than four shortened', () => {
            expect(fieldsText([])).to.equal(undefined);
            expect(fieldsText(['A'])).to.equal('A');
            expect(fieldsText(['A', 'B', 'C', 'D'])).to.equal('A, B, C, D');
            expect(fieldsText(['A', 'B', 'C', 'D', 'E', 'F'])).to.equal('A, B, C, … (6)');
        });
    });

    describe('fieldLabel', () => {
        it('uses the role of the field above value/set', () => {
            expect(fieldLabel(['dimmer', 'set'])).to.deep.equal({ key: 'Brightness' });
            expect(fieldLabel(['dimmer', 'value'])).to.deep.equal({ key: 'Brightness' });
        });
        it('value/set only for entity1..4', () => {
            expect(fieldLabel(['entity1', 'value'])).to.deep.equal({ key: 'stateUsage_value', arg: undefined });
            expect(fieldLabel(['entity2', 'set'])).to.deep.equal({ key: 'stateUsage_set', arg: '2' });
        });
        it('shows an unknown key as it is', () => {
            expect(fieldLabel(['someNewKey', 'value'])).to.deep.equal({ raw: 'someNewKey' });
        });
    });

    describe('collectStateUsages', () => {
        it('one usage per item and state: the fields in config order, access as union, no panel in where', () => {
            const usages = collectStateUsages([panel('NS4', [page({ items: [dimmerItem] })])], OPTIONS);
            const byId = Object.fromEntries(usages.map(u => [u.id, u]));
            expect(byId['alias.0.Dimmer.ACTUAL'].where).to.deep.equal([
                'Licht (licht)',
                'Element 3: Dimmer',
                'Helligkeit',
            ]);
            expect(byId['alias.0.Dimmer.ACTUAL'].access).to.deep.equal(['read', 'trigger']);
            expect(byId['alias.0.Dimmer.SET'].where[2]).to.equal('Helligkeit');
            expect(byId['alias.0.Dimmer.SET'].access).to.deep.equal(['write']);
            // value + set + icon color of the same state in one item
            expect(byId['alias.0.Dimmer.ON'].where).to.deep.equal([
                'Licht (licht)',
                'Element 3: Dimmer',
                'Wert, Setzen, Farbe an',
            ]);
            expect(byId['alias.0.Dimmer.ON'].access).to.deep.equal(['read', 'write', 'trigger']);
            expect(usages).to.have.length(3);
        });

        it('the same answer with and without ids', () => {
            const panels = [panel('NS4', [page({ items: [dimmerItem] })])];
            const all = collectStateUsages(panels, OPTIONS);
            const one = collectStateUsages(panels, { ...OPTIONS, ids: ['alias.0.Dimmer.ON'] });
            expect(one).to.deep.equal(all.filter(u => u.id === 'alias.0.Dimmer.ON'));
        });

        it('links an admin item to its page and admin index', () => {
            const [usage] = collectStateUsages([panel('NS4', [page({ items: [dimmerItem] })])], {
                ...OPTIONS,
                ids: ['alias.0.Dimmer.SET'],
            });
            expect(usage.link).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_pageConfig/licht/2',
            );
            expect(usage.objectId).to.equal(undefined);
        });

        it('the admin start page is shown with its admin name', () => {
            const [usage] = collectStateUsages(
                [
                    panel('P', [
                        page({
                            name: 'main',
                            origin: { kind: 'admin', adminPage: 'start' },
                            config: { data: { headline: constant('Start') } },
                            items: [{ type: 'text', data: { entity1: { value: triggered('a.0.x') } } }],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usage.where).to.deep.equal(['Start (start)', 'Element 1', 'Wert']);
        });

        it('links a script page to the script editor with the script as object', () => {
            const [usage] = collectStateUsages(
                [
                    panel('NS6', [
                        page({
                            origin: { kind: 'script', scriptId: 'script.js.nspanel-lovelace-ui_0.ns6' },
                            items: [{ type: 'text', data: { entity1: { value: triggered('0_userdata.0.a') } } }],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usage.objectId).to.equal('script.js.nspanel-lovelace-ui_0.ns6');
            // no source of the script: no line
            expect(usage.link).to.equal('#tab-javascript/script/script.js.nspanel-lovelace-ui_0.ns6');
            expect(usage.where).to.deep.equal(['Licht (licht)', 'Element 1', 'Wert']);
        });

        it('filters by ids, patterns are matched against them', () => {
            const items = [
                { type: 'text', alexaTimer: { instance: 'alexa2.0', serial: 'ABC' }, data: {} },
                { type: 'text', data: { entity1: { value: triggered('0_userdata.0.x') } } },
            ];
            const usages = collectStateUsages([panel('P', [page({ items })])], {
                ...OPTIONS,
                ids: ['alexa2.0.Echo-Devices.ABC.Timer.activeTimerList'],
            });
            expect(usages).to.have.length(1);
            expect(usages[0].pattern).to.equal(true);
            expect(usages[0].runtime).to.equal(true);
            expect(usages[0].id).to.equal('alexa2.0.Echo-Devices.ABC.Timer.*');
            expect(usages[0].access).to.deep.equal(['trigger']);
        });

        it('marks the states the code builds as runtime', () => {
            const usages = collectStateUsages(
                [
                    panel('P', [
                        page({
                            card: 'cardMedia',
                            config: { card: 'cardMedia', data: {} },
                            resolved: [
                                {
                                    ident: 'squeezeboxrpc.0.Players.Kueche',
                                    data: { volume: { value: state('squeezeboxrpc.0.Players.Kueche.Volume') } },
                                },
                            ],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            const volume = usages.filter(u => u.id === 'squeezeboxrpc.0.Players.Kueche.Volume');
            // configured as well - one usage, not runtime
            expect(volume).to.have.length(1);
            expect(volume[0].runtime).to.equal(undefined);
            const slaves = usages.find(u => u.id === 'squeezeboxrpc.0.Players.Kueche.SyncSlaves');
            expect(slaves?.runtime).to.equal(true);
        });

        it('inactive for locked pages and disabled items only', () => {
            const items = [
                { type: 'text', data: { enabled: constant(false), entity1: { value: triggered('a.0.off') } } },
                { type: 'text', data: { entity1: { value: triggered('a.0.on') } } },
            ];
            const open = collectStateUsages([panel('P', [page({ items })])], OPTIONS);
            expect(open.find(u => u.id === 'a.0.off')?.active).to.equal(false);
            expect(open.find(u => u.id === 'a.0.on')?.active).to.equal(undefined);
            const locked = collectStateUsages([panel('P', [page({ items, locked: true })])], OPTIONS);
            expect(locked.every(u => u.active === false)).to.equal(true);
            // locked on one panel only: the page can be opened on the other one
            const mixed = collectStateUsages(
                [panel('A', [page({ items, locked: true })]), panel('B', [page({ items })])],
                OPTIONS,
            );
            expect(mixed.find(u => u.id === 'a.0.on')?.active).to.equal(undefined);
        });

        it('never reports constants - PIN and QR password stay out of where', () => {
            const usages = collectStateUsages(
                [
                    panel('P', [
                        page({
                            name: 'alarm',
                            origin: { kind: 'admin', adminPage: 'alarm' },
                            card: 'cardAlarm',
                            config: { card: 'cardAlarm', data: { pin: constant('4711'), headline: constant('Alarm') } },
                        }),
                        page({
                            name: 'qr',
                            origin: { kind: 'admin', adminPage: 'qr' },
                            card: 'cardQR',
                            config: {
                                card: 'cardQR',
                                data: { password: constant('geheim'), setState: state('0_userdata.0.qr') },
                            },
                        }),
                    ]),
                ],
                OPTIONS,
            );
            const text = JSON.stringify(usages);
            expect(text).not.to.contain('4711');
            expect(text).not.to.contain('geheim');
            expect(usages.map(u => u.id)).to.deep.equal(['0_userdata.0.qr']);
            expect(usages[0].access).to.deep.equal(['write']);
        });

        it('reports an own panel command forwarded as internal state with its real id', () => {
            const usages = collectStateUsages(
                [
                    panel('Kueche', [
                        page({
                            items: [
                                {
                                    type: 'button',
                                    data: { entity1: { set: { type: 'internal', dp: 'kueche/cmd/power1' } } },
                                },
                            ],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usages.map(u => u.id)).to.deep.equal(['nspanel-lovelace-ui.0.panels.kueche.cmd.power1']);
            // internal states of the adapter are no usages
            const none = collectStateUsages(
                [
                    panel('P', [
                        page({
                            items: [
                                { type: 'text', data: { entity1: { value: { type: 'internal', dp: '///time' } } } },
                            ],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(none).to.deep.equal([]);
        });

        it('parses the ids of a set list', () => {
            const usages = collectStateUsages(
                [
                    panel('P', [
                        page({
                            items: [
                                { type: 'input_sel', data: { setList: constant('0_userdata.0.a?1|0_userdata.0.b?2') } },
                            ],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usages.map(u => [u.id, u.where[2], u.access?.join()])).to.deep.equal([
                ['0_userdata.0.a', 'Setzliste', 'write'],
                ['0_userdata.0.b', 'Setzliste', 'write'],
            ]);
        });

        describe('several panels', () => {
            it('a page shown by several panels counts once', () => {
                const shared = (): UsagePageSource => page({ items: [dimmerItem] });
                const usages = collectStateUsages([panel('NS4', [shared()]), panel('NS6', [shared()])], {
                    ...OPTIONS,
                    ids: ['alias.0.Dimmer.SET'],
                });
                expect(usages.map(u => u.where)).to.deep.equal([['Licht (licht)', 'Element 3: Dimmer', 'Helligkeit']]);
            });

            it('script pages of the same name in different scripts stay apart', () => {
                const items = [{ type: 'text', data: { entity1: { value: triggered('a.0.x') } } }];
                const usages = collectStateUsages(
                    [
                        panel('A', [page({ origin: { kind: 'script', scriptId: 'script.js.ns.a' }, items })]),
                        panel('B', [page({ origin: { kind: 'script', scriptId: 'script.js.ns.b' }, items })]),
                    ],
                    OPTIONS,
                );
                expect(usages.map(u => u.objectId)).to.deep.equal(['script.js.ns.a', 'script.js.ns.b']);
            });

            it('the fields are listed only within one item', () => {
                const usages = collectStateUsages(
                    [
                        panel('A', [
                            page({
                                items: [
                                    { type: 'text', data: { entity1: { value: triggered('a.0.x') } } },
                                    { type: 'text', data: { entity2: { value: triggered('a.0.x') } } },
                                ],
                            }),
                        ]),
                    ],
                    OPTIONS,
                );
                expect(usages.map(u => u.where)).to.deep.equal([
                    ['Licht (licht)', 'Element 1', 'Wert'],
                    ['Licht (licht)', 'Element 2', 'Wert 2'],
                ]);
            });
        });

        it('screensaver: entry name, place and admin index, link to the entry, clock timer patterns', () => {
            const ss = page({
                name: 'scr-admin',
                kind: 'screensaver',
                card: 'screensaver2',
                config: {
                    card: 'screensaver2',
                    clockTimer: { enabled: true, activePattern: 'x.0.t*.active', dataPattern: 'x.0.t*.data' },
                },
                origin: { kind: 'adminScreensaver', name: 'Standard' },
                items: [
                    {
                        type: 'button',
                        modeScr: 'indicator',
                        adminIndex: 1,
                        data: { entity1: { value: triggered('0_userdata.0.window') } },
                    },
                ],
            });
            const usages = collectStateUsages([panel('Emu', [ss]), panel('Other', [{ ...ss }])], OPTIONS);
            const window = usages.filter(u => u.id === '0_userdata.0.window');
            expect(window).to.have.length(1);
            expect(window[0].where).to.deep.equal(['Standard', 'Indikator 2', 'Wert']);
            expect(window[0].link).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/Standard/indicator/1',
            );
            const timer = usages.filter(u => u.pattern);
            expect(timer.map(u => u.id)).to.deep.equal(['x.0.t*.active', 'x.0.t*.data']);
            expect(timer[0].where).to.deep.equal(['Standard', 'Timer']);
        });

        it('screensaver: the state with the picture of a knob, not its fixed address', () => {
            const ss = (config: object): UsagePageSource =>
                page({
                    name: 'scr-admin',
                    kind: 'screensaver',
                    card: 'screensaver5',
                    config: { card: 'screensaver5', ...config },
                    origin: { kind: 'adminScreensaver', name: 'Knob' },
                    items: [],
                });
            const usages = (config: object): StateUsage[] => collectStateUsages([panel('Knob', [ss(config)])], OPTIONS);
            const state = usages({ knobImage: 'state', knobImageSource: '0_userdata.0.picture' });
            expect(state.map(u => [u.id, u.access])).to.deep.equal([['0_userdata.0.picture', ['read', 'trigger']]]);
            expect(usages({ knobImage: 'url', knobImageSource: 'http://cam/a.jpg' })).to.deep.equal([]);
            expect(usages({ knobImage: 'state' })).to.deep.equal([]);
        });

        it('screensaver: weather items the adapter added are named and linked by their weather item', () => {
            const ss = page({
                name: 'scr-admin',
                kind: 'screensaver',
                card: 'screensaver5',
                config: { card: 'screensaver5' },
                origin: { kind: 'adminScreensaver', name: 'Kacheln' },
                items: [
                    {
                        type: 'text',
                        modeScr: 'bottom',
                        adminIndex: 0,
                        data: { entity2: { value: triggered('0_userdata.0.own') } },
                    },
                    {
                        template: 'text.accuweather.favorit',
                        weatherItem: 'favorit',
                        modeScr: 'favorit',
                        data: { entity2: { value: triggered('accuweather.0.Current.Temperature') } },
                    },
                    {
                        template: 'text.accuweather.bot2values',
                        weatherItem: 'forecastDay1',
                        modeScr: 'bottom',
                        data: { entity2: { value: triggered('accuweather.0.Summary.TempMax_d1') } },
                    },
                    {
                        template: 'text.pirate-weather.bot2values',
                        weatherItem: 'forecastDay2',
                        modeScr: 'bottom',
                        data: { entity2: { value: triggered('pirate-weather.0.daily.02.temp') } },
                    },
                    {
                        template: 'text.accuweather.windspeed',
                        weatherItem: 'windSpeed',
                        modeScr: 'bottom',
                        data: { entity2: { value: triggered('accuweather.0.Current.WindSpeed') } },
                    },
                ],
            });
            const usages = collectStateUsages([panel('P', [ss])], OPTIONS);
            const of = (id: string): { where: string[]; link?: string } | undefined => usages.find(u => u.id === id);
            const base = '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/Kacheln';
            expect(of('0_userdata.0.own')?.where).to.deep.equal(['Kacheln', 'Unten 1', 'Wert 2']);
            expect(of('0_userdata.0.own')?.link).to.equal(`${base}/bottom/0`);
            expect(of('accuweather.0.Current.Temperature')?.where).to.deep.equal([
                'Kacheln',
                'Wetter',
                'Favorit',
                'Wert 2',
            ]);
            expect(of('accuweather.0.Current.Temperature')?.link).to.equal(`${base}/weather/favorit`);
            // accuweather: forecastDay1 is today
            expect(of('accuweather.0.Summary.TempMax_d1')?.where).to.deep.equal([
                'Kacheln',
                'Wetter',
                'Vorhersage heute',
                'Wert 2',
            ]);
            expect(of('accuweather.0.Summary.TempMax_d1')?.link).to.equal(`${base}/weather/forecastDay1`);
            expect(of('pirate-weather.0.daily.02.temp')?.where).to.deep.equal([
                'Kacheln',
                'Wetter',
                'Vorhersage Tag 2',
                'Wert 2',
            ]);
            expect(of('accuweather.0.Current.WindSpeed')?.where).to.deep.equal([
                'Kacheln',
                'Wetter',
                'Windgeschwindigkeit',
                'Wert 2',
            ]);
        });

        it('screensaver: a weather item of the admin bottom list links to its place, named as weather item', () => {
            const ss = page({
                name: 'scr-admin',
                kind: 'screensaver',
                card: 'screensaver5',
                config: { card: 'screensaver5' },
                origin: { kind: 'adminScreensaver', name: 'Kacheln' },
                items: [
                    {
                        template: 'text.accuweather.windspeed',
                        weatherItem: 'windSpeed',
                        modeScr: 'bottom',
                        adminIndex: 3,
                        data: { entity2: { value: triggered('accuweather.0.Current.WindSpeed') } },
                    },
                ],
            });
            const usages = collectStateUsages([panel('P', [ss])], OPTIONS);
            const hit = usages.find(u => u.id === 'accuweather.0.Current.WindSpeed');
            const base = '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/Kacheln';
            expect(hit?.where).to.deep.equal(['Kacheln', 'Wetter', 'Windgeschwindigkeit', 'Wert 2']);
            expect(hit?.link).to.equal(`${base}/bottom/3`);
        });

        it('screensaver: admin items of every area link to area and index', () => {
            const areas = ['favorit', 'alternate', 'left', 'bottom', 'indicator'] as const;
            const ss = page({
                name: 'scr-admin',
                kind: 'screensaver',
                card: 'screensaver5',
                config: { card: 'screensaver5' },
                origin: { kind: 'adminScreensaver', name: 'Kacheln' },
                items: areas.map((area, n) => ({
                    type: 'text',
                    modeScr: area,
                    adminIndex: area === 'favorit' ? 0 : n,
                    data: { entity2: { value: triggered(`0_userdata.0.${area}`) } },
                })),
            });
            const usages = collectStateUsages([panel('P', [ss])], OPTIONS);
            areas.forEach((area, n) => {
                const usage = usages.find(u => u.id === `0_userdata.0.${area}`);
                expect(usage?.link, area).to.equal(
                    `#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/Kacheln/${area}/${area === 'favorit' ? 0 : n}`,
                );
            });
        });

        it('the screensaver of a script is named after the script', () => {
            const ss = page({
                name: 'screensaver',
                kind: 'screensaver',
                card: 'screensaver',
                config: { card: 'screensaver' },
                origin: { kind: 'script', scriptId: 'script.js.nspanel-lovelace-ui_0.kueche' },
                items: [{ type: 'text', modeScr: 'bottom', data: { entity2: { value: triggered('w.0.temp') } } }],
            });
            const [usage] = collectStateUsages([panel('P', [ss])], OPTIONS);
            expect(usage.where).to.deep.equal(['Screensaver (kueche)', 'Unten 1', 'Wert 2']);
            expect(usage.objectId).to.equal('script.js.nspanel-lovelace-ui_0.kueche');
        });

        it('thermo2 circuits are places of their own', () => {
            const usages = collectStateUsages(
                [
                    panel('P', [
                        page({
                            name: 'heizung',
                            origin: { kind: 'admin', adminPage: 'heizung' },
                            card: 'cardThermo2',
                            config: {
                                card: 'cardThermo2',
                                data: [{ entity3: { value: triggered('a.0.ist'), set: state('a.0.soll') } }],
                            },
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usages.map(u => u.where)).to.deep.equal([
                ['heizung', 'Heizkreis 1', 'Wert 3'],
                ['heizung', 'Heizkreis 1', 'Setzen 3'],
            ]);
        });

        it('page headline from a state: only the uniqueID, the state is a usage of the page', () => {
            const usages = collectStateUsages(
                [panel('P', [page({ config: { card: 'cardGrid', data: { headline: triggered('0_userdata.0.h') } } })])],
                OPTIONS,
            );
            expect(usages[0].where).to.deep.equal(['licht', 'headline']);
        });

        it('generated pages link to the item that opens them', () => {
            const usages = collectStateUsages(
                [
                    panel('P', [
                        page({ items: [{ type: 'button', adminIndex: 4, data: { setNavi: constant('media-x') } }] }),
                        page({
                            name: 'media-x',
                            origin: { kind: 'generated' },
                            items: [{ type: 'text', data: { entity1: { value: triggered('a.0.m') } } }],
                        }),
                    ]),
                ],
                OPTIONS,
            );
            expect(usages[0].link).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_pageConfig/licht/4',
            );
        });

        it('hardware buttons belong to the panel', () => {
            const usages = collectStateUsages(
                [panel('P', [], { buttons: [{ side: 'left', id: '0_userdata.0.btn', access: ['write'] }] })],
                OPTIONS,
            );
            expect(usages).to.deep.equal([{ id: '0_userdata.0.btn', where: ['P', 'Linke Taste'], access: ['write'] }]);
        });
    });

    describe('script lines', () => {
        const source = [
            "const a = { uniqueName: 'other', items: [{ id: 'alias.0.Lamp' }] };", // 1
            'const page = {', // 2
            "    uniqueName: 'licht',", // 3
            '    items: [', // 4
            "        { id: 'alias.0.Other' },", // 5
            "        { id: 'alias.0.Lamp', name: 'Lampe' },", // 6
            "        { id: 'alias.0.Lamp', navigate: true },", // 7
            '    ],', // 8
            '};', // 9
            "const later = { uniqueName: 'next', items: [{ id: 'alias.0.Late' }] };", // 10
        ].join('\n');

        it('finds the page and the item below it, not in another page', () => {
            expect(scriptLine(source, 'licht')).to.equal(3);
            expect(scriptLine(source, 'licht', ['alias.0.Lamp', 'alias.0.Lamp.ACTUAL'])).to.equal(6);
            expect(scriptLine(source, 'licht', ['alias.0.Late'])).to.equal(3);
            // the second item of the same channel
            expect(scriptLine(source, 'licht', ['alias.0.Lamp'], 1)).to.equal(7);
            expect(scriptLine(source, 'licht', ['alias.0.Lamp'], 5)).to.equal(7);
            expect(scriptLine(source, 'missing')).to.equal(undefined);
        });

        it('links a script page to the line of the item', () => {
            const [usage] = collectStateUsages(
                [
                    panel('P', [
                        page({
                            origin: { kind: 'script', scriptId: 'script.js.ns.p' },
                            items: [{ type: 'light', data: { entity1: { value: triggered('alias.0.Lamp.ACTUAL') } } }],
                        }),
                    ]),
                ],
                { ...OPTIONS, scripts: new Map([['script.js.ns.p', source]]) },
            );
            expect(usage.link).to.equal('#tab-javascript/script/script.js.ns.p/6');
            expect(usage.objectId).to.equal('script.js.ns.p');
        });

        it('finds the global script of a global page', () => {
            const global = `const config = { type: 'globalConfig' };\n${source}`;
            const [usage] = collectStateUsages(
                [
                    panel('P', [
                        page({
                            origin: { kind: 'global' },
                            items: [{ type: 'light', data: { entity1: { value: triggered('alias.0.Lamp.ACTUAL') } } }],
                        }),
                    ]),
                ],
                {
                    ...OPTIONS,
                    scripts: new Map([
                        ['script.js.ns.p', source],
                        ['script.js.ns.global', global],
                    ]),
                },
            );
            expect(usage.link).to.equal('#tab-javascript/script/script.js.ns.global/7');
        });
    });

    describe('ScriptIndexCache', () => {
        const source = "const p = {\n  uniqueName: 'licht',\n  items: [{ id: 'alias.0.Lamp' }],\n};";
        const scripts = new Map([['script.js.ns.p', source]]);
        const lampItem = { type: 'light', data: { entity1: { value: triggered('alias.0.Lamp.ACTUAL') } } };
        const scriptPage = (scriptId = 'script.js.ns.p'): UsagePageSource =>
            page({ origin: { kind: 'script', scriptId }, items: [lampItem] });
        const scriptPanels = [panel('P', [scriptPage()])];

        function setup(sources: ReadonlyMap<string, string> = scripts): {
            cache: ScriptIndexCache;
            requests: ScriptRequest[];
            advance: (ms: number) => void;
        } {
            let now = 1_000_000;
            const requests: ScriptRequest[] = [];
            const cache = new ScriptIndexCache(
                async request => {
                    requests.push(request);
                    return Promise.resolve(sources);
                },
                SCRIPT_INDEX_TTL,
                () => now,
            );
            return { cache, requests, advance: ms => (now += ms) };
        }

        it('reads the scripts once within a minute and again after it', async () => {
            const { cache, requests, advance } = setup();
            const first = await cache.get(scriptPanels);
            expect(first?.line('script.js.ns.p', 'licht')).to.equal(2);
            advance(SCRIPT_INDEX_TTL - 1);
            expect(await cache.get(scriptPanels)).to.equal(first);
            expect(requests).to.have.length(1);
            advance(1);
            const third = await cache.get(scriptPanels);
            expect(requests).to.have.length(2);
            expect(third).to.not.equal(first);
            expect(third?.line('script.js.ns.p', 'licht')).to.equal(2);
        });

        it('reads again for a script or the global script the cached index was not asked for', async () => {
            const { cache, requests } = setup();
            await cache.get(scriptPanels);
            expect(requests[0]).to.deep.equal({ ids: new Set(['script.js.ns.p']), folder: false });
            await cache.get([panel('P', [scriptPage('script.js.ns.p'), scriptPage('script.js.ns.q')])]);
            expect(requests).to.have.length(2);
            await cache.get([panel('P', [page({ origin: { kind: 'global' } })])]);
            expect(requests[2]).to.deep.equal({ ids: new Set(), folder: true });
            // the instance folder is cached now
            await cache.get([panel('P', [page({ origin: { kind: 'global' } })])]);
            expect(requests).to.have.length(3);
            cache.clear();
            await cache.get(scriptPanels);
            expect(requests).to.have.length(4);
        });

        it('reads nothing when every panel uses no script or no page comes from a script', async () => {
            const { cache, requests } = setup();
            const global = page({ origin: { kind: 'global' } });
            expect(await cache.get([panel('A', [global], { noScript: true }), panel('B', [], { noScript: true })])).to
                .be.undefined;
            expect(await cache.get([panel('A', [page()])])).to.be.undefined;
            expect(await cache.get([])).to.be.undefined;
            expect(requests).to.have.length(0);
            // one panel with a script: the global page of the other one finds its script
            await cache.get([panel('A', [global], { noScript: true }), panel('B', [page()])]);
            expect(requests).to.deep.equal([{ ids: new Set(), folder: true }]);
        });

        it('reads again when nothing was read', async () => {
            const { cache, requests } = setup(new Map());
            await cache.get(scriptPanels);
            await cache.get(scriptPanels);
            expect(requests).to.have.length(2);
        });

        it('gives the same answer with the cached index', async () => {
            const plain = collectStateUsages(scriptPanels, { ...OPTIONS, scripts });
            const index = await setup().cache.get(scriptPanels);
            expect(collectStateUsages(scriptPanels, { ...OPTIONS, scripts: index })).to.deep.equal(plain);
            expect(collectStateUsages(scriptPanels, { ...OPTIONS, scripts: index })).to.deep.equal(plain);
            expect(plain[0].link).to.equal('#tab-javascript/script/script.js.ns.p/3');
        });
    });

    describe('stateUsagePlain', () => {
        it('turns data items into their options and drops other class instances', () => {
            class Item {
                options = { type: 'state', dp: 'a.0.b' };
                parent: unknown = this;
            }
            class Other {
                x = 1;
            }
            expect(stateUsagePlain({ data: { v: new Item(), o: new Other() }, list: [new Item()] })).to.deep.equal({
                data: { v: { type: 'state', dp: 'a.0.b' }, o: undefined },
                list: [{ type: 'state', dp: 'a.0.b' }],
            });
        });
    });

    describe('deep links', () => {
        it('build and parse a page link with item', () => {
            const link = buildConfigDeepLink(NS, { tab: '_pageConfig', page: 'Wohn zimmer', index: 3 });
            expect(link).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_pageConfig/Wohn%20zimmer/3',
            );
            expect(parseConfigDeepLink(link)).to.deep.equal({ tab: '_pageConfig', page: 'Wohn zimmer', index: 3 });
            expect(stripConfigDeepLink(link)).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_pageConfig',
            );
        });
        it('build and parse a screensaver link', () => {
            const link = buildConfigDeepLink(NS, { tab: '_screensaver', name: 'S', area: 'bottom', index: 0 });
            expect(parseConfigDeepLink(link)).to.deep.equal({
                tab: '_screensaver',
                name: 'S',
                area: 'bottom',
                index: 0,
            });
            expect(parseConfigDeepLink(buildConfigDeepLink(NS, { tab: '_screensaver', name: 'S' }))).to.deep.equal({
                tab: '_screensaver',
                name: 'S',
            });
        });
        it('build and parse a link to a weather item of a screensaver, unknown items fall back to the entry', () => {
            const link = buildConfigDeepLink(NS, { tab: '_screensaver', name: 'S 1', weather: 'forecastDay2' });
            expect(link).to.equal(
                '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/S%201/weather/forecastDay2',
            );
            expect(parseConfigDeepLink(link)).to.deep.equal({
                tab: '_screensaver',
                name: 'S 1',
                weather: 'forecastDay2',
            });
            expect(
                parseConfigDeepLink(buildConfigDeepLink(NS, { tab: '_screensaver', name: 'S', weather: 'favorit' })),
            ).to.deep.equal({ tab: '_screensaver', name: 'S', weather: 'favorit' });
            expect(
                parseConfigDeepLink(
                    '#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_screensaver/S/weather/x',
                ),
            ).to.deep.equal({ tab: '_screensaver', name: 'S' });
        });
        it('nothing for a plain tab hash', () => {
            expect(
                parseConfigDeepLink('#tab-instances/config/system.adapter.nspanel-lovelace-ui.0/_pageConfig'),
            ).to.equal(undefined);
            expect(parseConfigDeepLink('#tab-objects')).to.equal(undefined);
        });
    });

    describe('request', () => {
        it('reads the request loosely', () => {
            expect(toStateUsagesRequest({ ids: ['a', 3, ''], lang: 'de' })).to.deep.equal({ ids: ['a'], lang: 'de' });
            expect(toStateUsagesRequest(null)).to.deep.equal({});
        });
    });
});
