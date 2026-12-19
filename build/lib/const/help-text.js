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
var help_text_exports = {};
__export(help_text_exports, {
  HELP_COMMANDS: () => HELP_COMMANDS,
  SENDTO_HELP_COMMAND: () => SENDTO_HELP_COMMAND,
  buildHelpAnswer: () => buildHelpAnswer
});
module.exports = __toCommonJS(help_text_exports);
const SENDTO_HELP_COMMAND = "help";
const HELP_COMMANDS = [
  { command: SENDTO_HELP_COMMAND, write: false },
  { command: "getStateUsages", write: false },
  { command: "getMqttAccess", write: true },
  { command: "setPopupNotification", write: true },
  { command: "screensaverNotify", write: true },
  { command: "screensaverClockBlink", write: true },
  { command: "buzzer", write: true },
  { command: "ScriptConfig", write: true },
  { command: "ScriptConfigGlobal", write: true }
];
const HELP_TEXT = `nspanel-lovelace-ui drives Sonoff NSPanels (Tasmota + Berry driver + Nextion display, MQTT) and browser web panels.
Instance: nspanel-lovelace-ui.<n>, below "nspanel-lovelace-ui.0". Panels, pages and screensavers are configured in the admin UI of the adapter.
The old way by configuration scripts (messages ScriptConfig/ScriptConfigGlobal) is DEPRECATED (legacy) - do not use it to configure the adapter.

PANEL IDENTIFIERS
- id (object tree, below <panelId>): MAC of a hardware panel with "_", e.g. A0_B7_65_54_C0_70; standalone web panel "web_<12 hex>".
- topic: MQTT topic of the panel (Tasmota Topic, e.g. "nspanel/kitchen").
- friendlyName: the name of the panel in the admin.
Field "panel" of setPopupNotification/screensaverNotify: id, friendlyName or topic, a string or an array; missing = all panels.
Field "panel" of screensaverClockBlink/buzzer: the topic only.

MESSAGES (sendTo('nspanel-lovelace-ui.0', command, message, callback))
help - this text. Message: none. Answer: {help, commands:[{command, write}]}.

getStateUsages - where the adapter reads/writes foreign states (read only). Message: {ids?: string[] (only these ids), lang?: string (language of "where")}.
 Answer: {usages: [{id, where: string[], access?: ("read"|"write"|"trigger")[], objectId?, link?, pattern?: true (id is a glob), active?: false (page locked/item disabled), runtime?: true}], error?: string ("The instance is still starting")}.

getMqttAccess - own login to the internal MQTT server of this instance, only for the topics nlui-ble/# (subscribe and publish) and <panel topic>/tele/LWT (subscribe only).
 The user must allow it first: button in the admin of the instance, tab with the MQTT server settings; valid for one request within 3 minutes.
 Message: {iam: string (required) - who asks, becomes the user name; 1-64 characters A-Z a-z 0-9 . _ -, e.g. "espresense.0"}. A known name gets a new password, the old one becomes invalid.
 Answer: {ok: true, host, hosts: string[] (IPv4 addresses of the host), port, tls: true, rejectUnauthorized: false (self-signed certificate), username, password, topics: string[]}
 or {error: "noInternalBroker"|"invalidName"|"noAddress"|"locked"|"saveFailed", message}. The password is only sent once - store it encrypted.

setPopupNotification - shows a notification popup page on the panels (queue of at most 10 per panel, sorted by priority ascending).
 Message (object or JSON string), all optional:
 id: string (default "missing") - key to replace/remove the popup; priority: number (default 50, lower = in front; <=0 removes the popup with this id, <=-100 all popups whose id starts with it);
 type: "information"|"acknowledge" (default information); headline: string (default "Missing Headline"); text: string (default "Missing Text", "\\n" = line break);
 panel: see above; global: boolean (default true, only effective with several panels: a press acknowledges on all of them);
 buttonLeft/buttonMid/buttonRight: string labels (empty = button hidden; left = "next/later", mid = close on this panel, right = "ok", acknowledges);
 colorHeadline/colorText/colorButtonLeft/colorButtonMid/colorButtonRight/iconColor/iconBlinkColor: "#rrggbb" or {r,g,b};
 icon: MDI icon name; largeIcon: boolean (big icon page, TFT >= 6.2.0); buttonLeftIcon/buttonRightIcon: MDI names (only with largeIcon);
 textSize: 0-5 or 8 (font; missing = 24 px); headlineFont: 1 (icons) | 2 (all characters), TFT >= 6.4.0;
 alwaysOn: boolean (default true = stays until closed; false = closes with the screensaver timeout); buzzer: true or a Tasmota buzzer string.
 "\${icon:name}" in headline/text/button labels becomes the icon. "~" is replaced by "-".
 Answer: [] (sent), {error: "No Panels Online"}. Unknown panels are only logged.
 Pressed buttons are written to nspanel-lovelace-ui.0.panels.<panelId>.pagePopup.buttonLeft|buttonMid|buttonRight (value = id).
 Example: sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {id: 'door', headline: 'Front door', text: 'Doorbell', type: 'acknowledge', buttonRight: 'OK'}, r => log(r));
 Remove: {id: 'door', priority: -1}.

screensaverNotify - notification line (headline + text) on the screensaver.
 With id: entry of a queue (max 10 per panel, mixed with the admin notifications, lowest priority shown): id: string, priority: number (default 50, <=0 removes the id, <=-100 all ids with this prefix),
 enabled: boolean (false removes), headline (or heading): string, text: string, icon: MDI name, colorHeadline/colorText: "#rrggbb" or {r,g,b},
 backgroundBlink: "#rrggbb", buzzer: true or Tasmota buzzer string, type: "information"|"acknowledge" (a tap removes it), global: boolean (default true with several panels), panel: see above.
 Without id: one single slot that covers all other notifications: {panel?, heading (or headline), text, enabled} - enabled true shows, missing/false hides.
 Answer: {result: "ok"} or {error: "sendToAnyError"} (no panel with a screensaver found).
 Example: sendTo('nspanel-lovelace-ui.0', 'screensaverNotify', {id: 'washer', headline: 'Washing machine', text: 'done', icon: 'washing-machine'}, r => log(r));

screensaverClockBlink - the screensaver clock blinks red/white (TFT >= 6.2.0). Message: {panel: topic (required), enabled: boolean}.
 Answer: {result: "ok"} or {error: "sendToAnyError"}. Same as state cmd.screenSaver.clockBlink.

buzzer - plays the Tasmota buzzer of a panel. Message: {panel: topic (required), command: string "tone,duration,count,frequency" e.g. "1", "2,3,5", "1,2,3,0xF54"}.
 Answer: [] always (errors only in the log). Not blocked by cmd.isBuzzerAllowed.

DEPRECATED / LEGACY - ScriptConfig and ScriptConfigGlobal (only for existing configuration scripts):
 This is the old way to configure panels and pages by a configuration script (sendTo from a script of the javascript adapter) instead of the admin.
 New configuration belongs in the admin UI of the adapter (panels, pages, screensavers are configured there).
 An agent must NOT use these messages to configure or rebuild the adapter and must NOT create new configuration scripts for it.
 The description below is incomplete. To leave the old way: admin of the instance, tab "Maintain", button "Take script over into admin"
 per panel (message convertScriptToAdmin, internal to the admin UI) moves the pages of the script into the admin configuration.
ScriptConfig - DEPRECATED (legacy, see above). Sent by an existing configuration script of a panel (template script of the adapter, in the javascript adapter): message = the configuration object the script builds (panelTopic, pages, navigation, screensaver ...). Stores it and restarts the panel.
 Answer: string[] (result and error messages) or a string error. Do not hand-write it.
ScriptConfigGlobal - DEPRECATED (legacy, see above). The same for the global configuration script (pages shared by all panels). Answer: string[].

Every other message is internal to the admin UI and must not be used.

STATES (nspanel-lovelace-ui.0.panels.<panelId>.\u2026; write without ack to control)
status: number 0 offline, 1 initializing, 2 connecting, 3 connected, 4 online, 5 flashing, 6 error, 7 setup, 8 deactivated.
info.isOnline (boolean), info.unreachable, info.standby (display in standby), info.nspanel.currentPage (page shown), info.nspanel.displayVersion (TFT), info.nspanel.model (eu|us-p|us-l|web-p|web-l), info.tasmota.firmwareversion.
cmd.goToNavigationPoint: string - writing a navigation name opens that page (common.states lists the names; empty = "main").
cmd.mainNavigationPoint: string - start page of the panel.
cmd.screenSaver.activate: button - shows the screensaver now. cmd.screenSaver.timeout: number s. cmd.screenSaver.layout: 0 standard, 1 alternate, 2 advanced, 3 easyview, 4 tiles.
cmd.screenSaver.headingNotification / textNotification (string) + activateNotification (boolean): the single screensaver notification (as screensaverNotify without id).
cmd.screenSaver.infoIcon / infoText / infoColor: info icon of the screensaver. cmd.screenSaver.clockBlink: boolean.
cmd.dim.active / dim.standby (number %, brightness), dim.nightActive / dim.nightStandby, dim.nightHourStart / dim.nightHourEnd (0-23), dim.dayMode (boolean, ignored while dim.schedule is true).
cmd.power1 / cmd.power2: boolean - the two relays. cmd.detachLeft / detachRight: boolean - decouple a hardware button from its relay.
cmd.buttons.left / buttons.right: button - acts like a press of the hardware button. cmd.buzzer: string as the message buzzer. cmd.isBuzzerAllowed: boolean (buzzer of notifications and popups).
cmd.hideCards: boolean - pages marked hidden are skipped and locked. cmd.TasmotaRestart: button.
cmd.pagePopup.*: the fields of setPopupNotification as states, sent by writing cmd.pagePopup.activate (id must not be empty; empty id deletes all popups).
Events (read only, ack true): buttons.left / buttons.right (hardware button pressed while handled by the adapter; like every button.press state ("button as sensor") updated with true on every press and never reset - listen to updates, not to value changes (change: 'ne')),
buttons.leftDouble / buttons.rightDouble (double press, same behaviour; only present while a double press is configured in the admin - then a single press arrives 500 ms later), buttons.indicator / indicatorLong / infoIcon (screensaver taps), buttons.screensaverGesture,
pagePopup.id / buttonLeft / buttonMid / buttonRight (popup feedback). With global popups also nspanel-lovelace-ui.0.pagePopup.*.
`;
function buildHelpAnswer() {
  return {
    help: HELP_TEXT,
    commands: HELP_COMMANDS.map((c) => ({ ...c }))
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  HELP_COMMANDS,
  SENDTO_HELP_COMMAND,
  buildHelpAnswer
});
//# sourceMappingURL=help-text.js.map
