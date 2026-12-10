/**
 * `Library.setCommonStates`: the `common.states` of a list built from the configuration (navigation points) replace
 * the stored list - `extendObject` alone merges them, and a deleted page would stay offered for ever.
 */
import { expect } from 'chai';
import { Library } from './library';

const noop = (): void => undefined;

interface Recorder {
    library: Library;
    /** `get`, `extend` (`extend:clear` for `common.states: null`) in the order they happened */
    calls: string[];
    /** the object as the mocked database holds it */
    stored: () => Record<string, unknown> | null;
}

/**
 * @param value anything
 * @returns true for a plain object
 */
function isPlain(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The merge of the objects database (`extend(true, old, new)` of the package `node.extend`): objects are merged
 * deeply, everything else - null as well - is taken over.
 *
 * @param target the stored object, changed in place
 * @param source the part to merge
 * @returns the target
 */
function deepExtend(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
    for (const [key, value] of Object.entries(source)) {
        if (value === undefined) {
            continue;
        }
        const old = target[key];
        if (isPlain(value)) {
            target[key] = deepExtend(isPlain(old) ? old : {}, value);
        } else {
            target[key] = structuredClone(value);
        }
    }
    return target;
}

/**
 * @param existing the stored object, null = none yet
 * @returns a library with a mocked adapter and its recorders
 */
function setup(existing: ioBroker.StateObject | null): Recorder {
    const calls: string[] = [];
    let stored: Record<string, unknown> | null = existing ? JSON.parse(JSON.stringify(existing)) : null;
    const adapter = {
        name: 'nspanel-lovelace-ui',
        instance: 0,
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        getObjectAsync: async (): Promise<Record<string, unknown> | null> => {
            calls.push('get');
            return Promise.resolve(stored ? structuredClone(stored) : null);
        },
        extendObject: async (_id: string, part: Record<string, unknown>): Promise<void> => {
            const common = part.common;
            calls.push(isPlain(common) && common.states === null ? 'extend:clear' : 'extend');
            stored = deepExtend(stored ?? {}, JSON.parse(JSON.stringify(part)));
            return Promise.resolve();
        },
        setState: async (): Promise<void> => Promise.resolve(),
    };
    const library = Object.create(Library.prototype) as Library;
    Object.assign(library, {
        adapter,
        log: adapter.log,
        stateDataBase: {},
        forbiddenDirs: [],
        defaults: { updateStateOnChangeOnly: false },
        getTranslationObj: async (s: string): Promise<string> => Promise.resolve(s),
        getTranslationStatesObj: async (s: Record<string, string>): Promise<Record<string, string>> =>
            Promise.resolve(s),
    });
    return { library, calls, stored: () => stored };
}

/**
 * @param r the recorder
 * @returns `common` of the stored object
 */
function storedCommon(r: Recorder): Record<string, unknown> {
    const obj = r.stored();
    return obj && isPlain(obj.common) ? obj.common : {};
}

/**
 * @param states the list of navigation points
 * @returns the object definition of `cmd.goToNavigationPoint` with this list
 */
function definition(states: Record<string, string>): ioBroker.StateObject {
    return {
        _id: '',
        type: 'state',
        common: {
            name: 'StateObjects.navigateToPage',
            type: 'string',
            role: 'level.text',
            read: true,
            write: true,
            states,
        },
        native: {},
    };
}

const id = 'panels.A0.cmd.goToNavigationPoint';

describe('lib/controller/library - setCommonStates', () => {
    it('empties the stored list first, then writes the new one: a deleted page is gone, custom stays', async () => {
        const old = definition({ main: 'main', old1: 'old1', old2: 'old2' });
        old.common.custom = { 'history.0': { enabled: true } };
        const r = setup(old);
        await r.library.setCommonStates(id, { main: 'main', thermo: 'thermo' });
        expect(r.calls).to.deep.equal(['get', 'extend:clear', 'extend']);
        expect(storedCommon(r).states).to.deep.equal({ main: 'main', thermo: 'thermo' });
        expect(storedCommon(r).custom).to.deep.equal({ 'history.0': { enabled: true } });
        expect(storedCommon(r).name).to.equal('StateObjects.navigateToPage');
    });

    it('hands the translated list over', async () => {
        const r = setup(definition({ main: 'main' }));
        Object.assign(r.library, {
            getTranslationStatesObj: async (s: Record<string, string>): Promise<Record<string, string>> =>
                Promise.resolve(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, `t:${v}`]))),
        });
        await r.library.setCommonStates(id, { main: 'main' });
        expect(storedCommon(r).states).to.deep.equal({ main: 't:main' });
    });

    it('updates the cached object of the library', async () => {
        const old = definition({ main: 'main', old: 'old' });
        const r = setup(old);
        r.library.setdb(id, 'state', 'main', 'string', true, Date.now(), structuredClone(old), true);
        await r.library.setCommonStates(id, { main: 'main', b: 'b' });
        const cached = r.library.readdb(id)?.obj;
        expect(cached?.type === 'state' ? cached.common.states : undefined).to.deep.equal({ main: 'main', b: 'b' });
    });

    it('leaves a missing object alone - writedp creates it with the list', async () => {
        const r = setup(null);
        await r.library.setCommonStates(id, { main: 'main' });
        expect(r.calls).to.deep.equal(['get']);
        expect(r.stored()).to.equal(null);
        await r.library.writedp(id, 'main', definition({ main: 'main' }));
        expect(storedCommon(r).states).to.deep.equal({ main: 'main' });
    });

    it('writedp alone keeps merging - the reason for setCommonStates', async () => {
        const r = setup(definition({ main: 'main', old: 'old' }));
        r.library.setdb(id, 'state', 'main', 'string', true, Date.now(), undefined, true);
        await r.library.writedp(id, 'main', definition({ main: 'main' }));
        expect(r.calls).to.deep.equal(['extend']);
        expect(storedCommon(r).states).to.deep.equal({ main: 'main', old: 'old' });
    });
});

describe('lib/controller/library - writedp and shared definitions', () => {
    it('never writes _id, name or states into the given definition - new and known objects', async () => {
        const r = setup(null);
        Object.assign(r.library, {
            getTranslationObj: async (s: string): Promise<Record<string, string>> => Promise.resolve({ en: s }),
            getTranslationStatesObj: async (s: Record<string, string>): Promise<Record<string, string>> =>
                Promise.resolve(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, `t:${v}`]))),
        });
        const shared = definition({ main: 'main' });
        const before = structuredClone(shared);
        await r.library.writedp('panels.A0.cmd.mainNavigationPoint', 'main', shared);
        r.library.setdb(
            'panels.B0.cmd.mainNavigationPoint',
            'state',
            'main',
            'string',
            true,
            Date.now(),
            undefined,
            true,
        );
        await r.library.writedp('panels.B0.cmd.mainNavigationPoint', 'main', shared);
        expect(shared).to.deep.equal(before);
        expect(storedCommon(r).name).to.deep.equal({ en: 'StateObjects.navigateToPage' });
        expect(storedCommon(r).states).to.deep.equal({ main: 't:main' });
    });
});
