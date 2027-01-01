"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var pageMedia_exports = {};
__export(pageMedia_exports, {
  PageMedia: () => PageMedia,
  getValueFromBoolean: () => getValueFromBoolean
});
module.exports = __toCommonJS(pageMedia_exports);
var import_data_item = require("../controller/data-item");
var import_Color = require("../const/Color");
var import_icon_mapping = require("../const/icon_mapping");
var globals = __toESM(require("../types/function-and-const"));
var tools = __toESM(require("../const/tools"));
var import_pageMenu = require("./pageMenu");
var import_Page = require("../classes/Page");
var import_getSpotify = require("./tools/getSpotify");
var import_getAlexa = require("./tools/getAlexa");
var import_getMpd = require("./tools/getMpd");
var import_getSonos = require("./tools/getSonos");
var import_getSqueezebox = require("./tools/getSqueezebox");
var import_pageItem = require("./pageItem");
var import_media_headline = require("./media-headline");
var import_knob = require("../types/knob");
var import_knob_message = require("./knob-message");
var import_media_knob = require("./media-knob");
function isMediaServiceName(name) {
  return name === "alexa2" || name === "spotify-premium" || name === "mpd" || name === "sonos" || name === "squeezeboxrpc" || name === "";
}
const PageMediaMessageDefault = {
  event: "entityUpd",
  headline: "",
  navigation: "~~~~~~~~~",
  id: "",
  name: "",
  titelColor: String(import_Color.Color.rgb_dec565(import_Color.Color.White)),
  artist: "",
  artistColor: String(import_Color.Color.rgb_dec565(import_Color.Color.White)),
  volume: "",
  iconplaypause: "",
  onoffbuttonColor: "",
  shuffle_icon: "",
  logo: "~~~~~",
  options: []
};
class PageMedia extends import_pageMenu.PageMenu {
  config;
  items = [];
  currentItem;
  step = 0;
  headlinePos = 0;
  titelPos = 0;
  artistPos = 0;
  originalName = "";
  playerName = "";
  serviceName = "";
  /**
   * squeezeboxrpc: map of player MAC (PlayerID) to player device path
   */
  squeezeboxPlayers = {};
  itemAtCreate = [];
  playerNameList = {};
  updateViewTimeout = null;
  /**
   * The identifier of the current media player.
   * Alexa ist es this.config.ident - der Pfad zum device
   */
  currentPlayer;
  coordinator;
  /**
   * alexa2: the speaker list moves the playing music to the new Echo. Starts with the option of the page
   * (speakerMoveMusic), the toolbar item `alexa-move-music` switches it - kept in memory only, until the adapter
   * restarts.
   */
  moveMusic;
  /** panel model `knob`: what it was told about the position */
  knobPosition = new import_media_knob.KnobMediaPosition();
  /** panel model `knob`: the cover a message waits for, at most {@link KNOB_MEDIA_COVER_WAIT_MS} */
  knobCoverWait;
  knobCoverTimeout;
  get logo() {
    return this.currentItem?.logoItem;
  }
  constructor(config, options) {
    super(config, options);
    this.config = options.config;
    this.currentPlayer = this.config.ident ?? "";
    this.moveMusic = this.config.moveMusic !== false;
    this.minUpdateInterval = 1800;
  }
  async init() {
    if (this.config?.card === "cardMedia") {
      const i = await this.createMainItems(this.config, this.enums, this.dpInit);
      i.ident = this.config.ident ?? "";
      this.items.push(i);
      const id = this.config.ident ?? "";
      const o = id ? await this.controller.adapter.getForeignObjectAsync(id) : null;
      this.originalName = o?.common && o.common?.name && (typeof o.common.name === "object" ? o.common.name.de || o.common.name.en : o?.common?.name) || "";
      const arr = typeof this.config.ident === "string" ? this.config.ident.split(".") : [];
      this.serviceName = isMediaServiceName(arr[0]) ? arr[0] : "";
      switch (this.serviceName) {
        case "alexa2":
        case "spotify-premium":
        case "mpd":
          break;
        case "sonos":
          {
            const dp = arr.length >= 4 ? `${arr.slice(0, 4).join(".")}.coordinator` : "";
            this.coordinator = await import_data_item.Dataitem.create(
              this.adapter,
              {
                name: `${this.id}-coordinator`,
                type: "triggered",
                dp,
                writeable: false
              },
              this,
              this.basePanel.statesControler
            ) ?? void 0;
            this.currentPlayer = arr.length >= 4 ? arr.slice(0, 4).join(".") : "";
          }
          break;
        case "squeezeboxrpc":
          {
            const dp = arr.length >= 4 ? `${arr.slice(0, 4).join(".")}.SyncMaster` : "";
            this.coordinator = await import_data_item.Dataitem.create(
              this.adapter,
              {
                name: `${this.id}-coordinator`,
                type: "triggered",
                dp,
                writeable: false
              },
              this,
              this.basePanel.statesControler
            ) ?? void 0;
            this.currentPlayer = arr.length >= 4 ? arr.slice(0, 4).join(".") : "";
            await this.loadSqueezeboxPlayers();
          }
          break;
        default:
          this.log.warn(
            `Media page ${this.name} with id ${this.config.ident} is not supported - only alexa2, spotify-premium, mpd, sonos and squeezeboxrpc!`
          );
          break;
      }
    }
    await super.init();
  }
  async createMainItems(c, enums, dpInit) {
    const config = structuredClone(c);
    const tempConfig = enums || dpInit ? await this.basePanel.statesControler.getDataItemsFromAuto(dpInit, config, void 0, enums) : config;
    const tempItems = await this.basePanel.statesControler.createDataItems(
      tempConfig?.data,
      this
    );
    const logo = await this.initPageItems(config.logo);
    return {
      card: "cardMedia",
      ident: config.ident ?? "",
      logo,
      logoItem: void 0,
      dpInit,
      data: tempItems
    };
  }
  async onVisibilityChange(val) {
    if (val) {
      let index = this.items.findIndex((i) => i.ident === this.currentPlayer);
      index = index === -1 ? 0 : index;
      if (index === 0) {
        this.playerName = "";
      }
      this.currentItem = this.items[index];
      if (this.currentItem && this.currentItem.logo) {
        if (!this.currentItem.logoItem) {
          const logoItems = await this.createPageItems(this.currentItem.logo, "logo");
          this.currentItem.logoItem = logoItems && logoItems.length > 0 ? logoItems[0] : void 0;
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
          item.logoItem = void 0;
        }
      }
    }
    await super.onVisibilityChange(val);
  }
  async updateCurrentPlayer(dp, name) {
    if (this.currentPlayer === dp) {
      return;
    }
    if (this.itemAtCreate.indexOf(dp) !== -1) {
      return;
    }
    let index = this.items.findIndex((i) => i.ident === dp);
    let newOne = false;
    if (index === -1) {
      if (this.config?.card === "cardMedia") {
        if (!name) {
          this.itemAtCreate.push(dp);
          const o = dp ? await this.controller.adapter.getForeignObjectAsync(dp) : null;
          if (o?.common && o.common?.name) {
            name = typeof o.common.name === "object" ? this.adapter.language ? o.common.name[this.adapter.language] || o.common.name.en : o.common.name.en : o.common.name;
          }
        }
        this.playerNameList[dp] = name;
        const reg = tools.getRegExp(`/^${dp.split(".").join("\\.")}\\./`) || dp;
        this.items.push(await this.createMainItems(this.config, "", reg));
        index = this.items.length - 1;
        this.items[index].ident = dp;
        newOne = true;
      }
    }
    if (this.serviceName === "sonos" || this.serviceName === "squeezeboxrpc") {
      if (this.pageItems) {
        for (const item of this.pageItems) {
          item && await item.delete();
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
                this.serviceName === "squeezeboxrpc" ? `${this.items[index].ident}.` : this.items[index].ident || "",
                { startsWith: true }
              ) || ""
            )
          );
        }
        this.pageItems = await this.createPageItems(
          pi
          /*,this.items[index].ident || ''*/
        );
      }
      if (this.serviceName === "sonos" && index === 0) {
        if (this.items.length > 1) {
          let hackDP = `${this.items[0].ident}.favorites_list`;
          const s = await this.adapter.getForeignStateAsync(hackDP);
          if (s && s.val && typeof s.val === "string" && s.val.includes(",")) {
            hackDP = `${this.items[0].ident}.favorites_set`;
            await this.adapter.setForeignStateAsync(hackDP, s.val.split(",")[0] || "");
          }
        }
      }
      this.playerName = "";
    } else {
      this.playerName = name;
    }
    this.currentItem = this.items[index];
    if (newOne) {
      if (this.currentItem && this.currentItem.logo) {
        if (!this.currentItem.logoItem) {
          const logoItems = await this.createPageItems(this.currentItem.logo, "logo");
          this.currentItem.logoItem = logoItems && logoItems.length > 0 ? logoItems[0] : void 0;
          if (this.currentItem.logoItem) {
            this.currentItem.logoItem.canBeHidden = true;
          }
        }
      }
    }
    this.itemAtCreate = this.itemAtCreate.filter((i) => i !== dp);
    this.currentPlayer = dp;
    await this.update();
  }
  async update() {
    if (!this.visibility || this.sleep) {
      return;
    }
    await super.update();
    const knob = (0, import_knob.isKnobModel)(this.basePanel.info.nspanel.model);
    if (this.updateViewTimeout) {
      this.adapter.clearTimeout(this.updateViewTimeout);
    }
    if (!knob) {
      this.updateViewTimeout = this.adapter.setTimeout(async () => {
        this.updateViewTimeout = null;
        await this.update();
      }, 5e3);
    }
    if (this.coordinator) {
      const ident = await this.getCoordinatorIdent();
      if (ident && ident !== this.currentPlayer) {
        await this.updateCurrentPlayer(ident, this.playerNameList[ident] || "");
        return;
      }
    }
    let index = this.items.findIndex((i) => i.ident === this.currentPlayer);
    index = index === -1 ? 0 : index;
    if (index === 0) {
      this.playerName = "";
    }
    this.currentItem = this.items[index];
    const item = this.currentItem;
    if (!item) {
      return;
    }
    const message = {};
    let duration = "", elapsed = "", title = "", album = "", artist = "", station = "";
    const isPlaying = await this.isPlaying();
    {
      const v = await tools.getValueEntryString(item.data.title);
      if (v !== null) {
        title = v;
      }
    }
    {
      const v = item.data.headline && await item.data.headline.getString();
      let headline = v ?? "";
      if (!headline) {
        const ident = item.ident ?? "";
        headline = (0, import_media_headline.mediaHeadline)({
          // a knob always shows the name of the device or room, the title has its own line
          mode: knob ? "device" : this.config.headlineMode,
          title,
          ident,
          playerName: this.playerName,
          originalName: this.originalName,
          deviceName: index === 0 ? this.originalName : this.playerNameList[ident] ?? ""
        });
      }
      message.headline = headline;
    }
    {
      const v = await tools.getValueEntryString(item.data.artist);
      if (v !== null) {
        artist = v;
      }
    }
    {
      const v = await item.data.station?.getString();
      if (v != null && isPlaying) {
        station = v;
      }
    }
    if (!station && item.data.duration && item.data.elapsed) {
      const d = await item.data.duration.getNumber();
      if (d) {
        duration = tools.formatHMS(d);
      }
      if (item.data.elapsed.type === "string") {
        const e = await item.data.elapsed.getString();
        if (e !== null) {
          elapsed = e;
        }
      } else if (item.data.elapsed.type === "number") {
        const e = await item.data.elapsed.getNumber();
        if (e != null) {
          elapsed = tools.formatHMS(e);
        }
      }
    }
    if (item.data.album) {
      const v = await item.data.album.getString();
      if (v !== null) {
        album = v;
      }
    }
    const knobHeadline = message.headline;
    if (message.headline) {
      const { text, nextPos } = tools.buildScrollingText(message.headline, {
        // scroll within the title line of the model, shortHeadline() then leaves it unchanged
        maxSize: tools.headlineMaxChars(this.basePanel.info.nspanel.model),
        pos: this.headlinePos
      });
      message.headline = text;
      this.headlinePos = nextPos;
    }
    {
      const suffix = station ? `| ${station} ` : `| ${elapsed}${duration ? `-${duration}` : ""}`;
      const { text, nextPos } = tools.buildScrollingText(title, {
        maxSize: 36,
        suffix,
        sep: " ",
        pos: this.titelPos
      });
      message.name = text;
      this.titelPos = nextPos;
    }
    if (album || artist) {
      const div = album && artist ? " | " : "";
      const scrollText = album + div + artist;
      const { text, nextPos } = tools.buildScrollingText(scrollText, {
        maxSize: 36,
        pos: this.artistPos
      });
      message.artist = text;
      this.artistPos = nextPos;
    }
    message.shuffle_icon = "";
    if (item.data.shuffle?.value?.type) {
      let value = null;
      if (!station && (!item.data.shuffle.enabled || await item.data.shuffle.enabled.getBoolean() === true)) {
        switch (item.data.shuffle.value.type) {
          case "string": {
            const v = await item.data.shuffle.value.getString();
            if (v !== null) {
              value = ["OFF", "FALSE"].indexOf(v.toUpperCase()) === -1;
            }
            break;
          }
          case "number":
            if (this.serviceName === "squeezeboxrpc") {
              const n = await item.data.shuffle.value.getNumber();
              value = n === null ? null : n !== 0;
              if (n === 2) {
                message.shuffle_icon = "album";
              }
              break;
            }
          // falls through
          case "boolean": {
            value = await item.data.shuffle.value.getBoolean();
            break;
          }
          default: {
            value = null;
          }
        }
      }
      if (value !== null && !message.shuffle_icon) {
        message.shuffle_icon = value ? "shuffle-variant" : "shuffle-disabled";
      }
    }
    if (await item.data.useGroupVolume?.getBoolean() && item.data.volumeGroup) {
      const v = await tools.getScaledNumber(item.data.volumeGroup);
      if (v !== null) {
        this.config.filterType = "volumeGroup";
        message.volume = String(v);
      }
    } else if (item.data.volume) {
      const v = await tools.getScaledNumber(item.data.volume);
      if (v !== null) {
        this.config.filterType = "volume";
        message.volume = String(v);
      }
    }
    if (item.data.mediaState) {
      const v = await item.data.mediaState.getString();
      if (v !== null) {
        message.iconplaypause = !await this.getMediaState() ? "play" : "pause";
        if (item.data.stop || item.data.pause) {
          message.onoffbuttonColor = v.toUpperCase() !== "STOP" ? "65535" : "1374";
        } else {
          message.onoffbuttonColor = message.iconplaypause !== "pause" ? "65535" : "1374";
        }
      }
    } else {
      message.iconplaypause = isPlaying ? "pause" : "play";
      if (item.data.stop || item.data.pause) {
        message.onoffbuttonColor = isPlaying ? "65535" : "1374";
      } else {
        message.onoffbuttonColor = message.iconplaypause !== "pause" ? "65535" : "1374";
      }
    }
    if (item.data.title) {
      const v = await tools.getIconEntryColor(
        item.data.title,
        isPlaying,
        import_Color.Color.mediaTitleOn,
        import_Color.Color.mediaTitleOff
      );
      if (v !== null) {
        message.titelColor = v;
      }
    }
    if (item.data.artist) {
      const v = await tools.getIconEntryColor(
        item.data.artist,
        isPlaying,
        import_Color.Color.mediaArtistOn,
        import_Color.Color.mediaArtistOff
      );
      if (v !== null) {
        message.artistColor = v;
      }
    }
    const power = item.data.power ? await item.data.power.getBoolean() : null;
    if (power !== null) {
      message.onoffbuttonColor = power ? "65535" : "1374";
    }
    if (item.data.onOffColor) {
      const v = await tools.getIconEntryColor(item.data.onOffColor, power ?? isPlaying, import_Color.Color.mediaOnOffColor);
      message.onoffbuttonColor = v !== null ? v : "disable";
    }
    if (item.logoItem && !knob) {
      message.logo = tools.getPayload(await item.logoItem.getPageItemPayload());
    }
    const pageItems = (await this.getOptions([])).slice(0, this.maxItems);
    while (pageItems.length < this.maxItems) {
      pageItems.push("~~~~~");
    }
    message.navigation = this.getNavigation();
    const msg = {
      ...PageMediaMessageDefault,
      ...message,
      id: "media",
      options: pageItems.map((o) => o ? o : "~~~~~")
    };
    if (knob) {
      this.noteHeadline(knobHeadline);
      await this.sendKnobMessage(item, {
        ...msg,
        headline: knobHeadline,
        name: title,
        // without an artist the station, never the album
        artist: artist || station,
        station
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
  async sendKnobMessage(item, message) {
    const playing = message.iconplaypause === "pause";
    const now = Date.now();
    let clock;
    if (!message.station && item.data.duration && item.data.elapsed) {
      const elapsed = item.data.elapsed;
      clock = (0, import_media_knob.knobMediaClock)(
        {
          durationMs: await item.data.duration.getNumber(),
          elapsedMs: elapsed.type === "string" ? (0, import_media_knob.parseMediaTime)(await elapsed.getString()) : await elapsed.getNumber(),
          ts: (await elapsed.getState())?.ts,
          playing
        },
        now
      );
    }
    const cover = await this.getKnobCover(item);
    if (!this.visibility || this.sleep || this.unload) {
      return;
    }
    const clean = (text) => text.replaceAll("~", "-");
    const build = (times2) => (0, import_knob_message.fitKnobMedia)({
      headline: clean(
        (0, import_knob.cutKnobMediaText)(message.headline, tools.headlineMaxChars(this.basePanel.info.nspanel.model))
      ),
      navigation: message.navigation,
      title: clean(message.name),
      titleColor: message.titelColor,
      artist: clean(message.artist),
      artistColor: message.artistColor,
      volume: message.volume,
      playIcon: import_icon_mapping.Icons.GetIcon(message.iconplaypause),
      power: message.onoffbuttonColor,
      shuffle: import_icon_mapping.Icons.GetIcon(message.shuffle_icon),
      items: message.options,
      extension: (0, import_knob.knobMediaExtension)({ cover, playing, duration: times2?.duration, position: times2?.position })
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
  async getKnobCover(item) {
    const covers = this.adapter.knobImages?.covers;
    const state = covers && item.data.cover ? await item.data.cover.getState() : null;
    const source = typeof state?.val === "string" ? state.val.trim() : "";
    if (!covers || !state || !source) {
      return "";
    }
    const key = source.startsWith("/") && !source.includes("?") ? `${source}#${state.lc}` : source;
    const known = covers.known(key);
    if (known !== void 0) {
      return known;
    }
    if (this.knobCoverWait?.key !== key) {
      const loading = covers.load(key);
      void loading.then((id) => {
        if (id && this.visibility && !this.sleep && !this.unload) {
          this.update().catch((e) => this.log.debug(`update with the cover failed: ${String(e)}`));
        }
      });
      if (this.knobCoverTimeout) {
        this.adapter.clearTimeout(this.knobCoverTimeout);
      }
      this.knobCoverWait = {
        key,
        done: Promise.race([
          loading,
          new Promise((resolve) => {
            this.knobCoverTimeout = this.adapter.setTimeout(() => resolve(""), import_knob.KNOB_MEDIA_COVER_WAIT_MS);
          })
        ])
      };
    }
    return this.knobCoverWait.done;
  }
  async getMediaState() {
    if (!this.currentItem) {
      return null;
    }
    const item = this.currentItem.data.mediaState;
    if (item) {
      const v = await item.getString();
      if (v !== null) {
        return ["PLAY", "1", "TRUE"].indexOf(v.toUpperCase()) !== -1;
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
  async readListHeadline() {
    const own = await super.readListHeadline();
    if (own.text) {
      return own;
    }
    return {
      text: (0, import_media_headline.mediaHeadline)({
        mode: "device",
        title: "",
        ident: this.items[0]?.ident ?? "",
        playerName: "",
        originalName: this.originalName,
        deviceName: this.originalName
      }),
      fromState: own.fromState
    };
  }
  getMessage(message) {
    return tools.getPayload(
      tools.getPayloadRemoveTilde("entityUpd", this.shortHeadline(message.headline)),
      message.navigation,
      tools.getPayloadRemoveTilde(
        message.id,
        message.name,
        message.titelColor,
        message.artist,
        message.artistColor,
        message.volume,
        import_icon_mapping.Icons.GetIcon(message.iconplaypause),
        message.onoffbuttonColor,
        import_icon_mapping.Icons.GetIcon(message.shuffle_icon)
      ),
      message.logo,
      //'~~~~~'
      tools.getPayloadArray(message.options)
    );
  }
  onStateTrigger = async (dp, from) => {
    if (from === this && this.coordinator && dp === this.coordinator.options.dp) {
      const ident = await this.getCoordinatorIdent();
      if (ident && ident !== this.currentPlayer) {
        await this.updateCurrentPlayer(ident, "");
      }
    }
    await this.update();
  };
  async reset() {
    this.step = 0;
    this.headlinePos = 0;
    this.titelPos = 0;
    this.artistPos = 0;
  }
  async onButtonEvent(event) {
    if (!this.getVisibility() || this.sleep) {
      return;
    }
    await super.onButtonEvent(event);
    if ((0, import_Page.isMediaButtonActionType)(event.action)) {
      this.log.debug(`Receive event: ${JSON.stringify(event)}`);
    } else {
      return;
    }
    const items = this.currentItem;
    if (!items) {
      return;
    }
    switch (event.action) {
      case "media-back": {
        items.data.backward && await items.data.backward.setStateTrue();
        break;
      }
      case "media-pause": {
        if (items.data.pause && items.data.play) {
          if (await this.isPlaying()) {
            await items.data.pause.setStateTrue();
          } else {
            await items.data.play.setStateTrue();
          }
        } else if (items.data.mediaState) {
        }
        break;
      }
      case "media-next": {
        items.data.forward && await items.data.forward.setStateTrue();
        break;
      }
      case "media-shuffle": {
        if (this.serviceName === "squeezeboxrpc" && items.data.shuffle?.value && items.data.shuffle.value.type === "number") {
          const target = items.data.shuffle.set?.writeable ? items.data.shuffle.set : items.data.shuffle.value;
          const v = await items.data.shuffle.value.getNumber() ?? 0;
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
      case "volumeSlider": {
        this.blockUpdateUntilTime = new Date((/* @__PURE__ */ new Date()).getTime() + 1500);
        if (await items.data.useGroupVolume?.getBoolean() && items.data.volumeGroup) {
          const v = parseInt(event.opt);
          await tools.setScaledNumber(items.data.volumeGroup, v);
        } else if (this.serviceName === "squeezeboxrpc" && items.data.volume && await items.data.useGroupVolume?.getBoolean()) {
          await this.setSqueezeboxGroupVolume(items, parseInt(event.opt));
        } else if (items.data.volume) {
          const v = parseInt(event.opt);
          await tools.setScaledNumber(items.data.volume, v);
        } else {
          this.log.error(`Missing volumen controller. Report to dev`);
        }
        break;
      }
      case "mode-speakerlist": {
        break;
      }
      case "mode-playlist": {
        break;
      }
      case "mode-tracklist": {
        break;
      }
      case "mode-repeat": {
        break;
      }
      case "mode-equalizer": {
        break;
      }
      case "mode-seek": {
        break;
      }
      case "mode-crossfade": {
        break;
      }
      case "mode-favorites": {
        break;
      }
      case "mode-insel": {
        break;
      }
      case "media-OnOff": {
        if (items.data.power?.writeable) {
          const power = await items.data.power.getBoolean() ?? false;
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
  static async getPage(configManager, page, gridItem, messages, justCheck = false) {
    const adapter = configManager.adapter;
    if (page.type !== "cardMedia" || !gridItem.config || gridItem.config.card !== "cardMedia") {
      const msg2 = `Error in page ${page.uniqueName}: Not a media page!`;
      messages.push(msg2);
      adapter.log.warn(msg2);
      return { gridItem, messages };
    }
    if (!page.media.id || configManager.validStateId(page.media.id) === false) {
      const msg2 = configManager.validStateId(page.media.id) ? `${page.uniqueName}: Media page has no device id!` : `${page.uniqueName}: Media page id ${page.media.id} is not valid!`;
      messages.push(msg2);
      adapter.log.warn(msg2);
      return { gridItem, messages };
    }
    const parts = page.media.id.split(".");
    const adapterName = parts[0];
    const view = await adapter.getObjectViewAsync("system", "instance", {
      startkey: `system.adapter.${adapterName}.`,
      endkey: `system.adapter.${adapterName}.\u9999`
    });
    if (!view || !view.rows || view.rows.length === 0) {
      const msg2 = `${page.uniqueName}: Media page id - adapter: ${adapterName} has no instance - not exist - wrong id?!`;
      messages.push(msg2);
      if (!justCheck) {
        adapter.log.error(msg2);
      }
      return { gridItem, messages };
    }
    if (parts.length === 1) {
      const instanceNums = view.rows.map((r) => r.id.split(".").pop()).filter((n) => n && /^\d+$/.test(n)).map((n) => parseInt(n, 10)).sort((a, b) => a - b);
      if (instanceNums.length > 0) {
        const chosen = String(instanceNums[0]);
        page.media.id = `${adapterName}.${chosen}`;
        adapter.log.debug(
          `${page.uniqueName}: No instance in media id provided, using lowest available: ${page.media.id}`
        );
        parts.push(chosen);
      } else {
        const msg2 = `${page.uniqueName}: No numeric instance found for adapter ${adapterName}.`;
        messages.push(msg2);
        if (!justCheck) {
          adapter.log.error(msg2);
        }
        return { gridItem, messages };
      }
    }
    const instanceId = `system.adapter.${parts.slice(0, 2).join(".")}`;
    if (view.rows.findIndex((v) => v.id === instanceId) === -1) {
      const msg2 = `${page.uniqueName}: Media page id - adapter: ${parts.slice(0, 2).join(".")} has no instance - not exist - wrong id?!`;
      messages.push(msg2);
      if (!justCheck) {
        adapter.log.error(msg2);
      }
      return { gridItem, messages };
    }
    gridItem.config.card = "cardMedia";
    if (page.media.headlineMode === "device") {
      gridItem.config.headlineMode = "device";
    }
    if (page.media.id.startsWith("spotify-premium.")) {
      return await (0, import_getSpotify.getPageSpotify)(configManager, page, gridItem, messages, justCheck);
    }
    if (page.media.id.startsWith("alexa2.")) {
      return await (0, import_getAlexa.getPageAlexa)(configManager, page, gridItem, messages, justCheck);
    }
    if (page.media.id.startsWith("mpd.")) {
      return await (0, import_getMpd.getPageMpd)(configManager, page, gridItem, messages, justCheck);
    }
    if (page.media.id.startsWith("sonos.")) {
      return await (0, import_getSonos.getPageSonos)(configManager, page, gridItem, messages, justCheck);
    }
    if (page.media.id.startsWith("squeezeboxrpc.")) {
      return await (0, import_getSqueezebox.getPageSqueezebox)(configManager, page, gridItem, messages, justCheck);
    }
    const msg = `${page.uniqueName}: Media page id ${page.media.id} is not supported - only alexa2, spotify-premium, mpd, sonos and squeezeboxrpc!`;
    messages.push(msg);
    adapter.log.warn(msg);
    return { gridItem, messages };
  }
  async isPlaying() {
    return await this.currentItem?.data.isPlaying?.getBoolean() ?? false;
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
  async onPopupRequest(id, popup, action, value, _event = null) {
    if (!this.pageItems || id == "") {
      this.log.debug(
        `onPopupRequest: No pageItems or id this is only a warning if u used a pageitem except: 'arrow': ${id}`
      );
      return;
    }
    let item;
    if (isNaN(Number(id)) && typeof id === "string") {
      if (id === "media") {
        return;
      }
      if (!(id in this)) {
        return;
      }
      const temp = this[id];
      if (!(temp instanceof import_pageItem.PageItem)) {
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
    let msg = null;
    if (action && value !== void 0 && await item.onCommand(action, value)) {
      return;
    } else if (globals.isPopupType(popup) && action !== "bExit") {
      this.basePanel.lastCard = "";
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
  async getCoordinatorIdent() {
    if (!this.coordinator || !this.config.ident) {
      return "";
    }
    const v = await this.coordinator.getString();
    switch (this.serviceName) {
      case "sonos":
        return v ? this.config.ident.split(".").slice(0, 3).concat([v]).join(".") : "";
      case "squeezeboxrpc": {
        const own = this.config.ident.split(".").slice(0, 4).join(".");
        const mac = (v ?? "").trim();
        if (!mac) {
          return own;
        }
        if (!this.squeezeboxPlayers[mac]) {
          await this.loadSqueezeboxPlayers();
        }
        return this.squeezeboxPlayers[mac] ?? own;
      }
    }
    return "";
  }
  /**
   * Reads PlayerID (MAC) of all squeezeboxrpc players of the configured instance.
   */
  async loadSqueezeboxPlayers() {
    const inst = (this.config.ident ?? "").split(".").slice(0, 2).join(".");
    if (!inst) {
      return;
    }
    const states = await this.adapter.getForeignStatesAsync(`${inst}.Players.*.PlayerID`);
    const result = {};
    for (const id in states) {
      const val = states[id]?.val;
      if (typeof val === "string" && val) {
        result[val] = id.split(".").slice(0, -1).join(".");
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
  async setSqueezeboxGroupVolume(item, value) {
    if (!item.data.volume || !item.ident) {
      return;
    }
    const scale = item.data.volume.set?.options.scale ?? item.data.volume.value?.options.scale;
    const newRaw = Math.round(scale ? import_Color.Color.scale(value, 0, 100, scale.min, scale.max ?? 100) : value);
    const masterState = await this.adapter.getForeignStateAsync(`${item.ident}.Volume`);
    const oldRaw = typeof masterState?.val === "number" ? Math.max(0, masterState.val) : newRaw;
    const delta = newRaw - oldRaw;
    await tools.setScaledNumber(item.data.volume, value);
    if (delta === 0) {
      return;
    }
    const slaves = await this.adapter.getForeignStateAsync(`${item.ident}.SyncSlaves`);
    if (typeof slaves?.val !== "string" || !slaves.val.trim()) {
      return;
    }
    for (const mac of slaves.val.split(",").map((s) => s.trim())) {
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
      if (typeof state?.val !== "number") {
        continue;
      }
      const current = Math.max(0, state.val);
      const next = Math.min(100, Math.max(0, Math.round(current + delta)));
      if (next !== current) {
        await this.adapter.setForeignStateAsync(`${path}.Volume`, next, false);
      }
    }
  }
  getdpInitForChild() {
    switch (this.serviceName) {
      case "sonos":
      case "squeezeboxrpc":
        return this.currentItem?.ident ?? "";
      case "alexa2":
      case "spotify-premium":
      case "mpd":
        return "";
    }
    return "";
  }
  async delete() {
    await super.delete();
    await this.coordinator?.delete();
    if (this.updateViewTimeout) {
      this.adapter.clearTimeout(this.updateViewTimeout);
      this.updateViewTimeout = null;
    }
    if (this.knobCoverTimeout) {
      this.adapter.clearTimeout(this.knobCoverTimeout);
      this.knobCoverTimeout = void 0;
    }
    this.knobCoverWait = void 0;
    this.coordinator = void 0;
    for (const item of this.items) {
      if (item.logoItem) {
        await item.logoItem.delete();
        item.logoItem = void 0;
      }
    }
    this.items = [];
    this.currentItem = void 0;
  }
}
async function getValueFromBoolean(item, type, value = true) {
  if (item) {
    if ((0, import_data_item.isDataItem)(item)) {
      const v = await getValueFromData(item, type);
      if (v !== null) {
        return v;
      }
    } else {
      const colorOn = item.true && await getValueFromData(item.true, type);
      const colorOff = !value && item.false && await getValueFromData(item.false, type);
      if (colorOff) {
        return colorOff;
      }
      return colorOn || null;
    }
  }
  return null;
}
async function getValueFromData(item, type) {
  switch (type) {
    case "string": {
      return item.getString();
    }
    case "color": {
      return item.getRGBDec();
    }
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PageMedia,
  getValueFromBoolean
});
//# sourceMappingURL=pageMedia.js.map
