// Project CRUD routes (Phase 4).
// POST   /api/projects
// GET    /api/projects
// GET    /api/projects/:id
// PUT    /api/projects/:id
// DELETE /api/projects/:id
import { Router, type Request, type Response } from "express";
import type {
  SaveProject,
  UpdateProject,
  LoadProject,
  ListProjects,
  DeleteProject,
} from "../../application/ProjectUseCases.js";

export function createProjectRouter(
  save: SaveProject,
  update: UpdateProject,
  load: LoadProject,
  list: ListProjects,
  del: DeleteProject
): Router {
  const router = Router();

  router.post("/projects", async (req: Request, res: Response) => {
    try {
      const project = await save.execute(req.body);
      res.status(201).json(project);
    } catch (err) {
      res.status(422).json({ error: err instanceof Error ? err.message : "Save failed" });
    }
  });

  router.get("/projects", async (_req: Request, res: Response) => {
    const projects = await list.execute();
    res.json({ projects });
  });

  router.get("/projects/:id", async (req: Request, res: Response) => {
    try {
      const project = await load.execute(req.params.id);
      res.json(project);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Not found" });
    }
  });

  router.put("/projects/:id", async (req: Request, res: Response) => {
    try {
      const project = await update.execute(req.params.id, req.body);
      res.json(project);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Update failed" });
    }
  });

  router.delete("/projects/:id", async (req: Request, res: Response) => {
    try {
      await del.execute(req.params.id);
      res.status(204).send();
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Delete failed" });
    }
  });

  return router;
}
