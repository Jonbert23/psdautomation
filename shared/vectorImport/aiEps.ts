import { decompress as zstd } from "fzstd";
import { inflate } from "./inflate";
import { cmyk, PathBuilder, type Rgb, type VectorDoc, type VGroup, type VNode, type VPath } from "./types";

/**
 * Illustrator EPS. Besides the PostScript it prints with, Illustrator stores its own copy of the artwork — layers,
 * groups, compound paths, clipping groups and colours — after `%AI9_PrivateDataBegin`. Since Illustrator 24 that copy
 * is ASCII85 text over Zstandard (`%AI24_DataStream`); older files have it as plain text. This reads that copy.
 */

const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

function ascii85(s: string): Uint8Array {
  let zs = 0;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 122) zs++;
  const out = new Uint8Array(Math.ceil((s.length * 4) / 5) + zs * 4 + 4);
  let o = 0;
  let n = 0;
  let v = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 122 && n === 0) {
      o += 4; // "z": four zero bytes (already zero)
      continue;
    }
    if (c === 126) break; // "~>"
    if (c < 33 || c > 117) continue;
    v = v * 85 + (c - 33);
    if (++n === 5) {
      out[o++] = v >>> 24;
      out[o++] = (v >>> 16) & 255;
      out[o++] = (v >>> 8) & 255;
      out[o++] = v & 255;
      n = 0;
      v = 0;
    }
  }
  if (n) {
    for (let k = n; k < 5; k++) v = v * 85 + 84;
    const b = [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    for (let k = 0; k < n - 1; k++) out[o++] = b[k];
  }
  return out.subarray(0, o);
}

/** Illustrator's own copy of the artwork as text, or null when the file has none. */
export function illustratorData(bytes: Uint8Array): string | null {
  const text = latin1(bytes);
  const begin = text.indexOf("%AI9_PrivateDataBegin");
  if (begin < 0) return null;
  const stream = text.indexOf("%AI24_DataStream", begin);
  if (stream >= 0) {
    const end = text.indexOf("%AI9_PrivateDataEnd", stream);
    const body = text
      .slice(stream, end < 0 ? undefined : end)
      .split(/\r?\n|\r/)
      .slice(1)
      .filter((l) => l.startsWith("%"))
      .map((l) => l.slice(1))
      .join("");
    const raw = ascii85(body);
    if (raw[0] === 0x28 && raw[1] === 0xb5 && raw[2] === 0x2f && raw[3] === 0xfd) return latin1(zstd(raw));
    throw new Error("This Illustrator file stores its artwork in a compressed form the app does not read yet.");
  }
  // Illustrator 9–23 "compressed" EPS: `%AI9_DataStream`, ASCII85 over zlib.
  const old = text.indexOf("%AI9_DataStream", begin);
  if (old >= 0) {
    const end = text.indexOf("%AI9_PrivateDataEnd", old);
    const body = text
      .slice(old, end < 0 ? undefined : end)
      .split(/\r?\n|\r/)
      .slice(1)
      .filter((l) => l.startsWith("%"))
      .map((l) => l.slice(1))
      .join("");
    const raw = ascii85(body);
    if ((raw[0] & 0x0f) === 8 && ((raw[0] << 8) | raw[1]) % 31 === 0) return latin1(inflate(raw));
    throw new Error("This Illustrator file stores its artwork in a compressed form the app does not read yet.");
  }
  if (text.indexOf("%AI5_BeginLayer", begin) >= 0) return text.slice(begin);
  return null;
}

/* ───────── tokens ───────── */

type Tok = number | string | { s: string } | { a: Tok[] };
const isNum = (t: Tok | undefined): t is number => typeof t === "number";

/** Splits one line into operands and operators (PostScript-like: numbers, (strings), [arrays], /names, words). */
function tokens(line: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = line.length;
  const stack: Tok[][] = [out];
  const push = (t: Tok) => stack[stack.length - 1].push(t);
  while (i < n) {
    const c = line[i];
    if (c === " " || c === "\t") {
      i++;
    } else if (c === "(") {
      let depth = 1;
      let s = "";
      i++;
      while (i < n && depth) {
        const d = line[i];
        if (d === "\\") {
          s += line[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (d === "(") depth++;
        else if (d === ")" && --depth === 0) break;
        s += d;
        i++;
      }
      i++;
      push({ s });
    } else if (c === "[") {
      const a: Tok[] = [];
      push({ a });
      stack.push(a);
      i++;
    } else if (c === "]") {
      if (stack.length > 1) stack.pop();
      i++;
    } else if (c === "%") {
      break;
    } else {
      let j = i;
      while (j < n && line[j] !== " " && line[j] !== "\t" && line[j] !== "(" && line[j] !== "[" && line[j] !== "]") j++;
      const w = line.slice(i, j);
      const v = Number(w);
      push(w !== "" && !Number.isNaN(v) && /^[-+.\d]/.test(w) ? v : w);
      i = j;
    }
  }
  return out;
}

/* ───────── the artwork interpreter ───────── */

interface Style {
  fill: Rgb | null;
  stroke: Rgb | null;
  width: number;
  evenOdd: boolean;
  opacity: number;
  hidden?: boolean;
}

class Interpreter {
  style: Style = { fill: { r: 0, g: 0, b: 0 }, stroke: { r: 0, g: 0, b: 0 }, width: 1, evenOdd: false, opacity: 1 };
  stack: VGroup[] = [];
  clipNext: boolean[] = [];
  path: PathBuilder;
  compound: { d: string[]; style: Style; paint: string; hidden: boolean } | null = null;
  clipFlag = false;
  /** Set by `1 Xw`: the next object (group, compound or path) is hidden in Illustrator. */
  hideNext = false;
  notes = new Set<string>();

  constructor(
    root: VGroup,
    map: (x: number, y: number) => [number, number],
  ) {
    this.stack.push(root);
    this.path = new PathBuilder(map);
  }

  get group(): VGroup {
    return this.stack[this.stack.length - 1];
  }

  emit(d: string, paint: string, st: Style): void {
    if (!d) return;
    if (this.clipFlag) {
      this.clipFlag = false;
      const g = this.group;
      if (!g.clip) g.clip = d;
      return;
    }
    const fills = "fFbB".includes(paint);
    const strokes = "sSbB".includes(paint);
    if (!fills && !strokes) return;
    const p: VPath = {
      kind: "path",
      d,
      fill: fills ? st.fill : null,
      stroke: strokes && st.stroke ? { color: st.stroke, width: st.width } : null,
      opacity: st.opacity,
      evenOdd: st.evenOdd,
    };
    if (st.hidden) p.hidden = true;
    if (p.fill || p.stroke) this.group.children.push(p);
  }

  /** Whether the object starting now is hidden; the flag covers one object only. */
  takeHidden(): boolean {
    const h = this.hideNext;
    this.hideNext = false;
    return h;
  }

  op(o: string, a: Tok[]): void {
    const nums = a.filter(isNum);
    const N = (i: number) => (nums.length > i ? nums[i] : 0);
    const st = this.style;
    switch (o) {
      // paths
      case "m":
        if (!this.compound && !this.path.empty) this.path.take();
        this.path.move(N(0), N(1));
        return;
      case "l":
      case "L":
        this.path.line(N(0), N(1));
        return;
      case "c":
      case "C":
        this.path.curve(N(0), N(1), N(2), N(3), N(4), N(5));
        return;
      case "v":
      case "V": {
        const [x, y] = this.path.current;
        this.path.curve(x, y, N(0), N(1), N(2), N(3));
        return;
      }
      case "y":
      case "Y":
        this.path.curve(N(0), N(1), N(2), N(3), N(2), N(3));
        return;
      case "h":
      case "H":
        this.path.close();
        return;
      case "W":
        this.clipFlag = true;
        return;
      case "f":
      case "s":
      case "b":
      case "n":
      case "F":
      case "S":
      case "B":
      case "N": {
        const close = "fsbn".includes(o);
        if (close) this.path.close();
        const d = this.path.take();
        if (this.compound) {
          if (d) this.compound.d.push(d);
          this.compound.style = { ...st };
          if (o !== "n" && o !== "N") this.compound.paint = o;
          return;
        }
        this.emit(d, o, { ...st, hidden: this.takeHidden() });
        return;
      }
      // groups
      case "*u":
        this.compound = { d: [], style: { ...st }, paint: "n", hidden: this.takeHidden() };
        return;
      case "*U":
        if (this.compound) {
          const c = this.compound;
          this.compound = null;
          this.emit(c.d.join(""), c.paint, { ...c.style, hidden: c.hidden });
        }
        return;
      case "u":
      case "q": {
        // Transparency set just before a group belongs to the group; its children start opaque.
        const g: VGroup = { kind: "group", children: [] };
        if (st.opacity < 1) g.opacity = st.opacity;
        if (this.takeHidden()) g.hidden = true;
        st.opacity = 1;
        this.open(g);
        return;
      }
      case "U":
      case "Q":
        this.close();
        st.opacity = 1;
        return;
      // colour
      case "g":
        st.fill = grey(N(0));
        return;
      case "G":
        st.stroke = grey(N(0));
        return;
      case "k":
        st.fill = cmyk(N(0), N(1), N(2), N(3));
        return;
      case "K":
        st.stroke = cmyk(N(0), N(1), N(2), N(3));
        return;
      case "x":
      case "X": {
        const t = nums.length > 4 ? N(4) : 1;
        const c = cmyk(N(0) * t, N(1) * t, N(2) * t, N(3) * t);
        if (o === "x") st.fill = c;
        else st.stroke = c;
        return;
      }
      case "Xa":
      case "XA": {
        const c = nums.length >= 7 ? rgb(N(4), N(5), N(6)) : nums.length === 3 ? rgb(N(0), N(1), N(2)) : cmyk(N(0), N(1), N(2), N(3));
        if (o === "Xa") st.fill = c;
        else st.stroke = c;
        return;
      }
      case "Xx":
      case "XX": {
        // c m y k (name) tint 0 | r g b (name) tint 1
        const type = nums[nums.length - 1];
        const tint = nums[nums.length - 2] ?? 1;
        const c = type === 1 ? rgb(1 - (1 - N(0)) * tint, 1 - (1 - N(1)) * tint, 1 - (1 - N(2)) * tint) : cmyk(N(0) * tint, N(1) * tint, N(2) * tint, N(3) * tint);
        if (o === "Xx") st.fill = c;
        else st.stroke = c;
        return;
      }
      case "Bg":
        this.notes.add("Gradient fills are drawn in a solid colour.");
        return;
      case "w":
        st.width = N(0);
        return;
      case "XR":
        st.evenOdd = N(0) === 1;
        return;
      case "Xw":
        this.hideNext = N(0) === 1;
        return;
      case "Xy":
        st.opacity = nums.length > 1 ? Math.max(0, Math.min(1, N(1))) : 1;
        return;
      default:
        return;
    }
  }

  open(g: VGroup): void {
    this.group.children.push(g);
    this.stack.push(g);
  }

  close(): void {
    if (this.stack.length > 1) this.stack.pop();
  }
}

const grey = (v: number): Rgb => ({ r: 255 * v, g: 255 * v, b: 255 * v });
const rgb = (r: number, g: number, b: number): Rgb => ({ r: 255 * r, g: 255 * g, b: 255 * b });

/** Runs artwork lines through the interpreter into `root`. Lines starting with %_ are read too when `hidden`. */
function run(lines: string[], root: VGroup, map: (x: number, y: number) => [number, number], hidden: boolean, notes: Set<string>): void {
  const it = new Interpreter(root, map);
  let skip: string | null = null;
  let text = false;
  for (let raw of lines) {
    if (hidden && raw.startsWith("%_")) raw = raw.slice(2);
    if (skip) {
      if (raw.startsWith(skip)) skip = null;
      continue;
    }
    if (raw.startsWith("%")) {
      if (raw.startsWith("%AI5_Begin_NonPrinting")) skip = "%AI5_End_NonPrinting";
      else if (raw.startsWith("%%BeginData")) skip = "%%EndData";
      else if (raw.startsWith("%%BeginBinary")) skip = "%%EndBinary";
      else if (raw.startsWith("%AI5_BeginRaster")) {
        skip = "%AI5_EndRaster";
        notes.add("Embedded images were skipped.");
      } else if (raw.startsWith("%AI5_BeginLayer")) it.open({ kind: "group", children: [] });
      else if (raw.startsWith("%AI5_EndLayer")) it.close();
      continue;
    }
    const toks = tokens(raw);
    let args: Tok[] = [];
    for (const t of toks) {
      if (typeof t === "string" && /^[A-Za-z*][A-Za-z*_]*$/.test(t)) {
        if (text) {
          if (t === "TO") text = false;
          args = [];
          continue;
        }
        if (t === "To") {
          text = true;
          notes.add("Text was skipped; outline it in Illustrator to bring it in as shapes.");
          args = [];
          continue;
        }
        if (t === "Ln") {
          const name = args.find((x): x is { s: string } => typeof x === "object" && "s" in x);
          if (name) it.group.name = name.s;
        } else it.op(t, args);
        args = [];
      } else args.push(t);
    }
  }
  for (const n of it.notes) notes.add(n);
}

const numbersAfter = (text: string, key: string): number[] | null => {
  const i = text.indexOf(key);
  if (i < 0) return null;
  const line = text.slice(i + key.length, text.indexOf("\n", i));
  const v = line.trim().split(/\s+/).map(Number);
  return v.length >= 4 && v.every((x) => Number.isFinite(x)) ? v : null;
};

export function readIllustratorEps(bytes: Uint8Array): VectorDoc {
  const data = illustratorData(bytes);
  if (!data) throw new Error("This EPS has no Illustrator artwork data inside. Save it again from Illustrator, or export it as SVG.");
  const box = numbersAfter(data, "%AI3_Cropmarks:") ?? numbersAfter(data, "%%HiResBoundingBox:") ?? numbersAfter(data, "%%BoundingBox:");
  if (!box) throw new Error("Could not find the artboard size in this file.");
  const [x0, y0, x1, y1] = box;
  const map = (x: number, y: number): [number, number] => [x - x0, y1 - y];
  const lines = data.split(/\r?\n|\r/);
  const notes = new Set<string>();

  // The artwork: everything from the first layer on (the setup before it holds swatch definitions).
  const first = lines.findIndex((l) => l.startsWith("%AI5_BeginLayer"));
  const root: VGroup = { kind: "group", children: [] };
  run(lines.slice(Math.max(0, first)), root, map, false, notes);
  const layers = root.children.filter((c): c is VGroup => c.kind === "group");
  layers.forEach((l, i) => (l.name ||= `Layer ${i + 1}`));

  // Pattern swatches: %AI3_BeginPattern: (name) / (name) llx lly urx ury / tile art (hidden lines) / %AI3_EndPattern
  const swatches: VectorDoc["swatches"] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith("%AI3_BeginPattern")) continue;
    const head = tokens(lines[i + 1] ?? "");
    const name = head.find((t): t is { s: string } => typeof t === "object" && "s" in t)?.s ?? `Pattern ${swatches.length + 1}`;
    const [px0, py0, px1, py1] = head.filter(isNum);
    let j = i + 2;
    while (j < lines.length && !lines[j].startsWith("%AI3_EndPattern")) j++;
    const g: VGroup = { kind: "group", children: [] };
    run(lines.slice(i + 2, j), g, (x, y) => [x - px0, py1 - y], true, notes);
    // Illustrator puts an invisible backing rectangle first; drop paths with no paint (already dropped) only.
    if (px1 > px0 && py1 > py0) swatches.push({ name, width: px1 - px0, height: py1 - py0, children: g.children });
    i = j;
  }

  const creator = /%%Creator:\s*(.+)/.exec(latin1(bytes.subarray(0, 4096)))?.[1]?.trim();
  return { format: "illustrator-eps", creator, width: x1 - x0, height: y1 - y0, layers, swatches, notes: [...notes] };
}

export type { VNode };
