import { isRawItemObject } from '../../src/lib/types/adminShareConfig';

/**
 * Check and parser of free Intl.DateTimeFormatOptions, shared by the value dialog, the screensaver item dialog and the
 * import of an item.
 */

/**
 * options Intl.DateTimeFormat takes
 *
 * @param value the value to check
 */
export function isDateFormatOptions(value: unknown): value is Intl.DateTimeFormatOptions {
    if (!isRawItemObject(value)) {
        return false;
    }
    try {
        new Intl.DateTimeFormat('en', value);
        return true;
    } catch {
        return false;
    }
}

/**
 * Parses the JSON text of date format options.
 *
 * @param json raw user input
 * @returns the options, null when the text is empty, no JSON or not applicable
 */
export function tryParseDateFormatOptions(json: string): Intl.DateTimeFormatOptions | null {
    try {
        const options: unknown = JSON.parse(json);
        return isDateFormatOptions(options) ? options : null;
    } catch {
        return null;
    }
}
