import { expect } from 'chai';
import { PageItem } from './pageItem';
import { Dataitem } from '../controller/data-item';
import { Color, type RGB } from '../const/Color';
import * as tools from '../const/tools';

const THEME_ON = 'default.color.from.start.light';
const THEME_OFF = 'default.color.from.start.dark';
const USER_ON: RGB = { r: 255, g: 0, b: 255 };
const USER_OFF: RGB = { r: 0, g: 128, b: 0 };
const LAMP_RGB: RGB = { r: 255, g: 0, b: 0 };
const THEME_ON_RGB: RGB = { r: 250, g: 250, b: 250 };
const THEME_OFF_RGB: RGB = { r: 100, g: 100, b: 100 };

interface LightOptions {
    on: boolean;
    /** undefined = no dimmer */
    dimmer?: number;
    /** true = hue, false = ct, undefined = no colorMode (detected from the states) */
    colorMode?: boolean;
    /** colour of the lamp (color.true), undefined = none */
    rgb?: RGB;
    /** colour temperature in kelvin, undefined = none */
    ct?: number;
    /** colour of icon.true, undefined = not set at all */
    onColor?: RGB | string;
    /** colour of icon.false, undefined = not set at all */
    offColor?: RGB | string;
}

const noop = (): void => undefined;
const log = { debug: noop, warn: noop, error: noop, info: noop, silly: noop };
const adapter: unknown = {
    log,
    controller: { statesControler: { activateTrigger: async (): Promise<void> => undefined } },
    config: {},
};

/**
 * @param v constant value
 * @returns a const data item
 */
function c(v: string | number | boolean | RGB): Dataitem {
    return new Dataitem(adapter, { type: 'const', constVal: v }, {} as never, {} as never);
}

/**
 * A light item of cardEntities without constructor.
 *
 * @param o options of the lamp
 * @returns the item
 */
function lightItem(o: LightOptions): PageItem {
    const item = Object.create(PageItem.prototype) as PageItem;
    Object.assign(item, {
        id: 'test',
        log,
        config: { role: 'hue' },
        adapter,
        library: { getTranslation: (k: string): string => k },
        parent: { card: 'cardEntities', basePanel: { overrideLightPopup: false } },
        isEnabled: async (): Promise<boolean> => true,
        dataItems: {
            type: 'light',
            role: 'hue',
            data: {
                entity1: { value: c(o.on) },
                dimmer: o.dimmer === undefined ? undefined : { value: c(o.dimmer) },
                colorMode: o.colorMode === undefined ? undefined : c(o.colorMode),
                color: o.rgb === undefined ? undefined : { true: c(o.rgb) },
                ct: o.ct === undefined ? undefined : { value: c(o.ct) },
                icon: {
                    true: { value: c('lightbulb'), color: o.onColor === undefined ? undefined : c(o.onColor) },
                    false: {
                        value: c('lightbulb-outline'),
                        color: o.offColor === undefined ? undefined : c(o.offColor),
                    },
                },
                headline: c('Lamp'),
            },
        },
    });
    return item;
}

/**
 * @param o options of the lamp
 * @returns the icon colour: 4th field of the row payload type~id~icon~color~name~value
 */
async function iconColor(o: LightOptions): Promise<string> {
    return (await lightItem(o).getPageItemPayload()).split('~')[3] ?? '';
}

/**
 * @param rgb colour
 * @returns the colour as decimal RGB565 string
 */
function dec(rgb: RGB): string {
    return String(Color.rgb_dec565(rgb));
}

/**
 * @param kelvin colour temperature
 * @param dimmer brightness
 * @returns the colour of the colour temperature as the icon shows it
 */
async function ctColor(kelvin: number, dimmer: number = 100): Promise<string> {
    return (await tools.getTemperaturColorFromValue({ value: c(kelvin) }, dimmer, 'perceptual')) ?? '';
}

/**
 * @param kelvin colour temperature
 * @param dimmer brightness
 * @returns the colour of the colour temperature as the slider of popupLight shows it (default mode)
 */
async function ctSliderColor(kelvin: number, dimmer: number = 100): Promise<string> {
    return (await tools.getTemperaturColorFromValue({ value: c(kelvin) }, dimmer)) ?? '';
}

describe('lib/pages/pageItem - icon colour of a light', () => {
    let savedLight: RGB | string;
    let savedDark: RGB | string;
    before(() => {
        // the theme of the controller - only the two colours of the lamp, setTheme would change every colour
        savedLight = Color.light;
        savedDark = Color.dark;
        Color.light = THEME_ON_RGB;
        Color.dark = THEME_OFF_RGB;
    });
    after(() => {
        Color.light = savedLight;
        Color.dark = savedDark;
    });

    it('Dataitem marks a theme placeholder, not a real colour', () => {
        expect(c(THEME_ON).isThemeDefault).to.equal(true);
        expect(c(USER_ON).isThemeDefault).to.equal(false);
        expect(c('lightbulb').isThemeDefault).to.equal(false);
    });

    describe('hue mode', () => {
        const hue = { colorMode: true, rgb: LAMP_RGB };
        it('auto / auto: on = lamp colour, off = theme off colour', async () => {
            const o = { ...hue, onColor: THEME_ON, offColor: THEME_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(LAMP_RGB));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(THEME_OFF_RGB));
        });
        it('auto / user: on = lamp colour, off = user colour', async () => {
            const o = { ...hue, onColor: THEME_ON, offColor: USER_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(LAMP_RGB));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(USER_OFF));
        });
        it('user / auto: on = user colour, off = theme off colour', async () => {
            const o = { ...hue, onColor: USER_ON, offColor: THEME_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(USER_ON));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(THEME_OFF_RGB));
        });
        it('user / user: on = user colour, off = user colour', async () => {
            const o = { ...hue, onColor: USER_ON, offColor: USER_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(USER_ON));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(USER_OFF));
        });
        it('colours not set at all count as automatic', async () => {
            expect(await iconColor({ ...hue, on: true })).to.equal(dec(LAMP_RGB));
        });
        it('dimmer dims the lamp colour and the user colour perceptually, minimum 30', async () => {
            expect(await iconColor({ ...hue, onColor: THEME_ON, on: true, dimmer: 50 })).to.equal(
                dec(Color.dimPerceptual(LAMP_RGB, 50)),
            );
            expect(await iconColor({ ...hue, onColor: USER_ON, on: true, dimmer: 50 })).to.equal(
                dec(Color.dimPerceptual(USER_ON, 50)),
            );
            expect(await iconColor({ ...hue, onColor: USER_ON, on: true, dimmer: 10 })).to.equal(
                dec(Color.dimPerceptual(USER_ON, 30)),
            );
        });
        it('lamp off with a dimmer value > 0 shows the off colour', async () => {
            expect(await iconColor({ ...hue, onColor: THEME_ON, offColor: THEME_OFF, on: false, dimmer: 80 })).to.equal(
                dec(THEME_OFF_RGB),
            );
            expect(await iconColor({ ...hue, onColor: USER_ON, offColor: USER_OFF, on: false, dimmer: 80 })).to.equal(
                dec(USER_OFF),
            );
        });
        it('hue without an RGB value: theme on colour (fallback) or user colour, never empty', async () => {
            expect(await iconColor({ colorMode: true, onColor: THEME_ON, offColor: THEME_OFF, on: true })).to.equal(
                dec(THEME_ON_RGB),
            );
            expect(
                await iconColor({ colorMode: true, onColor: THEME_ON, offColor: THEME_OFF, on: true, dimmer: 50 }),
            ).to.equal(dec(Color.dimPerceptual(THEME_ON_RGB, 50)));
            expect(await iconColor({ colorMode: true, onColor: USER_ON, on: true })).to.equal(dec(USER_ON));
            expect(await iconColor({ colorMode: true, onColor: THEME_ON, offColor: THEME_OFF, on: false })).to.equal(
                dec(THEME_OFF_RGB),
            );
        });
    });

    describe('ct mode', () => {
        const ct = { colorMode: false, ct: 2700 };
        it('auto / auto: on = colour temperature, off = theme off colour', async () => {
            const o = { ...ct, onColor: THEME_ON, offColor: THEME_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(await ctColor(2700));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(THEME_OFF_RGB));
        });
        it('auto / user', async () => {
            const o = { ...ct, onColor: THEME_ON, offColor: USER_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(await ctColor(2700));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(USER_OFF));
        });
        it('user / auto', async () => {
            const o = { ...ct, onColor: USER_ON, offColor: THEME_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(USER_ON));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(THEME_OFF_RGB));
        });
        it('user / user', async () => {
            const o = { ...ct, onColor: USER_ON, offColor: USER_OFF };
            expect(await iconColor({ ...o, on: true })).to.equal(dec(USER_ON));
            expect(await iconColor({ ...o, on: false })).to.equal(dec(USER_OFF));
        });
        it('dimmer dims the colour temperature and the user colour perceptually', async () => {
            expect(await iconColor({ ...ct, onColor: THEME_ON, on: true, dimmer: 40 })).to.equal(
                await ctColor(2700, 40),
            );
            expect(await ctColor(2700, 40)).to.equal(dec(Color.dimPerceptual({ r: 255, g: 169, b: 87 }, 40)));
            expect(await ctColor(2700, 100)).to.equal(dec({ r: 255, g: 169, b: 87 }));
            expect(await iconColor({ ...ct, onColor: USER_ON, on: true, dimmer: 40 })).to.equal(
                dec(Color.dimPerceptual(USER_ON, 40)),
            );
        });
        it('lamp off with a dimmer value > 0 shows the off colour', async () => {
            expect(await iconColor({ ...ct, onColor: THEME_ON, offColor: THEME_OFF, on: false, dimmer: 80 })).to.equal(
                dec(THEME_OFF_RGB),
            );
        });
        it('slider colour of popupLight keeps the linear dimming (channels × 0.3…1)', async () => {
            const k2700: RGB = { r: 255, g: 169, b: 87 };
            for (const d of [0, 40, 100]) {
                expect(await ctSliderColor(2700, d)).to.equal(
                    dec(Color.brightness(k2700, Color.scale(d, 0, 100, 0.3, 1))),
                );
            }
            expect(await ctSliderColor(2700, 0)).to.not.equal(await ctColor(2700, 0));
        });
    });

    describe('without colour information', () => {
        it('dimmable lamp: theme on colour dimmed perceptually, off = theme off colour', async () => {
            const o = { onColor: THEME_ON, offColor: THEME_OFF };
            expect(await iconColor({ ...o, on: true, dimmer: 60 })).to.equal(
                dec(Color.dimPerceptual(THEME_ON_RGB, 60)),
            );
            expect(await iconColor({ ...o, on: false, dimmer: 60 })).to.equal(dec(THEME_OFF_RGB));
            expect(await iconColor({ ...o, on: true })).to.equal(dec(THEME_ON_RGB));
        });
    });
});
