// Typed API client.
import { resizeBase64 } from "./lib/image";
import type {
  AreaEstimate,
  CostEstimate,
  GeneratedImage,
  Material,
  RateOverride,
  Region,
  RegionHint,
} from "./types";

// ── Fetch helpers ─────────────────────────────────────────────────────────────
async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

async function putJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

async function deleteReq(url: string): Promise<void> {
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error(`${res.status}: ${await res.text()}`);
}

// ── API methods ───────────────────────────────────────────────────────────────
export const api = {
  // Materials
  async getMaterials(): Promise<Material[]> {
    const data = await getJson<{ materials: Material[] }>("/api/materials");
    return data.materials;
  },

  // Core AI routes
  async detect(baseImageBase64: string) {
    const resized = await resizeBase64(baseImageBase64, 1024);
    return postJson<{ hints: RegionHint[] }>("/api/detect", { baseImageBase64: resized });
  },

  estimateAreas: (input: {
    imageWidthPx: number;
    imageHeightPx: number;
    regions: { id: string; kind: string; box: Region["box"] }[];
    ftPerPixelOverride?: number;
  }) => postJson<AreaEstimate>("/api/areas", input),

  estimateCost: (input: {
    currency: string;
    regions: { id: string; kind: string; areaSqft?: number; lengthFt?: number }[];
    assignments: { regionId: string; materialId: string; overrides?: RateOverride }[];
  }) => postJson<{ quantities: unknown[]; estimate: CostEstimate }>("/api/estimate", input),

  redesign: (input: {
    baseImageBase64: string;
    maskImageBase64: string;
    prompt: string;
    sampleCount?: number;
  }) => postJson<{ images: GeneratedImage[] }>("/api/redesign", input),

  // Projects
  saveProject: (body: unknown) => postJson<{ id: string }>("/api/projects", body),
  updateProject: (id: string, body: unknown) => putJson<{ id: string }>(`/api/projects/${id}`, body),
  loadProject: (id: string) => getJson<unknown>(`/api/projects/${id}`),
  listProjects: () => getJson<{ projects: { id: string; name: string; updatedAt: string }[] }>("/api/projects"),
  deleteProject: (id: string) => deleteReq(`/api/projects/${id}`),
};
