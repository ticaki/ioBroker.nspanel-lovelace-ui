/**
 * Where a page keeps the data item of its headline: `items.data.headline`, with several sets of data (heating
 * circuits, players) the one of the first set. Used to read the headline of a page that is not shown, for the page
 * list of a knob.
 */

/** what is needed of a data item */
export interface HeadlineSource {
    getString(): Promise<string | null>;
    options: { type: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isHeadlineSource(value: unknown): value is HeadlineSource {
    return (
        isRecord(value) &&
        typeof value.getString === 'function' &&
        isRecord(value.options) &&
        typeof value.options.type === 'string'
    );
}

/**
 * @param items the data items of a page (`items` of the page class), or several of them
 * @returns the data item of the headline, undefined when the page has none
 */
export function findHeadlineSource(items: unknown): HeadlineSource | undefined {
    const first: unknown = Array.isArray(items) ? items[0] : items;
    if (!isRecord(first)) {
        return undefined;
    }
    const data: unknown = Array.isArray(first.data) ? first.data[0] : first.data;
    return isRecord(data) && isHeadlineSource(data.headline) ? data.headline : undefined;
}

/**
 * @param items the data items of a page (`items` of the page class), or several of them
 * @returns true when one of the headlines the page may show comes from a state (a page with several devices or heating
 *   circuits has one for each)
 */
export function hasStateHeadline(items: unknown): boolean {
    return (Array.isArray(items) ? items : [items]).some(
        (item: unknown) =>
            isRecord(item) &&
            (Array.isArray(item.data) ? item.data : [item.data]).some(
                (data: unknown) =>
                    isRecord(data) && isHeadlineSource(data.headline) && data.headline.options.type !== 'const',
            ),
    );
}
