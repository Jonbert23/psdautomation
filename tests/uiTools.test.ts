import { describe, expect, it } from "vitest";
import { emptyProfile } from "../shared/defaults";
import { emptyOrder } from "../shared/orders";
import type { AttributeDefinition, GarmentPart, GarmentProfile, SizeDefinition } from "../shared/types";
import { matchPresets } from "../src/lib/presetMatch";
import { duplicateNames, parsePastedRows, previewFileNames, rowIsBlank } from "../src/lib/orderTools";

function part(id: string, name: string, layer: string): GarmentPart {
  return {
    id,
    name,
    enabled: true,
    required: true,
    sortOrder: 0,
    photoshopLayer: layer,
    layerKind: "group",
    offsetX: 0,
    offsetY: 0,
    scaleMode: "stretch",
    clippingMask: true,
    visibleInOutput: true,
  };
}

function size(id: string, label: string, sortOrder = 0): SizeDefinition {
  return { id, label, description: "", enabled: true, sortOrder, partDimensions: {} };
}

function attr(id: string, key: string, displayName: string, extra: Partial<AttributeDefinition> = {}): AttributeDefinition {
  return {
    id,
    key,
    displayName,
    type: "text",
    description: "",
    required: false,
    defaultValue: "",
    placeholder: "",
    group: "",
    sortOrder: 0,
    options: [],
    ...extra,
  };
}

function profileWith(extra: Partial<GarmentProfile>): GarmentProfile {
  return { ...emptyProfile({ categoryId: "tshirt" }), name: "Jersey", ...extra };
}

describe("matchPresets", () => {
  const parts = [part("p1", "Front", "front"), part("p2", "Left sleeve", "sleeve_l")];
  const sizes = [size("s1", "M"), size("s2", "XL", 1), size("s3", "XXL", 2)];

  it("matches by size word plus layer name or part name", () => {
    const files = ["C:/p/front_M.png", "C:/p/front-XL.png", "C:/p/XL left sleeve.png", "C:/p/front_XXL.png"];
    const { added, empty } = matchPresets(files, sizes, parts, []);
    const find = (s: string, p: string) => added.find((a) => a.sizeId === s && a.partId === p)?.filePath;
    expect(find("s1", "p1")).toBe("C:/p/front_M.png");
    expect(find("s2", "p1")).toBe("C:/p/front-XL.png");
    expect(find("s3", "p1")).toBe("C:/p/front_XXL.png");
    expect(find("s2", "p2")).toBe("C:/p/XL left sleeve.png");
    expect(empty).toBe(2);
  });

  it("does not confuse XL with XXL and never overwrites a filled cell", () => {
    const files = ["C:/p/front_XXL.png"];
    const existing = [{ sizeId: "s1", partId: "p1", filePath: "C:/keep.png" }];
    const { added } = matchPresets(files, sizes, parts, existing);
    expect(added.some((a) => a.sizeId === "s2")).toBe(false);
    expect(added.some((a) => a.sizeId === "s1" && a.partId === "p1")).toBe(false);
  });

  it("prefers the shorter file name", () => {
    const { added } = matchPresets(["/a/front_m_old_copy.png", "/a/front_m.png"], [sizes[0]], [parts[0]], []);
    expect(added[0].filePath).toBe("/a/front_m.png");
  });
});

describe("parsePastedRows", () => {
  const profile = profileWith({
    sizes: [size("s1", "M"), size("s2", "L", 1)],
    attributes: [attr("a1", "name", "Name"), attr("a2", "number", "Number", { type: "number", sortOrder: 1 })],
  });

  it("reads tab separated rows with size and quantity", () => {
    const { rows, problems } = parsePastedRows("CRUZ\t7\tL\t2\nREYES\t10\tm", profile);
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0].attributeValues).toMatchObject({ a1: "CRUZ", a2: 7 });
    expect(rows[0].sizeId).toBe("s2");
    expect(rows[0].quantity).toBe(2);
    expect(rows[1].sizeId).toBe("s1");
    expect(rows[1].quantity).toBe(1);
  });

  it("skips a header row and reports unknown sizes", () => {
    const { rows, problems } = parsePastedRows("Name,Number,Size,Qty\nCRUZ,7,XS,1", profile);
    expect(rows).toHaveLength(1);
    expect(problems[0]).toMatch(/XS/);
  });
});

describe("previewFileNames", () => {
  it("builds one name per copy and flags collisions", () => {
    const profile = profileWith({
      sizes: [size("s1", "M")],
      attributes: [attr("a1", "name", "Name")],
    });
    const order = {
      ...emptyOrder(profile),
      name: "Tigers",
      namingTemplate: "{order}_{size}",
      items: [
        { id: "r1", sizeId: "s1", quantity: 1, attributeValues: { a1: "CRUZ" } },
        { id: "r2", sizeId: "s1", quantity: 1, attributeValues: { a1: "REYES" } },
      ],
    };
    const names = previewFileNames(order, profile);
    expect(names).toEqual(["Tigers_M", "Tigers_M"]);
    expect(duplicateNames(names)).toEqual(["Tigers_M"]);
    expect(duplicateNames(previewFileNames({ ...order, namingTemplate: "{order}_{item}" }, profile))).toEqual([]);
  });

  it("knows when a row is still blank", () => {
    const profile = profileWith({ attributes: [attr("a1", "name", "Name")] });
    expect(rowIsBlank({ id: "r", sizeId: "", quantity: 1, attributeValues: { a1: "" } }, profile)).toBe(true);
    expect(rowIsBlank({ id: "r", sizeId: "", quantity: 1, attributeValues: { a1: "X" } }, profile)).toBe(false);
  });
});
