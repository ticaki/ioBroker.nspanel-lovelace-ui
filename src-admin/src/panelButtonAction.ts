import {
    ADMIN_BUTTON_DELAY_MODES,
    ADMIN_BUTTON_MAX_DELAY,
    ADMIN_BUTTON_MIN_DELAY,
    ADMIN_BUTTON_MODES,
    type AdminButtonDoubleFunction,
    type AdminButtonFunction,
    type AdminButtonMode,
    type ButtonNavigationTarget,
} from '../../src/lib/types/adminShareConfig';

/** `none` = the admin configures nothing, the configuration script keeps its value */
export type PanelButtonDialogMode = AdminButtonMode | 'none';

/** The fields of the hardware button dialog an action is built from. */
export interface PanelButtonFields {
    mode: PanelButtonDialogMode;
    /** target of mode 'page' */
    page: string;
    /** target of mode 'navigation' */
    target: ButtonNavigationTarget;
    /** datapoint of the datapoint modes */
    stateId: string;
    /** delay of the delay modes in seconds, as typed; empty = the default of the adapter */
    delay: string;
}

/** Result of {@link buildPanelButtonAction}: the action to store, or `ok: false` while something is missing. */
export type PanelButtonActionResult = { ok: true; action: AdminButtonFunction | undefined } | { ok: false };

/**
 * @param mode a mode of the dialog
 * @returns true for one of the four delay modes
 */
export function isDelayMode(mode: PanelButtonDialogMode): boolean {
    return ADMIN_BUTTON_DELAY_MODES.some(m => m === mode);
}

/**
 * @param value a value of the mode select
 * @returns true for a mode the dialog offers
 */
export function isPanelButtonDialogMode(value: unknown): value is PanelButtonDialogMode {
    return value === 'none' || ADMIN_BUTTON_MODES.some(m => m === value);
}

/**
 * The delay as the adapter gets it.
 *
 * @param fields the dialog fields
 * @returns the delay in seconds; undefined = field empty, not a number or not a delay mode
 */
export function parsePanelButtonDelay(fields: Pick<PanelButtonFields, 'mode' | 'delay'>): number | undefined {
    if (!isDelayMode(fields.mode) || fields.delay.trim() === '') {
        return undefined;
    }
    const value = Number(fields.delay.replace(',', '.'));
    return isNaN(value) ? undefined : value;
}

/**
 * Builds the action of a hardware button from the dialog fields.
 *
 * @param fields the dialog fields
 * @returns the action (undefined = not configured in the admin), `ok: false` while something is missing
 */
export function buildPanelButtonAction(fields: PanelButtonFields): PanelButtonActionResult {
    const { mode, page, target, stateId } = fields;
    if (mode === 'none') {
        return { ok: true, action: undefined };
    }
    if (mode === 'page') {
        const name = page.trim();
        return name ? { ok: true, action: { mode: 'page', page: name } } : { ok: false };
    }
    if (mode === 'navigation') {
        return { ok: true, action: { mode: 'navigation', target } };
    }
    if (mode === 'screensaver') {
        return { ok: true, action: { mode: 'screensaver' } };
    }
    const id = stateId.trim();
    if (!id || id.endsWith('.')) {
        return { ok: false };
    }
    if (mode === 'switch' || mode === 'button') {
        return { ok: true, action: { mode, state: id } };
    }
    const delay = parsePanelButtonDelay(fields);
    if (fields.delay.trim() !== '' && delay === undefined) {
        return { ok: false };
    }
    if (delay !== undefined && (delay < ADMIN_BUTTON_MIN_DELAY || delay > ADMIN_BUTTON_MAX_DELAY)) {
        return { ok: false };
    }
    return { ok: true, action: delay === undefined ? { mode, state: id } : { mode, state: id, delay } };
}

/** Modes of the double press select: `none` = no double press (a press acts at once), `stateOnly` = only the state */
export type PanelButtonDoubleDialogMode = PanelButtonDialogMode | 'stateOnly';

/** The fields of the double press in the hardware button dialog - the same as those of the single press. */
export interface PanelButtonDoubleFields extends Omit<PanelButtonFields, 'mode'> {
    mode: PanelButtonDoubleDialogMode;
}

/** Result of {@link buildPanelButtonDoubleAction}: the double press to store, or `ok: false` while something is missing. */
export type PanelButtonDoubleActionResult = { ok: true; action: AdminButtonDoubleFunction | undefined } | { ok: false };

/**
 * @param value a value of the double press mode select
 * @returns true for a mode the double press select offers
 */
export function isPanelButtonDoubleDialogMode(value: unknown): value is PanelButtonDoubleDialogMode {
    return value === 'stateOnly' || isPanelButtonDialogMode(value);
}

/**
 * Builds the double press of a hardware button from the dialog fields, with the rules of the single press.
 *
 * @param fields the dialog fields of the double press
 * @returns the double press (undefined = none), `ok: false` while something is missing
 */
export function buildPanelButtonDoubleAction(fields: PanelButtonDoubleFields): PanelButtonDoubleActionResult {
    const { mode } = fields;
    if (mode === 'stateOnly') {
        return { ok: true, action: { mode: 'stateOnly' } };
    }
    const result = buildPanelButtonAction({ ...fields, mode });
    if (!result.ok) {
        return result;
    }
    return { ok: true, action: result.action ?? undefined };
}

/**
 * The dialog fields of a stored action (single or double press).
 *
 * @param action the stored action, undefined/null = nothing stored
 * @returns the fields, mode `none` without an action
 */
export function panelButtonFieldsOf(
    action: AdminButtonDoubleFunction | null | undefined,
): Omit<PanelButtonFields, 'mode'> & { mode: PanelButtonDoubleDialogMode } {
    return {
        mode: action ? action.mode : 'none',
        page: action && action.mode === 'page' ? action.page : '',
        target: action && action.mode === 'navigation' ? action.target : 'next',
        stateId: action && 'state' in action ? action.state : '',
        delay:
            action && 'delay' in action && typeof action.delay === 'number' && !isNaN(action.delay)
                ? String(action.delay)
                : '',
    };
}
