import { expect } from 'chai';
import { Color } from './Color';
import type { RGB } from './Color';

const BLACK: RGB = { r: 0, g: 0, b: 0 };
const WHITE: RGB = { r: 255, g: 255, b: 255 };
const RED: RGB = { r: 255, g: 0, b: 0 };
const BLUE: RGB = { r: 0, g: 0, b: 255 };

describe('lib/const/Color', () => {
    describe('Color.scale', () => {
        it('maps the input range to the output range', () => {
            expect(Color.scale(50, 0, 100, 0, 255)).to.be.closeTo(127.5, 0.5);
        });
        it('maps boundaries exactly', () => {
            expect(Color.scale(0, 0, 100, 0, 255)).to.equal(0);
            expect(Color.scale(100, 0, 100, 0, 255)).to.equal(255);
        });
        it('returns the input unchanged when inMin is null', () => {
            expect(Color.scale(42, null, 100, 0, 255)).to.equal(42);
        });
        it('returns the input unchanged when inMax is null', () => {
            expect(Color.scale(42, 0, null, 0, 255)).to.equal(42);
        });
    });

    describe('Color.rgb_dec565 / Color.decToRgb', () => {
        it('encodes black as 0', () => {
            expect(Color.rgb_dec565(BLACK)).to.equal(0);
        });
        it('encodes white as 0xFFFF (65535)', () => {
            expect(Color.rgb_dec565(WHITE)).to.equal(0xff_ff);
        });
        it('produces a 16-bit value within range', () => {
            const result = Color.rgb_dec565({ r: 128, g: 128, b: 128 });
            expect(result).to.be.at.least(0);
            expect(result).to.be.at.most(0xff_ff);
        });
        it('decodes 0 back to black', () => {
            expect(Color.decToRgb(0)).to.deep.equal(BLACK);
        });
        it('round-trips primary colors with 5/6/5-bit precision', () => {
            // Note: 565 is lossy; we accept some quantization error.
            const back = Color.decToRgb(Color.rgb_dec565(RED));
            expect(back.r).to.be.at.least(248); // top 5 bits of 255 → 248
            expect(back.g).to.equal(0);
            expect(back.b).to.equal(0);
        });
    });

    describe('Color.ConvertRGBtoHex / ConvertHexToRgb', () => {
        it('encodes white as #ffffff', () => {
            expect(Color.ConvertRGBtoHex(255, 255, 255)).to.equal('#ffffff');
        });
        it('encodes black as #000000', () => {
            expect(Color.ConvertRGBtoHex(0, 0, 0)).to.equal('#000000');
        });
        it('pads single hex digits', () => {
            expect(Color.ConvertRGBtoHex(10, 11, 12)).to.equal('#0a0b0c');
        });
        it('decodes hex strings back to RGB', () => {
            expect(Color.ConvertHexToRgb('#0a0b0c')).to.deep.equal({ r: 10, g: 11, b: 12 });
        });
        it('round-trips RGB → hex → RGB', () => {
            const hex = Color.ConvertRGBtoHex(123, 45, 67);
            expect(Color.ConvertHexToRgb(hex)).to.deep.equal({ r: 123, g: 45, b: 67 });
        });
    });

    describe('Color.rgbHexToObject', () => {
        it('parses valid #rrggbb', () => {
            expect(Color.rgbHexToObject('#0a0b0c')).to.deep.equal({ r: 10, g: 11, b: 12 });
        });
        it('returns black for invalid input', () => {
            expect(Color.rgbHexToObject('not-a-hex')).to.deep.equal(BLACK);
        });
        it('returns black for #-prefixed input of wrong length', () => {
            expect(Color.rgbHexToObject('#abc')).to.deep.equal(BLACK);
        });
    });

    describe('Color.hsv2rgb / hsv2RGB', () => {
        it('converts (0, 1, 1) to red', () => {
            expect(Color.hsv2rgb(0, 1, 1)).to.deep.equal([255, 0, 0]);
        });
        it('converts (120, 1, 1) to green', () => {
            expect(Color.hsv2rgb(120, 1, 1)).to.deep.equal([0, 255, 0]);
        });
        it('converts (240, 1, 1) to blue', () => {
            expect(Color.hsv2rgb(240, 1, 1)).to.deep.equal([0, 0, 255]);
        });
        it('produces gray for zero saturation', () => {
            const [r, g, b] = Color.hsv2rgb(0, 0, 0.5);
            expect(r).to.equal(g);
            expect(g).to.equal(b);
        });
        it('hsv2RGB returns RGB object form', () => {
            expect(Color.hsv2RGB(0, 1, 1)).to.deep.equal({ r: 255, g: 0, b: 0 });
        });
    });

    describe('Color.hsvtodec', () => {
        it('returns null for null hue', () => {
            expect(Color.hsvtodec(null, 1, 1)).to.equal(null);
        });
        it('returns a numeric string for valid hue', () => {
            const result = Color.hsvtodec(0, 1, 1);
            expect(result).to.be.a('string');
            expect(Number.isFinite(Number(result))).to.equal(true);
        });
    });

    describe('Color.getHue', () => {
        it('returns 0 for pure red', () => {
            expect(Color.getHue(255, 0, 0)).to.equal(0);
        });
        it('returns 120 for pure green', () => {
            expect(Color.getHue(0, 255, 0)).to.equal(120);
        });
        it('returns 240 for pure blue', () => {
            expect(Color.getHue(0, 0, 255)).to.equal(240);
        });
        it('returns 0 for gray (delta=0)', () => {
            expect(Color.getHue(128, 128, 128)).to.equal(0);
        });
    });

    describe('Color.brightness', () => {
        it('clamps near-zero multiplier to min 1', () => {
            const c = Color.brightness({ r: 100, g: 100, b: 100 }, 0);
            expect(c.r).to.be.at.least(1);
            expect(c.g).to.be.at.least(1);
            expect(c.b).to.be.at.least(1);
        });
        it('clamps very high values to 255', () => {
            const c = Color.brightness({ r: 200, g: 200, b: 200 }, 10);
            expect(c.r).to.equal(255);
            expect(c.g).to.equal(255);
            expect(c.b).to.equal(255);
        });
        it('keeps the value for multiplier 1', () => {
            expect(Color.brightness({ r: 50, g: 50, b: 50 }, 1)).to.deep.equal({ r: 50, g: 50, b: 50 });
        });
    });

    describe('Color.darken', () => {
        it('produces a darker color', () => {
            const original = { r: 200, g: 200, b: 200 };
            const dark = Color.darken(original, 0.8);
            const sumOriginal = original.r + original.g + original.b;
            const sumDark = dark.r + dark.g + dark.b;
            expect(sumDark).to.be.below(sumOriginal);
        });
    });

    describe('Color.Interpolate / InterpolateNum', () => {
        it('Interpolate at fraction 0 returns first color', () => {
            expect(Color.Interpolate(RED, BLUE, 0)).to.deep.equal(RED);
        });
        it('Interpolate at fraction 1 returns second color', () => {
            expect(Color.Interpolate(RED, BLUE, 1)).to.deep.equal(BLUE);
        });
        it('Interpolate at 0.5 sits in the middle', () => {
            const mid = Color.Interpolate(RED, BLUE, 0.5);
            expect(mid.r).to.be.closeTo(127.5, 0.5);
            expect(mid.b).to.be.closeTo(127.5, 0.5);
        });
        it('InterpolateNum interpolates linearly', () => {
            expect(Color.InterpolateNum(0, 100, 0.25)).to.equal(25);
            expect(Color.InterpolateNum(100, 0, 0.25)).to.equal(75);
        });
    });

    describe('Color.mixColor', () => {
        it('rounds the interpolated values', () => {
            const result = Color.mixColor({ r: 0, g: 0, b: 0 }, { r: 10, g: 10, b: 10 }, 0.55);
            expect(result.r).to.equal(6);
            expect(result.g).to.equal(6);
            expect(result.b).to.equal(6);
        });
    });

    describe('type guards', () => {
        it('isRGB accepts RGB-shape objects', () => {
            expect(Color.isRGB({ r: 1, g: 2, b: 3 })).to.equal(true);
        });
        it('isRGB rejects non-RGB inputs', () => {
            expect(Color.isRGB({ red: 1 })).to.equal(false);
        });
        it('isHex accepts #rrggbb strings', () => {
            expect(Color.isHex('#aabbcc')).to.equal(true);
        });
        it('isHex rejects shorter or non-prefixed strings', () => {
            expect(Color.isHex('aabbcc')).to.equal(false);
            expect(Color.isHex('#abc')).to.equal(false);
        });
        it('isScriptRGB accepts {red,green,blue}', () => {
            expect(Color.isScriptRGB({ red: 1, green: 2, blue: 3 })).to.equal(true);
        });
        it('convertScriptRGBtoRGB renames keys', () => {
            expect(Color.convertScriptRGBtoRGB({ red: 1, green: 2, blue: 3 })).to.deep.equal({ r: 1, g: 2, b: 3 });
        });
    });

    describe('Color.ColorToHex', () => {
        it('formats single-digit hex as two digits', () => {
            expect(Color.ColorToHex(0)).to.equal('00');
            expect(Color.ColorToHex(15)).to.equal('0f');
        });
        it('formats two-digit hex as-is', () => {
            expect(Color.ColorToHex(255)).to.equal('ff');
        });
    });

    describe('Color.HandleColorScale', () => {
        it('returns dec565 for known scale values', () => {
            const v = Color.HandleColorScale('5');
            expect(Number.isFinite(v)).to.equal(true);
        });
        it('falls back to colorScale10 for unknown input', () => {
            expect(Color.HandleColorScale('99')).to.equal(Color.HandleColorScale('10'));
        });
    });

    describe('Color.rgb_to_cie', () => {
        it('returns a [x,y] string with values in [0,1]', () => {
            const cie = Color.rgb_to_cie(0.5, 0.5, 0.5);
            expect(cie).to.match(/^\[\d?\.\d{4},\d?\.\d{4}\]$/);
        });
    });

    describe('Color.ConvertWithColordtoRgb', () => {
        it('converts named CSS colors', () => {
            // colord adds an alpha channel; check r/g/b only
            const red = Color.ConvertWithColordtoRgb('red');
            expect(red.r).to.equal(255);
            expect(red.g).to.equal(0);
            expect(red.b).to.equal(0);
            const lime = Color.ConvertWithColordtoRgb('lime');
            expect(lime.r).to.equal(0);
            expect(lime.g).to.equal(255);
            expect(lime.b).to.equal(0);
            const blue = Color.ConvertWithColordtoRgb('blue');
            expect(blue.r).to.equal(0);
            expect(blue.g).to.equal(0);
            expect(blue.b).to.equal(255);
        });
    });

    describe('Color.buildCustomTheme', () => {
        it('uses the default theme as base', () => {
            expect(Color.buildCustomTheme({})).to.deep.equal(Color.defaultTheme);
        });
        it('overrides a color of every group', () => {
            const theme = Color.buildCustomTheme({
                colorStates: [{ colGood: '#010203' }],
                colorCardMedia: [{ colMediaTitleOn: '#040506' }],
            });
            expect(theme.good).to.deep.equal({ r: 1, g: 2, b: 3 });
            expect(theme.mediaTitleOn).to.deep.equal({ r: 4, g: 5, b: 6 });
        });
        it('ignores an invalid color and reports it', () => {
            const invalid: string[][] = [];
            const theme = Color.buildCustomTheme({ colorStates: [{ colGood: 'green', colBad: '  ' }] }, (k, v) =>
                invalid.push([k, v]),
            );
            expect(theme.good).to.deep.equal(Color.defaultTheme.good);
            expect(invalid).to.deep.equal([['colGood', 'green']]);
        });
        it('ignores unknown keys and fields without the col prefix', () => {
            const theme = Color.buildCustomTheme({ colorStates: [{ colNoSuchKey: '#010203', good: '#010203' }] });
            expect(theme).to.deep.equal(Color.defaultTheme);
        });
        it('does not change the default theme', () => {
            const before = JSON.stringify(Color.defaultTheme);
            const theme = Color.buildCustomTheme({ colorStates: [{ colGood: '#010203' }] });
            expect(theme).to.not.equal(Color.defaultTheme);
            expect(JSON.stringify(Color.defaultTheme)).to.equal(before);
        });
    });

    describe('Color.getThemeFromNative', () => {
        it('returns the themes 0-4 by index', () => {
            expect(Color.getThemeFromNative({ colorTheme: 0 })).to.equal(Color.defaultTheme);
            expect(Color.getThemeFromNative({ colorTheme: 4 })).to.equal(Color.volcanoTheme);
        });
        it('builds the custom theme for index 5', () => {
            const theme = Color.getThemeFromNative({ colorTheme: 5, colorStates: [{ colOn: '#010203' }] });
            expect(theme.on).to.deep.equal({ r: 1, g: 2, b: 3 });
        });
        it('returns the default theme without a usable index', () => {
            expect(Color.getThemeFromNative(undefined)).to.equal(Color.defaultTheme);
            expect(Color.getThemeFromNative({ colorTheme: '5' })).to.equal(Color.defaultTheme);
        });
    });

    describe('Color.computeNumberScaleColor', () => {
        const GREEN: RGB = { r: 0, g: 255, b: 0 };
        const DEF: RGB = { r: 1, g: 2, b: 3 };
        // cto = max color (red), cfrom = min color (blue)
        const compute = (value: number, scale: unknown): RGB =>
            Color.computeNumberScaleColor(value, RED, BLUE, scale, DEF);

        describe('mixed with color_best (#896)', () => {
            const scale = { val_min: 5, val_max: 33, val_best: 25, color_best: GREEN, mode: 'mixed' };

            it('runs min color → best color → max color', () => {
                expect(compute(5, scale)).to.deep.equal(BLUE);
                expect(compute(25, scale)).to.deep.equal(GREEN);
                expect(compute(33, scale)).to.deep.equal(RED);
            });

            it('interpolates between the points', () => {
                expect(compute(15, scale)).to.deep.equal(Color.mixColor(BLUE, GREEN, 0.5));
                expect(compute(29, scale)).to.deep.equal(Color.mixColor(GREEN, RED, 0.5));
            });

            it('clamps values outside the scale', () => {
                expect(compute(0, scale)).to.deep.equal(BLUE);
                expect(compute(40, scale)).to.deep.equal(RED);
            });

            it('uses the same colors as mixed when no mode is set', () => {
                const noMode = { val_min: 5, val_max: 33, val_best: 25, color_best: GREEN };
                expect(compute(25, noMode)).to.deep.equal(GREEN);
                expect(compute(33, noMode)).to.deep.equal(RED);
                expect(compute(29, noMode)).to.deep.equal(Color.mixColor(GREEN, RED, 0.5));
            });

            it('keeps the configured ends with val_max < val_min', () => {
                const swapped = { val_min: 33, val_max: 5, val_best: 25, color_best: GREEN, mode: 'mixed' };
                expect(compute(33, swapped)).to.deep.equal(BLUE);
                expect(compute(25, swapped)).to.deep.equal(GREEN);
                expect(compute(5, swapped)).to.deep.equal(RED);
                expect(compute(29, swapped)).to.deep.equal(Color.mixColor(GREEN, BLUE, 0.5));
            });
        });

        describe('without color_best (unchanged V shape)', () => {
            const scale = { val_min: 0, val_max: 100, val_best: 50, mode: 'mixed' };

            it('is the true color at the best point and the false color at both ends', () => {
                expect(compute(0, scale)).to.deep.equal(BLUE);
                expect(compute(50, scale)).to.deep.equal(RED);
                expect(compute(100, scale)).to.deep.equal(BLUE);
                expect(compute(25, scale)).to.deep.equal(Color.mixColor(BLUE, RED, 0.5));
                expect(compute(75, scale)).to.deep.equal(Color.mixColor(BLUE, RED, 0.5));
            });
        });

        describe('triGrad with color_best (colors ignored, unchanged)', () => {
            it('gives the same colors with and without color_best', () => {
                const withBest = { val_min: 0, val_max: 100, val_best: 50, color_best: GREEN, mode: 'triGrad' };
                const withoutBest = { val_min: 0, val_max: 100, val_best: 50, mode: 'triGrad' };
                for (const v of [0, 25, 50, 75, 100]) {
                    expect(compute(v, withBest)).to.deep.equal(compute(v, withoutBest));
                }
                expect(compute(0, withBest)).to.deep.equal({ r: 255, g: 0, b: 0 });
                expect(compute(50, withBest)).to.deep.equal({ r: 0, g: 255, b: 0 });
                expect(compute(100, withBest)).to.deep.equal({ r: 255, g: 0, b: 0 });
            });
        });

        describe('val_best equal to val_max (no NaN)', () => {
            it('returns the best color with color_best', () => {
                const scale = { val_min: 0, val_max: 100, val_best: 100, color_best: GREEN, mode: 'mixed' };
                expect(compute(100, scale)).to.deep.equal(GREEN);
            });

            it('returns the best-point color without color_best', () => {
                const scale = { val_min: 0, val_max: 100, val_best: 100, mode: 'mixed' };
                expect(compute(100, scale)).to.deep.equal(RED);
            });

            it('returns no NaN in a gradient mode', () => {
                const scale = { val_min: 0, val_max: 100, val_best: 100, mode: 'triGrad' };
                const rgb = compute(100, scale);
                expect(Number.isNaN(rgb.r) || Number.isNaN(rgb.g) || Number.isNaN(rgb.b)).to.equal(false);
            });
        });
    });
    describe('Color.dimPerceptual', () => {
        const near = (actual: RGB, expected: RGB): void => {
            expect(Math.abs(actual.r - expected.r), `r of ${JSON.stringify(actual)}`).to.be.at.most(1);
            expect(Math.abs(actual.g - expected.g), `g of ${JSON.stringify(actual)}`).to.be.at.most(1);
            expect(Math.abs(actual.b - expected.b), `b of ${JSON.stringify(actual)}`).to.be.at.most(1);
        };
        it('raises blue at 100 and keeps it visible at 30', () => {
            near(Color.dimPerceptual(BLUE, 100), { r: 68, g: 124, b: 255 });
            near(Color.dimPerceptual(BLUE, 30), { r: 4, g: 63, b: 255 });
        });
        it('keeps red at 100 and dims it at 30', () => {
            near(Color.dimPerceptual(RED, 100), RED);
            near(Color.dimPerceptual(RED, 30), { r: 188, g: 0, b: 0 });
        });
        it('keeps yellow at 100 and dims it at 30', () => {
            near(Color.dimPerceptual({ r: 255, g: 255, b: 0 }, 100), { r: 255, g: 255, b: 0 });
            near(Color.dimPerceptual({ r: 255, g: 255, b: 0 }, 30), { r: 104, g: 104, b: 0 });
        });
        it('dims warm white (2800 K) without turning orange', () => {
            near(Color.dimPerceptual({ r: 255, g: 173, b: 94 }, 30), { r: 133, g: 88, b: 45 });
        });
        it('keeps grey neutral', () => {
            const white = Color.dimPerceptual(WHITE, 100);
            near(white, WHITE);
            const dimmed = Color.dimPerceptual(WHITE, 30);
            expect(dimmed.r).to.equal(dimmed.g);
            expect(dimmed.g).to.equal(dimmed.b);
            expect(dimmed.r).to.be.within(90, 100);
            const black = Color.dimPerceptual(BLACK, 30);
            expect(black.r).to.equal(black.g);
            expect(black.g).to.equal(black.b);
        });
        it('clamps the dimmer to 30-100', () => {
            expect(Color.dimPerceptual(BLUE, 0)).to.deep.equal(Color.dimPerceptual(BLUE, 30));
            expect(Color.dimPerceptual(BLUE, 10)).to.deep.equal(Color.dimPerceptual(BLUE, 30));
            expect(Color.dimPerceptual(BLUE, 150)).to.deep.equal(Color.dimPerceptual(BLUE, 100));
        });
        it('returns integer channels within 0-255', () => {
            for (const c of [RED, BLUE, WHITE, BLACK, { r: 0, g: 255, b: 255 }, { r: 255, g: 0, b: 255 }]) {
                for (const d of [30, 50, 75, 100]) {
                    const rgb = Color.dimPerceptual(c, d);
                    for (const v of [rgb.r, rgb.g, rgb.b]) {
                        expect(Number.isInteger(v)).to.equal(true);
                        expect(v).to.be.within(0, 255);
                    }
                }
            }
        });
    });
});
