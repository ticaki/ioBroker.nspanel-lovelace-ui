import { expect } from 'chai';
import { getPageAlexa } from './getAlexa';
import type { ConfigManager } from '../../classes/config-manager';
import type * as pages from '../../types/pages';

type ViewRow = { id: string; value: { common: { name: string } } };

function createConfigManager(rows: ViewRow[]): { configManager: ConfigManager; warnings: string[] } {
    const warnings: string[] = [];
    const adapter = {
        language: 'de',
        log: { warn: (msg: string): void => void warnings.push(msg) },
        getObjectViewAsync: async (): Promise<{ rows: ViewRow[] }> => ({ rows }),
    };
    const fake = {
        adapter,
        getFieldAsDataItemConfig: async (): Promise<undefined> => undefined,
        getIconColor: async (): Promise<undefined> => undefined,
    };
    // minimal stub - only the members used by getPageAlexa
    return { configManager: fake as unknown as ConfigManager, warnings };
}

function createPage(id: string, extra: Partial<ScriptConfig.PageMediaItem> = {}): ScriptConfig.PageMedia {
    return {
        type: 'cardMedia',
        uniqueName: 'media-test',
        heading: 'Test',
        media: { id, ...extra },
        items: [],
    } as unknown as ScriptConfig.PageMedia;
}

function createGridItem(): pages.PageBase {
    return {
        uniqueID: 'media-test',
        dpInit: '',
        items: undefined,
        config: { card: 'cardMedia' },
    } as unknown as pages.PageBase;
}

const echos: ViewRow[] = [
    { id: 'alexa2.1.Echo-Devices.G0KITCHEN', value: { common: { name: 'Küche' } } },
    { id: 'alexa2.1.Echo-Devices.G0LIVING', value: { common: { name: 'Wohnzimmer' } } },
];

function timerItems(gridItem: pages.PageBase): unknown[] {
    return (gridItem.pageItems ?? []).filter(i => !!i && 'type' in i && i.type === 'timer');
}

describe('lib/pages/tools - getPageAlexa timer item', () => {
    it('adds no timer item by default', async () => {
        const { configManager } = createConfigManager(echos);
        const res = await getPageAlexa(
            configManager,
            createPage('alexa2.1.Echo-Devices.G0KITCHEN'),
            createGridItem(),
            [],
        );
        expect(timerItems(res.gridItem)).to.have.length(0);
        const off = await getPageAlexa(
            configManager,
            createPage('alexa2.1.Echo-Devices.G0KITCHEN', { activateDefaultItems: { timer: false } }),
            createGridItem(),
            [],
        );
        expect(timerItems(off.gridItem)).to.have.length(0);
    });

    it('adds the timer item last, instance and serial from the media id, following the media device', async () => {
        const { configManager } = createConfigManager(echos);
        const res = await getPageAlexa(
            configManager,
            createPage('alexa2.1.Echo-Devices.G0KITCHEN', { activateDefaultItems: { timer: true } }),
            createGridItem(),
            [],
        );
        const items = res.gridItem.pageItems ?? [];
        const last = items[items.length - 1];
        expect(timerItems(res.gridItem)).to.have.length(1);
        expect(last).to.deep.include({
            role: 'timer',
            type: 'timer',
            alexaTimer: { instance: 'alexa2.1', serial: 'G0KITCHEN', followMedia: true },
        });
        expect(res.messages).to.deep.equal([]);
    });

    it('warns and adds no timer item when the media id is no Echo device', async () => {
        const { configManager, warnings } = createConfigManager([]);
        const res = await getPageAlexa(
            configManager,
            createPage('alexa2.1', { activateDefaultItems: { timer: true } }),
            createGridItem(),
            [],
        );
        expect(timerItems(res.gridItem)).to.have.length(0);
        expect(warnings).to.have.length(1);
        expect(res.messages[0]).to.contain('timer item needs an Echo device');
    });
});

describe('lib/pages/tools - getPageAlexa itemsOrder', () => {
    it('puts the standard items in the order of itemsOrder, the missing ones behind', async () => {
        const { configManager } = createConfigManager(echos);
        const kinds = async (extra: Partial<ScriptConfig.PageMediaItem>): Promise<unknown[]> => {
            const res = await getPageAlexa(
                configManager,
                createPage('alexa2.1.Echo-Devices.G0KITCHEN', extra),
                createGridItem(),
                [],
            );
            return (res.gridItem.pageItems ?? []).map(i =>
                'template' in i && i.template ? i.template : 'role' in i ? i.role || i.type : undefined,
            );
        };
        expect(await kinds({})).to.deep.equal([
            'text',
            'alexa-speaker',
            'alexa-playlist',
            'number',
            'text.clock',
            'text',
        ]);
        expect(await kinds({ itemsOrder: ['clock', 'speakerList', 'clock', 'bogus'] })).to.deep.equal([
            'text.clock',
            'alexa-speaker',
            'text',
            'alexa-playlist',
            'number',
            'text',
        ]);
        expect(await kinds({ itemsOrder: ['timer', 'clock'], activateDefaultItems: { timer: true } })).to.deep.equal([
            'timer',
            'text.clock',
            'text',
            'alexa-speaker',
            'alexa-playlist',
            'number',
            'text',
        ]);
    });
});

describe('lib/pages/tools - getPageAlexa item "move the music along"', () => {
    const moveMusicItems = (gridItem: pages.PageBase): unknown[] =>
        (gridItem.pageItems ?? []).filter(i => !!i && 'role' in i && i.role === 'alexa-move-music');

    it('adds the item only when switched on (opt-in), right after the speaker list', async () => {
        const { configManager } = createConfigManager(echos);
        const page = async (extra: Partial<ScriptConfig.PageMediaItem>): Promise<pages.PageBase> =>
            (
                await getPageAlexa(
                    configManager,
                    createPage('alexa2.1.Echo-Devices.G0KITCHEN', extra),
                    createGridItem(),
                    [],
                )
            ).gridItem;
        expect(moveMusicItems(await page({}))).to.have.length(0);
        expect(moveMusicItems(await page({ activateDefaultItems: { moveMusic: false } }))).to.have.length(0);
        const on = await page({ activateDefaultItems: { moveMusic: true } });
        expect(moveMusicItems(on)).to.have.length(1);
        const roles = (on.pageItems ?? []).map(i => ('role' in i ? i.role : undefined));
        expect(roles.indexOf('alexa-move-music')).to.equal(roles.indexOf('alexa-speaker') + 1);
        const item = moveMusicItems(on)[0];
        expect(item).to.have.property('type', 'button');
    });

    it('the start value of the page follows speakerMoveMusic (default true)', async () => {
        const { configManager } = createConfigManager(echos);
        const start = async (extra: Partial<ScriptConfig.PageMediaItem>): Promise<unknown> => {
            const config = (
                await getPageAlexa(
                    configManager,
                    createPage('alexa2.1.Echo-Devices.G0KITCHEN', extra),
                    createGridItem(),
                    [],
                )
            ).gridItem.config;
            return config && 'moveMusic' in config ? config.moveMusic : undefined;
        };
        expect(await start({})).to.equal(true);
        expect(await start({ speakerMoveMusic: true })).to.equal(true);
        expect(await start({ speakerMoveMusic: false })).to.equal(false);
    });
});

describe('lib/pages/tools - getPageAlexa speaker list', () => {
    it('references no placeholder datapoint (reported as missing object by the usages of the admin)', async () => {
        const { configManager } = createConfigManager(echos);
        const res = await getPageAlexa(
            configManager,
            createPage('alexa2.1.Echo-Devices.G0KITCHEN', { speakerList: ['Küche', 'Wohnzimmer'] }),
            createGridItem(),
            [],
        );
        const speaker = (res.gridItem.pageItems ?? []).find(i => 'role' in i && i.role === 'alexa-speaker');
        expect(speaker).to.not.equal(undefined);
        expect(speaker).to.not.have.nested.property('data.setList');
        expect(JSON.stringify(res.gridItem)).to.not.contain('0_userdata.0');
    });
});
