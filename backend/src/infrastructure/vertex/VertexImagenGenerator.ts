// Infrastructure: Vertex AI Imagen implementation of RedesignGenerator.
// Uses imagen-3.0-capability-001 mask-based inpainting (EDIT_MODE_INPAINT_INSERTION).
// The only file that knows the Imagen request/response shape.
import type {
  GeneratedImage,
  RedesignGenerator,
  RedesignInput,
} from "../../application/ports/RedesignGenerator.js";
import { VertexAuth, modelEndpoint } from "./VertexAuth.js";

export interface ImagenConfig {
  readonly location: string; // e.g. "us-central1"
  readonly model?: string; // defaults to imagen-3.0-capability-001
  readonly baseSteps?: number; // sampling steps; 35 is the documented start
  readonly maskDilation?: number; // 0.01 recommended for imperfect masks
}

interface VertexPrediction {
  bytesBase64Encoded?: string;
  mimeType?: string;
}

interface VertexResponse {
  predictions?: VertexPrediction[];
}

const DEFAULT_MODEL = "imagen-3.0-capability-001";

export class VertexImagenGenerator implements RedesignGenerator {
  constructor(
    private readonly config: ImagenConfig,
    private readonly auth: VertexAuth = new VertexAuth()
  ) {}

  private buildBody(input: RedesignInput) {
    return {
      instances: [
        {
          prompt: input.prompt,
          referenceImages: [
            {
              referenceType: "REFERENCE_TYPE_RAW",
              referenceId: 1,
              referenceImage: { bytesBase64Encoded: input.baseImageBase64 },
            },
            {
              referenceType: "REFERENCE_TYPE_MASK",
              referenceId: 2,
              referenceImage: { bytesBase64Encoded: input.maskImageBase64 },
              maskImageConfig: {
                maskMode: "MASK_MODE_USER_PROVIDED",
                dilation: this.config.maskDilation ?? 0.01,
              },
            },
          ],
        },
      ],
      parameters: {
        editConfig: { baseSteps: this.config.baseSteps ?? 35 },
        editMode: "EDIT_MODE_INPAINT_INSERTION",
        sampleCount: input.sampleCount ?? 1,
      },
    };
  }

  async generate(input: RedesignInput): Promise<readonly GeneratedImage[]> {
    const [token, projectId] = await Promise.all([
      this.auth.accessToken(),
      this.auth.projectId(),
    ]);
    const url = modelEndpoint(
      projectId,
      this.config.location,
      this.config.model ?? DEFAULT_MODEL,
      "predict"
    );

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(this.buildBody(input)),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Vertex Imagen request failed (${res.status}): ${detail}`);
    }

    const data = (await res.json()) as VertexResponse;
    return (data.predictions ?? [])
      .filter((p): p is Required<VertexPrediction> => Boolean(p.bytesBase64Encoded))
      .map((p) => ({
        bytesBase64: p.bytesBase64Encoded,
        mimeType: p.mimeType ?? "image/png",
      }));
  }
}
