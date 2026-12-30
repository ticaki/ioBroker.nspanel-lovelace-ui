import type { NSPanel } from '../types/NSPanel';
import type { NspanelLovelaceUi } from '../types/NspanelLovelaceUi';
import { type StateRole } from '../types/pages';
import { arrayOfAll, normalizeIconColorElement } from '../types/function-and-const';
import type { ConfigButtonFunction } from '../types/types';
import { isButtonNavigationTarget, type IconColorElement, type PageBaseItemSimple } from '../types/adminShareConfig';

export const CustomTemplates: ConfigManager.CustomTemplate[] = [
    {
        device: 'shutter',
        states: [
            { 'button.open.blind': true },
            { 'button.close.blind': true },
            { 'button.open.tilt': true },
            { 'button.close.tilt': true },
            { 'button.stop.tilt': true },
            { 'button.stop.blind': true },
            { 'level.blind': true },
        ],
    },
];

export function isButton(F: any): F is ConfigButtonFunction {
    if (F === undefined) {
        return false;
    }
    if (F === null) {
        return true;
    }
    if (!('mode' in F)) {
        return false;
    }

    const mode = F.mode as NonNullable<ConfigButtonFunction>['mode'];
    switch (mode) {
        case 'page':
            return !!F.page;
        case 'navigation':
            return isButtonNavigationTarget(F.target);
        case 'screensaver':
            return true;
        case 'switch':
        case 'button':
        case 'buttonOnDelayOff':
        case 'buttonOffDelayOn':
        case 'buttonDelayOn':
        case 'buttonDelayOff':
            return 'state' in F && !!F.state && typeof F.state === 'string' && !F.state.endsWith('.');
        default: {
            // Exhaustiveness check: TypeScript-Fehler wenn ein neuer mode in ConfigButtonFunction
            // ergänzt wird, aber dieser switch nicht angepasst wurde.
            mode satisfies never;
            return false;
        }
    }
}

export function isGlobalConfig(F: any): F is ScriptConfig.globalPagesConfig {
    if (F === undefined) {
        return false;
    }
    if (!('type' in F) || F.type !== 'globalConfig') {
        return false;
    }

    const requiredFields: (keyof ScriptConfig.globalPagesConfig)[] = ['version', 'subPages'];
    for (const field of requiredFields) {
        if (F[field] === undefined) {
            return false;
        }
    }
    return true;
}

export function isConfig(F: any, adapter: NspanelLovelaceUi): F is ScriptConfig.Config {
    if (F === undefined) {
        return false;
    }
    if ('type' in F && F.type === 'globalConfig') {
        return false;
    }
    const requiredFields: (keyof ScriptConfig.Config)[] = [
        'panelTopic',
        'weatherEntity',
        'defaultOnColor',
        'defaultOffColor',
        'defaultBackgroundColor',
        'pages',
        'subPages',
        'buttonLeft',
        'buttonRight',
        'bottomScreensaverEntity',
        'favoritScreensaverEntity',
        'alternateScreensaverEntity',
        'leftScreensaverEntity',
        'indicatorScreensaverEntity',
        'mrIcon1ScreensaverEntity',
        'mrIcon2ScreensaverEntity',
    ];

    for (const field of requiredFields) {
        if (F[field] === undefined) {
            adapter.log.warn(`Required field '${field}' is missing in config - Aborting for this panel`);
            return false;
        }
    }
    return true;
}
export function checkIconColorElement(F: ScriptConfig.IconColorElement): IconColorElement {
    return normalizeIconColorElement(F);
}

export function checkPageBaseItemSimple(F: ScriptConfig.PageBaseItemSimple): PageBaseItemSimple {
    return F;
}

export const arrayOfAllConfigRequiredFields = arrayOfAll<keyof ScriptConfig.Config>();

/** `scriptName` of the configuration used for panels without a script */
export const defaultScriptName = 'adapter default';

export const defaultConfig: ScriptConfig.Config = {
    version: '0',
    panelTopic: '',
    weatherEntity: '',
    scriptName: 'missing',
    bottomScreensaverEntity: [],
    favoritScreensaverEntity: [],
    alternateScreensaverEntity: [],
    defaultOnColor: {
        red: 0,
        green: 0,
        blue: 0,
    },
    defaultOffColor: {
        red: 0,
        green: 0,
        blue: 0,
    },
    defaultBackgroundColor: {
        red: 0,
        green: 0,
        blue: 0,
    },
    pages: [],
    subPages: [],
    buttonLeft: null,
    buttonRight: null,
    leftScreensaverEntity: [],
    indicatorScreensaverEntity: [],
    mrIcon1ScreensaverEntity: {
        type: 'script',
        ScreensaverEntity: null,
        ScreensaverEntityIconOn: null,
        ScreensaverEntityIconSelect: undefined,
        ScreensaverEntityIconOff: null,
        ScreensaverEntityValue: null,
        ScreensaverEntityValueDecimalPlace: null,
        ScreensaverEntityValueUnit: null,
        ScreensaverEntityOnColor: {
            red: 0,
            green: 0,
            blue: 0,
        },
        ScreensaverEntityOffColor: {
            red: 0,
            green: 0,
            blue: 0,
        },
    },
    mrIcon2ScreensaverEntity: {
        type: 'script',
        ScreensaverEntity: null,
        ScreensaverEntityIconOn: null,
        ScreensaverEntityIconSelect: undefined,
        ScreensaverEntityIconOff: null,
        ScreensaverEntityValue: null,
        ScreensaverEntityValueDecimalPlace: null,
        ScreensaverEntityValueUnit: null,
        ScreensaverEntityOnColor: {
            red: 0,
            green: 0,
            blue: 0,
        },
        ScreensaverEntityOffColor: {
            red: 0,
            green: 0,
            blue: 0,
        },
    },
};

export type checkedDatapointsUnionWithNull = Record<
    ScriptConfig.channelRoles,
    Partial<Record<mydps, NSPanel.DataItemsOptions | undefined | null>>
>;

export type checkedDatapointsUnion = Record<
    ScriptConfig.channelRoles,
    Partial<Record<mydps, NSPanel.DataItemsOptions | undefined>>
>;

export const checkedDatapoints: checkedDatapointsUnionWithNull = {
    airCondition: {
        ACTUAL: null,
        SET: null,
        SET2: null,
        BOOST: null,
        ERROR: null,
        HUMIDITY: null,
        MAINTAIN: null,
        MODE: null,
        MODESET: null,
        POWER: null,
        SPEED: null,
        SWING: null,
        SWING2: null,
        UNREACH: null,
    },
    battery: {
        ACTUAL: null,
        POWER: null,
    },
    blind: {
        ACTUAL: null,
        SET: null,
        CLOSE: null,
        OPEN: null,
        STOP: null,
        TILT_ACTUAL: null,
        TILT_SET: null,
        TILT_CLOSE: null,
        TILT_OPEN: null,
        TILT_STOP: null,
    },
    button: {
        SET: null,
    },
    ct: {
        DIMMER: null,
        ON: null,
        ON_ACTUAL: null,
        TEMPERATURE: null,
    },
    dimmer: {
        SET: null,
        ACTUAL: null,
        ON_SET: null,
        ON_ACTUAL: null,
    },
    door: {
        ACTUAL: null,
        BUTTONTEXT: null,
    },
    gate: {
        ACTUAL: null,
        SET: null,
        STOP: null,
    },
    hue: {
        DIMMER: null,
        ON: null,
        ON_ACTUAL: null,
        TEMPERATURE: null,
        HUE: null,
    },
    humidity: {
        ACTUAL: null,
    },
    info: {
        ACTUAL: null,
        COLORDEC: null,
        BUTTONTEXT: null,
        USERICON: null,
    },
    light: {
        ON_ACTUAL: null,
        SET: null,
        BUTTONTEXT: null,
    },
    lock: {
        ACTUAL: null,
        OPEN: null,
        SET: null,
    },
    media: {
        STATE: null,
    },
    motion: {
        ACTUAL: null,
    },
    rgb: {
        RED: null,
        GREEN: null,
        BLUE: null,
        ON_ACTUAL: null,
        ON: null,
        DIMMER: null,
        TEMPERATURE: null,
    },
    rgbSingle: {
        RGB: null,
        ON: null,
        DIMMER: null,
        TEMPERATURE: null,
        ON_ACTUAL: null,
    },
    select: {
        ACTUAL: null,
        SET: null,
    },
    slider: {
        SET: null,
        ACTUAL: null,
        SET2: null,
        ACTUAL2: null,
        SET3: null,
        ACTUAL3: null,
    },
    socket: {
        ACTUAL: null,
        SET: null,
        BUTTONTEXT: null,
    },
    temperature: {
        ACTUAL: null,
    },
    thermostat: {
        ACTUAL: null,
        SET: null,
        MODE: null,
        MODESET: null,
        BOOST: null,
        ERROR: null,
        LOWBAT: null,
        UNREACH: null,
        HUMIDITY: null,
        MAINTAIN: null,
        PARTY: null,
        POWER: null,
        VACATION: null,
        WINDOWOPEN: null,
        WORKING: null,
        USERICON: null,
    },
    timeTable: {
        noNeed: null,
    },
    volume: {
        ACTUAL: null,
        SET: null,
        MUTE: null,
    },
    warning: {
        INFO: null,
        LEVEL: null,
        TITLE: null,
    },
    window: {
        ACTUAL: null,
        BUTTONTEXT: null,
    },
    'level.mode.fan': {
        ACTUAL: null,
        MODE: null,
        SET: null,
        SPEED: null,
    },
    'level.timer': {
        ACTUAL: null,
        SET: null,
        STATE: null,
        STATUS: null,
    },
    'sensor.alarm.flood': {
        ACTUAL: null,
    },
    'value.humidity': {
        ACTUAL: null,
    },
    'value.temperature': {
        ACTUAL: null,
    },
};

export type requiredDatapoints = Pick<requiredDatapoints2, ScriptConfig.channelRoles>;

type requiredDatapoints2 = {
    airCondition: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            SET2: Datapoint;
            BOOST: Datapoint;
            ERROR: Datapoint;
            HUMIDITY: Datapoint;
            MAINTAIN: Datapoint;
            MODE: Datapoint;
            MODESET: Datapoint;
            POWER: Datapoint;
            SPEED: Datapoint;
            SWING: Datapoint;
            SWING2: Datapoint;
            UNREACH: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    battery: {
        data: {
            ACTUAL: Datapoint;
            POWER: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    blind: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            CLOSE: Datapoint;
            OPEN: Datapoint;
            STOP: Datapoint;
            TILT_ACTUAL: Datapoint;
            TILT_SET: Datapoint;
            TILT_CLOSE: Datapoint;
            TILT_OPEN: Datapoint;
            TILT_STOP: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    button: {
        data: {
            SET: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    ct: {
        data: {
            DIMMER: Datapoint;
            ON: Datapoint;
            ON_ACTUAL: Datapoint;
            TEMPERATURE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    dimmer: {
        data: {
            SET: Datapoint;
            ACTUAL: Datapoint;
            ON_SET: Datapoint;
            ON_ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    door: {
        data: {
            ACTUAL: Datapoint;
            BUTTONTEXT: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    gate: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            STOP: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    hue: {
        data: {
            DIMMER: Datapoint;
            ON: Datapoint;
            ON_ACTUAL: Datapoint;
            TEMPERATURE: Datapoint;
            HUE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    humidity: {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    info: {
        data: {
            ACTUAL: Datapoint;
            COLORDEC: Datapoint;
            BUTTONTEXT: Datapoint;
            USERICON: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    light: {
        data: {
            ON_ACTUAL: Datapoint;
            SET: Datapoint;
            BUTTONTEXT: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    lock: {
        data: {
            ACTUAL: Datapoint;
            OPEN: Datapoint;
            SET: Datapoint;
        };
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    media: {
        data: {
            STATE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    motion: {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    rgb: {
        data: {
            RED: Datapoint;
            GREEN: Datapoint;
            BLUE: Datapoint;
            ON_ACTUAL: Datapoint;
            ON: Datapoint;
            DIMMER: Datapoint;
            TEMPERATURE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    rgbSingle: {
        data: {
            RGB: Datapoint;
            ON: Datapoint;
            DIMMER: Datapoint;
            TEMPERATURE: Datapoint;
            ON_ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    select: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    slider: {
        data: {
            SET: Datapoint;
            ACTUAL: Datapoint;
            SET2: Datapoint;
            ACTUAL2: Datapoint;
            SET3: Datapoint;
            ACTUAL3: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    socket: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            BUTTONTEXT: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    temperature: {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    thermostat: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            MODE: Datapoint;
            BOOST: Datapoint;
            ERROR: Datapoint;
            LOWBAT: Datapoint;
            UNREACH: Datapoint;
            HUMIDITY: Datapoint;
            MAINTAIN: Datapoint;
            PARTY: Datapoint;
            POWER: Datapoint;
            VACATION: Datapoint;
            WINDOWOPEN: Datapoint;
            WORKING: Datapoint;
            USERICON: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    timeTable: {
        data: {
            noNeed: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    volume: {
        data: {
            ACTUAL: Datapoint;
            SET: Datapoint;
            MUTE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    warning: {
        data: {
            INFO: Datapoint;
            LEVEL: Datapoint;
            TITLE: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    window: {
        data: {
            ACTUAL: Datapoint;
            BUTTONTEXT: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    'level.mode.fan': {
        data: {
            ACTUAL: Datapoint;
            MODE: Datapoint;
            SET: Datapoint;
            SPEED: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    'level.timer': {
        data: {
            ACTUAL: Datapoint;
            STATE: Datapoint;
            SET: Datapoint;
            STATUS: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    'sensor.alarm.flood': {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    'value.humidity': {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
    'value.temperature': {
        data: {
            ACTUAL: Datapoint;
        } & Partial<Record<mydps, Datapoint>>;
        updatedVersion?: boolean;
        name: string;
        description: string;
    };
};

type Datapoint = {
    role: StateRole | StateRole[];
    required: boolean;
    useKey?: boolean;
    type: ioBroker.StateCommon['type'] | ioBroker.StateCommon['type'][];
    writeable?: boolean;
    trigger?: boolean;
    description?: string;
    alternate?: mydps; // für die alten Versionen
};

//Template for required datapoints
const templateDatapoint: Record<Extract<mydps, 'LOWBAT' | 'UNREACH'>, Datapoint> = {
    UNREACH: {
        role: 'indicator.maintenance.unreach',
        type: 'boolean',
        required: false,
        writeable: false,
        trigger: true,
        description: '',
    },
    LOWBAT: {
        role: 'indicator.maintenance.lowbat',
        type: 'boolean',
        required: false,
        writeable: false,
        trigger: true,
        description: '',
    },
};

export const requiredScriptDataPoints: requiredDatapoints = {
    airCondition: {
        name: 'airCondition',
        description: 'Not everything for every card',
        data: {
            ACTUAL: {
                role: 'value.temperature',
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
            },
            SET: { role: 'level.temperature', type: 'number', useKey: true, required: true, writeable: true },
            SET2: { role: 'level.temperature', type: 'number', useKey: true, required: false, writeable: true },
            BOOST: {
                role: ['switch.mode.boost', 'switch.boost'],
                type: 'boolean',
                required: false,
                writeable: true,
                trigger: true,
            },
            ERROR: { role: 'indicator.error', type: 'boolean', required: false, writeable: false, trigger: true },
            HUMIDITY: { role: 'value.humidity', type: 'number', required: false, writeable: false, trigger: true },
            MAINTAIN: {
                role: 'indicator.maintenance',
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
            },
            MODE: {
                role: 'value.mode.airconditioner',
                type: ['number', 'string'],
                required: false,
                writeable: false,
                trigger: true,
                description: `0: OFF, 1: AUTO, 2: COOL, 3: HEAT, 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.  (alternative type: 'string' for direct display) iif missed pick ModeSet -`,
            },
            MODESET: {
                role: 'level.mode.airconditioner',
                type: ['number'],
                required: false,
                writeable: true,
                trigger: true,
                description: `0: OFF, 1: COOL, 2: HEAT, 3: AUTO,//soweit eingebaut 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.`,
            },
            POWER: {
                role: 'switch',
                type: 'boolean',
                required: false,
                writeable: true,
                description: 'use MODE for on/off',
            },
            SPEED: { role: 'level.mode.fan', type: 'number', required: false, writeable: true, trigger: true },
            SWING: { role: 'level.mode.swing', type: 'number', required: false, writeable: true, trigger: true },
            SWING2: { role: 'switch.mode.swing', type: 'boolean', required: false, writeable: true, trigger: true },
            UNREACH: templateDatapoint.UNREACH,
        },
    },
    battery: {
        updatedVersion: true,
        name: 'battery',
        description: 'Hausakku / Speicher: Symbol nach Ladestand, Farbe nach Laden / Entladen',
        data: {
            ACTUAL: {
                role: 'value.battery',
                type: 'number',
                required: true,
                writeable: false,
                trigger: true,
                description: 'Ladestand in %',
            },
            POWER: {
                role: 'value.power',
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                description:
                    'Lade-/Entladeleistung: negativ = laden, positiv = entladen, 0 = weder noch. Liefert das Gerät es andersherum, im Alias umdrehen.',
            },
        },
    },
    blind: {
        updatedVersion: true,
        name: 'blind',
        description: '',
        data: {
            ACTUAL: {
                role: ['value.blind', 'level.blind'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'level.blind', type: 'number', required: true, writeable: true },
            CLOSE: { role: 'button.close.blind', type: 'boolean', required: true, writeable: true },
            OPEN: { role: 'button.open.blind', type: 'boolean', required: true, writeable: true },
            STOP: { role: 'button.stop.blind', type: 'boolean', required: true, writeable: true },
            TILT_ACTUAL: {
                role: ['level.tilt', 'value.tilt'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
            },
            TILT_SET: { role: 'level.tilt', type: 'number', required: false, writeable: true },
            TILT_CLOSE: { role: 'button.close.tilt', type: 'boolean', required: false, writeable: true },
            TILT_OPEN: { role: 'button.open.tilt', type: 'boolean', required: false, writeable: true },
            TILT_STOP: { role: 'button.stop.tilt', type: 'boolean', required: false, writeable: true },
        },
    },
    button: {
        updatedVersion: true,
        name: 'button',
        description: 'Switch',
        data: {
            SET: { role: 'button', type: 'boolean', required: true, writeable: true },
        },
    },
    ct: {
        updatedVersion: true,
        name: 'ct',
        description: 'für Lampen die das weiße Licht zwischen kalt und warm ändern können',
        data: {
            DIMMER: { role: 'level.dimmer', type: 'number', required: true, trigger: true, writeable: true },
            ON: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'ON',
            },
            TEMPERATURE: {
                role: 'level.color.temperature',
                type: 'number',
                required: true,
                writeable: true,
                trigger: true,
            },
        },
    },
    dimmer: {
        updatedVersion: true,
        name: 'dimmer',
        description: 'Licht ein- / ausschalten und dimmen',
        data: {
            SET: { role: 'level.dimmer', type: 'number', required: true, writeable: true },
            ACTUAL: {
                role: ['value.dimmer', 'level.dimmer'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            ON_SET: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'ON_SET',
            },
        },
    },
    door: {
        name: 'door',
        description: '',
        data: {
            ACTUAL: { role: 'sensor.door', type: 'boolean', required: true, writeable: false, trigger: true },
            BUTTONTEXT: { role: ['state', 'text'], type: 'string', required: false, writeable: false, trigger: true },
        },
    },
    gate: {
        name: 'gate',
        description: '',
        data: {
            ACTUAL: {
                role: ['value.blind', 'sensor.gate', 'value.gate'],
                type: ['number', 'boolean'],
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'switch.gate', type: 'boolean', required: true, writeable: true, trigger: true },
            STOP: { role: 'button.stop', type: 'boolean', required: false, writeable: true, trigger: true },
        },
    },
    hue: {
        updatedVersion: true,
        name: 'hue',
        description: '',
        data: {
            DIMMER: { role: 'level.dimmer', type: 'number', required: true, trigger: true, writeable: true },
            ON: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'ON',
            },
            TEMPERATURE: {
                role: 'level.color.temperature',
                type: 'number',
                required: false,
                writeable: true,
                trigger: true,
            },
            HUE: { role: 'level.color.hue', type: 'number', required: true, writeable: true, trigger: true },
        },
    },
    humidity: {
        updatedVersion: true,
        name: 'humidity',
        description: '',
        data: { ACTUAL: { role: 'value.humidity', type: 'number', required: true, writeable: false, trigger: true } },
    },
    info: {
        updatedVersion: true,
        name: 'info',
        description: 'Universal Datenpunkt für diverse Anwendungen',
        data: {
            ACTUAL: {
                role: 'state',
                type: ['string', 'number', 'boolean', 'mixed'],
                required: true,
                writeable: false,
                useKey: true,
                trigger: true,
            },
            COLORDEC: {
                role: 'value.rgb',
                type: 'number',
                required: false,
                writeable: false,
                useKey: true,
                trigger: true,
            },
            BUTTONTEXT: {
                role: ['text'],
                type: 'string',
                required: false,
                writeable: false,
                useKey: true,
                trigger: true,
            },
            USERICON: { role: 'state', type: 'string', required: false, writeable: false, useKey: true, trigger: true },
        },
    },
    light: {
        updatedVersion: true,
        name: 'light',
        description: 'ein Lichtschalter',
        data: {
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: true,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            BUTTONTEXT: { role: 'text', type: 'string', required: false, writeable: false, trigger: true },
        },
    },
    lock: {
        name: 'lock',
        description: 'Türschloss',
        data: {
            ACTUAL: {
                role: ['state', 'sensor.lock'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            OPEN: { role: 'button', type: 'boolean', required: false, writeable: true },
            SET: { role: 'switch.lock', type: 'boolean', required: true, writeable: true },
        },
    },
    media: {
        updatedVersion: true,
        name: 'media',
        description: 'Medienwiedergabe (Play, Pause, Stop, Next, Previous)',
        data: {
            STATE: {
                role: 'media.state',
                type: 'boolean',
                required: true,
                writeable: false,
                trigger: true,
                description:
                    'True if playing, false if paused/stopped. If the media device supports more states, use read funtion to convert it to true/false.',
            },
        },
    },
    motion: {
        updatedVersion: true,
        name: 'motion',
        description: 'Status of the motion sensor or presence detector (motion or presence detected)',
        data: { ACTUAL: { role: 'sensor.motion', type: 'boolean', required: true, writeable: false, trigger: true } },
    },
    rgb: {
        updatedVersion: true,
        name: 'rgb',
        description: 'Farblicht mit einzelnen Farbkanälen',
        data: {
            RED: { role: 'level.color.red', type: 'number', required: true, writeable: true, trigger: true },
            GREEN: { role: 'level.color.green', type: 'number', required: true, writeable: true, trigger: true },
            BLUE: { role: 'level.color.blue', type: 'number', required: true, writeable: true, trigger: true },
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
            },
            ON: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            DIMMER: { role: 'level.dimmer', type: 'number', required: false, writeable: true, trigger: true },
            TEMPERATURE: {
                role: 'level.color.temperature',
                type: 'number',
                required: false,
                writeable: true,
                trigger: true,
            },
        },
    },
    rgbSingle: {
        updatedVersion: true,
        name: 'rgbSingle',
        description: 'Farblicht ohne Farbkanäle',
        data: {
            RGB: { role: 'level.color.rgb', type: 'string', required: true, writeable: true, trigger: true },
            ON: { role: 'switch.light', type: 'boolean', required: true, writeable: true },
            DIMMER: { role: 'level.dimmer', type: 'number', required: false, writeable: true, trigger: true },
            TEMPERATURE: {
                role: 'level.color.temperature',
                type: 'number',
                required: false,
                writeable: true,
                trigger: true,
            },
            ON_ACTUAL: {
                role: ['sensor.light', 'switch.light'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'ON',
            },
        },
    },
    select: {
        updatedVersion: true,
        name: 'select',
        description: 'Auswahlbox',
        data: {
            ACTUAL: {
                role: ['value.mode.select'],
                type: ['number', 'string'],
                required: true,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: {
                role: 'level.mode.select',
                type: ['number', 'string'],
                required: true,
                writeable: true,
                trigger: true,
            },
        },
    },
    slider: {
        updatedVersion: true,
        name: 'slider',
        description: 'Slider to set a numerical value',
        data: {
            SET: { role: 'level', type: 'number', required: true, writeable: true, useKey: true },
            ACTUAL: {
                role: ['value', 'level'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
                useKey: true,
            },
            SET2: { role: 'level', type: 'number', required: false, writeable: true, useKey: true },
            ACTUAL2: {
                role: ['value', 'level'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET2',
                useKey: true,
            },
            SET3: { role: 'level', type: 'number', required: false, writeable: true, useKey: true },
            ACTUAL3: {
                role: ['value', 'level'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET3',
                useKey: true,
            },
        },
    },
    socket: {
        updatedVersion: true,
        name: 'socket',
        description: 'Steckdosen, Schalter, Relais, usw. alles was man mit true/false steuern kann',
        data: {
            ACTUAL: {
                role: 'sensor.switch',
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'switch', type: 'boolean', required: true, writeable: true },
            BUTTONTEXT: { role: ['state', 'text'], type: 'string', required: false, writeable: false, trigger: true },
        },
    },
    temperature: {
        updatedVersion: true,
        name: 'temperature',
        description: '',
        data: {
            ACTUAL: { role: 'value.temperature', type: 'number', required: true, writeable: false, trigger: true },
        },
    },
    thermostat: {
        name: 'thermostat',
        description: '',
        data: {
            ACTUAL: {
                role: 'value.temperature',
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'level.temperature', type: 'number', required: true, writeable: true },
            MODE: {
                role: 'value.mode.thermostat',
                type: ['number', 'string'],
                required: false,
                writeable: false,
                trigger: true,
                description: `0: OFF, 1: AUTO, 2: COOL, 3: HEAT, 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.  (alternative type: 'string' for direct display) iif missed pick ModeSet -`,
            },
            MODESET: {
                role: 'level.mode.thermostat',
                type: ['number'],
                required: false,
                writeable: true,
                trigger: true,
                description: `0: OFF, 1: COOL, 2: HEAT, 3: AUTO,//soweit eingebaut 4: ECO, 5: FAN_ONLY, 6: DRY - depend on array in common.states - check wiki for more.`,
            },
            BOOST: {
                role: ['switch.mode.boost', 'switch.boost'],
                type: 'boolean',
                required: false,
                writeable: true,
                trigger: true,
            },
            ERROR: {
                role: 'indicator.error',
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
            LOWBAT: templateDatapoint.LOWBAT,
            UNREACH: templateDatapoint.UNREACH,
            HUMIDITY: { role: 'value.humidity', type: 'number', required: false, writeable: false, trigger: true },
            MAINTAIN: {
                role: 'indicator.maintenance',
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
            PARTY: {
                role: 'switch.mode.party',
                type: 'boolean',
                required: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
            POWER: { role: 'switch.power', type: 'boolean', required: false, writeable: true, trigger: true },
            VACATION: {
                role: 'state',
                type: 'boolean',
                useKey: true,
                required: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
            WINDOWOPEN: {
                role: ['sensor.window'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
            },
            WORKING: {
                role: 'indicator.working',
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
            USERICON: {
                role: 'state',
                type: 'string',
                useKey: true,
                required: false,
                writeable: false,
                trigger: true,
                description: 'Not supported in cardThermo2',
            },
        },
    },
    timeTable: {
        updatedVersion: true,
        name: 'timeTable',
        description: 'Time table for the Departure (Fahrplan Adapter)',
        data: {
            noNeed: {
                role: 'state',
                type: 'string',
                required: false,
                description: 'Just use the template for this - ask TT-Tom :)',
            },
        },
    },
    volume: {
        updatedVersion: true,
        name: 'volume',
        description: '',
        data: {
            ACTUAL: {
                role: ['value.volume', 'level.volume'],
                type: 'number',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            SET: { role: 'level.volume', type: 'number', required: true, writeable: true },
            MUTE: { role: 'media.mute', type: 'boolean', required: false, writeable: true, trigger: true },
        },
    },
    warning: {
        name: 'warning',
        description: '',
        data: {
            INFO: { role: 'weather.title', type: 'string', required: true, writeable: false, trigger: true },
            LEVEL: { role: 'value.warning', type: 'number', required: true, writeable: false, trigger: true },
            TITLE: { role: 'weather.title.short', type: 'string', required: true, writeable: false, trigger: true },
        },
    },
    window: {
        updatedVersion: true,
        name: 'window',
        description: '',
        data: {
            ACTUAL: { role: 'sensor.window', type: 'boolean', required: true, writeable: false, trigger: true },
            BUTTONTEXT: { role: ['state', 'text'], type: 'string', required: false, writeable: false },
        },
    },
    'level.mode.fan': {
        name: 'fan',
        description: '',
        data: {
            ACTUAL: {
                role: ['sensor.switch', 'state'],
                type: 'boolean',
                required: false,
                writeable: false,
                trigger: true,
                alternate: 'SET',
            },
            MODE: { role: 'level.mode.fan', type: 'number', required: false, writeable: true, trigger: true },
            SET: { role: 'switch', type: 'boolean', required: true, writeable: true },
            SPEED: { role: 'level.speed', type: 'number', required: true, writeable: true, trigger: true },
        },
    },
    'level.timer': {
        name: 'level.timer',
        description: 'Ein countdown Timer (intern/extern) oder eine Uhrzeit (extern)',
        data: {
            ACTUAL: {
                role: ['value.timer', 'level.timer', 'date'],
                type: 'number',
                required: false,
                trigger: true,
                writeable: false,
                description:
                    'Wird angezeigt. Timer: Restzeit in Sekunden (Einheit `ms`: Millisekunden), Liste HH:MM:SS. Wecker (Rolle `date`): Zeitstempel in ms, Anzeige HH:MM. Ohne ACTUAL zählt der Adapter selbst. Einzelheiten: [Timer-Popup](popupTimer)',
            },
            SET: {
                role: ['level.timer', 'date'],
                type: 'number',
                required: false,
                writeable: true,
                description:
                    'Ziel für eine im Popup eingestellte Zeit, gleiche Einheit wie ACTUAL; Wecker: nächster Zeitpunkt der Uhrzeit als Zeitstempel in ms. Beim internen Timer stellt ein Wert von außen die Zeit, 0 bricht ab.',
            },
            STATE: {
                role: 'button',
                type: 'boolean',
                required: false,
                writeable: true,
                description:
                    'Wird `true`, wenn ein interner Timer abläuft und wenn **Fertig** gedrückt wird – nie bei Abbrechen oder Löschen.',
            },
            STATUS: {
                role: 'level.mode',
                type: 'number',
                required: false,
                trigger: true,
                writeable: true,
                description:
                    '0: aus, 1: Pause, 2: läuft. Bei externem Timer und Wecker nötig für Start, Pause und An/Aus; beim internen Timer auch von außen (2 startet, 1 pausiert, 0 bricht ab), der Adapter spiegelt seinen Zustand hinein.',
            },
        },
    },
    'sensor.alarm.flood': {
        name: 'sensor.alarm.flood',
        description: 'Sensor für Hochwasser',
        data: {
            ACTUAL: { role: 'sensor.alarm.flood', type: 'boolean', required: true, writeable: false, trigger: true },
        },
    },
    'value.humidity': {
        updatedVersion: true,
        name: 'humidity',
        description: '',
        data: { ACTUAL: { role: 'value.humidity', type: 'number', required: true, writeable: false, trigger: true } },
    },
    'value.temperature': {
        updatedVersion: true,
        name: 'value.temperature',
        description: '',
        data: {
            ACTUAL: { role: 'value.temperature', type: 'number', required: true, writeable: false, trigger: true },
        },
    },
};

export type mydps =
    | 'ACTUAL'
    | 'AUTO'
    | 'AUTOMATIC'
    | 'BLUE'
    | 'BOOST'
    | 'BUTTONTEXT'
    | 'CLOSE'
    | 'COLORDEC'
    | 'COOL'
    | 'DIMMER'
    | 'ERROR'
    | 'GREEN'
    | 'HEAT'
    | 'HUE'
    | 'HUMIDITY'
    | 'ICON'
    | 'INFO'
    | 'LEVEL'
    | 'LOWBAT'
    | 'MAINTAIN'
    | 'MANUAL'
    | 'MODE'
    | 'MUTE'
    | 'noNeed'
    | 'OFF'
    | 'ON'
    | 'ON_ACTUAL'
    | 'ON_SET'
    | 'OPEN'
    | 'PARTY'
    | 'POWER'
    | 'RED'
    | 'RGB'
    | 'SET'
    | 'SET2'
    | 'SPEED'
    | 'STATE'
    | 'STATUS'
    | 'STOP'
    | 'SWING'
    | 'SWING2'
    | 'SWITCH'
    | 'TEMP'
    | 'TEMPERATURE'
    | 'TILT_ACTUAL'
    | 'TILT_CLOSE'
    | 'TILT_OPEN'
    | 'TILT_SET'
    | 'TILT_STOP'
    | 'TITLE'
    | 'UNREACH'
    | 'USERICON'
    | 'VACATION'
    | 'VALUE'
    | 'WINDOWOPEN'
    | 'WORKING'
    | 'ACTUAL2'
    | 'ACTUAL3'
    | 'SET3'
    | 'MODESET';
