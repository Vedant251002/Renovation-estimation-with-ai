// HTTP entry point. Builds the container and mounts routes.
import "dotenv/config";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { buildContainer } from "./composition.js";
import { createAreaRouter } from "./interfaces/http/areaRouter.js";
import { createDetectRouter } from "./interfaces/http/detectRouter.js";
import { createEstimateRouter } from "./interfaces/http/estimateRouter.js";
import { createRedesignRouter } from "./interfaces/http/redesignRouter.js";
import { createProjectRouter } from "./interfaces/http/projectRouter.js";

(async () => {
  const {
    demo,
    catalog,
    estimateUseCase,
    redesignUseCase,
    detectUseCase,
    areaUseCase,
    projectUseCases,
  } = await buildContainer();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "32mb" })); // base64 images are large

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/mode", (_req, res) => res.json({ demo }));
  app.use("/api", createEstimateRouter(estimateUseCase, catalog));
  app.use("/api", createRedesignRouter(redesignUseCase));
  app.use("/api", createDetectRouter(detectUseCase));
  app.use("/api", createAreaRouter(areaUseCase));

  app.use(
    "/api",
    createProjectRouter(
      projectUseCases.save,
      projectUseCases.update,
      projectUseCases.load,
      projectUseCases.list,
      projectUseCases.del
    )
  );

  // In production, serve frontend static files
  if (process.env.NODE_ENV === "production") {
    const here = dirname(fileURLToPath(import.meta.url));
    const publicDir = resolve(here, "../public");
    app.use(express.static(publicDir));
    app.get("*", (_req, res) => {
      res.sendFile(resolve(publicDir, "index.html"));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : "Internal server error";
    console.error(err);
    res.status(500).json({ error: message });
  });

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
})();
