import { expect } from 'chai';
import { parseDisplayStartup, shouldFlashTft } from './tft-version';

describe('lib/tools/tft-version', () => {
    describe('parseDisplayStartup', () => {
        it('reads model and version of a startup event', () => {
            expect(parseDisplayStartup('{"CustomRecv":"event,startup,55,eu,6.4.0"}')).to.deep.equal({
                model: 'eu',
                version: '6.4.0',
            });
            expect(parseDisplayStartup('{"CustomRecv":"event,startup,61,us-p,6.1.0,extra"}')).to.deep.equal({
                model: 'us-p',
                version: '6.1.0',
            });
        });
        it('startup event without version: empty version', () => {
            expect(parseDisplayStartup('{"CustomRecv":"event,startup,54,eu"}')).to.deep.equal({
                model: 'eu',
                version: '',
            });
        });
        it('other messages are no startup event', () => {
            expect(parseDisplayStartup('{"CustomRecv":"event,ack,12345"}')).to.equal(null);
            expect(parseDisplayStartup('{"CustomRecv":"event,buttonPress2,screensaver,bExit,1"}')).to.equal(null);
            expect(parseDisplayStartup('{"Ping":{}}')).to.equal(null);
            expect(parseDisplayStartup('{"CustomRecv":5}')).to.equal(null);
            expect(parseDisplayStartup('not json')).to.equal(null);
            expect(parseDisplayStartup('null')).to.equal(null);
        });
    });

    describe('shouldFlashTft', () => {
        const target = { model: 'eu', version: '6.4.0' };
        it('no answer: flash', () => {
            expect(shouldFlashTft(null, target)).to.equal(true);
        });
        it('same model, same or newer version: no flash', () => {
            expect(shouldFlashTft({ model: 'eu', version: '6.4.0' }, target)).to.equal(false);
            expect(shouldFlashTft({ model: 'eu', version: '6.4.1' }, target)).to.equal(false);
            expect(shouldFlashTft({ model: 'eu', version: '7.0.0' }, target)).to.equal(false);
        });
        it('older version: flash', () => {
            expect(shouldFlashTft({ model: 'eu', version: '6.3.9' }, target)).to.equal(true);
            expect(shouldFlashTft({ model: 'eu', version: '5.10.10' }, target)).to.equal(true);
        });
        it('other model: flash', () => {
            expect(shouldFlashTft({ model: 'us-p', version: '6.4.0' }, target)).to.equal(true);
        });
        it('version not parsable: flash', () => {
            expect(shouldFlashTft({ model: 'eu', version: '' }, target)).to.equal(true);
            expect(shouldFlashTft({ model: 'eu', version: 'abc' }, target)).to.equal(true);
            expect(shouldFlashTft({ model: 'eu', version: '6.4' }, target)).to.equal(true);
            expect(shouldFlashTft({ model: 'eu', version: '6.4.0' }, { model: 'eu', version: 'x' })).to.equal(true);
        });
    });
});
