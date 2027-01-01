import { expect } from 'chai';
import type { ScreensaverArea, ScreensaverItemConfig } from '../../src/lib/types/adminShareConfig';
import { screensaverItemToScript } from '../../src/lib/configuration/admin-screensaver-item';
import { parseScreensaverItemFile, screensaverItemFile, type ScreensaverStateKind } from './itemTransfer';
import { withKnobSecondColor } from './knobAdmin';
import { buildScreensaverItem, screensaverColorMode, type ScreensaverItemBuildInput } from './screensaverItemBuild';

/** a migrated window contact: a number 0 / 1 with an icon for 0 */
const migrated: ScreensaverItemConfig = {
    state: 'hm-rpc.0.ABC.1.STATE',
    headline: 'Haustür',
    iconOn: 'door-open',
    iconOff: 'door',
    unit: '',
    factor: 0,
    decimals: 0,
    colorScale: { val_min: 0, val_max: 1, val_best: 0 },
    colorOn: '#ff0000',
    colorOff: '#00ff00',
};

/** the item with every field, also those the dialog does not show for a kind */
const full: ScreensaverItemConfig = {
    ...migrated,
    iconSelect: [{ value: 1, icon: 'home' }],
    textOn: 'on',
    textOff: 'off',
    dateFormat: { dateStyle: 'short' },
    enabled: 'a.0.b',
    visibleCondition: 'val',
    fillIfBelowMin: false,
    pinned: true,
    iconTextSize: 3,
    showText: true,
    action: { kind: 'navigate', page: 'main' },
    longPress: { kind: 'trigger' },
};

/**
 * the input of an item that was opened and not changed
 *
 * @param item the stored item
 * @param kind what its state holds
 * @param change what was changed
 */
function opened(
    item: ScreensaverItemConfig,
    kind: ScreensaverStateKind,
    change: Partial<ScreensaverItemBuildInput> = {},
): ScreensaverItemBuildInput {
    const colorMode = screensaverColorMode(item);
    const source = item.template ? 'template' : 'state';
    return {
        draft: item,
        source,
        colorMode,
        kind,
        loaded: { state: item.state, source, colorMode, kind },
        templateNeedsObject: true,
        actionsAllowed: true,
        actionComplete: true,
        longPressComplete: true,
        ...change,
    };
}

describe('screensaverItemBuild', () => {
    const kinds: ScreensaverStateKind[] = ['boolean', 'number', 'date', 'other', 'unknown'];
    const areas: ScreensaverArea[] = ['favorit', 'alternate', 'left', 'bottom', 'indicator'];

    it('a migrated number item keeps the icon for 0 through save, export and import', () => {
        const saved = buildScreensaverItem(opened(migrated, 'number'));
        expect(saved).to.deep.equal(migrated);
        const file = JSON.stringify(screensaverItemFile(migrated, 'indicator'));
        const parsed = parseScreensaverItemFile(file, 'indicator', undefined);
        const imported = parsed.ok ? buildScreensaverItem(opened(parsed.item.item, 'number')) : null;
        expect(imported).to.deep.equal(migrated);
        if (!imported) {
            return;
        }
        const element = screensaverItemToScript(imported, 'indicator', { type: 'number', role: 'value.window' });
        expect(element).to.deep.equal(
            screensaverItemToScript(migrated, 'indicator', { type: 'number', role: 'value.window' }),
        );
        expect(element).to.include({
            ScreensaverEntityIconOn: 'door-open',
            ScreensaverEntityIconOff: 'door',
            ScreensaverEntityText: 'Haustür',
            ScreensaverEntityUnitText: '',
        });
    });

    it('opening and applying changes nothing, whatever the state holds and wherever the item is', () => {
        for (const kind of kinds) {
            for (const actionsAllowed of [true, false]) {
                const unchanged = opened(full, kind, {
                    actionsAllowed,
                    actionComplete: actionsAllowed,
                    longPressComplete: actionsAllowed,
                });
                expect(buildScreensaverItem(unchanged), kind).to.deep.equal(full);
                for (const item of [
                    { ...full, colorScale: undefined, colorOn: undefined, colorState: 'a.0.color' },
                    { ...full, colorScale: undefined, colorState: 'a.0.color' },
                    { ...full, template: 'text.x', readOptions: { a: 1 } },
                ]) {
                    expect(buildScreensaverItem({ ...unchanged, ...opened(item, kind) }), kind).to.deep.equal(item);
                }
            }
            for (const area of areas) {
                const file = JSON.stringify(screensaverItemFile(full, area));
                const parsed = parseScreensaverItemFile(file, area, undefined);
                expect(parsed).to.deep.equal({ ok: true, item: { item: full, from: area } });
            }
        }
    });

    it('what the source area does not show is used by an area that does', () => {
        const file = JSON.stringify(screensaverItemFile(migrated, 'indicator'));
        const parsed = parseScreensaverItemFile(file, 'bottom', undefined);
        expect(parsed).to.deep.equal({ ok: true, item: { item: migrated, from: 'indicator' } });
    });

    it('the color mode is the one the adapter uses', () => {
        expect(screensaverColorMode({})).to.equal('fixed');
        expect(screensaverColorMode({ colorState: 'a.0.b' })).to.equal('state');
        expect(screensaverColorMode({ colorState: 'a.0.b', colorOn: '#ffffff' })).to.equal('fixed');
        expect(screensaverColorMode({ colorState: 'a.0.b', colorScale: { val_min: 0, val_max: 1 } })).to.equal('scale');
    });

    it('a state of another kind drops what the dialog does not show for it', () => {
        const before = opened(full, 'number').loaded;
        const toBoolean = buildScreensaverItem(opened(full, 'boolean', { loaded: before }));
        expect(toBoolean).to.not.have.any.keys('unit', 'factor', 'decimals', 'colorScale', 'iconSelect', 'dateFormat');
        expect(toBoolean).to.include({ iconOff: 'door', textOn: 'on', textOff: 'off' });
        const toOther = buildScreensaverItem(opened(full, 'other', { loaded: before }));
        expect(toOther).to.not.have.any.keys('iconOff', 'colorOff', 'textOn', 'unit', 'iconSelect');
        // not known yet, or the state of the loaded item does not exist: nothing is dropped
        expect(buildScreensaverItem(opened(full, 'unknown', { loaded: before }))).to.deep.equal(full);
        const missing = opened(full, 'unknown').loaded;
        expect(buildScreensaverItem(opened(full, 'boolean', { loaded: missing }))).to.deep.equal(full);
    });

    it('a new item has no leftovers of another kind, a number keeps the icon for 0', () => {
        const item = buildScreensaverItem(opened(full, 'number', { loaded: null }));
        expect(item).to.include({ iconOff: 'door', unit: '', factor: 0 });
        expect(item).to.not.have.any.keys('textOn', 'textOff', 'dateFormat');
        expect(buildScreensaverItem(opened(full, 'other', { loaded: null }))).to.not.have.any.keys('iconOff', 'unit');
        expect(buildScreensaverItem(opened({ state: ' ' }, 'unknown', { loaded: null }))).to.equal(null);
    });

    it('an indicator with a state as text keeps the value fields of that state, the icon fields follow its own', () => {
        // the indicator is a boolean, the state of its text a number
        const item = buildScreensaverItem(opened(full, 'boolean', { loaded: null, valueKind: 'number' }));
        expect(item).to.include({ unit: '', factor: 0, decimals: 0, iconOff: 'door' });
        expect(item).to.not.have.any.keys('textOn', 'textOff', 'dateFormat', 'colorScale', 'iconSelect');
        // a boolean as text keeps the on / off texts, a number indicator its scale and icon list
        const bool = buildScreensaverItem(opened(full, 'number', { loaded: null, valueKind: 'boolean' }));
        expect(bool).to.include({ textOn: 'on', textOff: 'off' });
        expect(bool).to.have.any.keys('colorScale', 'iconSelect');
        expect(bool).to.not.have.any.keys('unit', 'factor', 'decimals');
    });

    it('a changed color mode or source drops the fields of the old one', () => {
        const loaded = opened(full, 'number').loaded;
        const fixed = buildScreensaverItem(opened(full, 'number', { colorMode: 'fixed', loaded }));
        expect(fixed).to.not.have.any.keys('colorScale', 'colorState', 'colorOff');
        expect(fixed).to.include({ iconOff: 'door', colorOn: '#ff0000' });
        const state = buildScreensaverItem(opened(full, 'number', { colorMode: 'state', loaded }));
        expect(state).to.not.have.any.keys('colorScale', 'colorOn', 'colorOff');
        const draft = { ...full, template: 'text.x' };
        expect(buildScreensaverItem({ ...opened(draft, 'number', { loaded }), source: 'template' })).to.deep.equal({
            state: full.state,
            template: 'text.x',
            enabled: 'a.0.b',
            visibleCondition: 'val',
            action: full.action,
            longPress: full.longPress,
            iconTextSize: 3,
            pinned: true,
            showText: true,
        });
    });

    it('keeps what turning does at the main icon, also next to a template', () => {
        const item: ScreensaverItemConfig = { state: '0_userdata.0.lamp', iconOn: 'lamp', knobRotate: 'set' };
        expect(buildScreensaverItem(opened(item, 'number'))).to.include({ knobRotate: 'set' });
        // a state item that becomes a template item: only what the template does not bring is kept
        const { loaded } = opened(item, 'number');
        const template = { ...item, template: 'text.x' };
        expect(buildScreensaverItem({ ...opened(template, 'number', { loaded }), source: 'template' })).to.deep.equal({
            state: item.state,
            template: 'text.x',
            knobRotate: 'set',
        });
    });

    it('the second color of a knob goes where the first one goes', () => {
        const fixed: ScreensaverItemConfig = {
            state: 'a.0.b',
            iconOn: 'home',
            colorOn: '#ff0000',
            colorOff: '#0000ff',
        };
        const two = withKnobSecondColor(withKnobSecondColor(fixed, 'colorOn', '#00ff00'), 'colorOff', '#00ffff');
        const colors = (change: Partial<ScreensaverItemBuildInput>, kind: ScreensaverStateKind): string[] => {
            const item = buildScreensaverItem({ ...opened(two, kind), loaded: null, ...change });
            return [item?.colorOn2 ?? '', item?.colorOff2 ?? ''];
        };
        expect(buildScreensaverItem(opened(two, 'number'))).to.deep.equal(two);
        expect(colors({}, 'boolean')).to.deep.equal(['#00ff00', '#00ffff']);
        expect(colors({}, 'number')).to.deep.equal(['#00ff00', '']);
        expect(colors({ colorMode: 'scale' }, 'number')).to.deep.equal(['', '']);
        expect(colors({ colorMode: 'state' }, 'boolean')).to.deep.equal(['', '']);
    });

    it('an incomplete action is not stored', () => {
        const item = buildScreensaverItem(opened(full, 'number', { actionComplete: false, longPressComplete: false }));
        expect(item).to.not.have.any.keys('action', 'longPress');
    });
});
