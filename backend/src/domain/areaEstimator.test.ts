import { describe, expect, it } from "vitest";
import { estimateAreas } from "./areaEstimator.js";
import { InvalidAssignmentError } from "./errors.js";
import type { RegionBox } from "./areaEstimator.js";

const imageWidthPx = 1000;
const imageHeightPx = 1000;

// A door occupying 10% of image height => 100px tall, reference 6.9ft.
const door: RegionBox = {
  id: "door1",
  kind: "door",
  box: { xMin: 0.4, yMin: 0.6, xMax: 0.5, yMax: 0.7 },
};

describe("estimateAreas", () => {
  it("derives scale from a door and sizes a wall region", () => {
    const wall: RegionBox = {
      id: "wall1",
      kind: "wall",
      box: { xMin: 0, yMin: 0, xMax: 1, yMax: 0.5 }, // 1000px x 500px
    };
    const est = estimateAreas({
      imageWidthPx,
      imageHeightPx,
      regions: [door, wall],
    });
    // door height 100px = 6.9ft => 0.069 ft/px
    expect(est.ftPerPixel).toBeCloseTo(0.069);
    expect(est.referenceRegionId).toBe("door1");
    const wallResult = est.results.find((r) => r.id === "wall1")!;
    // wall: 1000px*0.069=69ft wide, 500px*0.069=34.5ft tall => 2380.5 sqft
    expect(wallResult.widthFt).toBeCloseTo(69);
    expect(wallResult.heightFt).toBeCloseTo(34.5);
    expect(wallResult.areaSqft).toBeCloseTo(2380.5);
  });

  it("honors an explicit ftPerPixel override over reference detection", () => {
    const wall: RegionBox = {
      id: "wall1",
      kind: "wall",
      box: { xMin: 0, yMin: 0, xMax: 0.5, yMax: 0.5 },
    };
    const est = estimateAreas({
      imageWidthPx,
      imageHeightPx,
      regions: [wall],
      ftPerPixelOverride: 0.05,
    });
    expect(est.ftPerPixel).toBe(0.05);
    // 500px*0.05=25ft each side => 625 sqft
    expect(est.results[0].areaSqft).toBeCloseTo(625);
  });

  it("throws when no reference object and no override are available", () => {
    const wall: RegionBox = {
      id: "wall1",
      kind: "wall",
      box: { xMin: 0, yMin: 0, xMax: 1, yMax: 1 },
    };
    expect(() =>
      estimateAreas({ imageWidthPx, imageHeightPx, regions: [wall] })
    ).toThrow(InvalidAssignmentError);
  });
});
