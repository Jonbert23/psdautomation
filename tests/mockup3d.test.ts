import { describe, expect, it } from "vitest";
import { CREW_NECK_TEE, meshForPart } from "../src/studio/mockup3d/models";

describe("3D mockup part mapping", () => {
  it("maps layout part names to the shirt's meshes", () => {
    expect(meshForPart("Front body")).toBe("front_body");
    expect(meshForPart("Back body")).toBe("back_body");
    expect(meshForPart("Left sleeve")).toBe("left_sleeve");
    expect(meshForPart("Right sleeve")).toBe("right_sleeve");
    expect(meshForPart("Left Short")).toBeNull();
    expect(meshForPart("Collar trim")).toBeNull();
  });
  it("knows which layouts the tee was fitted to", () => {
    expect(CREW_NECK_TEE.fits.test("Men R-Neck T-Shirt")).toBe(true);
    expect(CREW_NECK_TEE.fits.test("Men V-Neck Raglan T-Shirt")).toBe(false);
    expect(CREW_NECK_TEE.fits.test("Men Volleyball Jersey")).toBe(false);
  });
});
