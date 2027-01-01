import * as THREE from "three";

/**
 * The jersey's fabric: small staggered beads, as on knitted sports polyester.
 *
 * One tile holds the slope of the beads (red and green, used as a normal map) and their height (alpha, which shades the
 * print a little between the beads). From far away the tile averages out to flat cloth, so colours stay as designed and
 * no moiré appears.
 */
const SIZE = 64;
/** One tile: two beads across, two rows down; in the model's metres. */
export const KNIT_TILE = { x: 0.0026, y: 0.0023 };
const SLOPE = 0.85;
/** How much darker the gaps between the beads are than the beads. */
const SHADE = 0.6;

/** Height of the cloth, 0 to 1, at a place in the tile (both 0 to 1). */
function height(x: number, y: number): number {
  let h = 0;
  for (let row = -1; row <= 2; row++)
    for (let col = -1; col <= 2; col++) {
      const dx = (x - (col + (row & 1 ? 0.75 : 0.25)) / 2) * 2;
      const dy = (y - (row + 0.5) / 2) * 2;
      // a bead, wider than high and leaning a little, like a knitted loop
      const u = (dx + dy * 0.3) / 0.5;
      const v = (dy - dx * 0.35) / 0.56;
      h = Math.max(h, 1 - (u * u + v * v));
    }
  return Math.sqrt(Math.max(0, h));
}

/** The tile's pixels: slope x, slope y, up, height. */
export function knitPixels(size = SIZE): { data: Uint8Array<ArrayBuffer>; mean: number } {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]!;
  const data = new Uint8Array(size * size * 4);
  let sum = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const gx = ((at(x + 1, y) - at(x - 1, y)) * size * SLOPE) / 32;
      const gy = ((at(x, y + 1) - at(x, y - 1)) * size * SLOPE) / 32;
      const l = Math.hypot(gx, gy, 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round((-gx / l / 2 + 0.5) * 255);
      data[i + 1] = Math.round((-gy / l / 2 + 0.5) * 255);
      data[i + 2] = Math.round((1 / l / 2 + 0.5) * 255);
      data[i + 3] = Math.round(at(x, y) * 255);
      sum += data[i + 3]! / 255;
    }
  return { data, mean: sum / (size * size) };
}

/** How long a whole step across the texture is on the cloth: metres per unit of u and of v. */
export function clothScale(geometry: THREE.BufferGeometry): { u: number; v: number } {
  const p = geometry.getAttribute("position");
  const t = geometry.getAttribute("uv");
  const idx = geometry.index;
  const n = idx ? idx.count : p.count;
  let uu = 0;
  let vv = 0;
  let all = 0;
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3 * 7) {
    const [a, b, c] = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k)) as [number, number, number];
    A.fromBufferAttribute(p, a);
    B.fromBufferAttribute(p, b).sub(A);
    C.fromBufferAttribute(p, c).sub(A);
    const u1 = t.getX(b) - t.getX(a);
    const v1 = t.getY(b) - t.getY(a);
    const u2 = t.getX(c) - t.getX(a);
    const v2 = t.getY(c) - t.getY(a);
    const det = u1 * v2 - u2 * v1;
    const area = A.copy(B).cross(C).length();
    if (Math.abs(det) < 1e-10 || area < 1e-10) continue;
    uu += (area * Math.hypot(B.x * v2 - C.x * v1, B.y * v2 - C.y * v1, B.z * v2 - C.z * v1)) / Math.abs(det);
    vv += (area * Math.hypot(C.x * u1 - B.x * u2, C.y * u1 - B.y * u2, C.z * u1 - B.z * u2)) / Math.abs(det);
    all += area;
  }
  return all ? { u: uu / all, v: vv / all } : { u: 1, v: 1 };
}

/** The fabric for cloth whose whole texture is `scale` metres wide and high. */
export function knitTexture(scale: { u: number; v: number }, maxAniso: number): THREE.DataTexture {
  const { data, mean } = knitPixels();
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.repeat.set(Math.round(scale.u / KNIT_TILE.x), Math.round(scale.v / KNIT_TILE.y));
  tex.userData.mean = mean;
  tex.needsUpdate = true;
  return tex;
}

/** Shades the print between the beads; the average stays the same, so the design keeps its colours. */
export const shadeKnit = (shader: { fragmentShader: string }, tex: THREE.Texture) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    `#include <map_fragment>\ndiffuseColor.rgb *= 1.0 + ${SHADE.toFixed(3)} * (texture2D(normalMap, vNormalMapUv).a - ${(tex.userData.mean as number).toFixed(4)});`,
  );
};
