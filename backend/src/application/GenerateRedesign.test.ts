import { describe, expect, it, vi } from "vitest";
import { InvalidAssignmentError } from "../domain/errors.js";
import { GenerateRedesign } from "./GenerateRedesign.js";
import type {
  GeneratedImage,
  RedesignGenerator,
  RedesignInput,
} from "./ports/RedesignGenerator.js";

class FakeGenerator implements RedesignGenerator {
  lastInput?: RedesignInput;
  async generate(input: RedesignInput): Promise<readonly GeneratedImage[]> {
    this.lastInput = input;
    return [{ bytesBase64: "ZmFrZQ==", mimeType: "image/png" }];
  }
}

const validInput: RedesignInput = {
  baseImageBase64: "base",
  maskImageBase64: "mask",
  prompt: "natural stone cladding on the wall",
};

describe("GenerateRedesign", () => {
  it("delegates to the generator and defaults sampleCount to 1", async () => {
    const fake = new FakeGenerator();
    const useCase = new GenerateRedesign(fake);
    const images = await useCase.execute(validInput);
    expect(images).toHaveLength(1);
    expect(fake.lastInput?.sampleCount).toBe(1);
  });

  it("rejects a missing prompt without calling the generator", async () => {
    const generate = vi.fn();
    const useCase = new GenerateRedesign({ generate } as unknown as RedesignGenerator);
    await expect(
      useCase.execute({ ...validInput, prompt: "  " })
    ).rejects.toBeInstanceOf(InvalidAssignmentError);
    expect(generate).not.toHaveBeenCalled();
  });

  it("rejects an out-of-range sampleCount", async () => {
    const useCase = new GenerateRedesign(new FakeGenerator());
    await expect(
      useCase.execute({ ...validInput, sampleCount: 5 })
    ).rejects.toBeInstanceOf(InvalidAssignmentError);
  });
});
