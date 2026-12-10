import { expect } from 'chai';
import { getIconEntryColor } from '../const/tools';
import { Color } from '../const/Color';
import { PagePower } from './pagePower';

type Rgb = { r: number; g: number; b: number };

/**
 * minimal color data item: only the getters getIconEntryColor uses
 *
 * @param rgb the color the item reports
 */
const color = (rgb: Rgb): any => ({
    getRGBDec: async () => String(Color.rgb_dec565(rgb)),
    getRGBValue: async () => rgb,
});
const red = { r: 255, g: 0, b: 0 };
const green = { r: 0, g: 255, b: 0 };
const dec = (rgb: Rgb): string => String(Color.rgb_dec565(rgb));

describe('cardPower: color of a tile', () => {
    it('without a scale the sign chooses the color input, with a scale the number runs along the scale', () => {
        expect(PagePower.colorInput(1200, false)).to.equal(true);
        expect(PagePower.colorInput(0, false)).to.equal(true);
        expect(PagePower.colorInput(-1, false)).to.equal(false);
        expect(PagePower.colorInput(-1200, true)).to.equal(-1200);
    });

    it('a negative value gets color Min, a positive one color Max (battery charging / discharging)', async () => {
        const icon = { true: { color: color(green) }, false: { color: color(red) } };
        expect(await getIconEntryColor(icon, PagePower.colorInput(1500, false), Color.White)).to.equal(dec(green));
        expect(await getIconEntryColor(icon, PagePower.colorInput(-1500, false), Color.White)).to.equal(dec(red));
        expect(await getIconEntryColor(icon, PagePower.colorInput(0, false), Color.White)).to.equal(dec(green));
    });

    it('an empty color Min falls back to color Max', async () => {
        const icon = { true: { color: color(green) } };
        expect(await getIconEntryColor(icon, PagePower.colorInput(-1500, false), Color.White)).to.equal(dec(green));
    });

    it('the plain number would have given color Max for every value but 0 (the reason for the sign)', async () => {
        const icon = { true: { color: color(green) }, false: { color: color(red) } };
        expect(await getIconEntryColor(icon, -1500, Color.White)).to.equal(dec(green));
    });
});
