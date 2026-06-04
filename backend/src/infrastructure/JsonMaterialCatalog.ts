// Infrastructure: loads materials from the shared JSON config.
// Implements the MaterialCatalog port; the only place that knows the file shape.
import { readFileSync } from "node:fs";
import type { MaterialCatalog } from "../application/ports/MaterialCatalog.js";
import type { Material } from "../domain/models.js";

interface CatalogFile {
  version: number;
  currency: string;
  materials: Material[];
}

export class JsonMaterialCatalog implements MaterialCatalog {
  private readonly byId: Map<string, Material>;
  readonly currency: string;

  private constructor(materials: Material[], currency: string) {
    this.byId = new Map(materials.map((m) => [m.id, m]));
    this.currency = currency;
  }

  static fromFile(path: string): JsonMaterialCatalog {
    const raw = readFileSync(path, "utf-8");
    const parsed = JSON.parse(raw) as CatalogFile;
    return new JsonMaterialCatalog(parsed.materials, parsed.currency);
  }

  findById(id: string): Material | undefined {
    return this.byId.get(id);
  }

  all(): readonly Material[] {
    return [...this.byId.values()];
  }
}
