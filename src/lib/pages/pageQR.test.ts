/**
 * cardQR with a wifi network: `\ ; , : "` are escaped inside the qr code only.
 */
import { expect } from 'chai';
import { buildWifiQrContent, escapeWifiQrValue } from '../const/tools';
import { PageQR } from './pageQR';

describe('lib/const/tools - wifi qr code', () => {
    it('escapes each of the five special characters with a backslash', () => {
        for (const char of ['\\', ';', ',', ':', '"']) {
            expect(escapeWifiQrValue(`ab${char}cd`), char).to.equal(`ab\\${char}cd`);
        }
    });

    it('escapes combinations, repetitions and characters at the ends, each once', () => {
        expect(escapeWifiQrValue('\\;,:"')).to.equal('\\\\\\;\\,\\:\\"');
        expect(escapeWifiQrValue(';;')).to.equal('\\;\\;');
        expect(escapeWifiQrValue('"quoted"')).to.equal('\\"quoted\\"');
        expect(escapeWifiQrValue('a\\;b')).to.equal('a\\\\\\;b');
    });

    it('leaves every other text unchanged', () => {
        for (const text of ['', 'geheim123', "Gäste WLAN #1 & 'x' = $?"]) {
            expect(escapeWifiQrValue(text)).to.equal(text);
        }
    });

    it('escapes SSID and password inside the code', () => {
        expect(buildWifiQrContent('WPA2', 'Home;Net', 'ab;cd', false)).to.equal(
            'WIFI:T:WPA;S:Home\\;Net;P:ab\\;cd;H:;',
        );
    });

    it('writes T:WPA for every WPA generation, WEP and nopass unchanged', () => {
        for (const type of ['WPA', 'WPA2', 'WPA3']) {
            expect(buildWifiQrContent(type, 'net', 'pw', false), type).to.equal('WIFI:T:WPA;S:net;P:pw;H:;');
        }
        expect(buildWifiQrContent('WEP', 'net', 'pw', false)).to.equal('WIFI:T:WEP;S:net;P:pw;H:;');
        expect(buildWifiQrContent('nopass', 'net', '', false)).to.equal('WIFI:T:nopass;S:net;P:;H:;');
    });

    it('SSID and password of full length with 32 escaped characters fit into the text buffer of the HMI', () => {
        const text = buildWifiQrContent('WPA3', ';'.repeat(32), 'p'.repeat(63), true);
        expect(Buffer.byteLength(text)).to.equal(151); // cardQR.vaQR txt_maxl (HMI/tools/qr_text_buffer.py)
    });

    it('empty password', () => {
        expect(buildWifiQrContent('WPA', 'net', '', false)).to.equal('WIFI:T:WPA;S:net;P:;H:;');
    });

    it('hidden network', () => {
        expect(buildWifiQrContent('WPA', 'a:b', 'c,d', true)).to.equal('WIFI:T:WPA;S:a\\:b;P:c\\,d;H:true;');
    });

    it('open network: no password inside the code', () => {
        expect(buildWifiQrContent('nopass', 'net', 'ab;cd', false)).to.equal('WIFI:T:nopass;S:net;P:;H:;');
    });
});

/**
 * @param value content of the state
 * @returns a data item reading that value
 */
function constant(value: string | number | boolean): Record<string, () => Promise<unknown>> {
    const read = (): Promise<unknown> => Promise.resolve(value);
    return { getString: read, getNumber: read, getBoolean: read };
}

/**
 * @param pwdhidden hide the password on the card
 * @returns the fields of the `entityUpd` message of a wifi page
 */
async function wifiMessage(pwdhidden: boolean): Promise<string[]> {
    let sent = '';
    const noop = (): void => undefined;
    const item = (payload: string): object => ({ dataItems: {}, getPageItemPayload: () => Promise.resolve(payload) });
    const page: unknown = Object.create(PageQR.prototype, {
        visibility: { value: true },
        basePanel: { value: { info: { nspanel: { model: 'eu' } } } },
        log: { value: { debug: noop, warn: noop } },
        library: { value: { getTranslation: (s: string): string => s } },
        getNavigation: { value: () => 'nav' },
        sendToPanel: { value: (payload: string) => (sent = payload) },
        items: {
            value: {
                card: 'cardQR',
                data: {
                    selType: constant(1),
                    ssidUrlTel: constant('Home;Net'),
                    password: constant('ab;cd'),
                    pwdhidden: constant(pwdhidden),
                    wlantype: constant('WPA'),
                    wlanhidden: constant(false),
                },
            },
        },
        pageItems: {
            value: [item('text~1~i~0~SSID~Home;Net'), item('text~2~i~0~Password~ab;cd')],
        },
    });
    if (!(page instanceof PageQR)) {
        throw new Error('no PageQR');
    }
    // the base class only handles the visibility of a real page
    const base = Object.getPrototypeOf(PageQR.prototype);
    const update = base.update;
    base.update = (): Promise<void> => Promise.resolve();
    try {
        await page.update();
    } finally {
        base.update = update;
    }
    return sent.split('~');
}

describe('lib/pages/pageQR - what is escaped', () => {
    it('the code is escaped, SSID and password on the card are not', async () => {
        const fields = await wifiMessage(false);
        expect(fields).to.include('WIFI:T:WPA;S:Home\\;Net;P:ab\\;cd;H:;');
        expect(fields).to.include('Home;Net');
        expect(fields.at(-1)).to.equal('ab;cd');
    });

    it('hidden password: not on the card, still escaped inside the code', async () => {
        const fields = await wifiMessage(true);
        expect(fields).to.include('WIFI:T:WPA;S:Home\\;Net;P:ab\\;cd;H:;');
        expect(fields).to.not.include('ab;cd');
    });
});
