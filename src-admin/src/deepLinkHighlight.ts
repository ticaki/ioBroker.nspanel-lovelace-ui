/**
 * Marking of the item a deep link of the objects tab ("Used in", `getStateUsages`) points to - the same look in all
 * editors: a thick outline in the warning color (orange, visible on the dark panel previews too), scrolled into the middle of the view.
 */

/** outline of the marked item (sx) */
export const DEEP_LINK_OUTLINE = {
    outline: '3px solid',
    outlineColor: 'warning.main',
    outlineOffset: '2px',
} as const;

/** the same inside the item - for places whose container clips everything outside (screensaver) */
export const DEEP_LINK_OUTLINE_INSIDE = {
    outline: '3px solid',
    outlineColor: 'warning.main',
    outlineOffset: '-3px',
    // a glow inside: the places have colored borders of their own
    boxShadow: 'inset 0 0 14px 4px rgba(255, 152, 0, 0.75)',
} as const;

/**
 * Scrolls the marked item into view - a frame later, so that the editor has its final layout.
 *
 * @param element the marked item
 */
export function scrollDeepLinkTarget(element: HTMLElement | null): void {
    if (!element || typeof window === 'undefined') {
        return;
    }
    window.requestAnimationFrame(() => element.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}
