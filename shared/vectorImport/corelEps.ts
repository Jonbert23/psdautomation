import { cmyk, PathBuilder, type Rgb, type VectorDoc, type VGroup } from "./types";

/**
 * CorelDRAW EPS. Corel writes each object as its own block (`@rax %Note: Object`) in plain PostScript with its own
 * procedures: a fill colour (`… create_rgb_color set_solid_fill`), an outline (`… set_outline`, width from `@w`),
 * the path (`m L C @c`) and the paint (`F` fill, `S` stroke, `B`/`@B` both). Clipping is `@gs … wclip … @gr`.
 * Corel does not write layer names into EPS, so every object becomes one item of a single layer.
 */

const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

const colour = (name: string, n: number[]): Rgb | null => {
  switch (name) {
    case "create_rgb_color":
      return n.length >= 3 ? { r: 255 * n[0], g: 255 * n[1], b: 255 * n[2] } : null;
    case "create_cmyk_color":
    case "create_spot_color":
    case "create_devicen_color":
    case "create_registration_color":
      return n.length >= 4 ? cmyk(n[0], n[1], n[2], n[3]) : null;
    case "create_grayscale_color":
      return n.length >= 1 ? { r: 255 * n[0], g: 255 * n[0], b: 255 * n[0] } : null;
    default:
      return n.length >= 3 ? { r: 255 * n[0], g: 255 * n[1], b: 255 * n[2] } : null;
  }
};

export function readCorelEps(bytes: Uint8Array): VectorDoc {
  const text = latin1(bytes);
  const page = text.indexOf("%%Page:");
  if (page < 0) throw new Error("Could not find the page in this CorelDRAW EPS.");
  // The page's own bounding box follows %%Page.
  const bb = /%%BoundingBox:\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/.exec(text.slice(page));
  if (!bb) throw new Error("Could not find the artboard size in this file.");
  const [x0, y0, x1, y1] = bb.slice(1).map(Number);
  const map = (x: number, y: number): [number, number] => [x - x0, y1 - y];
  const creator = /%%Creator:\s*(.+)/.exec(text.slice(0, 4096))?.[1]?.trim();
  const notes = new Set<string>();

  const layer: VGroup = { kind: "group", name: "Objects", children: [] };
  const stack: VGroup[] = [layer];
  const groupOf = () => stack[stack.length - 1];
  let fill: Rgb | null = { r: 0, g: 0, b: 0 };
  let stroke: Rgb | null = null;
  let width = 1;
  let pendingColour: Rgb | null = null;
  let gradient = false;
  /** CorelDRAW's /$fm: 1 fills with the non-zero rule, 0 with even-odd (its wfill is `1 $fm eq {fill} {eofill}`). */
  let evenOdd = true;
  let object: VGroup | null = null;
  const path = new PathBuilder(map);
  let nums: number[] = [];

  const paint = (doFill: boolean, doStroke: boolean) => {
    const d = path.take();
    if (!d) return;
    const target = object ?? groupOf();
    if (gradient) notes.add("Gradient fills are drawn in a solid colour.");
    target.children.push({
      kind: "path",
      d,
      fill: doFill ? fill : null,
      stroke: doStroke && stroke ? { color: stroke, width } : null,
      opacity: 1,
      evenOdd,
    });
  };

  const body = text.slice(page);
  const end = body.indexOf("%%PageTrailer");
  const lines = body.slice(0, end < 0 ? undefined : end).split(/\r?\n|\r/);
  for (const line of lines) {
    if (line.startsWith("@rax %Note: Object")) {
      object = { kind: "group", name: `Object ${layer.children.length + 1}`, children: [] };
      groupOf().children.push(object);
      gradient = false;
      continue;
    }
    if (line.startsWith("%")) continue;
    const fm = /\/\$fm\s+(\d)\s+def/.exec(line);
    if (fm) evenOdd = fm[1] === "0";
    for (const w of line.trim().split(/\s+/)) {
      if (!w) continue;
      const v = Number(w);
      if (!Number.isNaN(v) && /^[-+.\d]/.test(w)) {
        nums.push(v);
        continue;
      }
      const n = nums;
      nums = [];
      switch (w) {
        case "m":
          path.move(n[n.length - 2], n[n.length - 1]);
          break;
        case "L":
        case "l":
          path.line(n[n.length - 2], n[n.length - 1]);
          break;
        case "C":
        case "c": {
          const a = n.slice(-6);
          path.curve(a[0], a[1], a[2], a[3], a[4], a[5]);
          break;
        }
        case "@c":
        case "@cp":
          path.close();
          break;
        case "F":
        case "f":
          paint(true, false);
          break;
        case "S":
        case "s":
          paint(false, true);
          break;
        case "B":
        case "@B":
        case "@b":
          paint(true, true);
          break;
        case "wclip": {
          // The path just drawn clips what follows until the matching @gr.
          const d = path.take();
          const g: VGroup = { kind: "group", children: [], ...(d ? { clip: d } : {}) };
          (object ?? groupOf()).children.push(g);
          stack.push(g);
          break;
        }
        case "@gr":
          if (stack.length > 1 && stack[stack.length - 1].clip) stack.pop();
          break;
        case "@np":
          path.take();
          break;
        case "create_rgb_color":
        case "create_cmyk_color":
        case "create_grayscale_color":
        case "create_spot_color":
        case "create_devicen_color":
        case "create_registration_color":
        case "create_lab_color":
        case "create_hsb_color":
          pendingColour = colour(w, n);
          break;
        case "set_solid_fill":
          fill = pendingColour ?? fill;
          gradient = false;
          break;
        case "set_outline":
          stroke = pendingColour ?? stroke;
          break;
        case "@w":
          // flag scale-x scale-y angle @w: the pen is 1 unit scaled by the pen matrix.
          if (n.length >= 2) width = Math.abs(n[1]) || width;
          break;
        case "$fil":
          break;
        default:
          if (w === "def" && (line.includes("/$fil 3") || line.includes("/$fil 2"))) gradient = true;
          break;
      }
    }
  }
  // Clip groups closed inside an object leave the stack at the layer; objects with nothing drawn are dropped.
  layer.children = layer.children.filter((c) => c.kind === "path" || c.children.length);
  return { format: "corel-eps", creator, width: x1 - x0, height: y1 - y0, layers: [layer], swatches: [], notes: [...notes] };
}
