// Project domain model — persisted unit of work (Phase 4).
import type { SurfaceKind } from "./models.js";

export interface BoundingBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface ProjectRegion {
  id: string;
  kind: SurfaceKind;
  box: BoundingBox;
  materialId?: string;
  color?: { hex: string; name?: string };
}

export interface RateOverride {
  materialRatePerUnit?: number;
  laborRatePerSqft?: number;
  laborRatePerFt?: number;
}

export interface DesignVariant {
  id: string;
  name: string;
  /** regionId -> materialId */
  assignments: Record<string, string>;
  /** regionId -> rate overrides */
  overrides: Record<string, RateOverride>;
  /** Blended redesign image paths on disk */
  imagePaths: string[];
  costSnapshot: unknown | null;
}

export interface Project {
  id: string;
  name: string;
  /** Path to original uploaded image on disk */
  originalImagePath: string;
  imageWidthPx: number;
  imageHeightPx: number;
  ftPerPixel?: number;
  regions: ProjectRegion[];
  variants: DesignVariant[];
  createdAt: Date;
  updatedAt: Date;
}
