import { isButton } from '../const/config-manager-const';
import type { AdminButtonDoubleFunction, AdminButtonFunction } from '../types/adminShareConfig';
import type { ConfigButtonFunction } from '../types/types';

/** The two hardware buttons of a panel. */
export type PanelButtons = {
    left: ConfigButtonFunction;
    right: ConfigButtonFunction;
};

/** What the admin stores for the hardware buttons of one panel (`native.panels[]`). */
export interface AdminPanelButtons {
    buttonLeft?: AdminButtonFunction;
    buttonRight?: AdminButtonFunction;
    buttonLeftDouble?: AdminButtonDoubleFunction | null;
    buttonRightDouble?: AdminButtonDoubleFunction | null;
}

/**
 * Double press of one hardware button as the panel uses it: `action` runs after the state
 * `buttons.<side>Double` was written, `null` = only the state ("only datapoint" in the admin).
 */
export interface PanelDoubleButton {
    action: ConfigButtonFunction;
}

/** Double press of both hardware buttons, `null` = no double press - a press acts at once. */
export type PanelDoubleButtons = {
    left: PanelDoubleButton | null;
    right: PanelDoubleButton | null;
};

/** Result of {@link adminDoubleButtons}. */
export interface AdminDoubleButtonsResult {
    buttons: PanelDoubleButtons;
    /** Sides whose admin entry is not a valid double press - they get none. */
    invalid: ('left' | 'right')[];
}

/** Result of {@link applyAdminButtons}. */
export interface AdminButtonsResult {
    /** The buttons to use, `null` when neither side has an action. */
    buttons: PanelButtons | null;
    /** Sides whose admin configuration was rejected - their script value stayed in place. */
    invalid: ('left' | 'right')[];
}

/**
 * Puts the hardware button actions of the admin on top of the ones of the configuration script.
 *
 * A side configured in the admin wins over the script. A side the admin never touched (field
 * missing) keeps the script value, so a panel configured by a script behaves as before as long as
 * nobody opens the dialog. An admin entry that is not a valid action is dropped and reported in
 * `invalid` instead of silently replacing the script value.
 *
 * @param scriptButtons Buttons the configuration script produced (`panelConfig.buttons`).
 * @param admin Panel entry of the admin table, only its two button fields are read.
 * @returns The merged buttons and the sides whose admin entry was rejected.
 */
export function applyAdminButtons(
    scriptButtons: PanelButtons | null | undefined,
    admin: AdminPanelButtons | undefined,
): AdminButtonsResult {
    const invalid: ('left' | 'right')[] = [];
    if (!admin || (admin.buttonLeft === undefined && admin.buttonRight === undefined)) {
        return { buttons: scriptButtons ?? null, invalid };
    }
    const buttons: PanelButtons = {
        left: scriptButtons ? scriptButtons.left : null,
        right: scriptButtons ? scriptButtons.right : null,
    };
    const sides: ['left' | 'right', AdminButtonFunction | undefined][] = [
        ['left', admin.buttonLeft],
        ['right', admin.buttonRight],
    ];
    for (const [side, action] of sides) {
        if (action === undefined) {
            continue;
        }
        if (isButton(action)) {
            buttons[side] = action;
        } else {
            invalid.push(side);
        }
    }
    return { buttons, invalid };
}

/**
 * Reads the double press of the hardware buttons from the admin (`buttonLeftDouble`/`buttonRightDouble`).
 * The configuration script has no double press - missing or `null` means none. An entry that is neither
 * `stateOnly` nor a valid action of the single press is reported in `invalid` and counts as none.
 *
 * @param admin Panel entry of the admin table, only its two double press fields are read.
 * @returns The double press of both sides and the sides whose entry was rejected.
 */
export function adminDoubleButtons(admin: AdminPanelButtons | undefined): AdminDoubleButtonsResult {
    const buttons: PanelDoubleButtons = { left: null, right: null };
    const invalid: ('left' | 'right')[] = [];
    const sides: ['left' | 'right', unknown][] = [
        ['left', admin?.buttonLeftDouble],
        ['right', admin?.buttonRightDouble],
    ];
    for (const [side, entry] of sides) {
        if (entry === undefined || entry === null) {
            continue;
        }
        if (typeof entry === 'object' && 'mode' in entry && entry.mode === 'stateOnly') {
            buttons[side] = { action: null };
        } else if (isButton(entry)) {
            buttons[side] = { action: entry };
        } else {
            invalid.push(side);
        }
    }
    return { buttons, invalid };
}
