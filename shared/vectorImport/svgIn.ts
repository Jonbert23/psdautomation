import { r2, type Rgb, type VectorDoc, type VGroup, type VNode, type VPath } from "./types";

/**
 * SVG, read without the browser's DOM so it also runs in a worker and in tests. Supports what design tools export:
 * nested groups (Illustrator writes each layer as a top-level <g id="…">), path/rect/circle/ellipse/line/polyline/
 * polygon, transforms, presentation attributes, inline styles and <style> class rules, <use> of <defs>, clipPath.
 */

interface El {
  tag: string;
  attrs: Record<string, string>;
  children: El[];
  text: string;
}

function parseXml(src: string): El {
  const root: El = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack: El[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      const attrs: Record<string, string> = {};
      const ar = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      while ((a = ar.exec(m[4]))) attrs[a[1]] = decode(a[3] ?? a[4] ?? "");
      const el: El = { tag: m[3].replace(/^svg:/, ""), attrs, children: [], text: "" };
      top.children.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6]) top.text += m[6];
  }
  return root;
}

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");

/* ───────── geometry ───────── */

type M = [number, number, number, number, number, number];
const I: M = [1, 0, 0, 1, 0, 0];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const apply = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function transform(s: string | undefined): M {
  let m: M = I;
  if (!s) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let t: RegExpExecArray | null;
  while ((t = re.exec(s))) {
    const v = (t[2].match(/-?[\d.]+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    let n: M = I;
    switch (t[1]) {
      case "matrix":
        n = [v[0], v[1], v[2], v[3], v[4], v[5]];
        break;
      case "translate":
        n = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0];
        break;
      case "scale":
        n = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
        break;
      case "rotate": {
        const a = ((v[0] ?? 0) * Math.PI) / 180;
        const r: M = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
        n = v.length > 2 ? mul(mul([1, 0, 0, 1, v[1], v[2]], r), [1, 0, 0, 1, -v[1], -v[2]]) : r;
        break;
      }
      case "skewX":
        n = [1, 0, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
        break;
      case "skewY":
        n = [1, Math.tan(((v[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
        break;
    }
    m = mul(m, n);
  }
  return m;
}

/** Any SVG path data, transformed, as absolute M/L/C/Z. */
export function normalisePath(d: string, m: M): string {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  const out: string[] = [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cx = 0; // last control point, for S/T
  let cy = 0;
  let prev = "";
  const P = (px: number, py: number) => {
    const [a, b] = apply(m, px, py);
    return `${r2(a)} ${r2(b)}`;
  };
  const num = () => Number(toks[i++]);
  const curve = (x1: number, y1: number, x2: number, y2: number, ex: number, ey: number) => {
    out.push(`C${P(x1, y1)} ${P(x2, y2)} ${P(ex, ey)}`);
    cx = x2;
    cy = y2;
    x = ex;
    y = ey;
  };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase() && cmd !== "z" ? true : false;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M": {
        x = num() + ox;
        y = num() + oy;
        sx = x;
        sy = y;
        out.push("M" + P(x, y));
        cmd = rel ? "l" : "L";
        prev = "M";
        continue;
      }
      case "L":
        x = num() + ox;
        y = num() + oy;
        out.push("L" + P(x, y));
        break;
      case "H":
        x = num() + ox;
        out.push("L" + P(x, y));
        break;
      case "V":
        y = num() + oy;
        out.push("L" + P(x, y));
        break;
      case "C": {
        const a = [num() + ox, num() + oy, num() + ox, num() + oy, num() + ox, num() + oy];
        curve(a[0], a[1], a[2], a[3], a[4], a[5]);
        prev = "C";
        continue;
      }
      case "S": {
        const [x1, y1] = prev === "C" ? [2 * x - cx, 2 * y - cy] : [x, y];
        const a = [num() + ox, num() + oy, num() + ox, num() + oy];
        curve(x1, y1, a[0], a[1], a[2], a[3]);
        prev = "C";
        continue;
      }
      case "Q": {
        const qx = num() + ox;
        const qy = num() + oy;
        const ex = num() + ox;
        const ey = num() + oy;
        curve(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
        cx = qx;
        cy = qy;
        prev = "Q";
        continue;
      }
      case "T": {
        const [qx, qy] = prev === "Q" ? [2 * x - cx, 2 * y - cy] : [x, y];
        const ex = num() + ox;
        const ey = num() + oy;
        curve(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
        cx = qx;
        cy = qy;
        prev = "Q";
        continue;
      }
      case "A": {
        const rx = Math.abs(num());
        const ry = Math.abs(num());
        const rot = num();
        const large = num();
        const sweep = num();
        const ex = num() + ox;
        const ey = num() + oy;
        for (const c of arcToCubics(x, y, rx, ry, rot, !!large, !!sweep, ex, ey)) curve(...c);
        break;
      }
      case "Z":
        out.push("Z");
        x = sx;
        y = sy;
        break;
      default:
        i++;
    }
    prev = cmd.toUpperCase();
  }
  return out.join("");
}

type C6 = [number, number, number, number, number, number];
function arcToCubics(x1: number, y1: number, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean, x2: number, y2: number): C6[] {
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) co = -co;
  const cxp = (co * rx * y1p) / ry;
  const cyp = (-co * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2));
  const out: C6[] = [];
  const step = dt / n;
  const k = (4 / 3) * Math.tan(step / 4);
  let t = t1;
  for (let i = 0; i < n; i++) {
    const a = Math.cos(t);
    const b = Math.sin(t);
    const c = Math.cos(t + step);
    const d = Math.sin(t + step);
    const pt = (px: number, py: number): [number, number] => [cos * rx * px - sin * ry * py + cx, sin * rx * px + cos * ry * py + cy];
    const p1 = pt(a - k * b, b + k * a);
    const p2 = pt(c + k * d, d - k * c);
    const p3 = pt(c, d);
    out.push([p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]]);
    t += step;
  }
  return out;
}

/* ───────── styles ───────── */

const NAMED: Record<string, string> = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", gray: "#808080", grey: "#808080", orange: "#ffa500", purple: "#800080" };

function parseColour(v: string | undefined, notes: Set<string>, gradients: Record<string, Rgb>): Rgb | null | undefined {
  if (v === undefined) return undefined;
  v = v.trim();
  if (v === "none" || v === "transparent") return null;
  const url = /url\(#([^)]+)\)/.exec(v);
  if (url) {
    notes.add("Gradient and pattern fills are drawn in a solid colour.");
    return gradients[url[1]] ?? { r: 128, g: 128, b: 128 };
  }
  if (NAMED[v.toLowerCase()]) v = NAMED[v.toLowerCase()];
  let m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16) };
  m = /^#([0-9a-f]{6})/i.exec(v);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16) };
  m = /rgba?\(\s*([\d.]+)%?\s*,?\s*([\d.]+)%?\s*,?\s*([\d.]+)%?/i.exec(v);
  if (m) return { r: +m[1], g: +m[2], b: +m[3] };
  return undefined;
}

type Style = Record<string, string>;
const styleAttr = (s: string | undefined): Style =>
  Object.fromEntries(
    (s ?? "")
      .split(";")
      .map((p) => p.split(":").map((x) => x.trim()))
      .filter((p) => p.length === 2 && p[0]),
  );

const PROPS = ["fill", "stroke", "stroke-width", "opacity", "fill-opacity", "fill-rule", "display", "visibility"];

/* ───────── reader ───────── */

export function readSvg(src: string): VectorDoc {
  const root = parseXml(src);
  const svg = findFirst(root, "svg");
  if (!svg) throw new Error("This file is not an SVG.");
  const notes = new Set<string>();
  const vb = (svg.attrs.viewBox ?? "").split(/[\s,]+/).map(Number);
  const W = vb.length === 4 && vb[2] > 0 ? vb[2] : parseFloat(svg.attrs.width ?? "0") || 1000;
  const H = vb.length === 4 && vb[3] > 0 ? vb[3] : parseFloat(svg.attrs.height ?? "0") || 1000;
  const base: M = vb.length === 4 ? [1, 0, 0, 1, -vb[0], -vb[1]] : I;

  // Class rules from <style> blocks: ".a{fill:#fff}" and ".a, .b{…}".
  const classes: Record<string, Style> = {};
  for (const st of findAll(root, "style")) {
    const css = st.text.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const props = styleAttr(rule[2]);
      for (const sel of rule[1].split(",")) {
        const c = /^\s*\.([\w-]+)\s*$/.exec(sel);
        if (c) classes[c[1]] = { ...classes[c[1]], ...props };
      }
    }
  }
  const ids: Record<string, El> = {};
  const index = (e: El) => {
    if (e.attrs.id) ids[e.attrs.id] = e;
    e.children.forEach(index);
  };
  index(root);
  // A gradient fill becomes its middle stop's colour.
  const gradients: Record<string, Rgb> = {};
  for (const g of [...findAll(root, "linearGradient"), ...findAll(root, "radialGradient")]) {
    let stops = g.children.filter((c) => c.tag === "stop");
    const href = g.attrs["xlink:href"] ?? g.attrs.href;
    if (!stops.length && href) stops = (ids[href.slice(1)]?.children ?? []).filter((c) => c.tag === "stop");
    const s = stops[Math.floor(stops.length / 2)];
    if (s && g.attrs.id) {
      const c = parseColour(styleAttr(s.attrs.style)["stop-color"] ?? s.attrs["stop-color"], notes, {});
      if (c) gradients[g.attrs.id] = c;
    }
  }

  const styleOf = (e: El, inherited: Style): Style => {
    const s: Style = { ...inherited };
    delete s.opacity; // opacity does not inherit; it multiplies (handled below)
    for (const c of (e.attrs.class ?? "").split(/\s+/)) if (classes[c]) Object.assign(s, classes[c]);
    for (const p of PROPS) if (e.attrs[p] !== undefined) s[p] = e.attrs[p];
    Object.assign(s, styleAttr(e.attrs.style));
    return s;
  };

  const shapePath = (e: El): string | null => {
    const n = (k: string) => parseFloat(e.attrs[k] ?? "0") || 0;
    switch (e.tag) {
      case "path":
        return e.attrs.d ?? null;
      case "rect": {
        const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
        if (w <= 0 || h <= 0) return null;
        let rx = n("rx");
        let ry = n("ry") || rx;
        rx ||= ry;
        rx = Math.min(rx, w / 2);
        ry = Math.min(ry, h / 2);
        if (!rx) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
        return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
      }
      case "circle":
      case "ellipse": {
        const cx = n("cx");
        const cy = n("cy");
        const rx = e.tag === "circle" ? n("r") : n("rx");
        const ry = e.tag === "circle" ? n("r") : n("ry");
        if (rx <= 0 || ry <= 0) return null;
        return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
      }
      case "line":
        return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
      case "polyline":
      case "polygon": {
        const p = (e.attrs.points ?? "").trim().split(/[\s,]+/).map(Number);
        if (p.length < 4) return null;
        let d = `M${p[0]} ${p[1]}`;
        for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
        return e.tag === "polygon" ? d + "Z" : d;
      }
      default:
        return null;
    }
  };

  const clipOf = (e: El, m: M): string | undefined => {
    const ref = /url\(#([^)]+)\)/.exec(e.attrs["clip-path"] ?? styleAttr(e.attrs.style)["clip-path"] ?? "");
    const cp = ref ? ids[ref[1]] : undefined;
    if (!cp) return undefined;
    const parts: string[] = [];
    const walk = (c: El, cm: M) => {
      const mm = mul(cm, transform(c.attrs.transform));
      const d = shapePath(c);
      if (d) parts.push(normalisePath(d, mm));
      if (c.tag === "use") {
        const t = ids[(c.attrs["xlink:href"] ?? c.attrs.href ?? "").slice(1)];
        if (t) walk(t, mul(mm, [1, 0, 0, 1, parseFloat(c.attrs.x ?? "0") || 0, parseFloat(c.attrs.y ?? "0") || 0]));
      }
      c.children.forEach((k) => walk(k, mm));
    };
    cp.children.forEach((c) => walk(c, m));
    return parts.join("") || undefined;
  };

  const visit = (e: El, m: M, inherited: Style, opacity: number, depth: number): VNode[] => {
    if (["defs", "clipPath", "mask", "symbol", "style", "title", "desc", "metadata", "linearGradient", "radialGradient", "pattern", "marker"].includes(e.tag)) return [];
    if (e.tag === "text") {
      notes.add("Text was skipped; convert it to outlines to bring it in as shapes.");
      return [];
    }
    if (e.tag === "image") {
      notes.add("Embedded images were skipped.");
      return [];
    }
    const st = styleOf(e, inherited);
    if (st.display === "none" || st.visibility === "hidden") return [];
    const mm = mul(m, transform(e.attrs.transform));
    const op = opacity * (st.opacity !== undefined ? parseFloat(st.opacity) : 1);
    if (e.tag === "g" || e.tag === "svg" || e.tag === "a" || e.tag === "switch") {
      const g: VGroup = { kind: "group", children: [] };
      const name = e.attrs["inkscape:label"] ?? e.attrs["data-name"] ?? e.attrs.id;
      if (name) g.name = name.replace(/_x5F_/g, "_").replace(/_x20_/g, " ").replace(/_/g, " ").trim();
      const clip = clipOf(e, mm);
      if (clip) g.clip = clip;
      for (const c of e.children) g.children.push(...visit(c, mm, st, op, depth + 1));
      return g.children.length ? [g] : [];
    }
    if (e.tag === "use") {
      const t = ids[(e.attrs["xlink:href"] ?? e.attrs.href ?? "").slice(1)];
      if (!t) return [];
      const um = mul(mm, [1, 0, 0, 1, parseFloat(e.attrs.x ?? "0") || 0, parseFloat(e.attrs.y ?? "0") || 0]);
      const inner = t.tag === "symbol" ? { ...t, tag: "g" } : t;
      return visit(inner, um, st, op, depth + 1);
    }
    const raw = shapePath(e);
    if (!raw) return [];
    const fill = parseColour(st.fill, notes, gradients);
    const strokeC = parseColour(st.stroke, notes, gradients);
    const scale = Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2])) || 1;
    const p: VPath = {
      kind: "path",
      d: normalisePath(raw, mm),
      // SVG's default fill is black; lines have no fill.
      fill: e.tag === "line" || e.tag === "polyline" ? (fill ?? null) : fill === undefined ? { r: 0, g: 0, b: 0 } : fill,
      stroke: strokeC ? { color: strokeC, width: (parseFloat(st["stroke-width"] ?? "1") || 1) * scale } : null,
      opacity: op * (st["fill-opacity"] !== undefined ? parseFloat(st["fill-opacity"]) : 1),
      evenOdd: st["fill-rule"] === "evenodd",
    };
    if (e.attrs.id) p.name = e.attrs.id;
    const clip = clipOf(e, mm);
    if (!p.fill && !p.stroke) return [];
    return clip ? [{ kind: "group", children: [p], clip }] : [p];
  };

  const top = visit({ ...svg, tag: "g", attrs: { ...svg.attrs, transform: "" } }, base, {}, 1, 0);
  const all = top[0]?.kind === "group" ? top[0].children : top;
  // Top-level groups are the layers; loose shapes at the top level form one more layer.
  const layers: VGroup[] = [];
  let loose: VNode[] = [];
  for (const n of all) {
    if (n.kind === "group") {
      if (loose.length) layers.push({ kind: "group", name: `Layer ${layers.length + 1}`, children: loose });
      loose = [];
      layers.push({ ...n, name: n.name ?? `Layer ${layers.length + 1}` });
    } else loose.push(n);
  }
  if (loose.length) layers.push({ kind: "group", name: `Layer ${layers.length + 1}`, children: loose });
  return { format: "svg", width: W, height: H, layers, swatches: [], notes: [...notes] };
}

function findFirst(e: El, tag: string): El | undefined {
  if (e.tag === tag) return e;
  for (const c of e.children) {
    const f = findFirst(c, tag);
    if (f) return f;
  }
  return undefined;
}

function findAll(e: El, tag: string, out: El[] = []): El[] {
  if (e.tag === tag) out.push(e);
  e.children.forEach((c) => findAll(c, tag, out));
  return out;
}
