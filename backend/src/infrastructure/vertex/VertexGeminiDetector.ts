// Infrastructure: Vertex AI Gemini implementation of SurfaceDetector.
// Uses generateContent with structured JSON output to return region hints.
// The only file that knows the Gemini request/response shape and box format.
import type { SurfaceDetector } from "../../application/ports/SurfaceDetector.js";
import type { BoundingBox, RegionHint } from "../../domain/detection.js";
import { refineRegionHints } from "../../domain/detection.js";
import type { SurfaceKind } from "../../domain/models.js";
import { VertexAuth, modelEndpoint } from "./VertexAuth.js";

export interface GeminiConfig {
  readonly location: string; // e.g. "us-central1"
  readonly model?: string; // defaults to gemini-2.0-flash-001
}

const DEFAULT_MODEL = "gemini-2.5-pro";

// Surfaces we ask the model to detect. Mirrors the SurfaceKind union.
const SURFACE_KINDS: readonly SurfaceKind[] = [
  "wall",
  "window",
  "door",
  "balcony",
  "pillar",
  "parapet",
  "roof_edge",
  "gate",
];

const PROMPT =
  "You are looking at a photo of a residential property. Detect the major " +
  "exterior structural surfaces of the SINGLE main building that is the subject " +
  "of the photo. " +
  `For each, return its kind (one of: ${SURFACE_KINDS.join(", ")}) and a 2D ` +
  "bounding box as [ymin, xmin, ymax, xmax] normalized to 0-1000. " +
  "Rules: " +
  "1. Detect each real surface only ONCE — do not return overlapping or duplicate boxes for the same object. " +
  "2. Ignore neighboring or background buildings, the sky, the ground, lawns, plants, trees, vehicles, and people. " +
  "3. Do not return a box that covers the whole image or most of the frame. " +
  "4. Only include surfaces that are clearly part of the main building's exterior.";

// Gemini emits boxes as [ymin, xmin, ymax, xmax] scaled 0-1000.
interface RawDetection {
  kind?: string;
  box_2d?: [number, number, number, number];
  confidence?: number;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

const RESPONSE_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      kind: { type: "STRING", enum: [...SURFACE_KINDS] },
      box_2d: { type: "ARRAY", items: { type: "INTEGER" }, minItems: 4, maxItems: 4 },
      confidence: { type: "NUMBER" },
    },
    required: ["kind", "box_2d"],
  },
};

function toBoundingBox([ymin, xmin, ymax, xmax]: [number, number, number, number]): BoundingBox {
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v / 1000));
  return {
    xMin: clamp01(Math.min(xmin, xmax)),
    yMin: clamp01(Math.min(ymin, ymax)),
    xMax: clamp01(Math.max(xmin, xmax)),
    yMax: clamp01(Math.max(ymin, ymax)),
  };
}

function asSurfaceKind(value: string | undefined): SurfaceKind | undefined {
  return SURFACE_KINDS.find((k) => k === value);
}

export class VertexGeminiDetector implements SurfaceDetector {
  constructor(
    private readonly config: GeminiConfig,
    private readonly auth: VertexAuth = new VertexAuth()
  ) {}

  async detect(baseImageBase64: string): Promise<readonly RegionHint[]> {
    const [token, projectId] = await Promise.all([
      this.auth.accessToken(),
      this.auth.projectId(),
    ]);
    const url = modelEndpoint(
      projectId,
      this.config.location,
      this.config.model ?? DEFAULT_MODEL,
      "generateContent"
    );

    const body = {
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: baseImageBase64 } },
            { text: PROMPT },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Vertex Gemini request failed (${res.status}): ${detail}`);
    }

    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return [];

    return this.parse(text);
  }

  private parse(text: string): RegionHint[] {
    let raw: RawDetection[];
    try {
      raw = JSON.parse(text) as RawDetection[];
    } catch {
      return []; // model returned non-JSON; treat as no hints
    }
    if (!Array.isArray(raw)) return [];

    const hints: RegionHint[] = [];
    for (const item of raw) {
      const kind = asSurfaceKind(item.kind);
      if (!kind || !item.box_2d || item.box_2d.length !== 4) continue;
      hints.push({
        kind,
        box: toBoundingBox(item.box_2d),
        confidence: item.confidence,
      });
    }
    // Drop degenerate/full-frame/low-confidence boxes and de-duplicate
    // overlapping same-kind detections before handing hints to the user.
    return refineRegionHints(hints);
  }
}
