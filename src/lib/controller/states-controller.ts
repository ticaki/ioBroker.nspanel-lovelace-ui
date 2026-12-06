// BaseClass extends

import { DISPLAY_COMMON_KEYS, Dataitem } from './data-item';
import { BaseClass } from './library';
import type { nsPanelState, nsPanelStateVal } from '../types/types';
import { getRegExp } from '../const/tools';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import type { StateRole } from '../types/pages';
import type { BaseTriggeredPage } from '../classes/baseClassPage';
import type { NSPanel } from '../types/NSPanel';

type getInternalFunctionType = (
    id: string,
    state: ioBroker.State | nsPanelState | undefined,
) => Promise<nsPanelStateVal>;
/**
 * Verwendet um Lesezugriffe auf die States umzusetzten, die im NSPanel ververwendet werden.
 * Adapter eigenen States sind verboten
 * Speichert Zugriff zwischen das kann mit timespan vereinflusst werden.
 */
/** listener of {@link StatesControler.subscribePattern} */
export type StatePatternListener = (id: string, state: nsPanelState | ioBroker.State | null) => void;

export class StatesControler extends BaseClass {
    private triggerDB: {
        [key: string]: {
            state: nsPanelState;
            to: BaseTriggeredPage[];
            ts: number;
            subscribed: boolean[];
            common: ioBroker.StateCommon;
            internal?: boolean;
            f?: getInternalFunctionType;
            triggerAllowed: boolean[];
            change: ('ne' | 'ts')[];
            /** common is only reserved, setTrigger still waits for the object */
            placeholder?: boolean;
        };
    } = {};

    /**
     * Subscriptions by pattern, for states that come and go at runtime: per pattern one subscription of the adapter
     * and any number of listeners. Kept apart from triggerDB, which needs an entry per existing id - so unsubscribing
     * an id there never touches a pattern. A state matched by a pattern and an id can arrive twice, the listeners
     * have to take that.
     */
    private patternTriggers = new Map<string, { regex: RegExp; listeners: Set<StatePatternListener> }>();

    private lastObjectDatabaseCleanup = Date.now();
    // Performance-optimized lookup maps
    private targetToTriggerMap = new Map<BaseTriggeredPage, Set<string>>();
    /** parent page → ids with a receiver whose parent it is, for the parent branch of {@link activateTrigger} */
    private parentToTriggerMap = new Map<BaseTriggeredPage, Set<string>>();
    private activeTriggerCount = new Map<string, number>();
    /**
     * Holds subscriptions created while the subscription system is temporarily blocked.
     *
     * - `undefined`: blocking is not active (normal mode, new subscriptions are applied immediately).
     * - `string[]`: blocking is active; new subscriptions are collected here until the block is lifted.
     */
    private blockedSubscriptions: string[] | undefined;
    private deletePageInterval: ioBroker.Interval | undefined;

    private stateDB: { [key: string]: { state: ioBroker.State; ts: number; common: ioBroker.StateCommon } } = {};
    objectDatabase: Record<string, ioBroker.Object | null> = {};
    intervalObjectDatabase: ioBroker.Interval | undefined;

    /** wait before the collected object subscriptions are sent - many triggers arrive at once on a startup */
    static readonly OBJECT_SUBSCRIBE_DELAY_MS = 500;
    /**
     * An object subscription outlives its triggerDB entry this long: a page change removes the entries of the hidden
     * page and the next visit brings them back - that must not unsubscribe and subscribe again every time.
     */
    static readonly OBJECT_UNSUBSCRIBE_GRACE_MS = 180_000;
    /** common fields the panel was built on - existing elements keep them, see onObjectChange */
    static readonly STRUCTURE_COMMON_KEYS = ['role', 'type', 'write', 'read'] as const;

    /** ids whose object is subscribed (or about to be): the foreign ids of triggerDB plus those within the grace time */
    private objectSubscriptions = new Set<string>();
    /** collected ids for the next {@link flushObjectSubscriptions} */
    private objectSubscribeQueue = new Set<string>();
    private objectSubscribeTimeout: ioBroker.Timeout | undefined;
    /** ids that left triggerDB, still subscribed: since when - see {@link expireObjectSubscriptions} */
    private objectUnsubscribePending = new Map<string, number>();
    /** ids that were told once that a structure field changed / that the object was deleted */
    private objectStructureReported = new Set<string>();
    private objectDeletedReported = new Set<string>();

    timespan: number;

    constructor(adapter: NspanelLovelaceUi, name: string = '', timespan: number = 500) {
        super(adapter, name || 'StatesDB');
        this.timespan = timespan;
        this.deletePageInterval = this.adapter.setInterval(async () => {
            void this.deletePageLoop();
        }, 180_000);
        this.intervalObjectDatabase = this.adapter.setInterval(() => {
            if (this.unload || this.adapter.unload) {
                return;
            }
            this.objectDatabase = {};
            // ADDED: Cleanup expired stateDB entries to prevent memory leaks
            this.cleanupStateDB();
            void this.expireObjectSubscriptions();
        }, 180_000);
    }
    /**
     * Removes the receivers of unloaded pages from the trigger database and the ids nobody listens to anymore.
     * Calls run one after another: a run holds {@link blockedSubscriptions} across its awaits, a second run at the
     * same time (several panels change page, the interval) would take it away from under the first one.
     *
     * @param f only the internal states of this function are removed completely
     * @returns when this call and all calls before it are done
     */
    deletePageLoop = (f?: getInternalFunctionType): Promise<void> => {
        const run = this.deletePageLoopQueue.then(() => this.runDeletePageLoop(f));
        // a failed run must not stop the following ones, the caller gets the error
        this.deletePageLoopQueue = run.catch(() => undefined);
        return run;
    };

    /** the last queued {@link deletePageLoop} run */
    private deletePageLoopQueue: Promise<void> = Promise.resolve();

    /**
     * One run of {@link deletePageLoop}, never two at the same time.
     *
     * @param f only the internal states of this function are removed completely
     */
    private async runDeletePageLoop(f?: getInternalFunctionType): Promise<void> {
        const removeIds: string[] = [];

        // Performance-optimiert: Verwende for..in statt Object.keys()
        for (const id in this.triggerDB) {
            const entry = this.triggerDB[id];
            const removeIdx: number[] = [];

            if (f && entry.f === f) {
                removeIds.push(id);
                continue;
            }

            // Sammle zu löschende Indizes aus entry.to
            for (let i = 0; i < entry.to.length; i++) {
                const it = entry.to[i];
                if (it?.unload || it?.parent?.unload || it?.parent?.basePanel?.unload || it?.parent?.parent?.unload) {
                    removeIdx.push(i);
                }
            }

            if (removeIdx.length > 0) {
                // Absteigend sortieren, damit Splices Indizes nicht verschieben
                removeIdx.sort((a, b) => b - a);
                // collect the targets before the splice moves the others onto their indices
                const removedTargets = removeIdx.map(idx => entry.to[idx]);

                // Für alle relevanten Array-Properties den gleichen Index entfernen
                for (const idx of removeIdx) {
                    entry.to.splice(idx, 1);
                    entry.subscribed.splice(idx, 1);
                    entry.triggerAllowed.splice(idx, 1);
                    entry.change.splice(idx, 1);
                }

                // Update performance maps
                for (const target of removedTargets) {
                    this.removeFromTargetMap(target, id, entry.to);
                }
            }

            if (entry.to.length === 0 && !entry.internal) {
                removeIds.push(id);
            }
        }

        // Cleanup for removed IDs - subscriptions of new triggers wait until the unsubscriptions are done
        const blocked: string[] = [];
        this.blockedSubscriptions = blocked;
        try {
            for (const id of removeIds) {
                if (!id.startsWith(this.adapter.namespace)) {
                    await this.adapter.unsubscribeForeignStatesAsync(id);
                }

                const entry = this.triggerDB[id];
                if (entry) {
                    for (const target of entry.to) {
                        this.removeFromTargetMap(target, id, []);
                    }
                }
                delete this.triggerDB[id];
                this.activeTriggerCount.delete(id);
                this.releaseObjectSubscription(id);
            }

            // setTrigger adds to the list, deactivateTrigger takes out what is not needed anymore - also meanwhile
            let id: string | undefined;
            while ((id = blocked.pop()) !== undefined) {
                if (!id.startsWith(this.adapter.namespace)) {
                    await this.adapter.subscribeForeignStatesAsync(id);
                }
            }
        } finally {
            this.blockedSubscriptions = undefined;
        }
    }

    async delete(): Promise<void> {
        await super.delete();
        // tempObjectDBTimeout stays: it is shared by all instances and has to empty the cache, the adapter ends it
        if (this.intervalObjectDatabase) {
            this.adapter.clearInterval(this.intervalObjectDatabase);
        }
        if (this.deletePageInterval) {
            this.adapter.clearInterval(this.deletePageInterval);
        }
        if (this.objectSubscribeTimeout) {
            this.adapter.clearTimeout(this.objectSubscribeTimeout);
            this.objectSubscribeTimeout = undefined;
        }
        // end all object subscriptions, also those within the grace time; queued ones were never sent
        const subscribed = [...this.objectSubscriptions].filter(id => !this.objectSubscribeQueue.has(id));
        this.objectSubscriptions.clear();
        this.objectSubscribeQueue.clear();
        this.objectUnsubscribePending.clear();
        if (subscribed.length > 0) {
            try {
                await this.adapter.unsubscribeForeignObjectsAsync(subscribed);
            } catch {
                // the adapter is shutting down - nothing left to do
            }
        }

        // Cleanup performance maps
        this.targetToTriggerMap.clear();
        this.parentToTriggerMap.clear();
        this.activeTriggerCount.clear();
    }

    // Performance optimization helper methods
    private addToTargetMap(target: BaseTriggeredPage, triggerId: string): void {
        let triggers = this.targetToTriggerMap.get(target);
        if (!triggers) {
            triggers = new Set();
            this.targetToTriggerMap.set(target, triggers);
        }
        triggers.add(triggerId);
    }

    /**
     * Notes that a receiver of `triggerId` has `target.parent` as parent, see {@link parentToTriggerMap}.
     *
     * @param target receiver of the trigger
     * @param triggerId state id
     */
    private addToParentMap(target: BaseTriggeredPage, triggerId: string): void {
        const parent = target.parent;
        if (!parent) {
            return;
        }
        let triggers = this.parentToTriggerMap.get(parent);
        if (!triggers) {
            triggers = new Set();
            this.parentToTriggerMap.set(parent, triggers);
        }
        triggers.add(triggerId);
    }

    /**
     * Takes a receiver of `triggerId` out of both maps - out of the parent map only when no other receiver of the
     * same id has that parent.
     *
     * @param target the receiver that left the trigger
     * @param triggerId state id
     * @param remaining receivers the trigger still has
     */
    private removeFromTargetMap(target: BaseTriggeredPage, triggerId: string, remaining: BaseTriggeredPage[]): void {
        const triggers = this.targetToTriggerMap.get(target);
        if (triggers) {
            triggers.delete(triggerId);
            if (triggers.size === 0) {
                this.targetToTriggerMap.delete(target);
            }
        }
        const parent = target.parent;
        if (!parent || remaining.some(a => a.parent === parent)) {
            return;
        }
        const parentTriggers = this.parentToTriggerMap.get(parent);
        if (parentTriggers) {
            parentTriggers.delete(triggerId);
            if (parentTriggers.size === 0) {
                this.parentToTriggerMap.delete(parent);
            }
        }
    }

    private incrementActiveTrigger(triggerId: string): void {
        const current = this.activeTriggerCount.get(triggerId) || 0;
        this.activeTriggerCount.set(triggerId, current + 1);
    }

    private decrementActiveTrigger(triggerId: string): void {
        const current = this.activeTriggerCount.get(triggerId) || 0;
        if (current <= 1) {
            this.activeTriggerCount.delete(triggerId);
        } else {
            this.activeTriggerCount.set(triggerId, current - 1);
        }
    }

    /**
     * Cleanup expired entries from stateDB to prevent memory leaks
     * OPTIMIERT: Regelmäßige Bereinigung des Cache
     */
    private cleanupStateDB(): void {
        const now = Date.now();
        const expiredIds: string[] = [];

        for (const id in this.stateDB) {
            const entry = this.stateDB[id];
            const age = now - entry.ts;
            // Keep entries 2x timespan
            if (age > this.timespan * 2) {
                expiredIds.push(id);
            }
        }

        for (const id of expiredIds) {
            delete this.stateDB[id];
        }

        if (expiredIds.length > 0 && this.adapter.config.debugLogStates) {
            this.log.debug(`Cleaned up ${expiredIds.length} expired stateDB entries`);
        }
    }

    public clearObjectDatabase(): void {
        if (this.lastObjectDatabaseCleanup > Date.now() - 20_000) {
            return;
        }
        this.objectDatabase = {};
        this.lastObjectDatabaseCleanup = Date.now();
    }

    /**
     * Listens to all states of a pattern, also to those that do not exist yet. Pair with {@link unsubscribePattern}.
     *
     * @param pattern state id with `*`, it also matches across dots
     * @param listener gets id and state; state null when the state was deleted
     */
    async subscribePattern(pattern: string, listener: StatePatternListener): Promise<void> {
        const entry = this.patternTriggers.get(pattern);
        if (entry) {
            entry.listeners.add(listener);
            return;
        }
        const body = pattern
            .split('*')
            .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*');
        this.patternTriggers.set(pattern, { regex: new RegExp(`^${body}$`), listeners: new Set([listener]) });
        await this.adapter.subscribeForeignStatesAsync(pattern);
    }

    /**
     * Ends {@link subscribePattern}, the last listener of a pattern ends the subscription of the adapter.
     *
     * @param pattern the pattern
     * @param listener the listener
     */
    async unsubscribePattern(pattern: string, listener: StatePatternListener): Promise<void> {
        const entry = this.patternTriggers.get(pattern);
        if (!entry) {
            return;
        }
        entry.listeners.delete(listener);
        if (entry.listeners.size === 0) {
            this.patternTriggers.delete(pattern);
            await this.adapter.unsubscribeForeignStatesAsync(pattern);
        }
    }

    /**
     * hands a state to the listeners of its patterns
     *
     * @param dp state id
     * @param state the state, null when it was deleted
     */
    private notifyPatternListeners(dp: string, state: nsPanelState | ioBroker.State | null): void {
        for (const entry of this.patternTriggers.values()) {
            if (entry.regex.test(dp)) {
                for (const listener of [...entry.listeners]) {
                    listener(dp, state);
                }
            }
        }
    }

    /**
     * A state was deleted: only subscriptions by pattern care, an id of triggerDB keeps its last value.
     *
     * @param dp state id
     */
    onStateDeleted(dp: string): void {
        this.notifyPatternListeners(dp, null);
    }

    existsState(id: string): boolean {
        return this.triggerDB[id] !== undefined || this.stateDB[id] !== undefined;
    }
    /**
     * Registriert einen Trigger auf einen *fremden* State (nicht im eigenen Namespace)
     * und initialisiert die Trigger-Datenbank inkl. Abo & aktuellem Wert.
     *
     * Hinweise:
     * - Eigene States (im Adapter-Namespace) sind hier verboten.
     * - Bei bereits existierendem Eintrag wird der Empfänger nur ergänzt.
     *
     * @param id        Fremd-State-ID
     * @param from      Auslösende/abonniert-werdende Klasse
     * @param internal  true = interner Trigger (kein Fremd-Abo erwartet)
     * @param trigger   ob dieser Empfänger durch Änderungen ausgelöst werden darf
     * @param change    optional: 'ts' → löse auch ohne Wert-/Ack-Änderung (Zeitstempel)
     */
    async setTrigger(
        id: string,
        from: BaseTriggeredPage,
        internal: boolean = false,
        trigger: boolean = true,
        change?: 'ts',
    ): Promise<void> {
        // 1) Eigener Namespace? → verboten
        if (
            id.startsWith(this.adapter.namespace) &&
            !(id.includes('.alarm.') && (id.endsWith('.approve') || id.endsWith('.status')))
        ) {
            this.log.warn(`Id: ${id} refers to the adapter's own namespace, this is not allowed!`);
            return;
        }

        const existing = this.triggerDB[id];

        // 2) Bereits vorhanden → Empfänger anhängen (falls nicht schon drin)
        if (existing) {
            // OPTIMIERT: Verwende indexOf für bessere Performance als findIndex
            const idx = existing.to.indexOf(from);
            if (idx === -1) {
                existing.to.push(from);
                existing.subscribed.push(false);
                existing.triggerAllowed.push(trigger);
                existing.change.push(change ?? 'ne');

                // Update performance maps
                this.addToTargetMap(from, id);
                this.addToParentMap(from, id);

                if (this.adapter.config.debugLogStates) {
                    this.log.debug(`Add a trigger for ${from.name} to ${id}`);
                }
            }
            return;
        }

        // 3) Neu anlegen: interner Trigger zu früh?
        if (internal) {
            this.log.error('setInternal Trigger too early');
            return;
        }

        // 4) Platz reservieren (default-Werte), bevor wir I/O machen
        const created: (typeof this.triggerDB)[string] = {
            state: { val: null, ack: false, ts: 0, from: '', lc: 0 },
            to: [from],
            ts: Date.now(),
            subscribed: [false],
            common: { name: id, type: 'number', role: 'state', write: false, read: true },
            triggerAllowed: [trigger],
            change: [change ?? 'ne'],
            internal: false,
            placeholder: true,
        };
        this.triggerDB[id] = created;
        // the parent branch of activateTrigger sees the entry from now on, as the loop over triggerDB did before
        this.addToParentMap(from, id);

        try {
            const obj = await this.getObjectAsync(id);
            if (!obj || obj.type !== 'state' || !obj.common) {
                delete this.triggerDB[id];
                throw new Error(`Got invalid object for ${id}`);
            }
            this.triggerDB[id].common = obj.common;
            delete this.triggerDB[id].placeholder;
            if (this.unload || this.adapter.unload) {
                return;
            }
            this.queueObjectSubscription(id);
            if (this.blockedSubscriptions) {
                if (!this.blockedSubscriptions.includes(id)) {
                    this.blockedSubscriptions.push(id);
                }
            } else {
                if (!id.startsWith(this.adapter.namespace)) {
                    await this.adapter.subscribeForeignStatesAsync(id);
                }
            }
            if (this.adapter.config.debugLogStates) {
                this.log.debug(`Set a new trigger for ${from.basePanel.name}.${from.name} to ${id}`);
            }

            // Add to performance maps
            this.addToTargetMap(from, id);

            // 5) Fremd-State & -Objekt holen
            const state = await this.adapter.getForeignStateAsync(id);
            if (state) {
                this.triggerDB[id].state = state;
            }

            // 6) DB befüllen, abonnieren, evtl. alten stateDB-Eintrag entfernen
            // OPTIMIERT: Verwende has() statt !== undefined
            if (this.stateDB[id]) {
                delete this.stateDB[id];
            }
        } catch (err) {
            // Rollback bei Fehlern
            if (this.triggerDB[id] === created) {
                delete this.triggerDB[id];
            }
            // receivers that came meanwhile go with the entry - unless a new entry of the id has them
            const remaining = this.triggerDB[id]?.to ?? [];
            for (const target of created.to) {
                if (!remaining.includes(target)) {
                    this.removeFromTargetMap(target, id, remaining);
                }
            }
            this.releaseObjectSubscription(id);
            throw err;
        }
    }

    /**
     * Activate the triggers of a pageItem for self or parent. First subscribes to the state.
     * OPTIMIERT: Verwende performance maps für bessere Effizienz
     *
     * @param to Page
     */
    async activateTrigger(to: BaseTriggeredPage | undefined): Promise<void> {
        if (!to) {
            return;
        }

        // OPTIMIERT: Verwende Map für direkte Lookup statt Iteration über alle IDs
        const triggerIds = this.targetToTriggerMap.get(to);
        if (triggerIds) {
            for (const id of triggerIds) {
                const entry = this.triggerDB[id];
                if (!entry) {
                    continue;
                }

                const index = entry.to.indexOf(to);
                if (index === -1) {
                    continue;
                }
                if (entry.subscribed[index]) {
                    continue;
                }
                if (!entry.triggerAllowed[index]) {
                    continue;
                }

                const hasActiveSubscription = entry.subscribed.some(a => a);
                if (!hasActiveSubscription) {
                    entry.subscribed[index] = true;
                    this.incrementActiveTrigger(id);
                    if (!id.startsWith(this.adapter.namespace)) {
                        await this.adapter.subscribeForeignStatesAsync(id);
                    }
                    const state = await this.adapter.getForeignStateAsync(id);
                    if (state) {
                        entry.state = state;
                    }
                } else {
                    entry.subscribed[index] = true;
                    this.incrementActiveTrigger(id);
                }
            }
        }

        // Fallback: Check parent relationships (less common case)
        const parentTriggerIds = this.parentToTriggerMap.get(to);
        if (!parentTriggerIds) {
            return;
        }
        for (const id of [...parentTriggerIds]) {
            const entry = this.triggerDB[id];
            if (!entry) {
                continue;
            }
            const index = entry.to.findIndex(a => a.parent && a.parent === to);
            if (index === -1) {
                continue;
            }
            if (entry.subscribed[index]) {
                continue;
            }
            if (!entry.triggerAllowed[index]) {
                continue;
            }

            const hasActiveSubscription = entry.subscribed.some(a => a);
            if (!hasActiveSubscription) {
                entry.subscribed[index] = true;
                this.incrementActiveTrigger(id);
                if (!id.startsWith(this.adapter.namespace)) {
                    await this.adapter.subscribeForeignStatesAsync(id);
                }
                const state = await this.adapter.getForeignStateAsync(id);
                if (state) {
                    entry.state = state;
                }
            } else {
                entry.subscribed[index] = true;
                this.incrementActiveTrigger(id);
            }
        }
    }

    /**
     * Deactivate the triggers of a pageItem for self or parent page. Last unsubscribes to the state.
     * OPTIMIERT: Verwende performance maps und effizientere Suche
     *
     * @param to Page
     */
    async deactivateTrigger(to: BaseTriggeredPage): Promise<void> {
        if (to.neverDeactivateTrigger) {
            return;
        }

        // OPTIMIERT: Verwende direkte Map-Lookup für bessere Performance
        const triggerIds = this.targetToTriggerMap.get(to);
        if (triggerIds) {
            for (const id of triggerIds) {
                const entry = this.triggerDB[id];
                if (!entry || entry.internal) {
                    continue;
                }

                const index = entry.to.indexOf(to);
                if (index === -1 || !entry.subscribed[index]) {
                    continue;
                }

                // Check if parent has another active page
                const indexParent = entry.to.findIndex(a => a.parent && a.parent === to);
                if (indexParent !== -1 && entry.subscribed[indexParent]) {
                    continue; // parent has another page that is still active
                }

                entry.subscribed[index] = false;
                this.decrementActiveTrigger(id);

                if (this.adapter.config.debugLogStates) {
                    this.log.debug(`Deactivate trigger from ${to.name} to ${id}`);
                }

                // Check if no subscriptions are left
                const hasActiveSubscriptions = entry.subscribed.some(a => a);
                if (!hasActiveSubscriptions) {
                    if (this.blockedSubscriptions) {
                        const idx = this.blockedSubscriptions.indexOf(id);
                        if (idx !== -1) {
                            this.blockedSubscriptions.splice(idx, 1);
                        }
                    }
                    if (!id.startsWith(this.adapter.namespace)) {
                        await this.adapter.unsubscribeForeignStatesAsync(id);
                    }
                }
            }
        }

        // Handle any remaining entries not in the map (edge case)
        for (const id in this.triggerDB) {
            const entry = this.triggerDB[id];
            if (entry.internal) {
                continue;
            }

            const index = entry.to.indexOf(to);
            if (index === -1 || !entry.subscribed[index]) {
                continue;
            }

            // Check if already handled by map lookup
            const triggerIdsForTarget = this.targetToTriggerMap.get(to);
            if (triggerIdsForTarget && triggerIdsForTarget.has(id)) {
                continue; // Already handled above
            }

            const indexParent = entry.to.findIndex(a => a.parent && a.parent === to);
            if (indexParent !== -1 && entry.subscribed[indexParent]) {
                continue; // parent has another page that is still active
            }

            entry.subscribed[index] = false;
            this.decrementActiveTrigger(id);

            if (this.adapter.config.debugLogStates) {
                this.log.debug(`Deactivate trigger from ${to.name} to ${id}`);
            }

            const hasActiveSubscriptions = entry.subscribed.some(a => a);
            if (!hasActiveSubscriptions) {
                if (this.blockedSubscriptions) {
                    const idx = this.blockedSubscriptions.indexOf(id);
                    if (idx !== -1) {
                        this.blockedSubscriptions.splice(idx, 1);
                    }
                }
                if (!id.startsWith(this.adapter.namespace)) {
                    await this.adapter.unsubscribeForeignStatesAsync(id);
                }
            }
        }
    }

    async getStateVal(id: string): Promise<nsPanelState['val'] | null> {
        try {
            const state = await this.getState(id);
            if (state) {
                return state.val ?? null;
            }
        } catch (e: any) {
            this.log.error(`Error 1004: ${typeof e === 'string' ? e.replaceAll('Error: ', '') : e}`);
        }
        return null;
    }
    /**
     * Read a state from DB or js-controller
     * OPTIMIERT: Verbesserte Cache-Strategie und Performance
     *
     * @param id state id with namespace
     * @param internal if the state is internal
     * @returns nsPanelState or null
     */
    async getState(id: string, internal: boolean = false): Promise<nsPanelState | null> {
        // 1) TriggerDB has priority (subscribed or internal states)
        const triggerEntry = this.triggerDB[id];
        if (triggerEntry && (triggerEntry.internal || triggerEntry.subscribed.some(a => a))) {
            let state: nsPanelState | null = null;
            const f = triggerEntry.f;
            if (f) {
                state = {
                    ...triggerEntry.state,
                    val: await f(id, undefined),
                };
            } else {
                state = triggerEntry.state;
            }
            return state;
        }

        // 2) Check stateDB cache with timespan validation
        const cachedEntry = this.stateDB[id];
        if (cachedEntry) {
            const age = Date.now() - cachedEntry.ts;
            if (age < this.timespan) {
                return cachedEntry.state;
            }
            // Cache expired, remove it
            delete this.stateDB[id];
        }

        // 3) Handle internal states (with '/')
        if (id.includes('/')) {
            internal = true;
        }

        if (!internal) {
            try {
                const state = await this.adapter.getForeignStateAsync(id);
                if (state != null) {
                    // Update cache only if we don't have it in stateDB
                    if (!this.stateDB[id]) {
                        const obj = await this.getObjectAsync(id);
                        if (!obj || !obj.common || obj.type !== 'state') {
                            throw new Error(`Got invalid object for ${id}`);
                        }
                        this.stateDB[id] = { state: state, ts: Date.now(), common: obj.common };
                    } else {
                        // Update existing cache
                        this.stateDB[id].state = state;
                        this.stateDB[id].ts = Date.now();
                    }
                    return state;
                }
                if (state === null) {
                    return null;
                }
            } catch (e: any) {
                this.log.error(`Error 1005: ${typeof e === 'string' ? e.replaceAll('Error: ', '') : e}`);
                return null;
            }
        }
        throw new Error(`State id invalid ${id} no data!`);
    }

    getType(id: string | undefined): ioBroker.CommonType | undefined {
        if (!id) {
            return undefined;
        }
        if (this.triggerDB[id] !== undefined && this.triggerDB[id].common) {
            return this.triggerDB[id].common.type;
        }
        if (this.stateDB[id] !== undefined) {
            return this.stateDB[id].common.type;
        }
        return undefined;
    }

    async getCommonStates(id: string | undefined): Promise<Record<string, string> | null> {
        if (!id) {
            return null;
        }
        let j: string | string[] | Record<string, string> | undefined = undefined;
        if (this.triggerDB[id] !== undefined && this.triggerDB[id].common && !this.triggerDB[id].placeholder) {
            j = this.triggerDB[id].common.states;
        } else if (this.stateDB[id] !== undefined && this.stateDB[id].common) {
            j = this.stateDB[id].common.states;
        }

        if (!j || typeof j === 'string') {
            return null;
        }
        if (Array.isArray(j)) {
            const a: Record<string, string> = {};
            j.forEach((e, i) => (a[String(i)] = e));
            j = a;
        }
        return j;
    }

    /**
     * The most recent common the controller knows for a state - the display fields of a data item come from here.
     * Its structure fields are not meant to be used, they can be newer than what the data item checked.
     *
     * @param id state id
     * @returns the common or undefined if the state is not cached right now
     */
    getLiveCommon(id: string): ioBroker.StateCommon | undefined {
        const trigger = this.triggerDB[id];
        // a placeholder has no states/unit yet - it would hide the real ones of the data items
        if (trigger && !trigger.internal && !trigger.placeholder && trigger.common) {
            return trigger.common;
        }
        const cached = this.stateDB[id];
        if (cached?.common) {
            return cached.common;
        }
        const obj = this.objectDatabase[id];
        if (obj && obj.type === 'state' && obj.common) {
            return obj.common;
        }
        return undefined;
    }

    /**
     * Subscribes the object of a foreign state of triggerDB - collected and sent as one call, see
     * {@link flushObjectSubscriptions}. Internal states (with '/') and the adapter's own states are left out.
     * An id within the grace time is still subscribed, it only loses its mark.
     *
     * @param id state id
     */
    private queueObjectSubscription(id: string): void {
        if (id.includes('/') || id.startsWith(this.adapter.namespace)) {
            return;
        }
        this.objectUnsubscribePending.delete(id);
        if (this.objectSubscriptions.has(id)) {
            return;
        }
        this.objectSubscriptions.add(id);
        this.objectSubscribeQueue.add(id);
        this.scheduleObjectSubscriptionFlush();
    }

    /**
     * An id left triggerDB: its object stays subscribed for {@link OBJECT_UNSUBSCRIBE_GRACE_MS}, a page change
     * usually brings it back. {@link expireObjectSubscriptions} ends it later.
     *
     * @param id state id
     */
    private releaseObjectSubscription(id: string): void {
        if (!this.objectSubscriptions.has(id)) {
            return;
        }
        if (this.objectSubscribeQueue.has(id)) {
            // never sent to the adapter
            this.objectSubscribeQueue.delete(id);
            this.objectSubscriptions.delete(id);
            return;
        }
        if (!this.objectUnsubscribePending.has(id)) {
            this.objectUnsubscribePending.set(id, Date.now());
        }
    }

    /**
     * Ends the object subscriptions whose ids left triggerDB at least {@link OBJECT_UNSUBSCRIBE_GRACE_MS} ago and did
     * not come back - one call with all ids. Runs with the periodic cleanup of the object cache.
     *
     * @param now current time
     */
    async expireObjectSubscriptions(now: number = Date.now()): Promise<void> {
        const expired: string[] = [];
        for (const [id, since] of this.objectUnsubscribePending) {
            if (this.triggerDB[id]) {
                // came back without setTrigger noticing it (should not happen) - keep it
                this.objectUnsubscribePending.delete(id);
                continue;
            }
            if (now - since >= StatesControler.OBJECT_UNSUBSCRIBE_GRACE_MS) {
                expired.push(id);
            }
        }
        if (expired.length === 0 || this.unload || this.adapter.unload) {
            return;
        }
        for (const id of expired) {
            this.objectUnsubscribePending.delete(id);
            this.objectSubscriptions.delete(id);
        }
        try {
            await this.adapter.unsubscribeForeignObjectsAsync(expired);
        } catch (e: unknown) {
            this.log.warn(`Cannot unsubscribe objects: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    private scheduleObjectSubscriptionFlush(): void {
        if (this.objectSubscribeTimeout || this.unload || this.adapter.unload) {
            return;
        }
        this.objectSubscribeTimeout = this.adapter.setTimeout(() => {
            this.objectSubscribeTimeout = undefined;
            void this.flushObjectSubscriptions();
        }, StatesControler.OBJECT_SUBSCRIBE_DELAY_MS);
    }

    /**
     * Sends the collected object subscriptions - one call with all ids.
     */
    async flushObjectSubscriptions(): Promise<void> {
        if (this.objectSubscribeTimeout) {
            this.adapter.clearTimeout(this.objectSubscribeTimeout);
            this.objectSubscribeTimeout = undefined;
        }
        const subscribe = [...this.objectSubscribeQueue];
        this.objectSubscribeQueue.clear();
        if (this.unload || this.adapter.unload) {
            return;
        }
        if (subscribe.length > 0) {
            try {
                await this.adapter.subscribeForeignObjectsAsync(subscribe);
            } catch (e: unknown) {
                this.log.warn(`Cannot subscribe objects: ${e instanceof Error ? e.message : String(e)}`);
            }
        }
    }

    /**
     * A subscribed object changed. The display fields ({@link DISPLAY_COMMON_KEYS}) of the caches follow it and are
     * shown with the next update that comes anyway - an object change triggers no redraw of its own. The structure
     * fields of the caches stay as the existing elements were built on them - a change is reported once.
     * The object cache gets the whole new object, so elements created later use the new structure.
     * A deleted object changes nothing. Also an id within the grace time of its subscription is handled - without a
     * triggerDB entry only the object cache and stateDB are updated.
     *
     * @param id object id
     * @param obj the new object, null if it was deleted
     */
    onObjectChange(id: string, obj: ioBroker.Object | null | undefined): void {
        if (this.unload || this.adapter.unload) {
            return;
        }
        const entry = this.triggerDB[id];
        const trigger = entry && !entry.internal && !entry.placeholder ? entry : undefined;
        const cached = this.stateDB[id];
        if (!trigger && !cached && !this.objectSubscriptions.has(id)) {
            // not one of ours - e.g. a credential, main.ts handles it
            return;
        }
        if (!obj) {
            delete this.objectDatabase[id];
            if (!this.objectDeletedReported.has(id)) {
                this.objectDeletedReported.add(id);
                this.log.warn(
                    `Object ${id} was deleted - the panel keeps its last values until the configuration changes or the adapter restarts`,
                );
            }
            return;
        }
        if (obj.type !== 'state' || !obj.common) {
            return;
        }
        this.objectDeletedReported.delete(id);
        this.objectDatabase[id] = obj;
        const common = obj.common;

        let structureChanged = false;
        for (const cache of [trigger, cached]) {
            if (!cache) {
                continue;
            }
            const changes = StatesControler.compareCommon(cache.common, common);
            structureChanged ||= changes.structure;
            if (changes.display) {
                cache.common = StatesControler.withDisplayFields(cache.common, common);
            }
        }
        if (structureChanged && !this.objectStructureReported.has(id)) {
            this.objectStructureReported.add(id);
            this.log.info(
                `Object ${id}: changed ${StatesControler.STRUCTURE_COMMON_KEYS.join('/')} - elements already shown keep the old settings until they are created again (e.g. on the next page change), decisions made when the configuration was built stay until the adapter restarts`,
            );
        }
    }

    /**
     * Which kind of fields differ between two commons.
     *
     * @param before common in the cache
     * @param after common of the changed object
     * @returns display: a display field differs, structure: a structure field differs
     */
    private static compareCommon(
        before: Partial<ioBroker.StateCommon>,
        after: Partial<ioBroker.StateCommon>,
    ): { display: boolean; structure: boolean } {
        const differs = (key: keyof ioBroker.StateCommon): boolean =>
            JSON.stringify(before[key]) !== JSON.stringify(after[key]);
        return {
            display: DISPLAY_COMMON_KEYS.some(differs),
            structure: StatesControler.STRUCTURE_COMMON_KEYS.some(differs),
        };
    }

    /**
     * A new common (new reference, so data items notice it) with the display fields of `source` and everything
     * else of `target`.
     *
     * @param target cached common
     * @param source common of the changed object
     * @returns the new common
     */
    private static withDisplayFields(target: ioBroker.StateCommon, source: ioBroker.StateCommon): ioBroker.StateCommon {
        const result: ioBroker.StateCommon = { ...target };
        for (const key of DISPLAY_COMMON_KEYS) {
            if (source[key] !== undefined) {
                Object.assign(result, { [key]: source[key] });
            } else {
                delete result[key];
            }
        }
        return result;
    }

    isStateValue(v: unknown): v is ioBroker.StateValue {
        return (
            v === null || v === undefined || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
        );
    }

    /**
     * Handle incoming state changes from ioBroker.
     *
     * Performance-optimized version for high-frequency calls (1000s per minute).
     * Responsibilities:
     *  - Update the internal triggerDB entry for the given datapoint.
     *  - Decide whether the state change should trigger dependent classes.
     *  - Forward primitive values to library cache and panels if required.
     *  - Forward system.host changes to systemNotification.
     *
     * Notes:
     *  - Active subscriptions (visible & neverDeactivateTrigger) are checked later, not here.
     *  - Object values are ignored (only primitive values are cached/forwarded).
     *
     * @param dp     Datapoint ID (internal/external state id)
     * @param state  New ioBroker state object or null/undefined
     */
    async onStateChange(dp: string, state: nsPanelState | ioBroker.State | null | undefined): Promise<void> {
        if (!dp || !state) {
            return;
        }

        // Cache adapter namespace for string comparisons
        const adapterNamespace = this.adapter.namespace;
        const debugLogEnabled = this.adapter.config.debugLogStates;

        // Pre-calculate common checks to avoid repeated string operations
        const startsWithUserdata = dp.startsWith('0_userdata.0');
        const startsWithAlias = dp.startsWith('alias.0');
        const startsWithNamespace = dp.startsWith(adapterNamespace);

        const entry = this.triggerDB[dp];

        // the same rule as the trigger path below: no command that was not confirmed yet
        if (this.patternTriggers.size > 0 && (state.ack || startsWithUserdata || startsWithAlias)) {
            this.notifyPatternListeners(dp, state);
        }

        // --- Trigger/ACK-Pfad ------------------------------------------------------
        if (entry?.state) {
            // Only create debug log if enabled to avoid string operations
            if (debugLogEnabled) {
                this.log.debug(`Trigger from ${dp} with state ${JSON.stringify(state)}`);
            }

            // Cache old values before updating (avoid object creation if not needed)
            const oldVal = entry.state.val;
            const oldAck = entry.state.ack;
            const oldTs = entry.state.ts;
            const oldFrom = entry.state.from;
            const oldLc = entry.state.lc;

            // Update triggerDB entry
            entry.ts = Date.now();
            entry.state = state;
            entry.f !== undefined && (await entry.f(dp, entry.state));

            const isSystemOrAlias = startsWithUserdata || startsWithAlias || (!state.ack && startsWithNamespace);
            const mayTrigger = state.ack || entry.internal || isSystemOrAlias;

            if (mayTrigger) {
                // Cache array references to avoid repeated property access
                const to = entry.to;
                const toLength = to.length;

                // Early exit if no targets
                if (toLength === 0) {
                    return;
                }

                const changes = entry.change || [];
                const subscribed = entry.subscribed || [];
                const allowed = entry.triggerAllowed || [];
                const hasValChange = oldVal !== state.val;
                const hasAckChange = oldAck !== state.ack;

                // Only create oldState object if we have targets that need it
                let oldState: nsPanelState | undefined;

                for (let i = 0; i < toLength; i++) {
                    const target = to[i];

                    // Skip unloaded targets early
                    if (target.unload) {
                        continue;
                    }

                    // Check for changes efficiently
                    const hasChange = hasValChange || hasAckChange || changes[i] === 'ts';
                    if (!hasChange) {
                        if (debugLogEnabled) {
                            this.log.debug(`Ignore trigger from state ${dp} no change!`);
                        }
                        continue;
                    }

                    // Create oldState only when needed and once
                    if (!oldState) {
                        oldState = {
                            val: oldVal,
                            ack: oldAck,
                            from: oldFrom,
                            ts: oldTs,
                            lc: oldLc,
                        };
                    }

                    // Call target state change handler
                    await target.onStateChange(dp, { old: oldState, new: state });

                    // Check subscription and trigger permissions efficiently
                    const isSubscribed = target.neverDeactivateTrigger || subscribed[i];
                    const isAllowed = allowed[i];

                    if (!isSubscribed || !isAllowed) {
                        if (debugLogEnabled && i === toLength - 1) {
                            this.log.debug(`Ignore trigger from state ${dp} not subscribed or not allowed!`);
                            this.log.debug(
                                `c: ${target.name} !c.neverDeactivateTrigger: ${!target.neverDeactivateTrigger} && ` +
                                    `!subscribed[${i}]: ${!subscribed[i]} || !allowed[${i}]: ${!allowed[i]}`,
                            );
                        }
                        continue;
                    }

                    // Handle parent/direct trigger routing
                    const parent = target.parent;
                    if (parent && target.triggerParent && !parent.unload && !parent.sleep) {
                        await parent.onStateTriggerSuperDoNotOverride?.(dp, target);
                    } else {
                        await target.onStateTriggerSuperDoNotOverride?.(dp, target);
                    }
                }
            } else if (debugLogEnabled) {
                this.log.debug(`Ignore trigger from state ${dp} ack is false!`);
            }
        } else if (this.stateDB[dp]) {
            // Fast path for stateDB updates
            const stateEntry = this.stateDB[dp];
            stateEntry.state = state as ioBroker.State;
            stateEntry.ts = state.ts;
        }

        // --- Primitive-Update-Pfad (nur Nicht-Objekte) -----------------------------
        // Early primitive check to avoid unnecessary processing
        const v = state.val;
        if (v !== null && v !== undefined && typeof v === 'object') {
            return;
        }

        // Handle adapter namespace states efficiently
        if (!state.ack && startsWithNamespace) {
            // Cache namespace replacement to avoid repeated string operations
            const namespacePrefix = `${adapterNamespace}.`;
            const id = dp.slice(namespacePrefix.length); // More efficient than replace()
            const libState = this.library.readdb(id);

            if (libState) {
                this.library.setdb(id, {
                    ...libState,
                    val: this.isStateValue(state.val) ? state.val : null,
                    ts: state.ts,
                    ack: state.ack,
                });

                // Forward to panels only if writable and controller exists
                if (libState.obj?.common?.write && this.adapter.controller) {
                    await this.adapter.controller.onLibraryStateChange(id, state);
                    const panels = this.adapter.controller.panels;
                    for (const panel of panels) {
                        await panel.onStateChange(id, state);
                    }
                }
            }
        }

        // System host notifications (less frequent, can stay as is)
        if (dp.startsWith('system.host') && this.adapter.controller) {
            await this.adapter.controller.systemNotification.onStateChange(dp, state as ioBroker.State);
        }
    }
    async setState(item: Dataitem, val: ioBroker.StateValue, writeable: boolean): Promise<void> {
        if (item.options.type === 'state' || item.options.type === 'triggered') {
            if (item.options.dp) {
                const ack = item.options.dp.startsWith(this.adapter.namespace);
                this.log.debug(`setState(${item.options.dp}, ${val}, ${ack})`);
                if (item.trueType() === 'number' && typeof val === 'string') {
                    val = parseFloat(val);
                } else if (item.trueType() === 'number' && typeof val === 'boolean') {
                    val = val ? 1 : 0;
                } else if (item.trueType() === 'boolean') {
                    val = !!val;
                }
                if (item.trueType() === 'string') {
                    val = String(val);
                }
                if (writeable) {
                    try {
                        await this.adapter.setForeignStateAsync(item.options.dp, val, ack);
                    } catch (e: any) {
                        this.log.error(
                            `Cannot write state ${item.options.dp} with value ${val}: ${typeof e === 'string' ? e : e.message}`,
                        );
                        // prevent further write attempts - also sets common.write of the item
                        item.writeable = false;
                        throw e;
                    }
                } else {
                    this.log.error(`Forbidden write attempts on a read-only state! id: ${item.options.dp}`);
                }
            }
        } else if (item.options.type === 'internal' || item.options.type === 'internalState') {
            if (this.triggerDB[item.options.dp]) {
                await this.setInternalState(item.options.dp, val, false);
            }
        }
    }

    /**
     * Set a internal state and trigger
     *
     * @param id something like 'cmd/blabla'
     * @param val Value
     * @param ack false use value/ true use func
     * @param common optional for first call
     * @param func optional for first call - a later call with func replaces the callback (new owner of the state)
     * @returns true if set
     */
    public async setInternalState(
        id: string,
        val: nsPanelStateVal,
        ack: boolean = false,
        common: ioBroker.StateCommon | undefined = undefined,
        func: getInternalFunctionType | undefined = undefined,
    ): Promise<boolean> {
        if (this.triggerDB[id] !== undefined) {
            if (func) {
                // registered again (page or panel created anew) - the callback of the new owner applies,
                // the old one may belong to a removed page
                this.triggerDB[id].f = func;
            }
            const f = this.triggerDB[id].f;

            const newState = {
                ...this.triggerDB[id].state,
                // if ack and function take value of function otherwise val
                val: ack && f ? ((await f(id, undefined)) ?? val) : val,
                ack: ack,
                ts: Date.now(),
            };

            // use this to trigger pages
            await this.onStateChange(id, newState);

            // here we trigger the state command
            // if we change this onStateTrigger change 'ne' not work correcty
            //f && (await f(id, this.triggerDB[id].state));

            return true;

            // create the db entry
        } else if (common) {
            if (this.adapter.config.debugLogStates) {
                this.log.debug(`Add internal state ${id} with ${JSON.stringify(common)}`);
            }
            this.triggerDB[id] = {
                state: { ts: Date.now(), val: null, ack: ack, from: '', lc: Date.now() },
                to: [],
                ts: Date.now(),
                subscribed: [],
                common: common,
                internal: true,
                f: func,
                triggerAllowed: [],
                change: [],
            };
        }
        return false;
    }

    /**
     * Create dataitems from a json (deep)
     *
     * @param data Json with configuration to create dataitems
     * @param parent Page etc.
     * @param target optional target
     * @param path optional path
     * @param options so far only constant to use in getState().read
     * @returns then json with values dataitem or undefined
     */
    async createDataItems(
        data: any,
        parent: any,
        target: any = {},
        path: string = 'data',
        options?: Record<string, string | number>,
    ): Promise<any> {
        for (const i in data) {
            const d = data[i];
            if (d === undefined) {
                continue;
            }
            if (typeof d === 'object' && !('type' in d)) {
                target[i] = await this.createDataItems(
                    d,
                    parent,
                    (target[i] ?? Array.isArray(d)) ? [] : {},
                    `${path}.${i}`,
                    options,
                );
            } else if (typeof d === 'object' && 'type' in d) {
                target[i] =
                    data[i] !== undefined
                        ? ((await Dataitem.create(
                              this.adapter,
                              { ...d, name: `${this.name}.${parent.name}.${i}.${path}`, constants: options },
                              parent,
                              this,
                          )) ?? undefined)
                        : undefined;
                if (target[i] !== undefined && !(await (target[i] as Dataitem).isValidAndInit())) {
                    target[i] = undefined;
                }
            }
        }
        if (Object.keys(target).length === 0) {
            return undefined;
        }
        return target;
    }

    /**
     * Temporäes Datenobject zum speichern aller Enums und Objecte
     */
    static TempObjectDB: {
        data: Record<string, ioBroker.Object> | undefined;
        keys: string[];
        enums: Record<string, ioBroker.EnumObject> | undefined;
        /** the running load of all objects - panels start in parallel and share it */
        loading?: Promise<void>;
        /** keys found by a dpInit (type and text of the search), the same search runs very often on a start */
        hits?: Map<string, string[]>;
        /**
         * the objects of type device, channel and folder - `data` holds the states only; loaded on demand by the list
         * items of room enums (names of the devices), see {@link getAllObjectsAndEnums}
         */
        parents?: Promise<Record<string, ioBroker.Object>>;
    } = {
        data: undefined,
        keys: [],
        enums: undefined,
    };
    static tempObjectDBTimeout: ioBroker.Timeout | undefined;
    static getTempObjectDB(adapter: NspanelLovelaceUi): typeof StatesControler.TempObjectDB {
        if (StatesControler.tempObjectDBTimeout) {
            adapter.clearTimeout(StatesControler.tempObjectDBTimeout);
        }
        if (!adapter.unload) {
            StatesControler.tempObjectDBTimeout = adapter.setTimeout(() => {
                if (adapter.unload) {
                    return;
                }
                StatesControler.tempObjectDBTimeout = undefined;
                StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
            }, 20_000);
        }
        return StatesControler.TempObjectDB;
    }

    /**
     * Loads all objects and the enums into the temporary database. The data is set last, all at once: while it is
     * missing other callers wait for this load.
     *
     * @param tempObjectDB the database to fill
     */
    private async loadTempObjectDB(tempObjectDB: typeof StatesControler.TempObjectDB): Promise<void> {
        const data = await this.adapter.getForeignObjectsAsync(`*`);
        if (!data) {
            throw new Error('getObjects fail. Critical Error!');
        }
        const temp = await this.adapter.getEnumsAsync(['rooms', 'functions']);
        tempObjectDB.enums = { ...temp['enum.rooms'], ...temp['enum.functions'] };
        tempObjectDB.keys = Object.keys(data);
        tempObjectDB.hits = undefined;
        tempObjectDB.data = data;
    }

    /**
     * Filterfunktion umso genauer die Filter um so weniger Ressourcen werden verbraucht.
     *
     * @param dpInit string RegExp oder '' für aus; string wird mit include verwendet.
     * @param enums string, string[], RegExp als String übergeben oder ein String der mit include verwenden wird.
     * @returns 2 arrays keys: gefilterte keys und data: alle Objekte...
     */
    async getFilteredObjects(dpInit: string | RegExp, enums?: string | string[]): Promise<typeof result> {
        const tempObjectDB = StatesControler.getTempObjectDB(this.adapter);
        if (!tempObjectDB.data) {
            tempObjectDB.loading ??= this.loadTempObjectDB(tempObjectDB);
            try {
                await tempObjectDB.loading;
            } finally {
                tempObjectDB.loading = undefined;
            }
        }
        const result: { data: Record<string, ioBroker.Object> | undefined; keys: string[] } = {
            data: tempObjectDB.data,
            keys: tempObjectDB.keys,
        };
        if (dpInit) {
            const search = `${typeof dpInit}:${String(dpInit)}`;
            tempObjectDB.hits ??= new Map();
            let hits = tempObjectDB.hits.get(search);
            if (!hits) {
                hits =
                    typeof dpInit !== 'string'
                        ? tempObjectDB.keys.filter(a => a.match(dpInit) !== null)
                        : tempObjectDB.keys.filter(a => a.includes(dpInit));
                tempObjectDB.hits.set(search, hits);
            }
            result.keys = hits;
        }
        if (enums && tempObjectDB.enums) {
            if (typeof enums === 'string') {
                enums = [enums];
            }
            let r: string[] | undefined;
            for (const e of enums) {
                const regexp = getRegExp(e);
                let t: string[] = [];
                for (const a in tempObjectDB.enums) {
                    if ((!regexp && a.includes(e)) || (regexp && a.match(regexp) !== null)) {
                        if (
                            tempObjectDB.enums[a] &&
                            tempObjectDB.enums[a].common &&
                            tempObjectDB.enums[a].common.members
                        ) {
                            t = t.concat(tempObjectDB.enums[a].common.members);
                        }
                    }
                }
                if (!r) {
                    r = t;
                } else {
                    r = r.filter(a => t.indexOf(a) !== -1);
                }
            }
            result.keys = result.keys.filter(a => r && r.some(b => a.startsWith(b)));
        }
        return result;
    }

    /**
     * All objects and the enums (rooms, functions) of the temporary database, loaded like {@link getFilteredObjects}
     * (list items of room enums, src/lib/pages/enum-list.ts). The database holds the states only.
     *
     * @param withParents also the objects of type device, channel and folder (loaded once per database)
     * @returns the objects and the enums by id, empty when the load failed
     */
    async getAllObjectsAndEnums(withParents = false): Promise<{
        data: Record<string, ioBroker.Object>;
        enums: Record<string, ioBroker.EnumObject>;
        parents: Record<string, ioBroker.Object>;
    }> {
        const result = await this.getFilteredObjects('');
        const tempObjectDB = StatesControler.getTempObjectDB(this.adapter);
        const enums = tempObjectDB.enums;
        let parents: Record<string, ioBroker.Object> = {};
        if (withParents) {
            tempObjectDB.parents ??= this.loadParentObjects();
            parents = await tempObjectDB.parents;
        }
        return { data: result.data ?? {}, enums: enums ?? {}, parents };
    }

    /**
     * The objects of type device, channel and folder (the temporary database holds the states only).
     *
     * @returns the objects by id
     */
    private async loadParentObjects(): Promise<Record<string, ioBroker.Object>> {
        const parents: Record<string, ioBroker.Object> = {};
        for (const type of ['device', 'channel', 'folder'] as const) {
            try {
                const view = await this.adapter.getObjectViewAsync('system', type, {});
                for (const row of view?.rows ?? []) {
                    if (row.value) {
                        parents[row.id] = row.value;
                    }
                }
            } catch (e) {
                this.log.warn(`Cannot read the objects of type ${type}: ${String(e)}`);
            }
        }
        return parents;
    }

    /**
     * Retrieves the ID of a state automatically based on the provided options.
     *
     * @param options - Configuration for the automatic state lookup.
     * @param options.dpInit - The initial data point, either a string or a regular expression.
     * @param options.role - The expected role of the state, either a single StateRole or an array of roles.
     * @param options.enums - One or more enum IDs that the state should belong to.
     * @param options.regexp - A regular expression to match the state ID.
     * @param options.triggered - If true, the returned object will be of type "triggered" instead of "state".
     * @param options.writeable - If true, only writeable states will be considered.
     * @param options.commonType - The expected common type of the state, either a single type or an array of types.
     * @param options.warnIfNoStates - false: no warning when dpInit has no states at all (default true).
     * @returns A promise that resolves to a `DataItemsOptions` object if a matching state is found,
     * otherwise `undefined`.
     */
    async getIdbyAuto(options: {
        dpInit: string | RegExp;
        role?: StateRole | StateRole[];
        enums?: string | string[];
        regexp?: RegExp;
        triggered?: boolean;
        writeable?: boolean;
        commonType?: ioBroker.CommonType | ioBroker.CommonType[] | '';
        /** false: no warning when dpInit has no states at all (role whose datapoints are all optional) */
        warnIfNoStates?: boolean;
    }): Promise<NSPanel.DataItemsOptions | undefined> {
        const {
            dpInit,
            role = '',
            enums = '',
            regexp,
            triggered,
            writeable,
            commonType = '',
            warnIfNoStates = true,
        } = options;

        const status = { ok: true };
        let item: NSPanel.DataItemsOptions | undefined;
        if (triggered) {
            item = {
                type: 'triggered',
                role,
                dp: '',
                mode: 'auto',
                regexp,
                writeable,
                commonType,
            };
        } else {
            item = {
                type: 'state',
                role,
                dp: '',
                mode: 'auto',
                regexp,
                writeable,
                commonType,
            };
        }
        const data = await this.getDataItemsFromAuto(dpInit, { item: item }, '', enums, status, true, warnIfNoStates);
        if (status.ok && data && data.item && data.item.dp) {
            return item;
        }
        return undefined;
    }

    async getDataItemsFromAuto(
        dpInit: string | RegExp,
        data: any,
        appendix?: string,
        enums: string | string[] = '',
        status?: { ok: boolean },
        ignoreMultiple: boolean = false,
        warnIfNoStates: boolean = true,
    ): Promise<any> {
        if (dpInit === '' && enums === undefined) {
            return data;
        }
        const tempObjectDB = await this.getFilteredObjects(dpInit, enums);
        if (tempObjectDB.data) {
            for (const i in data) {
                const t = data[i];
                if (t === undefined) {
                    continue;
                }
                if (typeof t === 'object' && !('type' in t)) {
                    data[i] = await this.getDataItemsFromAuto(
                        dpInit,
                        t,
                        appendix,
                        enums,
                        status,
                        false,
                        warnIfNoStates,
                    );
                } else if (typeof t === 'object' && 'type' in t) {
                    const d = t as NSPanel.DataItemsOptions;
                    let found = false;
                    if ((d.type !== 'triggered' && d.type !== 'state') || !d.mode || d.mode !== 'auto') {
                        continue;
                    }
                    if (tempObjectDB.keys.length === 0 && warnIfNoStates) {
                        this.log.warn(`Dont finds states for ${dpInit} dpinit is ${typeof dpInit}`);
                    }
                    for (const role of Array.isArray(d.role) ? d.role : [d.role || '']) {
                        //throw new Error(`${d.dp} has a unkowned role ${d.role}`);
                        for (const commonType of Array.isArray(d.commonType) ? d.commonType : [d.commonType || '']) {
                            for (const id of tempObjectDB.keys) {
                                const obj: ioBroker.Object = tempObjectDB.data[id];

                                if (
                                    obj &&
                                    obj.common &&
                                    obj.type === 'state' &&
                                    (d.dp === '' || id.includes(d.dp)) &&
                                    (role === '' || obj.common.role === role) &&
                                    (!commonType || obj.common.type === commonType) &&
                                    (!d.writeable || obj.common.write === d.writeable) &&
                                    (!d.regexp || id.match(d.regexp) !== null)
                                ) {
                                    if (found) {
                                        if (!ignoreMultiple) {
                                            this.log.warn(
                                                `Found more as 1 state for role ${role} in ${dpInit} with .dp: ${
                                                    d.dp ? d.dp.toString() : 'empty'
                                                } and .regexp: ${d.regexp ? d.regexp.toString() : 'empty'}`,
                                            );
                                        }
                                        break;
                                    }
                                    d.dp = id;
                                    d.mode = 'done';
                                    found = true;
                                }
                            }
                            if (found) {
                                break;
                            }
                        }
                        if (found) {
                            break;
                        }
                    }
                    if (!found) {
                        if (d.required) {
                            status && (status.ok = false);
                            this.log.warn(
                                `No state found for role ${JSON.stringify(d.role)} in ${dpInit.toString()} with with .dp: ${
                                    d.dp ? d.dp.toString() : 'empty'
                                } and .regexp: ${d.regexp ? d.regexp.toString() : 'empty'}`,
                            );
                        }
                        data[i] = undefined;
                    }
                }
            }
        }
        return data;
    }

    async getObjectAsync(id: string): Promise<ioBroker.Object | null> {
        if (this.objectDatabase[id] !== undefined) {
            return this.objectDatabase[id];
        } else if (this.triggerDB[id] != undefined && this.triggerDB[id].internal) {
            return { _id: '', type: 'state', common: this.triggerDB[id].common, native: {} };
        }
        const obj = await this.adapter.getForeignObjectAsync(id);
        this.objectDatabase[id] = obj ?? null;
        return obj ?? null;
    }
}
