import { Color } from '../const/Color';
import { BaseClass } from './library';
import type { StatesControler } from './states-controller';
import type { BaseTriggeredPage } from '../classes/baseClassPage';
import type { NSPanel } from '../types/NSPanel';
import { isIconColorScaleElement } from '../types/function-and-const';
import {
    matchesStatesToken,
    resolveStatesText,
    resolveStatesToken,
    statesList,
    type CommonStatesValue,
} from '../const/common-states';
import { hasIconExpression, resolvePanelIcons } from '../const/panel-icon-text';

/**
 * Datapoints whose common.states went missing while a token had to be written - warned once per id and adapter run.
 */
const statesMissingWarned = new Set<string>();

/**
 * @param states common.states of a datapoint
 * @returns true for a list with at least one entry (array, object or the old string form)
 */
function hasStatesValue(states: unknown): boolean {
    if (Array.isArray(states)) {
        return states.length > 0;
    }
    if (typeof states === 'string') {
        return states !== '';
    }
    return !!states && typeof states === 'object' && Object.keys(states).length > 0;
}

/**
 * Fields of common that show something on the panel. They follow a changed object at runtime, everything else
 * (role, type, write, ...) stays as it was checked when the data item was created.
 */
export const DISPLAY_COMMON_KEYS = ['states', 'unit', 'min', 'max', 'step', 'name'] as const;

/**
 * States of a panel under `<namespace>.panels.<panel>.cmd.` that a data item of the same panel uses through the
 * internal state `<panel>/cmd/<name>` - the adapter does not subscribe its own states, the internal state shows and
 * switches the relays / restarts Tasmota.
 */
export const PANEL_CMD_FORWARD = ['power1', 'power2', 'TasmotaRestart'] as const;

type DataItemsOptionsInternal = Extract<NSPanel.DataItemsOptions, { type: 'internal' }>;

/**
 * @param v candidate
 * @returns true if v is one of {@link PANEL_CMD_FORWARD}
 */
function isPanelCmdForward(v: string): v is (typeof PANEL_CMD_FORWARD)[number] {
    return PANEL_CMD_FORWARD.some(cmd => cmd === v);
}

export class Dataitem extends BaseClass {
    #compiledReadFn?: (
        val: unknown,
        Color: Color,
        language: string,
        lc: unknown,
        options: unknown,
    ) => NSPanel.StateValue;
    #compiledWriteFn?: (val: unknown, Color: Color) => ioBroker.StateValue;
    options: NSPanel.DataItemsOptions;
    //private obj: ioBroker.Object | null | undefined;
    stateDB: StatesControler;
    type: ioBroker.CommonType | undefined = undefined;
    parent: BaseTriggeredPage;
    /** common as checked in isValidAndInit - the structure fields of {@link common} come from here */
    #frozenCommon: Partial<ioBroker.StateCommon> = {};
    /** last common of the datapoint the states controller handed out, source of the display fields */
    #liveCommon: Partial<ioBroker.StateCommon> | undefined;
    /** frozen structure plus live display fields, rebuilt when the states controller has a new common */
    #mergedCommon: Partial<ioBroker.StateCommon> | undefined;
    /** a token of `commonStates` could not be resolved when writing - warned once */
    #tokenWarned = false;
    private _writeable: boolean = false;
    /**
     * The constant was a theme placeholder (`default.color.from.start.<name>`) - a standard colour, not one the user
     * set. The placeholder itself is replaced by the theme colour in the constructor.
     */
    readonly isThemeDefault: boolean;
    /**
     * Call isValidAndInit() after constructor and check return value - if false, this object is not configured correctly.
     *
     * @param adapter this of adapter
     * @param options {NSPanel.DataItemsOptions}
     * @param parent {BaseTriggeredPage}
     * @param db {StatesControler}
     */
    constructor(adapter: any, options: NSPanel.DataItemsOptions, parent: BaseTriggeredPage, db: StatesControler) {
        super(adapter, options.name || '');
        this.options = options;
        this.stateDB = db;
        this.parent = parent;
        this.isThemeDefault = Color.isThemePlaceholder(options.type === 'const' ? options.constVal : undefined);
        switch (this.options.type) {
            case 'const': {
                if (this.options.constVal === '///timeString') {
                    this.options = {
                        type: 'internal',
                        dp: '///timeString',
                    };
                } else if (typeof this.options.constVal === 'string' && hasIconExpression(this.options.constVal)) {
                    // `${icon:<name>}` in a fixed text: replaced once here, never at runtime
                    this.options.constVal = resolvePanelIcons(this.options.constVal);
                }
                break;
            }
            case 'state':
            case 'triggered': {
                const forwarded = this.forwardPanelCmd(this.options);
                if (forwarded) {
                    this.options = forwarded;
                }
                break;
            }
        }
        switch (this.options.type) {
            case 'const':
                this.options.constVal = Color.getColorFromDefaultOrReturn(this.options.constVal);
                this.setTypeFromValue(this.options.constVal);
                break;
            case 'state':
            case 'triggered':
                this.type = this.options.forceType ? this.options.forceType : undefined;
                // all work is done in isValidAndInit
                break;
            case 'internalState':
            case 'internal': {
                if (!this.options.dp.startsWith('///')) {
                    this.options.dp = `${this.parent.basePanel.name}/${this.options.dp}`;
                }
                this.type = undefined;
            }
        }
    }
    /**
     * A state of this panel from {@link PANEL_CMD_FORWARD} becomes the internal state `cmd/<name>` - states of
     * other panels stay as they are.
     *
     * @param options state or triggered options
     * @returns the internal options or null if the state is not forwarded
     */
    private forwardPanelCmd(
        options: Extract<NSPanel.DataItemsOptions, { type: 'state' | 'triggered' }>,
    ): DataItemsOptionsInternal | null {
        const panelName: unknown = this.parent?.basePanel?.name;
        if (typeof panelName !== 'string' || !panelName || typeof options.dp !== 'string') {
            return null;
        }
        const prefix = `${this.adapter.namespace}.panels.${panelName}.cmd.`;
        if (!options.dp.startsWith(prefix)) {
            return null;
        }
        const cmd = options.dp.slice(prefix.length);
        if (!isPanelCmdForward(cmd)) {
            return null;
        }
        const result: DataItemsOptionsInternal = { type: 'internal', dp: `cmd/${cmd}` };
        if (options.name !== undefined) {
            result.name = options.name;
        }
        if (options.scale !== undefined) {
            result.scale = options.scale;
        }
        if (options.constants !== undefined) {
            result.constants = options.constants;
        }
        if (options.read !== undefined) {
            result.read = options.read;
        }
        if (options.write !== undefined) {
            result.write = options.write;
        }
        if (options.type === 'triggered' && options.change !== undefined) {
            result.change = options.change;
        }
        return result;
    }
    /**
     * Creates a Dataitem and initialises it in one step.
     * Returns `null` when the configuration is invalid or initialisation fails.
     * Cleans up (marks the instance as unloaded) on failure so that the trigger
     * housekeeping in StatesController's deletePageLoop can reclaim any resources.
     *
     * @param adapter this of adapter
     * @param options {NSPanel.DataItemsOptions}
     * @param parent {BaseTriggeredPage}
     * @param db {StatesControler}
     * @returns initialised Dataitem or null
     */
    static async create(
        adapter: any,
        options: NSPanel.DataItemsOptions,
        parent: BaseTriggeredPage,
        db: StatesControler,
    ): Promise<Dataitem | null> {
        const item = new Dataitem(adapter, options, parent, db);
        if (await item.isValidAndInit()) {
            return item;
        }
        await item.delete();
        return null;
    }

    public get writeable(): boolean {
        return this._writeable;
    }
    public set writeable(b: false) {
        this._writeable = b;
        // a copy: internal data items share their common with the states controller
        this.#frozenCommon = { ...this.#frozenCommon, write: b };
        this.#mergedCommon = undefined;
    }

    /**
     * common of the datapoint. Structure fields (role, type, write, ...) stay as they were checked in
     * isValidAndInit, the display fields ({@link DISPLAY_COMMON_KEYS}) follow the current object, which the states
     * controller keeps up to date.
     *
     * @returns the common - do not change it
     */
    get common(): Partial<ioBroker.StateCommon> {
        if (
            (this.options.type === 'state' || this.options.type === 'triggered') &&
            this.options.dp &&
            typeof this.stateDB?.getLiveCommon === 'function'
        ) {
            const live = this.stateDB.getLiveCommon(this.options.dp);
            if (live && live !== this.#liveCommon) {
                this.#liveCommon = live;
                this.#mergedCommon = undefined;
            }
        }
        if (!this.#liveCommon) {
            return this.#frozenCommon;
        }
        if (!this.#mergedCommon) {
            const merged: Partial<ioBroker.StateCommon> = { ...this.#frozenCommon };
            for (const key of DISPLAY_COMMON_KEYS) {
                if (this.#liveCommon[key] !== undefined) {
                    Object.assign(merged, { [key]: this.#liveCommon[key] });
                } else {
                    delete merged[key];
                }
            }
            this.#mergedCommon = merged;
        }
        return this.#mergedCommon;
    }
    set common(common: Partial<ioBroker.StateCommon>) {
        this.#frozenCommon = common;
        this.#liveCommon = undefined;
        this.#mergedCommon = undefined;
    }
    /**
     * Init and check dp is valid
     *
     * @returns if false value is not valid
     */
    async isValidAndInit(): Promise<boolean> {
        switch (this.options.type) {
            case 'const':
                return !(this.options.constVal === undefined || this.options.constVal === null);
            case 'state':
            case 'internal':
            case 'internalState':
            case 'triggered': {
                if (!this.options.dp) {
                    return false;
                }
                this.options.dp = this.options.dp.replace(
                    '${this.namespace}',
                    `${this.adapter.namespace}.panels.${this.parent.basePanel.name}`,
                );
                const obj = await this.stateDB.getObjectAsync(this.options.dp);
                if (!obj || obj.type != 'state' || !obj.common) {
                    this.log.warn(`801: ${this.options.dp} has a invalid state object!`);
                    return false;
                }
                this.type = this.type || obj.common.type;
                this.options.role = obj.common.role;
                this._writeable = !!obj.common.write;
                // a copy for states: the cached object can be replaced or changed later, the structure stays frozen.
                // Internal states keep the reference, nobody changes them from outside.
                this.common =
                    this.options.type === 'state' || this.options.type === 'triggered' ? { ...obj.common } : obj.common;
                if (this.options.type == 'triggered') {
                    await this.stateDB.setTrigger(this.options.dp, this.parent, false, undefined, this.options.change);
                } else if (this.options.type == 'internal') {
                    await this.stateDB.setTrigger(this.options.dp, this.parent, true, undefined, this.options.change);
                } else if (this.options.type == 'internalState') {
                    await this.stateDB.setTrigger(this.options.dp, this.parent, true, false);
                }
                try {
                    await this.stateDB.getState(this.options.dp);
                    return true;
                } catch (e: any) {
                    this.log.error(`Error 1001: ${typeof e === 'string' ? e.replaceAll('Error: ', '') : e}`);
                    return false;
                }
            }
        }
        return false;
    }
    private async getRawState(): Promise<NSPanel.State | null> {
        try {
            switch (this.options.type) {
                case 'const':
                    return { val: this.options.constVal, ack: true, ts: Date.now(), lc: Date.now(), from: '' };
                case 'state':
                case 'triggered':
                    if (!this.options.dp) {
                        throw new Error(`Error 1002 type is ${this.options.type} but dp is undefined`);
                    }
                    return await this.stateDB.getState(this.options.dp);
                case 'internalState':
                case 'internal': {
                    return await this.stateDB.getState(this.options.dp);
                }
            }
        } catch (e: any) {
            this.log.error(`Error 1003: ${e.replaceAll('Error: ', '')}`);
        }
        return null;
    }

    trueType(): ioBroker.CommonType | undefined {
        return 'dp' in this.options ? (this.stateDB.getType(this.options.dp) ?? this.type) : this.type;
    }

    async getCommonStates(): Promise<Record<string, string> | null> {
        return 'dp' in this.options ? this.stateDB.getCommonStates(this.options.dp) : null;
    }

    /**
     * @returns the option commonStates of a state or triggered data item
     */
    private getCommonStatesOption(): NSPanel.DataItemCommonStates | undefined {
        return this.options.type === 'state' || this.options.type === 'triggered'
            ? this.options.commonStates
            : undefined;
    }

    /**
     * The list a token of the option commonStates is resolved against: the current common.states of the datapoint.
     * The default list only stands in for a datapoint that had no list of its own when the page was built - a
     * foreign datapoint whose list is gone (null, empty) since then gets none: guessing with the default list would
     * write a wrong value into the foreign device.
     *
     * @param option the token option
     * @param option.defaultStates used when the datapoint has no common.states
     * @returns the list, or undefined when the list of the datapoint is gone
     */
    private tokenStates(option: { defaultStates?: string[] }): CommonStatesValue | readonly string[] | undefined {
        const live = this.common.states;
        if (hasStatesValue(live)) {
            return live;
        }
        return hasStatesValue(this.#frozenCommon.states) ? undefined : option.defaultStates;
    }

    /**
     * The value a token of the option commonStates stands for in the current common.states.
     *
     * @param option the token option
     * @param option.token the token, e.g. 'COOL'
     * @param option.defaultStates used when the datapoint had no common.states from the start
     * @returns the value or undefined if the token is unknown or the list of the datapoint is gone
     */
    private resolveToken(option: { token: string; defaultStates?: string[] }): string | number | undefined {
        const states = this.tokenStates(option);
        return states === undefined ? undefined : resolveStatesToken(option.token, states, this.#frozenCommon.type);
    }

    /**
     * Applies the option commonStates to a raw value (before `read`).
     *
     * @param option the option
     * @param val the raw value
     * @returns the resolved value
     */
    private applyCommonStates(
        option: NSPanel.DataItemCommonStates,
        val: NSPanel.StateValue | undefined,
    ): NSPanel.StateValue | undefined {
        switch (option.mode) {
            case 'text':
                // undefined for an unknown value without keepValue - as the generated `return <states>[val]` did
                return resolveStatesText(this.common.states || option.defaultStates, val, !!option.keepValue);
            case 'list':
                return statesList(this.common.states, option.part);
            case 'token': {
                const resolved = this.resolveToken(option);
                return resolved !== undefined && matchesStatesToken(val, resolved);
            }
        }
        return val;
    }

    async getState(): Promise<NSPanel.State | null> {
        const commonStates = this.getCommonStatesOption();
        let state =
            commonStates?.mode === 'list'
                ? // only common.states counts, the value of the state is not needed
                  { val: null, ack: true, ts: Date.now(), lc: Date.now(), from: '' }
                : await this.getRawState();
        if (state) {
            // a copy protects the cache: commonStates and read replace val - an object or array also gets its own
            // copy, a read function might change it in place
            state = { ...state };
            if (typeof state.val === 'object' && state.val !== null) {
                state.val = structuredClone(state.val);
            }
            if (commonStates) {
                // may be undefined like the result of a read script
                state.val = this.applyCommonStates(commonStates, state.val);
            }
            if (this.options.type !== 'const' && this.options.read) {
                try {
                    if (typeof this.options.read === 'string') {
                        // compile once and cache
                        if (!this.#compiledReadFn) {
                            this.#compiledReadFn = new Function(
                                'val',
                                'Color',
                                'language',
                                'lc',
                                'options',
                                this.options.read,
                            ) as any;
                        }
                        state.val = this.#compiledReadFn!(
                            state.val,
                            Color,
                            this.adapter.language ? this.adapter.language : 'en',
                            state.lc,
                            this.options.constants,
                        );
                    } else {
                        state.val = this.options.read(state.val);
                    }
                } catch (e) {
                    this.log.error(
                        `Read for dp: ${this.options.dp} is invalid! read: ${String(this.options.read)} Error: ${String(e)}`,
                    );
                }
            }
        }
        return state;
    }

    async getObject(): Promise<object | null> {
        const state = await this.getState();
        if (state?.val != null) {
            if (typeof state.val === 'string') {
                try {
                    const value = JSON.parse(state.val);
                    return value;
                } catch {
                    let value = state.val;
                    if (typeof value === 'string') {
                        value = value.trim();
                        if (value.startsWith('#')) {
                            const v = Color.ConvertWithColordtoRgb(value);
                            if (Color.isRGB(v)) {
                                return v;
                            }
                        } else if (
                            this.options.role === 'level.color.name' ||
                            this.options.role === 'level.color.rgb'
                        ) {
                            return Color.ConvertWithColordtoRgb(value);
                        }
                    }
                }
            } else if (typeof state.val === 'object') {
                return state.val;
            } else if (typeof state.val === 'number') {
                return Color.decToRgb(state.val);
            }
        }
        return null;
    }
    async getRGBDec(): Promise<string | null> {
        const value = await this.getRGBValue();
        if (value) {
            return String(Color.rgb_dec565(value));
        }
        return null;
    }
    async getRGBValue(): Promise<NSPanel.RGB | null> {
        const value = await this.getObject();
        if (value) {
            if (Color.isRGB(value)) {
                return value;
            }
            if (typeof value == 'object' && 'red' in value && 'blue' in value && 'green' in value) {
                return { r: Number(value.red), g: Number(value.green), b: Number(value.blue) };
            }
        }
        return null;
    }
    async getIconScale(): Promise<NSPanel.IconScaleElement | null> {
        const value = await this.getObject();
        if (value) {
            if (isIconColorScaleElement(value)) {
                return value;
            }
        }
        return null;
    }

    async getTranslatedString(): Promise<string | null> {
        const val = await this.getString();
        if (val !== null) {
            return this.library.getTranslation(val);
        }
        return null;
    }

    /**
     * Returns the state's value as a string, or `null` if no meaningful value exists.
     *
     * Null semantics:
     * - Returns `null` when the underlying state is missing, or `state.val === null`.
     * - For `state` / `triggered` with `substring` set, returns `null` if `state` is missing
     *   or `state.val === null`. (No slicing is attempted in that case.)
     *
     * Notes:
     * - Any non-null value is coerced with `String(...)`.
     * - This method does NOT distinguish "state exists but empty string" — an empty string
     *   is a valid (non-null) return value.
     */
    async getString(): Promise<string | null> {
        const state = await this.getState();
        try {
            switch (this.options.type) {
                case 'const':
                    return state && state.val !== null
                        ? typeof state.val === 'object'
                            ? JSON.stringify(state.val)
                            : String(state.val)
                        : null;
                case 'state':
                case 'triggered':
                    if (this.options.substring) {
                        const args = this.options.substring;

                        return state && state.val !== null
                            ? typeof state.val === 'object'
                                ? JSON.stringify(state.val)
                                : String(state.val).substring(args[0], args[1])
                            : null;
                    }
                    return state && state.val !== null
                        ? typeof state.val === 'object'
                            ? JSON.stringify(state.val)
                            : String(state.val)
                        : null;
                case 'internalState':
                case 'internal':
                    // eslint-disable-next-line @typescript-eslint/no-base-to-string
                    return state && state.val !== null ? String(state.val) : null;
            }
        } catch {
            this.log.error(`Error in getString for ${this.options.dp}`);
        }
        return null;
    }

    /**
     * Returns the state's value as a number (scaled when configured), or `null` if not numeric.
     *
     * Null semantics:
     * - Returns `null` when the state is missing, or when `state.val` cannot be interpreted
     *   as a finite number (e.g., undefined, '', non-numeric text).
     *
     * Notes:
     * - Accepts numeric strings ("42", "3.14") and numbers.
     * - When `options.scale` is present, maps the raw value to 0..100 via Color.scale and truncates.
     * - Returns 0 as a valid number when the parsed value is zero; only non-parsable values yield `null`.
     */
    async getNumber(): Promise<number | null> {
        const result = await this.getState();
        if (
            result &&
            (typeof result.val === 'number' ||
                (typeof result.val === 'string' && result.val && !isNaN(Number(result.val))))
        ) {
            let val = parseFloat(String(result.val));
            if (this.options.scale !== undefined) {
                val = Math.trunc(Color.scale(val, this.options.scale.min, this.options.scale.max, 0, 100));
            }
            return val;
        }
        return null;
    }

    /**
     * Returns the state's value as a boolean, or `null` if the datapoint does not exist.
     *
     * Boolean mapping:
     * - String values "ok", "on", "yes", "true", "online" (case-insensitive) => true
     * - Any other present value uses JS truthiness via `!!state.val`
     *
     * Null vs false semantics:
     * - If `getState()` returns an object, a boolean is always produced (true/false).
     * - If `getState()` returns null:
     *   - If the referenced object exists and is of type "state" (via getObjectAsync), returns **false**
     *     (i.e., "state exists but currently has no value" -> treat as off/false).
     *   - If the object does not exist or is not a "state", returns **null**
     *     (i.e., "no such datapoint" -> unknown / not applicable).
     *
     * Use cases:
     * - `false` means the datapoint exists and evaluates to a falsy state.
     * - `null` means "cannot decide": the datapoint is missing or not a state.
     */
    async getBoolean(): Promise<boolean | null> {
        const result = await this.getState();
        if (result) {
            if (typeof result.val === 'string') {
                switch (result.val.toLowerCase()) {
                    case 'ok':
                    case 'on':
                    case 'yes':
                    case 'true':
                    case 'online':
                        return true;
                }
            }
            return !!result.val;
        }
        const o = this.options.dp && (await this.parent.basePanel.statesControler.getObjectAsync(this.options.dp));
        if (o && o.type === 'state') {
            return false;
        }
        return null;
    }

    private setTypeFromValue(val: NSPanel.StateValue | undefined): void {
        switch (typeof val) {
            case 'string':
                this.type = 'string';
                break;
            case 'number':
            case 'bigint':
                this.type = 'number';
                break;
            case 'boolean':
                this.type = 'boolean';
                break;
            case 'undefined':
                this.type = undefined;
                break;
            case 'symbol':
            case 'object':
            case 'function':
                this.type = 'object';
        }
    }
    async setStateTrue(): Promise<void> {
        await this.setState(true);
    }
    async setStateFalse(): Promise<void> {
        await this.setState(false);
    }
    /**
     * Flip this 'ON'/'OFF', 0/1 or true/false. Depend on this.type
     */
    async setStateFlip(): Promise<void> {
        const value = await this.getBoolean();
        this.log.debug(String(value));
        switch (this.type) {
            case 'boolean':
                await this.setState(!value);
                break;
            case 'number':
                await this.setState(value ? 0 : 1);
                break;
            case 'string':
                await this.setState(value ? 'OFF' : 'ON');
                break;
        }
    }
    /**
     * Set a internal, const or external State
     *
     * @param val number | boolean | string | null
     * @returns void
     */
    async setState(val: ioBroker.StateValue): Promise<void> {
        if (val === undefined) {
            return;
        }
        if (this.options.type === 'const') {
            this.options.constVal = val;
        } else {
            const commonStates = this.getCommonStatesOption();
            try {
                if (commonStates?.mode === 'token') {
                    // the token decides what is written - resolved against the current common.states
                    if (this.tokenStates(commonStates) === undefined) {
                        const dp = 'dp' in this.options ? this.options.dp : this.name;
                        if (!statesMissingWarned.has(dp)) {
                            statesMissingWarned.add(dp);
                            this.log.warn(
                                `${dp}: the common.states of the datapoint are missing - '${commonStates.token}' is not written`,
                            );
                        }
                        return;
                    }
                    const resolved = this.resolveToken(commonStates);
                    if (resolved === undefined) {
                        if (!this.#tokenWarned) {
                            this.#tokenWarned = true;
                            this.log.warn(
                                `${this.options.dp}: '${commonStates.token}' is no longer in common.states - nothing is written`,
                            );
                        }
                        return;
                    }
                    val = resolved;
                } else if (this.options.write) {
                    if (typeof this.options.write === 'string') {
                        // compile once and cache
                        if (!this.#compiledWriteFn) {
                            this.#compiledWriteFn = new Function('val', 'Color', this.options.write) as any;
                        }
                        val = this.#compiledWriteFn!(val, Color);
                    } else {
                        val = this.options.write(val);
                    }
                }
            } catch (e) {
                this.log.error(
                    `Write for dp: ${this.options.dp} is invalid! write: ${String(this.options.write)} Error: ${String(e)}`,
                );
            }

            await this.stateDB.setState(this, val, this._writeable);
        }
    }
}

export function isDataItem(F: any): F is Dataitem {
    if (F instanceof Dataitem) {
        return true;
    }
    return false;
}
