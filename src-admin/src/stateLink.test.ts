import { expect } from 'chai';
import { ObjectExistsCache, objectBrowserUrl, stateLinkCandidate, type ObjectLookupSocket } from './stateLink';

/**
 * socket stub: answers from a list of ids, counts the requests
 *
 * @param ids the existing ids
 * @param fail every request fails
 */
function fakeSocket(ids: string[], fail = false): ObjectLookupSocket & { calls: string[] } {
    const calls: string[] = [];
    return {
        calls,
        getObject(id: string): Promise<unknown> {
            calls.push(id);
            if (fail) {
                return Promise.reject(new Error('permissionError'));
            }
            return Promise.resolve(ids.includes(id) ? { _id: id, type: 'state' } : null);
        },
    };
}

describe('stateLink - link to the admin object browser', () => {
    it('builds the select link of the objects tab, the id is encoded', () => {
        const loc = { protocol: 'http:', host: '192.168.1.7:8081', pathname: '/' };
        expect(objectBrowserUrl('alias.0.light.SET', loc)).to.equal(
            'http://192.168.1.7:8081/#tab-objects/select/alias.0.light.SET',
        );
        // slashes and spaces must not split the hash into more parts
        expect(objectBrowserUrl('0_userdata.0.a/b c', loc)).to.equal(
            'http://192.168.1.7:8081/#tab-objects/select/0_userdata.0.a%2Fb%20c',
        );
    });

    it('keeps the path the admin is served on (reverse proxy), drops the page name', () => {
        expect(
            objectBrowserUrl('a.0.b', { protocol: 'https:', host: 'home.example', pathname: '/iobroker/' }),
        ).to.equal('https://home.example/iobroker/#tab-objects/select/a.0.b');
        expect(objectBrowserUrl('a.0.b', { protocol: 'http:', host: 'h:8081', pathname: '/index.html' })).to.equal(
            'http://h:8081/#tab-objects/select/a.0.b',
        );
        expect(objectBrowserUrl('a.0.b', { protocol: 'http:', host: 'h:8081', pathname: '' })).to.equal(
            'http://h:8081/#tab-objects/select/a.0.b',
        );
    });

    it('only non-empty text is checked', () => {
        expect(stateLinkCandidate(undefined)).to.equal('');
        expect(stateLinkCandidate(null)).to.equal('');
        expect(stateLinkCandidate('   ')).to.equal('');
        expect(stateLinkCandidate(' alias.0.x ')).to.equal('alias.0.x');
    });
});

describe('stateLink - ObjectExistsCache', () => {
    it('answers existing and missing objects, an empty id without request', async () => {
        const cache = new ObjectExistsCache();
        const socket = fakeSocket(['alias.0.a']);
        expect(await cache.check('alias.0.a', socket)).to.equal(true);
        expect(await cache.check('alias.0.missing', socket)).to.equal(false);
        expect(await cache.check('', socket)).to.equal(false);
        expect(socket.calls).to.deep.equal(['alias.0.a', 'alias.0.missing']);
    });

    it('reuses results and shares a running request', async () => {
        const cache = new ObjectExistsCache();
        const socket = fakeSocket(['alias.0.a']);
        const [a, b] = await Promise.all([cache.check('alias.0.a', socket), cache.check('alias.0.a', socket)]);
        expect(a && b).to.equal(true);
        expect(await cache.check('alias.0.a', socket)).to.equal(true);
        expect(cache.get('alias.0.a')).to.equal(true);
        expect(socket.calls).to.deep.equal(['alias.0.a']);
    });

    it('asks again after the time to live', async () => {
        let now = 1000;
        const cache = new ObjectExistsCache(() => now, 500);
        const socket = fakeSocket([]);
        expect(await cache.check('alias.0.new', socket)).to.equal(false);
        now += 499;
        expect(cache.get('alias.0.new')).to.equal(false);
        now += 1;
        expect(cache.get('alias.0.new')).to.equal(undefined);
        await cache.check('alias.0.new', socket);
        expect(socket.calls).to.deep.equal(['alias.0.new', 'alias.0.new']);
    });

    it('a failing request counts as "does not exist"', async () => {
        const cache = new ObjectExistsCache();
        expect(await cache.check('system.adapter.x.0', fakeSocket([], true))).to.equal(false);
    });
});
