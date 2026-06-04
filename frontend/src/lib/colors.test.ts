import { describe, expect, it } from "vitest";
import { SHADE_PALETTE, shadeByHex, colorLabel } from "./colors";

describe("shadeByHex", () => {
  it("finds a palette shade by exact hex", () => {
    expect(shadeByHex("#F4F1EA")?.name).toBe("Ivory White");
  });

  it("is case-insensitive", () => {
    expect(shadeByHex("#f4f1ea")?.name).toBe("Ivory White");
  });

  it("returns undefined for an unknown hex", () => {
    expect(shadeByHex("#123456")).toBeUndefined();
  });
});

describe("colorLabel", () => {
  it("uses the explicit name when provided", () => {
    expect(colorLabel({ hex: "#000000", name: "Midnight" })).toBe("Midnight");
  });

  it("falls back to the palette name when hex matches a known shade", () => {
    expect(colorLabel({ hex: "#9E4638" })).toBe("Brick Red");
  });

  it("describes a custom colour by its hex when unknown", () => {
    expect(colorLabel({ hex: "#abcdef" })).toBe("custom (#abcdef)");
  });
});

describe("SHADE_PALETTE", () => {
  it("has unique hex values", () => {
    const hexes = SHADE_PALETTE.map((s) => s.hex.toLowerCase());
    expect(new Set(hexes).size).toBe(hexes.length);
  });

  it("every shade has a non-empty name and a valid hex", () => {
    for (const s of SHADE_PALETTE) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});
