"""Picker thumbnail for a Studio 3D model: a plain, softly lit front view on a transparent background.

    python -I thumb.py public/models/<id>.glb public/models/thumbs/<id>.png [--size 160] [--yaw 0] [--body public/models/shirt-body.glb]

Reads the GLBs our build scripts write (plain float32 accessors, no compression). Point-splat renderer with a
z-buffer at 4x size, then downsampled, so it needs only numpy and Pillow.
"""
import argparse
import json
import struct

import numpy as np
from PIL import Image


def read_glb(path):
    data = open(path, "rb").read()
    magic, _, _ = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF", "not a GLB"
    jlen, _ = struct.unpack_from("<I4s", data, 12)
    j = json.loads(data[20:20 + jlen])
    boff = 20 + jlen + 8
    binary = data[boff:]

    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(binary, dt, a["count"] * n, off).reshape(-1, n) if n > 1 else np.frombuffer(binary, dt, a["count"], off)

    out = []
    for m in j["meshes"]:
        for p in m["primitives"]:
            out.append((m["name"], acc(p["attributes"]["POSITION"]), acc(p["indices"]).reshape(-1, 3)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb"); ap.add_argument("out"); ap.add_argument("--body", help="the shared shirt body, for a file that is only a collar")
    ap.add_argument("--size", type=int, default=160); ap.add_argument("--yaw", type=float, default=0.0)
    a = ap.parse_args()
    meshes = read_glb(a.glb) + (read_glb(a.body) if a.body else [])
    Ps, Ns, Ts = [], [], []
    for name, p, F in meshes:                                # smooth (vertex) normals, sampled at vertices + faces
        fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
        vn = np.zeros_like(p)
        for k in range(3): np.add.at(vn, F[:, k], fn)
        vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20
        fc = vn[F].mean(1); fc /= np.linalg.norm(fc, axis=1, keepdims=True) + 1e-20
        Ps += [p, p[F].mean(1)]; Ns += [vn, fc]
        Ts.append(np.full(len(p) + len(F), 0.78 if name == "collar" else 1.0))
    P = np.concatenate(Ps); N = np.concatenate(Ns); tone = np.concatenate(Ts)
    c, s = np.cos(np.radians(a.yaw)), np.sin(np.radians(a.yaw))
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    P = P @ R.T; N = N @ R.T
    S = a.size * 4
    lo, hi = P[:, :2].min(0), P[:, :2].max(0)
    sc = 0.9 * S / (hi - lo).max()
    x = ((P[:, 0] - (lo[0] + hi[0]) / 2) * sc + S / 2).astype(int)
    y = (S / 2 - (P[:, 1] - (lo[1] + hi[1]) / 2) * sc).astype(int)
    ok = (x >= 0) & (x < S) & (y >= 0) & (y < S)
    x, y, z, N, tone = x[ok], y[ok], P[ok, 2], N[ok], tone[ok]
    L = np.array([0.35, 0.55, 0.76]); L /= np.linalg.norm(L)
    nz = np.where(N[:, 2:3] < 0, -N, N)                     # light both sides of thin cloth
    shade = (0.42 + 0.58 * np.clip(nz @ L, 0, 1)) * tone
    xx = np.concatenate([x + dx for dx in (-1, 0, 1) for dy in (-1, 0, 1)]).clip(0, S - 1)   # 3x3 splats
    yy = np.concatenate([y + dy for dx in (-1, 0, 1) for dy in (-1, 0, 1)]).clip(0, S - 1)
    zz = np.tile(z, 9); vv = np.tile(shade, 9)
    zbuf = np.full(S * S, -np.inf); pix = yy * S + xx
    np.maximum.at(zbuf, pix, zz)                             # nearest point per pixel wins
    win = zz >= zbuf[pix]
    img = np.zeros((S * S, 4), np.float32)
    img[pix[win], 0] = 214 * vv[win]; img[pix[win], 1] = 212 * vv[win]; img[pix[win], 2] = 208 * vv[win]; img[pix[win], 3] = 255
    img = img.reshape(S, S, 4)
    im = Image.fromarray(img.clip(0, 255).astype(np.uint8)).resize((a.size, a.size), Image.LANCZOS)
    im.save(a.out)
    print("wrote", a.out, im.size)


if __name__ == "__main__":
    main()
