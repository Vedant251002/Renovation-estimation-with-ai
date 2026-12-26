// Infrastructure: offline RedesignGenerator used in demo mode (no Vertex AI key).
// Instead of AI inpainting it recolours the photo in the requested shade while
// keeping the original light and shadow. The frontend already blends the result
// back through the region mask, so only the selected surfaces change.
import sharp from "sharp";
import type {
  GeneratedImage,
  RedesignGenerator,
  RedesignInput,
} from "../../application/ports/RedesignGenerator.js";

// Same named shades the frontend offers (frontend/src/lib/colors.ts).
const SHADES: Record<string, string> = {
  "ivory white": "#F4F1EA",
  "warm cream": "#EEE3C4",
  "sand beige": "#D8C4A0",
  terracotta: "#C26B4E",
  "brick red": "#9E4638",
  "mustard yellow": "#D8A33C",
  "sage green": "#9CA886",
  "olive green": "#6B7444",
  "sky blue": "#A7C7DC",
  "slate blue": "#4F6D7A",
  "stone gray": "#9A9A93",
  "charcoal gray": "#3E4248",
  "espresso brown": "#5A4632",
  "blush pink": "#E4C3C0",
};

// Fallback colour when the prompt names a material but no shade.
const MATERIAL_DEFAULTS: ReadonlyArray<[RegExp, string]> = [
  [/stone/i, "#A89C86"],
  [/tile/i, "#B9A58A"],
  [/glass/i, "#A7C7DC"],
  [/metal|ms railing/i, "#3E4248"],
];

export function pickColour(prompt: string): string {
  const lower = prompt.toLowerCase();
  const hex = lower.match(/#([0-9a-f]{6})\b/);
  if (hex) return `#${hex[1]}`;
  for (const [name, value] of Object.entries(SHADES)) {
    if (lower.includes(name)) return value;
  }
  for (const [pattern, value] of MATERIAL_DEFAULTS) {
    if (pattern.test(prompt)) return value;
  }
  return SHADES["warm cream"];
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class DemoRedesignGenerator implements RedesignGenerator {
  async generate(input: RedesignInput): Promise<readonly GeneratedImage[]> {
    const [r, g, b] = hexToRgb(pickColour(input.prompt));
    const source = Buffer.from(input.baseImageBase64, "base64");

    const { data: rgb, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    const pixels = width * height;
    const mask = await this.loadMask(input.maskImageBase64, width, height);

    // The surface's own colour: the median of the masked pixels. Only pixels
    // close to it are repainted, so windows, doors and plants inside a
    // rectangular region keep their look, much like the AI version does.
    const base = medianColour(rgb, mask, pixels);

    let lumSum = 0;
    let lumCount = 0;
    const lum = new Float32Array(pixels);
    for (let i = 0, j = 0; i < pixels; i++, j += 3) {
      lum[i] = 0.299 * rgb[j] + 0.587 * rgb[j + 1] + 0.114 * rgb[j + 2];
      if (!mask || mask[i] > 127) {
        lumSum += lum[i];
        lumCount++;
      }
    }
    const mean = lumCount ? lumSum / lumCount : 128;
    // Small variation so the two candidates the app requests are not identical.
    const strength = 0.9 + Math.random() * 0.2;

    const out = Buffer.alloc(pixels * 3);
    for (let i = 0, j = 0; i < pixels; i++, j += 3) {
      const shading = Math.min(1.35, Math.max(0.55, 1 + ((lum[i] - mean) / 255) * strength));
      const dist = Math.hypot(rgb[j] - base[0], rgb[j + 1] - base[1], rgb[j + 2] - base[2]);
      const w = Math.min(1, Math.max(0, (90 - dist) / 45)); // 1 near the surface colour, 0 far from it
      out[j] = Math.round(rgb[j] * (1 - w) + Math.min(255, r * shading) * w);
      out[j + 1] = Math.round(rgb[j + 1] * (1 - w) + Math.min(255, g * shading) * w);
      out[j + 2] = Math.round(rgb[j + 2] * (1 - w) + Math.min(255, b * shading) * w);
    }

    const count = input.sampleCount ?? 1;
    const png = await sharp(out, { raw: { width, height, channels: 3 } }).png().toBuffer();
    const image: GeneratedImage = { bytesBase64: png.toString("base64"), mimeType: "image/png" };
    return Array.from({ length: count }, () => image);
  }

  /** Mask as one byte per pixel (white = repaint), or null if it can't be read. */
  private async loadMask(maskB64: string, width: number, height: number): Promise<Buffer | null> {
    try {
      return await sharp(Buffer.from(maskB64, "base64"))
        .removeAlpha()
        .greyscale()
        .resize(width, height, { fit: "fill" })
        .raw()
        .toBuffer();
    } catch {
      return null;
    }
  }
}

function medianColour(rgb: Buffer, mask: Buffer | null, pixels: number): [number, number, number] {
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let n = 0;
  for (let i = 0, j = 0; i < pixels; i++, j += 3) {
    if (mask && mask[i] <= 127) continue;
    hist[0][rgb[j]]++;
    hist[1][rgb[j + 1]]++;
    hist[2][rgb[j + 2]]++;
    n++;
  }
  const median = (h: Uint32Array) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += h[v];
      if (acc >= n / 2) return v;
    }
    return 128;
  };
  return [median(hist[0]), median(hist[1]), median(hist[2])];
}
