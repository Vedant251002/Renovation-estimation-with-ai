// Frontend mirror of the backend API contract.

export type SurfaceKind =
  | "wall"
  | "window"
  | "door"
  | "balcony"
  | "pillar"
  | "parapet"
  | "roof_edge"
  | "gate";

export interface BoundingBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface RegionHint {
  kind: SurfaceKind;
  box: BoundingBox;
  confidence?: number;
}

/** A user-chosen colour/shade for a region, fed into the redesign prompt. */
export interface RegionColor {
  hex: string;
  name?: string;
}

/** A region the user keeps/edits, with an id and an assignable material. */
export interface Region {
  id: string;
  kind: SurfaceKind;
  box: BoundingBox;
  materialId?: string;
  color?: RegionColor;
}

export interface Material {
  id: string;
  name: string;
  category: string;
  appliesTo: SurfaceKind[];
  measure: "area" | "length";
  unitLabel: string;
  wastagePct: number;
  materialRatePerUnit: number;
  coverageSqftPerUnit?: number;
  tileSizeSqft?: number;
  coats?: number;
  laborRatePerSqft?: number;
  laborRatePerFt?: number;
}

export interface AreaResult {
  id: string;
  kind: SurfaceKind;
  areaSqft: number;
  widthFt: number;
  heightFt: number;
  lengthFt: number;
}

export interface AreaEstimate {
  ftPerPixel: number;
  referenceRegionId?: string;
  results: AreaResult[];
}

export interface CostLine {
  regionId: string;
  materialId: string;
  materialName: string;
  unitsRequired: number;
  unitLabel: string;
  materialCost: number;
  laborCost: number;
  totalCost: number;
}

export interface CostEstimate {
  currency: string;
  lines: CostLine[];
  materialTotal: number;
  laborTotal: number;
  grandTotal: number;
}

export interface GeneratedImage {
  bytesBase64: string;
  mimeType: string;
}

/** Per-region rate overrides sent with the cost estimate request (req 5.7). */
export interface RateOverride {
  materialRatePerUnit?: number;
  laborRatePerSqft?: number;
  laborRatePerFt?: number;
}

/** A named design variant: its own material assignments, redesign images, and cost (req 5.3). */
export interface Variant {
  id: string;
  name: string;
  /** regionId -> materialId */
  assignments: Record<string, string>;
  /** regionId -> rate overrides */
  overrides: Record<string, RateOverride>;
  cost: CostEstimate | null;
  /** Blended redesign images (base64 PNG, no data-url prefix). */
  images: string[];
}
