/**
 * Font of a headline chosen by the user (TFT 6.4.0): the adapter appends `¬<font>` (U+00AC + digit) to the text of
 * `tHeading` (pages and popupNotify); the display switches the font of the field and does not show the suffix.
 * An older TFT shows the suffix as text.
 */
import type { HeadlineFont } from '../types/adminShareConfig';

/** the field `tHeading` holds 42 bytes (txt_maxl 42); the suffix takes 3 (`¬` = 2 bytes in UTF-8, 1 digit) */
export const HEADLINE_FONT_TEXT_MAX_BYTES = 39;

/** marker of the font suffix */
export const FONT_SUFFIX_MARK = '¬';

/**
 * Cuts a text at a code point border to at most `maxBytes` UTF-8 bytes.
 *
 * @param text the text
 * @param maxBytes maximum number of bytes
 * @returns the text, shortened if it was longer
 */
export function cutToUtf8Bytes(text: string, maxBytes: number): string {
    if (Buffer.byteLength(text, 'utf8') <= maxBytes) {
        return text;
    }
    let bytes = 0;
    let out = '';
    for (const ch of text) {
        const b = Buffer.byteLength(ch, 'utf8');
        if (bytes + b > maxBytes) {
            break;
        }
        bytes += b;
        out += ch;
    }
    return out;
}

/**
 * The headline with the font suffix: without a font (standard of the page) or for an empty text unchanged,
 * otherwise cut to {@link HEADLINE_FONT_TEXT_MAX_BYTES} bytes and `¬1` / `¬2` appended - so the suffix always fits
 * into the field of the display.
 *
 * @param text the headline as it would be sent
 * @param font chosen font, undefined = standard
 * @returns the text to send
 */
export function withHeadlineFont(text: string, font: HeadlineFont | undefined): string {
    if (font === undefined || text === '') {
        return text;
    }
    return `${cutToUtf8Bytes(text, HEADLINE_FONT_TEXT_MAX_BYTES)}${FONT_SUFFIX_MARK}${font}`;
}
