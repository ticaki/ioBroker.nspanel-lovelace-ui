/**
 * Navigation of a page with up to two targets per direction (interface document 4.1 and 5.6): the first one is the
 * short press on the arrow of the NSPanel, the second one its long press. A double click in the page selection
 * switches between them.
 *
 * With two targets the icon and the color field of a direction carry both, `<first>:<second>`. An icon without a colon
 * is a single target, also behind `bUp` and `bHome`. The colon is safe: an icon is exactly one character of the icon
 * font.
 */
import { parseKnobColors } from '../../../src/lib/types/knob';
import { glyphToName } from '../icons/iconData';
import { color565ToRgb } from '../protocol/color';
import { field } from '../protocol/split';
import { COLORS, type RGB, toHsl } from './colors';

/** what an arrow shows */
export interface KnobTarget {
    icon: string;
    color: RGB;
}

export interface KnobNavigation {
    id: string;
    /** `false` = nothing in this direction, the arrow is pale */
    there: boolean;
    first: KnobTarget;
    /** only if the direction has two targets */
    second: KnobTarget | undefined;
}

/** between the first and the second target in the icon and in the color field */
const TARGET_SEPARATOR = ':';

/**
 * Reads the six fields of a direction.
 *
 * @param args fields behind `entityUpd`
 * @param offset index of the type
 */
export function parseKnobNavigation(args: readonly string[], offset: number): KnobNavigation {
    const type = field(args, offset);
    const [firstIcon = '', secondIcon = ''] = field(args, offset + 2).split(TARGET_SEPARATOR);
    const there = type !== '' && type !== 'delete';
    // the same form as the two colors of an entry; without a second color the first one counts for both
    const colors = parseKnobColors(field(args, offset + 3));
    const first = colors ? color565ToRgb(colors.bottom) : COLORS.white;
    const second = colors?.top === undefined ? first : color565ToRgb(colors.top);
    return {
        id: field(args, offset + 1),
        there,
        first: { icon: firstIcon, color: first },
        second: there && secondIcon !== '' ? { icon: secondIcon, color: second } : undefined,
    };
}

/** the target that counts; a direction with only one keeps it when the second ones are chosen */
export function navigationTarget(nav: KnobNavigation, second: boolean): KnobTarget {
    return (second ? nav.second : undefined) ?? nav.first;
}

/** the event of a direction: its second target is the long press of the NSPanel */
export function navigationEvent(nav: KnobNavigation, second: boolean): string {
    return `${second && nav.second ? 'buttonPress3' : 'buttonPress2'},${nav.id},button`;
}

/** an ordinary arrow to the side is drawn as the arrow of the knob, any other icon as it is */
export function isSideArrow(icon: string): boolean {
    return icon === '' || /^(arrow|chevron)-(left|right)/.test(glyphToName(icon) ?? '');
}

/** the arc at the top while the second targets count; it must stand out from the light in the rim */
export function secondTargetColor(rim: RGB): RGB {
    const { h, s } = toHsl(rim);
    return s > 0.25 && h > 12 && h < 72 ? COLORS.blue : COLORS.orange;
}
