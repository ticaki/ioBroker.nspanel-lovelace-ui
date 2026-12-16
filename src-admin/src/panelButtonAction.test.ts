import { expect } from 'chai';
import {
    buildPanelButtonAction,
    buildPanelButtonDoubleAction,
    isPanelButtonDialogMode,
    isPanelButtonDoubleDialogMode,
    panelButtonFieldsOf,
    type PanelButtonDoubleFields,
    type PanelButtonFields,
} from './panelButtonAction';

const fields = (over: Partial<PanelButtonFields>): PanelButtonFields => ({
    mode: 'none',
    page: '',
    target: 'next',
    stateId: '',
    delay: '',
    ...over,
});

describe('src-admin - buildPanelButtonAction', () => {
    it('builds the mode navigation with each target, other fields do not matter', () => {
        for (const target of ['next', 'prev', 'home', 'parent'] as const) {
            expect(
                buildPanelButtonAction(fields({ mode: 'navigation', target, page: 'x', stateId: 'a.0.b' })),
            ).to.deep.equal({ ok: true, action: { mode: 'navigation', target } });
        }
    });

    it('keeps the rules of the other modes', () => {
        expect(buildPanelButtonAction(fields({ mode: 'none' }))).to.deep.equal({ ok: true, action: undefined });
        expect(buildPanelButtonAction(fields({ mode: 'page', page: ' main ' }))).to.deep.equal({
            ok: true,
            action: { mode: 'page', page: 'main' },
        });
        expect(buildPanelButtonAction(fields({ mode: 'page' }))).to.deep.equal({ ok: false });
        expect(buildPanelButtonAction(fields({ mode: 'switch', stateId: 'a.0.' }))).to.deep.equal({ ok: false });
        expect(buildPanelButtonAction(fields({ mode: 'button', stateId: 'a.0.b' }))).to.deep.equal({
            ok: true,
            action: { mode: 'button', state: 'a.0.b' },
        });
        expect(buildPanelButtonAction(fields({ mode: 'buttonDelayOn', stateId: 'a.0.b', delay: '1,5' }))).to.deep.equal(
            { ok: true, action: { mode: 'buttonDelayOn', state: 'a.0.b', delay: 1.5 } },
        );
        expect(buildPanelButtonAction(fields({ mode: 'buttonDelayOn', stateId: 'a.0.b', delay: '0' }))).to.deep.equal({
            ok: false,
        });
    });

    it('builds the mode screensaver without any target, other fields do not matter', () => {
        expect(
            buildPanelButtonAction(fields({ mode: 'screensaver', page: 'x', stateId: 'a.0.b', delay: '3' })),
        ).to.deep.equal({ ok: true, action: { mode: 'screensaver' } });
    });

    it('knows the modes of the select', () => {
        expect(isPanelButtonDialogMode('screensaver')).to.equal(true);
        expect(isPanelButtonDialogMode('navigation')).to.equal(true);
        expect(isPanelButtonDialogMode('none')).to.equal(true);
        expect(isPanelButtonDialogMode('dance')).to.equal(false);
    });
});

const doubleFields = (over: Partial<PanelButtonDoubleFields>): PanelButtonDoubleFields => ({
    mode: 'none',
    page: '',
    target: 'next',
    stateId: '',
    delay: '',
    ...over,
});

describe('src-admin - buildPanelButtonDoubleAction', () => {
    it('has no double press with mode none', () => {
        expect(buildPanelButtonDoubleAction(doubleFields({ mode: 'none' }))).to.deep.equal({
            ok: true,
            action: undefined,
        });
    });

    it('builds "only datapoint" without further fields', () => {
        expect(buildPanelButtonDoubleAction(doubleFields({ mode: 'stateOnly', stateId: 'a.0.b' }))).to.deep.equal({
            ok: true,
            action: { mode: 'stateOnly' },
        });
    });

    it('uses the rules of the single press for the actions', () => {
        expect(buildPanelButtonDoubleAction(doubleFields({ mode: 'switch', stateId: 'a.0.b' }))).to.deep.equal({
            ok: true,
            action: { mode: 'switch', state: 'a.0.b' },
        });
        expect(buildPanelButtonDoubleAction(doubleFields({ mode: 'page' }))).to.deep.equal({ ok: false });
        expect(
            buildPanelButtonDoubleAction(doubleFields({ mode: 'buttonOnDelayOff', stateId: 'a.0.b', delay: 'x' })),
        ).to.deep.equal({ ok: false });
    });

    it('accepts only the modes of the double press select', () => {
        expect(isPanelButtonDoubleDialogMode('stateOnly')).to.equal(true);
        expect(isPanelButtonDoubleDialogMode('none')).to.equal(true);
        expect(isPanelButtonDoubleDialogMode('screensaver')).to.equal(true);
        expect(isPanelButtonDoubleDialogMode('dance')).to.equal(false);
        expect(isPanelButtonDialogMode('stateOnly')).to.equal(false);
    });

    it('fills the fields from a stored entry', () => {
        expect(panelButtonFieldsOf(undefined)).to.deep.equal(doubleFields({}));
        expect(panelButtonFieldsOf({ mode: 'stateOnly' })).to.deep.equal(doubleFields({ mode: 'stateOnly' }));
        expect(panelButtonFieldsOf({ mode: 'buttonDelayOn', state: 'a.0.b', delay: 1.5 })).to.deep.equal(
            doubleFields({ mode: 'buttonDelayOn', stateId: 'a.0.b', delay: '1.5' }),
        );
    });
});
