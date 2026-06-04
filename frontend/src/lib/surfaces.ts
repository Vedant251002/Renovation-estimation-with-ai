import type { SurfaceKind } from "../types";

export const SURFACE_KINDS: SurfaceKind[] = [
  "wall",
  "window",
  "door",
  "balcony",
  "pillar",
  "parapet",
  "roof_edge",
  "gate",
];

export const SURFACE_COLORS: Record<SurfaceKind, string> = {
  wall: "#2f6df6",
  window: "#f6a52f",
  door: "#9b2ff6",
  balcony: "#2fc4f6",
  pillar: "#f62f8b",
  parapet: "#2ff67a",
  roof_edge: "#f6e02f",
  gate: "#f6502f",
};

let counter = 0;
export function newRegionId(): string {
  counter += 1;
  return `r${Date.now()}_${counter}`;
}
