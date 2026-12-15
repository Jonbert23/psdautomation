import { describe, expect, it } from "vitest";
import { extractDesign } from "../shared/vectorImport/extract";
import { readDesignFile } from "../shared/vectorImport/read";

const enc = (s: string) => new TextEncoder().encode(s);
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="#111111"/>${body}</svg>`;
const extract = (body: string) => extractDesign(readDesignFile("t.svg", enc(svg(body))));

/** A block letter (an outline with a hole), w by h at x,y. */
const letter = (x: number, y: number, w = 22, h = 34) => `M${x} ${y}h${w}v${h}h${-w}Z M${x + 6} ${y + 6}v${h - 12}h${w - 12}v${-(h - 12)}Z`;

describe("logos and lettering in imports", () => {
  it("finds a word and leaves it out of the template", () => {
    const word = Array.from({ length: 6 }, (_, i) => letter(110 + i * 30, 120)).join(" ");
    const ex = extract(`<path d="M0 300 C120 260 260 360 400 300 V500 H0 Z" fill="#c0392b"/><g><path fill-rule="evenodd" d="${word}" fill="#ffffff"/><path d="M100 170h200v6h-200z" fill="#ffffff"/></g>`);
    const text = ex.elements.filter((e) => e.marking === "text");
    expect(text).toHaveLength(1);
    // The swoosh is art.
    expect(ex.elements.some((e) => !e.marking && e.colors[0] === "#c0392b")).toBe(true);
  });

  it("keeps blades, stripes and mirrored ornaments as art", () => {
    const blades = Array.from({ length: 6 }, (_, i) => `M${40 + i * 14} 200 l10 -${60 + i * 12} l4 0 l-8 ${64 + i * 12}Z`).join(" ");
    const orn = (x: number) => `<g><path d="M${x} 60h40v40h-40z" fill="#d4a017"/><path d="M${x + 10} 70h20v20h-20z" fill="#1f3a93"/><path d="M${x + 15} 75h10v10h-10z" fill="#d4a017"/></g>`;
    const ex = extract(`<path d="${blades}" fill="#eeeeee"/>${orn(60)}${orn(400 - 60 - 40)}`);
    expect(ex.elements.filter((e) => e.marking)).toEqual([]);
  });

  it("trusts the file's own names", () => {
    const ex = extract(`<g id="Sponsor"><path d="M150 100h100v40h-100z" fill="#ffffff"/><path d="M160 110h20v20h-20z" fill="#e74c3c"/></g>`);
    expect(ex.elements.find((e) => e.marking)?.marking).toBe("logo");
  });
});
