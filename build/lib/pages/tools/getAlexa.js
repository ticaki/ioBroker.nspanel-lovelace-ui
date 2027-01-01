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
var getAlexa_exports = {};
__export(getAlexa_exports, {
  getPageAlexa: () => getPageAlexa
});
module.exports = __toCommonJS(getAlexa_exports);
var import_Color = require("../../const/Color");
var import_mediaToolbar = require("./mediaToolbar");
var tools = __toESM(require("../../const/tools"));
var import_page_item_defaults = require("../../const/page-item-defaults");
async function getPageAlexa(configManager, page, gridItem, messages, justCheck = false) {
  const adapter = configManager.adapter;
  const arr = page.media.id.split(".").slice(0, 3);
  const viewStr = arr.join(".");
  const str = page.media.id.split(".").slice(0, 4).join(".");
  const devices = viewStr && arr.length === 3 ? await configManager.adapter.getObjectViewAsync("system", "device", {
    startkey: `${viewStr}.`,
    endkey: `${viewStr}${String.fromCharCode(65533)}`
  }) : { rows: [] };
  if (devices && devices.rows && devices.rows.length > 0) {
    if (devices.rows.findIndex((row) => {
      if (row && row.value && row.id && row.id.split(".").length === 4) {
        return str === row.id;
      }
    }) === -1) {
      const msg = `${page.uniqueName}: Media page id ${page.media.id} is not a valid alexa2 device!`;
      messages.push(msg);
      adapter.log.warn(msg);
      return { gridItem, messages };
    }
  }
  if (justCheck) {
    return { gridItem, messages: ["done"] };
  }
  const reg = tools.getRegExp(str, { startsWith: true });
  gridItem.dpInit = reg ? reg : str;
  gridItem = {
    ...gridItem,
    config: {
      ...gridItem.config,
      ident: str,
      card: "cardMedia",
      // start value of the switch "move the music along" (speaker list, toolbar item moveMusic)
      moveMusic: page.media.speakerMoveMusic !== false,
      logo: {
        type: "button",
        data: {
          text1: { true: { type: "const", constVal: "2" } },
          text: { true: { type: "const", constVal: "1" } },
          icon: {
            true: {
              value: { type: "const", constVal: "logo-alexa" },
              color: { type: "const", constVal: { r: 250, b: 250, g: 0 } }
            }
          },
          entity1: {
            value: {
              mode: "auto",
              type: "triggered",
              role: ["media.state"],
              regexp: /.?\.Player\..?/,
              dp: ""
            }
          },
          setTrue: {
            mode: "auto",
            type: "state",
            role: ["button.play"],
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          setFalse: {
            mode: "auto",
            type: "state",
            role: "button.pause",
            regexp: /.?\.Player\..?/,
            dp: ""
          }
        }
      },
      data: {
        headline: page.media.name ? await configManager.getFieldAsDataItemConfig(page.media.name) : void 0,
        // cover of the current title for a NSKnob: address at Amazon (https)
        cover: {
          mode: "auto",
          type: "triggered",
          role: "",
          regexp: /.?\.Player\.mainArtUrl$/,
          dp: ""
        },
        album: {
          mode: "auto",
          type: "state",
          role: "media.album",
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        title: {
          value: {
            mode: "auto",
            type: "triggered",
            role: "media.title",
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          true: page.media.colorMediaArtist ? {
            color: await configManager.getFieldAsDataItemConfig(page.media.colorMediaArtist)
          } : void 0
        },
        duration: {
          mode: "auto",
          type: "state",
          role: "media.duration",
          regexp: /.?\.Player\..?/,
          dp: "",
          read: `return val ? val*1000 : val;`
        },
        onOffColor: {
          true: page.media.colorMediaIcon ? { color: await configManager.getIconColor(page.media.colorMediaIcon) } : void 0
        },
        elapsed: {
          mode: "auto",
          type: "triggered",
          commonType: "number",
          role: ["media.elapsed"],
          regexp: /.?\.Player\..?/,
          dp: "",
          read: `return val != null ? val*1000 : val;`
        },
        volume: {
          value: {
            mode: "auto",
            type: "state",
            role: ["level.volume"],
            scale: { min: page.media.minValue ?? 0, max: page.media.maxValue ?? 100 },
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          set: {
            mode: "auto",
            type: "state",
            role: ["level.volume"],
            scale: { min: page.media.minValue ?? 0, max: page.media.maxValue ?? 100 },
            regexp: /.?\.Player\..?/,
            dp: ""
          }
        },
        artist: {
          value: {
            mode: "auto",
            type: "state",
            role: "media.artist",
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          true: page.media.colorMediaArtist ? {
            color: await configManager.getIconColor(page.media.colorMediaArtist)
          } : void 0
        },
        shuffle: {
          value: {
            mode: "auto",
            type: "state",
            role: "media.mode.shuffle",
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          set: {
            mode: "auto",
            type: "state",
            role: "media.mode.shuffle",
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          enabled: {
            mode: "auto",
            type: "triggered",
            role: "indicator",
            regexp: /.?\.Player\.allowShuffle$/,
            dp: ""
          }
        },
        icon: {
          type: "const",
          constVal: "dialpad"
        },
        play: {
          mode: "auto",
          type: "state",
          role: ["button.play"],
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        isPlaying: {
          mode: "auto",
          type: "triggered",
          role: ["media.state"],
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        mediaState: {
          mode: "auto",
          type: "triggered",
          role: ["media.state"],
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        stop: {
          mode: "auto",
          type: "state",
          role: ["button.stop"],
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        pause: {
          mode: "auto",
          type: "state",
          role: "button.pause",
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        forward: {
          mode: "auto",
          type: "state",
          role: "button.next",
          regexp: /.?\.Player\..?/,
          dp: ""
        },
        backward: {
          mode: "auto",
          type: "state",
          role: "button.prev",
          regexp: /.?\.Player\..?/,
          dp: ""
        }
      }
    },
    items: void 0,
    uniqueID: page.uniqueName,
    pageItems: []
  };
  gridItem.pageItems = gridItem.pageItems || [];
  const toolbar = [];
  if (page.media.deactivateDefaultItems?.reminder === false) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "reminder", {
      role: "text.list",
      type: "text",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "reminder" },
            color: await configManager.getIconColor(page.media.itemsColorOff?.reminder, import_Color.Color.attention)
          }
        },
        entity1: {
          value: {
            type: "const",
            constVal: true
          }
        },
        enabled: {
          mode: "auto",
          type: "triggered",
          role: "value",
          regexp: /.?\.Reminder\.triggered$/,
          dp: "",
          read: "return (val != null && lc <= Date.now() + 120000 ? true : false);"
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.online) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "online", {
      role: "",
      type: "text",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "wifi" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.online, import_Color.Color.good)
          },
          false: {
            value: { type: "const", constVal: "wifi-off" },
            color: await configManager.getIconColor(page.media.itemsColorOff?.online, import_Color.Color.attention)
          },
          scale: void 0,
          maxBri: void 0,
          minBri: void 0
        },
        entity1: {
          value: {
            mode: "auto",
            type: "triggered",
            role: "indicator.reachable",
            regexp: /.?\.online$/,
            dp: ""
          }
        },
        enabled: {
          mode: "auto",
          type: "triggered",
          role: "indicator.reachable",
          regexp: /.?\.online$/,
          dp: "",
          read: "return !val;"
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.speakerList) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "speakerList", {
      role: "alexa-speaker",
      type: "input_sel",
      // whether switching the Echo moves the playing music: PageMedia.moveMusic
      data: {
        color: {
          true: {
            type: "const",
            constVal: import_Color.Color.HMIOn
          },
          false: void 0
        },
        icon: {
          true: {
            value: { type: "const", constVal: "speaker-multiple" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.speakerList, import_Color.Color.good)
          },
          false: {
            value: { type: "const", constVal: "speaker-multiple" },
            color: await configManager.getIconColor(page.media.itemsColorOff?.speakerList, import_Color.Color.bad)
          },
          scale: void 0,
          maxBri: void 0,
          minBri: void 0
        },
        entityInSel: {
          value: {
            mode: "auto",
            type: "triggered",
            regexp: /.?\.Info\.name$/,
            dp: ""
          },
          set: {
            mode: "auto",
            type: "state",
            regexp: /.?\.Commands\.textCommand$/,
            dp: ""
          },
          decimal: void 0,
          factor: void 0,
          unit: void 0
        },
        headline: {
          type: "const",
          constVal: "speakerList"
        },
        /**
         * valueList string[]/stringify oder string?string?string?string stelle korreliert mit setList  {input_sel}
         */
        valueList: {
          type: "const",
          constVal: JSON.stringify(page.media.speakerList || [])
        }
      }
    });
  }
  if (page.media.activateDefaultItems?.moveMusic === true) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "moveMusic", {
      role: "alexa-move-music",
      type: "button",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "music-note" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.moveMusic, import_Color.Color.activated)
          },
          false: {
            value: { type: "const", constVal: "music-note-off" },
            color: await configManager.getIconColor(page.media.itemsColorOff?.moveMusic, import_Color.Color.deactivated)
          },
          scale: void 0,
          maxBri: void 0,
          minBri: void 0
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.playList) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "playList", {
      role: "alexa-playlist",
      type: "input_sel",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "playlist-play" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.playList, import_Color.Color.activated)
          }
        },
        entityInSel: {
          value: {
            type: "const",
            constVal: "My Playlist"
          }
        },
        valueList: {
          type: "const",
          constVal: JSON.stringify(page.media.playList || [])
        },
        headline: {
          type: "const",
          constVal: "playList"
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.equalizer) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "equalizer", {
      role: "",
      type: "number",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "equalizer-outline" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.equalizer, import_Color.Color.activated)
          },
          scale: void 0,
          maxBri: void 0,
          minBri: void 0
        },
        heading1: {
          type: "const",
          constVal: "treble"
        },
        heading2: {
          type: "const",
          constVal: "midrange"
        },
        heading3: {
          type: "const",
          constVal: "bass"
        },
        zero1: {
          type: "const",
          constVal: 6
        },
        zero2: {
          type: "const",
          constVal: 6
        },
        zero3: {
          type: "const",
          constVal: 6
        },
        entity1: {
          value: {
            mode: "auto",
            type: "state",
            regexp: /.?\.Preferences\.equalizerTreble$/,
            dp: ""
          },
          minScale: {
            type: "const",
            constVal: -6
          },
          maxScale: {
            type: "const",
            constVal: 6
          },
          decimal: {
            type: "const",
            constVal: 0
          }
        },
        minValue1: {
          type: "const",
          constVal: 0
        },
        maxValue1: {
          type: "const",
          constVal: 12
        },
        entity2: {
          value: {
            mode: "auto",
            type: "state",
            regexp: /.?\.Preferences\.equalizerMidRange$/,
            dp: ""
          },
          minScale: {
            type: "const",
            constVal: -6
          },
          maxScale: {
            type: "const",
            constVal: 6
          },
          decimal: {
            type: "const",
            constVal: 0
          }
        },
        minValue2: {
          type: "const",
          constVal: 0
        },
        maxValue2: {
          type: "const",
          constVal: 12
        },
        entity3: {
          value: {
            mode: "auto",
            type: "state",
            regexp: /.?\.Preferences\.equalizerBass$/,
            dp: ""
          },
          minScale: {
            type: "const",
            constVal: -6
          },
          maxScale: {
            type: "const",
            constVal: 6
          },
          decimal: {
            type: "const",
            constVal: 0
          }
        },
        minValue3: {
          type: "const",
          constVal: 0
        },
        maxValue3: {
          type: "const",
          constVal: 12
        },
        text: {
          true: {
            type: "const",
            constVal: "equalizer"
          }
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.clock) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "clock", {
      template: "text.clock",
      dpInit: "",
      data: {
        icon: {
          true: {
            color: page.media.itemsColorOn?.clock ? await configManager.getIconColor(page.media.itemsColorOn?.clock) : void 0
          }
        }
      }
    });
  }
  if (page.media.volumePresets) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "volumePresets", {
      role: "",
      type: "input_sel",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "volume-source" },
            color: await configManager.getIconColor(
              page.media.itemsColorOn?.volumePresets,
              import_Color.Color.activated
            )
          }
        },
        entityInSel: {
          value: {
            mode: "auto",
            type: "state",
            role: ["level.volume"],
            scale: { min: page.media.minValue ?? 0, max: page.media.maxValue ?? 100 },
            regexp: /.?\.Player\..?/,
            dp: ""
          },
          set: {
            mode: "auto",
            type: "state",
            role: ["level.volume"],
            scale: { min: page.media.minValue ?? 0, max: page.media.maxValue ?? 100 },
            regexp: /.?\.Player\..?/,
            dp: ""
          }
        },
        valueList: {
          type: "const",
          constVal: JSON.stringify(page.media.volumePresets || [])
        },
        headline: {
          type: "const",
          constVal: "volumePresets"
        }
      }
    });
  }
  if (!page.media.deactivateDefaultItems?.repeat) {
    (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "repeat", {
      role: "",
      type: "text",
      dpInit: "",
      data: {
        icon: {
          true: {
            value: { type: "const", constVal: "repeat-variant" },
            color: await configManager.getIconColor(page.media.itemsColorOn?.repeat, import_Color.Color.activated)
          },
          false: {
            value: { type: "const", constVal: "repeat" },
            color: await configManager.getIconColor(page.media.itemsColorOff?.repeat, import_Color.Color.deactivated)
          },
          scale: void 0,
          maxBri: void 0,
          minBri: void 0
        },
        entity1: {
          value: {
            mode: "auto",
            type: "triggered",
            role: "media.mode.repeat",
            regexp: /\.Player\.controlRepeat$/,
            dp: ""
          }
        },
        enabled: {
          mode: "auto",
          type: "triggered",
          role: "indicator",
          regexp: /\.Player\.allowRepeat$/,
          dp: ""
        }
      }
    });
  }
  if (page.media.activateDefaultItems?.timer === true) {
    const parts = str.split(".");
    if (parts.length === 4 && parts[2] === "Echo-Devices" && parts[3]) {
      (0, import_mediaToolbar.addMediaToolbarItem)(toolbar, "timer", {
        role: "timer",
        type: "timer",
        dpInit: "",
        alexaTimer: { instance: parts.slice(0, 2).join("."), serial: parts[3], followMedia: true },
        // the remaining time replaces the icon, see PageItem.drawTimerIconText
        useValue: true,
        data: {
          icon: {
            true: {
              value: { type: "const", constVal: import_page_item_defaults.pageItemDefaults.timer.iconOn },
              color: await configManager.getIconColor(
                page.media.itemsColorOn?.timer,
                import_Color.Color[import_page_item_defaults.pageItemDefaults.timer.colorOn]
              )
            },
            false: {
              value: { type: "const", constVal: import_page_item_defaults.pageItemDefaults.timer.iconOff },
              color: await configManager.getIconColor(void 0, import_Color.Color[import_page_item_defaults.pageItemDefaults.timer.colorOff])
            },
            scale: void 0,
            maxBri: void 0,
            minBri: void 0
          },
          headline: { type: "const", constVal: "Timer" }
        }
      });
    } else {
      const msg = `${page.uniqueName}: timer item needs an Echo device as media id (alexa2.<n>.Echo-Devices.<serial>), got ${page.media.id}`;
      messages.push(msg);
      adapter.log.warn(msg);
    }
  }
  gridItem.pageItems.push(...(0, import_mediaToolbar.orderMediaToolbarItems)(toolbar, page.media.itemsOrder));
  return { gridItem, messages };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  getPageAlexa
});
//# sourceMappingURL=getAlexa.js.map
