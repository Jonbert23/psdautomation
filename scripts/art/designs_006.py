"""Design 6: cream knit with a dark green fair-isle band down the centre.

Reference image #43 from the user (436 x 626 px). Lettering ("SPONSOR", "LOGO CLUB") and the crest are not drawn.
Every number comes from measuring the reference (scratch scripts in the session scratchpad d006/); the blueprint is
ref_data/d006.json, in the reference's pixels (converted to panel units by _u):

  band      the knit band is a grid of stitches 1 px across and 1 px down: main band x 186.8-249.2 (62 stitches,
            centred on the panel axis x 218), side columns x 174-180 and 256-262 (cream between). It repeats every
            177 rows exactly (row correlation 0.99 at 177, 0.56 at 176 and 178); the three repeats on the reference
            were stacked (median), and each motif row folded over its own repeat across the band (18 / 14 / 24 px;
            plain rows to their median), then every stitch set to the nearest of four measured tones:
            dark #0c1908 (accent), olive #818974, sage #abb29e (second accent), light #d8dec8.
            Folded stitches agree with the raw reference stitches 85 % (dark stitches IoU 0.88).
  gap       rows 242-312 (behind the sponsor) carry the same band at the same phase, inverted and faded (correlation
            -0.77 / -0.88 at zero offset): light stitches #efe9d5, sage and olive #f7f1d9, dark ones left cream.
  background faint tan stitches #e8e2cf on cream #fef9ec, measured as dots (centre, radius from the dot's ink):
            a strip of four double borders (lines 1.0 px, 3.25 px apart) round two snowflake rows (repeat 53.3 px)
            and a dotted diamond row (repeat 34.6 px); the strip shows at y 9-166 and again 424 px lower with its
            snowflake rows moved half a repeat (fold correlation 0.95-0.97); between the strips eight large dotted
            diamonds (2 rows x 4, centres x 35.25 / 123.75 and their mirror images about x 218.5, y 236.5 / 362.5),
            the eight copies averaged (right ones mirrored) into one, 146 dots.
"""
import json
import os

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d006.json")) as _f:
    _D6 = json.load(_f)
_C6 = _D6["colours"]
_SX, _SY = 100 / 436, 125 / 626


def _u(x, y):
    return [x * _SX, y * _SY]


def _cells(tones, rows, ghost=False):
    """Rectangles (px) of the band stitches whose tone is in `tones`, for the rows in range `rows`: runs along each
    row, merged down the rows while they repeat; band rows, or the faded gap rows when ghost. A stitch is one pixel
    of the reference: main band columns 187-248, side columns 174-179 and 256-261."""
    b, s = _D6["band"], _D6["side"]
    out, open_ = [], {}
    for y0, y1, kind in _D6["segments"]:
        if (kind == "ghost") != ghost:
            continue
        for y in range(max(y0, rows[0]), min(y1, rows[1])):
            row, srow = b["rows"][y % b["period"]], s["rows"][y % b["period"]]
            runs = []
            i = 0
            while i < len(row):
                if row[i] in tones:
                    j = i
                    while j < len(row) and row[j] == row[i]:
                        j += 1
                    runs.append((187 + i, 187 + j))
                    i = j
                else:
                    i += 1
            for k, ch in enumerate(srow):
                if ch in tones:
                    runs.append((s["x"][k], s["x"][k] + 1))
            nxt = {r: ((open_[r][0], y + 1) if r in open_ and open_[r][1] == y else (y, y + 1)) for r in runs}
            for r, (a, e) in open_.items():
                if r not in nxt or nxt[r][0] != a:
                    out.append((r[0], a, r[1], e))
            open_ = nxt
        for r, (a, e) in open_.items():
            out.append((r[0], a, r[1], e))
        open_ = {}
    return out


# Exact stitches. Path numbers keep 0.1 of a piece's own frame, so each stitch piece is drawn in a frame where every
# stitch edge is a whole number of tenths: 100 px across (1 px = 1 unit) and 500, 125 or 100 rows down (0.2, 0.8 or
# 1.0 units a row). Two invisible anchor points pin each outline to its frame's corners, so the app maps the frame
# (not the ink's own bounds) onto the box. The last reference row (625) is left off to fit the 125-row frame.
_FX = 168
_FRAMES = {"A": (0, 500), "B": (500, 625), "G": (242, 342)}


def _frame_box(f):
    r0, r1 = _FRAMES[f]
    return dict(x=round(_FX / 436, 6), y=round(r0 / 626, 6), w=round(100 / 436, 6), h=round((r1 - r0) / 626, 6))


def _framed(k, f, cells):
    r0, r1 = _FRAMES[f]
    sy = 100 / (r1 - r0)
    for x0, y0, x1, y1 in cells:
        k.poly([[x0 - _FX, (y0 - r0) * sy], [x1 - _FX, (y0 - r0) * sy], [x1 - _FX, (y1 - r0) * sy], [x0 - _FX, (y1 - r0) * sy]])
    k.poly([[0, 0], [0.03, 0], [0, 0.03]])
    k.poly([[100, 100], [99.97, 100], [100, 99.97]])


def _dot(k, x, y, r):
    """One background stitch, centred on the measured dot. The measured dots come in two strengths (ink radius
    0.6-0.8 px and 0.85-1.0 px, about half the ink): a full block 0.4 x 0.375 units (1.86 px across = 0.43 x 0.37
    units measured) and a light one 0.3 x 0.25. The background piece is drawn in a full-panel frame of 100 x 100
    (y in steps of 1.25 panel units) pinned to its corners, so it is stored on a 0.1 x 0.125 unit grid; every block
    edge sits on that grid, so blocks of a kind come out exactly the same size."""
    cx, cy = round(x * _SX * 10) / 10, round(y * 100 / 626 * 10) / 10
    w, h = (0.2, 0.15) if r >= 0.85 else (0.15, 0.1)
    if r < 0.85:  # odd widths: centre on the half step so the edges stay on the grid
        cx += 0.05
    k.poly([[cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h]])


@el(6, "Cream knit with green fair-isle band", SP, dict(x=0, y=0, w=1, h=1), colors=[_C6["base"], _C6["tone_D"], _C6["tone_S"], _C6["tone_D"]],
    role=_C6["ink"], mirror=False, z=0, texture=["none", 0, 0])  # no stock background texture: the design draws its own
def _(k):
    lo, hi = _D6["bg_clip"]
    ok = lambda x: 0.9 < x < lo or hi < x < 435.1  # noqa: E731  (whole blocks inside the panel: the frame stays 0-100)
    # the strip's snowflake and diamond rows: one repeat measured, laid across the panel
    for P, u, y, r, origin, side in _D6["bg"]:
        x0, x1 = (0.9, lo) if side == "L" else (hi, 435.1)  # whole blocks inside the panel
        for n in range(-2, int(436 / P) + 3):
            x = origin + u + n * P
            if x0 < x < x1:
                _dot(k, x, y, r)
    # the double borders: lines 1.0 px (0.2 units) measured, drawn 0.25 units (two grid steps)
    for c, t in _D6["lines"]:
        cy = round(c * 100 / 626 * 10) / 10
        for x0, x1 in ((0, round(lo * _SX * 10) / 10), (round(hi * _SX * 10) / 10, 100)):
            k.poly([[x0, cy - 0.1], [x1, cy - 0.1], [x1, cy + 0.1], [x0, cy + 0.1]])
    # the eight large diamonds (right ones mirrored)
    for cx, cy, m in _D6["big"]["centres"]:
        for dx, dy, r in _D6["big"]["dots"]:
            x = cx - dx if m else cx + dx
            if ok(x):
                _dot(k, x, cy + dy, r)
    k.poly([[0, 0], [0.03, 0], [0, 0.03]])
    k.poly([[100, 100], [99.97, 100], [100, 99.97]])


@el("006g", "Faded band behind the sponsor", SP, _frame_box("G"), role=_C6["ghost_l"], mirror=False, z=1)
def _(k):
    _framed(k, "G", _cells("L", _FRAMES["G"], ghost=True))


@el("006l", "Fair-isle band light ground", SP, "panel", role=_C6["tone_L"], mirror=False, z=2)
def _(k):
    """The band's light ground as whole rectangles; the stitches of the other tones go on top."""
    for y0, y1, kind in _D6["segments"]:
        if kind == "band":
            for x0, x1 in ((187, 249), (174.5, 179.8), (256.2, 261.45)):
                k.poly([_u(x0, y0), _u(x1, y0), _u(x1, min(y1, 625)), _u(x0, min(y1, 625))])


def _stitches(tone, f):
    def draw(k):
        _framed(k, f, _cells(tone, _FRAMES[f]))
    return draw


for _t, _name, _role, _z in (("S", "sage", "b", 3), ("O", "olive", _C6["tone_O"], 3), ("D", "dark", "a", 4)):
    for _f, _where in (("A", "upper"), ("B", "lower")):
        el(f"006{_t.lower()}{_f.lower()}", f"Fair-isle band {_name} stitches, {_where}", SP, _frame_box(_f), role=_role, mirror=False, z=_z)(_stitches(_t, _f))
