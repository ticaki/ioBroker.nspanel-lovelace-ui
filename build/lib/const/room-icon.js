"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var room_icon_exports = {};
__export(room_icon_exports, {
  ESPRESENSE_NOT_HOME: () => ESPRESENSE_NOT_HOME,
  ROOM_ICON_DEFAULT: () => ROOM_ICON_DEFAULT,
  ROOM_NAME_READ: () => ROOM_NAME_READ,
  getEspresenseDeviceIcon: () => getEspresenseDeviceIcon,
  getRoomIcon: () => getRoomIcon,
  roomIconsById: () => roomIconsById,
  roomIconsByName: () => roomIconsByName,
  shortenRoomName: () => shortenRoomName
});
module.exports = __toCommonJS(room_icon_exports);
const ESPRESENSE_NOT_HOME = "not_home";
const ROOM_ICON_DEFAULT = "home-map-marker";
const roomIconsById = /* @__PURE__ */ new Map([
  ["living_room", "youtube-tv"],
  ["kitchen", "cookie-outline"],
  ["dining_room", "silverware-fork-knife"],
  ["bedroom", "sleep"],
  ["nursery", "teddy-bear"],
  ["guest_room", "bed-outline"],
  ["bathroom", "bathtub-outline"],
  ["wc", "toilet"],
  ["office", "desk"],
  ["corridor", "floor-plan"],
  ["laundry_room", "washing-machine"],
  ["storeroom", "package-variant"],
  ["garage", "garage"],
  ["garden", "flower"],
  ["terrace", "umbrella-beach-outline"],
  ["balcony", "balcony"],
  ["cellar", "stairs-down"],
  ["basement", "stairs-down"],
  ["ground_floor", "home-floor-0"],
  ["upstairs", "home-floor-1"],
  ["second_floor", "home-floor-2"],
  ["attic", "home-roof"],
  ["outdoors", "tree-outline"]
]);
const roomIconsByName = [
  [/wasch|laundry|utility|hauswirtschaft|(?<![a-z])hwr(?![a-z])/, "washing-machine"],
  [/(?<![a-z])wc(?![a-z])|toilet|(?<![a-z])klo(?![a-z])/, "toilet"],
  [/bad(?![a-z])|badezimmer|bath|dusche|shower/, "bathtub-outline"],
  [/ankleide|dressing|wardrobe|garderobe/, "tshirt-v-outline"],
  [/kinder|nursery|child|(?<![a-z])kids?(?![a-z])|baby/, "teddy-bear"],
  [/gaeste|(?<![a-z])gast(?![a-z])|gastzimmer|guest/, "bed-outline"],
  [/kueche|kitchen/, "cookie-outline"],
  [/wohn|living|lounge|stube/, "youtube-tv"],
  [/ess(?:zimmer|bereich|platz|ecke)|speisezimmer|dining/, "silverware-fork-knife"],
  [/arbeitszimmer|buero|office|study/, "desk"],
  [/schlaf|bedroom/, "sleep"],
  [/treppe|stair/, "stairs"],
  [/flur|diele|gang(?![a-z])|corridor|hall/, "floor-plan"],
  [/garage|carport/, "garage"],
  [/garten|garden/, "flower"],
  [/terrasse|terrace|patio/, "umbrella-beach-outline"],
  [/balkon|balcony/, "balcony"],
  [/abstell|lager|vorrat|speisekammer|storage|store ?room|pantry/, "package-variant"],
  [/keller|cellar|basement/, "stairs-down"],
  [/dach|attic|loft/, "home-roof"],
  [/aussen|draussen|outdoor|outside/, "tree-outline"]
];
function normalizeName(text) {
  return text.normalize("NFC").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
}
function getRoomIcon(roomId, roomName) {
  var _a, _b, _c;
  const byId = roomIconsById.get((_a = (roomId != null ? roomId : "").split(".").pop()) != null ? _a : "");
  if (byId) {
    return byId;
  }
  const name = normalizeName(roomName != null ? roomName : "");
  return (_c = (_b = roomIconsByName.find(([keywords]) => keywords.test(name))) == null ? void 0 : _b[1]) != null ? _c : ROOM_ICON_DEFAULT;
}
function shortenRoomName(roomName, removeText) {
  const text = String(removeText != null ? removeText : "");
  if (text === "") {
    return roomName;
  }
  const pattern = new RegExp(text.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&"), "gi");
  return roomName.replace(pattern, "").trim() || roomName;
}
const ROOM_NAME_READ = String.raw`const text = String(options?.removeText ?? '');
if (typeof val !== 'string' || text === '') {
    return val;
}
const pattern = new RegExp(text.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'), 'gi');
return val.replace(pattern, '').trim() || val;`;
const deviceIcons = [
  // `tab` only at the end of a word: not `table`
  [/ipad|tablet|tab(?![a-z])/, "tablet"],
  [/watch/, "watch"],
  [/phone|handy|pixel|galaxy/, "cellphone"],
  [/key|tag|tile|beacon/, "key-variant"]
];
function getEspresenseDeviceIcon(deviceId, deviceName) {
  var _a, _b;
  const text = normalizeName(`${deviceId} ${deviceName}`);
  return (_b = (_a = deviceIcons.find(([keywords]) => keywords.test(text))) == null ? void 0 : _a[1]) != null ? _b : "bluetooth";
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ESPRESENSE_NOT_HOME,
  ROOM_ICON_DEFAULT,
  ROOM_NAME_READ,
  getEspresenseDeviceIcon,
  getRoomIcon,
  roomIconsById,
  roomIconsByName,
  shortenRoomName
});
//# sourceMappingURL=room-icon.js.map
