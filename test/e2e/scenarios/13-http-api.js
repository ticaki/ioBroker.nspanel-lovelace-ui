'use strict';

const http = require('node:http');
const { expect } = require('chai');
const { buttonPress } = require('../lib/protocol');
const { press, toMainPage, lastItem, menuItemMatches, protocolCheck } = require('../lib/steps');

/**
 * Scenario 13: HTTP API of Tasmota (SetOption128). The service page System shows and switches it, a process of the
 * adapter that needs HTTP switches it on for a while.
 *
 * @param {import('../lib/context').E2EContext} ctx shared context
 */
module.exports = ctx => {
    describe('13 HTTP API', () => {
        const { HEADLINES } = ctx.config;
        const PANEL = ctx.config.NSPANEL;
        const [HEADLINE, ITEM] = ['System', 'HTTP-API'];
        const state = ctx.panelState(PANEL.id, 'cmd.httpApi');
        const commands = from =>
            ctx.nspanel.tasmotaCommands
                .slice(from)
                .filter(c => c.topic === 'SetOption128')
                .map(c => c.payload);
        const shows = value => menuItemMatches(HEADLINE, ITEM, i => i.value === value);
        const openService = async value => {
            const mark = ctx.nspanel.mark();
            await ctx.setState(ctx.panelState(PANEL.id, 'cmd.goToNavigationPoint'), '///SystemOption');
            await ctx.nspanel.waitFor(shows(value), { since: mark, what: `${ITEM} ${value}` });
        };

        before(async function () {
            this.timeout(30_000);
            await toMainPage(ctx.nspanel, HEADLINES.main);
        });

        after(async function () {
            this.timeout(30_000);
            ctx.nspanel.httpApi = true;
            await ctx.nspanel.publish('stat/RESULT', JSON.stringify({ SetOption128: 'ON' }));
            await toMainPage(ctx.nspanel, HEADLINES.main);
        });

        it('the service page shows the state of the device, also after a change in the console', async function () {
            this.timeout(30_000);
            // nobody told the adapter
            ctx.nspanel.httpApi = false;
            await openService('0');
            await ctx.waitForValue(state, false);
        });

        it('a tap switches it over MQTT at once', async () => {
            const from = ctx.nspanel.tasmotaCommands.length;
            const item = lastItem(ctx.nspanel, HEADLINE, ITEM);
            const mark = await press(ctx.nspanel, buttonPress(item.id, 'OnOff', 1));
            await ctx.nspanel.waitFor(shows('1'), { since: mark, what: `${ITEM} on` });
            expect((await ctx.waitForValue(state, true)).ack).to.equal(true);
            expect(commands(from)).to.deep.equal(['1']);
        });

        it('the datapoint switches it as well, the page follows', async () => {
            const mark = ctx.nspanel.mark();
            await ctx.setState(state, false);
            await ctx.nspanel.waitFor(shows('0'), { since: mark, what: `${ITEM} off` });
            expect(ctx.nspanel.httpApi).to.equal(false);
        });

        it('a restart from the admin: on for the request, off again afterwards', async function () {
            this.timeout(30_000);
            const seen = [];
            const server = http.createServer((req, res) => {
                seen.push([decodeURIComponent(req.url).replace(/^.*cmnd=/, ''), ctx.nspanel.httpApi]);
                res.end('{"Restart":"Restarting"}');
            });
            await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
            const from = ctx.nspanel.tasmotaCommands.length;
            try {
                const message = { tasmotaIP: `127.0.0.1:${server.address().port}`, topic: PANEL.topic };
                const answer = await new Promise(resolve =>
                    ctx.harness.sendTo(ctx.namespace, 'tasmotaRestartSendTo', message, resolve),
                );
                expect(answer).to.deep.equal([]);
            } finally {
                await new Promise(resolve => server.close(resolve));
            }
            expect(seen).to.deep.equal([['Restart 1', true]]);
            expect(commands(from)).to.deep.equal(['', '1', '0']);
            expect(ctx.nspanel.httpApi).to.equal(false);
            // noted until the device is back from its restart
            const restore = ctx.panelState(PANEL.id, 'info.nspanel.httpApiRestore');
            await ctx.waitForValue(restore, true);
            await ctx.nspanel.publish('tele/INFO1', JSON.stringify({ Info1: { Version: '14.4.1(release-nspanel)' } }));
            await ctx.waitForValue(restore, false);
        });

        protocolCheck(ctx);
    });
};
