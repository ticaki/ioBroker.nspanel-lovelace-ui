"""HMI 6.4.0 (first step of the 6.4.0 chain, tRelease stays 6.3.0 here): cardPower - a tile can show icon and value
alone, the "value tile": no flow line, no dot, no name; the value sits on the line of the icon, where the flow line
was (issue #944).

Usage (from the repository root):
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/power_value_tiles.py HMI/nspanel-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/power_value_tiles.py HMI/us-l/nspanel-us-l-v6.3.0.HMI <out.HMI>
  PYTHONDONTWRITEBYTECODE=1 python3 HMI/tools/power_value_tiles.py HMI/us-p/nspanel-us-p-v6.3.0.HMI <out.HMI>
Input: the published 6.3.0 project of any model (the end of the device page chain, card_device.py); the model is
taken from the page itself (portrait or landscape, measured on the objects), not from the file name. The output must
not exist.
A second run stops at the objects it would add (not a no-op).

Protocol: entityUpd of cardPower gets one more field at its end, 70, behind the speed of the sixth tile (69): the bit
mask of the value tiles as a decimal number, bit N = tile N (t<N>Icon, N = 0..5): leftTop 1, leftMiddle 2,
leftBottom 4, rightTop 8, rightMiddle 16, rightBottom 32. An empty or missing field (older adapter, the script
NSPanelTs) gives 0 = every tile as before. The adapter sends the field only when a bit is set and only to a TFT that
reads it (src/lib/pages/pagePower.ts, POWER_VALUE_TILE_MASK_MIN_VERSION); an older TFT ignores the field.

tmSerial, branch entityUpd: in front of the first tile the field is read into vaValMask (empty -> 0). Per tile N the
block 'if(t<N>Icon.txt!="")' is replaced: sys1 = vaValMask.val & bit (if() takes no expressions, sys0 is in use by
the navigation part of the branch and by every send, sys1 is free in the whole branch) and then
  bit set    t<N>Speed.val=0 - tm0 refreshes the hidden t<N>u every 100 ms while the speed is not 0 and a refresh of
             a hidden text paints its box with the background: it would erase the lower edge of the new text -
             t<N>v.txt = field 33+7N (the value, the same the adapter sends for t<N>u), vis h<N>,0 / t<N>o,0 /
             t<N>u,0, then vis t<N>v,1 (hide first, then show: the appended objects are drawn last)
  bit clear  vis t<N>v,0, then t<N>o,1 / t<N>u,1 / h<N>,1 - t<N>o was never switched before (it is always set,
             hidden only by an empty text); now it comes back without a reload when a tile leaves the value view
  no icon    everything off as before, plus t<N>v
On us-p t<N>o is a string variable (txt_maxl 1, never drawn): 'vis' on a variable compiles and does nothing, the code
is the same on every model.

New objects, appended as the last ones (the ids of the existing objects do not move; cardPower.load initialises
b[0..53] only, so the theme colours of the new texts are set by twelve lines behind that loop, with 'vis ..,0'):
  vaValMask       copy of vLPNavState (local number variable, value 0, no code)
  t0v .. t5v      copies of t<N>u: text, font 0, centred, one line, txt_maxl 15 (-1234.5 kWh is 11 characters; us-p
                  gets the value in two lines from the adapter, CR LF, when it does not fit 80 px)
  geometry        from the objects of the page - landscape (EU, us-l): x and w of the slider h<N>, from the top of
                  t<N>o to the bottom of t<N>u, i.e. 120x75 centred on the line of the icon; portrait (us-p): x and w
                  of t<N>u, y and h of the slider, i.e. 80x72 in the column of the icon (beside the icon there are
                  only 20 px). None of the rectangles is identical with an existing one (no editor warning), they
                  overlap only h<N>, t<N>o and t<N>u, which are hidden while t<N>v is shown.
RAM: seven objects (six texts of 25 bytes, one variable of 5), estimate printed before and after; cardPower had
843 (EU, us-l) / 987 (us-p) bytes to spare. pageStartup.tRelease stays 6.3.0 - the 6.4.0 chain goes on with
screensaver_standby_event.py and notify3_icon_blink.py, which raises it to 6.4.0. HMI/Readme.md documents field 70.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hmi import Hmi  # noqa: E402
from pagefile import Page, block  # noqa: E402
from screensaver5 import text_cost  # noqa: E402

PAGE = 'cardPower'
FIELD = 70
TILES = 6
MASK = 'vaValMask'
MASK_TEMPLATE = 'vLPNavState'
VAR_TYPE = 52
TEXT_TYPE = 116
NEW_MAXL = 15
ENTITY_IF = 'if(tInstruction.txt=="entityUpd")'
SPSTR = re.compile(r'spstr strCommand\.txt,(\S+?)\.txt,"~",(\d+)')
LOOP = re.compile(r'for\(sys0=0;sys0<\d+;sys0\+\+\)')
RAM_GLOBAL = 436
RAM_LIMIT = 3584


def ram(page):
    """estimate (reference-hmi-ram-model, as card_device.py): 9 for the page, ~7 per object, plus the text buffers"""
    total = 9 + 7 * (len(page.objs) - 1)
    for o in page.objs:
        if o.has('txt_maxl') and (o.get('type') != VAR_TYPE or o.get('sta') == 1):
            total += text_cost(o.get('txt_maxl'))
    return total


def ungroup(o):
    """a copy does not belong to the editor group of its template"""
    for att in ('groupid0', 'groupid1'):
        if o.has(att) and o.get(att):
            o.set(att, 0)
    return o


def value_name(n):
    return f't{n}v'


def old_vis(n):
    """the block of tile n as the editor has it (6.2.0 and 6.3.0), stripped"""
    return [f'if(t{n}Icon.txt!="")', '{', f'vis t{n}Icon,1', f'vis t{n}u,1', f'vis h{n},1', '}else', '{',
            f'vis t{n}Icon,0', f'vis t{n}u,0', f'vis h{n},0', '}']


def new_vis(n, ind):
    """the block of tile n with the value view"""
    v = value_name(n)
    return [ind + x for x in (
        f'// value tile (bit {n} of field {FIELD}): icon and value on one line, no flow line, no dot, no name',
        f'sys1={MASK}.val&{1 << n}',
        f'if(t{n}Icon.txt!="")',
        '{',
        f'  vis t{n}Icon,1',
        '  if(sys1!=0)',
        '  {',
        f'    // tm0 refreshes t{n}u while the speed is not 0 - a refresh of the hidden text would erase {v}',
        f'    t{n}Speed.val=0',
        f'    spstr strCommand.txt,{v}.txt,"~",{33 + 7 * n}',
        f'    vis h{n},0',
        f'    vis t{n}o,0',
        f'    vis t{n}u,0',
        f'    vis {v},1',
        '  }else',
        '  {',
        f'    vis {v},0',
        f'    vis t{n}o,1',
        f'    vis t{n}u,1',
        f'    vis h{n},1',
        '  }',
        '}else',
        '{',
        f'  vis t{n}Icon,0',
        f'  vis {v},0',
        f'  vis t{n}o,0',
        f'  vis t{n}u,0',
        f'  vis h{n},0',
        '}',
    )]


def mask_lines(ind):
    """in front of the first tile: the mask, empty or missing -> 0"""
    return [ind + x for x in (
        f'// bit mask of the value tiles (bit N = tile N), field {FIELD}; empty or missing -> 0',
        f'spstr strCommand.txt,tTmp.txt,"~",{FIELD}',
        'if(tTmp.txt=="")',
        '{',
        f'  {MASK}.val=0',
        '}else',
        '{',
        f'  covx tTmp.txt,{MASK}.val,0,0',
        '}',
    )]


def geometry(page, n):
    """(x, y, w, h) of the value text of tile n, measured on the objects of the page"""
    slider, value, name = page.obj(f'h{n}'), page.obj(f't{n}u'), page.obj(f't{n}o')
    portrait = page.objs[0].get('h') > page.objs[0].get('w')
    if portrait:
        return value.get('x'), slider.get('y'), value.get('w'), slider.get('h')
    top = name.get('y')
    bottom = value.get('y') + value.get('h')
    return slider.get('x'), top, slider.get('w'), bottom - top


def make_value_text(template, name, geo):
    """a copy of t<N>u with the geometry of the value tile"""
    if template.get('type') != TEXT_TYPE:
        raise SystemExit(f'{template.name} is not a text')
    o = ungroup(template.copy())
    o.set('objname', name)
    o.geometry(*geo)
    o.set('txt', '')
    o.set('txt_maxl', NEW_MAXL)
    o.set('xcen', 1)
    o.set('ycen', 1)
    o.set('isbr', 0)
    return o


def make_mask_var(template):
    if template.get('type') != VAR_TYPE or template.get('sta') != 0 or template.get('vscope') != 0:
        raise SystemExit(f'{MASK_TEMPLATE} is not a local number variable')
    if any(kind == 'code' for kind, _, _ in template.items):
        raise SystemExit(f'{MASK_TEMPLATE} has code')
    o = template.copy()
    o.set('objname', MASK)
    o.set('val', 0)
    return o


def indent_of(line):
    return line[:len(line) - len(line.lstrip())]


def patch_page(page):
    names = [o.name for o in page.objs]
    new_names = [MASK] + [value_name(n) for n in range(TILES)]
    present = [x for x in new_names if x in names]
    if present:
        raise SystemExit(f'{PAGE}: {present} exist - already patched')
    for n in range(TILES):
        for need in (f't{n}Icon', f'h{n}', f't{n}u', f't{n}o', f't{n}Speed'):
            if names.count(need) != 1:
                raise SystemExit(f'{PAGE}: {names.count(need)} objects {need}, expected 1')
    code_lines = [line for o in page.objs for kind, _, lines in o.items if kind == 'code' for line in lines]
    if any(MASK in line or re.search(r'\bt[0-5]v\b', line) for line in code_lines):
        raise SystemExit(f'{PAGE}: code already uses {MASK} or t<N>v')

    serial = page.obj('tmSerial')
    lines = serial.code('timer')
    starts = [i for i, line in enumerate(lines) if line.strip() == ENTITY_IF]
    if len(starts) != 1:
        raise SystemExit(f'{PAGE}.tmSerial: entityUpd branch found {len(starts)} times')
    a, b = block(lines, starts[0])
    fields = [int(m.group(2)) for line in lines[a:b] for m in [SPSTR.search(line)] if m]
    if max(fields) != FIELD - 1:
        raise SystemExit(f'{PAGE}.tmSerial: entityUpd reads up to field {max(fields)}, expected {FIELD - 1}')
    # the tile blocks, from the last to the first so the indices in front stay valid
    for n in reversed(range(TILES)):
        heads = [i for i in range(a, b) if lines[i].strip() == f'if(t{n}Icon.txt!="")']
        if len(heads) != 1:
            raise SystemExit(f'{PAGE}.tmSerial: block of tile {n} found {len(heads)} times')
        s, e = block(lines, heads[0])
        if [x.strip() for x in lines[s:e]] != old_vis(n):
            raise SystemExit(f'{PAGE}.tmSerial: block of tile {n} is not the known one: {lines[s:e]!r}')
        lines[s:e] = new_vis(n, indent_of(lines[s]))
    # the mask is read in front of the first tile (its iconColor is field 31, with a comment line in front)
    first = [i for i in range(a, b) for m in [SPSTR.search(lines[i])] if m and int(m.group(2)) == 31]
    if len(first) != 1:
        raise SystemExit(f'{PAGE}.tmSerial: field 31 (iconColor of tile 0) read {len(first)} times')
    at = first[0]
    if lines[at - 1].strip() == '// iconColor':
        at -= 1
    lines[at:at] = mask_lines(indent_of(lines[at]))
    serial.set_code('timer', lines)

    # cardPower.load: theme colours of the appended texts behind the loop over b[0..53], hidden until entityUpd
    card = page.obj(PAGE)
    load = card.code('load')
    loops = [i for i, x in enumerate(load) if LOOP.fullmatch(x.strip())]
    if len(loops) != 1:
        raise SystemExit(f'{PAGE}.load: {len(loops)} loops over b[], expected 1')
    ls, le = block(load, loops[0])
    ind = indent_of(load[ls])
    extra = [ind + '// the value texts of the value tiles are appended objects behind the loop: theme colours by hand']
    for n in range(TILES):
        v = value_name(n)
        extra += [ind + f'{v}.bco=defaultBcoColor', ind + f'{v}.pco=defaultFontColor', ind + f'vis {v},0']
    load[le:le] = extra
    card.set_code('load', load)

    page.objs.append(make_mask_var(page.obj(MASK_TEMPLATE)))
    geos = []
    for n in range(TILES):
        geo = geometry(page, n)
        existing = [(o.get('x'), o.get('y'), o.get('w'), o.get('h')) for o in page.objs if o.has('x') and o.has('w')]
        if geo in existing:
            raise SystemExit(f'{PAGE}: the rectangle of {value_name(n)} {geo} is identical with an existing object')
        page.objs.append(make_value_text(page.obj(f't{n}u'), value_name(n), geo))
        geos.append(geo)
    return geos


def main(source, target):
    if os.path.exists(target):
        raise SystemExit(f'{target} exists')
    hmi = Hmi(open(source, 'rb').read())
    hmi.check()
    sections = {}
    for section, data in hmi.files.items():
        if section.endswith('.pa'):
            page = Page(data)
            sections[page.objs[0].name] = (section, page)
    if PAGE not in sections:
        raise SystemExit(f'no page {PAGE}')
    section, page = sections[PAGE]
    model = 'portrait' if page.objs[0].get('h') > page.objs[0].get('w') else 'landscape'
    before = ram(page)
    geos = patch_page(page)
    after = ram(page)
    out = page.bytes()
    Page(out)  # round trip of the result
    total = RAM_GLOBAL + after
    print(f'{section:6} {PAGE} ({model}): mask field {FIELD} -> {MASK}, value texts '
          + ', '.join(f'{value_name(n)} {g}' for n, g in enumerate(geos)))
    print(f'{section:6} {PAGE}: {len(page.objs)} objects; RAM (estimate) page {before} -> {after}, '
          f'with global {RAM_GLOBAL + before} -> {total} of {RAM_LIMIT}')
    if total > RAM_LIMIT:
        raise SystemExit(f'{PAGE}: RAM {total} > {RAM_LIMIT}')
    result = hmi.build({section: out})
    Hmi(result).check()
    open(target, 'wb').write(result)
    print(f'{target}: {len(hmi.d)} -> {len(result)} bytes, 1 page changed; pageStartup.tRelease unchanged')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
