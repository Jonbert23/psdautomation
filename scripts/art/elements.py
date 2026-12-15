"""The esports reference elements: the pieces of each studied design (docs/esports-kb), designs 1-20 here, later ones in designs_*.py.

Every mark here is an original drawing of the design's signature idea (a rib blade, a brush split, a
claw rip...), painted as ink and passed through vectorkit. Nothing is traced from the reference images.
Side pieces are drawn for the left side only; templates add a mirrored copy.
"""
import numpy as np

from vectorkit import Ink, cub, spline

PI = np.pi


def rnd(seed):
    return np.random.default_rng(seed)


# ───────── shared ideas ─────────

def rib(k, x, length, w, bend):
    """A crescent blade rising from the hem and curling in."""
    k.blade([x, 100], [x - 1, 100 - length * 0.45], [x + bend * 0.45, 100 - length * 0.85], [x + bend, 100 - length], w, 0, shift=w * 0.28, pw=0.9)


def flame(k, x, base, h, w, lean=1.0, v=255):
    """One S-shaped flame tongue."""
    k.blade([x, base], [x - w * 0.5 * lean, base - h * 0.4], [x + w * 0.9 * lean, base - h * 0.62], [x + w * 0.35 * lean, base - h], w, 0, shift=w * 0.18 * lean, pw=1.3, v=v)


def brush(k, C, w, seed, dry=7, taper=(0.06, 0.35), gaps=0.35):
    """A dry-brush stroke along centreline C: full body, tapering ends, bristle gaps opening toward the tail."""
    C = np.asarray(C, float)
    n = len(C)
    t = np.linspace(0, 1, n)
    a, b = taper
    env = np.clip(np.minimum(t / a, (1 - t) / b), 0, 1) ** 0.6
    k.ribbon(C, w / 2 * env)
    r = rnd(seed)
    N = np.stack([-np.gradient(C[:, 1]), np.gradient(C[:, 0])], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    for i in range(dry):
        off = (r.random() - 0.5) * w * 0.8
        t0 = 0.25 + r.random() * 0.5
        i0 = int(t0 * n)
        seg = C[i0:] + N[i0:] * off
        if len(seg) < 4:
            continue
        tt = np.linspace(0, 1, len(seg))
        gw = w * (0.02 + gaps * 0.08 * r.random()) * np.sin(PI * np.clip(tt * 1.1, 0, 1)) ** 0.7 * (0.3 + tt)
        k.ribbon(seg, gw, gw, v=0)


def zig(k, pts, w0, w1=None):
    """An angular lightning stroke that tapers along a zigzag."""
    P = np.asarray(pts, float)
    w1 = w0 * 0.15 if w1 is None else w1
    L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    t = L / L[-1]
    w = w0 * (1 - t) + w1 * t
    d = np.gradient(P, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    k.poly(np.vstack([P + n * w[:, None] / 2, [P[-1] + (P[-1] - P[-2]) / np.hypot(*(P[-1] - P[-2])) * w1 * 2], (P - n * w[:, None] / 2)[::-1]]))


def teeth_edge(a, b, n, depth, sharp=0.5):
    """Regular sawtooth from a to b, teeth pushed to the left."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    nv = np.array([-d[1], d[0]]) / np.hypot(*d)
    out = [a]
    for i in range(n):
        out.append(a + d * (i + sharp) / n + nv * depth)
        out.append(a + d * (i + 1) / n)
    return out


# ───────── the 100 ─────────

E = {}


def el(n, label, group, box, square=False, colors=None, texture=None, role="a", z=0, mirror=None, opacity=None):
    """n: the reference design number, or "002b"-style ids for extra pieces of the same design.
    box: where the piece sits on the front panel, or "panel" to draw straight in panel units
         (x 0-100 across, y 0-125 down, so units are square on a 4:5 panel; the box is taken from the ink).
    colors: the design's own palette (base, accent, second accent, lettering) for its template.
    role: which colour the piece takes in its template: a, b (accents), m (base), l (lettering), t (a tone of the base),
          or a fixed "#rrggbb" for shading that must keep its own colour.
    z: drawing order within the design. mirror: also place a flipped copy on the other side (None = only seam pieces). opacity: see-through pieces (default opaque)."""
    def wrap(fn):
        key = f"{n:03d}" if isinstance(n, int) else n
        E[key] = dict(ref=int(key[:3]), part=key[3:], label=label, group=group, box=box, square=square, colors=colors, texture=texture, role=role, z=z, mirror=mirror, opacity=opacity, draw=fn)
        return fn
    return wrap


BL, PA, SP, SK, SH, HU, MA = "Blades & swooshes", "Side panels & frames", "Splits & sashes", "Spikes & flames", "Shards & claws", "HUD & tech", "Marks & ornaments"


# The library was cleared on 2026-12-13 to start over with new, measured designs. Add designs in designs_NNN_NNN.py
# files (one per batch of ten); each does `from elements import *` and registers its pieces with @el.


# ───────── designs 21 onward: one file per batch of ten (designs_021_030.py, ...) ─────────
# Each file does `from elements import *` and registers its designs with @el, so batches can be written apart.

def _load_batches():
    import glob
    import importlib
    import os
    import sys
    here = os.path.dirname(os.path.abspath(__file__))
    for f in sorted(glob.glob(os.path.join(here, "designs_*.py"))):
        name = os.path.splitext(os.path.basename(f))[0]
        if os.environ.get("ART_LENIENT"):
            # Previews skip a batch that doesn't load (another batch may be mid-edit); the build stays strict.
            try:
                importlib.import_module(name)
            except Exception as err:  # noqa: BLE001
                print(f"skipped {name}: {err}", file=sys.stderr)
        else:
            importlib.import_module(name)


_load_batches()
