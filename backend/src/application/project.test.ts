import { describe, expect, it, beforeEach } from "vitest";
import {
  SaveProject,
  UpdateProject,
  LoadProject,
  ListProjects,
  DeleteProject,
} from "./ProjectUseCases.js";
import type { ProjectRepository } from "./ports/ProjectRepository.js";
import type { Project } from "../domain/project.js";

// ── In-memory fake ────────────────────────────────────────────────────────────

class InMemoryProjectRepo implements ProjectRepository {
  private store = new Map<string, Project>();

  async save(project: Project) { this.store.set(project.id, { ...project }); }
  async findById(id: string) { return this.store.get(id) ?? null; }
  async list() { return [...this.store.values()]; }
  async delete(id: string) { this.store.delete(id); }
}

const baseProject = (): Omit<Project, "id" | "createdAt" | "updatedAt"> => ({
  name: "Test Project",
  originalImagePath: "/uploads/img.jpg",
  imageWidthPx: 1920,
  imageHeightPx: 1080,
  regions: [],
  variants: [],
});

// ── SaveProject ───────────────────────────────────────────────────────────────

describe("SaveProject", () => {
  let repo: InMemoryProjectRepo;
  let save: SaveProject;

  beforeEach(() => {
    repo = new InMemoryProjectRepo();
    save = new SaveProject(repo);
  });

  it("assigns a unique id and timestamps", async () => {
    const p = await save.execute(baseProject());
    expect(typeof p.id).toBe("string");
    expect(p.id.length).toBeGreaterThan(0);
    expect(p.createdAt).toBeInstanceOf(Date);
    expect(p.updatedAt).toBeInstanceOf(Date);
  });

  it("persists the project so it can be found by id", async () => {
    const p = await save.execute(baseProject());
    const found = await repo.findById(p.id);
    expect(found?.name).toBe("Test Project");
  });

  it("generates different ids for separate saves", async () => {
    const p1 = await save.execute(baseProject());
    const p2 = await save.execute(baseProject());
    expect(p1.id).not.toBe(p2.id);
  });
});

// ── LoadProject ───────────────────────────────────────────────────────────────

describe("LoadProject", () => {
  let repo: InMemoryProjectRepo;
  let save: SaveProject;
  let load: LoadProject;

  beforeEach(() => {
    repo = new InMemoryProjectRepo();
    save = new SaveProject(repo);
    load = new LoadProject(repo);
  });

  it("returns the saved project", async () => {
    const p = await save.execute(baseProject());
    const loaded = await load.execute(p.id);
    expect(loaded.id).toBe(p.id);
  });

  it("throws for a non-existent project", async () => {
    await expect(load.execute("fake-id")).rejects.toThrow("Project not found");
  });
});

// ── UpdateProject ─────────────────────────────────────────────────────────────

describe("UpdateProject", () => {
  let repo: InMemoryProjectRepo;
  let save: SaveProject;
  let update: UpdateProject;

  beforeEach(() => {
    repo = new InMemoryProjectRepo();
    save = new SaveProject(repo);
    update = new UpdateProject(repo);
  });

  it("updates name and bumps updatedAt", async () => {
    const p = await save.execute(baseProject());
    const before = p.updatedAt;
    // Small wait so timestamps differ.
    await new Promise((r) => setTimeout(r, 2));
    const updated = await update.execute(p.id, { name: "Renamed" });
    expect(updated.name).toBe("Renamed");
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });

  it("throws for a non-existent project", async () => {
    await expect(update.execute("fake-id", { name: "x" })).rejects.toThrow("Project not found");
  });
});

// ── ListProjects ──────────────────────────────────────────────────────────────

describe("ListProjects", () => {
  let repo: InMemoryProjectRepo;
  let save: SaveProject;
  let list: ListProjects;

  beforeEach(() => {
    repo = new InMemoryProjectRepo();
    save = new SaveProject(repo);
    list = new ListProjects(repo);
  });

  it("returns all saved projects", async () => {
    await save.execute(baseProject());
    await save.execute(baseProject());
    const projects = await list.execute();
    expect(projects).toHaveLength(2);
  });

  it("returns an empty array when there are no projects", async () => {
    const result = await list.execute();
    expect(result).toEqual([]);
  });
});

// ── DeleteProject ─────────────────────────────────────────────────────────────

describe("DeleteProject", () => {
  let repo: InMemoryProjectRepo;
  let save: SaveProject;
  let del: DeleteProject;

  beforeEach(() => {
    repo = new InMemoryProjectRepo();
    save = new SaveProject(repo);
    del = new DeleteProject(repo);
  });

  it("removes the project from the store", async () => {
    const p = await save.execute(baseProject());
    await del.execute(p.id);
    expect(await repo.findById(p.id)).toBeNull();
  });

  it("throws for a non-existent project", async () => {
    await expect(del.execute("ghost-id")).rejects.toThrow("Project not found");
  });
});
