import { describe, expect, it } from "vitest";
import { groupRegionsForRedesign, buildGroupPrompt } from "./redesignPrompt";
import type { Material, Region } from "../types";

const box = (n: number) => ({ xMin: n, yMin: n, xMax: n + 0.1, yMax: n + 0.1 });

const paint: Material = {
  id: "paint_texture", name: "Texture Paint", category: "paint",
  appliesTo: ["wall"], measure: "area", unitLabel: "litre",
  wastagePct: 10, materialRatePerUnit: 320,
};
const railing: Material = {
  id: "glass_railing", name: "Glass Railing", category: "railing",
  appliesTo: ["balcony", "roof_edge"], measure: "length", unitLabel: "ft",
  wastagePct: 5, materialRatePerUnit: 650,
};
const materials = [paint, railing];

describe("groupRegionsForRedesign", () => {
  it("skips regions without a material", () => {
    const regions: Region[] = [
      { id: "1", kind: "wall", box: box(0.1) }, // no material
    ];
    expect(groupRegionsForRedesign(regions, materials)).toHaveLength(0);
  });

  it("groups regions sharing the same material and colour", () => {
    const regions: Region[] = [
      { id: "1", kind: "wall", box: box(0.1), materialId: "paint_texture", color: { hex: "#A7C7DC", name: "Sky Blue" } },
      { id: "2", kind: "wall", box: box(0.3), materialId: "paint_texture", color: { hex: "#A7C7DC", name: "Sky Blue" } },
    ];
    const groups = groupRegionsForRedesign(regions, materials);
    expect(groups).toHaveLength(1);
    expect(groups[0].boxes).toHaveLength(2);
  });

  it("separates same material with different colours", () => {
    const regions: Region[] = [
      { id: "1", kind: "wall", box: box(0.1), materialId: "paint_texture", color: { hex: "#A7C7DC", name: "Sky Blue" } },
      { id: "2", kind: "wall", box: box(0.3), materialId: "paint_texture", color: { hex: "#9E4638", name: "Brick Red" } },
    ];
    const groups = groupRegionsForRedesign(regions, materials);
    expect(groups).toHaveLength(2);
  });

  it("separates different materials", () => {
    const regions: Region[] = [
      { id: "1", kind: "wall", box: box(0.1), materialId: "paint_texture" },
      { id: "2", kind: "roof_edge", box: box(0.3), materialId: "glass_railing" },
    ];
    expect(groupRegionsForRedesign(regions, materials)).toHaveLength(2);
  });

  it("collects distinct surface kinds within a group", () => {
    const regions: Region[] = [
      { id: "1", kind: "balcony", box: box(0.1), materialId: "glass_railing" },
      { id: "2", kind: "roof_edge", box: box(0.3), materialId: "glass_railing" },
    ];
    const groups = groupRegionsForRedesign(regions, materials);
    expect(groups).toHaveLength(1);
    expect(groups[0].kinds.sort()).toEqual(["balcony", "roof_edge"]);
  });
});

describe("buildGroupPrompt", () => {
  it("includes the colour name, material, and surface", () => {
    const prompt = buildGroupPrompt({
      materialName: "Texture Paint",
      kinds: ["wall"],
      color: { hex: "#A7C7DC", name: "Sky Blue" },
    });
    expect(prompt).toContain("Sky Blue");
    expect(prompt).toContain("Texture Paint");
    expect(prompt).toContain("wall");
  });

  it("instructs the model to leave other surfaces unchanged", () => {
    const prompt = buildGroupPrompt({ materialName: "Texture Paint", kinds: ["wall"] });
    expect(prompt.toLowerCase()).toContain("exactly the same");
  });

  it("omits colour text when no colour is chosen", () => {
    const prompt = buildGroupPrompt({ materialName: "Glass Railing", kinds: ["balcony"] });
    expect(prompt.startsWith("Glass Railing")).toBe(true);
  });

  it("formats multi-word surface kinds with spaces", () => {
    const prompt = buildGroupPrompt({ materialName: "Glass Railing", kinds: ["roof_edge"] });
    expect(prompt).toContain("roof edge");
    expect(prompt).not.toContain("roof_edge");
  });
});
