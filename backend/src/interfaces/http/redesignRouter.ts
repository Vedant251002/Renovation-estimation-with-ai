// Web adapter for the redesign generation use case (req 5.4). Kept thin.
import { Router, type NextFunction, type Request, type Response } from "express";
import type { GenerateRedesign } from "../../application/GenerateRedesign.js";
import { DomainError } from "../../domain/errors.js";

export function createRedesignRouter(useCase: GenerateRedesign): Router {
  const router = Router();

  router.post(
    "/redesign",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const images = await useCase.execute(req.body);
        res.json({ images });
      } catch (err) {
        if (err instanceof DomainError) {
          res.status(422).json({ error: err.message });
          return;
        }
        next(err); // forward to the centralized error handler
      }
    }
  );

  return router;
}
