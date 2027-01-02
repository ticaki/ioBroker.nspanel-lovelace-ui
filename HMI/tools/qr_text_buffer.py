"""HMI 6.4.1 (EU, us-l, us-p; stays 6.4.1, not published yet): cardQR takes a WiFi code with an SSID and a password of
full length.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/qr_text_buffer.py <in.HMI> <out.HMI>
Input: a 6.4.1 project of any model (or the output of this script - it is idempotent). The output must not exist.

What and why. vaQR, the text handed to the 'qrcode' instruction, held 80 bytes: a longer text was cut and the code was
useless. The WiFi standard allows an SSID of 32 bytes and a passphrase of 63 characters:
  WIFI:T:WPA;S:<32>;P:<63>;H:true;     24 + 32 + 63 = 119 bytes
plus one backslash for each of \\ ; , : " inside SSID and password (buildWifiQrContent of the adapter).
  vaQR        txt_maxl 80 -> 151: room for 32 escaped characters. The upper end is the QR code of the display: the
              Nextion Editor Guide gives a maximum of 154 bytes for the QR component of the basic models (that is
              QR version 7, level L); 151 is the largest 4k-1 (no wasted RAM) below it. All 95 characters escaped
              (214 bytes) do not fit, not even in the 192 bytes of the bigger models.
  strCommand  txt_maxl 400 -> 511: the whole message. The text of the code is in it twice (the code and the line of
              text on the card), so a URL of full length took up to about 450 bytes; cut off, type2 is missing and no
              code is drawn.
The code is drawn by 'qrcode x,y,200,...,-1,8,vaQR.txt' - there is no QR object with a txt_maxl of its own. Receive
buffer (1023 bytes) and protocol (payload <= 1017) stay as they are, no code line changes.

RAM: + 68 (vaQR) + 108 (strCommand) = + 176 bytes, all models. The script prints the estimate of card_device.ram
before and after and stops above the limit.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from card_device import RAM_GLOBAL, RAM_LIMIT, detect_model, ram  # noqa: E402
from hmi import Hmi  # noqa: E402
from pagefile import Page  # noqa: E402

RELEASE = '6.4.1'
PAGE = 'cardQR'
SIZES = {'vaQR': (80, 151), 'strCommand': (400, 511)}


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    pages = {}
    for section, data in hmi.files.items():
        if section.endswith('.pa'):
            page = Page(data)
            pages[page.objs[0].name] = (section, page)
    model = detect_model({n: p for n, (_, p) in pages.items()})
    release = pages['pageStartup'][1].obj('tRelease').get('txt')
    if release != RELEASE:
        raise SystemExit(f'tRelease is {release!r}, expected {RELEASE}')
    section, page = pages[PAGE]
    before_bytes, before = page.bytes(), ram(page)
    for name, (old, new) in SIZES.items():
        o = page.obj(name)
        maxl = o.get('txt_maxl')
        if maxl not in (old, new):
            raise SystemExit(f'{PAGE}.{name}: txt_maxl {maxl}, expected {old} or {new}')
        o.set('txt_maxl', new)
        print(f'{model}: {PAGE}.{name} txt_maxl {maxl} -> {new}')
    after = ram(page)
    print(f'{model}: {PAGE} RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + before} -> '
          f'{RAM_GLOBAL + after} of {RAM_LIMIT}')
    if RAM_GLOBAL + after > RAM_LIMIT:
        raise SystemExit(f'{PAGE}: RAM {RAM_GLOBAL + after} > {RAM_LIMIT}')
    out_page = page.bytes()
    out = hmi.build({section: out_page}) if out_page != before_bytes else bytes(hmi.d)
    check = Hmi(out)
    check.check()
    for sec, data in check.files.items():
        if sec.endswith('.pa'):
            Page(data)  # round trip
    with open(target, 'wb') as f:
        f.write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
