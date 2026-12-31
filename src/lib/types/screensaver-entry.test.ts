import { expect } from 'chai';
import {
    conditionExpressionText,
    conditionValueText,
    emptyScreensaverEntry,
    normalizeScreensaverEntry,
    rawItemCondition,
    screensaverAlternateItems,
    screensaverItemCondition,
    formatEntryNumber,
    hardwarePanelModels,
    isPanelModel,
    isWebPanelModel,
    menuCardGridColumns,
    menuCardItemLimits,
    panelModels,
    screensaverNotifyLines,
    screensaverAreas,
    screensaverCardOfMode,
    screensaverItemFields,
    screensaverItemSource,
    screensaverMaxEntries,
    screensaverModes,
    screensaverSlotLimits,
    screensaverWeatherAdapterOf,
    screensaverWeatherAdapters,
    screensaverWeatherItemInAll,
    screensaverWeatherItemKeys,
    screensaverWeatherItemLabel,
    screensaverWeatherItemsOfAdapter,
    screensaverWeatherItemsOn,
    screensaverAddWeatherItems,
    screensaverPlaceWeatherItems,
    screensaverBottomWeatherKeys,
    screensaverRemoveWeatherItem,
} from './adminShareConfig';
import { ScreenSaverConst, weatherEntities } from '../const/definition';
import { screensaverWeatherItemSources } from '../classes/screensaver-weather-items';
import type { NSpanelModel, ScreensaverModeType } from './types';
import type {
    ScreensaverEntry,
    ScreensaverItemConfig,
    ScreensaverMode,
    ScreensaverPanelModel,
    ScreensaverWeatherItemKey,
} from './adminShareConfig';
import { pageItemTemplates } from '../templates/templateArray';

// adminShareConfig.ts must not import types.ts (admin bundle) - these assignments fail to compile
// as soon as the literal unions drift apart in either direction.
const modeToAdapter: ScreensaverModeType = 'standard';
const modeToAdmin: ScreensaverMode = 'standard';
const modelToAdapter: NSpanelModel = 'eu';
const modelToAdmin: ScreensaverPanelModel = 'eu';
const weatherKeyAdmin: ScreensaverWeatherItemKey = screensaverWeatherItemKeys[0];
const weatherKeyToAdapter: keyof ScriptConfig.WeatherAddDefaultItemsJson = weatherKeyAdmin;
const weatherKeyToAdmin: ScreensaverWeatherItemKey = weatherKeyToAdapter;
void [modeToAdapter, modeToAdmin, modelToAdapter, modelToAdmin, weatherKeyToAdapter, weatherKeyToAdmin];

// a template item of the admin is a ScreenSaverElement of type template: `state` is the `dpInit`
const templateItem: ScreensaverItemConfig = { state: 'alias.0.window', template: 'text.window.isOpen' };
const templateToScript: ScriptConfig.ScreenSaverElement = {
    type: 'template',
    template: templateItem.template ?? '',
    dpInit: templateItem.state,
    modeScr: 'bottom',
    enabled: templateItem.enabled,
    visibleCondition: templateItem.visibleCondition,
};
void templateToScript;

describe('lib/types - screensaver entry (admin tab)', () => {
    it('keeps the slot limits equal to ScreenSaverConst of the adapter', () => {
        // The admin bundle must not import definition.ts (it pulls the adapter constants into the
        // browser), so the limits are copied - this test is the guard that both stay the same.
        for (const mode of screensaverModes) {
            for (const area of [...screensaverAreas, 'mricon'] as const) {
                expect(screensaverSlotLimits[mode][area], `${mode}/${area}`).to.deep.equal(
                    ScreenSaverConst[mode][area].maxEntries,
                );
            }
        }
    });

    it('falls back to the eu value for models without an own limit', () => {
        expect(screensaverMaxEntries('easyview', 'bottom', 'us-p')).to.equal(4);
        expect(screensaverMaxEntries('easyview', 'bottom', 'us-l')).to.equal(3);
        expect(screensaverMaxEntries('advanced', 'bottom', 'us-p')).to.equal(6);
        expect(screensaverMaxEntries('standard', 'left')).to.equal(0);
        expect(screensaverMaxEntries('tiles', 'bottom')).to.equal(5);
        expect(screensaverMaxEntries('tiles', 'bottom', 'us-l')).to.equal(5);
        expect(screensaverMaxEntries('tiles', 'bottom', 'us-p')).to.equal(4);
        expect(screensaverMaxEntries('tiles', 'indicator')).to.equal(7);
        expect(screensaverMaxEntries('tiles', 'indicator', 'us-l')).to.equal(7);
        expect(screensaverMaxEntries('tiles', 'indicator', 'us-p')).to.equal(8);
        expect(screensaverMaxEntries('tiles', 'favorit')).to.equal(0);
        expect(screensaverMaxEntries('tiles', 'mricon')).to.equal(2);
    });

    it('knows the places of the smartphone models web-l and web-p', () => {
        expect(screensaverMaxEntries('standard', 'bottom', 'web-l')).to.equal(6);
        expect(screensaverMaxEntries('standard', 'bottom', 'web-p')).to.equal(8);
        expect(screensaverMaxEntries('alternate', 'bottom', 'web-l')).to.equal(5);
        expect(screensaverMaxEntries('alternate', 'bottom', 'web-p')).to.equal(7);
        expect(screensaverMaxEntries('advanced', 'indicator', 'web-l')).to.equal(8);
        expect(screensaverMaxEntries('advanced', 'indicator', 'web-p')).to.equal(12);
        expect(screensaverMaxEntries('advanced', 'left', 'web-l')).to.equal(3);
        expect(screensaverMaxEntries('advanced', 'left', 'web-p')).to.equal(4);
        expect(screensaverMaxEntries('easyview', 'bottom', 'web-l')).to.equal(4);
        expect(screensaverMaxEntries('easyview', 'bottom', 'web-p')).to.equal(8);
        expect(screensaverMaxEntries('tiles', 'bottom', 'web-l')).to.equal(7);
        expect(screensaverMaxEntries('tiles', 'indicator', 'web-l')).to.equal(11);
        expect(screensaverMaxEntries('tiles', 'indicator', 'web-p')).to.equal(8);
        // places not named in the table stay as eu
        expect(screensaverMaxEntries('standard', 'favorit', 'web-p')).to.equal(1);
        expect(screensaverMaxEntries('alternate', 'alternate', 'web-l')).to.equal(1);
        expect(screensaverMaxEntries('tiles', 'mricon', 'web-p')).to.equal(2);
    });

    it('tells the panel models and the web models apart', () => {
        for (const model of panelModels) {
            expect(isPanelModel(model), model).to.equal(true);
            const toAdapter: NSpanelModel = model;
            void toAdapter;
        }
        expect(isPanelModel('us')).to.equal(false);
        expect(isPanelModel(undefined)).to.equal(false);
        expect(hardwarePanelModels).to.not.include('web-p');
        expect(hardwarePanelModels).to.not.include('web-l');
        expect(isWebPanelModel('web-p')).to.equal(true);
        expect(isWebPanelModel('us-p')).to.equal(false);
    });

    it('has the menu card items per model of SMARTPHONE.md', () => {
        expect(menuCardItemLimits.cardGrid2).to.deep.equal({
            eu: 8,
            'us-l': 8,
            'us-p': 9,
            'web-l': 10,
            'web-p': 15,
            knob: 20,
        });
        expect(menuCardItemLimits.cardEntities['web-p']).to.equal(8);
        expect(menuCardItemLimits.cardSchedule['web-p']).to.equal(11);
        for (const card of ['cardGrid', 'cardGrid2', 'cardGrid3'] as const) {
            for (const model of panelModels) {
                // columns x rows fill the page exactly
                expect(menuCardItemLimits[card][model] % menuCardGridColumns[card][model], `${card}/${model}`).to.equal(
                    0,
                );
            }
        }
    });

    it('maps the five versions to the four cards like screensaver.ts', () => {
        expect(screensaverCardOfMode('standard')).to.equal('screensaver');
        expect(screensaverCardOfMode('alternate')).to.equal('screensaver');
        expect(screensaverCardOfMode('advanced')).to.equal('screensaver2');
        expect(screensaverCardOfMode('easyview')).to.equal('screensaver3');
        expect(screensaverCardOfMode('tiles')).to.equal('screensaver5');
    });

    it('creates an entry without panels and items', () => {
        const entry = emptyScreensaverEntry('Wohnzimmer');
        expect(entry.name).to.equal('Wohnzimmer');
        expect(entry.mode).to.equal('standard');
        expect(entry.panels).to.deep.equal([]);
        expect(entry.left).to.deep.equal([]);
        expect(entry.bottom).to.deep.equal([]);
        expect(entry.indicator).to.deep.equal([]);
        expect(entry.favorit).to.equal(undefined);
        expect(entry.rotationTime).to.equal(0);
        expect(emptyScreensaverEntry('x', 'advanced').mode).to.equal('advanced');
    });

    it('shows the fields of a place the panel uses there', () => {
        expect(screensaverItemFields('bottom')).to.deep.equal({
            headline: true,
            value: true,
            text: true,
            action: false,
        });
        expect(screensaverItemFields('left').headline).to.equal(false);
        expect(screensaverItemFields('favorit').value).to.equal(true);
        expect(screensaverItemFields('indicator')).to.deep.equal({
            headline: false,
            value: false,
            text: false,
            action: true,
        });
    });

    it('returns a fresh object on every call', () => {
        const a = emptyScreensaverEntry('a');
        const b = emptyScreensaverEntry('a');
        expect(a).to.not.equal(b);
        expect(a.bottom).to.not.equal(b.bottom);
    });

    it('turns a legacy single alternate item into a list, keeps current entries as they are', () => {
        const item: ScreensaverItemConfig = { state: 'a.0.b' };
        expect(screensaverAlternateItems(item)).to.deep.equal([item]);
        expect(screensaverAlternateItems([item, undefined, item])).to.deep.equal([item, undefined, item]);
        expect(screensaverAlternateItems(undefined)).to.deep.equal([]);
        expect(screensaverAlternateItems('x')).to.deep.equal([]);

        const current = { ...emptyScreensaverEntry('a', 'alternate'), alternate: [item] };
        expect(normalizeScreensaverEntry(current)).to.equal(current);
        const none = emptyScreensaverEntry('a');
        expect(normalizeScreensaverEntry(none)).to.equal(none);

        const legacy = { ...emptyScreensaverEntry('a', 'alternate'), alternate: item } as unknown as ScreensaverEntry;
        const normalized = normalizeScreensaverEntry(legacy);
        expect(normalized).to.not.equal(legacy);
        expect(normalized.alternate).to.deep.equal([item]);
        expect(normalized.name).to.equal('a');
        // the stored entry is not changed
        expect(legacy.alternate).to.equal(item);
    });
});

describe('lib/types - screensaver item source (admin tab)', () => {
    it('tells a template item from a state item', () => {
        expect(screensaverItemSource(undefined)).to.equal('state');
        const stateItem: ScreensaverItemConfig = { state: 'x' };
        expect(screensaverItemSource(stateItem)).to.equal('state');
        expect(screensaverItemSource({ template: '' })).to.equal('state');
        expect(screensaverItemSource({ template: 'text.window.isOpen' })).to.equal('template');
    });

    it('can group every page item template by the part before the first dot (item dialog)', () => {
        const names = Object.keys(pageItemTemplates);
        expect(names.length).to.be.greaterThan(0);
        for (const name of names) {
            expect(name, name).to.match(/^[A-Za-z]+\.[A-Za-z0-9_.-]+$/);
        }
    });
});

describe('lib/types - screensaver item condition (admin tab marker)', () => {
    it('reads enabled and visibleCondition of a normal item', () => {
        expect(screensaverItemCondition(undefined)).to.equal(undefined);
        expect(screensaverItemCondition({ state: 'a.0.x' })).to.equal(undefined);
        expect(screensaverItemCondition({ state: 'a.0.x', enabled: ' ', visibleCondition: '' })).to.equal(undefined);
        expect(screensaverItemCondition({ state: 'a.0.x', enabled: 'a.0.on' })).to.deep.equal({ enabled: 'a.0.on' });
        expect(screensaverItemCondition({ state: 'a.0.x', visibleCondition: 'val > 3' })).to.deep.equal({
            visibleCondition: 'val > 3',
        });
    });

    it('takes the raw data alone for a raw item', () => {
        const item: ScreensaverItemConfig = {
            state: 'a.0.x',
            enabled: 'ignored.0.x',
            raw: {
                format: 'script',
                config: {
                    type: 'template',
                    template: 'text.sainlogic.windarrow',
                    dpInit: 'sainlogic.0',
                    modeScr: 'bottom',
                    readOptions: { a: 1 },
                    enabled: 'sainlogic.0.weather.current.windspeed',
                    visibleCondition: 'parseFloat(val) >= 6',
                },
            },
        };
        expect(screensaverItemCondition(item)).to.deep.equal({
            enabled: 'sainlogic.0.weather.current.windspeed',
            visibleCondition: 'parseFloat(val) >= 6',
        });
        expect(screensaverItemCondition({ state: 'a', enabled: 'x', raw: { format: 'script', config: {} } })).to.equal(
            undefined,
        );
    });

    it('searches nested objects and arrays of the raw data', () => {
        expect(
            rawItemCondition({ native: { data: { entity1: { ScreensaverEntityEnabled: 'a.0.on' } } } }),
        ).to.deep.equal({ enabled: 'a.0.on' });
        expect(rawItemCondition({ list: [{}, { ScreensaverEntityVisibleCondition: 'val' }] })).to.deep.equal({
            visibleCondition: 'val',
        });
        // an object value: named by dp / id, else short JSON
        expect(rawItemCondition({ data: { enabled: { type: 'triggered', dp: 'a.0.dp' } } })).to.deep.equal({
            enabled: 'a.0.dp',
        });
        expect(rawItemCondition({ enabled: { type: 'unknown', x: 1 } })).to.deep.equal({
            enabled: '{"type":"unknown","x":1}',
        });
        // empty values do not count, the search goes on
        expect(rawItemCondition({ enabled: '', native: { enabled: 'b.0.on' } })).to.deep.equal({ enabled: 'b.0.on' });
        expect(rawItemCondition({ enabled: true, visibleCondition: {} })).to.equal(undefined);
        expect(rawItemCondition('text')).to.equal(undefined);
        expect(rawItemCondition(null)).to.equal(undefined);
    });

    it('reads the runtime forms of the config manager', () => {
        // script template: enabled as array of states
        expect(
            rawItemCondition({
                type: 'template',
                template: 'text.x',
                enabled: ['a.0.on', ' b.0.on '],
                visibleCondition: 'val > 3',
            }),
        ).to.deep.equal({ enabled: 'a.0.on, b.0.on', visibleCondition: 'val > 3' });
        expect(rawItemCondition({ type: 'template', enabled: [] })).to.equal(undefined);
        // script element on the top level
        expect(
            rawItemCondition({
                ScreensaverEntity: 'a.0.x',
                ScreensaverEntityEnabled: 'a.0.on',
                ScreensaverEntityVisibleCondition: 'parseFloat(val) >= 6',
            }),
        ).to.deep.equal({ enabled: 'a.0.on', visibleCondition: 'parseFloat(val) >= 6' });
        // native item: DataItem with read
        expect(
            rawItemCondition({
                data: { enabled: { type: 'triggered', dp: 'x.0.y', read: '\n return parseFloat(val) >= 6;\n' } },
            }),
        ).to.deep.equal({ enabled: 'x.0.y', visibleCondition: 'parseFloat(val) >= 6' });
        // native item: constants
        expect(rawItemCondition({ data: { enabled: { type: 'const', constVal: true } } })).to.equal(undefined);
        expect(rawItemCondition({ data: { enabled: { type: 'const' } } })).to.equal(undefined);
        expect(rawItemCondition({ data: { enabled: { type: 'const', constVal: '' } } })).to.equal(undefined);
        expect(rawItemCondition({ data: { enabled: { type: 'const', constVal: false } } })).to.deep.equal({
            enabled: 'false',
        });
        // native item: array of DataItems, a multi-line read is kept (whitespace joined)
        expect(
            rawItemCondition({
                data: {
                    enabled: [
                        { type: 'triggered', dp: 'a.0.x', read: 'return val > 1;' },
                        { type: 'state', dp: 'b.0.y', read: '\n val = Number(val);\n return val < 5;\n' },
                    ],
                },
            }),
        ).to.deep.equal({
            enabled: 'a.0.x, b.0.y',
            visibleCondition: 'val > 1, val = Number(val); return val < 5;',
        });
    });

    it('stops at cycles', () => {
        const a: Record<string, unknown> = {};
        a.self = a;
        expect(rawItemCondition(a)).to.equal(undefined);
    });

    it('turns condition values into text', () => {
        expect(conditionValueText(' a ')).to.equal('a');
        expect(conditionValueText(false)).to.equal('false');
        expect(conditionValueText(true)).to.equal('');
        expect(conditionValueText(0)).to.equal('0');
        expect(conditionValueText({ id: 'x.0.y' })).to.equal('x.0.y');
        expect(conditionValueText({ long: 'x'.repeat(200) }).length).to.equal(80);
        expect(conditionValueText(['a', { dp: 'b' }, { type: 'const', constVal: true }])).to.equal('a, b');
        expect(conditionExpressionText('  return  a ;  ')).to.equal('a');
        expect(conditionExpressionText('x'.repeat(200)).length).to.equal(80);
        expect(conditionValueText(undefined)).to.equal('');
    });
});

describe('lib/types - screensaver weather (admin tab)', () => {
    it('knows the weather adapters of definition.ts', () => {
        expect([...screensaverWeatherAdapters].sort()).to.deep.equal([...weatherEntities].sort());
        expect(screensaverWeatherAdapterOf('pirate-weather.1.weather.')).to.equal('pirate-weather');
        expect(screensaverWeatherAdapterOf('daswetter.0')).to.equal(undefined);
        expect(screensaverWeatherAdapterOf('')).to.equal(undefined);
        expect(screensaverWeatherAdapterOf(undefined)).to.equal(undefined);
    });

    it('offers per adapter exactly the items getScreensaverConfig appends, in its order', () => {
        // the admin bundle cannot import the item sources of the config manager, so the key list is a copy
        expect(Object.keys(screensaverWeatherItemSources).sort()).to.deep.equal([...screensaverWeatherAdapters].sort());
        for (const adapter of screensaverWeatherAdapters) {
            expect(Object.keys(screensaverWeatherItemSources[adapter].bottom), adapter).to.deep.equal([
                ...screensaverWeatherItemsOfAdapter[adapter],
            ]);
            for (const key of screensaverWeatherItemsOfAdapter[adapter]) {
                expect(screensaverWeatherItemKeys, `${adapter}/${key}`).to.include(key);
            }
        }
    });

    it('migration: the legacy weatherAddDefaultItems become bottom items behind the last item, field removed', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Alt', 'standard'),
            bottom: [{ state: 'b0' }, undefined, { state: 'b2' }, undefined],
            weatherAddDefaultItems: { windSpeed: true, sunriseSet: true, uvIndex: false, forecastDay1: true },
        };
        const out = normalizeScreensaverEntry(entry);
        expect(out).to.not.have.property('weatherAddDefaultItems');
        // in the order the adapter appended them, directly behind the last own item
        expect(out.bottom).to.deep.equal([
            { state: 'b0' },
            undefined,
            { state: 'b2' },
            { state: '', weather: 'sunriseSet' },
            { state: '', weather: 'forecastDay1' },
            { state: '', weather: 'windSpeed' },
        ]);
        // already current: returned as it is, a second run changes nothing
        expect(normalizeScreensaverEntry(out)).to.equal(out);
        // nothing chosen: only the field goes
        const empty = normalizeScreensaverEntry({ ...emptyScreensaverEntry('Leer'), weatherAddDefaultItems: {} });
        expect(empty).to.not.have.property('weatherAddDefaultItems');
        expect(empty.bottom ?? []).to.deep.equal([]);
    });

    it('migration / script: adds behind the last item once, also when the list has empty places', () => {
        const bottom = [undefined, { state: 'b1' }, undefined, { state: 'b3' }, undefined];
        expect(screensaverAddWeatherItems(bottom, ['solar', 'uvIndex'])).to.deep.equal([
            undefined,
            { state: 'b1' },
            undefined,
            { state: 'b3' },
            { state: '', weather: 'solar' },
            { state: '', weather: 'uvIndex' },
        ]);
    });

    it('checkbox of a weather item: fills the first empty place, else behind the last item', () => {
        const w = (weather: 'solar' | 'uvIndex' | 'windSpeed'): ScreensaverItemConfig => ({ state: '', weather });
        // empty place in front and in the middle: the smallest index first, several keys in their order
        const gaps = [undefined, { state: 'b1' }, undefined, { state: 'b3' }];
        expect(screensaverPlaceWeatherItems(gaps, ['solar'])).to.deep.equal([
            w('solar'),
            { state: 'b1' },
            undefined,
            { state: 'b3' },
        ]);
        expect(screensaverPlaceWeatherItems(gaps, ['solar', 'uvIndex', 'windSpeed'])).to.deep.equal([
            w('solar'),
            { state: 'b1' },
            w('uvIndex'),
            { state: 'b3' },
            w('windSpeed'),
        ]);
        // no empty place: behind the last item, trailing empty places do not count
        expect(screensaverPlaceWeatherItems([{ state: 'b0' }, undefined, undefined], ['solar'])).to.deep.equal([
            { state: 'b0' },
            w('solar'),
        ]);
        expect(screensaverPlaceWeatherItems(undefined, ['solar'])).to.deep.equal([w('solar')]);
    });

    it('checkbox of a weather item: each key once, removed wherever it stands', () => {
        const added = screensaverPlaceWeatherItems([{ state: 'b0' }], ['solar']);
        expect(added).to.deep.equal([{ state: 'b0' }, { state: '', weather: 'solar' }]);
        // a key in the list already is not added a second time
        expect(screensaverPlaceWeatherItems([undefined, ...added], ['solar'])).to.deep.equal([undefined, ...added]);
        expect(screensaverAddWeatherItems(added, ['solar'])).to.deep.equal(added);
        const moved = [{ state: '', weather: 'solar' as const }, { state: 'b0' }, { state: 'b1' }];
        expect(screensaverBottomWeatherKeys(moved)).to.deep.equal(['solar']);
        expect(screensaverRemoveWeatherItem(moved, 'solar')).to.deep.equal([
            undefined,
            { state: 'b0' },
            { state: 'b1' },
        ]);
        expect(screensaverRemoveWeatherItem(added, 'solar')).to.deep.equal([{ state: 'b0' }]);
    });

    it('lists the chosen items in adapter order and drops keys the adapter has not', () => {
        expect(
            screensaverWeatherItemsOn({ solar: true, sunriseSet: true, uvIndex: true }, 'brightsky.0'),
        ).to.deep.equal(['sunriseSet', 'solar']);
        expect(screensaverWeatherItemsOn({ forecastDay6: true, forecastDay1: true }, 'accuweather.0')).to.deep.equal([
            'forecastDay1',
        ]);
        expect(screensaverWeatherItemsOn({ sunriseSet: false, windSpeed: true }, 'openweathermap.2')).to.deep.equal([
            'windSpeed',
        ]);
        expect(screensaverWeatherItemsOn({ sunriseSet: true }, '')).to.deep.equal([]);
        expect(screensaverWeatherItemsOn({ sunriseSet: true }, 'daswetter.0')).to.deep.equal([]);
        expect(screensaverWeatherItemsOn(undefined, 'brightsky.0')).to.deep.equal([]);
    });

    it('offers forecastToday only where forecastDay1 is tomorrow, before forecastDay1, and not as part of all', () => {
        expect(screensaverWeatherItemKeys.indexOf('forecastToday')).to.equal(
            screensaverWeatherItemKeys.indexOf('forecastDay1') - 1,
        );
        expect(screensaverWeatherItemsOfAdapter.accuweather).to.not.include('forecastToday');
        expect(screensaverWeatherItemsOfAdapter.openweathermap).to.not.include('forecastToday');
        expect(
            screensaverWeatherItemsOn({ forecastDay1: true, forecastToday: true, sunriseSet: true }, 'brightsky.0'),
        ).to.deep.equal(['sunriseSet', 'forecastToday', 'forecastDay1']);
        expect(screensaverWeatherItemsOn({ forecastToday: true }, 'pirate-weather.0')).to.deep.equal(['forecastToday']);
        expect(screensaverWeatherItemsOn({ forecastToday: true }, 'accuweather.0')).to.deep.equal([]);
        expect(screensaverWeatherItemInAll('forecastToday')).to.equal(false);
        expect(screensaverWeatherItemInAll('forecastDay1')).to.equal(true);
    });

    it('labels forecastDay1 as today where it is today, the following days one lower', () => {
        for (const adapter of ['accuweather', 'openweathermap'] as const) {
            expect(screensaverWeatherItemLabel(adapter, 'forecastDay1'), adapter).to.deep.equal({
                label: 'forecastToday',
            });
            expect(screensaverWeatherItemLabel(adapter, 'forecastDay2')).to.deep.equal({
                label: 'forecastDay',
                day: 1,
            });
            expect(screensaverWeatherItemLabel(adapter, 'forecastDay5')).to.deep.equal({
                label: 'forecastDay',
                day: 4,
            });
        }
        expect(screensaverWeatherItemLabel('openweathermap', 'forecastDay6')).to.deep.equal({
            label: 'forecastDay',
            day: 5,
        });
        for (const adapter of ['pirate-weather', 'brightsky', undefined] as const) {
            expect(screensaverWeatherItemLabel(adapter, 'forecastToday')).to.deep.equal({ label: 'forecastToday' });
            expect(screensaverWeatherItemLabel(adapter, 'forecastDay1')).to.deep.equal({
                label: 'forecastDay',
                day: 1,
            });
            expect(screensaverWeatherItemLabel(adapter, 'forecastDay6')).to.deep.equal({
                label: 'forecastDay',
                day: 6,
            });
        }
        expect(screensaverWeatherItemLabel('accuweather', 'windGust')).to.deep.equal({ label: 'windGust' });
    });

    it('prints numbers like the panel: no grouping, fixed decimals when given', () => {
        expect(formatEntryNumber(1234.5)).to.equal('1234,5');
        expect(formatEntryNumber(1234.5, 'en-US')).to.equal('1234.5');
        expect(formatEntryNumber(3, 'de-DE', 2)).to.equal('3,00');
        expect(formatEntryNumber(2.456, 'de-DE', 0)).to.equal('2');
    });

    it('prints numbers exactly like toLocaleString, also on repeated calls with cached formatters', () => {
        const values = [0, -0, 1_234_567.891, -42.5, 1.23e-4, 1e21, 3, Number.NaN, Infinity];
        for (const locale of ['de-DE', 'en-US', 'fr-FR', 'de-CH', 'ar-EG', 'hi-IN']) {
            for (const decimals of [null, 0, 1, 2, 5]) {
                for (let round = 0; round < 2; round++) {
                    for (const value of values) {
                        const expected =
                            decimals === null
                                ? value.toLocaleString(locale, { useGrouping: false })
                                : value.toLocaleString(locale, {
                                      minimumFractionDigits: decimals,
                                      maximumFractionDigits: decimals,
                                      useGrouping: false,
                                  });
                        expect(formatEntryNumber(value, locale, decimals)).to.equal(expected);
                    }
                }
            }
        }
    });

    it('joins the two lines of a notification', () => {
        expect(
            screensaverNotifyLines({
                icon: 'X',
                headlinePrefix: 'Hoch: ',
                headline: '25',
                headlineUnit: '°C',
                textPrefix: '[',
                text: 'Sturm',
                textSuffix: ']',
            }),
        ).to.deep.equal({ heading: 'X Hoch: 25°C', text: '[Sturm]' });
        // the screensaver passes the lines its page item joined already
        expect(screensaverNotifyLines({ icon: '', headline: 'Wetterwarnung', text: 'Orkan' })).to.deep.equal({
            heading: 'Wetterwarnung',
            text: 'Orkan',
        });
        // prefix and suffix of the text need a text
        expect(screensaverNotifyLines({ textPrefix: '[', textSuffix: ']' })).to.deep.equal({ heading: '', text: '' });
    });
});

describe('emptyScreensaverEntry', () => {
    it('couples the status icons to the relays and gives them a color for the panel', () => {
        const entry = emptyScreensaverEntry('new');
        expect(entry.mrIcon1).to.deep.include({ entity: 'Relay.1', onColor: '#fdd835', offColor: '#44739e' });
        expect(entry.mrIcon2).to.deep.include({ entity: 'Relay.2', onColor: '#fdd835', offColor: '#44739e' });
    });
});
