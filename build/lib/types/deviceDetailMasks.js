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
var deviceDetailMasks_exports = {};
__export(deviceDetailMasks_exports, {
  deviceDetailMasks: () => deviceDetailMasks,
  generalDeviceDetailMask: () => generalDeviceDetailMask
});
module.exports = __toCommonJS(deviceDetailMasks_exports);
const generalDeviceDetailMask = {
  adapter: "",
  entries: [
    { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch" }] },
    {
      key: "power",
      group: "energy",
      icon: "lightning-bolt",
      rules: [{ role: ["value.power", "value.power.active", "value.power.consumption"], unit: "W" }]
    },
    { key: "voltage", group: "energy", icon: "flash", rules: [{ role: "value.voltage" }] },
    { key: "current", group: "energy", icon: "current-ac", rules: [{ role: "value.current" }] },
    {
      key: "energy",
      group: "energy",
      icon: "counter",
      rules: [
        { role: ["value.energy", "value.energy.consumed", "value.energy.active"] },
        { role: "value.power.consumption", unit: "kWh" },
        { role: "value.power.consumption", unit: "Wh" }
      ]
    },
    { key: "battery", group: "energy", icon: "battery", rules: [{ role: "value.battery" }] },
    { key: "batteryVoltage", group: "energy", icon: "battery-charging", rules: [{ role: "battery.voltage" }] },
    {
      key: "lowBattery",
      group: "energy",
      icon: "battery-alert",
      rules: [{ role: ["indicator.lowbat", "indicator.maintenance.lowbat"] }]
    },
    { key: "temperature", group: "climate", icon: "thermometer", rules: [{ role: "value.temperature" }] },
    { key: "setpoint", group: "climate", icon: "home-thermometer", rules: [{ role: "level.temperature" }] },
    { key: "humidity", group: "climate", icon: "water-percent", rules: [{ role: "value.humidity" }] },
    {
      key: "illuminance",
      group: "climate",
      icon: "brightness-5",
      rules: [{ role: ["value.brightness", "value.illuminance"] }]
    },
    { key: "pressure", group: "climate", icon: "gauge", rules: [{ role: "value.pressure" }] },
    { key: "rssi", group: "connection", icon: "wifi", rules: [{ role: "value.rssi" }] },
    { key: "reachable", group: "connection", icon: "lan-connect", rules: [{ role: "indicator.reachable" }] },
    { key: "unreachable", group: "connection", icon: "lan-disconnect", rules: [{ role: "indicator.unreach" }] },
    { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip" }] },
    { key: "firmware", group: "info", icon: "chip", rules: [{ role: "info.firmware" }] }
  ]
};
const deviceDetailMasks = [
  {
    // shellyplus1pm#…#1 / SHSW-1#…#1 - Relay0, Input0, Sys, … as sub folders
    adapter: "shelly",
    deviceLevel: 3,
    entries: [
      { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch", dp: ".Switch" }] },
      { key: "power", group: "energy", icon: "lightning-bolt", rules: [{ role: "value.power", dp: ".Power" }] },
      { key: "voltage", group: "energy", icon: "flash", rules: [{ role: "value.voltage", dp: ".Voltage" }] },
      { key: "current", group: "energy", icon: "current-ac", rules: [{ role: "value.current", dp: ".Current" }] },
      // Gen2+: value.energy, Gen1 (Shelly 1PM, Plug S, …): value.power.consumption - both Wh in Relay0.Energy
      {
        key: "energy",
        group: "energy",
        icon: "counter",
        rules: [
          { role: "value.energy", dp: ".Energy" },
          { role: "value.power.consumption", dp: ".Energy" }
        ]
      },
      // every temperature comes as °C and °F pair, the °C state counts
      {
        key: "temperature",
        group: "climate",
        icon: "thermometer",
        rules: [{ role: "value.temperature", dp: ".temperatureC" }]
      },
      { key: "humidity", group: "climate", icon: "water-percent", rules: [{ role: "value.humidity" }] },
      // role value, unit dBm
      { key: "rssi", group: "connection", icon: "wifi", rules: [{ role: "value", dp: ".rssi" }] },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: ".online" }]
      },
      { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip", dp: ".hostname" }] },
      { key: "firmware", group: "info", icon: "chip", rules: [{ role: "state", dp: ".version" }] },
      // boolean "new firmware available"
      { key: "update", group: "info", icon: "update", rules: [{ role: "state", dp: ".firmware" }] },
      { key: "uptime", group: "info", icon: "timer-outline", rules: [{ role: "value.interval", dp: ".uptime" }] }
    ]
  },
  {
    // Tasmota devices, one channel per device, INFO as sub folder
    adapter: "sonoff",
    deviceLevel: 3,
    entries: [
      { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch" }] },
      {
        key: "power",
        group: "energy",
        icon: "lightning-bolt",
        rules: [{ role: "value.power.consumption", dp: ".ENERGY_Power" }]
      },
      {
        key: "voltage",
        group: "energy",
        icon: "flash",
        rules: [{ role: "value.voltage", dp: ".ENERGY_Voltage" }]
      },
      {
        key: "current",
        group: "energy",
        icon: "current-ac",
        rules: [{ role: "value.current", dp: ".ENERGY_Current" }]
      },
      {
        key: "energyToday",
        group: "energy",
        icon: "counter",
        rules: [{ role: "value.energy.consumed", dp: ".ENERGY_Today" }]
      },
      {
        key: "energy",
        group: "energy",
        icon: "counter",
        rules: [{ role: "value.power.consumption", dp: ".ENERGY_Total" }]
      },
      { key: "temperature", group: "climate", icon: "thermometer", rules: [{ role: "value.temperature" }] },
      { key: "humidity", group: "climate", icon: "water-percent", rules: [{ role: "value.humidity" }] },
      { key: "illuminance", group: "climate", icon: "brightness-5", rules: [{ role: "value.illuminance" }] },
      // Wifi_RSSI (%) and Wifi_Signal (dBm) both have the role value.rssi - dBm like the other adapters
      { key: "rssi", group: "connection", icon: "wifi", rules: [{ role: "value.rssi", dp: ".Wifi_Signal" }] },
      { key: "reachable", group: "connection", icon: "lan-connect", rules: [{ role: "indicator.reachable" }] },
      { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip", dp: ".IPAddress" }] },
      { key: "firmware", group: "info", icon: "chip", rules: [{ role: "info.firmware", dp: ".Version" }] },
      {
        key: "uptime",
        group: "info",
        icon: "timer-outline",
        rules: [{ role: "value.interval", dp: ".UptimeSec" }]
      }
    ]
  },
  {
    // one device object per Zigbee device, all states directly below it
    adapter: "zigbee2mqtt",
    deviceLevel: 3,
    entries: [
      {
        key: "switch",
        group: "info",
        icon: "toggle-switch",
        // lamps: 'switch' up to zigbee2mqtt 3.x, 'switch.light' since 4.0.0
        rules: [{ role: ["switch", "switch.light"], dp: ".state" }]
      },
      { key: "power", group: "energy", icon: "lightning-bolt", rules: [{ role: "value.power" }] },
      { key: "voltage", group: "energy", icon: "flash", rules: [{ role: "value.voltage" }] },
      { key: "current", group: "energy", icon: "current-ac", rules: [{ role: "value.current" }] },
      {
        key: "energy",
        group: "energy",
        icon: "counter",
        rules: [{ role: "value.power.consumption", dp: ".energy" }]
      },
      { key: "battery", group: "energy", icon: "battery", rules: [{ role: "value.battery" }] },
      { key: "batteryVoltage", group: "energy", icon: "battery-charging", rules: [{ role: "battery.voltage" }] },
      { key: "lowBattery", group: "energy", icon: "battery-alert", rules: [{ role: "indicator.lowbat" }] },
      {
        key: "temperature",
        group: "climate",
        icon: "thermometer",
        rules: [{ role: "value.temperature", dp: ".temperature" }]
      },
      {
        key: "deviceTemperature",
        group: "climate",
        icon: "thermometer-lines",
        rules: [{ role: "value.temperature", dp: ".device_temperature" }]
      },
      { key: "humidity", group: "climate", icon: "water-percent", rules: [{ role: "value.humidity" }] },
      {
        key: "illuminance",
        group: "climate",
        icon: "brightness-5",
        rules: [{ role: "value.brightness", dp: ".illuminance" }]
      },
      { key: "pressure", group: "climate", icon: "gauge", rules: [{ role: "value.pressure" }] },
      {
        key: "linkQuality",
        group: "connection",
        icon: "signal",
        rules: [{ role: "state", dp: ".link_quality" }]
      },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: ".available" }]
      },
      {
        key: "lastSeen",
        group: "connection",
        icon: "clock-outline",
        rules: [{ role: "state", dp: ".last_seen" }]
      }
    ]
  },
  {
    // HomeMatic: hm-rpc.N.<serial>, the states lie in the channels :0, :1, … (sub folders)
    adapter: "hm-rpc",
    deviceLevel: 3,
    entries: [
      { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch", dp: ".STATE" }] },
      { key: "power", group: "energy", icon: "lightning-bolt", rules: [{ role: "value.power" }] },
      { key: "current", group: "energy", icon: "current-ac", rules: [{ role: "value.current" }] },
      { key: "energy", group: "energy", icon: "counter", rules: [{ role: "value.power.consumption" }] },
      {
        key: "voltage",
        group: "energy",
        icon: "flash",
        rules: [{ role: "value.voltage", dp: ".OPERATING_VOLTAGE" }]
      },
      { key: "lowBattery", group: "energy", icon: "battery-alert", rules: [{ role: "indicator.lowbat" }] },
      {
        key: "temperature",
        group: "climate",
        icon: "thermometer",
        rules: [{ role: "value.temperature", dp: ".ACTUAL_TEMPERATURE" }]
      },
      {
        key: "setpoint",
        group: "climate",
        icon: "home-thermometer",
        rules: [{ role: "level.temperature", dp: ".SET_POINT_TEMPERATURE" }]
      },
      { key: "humidity", group: "climate", icon: "water-percent", rules: [{ role: "value.humidity" }] },
      { key: "rssi", group: "connection", icon: "wifi", rules: [{ role: "value.rssi", dp: ".RSSI_DEVICE" }] },
      {
        key: "unreachable",
        group: "connection",
        icon: "lan-disconnect",
        rules: [{ role: "indicator.unreach", dp: ".UNREACH" }]
      },
      { key: "update", group: "info", icon: "update", rules: [{ role: "indicator", dp: ".UPDATE_PENDING" }] }
    ]
  },
  {
    // HomematicIP cloud: hmip.N.devices.<id>, the states lie in channels.0, channels.1, … and info
    // (radiator thermostat of a productive ioBroker, 2026-11-24)
    adapter: "hmip",
    deviceLevel: 4,
    stateDepth: 3,
    entries: [
      {
        key: "lowBattery",
        group: "energy",
        icon: "battery-alert",
        rules: [{ role: "indicator.maintenance.lowbat", dp: ".lowBat" }]
      },
      {
        key: "temperature",
        group: "climate",
        icon: "thermometer",
        rules: [{ role: "value.temperature", dp: ".valveActualTemperature" }]
      },
      {
        key: "setpoint",
        group: "climate",
        icon: "home-thermometer",
        rules: [{ role: "level.temperature", dp: ".setPointTemperature" }]
      },
      {
        key: "valvePosition",
        group: "climate",
        icon: "valve",
        rules: [{ role: "value", dp: ".valvePosition" }]
      },
      // role value, no unit
      { key: "rssi", group: "connection", icon: "wifi", rules: [{ role: "value", dp: ".rssiDeviceValue" }] },
      {
        key: "unreachable",
        group: "connection",
        icon: "lan-disconnect",
        rules: [{ role: "indicator", dp: ".unreach" }]
      },
      { key: "firmware", group: "info", icon: "chip", rules: [{ role: "text", dp: ".firmwareVersion" }] }
    ]
  },
  {
    // Find My: icloud.N.findme.<id> (type device, name of the iPhone/iPad/AirPods), the states lie directly below
    // it, distances.<place> and features.<flag> one folder deeper (productive ioBroker, 2026-12-06)
    adapter: "icloud",
    deviceLevel: 4,
    entries: [
      {
        key: "battery",
        group: "energy",
        icon: "battery",
        rules: [{ role: "value.battery", dp: ".batteryLevel" }]
      },
      {
        key: "charging",
        group: "energy",
        icon: "power-plug",
        rules: [{ role: "indicator", dp: ".batteryCharging" }]
      },
      {
        key: "lowPowerMode",
        group: "energy",
        icon: "leaf",
        rules: [{ role: "indicator", dp: ".lowPowerMode" }]
      },
      // km, without unit
      {
        key: "distance",
        group: "info",
        icon: "map-marker-distance",
        rules: [{ role: "value.distance", dp: ".distanceKm" }]
      },
      { key: "location", group: "info", icon: "map-marker", rules: [{ role: "text", dp: ".locationName" }] }
    ]
  },
  {
    // Matter controller: matter.N.controller.<node> is a folder with the name of the device, below it the
    // endpoints (PowerSource-1, RoboticVacuumCleaner-1, …, type device) with BATTERY/LOWBAT/UNREACH and the
    // channel info; the raw data (<endpoint>.data.…) lies deeper and stays out (productive ioBroker, 2026-12-06)
    adapter: "matter",
    deviceLevel: 4,
    folderDevices: true,
    entries: [
      { key: "battery", group: "energy", icon: "battery", rules: [{ role: "value.battery", dp: ".BATTERY" }] },
      {
        key: "lowBattery",
        group: "energy",
        icon: "battery-alert",
        rules: [{ role: "indicator.maintenance.lowbat", dp: ".LOWBAT" }]
      },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.connected", dp: ".info.connection" }]
      },
      // [<ipv6>%<interface>]:<port>
      {
        key: "ip",
        group: "connection",
        icon: "ip-network",
        rules: [{ role: "info.ip", dp: ".connectedAddress" }]
      }
    ]
  },
  {
    // sonos.N.root.<ip> (channel media.music with the name of the room), every state directly below it
    // (productive ioBroker, 2026-12-06)
    adapter: "sonos",
    deviceLevel: 4,
    stateDepth: 1,
    entries: [
      {
        key: "battery",
        group: "energy",
        icon: "battery",
        rules: [{ role: "value.battery", dp: ".battery_level" }]
      },
      {
        key: "charging",
        group: "energy",
        icon: "power-plug",
        rules: [{ role: "indicator", dp: ".battery_charging" }]
      },
      { key: "volume", group: "info", icon: "volume-high", rules: [{ role: "level.volume", dp: ".volume" }] },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: ".alive" }]
      }
    ]
  },
  {
    // the whole adapter: no entries, only the level - History and Contacts (level 3) are no devices; the masks of
    // Echo-Devices and Smart-Home-Devices below win, the rows of other devices come from the general mask
    adapter: "alexa2",
    deviceLevel: 4,
    entries: []
  },
  {
    // Echo-Devices.<serial> (type device, name of the Echo) on level 4 (productive ioBroker, 2026-12-06): online
    // directly below, Player.volume and Info.softwareVersion in the channels; Alarm/Timer/Reminder.<id>.… lie
    // deeper and stay out
    adapter: "alexa2",
    subtree: "Echo-Devices",
    deviceLevel: 4,
    entries: [
      {
        key: "volume",
        group: "info",
        icon: "volume-high",
        rules: [{ role: "level.volume", dp: ".Player.volume" }]
      },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: ".online" }]
      },
      { key: "firmware", group: "info", icon: "chip", rules: [{ role: "text", dp: ".Info.softwareVersion" }] }
    ]
  },
  {
    // Smart-Home-Devices.<id> (type channel, name of the device) on level 4, every state directly below it
    // (productive ioBroker, 2026-12-06)
    adapter: "alexa2",
    subtree: "Smart-Home-Devices",
    deviceLevel: 4,
    entries: [
      // powerState of plugs/lights, active of scenes
      {
        key: "switch",
        group: "info",
        icon: "toggle-switch",
        rules: [
          { role: "switch", dp: ".powerState" },
          { role: "switch", dp: ".active" }
        ]
      },
      // the measured temperature carries the role level.temperature too (read only)
      {
        key: "temperature",
        group: "climate",
        icon: "thermometer",
        rules: [{ role: "level.temperature", dp: ".temperature" }]
      },
      {
        key: "setpoint",
        group: "climate",
        icon: "home-thermometer",
        rules: [{ role: "level.temperature", dp: ".targetSetpoint" }]
      },
      {
        key: "motion",
        group: "info",
        icon: "motion-sensor",
        rules: [{ role: "sensor.motion", dp: ".detectionState" }]
      },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.connected", dp: ".connectivity" }]
      }
    ]
  },
  {
    // Rademacher HomePilot: Actuator.<did>-<number> (blinds, …) and Transmitter.<did>-<number> (hand transmitters),
    // both channels on level 4 with the name "<product>: <name> (Device ID <did>)", the states directly below,
    // Transmitter also Attribute.<x>; Scene/Sensor/Camera exist only as …-json states (productive ioBroker,
    // 2026-12-06)
    adapter: "homepilot20",
    deviceLevel: 4,
    // the state name holds the plain name ("Kitchen" instead of "DuoFern-Rohrmotor: Kitchen (Device ID 2)")
    nameState: "name",
    entries: [
      // Position_inverted (the same as 100 - Position) does not end with .Position
      {
        key: "position",
        group: "info",
        icon: "window-shutter",
        rules: [{ role: "level.blind", dp: ".Position" }]
      },
      // boolean with role text
      { key: "lowBattery", group: "energy", icon: "battery-alert", rules: [{ role: "text", dp: ".batteryLow" }] },
      // number of errors
      { key: "errors", group: "info", icon: "alert-circle", rules: [{ role: "value", dp: ".hasErrors" }] }
    ]
  },
  {
    // smartlocks.<name> and bridges.<name>, both channels on level 4 with the name of the lock / bridge; the lock
    // keeps its states in state and info, the bridge directly below it (callbacks.0.…, scanResults.0.… lie
    // deeper and stay out) (productive ioBroker, 2026-12-06)
    adapter: "nuki-extended",
    deviceLevel: 4,
    entries: [
      // role value, percent without unit
      {
        key: "battery",
        group: "energy",
        icon: "battery",
        rules: [{ role: "value", dp: ".state.batteryChargeState" }]
      },
      {
        key: "charging",
        group: "energy",
        icon: "power-plug",
        rules: [{ role: "indicator", dp: ".state.batteryCharging" }]
      },
      {
        key: "lowBattery",
        group: "energy",
        icon: "battery-alert",
        rules: [{ role: "indicator.lowbat", dp: ".state.batteryCritical" }]
      },
      { key: "locked", group: "info", icon: "lock", rules: [{ role: "sensor.lock", dp: ".state.locked" }] },
      // bridge
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: "._connected" }]
      },
      { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip", dp: ".bridgeIp" }] },
      {
        key: "firmware",
        group: "info",
        icon: "chip",
        rules: [
          // lock
          { role: "value", dp: ".info.firmwareVersion" },
          // bridge
          { role: "text", dp: ".versFirmware" }
        ]
      },
      { key: "uptime", group: "info", icon: "timer-outline", rules: [{ role: "value", dp: ".uptime" }] }
    ]
  },
  {
    // tuya.N.<id> (type device, name of the device), every state directly below it, named by its DP number with
    // generic roles; only what role and unit tell for sure (productive ioBroker, 2026-12-06): DP 1 is the main
    // switch, measured values come as role value with their unit; setpoints, alarm limits and counters share
    // role level with the same units and stay out
    adapter: "tuya",
    deviceLevel: 3,
    stateDepth: 1,
    entries: [
      { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch", dp: ".1" }] },
      { key: "power", group: "energy", icon: "lightning-bolt", rules: [{ role: "value", unit: "W" }] },
      { key: "voltage", group: "energy", icon: "flash", rules: [{ role: "value", unit: "V" }] },
      { key: "current", group: "energy", icon: "current-ac", rules: [{ role: "value", unit: "mA" }] },
      { key: "temperature", group: "climate", icon: "thermometer", rules: [{ role: "value", unit: "\u2103" }] },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.reachable", dp: ".online" }]
      },
      { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip", dp: ".ip" }] }
    ]
  },
  {
    // wled.N.<mac> (type device, name of the light), states directly below it and in _info, _info.leds,
    // _info.wifi, nl, udpn, seg.<n> (productive ioBroker, 2026-12-06); on/bri exist in nl and seg.<n> too, so the
    // rules name the exact path below the device
    adapter: "wled",
    deviceLevel: 3,
    stateDepth: 3,
    entries: [
      { key: "switch", group: "info", icon: "toggle-switch", rules: [{ role: "switch.light", path: "on" }] },
      // 0-255
      {
        key: "brightness",
        group: "info",
        icon: "brightness-6",
        rules: [{ role: "level.brightness", path: "bri" }]
      },
      // role value.power, but milliamps of the LEDs
      {
        key: "current",
        group: "energy",
        icon: "current-ac",
        rules: [{ role: "value.power", unit: "mA", path: "_info.leds.pwr" }]
      },
      {
        key: "rssi",
        group: "connection",
        icon: "wifi",
        rules: [{ role: "value.signal", unit: "dBm", path: "_info.wifi.rssi" }]
      },
      {
        key: "reachable",
        group: "connection",
        icon: "lan-connect",
        rules: [{ role: "indicator.connected", path: "_info._online" }]
      },
      { key: "ip", group: "connection", icon: "ip-network", rules: [{ role: "info.ip", path: "_info.ip" }] },
      { key: "firmware", group: "info", icon: "chip", rules: [{ role: "info.firmware", path: "_info.ver" }] },
      {
        key: "uptime",
        group: "info",
        icon: "timer-outline",
        rules: [{ role: "value.time", path: "_info.uptime" }]
      }
    ]
  }
];
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  deviceDetailMasks,
  generalDeviceDetailMask
});
//# sourceMappingURL=deviceDetailMasks.js.map
