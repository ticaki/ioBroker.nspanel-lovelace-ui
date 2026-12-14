/**
 * Long press of a screensaver indicator that opens a popup (ScreensaverEntityLongPressPopup): the config manager builds
 * the page item of the channel / device above the state like a page item of that channel, appends it behind all other
 * items without a place and gives the indicator its index (`longPressPopup`).
 */
import { expect } from 'chai';
import { StatesControler } from '../controller/states-controller';
import { ConfigManager } from './config-manager';
import { screensaverItemToScript } from '../configuration/admin-screensaver-item';
import { emptyScreensaverEntry, isScreensaverPopupChannelRole, type ScreensaverEntry } from '../types/adminShareConfig';
import { buildScreensaverScriptConfig } from '../configuration/admin-screensaver';

type ObjectDB = Record<string, ioBroker.Object>;

const BLIND = 'alias.0.kueche.Rollladen';
const LIGHT = 'alias.0.kueche.Licht';
const INFO = 'alias.0.kueche.Info';

function state(id: string, common: Partial<ioBroker.StateCommon>): ioBroker.Object {
    return {
        _id: id,
        type: 'state',
        common: { name: id.split('.').pop() ?? id, read: true, write: true, type: 'number', role: 'state', ...common },
        native: {},
    };
}

function channel(id: string, role: string, name: string): ioBroker.Object {
    return { _id: id, type: 'channel', common: { name, role }, native: {} };
}

function database(): ObjectDB {
    return {
        [BLIND]: channel(BLIND, 'blind', 'Rollladen Küche'),
        [`${BLIND}.ACTUAL`]: state(`${BLIND}.ACTUAL`, { role: 'value.blind', unit: '%' }),
        [`${BLIND}.SET`]: state(`${BLIND}.SET`, { role: 'level.blind' }),
        [`${BLIND}.CLOSE`]: state(`${BLIND}.CLOSE`, { role: 'button.close.blind', type: 'boolean' }),
        [`${BLIND}.OPEN`]: state(`${BLIND}.OPEN`, { role: 'button.open.blind', type: 'boolean' }),
        [`${BLIND}.STOP`]: state(`${BLIND}.STOP`, { role: 'button.stop.blind', type: 'boolean' }),
        [LIGHT]: channel(LIGHT, 'light', 'Licht Küche'),
        [`${LIGHT}.SET`]: state(`${LIGHT}.SET`, { role: 'switch.light', type: 'boolean' }),
        [`${LIGHT}.ON_ACTUAL`]: state(`${LIGHT}.ON_ACTUAL`, { role: 'sensor.light', type: 'boolean', write: false }),
        [INFO]: channel(INFO, 'info', 'Info'),
        [`${INFO}.ACTUAL`]: state(`${INFO}.ACTUAL`, { role: 'state', type: 'string', write: false }),
        'alias.0.kueche.Taster': state('alias.0.kueche.Taster', { role: 'button', type: 'boolean' }),
    };
}

function fakeAdapter(warnings: string[]): any {
    const noop = (): void => undefined;
    const objects = database();
    return {
        namespace: 'nspanel-lovelace-ui.0',
        language: 'de',
        unload: false,
        library: { getLocalLanguage: (): string => 'de' },
        log: { silly: noop, debug: noop, info: noop, warn: (m: string): number => warnings.push(m), error: noop },
        config: { panels: [], testCase: false, shutterClosedIsZero: false },
        setInterval: (): number => 1,
        clearInterval: noop,
        setTimeout: (): number => 1,
        clearTimeout: noop,
        getForeignObjectAsync: async (id: string): Promise<ioBroker.Object | null> =>
            objects[id] ? structuredClone(objects[id]) : null,
        getForeignObjectsAsync: async (): Promise<ObjectDB> => structuredClone(objects),
        getEnumsAsync: async (): Promise<Record<string, Record<string, never>>> => ({
            'enum.rooms': {},
            'enum.functions': {},
        }),
        getForeignStateAsync: async (): Promise<null> => null,
        getForeignStatesAsync: async (): Promise<Record<string, never>> => ({}),
        getStateAsync: async (): Promise<null> => null,
        getObjectViewAsync: async (): Promise<{ rows: never[] }> => ({ rows: [] }),
        subscribeForeignStatesAsync: async (): Promise<void> => undefined,
        unsubscribeForeignStatesAsync: async (): Promise<void> => undefined,
    };
}

function manager(warnings: string[] = []): ConfigManager {
    StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
    StatesControler.tempObjectDBTimeout = undefined;
    return new ConfigManager(fakeAdapter(warnings), true);
}

const script = (entity: Partial<ScriptConfig.ScreenSaverElement>): ScriptConfig.ScreenSaverElement =>
    ({ type: 'script', ScreensaverEntityText: '', ...entity }) as ScriptConfig.ScreenSaverElement;

describe('lib/classes/config-manager - popup on a long press of an indicator', () => {
    it('the page item of the light channel above the state', async () => {
        const item: any = await manager().getScreensaverIndicatorPopup(
            script({ ScreensaverEntity: `${LIGHT}.ON_ACTUAL`, ScreensaverEntityLongPressPopup: true }),
        );
        expect(item?.type).to.equal('light');
        expect(item?.modeScr).to.equal(undefined);
    });

    it('the blind channel itself as ScreensaverEntity: the popup of that channel', async () => {
        const item: any = await manager().getScreensaverIndicatorPopup(
            script({ ScreensaverEntity: BLIND, ScreensaverEntityLongPressPopup: true }),
        );
        expect(item?.type).to.equal('shutter2');
        expect(item?.role).to.equal('blind');
    });

    it('a channel as ScreensaverEntity or dpInit is the device itself, not the object above it', async () => {
        const fromScript: any = await manager().getScreensaverIndicatorPopup(
            script({ ScreensaverEntity: LIGHT, ScreensaverEntityLongPressPopup: true }),
        );
        expect(fromScript?.type).to.equal('light');
        const fromTemplate: any = await manager().getScreensaverIndicatorPopup({
            type: 'template',
            template: 'text.window.isOpen',
            dpInit: BLIND,
            modeScr: 'indicator',
            ScreensaverEntityLongPressPopup: true,
        });
        expect(fromTemplate?.type).to.equal('shutter2');
        const warnings: string[] = [];
        expect(
            await manager(warnings).getScreensaverIndicatorPopup(
                script({ ScreensaverEntity: INFO, ScreensaverEntityLongPressPopup: true }),
            ),
        ).to.equal(null);
        expect(warnings.some(w => w.includes(`the channel ${INFO} `))).to.equal(true);
    });

    it('a template element takes the channel above dpInit', async () => {
        const item: any = await manager().getScreensaverIndicatorPopup({
            type: 'template',
            template: 'text.window.isOpen',
            dpInit: `${BLIND}.ACTUAL`,
            modeScr: 'indicator',
            ScreensaverEntityLongPressPopup: true,
        });
        expect(item?.type).to.equal('shutter2');
    });

    it('nothing without the field, with another long press or for a channel without popup', async () => {
        expect(
            await manager().getScreensaverIndicatorPopup(script({ ScreensaverEntity: `${LIGHT}.ON_ACTUAL` })),
        ).to.equal(null);
        expect(
            await manager().getScreensaverIndicatorPopup(
                script({
                    ScreensaverEntity: `${LIGHT}.ON_ACTUAL`,
                    ScreensaverEntityLongPressPopup: true,
                    ScreensaverEntityLongPressNaviToPage: 'kueche',
                }),
            ),
        ).to.equal(null);
        const warnings: string[] = [];
        expect(
            await manager(warnings).getScreensaverIndicatorPopup(
                script({ ScreensaverEntity: `${INFO}.ACTUAL`, ScreensaverEntityLongPressPopup: true }),
            ),
        ).to.equal(null);
        expect(warnings.some(w => w.includes('has no popup'))).to.equal(true);
    });

    it('a state without channel above it: a warning, no popup', async () => {
        const warnings: string[] = [];
        expect(
            await manager(warnings).getScreensaverIndicatorPopup(
                script({ ScreensaverEntity: 'alias.0.kueche.Taster', ScreensaverEntityLongPressPopup: true }),
            ),
        ).to.equal(null);
        expect(warnings.some(w => w.includes('no channel or device'))).to.equal(true);
    });

    it('getScreensaverConfig: the item comes behind all others without a place, the indicator knows its index', async () => {
        const { configArray } = await manager().getScreensaverConfig({
            indicatorScreensaverEntity: [
                script({ ScreensaverEntity: `${INFO}.ACTUAL` }),
                script({ ScreensaverEntity: `${LIGHT}.ON_ACTUAL`, ScreensaverEntityLongPressPopup: true }),
            ],
        } as unknown as ScriptConfig.Config);
        const items: any[] = configArray.pageItems ?? [];
        const indicators = items.filter(i => i.modeScr === 'indicator');
        expect(indicators).to.have.length(2);
        expect(indicators[0].longPressPopup).to.equal(undefined);
        const index = indicators[1].longPressPopup;
        expect(index).to.equal(items.length - 1);
        expect(items[index].type).to.equal('light');
        expect(items[index].modeScr).to.equal(undefined);
    });
});

describe('lib/classes/config-manager - long press "only trigger the state"', () => {
    it('isScreensaverLongPressTrigger: only without button, switch, page and popup, never for a native element', () => {
        const trigger = { ScreensaverEntity: 'alias.0.kueche.Taster', ScreensaverEntityLongPressTrigger: true };
        expect(ConfigManager.isScreensaverLongPressTrigger(script(trigger))).to.equal(true);
        expect(
            ConfigManager.isScreensaverLongPressTrigger(script({ ...trigger, ScreensaverEntityLongPressButton: 'a' })),
        ).to.equal(false);
        expect(
            ConfigManager.isScreensaverLongPressTrigger(script({ ...trigger, ScreensaverEntityLongPressPopup: true })),
        ).to.equal(false);
        expect(ConfigManager.isScreensaverLongPressTrigger(script({ ScreensaverEntity: 'x' }))).to.equal(false);
        expect(ConfigManager.isScreensaverLongPressTrigger({ type: 'native', native: {} } as any)).to.equal(false);
    });

    it('getScreensaverConfig: the indicator gets longPressTrigger, the field does not reach a template item', async () => {
        const { configArray } = await manager().getScreensaverConfig({
            indicatorScreensaverEntity: [
                script({ ScreensaverEntity: `${INFO}.ACTUAL` }),
                script({ ScreensaverEntity: `${INFO}.ACTUAL`, ScreensaverEntityLongPressTrigger: true }),
            ],
        } as unknown as ScriptConfig.Config);
        const indicators = (configArray.pageItems ?? []).filter(i => i.modeScr === 'indicator');
        expect(indicators).to.have.length(2);
        expect(indicators[0].longPressTrigger).to.equal(undefined);
        expect(indicators[1].longPressTrigger).to.equal(true);
    });
});

describe('lib/configuration/admin-screensaver-item - long press popup', () => {
    it('kind popup becomes ScreensaverEntityLongPressPopup', () => {
        const e = screensaverItemToScript({ state: `${LIGHT}.ON_ACTUAL`, longPress: { kind: 'popup' } }, 'indicator');
        expect(e.type === 'script' && e.ScreensaverEntityLongPressPopup).to.equal(true);
        const bottom = screensaverItemToScript({ state: `${LIGHT}.ON_ACTUAL`, longPress: { kind: 'popup' } }, 'bottom');
        expect(bottom.type === 'script' && bottom.ScreensaverEntityLongPressPopup).to.equal(undefined);
    });

    it('kind trigger becomes ScreensaverEntityLongPressTrigger, on the indicator only', () => {
        const e = screensaverItemToScript({ state: `${INFO}.ACTUAL`, longPress: { kind: 'trigger' } }, 'indicator');
        expect(e.type === 'script' && e.ScreensaverEntityLongPressTrigger).to.equal(true);
        const t = screensaverItemToScript(
            { state: 'bydhvs.0', template: 'text.battery.bydhvs', longPress: { kind: 'trigger' } },
            'indicator',
        );
        expect(t.type === 'template' && t.ScreensaverEntityLongPressTrigger).to.equal(true);
        const bottom = screensaverItemToScript({ state: `${INFO}.ACTUAL`, longPress: { kind: 'trigger' } }, 'bottom');
        expect(bottom.type === 'script' && bottom.ScreensaverEntityLongPressTrigger).to.equal(undefined);
    });

    it('the channel roles with a popup', () => {
        for (const role of ['light', 'dimmer', 'ct', 'rgb', 'rgbSingle', 'hue', 'blind', 'lock']) {
            expect(isScreensaverPopupChannelRole(role), role).to.equal(true);
        }
        for (const role of ['level.mode.fan', 'select', 'level.timer']) {
            expect(isScreensaverPopupChannelRole(role), role).to.equal(true);
        }
        for (const role of ['info', 'socket', 'button', 'gate', 'thermostat', '', undefined]) {
            expect(isScreensaverPopupChannelRole(role), String(role)).to.equal(false);
        }
    });
});

describe('lib/classes/config-manager - pinned indicator and bottom (admin `pinned`)', () => {
    it('admin list -> script -> page item: the slot is the index of the admin list, empty places included', async () => {
        const entry = {
            ...emptyScreensaverEntry('Pin', 'tiles'),
            panels: ['NSPanel_1'],
            indicator: [
                undefined,
                { state: `${INFO}.ACTUAL` },
                { state: `${INFO}.ACTUAL`, pinned: true },
                undefined,
                { state: BLIND, template: 'text.window.isOpen', pinned: true },
            ],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const { configArray } = await manager().getScreensaverConfig(config);
        const indicators = (configArray.pageItems ?? []).filter(i => i.modeScr === 'indicator');
        expect(indicators).to.have.length(3);
        expect(indicators.map(i => i.pinnedSlot)).to.deep.equal([undefined, 2, 4]);
    });

    it('bottom: the slot is the index of the admin list, the gaps are dropped, no warning about them', async () => {
        const entry = {
            ...emptyScreensaverEntry('Pin', 'tiles'),
            panels: ['NSPanel_1'],
            bottom: [{ state: `${INFO}.ACTUAL` }, undefined, { state: `${INFO}.ACTUAL`, pinned: true }],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const { configArray, messages } = await manager().getScreensaverConfig(config);
        const bottom = (configArray.pageItems ?? []).filter(i => i.modeScr === 'bottom');
        expect(bottom).to.have.length(2);
        expect(bottom.map(i => i.pinnedSlot)).to.deep.equal([undefined, 2]);
        expect(messages.filter(m => m.includes('bottomScreensaverEntity'))).to.deep.equal([]);
    });

    it('bottom without a pin: the items move up as before', async () => {
        const entry = {
            ...emptyScreensaverEntry('NoPin', 'tiles'),
            panels: ['NSPanel_1'],
            bottom: [undefined, { state: `${INFO}.ACTUAL` }, undefined, { state: `${INFO}.ACTUAL` }],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const { configArray } = await manager().getScreensaverConfig(config);
        const bottom = (configArray.pageItems ?? []).filter(i => i.modeScr === 'bottom');
        expect(bottom).to.have.length(2);
        expect(bottom.map(i => i.pinnedSlot)).to.deep.equal([undefined, undefined]);
    });

    it('an element of the left list never gets a slot', async () => {
        const { configArray } = await manager().getScreensaverConfig({
            leftScreensaverEntity: [
                undefined,
                script({ ScreensaverEntity: `${INFO}.ACTUAL`, ScreensaverEntityPinned: true }),
            ],
        } as unknown as ScriptConfig.Config);
        const left = (configArray.pageItems ?? []).filter(i => i.modeScr === 'left');
        expect(left).to.have.length(1);
        expect(left[0].pinnedSlot).to.equal(undefined);
    });
});

describe('lib/classes/config-manager - weather items of the bottom list (admin `weather`)', () => {
    const bottomOf = async (
        bottom: ScreensaverEntry['bottom'],
        weatherEntity: string,
        extra: Partial<ScreensaverEntry> = {},
    ): Promise<{ items: any[]; messages: string[] }> => {
        const entry = {
            ...emptyScreensaverEntry('Wetter', 'tiles'),
            panels: ['NSPanel_1'],
            bottom,
            weatherEntity,
            ...extra,
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const { configArray, messages } = await manager().getScreensaverConfig(config, [], {
            weatherEntityFixed: true,
        });
        return { items: (configArray.pageItems ?? []).filter(i => i.modeScr === 'bottom'), messages };
    };

    it('a weather item stands at its place of the list, around a pinned item, nothing is appended', async () => {
        const { items } = await bottomOf(
            [
                { state: '', weather: 'windSpeed' },
                { state: `${INFO}.ACTUAL`, pinned: true },
                { state: '', weather: 'sunriseSet' },
            ],
            'brightsky.0',
        );
        expect(items.map(i => i.weatherItem ?? 'own')).to.deep.equal(['windSpeed', 'own', 'sunriseSet']);
        expect(items.map(i => i.adminIndex)).to.deep.equal([0, 1, 2]);
        expect(items.map(i => i.pinnedSlot)).to.deep.equal([undefined, 1, undefined]);
        expect(items[0]).to.deep.include({
            template: 'text.brightsky.windspeed',
            dpInit: '/^brightsky\\.0\\.current./',
        });
    });

    it('a weather item is never pinned', async () => {
        const { items } = await bottomOf([undefined, { state: '', weather: 'windSpeed', pinned: true }], 'brightsky.0');
        expect(items).to.have.length(1);
        expect(items[0].pinnedSlot).to.equal(undefined);
    });

    it('a key the weather adapter does not offer is left out without a warning, the others move up', async () => {
        const { items, messages } = await bottomOf(
            [
                { state: '', weather: 'solar' },
                { state: '', weather: 'uvIndex' },
            ],
            'accuweather.0',
        );
        expect(items.map(i => i.weatherItem)).to.deep.equal(['uvIndex']);
        expect(messages.filter(m => m.includes('bottomScreensaverEntity'))).to.deep.equal([]);
        const none = await bottomOf([{ state: '', weather: 'uvIndex' }], '');
        expect(none.items).to.deep.equal([]);
    });

    it('a weather item in another area than bottom is ignored', async () => {
        const entry = {
            ...emptyScreensaverEntry('Wetter', 'advanced'),
            panels: ['NSPanel_1'],
            left: [{ state: '', weather: 'windSpeed' as const }],
            weatherEntity: 'brightsky.0',
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        expect(config.leftScreensaverEntity).to.deep.equal([undefined]);
    });

    it('legacy entry: the weather items of weatherAddDefaultItems come behind the last own item as before', async () => {
        const { items } = await bottomOf([{ state: `${INFO}.ACTUAL` }, undefined], 'brightsky.0', {
            weatherAddDefaultItems: { windSpeed: true, sunriseSet: true },
        });
        expect(items.map(i => i.weatherItem ?? 'own')).to.deep.equal(['own', 'sunriseSet', 'windSpeed']);
    });

    it('script: weatherAddDefaultItems still appends the items behind all items', async () => {
        const { configArray } = await manager().getScreensaverConfig(
            {
                weatherEntity: 'brightsky.0.',
                weatherAddDefaultItems: { windSpeed: true, sunriseSet: true },
                bottomScreensaverEntity: [script({ ScreensaverEntity: `${INFO}.ACTUAL` })],
                indicatorScreensaverEntity: [script({ ScreensaverEntity: `${INFO}.ACTUAL` })],
            } as unknown as ScriptConfig.Config,
            [],
            { weatherEntityFixed: true },
        );
        const items: any[] = (configArray.pageItems ?? []).filter(i => i.modeScr !== 'time' && i.modeScr !== 'date');
        expect(items.map(i => `${i.modeScr}:${i.weatherItem ?? 'own'}`)).to.deep.equal([
            'bottom:own',
            'indicator:own',
            'favorit:favorit',
            'bottom:sunriseSet',
            'bottom:windSpeed',
        ]);
    });
});

describe('lib/classes/config-manager - indicator text below the icon (admin `showText`)', () => {
    it('admin list -> script -> page item: screensaverShowText on the indicators with the option, state and template', async () => {
        const entry = {
            ...emptyScreensaverEntry('Text', 'tiles'),
            panels: ['NSPanel_1'],
            indicator: [
                { state: `${INFO}.ACTUAL` },
                { state: `${INFO}.ACTUAL`, showText: true },
                { state: BLIND, template: 'text.window.isOpen', showText: true },
            ],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const { configArray } = await manager().getScreensaverConfig(config);
        const indicators = (configArray.pageItems ?? []).filter(i => i.modeScr === 'indicator');
        expect(indicators).to.have.length(3);
        expect(indicators.map(i => i.screensaverShowText)).to.deep.equal([undefined, true, true]);
        // the field of the element does not reach the runtime item of the template
        expect(indicators[2]).to.not.have.property('ScreensaverEntityShowText');
    });

    it('own text (headline): a state is the shown value, a text a constant, empty no text - never the name', async () => {
        const entry = {
            ...emptyScreensaverEntry('Text', 'tiles'),
            panels: ['NSPanel_1'],
            indicator: [
                { state: `${INFO}.ACTUAL`, showText: true },
                { state: `${INFO}.ACTUAL`, showText: true, headline: 'Außen' },
                { state: `${INFO}.ACTUAL`, showText: true, headline: `${BLIND}.ACTUAL` },
                { state: `${INFO}.ACTUAL`, showText: true, headline: `${BLIND}.ACTUAL`, unit: ' Pa', decimals: 1 },
                { state: `${LIGHT}.SET`, showText: true, headline: `${LIGHT}.ON_ACTUAL`, textOn: 'an', textOff: 'aus' },
                { state: `${INFO}.ACTUAL`, headline: 'Außen' },
                { state: `${BLIND}.ACTUAL`, showText: true, headline: `${INFO}.ACTUAL`, unit: ' Pa', decimals: 1 },
                { state: `${LIGHT}.SET`, showText: true, textOn: 'an' },
                { state: `${LIGHT}.SET`, showText: true },
                { state: `${LIGHT}.SET`, showText: true, headline: 'Licht' },
            ],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        const elements = config.indicatorScreensaverEntity as ScriptConfig.ScreenSaverElement[];
        expect(elements.map(e => ('ScreensaverEntityText' in e ? e.ScreensaverEntityText : undefined))).to.deep.equal([
            '',
            'Außen',
            `${BLIND}.ACTUAL`,
            `${BLIND}.ACTUAL`,
            `${LIGHT}.ON_ACTUAL`,
            'Außen',
            `${INFO}.ACTUAL`,
            '',
            '',
            'Licht',
        ]);
        const { configArray } = await manager().getScreensaverConfig(config);
        type Shown = {
            text?: { true?: unknown };
            entity2?: { value?: unknown; unit?: unknown; decimal?: unknown };
            text1?: unknown;
        };
        const data = (configArray.pageItems ?? []).filter(i => i.modeScr === 'indicator').map(i => i.data as Shown);
        // empty: the indicator's own value, no text
        expect(data[0].text).to.equal(undefined);
        expect(data[0].entity2?.value).to.deep.equal({ type: 'state', dp: `${INFO}.ACTUAL` });
        // fixed text: a constant, the value stays
        expect(data[1].text?.true).to.deep.equal({ type: 'const', constVal: 'Außen' });
        // state: the source of the shown value (triggers), unit of that state, no headline
        expect(data[2].text).to.equal(undefined);
        expect(data[2].entity2?.value).to.deep.equal({ type: 'triggered', dp: `${BLIND}.ACTUAL` });
        expect(data[2].entity2?.unit).to.deep.equal({ type: 'const', constVal: '%' });
        // the unit and decimal places of the item win over those of the state
        expect(data[3].entity2?.unit).to.deep.equal({ type: 'const', constVal: ' Pa' });
        expect(data[3].entity2?.decimal).to.deep.equal({ type: 'const', constVal: 1 });
        // boolean state as text: never true / false - no value, no on / off text: an empty line
        expect(data[4].entity2?.value).to.equal(undefined);
        expect(data[4].text1).to.equal(undefined);
        expect(data[4].text).to.equal(undefined);
        // string state as text: unit and decimal places of the item do not apply, its own unit (none)
        expect(data[6].entity2?.value).to.deep.equal({ type: 'triggered', dp: `${INFO}.ACTUAL` });
        expect(data[6].entity2).to.not.have.any.keys('unit', 'decimal', 'factor', 'minScale', 'maxScale');
        // boolean indicator, empty text field: only the on / off text that is set, the other one empty
        expect(data[7].entity2?.value).to.equal(undefined);
        expect(data[7].text1).to.deep.equal({
            true: { type: 'const', constVal: 'an' },
            false: { type: 'const', constVal: '' },
        });
        // without any on / off text: nothing, not true / false
        expect(data[8].entity2?.value).to.equal(undefined);
        expect(data[8].text1).to.equal(undefined);
        // a fixed text whatever the state holds
        expect(data[9].text?.true).to.deep.equal({ type: 'const', constVal: 'Licht' });
        // without showText the headline stays the (unused) headline
        expect(data[5].text?.true).to.deep.equal({ type: 'const', constVal: 'Außen' });
    });

    it('an element of the bottom list never gets it', async () => {
        const { configArray } = await manager().getScreensaverConfig({
            bottomScreensaverEntity: [script({ ScreensaverEntity: `${INFO}.ACTUAL`, ScreensaverEntityShowText: true })],
        } as unknown as ScriptConfig.Config);
        const bottom = (configArray.pageItems ?? []).filter(i => i.modeScr === 'bottom');
        expect(bottom).to.have.length(1);
        expect(bottom[0].screensaverShowText).to.equal(undefined);
    });
});
