import type { ConfigManager } from '../classes/config-manager';
import type * as utils from '@iobroker/adapter-core';
import type { Library } from '../controller/library';
import type { Controller } from '../controller/controller';
import type { MQTTClientClass, MQTTServerClass } from '../classes/mqtt';
import type { NSPanel } from './NSPanel';
import type { KnobImageServer } from '../tools/knob-image-server';
import type { HttpApiControl } from '../tools/http-api';

declare class NspanelLovelaceUi extends utils.Adapter {
    library: Library;
    mqttClient: MQTTClientClass | undefined;
    mqttServer: MQTTServerClass | undefined;
    controller: Controller | undefined;
    /** pictures of the knobs, undefined without a panel of the model `knob` */
    knobImages?: KnobImageServer;
    /** HTTP API of the panels (SetOption128), undefined until MQTT is set up */
    httpApi?: HttpApiControl;
    unload: boolean;
    testSuccessful: boolean;
    async fetch(url: string, init?: RequestInit, timeout?: number): Promise<unknown>;
    async getVersionsJson(): Promise<Record<string, string> | undefined>;
    async convertAdminPageItemToPageItemConfig(
        preItem: any,
        prePage: any,
        messages: string[],
        sharedManager?: ConfigManager,
    ): Promise<{
        pageItem: NSPanel.PageItemDataItemsOptions | undefined;
        messages: string[];
        error: string | undefined;
        /** page generated from the item (`media-<id>` behind a media item, the device page of a device item), see main.ts */
        pageConfig?: ScriptConfig.PageType;
        /** the messages nobody has logged yet, see main.ts */
        unloggedMessages?: string[];
    }>;
}
