import type { BaseTriggeredPage } from '../classes/baseClassPage';
import { Page } from '../classes/Page';
import type { PageInterface } from '../classes/PageInterface';
import { Color } from '../const/Color';
import { genericStateObjects } from '../const/definition';
import { Icons } from '../const/icon_mapping';
import { getPayload, getPayloadRemoveTilde } from '../const/tools';
import {
    isKnobCodeTooLong,
    isKnobModel,
    KNOB_ALARM_MAX_DIGITS,
    knobAlarmTail,
    type KnobAlarmResult,
} from '../types/knob';
import type * as pages from '../types/pages';
import * as globals from '../types/function-and-const';
import type { IncomingEvent, nsPanelState } from '../types/types';

const PageAlarmMessageDefault: pages.PageAlarmMessage = {
    event: 'entityUpd',
    headline: 'Page Grid',
    intNameEntity: '',
    navigation: 'button~bSubPrev~~~~~button~bSubNext~~~~',
    button1: '',
    status1: '',
    button2: '',
    status2: '',
    button3: '',
    status3: '',
    button4: '',
    status4: '',
    icon: '',
    iconColor: '',
    numpad: 'disable',
    flashing: 'disable',
};
/** largest delay setTimeout accepts (32-bit signed int), adapter.setTimeout throws above it */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
/** the adapter timer functions the PIN lockout needs */
type PinLockTimers = {
    setTimeout: (cb: () => void, ms: number) => ioBroker.Timeout | undefined;
    clearTimeout: (timer: ioBroker.Timeout | undefined) => void;
};

/**
 * PIN lockout state: failed attempts, wait time and the running lockout timer.
 * A page without shared status owns one, a page with shared status (isGlobal) uses the
 * one of the controller, so all panels share counter, wait time and timer.
 */
export class PinLock {
    /** failed attempts since the last correct PIN, not limited */
    failCount: number = 0;
    /** wait time of the running lockout in seconds, as shown on the panel */
    lockSeconds: number = 0;
    /** time the running lockout ends (ms since epoch) */
    private lockedUntil: number = 0;
    private timeout: ioBroker.Timeout | undefined | null = null;

    /**
     * @param timers - adapter timer functions
     * @param onExpire - called after the lockout is lifted, to refresh the panels
     */
    constructor(
        private readonly timers: PinLockTimers,
        private readonly onExpire: () => void,
    ) {}

    /** @returns true while a lockout is running */
    get locked(): boolean {
        return !!this.timeout;
    }

    /** @returns whole seconds until the running lockout ends, at least 1; undefined without a lockout */
    get remainingSeconds(): number | undefined {
        if (!this.locked) {
            return undefined;
        }
        return Math.min(this.lockSeconds, Math.max(1, Math.ceil((this.lockedUntil - Date.now()) / 1000)));
    }

    /**
     * Count a failed PIN attempt and (re)start the lockout with 2^failCount seconds.
     * The timer duration is capped to the largest value setTimeout accepts (2^31-1 ms),
     * the counter itself is not limited.
     */
    fail(): void {
        this.clear();
        this.failCount++;
        const delayMs = Math.min(2 ** this.failCount * 1000, MAX_TIMEOUT_MS);
        this.lockSeconds = Math.floor(delayMs / 1000);
        this.lockedUntil = Date.now() + delayMs;
        this.timeout = this.timers.setTimeout(() => {
            // lift the lockout before the panels get the free numpad
            this.timeout = null;
            this.onExpire();
        }, delayMs);
    }

    /** correct PIN: reset the counter */
    reset(): void {
        this.failCount = 0;
    }

    /** stop a running lockout timer (unload) */
    clear(): void {
        if (this.timeout) {
            this.timers.clearTimeout(this.timeout);
            this.timeout = null;
        }
    }
}

/** icon color of the triggered states 4 and 5 */
const triggeredIconColor = String(Color.rgb_dec565({ r: 223, g: 76, b: 30 }));

/**
 * Index = number of the status state. 4 and 5 only come from outside: 4 triggered (panel locked),
 * 5 triggered but disarmable with the PIN like armed.
 */
const alarmStates: pages.AlarmStates[] = ['disarmed', 'armed', 'arming', 'pending', 'triggered', 'triggeredDisarmable'];

/**
 * @param val - number from the status state
 * @returns the alarm status of this index, undefined for anything but a whole number 0..5
 */
function alarmStatusOf(val: number): pages.AlarmStates | undefined {
    return Number.isInteger(val) && val >= 0 && val < alarmStates.length ? alarmStates[val] : undefined;
}

/**
 * Page implementation for alarm/unlock card behaviour.
 *
 * This class is responsible for managing the alarm card state machine
 * (armed / disarmed / arming / pending / triggered / triggeredDisarmable) and for building
 * the payload that will be sent to the panel. It also reacts to configured
 * data items (approved, pin, etc.) and handles button actions coming from
 * the touch panel.
 *
 * Note: The Page lifecycle follows the base Page class contract. Important
 * public methods that are invoked by the Page controller are documented below
 * (init, update, onButtonEvent).
 */
export class PageAlarm extends Page {
    private status: pages.AlarmStates = 'armed';
    private useStates = true;
    private alarmType: string = 'alarm';
    private pathToStates: string = '';
    items: pages.PageBase['items'];
    private approveId: string = '';
    private statusState: string = '';
    readonly isGlobal: boolean = false;
    private updatePanelTimeout: ioBroker.Timeout | undefined | null = null;
    /** last invalid status value that was already logged, so it is warned only once */
    private lastInvalidStatus: number | undefined = undefined;
    async setMode(m: pages.AlarmButtonEvents): Promise<void> {
        if (this.useStates) {
            await this.library.writedp(
                `${this.pathToStates}.mode`,
                m,
                genericStateObjects.panel.panels.alarm.cardAlarm.mode,
            );
        }
    }

    /**
     * Get the current alarm status.
     *
     * Reads the persisted status from the configured states (if state
     * management is enabled) and maps numeric indices to the corresponding
     * AlarmStates value.
     *
     * @returns Promise resolving to the current alarm status
     */
    async getStatus(): Promise<pages.AlarmStates> {
        if (this.useStates) {
            const state = this.library.readdb(`${this.pathToStates}.status`);
            if (state) {
                if (typeof state.val === 'number') {
                    this.status = this.statusFromValue(
                        state.val,
                        `${this.adapter.namespace}.${this.pathToStates}.status`,
                    );
                }
            }
        }
        return this.status;
    }

    /**
     * Map a number of the status state to the alarm status. Invalid values (not a whole number 0..5)
     * become 'disarmed' with a warning - once per new invalid value. The state itself is not changed.
     *
     * @param val - number from the status state
     * @param id - id of the status state, for the warning
     * @returns the alarm status
     */
    private statusFromValue(val: number, id: string): pages.AlarmStates {
        const status = alarmStatusOf(val);
        if (status !== undefined) {
            this.lastInvalidStatus = undefined;
            return status;
        }
        if (!Object.is(this.lastInvalidStatus, val)) {
            this.lastInvalidStatus = val;
            this.log.warn(`alarm page ${this.name}: invalid status ${val} in ${id}, using 0 (disarmed)`);
        }
        return 'disarmed';
    }

    /**
     * Set the current alarm status and persist it when using states.
     *
     * @param value - new alarm status to set
     * @param persist - false: do not write the status state (e.g. it holds an invalid value that is only read as disarmed)
     * @returns Promise that resolves when the status has been persisted
     */
    private async setStatus(value: pages.AlarmStates, persist = true): Promise<void> {
        this.status = value;
        if (this.useStates && persist) {
            await this.library.writedp(
                `${this.pathToStates}.status`,
                alarmStates.indexOf(this.status),
                genericStateObjects.panel.panels.alarm.cardAlarm.status,
            );
        }
        if (this.isGlobal) {
            await this.basePanel.controller.setGlobalAlarmStatus(this.name, this.status);
        }
    }
    public async setStatusGlobal(value: pages.AlarmStates): Promise<void> {
        this.status = value;
        this.delayUpdate();
    }
    private pin: string = '0';
    /** own PIN lockout of a page without shared status */
    private localPinLock: PinLock | undefined;
    /** panel model `knob`: result of the last input, until an `entityUpd` took it along */
    private inputResult: KnobAlarmResult | undefined;

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        if (options.config && options.config.card == 'cardAlarm') {
            this.config = options.config;
        }
        const data = this.config?.data as pages.cardAlarmDataItemOptions['data'];
        this.pathToStates = this.library.cleandp(`panels.${this.basePanel.name}.alarm.${this.name}`, false, false);
        if (data?.global?.type === 'const' && !!data.global.constVal) {
            this.isGlobal = true;
            this.pathToStates = this.library.cleandp(`alarm.${this.name}`, false, false);
        }
        this.minUpdateInterval = 1000;
        this.neverDeactivateTrigger = true;
        this.approveId = this.library.cleandp(`${this.pathToStates}.approve`, false, false);
        this.statusState = this.library.cleandp(`${this.pathToStates}.status`, false, false);
    }

    /**
     * Initialize the alarm page.
     *
     * This method prepares dataitems, default channels and initial runtime
     * values (pin, alarmType, status). It is called during the Page
     * initialization sequence and may perform asynchronous calls to the
     * StatesController and adapter library.
     *
     * @returns Promise that resolves when initialization is complete
     */
    async init(): Promise<void> {
        const config = structuredClone(this.config);
        if (!(config?.card === 'cardAlarm' && config.data)) {
            throw new Error('PageAlarm: invalid configuration');
        }
        await this.library.writedp(this.approveId, false, genericStateObjects.panel.panels.alarm.cardAlarm.approve);
        await this.library.writedp(
            `panels.${this.basePanel.name}.alarm`,
            undefined,
            genericStateObjects.panel.panels.alarm._channel,
        );
        await this.library.writedp(`alarm`, undefined, genericStateObjects.panel.panels.alarm._channel);
        await this.library.writedp(
            `${this.pathToStates}`,
            undefined,
            genericStateObjects.panel.panels.alarm.cardAlarm._channel,
        );
        // The status object must exist before the data items are created, otherwise the triggered
        // status data item finds no object and is dropped on the first start of a new page.
        // No value here: an existing status is kept and read by getStatus() below.
        await this.library.writedp(
            this.statusState,
            undefined,
            genericStateObjects.panel.panels.alarm.cardAlarm.status,
        );

        config.data.approveState = {
            type: 'triggered',
            dp: `${this.adapter.namespace}.${this.approveId}`,
        };
        config.data.statusState = {
            type: 'triggered',
            dp: `${this.adapter.namespace}.${this.statusState}`,
        };
        // search states for mode auto
        const tempConfig: Partial<pages.cardAlarmDataItemOptions> =
            this.enums || this.dpInit
                ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, undefined, this.enums)
                : config;
        // create Dataitems
        //this.log.debug(JSON.stringify(tempConfig));
        const tempItem: Partial<pages.cardAlarmDataItems> = await this.basePanel.statesControler.createDataItems(
            tempConfig,
            this,
        );
        this.items = tempItem as pages.cardAlarmDataItems;
        // set card because we lose it
        this.items.card = 'cardAlarm';

        await super.init();
        this.useStates = true;
        this.alarmType = (this.items?.data?.alarmType && (await this.items.data.alarmType.getString())) ?? 'alarm';
        if (this.alarmType === 'alarm') {
            const status = await this.getStatus();
            if (status === 'pending') {
                await this.setStatus('armed');
            } else if (status === 'arming') {
                await this.setStatus('disarmed');
            } else {
                await this.setStatus(this.status);
            }

            await this.library.writedp(
                `${this.pathToStates}.mode`,
                '',
                genericStateObjects.panel.panels.alarm.cardAlarm.mode,
            );
        } else {
            await this.setStatus('armed');
        }
        this.pin =
            (this.items && this.items.data && this.items.data.pin && (await this.items.data.pin.getString())) ?? '';
        if (this.pin == '-1') {
            this.pin = this.adapter.config.pw1 ? this.adapter.config.pw1 : '';
        }
        if (this.isKnob && isKnobCodeTooLong(this.neededPin)) {
            this.log.warn(
                `alarm page ${this.name}: the PIN has more than ${KNOB_ALARM_MAX_DIGITS} digits and cannot be entered on a NSKnob`,
            );
        }
    }

    /**
     * Build the current message payload and send it to the panel.
     *
     * The message is assembled from the configured dataitems and the
     * internal alarm status. If the page is not visible or incorrectly
     * configured the update is skipped.
     *
     * @returns Promise that resolves after the message was sent (or skipped)
     */
    public async update(): Promise<void> {
        if (!this.visibility || this.unload || this.adapter.unload) {
            return;
        }
        await super.update();
        const message: Partial<pages.PageAlarmMessage> = {};
        const items = this.items;
        if (!items || items.card !== 'cardAlarm') {
            return;
        }
        const data = items.data;
        await this.getStatus();
        message.intNameEntity = this.id;
        message.headline = (data.headline && (await data.headline.getTranslatedString())) ?? this.name;
        message.navigation = this.getNavigation();
        // read together with the status and the lockout the message is built from
        const knobFields = this.takeKnobFields();
        if (this.alarmType === 'alarm') {
            if (this.pinLock.locked) {
                message.button1 = `${this.library.getTranslation('locked_for')}`;
                message.status1 = '';
                message.button2 = ` ${this.pinLock.lockSeconds} s`;
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon('key-alert-outline'); //icon*~*
                message.iconColor = String(Color.rgb_dec565({ r: 255, g: 0, b: 0 })); //iconcolor*~*
                message.numpad = 'disable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            } else if (this.status === 'armed' || this.status === 'triggeredDisarmable') {
                const triggered = this.status === 'triggeredDisarmable';
                message.button1 = (data.button5 && (await data.button5.getTranslatedString())) ?? '';
                message.status1 = message.button1 ? 'D1' : '';
                message.button2 = (data.button6 && (await data.button6.getTranslatedString())) ?? '';
                message.status2 = message.button2 ? 'D2' : '';
                message.button3 = (data.button7 && (await data.button7.getTranslatedString())) ?? '';
                message.status3 = message.button3 ? 'D3' : '';
                message.button4 = (data.button8 && (await data.button8.getTranslatedString())) ?? '';
                message.status4 = message.button4 ? 'D4' : '';
                // triggered but disarmable: buttons of armed, icon and flashing of triggered
                message.icon = Icons.GetIcon(triggered ? 'bell-ring' : 'shield-home'); //icon*~*
                message.iconColor = triggered ? triggeredIconColor : '63488'; //iconcolor*~*
                message.numpad = 'enable'; //numpadStatus*~*
                message.flashing = triggered ? 'enable' : 'disable'; //flashing*
            } else if (this.status === 'disarmed') {
                //const entity1 = await getValueEntryNumber(data.entity1);
                message.button1 = (data.button1 && (await data.button1.getTranslatedString())) ?? '';
                message.status1 = message.button1 ? 'A1' : '';
                message.button2 = (data.button2 && (await data.button2.getTranslatedString())) ?? '';
                message.status2 = message.button2 ? 'A2' : '';
                message.button3 = (data.button3 && (await data.button3.getTranslatedString())) ?? '';
                message.status3 = message.button3 ? 'A3' : '';
                message.button4 = (data.button4 && (await data.button4.getTranslatedString())) ?? '';
                message.status4 = message.button4 ? 'A4' : '';
                message.icon = Icons.GetIcon('shield-off'); //icon*~*
                message.iconColor = String(Color.rgb_dec565(Color.Green)); //iconcolor*~*
                message.numpad = 'enable'; //numpadStatus*~*
                message.flashing = 'disable'; //flashing*
            } else if (this.status == 'arming' || this.status == 'pending') {
                message.button1 = this.library.getTranslation(this.status);
                message.status1 = '';
                message.button2 = '';
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon(this.status == 'arming' ? 'shield' : 'shield-off'); //icon*~*
                message.iconColor = String(Color.rgb_dec565({ r: 243, g: 179, b: 0 })); //iconcolor*~*
                message.numpad = 'disable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            } else {
                message.button1 = this.library.getTranslation(this.status);
                message.status1 = '';
                message.button2 = '';
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon('bell-ring'); //icon*~*
                message.iconColor = triggeredIconColor; //iconcolor*~*
                message.numpad = 'enable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            }
        } else if (this.alarmType === 'unlock') {
            if (this.pinLock.locked) {
                message.button1 = `${this.library.getTranslation('locked_for')}`;
                message.status1 = '';
                message.button2 = ` ${this.pinLock.lockSeconds} s`;
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon('key-alert-outline'); //icon*~*
                message.iconColor = String(Color.rgb_dec565({ r: 255, g: 0, b: 0 })); //iconcolor*~*
                message.numpad = 'disable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            } else if (this.status == 'triggered' || this.status == 'triggeredDisarmable') {
                message.button1 = this.library.getTranslation('locked');
                message.status1 = '';
                message.button2 = '';
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon('lock-off'); //icon*~*
                message.iconColor = String(Color.rgb_dec565({ r: 255, g: 0, b: 0 })); //iconcolor*~*
                message.numpad = 'disable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            } else {
                message.button1 = this.library.getTranslation('unlock');
                message.status1 = 'U1';
                message.button2 = '';
                message.status2 = '';
                message.button3 = '';
                message.status3 = '';
                message.button4 = '';
                message.status4 = '';
                message.icon = Icons.GetIcon('lock-remove'); //icon*~*
                message.iconColor = String(Color.rgb_dec565({ r: 223, g: 76, b: 30 })); //iconcolor*~*
                message.numpad = 'enable'; //numpadStatus*~*
                message.flashing = 'enable'; //flashing*
            }
        }
        //message.icon = await getIconEntryValue(data.icon, true, 'shield-home');
        //message.iconColor = await getIconEntryColor(data.icon, true, '');
        //message.numpad = 'enable';
        //message.flashing = 'enable';

        this.sendToPanel(this.getMessage(message, knobFields), false);
    }

    /** @returns true if the page is shown on a NSKnob */
    private get isKnob(): boolean {
        return isKnobModel(this.basePanel.info?.nspanel?.model);
    }

    /**
     * The PIN an input needs, empty = none. On a knob `0` is no PIN: the admin stores it for a new page and for a field
     * that was cleared. Every other model asks for the 0.
     */
    private get neededPin(): string {
        return this.isKnob && this.pin === '0' ? '' : this.pin;
    }

    /**
     * The fields only a knob gets behind the message of the NSPanel. The result of the last input is taken: the next
     * message has none any more.
     *
     * @returns the fields 27 to 32, empty for every other panel model
     */
    private takeKnobFields(): string[] {
        if (!this.isKnob) {
            return [];
        }
        const result = this.inputResult;
        this.inputResult = undefined;
        return knobAlarmTail(this.pinLock.remainingSeconds, !!this.neededPin, result);
    }

    /**
     * Another page is shown or this one is shown anew: a result nobody saw is out of date (a door that leads to another
     * page).
     *
     * @param val - true if the page becomes visible
     */
    protected async onVisibilityChange(val: boolean): Promise<void> {
        this.inputResult = undefined;
        await super.onVisibilityChange(val);
    }

    private getMessage(message: Partial<pages.PageAlarmMessage>, knobFields: readonly string[] = []): string {
        let result: pages.PageAlarmMessage = PageAlarmMessageDefault;
        result = { ...result, ...message };
        return getPayload(
            getPayloadRemoveTilde('entityUpd', this.shortHeadline(result.headline)),
            result.navigation,
            getPayloadRemoveTilde(
                result.intNameEntity,
                result.button1,
                result.status1,
                result.button2,
                result.status2,
                result.button3,
                result.status3,
                result.button4,
                result.status4,
                result.icon,
                result.iconColor,
                result.numpad,
                result.flashing,
            ),
            ...knobFields,
        );
    }

    async onStateChange(
        id: string,
        _state: {
            old: nsPanelState;
            new: nsPanelState;
        },
    ): Promise<void> {
        if (this.unload || this.adapter.unload) {
            return;
        }
        if (id && !_state.new.ack && this.items?.card === 'cardAlarm') {
            if (id === this.items?.data?.approveState?.options?.dp) {
                const approved = this.items.data && (await this.items.data.approved?.getBoolean());
                if (approved) {
                    if (this.updatePanelTimeout) {
                        this.adapter.clearTimeout(this.updatePanelTimeout);
                        this.updatePanelTimeout = null;
                    }
                    await this.getStatus();
                    const val = _state.new.val;
                    if (val) {
                        if (this.status === 'pending') {
                            await this.setStatus('disarmed');
                        } else if (this.status === 'arming') {
                            await this.setStatus('armed');
                        }
                    } else {
                        if (this.status === 'pending') {
                            await this.setStatus('armed');
                        } else if (this.status === 'arming') {
                            await this.setStatus('disarmed');
                        }
                    }
                    await this.adapter.setForeignStateAsync(id, !!val, true);
                    if (this.unload || this.adapter.unload) {
                        return;
                    }

                    this.delayUpdate();
                }
            }
            if (id === this.items?.data?.statusState?.options?.dp && typeof _state.new.val === 'number') {
                if (this.updatePanelTimeout) {
                    this.adapter.clearTimeout(this.updatePanelTimeout);
                    this.updatePanelTimeout = null;
                }
                const valid = alarmStatusOf(_state.new.val) !== undefined;
                await this.setStatus(this.statusFromValue(_state.new.val, id), valid);
                if (this.unload || this.adapter.unload) {
                    return;
                }
                this.delayUpdate();
            }
        }
    }

    protected async onStateTrigger(_dp: string, _from: BaseTriggeredPage): Promise<void> {
        // ignore
    }
    /**
     * Handle a button event coming from the panel.
     *
     * The incoming event contains the action code (A1/A2/A3/A4/D1/U1/...) and
     * an optional value (for example a numeric PIN). This method validates
     * the PIN (when configured), updates the internal status machine and
     * triggers the configured mode/state writes.
     *
     * @param _event - event payload from the touch panel
     * @returns Promise that resolves after the event has been handled
     */
    async onButtonEvent(_event: IncomingEvent): Promise<void> {
        if (this.unload || this.adapter.unload) {
            return;
        }
        const button = _event.action;
        const value = _event.opt;
        if (!this.items || this.items.card !== 'cardAlarm') {
            return;
        }
        const approved = this.items.data && (await this.items.data.approved?.getBoolean());

        if (globals.isAlarmButtonEvent(button)) {
            await this.getStatus();
            // 5 (triggeredDisarmable) only allows disarming on an alarm page, an unlock page stays locked like 4
            if (this.status === 'triggered' || (this.status === 'triggeredDisarmable' && this.alarmType !== 'alarm')) {
                return;
            }

            /*if (this.pin === 0) {
                this.log.warn(`Pin is missing`);
                return;
            }*/
            // during a running lockout every PIN attempt is rejected without checking the PIN - also the correct one
            const pinLock = this.pinLock;
            const pin = this.neededPin;
            if (pin && pinLock.locked) {
                pinLock.fail();
                this.inputResult = 'fail';
                this.log.warn(
                    `PIN attempt during lockout rejected. try ${pinLock.failCount}! Delay next attempt by ${pinLock.lockSeconds} seconds`,
                );
                await this.updatePinLockPages();
                return;
            }
            if (pin && pin != value) {
                pinLock.fail();
                this.inputResult = 'fail';
                this.log.warn(
                    `Wrong pin entered. try ${pinLock.failCount}! Delay next attempt by ${pinLock.lockSeconds} seconds`,
                );
                await this.updatePinLockPages();
                return;
            }
            pinLock.reset();
            this.inputResult = 'ok';
            this.log.debug(`Alarm event ${button}`);
            switch (button) {
                case 'A1':
                case 'A2':
                case 'A3':
                case 'A4': {
                    if (this.status === 'disarmed' && approved) {
                        await this.setStatus('arming');
                        await this.setMode(button);
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.delayUpdate();
                    } else if (this.status === 'arming') {
                        // nothing to do
                    } else if (!approved) {
                        await this.setStatus('armed');
                        await this.setMode(button);
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.delayUpdate();
                    }
                    break;
                }
                case 'D1':
                case 'D2':
                case 'D3':
                case 'D4': {
                    if ((this.status === 'armed' || this.status === 'triggeredDisarmable') && approved) {
                        await this.setStatus('pending');
                        await this.setMode(button);
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.delayUpdate();
                    } else if (this.status === 'pending') {
                        // nothing to do
                    } else if (!approved) {
                        await this.setStatus('disarmed');
                        await this.setMode(button);
                        if (this.unload || this.adapter.unload) {
                            return;
                        }
                        this.delayUpdate();
                    }

                    break;
                }
                case 'U1': {
                    const entry = this.items;
                    const item = entry.data;
                    const value: any = (item.setNavi && (await item.setNavi.getString())) ?? null;
                    if (value !== null) {
                        await this.basePanel.navigation.setTargetPageByName(value);
                        break;
                    }
                    await this.setStatus('disarmed');
                    await this.setStatus('armed');
                    break;
                }
            }
            // a knob waits for the result, also where nothing changes on the page (a door without a target)
            if (this.isKnob && this.visibility && this.inputResult && !this.updatePanelTimeout) {
                this.delayUpdate();
            }
        }
        //if (event.page && event.id && this.pageItems) {
        //    this.pageItems[event.id as any].setPopupAction(event.action, event.opt);
        //}
    }

    /**
     * PIN lockout of this page: shared by all panels for a page with shared status, otherwise its own.
     *
     * @returns the lockout state to use
     */
    private get pinLock(): PinLock {
        if (this.isGlobal) {
            return this.basePanel.controller.getGlobalPinLock(this.name);
        }
        if (!this.localPinLock) {
            this.localPinLock = new PinLock(this.adapter, () => void this.update());
        }
        return this.localPinLock;
    }

    /**
     * Show the changed lockout: on all panels for a page with shared status, otherwise this page.
     *
     * @returns Promise that resolves after the update
     */
    private async updatePinLockPages(): Promise<void> {
        if (this.isGlobal) {
            await this.basePanel.controller.updateGlobalAlarmPages(this.name);
        } else {
            await this.update();
        }
    }

    delayUpdate(): void {
        if (this.updatePanelTimeout) {
            this.adapter.clearTimeout(this.updatePanelTimeout);
            this.updatePanelTimeout = null;
        }
        if (this.unload || this.adapter.unload) {
            return;
        }
        this.updatePanelTimeout = this.adapter.setTimeout(
            () => {
                this.updatePanelTimeout = null;
                void this.update();
            },
            50 + Math.ceil(Math.random() * 50),
        );
    }
    async delete(): Promise<void> {
        if (this.updatePanelTimeout) {
            this.adapter.clearTimeout(this.updatePanelTimeout);
            this.updatePanelTimeout = null;
        }
        // the shared lockout of a page with shared status belongs to the controller
        this.localPinLock?.clear();
        await super.delete();
    }
}
