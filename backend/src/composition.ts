// Composition root: wires concrete implementations to abstractions.
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { MongoClient } from "mongodb";
import { DetectSurfaces } from "./application/DetectSurfaces.js";
import { EstimateRenovationCost } from "./application/EstimateRenovationCost.js";
import { GenerateRedesign } from "./application/GenerateRedesign.js";
import { EstimateAreas } from "./application/EstimateAreas.js";
import {
  SaveProject,
  UpdateProject,
  LoadProject,
  ListProjects,
  DeleteProject,
} from "./application/ProjectUseCases.js";
import { JsonMaterialCatalog } from "./infrastructure/JsonMaterialCatalog.js";
import { VertexGeminiDetector } from "./infrastructure/vertex/VertexGeminiDetector.js";
import { VertexImagenGenerator } from "./infrastructure/vertex/VertexImagenGenerator.js";
import { MongoProjectRepository } from "./infrastructure/mongo/MongoProjectRepository.js";
import { FileProjectRepository } from "./infrastructure/storage/FileProjectRepository.js";
import { FileImageStore } from "./infrastructure/storage/FileImageStore.js";
import type { ProjectRepository } from "./application/ports/ProjectRepository.js";

const here = dirname(fileURLToPath(import.meta.url));
const catalogPath = resolve(here, "../../shared/config/materials_catalog.json");

export async function buildContainer() {
  const catalog = JsonMaterialCatalog.fromFile(catalogPath);
  const estimateUseCase = new EstimateRenovationCost(catalog);

  const location = process.env.GCP_LOCATION ?? "us-central1";
  const generator = new VertexImagenGenerator({ location, model: process.env.IMAGEN_MODEL });
  const redesignUseCase = new GenerateRedesign(generator);
  const detector = new VertexGeminiDetector({ location, model: process.env.GEMINI_MODEL });
  const detectUseCase = new DetectSurfaces(detector);
  const areaUseCase = new EstimateAreas();

  // Project persistence. Uses MongoDB when MONGODB_URI is set, otherwise
  // falls back to zero-config file storage on disk.
  const projectsDir = process.env.PROJECTS_DIR
    ? resolve(process.env.PROJECTS_DIR)
    : resolve(here, "../../data/projects");

  let projectRepo: ProjectRepository;
  const mongoUri = process.env.MONGODB_URI;
  if (mongoUri) {
    const client = new MongoClient(mongoUri);
    await client.connect();
    const db = client.db(process.env.MONGODB_DB ?? "renovation");
    projectRepo = new MongoProjectRepository(db);
  } else {
    projectRepo = await FileProjectRepository.create(projectsDir);
    console.warn(`MONGODB_URI not set — storing projects as files in ${projectsDir}.`);
  }

  const projectUseCases = {
    save: new SaveProject(projectRepo),
    update: new UpdateProject(projectRepo),
    load: new LoadProject(projectRepo),
    list: new ListProjects(projectRepo),
    del: new DeleteProject(projectRepo),
  };

  const uploadsDir = process.env.UPLOADS_DIR
    ? resolve(process.env.UPLOADS_DIR)
    : resolve(here, "../../uploads");
  const imageStore = new FileImageStore(uploadsDir);

  return {
    catalog,
    estimateUseCase,
    redesignUseCase,
    detectUseCase,
    areaUseCase,
    imageStore,
    projectUseCases,
  };
}
