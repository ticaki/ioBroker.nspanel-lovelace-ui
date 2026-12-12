"""HMI 6.4.0 (version stays): a thin separator line on 'screensaver5' (tiles) above the bottom row (weather items
e1..e5), like the bar t10 of 'screensaver' and 'screensaver3'.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_line.py HMI/nspanel-v6.4.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_line.py HMI/us-l/nspanel-us-l-v6.4.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_line.py HMI/us-p/nspanel-us-p-v6.4.0.HMI <out.HMI>
The output must not exist. Only screensaver5 changes; pageStartup.tRelease stays. A page that already has tLine stops
the script.

Object tLine: a copy of t10 of the page 'screensaver' of the same project (text object, sta 1 = solid colour, bco is
the line colour), txt "" and txt_maxl 2 (buffer 4 instead of 12 for the '|' of t10),
2 px high like t10 (the editor refuses a height below 2; the 1 px line tried on ss5 on 2026-12-05 was a raw 'fill').
Appended behind all objects.
  EU    x 10, y 214, 430 x 2  (over all five bottom tiles 0..449, 10 px in from both ends; rows 214..215 = the gap
        between tDate / f6Icon / f7Icon (..213) and e<n>Name (216..))
  us-l  the EU values moved by 15 px (x from e1Name)
  us-p  x 10, y 366, 300 x 2  (four bottom tiles 0..319; rows 366..367 below f5..f8Icon (..365), above e<n>Name (370..))
  y is the top of tNotifyHead in all three models.

Colour: field 14 of color~ (the adapter sends fgBar there for every screensaver; screensaver and screensaver3 read it
into t10.bco, screensaver5 ignored it so far) -> 'covx tTmp.txt,tLine.bco,0,0' at the end of the color block. No new
field, nothing changes for the adapter. An old adapter sends the same field. Until the first color~ the line has the
default of t10 (65535), as t10 on the other screensavers.

Notification: tNotifyHead starts on the row of the line. The line is hidden while a notification is shown and shown
again when it goes (every 'vis tNotifyHead,1' gets 'vis tLine,0' in front, every 'vis tNotifyHead,0' gets
'vis tLine,1' behind) - otherwise a redraw of the line would cut through the headline.

RAM: text object 9 + buffer 4 = 13 bytes (estimate, see reference_hmi_ram_model / indicator_long_press_release.py).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from indicator_long_press_release import RAM_GLOBAL, RAM_LIMIT  # noqa: E402
from pagefile import Page, block, find  # noqa: E402
from screensaver5_indicator_text import ram  # noqa: E402

PAGE = 'screensaver5'
NAME = 'tLine'
TEMPLATE_PAGE, TEMPLATE = 'screensaver', 't10'
COLOR_IF = 'if(tInstruction.txt=="color"&&tNotifyHead.txt==""&&tNotifyText.txt=="")'
BAR_FIELD = 14
INSET, HEIGHT, MAXL = 10, 2, 2


def indent(line):
    return line[:len(line) - len(line.lstrip())]


def patch_vis(lines):
    """line hidden while the notification is shown; returns the number of changed places"""
    out, count = [], 0
    for line in lines:
        s = line.strip()
        if s == 'vis tNotifyHead,1':
            out.append(f'{indent(line)}vis {NAME},0')
            out.append(line)
            count += 1
        elif s == 'vis tNotifyHead,0':
            out.append(line)
            out.append(f'{indent(line)}vis {NAME},1')
            count += 1
        else:
            out.append(line)
    lines[:] = out
    return count


def patch_page(page, template):
    if any(o.name == NAME for o in page.objs):
        raise SystemExit(f'{PAGE}: already has {NAME}')
    e1, head = page.obj('e1Name'), page.obj('tNotifyHead')
    names = {o.name for o in page.objs}
    count = sum(1 for n in range(1, 10) if f'e{n}Name' in names)
    if count not in (4, 5):
        raise SystemExit(f'{PAGE}: {count} bottom items, expected 5 (EU/us-l) or 4 (us-p)')
    width = count * e1.get('w')
    x, y, w = e1.get('x') + INSET, head.get('y'), width - 2 * INSET
    if y > e1.get('y') - HEIGHT:
        raise SystemExit(f'{PAGE}: tNotifyHead.y {y} not above e1Name.y {e1.get("y")}')

    line = template.copy()
    line.set('objname', NAME)
    line.geometry(x, y, w, HEIGHT)
    line.set('txt', '')
    line.set('txt_maxl', MAXL)
    for event in ('down', 'up'):
        try:
            line.set_code(event, [])
        except KeyError:
            pass
    page.objs.append(line)

    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    a, b = block(lines, find(lines, COLOR_IF))
    body = lines[a:b]
    if any(f'{NAME}.bco' in x for x in body):
        raise SystemExit('color: already sets the line')
    last = b - a - 1  # closing brace of the color block
    if body[last].strip() != '}':
        raise SystemExit('color: block does not end with }')
    i = indent(body[last]) + '  '
    body[last:last] = [f'{i}// field {BAR_FIELD}: colour of the separator line (fgBar, as t10 of screensaver/screensaver3)',
                       f'{i}spstr strCommand.txt,tTmp.txt,"~",{BAR_FIELD}',
                       f'{i}covx tTmp.txt,{NAME}.bco,0,0']
    lines[a:b] = body
    changed = patch_vis(lines)
    serial.set_code('timer', lines)
    for o in page.objs:
        for item in o.items:
            if item[0] == 'code' and not (o is serial and item[1] == 'timer'):
                changed += patch_vis(item[2])
    if changed < 3:
        raise SystemExit(f'{PAGE}: only {changed} vis tNotifyHead places found')
    return line, count, changed


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    pages = {}
    for s, d in hmi.files.items():
        if s.endswith('.pa'):
            p = Page(d)
            pages.setdefault(p.objs[0].name, []).append((s, p))
    if len(pages.get(PAGE, [])) != 1 or len(pages.get(TEMPLATE_PAGE, [])) != 1:
        raise SystemExit(f'pages {PAGE}/{TEMPLATE_PAGE} not found exactly once')
    section, page = pages[PAGE][0]
    template = pages[TEMPLATE_PAGE][0][1].obj(TEMPLATE)
    before = ram(page)
    line, count, changed = patch_page(page, template)
    after = ram(page)
    print(f'{PAGE} ({section}): {NAME} x {line.get("x")} y {line.get("y")} {line.get("w")} x {line.get("h")}, '
          f'{count} bottom tiles, colour = color~ field {BAR_FIELD}, {changed} vis places')
    print(f'RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + before} -> {RAM_GLOBAL + after} '
          f'of {RAM_LIMIT}')
    if RAM_GLOBAL + after > RAM_LIMIT:
        raise SystemExit('RAM limit')
    data = page.bytes()
    Page(data)
    out = hmi.build({section: data})
    check = Hmi(out)
    check.check()
    if Page(check.files[section]).bytes()[4:] != data[4:]:
        raise SystemExit('round trip of the written page differs')
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
