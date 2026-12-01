import { expect } from 'chai';
import { tryParseDateFormatOptions } from './dateFormatOptions';

describe('dateFormatOptions', () => {
    it('takes options Intl.DateTimeFormat can apply', () => {
        expect(tryParseDateFormatOptions('{"dateStyle":"short"}')).to.deep.equal({ dateStyle: 'short' });
        expect(tryParseDateFormatOptions(' {"hour":"2-digit","minute":"2-digit"}\n')).to.deep.equal({
            hour: '2-digit',
            minute: '2-digit',
        });
    });

    for (const text of [
        '5',
        'null',
        '"short"',
        '[]',
        '{"dateStyle":"x"}',
        '{"dateStyle":"short","hour":"2-digit"}',
        '{"dateStyle":',
        'abc',
        '',
        '   ',
    ]) {
        it(`rejects ${JSON.stringify(text)}`, () => {
            expect(tryParseDateFormatOptions(text)).to.equal(null);
        });
    }
});
