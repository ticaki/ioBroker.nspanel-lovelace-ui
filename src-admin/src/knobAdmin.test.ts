import { expect } from 'chai';
import {
    ALL_PANELS_SPECIAL_ID,
    emptyScreensaverEntry,
    emptyThermo2Entry,
    emptyThermoEntry,
    pageLinkCard,
    type AdminPanelConfig,
    type MenuEntry,
    type PageConfigEntry,
    type ScreensaverItemConfig,
} from '../../src/lib/types/adminShareConfig';
import {
    assignedPanels,
    canUpdateKnob,
    hasHardwareKnob,
    hasScreensaverAction,
    isKnobSetupUnknown,
    knobCardSupport,
    knobImageOf,
    knobItemHintKey,
    knobPageIssue,
    knobManualScreensaver,
    knobSecondColor,
    knobSettingsOf,
    knobUpdatePending,
    parseFocusTimeout,
    withKnobImage,
    withKnobManualScreensaver,
    withKnobSecondColor,
} from './knobAdmin';

const panels: AdminPanelConfig[] = [
    { topic: 'eu', name: 'Kitchen', model: 'eu' },
    { topic: 'knob', name: 'Knob', model: 'knob' },
    { topic: 'twin', model: 'knob' },
    { name: 'without topic', model: 'knob' },
];

function menu(card: MenuEntry['card'], ...topics: string[]): MenuEntry {
    return {
        card,
        uniqueName: card,
        headline: '',
        pageItems: [],
        navigationAssignment: topics.map(topic => ({ topic })),
    };
}

describe('knobAdmin', () => {
    it('knows the cards of the first stage', () => {
        for (const card of ['cardGrid', 'cardGrid2', 'cardGrid3', 'cardThermo2']) {
            expect(knobCardSupport(card), card).to.equal('full');
        }
        for (const card of ['cardEntities', 'cardSchedule']) {
            expect(knobCardSupport(card), card).to.equal('list');
        }
        for (const card of ['cardThermo', 'cardMedia', 'cardPower', 'cardAlarm', 'cardQR', 'cardChart', 'cardTrash']) {
            expect(knobCardSupport(card), card).to.equal('placeholder');
        }
    });

    it('finds the panels of an assignment, "all panels" without the excluded ones', () => {
        const topics = (list: AdminPanelConfig[]): (string | undefined)[] => list.map(p => p.topic);
        expect(topics(assignedPanels([{ topic: 'knob' }, { topic: 'gone' }], panels))).to.deep.equal(['knob']);
        expect(topics(assignedPanels([{ topic: ALL_PANELS_SPECIAL_ID }], panels))).to.deep.equal([
            'eu',
            'knob',
            'twin',
        ]);
        expect(
            topics(
                assignedPanels(
                    [{ topic: ALL_PANELS_SPECIAL_ID }, { topic: 'knob' }, { topic: 'twin', navigation: {} }],
                    panels,
                ),
            ),
        ).to.deep.equal(['eu', 'twin']);
        expect(assignedPanels(undefined, panels)).to.deep.equal([]);
    });

    it('marks only pages that are assigned to a knob', () => {
        const thermo: PageConfigEntry = { ...emptyThermoEntry('old'), navigationAssignment: [{ topic: 'knob' }] };
        const thermo2: PageConfigEntry = { ...emptyThermo2Entry('new'), navigationAssignment: [{ topic: 'knob' }] };
        const issue = (entry: PageConfigEntry, entries: PageConfigEntry[] = [entry]): unknown =>
            knobPageIssue(entry, entries, panels);
        expect(issue(menu('cardGrid', 'knob'))).to.equal(undefined);
        expect(issue(thermo2)).to.equal(undefined);
        expect(issue(menu('cardEntities', 'eu'))).to.equal(undefined);
        expect(issue(menu('cardEntities', 'eu', 'twin'))).to.deep.equal({ support: 'list', panels: ['twin'] });
        expect(issue(thermo)).to.deep.equal({ support: 'placeholder', panels: ['Knob'] });
        const link = (target: string): PageConfigEntry => ({
            card: pageLinkCard,
            uniqueName: 'link',
            target,
            navigationAssignment: [{ topic: 'knob' }],
        });
        expect(issue(link('old'), [thermo, link('old')])).to.deep.equal({ support: 'placeholder', panels: ['Knob'] });
        expect(issue(link('new'), [thermo2, link('new')])).to.equal(undefined);
        expect(issue(link('gone'))).to.equal(undefined);
    });

    it('keeps the second color next to the first one', () => {
        const item: ScreensaverItemConfig = { state: 'a.0.b', colorOn: '#ff0000' };
        const two = withKnobSecondColor(item, 'colorOn', '#00ff00');
        expect(two).to.deep.equal({ state: 'a.0.b', colorOn: '#ff0000', colorOn2: '#00ff00' });
        expect(knobSecondColor(two, 'colorOn')).to.equal('#00ff00');
        expect(knobSecondColor(two, 'colorOff')).to.equal('');
        expect(knobSecondColor(undefined, 'trueColor')).to.equal('');
        expect(withKnobSecondColor(two, 'colorOn', '')).to.deep.equal(item);
        expect(item).to.deep.equal({ state: 'a.0.b', colorOn: '#ff0000' });
    });

    it('stores the picture of the screensaver, without one the weather decides', () => {
        const entry = emptyScreensaverEntry('knob', 'tiles');
        expect(knobImageOf(entry)).to.equal(undefined);
        expect(knobImageOf(withKnobImage(entry, 'none'))).to.equal('none');
        const own = withKnobImage(entry, 'u-0123abcd');
        expect(knobImageOf(own)).to.equal('u-0123abcd');
        expect(withKnobImage(own, undefined)).to.deep.equal(entry);
        expect(knobImageOf(Object.assign({}, entry, { knobImage: '../x' }))).to.equal(undefined);
    });

    it('keeps the screensaver by hand next to the other settings, off by default', () => {
        for (const config of [undefined, null, {}, { mode: 'direct' } as const]) {
            expect(knobManualScreensaver(config)).to.equal(false);
            expect(knobManualScreensaver(knobSettingsOf(config))).to.equal(false);
        }
        const on = withKnobManualScreensaver(knobSettingsOf({ mode: 'direct' }), true);
        expect(on).to.deep.equal({ mode: 'direct', focusTimeout: 30, manualScreensaver: true });
        // the complete settings do not lose it, also with another value changed
        expect(knobSettingsOf(on)).to.deep.equal(on);
        expect(knobManualScreensaver(knobSettingsOf({ ...on, focusTimeout: 5 }))).to.equal(true);
        expect(knobManualScreensaver(withKnobManualScreensaver(on, false))).to.equal(false);
        expect(knobManualScreensaver(Object.assign({}, on, { manualScreensaver: 'yes' }))).to.equal(false);
    });

    it('takes whole seconds as focus timeout', () => {
        expect(parseFocusTimeout('30')).to.equal(30);
        expect(parseFocusTimeout(' 0 ')).to.equal(0);
        for (const text of ['', '-1', '1.5', 'x', '1234567']) {
            expect(parseFocusTimeout(text), text).to.equal(undefined);
        }
    });

    it('names the items without popup', () => {
        expect(knobItemHintKey('blind')).to.equal('knob_item_noPopup');
        expect(knobItemHintKey('volume')).to.equal('knob_item_pressOnly');
        expect(knobItemHintKey('hue')).to.equal(undefined);
        expect(knobItemHintKey(null)).to.equal(undefined);
    });

    it('finds an action the favorite of a knob ignores', () => {
        const raw = (config: Record<string, unknown>): ScreensaverItemConfig => ({
            state: '',
            action: { kind: 'button', state: 'a.0.b' },
            raw: { format: 'script', config },
        });
        expect(hasScreensaverAction({})).to.equal(false);
        expect(hasScreensaverAction({ action: { kind: 'switch', state: 'a.0.b' } })).to.equal(true);
        expect(hasScreensaverAction({ longPress: { kind: 'trigger' } })).to.equal(true);
        // only the raw data count for a raw item
        expect(hasScreensaverAction(raw({ ScreensaverEntity: 'a.0.b', ScreensaverEntityButton: null }))).to.equal(
            false,
        );
        expect(hasScreensaverAction(raw({ ScreensaverEntityNaviToPage: 'main' }))).to.equal(true);
        expect(hasScreensaverAction(raw({ ScreensaverEntityLongPressTrigger: true }))).to.equal(true);
    });

    it('offers setup and update only with an adapter that knows the knob', () => {
        expect(hasHardwareKnob(panels)).to.equal(true);
        expect(hasHardwareKnob([{ model: 'knob', kind: 'web' }, { model: 'eu' }])).to.equal(false);
        expect(isKnobSetupUnknown({ error: 'sendToAnyError' })).to.equal(true);
        expect(isKnobSetupUnknown({ error: 'sendToKnobImageMissing' })).to.equal(false);
        expect(isKnobSetupUnknown({})).to.equal(false);
        expect(isKnobSetupUnknown('timeout')).to.equal(false);
        expect(canUpdateKnob({ _noBerry: true, _isEmulator: false })).to.equal(true);
        expect(canUpdateKnob({ _noBerry: true, _isEmulator: true })).to.equal(false);
        expect(canUpdateKnob({ _noBerry: false })).to.equal(false);
        expect(knobUpdatePending({ _check_tasmota: true })).to.equal(true);
        expect(knobUpdatePending({})).to.equal(false);
    });
});
