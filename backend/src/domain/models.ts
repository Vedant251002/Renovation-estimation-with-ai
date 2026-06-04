// Domain models: pure enterprise business types. No framework or IO imports.

export type SurfaceKind =
  | "wall"
  | "window"
  | "door"
  | "balcony"
  | "pillar"
  | "parapet"
  | "roof_edge"
  | "gate";

export type Measure = "area" | "length";

/** Immutable material definition (value object). */
export interface Material {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly appliesTo: readonly SurfaceKind[];
  readonly measure: Measure;
  readonly unitLabel: string;
  readonly wastagePct: number;
  readonly materialRatePerUnit: number;

  // area-measured fields
  readonly coverageSqftPerUnit?: number; // sqft covered by one unit (e.g. paint)
  readonly tileSizeSqft?: number; // area of a single tile
  readonly coats?: number;
  readonly laborRatePerSqft?: number;

  // length-measured fields
  readonly laborRatePerFt?: number;
}

/** A surface region a material can be assigned to. */
export interface SurfaceRegion {
  readonly id: string;
  readonly kind: SurfaceKind;
  readonly areaSqft?: number; // present for area-measured work
  readonly lengthFt?: number; // present for length-measured work
}

/** Per-assignment rate overrides (5.7 lets users modify rates). */
export interface RateOverrides {
  readonly materialRatePerUnit?: number;
  readonly laborRatePerSqft?: number;
  readonly laborRatePerFt?: number;
}

/** A material applied to a specific region. */
export interface MaterialAssignment {
  readonly regionId: string;
  readonly materialId: string;
  readonly overrides?: RateOverrides;
}

/** Quantity calculation output for one assignment. */
export interface QuantityResult {
  readonly regionId: string;
  readonly materialId: string;
  readonly materialName: string;
  readonly measure: Measure;
  readonly baseMeasurement: number; // sqft or ft, before wastage
  readonly effectiveMeasurement: number; // after wastage
  readonly wastagePct: number;
  readonly unitsRequired: number; // purchasable units (litre, tile, sqft, ft)
  readonly unitLabel: string;
}

/** Cost calculation output for one assignment. */
export interface CostLine {
  readonly regionId: string;
  readonly materialId: string;
  readonly materialName: string;
  readonly unitsRequired: number;
  readonly unitLabel: string;
  readonly materialCost: number;
  readonly laborCost: number;
  readonly totalCost: number;
}

/** Aggregated estimate for a project (5.7). */
export interface CostEstimate {
  readonly currency: string;
  readonly lines: readonly CostLine[];
  readonly materialTotal: number;
  readonly laborTotal: number;
  readonly grandTotal: number;
}
