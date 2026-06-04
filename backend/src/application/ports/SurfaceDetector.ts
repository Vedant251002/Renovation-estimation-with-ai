// Port: detects surface region hints from a house exterior photo.
// Application owns this; infrastructure (Gemini) implements it.
import type { RegionHint } from "../../domain/detection.js";

export interface SurfaceDetector {
  detect(baseImageBase64: string): Promise<readonly RegionHint[]>;
}
