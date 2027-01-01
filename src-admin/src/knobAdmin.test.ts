import { expect } from 'chai';
import { KNOB_LIST_MAX_ENTRIES } from '../../src/lib/types/knob';
import {
    ALL_PANELS_SPECIAL_ID,
    emptyScreensaverEntry,
    emptyThermo2Entry,
    emptyThermoEntry,
    pageLinkCard,
    type AdminPanelConfig,
    type ChartEntry,
    type MenuEntry,
    type PageConfigEntry,
    type ScreensaverItemConfig,
} from '../../src/lib/types/adminShareConfig';
import {
    analogClockPanels,
    assignedPanels,
    canUpdateKnob,
    hasHardwareKnob,
    hasScreensaverAction,
    isKnobSetupUnknown,
    knobAccelerationStateId,
    knobCardSupport,
    knobImageLargeOf,
    knobImageOf,
    knobListCanAdd,
    knobListEntryCount,
    knobListExcess,
    knobListUse,
    knobPageIssue,
    knobRotateCanSet,
    knobUpdatePending,
    parseFocusTimeout,
    withKnobImage,
    withKnobListEllipse,
    withKnobSecondColor,
    isAssignedToKnob,
    knobBarsJoined,
    withKnobBarsOutward,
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
    it('knows the cards a knob shows', () => {
        for (const card of [
            'cardGrid',
            'cardGrid2',
            'cardGrid3',
            'cardEntities',
            'cardSchedule',
            'cardThermo2',
            'cardMedia',
            'cardChart',
            'cardLChart',
            'cardPChart',
            'popupPage',
        ]) {
            expect(knobCardSupport(card), card).to.equal('full');
        }
        for (const card of ['cardThermo', 'cardPower', 'cardAlarm', 'cardQR', 'cardTrash']) {
            expect(knobCardSupport(card), card).to.equal('placeholder');
        }
    });

    it('finds the list pages of a knob', () => {
        for (const card of ['cardEntities', 'cardSchedule']) {
            expect(knobListUse(card, ['knob']), card).to.equal('all');
            expect(knobListUse(card, ['knob', 'knob']), card).to.equal('all');
            expect(knobListUse(card, ['eu', 'knob']), card).to.equal('some');
            expect(knobListUse(card, ['eu', 'us-p']), card).to.equal('none');
            // without a panel nothing is known about a knob
            expect(knobListUse(card, []), card).to.equal('none');
        }
        for (const card of ['cardGrid', 'cardGrid2', 'cardGrid3', 'cardThermo2', 'cardMedia']) {
            expect(knobListUse(card, ['knob']), card).to.equal('none');
        }
    });

    it('limits a list of a knob to 48 entries', () => {
        expect(KNOB_LIST_MAX_ENTRIES).to.equal(48);
        expect(knobListCanAdd(0)).to.equal(true);
        expect(knobListCanAdd(47)).to.equal(true);
        // the 49th entry
        expect(knobListCanAdd(48)).to.equal(false);
        expect(knobListCanAdd(63)).to.equal(false);
        expect(knobListExcess(0)).to.equal(0);
        expect(knobListExcess(48)).to.equal(0);
        expect(knobListExcess(49)).to.equal(1);
        expect(knobListExcess(63)).to.equal(15);
    });

    it('counts the entries of a list without the empty places', () => {
        expect(knobListEntryCount(undefined)).to.equal(0);
        expect(knobListEntryCount([])).to.equal(0);
        expect(knobListEntryCount([{}, undefined, {}, null, undefined])).to.equal(2);
        // 48 entries with a gap: the list is full, the gap takes no entry
        const full: unknown[] = Array.from({ length: 49 }, (_, i) => (i === 10 ? undefined : {}));
        expect(knobListEntryCount(full)).to.equal(48);
        expect(knobListCanAdd(knobListEntryCount(full))).to.equal(false);
        expect(knobListExcess(knobListEntryCount(full))).to.equal(0);
    });

    it('stores the ellipse of a list only when it is chosen', () => {
        const page = menu('cardEntities', 'knob');
        const ellipse = withKnobListEllipse(page, true);
        expect(ellipse.knobListEllipse).to.equal(true);
        expect(page).to.not.have.property('knobListEllipse');
        // the roller is the default: no field
        expect(withKnobListEllipse(ellipse, false)).to.deep.equal(page);
        expect(withKnobListEllipse(page, false)).to.not.have.property('knobListEllipse');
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
        // lists and the media page are pages of a knob
        expect(issue(menu('cardEntities', 'eu', 'twin'))).to.equal(undefined);
        expect(issue(menu('cardSchedule', 'knob'))).to.equal(undefined);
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

    it('keeps the large picture only next to an own picture', () => {
        const entry = emptyScreensaverEntry('knob', 'tiles');
        const own = withKnobImage(entry, 'u-0123abcd', 'u197-89abcdef');
        expect(own.knobImageLarge).to.equal('u197-89abcdef');
        expect(knobImageLargeOf(own)).to.equal('u197-89abcdef');
        // an upload without the large picture, another choice: the large one of the picture before is gone
        expect(withKnobImage(own, 'u-11111111')).to.not.have.property('knobImageLarge');
        expect(withKnobImage(own, 'none')).to.not.have.property('knobImageLarge');
        expect(withKnobImage(own, undefined)).to.deep.equal(entry);
        expect(knobImageLargeOf(Object.assign({}, entry, { knobImageLarge: 'u197-89abcdef' }))).to.equal(undefined);
        expect(knobImageLargeOf(Object.assign({}, own, { knobImageLarge: 'u-89abcdef' }))).to.equal(undefined);
    });

    it('counts the panels that show the analog clock', () => {
        const ring = { model: 'knob' };
        const analog = { model: 'knob', knob: { screensaver: 'analog' as const } };
        expect(analogClockPanels([])).to.equal('none');
        expect(analogClockPanels([ring, { model: 'eu' }])).to.equal('none');
        expect(analogClockPanels([analog])).to.equal('all');
        expect(analogClockPanels([analog, ring])).to.equal('some');
        expect(analogClockPanels([analog, { model: 'eu' }])).to.equal('some');
        // the setting of a knob on another model counts for nothing
        expect(analogClockPanels([{ model: 'eu', knob: { screensaver: 'analog' } }])).to.equal('none');
    });

    it('lets turning set a writable number or boolean only', () => {
        expect(knobRotateCanSet('number', true)).to.equal(true);
        expect(knobRotateCanSet('boolean', undefined)).to.equal(true);
        expect(knobRotateCanSet('number', false)).to.equal(false);
        expect(knobRotateCanSet('string', true)).to.equal(false);
        expect(knobRotateCanSet('mixed', true)).to.equal(false);
        expect(knobRotateCanSet(null, true)).to.equal(false);
    });

    it('takes whole seconds as focus timeout', () => {
        expect(parseFocusTimeout('30')).to.equal(30);
        expect(parseFocusTimeout(' 0 ')).to.equal(0);
        for (const text of ['', '-1', '1.5', 'x', '1234567']) {
            expect(parseFocusTimeout(text), text).to.equal(undefined);
        }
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

describe('admin knob - acceleration of turning', () => {
    it('is the state of the panel the adapter listens to', () => {
        expect(knobAccelerationStateId('nspanel-lovelace-ui.0', 'A0_B1_C2_D3_E4_F5')).to.equal(
            'nspanel-lovelace-ui.0.panels.A0_B1_C2_D3_E4_F5.cmd.knobAcceleration',
        );
        expect(knobAccelerationStateId('nspanel-lovelace-ui.1', 'web_0a1b')).to.equal(
            'nspanel-lovelace-ui.1.panels.web_0a1b.cmd.knobAcceleration',
        );
    });
});

describe('admin knob - chart pages', () => {
    it('knows whether a knob shows a page', () => {
        const knob = panels.find(panel => panel.model === 'knob');
        const other = panels.find(panel => panel.model !== 'knob');
        expect(knob && other, 'panels of the test').to.not.equal(undefined);
        expect(isAssignedToKnob([{ topic: knob?.topic ?? '' }], panels)).to.equal(true);
        expect(isAssignedToKnob([{ topic: other?.topic ?? '' }], panels)).to.equal(false);
        expect(isAssignedToKnob([{ topic: ALL_PANELS_SPECIAL_ID }], panels)).to.equal(true);
        expect(isAssignedToKnob(undefined, panels)).to.equal(false);
        expect(isAssignedToKnob([{ topic: ALL_PANELS_SPECIAL_ID }], [])).to.equal(false);
    });

    it('sets and removes the direction of the bars', () => {
        const entry: ChartEntry = { card: 'cardChart', uniqueName: 'c' };
        expect(withKnobBarsOutward(entry, true)).to.deep.equal({ ...entry, knobBarsOutward: true });
        expect(withKnobBarsOutward({ ...entry, knobBarsOutward: true }, false)).to.deep.equal(entry);
    });

    it('tells how many hours a bar of a long window covers', () => {
        expect([1, 24, 60, 61, 168, 720].map(knobBarsJoined)).to.deep.equal([1, 1, 1, 2, 3, 12]);
    });
});
