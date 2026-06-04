// Groups assigned regions for redesign and builds focused, per-group prompts.
//
// Why per-group: mask-based inpainting can only associate ONE description with
// the masked pixels. If multiple materials/colours share a single prompt + mask,
// the model cannot tell which colour belongs to which region and bleeds them
// across the whole image. Running one inpaint pass per material+colour group,
// each with its own mask and a focused prompt, keeps every region's treatment
// isolated and leaves everything else untouched.
import type { BoundingBox, Material, Region, RegionColor, SurfaceKind } from "../types";
import { colorLabel } from "./colors";

export interface RedesignGroup {
  materialId: string;
  materialName: string;
  kinds: SurfaceKind[];
  color?: RegionColor;
  boxes: BoundingBox[];
}

/** Stable key so regions sharing the same material AND colour batch together. */
function groupKey(materialId: string, color?: RegionColor): string {
  return `${materialId}|${color?.hex.toLowerCase() ?? ""}`;
}

/**
 * Group assigned regions by (material, colour). Regions with no material are
 * skipped. Each group carries every box that should be inpainted together.
 */
export function groupRegionsForRedesign(
  regions: Region[],
  materials: Material[]
): RedesignGroup[] {
  const groups = new Map<string, RedesignGroup>();
  for (const r of regions) {
    if (!r.materialId) continue;
    const material = materials.find((m) => m.id === r.materialId);
    if (!material) continue;
    const key = groupKey(r.materialId, r.color);
    const existing = groups.get(key);
    if (existing) {
      existing.boxes.push(r.box);
      if (!existing.kinds.includes(r.kind)) existing.kinds.push(r.kind);
    } else {
      groups.set(key, {
        materialId: r.materialId,
        materialName: material.name,
        kinds: [r.kind],
        color: r.color,
        boxes: [r.box],
      });
    }
  }
  return [...groups.values()];
}

/**
 * Build a focused inpainting prompt for one group. Describes only the material,
 * colour, and target surface — and explicitly asks to leave the rest unchanged.
 */
export function buildGroupPrompt(group: {
  materialName: string;
  kinds: SurfaceKind[];
  color?: RegionColor;
}): string {
  const colorText = group.color ? `${colorLabel(group.color)} ` : "";
  const surfaces = [...new Set(group.kinds)]
    .map((k) => k.replace("_", " "))
    .join(" and ");
  return (
    `${colorText}${group.materialName} on the ${surfaces} of a residential house exterior. ` +
    `Photorealistic finish that matches the original photo's lighting, perspective, and shadows. ` +
    `Change only the ${surfaces}; keep every other surface, colour, window, door, and the background exactly the same.`
  );
}
