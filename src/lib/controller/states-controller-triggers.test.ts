/**
 * Trigger database of the states controller: deletePageLoop runs one after another (several panels change page at the
 * same time), the lookup maps lose the receivers of unloaded pages, the parent branch of activateTrigger uses its map,
 * and Dataitem.getState keeps the cached state untouched when a read script changes the value in place.
 */
import { expect } from 'chai';
import { StatesControler } from './states-controller';
import { Dataitem } from './data-item';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import type { BaseTriggeredPage } from '../classes/baseClassPage';

const NS = 'nspanel-lovelace-ui.0';

/** test double of a page / page item */
type FakeTarget = {
    name: string;
    unload: boolean;
    sleep: boolean;
    neverDeactivateTrigger: boolean;
    triggerParent: boolean;
    parent: FakeTarget | undefined;
    basePanel: { name: string; unload: boolean };
    onStateTriggerSuperDoNotOverride: (dp: string) => Promise<boolean>;
    onStateChange: () => Promise<void>;
};

type Env = {
    states: StatesControler;
    adapter: NspanelLovelaceUi;
    /** subscribe/unsubscribe calls in order, `+id` / `-id` */
    calls: string[];
    /** true: subscribe/unsubscribe of this call wait for {@link release} */
    gate: (call: string) => boolean;
    setGate: (gate: (call: string) => boolean) => void;
    /** lets all waiting calls finish and gives the callers time to go on */
    release: () => Promise<void>;
    values: Record<string, unknown>;
};

/**
 * @param v candidate
 * @returns true if it can stand in for the adapter
 */
function isAdapter(v: unknown): v is NspanelLovelaceUi {
    return typeof v === 'object' && v !== null && 'namespace' in v && 'setTimeout' in v && 'log' in v;
}

/**
 * @param v candidate
 * @returns true if it can stand in for a page or page item
 */
function isPage(v: unknown): v is BaseTriggeredPage {
    return typeof v === 'object' && v !== null && 'onStateTriggerSuperDoNotOverride' in v && 'basePanel' in v;
}

/**
 * @returns a macrotask later
 */
function tick(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
}

/**
 * A states controller on a fake adapter, every id `x.0.*` exists as a state.
 *
 * @returns the environment
 */
function setupEnv(): Env {
    const noop = (): void => undefined;
    const calls: string[] = [];
    const waiting: (() => void)[] = [];
    const values: Record<string, unknown> = {};
    let gate: (call: string) => boolean = () => false;
    const record = async (call: string): Promise<void> => {
        if (gate(call)) {
            await new Promise<void>(resolve => waiting.push(resolve));
        }
        calls.push(call);
    };
    const fake = {
        namespace: NS,
        unload: false,
        language: 'en',
        library: { getTranslation: (s: string): string => s },
        config: {},
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        setInterval: (): undefined => undefined,
        clearInterval: noop,
        setTimeout: (): undefined => undefined,
        clearTimeout: noop,
        getForeignObjectAsync: async (id: string): Promise<ioBroker.Object | null> => ({
            _id: id,
            type: 'state',
            common: { name: id, type: 'mixed', role: 'state', read: true, write: true },
            native: {},
        }),
        getForeignStateAsync: async (
            id: string,
        ): Promise<{ val: unknown; ack: boolean; ts: number; lc: number; from: string }> => ({
            val: id in values ? structuredClone(values[id]) : 0,
            ack: true,
            ts: 1,
            lc: 1,
            from: '',
        }),
        subscribeForeignStatesAsync: async (id: string): Promise<void> => record(`+${id}`),
        unsubscribeForeignStatesAsync: async (id: string): Promise<void> => record(`-${id}`),
        subscribeForeignObjectsAsync: async (): Promise<void> => undefined,
        unsubscribeForeignObjectsAsync: async (): Promise<void> => undefined,
        setForeignStateAsync: async (): Promise<void> => undefined,
    };
    if (!isAdapter(fake)) {
        throw new Error('fake adapter incomplete');
    }
    const release = async (): Promise<void> => {
        for (let round = 0; round < 20; round++) {
            for (const resolve of waiting.splice(0)) {
                resolve();
            }
            await tick();
        }
    };
    return {
        states: new StatesControler(fake),
        adapter: fake,
        calls,
        gate: call => gate(call),
        setGate: g => {
            gate = g;
        },
        release,
        values,
    };
}

/**
 * @param name name
 * @param parent parent page
 * @returns a fake page or page item
 */
function fakeTarget(name: string, parent?: FakeTarget): FakeTarget {
    return {
        name,
        unload: false,
        sleep: false,
        neverDeactivateTrigger: false,
        triggerParent: false,
        parent,
        basePanel: { name: 'panel', unload: false },
        onStateTriggerSuperDoNotOverride: async (): Promise<boolean> => true,
        onStateChange: async (): Promise<void> => undefined,
    };
}

/**
 * @param target fake
 * @returns the fake as receiver type
 */
function asPage(target: FakeTarget): BaseTriggeredPage {
    if (!isPage(target)) {
        throw new Error('fake receiver incomplete');
    }
    return target;
}

/**
 * @param env environment
 * @returns the ids per receiver of the target map, by receiver name
 */
function targetMap(env: Env): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (const [target, ids] of env.states['targetToTriggerMap']) {
        result[target.name] = [...ids].sort();
    }
    return result;
}

/**
 * @param env environment
 * @returns the ids per parent of the parent map, by parent name
 */
function parentMap(env: Env): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (const [parent, ids] of env.states['parentToTriggerMap']) {
        result[parent.name] = [...ids].sort();
    }
    return result;
}

const A = 'x.0.a';
const B = 'x.0.b';
const C = 'x.0.c';
const D = 'x.0.d';

describe('lib/controller/states-controller - deletePageLoop at the same time', () => {
    it('two runs at the same time do not throw and the subscriptions blocked meanwhile are made afterwards', async () => {
        const env = setupEnv();
        const p1 = fakeTarget('p1');
        const p2 = fakeTarget('p2');
        await env.states.setTrigger(A, asPage(p1));
        await env.states.setTrigger(B, asPage(p1));
        p1.unload = true;

        // the unsubscriptions and the subscriptions after them wait
        env.setGate(() => true);
        const first = env.states.deletePageLoop();
        await tick();
        // a new trigger while the first run unsubscribes: blocked until the run is done
        await env.states.setTrigger(C, asPage(p2));
        expect(env.calls).to.not.include(`+${C}`);
        // second run - before, it took the list of blocked subscriptions away from the first one
        const second = env.states.deletePageLoop();
        await env.release();
        await Promise.all([first, second]);

        expect(env.calls).to.include(`+${C}`);
        expect(env.calls.indexOf(`+${C}`)).to.be.greaterThan(env.calls.indexOf(`-${A}`));
        expect(env.calls.indexOf(`+${C}`)).to.be.greaterThan(env.calls.indexOf(`-${B}`));
        expect(env.states['blockedSubscriptions']).to.equal(undefined);
        expect(env.states.existsState(A)).to.equal(false);
        expect(env.states.existsState(C)).to.equal(true);
    });

    it('a run waits for the one before and both finish, also with a subscription in flight', async () => {
        const env = setupEnv();
        const p1 = fakeTarget('p1');
        const p2 = fakeTarget('p2');
        await env.states.setTrigger(A, asPage(p1));
        p1.unload = true;

        // only the subscription of the blocked id waits: the first run hangs in its catch-up loop
        env.setGate(call => call === `+${C}`);
        const first = env.states.deletePageLoop();
        await env.states.setTrigger(C, asPage(p2));
        await tick();
        const second = env.states.deletePageLoop();
        const third = env.states.deletePageLoop();
        await env.release();
        await Promise.all([first, second, third]);

        expect(env.calls.filter(c => c === `+${C}`)).to.have.length(1);
        expect(env.states['blockedSubscriptions']).to.equal(undefined);
    });

    it('a trigger deactivated during the run is not subscribed afterwards', async () => {
        const env = setupEnv();
        const p1 = fakeTarget('p1');
        const p2 = fakeTarget('p2');
        await env.states.setTrigger(A, asPage(p1));
        p1.unload = true;

        env.setGate(call => call === `-${A}`);
        const run = env.states.deletePageLoop();
        await tick();
        await env.states.setTrigger(C, asPage(p2));
        await env.states.activateTrigger(asPage(p2));
        await env.states.deactivateTrigger(asPage(p2));
        await env.release();
        await run;

        // activate subscribes, deactivate unsubscribes and takes it out of the blocked list - the run adds nothing
        expect(env.calls.filter(c => c.endsWith(C))).to.deep.equal([`+${C}`, `-${C}`]);
    });
});

describe('lib/controller/states-controller - lookup maps after a page is gone', () => {
    it('removes exactly the receivers of unloaded pages, the living ones stay', async () => {
        const env = setupEnv();
        const page = fakeTarget('page');
        const p1 = fakeTarget('p1', page);
        const p2 = fakeTarget('p2', page);
        const p3 = fakeTarget('p3');
        const p4 = fakeTarget('p4');
        for (const target of [p1, p2, p3]) {
            await env.states.setTrigger(A, asPage(target));
        }
        await env.states.setTrigger(B, asPage(p1));
        await env.states.setTrigger(B, asPage(p4));
        await env.states.setTrigger(C, asPage(p1));

        p1.unload = true;
        await env.states.deletePageLoop();

        // before, the target after the splice was taken: p2 left the map, p1 stayed
        expect(targetMap(env)).to.deep.equal({ p2: [A], p3: [A], p4: [B] });
        // A keeps p2 with the same parent, B and C have no receiver with parent page anymore
        expect(parentMap(env)).to.deep.equal({ page: [A] });
        expect(env.states.existsState(C)).to.equal(false);

        p2.unload = true;
        p3.unload = true;
        p4.unload = true;
        await env.states.deletePageLoop();
        expect(targetMap(env)).to.deep.equal({});
        expect(parentMap(env)).to.deep.equal({});
        expect(env.states.existsState(A)).to.equal(false);
        expect(env.states.existsState(B)).to.equal(false);
    });

    it('removes the receivers of internal states that go with their function', async () => {
        const env = setupEnv();
        const page = fakeTarget('page');
        const item = fakeTarget('item', page);
        const other = fakeTarget('other');
        const common: ioBroker.StateCommon = { name: '', type: 'string', role: 'text', read: true, write: true };
        const f = async (): Promise<null> => null;
        await env.states.setInternalState('panel/cmd/x', '', true, common, f);
        await env.states.setTrigger('panel/cmd/x', asPage(item), true);
        await env.states.setTrigger(A, asPage(other));

        await env.states.deletePageLoop(f);

        expect(env.states.existsState('panel/cmd/x')).to.equal(false);
        expect(targetMap(env)).to.deep.equal({ other: [A] });
        expect(parentMap(env)).to.deep.equal({});
    });
});

describe('lib/controller/states-controller - parent branch of activateTrigger', () => {
    /**
     * The entries the loop over the whole triggerDB activated before: first receiver with this parent, not yet
     * subscribed, trigger allowed.
     *
     * @param env environment
     * @param parent the page
     * @returns id and index per entry
     */
    function expectedByScan(env: Env, parent: FakeTarget): string[] {
        const result: string[] = [];
        const db = env.states['triggerDB'];
        for (const id in db) {
            const entry = db[id];
            const index = entry.to.findIndex(a => a.parent && a.parent === asPage(parent));
            if (index !== -1 && !entry.subscribed[index] && entry.triggerAllowed[index]) {
                result.push(`${id}#${index}`);
            }
        }
        return result.sort();
    }

    /**
     * @param env environment
     * @returns id and index of every subscribed receiver
     */
    function subscribed(env: Env): string[] {
        const result: string[] = [];
        const db = env.states['triggerDB'];
        for (const id in db) {
            db[id].subscribed.forEach((s, i) => s && result.push(`${id}#${i}`));
        }
        return result.sort();
    }

    it('activates the same entries as the loop over all triggers', async () => {
        const env = setupEnv();
        const page = fakeTarget('page');
        const otherPage = fakeTarget('otherPage');
        const i1 = fakeTarget('i1', page);
        const i2 = fakeTarget('i2', page);
        const i3 = fakeTarget('i3', otherPage);
        const i4 = fakeTarget('i4', page);
        const lone = fakeTarget('lone');
        // A: two items of page, the first one counts
        await env.states.setTrigger(A, asPage(lone));
        await env.states.setTrigger(A, asPage(i1));
        await env.states.setTrigger(A, asPage(i2));
        // B: only an item of another page
        await env.states.setTrigger(B, asPage(i3));
        // C: item of page without trigger permission
        await env.states.setTrigger(C, asPage(i4), false, false);
        // D: item of page, already active
        await env.states.setTrigger(D, asPage(i2));
        await env.states.activateTrigger(asPage(i2));

        const before = subscribed(env);
        const expected = expectedByScan(env, page);
        expect(expected).to.deep.equal([`${A}#1`]);

        await env.states.activateTrigger(asPage(page));

        expect(subscribed(env)).to.deep.equal([...before, ...expected].sort());
        expect(env.calls).to.include(`+${A}`);
    });

    it('finds the entries of the parent also after a receiver of the same parent left', async () => {
        const env = setupEnv();
        const page = fakeTarget('page');
        const i1 = fakeTarget('i1', page);
        const i2 = fakeTarget('i2', page);
        await env.states.setTrigger(A, asPage(i1));
        await env.states.setTrigger(A, asPage(i2));
        i1.unload = true;
        await env.states.deletePageLoop();

        await env.states.activateTrigger(asPage(page));
        expect(subscribed(env)).to.deep.equal([`${A}#0`]);
        expect(env.states['triggerDB'][A].to[0]).to.equal(i2);
    });
});

describe('lib/controller/data-item - getState copy', () => {
    it('a read script that changes an array in place does not change the cached state', async () => {
        const env = setupEnv();
        env.values[A] = [1, 2, 3];
        const item = new Dataitem(
            env.adapter,
            { type: 'state', dp: A, read: 'val.push(99); return val;' },
            asPage(fakeTarget('page')),
            env.states,
        );
        const first = await item.getState();
        const second = await item.getState();
        expect(first?.val).to.deep.equal([1, 2, 3, 99]);
        expect(second?.val).to.deep.equal([1, 2, 3, 99]);
        const cached = await env.states.getState(A);
        expect(cached?.val).to.deep.equal([1, 2, 3]);
    });

    it('an object value is copied as well, other fields stay', async () => {
        const env = setupEnv();
        env.values[A] = { r: 1, g: 2, b: 3 };
        const item = new Dataitem(
            env.adapter,
            { type: 'state', dp: A, read: 'val.r = 255; return val;' },
            asPage(fakeTarget('page')),
            env.states,
        );
        const result = await item.getState();
        expect(result).to.include({ ack: true, ts: 1, lc: 1, from: '' });
        expect(result?.val).to.deep.equal({ r: 255, g: 2, b: 3 });
        const cached = await env.states.getState(A);
        expect(cached?.val).to.deep.equal({ r: 1, g: 2, b: 3 });
    });
});
