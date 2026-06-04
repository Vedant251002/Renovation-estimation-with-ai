// Quantity calculation business rules (req 5.6). Pure, no IO.
import {
  InvalidAssignmentError,
} from "./errors.js";
import type {
  Material,
  QuantityResult,
  SurfaceRegion,
} from "./models.js";

/** Round up to whole purchasable units; nothing is sold in fractions here. */
function ceilUnits(value: number): number {
  return Math.ceil(value);
}

function applyWastage(base: number, wastagePct: number): number {
  return base * (1 + wastagePct / 100);
}

/**
 * Compute the material quantity required to cover a region.
 * Validates that the region carries the measurement the material needs.
 */
export function calculateQuantity(
  material: Material,
  region: SurfaceRegion
): QuantityResult {
  if (!material.appliesTo.includes(region.kind)) {
    throw new InvalidAssignmentError(
      `Material ${material.id} cannot be applied to surface ${region.kind}`
    );
  }

  if (material.measure === "area") {
    const base = region.areaSqft;
    if (base == null || base <= 0) {
      throw new InvalidAssignmentError(
        `Region ${region.id} has no area for area-measured material ${material.id}`
      );
    }
    const coats = material.coats ?? 1;
    const effective = applyWastage(base * coats, material.wastagePct);
    const unitsRequired = ceilUnits(effective / unitCoverage(material));
    return {
      regionId: region.id,
      materialId: material.id,
      materialName: material.name,
      measure: "area",
      baseMeasurement: base,
      effectiveMeasurement: effective,
      wastagePct: material.wastagePct,
      unitsRequired,
      unitLabel: material.unitLabel,
    };
  }

  // length-measured
  const base = region.lengthFt;
  if (base == null || base <= 0) {
    throw new InvalidAssignmentError(
      `Region ${region.id} has no length for length-measured material ${material.id}`
    );
  }
  const effective = applyWastage(base, material.wastagePct);
  return {
    regionId: region.id,
    materialId: material.id,
    materialName: material.name,
    measure: "length",
    baseMeasurement: base,
    effectiveMeasurement: effective,
    wastagePct: material.wastagePct,
    unitsRequired: ceilUnits(effective),
    unitLabel: material.unitLabel,
  };
}

/** Sqft (or units) covered by one purchasable unit of an area material. */
function unitCoverage(material: Material): number {
  if (material.tileSizeSqft && material.tileSizeSqft > 0) {
    return material.tileSizeSqft;
  }
  if (material.coverageSqftPerUnit && material.coverageSqftPerUnit > 0) {
    return material.coverageSqftPerUnit;
  }
  throw new InvalidAssignmentError(
    `Area material ${material.id} defines no coverage or tile size`
  );
}
