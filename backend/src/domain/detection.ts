// Domain types for surface detection (req 5.2). Pure, no IO.
import type { SurfaceKind } from "./models.js";

/**
 * A normalized bounding box, each value in [0, 1] relative to image size.
 * Origin is the top-left corner.
 */
export interface BoundingBox {
  readonly xMin: number;
  readonly yMin: number;
  readonly xMax: number;
  readonly yMax: number;
}

/**
 * A detected surface region hint. These are suggestions the user reviews
 * and corrects before masks are baked for redesign/estimation.
 */
export interface RegionHint {
  readonly kind: SurfaceKind;
  readonly box: BoundingBox;
  /** Model confidence in [0, 1], when available. */
  readonly confidence?: number;
}

/** Tunables for pruning raw detections into a clean region set. */
export interface RefineHintOptions {
  /** Drop hints whose confidence is below this (only when confidence exists). */
  readonly minConfidence?: number;
  /** Drop boxes covering more than this fraction of the image (spurious full-frame hits). */
  readonly maxAreaFraction?: number;
  /** Same-kind boxes overlapping above this IoU are treated as duplicates. */
  readonly iouThreshold?: number;
}

const DEFAULT_REFINE: Required<RefineHintOptions> = {
  minConfidence: 0.3,
  maxAreaFraction: 0.9,
  iouThreshold: 0.6,
};

/** Normalized box area in [0, 1]. Returns 0 for degenerate boxes. */
export function boxArea(b: BoundingBox): number {
  return Math.max(0, b.xMax - b.xMin) * Math.max(0, b.yMax - b.yMin);
}

/** Intersection-over-union of two normalized boxes, in [0, 1]. */
export function iou(a: BoundingBox, b: BoundingBox): number {
  const ix = Math.max(0, Math.min(a.xMax, b.xMax) - Math.max(a.xMin, b.xMin));
  const iy = Math.max(0, Math.min(a.yMax, b.yMax) - Math.max(a.yMin, b.yMin));
  const inter = ix * iy;
  if (inter <= 0) return 0;
  const union = boxArea(a) + boxArea(b) - inter;
  return union <= 0 ? 0 : inter / union;
}

/**
 * Prune raw model detections into a clean, reviewable region set:
 * drops degenerate, full-frame, and low-confidence boxes, then removes
 * heavily-overlapping duplicates of the same kind (keeping the most confident).
 * Pure: no IO, fully deterministic.
 */
export function refineRegionHints(
  hints: readonly RegionHint[],
  options: RefineHintOptions = {}
): RegionHint[] {
  const { minConfidence, maxAreaFraction, iouThreshold } = {
    ...DEFAULT_REFINE,
    ...options,
  };

  const viable = hints.filter((h) => {
    const area = boxArea(h.box);
    if (area <= 0) return false; // degenerate / zero-area
    if (area > maxAreaFraction) return false; // whole-frame spurious hit
    if (h.confidence !== undefined && h.confidence < minConfidence) return false;
    return true;
  });

  // Greedy non-max suppression: prefer higher confidence, drop same-kind overlaps.
  const ranked = [...viable].sort((a, b) => (b.confidence ?? 1) - (a.confidence ?? 1));
  const kept: RegionHint[] = [];
  for (const h of ranked) {
    const isDuplicate = kept.some(
      (k) => k.kind === h.kind && iou(k.box, h.box) > iouThreshold
    );
    if (!isDuplicate) kept.push(h);
  }
  return kept;
}
