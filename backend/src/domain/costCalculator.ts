// Cost calculation business rules (req 5.7). Pure, no IO.
import { InvalidAssignmentError } from "./errors.js";
import type {
  CostLine,
  Material,
  QuantityResult,
  RateOverrides,
} from "./models.js";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Compute the cost for one quantified assignment.
 * Material cost is per purchasable unit; labor is charged on the base
 * measurement (you pay labor for the real surface, not the wastage).
 * Overrides let the user adjust rates (5.7).
 */
export function calculateCostLine(
  material: Material,
  quantity: QuantityResult,
  overrides?: RateOverrides
): CostLine {
  const materialRate = overrides?.materialRatePerUnit ?? material.materialRatePerUnit;
  const materialCost = quantity.unitsRequired * materialRate;

  let laborCost: number;
  if (material.measure === "area") {
    const laborRate = overrides?.laborRatePerSqft ?? material.laborRatePerSqft;
    if (laborRate == null) {
      throw new InvalidAssignmentError(
        `Area material ${material.id} has no labor rate per sqft`
      );
    }
    laborCost = quantity.baseMeasurement * laborRate;
  } else {
    const laborRate = overrides?.laborRatePerFt ?? material.laborRatePerFt;
    if (laborRate == null) {
      throw new InvalidAssignmentError(
        `Length material ${material.id} has no labor rate per ft`
      );
    }
    laborCost = quantity.baseMeasurement * laborRate;
  }

  return {
    regionId: quantity.regionId,
    materialId: material.id,
    materialName: material.name,
    unitsRequired: quantity.unitsRequired,
    unitLabel: quantity.unitLabel,
    materialCost: round2(materialCost),
    laborCost: round2(laborCost),
    totalCost: round2(materialCost + laborCost),
  };
}
