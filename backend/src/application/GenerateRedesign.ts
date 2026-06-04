// Use case: produce redesigned images for a masked region.
// Depends only on the RedesignGenerator port, never on Vertex directly.
import { InvalidAssignmentError } from "../domain/errors.js";
import type {
  GeneratedImage,
  RedesignGenerator,
  RedesignInput,
} from "./ports/RedesignGenerator.js";

export class GenerateRedesign {
  constructor(private readonly generator: RedesignGenerator) {}

  async execute(input: RedesignInput): Promise<readonly GeneratedImage[]> {
    if (!input.baseImageBase64) {
      throw new InvalidAssignmentError("baseImageBase64 is required");
    }
    if (!input.maskImageBase64) {
      throw new InvalidAssignmentError("maskImageBase64 is required");
    }
    if (!input.prompt?.trim()) {
      throw new InvalidAssignmentError("prompt is required");
    }
    const sampleCount = input.sampleCount ?? 1;
    if (sampleCount < 1 || sampleCount > 4) {
      throw new InvalidAssignmentError("sampleCount must be between 1 and 4");
    }
    return this.generator.generate({ ...input, sampleCount });
  }
}
