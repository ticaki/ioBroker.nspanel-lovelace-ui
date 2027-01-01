/**
 * Where the adapter uses a state - the answer to `getStateUsages` of admin >= 8.3.28 (column "Used in" of the objects
 * tab) and the deep links of such a usage into the instance configuration.
 *
 * Shared between the adapter and the admin bundle, therefore no adapter imports here. `@iobroker/types` has no types
 * for the message yet - replace the local ones once it has.
 */

import { screensaverWeatherItemKeys, type ScreensaverWeatherItemKey } from './adminShareConfig';

/** sendTo command of admin */
export const SENDTO_GET_STATE_USAGES_COMMAND = 'getStateUsages';

/** answer while the panels are not built yet (same text as the javascript adapter) */
export const STATE_USAGES_STARTING_ERROR = 'The instance is still starting';

/** how a state is used */
export type StateUsageAccess = 'read' | 'write' | 'trigger';

/** the request of admin */
export type StateUsagesRequest = {
    /** only the usages of these ids, all if not set */
    ids?: string[];
    /** language of the texts in `where` */
    lang?: string;
};

/** one place a state is used */
export type StateUsage = {
    /** id of the state, a glob pattern with `pattern: true` */
    id: string;
    /** from coarse to fine: page, item, field - screensaver, place, field - panel, button */
    where: string[];
    access?: StateUsageAccess[];
    /** the object admin links to when there is no `link` (the script of a script page) */
    objectId?: string;
    /** a hash link into admin */
    link?: string;
    pattern?: true;
    /** false: the page is locked or the item disabled */
    active?: false;
    /** the id is built by the code, not configured */
    runtime?: true;
};

/** the answer to admin */
export type StateUsagesAnswer = {
    usages: StateUsage[];
    error?: string;
};

/**
 * @param value the message of admin
 * @returns the request, invalid fields left out (an invalid message is a request for everything)
 */
export function toStateUsagesRequest(value: unknown): StateUsagesRequest {
    const out: StateUsagesRequest = {};
    if (typeof value !== 'object' || value === null) {
        return out;
    }
    if ('ids' in value && Array.isArray(value.ids)) {
        out.ids = value.ids.filter((id: unknown): id is string => typeof id === 'string' && id !== '');
    }
    if ('lang' in value && typeof value.lang === 'string' && value.lang) {
        out.lang = value.lang;
    }
    return out;
}

/** tab of the instance configuration with the admin pages (`admin/jsonConfig.json5`) */
export const PAGE_CONFIG_TAB = '_pageConfig';
/** tab of the instance configuration with the screensavers */
export const SCREENSAVER_TAB = '_screensaver';

/** areas of a screensaver entry that hold items (`ScreensaverArea` of adminShareConfig) */
export const DEEP_LINK_SCREENSAVER_AREAS = ['mainIcon', 'favorit', 'alternate', 'left', 'bottom', 'indicator'] as const;
/** see {@link DEEP_LINK_SCREENSAVER_AREAS} */
export type DeepLinkScreensaverArea = (typeof DEEP_LINK_SCREENSAVER_AREAS)[number];

/**
 * @param value any value
 * @returns true for an area of {@link DEEP_LINK_SCREENSAVER_AREAS}
 */
export function isDeepLinkScreensaverArea(value: unknown): value is DeepLinkScreensaverArea {
    return typeof value === 'string' && DEEP_LINK_SCREENSAVER_AREAS.some(area => area === value);
}

/** segment of a deep link to a weather item of a screensaver: `.../_screensaver/<name>/weather/<item>` */
export const DEEP_LINK_WEATHER_SEGMENT = 'weather';

/**
 * A weather item the adapter adds to a screensaver from the weather instance: one of the default items of the bottom
 * area (`weatherAddDefaultItems`) or the current weather on the favorit place.
 */
export type DeepLinkWeatherItem = ScreensaverWeatherItemKey | 'favorit';

/**
 * @param value any value
 * @returns true for a weather item of {@link DeepLinkWeatherItem}
 */
export function isDeepLinkWeatherItem(value: unknown): value is DeepLinkWeatherItem {
    return value === 'favorit' || screensaverWeatherItemKeys.some(key => key === value);
}

/** what a deep link into the instance configuration opens */
export type ConfigDeepLink =
    | {
          tab: typeof PAGE_CONFIG_TAB;
          /** `uniqueName` of the admin page */
          page: string;
          /** index in `pageItems` of the page */
          index?: number;
      }
    | {
          tab: typeof SCREENSAVER_TAB;
          /** `name` of the screensaver entry */
          name: string;
          /** the item: area and index in the list of the area */
          area?: DeepLinkScreensaverArea;
          index?: number;
          /** a weather item the adapter added (instead of area and index) */
          weather?: DeepLinkWeatherItem;
      };

/**
 * The hash link that opens the instance configuration on a page, a screensaver and optionally one of its items.
 * Admin hands every segment after the tab to the configuration unchanged (checked with admin 8.3.28).
 *
 * @param instance namespace of the instance, e.g. `nspanel-lovelace-ui.0`
 * @param link what to open
 * @returns `#tab-instances/config/system.adapter.<instance>/<tab>/...`
 */
export function buildConfigDeepLink(instance: string, link: ConfigDeepLink): string {
    const base = `#tab-instances/config/system.adapter.${instance}/${link.tab}`;
    if (link.tab === PAGE_CONFIG_TAB) {
        const item = link.index !== undefined ? `/${link.index}` : '';
        return `${base}/${encodeURIComponent(link.page)}${item}`;
    }
    const item =
        link.weather !== undefined
            ? `/${DEEP_LINK_WEATHER_SEGMENT}/${link.weather}`
            : link.area !== undefined && link.index !== undefined
              ? `/${link.area}/${link.index}`
              : '';
    return `${base}/${encodeURIComponent(link.name)}${item}`;
}

/**
 * @param text a segment of the hash
 * @returns the index, undefined for anything but a non-negative integer
 */
function toIndex(text: string | undefined): number | undefined {
    if (text === undefined || !/^\d+$/.test(text)) {
        return undefined;
    }
    return Number(text);
}

/**
 * @param text a segment of the hash
 * @returns the decoded text, undefined when it cannot be decoded or is empty
 */
function decodeSegment(text: string | undefined): string | undefined {
    if (!text) {
        return undefined;
    }
    try {
        return decodeURIComponent(text) || undefined;
    } catch {
        return undefined;
    }
}

/**
 * Reads a link of {@link buildConfigDeepLink} from the hash of admin.
 *
 * @param hash `window.location.hash`
 * @returns what to open, undefined when the hash has nothing after the tab
 */
export function parseConfigDeepLink(hash: string): ConfigDeepLink | undefined {
    // #tab-instances/config/system.adapter.<adapter>.<instance>/<tab>/<name>[/<more>]
    const parts = hash.replace(/^#/, '').split('/');
    if (parts.length < 5 || parts[1] !== 'config') {
        return undefined;
    }
    const name = decodeSegment(parts[4]);
    if (!name) {
        return undefined;
    }
    if (parts[3] === PAGE_CONFIG_TAB) {
        const index = toIndex(parts[5]);
        return index !== undefined ? { tab: PAGE_CONFIG_TAB, page: name, index } : { tab: PAGE_CONFIG_TAB, page: name };
    }
    if (parts[3] === SCREENSAVER_TAB) {
        const area = parts[5];
        if (area === DEEP_LINK_WEATHER_SEGMENT && isDeepLinkWeatherItem(parts[6])) {
            return { tab: SCREENSAVER_TAB, name, weather: parts[6] };
        }
        const index = toIndex(parts[6]);
        if (isDeepLinkScreensaverArea(area) && index !== undefined) {
            return { tab: SCREENSAVER_TAB, name, area, index };
        }
        return { tab: SCREENSAVER_TAB, name };
    }
    return undefined;
}

/**
 * The hash without the part a deep link added after the tab - written back once the link was followed, so that a
 * reload or a later visit does not jump again.
 *
 * @param hash `window.location.hash`
 * @returns the hash up to the tab
 */
export function stripConfigDeepLink(hash: string): string {
    const parts = hash.replace(/^#/, '').split('/');
    return `#${parts.slice(0, 4).join('/')}`;
}
