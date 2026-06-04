// Use case: turn region/material assignments into a full cost estimate.
// Orchestrates domain rules; depends only on the MaterialCatalog port.
import { calculateCostLine } from "../domain/costCalculator.js";
import { MaterialNotFoundError, RegionNotFoundError } from "../domain/errors.js";
import { calculateQuantity } from "../domain/quantityCalculator.js";
import type {
  CostEstimate,
  CostLine,
  MaterialAssignment,
  QuantityResult,
  SurfaceRegion,
} from "../domain/models.js";
import type { MaterialCatalog } from "./ports/MaterialCatalog.js";

export interface EstimateRequest {
  readonly currency: string;
  readonly regions: readonly SurfaceRegion[];
  readonly assignments: readonly MaterialAssignment[];
}

export interface EstimateResponse {
  readonly quantities: readonly QuantityResult[];
  readonly estimate: CostEstimate;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export class EstimateRenovationCost {
  constructor(private readonly catalog: MaterialCatalog) {}

  execute(request: EstimateRequest): EstimateResponse {
    const regionsById = new Map(request.regions.map((r) => [r.id, r]));
    const quantities: QuantityResult[] = [];
    const lines: CostLine[] = [];

    for (const assignment of request.assignments) {
      const region = regionsById.get(assignment.regionId);
      if (!region) throw new RegionNotFoundError(assignment.regionId);

      const material = this.catalog.findById(assignment.materialId);
      if (!material) throw new MaterialNotFoundError(assignment.materialId);

      const quantity = calculateQuantity(material, region);
      const line = calculateCostLine(material, quantity, assignment.overrides);
      quantities.push(quantity);
      lines.push(line);
    }

    const materialTotal = round2(lines.reduce((s, l) => s + l.materialCost, 0));
    const laborTotal = round2(lines.reduce((s, l) => s + l.laborCost, 0));

    return {
      quantities,
      estimate: {
        currency: request.currency,
        lines,
        materialTotal,
        laborTotal,
        grandTotal: round2(materialTotal + laborTotal),
      },
    };
  }
}
