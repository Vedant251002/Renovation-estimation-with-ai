// Web adapter for area estimation (req 5.5). Kept thin.
import { Router, type Request, type Response } from "express";
import type { EstimateAreas } from "../../application/EstimateAreas.js";
import { DomainError } from "../../domain/errors.js";

export function createAreaRouter(useCase: EstimateAreas): Router {
  const router = Router();

  router.post("/areas", (req: Request, res: Response) => {
    try {
      const estimate = useCase.execute(req.body);
      res.json(estimate);
    } catch (err) {
      if (err instanceof DomainError) {
        return res.status(422).json({ error: err.message });
      }
      throw err;
    }
  });

  return router;
}
