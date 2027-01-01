import { expect } from 'chai';
import { PageItem } from './pageItem';
import { Color } from '../const/Color';

/**
 * popupSlider: the slider shows the value of the datapoint in min..max and writes the chosen value.
 * Only an entity that is scaled to percent (minScale/maxScale or a scale option) is mapped to the range.
 * popupShutter: the tilt is written as it is shown.
 */

interface FakeState {
    type: string;
    writeable: boolean;
    common: { min?: number; max?: number };
    options: { scale?: { min: number; max: number } };
    /** raw value of the datapoint */
    raw: number | boolean | null;
    getNumber: () => Promise<number | null>;
    getBoolean: () => Promise<boolean | null>;
    setState: (v: number) => Promise<void>;
}

/**
 * Stand-in for a state data item, reads like Dataitem.getNumber (scale option -> 0..100, truncated).
 *
 * @param raw value of the datapoint
 * @param opts common.min/max and the scale option
 * @param opts.common common.min/max of the state
 * @param opts.scale scale option of the data item
 * @returns the state
 */
function state(
    raw: number | boolean | null,
    opts: { common?: { min?: number; max?: number }; scale?: { min: number; max: number } } = {},
): FakeState {
    const s: FakeState = {
        type: typeof raw === 'boolean' ? 'boolean' : 'number',
        writeable: true,
        common: opts.common ?? {},
        options: { scale: opts.scale },
        raw,
        getNumber: async () => {
            if (typeof s.raw !== 'number') {
                return null;
            }
            return opts.scale ? Math.trunc(Color.scale(s.raw, opts.scale.min, opts.scale.max, 0, 100)) : s.raw;
        },
        getBoolean: async () => (typeof s.raw === 'boolean' ? s.raw : null),
        setState: async (v: number) => {
            s.raw = v;
        },
    };
    return s;
}

const num = (n: number): unknown => ({ getNumber: async (): Promise<number> => n });

function pageItem(dataItems: unknown, shutterClosedIsZero = false): PageItem {
    const noop = (): void => undefined;
    const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'test',
        log,
        config: { role: '' },
        adapter: { log, config: { shutterClosedIsZero } },
        library: { getTranslation: (k: string): string => k },
        parent: { card: 'cardEntities' },
        tempData: [true, true, true, true, true, true],
        dataItems,
    });
    return item;
}

interface SliderOptions {
    /** minValue1/maxValue1 of the item */
    range?: { min: number; max: number };
    common?: { min?: number; max?: number };
    /** minScale/maxScale of the entity */
    scale?: { min: number; max: number };
    /** scale option of the value state */
    stateScale?: { min: number; max: number };
}

function slider(raw: number, o: SliderOptions): { item: PageItem; value: FakeState } {
    const value = state(raw, { common: o.common, scale: o.stateScale });
    const item = pageItem({
        type: 'number',
        role: '',
        data: {
            entity1: {
                value,
                minScale: o.scale ? num(o.scale.min) : undefined,
                maxScale: o.scale ? num(o.scale.max) : undefined,
            },
            minValue1: o.range ? num(o.range.min) : undefined,
            maxValue1: o.range ? num(o.range.max) : undefined,
        },
    });
    return { item, value };
}

/**
 * cur, min and max of slider 1 in the payload.
 *
 * @param item the page item
 * @returns [cur, min, max]
 */
async function shown(item: PageItem): Promise<[number, number, number]> {
    const p = ((await item.GeneratePopup('popupSlider')) ?? '').split('~');
    return [Number(p[5]), Number(p[6]), Number(p[7])];
}

describe('lib/pages/pageItem - popupSlider shows and writes the value of the datapoint', () => {
    const unscaled: { name: string; o: SliderOptions; raw: number; set: number }[] = [
        { name: 'default range 0-100', o: {}, raw: 20, set: 35 },
        { name: 'minValue/maxValue 0-100', o: { range: { min: 0, max: 100 } }, raw: 50, set: 51 },
        { name: 'minValue/maxValue 10-30', o: { range: { min: 10, max: 30 } }, raw: 20, set: 25 },
        { name: 'common.min/max 10-30', o: { common: { min: 10, max: 30 } }, raw: 20, set: 11 },
        { name: 'minValue/maxValue 0-255', o: { range: { min: 0, max: 255 } }, raw: 128, set: 200 },
        { name: 'common.min/max 0-255', o: { common: { min: 0, max: 255 } }, raw: 128, set: 255 },
        { name: 'range -50..50', o: { range: { min: -50, max: 50 } }, raw: -20, set: 0 },
    ];
    for (const t of unscaled) {
        it(`without scaling, ${t.name}: value as it is, round trip`, async () => {
            const { item, value } = slider(t.raw, t.o);
            const [cur] = await shown(item);
            expect(cur).to.equal(t.raw);
            // writing the shown value changes nothing
            await item.onCommand('positionSlider1', String(cur));
            expect(value.raw).to.equal(t.raw);
            await item.onCommand('positionSlider1', String(t.set));
            expect(value.raw).to.equal(t.set);
            expect((await shown(item))[0]).to.equal(t.set);
        });
    }

    it('range in the payload: minValue/maxValue win over common.min/max', async () => {
        expect(
            await shown(slider(20, { range: { min: 10, max: 30 }, common: { min: 0, max: 255 } }).item),
        ).to.deep.equal([20, 10, 30]);
        expect(await shown(slider(128, { common: { min: 0, max: 255 } }).item)).to.deep.equal([128, 0, 255]);
        expect(await shown(slider(20, {}).item)).to.deep.equal([20, 0, 100]);
    });

    it('minScale/maxScale 0-255, slider 0-100: percent, round trip', async () => {
        const { item, value } = slider(51, { scale: { min: 0, max: 255 } });
        expect((await shown(item))[0]).to.equal(20);
        await item.onCommand('positionSlider1', '20');
        expect(value.raw).to.equal(51);
        await item.onCommand('positionSlider1', '40');
        expect(value.raw).to.equal(102);
        expect((await shown(item))[0]).to.equal(40);
    });

    it('minScale/maxScale 10-30 and slider 10-30: the value of the datapoint, round trip', async () => {
        const { item, value } = slider(20, { scale: { min: 10, max: 30 }, range: { min: 10, max: 30 } });
        expect((await shown(item))[0]).to.equal(20);
        await item.onCommand('positionSlider1', '20');
        expect(value.raw).to.equal(20);
        await item.onCommand('positionSlider1', '25');
        expect(value.raw).to.equal(25);
        expect((await shown(item))[0]).to.equal(25);
    });

    it('minScale/maxScale 0-255 and slider 0-255: the value of the datapoint, round trip', async () => {
        const { item, value } = slider(102, { scale: { min: 0, max: 255 }, range: { min: 0, max: 255 } });
        expect((await shown(item))[0]).to.equal(102);
        await item.onCommand('positionSlider1', '102');
        expect(value.raw).to.equal(102);
    });

    it('scale option of the state 0-255, slider 0-100: percent as before', async () => {
        const { item } = slider(51, { stateScale: { min: 0, max: 255 } });
        expect((await shown(item))[0]).to.equal(20);
    });
});

function shutter(
    tilt: number,
    position: number | boolean | null,
    shutterClosedIsZero: boolean,
    range: { min: number; max: number } = { min: 0, max: 100 },
): { item: PageItem; value: FakeState } {
    const value = state(tilt);
    const item = pageItem(
        {
            type: 'shutter',
            role: 'blind',
            data: {
                entity1: { value: position === null ? undefined : state(position) },
                entity2: { value, minScale: num(range.min), maxScale: num(range.max) },
            },
        },
        shutterClosedIsZero,
    );
    return { item, value };
}

/**
 * Tilt in the payload of popupShutter.
 *
 * @param item the page item
 * @returns pos2
 */
async function shownTilt(item: PageItem): Promise<number> {
    const p = ((await item.GeneratePopup('popupShutter')) ?? '').split('~');
    return Number(p[19]);
}

describe('lib/pages/pageItem - popupShutter tilt is written as it is shown', () => {
    for (const closedIsZero of [false, true]) {
        for (const position of [50, true] as const) {
            it(`with position (${typeof position}), shutterClosedIsZero ${closedIsZero}: never turned around`, async () => {
                const { item, value } = shutter(30, position, closedIsZero);
                expect(await shownTilt(item)).to.equal(30);
                await item.onCommand('tiltSlider', '30');
                expect(value.raw).to.equal(30);
                await item.onCommand('tiltSlider', '40');
                expect(value.raw).to.equal(40);
                expect(await shownTilt(item)).to.equal(40);
            });
        }
    }

    it('tilt only, shutterClosedIsZero false: shown and written turned around (unchanged)', async () => {
        const { item, value } = shutter(30, null, false);
        expect(await shownTilt(item)).to.equal(70);
        await item.onCommand('tiltSlider', '70');
        expect(value.raw).to.equal(30);
        await item.onCommand('tiltSlider', '60');
        expect(value.raw).to.equal(40);
        expect(await shownTilt(item)).to.equal(60);
    });

    it('tilt only, shutterClosedIsZero true: not turned around (unchanged)', async () => {
        const { item, value } = shutter(30, null, true);
        expect(await shownTilt(item)).to.equal(30);
        await item.onCommand('tiltSlider', '40');
        expect(value.raw).to.equal(40);
        expect(await shownTilt(item)).to.equal(40);
    });
});

/**
 * Status of tilt open and tilt close in the payload of popupShutter.
 *
 * @param item the page item
 * @returns [statusL2, statusR2]
 */
async function tiltButtons(item: PageItem): Promise<[string, string]> {
    const p = ((await item.GeneratePopup('popupShutter')) ?? '').split('~');
    return [p[16], p[18]];
}

describe('lib/pages/pageItem - popupShutter tilt buttons: disabled when the tilt already has their value', () => {
    const ranges = [
        { min: 0, max: 100 },
        { min: 0, max: 255 },
        { min: 10, max: 30 },
    ];
    for (const closedIsZero of [false, true]) {
        for (const position of [50, true, null] as const) {
            for (const range of ranges) {
                const name = `${position === null ? 'tilt only' : `position (${typeof position})`}, shutterClosedIsZero ${closedIsZero}, range ${range.min}-${range.max}`;
                it(`${name}: maximum = open -> open disabled, minimum = closed -> close disabled`, async () => {
                    expect(await tiltButtons(shutter(range.max, position, closedIsZero, range).item)).to.deep.equal([
                        'disable',
                        'enable',
                    ]);
                    expect(await tiltButtons(shutter(range.min, position, closedIsZero, range).item)).to.deep.equal([
                        'enable',
                        'disable',
                    ]);
                    const between = (range.min + range.max) / 2;
                    expect(await tiltButtons(shutter(between, position, closedIsZero, range).item)).to.deep.equal([
                        'enable',
                        'enable',
                    ]);
                });
                it(`${name}: round trip of the buttons without own datapoints`, async () => {
                    const between = (range.min + range.max) / 2;
                    const { item, value } = shutter(between, position, closedIsZero, range);
                    await item.onCommand('tiltOpen', '');
                    expect(value.raw).to.equal(range.max);
                    expect(await tiltButtons(item)).to.deep.equal(['disable', 'enable']);
                    await item.onCommand('tiltClose', '');
                    expect(value.raw).to.equal(range.min);
                    expect(await tiltButtons(item)).to.deep.equal(['enable', 'disable']);
                });
            }
        }
    }

    it('tilt only, shutterClosedIsZero false: the display is turned around, the buttons are not', async () => {
        const { item } = shutter(100, null, false);
        expect(await shownTilt(item)).to.equal(0);
        expect(await tiltButtons(item)).to.deep.equal(['disable', 'enable']);
    });
});
