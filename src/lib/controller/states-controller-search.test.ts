import { expect } from 'chai';
import { StatesControler } from './states-controller';

/* eslint-disable @typescript-eslint/explicit-function-return-type */
function setup(ids: string[]) {
    const count = { loads: 0, intervals: 0, cleared: 0, timeoutsCleared: 0, fail: false };
    const adapter = {
        log: { debug() {}, info() {}, warn() {}, error() {}, silly() {} },
        config: {},
        unload: false,
        library: {},
        setInterval: () => ++count.intervals,
        clearInterval: () => {
            count.cleared++;
        },
        setTimeout: () => 1,
        clearTimeout: () => {
            count.timeoutsCleared++;
        },
        getForeignObjectsAsync: async () => {
            count.loads++;
            await new Promise(resolve => setImmediate(resolve));
            if (count.fail) {
                throw new Error('db');
            }
            return Object.fromEntries(ids.map(id => [id, { _id: id, type: 'state', common: {} }]));
        },
        getEnumsAsync: async () => ({
            'enum.rooms': { 'enum.rooms.a': { common: { members: ['x.0.a'] } } },
            'enum.functions': {},
        }),
    };
    return { count, create: () => new StatesControler(adapter as never) };
}

describe('StatesControler: search in all objects', () => {
    const reset = (): void => {
        StatesControler.TempObjectDB = { data: undefined, keys: [], enums: undefined };
        StatesControler.tempObjectDBTimeout = undefined;
    };
    beforeEach(reset);
    afterEach(reset);

    it('loads the objects once for parallel searches, also of several instances', async () => {
        const { count, create } = setup(['x.0.a', 'x.0.b']);
        const [a, b] = [create(), create()];
        const results = await Promise.all([a.getFilteredObjects('x.0.a'), b.getFilteredObjects('x.0.b')]);
        expect(count.loads).to.equal(1);
        expect(results.map(r => r.keys)).to.deep.equal([['x.0.a'], ['x.0.b']]);
    });

    it('loads again after a failed load', async () => {
        const { count, create } = setup(['x.0.a']);
        const s = create();
        count.fail = true;
        const failed = await Promise.allSettled([s.getFilteredObjects('x'), s.getFilteredObjects('x')]);
        expect(failed.map(f => f.status)).to.deep.equal(['rejected', 'rejected']);
        count.fail = false;
        expect((await s.getFilteredObjects('x')).keys).to.deep.equal(['x.0.a']);
    });

    it('keeps the hits of a search, text and regexp of the same spelling stay apart', async () => {
        const { create } = setup(['x.0.a', 'x/0/a', '/x.0/']);
        const s = create();
        const first = await s.getFilteredObjects(/x.0/);
        expect((await s.getFilteredObjects(/x.0/)).keys).to.equal(first.keys);
        expect(first.keys).to.deep.equal(['x.0.a', 'x/0/a', '/x.0/']);
        expect((await s.getFilteredObjects('/x.0/')).keys).to.deep.equal(['/x.0/']);
        expect((await s.getFilteredObjects(/X.0/i)).keys).to.have.length(3);
    });

    it('an enum filter does not change the kept hits', async () => {
        const { create } = setup(['x.0.a', 'x.0.b']);
        const s = create();
        expect((await s.getFilteredObjects('x.0', 'rooms')).keys).to.deep.equal(['x.0.a']);
        expect((await s.getFilteredObjects('x.0')).keys).to.deep.equal(['x.0.a', 'x.0.b']);
    });

    it('delete ends the intervals of the instance but not the shared timer of the object cache', async () => {
        const { count, create } = setup(['x.0.a']);
        const s = create();
        await s.getFilteredObjects('x');
        const before = count.timeoutsCleared;
        await s.delete();
        expect(count.cleared).to.equal(count.intervals);
        expect(count.timeoutsCleared).to.equal(before);
    });
});
