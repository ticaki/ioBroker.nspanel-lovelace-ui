import { expect } from 'chai';
import sinon from 'sinon';
import { PanelSend } from './panel-message';
import { knobPartKey } from '../types/knob';
import { splitKnobList, splitKnobSelection } from '../pages/knob-message';

const TOPIC = 'tasmota/test';

/**
 * PanelSend with a fake adapter and mqtt client - every payload handed to mqtt ends up in `published`, without the crc
 * prefix a knob gets.
 *
 * @param panel properties of the fake panel
 * @returns the PanelSend and the published payloads
 */
function setup(panel: Record<string, unknown>): { send: PanelSend; published: string[] } {
    const noop = (): void => undefined;
    const published: string[] = [];
    const adapter: any = {
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        config: { debugLogMqtt: false, additionalLog: false },
        unload: false,
        setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
        clearTimeout: (t: ReturnType<typeof setTimeout>) => clearTimeout(t),
    };
    const channel: any = {
        subscribe: async (): Promise<void> => undefined,
        unsubscribe: noop,
        publish: async (_topic: string, payload: string): Promise<void> => {
            published.push(payload.replace(/^\^[0-9A-F]{4}\^/, ''));
        },
    };
    const send = new PanelSend(adapter, {
        name: 'test',
        channel,
        topic: TOPIC,
        panel: { isOnline: true, ...panel } as any,
    });
    return { send, published };
}

const KNOB = { info: { nspanel: { model: 'knob' } } };
const EU = { info: { nspanel: { model: 'eu' } } };
const WEB_P = { info: { nspanel: { model: 'web-p' } }, isVirtual: true };

const HEAD = 'entityUpd~Service~button~bSubPrev~<~65535~~~button~bSubNext~>~65535~~';

/**
 * A list page of 30 entries in two parts.
 *
 * @param value the value text of entry 20, it lies in the second part
 * @returns the two messages
 */
function listParts(value = '12 %'): [string, string] {
    const items = Array.from({ length: 30 }, (_unused, n) =>
        ['text', `7?${n}`, 'i', '65535', `Bewegungsmelder Flur OG ${n}`, n === 20 ? value : '100 %'].join('~'),
    );
    const { parts } = splitKnobList(HEAD, items, [], 'roller');
    expect(parts.map(part => knobPartKey(part.payload))).to.deep.equal(['list 0', 'list 18']);
    return [parts[0].payload, parts[1].payload];
}

/**
 * A selection popup of 48 long entries in three parts, ascending.
 *
 * @param id id of the item
 * @param active number of the active entry
 * @returns the three messages
 */
function selectParts(id = '12?4', active = 0): string[] {
    const texts = Array.from({ length: 48 }, (_unused, n) => `Die schönsten Hörspiele für Kinder ${n + 1}`);
    const { parts } = splitKnobSelection({ id, color: '64512', headline: 'Playlist' }, texts, active);
    parts.sort((a, b) => a.first - b.first);
    expect(parts.map(part => knobPartKey(part.payload))).to.deep.equal([
        `select ${id} 0`,
        `select ${id} 22`,
        `select ${id} 44`,
    ]);
    return parts.map(part => part.payload);
}

describe('lib/controller/panel-message - the parts of a list for a knob', () => {
    let clock: sinon.SinonFakeTimers;
    let send: PanelSend | undefined;
    let published: string[];

    const done = async (): Promise<void> => {
        await send?.onMessage(`${TOPIC}/stat/RESULT`, '{"CustomSend":"Done"}');
        await clock.tickAsync(250);
    };
    const render = async (): Promise<void> => {
        await send?.onMessage(`${TOPIC}/stat/RESULT`, '{"CustomSend":"renderCurrentPage"}');
        await clock.tickAsync(250);
    };
    const add = (payload: string): void => send?.addMessage(payload, payload.startsWith('pageType~'));
    /** acknowledges whatever is on its way until the queue is empty */
    const drain = async (): Promise<void> => {
        for (let i = 0; i < 12; i++) {
            await done();
            await render();
        }
    };
    /**
     * @param panel the fake panel
     * @param first a message that is on its way and keeps the queue waiting
     */
    const start = async (panel: Record<string, unknown>, first = 'first'): Promise<void> => {
        ({ send, published } = setup(panel));
        add(first);
        await clock.tickAsync(0);
    };

    beforeEach(() => {
        clock = sinon.useFakeTimers();
    });
    afterEach(async () => {
        await send?.delete();
        send = undefined;
        clock.restore();
    });

    describe('knob', () => {
        it('part 2 does not replace part 1', async () => {
            const [part1, part2] = listParts();
            await start(KNOB);
            add(part1);
            add(part2);
            await drain();
            expect(published).to.deep.equal(['first', part1, part2]);
        });

        it('a new part 2 replaces the waiting part 2, nothing moves', async () => {
            const [part1, part2] = listParts();
            const [, newer] = listParts('11 %');
            expect(newer).to.not.equal(part2);
            await start(KNOB);
            add(part2);
            add(part1);
            add(newer);
            await drain();
            expect(published).to.deep.equal(['first', newer, part1]);
        });

        it('a part that was sent and waits for its ack stays, the new one follows it', async () => {
            const [part1, part2] = listParts();
            const [, newer] = listParts('11 %');
            await start(KNOB, part2);
            add(part1);
            add(newer);
            await drain();
            expect(published).to.deep.equal([part2, part1, newer]);
        });

        it('a pageType removes the waiting parts, the sent one stays', async () => {
            const [part1, part2] = listParts();
            const select = selectParts();
            await start(KNOB, part1);
            add(part2);
            add(select[0]);
            add('time~12:00');
            add('pageType~cardGrid');
            add('entityUpd~grid');
            await drain();
            expect(published).to.deep.equal([part1, 'time~12:00', 'pageType~cardGrid', 'entityUpd~grid']);
        });

        it('parts are not replaced across a pageType', async () => {
            const [part1] = listParts();
            await start(KNOB);
            add('pageType~cardEntities');
            add(part1);
            add('pageType~cardEntities');
            add(part1);
            await drain();
            // the first one fell out with the second pageType
            expect(published).to.deep.equal(['first', 'pageType~cardEntities', 'pageType~cardEntities', part1]);
        });

        it('dropWaitingParts removes the waiting parts on request, by kind as well', async () => {
            const [part1, part2] = listParts();
            const select = selectParts();
            await start(KNOB, part1);
            add(part2);
            add(select[0]);
            add(select[1]);
            add('entityUpd~grid');
            send?.dropWaitingParts('select');
            add(select[2]);
            await drain();
            expect(published).to.deep.equal([part1, part2, 'entityUpd~grid', select[2]]);

            published.length = 0;
            add(part1);
            await clock.tickAsync(0);
            add(part2);
            add(select[0]);
            send?.dropWaitingParts('list');
            await drain();
            expect(published).to.deep.equal([part1, select[0]]);

            published.length = 0;
            add(part1);
            await clock.tickAsync(0);
            add(part2);
            add(select[0]);
            add('entityUpd~grid');
            send?.dropWaitingParts();
            await drain();
            expect(published).to.deep.equal([part1, 'entityUpd~grid']);
        });

        it('the parts of the selection popup: the same item and the same first entry only', async () => {
            const select = selectParts('12?4', 0);
            const newer = selectParts('12?4', 30);
            const other = selectParts('12?5', 0);
            await start(KNOB);
            select.forEach(add);
            add(other[1]);
            add(newer[1]);
            await drain();
            expect(published).to.deep.equal(['first', select[0], newer[1], select[2], other[1]]);
        });

        it('a part never replaces a message that is no part and the other way round', async () => {
            const [part1, part2] = listParts();
            await start(KNOB);
            add('entityUpd~grid');
            add(part1);
            add(part2);
            add('entityUpd~grid2');
            await drain();
            // the newer grid message took the place of the older one, the parts stayed where they were
            expect(published).to.deep.equal(['first', 'entityUpd~grid2', part1, part2]);
        });

        it('a part that waits is not replaced by a message that is no part', async () => {
            const [part1] = listParts();
            await start(KNOB);
            add(part1);
            add('entityUpd~grid');
            await drain();
            expect(published).to.deep.equal(['first', part1, 'entityUpd~grid']);
        });

        it('everything that is no part goes the old way', async () => {
            await start(KNOB);
            add('entityUpd~a');
            add('entityUpdateDetail~1~a');
            add('entityUpdateDetail2~1~~65535~Mode~a~a?b');
            add('weatherUpdate~a');
            add('entityUpd~b');
            add('entityUpdateDetail~1~b');
            add('entityUpdateDetail2~1~~65535~Mode~b~a?b');
            add('weatherUpdate~b');
            await drain();
            expect(published).to.deep.equal([
                'first',
                'entityUpd~b',
                'entityUpdateDetail~1~b',
                'entityUpdateDetail2~1~~65535~Mode~a~a?b',
                'weatherUpdate~b',
                'entityUpdateDetail2~1~~65535~Mode~b~a?b',
            ]);
        });
    });

    for (const [name, panel] of [
        ['eu', EU],
        ['web-p', WEB_P],
    ] as const) {
        describe(`${name}: unchanged, also for messages that look like parts`, () => {
            it('a newer entityUpd replaces the waiting one, whatever its fields 135 and 136 say', async () => {
                const [part1, part2] = listParts();
                const [, newer] = listParts('11 %');
                await start(panel);
                add(part1);
                add(part2);
                await drain();
                expect(published).to.deep.equal(['first', part2]);

                published.length = 0;
                add('first');
                await clock.tickAsync(0);
                add(part2);
                add('other');
                add(part1);
                add(newer);
                add('entityUpd~grid');
                await drain();
                expect(published).to.deep.equal(['first', 'entityUpd~grid', 'other']);
            });

            it('a sent entityUpd stays, the new one follows it', async () => {
                const [part1, part2] = listParts();
                const [, newer] = listParts('11 %');
                await start(panel, part2);
                add(part1);
                add(newer);
                await drain();
                expect(published).to.deep.equal([part2, newer]);
            });

            it('a pageType removes nothing', async () => {
                const [part1, part2] = listParts();
                const select = selectParts();
                await start(panel, part1);
                add(part2);
                add(select[0]);
                add('time~12:00');
                add('pageType~cardGrid');
                add('entityUpd~grid');
                await drain();
                expect(published).to.deep.equal([
                    part1,
                    part2,
                    select[0],
                    'time~12:00',
                    'pageType~cardGrid',
                    'entityUpd~grid',
                ]);
            });

            it('dropWaitingParts removes nothing', async () => {
                const [part1, part2] = listParts();
                const select = selectParts();
                await start(panel);
                add(part1);
                add(select[0]);
                send?.dropWaitingParts();
                send?.dropWaitingParts('list');
                send?.dropWaitingParts('select');
                add(select[1]);
                await drain();
                expect(published).to.deep.equal(['first', part1, select[0], select[1]]);
                expect(part2).to.not.equal(part1);
            });

            it('entityUpdateDetail2 is never replaced, whatever its field 8 says', async () => {
                const select = selectParts('12?4', 0);
                const newer = selectParts('12?4', 30);
                await start(panel);
                select.forEach(add);
                add(newer[1]);
                add(newer[1]);
                await drain();
                // the same message twice in the queue is left out as before, nothing else
                expect(published).to.deep.equal(['first', ...select, newer[1]]);
            });
        });
    }
});
