// Web adapter for surface detection (req 5.2). Kept thin.
import { Router, type NextFunction, type Request, type Response } from "express";
import type { DetectSurfaces } from "../../application/DetectSurfaces.js";
import { DomainError } from "../../domain/errors.js";

export function createDetectRouter(useCase: DetectSurfaces): Router {
  const router = Router();

  router.post(
    "/detect",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const hints = await useCase.execute(req.body?.baseImageBase64);
        res.json({ hints });
      } catch (err) {
        if (err instanceof DomainError) {
          res.status(422).json({ error: err.message });
          return;
        }
        next(err);
      }
    }
  );

  return router;
}
