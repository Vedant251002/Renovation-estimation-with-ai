// Area estimation business rules (req 5.5). Pure, no IO.
// Strategy: use a reference object of known real size (a standard door or
// window) to derive a feet-per-pixel scale, then size every region from it.
// Approximate by design; the spec accepts reference-based estimation.
import { InvalidAssignmentError } from "./errors.js";
import type { BoundingBox } from "./detection.js";
import type { SurfaceKind } from "./models.js";

/** Standard real-world reference dimensions in feet (Indian residential norms). */
export const REFERENCE_SIZES: Partial<Record<SurfaceKind, { heightFt: number }>> = {
  door: { heightFt: 6.9 }, // ~2100 mm standard door leaf
  window: { heightFt: 4.0 }, // ~1200 mm typical window
};

export interface RegionBox {
  readonly id: string;
  readonly kind: SurfaceKind;
  readonly box: BoundingBox; // normalized 0-1
}

export interface AreaResult {
  readonly id: string;
  readonly kind: SurfaceKind;
  readonly areaSqft: number; // for area-measured work
  readonly widthFt: number;
  readonly heightFt: number;
  readonly lengthFt: number; // horizontal extent, for length-measured work (railings)
}

export interface AreaEstimateInput {
  readonly imageWidthPx: number;
  readonly imageHeightPx: number;
  readonly regions: readonly RegionBox[];
  /**
   * Optional explicit scale override (req 5.5 allows user-supplied measurement).
   * If provided, it wins over reference detection.
   */
  readonly ftPerPixelOverride?: number;
}

export interface AreaEstimate {
  readonly ftPerPixel: number;
  readonly referenceRegionId?: string;
  readonly results: readonly AreaResult[];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function boxPixelSize(
  box: BoundingBox,
  wPx: number,
  hPx: number
): { widthPx: number; heightPx: number } {
  return {
    widthPx: (box.xMax - box.xMin) * wPx,
    heightPx: (box.yMax - box.yMin) * hPx,
  };
}

/** Pick the most reliable reference region present (door preferred over window). */
function pickReference(regions: readonly RegionBox[]): RegionBox | undefined {
  return (
    regions.find((r) => r.kind === "door") ??
    regions.find((r) => r.kind === "window")
  );
}

/**
 * Derive feet-per-pixel either from an explicit override or a reference object.
 * Assumes square pixels (isotropic scale), valid for ordinary photos.
 */
function resolveScale(input: AreaEstimateInput): {
  ftPerPixel: number;
  referenceRegionId?: string;
} {
  if (input.ftPerPixelOverride && input.ftPerPixelOverride > 0) {
    return { ftPerPixel: input.ftPerPixelOverride };
  }
  const ref = pickReference(input.regions);
  if (!ref) {
    throw new InvalidAssignmentError(
      "No door or window detected to scale from; provide ftPerPixelOverride"
    );
  }
  const refSize = REFERENCE_SIZES[ref.kind];
  if (!refSize) {
    throw new InvalidAssignmentError(`No reference size for ${ref.kind}`);
  }
  const { heightPx } = boxPixelSize(ref.box, input.imageWidthPx, input.imageHeightPx);
  if (heightPx <= 0) {
    throw new InvalidAssignmentError("Reference region has zero height");
  }
  return { ftPerPixel: refSize.heightFt / heightPx, referenceRegionId: ref.id };
}

export function estimateAreas(input: AreaEstimateInput): AreaEstimate {
  if (input.imageWidthPx <= 0 || input.imageHeightPx <= 0) {
    throw new InvalidAssignmentError("Image dimensions must be positive");
  }

  const { ftPerPixel, referenceRegionId } = resolveScale(input);

  const results = input.regions.map<AreaResult>((r) => {
    const { widthPx, heightPx } = boxPixelSize(
      r.box,
      input.imageWidthPx,
      input.imageHeightPx
    );
    const widthFt = widthPx * ftPerPixel;
    const heightFt = heightPx * ftPerPixel;
    return {
      id: r.id,
      kind: r.kind,
      widthFt: round2(widthFt),
      heightFt: round2(heightFt),
      areaSqft: round2(widthFt * heightFt),
      lengthFt: round2(widthFt),
    };
  });

  return { ftPerPixel, referenceRegionId, results };
}
