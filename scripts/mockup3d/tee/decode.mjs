// Decode a gltfpack GLB (EXT_meshopt_compression + KHR_mesh_quantization) into plain float arrays per node.
import fs from "fs";
import { MeshoptDecoder } from "../../../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js";
const [src, outDir] = process.argv.slice(2);
const b = fs.readFileSync(src);
const jlen = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jlen).toString());
const binStart = 20 + jlen + 8; const bin = b.subarray(binStart, binStart + b.readUInt32LE(20 + jlen));
await MeshoptDecoder.ready;
const views = j.bufferViews.map((v) => {
  const e = v.extensions && v.extensions.EXT_meshopt_compression;
  if (!e) return v.buffer === 0 ? bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength) : null;
  const out = new Uint8Array(e.count * e.byteStride);
  const s = bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength);
  MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(s), e.mode, e.filter || "NONE");
  return Buffer.from(out.buffer);
});
const CT = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 0], 5126: [Float32Array, 4, 0] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(ai) {
  const a = j.accessors[ai]; const v = j.bufferViews[a.bufferView]; const buf = views[a.bufferView];
  const [T, sz, mx] = CT[a.componentType]; const n = NC[a.type];
  const stride = (v.extensions?.EXT_meshopt_compression?.byteStride) || v.byteStride || sz * n;
  const out = new Float64Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
    const off = (a.byteOffset || 0) + i * stride + k * sz;
    let x = T === Float32Array ? buf.readFloatLE(off) : T === Uint32Array ? buf.readUInt32LE(off) : T === Uint16Array ? buf.readUInt16LE(off) : T === Int16Array ? buf.readInt16LE(off) : T === Uint8Array ? buf.readUInt8(off) : buf.readInt8(off);
    if (a.normalized) x = Math.max(x / mx, -1);
    out[i * n + k] = x;
  }
  return out;
}
const info = [];
j.nodes.forEach((nd, ni) => {
  if (nd.mesh === undefined) return;
  const p = j.meshes[nd.mesh].primitives[0];
  const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), I = read(p.indices);
  const t = nd.translation || [0, 0, 0], s = nd.scale || [1, 1, 1];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] = P[i + k] * s[k] + t[k];
  fs.writeFileSync(`${outDir}/p${ni}_P.f64`, Buffer.from(P.buffer)); fs.writeFileSync(`${outDir}/p${ni}_N.f64`, Buffer.from(N.buffer)); fs.writeFileSync(`${outDir}/p${ni}_I.f64`, Buffer.from(I.buffer));
  info.push({ node: ni, name: nd.name, verts: P.length / 3, tris: I.length / 3, rotation: nd.rotation || null, scale: nd.scale || null });
});
fs.writeFileSync(`${outDir}/info.json`, JSON.stringify(info, null, 1)); console.log(info);
