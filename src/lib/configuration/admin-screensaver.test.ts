import { expect } from 'chai';
import {
    emptyScreensaverEntry,
    migrateScreensaverNotify,
    screensaverChannelIdOf,
    type ScreensaverEntry,
    type ScreensaverItemConfig,
    type ScreensaverNotifyConfig,
} from '../types/adminShareConfig';
import {
    adminScreensaverPageId,
    applyScreensaverEntry,
    buildScreensaverScriptConfig,
    findScreensaverEntry,
    hexToScriptRGB,
    isScreensaverPage,
    objectNameOf,
    screensaverFallbackIcon,
    screensaverItemToScript,
    screensaverStateIds,
    screensaverMrIconToScript,
    screensaverNotifyToScript,
} from './admin-screensaver';
import type * as pages from '../types/pages';
import { adminScreensaverMessage } from './admin';

describe('lib/configuration - admin screensaver (entry -> script configuration)', () => {
    it('converts the admin colors to the RGB object of the script', () => {
        expect(hexToScriptRGB('#ff2600')).to.deep.equal({ red: 255, green: 38, blue: 0 });
        expect(hexToScriptRGB('#00f900')).to.deep.equal({ red: 0, green: 249, blue: 0 });
        expect(hexToScriptRGB('')).to.equal(undefined);
        expect(hexToScriptRGB('red')).to.equal(undefined);
        expect(hexToScriptRGB(undefined)).to.equal(undefined);
    });

    it('reads the object name in the adapter language', () => {
        expect(objectNameOf({ common: { name: 'Küche' } } as unknown as ioBroker.Object, 'de')).to.equal('Küche');
        expect(
            objectNameOf({ common: { name: { en: 'Kitchen', de: 'Küche' } } } as unknown as ioBroker.Object, 'de'),
        ).to.equal('Küche');
        expect(objectNameOf({ common: { name: { en: 'Kitchen' } } } as unknown as ioBroker.Object, 'fr')).to.equal(
            'Kitchen',
        );
        expect(objectNameOf(null, 'de')).to.equal('');
    });

    it('turns a state item into the script element with the fields of the item dialog', () => {
        const element = screensaverItemToScript(
            {
                state: 'alias.0.Temp.ACTUAL',
                headline: 'Außen',
                iconOn: 'thermometer',
                colorOn: '#ff2600',
                colorScale: { mode: 'triGrad', val_min: 0, val_max: 100, val_best: 50 },
                unit: '°C',
                factor: 1,
                decimals: 1,
                textOn: 'an',
                textOff: 'aus',
                enabled: '0_userdata.0.show',
                visibleCondition: 'val > 0',
                iconSelect: [{ value: 10, icon: 'snowflake' }],
            },
            'bottom',
        );
        expect(element).to.include({
            type: 'script',
            ScreensaverEntity: 'alias.0.Temp.ACTUAL',
            ScreensaverEntityText: 'Außen',
            ScreensaverEntityIconOn: 'thermometer',
            ScreensaverEntityIconOff: null,
            ScreensaverEntityUnitText: '°C',
            ScreensaverEntityFactor: 1,
            ScreensaverEntityDecimalPlaces: 1,
            ScreensaverEntityOnText: 'an',
            ScreensaverEntityOffText: 'aus',
            ScreensaverEntityEnabled: '0_userdata.0.show',
            ScreensaverEntityVisibleCondition: 'val > 0',
        });
        const script = element as Extract<ScriptConfig.ScreenSaverElement, { type: 'script' }>;
        expect(script.ScreensaverEntityOnColor).to.deep.equal({ red: 255, green: 38, blue: 0 });
        expect(script.ScreensaverEntityOffColor).to.equal(undefined);
        expect(script.ScreensaverEntityIconColor).to.deep.equal({
            mode: 'triGrad',
            val_min: 0,
            val_max: 100,
            val_best: 50,
        });
        expect(script.ScreensaverEntityIconSelect).to.deep.equal([{ icon: 'snowflake', value: 10 }]);
        expect('ScreensaverEntityButton' in script).to.equal(false);
    });

    it('uses the name of the state when the headline is empty and leaves optional fields away', () => {
        const element = screensaverItemToScript({ state: 'alias.0.Fenster.ACTUAL', iconOn: 'window-open' }, 'bottom', {
            name: 'Fenster',
        });
        expect(element).to.deep.equal({
            type: 'script',
            ScreensaverEntity: 'alias.0.Fenster.ACTUAL',
            ScreensaverEntityText: 'Fenster',
            ScreensaverEntityIconOn: 'window-open',
            ScreensaverEntityIconOff: null,
            ScreensaverEntityOnText: null,
            ScreensaverEntityOffText: null,
            ScreensaverEntityFillIfBelowMin: false,
        });
    });

    it('writes the fill option always - not set keeps a hidden item hidden, the runtime default would fill', () => {
        const item = { state: 's', iconOn: 'lightbulb' };
        expect(screensaverItemToScript(item, 'left')).to.include({ ScreensaverEntityFillIfBelowMin: false });
        expect(screensaverItemToScript({ ...item, fillIfBelowMin: false }, 'bottom')).to.include({
            ScreensaverEntityFillIfBelowMin: false,
        });
        expect(screensaverItemToScript({ ...item, fillIfBelowMin: true }, 'indicator')).to.include({
            ScreensaverEntityFillIfBelowMin: true,
        });
        // a template element has no such field - the runtime does not fill with hidden templates
        expect(
            screensaverItemToScript({ state: 'x', template: 'text.window.isOpen', fillIfBelowMin: true }, 'left'),
        ).to.not.have.property('ScreensaverEntityFillIfBelowMin');
    });

    it('takes the default icons of the role when the item has none, the fallback icon without a known role', () => {
        // state role of a datapoint
        expect(screensaverItemToScript({ state: 'h' }, 'bottom', { role: 'value.humidity' })).to.include({
            ScreensaverEntityIconOn: 'water-percent',
            ScreensaverEntityIconOff: 'water-off',
        });
        expect(screensaverItemToScript({ state: 'l' }, 'left', { role: 'switch.light' })).to.include({
            ScreensaverEntityIconOn: 'lightbulb',
            ScreensaverEntityIconOff: 'lightbulb-outline',
        });
        // channel role still counts
        expect(screensaverItemToScript({ state: 'd' }, 'indicator', { role: 'door' })).to.include({
            ScreensaverEntityIconOn: 'door-open',
            ScreensaverEntityIconOff: 'door-closed',
        });
        // the role of the channel above the state wins (like the page menu editor), the state role is the fallback
        expect(screensaverItemToScript({ state: 'l' }, 'left', { role: 'switch', channelRole: 'light' })).to.include({
            ScreensaverEntityIconOn: 'lightbulb',
            ScreensaverEntityIconOff: 'lightbulb-outline',
        });
        expect(
            screensaverItemToScript({ state: 'h' }, 'left', { role: 'value.humidity', channelRole: 'folder-ish' }),
        ).to.include({ ScreensaverEntityIconOn: 'water-percent' });
        expect(screensaverItemToScript({ state: 'x' }, 'left', { channelRole: 'gate' })).to.include({
            ScreensaverEntityIconOn: 'garage-open',
        });
        // unknown role, no role at all
        expect(screensaverItemToScript({ state: 'x' }, 'bottom', { role: 'value.power' })).to.include({
            ScreensaverEntityIconOn: screensaverFallbackIcon,
            ScreensaverEntityIconOff: null,
        });
        expect(screensaverItemToScript({ state: 'x' }, 'bottom')).to.include({
            ScreensaverEntityIconOn: screensaverFallbackIcon,
        });
        // own icons win, an icon list needs no default
        expect(
            screensaverItemToScript({ state: 'h', iconOn: 'water' }, 'bottom', { role: 'value.humidity' }),
        ).to.include({ ScreensaverEntityIconOn: 'water', ScreensaverEntityIconOff: null });
        expect(
            screensaverItemToScript({ state: 'h', iconSelect: [{ value: 1, icon: 'a' }] }, 'bottom', {
                role: 'value.humidity',
            }),
        ).to.include({ ScreensaverEntityIconOn: null });
    });

    it('passes a color state as ScreensaverEntityIconColor, a scale wins over it', () => {
        expect(screensaverItemToScript({ state: 'a', iconOn: 'x', colorState: 'u.0.color' }, 'left')).to.include({
            ScreensaverEntityIconColor: 'u.0.color',
        });
        const scale = { mode: 'mixed' as const, val_min: 0, val_max: 10 };
        expect(
            (
                screensaverItemToScript(
                    { state: 'a', iconOn: 'x', colorState: 'u.0.color', colorScale: scale },
                    'left',
                ) as { ScreensaverEntityIconColor?: unknown }
            ).ScreensaverEntityIconColor,
        ).to.deep.equal(scale);
    });

    it('maps the indicator actions to button, switch and page - on the indicator only', () => {
        const button = screensaverItemToScript({ state: 'a', action: { kind: 'button', state: 'b' } }, 'indicator');
        expect(button).to.include({ ScreensaverEntityButton: 'b' });
        const sw = screensaverItemToScript({ state: 'a', action: { kind: 'switch', state: 's' } }, 'indicator');
        expect(sw).to.include({ ScreensaverEntitySwitch: 's' });
        const nav = screensaverItemToScript({ state: 'a', action: { kind: 'navigate', page: 'Klima' } }, 'indicator');
        expect(nav).to.include({ ScreensaverEntityNaviToPage: 'Klima' });
        const cycle = screensaverItemToScript(
            { state: 'a', action: { kind: 'cycle', state: 'c', values: ['-1', '1'] } },
            'indicator',
        );
        expect(cycle).to.deep.include({ ScreensaverEntityCycle: 'c', ScreensaverEntityCycleValues: ['-1', '1'] });
        const noValues = screensaverItemToScript({ state: 'a', action: { kind: 'cycle', state: 'c' } }, 'indicator');
        expect(noValues).to.include({ ScreensaverEntityCycle: 'c', ScreensaverEntityCycleValues: null });
        const cycleBottom = screensaverItemToScript(
            { state: 'a', action: { kind: 'cycle', state: 'c', values: ['1'] } },
            'bottom',
        );
        expect('ScreensaverEntityCycle' in cycleBottom).to.equal(false);
        const bottom = screensaverItemToScript({ state: 'a', action: { kind: 'button', state: 'b' } }, 'bottom');
        expect('ScreensaverEntityButton' in bottom).to.equal(false);
    });

    it('maps the long press to button, switch and page - on the indicator only, script and template', () => {
        const button = screensaverItemToScript(
            { state: 'a', action: { kind: 'navigate', page: 'Klima' }, longPress: { kind: 'button', state: 'b' } },
            'indicator',
        );
        expect(button).to.include({ ScreensaverEntityNaviToPage: 'Klima', ScreensaverEntityLongPressButton: 'b' });
        const sw = screensaverItemToScript({ state: 'a', longPress: { kind: 'switch', state: 's' } }, 'indicator');
        expect(sw).to.include({ ScreensaverEntityLongPressSwitch: 's' });
        const nav = screensaverItemToScript(
            { state: 'a', longPress: { kind: 'navigate', page: 'Klima' } },
            'indicator',
        );
        expect(nav).to.include({ ScreensaverEntityLongPressNaviToPage: 'Klima' });
        const bottom = screensaverItemToScript({ state: 'a', longPress: { kind: 'button', state: 'b' } }, 'bottom');
        expect('ScreensaverEntityLongPressButton' in bottom).to.equal(false);
        expect(
            screensaverItemToScript(
                { state: 'bydhvs.0', template: 'text.battery.bydhvs', longPress: { kind: 'switch', state: 'a.0.b' } },
                'indicator',
            ),
        ).to.deep.equal({
            type: 'template',
            template: 'text.battery.bydhvs',
            dpInit: 'bydhvs.0',
            modeScr: 'indicator',
            ScreensaverEntityLongPressSwitch: 'a.0.b',
        });
    });

    it('turns a template item into the template element with the object as dpInit', () => {
        expect(
            screensaverItemToScript(
                { state: 'alias.0.Gate', template: 'script.gate', enabled: 'x', visibleCondition: 'val' },
                'bottom',
            ),
        ).to.deep.equal({
            type: 'template',
            template: 'script.gate',
            dpInit: 'alias.0.Gate',
            modeScr: 'bottom',
            enabled: 'x',
            visibleCondition: 'val',
        });
        expect(screensaverItemToScript({ state: '', template: 'text.clock' }, 'left')).to.deep.equal({
            type: 'template',
            template: 'text.clock',
            dpInit: '',
            modeScr: 'left',
        });
    });

    it('hands readOptions and - on the indicator only - the action of a template item on', () => {
        const item: ScreensaverItemConfig = {
            state: 'bydhvs.0',
            template: 'text.battery.bydhvs',
            readOptions: { min: 5 },
            action: { kind: 'navigate', page: 'power' },
        };
        expect(screensaverItemToScript(item, 'indicator')).to.deep.equal({
            type: 'template',
            template: 'text.battery.bydhvs',
            dpInit: 'bydhvs.0',
            modeScr: 'indicator',
            readOptions: { min: 5 },
            ScreensaverEntityNaviToPage: 'power',
        });
        expect(screensaverItemToScript(item, 'left')).to.deep.equal({
            type: 'template',
            template: 'text.battery.bydhvs',
            dpInit: 'bydhvs.0',
            modeScr: 'left',
            readOptions: { min: 5 },
        });
        expect(
            screensaverItemToScript(
                { ...item, readOptions: {}, action: { kind: 'button', state: 'a.0.b' } },
                'indicator',
            ),
        ).to.deep.equal({
            type: 'template',
            template: 'text.battery.bydhvs',
            dpInit: 'bydhvs.0',
            modeScr: 'indicator',
            ScreensaverEntityButton: 'a.0.b',
        });
    });

    it('turns a raw item into its element, modeScr taken from the area the item is placed in', () => {
        const native = { template: 'text.brightsky.favorit', dpInit: 'brightsky.0', modeScr: 'bottom', data: {} };
        expect(
            screensaverItemToScript(
                { state: 'ignored', iconOn: 'ignored', raw: { format: 'native', config: native } },
                'favorit',
            ),
        ).to.deep.equal({ type: 'native', native: { ...native, modeScr: 'favorit' } });
        const script = { type: 'script', ScreensaverEntity: 'alias.0.T', ScreensaverEntityText: 'T' };
        expect(screensaverItemToScript({ state: '', raw: { format: 'script', config: script } }, 'left')).to.deep.equal(
            script,
        );
        const template = { type: 'template', template: 't', dpInit: 'x', modeScr: 'left' };
        expect(
            screensaverItemToScript({ state: '', raw: { format: 'script', config: template } }, 'indicator'),
        ).to.deep.equal({ ...template, modeScr: 'indicator' });
        expect(
            screensaverItemToScript(
                { state: '', raw: { format: 'script', config: { type: 'native', native: { modeScr: 'left' } } } },
                'bottom',
            ),
        ).to.deep.equal({ type: 'native', native: { modeScr: 'bottom' } });
        // the stored configuration stays untouched
        expect(native.modeScr).to.equal('bottom');
        expect(template.modeScr).to.equal('left');
    });

    it('converts the MR icons and drops an icon without state and value', () => {
        expect(screensaverMrIconToScript(undefined)).to.equal(undefined);
        expect(screensaverMrIconToScript({ iconOn: 'lightbulb' })).to.equal(undefined);
        const element = screensaverMrIconToScript({
            entity: 'alias.0.Licht.ACTUAL',
            iconOn: 'lightbulb',
            iconOff: 'lightbulb-outline',
            onColor: '#ffff00',
            value: 'alias.0.Licht.LEVEL',
            valueDecimals: 0,
            valueUnit: '%',
            iconSelect: [{ value: '1', icon: 'a' }],
        }) as Record<string, unknown>;
        expect(element).to.include({
            type: 'script',
            ScreensaverEntity: 'alias.0.Licht.ACTUAL',
            ScreensaverEntityIconOn: 'lightbulb',
            ScreensaverEntityIconOff: 'lightbulb-outline',
            ScreensaverEntityValue: 'alias.0.Licht.LEVEL',
            ScreensaverEntityValueDecimalPlace: 0,
            ScreensaverEntityValueUnit: '%',
            ScreensaverEntityOffColor: undefined,
        });
        expect(element.ScreensaverEntityOnColor).to.deep.equal({ red: 255, green: 255, blue: 0 });
        expect(element.ScreensaverEntityIconSelect).to.deep.equal({ 1: 'a' });
    });

    it('builds the script configuration with gaps kept on left, bottom and indicator', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Wohnzimmer', 'advanced'),
            mrIcon2: undefined,
            panels: ['NSPanel_1'],
            mainIcon: { state: 'm', colorOn: '#ff0000', colorOn2: '#00ff00', action: { kind: 'switch', state: 'x' } },
            favorit: { state: 'f' },
            left: [undefined, { state: 'l2' }],
            bottom: [{ state: 'b1' }, undefined, { state: 'b3' }],
            indicator: [{ state: 'i1', action: { kind: 'switch', state: 'i1s' } }, undefined],
            mrIcon1: { entity: 'm1' },
            weatherEntity: 'pirate-weather.0',
            weatherAddDefaultItems: { sunriseSet: true, forecastToday: true },
            screensaverSwipe: true,
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1', {
            b1: { name: 'Unten eins', role: 'value.humidity' },
        });
        expect(config.panelTopic).to.equal('NSPanel_1');
        expect(config.scriptName).to.equal('admin.screensaver.Wohnzimmer');
        expect(config.weatherEntity).to.equal('pirate-weather.0');
        // the legacy weather items of the entry became weather elements behind the last bottom item
        expect(config.weatherAddDefaultItems).to.equal(undefined);
        expect(config.favoritScreensaverEntity).to.have.length(1);
        // the main icon of a knob: one item with two colors, never with an action
        expect(config.mainIconScreensaverEntity).to.have.length(1);
        expect(config.mainIconScreensaverEntity?.[0]).to.deep.include({
            ScreensaverEntity: 'm',
            ScreensaverEntityOnColor2: { red: 0, green: 255, blue: 0 },
            adminIndex: 0,
        });
        expect(config.mainIconScreensaverEntity?.[0]).to.not.have.property('ScreensaverEntitySwitch');
        expect(config.alternateScreensaverEntity).to.deep.equal([]);
        expect(config.leftScreensaverEntity).to.have.length(2);
        expect(config.leftScreensaverEntity[0]).to.equal(undefined);
        // bottom keeps its gaps like indicator (the slot of a pinned item) - loading drops them
        expect(
            config.bottomScreensaverEntity.map(
                e => (e as { ScreensaverEntity: string } | undefined)?.ScreensaverEntity,
            ),
        ).to.deep.equal(['b1', undefined, 'b3', undefined, undefined]);
        expect(config.bottomScreensaverEntity.slice(3)).to.deep.equal([
            { type: 'weather', weatherItem: 'sunriseSet', adminIndex: 3 },
            { type: 'weather', weatherItem: 'forecastToday', adminIndex: 4 },
        ]);
        expect((config.bottomScreensaverEntity[0] as { ScreensaverEntityText: string }).ScreensaverEntityText).to.equal(
            'Unten eins',
        );
        expect(config.indicatorScreensaverEntity).to.have.length(2);
        expect(config.indicatorScreensaverEntity[0]).to.include({ ScreensaverEntitySwitch: 'i1s' });
        expect(config.mrIcon1ScreensaverEntity).to.include({ ScreensaverEntity: 'm1' });
        expect(config.mrIcon2ScreensaverEntity).to.equal(undefined);
        expect(config.notifyScreensaverEntity).to.deep.equal([]);
        expect(config.advancedOptions).to.deep.equal({ screensaverSwipe: true });
        expect(config.pages).to.deep.equal([]);
    });

    it('builds several alternate items compacted, a legacy single alternate item as one', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Flur', 'alternate'),
            panels: ['NSPanel_1'],
            alternate: [{ state: 'a1' }, undefined, { state: 'a3' }],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1');
        expect(
            config.alternateScreensaverEntity.map(e => (e as { ScreensaverEntity: string }).ScreensaverEntity),
        ).to.deep.equal(['a1', 'a3']);
        expect(screensaverStateIds(entry)).to.deep.equal(['a1', 'a3']);

        // entries saved before `alternate` became a list hold one item object
        const legacy = { ...entry, alternate: { state: 'old' } } as unknown as ScreensaverEntry;
        const legacyConfig = buildScreensaverScriptConfig(legacy, 'NSPanel_1');
        expect(
            legacyConfig.alternateScreensaverEntity.map(e => (e as { ScreensaverEntity: string }).ScreensaverEntity),
        ).to.deep.equal(['old']);
        expect(screensaverStateIds(legacy)).to.deep.equal(['old']);
        const found = findScreensaverEntry([legacy], 'NSPanel_1').entry;
        expect(found?.alternate).to.deep.equal([{ state: 'old' }]);
    });

    it('turns a notification into the notify element of the script', () => {
        expect(
            screensaverNotifyToScript({
                enabled: ['weather-warnings.0.alerts.storm.level'],
                visibleCondition: ' val >= 3 ',
                headline: 'Wetterwarnung',
                text: 'weather-warnings.0.alerts.storm.headline',
                priority: 5,
                dismissible: true,
                dismissibleId: 'WetterEvent',
            }),
        ).to.deep.equal({
            type: 'script',
            Priority: 5,
            Headline: 'Wetterwarnung',
            Text: 'weather-warnings.0.alerts.storm.headline',
            Enabled: 'weather-warnings.0.alerts.storm.level',
            VisibleCondition: 'val >= 3',
            isDismissiblePerEvent: true,
            dismissibleIDGlobal: 'WetterEvent',
        });
        const all = screensaverNotifyToScript({
            enabled: ['a', ' ', 'b'],
            headlinePrefix: 'Hoch: ',
            headlineUnit: '°C',
            headlineIcon: 'alert',
            textPrefix: '>',
            textSuffix: '<',
            dismissibleId: 'ignored without dismissible',
            buzzer: true,
        });
        expect(all).to.include({
            Priority: 99,
            Headline: '',
            Text: '',
            HeadlinePrefix: 'Hoch: ',
            HeadlineUnit: '°C',
            HeadlineIcon: 'alert',
            TextPrefix: '>',
            TextSuffix: '<',
            buzzer: true,
        });
        expect(all).to.not.have.property('dismissibleIDGlobal');
        expect(all).to.not.have.property('VisibleCondition');
        expect((all as { Enabled: string[] }).Enabled).to.deep.equal(['a', 'b']);
        expect(screensaverNotifyToScript({ enabled: ['a'], buzzer: ' 1,2,3 ' })).to.include({ buzzer: '1,2,3' });
        expect(screensaverNotifyToScript({ enabled: ['a'], buzzer: '' })).to.not.have.property('buzzer');
        expect(screensaverNotifyToScript({ enabled: ['a'], name: 'Sturm' })).to.not.have.property('name');
        expect(screensaverNotifyToScript({ enabled: [' '] })).to.equal(undefined);
        expect(screensaverNotifyToScript(undefined)).to.equal(undefined);
    });

    it('takes the notifications the entry switched on with an enabled state into the script configuration', () => {
        const list: ScreensaverNotifyConfig[] = [
            { id: 'a', enabled: ['x'], headline: 'X' },
            { id: 'b', enabled: [] },
            { id: 'c', enabled: ['z'] },
            { id: 'd', enabled: ['y'], priority: 1 },
        ];
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('n', 'standard'),
            notify: ['d', 'b', 'a', 'unknown'],
        };
        const config = buildScreensaverScriptConfig(entry, 'NSPanel_1', {}, list);
        expect(config.notifyScreensaverEntity?.map(n => (n as { Enabled: string }).Enabled)).to.deep.equal(['x', 'y']);
        expect(buildScreensaverScriptConfig(entry, 'NSPanel_1').notifyScreensaverEntity).to.deep.equal([]);
    });

    it('moves notifications stored in the entries into the shared list', () => {
        const legacy = {
            ...emptyScreensaverEntry('old', 'standard'),
            notify: [{ enabled: ['x'], headline: 'X' }, { enabled: ['y'] }],
        } as unknown as ScreensaverEntry;
        const current: ScreensaverEntry = { ...emptyScreensaverEntry('new', 'standard'), notify: ['k'] };
        const shared: ScreensaverNotifyConfig[] = [{ id: 'k', enabled: ['k'] }];
        const result = migrateScreensaverNotify([legacy, current], shared);
        expect(result.changed).to.equal(true);
        expect(result.list).to.have.length(3);
        expect(new Set(result.list.map(n => n.id)).size).to.equal(3);
        expect(result.entries[0].notify).to.deep.equal([result.list[1].id, result.list[2].id]);
        expect(result.list[1]).to.include({ headline: 'X' });
        expect(result.entries[1]).to.equal(current);
        expect(migrateScreensaverNotify([current], shared).changed).to.equal(false);
    });

    it('names the channel above a state', () => {
        expect(screensaverChannelIdOf('alias.0.Licht.ACTUAL')).to.equal('alias.0.Licht');
        expect(screensaverChannelIdOf('hm-rpc.0.ABC.1.STATE')).to.equal('hm-rpc.0.ABC.1');
        expect(screensaverChannelIdOf('alias.0.state')).to.equal('');
        expect(screensaverChannelIdOf('')).to.equal('');
    });

    it('lists the states of the state items once, templates and raw items excluded', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('x', 'standard'),
            bottom: [
                { state: 'a' },
                { state: 'b', headline: 'B' },
                { state: 'c', template: 't' },
                { state: 'a' },
                { state: 'e', raw: { format: 'script', config: {} } },
            ],
            left: [{ state: 'd' }],
        };
        expect(screensaverStateIds(entry)).to.deep.equal(['d', 'a', 'b']);
    });

    it('picks the first entry of a panel and names the others', () => {
        const entries: ScreensaverEntry[] = [
            { ...emptyScreensaverEntry('A', 'standard'), panels: ['p1'] },
            { ...emptyScreensaverEntry('B', 'standard'), panels: ['p2', 'p1'] },
            { ...emptyScreensaverEntry('C', 'standard'), panels: ['p1'] },
        ];
        expect(findScreensaverEntry(entries, 'p1').entry?.name).to.equal('A');
        expect(findScreensaverEntry(entries, 'p1').others).to.deep.equal(['B', 'C']);
        expect(findScreensaverEntry(entries, 'p2').entry?.name).to.equal('B');
        expect(findScreensaverEntry(entries, 'p3').entry).to.equal(undefined);
        expect(findScreensaverEntry(undefined, 'p1').entry).to.equal(undefined);
    });

    it('hands an enabled clock timer to the page, a disabled one not', () => {
        const pageOf = (): pages.PageBase =>
            ({ uniqueID: 'x', alwaysOn: 'none', pageItems: [], config: {} }) as unknown as pages.PageBase;
        const clockTimer = { enabled: true, activeState: 'a.0.on', dataState: 'a.0.ts' };
        const on = pageOf();
        applyScreensaverEntry(on, { ...emptyScreensaverEntry('Flur', 'standard'), clockTimer });
        expect(on.config).to.deep.include({ clockTimer });
        const off = pageOf();
        applyScreensaverEntry(off, {
            ...emptyScreensaverEntry('Flur', 'standard'),
            clockTimer: { ...clockTimer, enabled: false },
        });
        expect(off.config).to.not.have.property('clockTimer');
    });

    it('applies version, rotation, swipe, indicator buttons, id and the formats onto the built page', () => {
        const page = {
            dpInit: '',
            alwaysOn: 'none',
            uniqueID: 'scr',
            config: {
                card: 'screensaver',
                mode: 'standard',
                rotationTime: 0,
                model: 'eu',
                data: undefined,
                screensaverSwipe: false,
            },
            pageItems: [
                {
                    modeScr: 'time',
                    data: {
                        entity2: {
                            dateFormat: {
                                type: 'const',
                                constVal: { local: 'de', format: { hour: '2-digit', minute: '2-digit' } },
                            },
                        },
                    },
                },
                {
                    modeScr: 'date',
                    data: {
                        entity2: {
                            dateFormat: {
                                type: 'const',
                                constVal: {
                                    local: 'de',
                                    format: { weekday: 'short', month: '2-digit', year: '2-digit', day: 'numeric' },
                                },
                            },
                        },
                    },
                },
                { modeScr: 'bottom', data: { entity1: {} } },
            ],
        } as unknown as pages.PageBase;
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Flur', 'easyview'),
            rotationTime: 10,
            clockFormat: '12h',
            weekdayFormat: 'long',
            yearFormat: 'numeric',
        };
        // a stored entry of an older version: the removed option is ignored
        Object.assign(entry, { screensaverIndicatorButtons: true });
        applyScreensaverEntry(page, entry);
        expect(page.uniqueID).to.equal(adminScreensaverPageId);
        expect(page.config).to.include({
            card: 'screensaver3',
            mode: 'easyview',
            rotationTime: 10,
            screensaverSwipe: false,
        });
        expect(page.config).to.not.have.property('screensaverIndicatorButtons');
        const items = page.pageItems as unknown as {
            data: { entity2: { dateFormat: { constVal: { format: Intl.DateTimeFormatOptions } } } };
        }[];
        expect(items[0].data.entity2.dateFormat.constVal.format).to.deep.equal({
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
        expect(items[1].data.entity2.dateFormat.constVal.format).to.deep.equal({
            weekday: 'long',
            month: '2-digit',
            year: 'numeric',
            day: 'numeric',
        });
    });

    it('leaves the global formats alone when the entry has none and knows the screensaver cards', () => {
        const page = {
            uniqueID: 'scr',
            config: { card: 'screensaver', mode: 'standard', rotationTime: 0 },
            pageItems: [
                {
                    modeScr: 'time',
                    data: { entity2: { dateFormat: { constVal: { format: { hour: '2-digit', minute: '2-digit' } } } } },
                },
            ],
        } as unknown as pages.PageBase;
        applyScreensaverEntry(page, { ...emptyScreensaverEntry('x', 'advanced'), rotationTime: -5 });
        expect(page.config).to.include({ card: 'screensaver2', mode: 'advanced', rotationTime: 0 });
        const items = page.pageItems as unknown as {
            data: { entity2: { dateFormat: { constVal: { format: Intl.DateTimeFormatOptions } } } };
        }[];
        expect(items[0].data.entity2.dateFormat.constVal.format).to.deep.equal({ hour: '2-digit', minute: '2-digit' });
        expect(isScreensaverPage({ config: { card: 'screensaver2' } })).to.equal(true);
        expect(isScreensaverPage({ config: { card: 'cardGrid' } })).to.equal(false);
        expect(isScreensaverPage(undefined)).to.equal(false);
    });
});

describe('lib/configuration - admin screensaver: text below the icon', () => {
    it('showText becomes ScreensaverEntityShowText on the indicator only, for state and template items', () => {
        expect(
            screensaverItemToScript({ state: 'a.0.b', showText: true }, 'indicator').ScreensaverEntityShowText,
        ).to.equal(true);
        const template = screensaverItemToScript(
            { state: 'a.0.b', template: 'text.window.isOpen', showText: true },
            'indicator',
        );
        expect(template.ScreensaverEntityShowText).to.equal(true);
        expect(screensaverItemToScript({ state: 'a.0.b', showText: true }, 'bottom')).to.not.have.property(
            'ScreensaverEntityShowText',
        );
        expect(screensaverItemToScript({ state: 'a.0.b' }, 'indicator')).to.not.have.property(
            'ScreensaverEntityShowText',
        );
    });
});

describe('lib/configuration - admin screensaver: own text below the icon (headline)', () => {
    it('indicator with showText: the headline or empty, never the name of the state; else as before', () => {
        const info = { name: 'Name des Datenpunkts' };
        const text = (item: Parameters<typeof screensaverItemToScript>[0], area: 'indicator' | 'bottom'): unknown => {
            const element = screensaverItemToScript(item, area, info);
            return 'ScreensaverEntityText' in element ? element.ScreensaverEntityText : undefined;
        };
        expect(text({ state: 'a.0.b', showText: true }, 'indicator')).to.equal('');
        expect(text({ state: 'a.0.b', showText: true, headline: 'Außen' }, 'indicator')).to.equal('Außen');
        expect(text({ state: 'a.0.b', showText: true, headline: 'a.0.c' }, 'indicator')).to.equal('a.0.c');
        expect(text({ state: 'a.0.b' }, 'indicator')).to.equal('Name des Datenpunkts');
        expect(text({ state: 'a.0.b', showText: true }, 'bottom')).to.equal('Name des Datenpunkts');
    });
});

describe('lib/configuration - admin screensaver: pinned indicator', () => {
    it('pinned becomes ScreensaverEntityPinned on indicator and bottom only, for state and template items, not raw items', () => {
        expect(screensaverItemToScript({ state: 'a.0.b', pinned: true }, 'indicator').ScreensaverEntityPinned).to.equal(
            true,
        );
        const template = screensaverItemToScript(
            { state: 'a.0.b', template: 'text.window.isOpen', pinned: true },
            'indicator',
        );
        expect(template.ScreensaverEntityPinned).to.equal(true);
        expect(screensaverItemToScript({ state: 'a.0.b', pinned: true }, 'left')).to.not.have.property(
            'ScreensaverEntityPinned',
        );
        expect(screensaverItemToScript({ state: 'a.0.b', pinned: true }, 'bottom').ScreensaverEntityPinned).to.equal(
            true,
        );
        for (const area of ['favorit', 'alternate'] as const) {
            expect(screensaverItemToScript({ state: 'a.0.b', pinned: true }, area), area).to.not.have.property(
                'ScreensaverEntityPinned',
            );
        }
        expect(screensaverItemToScript({ state: 'a.0.b' }, 'indicator')).to.not.have.property(
            'ScreensaverEntityPinned',
        );
        const raw = screensaverItemToScript(
            {
                state: 'a.0.b',
                pinned: true,
                raw: { format: 'script', config: { type: 'script', ScreensaverEntity: 'a.0.c' } },
            },
            'indicator',
        );
        expect(raw).to.not.have.property('ScreensaverEntityPinned');
    });

    it('the indicator list keeps its gaps, so the pinned element stays on the index of the admin list', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Pin', 'tiles'),
            panels: ['NSPanel_1'],
            indicator: [undefined, { state: 'i1' }, undefined, { state: 'i3', pinned: true }],
        };
        const list = buildScreensaverScriptConfig(entry, 'NSPanel_1').indicatorScreensaverEntity;
        expect(list).to.have.length(4);
        expect(list[0]).to.equal(undefined);
        expect(list[2]).to.equal(undefined);
        expect(list[1]).to.not.have.property('ScreensaverEntityPinned');
        expect(list[3]).to.include({ ScreensaverEntity: 'i3', ScreensaverEntityPinned: true });
    });

    it('the bottom list keeps its gaps as well, so the pinned element stays on the index of the admin list', () => {
        const entry: ScreensaverEntry = {
            ...emptyScreensaverEntry('Pin', 'tiles'),
            panels: ['NSPanel_1'],
            bottom: [{ state: 'b0' }, undefined, { state: 'b2', pinned: true }],
        };
        const list = buildScreensaverScriptConfig(entry, 'NSPanel_1').bottomScreensaverEntity;
        expect(list).to.have.length(3);
        expect(list[1]).to.equal(undefined);
        expect(list[0]).to.not.have.property('ScreensaverEntityPinned');
        expect(list[2]).to.include({ ScreensaverEntity: 'b2', ScreensaverEntityPinned: true });
    });
});

describe('lib/configuration - admin screensaver log message', () => {
    const entry = { name: 'Living', mode: 'standard' };
    const screensaver = { uniqueID: 'screensaver', config: { card: 'screensaver' } } as unknown as pages.PageBase;

    it('names the panel by its name, not by its id', () => {
        const message = adminScreensaverMessage(entry, {
            name: 'aabbccddeeff',
            friendlyName: 'nspanel-wz',
            pages: [screensaver],
        });
        expect(message).to.contain(`panel 'nspanel-wz'`);
        expect(message).to.not.contain('aabbccddeeff');
    });

    it('falls back to the id when the panel has no name', () => {
        expect(adminScreensaverMessage(entry, { name: 'aabbccddeeff', pages: [] })).to.contain(`panel 'aabbccddeeff'`);
    });

    it('replaces the screensaver only when a script delivers one', () => {
        const withScript = adminScreensaverMessage(entry, { name: 'a', friendlyName: 'A', pages: [screensaver] });
        expect(withScript).to.contain('replaces the script screensaver of');
        // panel without script: the screensaver of the empty script template is a placeholder
        const withoutScript = adminScreensaverMessage(entry, {
            name: 'a',
            friendlyName: 'A',
            withoutScript: true,
            pages: [screensaver],
        });
        expect(withoutScript).to.contain('is used by');
        expect(withoutScript).to.not.contain('replaces');
    });
});
