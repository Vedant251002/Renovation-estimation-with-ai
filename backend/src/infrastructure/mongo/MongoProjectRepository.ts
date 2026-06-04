// MongoDB adapter for ProjectRepository (Phase 4).
import type { Collection, Db } from "mongodb";
import type { ProjectRepository } from "../../application/ports/ProjectRepository.js";
import type { Project } from "../../domain/project.js";

export class MongoProjectRepository implements ProjectRepository {
  private col: Collection;

  constructor(db: Db) {
    this.col = db.collection("projects");
  }

  async save(project: Project): Promise<void> {
    await this.col.replaceOne({ id: project.id }, project, { upsert: true });
  }

  async findById(id: string): Promise<Project | null> {
    const doc = await this.col.findOne({ id });
    if (!doc) return null;
    const { _id, ...rest } = doc;
    return rest as unknown as Project;
  }

  async list(): Promise<Project[]> {
    const docs = await this.col.find({}).sort({ updatedAt: -1 }).toArray();
    return docs.map(({ _id, ...rest }) => rest as unknown as Project);
  }

  async delete(id: string): Promise<void> {
    await this.col.deleteOne({ id });
  }
}
