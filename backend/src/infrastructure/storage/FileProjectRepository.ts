// File-based adapter for ProjectRepository — zero-config persistence.
// Stores each project as a JSON file under a data directory on disk, so
// projects can be saved and listed without running MongoDB.
import { promises as fs } from "node:fs";
import { resolve, join } from "node:path";
import type { ProjectRepository } from "../../application/ports/ProjectRepository.js";
import type { Project } from "../../domain/project.js";

export class FileProjectRepository implements ProjectRepository {
  constructor(private readonly dir: string) {}

  static async create(dir: string): Promise<FileProjectRepository> {
    const abs = resolve(dir);
    await fs.mkdir(abs, { recursive: true });
    return new FileProjectRepository(abs);
  }

  private fileFor(id: string): string {
    return join(this.dir, `${id}.json`);
  }

  async save(project: Project): Promise<void> {
    await fs.writeFile(this.fileFor(project.id), JSON.stringify(project), "utf8");
  }

  async findById(id: string): Promise<Project | null> {
    try {
      const raw = await fs.readFile(this.fileFor(id), "utf8");
      return reviveProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async list(): Promise<Project[]> {
    let names: string[];
    try {
      names = await fs.readdir(this.dir);
    } catch {
      return [];
    }
    const projects: Project[] = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      try {
        const raw = await fs.readFile(join(this.dir, name), "utf8");
        projects.push(reviveProject(JSON.parse(raw)));
      } catch {
        // Skip unreadable/corrupt files.
      }
    }
    return projects.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async delete(id: string): Promise<void> {
    try {
      await fs.unlink(this.fileFor(id));
    } catch {
      // Already gone — treat as success.
    }
  }
}

function reviveProject(raw: any): Project {
  return {
    ...raw,
    createdAt: new Date(raw.createdAt),
    updatedAt: new Date(raw.updatedAt),
  } as Project;
}
