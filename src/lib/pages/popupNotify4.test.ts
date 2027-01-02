/**
 * popupNotify4 (knob): message, choice of the page, the other models and the queue.
 */
import { expect } from 'chai';
import { Color } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import { Controller } from '../controller/controller';
import type * as pages from '../types/pages';
import type { NSpanelModel } from '../types/types';
import { PagePopup } from './pagePopup';
import { popupNotify4Message, usePopupNotify4 } from './popupNotify4';

const RED = { r: 255, g: 0, b: 0 };
const BLUE = { r: 0, g: 0, b: 255 };
const noop = (): void => undefined;

function entry(over: Partial<pages.PagePopupDataDetails> = {}): pages.PagePopupDataDetails {
    return {
        id: 'e',
        priority: 50,
        type: 'information',
        headline: 'Head',
        text: 'Text',
        buttonRight: '',
        alwaysOn: true,
        ...over,
    };
}

interface Bench {
    page: PagePopup;
    sent: string[];
    states: string[];
    warnings: string[];
}

function popup(details: pages.PagePopupDataDetails[], model: NSpanelModel, isVirtual = false): Bench {
    const sent: string[] = [];
    const states: string[] = [];
    const warnings: string[] = [];
    const state = (name: string): unknown => ({
        setState: async (v: unknown): Promise<void> => {
            states.push(`${name}=${String(v)}`);
            return Promise.resolve();
        },
    });
    const page = Object.create(PagePopup.prototype) as PagePopup;
    Object.assign(page, {
        card: 'popupNotify',
        id: 'pop',
        name: 'pop',
        visibility: true,
        refreshInterval: 0,
        lastCardCounter: 0,
        step: 0,
        lastpage: [],
        detailsArray: details,
        notify3Warnings: new Set<string>(),
        items: {
            card: 'popupNotify',
            data: { setStateYes: state('yes'), setStateNo: state('no'), setStateID: state('id') },
        },
        log: { silly: noop, debug: noop, info: noop, warn: (m: string): number => warnings.push(m), error: noop },
        adapter: { unload: false, setTimeout: (): number => 1, clearTimeout: noop },
        library: { getTranslation: (s: string): string => s ?? '' },
        basePanel: {
            name: 'A0',
            lastCard: 'cardGrid',
            timeout: 15,
            isVirtual,
            webExtensionsAllowed: false,
            info: { nspanel: { model, displayVersion: model === 'knob' ? '0.0.24' : '6.4.0' } },
            controller: { panels: [] },
        },
        sendToPanel: (msg: string): void => {
            sent.push(msg);
        },
    });
    return { page, sent, states, warnings };
}

async function show(details: pages.PagePopupDataDetails, model: NSpanelModel, isVirtual = false): Promise<Bench> {
    const b = popup([details], model, isVirtual);
    b.page.sendType();
    await b.page.update();
    return b;
}

describe('lib/pages/popupNotify4', () => {
    const c = (rgb: { r: number; g: number; b: number }): string => String(Color.rgb_dec565(rgb));
    const glyph = Icons.GetIcon('bell-ring');

    it('only an entry with signal on a knob', () => {
        expect(usePopupNotify4(entry({ signal: true }), 'knob')).to.equal(true);
        expect(usePopupNotify4(entry({ signal: false }), 'knob')).to.equal(false);
        expect(usePopupNotify4(entry({ color1: RED, blink: true }), 'knob')).to.equal(false);
        expect(usePopupNotify4(undefined, 'knob')).to.equal(false);
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p'] as const) {
            expect(usePopupNotify4(entry({ signal: true }), model), model).to.equal(false);
        }
    });

    for (const [name, over, fields] of [
        [
            'icon, both colors, blinking',
            { blink: true, color1: RED, color2: BLUE, icon: 'bell-ring' },
            ['1', c(RED), c(BLUE), glyph],
        ],
        [
            'icon without color2: white icon',
            { blink: true, color1: RED, icon: 'bell-ring' },
            ['1', c(RED), '65535', glyph],
        ],
        ['no icon, both colors', { blink: true, color1: RED, color2: BLUE }, ['1', c(RED), c(BLUE), '']],
        ['no icon, no color2: black', { blink: true, color1: BLUE }, ['1', c(BLUE), '0', '']],
        ['blink false', { blink: false, color1: BLUE, icon: 'bell-ring' }, ['0', c(BLUE), '65535', glyph]],
        ['blink missing, no icon', { color1: BLUE, color2: RED }, ['0', c(BLUE), c(RED), '']],
        ['nothing set: red', {}, ['0', c(RED), '0', '']],
    ] as const) {
        it(`message: ${name}`, () => {
            const { payload, warnings } = popupNotify4Message('pop', entry({ signal: true, ...over }));
            expect(payload.split('~')).to.deep.equal(['entityUpdateDetail', 'pop', ...fields]);
            expect(warnings).to.deep.equal([]);
        });
    }

    it('an unknown icon stays an icon: information-outline with a warning', () => {
        const details = { ...entry({ signal: true, color1: RED }), icon: 'nope' as 'cancel' };
        const { payload, warnings } = popupNotify4Message('pop', details);
        expect(payload.split('~').slice(4)).to.deep.equal(['65535', Icons.GetIcon('information-outline')]);
        expect(warnings).to.deep.equal(["popupNotify4: unknown icon 'nope' - showing information-outline"]);
    });

    it('loads the page on the knob and its twin, signal goes before largeIcon', async () => {
        for (const isVirtual of [false, true]) {
            const details = entry({ signal: true, largeIcon: true, blink: true, color1: RED, icon: 'bell-ring' });
            const { sent } = await show(details, 'knob', isVirtual);
            expect(sent).to.deep.equal(['pageType~popupNotify4', `entityUpdateDetail~pop~1~${c(RED)}~65535~${glyph}`]);
        }
    });

    it('every other model gets exactly what it gets without the new fields', async () => {
        for (const model of ['eu', 'us-l', 'us-p', 'web-l', 'web-p'] as const) {
            for (const over of [{}, { icon: 'cancel' }, { icon: 'cancel', largeIcon: true }] as const) {
                const plain = await show(entry(over), model, model.startsWith('web'));
                const signal = entry({ ...over, signal: true, blink: true, color1: RED, color2: BLUE });
                const replaced = await show(signal, model, model.startsWith('web'));
                expect(replaced.sent, `${model} ${JSON.stringify(over)}`).to.deep.equal(plain.sent);
                expect(replaced.sent[0]).to.match(/^pageType~popupNotify3?$/);
            }
        }
    });

    it('a press is the right button; the next entry loads its page again on a knob, not on an NSPanel', async () => {
        for (const [model, types] of [
            ['knob', ['pageType~popupNotify4', 'pageType~popupNotify4']],
            ['eu', ['pageType~popupNotify']],
        ] as const) {
            const b = popup([entry({ id: 'a', signal: true }), entry({ id: 'b', signal: true })], model);
            b.page.sendType();
            await b.page.update();
            await b.page.onButtonEvent({
                type: 'event',
                method: 'buttonPress2',
                id: 'pop',
                action: 'notifyAction',
                opt: 'button3',
            });
            expect(b.states, model).to.deep.equal(['id=a', 'yes=a']);
            await b.page.update();
            expect(
                b.sent.filter(s => s.startsWith('pageType')),
                model,
            ).to.deep.equal(types);
        }
    });
});

describe('lib/controller/controller - setPopupNotification with signal', () => {
    async function send(message: Record<string, unknown>): Promise<Record<string, unknown>> {
        const writes: string[] = [];
        const controller = Object.create(Controller.prototype) as Controller;
        Object.assign(controller, {
            log: { debug: noop, warn: noop, error: noop },
            panels: [{ name: 'knob', friendlyName: 'Knob', topic: 'nspanel/knob' }],
            statesControler: {
                setInternalState: async (_id: string, val: string): Promise<boolean> => {
                    writes.push(val);
                    return Promise.resolve(true);
                },
            },
        });
        await controller.setPopupNotification(message);
        expect(writes).to.have.length(1);
        return JSON.parse(writes[0]);
    }

    it('takes the flag, blink and both colors as text or object', async () => {
        const d = await send({ id: 'a', signal: true, blink: 1, color1: '#ff0000', color2: BLUE });
        expect(d).to.include({ signal: true, blink: true });
        expect(d.color1).to.include(RED);
        expect(d.color2).to.deep.equal(BLUE);
    });

    it('a message without them has none of the fields, blink 0 is off', async () => {
        expect(await send({ id: 'a' })).to.not.have.any.keys('signal', 'blink', 'color1', 'color2');
        expect(await send({ id: 'a', signal: true, blink: 0 })).to.not.have.any.keys('blink');
    });
});
