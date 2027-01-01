import type { PageItemTemplateInfo, ScreensaverArea } from '../../src/lib/types/adminShareConfig';

/**
 * Whether a template can be used on a place. The main icon of the knob is one large icon with a value like the favorite.
 *
 * @param template the template
 * @param area area of the screensaver
 */
export function templateFitsArea(template: Pick<PageItemTemplateInfo, 'areas'>, area: ScreensaverArea): boolean {
    return template.areas.includes(area === 'mainIcon' ? 'favorit' : area);
}
