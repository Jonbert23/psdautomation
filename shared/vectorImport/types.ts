/**
 * A vector document read from an uploaded design file (Illustrator EPS, CorelDRAW EPS or SVG), in one common form:
 * layers of groups and paths, in paint order (first is bottom). Coordinates are in the file's own units with the
 * origin at the artboard's top-left and y pointing down.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface VPath {
  kind: "path";
  name?: string;
  /** Absolute commands only: M, L, C, Z, numbers rounded to 0.01. */
  d: string;
  fill: Rgb | null;
  stroke: { color: Rgb; width: number } | null;
  /** 0..1, from the object's transparency. */
  opacity: number;
  /** Hidden in the source file: kept so it can still be picked, but left out of previews and templates. */
  hidden?: boolean;
  evenOdd: boolean;
}

export interface VGroup {
  kind: "group";
  name?: string;
  children: VNode[];
  /** A clipping path (same coordinates) that masks the group's children. */
  clip?: string;
  /** Group transparency (0..1), applied to the group as a whole on top of its children's own. */
  opacity?: number;
  /** Hidden in the source file (see VPath.hidden). */
  hidden?: boolean;
}

export type VNode = VPath | VGroup;

export interface VectorDoc {
  /** Where it came from, for messages. */
  format: "illustrator-eps" | "corel-eps" | "svg";
  creator?: string;
  width: number;
  height: number;
  /** Top-level layers (Illustrator layers, SVG top-level groups); CorelDRAW gives one layer of objects. */
  layers: VGroup[];
  /** Pattern swatches stored in the file (Illustrator), each a tile of its own size. */
  swatches: { name: string; width: number; height: number; children: VNode[] }[];
  /** Things the reader skipped (text, images, gradients drawn as a solid colour), for the review screen. */
  notes: string[];
}

export const hex = (c: Rgb): string => "#" + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

export const cmyk = (c: number, m: number, y: number, k: number): Rgb => ({ r: 255 * (1 - c) * (1 - k), g: 255 * (1 - m) * (1 - k), b: 255 * (1 - y) * (1 - k) });

/** Builds an absolute path string from points, flipping y about `top` when the source is y-up. */
export class PathBuilder {
  private parts: string[] = [];
  private cx = 0;
  private cy = 0;
  private sx = 0;
  private sy = 0;
  private open = false;
  constructor(private map: (x: number, y: number) => [number, number]) {}
  private p(x: number, y: number): string {
    const [a, b] = this.map(x, y);
    return `${r2(a)} ${r2(b)}`;
  }
  move(x: number, y: number): void {
    if (this.open) this.close();
    this.parts.push("M" + this.p(x, y));
    this.cx = this.sx = x;
    this.cy = this.sy = y;
    this.open = true;
  }
  line(x: number, y: number): void {
    this.parts.push("L" + this.p(x, y));
    this.cx = x;
    this.cy = y;
  }
  curve(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    this.parts.push(`C${this.p(x1, y1)} ${this.p(x2, y2)} ${this.p(x, y)}`);
    this.cx = x;
    this.cy = y;
  }
  get current(): [number, number] {
    return [this.cx, this.cy];
  }
  get start(): [number, number] {
    return [this.sx, this.sy];
  }
  close(): void {
    if (this.open) this.parts.push("Z");
    this.open = false;
  }
  get empty(): boolean {
    return this.parts.length === 0;
  }
  take(): string {
    this.close();
    const d = this.parts.join("");
    this.parts = [];
    return d;
  }
}

export const r2 = (v: number): string => {
  const s = (Math.round(v * 100) / 100).toString();
  return s === "-0" ? "0" : s;
};
