import { isDataItem, Dataitem } from '../controller/data-item';
import { Color } from '../const/Color';
import { Icons } from '../const/icon_mapping';
import type * as pages from '../types/pages';
import type * as types from '../types/types';
import * as globals from '../types/function-and-const';
import type { PageInterface } from '../classes/PageInterface';
import * as tools from '../const/tools';
import type { ConfigManager } from '../classes/config-manager';
import { PageMenu } from './pageMenu';
import { isMediaButtonActionType } from '../classes/Page';
import { getPageSpotify } from './tools/getSpotify';
import { getPageAlexa } from './tools/getAlexa';
import { getPageMpd } from './tools/getMpd';
import { getPageSonos } from './tools/getSonos';
import { getPageSqueezebox } from './tools/getSqueezebox';
import { PageItem } from './pageItem';
import type { BaseTriggeredPage, PopupMessages } from '../classes/baseClassPage';
import type { NSPanel } from '../types/NSPanel';
import { mediaHeadline } from './media-headline';
import { cutKnobMediaText, isKnobModel, KNOB_MEDIA_COVER_WAIT_MS, knobMediaExtension } from '../types/knob';
import { fitKnobMedia } from './knob-message';
import { type KnobMediaClock, knobMediaClock, KnobMediaPosition, parseMediaTime } from './media-knob';
type MediaServiceName = 'alexa2' | 'spotify-premium' | 'mpd' | 'sonos' | 'squeezeboxrpc' | '';

function isMediaServiceName(name: string | undefined): name is MediaServiceName {
    return (
        name === 'alexa2' ||
        name === 'spotify-premium' ||
        name === 'mpd' ||
        name === 'sonos' ||
        name === 'squeezeboxrpc' ||
        name === ''
    );
}

const PageMediaMessageDefault: pages.PageMediaMessage = {
    event: 'entityUpd',
    headline: '',
    navigation: '~~~~~~~~~',
    id: '',
    name: '',
    titelColor: String(Color.rgb_dec565(Color.White)),
    artist: '',
    artistColor: String(Color.rgb_dec565(Color.White)),
    volume: '',
    iconplaypause: '',
    onoffbuttonColor: '',
    shuffle_icon: '',
    logo: '~~~~~',
    options: [],
};

/**
 * Represents a media page in the application.
 * Extends the base Page class to provide media-specific functionality.
 */
export class PageMedia extends PageMenu {
    config: pages.cardMediaDataItemOptions;
    items: pages.cardMediaDataItems[] = [];
    currentItem: pages.cardMediaDataItems | undefined;
    protected step: number = 0;
    private headlinePos: number = 0;
    private titelPos: number = 0;
    private artistPos: number = 0;
    private originalName: string = '';
    private playerName: string = '';
    private serviceName: MediaServiceName = '';
    /**
     * squeezeboxrpc: map of player MAC (PlayerID) to player device path
     */
    private squeezeboxPlayers: Record<string, string> = {};
    private itemAtCreate: string[] = [];
    private playerNameList: Record<string, string> = {};
    private updateViewTimeout: ioBroker.Timeout | null | undefined = null;
    /**
     * The identifier of the current media player.
     * Alexa ist es this.config.ident - der Pfad zum device
     */
    public currentPlayer: string;
    public coordinator: Dataitem | undefined;
    /**
     * alexa2: the speaker list moves the playing music to the new Echo. Starts with the option of the page
     * (speakerMoveMusic), the toolbar item `alexa-move-music` switches it - kept in memory only, until the adapter
     * restarts.
     */
    public moveMusic: boolean;
    /** panel model `knob`: what it was told about the position */
    private readonly knobPosition = new KnobMediaPosition();
    /** panel model `knob`: the cover a message waits for, at most {@link KNOB_MEDIA_COVER_WAIT_MS} */
    private knobCoverWait: { key: string; done: Promise<string> } | undefined;
    private knobCoverTimeout: ioBroker.Timeout | undefined;
    get logo(): PageItem | undefined {
        return this.currentItem?.logoItem;
    }

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        this.config = options.config as pages.cardMediaDataItemOptions;
        this.currentPlayer = this.config.ident ?? '';
        this.moveMusic = this.config.moveMusic !== false;
        this.minUpdateInterval = 1800;
    }

    async init(): Promise<void> {
        if (this.config?.card === 'cardMedia') {
            const i = await this.createMainItems(this.config, this.enums, this.dpInit);
            i.ident = this.config.ident ?? '';
            this.items.push(i);

            const id = this.config.ident ?? '';

            const o = id ? await this.controller.adapter.getForeignObjectAsync(id) : null;

            this.originalName =
                (o?.common &&
                    o.common?.name &&
                    (typeof o.common.name === 'object' ? o.common.name.de || o.common.name.en : o?.common?.name)) ||
                '';
            const arr = typeof this.config.ident === 'string' ? this.config.ident.split('.') : [];
            this.serviceName = isMediaServiceName(arr[0]) ? arr[0] : '';
            switch (this.serviceName) {
                case 'alexa2':
                case 'spotify-premium':
                case 'mpd':
                    break;
                case 'sonos':
                    {
                        /**
                         * Sonos grouping & coordinator resolution
                         *
                         * The coordinator datapoint is at:
                         *   sonos.<inst>.root.<DEVICE_IP>.coordinator
                         * Its value identifies the current group coordinator (IP-like token).
                         * From that value, derive the coordinator device folder:
                         *   sonos.<inst>.root.<COORDINATOR_IP>
                         *
                         * If the coordinator equals the configured player, nothing changes.
                         * Otherwise, redirect control to the coordinator so all grouped players
                         * show the same controls across panels. When the configured player
                         * leaves the group, control automatically falls back to it.
                         */
                        const dp = arr.length >= 4 ? `${arr.slice(0, 4).join('.')}.coordinator` : '';
                        this.coordinator =
                            (await Dataitem.create(
                                this.adapter,
                                {
                                    name: `${this.id}-coordinator`,
                                    type: 'triggered',
                                    dp: dp,
                                    writeable: false,
                                },
                                this,
                                this.basePanel.statesControler,
                            )) ?? undefined;

                        this.currentPlayer = arr.length >= 4 ? arr.slice(0, 4).join('.') : '';
                        /*const v = await this.coordinator?.getString();
                        if (v) {
                            const ident = this.config.ident
                                ? this.config.ident.split('.').slice(0, 3).concat([v]).join('.')
                                : '';
                            if (ident && ident !== this.currentPlayer) {
                                await this.updateCurrentPlayer(ident, '');
                            }
                        }*/
                    }
                    break;
                case 'squeezeboxrpc':
                    {
                        /**
                         * Squeezebox sync groups
                         *
                         * squeezeboxrpc.<inst>.Players.<NAME>.SyncMaster contains the MAC (PlayerID) of the
                         * group master or is empty. Like Sonos, control is redirected to the master while
                         * the configured player is part of a sync group.
                         */
                        const dp = arr.length >= 4 ? `${arr.slice(0, 4).join('.')}.SyncMaster` : '';
                        this.coordinator =
                            (await Dataitem.create(
                                this.adapter,
                                {
                                    name: `${this.id}-coordinator`,
                                    type: 'triggered',
                                    dp: dp,
                                    writeable: false,
                                },
                                this,
                                this.basePanel.statesControler,
                            )) ?? undefined;
                        this.currentPlayer = arr.length >= 4 ? arr.slice(0, 4).join('.') : '';
                        await this.loadSqueezeboxPlayers();
                    }
                    break;
                default:
                    this.log.warn(
                        `Media page ${this.name} with id ${this.config.ident} is not supported - only alexa2, spotify-premium, mpd, sonos and squeezeboxrpc!`,
                    );
                    break;
            }
        }
        await super.init();
    }
    async createMainItems(
        c: pages.cardMediaDataItemOptions,
        enums: string | string[],
        dpInit: string | RegExp,
    ): Promise<pages.cardMediaDataItems> {
        const config = structuredClone(c);
        // search states for mode auto
        const tempConfig: Partial<pages.PageBase['config']> =
            enums || dpInit
                ? await this.basePanel.statesControler.getDataItemsFromAuto(dpInit, config, undefined, enums)
                : config;

        const tempItems: pages.cardMediaDataItems['data'] = await this.basePanel.statesControler.createDataItems(
            tempConfig?.data,
            this,
        );
        const logo = await this.initPageItems(config.logo);

        return {
            card: 'cardMedia',
            ident: config.ident ?? '',
            logo,
            logoItem: undefined,
            dpInit,
            data: tempItems,
        };
    }
    protected async onVisibilityChange(val: boolean): Promise<void> {
        if (val) {
            let index = this.items.findIndex(i => i.ident === this.currentPlayer);
            index = index === -1 ? 0 : index;
            if (index === 0) {
                this.playerName = '';
            }

            this.currentItem = this.items[index];
            if (this.currentItem && this.currentItem.logo) {
                if (!this.currentItem.logoItem) {
                    const logoItems = await this.createPageItems(this.currentItem.logo, 'logo');

                    this.currentItem.logoItem = logoItems && logoItems.length > 0 ? logoItems[0] : undefined;
                    if (this.currentItem.logoItem) {
                        this.currentItem.logoItem.canBeHidden = true;
                    }
                }
            }
            this.headlinePos = 0;
            this.titelPos = 0;
            this.artistPos = 0;
            this.knobPosition.reset();
        } else {
            for (const item of this.items) {
                if (item.logoItem) {
                    await item.logoItem.delete();
                    item.logoItem = undefined;
                }
            }
        }
        await super.onVisibilityChange(val);
    }

    async updateCurrentPlayer(dp: string, name: string): Promise<void> {
        if (this.currentPlayer === dp) {
            return;
        }
        if (this.itemAtCreate.indexOf(dp) !== -1) {
            return;
        }
        let index = this.items.findIndex(i => i.ident === dp);
        let newOne = false;
        if (index === -1) {
            if (this.config?.card === 'cardMedia') {
                if (!name) {
                    this.itemAtCreate.push(dp);
                    const o = dp ? await this.controller.adapter.getForeignObjectAsync(dp) : null;
                    if (o?.common && o.common?.name) {
                        name =
                            typeof o.common.name === 'object'
                                ? this.adapter.language
                                    ? o.common.name[this.adapter.language] || o.common.name.en
                                    : o.common.name.en
                                : o.common.name;
                    }
                }
                this.playerNameList[dp] = name;
                const reg = tools.getRegExp(`/^${dp.split('.').join('\\.')}\\./`) || dp;
                this.items.push(await this.createMainItems(this.config, '', reg));
                index = this.items.length - 1;
                this.items[index].ident = dp;
                newOne = true;
            }
        }

        if (this.serviceName === 'sonos' || this.serviceName === 'squeezeboxrpc') {
            if (this.pageItems) {
                for (const item of this.pageItems) {
                    item && (await item.delete());
                }
                this.removeTempItems();
            }
            const pi = [];
            if (this.pageItemConfig) {
                for (const pageitem of this.pageItemConfig) {
                    pi.push(
                        await this.initPageItems(
                            pageitem,
                            tools.getRegExp(
                                this.serviceName === 'squeezeboxrpc'
                                    ? `${this.items[index].ident}.`
                                    : this.items[index].ident || '',
                                { startsWith: true },
                            ) || '',
                        ),
                    );
                }
                this.pageItems = await this.createPageItems(pi /*,this.items[index].ident || ''*/);
            }
            // Hack: set Sonos favorites_set to the first favorite to reset the “still playing” behavior.
            if (this.serviceName === 'sonos' && index === 0) {
                if (this.items.length > 1) {
                    let hackDP = `${this.items[0].ident}.favorites_list`;
                    const s = await this.adapter.getForeignStateAsync(hackDP);
                    if (s && s.val && typeof s.val === 'string' && s.val.includes(',')) {
                        hackDP = `${this.items[0].ident}.favorites_set`;
                        await this.adapter.setForeignStateAsync(hackDP, s.val.split(',')[0] || '');
                    }
                }
            }
            this.playerName = '';
        } else {
            this.playerName = name;
        }
        this.currentItem = this.items[index];
        if (newOne) {
            if (this.currentItem && this.currentItem.logo) {
                if (!this.currentItem.logoItem) {
                    const logoItems = await this.createPageItems(this.currentItem.logo, 'logo');
                    this.currentItem.logoItem = logoItems && logoItems.length > 0 ? logoItems[0] : undefined;
                    if (this.currentItem.logoItem) {
                        this.currentItem.logoItem.canBeHidden = true;
                    }
                }
            }
        }
        this.itemAtCreate = this.itemAtCreate.filter(i => i !== dp);
        this.currentPlayer = dp;
        await this.update();
    }

    async update(): Promise<void> {
        if (!this.visibility || this.sleep) {
            return;
        }
        await super.update();
        // a knob scrolls the texts and counts the position itself: it gets a message only when something changed
        const knob = isKnobModel(this.basePanel.info.nspanel.model);
        // update all 5 seconds
        if (this.updateViewTimeout) {
            this.adapter.clearTimeout(this.updateViewTimeout);
        }
        if (!knob) {
            this.updateViewTimeout = this.adapter.setTimeout(async () => {
                this.updateViewTimeout = null;
                await this.update();
            }, 5000);
        }

        // Find current item by player ident, fallback to first item
        if (this.coordinator) {
            const ident = await this.getCoordinatorIdent();
            if (ident && ident !== this.currentPlayer) {
                await this.updateCurrentPlayer(ident, this.playerNameList[ident] || '');
                return;
            }
        }
        let index = this.items.findIndex(i => i.ident === this.currentPlayer);
        index = index === -1 ? 0 : index;
        if (index === 0) {
            this.playerName = '';
        }

        this.currentItem = this.items[index];
        const item = this.currentItem;
        if (!item) {
            return;
        }

        const message: Partial<pages.PageMediaMessage> = {};

        // ---------------------
        // Collect metadata
        // ---------------------
        let duration = '',
            elapsed = '',
            title = '',
            album = '',
            artist = '',
            station = '';

        const isPlaying = await this.isPlaying();
        // Title string
        {
            const v = await tools.getValueEntryString(item.data.title);
            if (v !== null) {
                title = v;
            }
        }

        // Headline: own text of the page, otherwise built from title or active device
        {
            const v = item.data.headline && (await item.data.headline.getString());
            let headline = v ?? '';

            if (!headline) {
                const ident = item.ident ?? '';
                headline = mediaHeadline({
                    // a knob always shows the name of the device or room, the title has its own line
                    mode: knob ? 'device' : this.config.headlineMode,
                    title,
                    ident,
                    playerName: this.playerName,
                    originalName: this.originalName,
                    deviceName: index === 0 ? this.originalName : (this.playerNameList[ident] ?? ''),
                });
            }
            message.headline = headline;
        }

        // Artist string
        {
            const v = await tools.getValueEntryString(item.data.artist);
            if (v !== null) {
                artist = v;
            }
        }

        // Station string
        {
            const v = await item.data.station?.getString();
            if (v != null && isPlaying) {
                station = v;
            }
        }

        // Duration + elapsed
        if (!station && item.data.duration && item.data.elapsed) {
            const d = await item.data.duration.getNumber(); // media length in ms
            if (d) {
                duration = tools.formatHMS(d);
            }

            if (item.data.elapsed.type === 'string') {
                const e = await item.data.elapsed.getString();
                if (e !== null) {
                    elapsed = e;
                }
            } else if (item.data.elapsed.type === 'number') {
                const e = await item.data.elapsed.getNumber();
                if (e != null) {
                    elapsed = tools.formatHMS(e);
                }
            }
        }

        // Album string
        if (item.data.album) {
            const v = await item.data.album.getString();
            if (v !== null) {
                album = v;
            }
        }

        const knobHeadline = message.headline;

        // ---------------------
        // Headline scrolling
        // ---------------------
        if (message.headline) {
            const { text, nextPos } = tools.buildScrollingText(message.headline, {
                // scroll within the title line of the model, shortHeadline() then leaves it unchanged
                maxSize: tools.headlineMaxChars(this.basePanel.info.nspanel.model),
                pos: this.headlinePos,
            });
            message.headline = text;
            this.headlinePos = nextPos;
        }

        // ---------------------
        // Title scrolling with duration/elapsed suffix
        // ---------------------
        {
            const suffix = station ? `| ${station} ` : `| ${elapsed}${duration ? `-${duration}` : ''}`;
            const { text, nextPos } = tools.buildScrollingText(title, {
                maxSize: 36,
                suffix,
                sep: ' ',
                pos: this.titelPos,
            });
            message.name = text;
            this.titelPos = nextPos;
        }

        // ---------------------
        // Artist/Album scrolling
        // ---------------------
        if (album || artist) {
            const div = album && artist ? ' | ' : '';
            const scrollText = album + div + artist;

            const { text, nextPos } = tools.buildScrollingText(scrollText, {
                maxSize: 36,
                pos: this.artistPos,
            });

            message.artist = text;
            this.artistPos = nextPos;
        }

        // ---------------------
        // Shuffle icon
        // ---------------------
        message.shuffle_icon = '';
        if (item.data.shuffle?.value?.type) {
            let value: null | true | false = null;
            if (!station && (!item.data.shuffle.enabled || (await item.data.shuffle.enabled.getBoolean()) === true)) {
                switch (item.data.shuffle.value.type) {
                    case 'string': {
                        const v = await item.data.shuffle.value.getString();
                        if (v !== null) {
                            value = ['OFF', 'FALSE'].indexOf(v.toUpperCase()) === -1;
                        }
                        break;
                    }
                    case 'number':
                        if (this.serviceName === 'squeezeboxrpc') {
                            // 0 = off, 1 = songs, 2 = albums
                            const n = await item.data.shuffle.value.getNumber();
                            value = n === null ? null : n !== 0;
                            if (n === 2) {
                                message.shuffle_icon = 'album';
                            }
                            break;
                        }
                    // falls through
                    case 'boolean': {
                        value = await item.data.shuffle.value.getBoolean();
                        break;
                    }
                    default: {
                        value = null;
                    }
                }
            }
            if (value !== null && !message.shuffle_icon) {
                message.shuffle_icon = value ? 'shuffle-variant' : 'shuffle-disabled';
            }
        }

        // ---------------------
        // Volume
        // ---------------------
        if ((await item.data.useGroupVolume?.getBoolean()) && item.data.volumeGroup) {
            const v = await tools.getScaledNumber(item.data.volumeGroup);
            if (v !== null) {
                this.config.filterType = 'volumeGroup';
                message.volume = String(v);
            }
        } else if (item.data.volume) {
            const v = await tools.getScaledNumber(item.data.volume);
            if (v !== null) {
                this.config.filterType = 'volume';
                message.volume = String(v);
            }
        }

        // ---------------------
        // Play/Pause state (mediaState preferred, fallback isPlaying)
        // ---------------------
        if (item.data.mediaState) {
            const v = await item.data.mediaState.getString();
            if (v !== null) {
                message.iconplaypause = !(await this.getMediaState()) ? 'play' : 'pause';
                if (item.data.stop || item.data.pause) {
                    message.onoffbuttonColor = v.toUpperCase() !== 'STOP' ? '65535' : '1374';
                } else {
                    message.onoffbuttonColor = message.iconplaypause !== 'pause' ? '65535' : '1374';
                }
            }
        } else {
            message.iconplaypause = isPlaying ? 'pause' : 'play';
            if (item.data.stop || item.data.pause) {
                message.onoffbuttonColor = isPlaying ? '65535' : '1374';
            } else {
                message.onoffbuttonColor = message.iconplaypause !== 'pause' ? '65535' : '1374';
            }
        }

        // ---------------------
        // Colors (title, artist, onOff)
        // ---------------------
        if (item.data.title) {
            const v = await tools.getIconEntryColor(
                item.data.title,
                isPlaying,
                Color.mediaTitleOn,
                Color.mediaTitleOff,
            );
            if (v !== null) {
                message.titelColor = v;
            }
        }
        if (item.data.artist) {
            const v = await tools.getIconEntryColor(
                item.data.artist,
                isPlaying,
                Color.mediaArtistOn,
                Color.mediaArtistOff,
            );
            if (v !== null) {
                message.artistColor = v;
            }
        }
        const power = item.data.power ? await item.data.power.getBoolean() : null;
        if (power !== null) {
            message.onoffbuttonColor = power ? '65535' : '1374';
        }
        if (item.data.onOffColor) {
            const v = await tools.getIconEntryColor(item.data.onOffColor, power ?? isPlaying, Color.mediaOnOffColor);
            message.onoffbuttonColor = v !== null ? v : 'disable';
        }

        // ---------------------
        // Logo
        // ---------------------
        if (item.logoItem && !knob) {
            message.logo = tools.getPayload(await item.logoItem.getPageItemPayload());
        }

        // ---------------------
        // Options / Navigation
        // ---------------------
        const pageItems = (await this.getOptions([])).slice(0, this.maxItems);
        while (pageItems.length < this.maxItems) {
            pageItems.push('~~~~~');
        }
        message.navigation = this.getNavigation();

        const msg: pages.PageMediaMessage = {
            ...PageMediaMessageDefault,
            ...message,
            id: 'media',
            options: pageItems.map(o => (o ? o : '~~~~~')),
        };

        if (knob) {
            this.noteHeadline(knobHeadline);
            await this.sendKnobMessage(item, {
                ...msg,
                headline: knobHeadline,
                name: title,
                // without an artist the station, never the album
                artist: artist || station,
                station,
            });
            return;
        }
        this.sendToPanel(this.getMessage(msg), false);
    }

    /**
     * The message for the panel model `knob`: headline, title and artist whole, the logo empty, behind the places the
     * cover, the state and the times as numbers (fields 59 to 62). It only goes out when something changed - the
     * position is no change as long as the knob counts it right.
     *
     * @param item the data of the current player
     * @param message the message with the texts as the player reports them
     */
    private async sendKnobMessage(
        item: pages.cardMediaDataItems,
        message: pages.PageMediaMessage & { station: string },
    ): Promise<void> {
        const playing = message.iconplaypause === 'pause';
        const now = Date.now();
        let clock: KnobMediaClock | undefined;
        if (!message.station && item.data.duration && item.data.elapsed) {
            const elapsed = item.data.elapsed;
            clock = knobMediaClock(
                {
                    durationMs: await item.data.duration.getNumber(),
                    elapsedMs:
                        elapsed.type === 'string'
                            ? parseMediaTime(await elapsed.getString())
                            : await elapsed.getNumber(),
                    ts: (await elapsed.getState())?.ts,
                    playing,
                },
                now,
            );
        }
        const cover = await this.getKnobCover(item);
        if (!this.visibility || this.sleep || this.unload) {
            // the page was left while the cover was loading
            return;
        }
        const clean = (text: string): string => text.replaceAll('~', '-');
        const build = (times: KnobMediaClock | undefined): string =>
            fitKnobMedia({
                headline: clean(
                    cutKnobMediaText(message.headline, tools.headlineMaxChars(this.basePanel.info.nspanel.model)),
                ),
                navigation: message.navigation,
                title: clean(message.name),
                titleColor: message.titelColor,
                artist: clean(message.artist),
                artistColor: message.artistColor,
                volume: message.volume,
                playIcon: Icons.GetIcon(message.iconplaypause),
                power: message.onoffbuttonColor,
                shuffle: Icons.GetIcon(message.shuffle_icon),
                items: message.options,
                extension: knobMediaExtension({ cover, playing, duration: times?.duration, position: times?.position }),
            });
        const times = this.knobPosition.times(clock, playing, now);
        if (this.isLastMessage(build(times.last))) {
            return;
        }
        this.sendToPanel(build(times.now), false);
        this.knobPosition.told(times.now, playing, now);
    }

    /**
     * The cover of the current title for the panel model `knob`. A cover that has to be loaded holds the message back
     * at most {@link KNOB_MEDIA_COVER_WAIT_MS}; when it arrives later the page is updated again.
     *
     * @param item the data of the current player
     * @returns id of the picture, '' = none (yet)
     */
    private async getKnobCover(item: pages.cardMediaDataItems): Promise<string> {
        const covers = this.adapter.knobImages?.covers;
        const state = covers && item.data.cover ? await item.data.cover.getState() : null;
        const source = typeof state?.val === 'string' ? state.val.trim() : '';
        if (!covers || !state || !source) {
            return '';
        }
        // a file that keeps its name for every title is told apart by the time it was written
        const key = source.startsWith('/') && !source.includes('?') ? `${source}#${state.lc}` : source;
        const known = covers.known(key);
        if (known !== undefined) {
            return known;
        }
        if (this.knobCoverWait?.key !== key) {
            const loading = covers.load(key);
            void loading.then(id => {
                if (id && this.visibility && !this.sleep && !this.unload) {
                    this.update().catch((e: unknown) => this.log.debug(`update with the cover failed: ${String(e)}`));
                }
            });
            if (this.knobCoverTimeout) {
                this.adapter.clearTimeout(this.knobCoverTimeout);
            }
            this.knobCoverWait = {
                key,
                done: Promise.race([
                    loading,
                    new Promise<string>(resolve => {
                        this.knobCoverTimeout = this.adapter.setTimeout(() => resolve(''), KNOB_MEDIA_COVER_WAIT_MS);
                    }),
                ]),
            };
        }
        return this.knobCoverWait.done;
    }

    private async getMediaState(): Promise<boolean | null> {
        if (!this.currentItem) {
            return null;
        }
        const item = this.currentItem.data.mediaState;
        if (item) {
            const v = await item.getString();
            if (v !== null) {
                return ['PLAY', '1', 'TRUE'].indexOf(v.toUpperCase()) !== -1;
            }
            const b = await item.getBoolean();
            if (b !== null) {
                return b;
            }
        }
        return null;
    }

    /**
     * The headline for the page list of a knob: the own text of the page, otherwise the name of the start device -
     * what the knob shows while nobody chose another device.
     *
     * @returns the headline and whether it comes from a state
     */
    public async readListHeadline(): Promise<{ text: string; fromState: boolean }> {
        const own = await super.readListHeadline();
        if (own.text) {
            return own;
        }
        return {
            text: mediaHeadline({
                mode: 'device',
                title: '',
                ident: this.items[0]?.ident ?? '',
                playerName: '',
                originalName: this.originalName,
                deviceName: this.originalName,
            }),
            fromState: own.fromState,
        };
    }

    protected getMessage(message: pages.PageMediaMessage): string {
        return tools.getPayload(
            tools.getPayloadRemoveTilde('entityUpd', this.shortHeadline(message.headline)),
            message.navigation,
            tools.getPayloadRemoveTilde(
                message.id,
                message.name,
                message.titelColor,
                message.artist,
                message.artistColor,
                message.volume,
                Icons.GetIcon(message.iconplaypause),
                message.onoffbuttonColor,
                Icons.GetIcon(message.shuffle_icon),
            ),
            message.logo, //'~~~~~'
            tools.getPayloadArray(message.options),
        );
    }

    onStateTrigger = async (dp: string, from: BaseTriggeredPage): Promise<void> => {
        if (from === this && this.coordinator && dp === this.coordinator.options.dp) {
            const ident = await this.getCoordinatorIdent();
            if (ident && ident !== this.currentPlayer) {
                await this.updateCurrentPlayer(ident, '');
            }
        }
        await this.update();
    };
    async reset(): Promise<void> {
        this.step = 0;
        this.headlinePos = 0;
        this.titelPos = 0;
        this.artistPos = 0;
    }
    async onButtonEvent(event: types.IncomingEvent): Promise<void> {
        if (!this.getVisibility() || this.sleep) {
            return;
        }
        await super.onButtonEvent(event);
        //if (event.mode !== 'media') return;
        if (isMediaButtonActionType(event.action)) {
            this.log.debug(`Receive event: ${JSON.stringify(event)}`);
        } else {
            return;
        }
        const items = this.currentItem;
        if (!items) {
            return;
        }
        switch (event.action) {
            case 'media-back': {
                items.data.backward && (await items.data.backward.setStateTrue());
                break;
            }
            case 'media-pause': {
                if (items.data.pause && items.data.play) {
                    if (await this.isPlaying()) {
                        await items.data.pause.setStateTrue();
                    } else {
                        await items.data.play.setStateTrue();
                    }
                } else if (items.data.mediaState) {
                    // nothing
                }
                break;
            }
            case 'media-next': {
                items.data.forward && (await items.data.forward.setStateTrue());
                break;
            }
            case 'media-shuffle': {
                if (
                    this.serviceName === 'squeezeboxrpc' &&
                    items.data.shuffle?.value &&
                    items.data.shuffle.value.type === 'number'
                ) {
                    // cycle 0 -> 1 -> 2 -> 0
                    const target = items.data.shuffle.set?.writeable
                        ? items.data.shuffle.set
                        : items.data.shuffle.value;
                    const v = (await items.data.shuffle.value.getNumber()) ?? 0;
                    await target.setState((v + 1) % 3);
                } else if (items.data.shuffle?.set?.writeable) {
                    await items.data.shuffle.set.setStateFlip();
                } else if (items.data.shuffle?.value?.writeable) {
                    await items.data.shuffle.value.setStateFlip();
                } else {
                    this.log.error(`Missing shuffle controller. Report to dev`);
                }
                break;
            }
            case 'volumeSlider': {
                this.blockUpdateUntilTime = new Date(new Date().getTime() + 1500);
                if ((await items.data.useGroupVolume?.getBoolean()) && items.data.volumeGroup) {
                    const v = parseInt(event.opt);
                    await tools.setScaledNumber(items.data.volumeGroup, v);
                } else if (
                    this.serviceName === 'squeezeboxrpc' &&
                    items.data.volume &&
                    (await items.data.useGroupVolume?.getBoolean())
                ) {
                    await this.setSqueezeboxGroupVolume(items, parseInt(event.opt));
                } else if (items.data.volume) {
                    const v = parseInt(event.opt);
                    await tools.setScaledNumber(items.data.volume, v);
                } else {
                    this.log.error(`Missing volumen controller. Report to dev`);
                }
                break;
            }
            case 'mode-speakerlist': {
                break;
            }
            case 'mode-playlist': {
                break;
            }
            case 'mode-tracklist': {
                break;
            }
            case 'mode-repeat': {
                break;
            }
            case 'mode-equalizer': {
                break;
            }
            case 'mode-seek': {
                break;
            }
            case 'mode-crossfade': {
                break;
            }
            case 'mode-favorites': {
                break;
            }
            case 'mode-insel': {
                break;
            }
            case 'media-OnOff': {
                if (items.data.power?.writeable) {
                    const power = (await items.data.power.getBoolean()) ?? false;
                    await items.data.power.setState(!power);
                    break;
                }
                const onoff = await this.isPlaying();
                if (items.data.mediaState) {
                    if (items.data.mediaState.writeable) {
                        await items.data.mediaState.setState(!onoff);
                        break;
                    }
                }
                if (onoff) {
                    if (items.data.stop) {
                        await items.data.stop.setStateTrue();
                    } else if (items.data.pause) {
                        await items.data.pause.setStateTrue();
                    }
                } else if (items.data.play) {
                    await items.data.play.setStateTrue();
                }

                break;
            }
        }
    }

    static async getPage(
        configManager: ConfigManager,
        page: ScriptConfig.PageMedia,
        gridItem: pages.PageBase,
        messages: string[],
        justCheck: boolean = false,
    ): Promise<{ gridItem: pages.PageBase; messages: string[] }> {
        const adapter = configManager.adapter;
        if (page.type !== 'cardMedia' || !gridItem.config || gridItem.config.card !== 'cardMedia') {
            const msg = `Error in page ${page.uniqueName}: Not a media page!`;
            messages.push(msg);
            adapter.log.warn(msg);
            return { gridItem, messages };
        }
        // check if id valid
        if (!page.media.id || configManager.validStateId(page.media.id) === false) {
            const msg = configManager.validStateId(page.media.id)
                ? `${page.uniqueName}: Media page has no device id!`
                : `${page.uniqueName}: Media page id ${page.media.id} is not valid!`;
            messages.push(msg);
            adapter.log.warn(msg);
            return { gridItem, messages };
        }

        // check if instance exist
        const parts = page.media.id.split('.');
        const adapterName = parts[0];

        // View aller Instanzen des Adapters holen
        const view = await adapter.getObjectViewAsync('system', 'instance', {
            startkey: `system.adapter.${adapterName}.`,
            endkey: `system.adapter.${adapterName}.\u9999`,
        });

        if (!view || !view.rows || view.rows.length === 0) {
            const msg = `${page.uniqueName}: Media page id - adapter: ${adapterName} has no instance - not exist - wrong id?!`;
            messages.push(msg);
            if (!justCheck) {
                adapter.log.error(msg);
            }
            return { gridItem, messages };
        }

        // Falls keine Instanznummer angegeben wurde (z. B. "alexa2"), wähle die kleinste gefundene
        if (parts.length === 1) {
            const instanceNums = view.rows
                .map(r => r.id.split('.').pop())
                .filter(n => n && /^\d+$/.test(n))
                .map(n => parseInt(n!, 10))
                .sort((a, b) => a - b);

            if (instanceNums.length > 0) {
                const chosen = String(instanceNums[0]);
                page.media.id = `${adapterName}.${chosen}`;
                adapter.log.debug(
                    `${page.uniqueName}: No instance in media id provided, using lowest available: ${page.media.id}`,
                );
                // parts für nachfolgende Checks aktualisieren
                parts.push(chosen);
            } else {
                const msg = `${page.uniqueName}: No numeric instance found for adapter ${adapterName}.`;
                messages.push(msg);
                if (!justCheck) {
                    adapter.log.error(msg);
                }
                return { gridItem, messages };
            }
        }

        // Sicherstellen, dass die gewählte/angegebene Instanz auch wirklich existiert
        const instanceId = `system.adapter.${parts.slice(0, 2).join('.')}`;
        if (view.rows.findIndex(v => v.id === instanceId) === -1) {
            const msg = `${page.uniqueName}: Media page id - adapter: ${parts.slice(0, 2).join('.')} has no instance - not exist - wrong id?!`;
            messages.push(msg);
            if (!justCheck) {
                adapter.log.error(msg);
            }
            return { gridItem, messages };
        }

        gridItem.config.card = 'cardMedia';
        if (page.media.headlineMode === 'device') {
            gridItem.config.headlineMode = 'device';
        }

        if (page.media.id.startsWith('spotify-premium.')) {
            return await getPageSpotify(configManager, page, gridItem, messages, justCheck);
        }
        if (page.media.id.startsWith('alexa2.')) {
            return await getPageAlexa(configManager, page, gridItem, messages, justCheck);
        }
        if (page.media.id.startsWith('mpd.')) {
            return await getPageMpd(configManager, page, gridItem, messages, justCheck);
        }
        if (page.media.id.startsWith('sonos.')) {
            return await getPageSonos(configManager, page, gridItem, messages, justCheck);
        }
        if (page.media.id.startsWith('squeezeboxrpc.')) {
            return await getPageSqueezebox(configManager, page, gridItem, messages, justCheck);
        }

        const msg = `${page.uniqueName}: Media page id ${page.media.id} is not supported - only alexa2, spotify-premium, mpd, sonos and squeezeboxrpc!`;
        messages.push(msg);
        adapter.log.warn(msg);

        return { gridItem, messages };
    }
    public async isPlaying(): Promise<boolean> {
        return (await this.currentItem?.data.isPlaying?.getBoolean()) ?? false;
    }
    /**
     * Handles a popup request.
     *
     * @param id - The ID of the item.
     * @param popup - The popup type.
     * @param action - The action to be performed.
     * @param value - The value associated with the action.
     * @param _event - The incoming event.
     * @returns A promise that resolves when the popup request is handled.
     */
    public async onPopupRequest(
        id: number | string,
        popup: types.PopupType | undefined,
        // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
        action: types.ButtonActionType | undefined | string,
        value: string | undefined,
        _event: types.IncomingEvent | null = null,
    ): Promise<void> {
        if (!this.pageItems || id == '') {
            this.log.debug(
                `onPopupRequest: No pageItems or id this is only a warning if u used a pageitem except: 'arrow': ${id}`,
            );
            return;
        }
        let item: PageItem | undefined;
        if (isNaN(Number(id)) && typeof id === 'string') {
            if (id === 'media') {
                return;
            }

            if (!(id in this)) {
                return;
            }
            const temp = (this as any)[id];
            if (!(temp instanceof PageItem)) {
                this.log.error(`onPopupRequest: id ${id} is not a PageItem!`);
                return;
            }
            item = temp;
        } else {
            await super.onPopupRequest(id, popup, action, value, _event);
            return;
        }
        if (!item) {
            this.log.error(`onPopupRequest: Cannot find PageItem for id ${id}`);
            return;
        }
        let msg: PopupMessages | null = null;
        if (action && value !== undefined && (await item.onCommand(action, value))) {
            return;
        } else if (globals.isPopupType(popup) && action !== 'bExit') {
            this.basePanel.lastCard = '';
            await this.basePanel.setActivePage(false);
            msg = await item.generatePopupMessages(popup, true);
            this.sleep = false;
        }
        if (msg !== null) {
            this.sleep = true;
            this.sendPopupToPanel(msg);
        }
    }
    /**
     * Resolves the device path of the group coordinator/master for the configured player.
     *
     * @returns The device path to control, or '' if unknown.
     */
    private async getCoordinatorIdent(): Promise<string> {
        if (!this.coordinator || !this.config.ident) {
            return '';
        }
        const v = await this.coordinator.getString();
        switch (this.serviceName) {
            case 'sonos':
                return v ? this.config.ident.split('.').slice(0, 3).concat([v]).join('.') : '';
            case 'squeezeboxrpc': {
                const own = this.config.ident.split('.').slice(0, 4).join('.');
                const mac = (v ?? '').trim();
                if (!mac) {
                    return own;
                }
                if (!this.squeezeboxPlayers[mac]) {
                    await this.loadSqueezeboxPlayers();
                }
                return this.squeezeboxPlayers[mac] ?? own;
            }
        }
        return '';
    }

    /**
     * Reads PlayerID (MAC) of all squeezeboxrpc players of the configured instance.
     */
    private async loadSqueezeboxPlayers(): Promise<void> {
        const inst = (this.config.ident ?? '').split('.').slice(0, 2).join('.');
        if (!inst) {
            return;
        }
        const states = await this.adapter.getForeignStatesAsync(`${inst}.Players.*.PlayerID`);
        const result: Record<string, string> = {};
        for (const id in states) {
            const val = states[id]?.val;
            if (typeof val === 'string' && val) {
                result[val] = id.split('.').slice(0, -1).join('.');
            }
        }
        this.squeezeboxPlayers = result;
    }

    /**
     * Sets the volume of a squeezebox sync group. The change of the master volume is added
     * to every sync member (clamped to 0..100), so the relative levels stay untouched.
     *
     * @param item - current media item (group master)
     * @param value - slider value 0..100
     */
    private async setSqueezeboxGroupVolume(item: pages.cardMediaDataItems, value: number): Promise<void> {
        if (!item.data.volume || !item.ident) {
            return;
        }
        const scale = item.data.volume.set?.options.scale ?? item.data.volume.value?.options.scale;
        const newRaw = Math.round(scale ? Color.scale(value, 0, 100, scale.min, scale.max ?? 100) : value);
        const masterState = await this.adapter.getForeignStateAsync(`${item.ident}.Volume`);
        const oldRaw = typeof masterState?.val === 'number' ? Math.max(0, masterState.val) : newRaw;
        const delta = newRaw - oldRaw;

        await tools.setScaledNumber(item.data.volume, value);
        if (delta === 0) {
            return;
        }
        const slaves = await this.adapter.getForeignStateAsync(`${item.ident}.SyncSlaves`);
        if (typeof slaves?.val !== 'string' || !slaves.val.trim()) {
            return;
        }
        for (const mac of slaves.val.split(',').map(s => s.trim())) {
            if (!mac) {
                continue;
            }
            if (!this.squeezeboxPlayers[mac]) {
                await this.loadSqueezeboxPlayers();
            }
            const path = this.squeezeboxPlayers[mac];
            if (!path || path === item.ident) {
                continue;
            }
            const state = await this.adapter.getForeignStateAsync(`${path}.Volume`);
            if (typeof state?.val !== 'number') {
                continue;
            }
            const current = Math.max(0, state.val);
            const next = Math.min(100, Math.max(0, Math.round(current + delta)));
            if (next !== current) {
                await this.adapter.setForeignStateAsync(`${path}.Volume`, next, false);
            }
        }
    }

    getdpInitForChild(): string | RegExp {
        switch (this.serviceName) {
            case 'sonos':
            case 'squeezeboxrpc':
                return this.currentItem?.ident ?? '';
            case 'alexa2':
            case 'spotify-premium':
            case 'mpd':
                return '';
        }
        return '';
    }

    async delete(): Promise<void> {
        await super.delete();
        await this.coordinator?.delete();
        if (this.updateViewTimeout) {
            this.adapter.clearTimeout(this.updateViewTimeout);
            this.updateViewTimeout = null;
        }
        if (this.knobCoverTimeout) {
            this.adapter.clearTimeout(this.knobCoverTimeout);
            this.knobCoverTimeout = undefined;
        }
        this.knobCoverWait = undefined;
        this.coordinator = undefined;
        for (const item of this.items) {
            if (item.logoItem) {
                await item.logoItem.delete();
                item.logoItem = undefined;
            }
        }
        this.items = [];
        this.currentItem = undefined;
    }
}

type _SelectValueFromBoolean = 'color' | 'string';

/**
 * Retrieves a value based on a boolean condition from a given item.
 *
 * @param item - The item from which to retrieve the value. It can be a record of boolean unions, a change type of keys, or a single data item.
 * @param type - The type of value to select from the boolean condition.
 * @param [value] - The boolean value to determine which value to retrieve. Defaults to true.
 * @returns A promise that resolves to the retrieved value as a string, or null if no value is found.
 */
export async function getValueFromBoolean(
    item:
        | Record<types.BooleanUnion, Dataitem | undefined>
        | pages.ChangeTypeOfKeys<NSPanel.ColorEntryType, Dataitem | undefined>
        | Dataitem
        | undefined,
    type: _SelectValueFromBoolean,
    value: boolean = true,
): Promise<string | null> {
    if (item) {
        if (isDataItem(item)) {
            const v = await getValueFromData(item, type);
            if (v !== null) {
                return v;
            }
        } else {
            const colorOn = item.true && (await getValueFromData(item.true, type));
            const colorOff = !value && item.false && (await getValueFromData(item.false, type));
            if (colorOff) {
                return colorOff;
            }
            return colorOn || null;
        }
    }
    return null;
}

/**
 * Retrieves a value from a Dataitem based on the specified type.
 *
 * @param item - The data item from which to retrieve the value.
 * @param type - The type of value to retrieve, either 'string' or 'color'.
 * @returns A promise that resolves to the retrieved value as a string, or null if no value is found.
 */
async function getValueFromData(item: Dataitem, type: _SelectValueFromBoolean): Promise<string | null> {
    switch (type) {
        case 'string': {
            return item.getString();
        }
        case 'color': {
            return item.getRGBDec();
        }
    }
}
