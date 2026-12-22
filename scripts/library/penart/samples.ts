/**
 * Pen-built elements at the level of the Magnific vector set: one bold colour, brush-tapered strokes, staggered
 * rhythm, and detail mapped inside curved ribbons (checkers, lattice). Everything is exact geometry: a smooth spine
 * curve, a width profile, and Pen curves fitted through points of those analytic edges, so nothing wobbles.
 *   npx vite-node --config <empty config> scripts/library/penart/samples.ts <outDir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arc, brush, cell, hole, leaf, map, quad, solid, spine, stroke, through } from "../../../shared/penArt";
import { pathBounds, penToD, type PenPath, type PenSub } from "../../../shared/penPath";

const INK = "#1c1917";
const TAU = Math.PI * 2;

/* ---------- the five samples ---------- */

type Art = { id: string; label: string; group: string; note: string; path: PenPath };

function speedSlashes(): Art {
  // Three strokes rising to the right, staggered: longest and boldest in the middle, the others shorter.
  const set: [number, number, number, number][] = [
    [0, 250, 900, 120],
    [150, 395, 1050, 150],
    [330, 520, 760, 104],
  ];
  const path = set.map(([x, y, len, W]) => {
    const s = spine(through([[x, y], [x + len * 0.5, y - len * 0.19], [x + len, y - len * 0.42]]));
    return stroke(s, brush(W, 1.05), 56, 0.05);
  });
  return { id: "m01", label: "Speed slashes", group: "Blades & swooshes", note: "Three brush-tapered speed slashes, staggered, blunt angled starts running out to hairline points.", path };
}

function checkerRibbon(): Art {
  const s = spine(through([[0, 330], [260, 400], [560, 230], [800, 40], [1060, 20]]));
  // The width passes through zero and changes sign: the ribbon twists over, as a waving flag does.
  const cols = 24, rows = 5;
  // The twist sits exactly on a column boundary, so no square is folded through it.
  const twist = 0.04 + (0.92 * 10) / cols;
  const w = (u: number) => 250 * Math.sin((Math.PI * (u - twist)) / 0.62) * Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * u)), 0.35);
  const m = map(s, w);
  const path: PenSub[] = [];
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      if ((c + r) % 2) continue;
      const u0 = 0.04 + (0.92 * c) / cols, u1 = 0.04 + (0.92 * (c + 1)) / cols;
      path.push(solid(cell(m, u0, u1, -1 + (2 * r) / rows, -1 + (2 * (r + 1)) / rows)));
    }
  return { id: "m02", label: "Checker flag ribbon", group: "Splits & sashes", note: "A waving ribbon of racing checks; every square bends with the ribbon and shrinks into its tapered ends.", path };
}

function spinBlades(): Art {
  // Four blades sweeping around one centre, each a crescent: thick head, long tail, getting smaller inward.
  const set: [number, number, number, number, number][] = [
    [340, 300, -1.5, 1.0, 112],
    [250, 215, -1.3, 1.15, 92],
    [170, 140, -1.1, 1.32, 72],
    [98, 74, -0.85, 1.55, 52],
  ];
  // Each blade's centre steps down and right, so the crescents sweep instead of sitting in rings.
  const path = set.map(([r0, r1, a0, a1, W], i) => stroke(spine(arc(i * 42, i * 16, r0, r1, Math.PI + a0, Math.PI + a1)), leaf(W, 0.42, 0.75), 72));
  return { id: "m03", label: "Spin blades", group: "Blades & swooshes", note: "Four nested crescent blades sweeping around one centre, thick at the head and running out to long points.", path };
}

function latticeArc(): Art {
  // A broad curved band with a rim on both edges and an X-lattice of diamonds between them.
  const s = spine(arc(0, 0, 620, 620, -0.08 * Math.PI, 0.42 * Math.PI));
  const W = 150;
  const m = map(s, () => W);
  const band = solid(cell(m, 0, 1, -1, 1));
  const holes: PenSub[] = [];
  const n = 13, du = 1 / n, gap = 0.19; // bar width as a share of a column
  const rim = 0.66, bar = gap * du;
  for (let i = 0; i < n; i++) {
    const uc = (i + 0.5) * du;
    const hu = du / 2 - bar, hv = rim * (1 - (2 * bar) / du) ;
    holes.push(hole(quad(m, [[uc - hu, 0], [uc, -hv], [uc + hu, 0], [uc, hv]])));
  }
  for (let i = 0; i <= n; i++) {
    const uc = i * du, hu = du / 2 - bar, top = rim, dv = rim * (1 - (2 * bar) / du);
    for (const sg of [1, -1]) {
      const tri: [number, number][] = [[Math.max(0.012, uc - hu), sg * top], [Math.min(0.988, uc + hu), sg * top], [uc, sg * (top - dv)]];
      if (i === 0 || i === n) continue;
      holes.push(hole(quad(m, tri)));
    }
  }
  return { id: "m04", label: "Lattice arc panel", group: "Side panels & frames", note: "A broad curved panel with solid rims and an X-lattice of diamonds between them, all bending with the arc.", path: [band, ...holes] };
}

function ribbonWaves(): Art {
  // Three flowing wave ribbons, each sharp at both ends, heavier toward the bottom.
  const set: [number, number, number][] = [
    [0, 96, 0],
    [165, 120, 0.35],
    [340, 146, 0.7],
  ];
  const path = set.map(([y, W, ph]) => {
    const s = spine((t) => ({ x: 40 * ph + t * 860, y: y + 120 * Math.sin(TAU * (0.85 * t) + 2.2 + ph * 0.3) - 200 * t }));
    return stroke(s, leaf(W, 0.42, 0.7), 64);
  });
  return { id: "m05", label: "Ribbon waves", group: "Blades & swooshes", note: "Three flowing wave ribbons stacked on a rise, sharp at both ends and heavier toward the bottom.", path };
}

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const items = [];
for (const art of [speedSlashes(), checkerRibbon(), spinBlades(), latticeArc(), ribbonWaves()]) {
  const b = pathBounds(art.path)!;
  const vb = `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.w.toFixed(2)} ${b.h.toFixed(2)}`;
  writeFileSync(join(out, `${art.id}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">\n<path fill="${INK}" d="${penToD(art.path)}"/>\n</svg>\n`);
  items.push({ id: art.id, kind: "element", label: art.label, group: art.group, svg: `${art.id}.svg`, note: art.note });
}
writeFileSync(join(out, "items.json"), JSON.stringify(items, null, 2));
console.log(`wrote ${items.length} to ${out}`);
