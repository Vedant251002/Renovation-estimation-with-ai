// Port: a source of materials. Application defines it; infrastructure implements it.
import type { Material } from "../../domain/models.js";

export interface MaterialCatalog {
  /** Returns the material or undefined if the id is unknown. */
  findById(id: string): Material | undefined;
  /** All materials, e.g. for the catalog UI. */
  all(): readonly Material[];
}
