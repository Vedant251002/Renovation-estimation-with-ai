import { describe, expect, it } from "vitest";
import { calculateCostLine } from "./costCalculator.js";
import { InvalidAssignmentError } from "./errors.js";
import { calculateQuantity } from "./quantityCalculator.js";
import type { Material, SurfaceRegion } from "./models.js";

const texturePaint: Material = {
  id: "paint_texture",
  name: "Texture Paint",
  category: "paint",
  appliesTo: ["wall"],
  measure: "area",
  unitLabel: "litre",
  wastagePct: 10,
  materialRatePerUnit: 320,
  coverageSqftPerUnit: 40,
  coats: 2,
  laborRatePerSqft: 18,
};

const glassRailing: Material = {
  id: "glass_railing",
  name: "Glass Railing",
  category: "railing",
  appliesTo: ["balcony"],
  measure: "length",
  unitLabel: "ft",
  wastagePct: 5,
  materialRatePerUnit: 650,
  laborRatePerFt: 120,
};

describe("calculateQuantity (area)", () => {
  it("applies coats and wastage, then rounds up to whole units", () => {
    const region: SurfaceRegion = { id: "r1", kind: "wall", areaSqft: 100 };
    const q = calculateQuantity(texturePaint, region);
    // 100 * 2 coats = 200, * 1.10 wastage = 220 sqft; / 40 = 5.5 -> 6 litres
    expect(q.effectiveMeasurement).toBeCloseTo(220);
    expect(q.unitsRequired).toBe(6);
  });

  it("rejects a material applied to an incompatible surface", () => {
    const region: SurfaceRegion = { id: "r2", kind: "window", areaSqft: 50 };
    expect(() => calculateQuantity(texturePaint, region)).toThrow(
      InvalidAssignmentError
    );
  });

  it("rejects a region missing the required area", () => {
    const region: SurfaceRegion = { id: "r3", kind: "wall" };
    expect(() => calculateQuantity(texturePaint, region)).toThrow(
      InvalidAssignmentError
    );
  });
});

describe("calculateQuantity (length)", () => {
  it("applies wastage and rounds up linear feet", () => {
    const region: SurfaceRegion = { id: "r4", kind: "balcony", lengthFt: 20 };
    const q = calculateQuantity(glassRailing, region);
    // 20 * 1.05 = 21 ft
    expect(q.unitsRequired).toBe(21);
  });
});

describe("calculateCostLine", () => {
  it("charges material per unit and labor on the base measurement", () => {
    const region: SurfaceRegion = { id: "r1", kind: "wall", areaSqft: 100 };
    const q = calculateQuantity(texturePaint, region);
    const line = calculateCostLine(texturePaint, q);
    // material: 6 * 320 = 1920; labor: 100 * 18 = 1800
    expect(line.materialCost).toBe(1920);
    expect(line.laborCost).toBe(1800);
    expect(line.totalCost).toBe(3720);
  });

  it("honors rate overrides (5.7)", () => {
    const region: SurfaceRegion = { id: "r1", kind: "wall", areaSqft: 100 };
    const q = calculateQuantity(texturePaint, region);
    const line = calculateCostLine(texturePaint, q, { materialRatePerUnit: 400 });
    expect(line.materialCost).toBe(2400); // 6 * 400
  });
});
