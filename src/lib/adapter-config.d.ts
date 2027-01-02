// This file extends the AdapterConfig type from "@types/iobroker"

import {NSpanelModel} from "./types/types";
import type { DeviceDetailsLearned } from "./types/deviceDetails";
import type { AdminButtonDoubleFunction, AdminButtonFunction, NavigationOverride, PageLinkEntry, PChartEntry, ScreensaverEntry, ScreensaverNotifyConfig } from "./types/adminShareConfig";
import type { KnobPanelConfig } from "./types/knob";

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
    namespace ioBroker {
        interface AdapterConfig {
            versionJsonUrl: string;
            berryUrl: string;
            tftUrl: string;
            adminOverridesScriptPages: boolean;
            /** navigation of script pages changed in the admin tab "Navigation Flow" - applied on top of the script at start */
            navigationOverrides?: NavigationOverride[];
            rememberLastSite: boolean
            testCase: boolean;
            mqttServer: boolean;
            mqttPassword: string;
            mqttUsername: string;
            /** id of a central credential (system.credentials.<name>, form login & password); empty = use mqttUsername/mqttPassword */
            mqttCredentialId: string;
            mqttIp: string;
            mqttPort: number;
            internalServerIp: string;
            /** web panels: HTTP/WebSocket server that shows the panel UI in a browser */
            webEnabled: boolean;
            webPort: number;
            webBind: string;
            /** host name (or address) browsers reach the web panel server on - used for the links in the admin; '' = detected automatically */
            webHost: string;
            /** global PIN of the web panels, '' = no protection (encrypted, decrypted by the js-controller) */
            webPin: string;
            /** serve the web panels over HTTPS/WSS with the ioBroker certificates below */
            webSecure: boolean;
            /** names of the certificates in `system.certificates` (public, private, chain; chain may be '') */
            webCertPublic: string;
            webCertPrivate: string;
            webCertChained: string;
            /** FIDO2/WebAuthn security keys as login alternative to the PIN (needs webSecure) */
            webFido: boolean;
            /**
             * collective switch for web panel extensions: false = a web panel shows only what the hardware panel can,
             * true = it may use more (currently used by popupNotify3: every MDI icon as big icon and button icon)
             */
            webAllowExtensions: boolean;
            /** port of the HTTP server the knobs load their pictures from */
            knobPort: number;
            /** address the knobs reach the adapter on (Docker, NAT); '' = detected automatically */
            knobHost: string;
            Testconfig2: Partial<Panel.panelConfigPartial>[];
            timezone: string;
            useBetaTFT: boolean;
            weekdayFormat: boolean;
            monthFormat: number;
            yearFormat: boolean;
            shutterClosedIsZero: boolean;
            defaultValueCardThermo: boolean;
            forceTFTVersion: string;
            colorTheme: number;
            weatherEntity: string;
            fixBrokenCommonTypes: boolean;
            hideDeveloperSymbols: boolean;
            writeTasmotaTele:boolean;
            deactivateDebugLog: boolean;

            //onlyStartFromSystemConfig: boolean;
            logUnknownTokens: boolean;
        
            /** the adapter may switch the HTTP API of a panel (SetOption128) on for processes that need it, missing = true */
            httpApiTemporary: boolean;
            // tasmota Admin
            useTasmotaAdmin: boolean;
            tasmotaAdmin: string;
            tasmotaAdminPassword: string;
            /** id of a central credential holding the Tasmota WebUI password; empty = use tasmotaAdminPassword */
            tasmotaCredentialId: string;
            /**
             * Admin panel table. `kind` missing = 'tasmota' (hardware NSPanel); 'web' = standalone
             * web panel (id `web_<12 hex>`, no ip) shown only in a browser.
             */
            panels: {
                name: string,
                topic: string,
                id: string,
                ip: string,
                model: NSpanelModel,
                kind?: 'tasmota' | 'web',
                /** action of the left hardware button, configured in the panel tile; missing = the configuration script decides */
                buttonLeft?: AdminButtonFunction,
                /** action of the right hardware button, configured in the panel tile; missing = the configuration script decides */
                buttonRight?: AdminButtonFunction,
                /** double press of the left hardware button (admin only); missing/null = none, a press acts at once */
                buttonLeftDouble?: AdminButtonDoubleFunction | null,
                /** double press of the right hardware button (admin only); missing/null = none, a press acts at once */
                buttonRightDouble?: AdminButtonDoubleFunction | null,
                /**
                 * "panel uses no script": the panel is configured in the admin (+ global script) only - a local
                 * panel script is rejected, its version is not checked and no script update is offered
                 */
                noScript?: boolean,
                /**
                 * standalone web panel only: show the two virtual hardware buttons below the display;
                 * missing = by model (true for eu/us-l/us-p, false for web-p/web-l/knob)
                 */
                webButtons?: boolean,
                /** panel model `knob` only: operating mode and focus timeout; missing = KNOB_PANEL_DEFAULTS (knob.ts) */
                knob?: Partial<KnobPanelConfig>,
            }[];
            pw1: string;

            // PagePower - the old admin table is migrated into pageConfig at adapter start; at runtime
            // buildPowerPage() fills one record per power page, PagePower reads the internal sum from it
            pagePowerdata: {
                pageName: string,
                headline: string,
                alwaysOnDisplay: boolean,
                hiddenByTrigger: boolean,
                power1_icon: string,
                power1_iconColor: string,
                power1_minColorScale: number,
                power1_maxColorScale: number,
                power1_bestColorScale: number,
                power1_state: string,
                power1_valueDecimal: number,
                power1_valueUnit: string,
                power1_entityHeadline: string,
                power1_minSpeedScale: number,
                power1_maxSpeedScale: number,
                power1_reverse: boolean,
                power2_icon: string,
                power2_iconColor: string,
                power2_minColorScale: number,
                power2_maxColorScale: number,
                power2_bestColorScale: number,
                power2_state: string,
                power2_valueDecimal: number,
                power2_valueUnit: string,
                power2_entityHeadline: string,
                power2_minSpeedScale: number,
                power2_maxSpeedScale: number,
                power2_reverse: boolean,
                power3_icon: string,
                power3_iconColor: string,
                power3_minColorScale: number,
                power3_maxColorScale: number,
                power3_bestColorScale: number,
                power3_state: string,
                power3_valueDecimal: number,
                power3_valueUnit: string,
                power3_entityHeadline: string,
                power3_minSpeedScale: number,
                power3_maxSpeedScale: number,
                power3_reverse: boolean,
                power4_icon: string,
                power4_iconColor: string,
                power4_minColorScale: number,
                power4_maxColorScale: number,
                power4_bestColorScale: number,
                power4_state: string,
                power4_valueDecimal: number,
                power4_valueUnit: string,
                power4_entityHeadline: string,
                power4_minSpeedScale: number,
                power4_maxSpeedScale: number,
                power4_reverse: boolean,
                power5_icon: string,
                power5_iconColor: string,
                power5_minColorScale: number,
                power5_maxColorScale: number,
                power5_bestColorScale: number,
                power5_state: string,
                power5_valueDecimal: number,
                power5_valueUnit: string,
                power5_entityHeadline: string,
                power5_minSpeedScale: number,
                power5_maxSpeedScale: number,
                power5_reverse: boolean,
                power6_icon: string,
                power6_iconColor: string,
                power6_minColorScale: number,
                power6_maxColorScale: number,
                power6_bestColorScale: number,
                power6_state: string,
                power6_valueDecimal: number,
                power6_valueUnit: string,
                power6_entityHeadline: string,
                power6_minSpeedScale: number,
                power6_maxSpeedScale: number,
                power6_reverse: boolean,
                power7_state: string,
                power7_valueDecimal: number,
                power7_valueUnit: string,
                power8_selInternalCalculation: boolean,
                power8_state: string,
                power8_selPowerSupply: number,
                power8_valueDecimal: number,
                power8_valueUnit: string,
            }[];

            additionalLog: boolean;
            debugLogMqtt: boolean;
            debugLogStates: boolean;
            debugLogPages: boolean;

            // Color Themes (jede Accordion-Gruppe = Array mit genau einem Objekt)
            colorStates: {
                colGood: string;
                colBad: string;
                colTrue: string;
                colFalse: string;
                colActivated: string;
                colDeactivated: string;
                colAttention: string;
                colInfo: string;
                colOption1: string;
                colOption2: string;
                colOption3: string;
                colOption4: string;
                colOpen: string;
                colClose: string;
                colHot: string;
                colCold: string;
                colOn: string;
                colOff: string;
                colLight: string;
                colDark: string;
                colWarning: string;
                colSuccess: string;
                colNeutral: string;
                colHighlight: string;
                colDisabled: string;
                colDeviceEnergy: string;
                colDeviceConnection: string;
                colDeviceInfo: string;
            }[];

            colorNavigation: {
                colNavLeft: string;
                colNavRight: string;
                colNavDownLeft: string;
                colNavDownRight: string;
                colNavDown: string;
                colNavHome: string;
                colNavParent: string;
            }[];

            colorWeatherIcon: {
                colSunny: string;
                colPartlyCloudy: string;
                colCloudy: string;
                colFog: string;
                colHail: string;
                colLightning: string;
                colLightningRainy: string;
                colPouring: string;
                colRainy: string;
                colSnowy: string;
                colSnowyHeavy: string;
                colSnowyRainy: string;
                colWindy: string;
                colTornado: string;
                colClearNight: string;
                colExceptional: string;
            }[];

            colorDisplay: {
                colForeground: string;
                colBackground: string;
            }[];

            colorWeatherForecast: {
                colSolar: string;
                colTemperature: string;
                colGust: string;
                colSunrise: string;
                colSunset: string;
            }[];

            colorScreensaver: {
                colFgTime: string;
                colFgTimeAmPm: string;
                colFgDate: string;
                colFgMain: string;
                colFgMainAlt: string;
                colFgTimeAdd: string;
                colFgForecast: string;
                colFgBar: string;
                colFgNotifyHead: string;
                colFgNotifyText: string;
                colBgNotify: string;
            }[];

            colorCardMedia: {
                colMediaArtistOn: string;
                colMediaArtistOff: string;
                colMediaTitleOn: string;
                colMediaTitleOff: string;
                colMediaOnOffColor: string;
            }[];

            /** screensavers configured in the admin tab "Screensaver" (own table, not part of pageConfig) */
            screensaverConfig: ScreensaverEntry[];
            /** notifications shared by all screensavers, an entry uses them by id (ScreensaverEntry.notify) */
            screensaverNotify: ScreensaverNotifyConfig[];
            /** device with details: the learned ticks of the filter list per adapter (admin only) */
            deviceDetailsLearned?: DeviceDetailsLearned;

            pageQRConfig: any[];

            pageConfig: ({
                card: 'cardAlarm'; // Card type - will be extended with more types
                alarmType?: string; // e.g. 'alarm' | 'unlock' (only for cardAlarm)
                headline: string;
                button1: string;
                button2: string;
                button3: string;
                button4: string;
                button5: string;
                button6: string;
                button7: string;
                button8: string;
                pin: number;
                approved?: boolean;
                setNavi?: string;
                uniqueName: string;
                hidden?: boolean;
                alwaysOn?: 'none' | 'always' | 'action' | 'ignore';
                navigationAssignment?: navigationAssignment[];
            }|{
                card: 'cardQR';
                selType?: number; // e.g. 0 = FREE, 1 = Wifi, 2 = URL, 3 = TEL
                headline: string;
                ssidUrlTel: string;
                wlanhidden: boolean;
                wlantype?: 'nopass' | 'WPA' | 'WPA2' | 'WPA3' | 'WEP';
                qrPass?: string;
                /** id of a central credential holding the wifi password; empty = use qrPass */
                qrCredentialId?: string;
                pwdhidden: boolean;
                setState: string;
                hidden?: boolean;
                alwaysOn?: 'none' | 'always' | 'action' | 'ignore';
                uniqueName: string;
                navigationAssignment?: navigationAssignment[]
            }|{
                card: 'cardTrash';
                headline: string;
                countItems: number; // Anzahl der anzuzeigenden Müllarten
                trashImport: boolean; // true = Import from iCal Adapter, false = Import from .ics file
                trashState: string;
                trashFile: string;
                items: {
                    textTrash: string;
                    customTrash: string;
                    iconColor: string;
                    icon: string;
                }[];
                /** pickup time HH:MM, empty = end of the day */
                pickupTime?: string;
                /** number of dates written to trash.<page>.<n> (0-5), empty/0 = off */
                stateCount?: number | null;
                hidden?: boolean;
                alwaysOn?: 'none' | 'always' | 'action' | 'ignore';
                uniqueName: string;
                navigationAssignment?: navigationAssignment[];
            }|{
                card: 'cardChart';
                headline: string;
                chartColor: string;
                selChartType: 'cardChart' | 'cardLChart';
                selInstanceDataSource: 0 | 1;
                selInstance: string;
                setStateForTicks: string;
                setStateForValues: string;
                setStateForDB: string;
                txtLabelYAchse: string;
                rangeHours: number;
                maxXAxisTicks: number;
                factorCardChart: number;
                maxXAxisLabels: number;
                scriptNavigation?: boolean;
                scriptName?: string;
                uniqueName: string;
                hidden?: boolean;
                alwaysOn?: 'none' | 'always' | 'action' | 'ignore';
                navigationAssignment?: navigationAssignment[]
            }|PChartEntry|PageLinkEntry)[];
        }
    }
}

type navigationAssignment = {
    topic: string;
    navigation?: {
        next?: string;
        prev?: string;
        home?: string;
        parent?: string;
    };
};
// this is required so the above AdapterConfig is found by TypeScript / type checking
export { };
