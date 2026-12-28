"""Read and write the small subset of glTF binary we need (one buffer, float/uint accessors)."""
import json, struct, io
import numpy as np

CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

def read(path):
    b = open(path, "rb").read()
    l, _ = struct.unpack("<I4s", b[12:20])
    j = json.loads(b[20:20 + l])
    off = 20 + l
    bl, _ = struct.unpack("<I4s", b[off:off + 8])
    bin_ = b[off + 8: off + 8 + bl]
    return j, bin_

def accessor(j, bin_, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    dt = np.dtype(CT[a["componentType"]])
    n = NC[a["type"]]
    start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 0)
    if stride and stride != dt.itemsize * n:
        raw = np.frombuffer(bin_, np.uint8, count=stride * a["count"], offset=start).reshape(-1, stride)
        arr = raw[:, : dt.itemsize * n].copy().view(dt)
    else:
        arr = np.frombuffer(bin_, dt, count=a["count"] * n, offset=start)
    return arr.reshape(a["count"], n) if n > 1 else arr

def image_bytes(j, bin_, i):
    bv = j["bufferViews"][j["images"][i]["bufferView"]]
    s = bv.get("byteOffset", 0)
    return bin_[s: s + bv["byteLength"]]

def write(path, meshes, materials, images=(), extras=None):
    """meshes: list of dict(name, pos, nrm, uv, idx, material). images: list of (name, mime, bytes)."""
    buf = io.BytesIO()
    views, accs = [], []
    def add(arr, target=None, kind=None):
        while buf.tell() % 4: buf.write(b"\0")
        off = buf.tell(); data = np.ascontiguousarray(arr).tobytes(); buf.write(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target: v["target"] = target
        views.append(v)
        if kind is None: return len(views) - 1
        a = {"bufferView": len(views) - 1, "componentType": {np.float32: 5126, np.uint32: 5125, np.uint16: 5123}[arr.dtype.type],
             "count": len(arr), "type": kind}
        if kind in ("VEC3", "VEC2") and arr.dtype == np.float32:
            a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    gm, nodes = [], []
    for m in meshes:
        attrs = {"POSITION": add(m["pos"].astype(np.float32), 34962, "VEC3"),
                 "NORMAL": add(m["nrm"].astype(np.float32), 34962, "VEC3"),
                 "TEXCOORD_0": add(m["uv"].astype(np.float32), 34962, "VEC2")}
        if m.get("inside") is not None:                    # 1 = inside of the garment (lining), 0 = outside
            attrs["_INSIDE"] = add(m["inside"].astype(np.float32), 34962, "SCALAR")
        idx = m["idx"].astype(np.uint32 if len(m["pos"]) > 65535 else np.uint16).ravel()
        prim = {"attributes": attrs, "indices": add(idx, 34963, "SCALAR"), "material": m["material"], "mode": 4}
        gm.append({"name": m["name"], "primitives": [prim]})
        nodes.append({"name": m["name"], "mesh": len(gm) - 1})
    imgs = []
    for name, mime, data in images:
        imgs.append({"name": name, "mimeType": mime, "bufferView": add(np.frombuffer(data, np.uint8))})
    j = {"asset": {"version": "2.0", "generator": "SHUZEE mockup prep"}, "scene": 0,
         "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": gm,
         "materials": materials, "accessors": accs, "bufferViews": views,
         "buffers": [{"byteLength": 0}]}
    if imgs:
        j["images"] = imgs
        j["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
        j["textures"] = [{"source": i, "sampler": 0} for i in range(len(imgs))]
    if extras: j["extras"] = extras
    while buf.tell() % 4: buf.write(b"\0")
    bin_ = buf.getvalue(); j["buffers"][0]["byteLength"] = len(bin_)
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    out = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(bin_), b"BIN\0") + bin_
    open(path, "wb").write(out)
