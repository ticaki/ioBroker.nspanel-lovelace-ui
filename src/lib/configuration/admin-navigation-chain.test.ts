import { expect } from 'chai';
import type { NavigationItemConfig, NavigationItemConfigNonNull } from '../classes/navigation';
import { mainPageName } from '../const/default-pages';
import { systemNavigation } from '../templates/system-templates';
import type * as ShareConfig from '../types/adminShareConfig';
import { ALL_PANELS_SPECIAL_ID } from '../types/adminShareConfig';
import type { PageBase } from '../types/pages';
import { AdminConfiguration } from './admin';
import { ensureMainPage } from './main-page';

const panelTopic = 'nspanel/test';

/**
 * Minimal adapter stub - AdminConfiguration only uses `log`, `library` and `config`.
 *
 * @param pageConfig Admin page entries the stub reports.
 * @returns An object usable as adapter for AdminConfiguration.
 */
function fakeAdapter(pageConfig: ShareConfig.PageConfig[]): any {
    const noop = (): void => undefined;
    return {
        log: { silly: noop, debug: noop, info: noop, warn: noop, error: noop },
        library: {},
        // the headline of an admin page is checked for a state - none exists here
        getForeignObjectAsync: async (): Promise<null> => Promise.resolve(null),
        setInterval: (): undefined => undefined,
        clearInterval: (): undefined => undefined,
        config: { pageConfig, adminOverridesScriptPages: false },
    };
}

/** A screensaver page - the only page a script without any `pages` entry delivers. */
function screensaverPage(): PageBase {
    return {
        uniqueID: 'screensaver',
        dpInit: '',
        alwaysOn: 'none',
        config: { card: 'screensaver', data: {} },
        pageItems: [],
    } as unknown as PageBase;
}

/**
 * A cardGrid admin page with a freely given panel assignment.
 *
 * @param uniqueName Stored name of the entry.
 * @param isMainPage Whether it is flagged as start page.
 * @param navigationAssignment Panel assignments including their navigation.
 * @returns The admin page entry.
 */
function grid(
    uniqueName: string,
    isMainPage: boolean,
    navigationAssignment: ShareConfig.NavigationAssignmentList,
): ShareConfig.MenuEntry {
    return {
        card: 'cardGrid',
        headline: uniqueName,
        uniqueName,
        pageItems: [],
        isMainPage,
        navigationAssignment,
    };
}

/**
 * Mirrors the part of Panel.preInit() that builds pages and navigation.
 *
 * @param pageConfig Admin page entries to merge.
 * @returns The resulting navigation, system navigation appended.
 */
async function runPreInit(pageConfig: ShareConfig.PageConfig[]): Promise<NavigationItemConfig[]> {
    const option: any = { name: 'test', topic: panelTopic, pages: [screensaverPage()], navigation: [] };
    ensureMainPage(option, 'Testpanel');
    await new AdminConfiguration(fakeAdapter(pageConfig)).processentrys(option);
    option.navigation = option.navigation.concat(systemNavigation);
    return option.navigation;
}

/**
 * Looks up a navigation node by name.
 *
 * @param navigation The navigation nodes.
 * @param name Name of the node.
 * @returns The node.
 */
function node(navigation: NavigationItemConfig[], name: string): NavigationItemConfigNonNull {
    const found = navigation.find(n => n && n.name === name);
    expect(found, `navigation node '${name}'`).to.not.equal(undefined);
    return found!;
}

/**
 * Every single link between two admin pages must be mirrored: A.right = B implies B.left = A.
 * The service node is wired by Navigation.init() at runtime and is left out here.
 *
 * @param navigation The navigation nodes.
 * @returns Links whose back link is missing.
 */
function brokenRingLinks(navigation: NavigationItemConfig[]): string[] {
    const broken: string[] = [];
    for (const n of navigation) {
        const right = n?.right?.single;
        if (!n || !right || right.startsWith('///')) {
            continue;
        }
        const target = navigation.find(t => t && t.name === right);
        if (target && target.left?.single !== n.name) {
            broken.push(`${n.name} -> ${right} but ${right} <- ${String(target.left?.single)}`);
        }
    }
    return broken;
}

describe('lib/configuration - navigation of the start page', () => {
    const mainWithStoredLinks = (isMainPage: boolean): ShareConfig.PageConfig[] => [
        grid('chart', false, [{ topic: ALL_PANELS_SPECIAL_ID, navigation: { prev: 'main' } }]),
        grid('testAbfall', false, [{ topic: ALL_PANELS_SPECIAL_ID, navigation: { prev: 'main' } }]),
        grid('pietest', false, [{ topic: panelTopic, navigation: { prev: 'main' } }]),
        grid('pietest2', isMainPage, [{ topic: panelTopic, navigation: { next: 'pietest' } }]),
    ];

    it('ignores the stored links of the start page and chains the pages pointing at it', async () => {
        const navigation = await runPreInit(mainWithStoredLinks(true));

        // The pages with `prev: main` follow the start page in definition order.
        expect(node(navigation, mainPageName).right?.single).to.equal('chart');
        expect(node(navigation, 'chart').left?.single).to.equal(mainPageName);
        expect(node(navigation, 'chart').right?.single).to.equal('testAbfall');
        expect(node(navigation, 'testAbfall').right?.single).to.equal('pietest');
        expect(node(navigation, 'pietest').left?.single).to.equal('testAbfall');
        // The stored `next: pietest` of the start page did not short-circuit the ring.
        expect(brokenRingLinks(navigation)).to.deep.equal([]);
    });

    it('ignores a stored prev and parent of the start page as well', async () => {
        const navigation = await runPreInit([
            grid('other', false, [{ topic: panelTopic, navigation: { home: 'main' } }]),
            grid('start', true, [{ topic: panelTopic, navigation: { prev: 'other', parent: 'other' } }]),
        ]);

        const main = node(navigation, mainPageName);
        expect(main.left?.single).to.equal('///service');
        expect(main.left?.double).to.equal(undefined);
        expect(main.right?.double).to.equal(undefined);
    });

    it('applies the stored links again once the page is no start page', async () => {
        const navigation = await runPreInit(mainWithStoredLinks(false));

        expect(node(navigation, 'pietest2').right?.single).to.equal('pietest');
        expect(node(navigation, 'pietest').left?.single).to.equal('pietest2');
        expect(brokenRingLinks(navigation)).to.deep.equal([]);
    });

    it('treats a page named main without the start page flag as the start page', async () => {
        // Older configurations from before the flag: the page is published as the start node anyway.
        const navigation = await runPreInit([
            grid('main', false, [{ topic: panelTopic, navigation: { next: 'seite1' } }]),
            grid('seite1', false, [{ topic: panelTopic, navigation: {} }]),
        ]);

        expect(node(navigation, mainPageName).right?.single).to.equal('///service');
        expect(node(navigation, 'seite1').left?.single).to.equal(undefined);
    });
});

describe('lib/configuration - explicit next of a chain root', () => {
    it('starts the chain with the page the root names as next when it is part of the group', async () => {
        const navigation = await runPreInit([
            grid('x', false, [{ topic: panelTopic, navigation: { next: 'y' } }]),
            grid('a', false, [{ topic: panelTopic, navigation: { prev: 'x' } }]),
            grid('b', false, [{ topic: panelTopic, navigation: { prev: 'x' } }]),
            grid('y', false, [{ topic: panelTopic, navigation: { prev: 'x' } }]),
        ]);

        expect(node(navigation, 'x').right?.single).to.equal('y');
        expect(node(navigation, 'y').left?.single).to.equal('x');
        expect(node(navigation, 'y').right?.single).to.equal('a');
        expect(node(navigation, 'a').right?.single).to.equal('b');
        expect(brokenRingLinks(navigation)).to.deep.equal([]);
    });

    it('keeps the explicit next of the root when it is not part of the group', async () => {
        const navigation = await runPreInit([
            grid('x', false, [{ topic: panelTopic, navigation: { next: 'y' } }]),
            grid('a', false, [{ topic: panelTopic, navigation: { prev: 'x' } }]),
            grid('b', false, [{ topic: panelTopic, navigation: { prev: 'x' } }]),
            grid('y', false, [{ topic: panelTopic, navigation: {} }]),
        ]);

        expect(node(navigation, 'x').right?.single).to.equal('y');
        expect(node(navigation, 'y').left?.single).to.equal('x');
        // The group still hangs behind x by its left links, its end stays open.
        expect(node(navigation, 'a').left?.single).to.equal('x');
        expect(node(navigation, 'a').right?.single).to.equal('b');
        expect(node(navigation, 'b').right?.single).to.equal(undefined);
    });
});

describe('lib/configuration - next wins over the prev of its target', () => {
    type Links = ShareConfig.NavigationAssignmentList[number]['navigation'];
    const own = (navigation: Links): ShareConfig.NavigationAssignmentList => [{ topic: panelTopic, navigation }];
    const all = (navigation: Links): ShareConfig.NavigationAssignmentList => [
        { topic: ALL_PANELS_SPECIAL_ID, navigation },
    ];

    it('links back to a page with prev and next although the target has a next of its own', async () => {
        const pages = [
            grid('p2', false, all({ prev: 'main' })),
            grid('p3A', false, own({ prev: 'p2', next: 'p4' })),
            grid('p3B', false, [{ topic: 'nspanel/other', navigation: { prev: 'p2', next: 'p4' } }]),
            grid('p4', false, all({ next: 'p5' })),
            grid('p5', false, all({})),
        ];
        for (const config of [pages, [...pages].reverse()]) {
            const navigation = await runPreInit(config);
            expect(navigation.some(n => n?.name === 'p3B')).to.equal(false);
            expect(node(navigation, 'p2').right?.single).to.equal('p3A');
            expect(node(navigation, 'p4').left?.single).to.equal('p3A');
            expect(node(navigation, 'p4').right?.single).to.equal('p5');
            expect(node(navigation, 'p5').left?.single).to.equal('p4');
            expect(brokenRingLinks(navigation)).to.deep.equal([]);
        }
    });

    it('overwrites a prev the target names itself, that prev still fills an empty next', async () => {
        const navigation = await runPreInit([
            grid('a', false, own({ prev: 'main', next: 'b' })),
            grid('x', false, own({ home: 'main' })),
            grid('b', false, own({ prev: 'x' })),
        ]);
        expect(node(navigation, 'a').right?.single).to.equal('b');
        expect(node(navigation, 'b').left?.single).to.equal('a');
        expect(node(navigation, 'x').right?.single).to.equal('b');
    });

    it('a prev leaves the explicit next of its target alone', async () => {
        const navigation = await runPreInit([
            grid('x', false, own({ prev: 'main', next: 'y' })),
            grid('y', false, own({ next: 'z' })),
            grid('z', false, own({})),
            grid('b', false, own({ prev: 'x' })),
        ]);
        expect(node(navigation, 'x').right?.single).to.equal('y');
        expect(node(navigation, 'y').left?.single).to.equal('x');
        expect(node(navigation, 'b').left?.single).to.equal('x');
    });

    it('several pages with the same next: the target keeps the one it names, else the first one', async () => {
        const build = (links: Links): Promise<NavigationItemConfig[]> =>
            runPreInit([
                grid('a1', false, own({ prev: 'main', next: 'b' })),
                grid('a2', false, own({ prev: 'a1', next: 'b' })),
                grid('b', false, own(links)),
                grid('c', false, own({})),
            ]);
        expect(node(await build({ prev: 'a2' }), 'b').left?.single).to.equal('a2');
        expect(node(await build({ next: 'c' }), 'b').left?.single).to.equal('a1');
    });
});

describe('lib/configuration - screensaver as navigation target', () => {
    const target = '///screensaver';

    it('a next keeps its link, the chain around it stays', async () => {
        const navigation = await runPreInit([
            grid('a', false, [{ topic: panelTopic, navigation: { prev: 'main', next: target } }]),
            grid('main', true, [{ topic: panelTopic }]),
        ]);
        expect(node(navigation, 'a').right?.single).to.equal(target);
        expect(node(navigation, 'a').left?.single).to.equal('main');
    });

    it('several pages with this prev are no chain behind it', async () => {
        const navigation = await runPreInit([
            grid('a', false, [{ topic: panelTopic, navigation: { prev: target } }]),
            grid('b', false, [{ topic: panelTopic, navigation: { prev: target } }]),
        ]);
        expect(node(navigation, 'a').left?.single).to.equal(target);
        expect(node(navigation, 'b').left?.single).to.equal(target);
        expect(navigation.some(n => n?.name === target)).to.equal(false);
    });

    it('home and parent go through', async () => {
        const navigation = await runPreInit([
            grid('a', false, [{ topic: panelTopic, navigation: { home: target, parent: target } }]),
        ]);
        expect(node(navigation, 'a').right?.double).to.equal(target);
        expect(node(navigation, 'a').left?.double).to.equal(target);
    });
});

describe('lib/configuration - pages with only the same next', () => {
    it('line up one after another before their target', async () => {
        const next: ShareConfig.NavigationAssignmentList = [{ topic: panelTopic, navigation: { next: 'a' } }];
        const navigation = await runPreInit([
            grid('a', false, [{ topic: panelTopic, navigation: {} }]),
            grid('b', false, next),
            grid('c', false, next),
        ]);
        expect(node(navigation, 'b').right?.single).to.equal('c');
        expect(node(navigation, 'c').left?.single).to.equal('b');
        expect(node(navigation, 'c').right?.single).to.equal('a');
        expect(node(navigation, 'a').left?.single).to.equal('c');
    });

    it('line up behind the page with a prev, whatever links the target has of its own', async () => {
        const nav = (links: { prev?: string; next?: string }): ShareConfig.NavigationAssignmentList => [
            { topic: panelTopic, navigation: links },
        ];
        for (const target of [
            {},
            { next: 'f' },
            { prev: 'a', next: 'f' },
            { prev: 'b', next: 'f' },
            { prev: 'c', next: 'f' },
        ]) {
            const navigation = await runPreInit([
                grid('a', false, nav({ prev: 'main', next: 'e' })),
                grid('b', false, nav({ next: 'e' })),
                grid('c', false, nav({ next: 'e' })),
                grid('e', false, nav(target)),
                grid('f', false, nav({ prev: 'e' })),
            ]);
            const ring = [mainPageName, 'a', 'b', 'c', 'e', 'f'];
            for (let i = 1; i < ring.length; i++) {
                const hint = `target ${JSON.stringify(target)}, ${ring[i - 1]} - ${ring[i]}`;
                expect(node(navigation, ring[i - 1]).right?.single, hint).to.equal(ring[i]);
                expect(node(navigation, ring[i]).left?.single, hint).to.equal(ring[i - 1]);
            }
        }
    });

    it('are lined up only once, also when the target names one of them as prev', async () => {
        const nav = (links: { prev?: string; next?: string }): ShareConfig.NavigationAssignmentList => [
            { topic: panelTopic, navigation: links },
        ];
        const navigation = await runPreInit([
            grid('a', false, nav({ next: 'd' })),
            grid('d', false, nav({ prev: 'f' })),
            grid('f', false, nav({ next: 'd' })),
        ]);
        expect(node(navigation, 'f').right?.single).to.equal('a');
        expect(node(navigation, 'a').right?.single).to.equal('d');
        expect(node(navigation, 'd').left?.single).to.equal('a');
        expect(node(navigation, 'a').left?.single).to.equal('f');
    });
});

describe('lib/configuration - chains without a page leading to them', () => {
    it('keeps the page behind a member of the group, whatever the order of the page list', async () => {
        const nav = (navigation: { prev?: string; next?: string }): ShareConfig.NavigationAssignmentList => [
            { topic: panelTopic, navigation },
        ];
        const pages = [
            grid('a', false, nav({ prev: 'd' })),
            grid('b', false, nav({ next: 'main' })),
            grid('d', false, nav({ prev: 'b' })),
            grid('e', false, nav({ prev: 'b' })),
        ];
        for (const config of [pages, [pages[1], pages[2], pages[0], pages[3]]]) {
            const navigation = await runPreInit(config);
            expect(node(navigation, 'd').right?.single).to.equal('a');
            expect(node(navigation, 'a').left?.single).to.equal('d');
            expect(node(navigation, 'a').right?.single).to.equal('e');
        }
    });
});

describe('lib/configuration - rules of prev and next for every combination of admin pages', () => {
    type Links = { prev?: string; next?: string };
    type Setup = Record<string, Links>;

    /**
     * @param setup The links entered per page.
     * @param page Page to start from.
     * @returns True when the entered `prev` links from this page end in a circle instead of at a start.
     */
    function endsInPrevCircle(setup: Setup, page: string): boolean {
        const seen = new Set<string>();
        let current: string | undefined = page;
        while (current && !seen.has(current)) {
            seen.add(current);
            current = setup[current]?.prev;
        }
        return current !== undefined;
    }

    /**
     * Checks the navigation the adapter builds against the rules, independent of how it is built:
     * - an entered `next` is kept; pages with only a `next` may be lined up in between (b -> c -> a)
     * - a page with only a `next` is lined up behind a page with a `prev` and the same `next`, it never drops
     *   out of the way forward
     * - the target of a `next` leads back to a page naming it - to the one it names as `prev`, if that is one
     * - a `prev` nobody overrides is kept, pages sharing it are chained behind it
     * - a `prev` fills an empty `next` of its target - directly or over pages spliced in before the page
     *   by their own `next`; pages naming each other as `prev` in a circle have no start, there it only
     *   has to lead anywhere
     *
     * @param setup The links entered per page, in the order of the page list.
     * @param navigation The navigation built from it.
     * @returns Violated rules.
     */
    function violations(setup: Setup, navigation: NavigationItemConfig[]): string[] {
        const result: string[] = [];
        const pages = Object.keys(setup);
        const left = (name: string): string | undefined => node(navigation, name).left?.single;
        const right = (name: string): string | undefined => node(navigation, name).right?.single;
        for (const page of [...pages, mainPageName]) {
            const { prev, next }: Links = setup[page] ?? {};
            const namedAsNext = pages.filter(p => setup[p].next === page);
            const namedAsPrev = pages.filter(p => setup[p].prev === page);
            const back = left(page);
            const forward = right(page);

            if (
                next &&
                !prev &&
                pages.some(p => p !== page && setup[p].next === next && setup[p].prev) &&
                ![...pages, mainPageName].some(p => right(p) === page)
            ) {
                result.push(`${page}: dropped out of the way to ${next}`);
            }
            if (navigation.filter(n => n?.name === page).length !== 1) {
                result.push(`${page}: not exactly one node`);
            }
            if (back === page || forward === page) {
                result.push(`${page}: leads to itself`);
            }
            // a page without a `prev` lines up before its `next`, behind pages already leading there
            const linedUp = (name: string | undefined): name is string =>
                !!name && name !== page && !setup[name]?.prev && !!setup[name]?.next;
            let ahead = forward;
            for (let i = 0; next && i < pages.length && ahead !== next && linedUp(ahead); i++) {
                ahead = right(ahead);
            }
            if (next && ahead !== next) {
                result.push(`${page}: entered next ${next} became ${forward}`);
            }
            // pages with only a `next` are spliced in before their target: follow the entered links over them
            const allowed = endsInPrevCircle(setup, page) ? [...pages, mainPageName] : namedAsPrev;
            let reached = forward;
            const seen = new Set<string>();
            while (reached && !allowed.includes(reached) && setup[reached]?.next && !seen.has(reached)) {
                seen.add(reached);
                reached = setup[reached].next;
            }
            if (!next && namedAsPrev.length && !allowed.includes(reached ?? '')) {
                result.push(`${page}: empty next not filled by ${namedAsPrev.join('/')} but ${forward}`);
            }
            if (namedAsNext.length) {
                if (!namedAsNext.includes(back ?? '')) {
                    result.push(`${page}: no way back to ${namedAsNext.join('/')} but ${back}`);
                } else if (prev && namedAsNext.includes(prev) && back !== prev && !linedUp(back)) {
                    result.push(`${page}: entered prev ${prev} became ${back}`);
                }
            } else if (prev && pages.filter(p => setup[p].prev === prev).length === 1 && back !== prev) {
                result.push(`${page}: entered prev ${prev} became ${back}`);
            }
        }
        return result;
    }

    /**
     * Builds the navigation of a setup and checks it.
     *
     * @param setup The links entered per page.
     * @returns Violated rules.
     */
    async function check(setup: Setup): Promise<string[]> {
        const navigation = await runPreInit(
            Object.entries(setup).map(([name, navigation]) => grid(name, false, [{ topic: panelTopic, navigation }])),
        );
        return violations(setup, navigation);
    }

    it('three pages: every combination', async function () {
        this.timeout(60_000);
        const pages = ['a', 'b', 'c'];
        const choices = pages.map(page => {
            const targets = [undefined, mainPageName, ...pages.filter(p => p !== page)];
            return targets.flatMap(prev => targets.map((next): Links => ({ prev, next })));
        });
        const failed: string[] = [];
        for (const a of choices[0]) {
            for (const b of choices[1]) {
                for (const c of choices[2]) {
                    const found = await check({ a, b, c });
                    if (found.length) {
                        failed.push(`${JSON.stringify({ a, b, c })}: ${found.join('; ')}`);
                    }
                }
            }
        }
        expect(failed.slice(0, 5), `${failed.length} combinations`).to.deep.equal([]);
    });

    it('six pages: 3000 reproducible random setups', async function () {
        this.timeout(60_000);
        // fixed start value: every run checks the same setups
        let seed = 20_261_217;
        const random = (max: number): number => {
            seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7f_ff_ff_ff;
            return (seed >>> 8) % max;
        };
        const pages = ['a', 'b', 'c', 'd', 'e', 'f'];
        const failed: string[] = [];
        for (let run = 0; run < 3000; run++) {
            const setup: Setup = {};
            for (const page of pages) {
                const targets = [mainPageName, ...pages.filter(p => p !== page)];
                const pick = (): string | undefined => (random(3) === 0 ? undefined : targets[random(targets.length)]);
                setup[page] = { prev: pick(), next: pick() };
            }
            const found = await check(setup);
            if (found.length) {
                failed.push(`${JSON.stringify(setup)}: ${found.join('; ')}`);
            }
        }
        expect(failed.slice(0, 5), `${failed.length} setups`).to.deep.equal([]);
    });
});
