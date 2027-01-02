import { expect } from 'chai';
import { Navigation, PAGE_SWITCH_MAX_WAIT_MS } from './navigation';
import { systemNavigation } from '../templates/system-templates';

const noop = (): void => undefined;

interface Fixture {
    nav: any;
    /** what the panel did, in order: `start <page>` and `end <page>` of setActivePage, `screensaver`, `popup` */
    calls: string[];
    debug: string[];
    warn: string[];
    error: string[];
    /** lets the setActivePage of this page go on; without an entry a page is active at once */
    gates: Record<string, { open: () => void; fail: (e: Error) => void }>;
    /** the timers of the adapter that are running */
    timers: Map<number, () => void>;
}

/**
 * Navigation with a mocked panel. The activation of the pages named in `slow` waits for its gate.
 *
 * @param nodes navigation nodes
 * @param slow names of the pages whose activation waits
 * @param hidden names of the hidden pages, the panel hides them
 */
function setup(nodes: Record<string, unknown>[], slow: string[] = [], hidden: string[] = []): Fixture {
    const calls: string[] = [];
    const debug: string[] = [];
    const warn: string[] = [];
    const error: string[] = [];
    const gates: Fixture['gates'] = {};
    const timers = new Map<number, () => void>();
    const pages: Record<string, unknown> = {};
    const panel: any = {
        name: 'p',
        friendlyName: 'p',
        hideCards: hidden.length > 0,
        info: { nspanel: { model: 'eu' } },
        controller: { systemNotification: { getCount: (): number => 1 } },
        getPagebyUniqueID: (id: string): unknown => {
            pages[id] ??= { name: id, id, hidden: hidden.includes(id) };
            return pages[id];
        },
        activateScreensaver: async (): Promise<void> => {
            calls.push('screensaver');
            return Promise.resolve();
        },
        setActivePage: async (page: { name: string }): Promise<void> => {
            calls.push(`start ${page.name}`);
            if (slow.includes(page.name)) {
                await new Promise<void>((resolve, reject) => (gates[page.name] = { open: resolve, fail: reject }));
            }
            calls.push(`end ${page.name}`);
        },
        statesControler: {
            setInternalState: async (id: string): Promise<boolean> => {
                calls.push(id.endsWith('NotificationNext') ? 'notificationNext' : 'popup');
                return Promise.resolve(true);
            },
        },
    };
    const log = {
        silly: noop,
        // only what the queue tells about waiting and leaving out
        debug: (m: string) => void (m.startsWith('Page switch #') && debug.push(m)),
        info: noop,
        warn: (m: string) => warn.push(m),
        error: (m: string) => error.push(m),
    };
    const library = {
        writedp: async (): Promise<void> => Promise.resolve(),
        getTranslation: (key: string): string => key,
    };
    let timerId = 0;
    const adapter: any = {
        log,
        library,
        config: {},
        getObjectAsync: async (): Promise<unknown> => Promise.resolve({ native: {} }),
        setObject: async (): Promise<void> => Promise.resolve(),
        setTimeout: (run: () => void, ms: number): number => {
            expect(ms).to.equal(PAGE_SWITCH_MAX_WAIT_MS);
            timers.set(++timerId, run);
            return timerId;
        },
        clearTimeout: (id: number): void => void timers.delete(id),
    };
    const nav: any = new Navigation({
        adapter,
        panel,
        navigationConfig: structuredClone(nodes.concat(systemNavigation as any)) as any,
    });
    nav.log = log;
    nav.library = library;
    return { nav, calls, debug, warn, error, gates, timers };
}

const tick = async (): Promise<void> => new Promise(resolve => setImmediate(resolve));
const current = (nav: any): string => nav.navigationConfig[nav.currentItem]?.name;

/** a ring of four pages: a -> b -> c -> d -> a */
const ring = (more: Record<string, Record<string, unknown>> = {}): Record<string, unknown>[] =>
    ['a', 'b', 'c', 'd'].map((name, i, all) => ({
        name,
        page: name,
        left: { single: all[(i + 3) % 4] },
        right: { single: all[(i + 1) % 4] },
        ...more[name],
    }));

/**
 * @param nodes navigation nodes
 * @param slow names of the pages whose activation waits
 * @param hidden names of the hidden pages
 * @returns the navigation standing on page a
 */
async function onA(nodes: Record<string, unknown>[], slow: string[] = [], hidden: string[] = []): Promise<Fixture> {
    const f = setup(nodes, slow, hidden);
    await f.nav.init();
    await f.nav.setTargetPageByName('a');
    f.calls.splice(0);
    expect(f.warn).to.deep.equal([]);
    return f;
}

describe('lib/classes/navigation - page switches one after the other', () => {
    it('a single switch does not wait and logs nothing, the position moves at once', async () => {
        const f = await onA(ring());
        f.nav.goRight(true);
        // as before: position and the start of the activation before the call returns
        expect(current(f.nav)).to.equal('b');
        expect(f.calls).to.deep.equal(['start b', 'end b']);
        await tick();
        f.nav.goRight(true);
        await tick();
        await f.nav.setTargetPageByName('a');
        await f.nav.setPageByIndex(f.nav.currentItem);
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c', 'start a', 'end a', 'start a', 'end a']);
        expect(f.debug).to.deep.equal([]);
        expect(f.warn).to.deep.equal([]);
        expect(f.timers.size).to.equal(0);
    });

    it('two quick steps: the second waits for the first, logged on debug only, two nodes on', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        // the second step has not started, it does not even know its target yet
        expect(f.calls).to.deep.equal(['start b']);
        expect(current(f.nav)).to.equal('b');
        expect(f.timers.size).to.equal(1);
        f.gates.b.open();
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c']);
        expect(current(f.nav)).to.equal('c');
        expect(f.debug).to.have.length(1);
        expect(f.debug[0]).to.match(/^Page switch #3 \(step right\) waited \d+ ms for #2 \(step right\)\.$/);
        expect(f.timers.size).to.equal(0);
        expect(f.warn).to.deep.equal([]);
        expect(f.error).to.deep.equal([]);
    });

    it('three quick steps: the page between is never activated, position and page are the last one', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        expect(f.calls).to.deep.equal(['start b']);
        f.gates.b.open();
        await tick();
        // c was the turn of #3 while #4 was already asked for
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start d', 'end d']);
        expect(current(f.nav)).to.equal('d');
        expect(f.debug).to.have.length(3);
        expect(f.debug[0]).to.match(/^Page switch #3 \(step right\) waited \d+ ms for #2 \(step right\)\.$/);
        expect(f.debug[1]).to.equal('Page switch #3 to "c" skipped, #4 followed.');
        expect(f.debug[2]).to.match(/^Page switch #4 \(step right\) waited \d+ ms for #3 \(step right\)\.$/);
        expect(f.nav.skippedPage).to.equal(undefined);
        expect(f.timers.size).to.equal(0);
    });

    it('targets by name overlap the same way: only the last one is shown', async () => {
        const f = await onA(ring(), ['b']);
        const all = [
            f.nav.setTargetPageByName('b'),
            f.nav.setTargetPageByName('c'),
            f.nav.setTargetPageByName('d'),
            f.nav.setTargetPageByName('c'),
        ];
        await tick();
        f.gates.b.open();
        await Promise.all(all);
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c']);
        expect(current(f.nav)).to.equal('c');
        expect(f.debug.filter(m => m.includes('skipped'))).to.deep.equal([
            'Page switch #3 to "c" skipped, #5 followed.',
            'Page switch #4 to "d" skipped, #5 followed.',
        ]);
    });

    it('a node with actions of its own is not left out, it only waits', async () => {
        const f = await onA(ring({ c: { optional: 'notifications' } }), ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        f.gates.b.open();
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c', 'notificationNext', 'start d', 'end d']);
        expect(f.debug.filter(m => m.includes('skipped'))).to.deep.equal([]);
        expect(f.debug).to.have.length(2);
    });

    it('a locked page between: its notification comes, on the page left out before', async () => {
        // d is locked: a step skips it, a target by name shows the notification
        const f = await onA(ring(), ['b'], ['d']);
        f.nav.goRight(true);
        const c = f.nav.setTargetPageByName('c');
        const locked = f.nav.setTargetPageByName('d');
        await tick();
        f.gates.b.open();
        await Promise.all([c, locked]);
        // c was left out for the newer switch; that one shows no page, so c is shown before its notification
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c', 'popup']);
        expect(current(f.nav)).to.equal('c');
        expect(f.nav.skippedPage).to.equal(undefined);
    });

    it('a locked page in the way of quick steps is skipped as before', async () => {
        const f = await onA(ring(), ['b'], ['c']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        f.gates.b.open();
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start d', 'end d']);
        expect(current(f.nav)).to.equal('d');
        expect(f.debug).to.have.length(1);
    });

    it('a last switch without a target shows the page left out before it', async () => {
        const nodes = ring({ c: { right: undefined } });
        const f = await onA(nodes, ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        f.gates.b.open();
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'end b', 'start c', 'end c']);
        expect(current(f.nav)).to.equal('c');
    });

    it('the screensaver as target is never left out', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        const saver = f.nav.setTargetPageByName('///screensaver');
        const c = f.nav.setTargetPageByName('c');
        await tick();
        f.gates.b.open();
        await Promise.all([saver, c]);
        expect(f.calls).to.deep.equal(['start b', 'end b', 'screensaver', 'start c', 'end c']);
    });

    it('a failing switch does not stop the next one', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        f.gates.b.fail(new Error('boom'));
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'start c', 'end c']);
        expect(current(f.nav)).to.equal('c');
        expect(f.error).to.deep.equal(['Navigation right failed: boom']);
        expect(f.debug).to.have.length(1);
        // a failing target by name rejects its caller as before, the queue goes on
        const g = await onA(ring(), ['b']);
        const first = g.nav.setTargetPageByName('b');
        const second = g.nav.setTargetPageByName('c');
        await tick();
        g.gates.b.fail(new Error('boom'));
        let message = '';
        await first.catch((e: Error) => (message = e.message));
        await second;
        expect(message).to.equal('boom');
        expect(g.calls).to.deep.equal(['start b', 'start c', 'end c']);
        await g.nav.setTargetPageByName('d');
        expect(g.debug).to.have.length(1);
    });

    it('a switch that never ends blocks the next one only for the maximum time, with a warning', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        f.nav.goRight(true);
        await tick();
        expect(f.timers.size).to.equal(1);
        [...f.timers.values()][0]();
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'start c', 'end c']);
        expect(f.warn[0]).to.match(/waited \d+ ms for #2 \(step right\) and goes on without its end\.$/);
        // the hanging one is forgotten: the next switches neither wait nor warn
        await f.nav.setTargetPageByName('d');
        f.nav.goRight(true);
        await tick();
        expect(f.calls).to.deep.equal(['start b', 'start c', 'end c', 'start d', 'end d', 'start a', 'end a']);
        expect(f.warn).to.have.length(1);
    });

    it('delete lets nothing hang: waiting switches end without a page', async () => {
        const f = await onA(ring(), ['b']);
        f.nav.goRight(true);
        const waiting = f.nav.setTargetPageByName('d');
        await tick();
        await f.nav.delete();
        await waiting;
        expect(f.calls).to.deep.equal(['start b']);
        expect(f.timers.size).to.equal(0);
        expect(f.warn).to.deep.equal([]);
    });
});
