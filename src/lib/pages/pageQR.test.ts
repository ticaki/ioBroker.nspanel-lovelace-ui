/**
 * cardQR with a wifi network: `\ ; , : "` are escaped inside the qr code only.
 */
import { expect } from 'chai';
import { buildWifiQrContent, escapeWifiQrValue } from '../const/tools';
import { Dataitem } from '../controller/data-item';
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

/** admin settings of a QR page, as src/lib/configuration/admin.ts hands them over */
interface QRConfig {
    /** 0 = free text, 1 = wifi, 2 = web address, 3 = telephone */
    selType: number;
    text: string;
    password?: string;
    wlantype?: string;
    pwdhidden?: boolean;
    /** value of the state of the switch, undefined = page without a switch */
    on?: boolean;
}

const NAVIGATION = 'button~bSubPrev~~65535~~~button~bSubNext~~65535~~';
const SWITCH_ID = '0_userdata.0.guest';

/**
 * A QR page with the real code of the page and its items; only panel, translations and the state of the switch are fakes.
 *
 * @param model panel model
 * @param config the page
 * @returns the page, everything it sent and what was written to the switch
 */
async function createPage(
    model: string,
    config: QRConfig,
): Promise<{ page: any; sent: string[]; written: unknown[]; headlines: unknown[] }> {
    const noop = (): void => undefined;
    const sent: string[] = [];
    const written: unknown[] = [];
    const headlines: unknown[] = [];
    const log = { silly: noop, debug: noop, info: noop, warn: noop, error: noop };
    const adapter: any = {
        namespace: 'nspanel-lovelace-ui.0',
        unload: false,
        config: {},
        log,
        library: { getTranslation: (text: string): string => text, writedp: async () => Promise.resolve() },
        controller: {
            statesControler: {
                activateTrigger: async () => Promise.resolve(),
                deactivateTrigger: async () => Promise.resolve(),
            },
        },
        setTimeout: (): undefined => undefined,
        clearTimeout: noop,
        setInterval: (): undefined => undefined,
        clearInterval: noop,
    };
    const item = (option: any): unknown =>
        option.type === 'const'
            ? new Dataitem(adapter, option, {} as never, {} as never)
            : {
                  type: 'boolean',
                  options: option,
                  writeable: true,
                  common: { type: 'boolean', write: true },
                  getBoolean: async (): Promise<boolean> => Promise.resolve(config.on === true),
                  // like a boolean state: it has no number
                  getNumber: async (): Promise<null> => Promise.resolve(null),
                  setState: async (value: unknown): Promise<void> => {
                      written.push(value);
                      return Promise.resolve();
                  },
                  delete: async (): Promise<void> => Promise.resolve(),
              };
    const create = async (data: any): Promise<any> => {
        const out: Record<string, unknown> = {};
        for (const [key, value] of Object.entries<any>(data)) {
            if (value && typeof value === 'object') {
                out[key] = 'type' in value ? item(value) : await create(value);
            }
        }
        return out;
    };
    const panel: any = {
        name: 'p1',
        friendlyName: 'p1',
        info: { nspanel: { model } },
        persistentPageItems: {},
        statesControler: {
            createDataItems: async (data: any): Promise<any> =>
                data.card ? { card: data.card, data: await create(data.data) } : create(data),
        },
        navigation: {
            buildNavigationString: (): string => NAVIGATION,
            onHeadlineShown: (_page: unknown, text: unknown): void => void headlines.push(text),
            knobPageTypeField: (): string => '7?2',
        },
    };
    const c = (constVal: string | number | boolean): { type: 'const'; constVal: string | number | boolean } => ({
        type: 'const',
        constVal,
    });
    const page: any = new PageQR(
        { card: 'cardQR', panel, id: '5', name: 'guest', adapter } as any,
        {
            uniqueID: 'guest',
            alwaysOn: 'none',
            pageItems: [],
            config: {
                card: 'cardQR',
                data: {
                    headline: c('Gäste-WLAN'),
                    selType: c(config.selType),
                    ssidUrlTel: c(config.text),
                    wlantype: c(config.wlantype ?? 'WPA2'),
                    wlanhidden: c(false),
                    password: c(config.password ?? ''),
                    pwdhidden: c(config.pwdhidden ?? false),
                    setState: config.on === undefined ? undefined : { type: 'triggered', dp: SWITCH_ID },
                },
            },
        } as any,
    );
    await page.init();
    page.pageItems = await page.createPageItems(page.pageItemConfig);
    page.visibility = true;
    page.sendToPanel = (payload: string): void => void sent.push(payload);
    await page.update();
    return { page, sent, written, headlines };
}

/**
 * @param payload `entityUpd`
 * @returns the fields by their numbers, 1 is the first one behind the command
 */
const fieldsOf = (payload: string): string[] => payload.split('~');

const PAGES: Record<string, QRConfig> = {
    wifi: { selType: 1, text: 'FRITZ!Box 7590 Gäste', password: 'Sonne-1l0O-Regen_84' },
    hidden: { selType: 1, text: 'Gast', password: 'kaffee2024', pwdhidden: true },
    open: { selType: 1, text: 'Gast', password: 'kaffee2024', wlantype: 'nopass' },
    on: { selType: 1, text: 'Gast', password: 'kaffee2024', on: true },
    off: { selType: 1, text: 'Gast', password: 'kaffee2024', on: false },
    url: { selType: 2, text: 'https://www.example.org/hausordnung' },
    phone: { selType: 3, text: '+49123456789' },
    free: { selType: 0, text: 'Hallo' },
};

describe('lib/pages/pageQR - panel model knob', () => {
    it('the message is the one of the HMI, character for character', async () => {
        for (const [name, config] of Object.entries(PAGES)) {
            const knob = await createPage('knob', config);
            expect(knob.sent, name).to.have.length(1);
            expect(knob.sent, name).to.deep.equal((await createPage('eu', config)).sent);
            const f = fieldsOf(knob.sent[0]);
            expect(f.length - 1, name).to.equal(26);
            expect(f.slice(0, 2), name).to.deep.equal(['entityUpd', 'Gäste-WLAN']);
            expect(f.slice(15, 17), name).to.deep.equal(['text', '5?0']);
            expect(f[22], name).to.equal('5?1');
        }
    });

    it('wifi: text of the code, network and password with their names', async () => {
        const f = fieldsOf((await createPage('knob', PAGES.wifi)).sent[0]);
        expect(f[14]).to.equal('WIFI:T:WPA2;S:FRITZ!Box 7590 Gäste;P:Sonne-1l0O-Regen_84;H:;');
        expect(f.slice(19, 21)).to.deep.equal(['SSID', 'FRITZ!Box 7590 Gäste']);
        expect(f[21]).to.equal('text');
        expect(f.slice(25, 27)).to.deep.equal(['Password', 'Sonne-1l0O-Regen_84']);
    });

    it('a hidden password and the one of a page with a switch only stand in the code', async () => {
        for (const [name, type, last] of [
            ['hidden', 'text', ['Password', '']],
            ['on', 'switch', ['WlanOn', '1']],
            ['off', 'switch', ['WlanOff', '0']],
        ] as const) {
            const f = fieldsOf((await createPage('knob', PAGES[name])).sent[0]);
            expect(f[14], name).to.include('P:kaffee2024;');
            expect(f.slice(15).join('~'), name).to.not.include('kaffee2024');
            expect(f[21], name).to.equal(type);
            expect(f.slice(25, 27), name).to.deep.equal(last);
        }
    });

    it('an entry without name and value: both of a free text, the second one without a password', async () => {
        for (const [name, first] of [
            ['free', ['', '']],
            ['open', ['SSID', 'Gast']],
            ['url', ['URL / Website', 'https://www.example.org/hausordnung']],
            ['phone', ['Telephone', '+49123456789']],
        ] as const) {
            const f = fieldsOf((await createPage('knob', PAGES[name])).sent[0]);
            expect(f.slice(19, 21), name).to.deep.equal(first);
            expect(f[21], name).to.equal('text');
            expect(f.slice(25, 27), name).to.deep.equal(['', '']);
        }
    });

    it('the switch is set with the event of the HMI', async () => {
        const { page, written } = await createPage('knob', PAGES.off);
        await page.onPopupRequest('1', undefined, 'OnOff', '1');
        await page.onPopupRequest('1', undefined, 'OnOff', '0');
        expect(written).to.deep.equal([true, false]);
        // the network is no switch
        await page.onPopupRequest('0', undefined, 'OnOff', '1');
        expect(written).to.have.length(2);
    });

    it('the page list and pageType name the page cardQR, its headline is kept for the list', async () => {
        const { page, headlines } = await createPage('knob', PAGES.wifi);
        expect(page.getKnobPageType()).to.equal('cardQR');
        expect(page.getPageTypePayload()).to.equal('pageType~cardQR~7?2');
        expect(headlines).to.deep.equal(['Gäste-WLAN']);
        expect((await createPage('eu', PAGES.wifi)).headlines).to.deep.equal([]);
    });
});
