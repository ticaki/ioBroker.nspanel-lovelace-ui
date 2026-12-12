"""HMI 6.4.0 (version stays): the indicators of 'screensaver5' (tiles) can show a small layout 'icon on top, text
below' instead of the big icon centred in the tile - switched per view by bit 8 (256) of the long press mask.

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_indicator_text.py HMI/nspanel-v6.4.0.HMI <out.HMI> [--preview <dir>]
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_indicator_text.py HMI/us-l/nspanel-us-l-v6.4.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/screensaver5_indicator_text.py HMI/us-p/nspanel-us-p-v6.4.0.HMI <out.HMI>
Input: a 6.4.0 project (EU, us-l or us-p). Needed on screensaver5: the code of indicator_long_press_mask.py (mask in
vaLPMask from field 73), the font suffix code with tFIcon and the ack of display_ack.py. The later generators of 6.2.0 -
6.4.0 (indicator_long_press_release.py, notify_blink.py, screensaver_standby_event.py, the clock blinking of
statusUpdate field 7, heading_font_suffix.py, ...) do not touch the indicator blocks; the script checks its anchors and
stops when one is not as expected. The output must not exist. The model follows from the page: 7 indicators with
90 x 107 tiles = EU / us-l (us-l is the EU page moved by 15 px: same geometry, the x of the objects is taken from
f<n>Icon), 8 indicators with 80 x 128 tiles = us-p. A page that already has f1Top/vaTxtMode stops the script.
Only screensaver5 changes; pageStartup.tRelease stays (the maintainer decides the version). screensaver2 ignores bit 8.
heading_font_suffix.py finds nothing to change on the output (screensaver5 has no tHeading).
With --preview <dir> the script also writes a mock-up PNG of the page in the text layout (example values, drawn with
the fonts of the project like card_device.py), file hmi-[<model>-]screensaver5-text.png.

Protocol
  weatherUpdate~<bottom slots>~<indicator slots>~<mask>, every slot type~id~icon~color~name~value:
    EU / us-l  indicator j (0..6): id 32+6j, icon 33+6j, color 34+6j, value 36+6j; mask field 73
    us-p       indicator j (0..7): id 26+6j, icon 27+6j, color 28+6j, value 30+6j; mask field 73
  mask bits 0..7: long press of indicator N (bit N-1), unchanged (indicator_long_press_mask.py).
  mask bit 8 (256): text layout for the affected indicators - EU/us-l f1..f5 (the top row; f6/f7 beside the clock always
    keep the big icon), us-p all 8. One switch for the whole view, never per indicator: a row of icons in the middle
    and on top next to each other would look like a staircase. Not set (or an old adapter / NSPanelTs: field empty or
    < 256) -> the layout as before. Old TFTs ignore the bit (they only test bits 0..7).
  text layout: the icon field of the slot (with the font suffix '¬<font id>' like f<n>Icon, default font 4) and
    its colour go into f<n>Top, the value field of the slot into f<n>Txt (empty text is normal, the icon stays on
    top). f<n>Icon stays empty below them; its down/up code, the id entn<n> and the long press are unchanged.
  touch: a visible object with tsw 0 does NOT pass a touch on to f<n>Icon below it (Nextion simulator, compiled EU TFT:
    a tap or long press on f1Top/f1Txt sent nothing, only the free strip of the tile below the text reacted). So
    f<n>Top and f<n>Txt forward their events to f<n>Icon of the same tile: down 'click f<n>Icon,1', up
    'click f<n>Icon,0' - the way card_device.py and the swipe strips (swipe_release_fix.py) forward a touch. The
    forwarded down runs exactly the code of f<n>Icon (tLPId=entn<n>, long press bit of vaLPMask, vaWake, tmLP); that
    code only names the tile through entn<n> and its mask bit, never the touched object, so it is right for every
    object of the tile. The release (tap/long press with the tap count, the clock blink of tmLP/vaLPOn) is done by
    tc0 up for every touch on the page, as before. f<n>Icon up is empty today; forwarding it keeps a later up code
    working. Copying the code instead would have to be kept in step with every later generator of f<n>Icon.
  The colour of f<n>Txt is the one of the values of the bottom items (color~ 10..13, f<n>Txt.pco=e<m>Val.pco after
    e<m>Val got its colour: EU/us-l f1..f5 -> e1..e5Val (e5 uses 13 like before), us-p f1..f4 and f5..f8 -> e1..e4Val
    of the same column) - one line per indicator, no RAM.

Geometry of the new objects (text objects, copies of f1Icon with the forwarding code above, sta 1 like f<n>Icon):
                 f<n>Top (icon)                               f<n>Txt (text)
  EU   f1..f5    x = 90k, y 0, 90 x 68, font 4, xcen 1, ycen 0  x = 90k, y 68, 90 x 26, font 0, xcen 1, ycen 0
  us-l f1..f5    the EU values, x = 15 + 90k (x of f<n>Icon)
  us-p f1..f4    x = 80k, y 4, 80 x 80, font 4, xcen 1, ycen 0  x = 80k, y 84, 80 x 32, font 2, xcen 1, ycen 1
  us-p f5..f8    x = 80k, y 242, 80 x 80                         x = 80k, y 322, 80 x 32
  The tile f<n>Icon keeps its rectangle (EU/us-l 90 x 107, us-p 80 x 128).
  EU / us-l (second layout, accepted on the panel as ss5text2): icon box 68 high - the icons of font 4 (80 px) draw at
  most down to row 65, nothing is clipped (Nextion clips a glyph at the box edge, confirmed on the panel). Below it
  24 px text (font 0) top-aligned in a 26 px box: about 13 px from the lower edge of the icon to the capitals. 68 + 26
  = 94 of 107. us-l always follows EU (maintainer, 2026-12-11).
  us-p (first layout, ss5text1, stays): icon box 80 + 32 px text (font 2, centred) = 112 of 128, 4 px from the top of
  the tile, 12 px to the clock (f1..f4) or to the bottom items / notification (f5..f8).
  txt_maxl (text objects: buffer ceil((txt_maxl + 2) / 4) * 4, so 4k-2 wastes nothing): f<n>Top 14 (16 bytes like
  f<n>Icon with 11 - the icon field must not hold less in the text layout than f<n>Icon, and 16 bytes take 14), f<n>Txt 14
  (16 bytes; the adapter cuts the text to 14 UTF-8 bytes at a character border, a 90 px tile shows ~7 characters of
  font 0 anyway). isbr 0. Font 0/2 = 24/32 px text (us-p: its own variant, the adapter measures with the width table of
  the model).
  The new objects are appended behind all objects (behind f<n>Icon: drawn after it when the page is built; ids of the
  existing objects stay). Further vaTxtMode, a copy of vaTap (local number variable): the layout drawn now, 0/1.

Code (screensaver5 only):
  load          hides the new fields (vis 0, before the first draw: the page looks as before until a weatherUpdate
                with bit 8 arrives) and switches their touch off (tsw 0 - hidden they must not take a touch from
                f<n>Icon; besides vis 0 the tsw makes sure of it); after f<n>Icon.bco the new fields get the
                background of the pageType colours too.
  tmSerial      weatherUpdate: the mask is read at the start of the indicator part instead of at its end (the bit
                must be known before the first indicator; same value, same field). Then: layout changed
                (bit 8 != vaTxtMode)? to text: f<n>Icon.txt="" (it repaints its whole tile with its background), then
                vis f<n>Top/f<n>Txt 1 and tsw 1 (they take the touch of their area and forward it). Back: vis 0 and
                tsw 0, their texts emptied while hidden (no redraw), f<n>Icon gets its
                icon again in its own block (every assignment redraws the whole tile). Per affected indicator, after the
                font suffix is parsed (sys1, tFIcon): text layout -> font (only when it differs), colour, icon into
                f<n>Top, value into f<n>Txt; else exactly the code as before (f<n>Icon). f<n>Icon therefore always
                draws before the new fields. The vis calls run only when the layout changes - no extra redraw per
                update, and a hidden object neither draws nor takes a touch.
                color: after f<n>Icon.bco (only when the background changes) f<n>Top/f<n>Txt.bco, at the end
                f<n>Txt.pco=e<m>Val.pco. A hidden object does not redraw on an assignment.
  Other writers of f<n>Icon, checked on 6.4.0: load (bco only, before the first draw -> handled), color~ bco (handled),
  the down code of f<n>Icon / tc0 / tmLP / tmBlink / wake (click tc0) write no attribute of f<n>Icon or the tiles
  (tmLP and tmBlink only tTime.pco), the standby event (load, tmSleep, tmSerial) and tmNotBg (tNotifyHead/Text.bco)
  neither. notify~ covers only the bottom row (EU/us-l y 214.., us-p y 366..): no overlap with the affected tiles, and
  weatherUpdate/color~ are skipped while it is shown (then vaTxtMode keeps its value).
  pageType~ (popups, long press targets) leaves the page; coming back runs load (hidden, vaTxtMode 0) and the next
  weatherUpdate draws the layout again. No 'ref' of f<n>Icon anywhere on the page.

RAM: per indicator two text objects (9 + 16 and 9 + 16 bytes) = 50, plus vaTxtMode 5 - EU/us-l about +255, us-p
about +405. The script prints the estimate before and after (ram() below: base cost per object type as
indicator_long_press_release.py, text buffers with the formula of text objects / variables) and stops above 3584.

To check (maintainer):
  - compile in the editor (no 'Component overlap' expected: the new rectangles differ from f<n>Icon), page RAM.
  - touch in the text layout (mask 256 + long press bits): a tap on f<n>Top, on f<n>Txt and on the free strip below
    the text sends event,buttonPress2,<entn<n>>,button,<taps>; a long press (its bit set) blinks the clock and sends
    buttonPress3 on release; without its bit no blink, the release is a tap. Same for f1..f5 (us-p f1..f8).
  - without bit 8 (hidden fields): every tap and long press on the tiles as before, nothing taken by the hidden fields;
    also after switching text -> back.
  - a swipe starting on f<n>Top/f<n>Txt sends only the swipe; the first touch of a dark display only wakes it.
  - icon box 68 px (EU, us-l), 80 px (us-p): no icon cut at the bottom.
  - colours: icon = colour of the slot, text = colour of the bottom values (color~ 10..13).
  - switching both ways (bit 8 on/off) leaves no remains of the other layout.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from indicator_long_press_release import RAM_BASE, RAM_GLOBAL, RAM_LIMIT, VAR_TYPE, var_obj  # noqa: E402
from pagefile import Page, block, find  # noqa: E402
from screensaver5 import text_obj  # noqa: E402

PAGE = 'screensaver5'
BIT = 256
MODE = 'vaTxtMode'
MASK = 'vaLPMask'
TEMPLATE = 'vaTap'
MASK_FIELD = 73
TOP_MAXL, TXT_MAXL = 14, 14  # text objects: 4k-2, f<n>Top not less than f<n>Icon (11)
ICON_FONT = 4
WEATHER_IF = 'if(tInstruction.txt=="weatherUpdate"&&tNotifyHead.txt==""&&tNotifyText.txt=="")'
COLOR_IF = 'if(tInstruction.txt=="color"&&tNotifyHead.txt==""&&tNotifyText.txt=="")'
MASK_COMMENT = '// bit mask of the indicators with a long press (bit N-1 = indicator N), empty -> 0'
ICON = re.compile(r'f(\d+)Icon')
ENTN = re.compile(r'spstr strCommand\.txt,entn(\d+)\.txt,"~",(\d+)')
VAL_PCO = re.compile(r'covx tTmp\.txt,e(\d+)Val\.pco,0,0')

# model: (indicator count, tile w, tile h) -> affected indicators, rectangles relative to the tile
MODELS = {
    (7, 90, 107): ('eu', range(1, 6)),     # us-l: same tiles moved by 15 px, x from f<n>Icon, EU geometry
    (8, 80, 128): ('us-p', range(1, 9)),
}
# per tile layout, relative to the tile: f<n>Top (dy, h, ycen), f<n>Txt (dy, h, font, ycen); the font of f<n>Top is
# ICON_FONT. us-l uses the EU values (it always follows EU), only x differs (taken from f<n>Icon).
GEOMETRY = {
    'eu': ((0, 68, 0), (68, 26, 0, 0)),    # second layout: 24 px text close to the icon
    'us-p': ((4, 80, 0), (84, 32, 2, 1)),  # first layout: 32 px text
}
TEXT_TYPES = (116, 98)  # text, button: buffer ceil((txt_maxl + 2) / 4) * 4


def buffer_cost(o):
    """text buffer of an object: text/button ceil((txt_maxl + 2) / 4) * 4, string variable ceil((txt_maxl + 1) / 4) * 4"""
    if not o.has('txt_maxl') or (o.get('type') == VAR_TYPE and o.get('sta') != 1):
        return 0
    extra = 2 if o.get('type') in TEXT_TYPES else 1
    return (o.get('txt_maxl') + extra + 3) // 4 * 4


def ram(page):
    """estimated RAM of the page without the global part (base cost per type as indicator_long_press_release.py)"""
    total = 0
    for o in page.objs:
        kind = o.get('type')
        if kind not in RAM_BASE:
            raise SystemExit(f'{page.objs[0].name}.{o.name}: no RAM base for type {kind}')
        total += RAM_BASE[kind] + buffer_cost(o)
    return total


def top(n):
    return f'f{n}Top'


def txt(n):
    return f'f{n}Txt'


def indent(line):
    return line[:len(line) - len(line.lstrip())]


def mode_lines(ind, numbers):
    """in front of the first indicator: switch the layout when bit 8 changed"""
    i = ind
    out = [
        f'{i}// bit 8 ({BIT}) of the mask: indicators {",".join(f"f{n}" for n in numbers)} as icon on top + value below',
        f'{i}// (f<n>Top/f<n>Txt) instead of the big icon - for the whole view; {MODE} = layout drawn now',
        f'{i}sys0={MASK}.val&{BIT}',
        f'{i}if(sys0!=0)',
        f'{i}{{',
        f'{i}  sys0=1',
        f'{i}}}',
        f'{i}if(sys0!={MODE}.val)',
        f'{i}{{',
        f'{i}  {MODE}.val=sys0',
        f'{i}  if(sys0==1)',
        f'{i}  {{',
        f'{i}    // the tile repaints itself empty first, then the fields on top of it are shown',
    ]
    for n in numbers:
        out += [f'{i}    f{n}Icon.txt=""', f'{i}    vis {top(n)},1', f'{i}    vis {txt(n)},1',
                f'{i}    tsw {top(n)},1', f'{i}    tsw {txt(n)},1']
    out += [
        f'{i}  }}else',
        f'{i}  {{',
        f'{i}    // hidden fields do not redraw: f<n>Icon below paints its whole tile again; no touch while hidden',
    ]
    for n in numbers:
        out += [f'{i}    vis {top(n)},0', f'{i}    vis {txt(n)},0', f'{i}    tsw {top(n)},0', f'{i}    tsw {txt(n)},0',
                f'{i}    {top(n)}.txt=""', f'{i}    {txt(n)}.txt=""']
    out += [f'{i}  }}', f'{i}}}']
    return out



def text_branch(ind, n, color_field, value_field):
    i = ind
    return [
        f'{i}if({MODE}.val==1)',
        f'{i}{{',
        f'{i}  // text layout: icon in {top(n)}, the value of the slot in {txt(n)}; f{n}Icon stays empty below them',
        f'{i}  if({top(n)}.font!=sys1)',
        f'{i}  {{',
        f'{i}    {top(n)}.font=sys1',
        f'{i}  }}',
        f'{i}  spstr strCommand.txt,tTmp.txt,"~",{color_field}',
        f'{i}  covx tTmp.txt,{top(n)}.pco,0,0',
        f'{i}  {top(n)}.txt=tFIcon.txt',
        f'{i}  spstr strCommand.txt,{txt(n)}.txt,"~",{value_field}',
        f'{i}}}else',
        f'{i}{{',
    ]


def patch_weather(lines, numbers):
    a, b = block(lines, find(lines, WEATHER_IF))
    body = lines[a:b]
    # the mask block, moved in front of the first indicator
    c = find(body, MASK_COMMENT)
    if body[c + 1].strip() != f'spstr strCommand.txt,tTmp.txt,"~",{MASK_FIELD}':
        raise SystemExit('weatherUpdate: the mask is not read from field 73 behind its comment')
    _, e = block(body, c + 2)
    mask = body[c:e]
    if not any(f'covx tTmp.txt,{MASK}.val,0,0' in x for x in mask):
        raise SystemExit('weatherUpdate: mask block without vaLPMask')
    del body[c:e]
    first = next(k for k, x in enumerate(body) if ENTN.search(x))
    ind = indent(body[first])
    body[first:first] = mask + mode_lines(ind, numbers)

    for n in numbers:
        k = next(k for k, x in enumerate(body) if (m := ENTN.search(x)) and int(m.group(1)) == n)
        entn_field = int(ENTN.search(body[k]).group(2))
        start = find(body, f'if(f{n}Icon.font!=sys1)', k)
        end = find(body, f'f{n}Icon.txt=tFIcon.txt', start)
        old = body[start:end + 1]
        expect = [f'if(f{n}Icon.font!=sys1)', '{', f'f{n}Icon.font=sys1', '}',
                  f'spstr strCommand.txt,tTmp.txt,"~",{entn_field + 2}', f'covx tTmp.txt,f{n}Icon.pco,0,0',
                  f'f{n}Icon.txt=tFIcon.txt']
        if [x.strip() for x in old] != expect:
            raise SystemExit(f'weatherUpdate: f{n}Icon block is not the one of 6.3.0/6.4.0: {old}')
        i = indent(body[start])
        new = text_branch(i, n, entn_field + 2, entn_field + 4) + ['  ' + x for x in old] + [f'{i}}}']
        body[start:end + 1] = new
    lines[a:b] = body


def patch_color(lines, numbers, column):
    a, b = block(lines, find(lines, COLOR_IF))
    body = lines[a:b]
    last = max(k for k, x in enumerate(body) if re.fullmatch(r'f\d+Icon\.bco=tTime\.bco', x.strip()))
    i = indent(body[last])
    body[last + 1:last + 1] = [f'{i}{name}.bco=tTime.bco' for n in numbers for name in (top(n), txt(n))]
    vals = [k for k, x in enumerate(body) if VAL_PCO.search(x)]
    if not vals:
        raise SystemExit('color: no value colours e<n>Val.pco')
    i = indent(body[vals[-1]])
    body[vals[-1] + 1:vals[-1] + 1] = [f'{i}{txt(n)}.pco=e{column(n)}Val.pco' for n in numbers]
    lines[a:b] = body


def patch_load(page, numbers):
    load = page.objs[0].code('load')
    last = max(k for k, x in enumerate(load) if re.fullmatch(r'f\d+Icon\.bco=tTime\.bco', x.strip()))
    i = indent(load[last])
    load[last + 1:last + 1] = [f'{i}{name}.bco=tTime.bco' for n in numbers for name in (top(n), txt(n))]
    k = find(load, 'vis tNotifyText,0')
    add = ['// indicator text layout (bit 8 of the mask): hidden and without touch until a weatherUpdate asks for it']
    for n in numbers:
        add += [f'vis {top(n)},0', f'vis {txt(n)},0', f'tsw {top(n)},0', f'tsw {txt(n)},0']
    load[k + 1:k + 1] = add
    page.objs[0].set_code('load', load)


def patch_page(page):
    names = {o.name for o in page.objs}
    if MODE in names or 'f1Top' in names or 'f1Txt' in names:
        raise SystemExit(f'{PAGE}: already has the text layout ({MODE}/f1Top)')
    icons = sorted((int(m.group(1)), o) for o in page.objs for m in [ICON.fullmatch(o.name)] if m)
    key = (len(icons), icons[0][1].get('w'), icons[0][1].get('h'))
    if key not in MODELS:
        raise SystemExit(f'{PAGE}: unknown layout {key} (indicators, tile w, tile h)')
    model, numbers = MODELS[key]
    numbers = list(numbers)
    if model == 'eu' and icons[0][1].get('x') == 15:
        model = 'us-l'
    (top_dy, top_h, top_ycen), (txt_dy, txt_h, txt_font, txt_ycen) = GEOMETRY['us-p' if model == 'us-p' else 'eu']
    columns = 5 if model != 'us-p' else 4

    def column(n):
        return (n - 1) % columns + 1

    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    patch_weather(lines, numbers)
    patch_color(lines, numbers, column)
    serial.set_code('timer', lines)
    patch_load(page, numbers)

    template = page.obj('f1Icon')
    added = []
    for n in numbers:
        cell = page.obj(f'f{n}Icon')
        x, y, w = cell.get('x'), cell.get('y'), cell.get('w')
        t = text_obj(template, top(n), x, y + top_dy, w, top_h, ICON_FONT, TOP_MAXL, xcen=1, ycen=top_ycen)
        v = text_obj(template, txt(n), x, y + txt_dy, w, txt_h, txt_font, TXT_MAXL, xcen=1, ycen=txt_ycen)
        if not cell.code('down'):
            raise SystemExit(f'f{n}Icon has no down code to forward to')
        for o in (t, v):
            o.set('isbr', 0)
            # a visible object with tsw 0 does not pass the touch to f<n>Icon below: forward it (see docstring)
            o.set_code('down', [f'click f{n}Icon,1'])
            o.set_code('up', [f'click f{n}Icon,0'])
        added += [t, v]
    page.objs += added
    page.objs.append(var_obj(page.obj(TEMPLATE), MODE))
    return model, numbers, added


# ---------------------------------------------------------------- preview (PNG mock-up, text layout)

EXAMPLE = [('thermometer', (255, 140, 0), '21,5°C'), ('water-percent', (0, 160, 255), '48 %'),
           ('window-open-variant', (255, 220, 0), 'offen'), ('lightbulb', (255, 220, 0), ''),
           ('flash', (0, 220, 0), '1,2 kW'), ('lock', (0, 220, 0), 'zu'), ('trash-can', (255, 255, 255), 'Mo.'),
           ('car', (255, 255, 255), '78 %')]
BOTTOM = [('Mo.', 'weather-sunny', '12°'), ('Di.', 'weather-cloudy', '9°'), ('Mi.', 'weather-rainy', '7°'),
          ('Do.', 'weather-partly-cloudy', '10°'), ('Fr.', 'weather-sunny', '13°')]


def preview(hmi, page, model, numbers, out_dir):
    from card_device import Canvas, clip_bytes, color565, icon_codes, main_entries, rgb565  # noqa: E402
    from zilib import Zi  # noqa: E402
    fonts = [Zi(hmi.files[s]) for s in main_entries(hmi.files['main.HMI'], 'zi')]
    icons = icon_codes()
    objs = {o.name: o for o in page.objs}
    size = (320, 480) if model == 'us-p' else (480, 320)
    bg = rgb565(color565(0, 0, 0))
    fg = (255, 255, 255)
    cv = Canvas(size[0], size[1], bg)

    def put(name, s, color=fg):
        o = objs[name]
        cv.text(fonts, (o.get('x'), o.get('y'), o.get('w'), o.get('h')), o.get('font'),
                clip_bytes(s, o.get('txt_maxl')), color, o.get('xcen'), o.get('ycen'))

    put('tTime', '12:34')
    put('tDate', 'Samstag, 5. Dezember')
    for k in range(5 if model != 'us-p' else 4):
        name, icon, value = BOTTOM[k]
        put(f'e{k + 1}Name', name)
        put(f'e{k + 1}Icon', icons[icon])
        put(f'e{k + 1}Val', value)
    for j, (icon, color, value) in enumerate(EXAMPLE, 1):
        if f'f{j}Icon' not in objs:
            continue
        if j in numbers:
            put(top(j), icons[icon], color)
            put(txt(j), value)
        else:
            put(f'f{j}Icon', icons[icon], color)
    if model != 'us-p':
        x0, x1 = (0, 449) if model == 'eu' else (15, 464)
        for yy in range(size[1]):
            for xx in list(range(0, x0)) + list(range(x1 + 1, size[0])):
                if (xx + yy) % 8 < 4:
                    cv.px[yy * size[0] + xx] = [90, 90, 90]
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f'hmi-{"" if model == "eu" else model + "-"}screensaver5-text.png')
    cv.png(path)
    print(f'preview {path}' + (f' (missing glyphs: {sorted(cv.missing)})' if cv.missing else ''))


def main(source, target, preview_dir=None):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    found = [(s, Page(d)) for s, d in hmi.files.items() if s.endswith('.pa') and Page(d).objs[0].name == PAGE]
    if len(found) != 1:
        raise SystemExit(f'page {PAGE} found {len(found)} times')
    section, page = found[0]
    before = ram(page)
    model, numbers, added = patch_page(page)
    after = ram(page)
    total = RAM_GLOBAL + after
    print(f'{model}: {PAGE} ({section}) text layout for f{numbers[0]}..f{numbers[-1]}, {len(added) + 1} new objects')
    for o in added:
        print(f'  {o.name:7} x {o.get("x"):3} y {o.get("y"):3} {o.get("w")} x {o.get("h"):3} font {o.get("font")} '
              f'xcen {o.get("xcen")} ycen {o.get("ycen")} txt_maxl {o.get("txt_maxl")}')
    print(f'RAM (estimate) page {before} -> {after}, with global {RAM_GLOBAL + before} -> {total} of {RAM_LIMIT}')
    if total > RAM_LIMIT:
        raise SystemExit(f'{PAGE}: RAM {total} > {RAM_LIMIT}')
    data = page.bytes()
    Page(data)  # round trip
    out = hmi.build({section: data})
    check = Hmi(out)
    check.check()
    if Page(check.files[section]).bytes()[4:] != data[4:]:
        raise SystemExit('round trip of the written page differs')
    open(target, 'wb').write(out)
    print(f'{target}: {len(hmi.d)} -> {len(out)} bytes')
    if preview_dir:
        preview(check, Page(check.files[section]), model, numbers, preview_dir)


if __name__ == '__main__':
    args = sys.argv[1:]
    pdir = None
    if '--preview' in args:
        k = args.index('--preview')
        pdir = args[k + 1]
        del args[k:k + 2]
    if len(args) != 2:
        raise SystemExit(__doc__)
    main(args[0], args[1], pdir)
