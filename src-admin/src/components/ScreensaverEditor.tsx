/**
 * Editor of the admin tab "Screensaver".
 *
 * The screensaver is drawn like the panel shows it in the chosen version (standard, alternate,
 * advanced, easyview - doc/Pictures/screensaver, tiles - HMI/tools/screensaver5.py): the places of the item areas, the two status icons
 * (mrIcon), time and date. A click on a free place adds an item (ChannelConfigDialog like the page
 * editors), a click on an item edits it, items can be dragged between places; time, date and the status
 * icons open small dialogs, the bar below the picture holds the notifications and options buttons. The panels showing this screensaver are chosen here - the
 * model of the first panel decides how many places an area has (ScreenSaverConst of the adapter).
 */
import { DEEP_LINK_OUTLINE_INSIDE, scrollDeepLinkTarget } from '../deepLinkHighlight';
import React from 'react';
import {
    Alert,
    Badge,
    Box,
    Button,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    FormGroup,
    FormLabel,
    IconButton,
    InputLabel,
    ListItemText,
    MenuItem,
    Radio,
    RadioGroup,
    Select,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import SettingsIcon from '@mui/icons-material/Settings';
import NotificationsIcon from '@mui/icons-material/Notifications';
import ClearIcon from '@mui/icons-material/Clear';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { EntitySelector } from './EntitySelector';
import { DocHelp } from './DocHelp';
import type { DocTopicKey } from '../docTopics';
import { ScreensaverItemDialog } from './ScreensaverItemDialog';
import { assignedPanelName, itemTransferFileName } from '../itemTransfer';
import { trashPageNames } from '../templateList';
import ScreensaverNotifyListDialog from './ScreensaverNotifyListDialog';
import IconSelect from '../IconSelect';
import { commonNameText, screensaverEntryObjectIds, screensaverItemLabel } from '../screensaverItemLabel';
import { loadAdapterColorTheme, rgbToHex } from '../adapterColorTheme';
import { AlexaTimerSelect } from './AlexaTimerSelect';
import { KnobImageSettings } from './KnobImageSettings';
import {
    analogClockPanels,
    knobImageLargeOf,
    knobImageOf,
    knobImageSourceError,
    knobImageSourceOf,
    withKnobImage,
    withKnobImageSource,
} from '../knobAdmin';
import { KNOB_SCREENSAVER_SLOTS, isKnobModel } from '../../../src/lib/types/knob';
import { Color, type ColorThemenInterface } from '../../../src/lib/const/Color';
import icons from '../icons.json';
import {
    type ScreensaverClockTimer,
    type ScreensaverItemConfig,
    type PageItemTemplateInfo,
    type AdminPanelConfig,
    type ScreensaverArea,
    type ScreensaverEntry,
    type ScreensaverMode,
    type ScreensaverMrIconConfig,
    type ScreensaverNotifyConfig,
    type ScreensaverPanelModel,
    type ScreensaverWeatherItemKey,
    checkClockTimerPatterns,
    clockTimerItemChoice,
    clockTimerSource,
    loadClockTimerChannels,
    type ClockTimerChannelInfo,
    clockTimerUsesSlots,
    isClockTimerComplete,
    isPanelModel,
    screensaverCardOfMode,
    screensaverItemCondition,
    screensaverModes,
    screensaverNotifyOfEntry,
    screensaverWeatherAdapterOf,
    screensaverWeatherItemLabel,
    screensaverWeatherItemsOfAdapter,
    screensaverPlaceWeatherItems,
    screensaverBottomWeatherKeys,
    screensaverRemoveWeatherItem,
    screensaverWeatherKeyOf,
    normalizeWeatherEntity,
    screensaverAreas,
    screensaverMaxEntries,
} from '../../../src/lib/types/adminShareConfig';

/** select value for "weather instance of the global settings" (entry.weatherEntity undefined) */
const WEATHER_GLOBAL = '__global__';
/** icons of the weather placeholders in the mock */
const WEATHER_ICONS: Record<string, string> = {
    favorit: 'weather-partly-cloudy',
    sunriseSet: 'weather-sunset',
    forecastDay: 'weather-cloudy',
    windSpeed: 'weather-windy',
    windGust: 'weather-windy-variant',
    windDirection: 'compass',
    uvIndex: 'white-balance-sunny',
    solar: 'solar-power',
};
const WEATHER_COLOR = '#8ab4f8';
/** default colors of a status icon - fixed in the adapter (config manager), not part of the color theme */
const MR_ICON_DEFAULT_ON = rgbToHex(Color.Yellow);
const MR_ICON_DEFAULT_OFF = rgbToHex(Color.HMIOff);
/** width (height for vertical pagers) of the paging arrows next to the places and their icon size, px */
const PAGER_SIZE = 28;
const PAGER_ICON = 24;
/** frame of an indicator by what its key does - grey = no key (no action or the option is off) */
const INDICATOR_COLORS: Record<'none' | 'button' | 'switch' | 'cycle' | 'navigate', string> = {
    none: '#888',
    button: '#e53935',
    switch: '#43a047',
    cycle: '#fb8c00',
    navigate: '#1e88e5',
};

export interface ScreensaverEditorProps {
    entry: ScreensaverEntry;
    /** all entries of the table - a panel may be assigned to one screensaver only */
    entries: ScreensaverEntry[];
    panels: AdminPanelConfig[];
    /** global date settings of the instance, shown as the preview of "global setting" */
    globalFormats?: { weekdayFormat?: boolean; monthFormat?: number; yearFormat?: boolean };
    onEntryChange: (updated: ScreensaverEntry) => void;
    /** notifications shared by all screensavers, the entry uses some of them by id */
    notifyList: ScreensaverNotifyConfig[];
    /** the notification dialog was applied: the entry with its notification ids and the edited shared list */
    onNotifyChange: (updated: ScreensaverEntry, notifyList: ScreensaverNotifyConfig[]) => void;
    onNameChange: (oldName: string, newName: string) => void;
    getText: (key: string) => string;
    oContext: any;
    theme?: any;
    themeName?: any;
    alive: boolean;
    /** pages the adapter knows - navigation targets in the item dialog */
    pagesList?: string[];
    /** native.pageConfig: the page items that can be the source of the timer, the trash pages of the item dialog */
    pageEntries?: readonly unknown[];
    /** installed instances of the supported weather adapters, undefined while unknown (adapter offline) */
    weatherEntities?: { value: string; label: string }[];
    /** native.weatherEntity of the instance - applies while the entry has no own value */
    globalWeatherEntity?: string;
    /** page item templates the adapter knows (item dialog), undefined while unknown (adapter offline) */
    templates?: PageItemTemplateInfo[];
    /** item a deep link of the objects tab points to: its window is shown, the item marked and scrolled into view */
    highlight?: ScreensaverHighlight;
}

/**
 * What a deep link of the objects tab marks: a place of an area or a weather item of the bottom list (links of older
 * versions, the item is looked up in the list; the current weather on the favorit place is the place `favorit` 0).
 */
export type ScreensaverHighlight = { area: ScreensaverArea; index: number } | { weather: ScreensaverWeatherItemKey };

type DialogKind = 'mricon1' | 'mricon2' | 'time' | 'date' | 'options';
type SlotRef = { area: ScreensaverArea; index: number };
/** areas holding a list of items - the panel pages through them window by window */
type ListArea = Exclude<ScreensaverArea, 'favorit' | 'mainIcon'>;

/**
 * Whether an area holds a list of items (favorit and the main icon of the knob hold one item).
 *
 * @param area area
 */
function isListArea(area: ScreensaverArea): area is ListArea {
    return area !== 'favorit' && area !== 'mainIcon';
}

/**
 * Place of a drag & drop key (`area:index`, see slotKey), null for anything else.
 *
 * @param key text of the drag data
 */
function parseSlotKey(key: string): SlotRef | null {
    const m = /^([a-zA-Z]+):(\d+)$/.exec(key);
    if (!m) {
        return null;
    }
    const area = screensaverAreas.find(a => a === m[1]);
    return area ? { area, index: Number(m[2]) } : null;
}

/** a box of the mock in percent of the panel */
type Pct = { top: string; left: string; width: string; height: string };
/** an item area: places in a row, a column or a grid with `columns` per row */
type AreaBox = Pct & {
    direction: 'row' | 'column';
    columns?: number;
    /** paging arrows above / below the places instead of left / right (narrow columns) */
    verticalPager?: boolean;
    /**
     * own grid cell (1-based row / column of the `columns` grid) per place - for areas whose places are
     * not one block (tiles: 5 indicators above the clock, 2 beside it); time and date lie above the free cells
     */
    cells?: { row: number; column: number }[];
    /** own position per place - for areas on the ring of the knob; the paging arrows stand together at `pager` */
    ring?: { places: Pct[]; pager: { top: string; left: string } };
    /** the place stands out: a brighter frame */
    emphasized?: boolean;
};
type Layout = {
    /** width : height of the panel */
    aspect: string;
    /** round display */
    round?: boolean;
    maxWidth: number;
    time: Pct & { fontSize: number };
    date: Pct;
    separator?: { top: string; left: string; width: string };
    /** position of the two status icons, null = the version has no place for them */
    mricon: [Pct, Pct] | null;
    areas: Partial<Record<ScreensaverArea, AreaBox>>;
};

/**
 * the four panel shapes: eu and us-l are landscape (3 : 2), us-p is portrait (2 : 3), the smartphone
 * web panels web-l (2 : 1) and web-p (1 : 2)
 */
type LayoutModel = 'eu' | 'us-p' | 'web-l' | 'web-p';

/** tiles (screensaver5) on the landscape panels - 3 rows x 5 columns of 90 x 107 px */
const TILES_LAYOUT: Layout = {
    aspect: '3 / 2',
    maxWidth: 720,
    // two color bars at the lower edge of the panel, like easyview on the HMI
    mricon: [
        { top: '94%', left: '2%', width: '39%', height: '6%' },
        { top: '94%', left: '58.5%', width: '39%', height: '6%' },
    ],
    time: { top: '35%', left: '24%', width: '52%', height: '20%', fontSize: 44 },
    date: { top: '55%', left: '24%', width: '52%', height: '11%' },
    areas: {
        indicator: {
            top: '1%',
            left: '2%',
            width: '96%',
            height: '65%',
            direction: 'row',
            columns: 5,
            cells: [
                { row: 1, column: 1 },
                { row: 1, column: 2 },
                { row: 1, column: 3 },
                { row: 1, column: 4 },
                { row: 1, column: 5 },
                { row: 2, column: 1 },
                { row: 2, column: 5 },
            ],
        },
        bottom: { top: '67%', left: '2%', width: '96%', height: '27%', direction: 'row' },
    },
};

/**
 * geometry of the five versions as the panel draws them - landscape from doc/Pictures/screensaver/*.png,
 * portrait (us-p) from photos of a US panel; the portrait `alternate` layout is derived from `standard`
 */
/**
 * tiles (screensaver5) on the portrait panel (HMI/tools/screensaver5_usp.py, 320 x 480): 4 indicators, time, date,
 * 4 indicators, 4 bottom items, the two status bars; time and date lie above the free grid row of the indicators
 */
const TILES_LAYOUT_PORTRAIT: Layout = {
    aspect: '2 / 3',
    maxWidth: 440,
    mricon: [
        { top: '96%', left: '1%', width: '40%', height: '4%' },
        { top: '96%', left: '59%', width: '40%', height: '4%' },
    ],
    time: { top: '27%', left: '10%', width: '80%', height: '16%', fontSize: 56 },
    date: { top: '43%', left: '5%', width: '90%', height: '6%' },
    areas: {
        indicator: {
            top: '1%',
            left: '2%',
            width: '96%',
            height: '75%',
            direction: 'row',
            columns: 4,
            cells: [
                { row: 1, column: 1 },
                { row: 1, column: 2 },
                { row: 1, column: 3 },
                { row: 1, column: 4 },
                { row: 3, column: 1 },
                { row: 3, column: 2 },
                { row: 3, column: 3 },
                { row: 3, column: 4 },
            ],
        },
        bottom: { top: '77%', left: '2%', width: '96%', height: '18%', direction: 'row' },
    },
};

/**
 * web-l (smartphone landscape, stage 640 x 320): the eu layout, the extra width goes into the columns
 * (doc/web-panel/SMARTPHONE.md, section Screensaver)
 */
const WEB_L_LAYOUTS: Record<ScreensaverMode, Layout> = {
    standard: {
        aspect: '2 / 1',
        maxWidth: 880,
        mricon: [
            { top: '3%', left: '1.5%', width: '8%', height: '15%' },
            { top: '3%', left: '90.5%', width: '8%', height: '15%' },
        ],
        time: { top: '12%', left: '25%', width: '50%', height: '40%', fontSize: 58 },
        date: { top: '54%', left: '15%', width: '70%', height: '12%' },
        separator: { top: '68%', left: '10%', width: '80%' },
        areas: {
            // bottom: 6 columns of 82 px from x 137
            favorit: { top: '70%', left: '1.5%', width: '19.5%', height: '28%', direction: 'column' },
            bottom: { top: '70%', left: '21.4%', width: '77%', height: '28%', direction: 'row' },
        },
    },
    alternate: {
        aspect: '2 / 1',
        maxWidth: 880,
        mricon: [
            { top: '3%', left: '1.5%', width: '8%', height: '15%' },
            { top: '3%', left: '90.5%', width: '8%', height: '15%' },
        ],
        time: { top: '12%', left: '25%', width: '50%', height: '40%', fontSize: 58 },
        date: { top: '54%', left: '15%', width: '70%', height: '12%' },
        separator: { top: '68%', left: '10%', width: '80%' },
        areas: {
            // bottom: 5 columns of 82 px
            favorit: { top: '70%', left: '1.5%', width: '33%', height: '14%', direction: 'row' },
            alternate: { top: '85%', left: '1.5%', width: '33%', height: '13%', direction: 'row' },
            bottom: { top: '70%', left: '35.5%', width: '63%', height: '28%', direction: 'row' },
        },
    },
    advanced: {
        aspect: '2 / 1',
        maxWidth: 880,
        mricon: [
            { top: '85%', left: '25%', width: '18%', height: '13%' },
            { top: '85%', left: '57%', width: '18%', height: '13%' },
        ],
        time: { top: '2%', left: '66%', width: '32%', height: '22%', fontSize: 40 },
        date: { top: '24%', left: '55%', width: '43%', height: '10%' },
        areas: {
            favorit: { top: '2%', left: '2.5%', width: '25%', height: '22%', direction: 'row' },
            left: { top: '25%', left: '2.5%', width: '25%', height: '30%', direction: 'column' },
            // 8 indicators of 56 px from x 178
            indicator: { top: '36%', left: '27.8%', width: '70%', height: '19%', direction: 'row' },
            // 8 places of 75 px from x 16
            bottom: { top: '56%', left: '2.5%', width: '95%', height: '28%', direction: 'row' },
        },
    },
    easyview: {
        aspect: '2 / 1',
        maxWidth: 880,
        mricon: [
            { top: '3%', left: '1.5%', width: '8%', height: '15%' },
            { top: '3%', left: '90.5%', width: '8%', height: '15%' },
        ],
        time: { top: '4%', left: '20%', width: '60%', height: '42%', fontSize: 64 },
        date: { top: '46%', left: '10%', width: '80%', height: '12%' },
        separator: { top: '60%', left: '10%', width: '80%' },
        areas: {
            bottom: { top: '62%', left: '2%', width: '96%', height: '36%', direction: 'row' },
        },
    },
    // 3 rows x 7 columns of 90 px from x 5: 7 indicators, 2 + 2 indicators beside the clock, 7 bottom items
    tiles: {
        aspect: '2 / 1',
        maxWidth: 880,
        mricon: [
            { top: '94%', left: '2%', width: '39%', height: '6%' },
            { top: '94%', left: '59%', width: '39%', height: '6%' },
        ],
        time: { top: '35%', left: '29%', width: '42%', height: '20%', fontSize: 44 },
        date: { top: '55%', left: '29%', width: '42%', height: '11%' },
        areas: {
            indicator: {
                top: '1%',
                left: '0.8%',
                width: '98.4%',
                height: '65%',
                direction: 'row',
                columns: 7,
                cells: [
                    { row: 1, column: 1 },
                    { row: 1, column: 2 },
                    { row: 1, column: 3 },
                    { row: 1, column: 4 },
                    { row: 1, column: 5 },
                    { row: 1, column: 6 },
                    { row: 1, column: 7 },
                    { row: 2, column: 1 },
                    { row: 2, column: 2 },
                    { row: 2, column: 6 },
                    { row: 2, column: 7 },
                ],
            },
            bottom: { top: '67%', left: '0.8%', width: '98.4%', height: '27%', direction: 'row' },
        },
    },
};

/**
 * web-p (smartphone portrait, stage 320 x 640): clock and date on top, bottom always two rows of 4 columns
 * (doc/web-panel/SMARTPHONE.md, section Screensaver)
 */
const WEB_P_LAYOUTS: Record<ScreensaverMode, Layout> = {
    standard: {
        aspect: '1 / 2',
        maxWidth: 400,
        mricon: [
            { top: '28%', left: '1%', width: '10%', height: '5%' },
            { top: '28%', left: '89%', width: '10%', height: '5%' },
        ],
        time: { top: '3%', left: '5%', width: '90%', height: '18%', fontSize: 64 },
        date: { top: '22%', left: '10%', width: '80%', height: '5%' },
        separator: { top: '34%', left: '17%', width: '66%' },
        areas: {
            favorit: { top: '36%', left: '15%', width: '70%', height: '24%', direction: 'column' },
            bottom: { top: '62%', left: '2%', width: '96%', height: '36%', direction: 'row', columns: 4 },
        },
    },
    alternate: {
        aspect: '1 / 2',
        maxWidth: 400,
        mricon: [
            { top: '28%', left: '1%', width: '10%', height: '5%' },
            { top: '28%', left: '89%', width: '10%', height: '5%' },
        ],
        time: { top: '3%', left: '5%', width: '90%', height: '18%', fontSize: 64 },
        date: { top: '22%', left: '10%', width: '80%', height: '5%' },
        separator: { top: '34%', left: '17%', width: '66%' },
        areas: {
            favorit: { top: '36%', left: '15%', width: '70%', height: '12%', direction: 'row' },
            alternate: { top: '49%', left: '15%', width: '70%', height: '11%', direction: 'row' },
            bottom: { top: '62%', left: '2%', width: '96%', height: '36%', direction: 'row', columns: 4 },
        },
    },
    // places 1-4 of the indicators as a 2 x 2 block beside the left column (below clock and date), 5-12 as two
    // rows of 4 below; a thin line between the indicators and the two bottom rows
    advanced: {
        aspect: '1 / 2',
        maxWidth: 400,
        mricon: [
            { top: '95%', left: '17%', width: '14%', height: '4%' },
            { top: '95%', left: '69%', width: '14%', height: '4%' },
        ],
        time: { top: '2%', left: '50%', width: '48%', height: '10%', fontSize: 54 },
        date: { top: '12%', left: '52%', width: '44%', height: '4%' },
        separator: { top: '61%', left: '10%', width: '80%' },
        areas: {
            favorit: { top: '2%', left: '4%', width: '44%', height: '15%', direction: 'column' },
            left: { top: '18%', left: '4%', width: '44%', height: '21%', direction: 'column' },
            indicator: {
                top: '18%',
                left: '2%',
                width: '96%',
                height: '42%',
                direction: 'row',
                columns: 4,
                cells: [
                    { row: 1, column: 3 },
                    { row: 1, column: 4 },
                    { row: 2, column: 3 },
                    { row: 2, column: 4 },
                    { row: 3, column: 1 },
                    { row: 3, column: 2 },
                    { row: 3, column: 3 },
                    { row: 3, column: 4 },
                    { row: 4, column: 1 },
                    { row: 4, column: 2 },
                    { row: 4, column: 3 },
                    { row: 4, column: 4 },
                ],
            },
            bottom: { top: '62%', left: '4%', width: '92%', height: '32%', direction: 'row', columns: 4 },
        },
    },
    easyview: {
        aspect: '1 / 2',
        maxWidth: 400,
        mricon: [
            { top: '28%', left: '1%', width: '9%', height: '4%' },
            { top: '28%', left: '90%', width: '9%', height: '4%' },
        ],
        time: { top: '3%', left: '5%', width: '90%', height: '18%', fontSize: 72 },
        date: { top: '22%', left: '10%', width: '80%', height: '5%' },
        separator: { top: '33%', left: '6%', width: '88%' },
        areas: {
            bottom: { top: '35%', left: '4%', width: '92%', height: '63%', direction: 'row', columns: 4 },
        },
    },
    // 4 columns of 80 px, rows from the top: indicators, indicators, clock + date, bottom, bottom, status bars
    tiles: {
        aspect: '1 / 2',
        maxWidth: 400,
        mricon: [
            { top: '97.5%', left: '1%', width: '40%', height: '2.5%' },
            { top: '97.5%', left: '59%', width: '40%', height: '2.5%' },
        ],
        time: { top: '45%', left: '10%', width: '80%', height: '11%', fontSize: 56 },
        date: { top: '56%', left: '5%', width: '90%', height: '5%' },
        areas: {
            indicator: { top: '1%', left: '2%', width: '96%', height: '43%', direction: 'row', columns: 4 },
            bottom: { top: '62%', left: '2%', width: '96%', height: '35%', direction: 'row', columns: 4 },
        },
    },
};

const LAYOUTS: Record<ScreensaverMode, Record<LayoutModel, Layout>> = {
    standard: {
        'web-l': WEB_L_LAYOUTS.standard,
        'web-p': WEB_P_LAYOUTS.standard,
        eu: {
            aspect: '3 / 2',
            maxWidth: 720,
            mricon: [
                { top: '3%', left: '2%', width: '11%', height: '15%' },
                { top: '3%', left: '87%', width: '11%', height: '15%' },
            ],
            time: { top: '12%', left: '18%', width: '64%', height: '40%', fontSize: 58 },
            date: { top: '54%', left: '8%', width: '84%', height: '12%' },
            separator: { top: '68%', left: '10%', width: '80%' },
            areas: {
                favorit: { top: '70%', left: '2%', width: '28%', height: '28%', direction: 'column' },
                bottom: { top: '70%', left: '31%', width: '67%', height: '28%', direction: 'row' },
            },
        },
        'us-p': {
            aspect: '2 / 3',
            maxWidth: 440,
            mricon: [
                { top: '48%', left: '1%', width: '10%', height: '7%' },
                { top: '48%', left: '89%', width: '10%', height: '7%' },
            ],
            time: { top: '2%', left: '5%', width: '90%', height: '24%', fontSize: 64 },
            date: { top: '40%', left: '10%', width: '80%', height: '7%' },
            separator: { top: '51%', left: '17%', width: '66%' },
            areas: {
                favorit: { top: '53%', left: '15%', width: '70%', height: '24%', direction: 'column' },
                bottom: { top: '79%', left: '2%', width: '96%', height: '19%', direction: 'row' },
            },
        },
    },
    alternate: {
        'web-l': WEB_L_LAYOUTS.alternate,
        'web-p': WEB_P_LAYOUTS.alternate,
        eu: {
            aspect: '3 / 2',
            maxWidth: 720,
            mricon: [
                { top: '3%', left: '2%', width: '11%', height: '15%' },
                { top: '3%', left: '87%', width: '11%', height: '15%' },
            ],
            time: { top: '12%', left: '18%', width: '64%', height: '40%', fontSize: 58 },
            date: { top: '54%', left: '8%', width: '84%', height: '12%' },
            separator: { top: '68%', left: '10%', width: '80%' },
            areas: {
                favorit: { top: '70%', left: '2%', width: '46%', height: '14%', direction: 'row' },
                alternate: { top: '85%', left: '2%', width: '46%', height: '13%', direction: 'row' },
                bottom: { top: '70%', left: '50%', width: '48%', height: '28%', direction: 'row' },
            },
        },
        'us-p': {
            aspect: '2 / 3',
            maxWidth: 440,
            mricon: [
                { top: '48%', left: '1%', width: '10%', height: '7%' },
                { top: '48%', left: '89%', width: '10%', height: '7%' },
            ],
            time: { top: '2%', left: '5%', width: '90%', height: '24%', fontSize: 64 },
            date: { top: '40%', left: '10%', width: '80%', height: '7%' },
            separator: { top: '51%', left: '17%', width: '66%' },
            areas: {
                favorit: { top: '53%', left: '15%', width: '70%', height: '12%', direction: 'row' },
                alternate: { top: '66%', left: '15%', width: '70%', height: '11%', direction: 'row' },
                bottom: { top: '79%', left: '2%', width: '96%', height: '19%', direction: 'row' },
            },
        },
    },
    advanced: {
        'web-l': WEB_L_LAYOUTS.advanced,
        'web-p': WEB_P_LAYOUTS.advanced,
        eu: {
            aspect: '3 / 2',
            maxWidth: 720,
            mricon: [
                { top: '85%', left: '22%', width: '22%', height: '13%' },
                { top: '85%', left: '56%', width: '22%', height: '13%' },
            ],
            time: { top: '2%', left: '60%', width: '38%', height: '22%', fontSize: 40 },
            date: { top: '24%', left: '52%', width: '46%', height: '10%' },
            areas: {
                favorit: { top: '2%', left: '2%', width: '34%', height: '22%', direction: 'row' },
                left: { top: '25%', left: '2%', width: '34%', height: '30%', direction: 'column' },
                indicator: { top: '36%', left: '37%', width: '61%', height: '19%', direction: 'row' },
                bottom: { top: '56%', left: '2%', width: '96%', height: '28%', direction: 'row' },
            },
        },
        'us-p': {
            aspect: '2 / 3',
            maxWidth: 440,
            mricon: [
                { top: '91%', left: '17%', width: '14%', height: '6%' },
                { top: '91%', left: '66%', width: '14%', height: '6%' },
            ],
            time: { top: '3%', left: '50%', width: '48%', height: '13%', fontSize: 54 },
            date: { top: '17%', left: '55%', width: '43%', height: '5%' },
            areas: {
                favorit: { top: '3%', left: '4%', width: '40%', height: '22%', direction: 'column' },
                left: { top: '32%', left: '4%', width: '70%', height: '20%', direction: 'column' },
                indicator: {
                    top: '32%',
                    left: '80%',
                    width: '17%',
                    height: '58%',
                    direction: 'column',
                    verticalPager: true,
                },
                bottom: { top: '54%', left: '4%', width: '74%', height: '35%', direction: 'row', columns: 3 },
            },
        },
    },
    easyview: {
        'web-l': WEB_L_LAYOUTS.easyview,
        'web-p': WEB_P_LAYOUTS.easyview,
        eu: {
            aspect: '3 / 2',
            maxWidth: 720,
            mricon: [
                { top: '3%', left: '2%', width: '11%', height: '15%' },
                { top: '3%', left: '87%', width: '11%', height: '15%' },
            ],
            time: { top: '4%', left: '10%', width: '80%', height: '42%', fontSize: 64 },
            date: { top: '46%', left: '5%', width: '90%', height: '12%' },
            separator: { top: '60%', left: '10%', width: '80%' },
            areas: {
                bottom: { top: '62%', left: '2%', width: '96%', height: '36%', direction: 'row' },
            },
        },
        'us-p': {
            aspect: '2 / 3',
            maxWidth: 440,
            mricon: [
                { top: '33%', left: '1%', width: '9%', height: '5%' },
                { top: '33%', left: '90%', width: '9%', height: '5%' },
            ],
            time: { top: '2%', left: '5%', width: '90%', height: '22%', fontSize: 72 },
            date: { top: '27%', left: '10%', width: '80%', height: '7%' },
            separator: { top: '36%', left: '6%', width: '88%' },
            areas: {
                bottom: { top: '38%', left: '4%', width: '92%', height: '60%', direction: 'row', columns: 2 },
            },
        },
    },
    tiles: {
        eu: TILES_LAYOUT,
        'us-p': TILES_LAYOUT_PORTRAIT,
        'web-l': WEB_L_LAYOUTS.tiles,
        'web-p': WEB_P_LAYOUTS.tiles,
    },
};

/**
 * places on the ring of the knob: the main icon and 12 entries, the size of one and the distance of its center from the
 * center of the display, in percent - a larger place would overlap its neighbour on the diagonal
 */
const KNOB_RING = {
    places: 1 + KNOB_SCREENSAVER_SLOTS.bottom + KNOB_SCREENSAVER_SLOTS.indicator,
    size: 13.4,
    radius: 41,
} as const;

/**
 * Places on the ring of the knob in the order of the list. The next entry stands to the left of the one before
 * (counterclockwise), so turning to the right goes forward in the list.
 *
 * @param first number of the first place, 0 = top, the place of the main icon
 * @param count number of places
 */
function knobRingPlaces(first: number, count: number): Pct[] {
    return Array.from({ length: count }, (_, i): Pct => {
        const angle = ((first + i) / KNOB_RING.places) * 2 * Math.PI;
        const edge = 50 - KNOB_RING.size / 2;
        return {
            left: `${(edge - KNOB_RING.radius * Math.sin(angle)).toFixed(2)}%`,
            top: `${(edge - KNOB_RING.radius * Math.cos(angle)).toFixed(2)}%`,
            width: `${KNOB_RING.size}%`,
            height: `${KNOB_RING.size}%`,
        };
    });
}

/** the whole display - the places of the ring have their own positions in it */
const KNOB_DISPLAY: Pct = { top: '0%', left: '0%', width: '100%', height: '100%' };

/**
 * tiles on the knob: the favorite with clock and date in the middle, the main icon at the top of the ring around it, then
 * bottom and indicators; it has no status icons
 */
const KNOB_LAYOUT: Layout = {
    aspect: '1 / 1',
    round: true,
    maxWidth: 520,
    mricon: null,
    time: { top: '45%', left: '30%', width: '40%', height: '13%', fontSize: 38 },
    date: { top: '59%', left: '28%', width: '44%', height: '8%' },
    areas: {
        mainIcon: { top: '2%', left: '41%', width: '18%', height: '18%', direction: 'column', emphasized: true },
        favorit: { top: '27%', left: '34%', width: '32%', height: '18%', direction: 'column' },
        bottom: {
            ...KNOB_DISPLAY,
            direction: 'row',
            ring: { places: knobRingPlaces(1, KNOB_SCREENSAVER_SLOTS.bottom), pager: { top: '1%', left: '1%' } },
        },
        indicator: {
            ...KNOB_DISPLAY,
            direction: 'row',
            ring: {
                places: knobRingPlaces(1 + KNOB_SCREENSAVER_SLOTS.bottom, KNOB_SCREENSAVER_SLOTS.indicator),
                pager: { top: '91%', left: '82%' },
            },
        },
    },
};

/**
 * layout of a version for a panel model - the US landscape panel draws like the eu one, the knob has one version only
 *
 * @param mode screensaver version
 * @param model panel model
 */
function layoutOf(mode: ScreensaverMode, model: ScreensaverPanelModel): Layout {
    if (isKnobModel(model)) {
        return KNOB_LAYOUT;
    }
    return LAYOUTS[mode][model === 'us-l' ? 'eu' : model];
}

let iconMap: Map<string, string> | null = null;

/**
 * base64 source of an icon of the icon list
 *
 * @param name icon name
 */
function iconSrc(name: string | undefined): string {
    if (!name) {
        return '';
    }
    if (!iconMap) {
        iconMap = new Map();
        for (const icon of icons as { name: string; base64: string }[]) {
            iconMap.set(icon.name, icon.base64);
        }
    }
    return iconMap.get(name) ?? '';
}

/**
 * any state (status icons, values)
 *
 * @param obj object from the browser
 */
function isState(obj: ioBroker.Object): boolean {
    return !!obj && obj.type === 'state';
}

/**
 * icon of an item on the mock: the "on" icon, else the first icon of the icon list
 *
 * @param item stored item
 */
function itemIcon(item: ScreensaverItemConfig): string {
    if (item.raw) {
        // a raw script element may name its icon, a runtime item has none the admin could read
        const icon = item.raw.config.ScreensaverEntityIconOn;
        return typeof icon === 'string' ? icon : '';
    }
    return item.iconOn || item.iconSelect?.[0]?.icon || '';
}

const EMPTY_COMMON: ioBroker.InstanceCommon = {} as ioBroker.InstanceCommon;

interface ScreensaverEditorState {
    dialog: DialogKind | null;
    /** copy of the status icon while its dialog is open */
    draftIcon: ScreensaverMrIconConfig | null;
    /** copy of the entry fields while time/date/options dialog is open */
    draftEntry: Partial<ScreensaverEntry> | null;
    /** copy of the slot patterns while the sub dialog of the timer is open */
    draftTimerPatterns: { active: string; data: string } | null;
    /** what the objects say about the channels of the items, loaded when the time dialog opens */
    timerItemChannels: Record<string, ClockTimerChannelInfo>;
    /** place the item dialog belongs to */
    editing: SlotRef | null;
    /** place of the weather item whose dialog is open */
    editingWeather: SlotRef | null;
    dragSource: SlotRef | null;
    dragOverKey: string | null;
    /** shown window of places per list area (window k = indices k*limit ... k*limit+limit-1), see windowOf */
    windows: Partial<Record<ListArea, number>>;
    /** common.name per object id of the items (labels of the places), as far as loaded */
    objectNames: Record<string, string>;
    /** color theme of the adapter - the color of an item without own color */
    colorTheme: ColorThemenInterface;
}

export class ScreensaverEditor extends React.Component<ScreensaverEditorProps, ScreensaverEditorState> {
    constructor(props: ScreensaverEditorProps) {
        super(props);
        this.state = {
            dialog: null,
            draftIcon: null,
            draftEntry: null,
            draftTimerPatterns: null,
            timerItemChannels: {},
            editing: null,
            editingWeather: null,
            dragSource: null,
            dragOverKey: null,
            windows: {},
            objectNames: {},
            colorTheme: Color.defaultTheme,
        };
    }

    /** object ids whose name was asked for already (loaded or failed) */
    private requestedNames = new Set<string>();
    private unmounted = false;

    /** loads common.name of the objects of the items that are not asked for yet (labels of the places) */
    private loadObjectNames(): void {
        const socket = this.props.oContext?.socket;
        if (!socket?.getObject) {
            return;
        }
        const lang: string = socket.systemLang ?? this.props.oContext?.systemLang ?? 'en';
        for (const id of screensaverEntryObjectIds(this.props.entry)) {
            if (this.requestedNames.has(id)) {
                continue;
            }
            this.requestedNames.add(id);
            Promise.resolve(socket.getObject(id))
                .then((obj: ioBroker.Object | null | undefined) => {
                    const name = commonNameText(obj?.common?.name, lang);
                    if (name && !this.unmounted) {
                        this.setState(prev => ({ objectNames: { ...prev.objectNames, [id]: name } }));
                    }
                })
                .catch(() => {
                    // no object / no rights: the label keeps the last part of the id
                });
        }
    }

    componentDidMount(): void {
        this.loadObjectNames();
        void this.loadColorTheme();
        this.showHighlightedItem();
    }

    /**
     * Deep link of the objects tab: shows the window of the area with the marked item and scrolls to it - the item
     * dialog stays closed.
     */
    private showHighlightedItem(): void {
        const target = this.highlightRef();
        if (!target) {
            return;
        }
        const scroll = (): void => {
            const el = document.querySelector(`[data-ss="${CSS.escape(this.slotKey(target))}"]`);
            scrollDeepLinkTarget(el instanceof HTMLElement ? el : null);
        };
        const area = target.area;
        const limit = this.limit(area);
        if (!isListArea(area) || limit <= 0) {
            scroll();
            return;
        }
        const win = Math.floor(target.index / limit);
        this.setState(prev => ({ windows: { ...prev.windows, [area]: win } }), scroll);
    }

    /**
     * The place of {@link ScreensaverEditorProps.highlight} - a weather item is looked up in the bottom list.
     *
     * @returns the place, null without a highlight or for a weather item that is not in the list
     */
    private highlightRef(): SlotRef | null {
        const target = this.props.highlight;
        if (!target) {
            return null;
        }
        if ('weather' in target) {
            const index = (this.props.entry.bottom ?? []).findIndex(
                it => screensaverWeatherKeyOf(it) === target.weather,
            );
            return index < 0 ? null : { area: 'bottom', index };
        }
        return target;
    }

    /**
     * @param ref a place
     * @returns true for the place of {@link ScreensaverEditorProps.highlight}
     */
    private isHighlighted(ref: SlotRef): boolean {
        const target = this.highlightRef();
        return !!target && target.area === ref.area && target.index === ref.index;
    }

    private async loadColorTheme(): Promise<void> {
        const { oContext } = this.props;
        const colorTheme = await loadAdapterColorTheme(oContext?.socket, oContext?.adapterName, oContext?.instance);
        if (!this.unmounted) {
            this.setState({ colorTheme });
        }
    }

    componentDidUpdate(prevProps: ScreensaverEditorProps): void {
        if (prevProps.entry !== this.props.entry) {
            this.loadObjectNames();
        }
        // another entry, version or first panel (model): start with the first window again - a window
        // beyond the items is clamped anyway (windowOf)
        const prev = prevProps.entry;
        const cur = this.props.entry;
        if (
            (prev.name !== cur.name || prev.mode !== cur.mode || prev.panels?.[0] !== cur.panels?.[0]) &&
            Object.keys(this.state.windows).length
        ) {
            this.setState({ windows: {} });
        }
        if (prevProps.highlight !== this.props.highlight || prev.name !== cur.name) {
            this.showHighlightedItem();
        }
    }

    componentWillUnmount(): void {
        this.unmounted = true;
        document.removeEventListener('mousemove', this.clearStaleDrag);
    }

    private getText(key: string): string {
        return this.props.getText(key);
    }

    private notifyRef = React.createRef<ScreensaverNotifyListDialog>();

    // ---------- panels and model ----------

    /** configured panels with a topic */
    private panels(): AdminPanelConfig[] {
        return (this.props.panels ?? []).filter(p => !!p.topic);
    }

    private panelOf(topic: string): AdminPanelConfig | undefined {
        return this.panels().find(p => p.topic === topic);
    }

    private panelLabel(topic: string): string {
        const p = this.panelOf(topic);
        return p?.name || topic;
    }

    private modelOf(panel: AdminPanelConfig | undefined): ScreensaverPanelModel {
        const m = panel?.model;
        return isPanelModel(m) ? m : 'eu';
    }

    /** model the places are drawn for: the first assigned panel */
    private model(): ScreensaverPanelModel {
        const first = (this.props.entry.panels ?? []).map(t => this.panelOf(t)).find(p => !!p);
        return this.modelOf(first);
    }

    /** at least one assigned panel exists in the configuration - the mock is drawn only then */
    private hasPanel(): boolean {
        return (this.props.entry.panels ?? []).some(t => !!this.panelOf(t));
    }

    /** models of the assigned panels when they differ */
    private mixedModels(): string[] {
        const models = new Set((this.props.entry.panels ?? []).map(t => this.modelOf(this.panelOf(t))));
        return models.size > 1 ? [...models] : [];
    }

    /** topics of this entry that another entry uses as well, with the name of that entry */
    private duplicates(): { topic: string; other: string }[] {
        const out: { topic: string; other: string }[] = [];
        for (const topic of this.props.entry.panels ?? []) {
            const other = this.props.entries.find(
                e => e.name !== this.props.entry.name && (e.panels ?? []).includes(topic),
            );
            if (other) {
                out.push({ topic, other: other.name });
            }
        }
        return out;
    }

    // ---------- items ----------

    /** the version the first assigned panel shows - a knob always shows `tiles`, whatever is chosen */
    private shownMode(): ScreensaverMode {
        return isKnobModel(this.model()) ? 'tiles' : this.props.entry.mode;
    }

    /** panels assigned to this screensaver: only knobs, some knobs or none */
    private knobs(): 'all' | 'some' | 'none' {
        const models = (this.props.entry.panels ?? [])
            .filter(t => !!this.panelOf(t))
            .map(t => this.modelOf(this.panelOf(t)));
        if (!models.some(isKnobModel)) {
            return 'none';
        }
        return models.every(isKnobModel) ? 'all' : 'some';
    }

    /** panels of this screensaver that show it as analog clock: all of them, some or none */
    private analog(): 'all' | 'some' | 'none' {
        const assigned: AdminPanelConfig[] = [];
        for (const topic of this.props.entry.panels ?? []) {
            const panel = this.panelOf(topic);
            if (panel) {
                assigned.push(panel);
            }
        }
        return analogClockPanels(assigned);
    }

    /** layout of the shown version for the model of the first assigned panel */
    private layout(): Layout {
        return layoutOf(this.shownMode(), this.model());
    }

    private limit(area: ScreensaverArea): number {
        return screensaverMaxEntries(this.shownMode(), area, this.model());
    }

    /**
     * Length of a list area: its stored places (the weather items of bottom are places of the list as well).
     *
     * @param area list area
     */
    private shownLength(area: ListArea): number {
        return (this.props.entry[area] ?? []).length;
    }

    /**
     * Number of windows of a list area: `limit` places each, one more while every place of the last
     * window is taken (room to add an item). Areas without places and single-item areas have one.
     *
     * @param area area
     */
    private windowCount(area: ScreensaverArea): number {
        const limit = this.limit(area);
        if (!isListArea(area) || limit <= 0) {
            return 1;
        }
        const len = this.shownLength(area);
        let count = Math.max(1, Math.ceil(len / limit));
        if (len > 0 && len % limit === 0) {
            let full = true;
            for (let v = len - limit; v < len && full; v++) {
                full = !!this.item({ area, index: v });
            }
            if (full) {
                count++;
            }
        }
        return count;
    }

    /**
     * Shown window of an area, clamped to the windows there are (version, model or items changed).
     *
     * @param area area
     */
    private windowOf(area: ScreensaverArea): number {
        if (!isListArea(area)) {
            return 0;
        }
        const win = this.state.windows[area] ?? 0;
        return Math.min(Math.max(win, 0), this.windowCount(area) - 1);
    }

    private setWindow(area: ListArea, win: number): void {
        this.setState(prev => ({ windows: { ...prev.windows, [area]: win } }));
    }

    /**
     * Stored items of a list area, gaps not counted.
     *
     * @param area area
     */
    private ownCount(area: ListArea): number {
        return (this.props.entry[area] ?? []).filter(it => !!it).length;
    }

    private item(ref: SlotRef): ScreensaverItemConfig | undefined {
        const { entry } = this.props;
        if (ref.area === 'favorit') {
            return ref.index === 0 ? (entry.favorit ?? undefined) : undefined;
        }
        if (ref.area === 'mainIcon') {
            return ref.index === 0 ? (entry.mainIcon ?? undefined) : undefined;
        }
        return entry[ref.area]?.[ref.index] ?? undefined;
    }

    /**
     * entry with one place changed; trailing empty places are dropped (they carry no position)
     *
     * @param ref place
     * @param item new item, undefined = empty
     * @param base entry to start from
     */
    private withItem(
        ref: SlotRef,
        item: ScreensaverItemConfig | undefined,
        base: ScreensaverEntry = this.props.entry,
    ): ScreensaverEntry {
        if (ref.area === 'favorit') {
            const out = { ...base };
            if (item) {
                out.favorit = item;
            } else {
                delete out.favorit;
            }
            return out;
        }
        if (ref.area === 'mainIcon') {
            const out = { ...base };
            if (item) {
                out.mainIcon = item;
            } else {
                delete out.mainIcon;
            }
            return out;
        }
        const list = [...(base[ref.area] ?? [])];
        while (list.length <= ref.index) {
            list.push(undefined);
        }
        list[ref.index] = item;
        while (list.length && !list[list.length - 1]) {
            list.pop();
        }
        return { ...base, [ref.area]: list };
    }

    private openItem(ref: SlotRef): void {
        // a weather item has its own small dialog: name and delete
        if (screensaverWeatherKeyOf(this.item(ref))) {
            this.setState({ editingWeather: ref });
            return;
        }
        this.setState({ editing: ref });
    }

    private handleItemSave = (config: ScreensaverItemConfig): void => {
        const { editing } = this.state;
        if (!editing) {
            return;
        }
        this.setState({ editing: null });
        this.props.onEntryChange(this.withItem(editing, config));
    };

    private deleteItem(ref: SlotRef): void {
        if (this.state.editing && this.slotKey(this.state.editing) === this.slotKey(ref)) {
            this.setState({ editing: null });
        }
        if (this.state.editingWeather && this.slotKey(this.state.editingWeather) === this.slotKey(ref)) {
            this.setState({ editingWeather: null });
        }
        this.props.onEntryChange(this.withItem(ref, undefined));
    }

    // ---------- drag & drop ----------

    private slotKey(ref: SlotRef): string {
        return `${ref.area}:${ref.index}`;
    }

    private onDragStart(ref: SlotRef, e: React.DragEvent): void {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.slotKey(ref));
        this.setState({ dragSource: ref });
        // paging while dragging unmounts the source place - its dragend may never arrive; the browser
        // sends no mousemove during a drag, the first one afterwards clears the stale source
        document.addEventListener('mousemove', this.clearStaleDrag);
    }

    private clearStaleDrag = (): void => {
        document.removeEventListener('mousemove', this.clearStaleDrag);
        if (this.state.dragSource || this.state.dragOverKey) {
            this.setState({ dragOverKey: null, dragSource: null });
        }
    };

    /**
     * Whether a drop of the dragged place on `target` is allowed: a weather item only stands in bottom, so it does
     * not move into another area (neither the dragged one nor the one it changes places with).
     *
     * @param src dragged place
     * @param target place dropped on
     */
    private canDrop(src: SlotRef | null, target: SlotRef): boolean {
        if (!src) {
            return true;
        }
        const leaves = (from: SlotRef, to: SlotRef): boolean =>
            to.area !== 'bottom' && !!screensaverWeatherKeyOf(this.item(from));
        return !leaves(src, target) && !leaves(target, src);
    }

    private onDragOver(ref: SlotRef, e: React.DragEvent): void {
        if (!this.canDrop(this.state.dragSource, ref)) {
            e.dataTransfer.dropEffect = 'none';
            return;
        }
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const key = this.slotKey(ref);
        if (this.state.dragOverKey !== key) {
            this.setState({ dragOverKey: key });
        }
    }

    private onDragLeave = (): void => {
        this.setState({ dragOverKey: null });
    };

    private onDragEnd = (): void => {
        document.removeEventListener('mousemove', this.clearStaleDrag);
        this.setState({ dragOverKey: null, dragSource: null });
    };

    /**
     * drop on a place: source and target change places (also across areas)
     *
     * @param target place dropped on
     * @param e event
     */
    private onDrop(target: SlotRef, e: React.DragEvent): void {
        e.preventDefault();
        const src = this.state.dragSource ?? parseSlotKey(e.dataTransfer.getData('text/plain'));
        this.onDragEnd();
        if (!src || this.slotKey(src) === this.slotKey(target) || !this.canDrop(src, target)) {
            return;
        }
        const a = this.item(src);
        const b = this.item(target);
        let out = this.withItem(src, b);
        out = this.withItem(target, a, out);
        this.props.onEntryChange(out);
    }

    // ---------- dialogs ----------

    private openDialog(kind: DialogKind): void {
        const { entry } = this.props;
        if (kind === 'mricon1' || kind === 'mricon2') {
            const field = kind === 'mricon1' ? 'mrIcon1' : 'mrIcon2';
            this.setState({ dialog: kind, draftIcon: { ...(entry[field] ?? {}) }, draftEntry: null });
            return;
        }
        if (kind === 'time') {
            void this.loadTimerItemKinds();
        }
        this.setState({
            dialog: kind,
            draftIcon: null,
            draftEntry: {
                clockFormat: entry.clockFormat,
                clockTimer: entry.clockTimer,
                weekdayFormat: entry.weekdayFormat,
                monthFormat: entry.monthFormat,
                yearFormat: entry.yearFormat,
                rotationTime: entry.rotationTime,
                screensaverSwipe: entry.screensaverSwipe,
            },
        });
    }

    private closeDialog = (): void => {
        this.setState({ dialog: null, draftIcon: null, draftEntry: null, draftTimerPatterns: null });
    };

    private applyDialog = (): void => {
        const { dialog, draftIcon, draftEntry } = this.state;
        const { entry } = this.props;
        if (!dialog) {
            return;
        }
        if (dialog === 'mricon1' || dialog === 'mricon2') {
            const field = dialog === 'mricon1' ? 'mrIcon1' : 'mrIcon2';
            const out = { ...entry };
            const icon = draftIcon ?? {};
            // an icon without state is not used - stored as absent
            if (icon.entity?.trim()) {
                out[field] = icon;
            } else {
                delete out[field];
            }
            this.props.onEntryChange(out);
        } else if (draftEntry) {
            const out: ScreensaverEntry = { ...entry, ...draftEntry };
            // undefined = global setting / adapter default: do not store the key
            for (const k of ['clockFormat', 'clockTimer', 'weekdayFormat', 'monthFormat', 'yearFormat'] as const) {
                if (out[k] === undefined) {
                    delete out[k];
                }
            }
            this.props.onEntryChange(out);
        }
        this.closeDialog();
    };

    private setIcon<K extends keyof ScreensaverMrIconConfig>(field: K, value: ScreensaverMrIconConfig[K]): void {
        if (!this.state.draftIcon) {
            return;
        }
        this.setState({ draftIcon: { ...this.state.draftIcon, [field]: value } });
    }

    private setEntryDraft<K extends keyof ScreensaverEntry>(field: K, value: ScreensaverEntry[K]): void {
        if (!this.state.draftEntry) {
            return;
        }
        this.setState({ draftEntry: { ...this.state.draftEntry, [field]: value } });
    }

    /**
     * Intl options the adapter builds for the date line (config-manager getScreensaverConfig),
     * entry fields first, global settings otherwise
     *
     * @param d entry fields (draft)
     */
    private dateOptions(d: Partial<ScreensaverEntry>): Intl.DateTimeFormatOptions {
        const g = this.props.globalFormats ?? {};
        const month = d.monthFormat ?? (g.monthFormat === 0 ? 'long' : g.monthFormat === 1 ? 'short' : '2-digit');
        return {
            weekday: d.weekdayFormat ?? (g.weekdayFormat ? 'long' : 'short'),
            month,
            year: d.yearFormat ?? (g.yearFormat ? 'numeric' : '2-digit'),
            day: 'numeric',
        };
    }

    private datePreview(d: Partial<ScreensaverEntry>): string {
        try {
            const lang = this.props.oContext?.socket?.systemLang ?? this.props.oContext?.systemLang ?? 'de';
            return new Date().toLocaleDateString(lang, this.dateOptions(d));
        } catch {
            return '';
        }
    }

    private timePreview(clock: ScreensaverEntry['clockFormat']): string {
        const now = new Date();
        const h = now.getHours();
        const m = String(now.getMinutes()).padStart(2, '0');
        if (clock === '12h') {
            return `${h % 12 || 12}:${m}`;
        }
        return `${String(h).padStart(2, '0')}:${m}`;
    }

    // ---------- dialog fields ----------

    private renderStateField(field: 'entity' | 'value', labelKey: string): React.JSX.Element {
        const { oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        return (
            <Box sx={{ mb: 2 }}>
                <EntitySelector
                    label={this.getText(labelKey)}
                    value={this.state.draftIcon?.[field] ?? ''}
                    onChange={(v: string) => this.setIcon(field, v)}
                    socket={oContext.socket}
                    theme={theme}
                    themeType={themeType}
                    dialogName={`selectScreensaverMrIcon_${field}`}
                    filterFunc={isState}
                />
            </Box>
        );
    }

    /**
     * the timer of the time dialog as it is being edited
     *
     * @returns the timer, an empty one when none is stored
     */
    private draftTimer(): ScreensaverClockTimer {
        return this.state.draftEntry?.clockTimer ?? { enabled: false, activeState: '', dataState: '' };
    }

    private setTimer(change: Partial<ScreensaverClockTimer>): void {
        const out: ScreensaverClockTimer = { ...this.draftTimer(), ...change };
        // nothing entered: not stored at all
        const empty =
            !out.enabled &&
            !out.activeState &&
            !out.dataState &&
            !clockTimerUsesSlots(out) &&
            clockTimerSource(out) === 'states';
        this.setEntryDraft('clockTimer', empty ? undefined : out);
    }

    /**
     * The objects of a channel decide whether its item is a countdown.
     */
    private async loadTimerItemKinds(): Promise<void> {
        const socket = this.props.oContext?.socket;
        if (!socket) {
            return;
        }
        const lang: string = socket.systemLang ?? this.props.oContext?.systemLang ?? 'en';
        const channels = await loadClockTimerChannels(
            this.props.pageEntries ?? [],
            (id: string): Promise<ioBroker.Object | null | undefined> => socket.getObject(id),
            lang,
        );
        if (!this.unmounted) {
            this.setState({ timerItemChannels: channels });
        }
    }

    private renderTimerItemField(): React.JSX.Element {
        const itemId = this.draftTimer().itemId ?? '';
        const { items, waiting } = clockTimerItemChoice(
            this.props.pageEntries ?? [],
            this.props.entry.panels ?? [],
            this.state.timerItemChannels,
        );
        const known = !itemId || items.some(c => c.itemId === itemId);
        return (
            <Box sx={{ mb: 1 }}>
                {items.length > 0 && (
                    <TextField
                        select
                        fullWidth
                        variant="standard"
                        label={this.getText('screensaver_timer_item')}
                        value={known ? itemId : ''}
                        onChange={e => this.setTimer({ itemId: e.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }}
                    >
                        {items.map(c => (
                            <MenuItem
                                key={c.itemId}
                                value={c.itemId}
                            >
                                {c.label}
                            </MenuItem>
                        ))}
                    </TextField>
                )}
                {items.length === 0 && waiting === 0 && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_timer_itemNone')}
                    </Alert>
                )}
                {waiting > 0 && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_timer_itemWaiting')}
                    </Alert>
                )}
                {!known && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_timer_itemMissing')}
                    </Alert>
                )}
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1, whiteSpace: 'pre-line' }}
                >
                    {this.getText('screensaver_timer_itemHint')}
                </Typography>
            </Box>
        );
    }

    /** source Alexa timer: instance and Echo device */
    private renderTimerAlexaField(): React.JSX.Element {
        const alexa = this.draftTimer().alexa ?? { instance: '', serial: '' };
        return (
            <Box sx={{ mb: 1 }}>
                <AlexaTimerSelect
                    socket={this.props.oContext?.socket}
                    value={alexa}
                    onChange={value => this.setTimer({ alexa: value })}
                    stacked
                />
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1, whiteSpace: 'pre-line' }}
                >
                    {this.getText('screensaver_timer_alexaHint')}
                </Typography>
            </Box>
        );
    }

    private renderTimerStateField(field: 'activeState' | 'dataState', labelKey: string): React.JSX.Element {
        const { oContext, theme } = this.props;
        const themeType = oContext?.themeType ?? (theme?.palette?.mode || 'light');
        return (
            <Box sx={{ mb: 2 }}>
                <EntitySelector
                    label={this.getText(labelKey)}
                    value={this.draftTimer()[field]}
                    onChange={(v: string) => this.setTimer({ [field]: v })}
                    socket={oContext.socket}
                    theme={theme}
                    themeType={themeType}
                    dialogName={`selectScreensaverTimer_${field}`}
                    filterFunc={isState}
                />
            </Box>
        );
    }

    private renderTimerSection(): React.JSX.Element {
        const timer = this.draftTimer();
        const slots = clockTimerUsesSlots(timer);
        const source = clockTimerSource(timer);
        const fromItem = source === 'item';
        const fromStates = source === 'states';
        return (
            <Box
                sx={{ mt: 2 }}
                data-ss="clock-timer"
            >
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={timer.enabled}
                            onChange={e => this.setTimer({ enabled: e.target.checked })}
                        />
                    }
                    label={
                        <span>
                            {this.getText('screensaver_timer_show')}
                            <DocHelp topic="screensaver.timer" />
                        </span>
                    }
                />
                {timer.enabled && (
                    <Box sx={{ mt: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'flex-end', mb: 1 }}>
                            <TextField
                                select
                                fullWidth
                                variant="standard"
                                sx={{ flex: 1 }}
                                label={this.getText('screensaver_timer_source')}
                                value={source}
                                onChange={e => {
                                    const next = e.target.value;
                                    this.setTimer({
                                        itemId: next === 'item' ? '' : undefined,
                                        alexa: next === 'alexa' ? { instance: '', serial: '' } : undefined,
                                    });
                                }}
                                slotProps={{ inputLabel: { shrink: true } }}
                            >
                                <MenuItem value="states">{this.getText('screensaver_timer_source_states')}</MenuItem>
                                <MenuItem value="item">{this.getText('screensaver_timer_source_item')}</MenuItem>
                                <MenuItem value="alexa">{this.getText('screensaver_timer_source_alexa')}</MenuItem>
                            </TextField>
                            <DocHelp
                                topic={
                                    fromItem
                                        ? 'screensaver.timerItem'
                                        : source === 'alexa'
                                          ? 'screensaver.timerAlexa'
                                          : 'screensaver.timerStates'
                                }
                            />
                        </Box>
                        {fromItem && this.renderTimerItemField()}
                        {source === 'alexa' && this.renderTimerAlexaField()}
                        {fromStates && this.renderTimerStateField('activeState', 'screensaver_timer_activeState')}
                        {fromStates && this.renderTimerStateField('dataState', 'screensaver_timer_dataState')}
                        {fromStates && (
                            <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', mb: 1, whiteSpace: 'pre-line' }}
                            >
                                {this.getText('screensaver_timer_hint')}
                            </Typography>
                        )}
                        {fromStates && slots && (
                            <Alert
                                severity="info"
                                sx={{ mb: 1 }}
                            >
                                {this.getText('screensaver_timer_slotsActive')}
                            </Alert>
                        )}
                        {!isClockTimerComplete(timer) && (
                            <Alert
                                severity="warning"
                                sx={{ mb: 1 }}
                            >
                                {this.getText(
                                    source === 'alexa'
                                        ? 'screensaver_timer_alexaIncomplete'
                                        : 'screensaver_timer_incomplete',
                                )}
                            </Alert>
                        )}
                        {fromStates && (
                            <Button
                                size="small"
                                onClick={() =>
                                    this.setState({
                                        draftTimerPatterns: {
                                            active: timer.activePattern ?? '',
                                            data: timer.dataPattern ?? '',
                                        },
                                    })
                                }
                            >
                                {this.getText('screensaver_timer_advanced')}
                            </Button>
                        )}
                    </Box>
                )}
            </Box>
        );
    }

    /**
     * @returns the error of the patterns in the sub dialog, '' when they can be taken; both empty = no slots
     */
    private timerPatternError(): string {
        const draft = this.state.draftTimerPatterns;
        if (!draft || (!draft.active.trim() && !draft.data.trim())) {
            return '';
        }
        const check = checkClockTimerPatterns(draft.active, draft.data);
        return check === 'ok' ? '' : this.getText(`screensaver_timer_pattern_${check}`);
    }

    private applyTimerPatterns = (): void => {
        const draft = this.state.draftTimerPatterns;
        if (!draft || this.timerPatternError()) {
            return;
        }
        const { activePattern: _a, dataPattern: _d, ...rest } = this.draftTimer();
        const active = draft.active.trim();
        const data = draft.data.trim();
        const out: ScreensaverClockTimer = active ? { ...rest, activePattern: active, dataPattern: data } : rest;
        this.setEntryDraft('clockTimer', out);
        this.setState({ draftTimerPatterns: null });
    };

    private renderTimerPatternDialog(): React.JSX.Element | null {
        const draft = this.state.draftTimerPatterns;
        if (!draft) {
            return null;
        }
        const error = this.timerPatternError();
        return (
            <Dialog
                open
                onClose={() => this.setState({ draftTimerPatterns: null })}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {this.getText('screensaver_timer_slotsTitle')}
                    <DocHelp topic="screensaver.timerStates" />
                </DialogTitle>
                <DialogContent dividers>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mb: 2 }}
                    >
                        {this.getText('screensaver_timer_slotsHint')}
                    </Typography>
                    <TextField
                        fullWidth
                        variant="standard"
                        autoComplete="off"
                        sx={{ mb: 2 }}
                        label={this.getText('screensaver_timer_activePattern')}
                        placeholder="path.*.aktiv"
                        value={draft.active}
                        onChange={e => this.setState({ draftTimerPatterns: { ...draft, active: e.target.value } })}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                        fullWidth
                        variant="standard"
                        autoComplete="off"
                        sx={{ mb: 2 }}
                        label={this.getText('screensaver_timer_dataPattern')}
                        placeholder="path.*.targetTs"
                        value={draft.data}
                        onChange={e => this.setState({ draftTimerPatterns: { ...draft, data: e.target.value } })}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                    {!!error && <Alert severity="error">{error}</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => this.setState({ draftTimerPatterns: null })}>
                        {this.getText('Cancel1')}
                    </Button>
                    <Button
                        variant="contained"
                        disabled={!!error}
                        onClick={this.applyTimerPatterns}
                    >
                        {this.getText('screensaver_apply')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    private renderIconField(field: 'iconOn' | 'iconOff', labelKey: string): React.JSX.Element {
        const { oContext, themeName, theme } = this.props;
        const value = this.state.draftIcon?.[field] ?? '';
        return (
            <Box sx={{ mb: 2, pt: 1 }}>
                <IconSelect
                    oContext={oContext}
                    alive={true}
                    changed={false}
                    themeName={themeName}
                    common={EMPTY_COMMON}
                    attr={field}
                    data={{ [field]: value }}
                    originalData={{ [field]: value }}
                    onError={() => {}}
                    schema={{ type: 'custom', name: 'IconSelect', url: '', label: this.getText(labelKey), i18n: false }}
                    custom
                    onChange={(attrOrData, val, cb): void => {
                        let icon = '';
                        if (typeof attrOrData === 'object') {
                            icon = (attrOrData as Record<string, string>)[field] ?? '';
                        } else if (typeof val === 'string') {
                            icon = val;
                        }
                        this.setIcon(field, icon);
                        if (cb) {
                            cb();
                        }
                    }}
                    theme={theme}
                    allowStateId
                />
            </Box>
        );
    }

    private renderColorField(field: 'onColor' | 'offColor', labelKey: string, defaultColor: string): React.JSX.Element {
        const value = this.state.draftIcon?.[field];
        return (
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, mb: 2 }}>
                <TextField
                    variant="standard"
                    type="color"
                    label={this.getText(labelKey)}
                    value={value || defaultColor}
                    onChange={e => this.setIcon(field, e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ width: 160 }}
                />
                <Tooltip title={this.getText('screensaver_resetDefault')}>
                    <span>
                        <IconButton
                            size="small"
                            disabled={!value}
                            onClick={() => this.setIcon(field, undefined)}
                        >
                            <ClearIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>
                <Typography
                    variant="caption"
                    color="text.secondary"
                >
                    {value ? value : this.getText('screensaver_defaultIs').replace('%s', defaultColor)}
                </Typography>
            </Box>
        );
    }

    private renderFormatSelect<K extends 'weekdayFormat' | 'monthFormat' | 'yearFormat'>(
        field: K,
        labelKey: string,
        options: { value: NonNullable<ScreensaverEntry[K]>; key: string }[],
    ): React.JSX.Element {
        const value = this.state.draftEntry?.[field] ?? '';
        return (
            <FormControl
                variant="standard"
                sx={{ minWidth: 200, mr: 2, mb: 2 }}
            >
                <InputLabel shrink>{this.getText(labelKey)}</InputLabel>
                <Select
                    value={value}
                    displayEmpty
                    onChange={e => {
                        const v = String(e.target.value);
                        this.setEntryDraft(field, (v === '' ? undefined : v) as ScreensaverEntry[K]);
                    }}
                >
                    <MenuItem value="">{this.getText('screensaver_date_global')}</MenuItem>
                    {options.map(o => (
                        <MenuItem
                            key={String(o.value)}
                            value={String(o.value)}
                        >
                            {this.getText(o.key)}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        );
    }

    private renderDialog(): React.JSX.Element | null {
        const { dialog, draftIcon, draftEntry } = this.state;
        if (!dialog) {
            return null;
        }
        const titles: Record<DialogKind, string> = {
            mricon1: this.getText('screensaver_mricon').replace('%s', '1'),
            mricon2: this.getText('screensaver_mricon').replace('%s', '2'),
            time: this.getText('screensaver_time'),
            date: this.getText('screensaver_date'),
            options: this.getText('screensaver_options'),
        };
        const topics: Record<DialogKind, DocTopicKey> = {
            mricon1: 'screensaver.statusIcons',
            mricon2: 'screensaver.statusIcons',
            time: 'screensaver.timeDate',
            date: 'screensaver.date',
            options: 'screensaver.options',
        };
        let content: React.JSX.Element | null = null;
        if ((dialog === 'mricon1' || dialog === 'mricon2') && draftIcon) {
            content = (
                <Box>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mb: 2 }}
                    >
                        {this.getText('screensaver_mricon_dialogHint')}
                    </Typography>
                    {this.renderStateField('entity', 'screensaver_mricon_entity')}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                        <Box sx={{ flex: 1, minWidth: 220 }}>
                            {this.renderIconField('iconOn', 'screensaver_mricon_iconOn')}
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 220 }}>
                            {this.renderIconField('iconOff', 'screensaver_mricon_iconOff')}
                        </Box>
                    </Box>
                    {this.renderColorField('onColor', 'screensaver_mricon_onColor', MR_ICON_DEFAULT_ON)}
                    {this.renderColorField('offColor', 'screensaver_mricon_offColor', MR_ICON_DEFAULT_OFF)}
                    {this.renderStateField('value', 'screensaver_mricon_value')}
                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <TextField
                            variant="standard"
                            type="number"
                            label={this.getText('screensaver_mricon_decimals')}
                            value={draftIcon.valueDecimals ?? ''}
                            onChange={e => {
                                const n = parseInt(e.target.value, 10);
                                this.setIcon('valueDecimals', Number.isFinite(n) ? n : undefined);
                            }}
                            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, max: 5 } }}
                            sx={{ width: 140 }}
                        />
                        <TextField
                            variant="standard"
                            type="text"
                            autoComplete="off"
                            label={this.getText('screensaver_mricon_unit')}
                            value={draftIcon.valueUnit ?? ''}
                            onChange={e => this.setIcon('valueUnit', e.target.value)}
                            slotProps={{ inputLabel: { shrink: true } }}
                            sx={{ width: 140 }}
                        />
                    </Box>
                </Box>
            );
        } else if (dialog === 'time' && draftEntry) {
            const clock = draftEntry.clockFormat ?? '';
            content = (
                <Box>
                    <FormControl component="fieldset">
                        <FormLabel component="legend">{this.getText('screensaver_clock')}</FormLabel>
                        <RadioGroup
                            value={clock}
                            onChange={e =>
                                this.setEntryDraft(
                                    'clockFormat',
                                    (e.target.value || undefined) as ScreensaverEntry['clockFormat'],
                                )
                            }
                        >
                            <FormControlLabel
                                value=""
                                control={<Radio />}
                                label={this.getText('screensaver_clock_default')}
                            />
                            <FormControlLabel
                                value="24h"
                                control={<Radio />}
                                label={this.getText('screensaver_clock_24h')}
                            />
                            <FormControlLabel
                                value="12h"
                                control={<Radio />}
                                label={this.getText('screensaver_clock_12h')}
                            />
                        </RadioGroup>
                    </FormControl>
                    <Typography
                        variant="body2"
                        sx={{ mt: 2 }}
                    >
                        {this.getText('screensaver_preview')}: <b>{this.timePreview(draftEntry.clockFormat)}</b>
                    </Typography>
                    {this.renderTimerSection()}
                    {this.renderTimerPatternDialog()}
                </Box>
            );
        } else if (dialog === 'date' && draftEntry) {
            content = (
                <Box>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mb: 2 }}
                    >
                        {this.getText('screensaver_date_dialogHint')}
                    </Typography>
                    {this.renderFormatSelect('weekdayFormat', 'screensaver_weekday', [
                        { value: 'short', key: 'screensaver_format_short' },
                        { value: 'long', key: 'screensaver_format_long' },
                    ])}
                    {this.renderFormatSelect('monthFormat', 'screensaver_month', [
                        { value: '2-digit', key: 'screensaver_format_2digit' },
                        { value: 'short', key: 'screensaver_format_short' },
                        { value: 'long', key: 'screensaver_format_long' },
                    ])}
                    {this.renderFormatSelect('yearFormat', 'screensaver_year', [
                        { value: '2-digit', key: 'screensaver_format_2digit' },
                        { value: 'numeric', key: 'screensaver_format_numeric' },
                    ])}
                    <Typography variant="body2">
                        {this.getText('screensaver_preview')}: <b>{this.datePreview(draftEntry)}</b>
                    </Typography>
                </Box>
            );
        } else if (dialog === 'options' && draftEntry) {
            content = (
                <Box>
                    <TextField
                        variant="standard"
                        type="number"
                        label={this.getText('screensaver_rotationTime')}
                        value={draftEntry.rotationTime ?? 0}
                        onChange={e => {
                            const n = parseInt(e.target.value, 10);
                            this.setEntryDraft('rotationTime', Number.isFinite(n) && n >= 0 ? n : 0);
                        }}
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0 } }}
                        sx={{ width: 260, mb: 2 }}
                        helperText={this.getText('screensaver_rotationTime_hint')}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={!!draftEntry.screensaverSwipe}
                                onChange={e => this.setEntryDraft('screensaverSwipe', e.target.checked)}
                            />
                        }
                        label={this.getText('screensaver_swipe')}
                        sx={{ display: 'flex' }}
                    />
                </Box>
            );
        }
        return (
            <Dialog
                open
                onClose={this.closeDialog}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
                    {titles[dialog]}
                    <DocHelp topic={topics[dialog]} />
                </DialogTitle>
                <DialogContent dividers>{content}</DialogContent>
                <DialogActions>
                    <Button onClick={this.closeDialog}>{this.getText('Cancel1')}</Button>
                    <Button
                        variant="contained"
                        disabled={!!draftEntry?.clockTimer?.enabled && !isClockTimerComplete(draftEntry.clockTimer)}
                        onClick={this.applyDialog}
                    >
                        {this.getText('screensaver_apply')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    // ---------- the panel ----------

    /**
     * a clickable area of the mock
     *
     * @param key react key
     * @param sx position and look
     * @param tooltipKey i18n key of the tooltip
     * @param kind dialog to open
     * @param children content
     */
    private renderArea(
        key: string,
        sx: Record<string, unknown>,
        tooltipKey: string,
        kind: DialogKind,
        children: React.ReactNode,
    ): React.JSX.Element {
        const enabled = this.props.alive;
        return (
            <Tooltip
                key={key}
                title={enabled ? this.getText(tooltipKey) : ''}
            >
                <Box
                    sx={{
                        position: 'absolute',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.5,
                        borderRadius: 1,
                        cursor: enabled ? 'pointer' : 'default',
                        border: '1px dashed transparent',
                        '&:hover': enabled
                            ? { borderColor: 'rgba(255,255,255,0.5)', backgroundColor: 'rgba(255,255,255,0.06)' }
                            : {},
                        ...sx,
                    }}
                    onClick={enabled ? () => this.openDialog(kind) : undefined}
                    data-ss={key}
                >
                    {children}
                </Box>
            </Tooltip>
        );
    }

    /**
     * icon and text side by side (the panel draws the left rows, the alternate line and a favorit in a
     * wide line that way), otherwise the icon above the text
     *
     * @param area area of the place
     * @param box area box of the layout
     */
    private inlineSlot(area: ScreensaverArea, box: AreaBox): boolean {
        return area === 'left' || area === 'alternate' || (area === 'favorit' && box.direction === 'row');
    }

    /**
     * one place of an area: an item (drag, click = edit, hover = remove) or a free place (click = add)
     *
     * @param ref place
     * @param big favorit place: larger icon
     * @param inline icon and text side by side
     */
    private renderSlot(ref: SlotRef, big: boolean, inline: boolean): React.JSX.Element {
        const { alive } = this.props;
        const { dragOverKey, dragSource } = this.state;
        const key = this.slotKey(ref);
        const item = this.item(ref);
        const over = dragOverKey === key;
        const weatherHere = ref.area === 'favorit' && ref.index === 0 && this.weatherFavorit();
        // without a main icon the knob shows a clock there
        const clockHere = ref.area === 'mainIcon';
        const base = {
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: inline ? ('row' as const) : ('column' as const),
            alignItems: 'center',
            justifyContent: inline ? 'flex-start' : 'center',
            gap: inline ? 1 : 0.25,
            px: inline ? 1 : 0,
            borderRadius: 1,
            fontSize: inline ? 13 : 11,
            color: '#ddd',
            position: 'relative' as const,
            boxSizing: 'border-box' as const,
            overflow: 'hidden',
        };
        if (!item) {
            return (
                <Tooltip
                    key={key}
                    title={
                        alive
                            ? this.getText(
                                  weatherHere
                                      ? 'screensaver_weather_favorit_hint'
                                      : clockHere
                                        ? 'knob_screensaver_mainIconHint'
                                        : 'screensaver_slot_free',
                              )
                            : ''
                    }
                >
                    <Box
                        sx={{
                            ...base,
                            cursor: alive ? 'pointer' : 'default',
                            opacity: over || weatherHere ? 1 : 0.6,
                            border: over
                                ? '2px dashed #4da3ff'
                                : weatherHere
                                  ? '1px solid rgba(138,180,248,0.45)'
                                  : '1px dashed rgba(255,255,255,0.3)',
                            backgroundColor: over ? 'rgba(77,163,255,0.15)' : undefined,
                            transition: 'border-color 0.15s, background-color 0.15s',
                            '&:hover': alive ? { borderColor: '#fff', opacity: 1 } : {},
                            // the current weather of the adapter on the favorit place (deep link)
                            ...(this.isHighlighted(ref) && !over ? DEEP_LINK_OUTLINE_INSIDE : {}),
                        }}
                        onClick={alive ? () => this.openItem(ref) : undefined}
                        onDragOver={alive ? e => this.onDragOver(ref, e) : undefined}
                        onDragLeave={this.onDragLeave}
                        onDrop={alive ? e => this.onDrop(ref, e) : undefined}
                        data-ss={key}
                    >
                        {weatherHere ? (
                            <>
                                {ScreensaverItemDialog.coloredIcon(
                                    iconSrc(WEATHER_ICONS.favorit),
                                    big ? 34 : 22,
                                    WEATHER_COLOR,
                                )}
                                <Box sx={{ fontSize: 11, color: '#bbb' }}>{this.getText('screensaver_weather')}</Box>
                            </>
                        ) : clockHere ? (
                            ScreensaverItemDialog.coloredIcon(iconSrc('clock-outline'), 30, '#888')
                        ) : (
                            <AddIcon sx={{ fontSize: big ? 26 : 18, color: '#888' }} />
                        )}
                    </Box>
                </Tooltip>
            );
        }
        const weatherKey = screensaverWeatherKeyOf(item);
        if (weatherKey) {
            return this.renderWeatherSlot(ref, weatherKey);
        }
        const icon = itemIcon(item);
        const src = iconSrc(icon);
        const { short: label, full: fullLabel } = screensaverItemLabel(
            item,
            this.state.objectNames,
            this.props.getText,
            this.props.templates,
        );
        const dragging = !!dragSource && this.slotKey(dragSource) === key;
        // indicators: the frame tells what a tap does - grey without an action
        const action = ref.area === 'indicator' ? (item.action?.kind ?? 'none') : undefined;
        const text = action
            ? `${this.getText('screensaver_slot_item').replace('%s', fullLabel)} · ${this.getText(`screensaver_item_action_${action}`)}`
            : this.getText('screensaver_slot_item').replace('%s', fullLabel);
        const conditionLines = this.conditionLines(item);
        // the condition is named in the tooltip of the place (the eye has no tooltip of its own)
        const title = conditionLines.length ? (
            <Box>
                <Box>{text}</Box>
                {conditionLines.map((line, i) => (
                    <Box key={i}>{line}</Box>
                ))}
            </Box>
        ) : (
            text
        );
        // inline places: the eye follows the text, keep the corner of the delete button free
        const inlineMarker = inline && conditionLines.length > 0;
        return (
            <Tooltip
                key={key}
                title={title}
            >
                <Box
                    sx={{
                        ...base,
                        ...(inlineMarker ? { pr: '22px' } : {}),
                        border: '2px solid',
                        borderColor: action ? INDICATOR_COLORS[action] : item.colorOn || '#8ab4f8',
                        outline: over ? '2px solid #4da3ff' : 'none',
                        opacity: dragging ? 0.4 : 1,
                        cursor: alive ? (dragging ? 'grabbing' : 'grab') : 'default',
                        transition: 'opacity 0.15s, outline 0.1s',
                        ...(this.isHighlighted(ref) && !over ? DEEP_LINK_OUTLINE_INSIDE : {}),
                        '&:hover .ss-actions': { display: 'flex' },
                    }}
                    onClick={alive ? () => this.openItem(ref) : undefined}
                    draggable={alive}
                    onDragStart={alive ? e => this.onDragStart(ref, e) : undefined}
                    onDragEnd={this.onDragEnd}
                    onDragOver={alive ? e => this.onDragOver(ref, e) : undefined}
                    onDragLeave={this.onDragLeave}
                    onDrop={alive ? e => this.onDrop(ref, e) : undefined}
                    data-ss={key}
                >
                    {src ? (
                        ScreensaverItemDialog.coloredIcon(
                            src,
                            big ? 34 : 22,
                            item.colorOn || rgbToHex(this.state.colorTheme.on),
                        )
                    ) : (
                        <Typography sx={{ fontSize: 10, color: '#bbb' }}>{icon || '·'}</Typography>
                    )}
                    <Box
                        sx={{
                            px: 0.5,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {label}
                    </Box>
                    {conditionLines.length > 0 && this.renderConditionMarker(key, inline)}
                    <Box
                        className="ss-actions"
                        sx={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            display: 'none',
                            backgroundColor: 'rgba(0,0,0,0.7)',
                            borderRadius: 1,
                        }}
                    >
                        <Tooltip title={this.getText('screensaver_slot_delete')}>
                            <IconButton
                                size="small"
                                sx={{ color: '#f66', p: 0.25 }}
                                onClick={e => {
                                    e.stopPropagation();
                                    this.deleteItem(ref);
                                }}
                            >
                                <DeleteIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Box>
            </Tooltip>
        );
    }

    /**
     * the condition of an item shown under a condition only (enabled state / visible condition, of the
     * raw data as well) as tooltip lines - empty without a condition
     *
     * @param item item of the place
     */
    private conditionLines(item: ScreensaverItemConfig): string[] {
        const cond = screensaverItemCondition(item);
        const lines: string[] = [];
        if (cond?.enabled) {
            lines.push(this.getText('screensaver_condition_enabled').replace('%s', cond.enabled));
        }
        if (cond?.visibleCondition) {
            lines.push(this.getText('screensaver_condition_visible').replace('%s', cond.visibleCondition));
        }
        return lines;
    }

    /**
     * small eye of a place whose item is shown under a condition only - a plain symbol, the tooltip of the
     * place names the condition. Stacked places: top left corner; inline places (icon and text side by
     * side): at the end of the line behind the text, so it covers neither icon nor text
     *
     * @param key key of the place
     * @param inline icon and text side by side
     */
    private renderConditionMarker(key: string, inline: boolean): React.JSX.Element {
        return (
            <Box
                sx={{
                    ...(inline
                        ? { position: 'relative', flexShrink: 0, alignSelf: 'center', ml: -0.5 }
                        : { position: 'absolute', top: 1, left: 1 }),
                    display: 'flex',
                    p: '1px',
                    borderRadius: '50%',
                    color: '#ffd54f',
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    pointerEvents: 'none',
                }}
                aria-hidden
                data-ss={`${key}-condition`}
            >
                <VisibilityOutlinedIcon sx={{ fontSize: 12 }} />
            </Box>
        );
    }

    /**
     * an item area with its places - a list area (all but favorit) shows one window of `limit` places at
     * a time and arrows next to it to page (like the panel pages through the items)
     *
     * @param area area
     * @param box position and direction
     */
    private renderAreaSlots(area: ScreensaverArea, box: AreaBox): React.JSX.Element | null {
        const count = this.limit(area);
        if (count <= 0) {
            return null;
        }
        const pages = this.windowCount(area);
        const win = this.windowOf(area);
        const offset = win * count;
        const inline = this.inlineSlot(area, box);
        const slots: React.JSX.Element[] = [];
        for (let i = 0; i < count; i++) {
            slots.push(this.renderSlot({ area, index: offset + i }, !isListArea(area), inline));
        }
        if (box.ring && isListArea(area)) {
            return this.renderRing(area, box.ring, slots, win, pages);
        }
        const cells = box.cells;
        const placed = cells
            ? slots.map((slot, i) => (
                  <Box
                      key={`cell-${i}`}
                      sx={{
                          gridRow: cells[i]?.row,
                          gridColumn: cells[i]?.column,
                          display: 'flex',
                          pointerEvents: 'auto',
                          minWidth: 0,
                          minHeight: 0,
                      }}
                  >
                      {slot}
                  </Box>
              ))
            : slots;
        const outer = {
            position: 'absolute' as const,
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
        };
        const pager = isListArea(area);
        const core = (
            <Box
                sx={{
                    // with arrows the places fill the room between them, else the whole box
                    ...(pager ? { flex: 1, minWidth: 0, minHeight: 0 } : outer),
                    display: box.columns ? 'grid' : 'flex',
                    gridTemplateColumns: box.columns ? `repeat(${box.columns}, 1fr)` : undefined,
                    gridAutoRows: box.columns ? '1fr' : undefined,
                    flexDirection: box.direction,
                    gap: 0.5,
                    p: 0.5,
                    boxSizing: 'border-box',
                    borderRadius: 1,
                    border: cells
                        ? undefined
                        : box.emphasized
                          ? '2px solid rgba(255,255,255,0.45)'
                          : '1px solid rgba(255,255,255,0.08)',
                    backgroundColor: box.emphasized ? 'rgba(255,255,255,0.07)' : undefined,
                    // a cells area may lie over another area (web-p advanced: the left column), only its
                    // cells take the mouse; doubled selector beats the `& > *` rule of the pager box
                    ...(cells ? { '&&': { pointerEvents: 'none' } } : {}),
                }}
                data-ss={`area-${area}`}
            >
                {placed}
            </Box>
        );
        return (
            <Tooltip
                key={area}
                title={this.getText(`screensaver_area_${area}`)}
                placement="top"
            >
                {isListArea(area) ? (
                    <Box
                        sx={{
                            ...outer,
                            display: 'flex',
                            flexDirection: box.verticalPager ? 'column' : 'row',
                            alignItems: 'stretch',
                            gap: '2px',
                            ...(cells ? { pointerEvents: 'none', '& > *': { pointerEvents: 'auto' } } : {}),
                        }}
                        data-ss={`area-${area}-pager`}
                    >
                        {this.renderPagerArrow(area, -1, win, pages, !!box.verticalPager)}
                        {core}
                        {this.renderPagerArrow(area, 1, win, pages, !!box.verticalPager)}
                    </Box>
                ) : (
                    core
                )}
            </Tooltip>
        );
    }

    /**
     * a list area on the ring of the knob: every place at its own position, the paging arrows together in a corner beside
     * the round display. Only places and arrows take the mouse, the areas lie over each other.
     *
     * @param area list area
     * @param ring positions of the places and the arrows
     * @param slots places of the shown window
     * @param win shown window
     * @param pages number of windows
     */
    private renderRing(
        area: ListArea,
        ring: NonNullable<AreaBox['ring']>,
        slots: React.JSX.Element[],
        win: number,
        pages: number,
    ): React.JSX.Element {
        // every panel of the screensaver shows the analog clock: the entries stay editable, but nobody sees them
        const unused = this.analog() === 'all';
        const title = this.getText(`screensaver_area_${area}`);
        return (
            <Tooltip
                key={area}
                title={unused ? `${title} – ${this.getText('knob_analog_notShown')}` : title}
                placement="top"
            >
                <Box
                    sx={{ position: 'absolute', ...KNOB_DISPLAY, pointerEvents: 'none' }}
                    data-ss={`area-${area}`}
                    data-knob-unused={unused ? 'analog' : undefined}
                >
                    {slots.map((slot, i) => (
                        <Box
                            key={`place-${i}`}
                            sx={{
                                position: 'absolute',
                                ...ring.places[i],
                                display: 'flex',
                                pointerEvents: 'auto',
                                opacity: unused ? 0.35 : undefined,
                            }}
                        >
                            {slot}
                        </Box>
                    ))}
                    {/* beside the round display, where the page may be light */}
                    <Box
                        sx={{
                            position: 'absolute',
                            ...ring.pager,
                            display: 'flex',
                            pointerEvents: 'auto',
                            borderRadius: 2,
                            backgroundColor: '#222',
                        }}
                        data-ss={`area-${area}-pager`}
                    >
                        {this.renderPagerArrow(area, -1, win, pages, false)}
                        {this.renderPagerArrow(area, 1, win, pages, false)}
                    </Box>
                </Box>
            </Tooltip>
        );
    }

    /** time of the last window change while dragging over an arrow - pages once per pause */
    private lastPagerDrag = 0;

    /**
     * arrow next to the places of a list area: pages one window back or on (disabled at the ends, also
     * while there is one window only); dragging an item over it pages as well (items can be moved
     * between windows)
     *
     * @param area list area
     * @param dir -1 = back, 1 = on
     * @param win shown window
     * @param pages number of windows
     * @param vertical arrows above / below the places
     */
    private renderPagerArrow(
        area: ListArea,
        dir: -1 | 1,
        win: number,
        pages: number,
        vertical: boolean,
    ): React.JSX.Element {
        const target = win + dir;
        const enabled = target >= 0 && target < pages;
        const limit = this.limit(area);
        const onDragOver = (e: React.DragEvent): void => {
            if (!enabled || !this.state.dragSource) {
                return;
            }
            e.preventDefault();
            const now = Date.now();
            if (now - this.lastPagerDrag > 700) {
                this.lastPagerDrag = now;
                this.setWindow(area, target);
            }
        };
        const iconSx = { fontSize: PAGER_ICON };
        return (
            <Box
                sx={{
                    flex: '0 0 auto',
                    ...(vertical ? { height: PAGER_SIZE } : { width: PAGER_SIZE }),
                    display: 'flex',
                    flexDirection: vertical ? 'row' : 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.25,
                }}
                onDragOver={this.props.alive ? onDragOver : undefined}
            >
                <Tooltip
                    title={enabled ? this.getText(dir < 0 ? 'screensaver_page_prev' : 'screensaver_page_next') : ''}
                >
                    <span>
                        <IconButton
                            size="small"
                            disabled={!enabled}
                            sx={{
                                p: '1px',
                                color: '#fff',
                                backgroundColor: 'rgba(255,255,255,0.08)',
                                '&:hover': { backgroundColor: 'rgba(255,255,255,0.22)' },
                                '&.Mui-disabled': { color: 'rgba(255,255,255,0.22)', backgroundColor: 'transparent' },
                            }}
                            onClick={e => {
                                e.stopPropagation();
                                this.setWindow(area, target);
                            }}
                            data-ss={`area-${area}-${dir < 0 ? 'prev' : 'next'}`}
                        >
                            {vertical ? (
                                dir < 0 ? (
                                    <ExpandLessIcon sx={iconSx} />
                                ) : (
                                    <ExpandMoreIcon sx={iconSx} />
                                )
                            ) : dir < 0 ? (
                                <ChevronLeftIcon sx={iconSx} />
                            ) : (
                                <ChevronRightIcon sx={iconSx} />
                            )}
                        </IconButton>
                    </span>
                </Tooltip>
                {dir > 0 && (
                    <Tooltip
                        title={this.getText('screensaver_page_of')
                            .replace('%s', String(win * limit + 1))
                            .replace('%s', String(win * limit + limit))
                            .replace('%s', String(win + 1))
                            .replace('%s', String(pages))}
                    >
                        <Box
                            sx={{ fontSize: 11, lineHeight: 1, color: '#ccc', whiteSpace: 'nowrap' }}
                            data-ss={`area-${area}-page`}
                        >
                            {`${win + 1}/${pages}`}
                        </Box>
                    </Tooltip>
                )}
            </Box>
        );
    }

    private renderMrIcon(which: 'mrIcon1' | 'mrIcon2', pos: Pct): React.JSX.Element {
        const icon = this.props.entry[which];
        const src = iconSrc(icon?.iconOn);
        const used = !!icon?.entity;
        return this.renderArea(
            which,
            { ...pos, color: used ? icon?.onColor || MR_ICON_DEFAULT_ON : '#555' },
            'screensaver_mricon_hint',
            which === 'mrIcon1' ? 'mricon1' : 'mricon2',
            src ? (
                <img
                    src={src}
                    alt=""
                    style={{ width: 22, height: 22, filter: 'invert(1)', opacity: used ? 1 : 0.4 }}
                />
            ) : (
                <Typography sx={{ fontSize: 11, color: used ? '#ddd' : '#666' }}>
                    {used
                        ? icon?.iconOn || '·'
                        : this.getText('screensaver_mricon_short').replace('%s', which === 'mrIcon1' ? '1' : '2')}
                </Typography>
            ),
        );
    }

    // ---------- weather ----------

    /** weather instance that applies: the entry's own value, else the global setting; '' = none */
    private weatherEntity(): string {
        const { entry, globalWeatherEntity } = this.props;
        // scripts write the instance with a trailing dot (`pirate-weather.0.`) - compared without it
        return normalizeWeatherEntity(
            entry.weatherEntity === undefined ? (globalWeatherEntity ?? '') : entry.weatherEntity,
        );
    }

    /** the weather items of the bottom list, in the order of the list */
    private weatherKeys(): ScreensaverWeatherItemKey[] {
        return screensaverBottomWeatherKeys(this.props.entry.bottom);
    }

    /**
     * Whether the weather instance that applies offers a weather item - the panel leaves the others out.
     *
     * @param key weather item
     */
    private weatherAvailable(key: ScreensaverWeatherItemKey): boolean {
        const adapter = screensaverWeatherAdapterOf(this.weatherEntity());
        return !!adapter && screensaverWeatherItemsOfAdapter[adapter].includes(key);
    }

    /**
     * Number of places of an area over all windows (title of the item dialog).
     *
     * @param area area
     */
    private placeCount(area: ScreensaverArea): number {
        return this.limit(area) * this.windowCount(area);
    }

    /** the favorit place shows the current weather: adapter known and no own item */
    private weatherFavorit(): boolean {
        return !!screensaverWeatherAdapterOf(this.weatherEntity()) && !this.props.entry.favorit;
    }

    private weatherLabel(key: ScreensaverWeatherItemKey, short = false): string {
        const { label, day } = screensaverWeatherItemLabel(screensaverWeatherAdapterOf(this.weatherEntity()), key);
        const prefix = short ? 'screensaver_weather_short_' : 'screensaver_weather_';
        const text = this.getText(`${prefix}${label}`);
        return day === undefined ? text : text.replace('%s', String(day));
    }

    private setWeatherEntity(value: string): void {
        const out = { ...this.props.entry };
        if (value === WEATHER_GLOBAL) {
            delete out.weatherEntity;
        } else {
            out.weatherEntity = normalizeWeatherEntity(value);
        }
        this.props.onEntryChange(out);
    }

    /**
     * Checkbox of a weather item: on puts the item on the first empty place of the bottom list (behind the last
     * item when there is none), off removes it wherever it stands.
     *
     * @param key weather item
     * @param on checked
     */
    private toggleWeatherItem(key: ScreensaverWeatherItemKey, on: boolean): void {
        const { entry } = this.props;
        const bottom = on
            ? screensaverPlaceWeatherItems(entry.bottom, [key])
            : screensaverRemoveWeatherItem(entry.bottom, key);
        const open = this.state.editingWeather;
        if (!on && open && screensaverWeatherKeyOf(this.item(open)) === key) {
            this.setState({ editingWeather: null });
        }
        this.props.onEntryChange({ ...entry, bottom });
    }

    /** the weather settings next to the panel: instance and the extra items of the bottom area */
    private renderWeatherBox(): React.JSX.Element {
        const { entry, alive, weatherEntities, globalWeatherEntity = '' } = this.props;
        const own = entry.weatherEntity === undefined ? undefined : normalizeWeatherEntity(entry.weatherEntity);
        const value = own === undefined ? WEATHER_GLOBAL : own;
        const effective = this.weatherEntity();
        const adapter = screensaverWeatherAdapterOf(effective);
        const installed = weatherEntities ?? [];
        const missing = own && !installed.some(e => e.value === own) ? own : '';
        const chosen = this.weatherKeys();
        return (
            <Box
                sx={{ flex: '1 1 260px', minWidth: 240, maxWidth: 380 }}
                data-ss="weather"
            >
                <Typography
                    variant="subtitle1"
                    sx={{ mb: 1 }}
                >
                    {this.getText('screensaver_weather')}
                    <DocHelp topic="screensaver.weather" />
                </Typography>
                <FormControl
                    variant="standard"
                    fullWidth
                    disabled={!alive}
                >
                    <InputLabel shrink>{this.getText('screensaver_weather_entity')}</InputLabel>
                    <Select
                        value={value}
                        displayEmpty
                        onChange={e => this.setWeatherEntity(String(e.target.value))}
                        data-ss="weather-entity"
                    >
                        <MenuItem value={WEATHER_GLOBAL}>
                            {this.getText('screensaver_weather_global').replace(
                                '%s',
                                normalizeWeatherEntity(globalWeatherEntity) ||
                                    this.getText('screensaver_weather_global_none'),
                            )}
                        </MenuItem>
                        <MenuItem value="">{this.getText('screensaver_weather_none')}</MenuItem>
                        {installed.map(e => (
                            <MenuItem
                                key={e.value}
                                value={e.value}
                            >
                                {e.label}
                            </MenuItem>
                        ))}
                        {missing && <MenuItem value={missing}>{missing}</MenuItem>}
                    </Select>
                </FormControl>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1 }}
                >
                    {this.getText('screensaver_weather_hint')}
                </Typography>
                {weatherEntities && installed.length === 0 && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_weather_noInstances')}
                    </Alert>
                )}
                {weatherEntities && missing && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_weather_missing').replace('%s', missing)}
                    </Alert>
                )}
                {effective && !adapter && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_weather_unsupported').replace('%s', effective.split('.')[0])}
                    </Alert>
                )}
                {adapter && (
                    <FormControl
                        component="fieldset"
                        sx={{ mt: 1.5 }}
                        disabled={!alive}
                    >
                        <FormLabel
                            component="legend"
                            sx={{ fontSize: 13 }}
                        >
                            {this.getText('screensaver_weather_items')}
                        </FormLabel>
                        <FormGroup>
                            {screensaverWeatherItemsOfAdapter[adapter].map(key => (
                                <FormControlLabel
                                    key={key}
                                    control={
                                        <Checkbox
                                            size="small"
                                            checked={chosen.includes(key)}
                                            onChange={e => this.toggleWeatherItem(key, e.target.checked)}
                                        />
                                    }
                                    label={this.weatherLabel(key)}
                                    sx={{ my: -0.5 }}
                                    data-ss={`weather-${key}`}
                                />
                            ))}
                        </FormGroup>
                    </FormControl>
                )}
            </Box>
        );
    }

    /**
     * a weather item of the bottom list: moves and is deleted like any item, a click opens its small dialog. One the
     * weather instance does not offer is shown greyed out (the panel leaves it out).
     *
     * @param ref place of the item
     * @param key the weather item
     */
    private renderWeatherSlot(ref: SlotRef, key: ScreensaverWeatherItemKey): React.JSX.Element {
        const { alive } = this.props;
        const { dragOverKey, dragSource } = this.state;
        const slotKey = this.slotKey(ref);
        const over = dragOverKey === slotKey;
        const dragging = !!dragSource && this.slotKey(dragSource) === slotKey;
        const available = this.weatherAvailable(key);
        const src = iconSrc(WEATHER_ICONS[key.startsWith('forecast') ? 'forecastDay' : key]);
        const name = `${this.getText('screensaver_weather')}: ${this.weatherLabel(key)}`;
        return (
            <Tooltip
                key={slotKey}
                title={available ? name : `${name} · ${this.getText('screensaver_weather_unavailable')}`}
            >
                <Box
                    sx={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.25,
                        borderRadius: 1,
                        fontSize: 11,
                        color: '#bbb',
                        position: 'relative',
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                        border: available ? '2px solid rgba(138,180,248,0.6)' : '2px dashed rgba(255,255,255,0.35)',
                        backgroundColor: 'rgba(138,180,248,0.08)',
                        outline: over ? '2px solid #4da3ff' : 'none',
                        opacity: dragging ? 0.4 : available ? 1 : 0.5,
                        cursor: alive ? (dragging ? 'grabbing' : 'grab') : 'default',
                        transition: 'opacity 0.15s, outline 0.1s',
                        ...(this.isHighlighted(ref) && !over ? DEEP_LINK_OUTLINE_INSIDE : {}),
                        '&:hover .ss-actions': { display: 'flex' },
                    }}
                    onClick={alive ? () => this.openItem(ref) : undefined}
                    draggable={alive}
                    onDragStart={alive ? e => this.onDragStart(ref, e) : undefined}
                    onDragEnd={this.onDragEnd}
                    onDragOver={alive ? e => this.onDragOver(ref, e) : undefined}
                    onDragLeave={this.onDragLeave}
                    onDrop={alive ? e => this.onDrop(ref, e) : undefined}
                    data-ss={slotKey}
                    data-weather={key}
                >
                    {src ? ScreensaverItemDialog.coloredIcon(src, 22, WEATHER_COLOR) : null}
                    <Box
                        sx={{
                            px: 0.5,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            textDecoration: available ? undefined : 'line-through',
                        }}
                    >
                        {this.weatherLabel(key, true)}
                    </Box>
                    <Box
                        className="ss-actions"
                        sx={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            display: 'none',
                            backgroundColor: 'rgba(0,0,0,0.7)',
                            borderRadius: 1,
                        }}
                    >
                        <Tooltip title={this.getText('screensaver_slot_delete')}>
                            <IconButton
                                size="small"
                                sx={{ color: '#f66', p: 0.25 }}
                                onClick={e => {
                                    e.stopPropagation();
                                    this.deleteItem(ref);
                                }}
                            >
                                <DeleteIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Box>
            </Tooltip>
        );
    }

    /** the dialog of a weather item: its name, whether the weather instance offers it, and delete */
    private renderWeatherDialog(): React.JSX.Element | null {
        const ref = this.state.editingWeather;
        const key = ref ? screensaverWeatherKeyOf(this.item(ref)) : undefined;
        if (!ref || !key) {
            return null;
        }
        const close = (): void => this.setState({ editingWeather: null });
        return (
            <Dialog
                open
                onClose={close}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>
                    {this.getText('screensaver_weather')}: {this.weatherLabel(key)}
                    <DocHelp topic="screensaver.weather" />
                </DialogTitle>
                <DialogContent>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        {this.getText('screensaver_weather_itemHint')}
                    </Typography>
                    {!this.weatherAvailable(key) && (
                        <Alert
                            severity="warning"
                            sx={{ mt: 1.5 }}
                            data-ss="weather-unavailable"
                        >
                            {this.getText('screensaver_weather_unavailable')}
                        </Alert>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button
                        color="error"
                        startIcon={<DeleteIcon />}
                        onClick={() => this.deleteItem(ref)}
                    >
                        {this.getText('screensaver_slot_delete')}
                    </Button>
                    <Box sx={{ flex: 1 }} />
                    <Button onClick={close}>{this.getText('importClose')}</Button>
                </DialogActions>
            </Dialog>
        );
    }

    /** the weather settings, for a knob with the picture in the middle above them */
    private renderSideColumn(): React.JSX.Element {
        const { entry, alive, oContext, theme } = this.props;
        if (this.knobs() === 'none') {
            return this.renderWeatherBox();
        }
        return (
            <Box sx={{ flex: '1 1 260px', minWidth: 240, maxWidth: 380, display: 'grid', gap: 3 }}>
                <KnobImageSettings
                    // another screensaver starts without the preview and the errors of the one before
                    key={entry.name}
                    value={knobImageOf(entry)}
                    large={knobImageLargeOf(entry)}
                    analog={this.analog() !== 'none'}
                    onChange={(image, large) => this.props.onEntryChange(withKnobImage(this.props.entry, image, large))}
                    source={knobImageSourceOf(entry)}
                    sourceError={knobImageSourceError(entry)}
                    onSourceChange={source => this.props.onEntryChange(withKnobImageSource(this.props.entry, source))}
                    getText={this.props.getText}
                    socket={oContext.socket}
                    theme={theme}
                    themeType={oContext.themeType ?? (theme?.palette?.mode || 'light')}
                    namespace={`${oContext.adapterName}.${oContext.instance ?? 0}`}
                    disabled={!alive}
                />
                {this.renderWeatherBox()}
            </Box>
        );
    }

    private renderPanel(): React.JSX.Element {
        const { entry } = this.props;
        const layout = this.layout();
        return (
            <Box
                sx={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: layout.maxWidth,
                    aspectRatio: layout.aspect,
                    // the round display is drawn inside, its corners belong to the page
                    ...(layout.round ? {} : { backgroundColor: '#000', borderRadius: 2, border: '6px solid #222' }),
                    boxSizing: 'border-box',
                    userSelect: 'none',
                    fontFamily: 'Roboto, sans-serif',
                }}
            >
                {layout.round && (
                    <Box
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            boxSizing: 'border-box',
                            borderRadius: '50%',
                            backgroundColor: '#000',
                            border: '6px solid #222',
                        }}
                    />
                )}
                {layout.mricon && this.renderMrIcon('mrIcon1', layout.mricon[0])}
                {layout.mricon && this.renderMrIcon('mrIcon2', layout.mricon[1])}
                {this.renderArea(
                    'time',
                    { ...layout.time, color: '#fff', fontSize: layout.time.fontSize, fontWeight: 500, zIndex: 1 },
                    'screensaver_time_hint',
                    'time',
                    <span>{this.timePreview(entry.clockFormat)}</span>,
                )}
                {this.renderArea(
                    'date',
                    { ...layout.date, color: '#fff', fontSize: 16, zIndex: 1 },
                    'screensaver_date_hint',
                    'date',
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {this.datePreview(entry)}
                    </span>,
                )}
                {layout.separator && (
                    <Box
                        sx={{
                            position: 'absolute',
                            ...layout.separator,
                            height: '2px',
                            backgroundColor: '#ccc',
                        }}
                    />
                )}
                {screensaverAreas.map(area => {
                    const box = layout.areas[area];
                    return box ? this.renderAreaSlots(area, box) : null;
                })}
            </Box>
        );
    }

    /**
     * Action bar directly below the panel mock (same width, right-aligned): notifications and options.
     * Kept outside the mock so it never covers places or paging arrows.
     */
    private renderPanelActions(): React.JSX.Element {
        const { entry, alive } = this.props;
        const notifyCount = screensaverNotifyOfEntry(entry, this.props.notifyList).length;
        return (
            <Box
                sx={{
                    width: '100%',
                    maxWidth: this.layout().maxWidth,
                    display: 'flex',
                    justifyContent: 'flex-end',
                    flexWrap: 'wrap',
                    gap: 1,
                    mt: 1,
                }}
            >
                <Tooltip title={alive ? this.getText('screensaver_notify_hint') : ''}>
                    <span>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={!alive}
                            onClick={() => this.notifyRef.current?.openWith(this.props.notifyList, entry.notify)}
                            startIcon={
                                <Badge
                                    badgeContent={notifyCount}
                                    color="primary"
                                >
                                    <NotificationsIcon />
                                </Badge>
                            }
                            data-ss="notify"
                        >
                            {this.getText('screensaver_notify')}
                        </Button>
                    </span>
                </Tooltip>
                <Tooltip title={alive ? this.getText('screensaver_options_hint') : ''}>
                    <span>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={!alive}
                            onClick={() => this.openDialog('options')}
                            startIcon={<SettingsIcon />}
                            data-ss="options"
                        >
                            {this.getText('screensaver_options')}
                        </Button>
                    </span>
                </Tooltip>
            </Box>
        );
    }

    // ---------- header ----------

    private renderHeader(): React.JSX.Element {
        const { entry, entries, alive } = this.props;
        const panels = this.panels();
        const selected = entry.panels ?? [];
        const nameTaken = entries.some(e => e !== entry && e.name === entry.name);
        const mixed = this.mixedModels();
        const duplicates = this.duplicates();
        // topics no configured panel has any more (#899) - listed in the menu so they can be unticked
        const orphaned = selected.filter(t => !this.panelOf(t));
        const knobs = this.knobs();
        return (
            <Box sx={{ mb: 1 }}>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end', mb: 1 }}>
                    <TextField
                        variant="standard"
                        type="text"
                        autoComplete="off"
                        label={this.getText('screensaver_name')}
                        value={entry.name}
                        onChange={e => {
                            const v = e.target.value;
                            if (v.trim()) {
                                this.props.onNameChange(entry.name, v);
                            }
                        }}
                        disabled={!alive}
                        error={nameTaken}
                        helperText={nameTaken ? this.getText('screensaver_name_exists') : undefined}
                        sx={{ minWidth: 220, flex: 1 }}
                        slotProps={{ input: { sx: { fontWeight: 600 } } }}
                    />
                    <FormControl
                        variant="standard"
                        sx={{ minWidth: 200 }}
                        disabled={!alive}
                    >
                        <InputLabel>{this.getText('screensaver_mode')}</InputLabel>
                        <Select
                            data-ss="mode"
                            value={entry.mode}
                            onChange={e => {
                                const mode = e.target.value;
                                this.props.onEntryChange({ ...entry, mode });
                            }}
                        >
                            {screensaverModes.map(m => (
                                <MenuItem
                                    key={m}
                                    value={m}
                                    disabled={knobs === 'all' && m !== 'tiles'}
                                >
                                    {this.getText(`screensaver_mode_${m}`)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <DocHelp
                        topic={entry.mode === 'tiles' ? 'screensaver.tiles' : 'screensaver.versionPanels'}
                        sx={{ ml: -1.5 }}
                    />
                    <FormControl
                        variant="standard"
                        sx={{ minWidth: 260, flex: 1 }}
                        disabled={!alive}
                    >
                        <InputLabel>{this.getText('screensaver_panels')}</InputLabel>
                        <Select
                            data-ss="panels"
                            multiple
                            value={selected}
                            onChange={e => {
                                const v = e.target.value;
                                const list = (typeof v === 'string' ? v.split(',') : v).filter(t => !!t);
                                this.props.onEntryChange({ ...entry, panels: list });
                            }}
                            renderValue={(topics: string[]) => (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {topics.map(t => (
                                        <Chip
                                            key={t}
                                            size="small"
                                            label={this.panelLabel(t)}
                                            color={this.panelOf(t) ? 'default' : 'warning'}
                                        />
                                    ))}
                                </Box>
                            )}
                        >
                            {panels.map(p => (
                                <MenuItem
                                    key={p.topic}
                                    value={p.topic}
                                >
                                    <Checkbox
                                        size="small"
                                        checked={selected.includes(p.topic!)}
                                    />
                                    <Tooltip
                                        title={this.getText('screensaver_panel_tooltip')
                                            .replace('%s', p.topic ?? '')
                                            .replace('%s', p.ip ?? '-')
                                            .replace('%s', this.modelOf(p))}
                                        placement="right"
                                    >
                                        <ListItemText primary={p.name || p.topic} />
                                    </Tooltip>
                                </MenuItem>
                            ))}
                            {orphaned.map(t => (
                                <MenuItem
                                    key={`orphaned-${t}`}
                                    value={t}
                                >
                                    <Checkbox
                                        size="small"
                                        checked
                                    />
                                    <Tooltip
                                        title={this.getText('screensaver_panel_orphaned').replace('%s', t)}
                                        placement="right"
                                    >
                                        <ListItemText
                                            primary={t}
                                            slotProps={{ primary: { sx: { color: 'warning.main' } } }}
                                        />
                                    </Tooltip>
                                </MenuItem>
                            ))}
                            {panels.length === 0 && orphaned.length === 0 && (
                                <MenuItem disabled>{this.getText('screensaver_no_panels')}</MenuItem>
                            )}
                        </Select>
                    </FormControl>
                </Box>
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block' }}
                >
                    {this.getText('screensaver_panels_hint')}
                    {' · '}
                    {this.getText('screensaver_card_is').replace('%s', screensaverCardOfMode(entry.mode))}
                    {' · '}
                    {this.hasPanel()
                        ? this.getText('screensaver_model_is').replace(
                              '%s',
                              `${this.getText(`${this.model()}-Version`)} (${this.model()})`,
                          )
                        : this.getText('screensaver_model_pending')}
                </Typography>
                {selected.length === 0 && (
                    <Alert
                        severity="info"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_panels_none')}
                    </Alert>
                )}
                {orphaned.length > 0 && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_panels_orphaned').replace('%s', orphaned.join(', '))}
                    </Alert>
                )}
                {mixed.length > 0 && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_panels_mixed')
                            .replace('%s', mixed.join(', '))
                            .replace('%s', this.model())}
                    </Alert>
                )}
                {knobs !== 'none' && entry.mode !== 'tiles' && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 1 }}
                        data-ss="knob-mode"
                    >
                        {this.getText('knob_screensaver_mode').replace('%s', this.getText('screensaver_mode_tiles'))}
                    </Alert>
                )}
                {duplicates.map(d => (
                    <Alert
                        key={d.topic}
                        severity="warning"
                        sx={{ mt: 1 }}
                    >
                        {this.getText('screensaver_panels_duplicate')
                            .replace('%s', this.panelLabel(d.topic))
                            .replace('%s', d.other)}
                    </Alert>
                ))}
            </Box>
        );
    }

    /**
     * a hint per list area with more items than places (in bottom the weather items count as well): the panel
     * pages through the visible ones
     */
    private renderPagingHints(): React.JSX.Element[] {
        const out: React.JSX.Element[] = [];
        for (const area of screensaverAreas) {
            if (!isListArea(area) || !this.layout().areas[area]) {
                continue;
            }
            const limit = this.limit(area);
            const own = this.ownCount(area);
            if (limit > 0 && own > limit) {
                out.push(
                    <Typography
                        key={area}
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 0.5 }}
                        data-ss={`area-${area}-hint`}
                    >
                        {this.getText('screensaver_area_pagingHint')
                            .replace('%s', this.getText(`screensaver_area_${area}`))
                            .replace('%s', String(own))
                            .replace('%s', String(limit))}
                        <DocHelp topic="screensaver.paging" />
                    </Typography>,
                );
            }
        }
        return out;
    }

    render(): React.JSX.Element {
        const { oContext, theme } = this.props;
        const { editing } = this.state;
        const hasPanel = this.hasPanel();
        return (
            <Box>
                {this.renderHeader()}
                {hasPanel && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
                        <Box sx={{ flex: '1 1 420px', minWidth: 0, maxWidth: this.layout().maxWidth }}>
                            {this.renderPanel()}
                            {this.renderPanelActions()}
                            <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', mt: 1 }}
                            >
                                {this.getText('screensaver_panelHint')}
                                <DocHelp topic="screensaver.editor" />
                            </Typography>
                            {this.layout().areas.indicator && (
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ display: 'block', mt: 0.5 }}
                                >
                                    {this.getText('screensaver_indicator_legend')}
                                    <DocHelp topic="screensaver.indicators" />
                                </Typography>
                            )}
                            {this.renderPagingHints()}
                            {isKnobModel(this.model()) && (
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ display: 'block', mt: 0.5 }}
                                >
                                    {this.getText('knob_screensaver_hint')}
                                </Typography>
                            )}
                            {this.analog() !== 'none' && (
                                <Alert
                                    severity="info"
                                    sx={{ mt: 1 }}
                                    data-ss="knob-analog"
                                >
                                    {this.getText(
                                        this.analog() === 'all' ? 'knob_analog_hintAll' : 'knob_analog_hintSome',
                                    )}
                                </Alert>
                            )}
                        </Box>
                        {this.renderSideColumn()}
                    </Box>
                )}
                <Alert
                    severity="info"
                    sx={{ mt: 1.5 }}
                >
                    {this.getText('screensaver_adapterNote')}
                    <DocHelp topic="screensaver.saving" />
                </Alert>

                {this.renderDialog()}
                {this.renderWeatherDialog()}

                <ScreensaverNotifyListDialog
                    ref={this.notifyRef}
                    getText={key => this.getText(key)}
                    oContext={oContext}
                    theme={theme}
                    themeName={this.props.themeName}
                    entry={this.props.entry}
                    entries={this.props.entries}
                    onSave={(list, ids) => {
                        const out: ScreensaverEntry = { ...this.props.entry };
                        if (ids.length) {
                            out.notify = ids;
                        } else {
                            delete out.notify;
                        }
                        this.props.onNotifyChange(out, list);
                    }}
                />

                <ScreensaverItemDialog
                    open={!!editing}
                    area={editing?.area ?? 'bottom'}
                    mode={this.shownMode()}
                    knob={this.knobs()}
                    analog={this.analog()}
                    index={editing?.index ?? 0}
                    count={editing ? this.placeCount(editing.area) : 0}
                    slots={editing ? this.limit(editing.area) : 0}
                    inline={
                        !!editing &&
                        this.inlineSlot(
                            editing.area,
                            this.layout().areas[editing.area] ?? {
                                direction: 'column',
                                top: '0',
                                left: '0',
                                width: '0',
                                height: '0',
                            },
                        )
                    }
                    item={editing ? this.item(editing) : undefined}
                    onClose={() => this.setState({ editing: null })}
                    onSave={this.handleItemSave}
                    onDelete={() => editing && this.deleteItem(editing)}
                    exportFileName={itemTransferFileName(
                        assignedPanelName(this.props.entry.panels ?? [], this.props.panels),
                        this.props.entry.name,
                        `${editing?.area ?? ''}${(editing?.index ?? 0) + 1}`,
                    )}
                    getText={key => this.getText(key)}
                    oContext={oContext}
                    theme={theme}
                    themeName={this.props.themeName}
                    pagesList={this.props.pagesList ?? []}
                    templates={this.props.templates}
                    trashPages={trashPageNames(this.props.pageEntries ?? [])}
                    weatherInList={screensaverBottomWeatherKeys(
                        (this.props.entry.bottom ?? []).filter(
                            (_, i) => editing?.area !== 'bottom' || i !== editing.index,
                        ),
                    )}
                />
            </Box>
        );
    }
}
