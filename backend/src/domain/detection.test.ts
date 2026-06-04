import { describe, expect, it } from "vitest";
import { boxArea, iou, refineRegionHints } from "./detection.js";
import type { BoundingBox, RegionHint } from "./detection.js";

const box = (xMin: number, yMin: number, xMax: number, yMax: number): BoundingBox => ({
  xMin,
  yMin,
  xMax,
  yMax,
});

describe("boxArea", () => {
  it("computes normalized area", () => {
    expect(boxArea(box(0.2, 0.1, 0.6, 0.8))).toBeCloseTo(0.28);
  });

  it("is zero for degenerate boxes", () => {
    expect(boxArea(box(0.5, 0.5, 0.5, 0.9))).toBe(0);
    expect(boxArea(box(0.6, 0.1, 0.2, 0.8))).toBe(0); // inverted
  });
});

describe("iou", () => {
  it("is 1 for identical boxes", () => {
    expect(iou(box(0.1, 0.1, 0.5, 0.5), box(0.1, 0.1, 0.5, 0.5))).toBeCloseTo(1);
  });

  it("is 0 for disjoint boxes", () => {
    expect(iou(box(0, 0, 0.2, 0.2), box(0.5, 0.5, 0.8, 0.8))).toBe(0);
  });
});

describe("refineRegionHints", () => {
  it("drops near full-frame boxes", () => {
    const hints: RegionHint[] = [
      { kind: "wall", box: box(0, 0, 1, 1) }, // whole frame
      { kind: "window", box: box(0.4, 0.3, 0.6, 0.5) },
    ];
    expect(refineRegionHints(hints).map((h) => h.kind)).toEqual(["window"]);
  });

  it("drops degenerate zero-area boxes", () => {
    const hints: RegionHint[] = [{ kind: "door", box: box(0.5, 0.5, 0.5, 0.9) }];
    expect(refineRegionHints(hints)).toEqual([]);
  });

  it("drops low-confidence detections", () => {
    const hints: RegionHint[] = [
      { kind: "window", box: box(0.1, 0.1, 0.3, 0.3), confidence: 0.1 },
      { kind: "window", box: box(0.6, 0.1, 0.8, 0.3), confidence: 0.8 },
    ];
    const kept = refineRegionHints(hints);
    expect(kept).toHaveLength(1);
    expect(kept[0].confidence).toBe(0.8);
  });

  it("de-duplicates overlapping same-kind boxes, keeping the most confident", () => {
    const hints: RegionHint[] = [
      { kind: "window", box: box(0.1, 0.1, 0.4, 0.4), confidence: 0.6 },
      { kind: "window", box: box(0.11, 0.11, 0.41, 0.41), confidence: 0.95 }, // near-duplicate
    ];
    const kept = refineRegionHints(hints);
    expect(kept).toHaveLength(1);
    expect(kept[0].confidence).toBe(0.95);
  });

  it("keeps overlapping boxes of different kinds", () => {
    const hints: RegionHint[] = [
      { kind: "window", box: box(0.1, 0.1, 0.4, 0.4) },
      { kind: "wall", box: box(0.1, 0.1, 0.4, 0.4) },
    ];
    expect(refineRegionHints(hints)).toHaveLength(2);
  });
});
