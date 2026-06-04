// Web adapter: translates HTTP <-> use case. Kept thin; no business rules here.
import { Router, type Request, type Response } from "express";
import type { EstimateRenovationCost } from "../../application/EstimateRenovationCost.js";
import type { MaterialCatalog } from "../../application/ports/MaterialCatalog.js";
import { DomainError, MaterialNotFoundError, RegionNotFoundError } from "../../domain/errors.js";

export function createEstimateRouter(
  estimateUseCase: EstimateRenovationCost,
  catalog: MaterialCatalog
): Router {
  const router = Router();

  // Expose the material catalog for the selection UI (5.3).
  router.get("/materials", (_req: Request, res: Response) => {
    res.json({ materials: catalog.all() });
  });

  // Compute quantities + cost for submitted regions/assignments (5.6, 5.7).
  router.post("/estimate", (req: Request, res: Response) => {
    try {
      const result = estimateUseCase.execute(req.body);
      res.json(result);
    } catch (err) {
      if (err instanceof MaterialNotFoundError || err instanceof RegionNotFoundError) {
        return res.status(404).json({ error: err.message });
      }
      if (err instanceof DomainError) {
        return res.status(422).json({ error: err.message });
      }
      throw err;
    }
  });

  return router;
}
