import { expect } from 'chai';
import {
    KNOB_ALARM_INPUTS,
    KNOB_ALARM_INPUT_DEFAULT,
    KNOB_CFG_ALARM_INPUT,
    KNOB_LIST_MAX_ENTRIES,
    parseKnobAlarmInput,
} from '../../src/lib/types/knob';
import {
    ALL_PANELS_SPECIAL_ID,
    emptyScreensaverEntry,
    emptyThermo2Entry,
    emptyThermoEntry,
    pageLinkCard,
    type AdminPanelConfig,
    type ChartEntry,
    type MenuEntry,
    type NavigationMap,
    type PanelListEntry,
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
    knobAlarmInputStateId,
    knobCardSupport,
    knobCodeIssue,
    knobImageLargeOf,
    knobImageOf,
    knobImageSourceError,
    knobImageSourceOf,
    knobLevelIssues,
    knobPageListSize,
    knobListCanAdd,
    knobListEntryCount,
    knobListExcess,
    knobListUse,
    knobPageIssue,
    knobRotateCanSet,
    knobUpdatePending,
    parseFocusTimeout,
    withKnobImage,
    withKnobImageSource,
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
            'cardAlarm',
            'cardQR',
            'popupPage',
        ]) {
            expect(knobCardSupport(card), card).to.equal('full');
        }
        for (const card of ['cardThermo', 'cardPower', 'cardTrash']) {
            expect(knobCardSupport(card), card).to.equal('placeholder');
        }
    });

    it('names the knobs a PIN with more than 10 digits cannot be entered on', () => {
        const alarm = (pin: number, ...topics: string[]): PageConfigEntry => ({
            card: 'cardAlarm',
            uniqueName: 'door',
            headline: '',
            alarmType: 'unlock',
            button1: '',
            button2: '',
            button3: '',
            button4: '',
            button5: '',
            button6: '',
            button7: '',
            button8: '',
            pin,
            navigationAssignment: topics.map(topic => ({ topic })),
        });
        const issue = (entry: PageConfigEntry, servicePin = ''): string[] =>
            knobCodeIssue(entry, [entry], panels, servicePin);
        expect(issue(alarm(12345678901, 'eu', 'knob', 'twin'))).to.deep.equal(['Knob', 'twin']);
        expect(issue(alarm(1234567890, 'knob'))).to.deep.equal([]);
        expect(issue(alarm(0, 'knob'), '12345678901')).to.deep.equal([]);
        expect(issue(alarm(12345678901, 'eu'))).to.deep.equal([]);
        // the service PIN of the instance
        expect(issue(alarm(-1, 'knob'), '12345678901')).to.deep.equal(['Knob']);
        expect(issue(alarm(-1, 'knob'), '1234567890')).to.deep.equal([]);
        expect(issue(menu('cardGrid', 'knob'), '12345678901')).to.deep.equal([]);
        // a page link counts with its own panels and the PIN of its target
        const link: PageConfigEntry = {
            card: pageLinkCard,
            uniqueName: 'link',
            target: 'door',
            navigationAssignment: [{ topic: 'knob' }],
        };
        expect(knobCodeIssue(link, [alarm(12345678901, 'eu'), link], panels, '')).to.deep.equal(['Knob']);
        expect(knobCodeIssue(link, [link], panels, '')).to.deep.equal([]);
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

    it('keeps the source of the picture only for the kind it belongs to', () => {
        const entry = emptyScreensaverEntry('knob', 'tiles');
        const own = withKnobImage(entry, 'u-0123abcd', 'u197-89abcdef');
        const url = withKnobImage(own, 'url');
        expect(url).to.not.have.property('knobImageLarge');
        expect(knobImageSourceOf(url)).to.equal('');
        expect(knobImageSourceError(url)).to.equal('knob_image_urlInvalid');
        const camera = withKnobImageSource(url, ' http://cam/a.jpg ');
        expect(knobImageSourceOf(camera)).to.equal('http://cam/a.jpg');
        expect(knobImageSourceError(camera)).to.equal(undefined);
        expect(knobImageSourceError(withKnobImageSource(url, 'cam/a.jpg'))).to.equal('knob_image_urlInvalid');
        const state = withKnobImage(camera, 'state');
        expect(knobImageSourceOf(state)).to.equal('');
        expect(knobImageSourceError(state)).to.equal('knob_image_stateMissing');
        expect(knobImageSourceError(withKnobImageSource(state, '0_userdata.0.picture'))).to.equal(undefined);
        expect(knobImageLargeOf(Object.assign({}, state, { knobImageLarge: 'u197-89abcdef' }))).to.equal(undefined);
        expect(withKnobImage(camera, undefined)).to.deep.equal(entry);
        expect(knobImageSourceOf(Object.assign({}, entry, { knobImageSource: 'x' }))).to.equal('');
        expect(knobImageSourceError(entry)).to.equal(undefined);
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

describe('admin knob - entry of the alarm code', () => {
    it('is the state of the panel the adapter listens to', () => {
        expect(knobAlarmInputStateId('nspanel-lovelace-ui.0', 'A0_B1_C2_D3_E4_F5')).to.equal(
            'nspanel-lovelace-ui.0.panels.A0_B1_C2_D3_E4_F5.cmd.knobAlarmInput',
        );
    });

    it('offers the safe first as the default, every way with the number the adapter sends', () => {
        expect(KNOB_ALARM_INPUTS).to.deep.equal(['safe', 'random', 'zero']);
        expect(KNOB_ALARM_INPUT_DEFAULT).to.equal('safe');
        expect(KNOB_ALARM_INPUTS.map(input => KNOB_CFG_ALARM_INPUT[input])).to.deep.equal([2, 0, 1]);
        for (const input of KNOB_ALARM_INPUTS) {
            expect(parseKnobAlarmInput(KNOB_CFG_ALARM_INPUT[input]), input).to.equal(input);
        }
        for (const value of [null, undefined, '', 7, 'x', true]) {
            expect(parseKnobAlarmInput(value), String(value)).to.equal('safe');
        }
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

describe('knob: size of a level', () => {
    const chain = (count: number): NavigationMap =>
        Array.from({ length: count }, (_, i) => ({
            page: i === 0 ? 'main' : `p${i}`,
            ...(i > 0 ? { prev: i === 1 ? 'main' : `p${i - 1}` } : {}),
            ...(i < count - 1 ? { next: `p${i + 1}` } : {}),
        }));
    const knob: AdminPanelConfig = {
        id: '1',
        name: 'Dreh',
        topic: 'knob/topic',
        model: 'knob',
    };
    const on = (navigationMap: NavigationMap): PanelListEntry[] => [
        {
            panelName: 'A1',
            friendlyName: 'Dreh',
            panelTopic: 'knob/topic',
            navigationMap,
        },
    ];
    const page = (uniqueName: string, prev?: string): MenuEntry => ({
        uniqueName,
        headline: uniqueName,
        card: 'cardGrid',
        pageItems: [],
        navigationAssignment: [{ topic: 'knob/topic', navigation: prev ? { prev } : {} }],
    });

    it('counts the level and every target outside of it once, not the sub level', () => {
        expect(knobPageListSize([])).to.equal(0);
        expect(knobPageListSize(chain(96))).to.equal(96);
        const map = chain(96).map(e => ({
            ...e,
            home: 'screensaver_target_of_none',
            parent: 'up',
        }));
        expect(knobPageListSize([...map, { page: 'up' }, { page: 'x', nodeType: 'stateRef' }])).to.equal(98);
        // two levels of 60 pages each
        const below = chain(60).map(e => ({
            page: `s_${e.page}`,
            ...(e.prev ? { prev: `s_${e.prev}` } : {}),
            ...(e.next ? { next: `s_${e.next}` } : {}),
        }));
        expect(knobPageListSize([...chain(60), ...below])).to.equal(60);
    });

    it('names a knob above the limit, no other panel', () => {
        expect(knobLevelIssues([knob], on(chain(96)), [])).to.deep.equal([]);
        expect(knobLevelIssues([knob], on(chain(97)), [])).to.deep.equal([{ panel: 'Dreh', kind: 'level', count: 97 }]);
        expect(knobLevelIssues([{ ...knob, model: 'eu' }], on(chain(97)), [])).to.deep.equal([]);
    });

    it('takes the unsaved assignment of the edited page into account', () => {
        const edited = page('new', 'p50');
        const assignment = edited.navigationAssignment ?? [];
        const issues = knobLevelIssues([knob], on(chain(96)), [edited], {
            uniqueName: 'new',
            node: 'new',
            assignment,
        });
        expect(issues).to.deep.equal([{ panel: 'Dreh', kind: 'level', count: 97 }]);
    });

    it('without the navigation of the adapter: counts the assigned pages', () => {
        const entries = Array.from({ length: 97 }, (_, i) => page(`p${i}`));
        expect(knobLevelIssues([knob], undefined, entries)).to.deep.equal([
            { panel: 'Dreh', kind: 'assigned', count: 97 },
        ]);
        expect(knobLevelIssues([knob], undefined, entries.slice(1))).to.deep.equal([]);
    });
});
