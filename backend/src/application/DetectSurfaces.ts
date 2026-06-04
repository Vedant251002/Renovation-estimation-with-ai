// Use case: detect surface region hints for review (req 5.2).
// Depends only on the SurfaceDetector port.
import { InvalidAssignmentError } from "../domain/errors.js";
import type { RegionHint } from "../domain/detection.js";
import type { SurfaceDetector } from "./ports/SurfaceDetector.js";

export class DetectSurfaces {
  constructor(private readonly detector: SurfaceDetector) {}

  async execute(baseImageBase64: string): Promise<readonly RegionHint[]> {
    if (!baseImageBase64) {
      throw new InvalidAssignmentError("baseImageBase64 is required");
    }
    return this.detector.detect(baseImageBase64);
  }
}
