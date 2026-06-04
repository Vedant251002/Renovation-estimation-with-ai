// Project CRUD use cases (Phase 4).
import { randomUUID } from "node:crypto";
import type { ProjectRepository } from "./ports/ProjectRepository.js";
import type { Project } from "../domain/project.js";

export class SaveProject {
  constructor(private readonly repo: ProjectRepository) {}

  async execute(data: Omit<Project, "id" | "createdAt" | "updatedAt">): Promise<Project> {
    const now = new Date();
    const project: Project = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    await this.repo.save(project);
    return project;
  }
}

export class UpdateProject {
  constructor(private readonly repo: ProjectRepository) {}

  async execute(id: string, patch: Partial<Omit<Project, "id" | "createdAt">>): Promise<Project> {
    const existing = await this.repo.findById(id);
    if (!existing) throw new Error("Project not found");
    const updated: Project = { ...existing, ...patch, updatedAt: new Date() };
    await this.repo.save(updated);
    return updated;
  }
}

export class LoadProject {
  constructor(private readonly repo: ProjectRepository) {}

  async execute(id: string): Promise<Project> {
    const project = await this.repo.findById(id);
    if (!project) throw new Error("Project not found");
    return project;
  }
}

export class ListProjects {
  constructor(private readonly repo: ProjectRepository) {}

  execute(): Promise<Project[]> {
    return this.repo.list();
  }
}

export class DeleteProject {
  constructor(private readonly repo: ProjectRepository) {}

  async execute(id: string): Promise<void> {
    const project = await this.repo.findById(id);
    if (!project) throw new Error("Project not found");
    await this.repo.delete(id);
  }
}
