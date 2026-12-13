/**
 * Link from a data point field of the admin pages to the object browser of the admin.
 *
 * The admin router reads `#tab-objects/select/<id>`: the object tab opens, the tree unfolds to the id, selects it
 * and scrolls it into view - without a dialog (present since admin 8.1.0).
 */

/** the parts of a location the link is built from */
export interface AdminLocation {
    protocol: string;
    host: string;
    pathname: string;
}

/** what the existence check needs from the socket */
export interface ObjectLookupSocket {
    getObject(id: string): Promise<unknown>;
}

/** how long a result of the existence check is reused */
export const OBJECT_EXISTS_TTL_MS = 60_000;

/**
 * URL of the admin object browser with the id selected.
 *
 * @param id object id
 * @param location location of the admin page (protocol, host and the path the admin is served on)
 * @returns the URL, e.g. `http://host:8081/#tab-objects/select/alias.0.light`
 */
export function objectBrowserUrl(id: string, location: AdminLocation): string {
    // the admin is served on the path of its index page - a reverse proxy may add a prefix
    const path = location.pathname.replace(/[^/]*$/, '') || '/';
    return `${location.protocol}//${location.host}${path}#tab-objects/select/${encodeURIComponent(id)}`;
}

/**
 * Is the text of a field worth an existence check? Empty and white space only are not.
 *
 * @param id text of the field
 * @returns the trimmed id, '' if there is nothing to check
 */
export function stateLinkCandidate(id: string | undefined | null): string {
    return typeof id === 'string' ? id.trim() : '';
}

interface CacheEntry {
    exists: boolean;
    at: number;
}

/**
 * Remembers whether object ids exist. Results are reused for {@link OBJECT_EXISTS_TTL_MS}, parallel checks of
 * the same id share one request. A failing request counts as "does not exist".
 */
export class ObjectExistsCache {
    private readonly results = new Map<string, CacheEntry>();
    private readonly pending = new Map<string, Promise<boolean>>();
    private readonly now: () => number;
    private readonly ttl: number;

    /**
     * @param now clock (for the tests)
     * @param ttl how long a result is reused in ms
     */
    constructor(now: () => number = Date.now, ttl: number = OBJECT_EXISTS_TTL_MS) {
        this.now = now;
        this.ttl = ttl;
    }

    /**
     * The known result for an id.
     *
     * @param id object id
     * @returns true/false when known and not expired, undefined otherwise
     */
    get(id: string): boolean | undefined {
        const entry = this.results.get(id);
        if (!entry || this.now() - entry.at >= this.ttl) {
            return undefined;
        }
        return entry.exists;
    }

    /**
     * Checks whether an object exists, asks the socket only if the result is not known.
     *
     * @param id object id ('' never exists)
     * @param socket where to look the object up
     * @returns whether the object exists
     */
    check(id: string, socket: ObjectLookupSocket): Promise<boolean> {
        if (id === '') {
            return Promise.resolve(false);
        }
        const known = this.get(id);
        if (known !== undefined) {
            return Promise.resolve(known);
        }
        const running = this.pending.get(id);
        if (running) {
            return running;
        }
        const request = socket
            .getObject(id)
            .then(
                obj => typeof obj === 'object' && obj !== null,
                () => false,
            )
            .then(exists => {
                this.results.set(id, { exists, at: this.now() });
                this.pending.delete(id);
                return exists;
            });
        this.pending.set(id, request);
        return request;
    }
}

/** shared by all fields of the page */
export const objectExistsCache = new ObjectExistsCache();
