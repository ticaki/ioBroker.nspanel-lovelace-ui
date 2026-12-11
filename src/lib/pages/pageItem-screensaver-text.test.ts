import { expect } from 'chai';
import { PageItem } from './pageItem';
import { Dataitem } from '../controller/data-item';

type Place = 'indicator' | 'favorit' | 'left' | 'bottom' | undefined;
type Card = 'screensaver' | 'screensaver2' | 'screensaver3' | 'screensaver5' | 'cardEntities';

interface Options {
    card: Card;
    place: Place;
    role?: string;
    type?: 'text' | 'button';
    /** icon with value text (role combined) */
    iconText?: string;
    entity1?: string | number | boolean;
    entity2?: string | number | boolean;
    /** indicator option ScreensaverEntityShowText */
    showText?: boolean;
    /** on / off text of a boolean (text1, the value of the item when entity2 is missing) */
    text1?: string;
    /** text1 while false, default `not <text1>` */
    text1False?: string;
    /**
     * headline / own text of an indicator (data.text, ScreensaverEntityText), null = none; default `label`, with
     * showText none (the admin sends an empty text there)
     */
    headline?: string | number | null;
    /**
     * entity2 as the config manager builds it for a state as own text (or the value of the indicator): unit, factor,
     * decimal places, and a boolean state (Dataitem type)
     */
    entity2Unit?: string;
    entity2Factor?: number;
    entity2Decimal?: number;
    entity2Boolean?: boolean;
}

/**
 * Screensaver item without constructor: name `label`, value from entity2, icon `home` (true, red) / `close`
 * (false, blue).
 *
 * @param o card, place and data of the item
 * @returns the fields of the payload: type, id, icon, color, name, value
 */
async function fields(o: Options): Promise<string[]> {
    const noop = (): void => undefined;
    const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
    const controller = { statesControler: { activateTrigger: async (): Promise<void> => undefined } };
    const adapter: unknown = { log, controller };
    const c = (v: string | number | boolean): Dataitem =>
        new Dataitem(adapter, { type: 'const', constVal: v }, {} as never, {} as never);
    const headline = o.headline !== undefined ? o.headline : o.showText ? null : 'label';
    const value2 = (v: string | number | boolean): Dataitem => {
        const d = c(v);
        if (o.entity2Boolean) {
            d.type = 'boolean';
        }
        return d;
    };
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'test',
        log,
        config: { modeScr: o.place, ...(o.showText ? { screensaverShowText: true } : {}) },
        adapter,
        library: { getTranslation: (k: string): string => k },
        parent: { card: o.card },
        isEnabled: async (): Promise<boolean> => true,
        dataItems: {
            type: o.type ?? 'text',
            role: o.role ?? '',
            data: {
                icon: {
                    true: {
                        value: c('home'),
                        color: c('#ff0000'),
                        text: o.iconText !== undefined ? { value: c(o.iconText) } : undefined,
                    },
                    false: { value: c('close'), color: c('#0000ff') },
                },
                entity1: o.entity1 !== undefined ? { value: c(o.entity1) } : undefined,
                entity2:
                    o.entity2 !== undefined
                        ? {
                              value: value2(o.entity2),
                              unit: o.entity2Unit !== undefined ? c(o.entity2Unit) : undefined,
                              factor: o.entity2Factor !== undefined ? c(o.entity2Factor) : undefined,
                              decimal: o.entity2Decimal !== undefined ? c(o.entity2Decimal) : undefined,
                          }
                        : undefined,
                text: headline === null ? undefined : { true: c(headline), false: c(headline) },
                text1:
                    o.text1 !== undefined
                        ? { true: c(o.text1), false: c(o.text1False ?? `not ${o.text1}`) }
                        : undefined,
            },
        },
    });
    return (await item.getPageItemPayload()).split('~');
}

describe('lib/pages/pageItem - screensaver items without unused texts', () => {
    for (const card of ['screensaver2', 'screensaver5'] as const) {
        it(`${card}: indicator sends no name and no value, icon and color unchanged`, async () => {
            const o: Options = { card, place: 'indicator', entity1: false, entity2: '21' };
            const ind = await fields(o);
            const bottom = await fields({ ...o, place: 'bottom' });
            expect(bottom[4]).to.equal('label');
            expect(bottom[5]).to.equal('21');
            expect(ind[4]).to.equal('');
            expect(ind[5]).to.equal('');
            expect(ind.slice(0, 4)).to.deep.equal(bottom.slice(0, 4));
        });

        it(`${card}: indicator with 2values - icon and color still follow the mean`, async () => {
            const o: Options = { card, place: 'indicator', role: '2values', entity1: 10, entity2: 30 };
            const ind = await fields(o);
            const bottom = await fields({ ...o, place: 'bottom' });
            expect(bottom[5]).to.equal('1030');
            expect(ind[4]).to.equal('');
            expect(ind[5]).to.equal('');
            expect(ind.slice(0, 4)).to.deep.equal(bottom.slice(0, 4));
        });

        it(`${card}: indicator with 4values - icon and color still follow the chosen entity`, async () => {
            // entity1 missing: entity2 decides, value false -> icon and color of false
            const o: Options = { card, place: 'indicator', role: '4values', entity2: 'second' };
            const ind = await fields(o);
            const bottom = await fields({ ...o, place: 'bottom' });
            expect(bottom[5]).to.equal('second');
            expect(ind[4]).to.equal('');
            expect(ind[5]).to.equal('');
            expect(ind.slice(0, 4)).to.deep.equal(bottom.slice(0, 4));
            const onlyFirst = await fields({ ...o, entity1: 'first', entity2: undefined });
            expect(onlyFirst[3]).not.to.equal(ind[3]);
        });

        it(`${card}: combined indicator keeps the value text at the icon`, async () => {
            const ind = await fields({
                card,
                place: 'indicator',
                role: 'combined',
                type: 'button',
                entity1: true,
                iconText: '21.5°',
            });
            expect(ind[2]).to.contain('21.5°');
            expect(ind[4]).to.equal('');
            expect(ind[5]).to.equal('');
        });

        it(`${card}: bottom keeps name and value`, async () => {
            const bottom = await fields({ card, place: 'bottom', entity1: true, entity2: '7' });
            expect(bottom[4]).to.equal('label');
            expect(bottom[5]).to.equal('7');
        });
    }

    for (const place of ['favorit', 'left'] as const) {
        it(`screensaver2: ${place} sends no name, the value stays`, async () => {
            const p = await fields({ card: 'screensaver2', place, entity1: true, entity2: '21' });
            const bottom = await fields({ card: 'screensaver2', place: 'bottom', entity1: true, entity2: '21' });
            expect(p[4]).to.equal('');
            expect(p[5]).to.equal('21');
            expect(p.slice(0, 4)).to.deep.equal(bottom.slice(0, 4));
        });
    }

    for (const card of ['screensaver', 'screensaver3', 'screensaver5'] as const) {
        it(`${card}: favorit keeps name and value`, async () => {
            const p = await fields({ card, place: 'favorit', entity1: true, entity2: '21' });
            expect(p[4]).to.equal('label');
            expect(p[5]).to.equal('21');
        });
    }

    describe('indicator with text below the icon (ScreensaverEntityShowText)', () => {
        it('screensaver5: the value like a bottom item in the value field, no name, icon unchanged', async () => {
            const o: Options = {
                card: 'screensaver5',
                place: 'indicator',
                type: 'button',
                entity1: true,
                entity2: '21',
            };
            const ind = await fields({ ...o, showText: true });
            const plain = await fields(o);
            const bottom = await fields({ ...o, type: 'text', place: 'bottom' });
            expect(ind[5]).to.equal('21');
            expect(ind[5]).to.equal(bottom[5]);
            expect(ind[4]).to.equal('');
            expect(ind.slice(0, 4)).to.deep.equal(plain.slice(0, 4));
            // without the option: as before
            expect(plain[4]).to.equal('');
            expect(plain[5]).to.equal('');
        });

        it('screensaver5: a long text is cut to the 14 bytes of the HMI field at a character border', async () => {
            const o: Options = {
                card: 'screensaver5',
                place: 'indicator',
                type: 'text',
                entity1: true,
                entity2: 'Wohnzimmer-Küche',
            };
            // 'Wohnzimmer-K' = 12 bytes, 'ü' = 2 bytes -> 14
            expect((await fields({ ...o, showText: true }))[5]).to.equal('Wohnzimmer-Kü');
            expect((await fields({ ...o, showText: true, entity2: '12345678901234°' }))[5]).to.equal('12345678901234');
            // a bottom item keeps its text
            expect((await fields({ ...o, place: 'bottom' }))[5]).to.equal('Wohnzimmer-Küche');
        });

        it('screensaver5: on / off text of a boolean instead of 1/0 of the button', async () => {
            const o: Options = { card: 'screensaver5', place: 'indicator', type: 'button', entity1: false };
            expect((await fields({ ...o, showText: true, text1: 'open' }))[5]).to.equal('not open');
            expect((await fields({ ...o, showText: true, entity1: true, text1: 'open' }))[5]).to.equal('open');
        });

        it('screensaver5: 2values keeps the mean for icon and color, the text in the value field', async () => {
            const o: Options = { card: 'screensaver5', place: 'indicator', role: '2values', entity1: 10, entity2: 30 };
            const ind = await fields({ ...o, showText: true });
            const plain = await fields(o);
            expect(ind[5]).to.equal('1030');
            expect(ind.slice(0, 4)).to.deep.equal(plain.slice(0, 4));
        });

        it('screensaver5: combined - the value text in the value field, the icon field only the icon', async () => {
            const o: Options = {
                card: 'screensaver5',
                place: 'indicator',
                role: 'combined',
                type: 'button',
                entity1: true,
                iconText: '21.5°',
            };
            const ind = await fields({ ...o, showText: true });
            const plain = await fields(o);
            expect(plain[2]).to.contain('21.5°');
            expect(ind[2]).not.to.contain('21.5°');
            expect(plain[2].startsWith(ind[2])).to.equal(true);
            expect(ind[5]).to.equal('21.5°');
            expect(ind[4]).to.equal('');
        });

        it('screensaver5: an own text (headline) instead of the value, empty keeps the value', async () => {
            const o: Options = { card: 'screensaver5', place: 'indicator', type: 'text', entity1: true, entity2: '21' };
            expect((await fields({ ...o, showText: true, headline: 'Außen' }))[5]).to.equal('Außen');
            expect((await fields({ ...o, showText: true, headline: '' }))[5]).to.equal('21');
            expect((await fields({ ...o, showText: true, headline: null }))[5]).to.equal('21');
            // boolean with on / off text: the own text wins as well
            const b: Options = {
                card: 'screensaver5',
                place: 'indicator',
                type: 'button',
                entity1: false,
                text1: 'open',
            };
            expect((await fields({ ...b, showText: true, headline: 'Tür' }))[5]).to.equal('Tür');
            // without the option the headline is not used
            expect((await fields({ ...o, headline: 'Außen' }))[5]).to.equal('');
            expect((await fields({ ...o, headline: 'Außen' }))[4]).to.equal('');
        });

        it('screensaver5: a state as own text is the shown value (entity2): factor, decimals, unit, 14 bytes', async () => {
            // the config manager puts the state into entity2, unit of the dialog or of the state
            const o: Options = { card: 'screensaver5', place: 'indicator', type: 'button', entity1: true };
            // number with unit, no decimal places set: up to three
            expect((await fields({ ...o, showText: true, entity2: 21.456_789, entity2Unit: '°C' }))[5]).to.equal(
                '21,457°C',
            );
            // factor and decimal places of the dialog
            expect(
                (await fields({ ...o, showText: true, entity2: 1234, entity2Factor: 0.001, entity2Decimal: 1 }))[5],
            ).to.equal('1,2');
            // number without unit
            expect((await fields({ ...o, showText: true, entity2: 1013.25 }))[5]).to.equal('1013,25');
            // string state unchanged
            expect((await fields({ ...o, showText: true, entity2: 'offen' }))[5]).to.equal('offen');
            // value and unit together are cut to 14 bytes
            expect((await fields({ ...o, showText: true, entity2: 1_234_567.891, entity2Unit: ' kWh' }))[5]).to.equal(
                '1234567,891 kW',
            );
        });

        it('screensaver5: boolean - only a set on / off text, never true / false', async () => {
            // the config manager drops entity2 and sets text1 with an empty text where none is set
            const o: Options = { card: 'screensaver5', place: 'indicator', type: 'button', showText: true };
            expect((await fields({ ...o, entity1: true, text1: 'offen', text1False: '' }))[5]).to.equal('offen');
            expect((await fields({ ...o, entity1: false, text1: 'offen', text1False: '' }))[5]).to.equal('');
            // a boolean state as text, or no on / off text: no entity2, no text1 - an empty line, the icon stays
            const empty = await fields({ ...o, entity1: true });
            expect(empty[5]).to.equal('');
            expect(empty[2]).to.equal((await fields({ ...o, entity1: true, showText: false }))[2]);
            // a fixed text whatever the state holds
            expect((await fields({ ...o, entity1: false, headline: 'Licht' }))[5]).to.equal('Licht');
        });

        it('screensaver2 has no text layout: the option changes nothing', async () => {
            const o: Options = {
                card: 'screensaver2',
                place: 'indicator',
                type: 'button',
                entity1: true,
                entity2: '21',
            };
            expect(await fields({ ...o, showText: true })).to.deep.equal(await fields(o));
        });
    });

    it('item of a card page keeps name and value', async () => {
        const p = await fields({ card: 'cardEntities', place: undefined, entity1: true, entity2: '21' });
        expect(p[4]).to.equal('label');
        expect(p[5]).to.equal('21');
    });
});
