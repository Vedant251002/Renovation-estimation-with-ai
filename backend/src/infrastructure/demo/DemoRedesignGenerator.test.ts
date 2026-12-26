import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { DemoRedesignGenerator, pickColour } from "./DemoRedesignGenerator.js";

describe("pickColour", () => {
  it("uses a named shade from the prompt", () => {
    expect(pickColour("Sage Green Texture Paint on the wall")).toBe("#9CA886");
  });
  it("falls back to the material when no shade is named", () => {
    expect(pickColour("Natural Stone Cladding on the pillar")).toBe("#A89C86");
  });
});

describe("DemoRedesignGenerator", () => {
  it("returns a PNG the same size as the photo", async () => {
    const photo = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#808080" } })
      .jpeg()
      .toBuffer();
    const [img] = await new DemoRedesignGenerator().generate({
      baseImageBase64: photo.toString("base64"),
      maskImageBase64: "not-an-image",
      prompt: "Terracotta Exterior Emulsion Paint on the wall",
      sampleCount: 1,
    });
    const meta = await sharp(Buffer.from(img.bytesBase64, "base64")).metadata();
    expect(img.mimeType).toBe("image/png");
    expect([meta.width, meta.height]).toEqual([40, 20]);
  });
});
