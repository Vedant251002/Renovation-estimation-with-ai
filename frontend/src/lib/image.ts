// Image helpers: file -> data URL, strip base64 prefix, build a mask image,
// and assess image quality for upload guidance (req 5.1).
import type { BoundingBox } from "../types";
import {
  computeAvgLuminance,
  computeLapVariance,
  qualityWarningsFromScores,
} from "./imageQuality";

/**
 * Resize a base64 image to fit within maxDim x maxDim (preserving aspect ratio).
 * Returns base64 without data-url prefix. If image is already smaller, returns as-is.
 */
export function resizeBase64(base64: string, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      if (width <= maxDim && height <= maxDim) {
        resolve(base64);
        return;
      }
      const scale = maxDim / Math.max(width, height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(stripDataUrl(canvas.toDataURL("image/jpeg", 0.85)));
    };
    img.onerror = reject;
    img.src = `data:image/jpeg;base64,${base64}`;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Strip the "data:image/...;base64," prefix the backend doesn't want. */
export function stripDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

/**
 * Build a black/white mask PNG (white = region to edit) for the given boxes,
 * sized to the image. Returns base64 (no data-url prefix).
 */
export function buildMaskBase64(
  boxes: BoundingBox[],
  widthPx: number,
  heightPx: number
): string {
  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, widthPx, heightPx);
  ctx.fillStyle = "white";
  for (const b of boxes) {
    const x = b.xMin * widthPx;
    const y = b.yMin * heightPx;
    ctx.fillRect(x, y, (b.xMax - b.xMin) * widthPx, (b.yMax - b.yMin) * heightPx);
  }
  return stripDataUrl(canvas.toDataURL("image/png"));
}

/**
 * Composite the generated image inside the mask region over the original,
 * with a soft feathered edge so unmasked structure is pixel-preserved (req 2.1).
 * Returns a base64 PNG (no data-url prefix).
 */
export function blendWithMask(
  originalImg: HTMLImageElement,
  generatedB64: string,
  mimeType: string,
  maskB64: string,
  featherRadius = 6
): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = originalImg.width;
    const h = originalImg.height;

    const genImg = new Image();
    genImg.onload = () => {
      const maskImg = new Image();
      maskImg.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;

        // Draw original as base.
        ctx.drawImage(originalImg, 0, 0, w, h);
        const origData = ctx.getImageData(0, 0, w, h);

        // Draw generated over a fresh canvas to sample its pixels.
        const genCanvas = document.createElement("canvas");
        genCanvas.width = w;
        genCanvas.height = h;
        const gCtx = genCanvas.getContext("2d")!;
        gCtx.drawImage(genImg, 0, 0, w, h);
        const genData = gCtx.getImageData(0, 0, w, h);

        // Build mask alpha channel with blur for feathering.
        const mCanvas = document.createElement("canvas");
        mCanvas.width = w;
        mCanvas.height = h;
        const mCtx = mCanvas.getContext("2d")!;
        if (featherRadius > 0) mCtx.filter = `blur(${featherRadius}px)`;
        mCtx.drawImage(maskImg, 0, 0, w, h);
        const maskData = mCtx.getImageData(0, 0, w, h);

        // Blend: out = orig * (1 - alpha) + gen * alpha
        const out = ctx.createImageData(w, h);
        for (let i = 0; i < w * h; i++) {
          const alpha = maskData.data[i * 4] / 255; // white = 1 = use generated
          out.data[i * 4]     = origData.data[i * 4]     * (1 - alpha) + genData.data[i * 4]     * alpha;
          out.data[i * 4 + 1] = origData.data[i * 4 + 1] * (1 - alpha) + genData.data[i * 4 + 1] * alpha;
          out.data[i * 4 + 2] = origData.data[i * 4 + 2] * (1 - alpha) + genData.data[i * 4 + 2] * alpha;
          out.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(out, 0, 0);
        resolve(stripDataUrl(canvas.toDataURL("image/png")));
      };
      maskImg.onerror = reject;
      maskImg.src = `data:image/png;base64,${maskB64}`;
    };
    genImg.onerror = reject;
    genImg.src = `data:${mimeType};base64,${generatedB64}`;
  });
}

export interface ImageQualityResult {
  ok: boolean;
  warnings: string[];
}

/**
 * Assess image quality via canvas pixel analysis (req 5.1).
 * - Blur: variance of Laplacian approximated with a 3×3 kernel.
 * - Brightness: average luminance across all pixels.
 * Thresholds are deliberately lenient; they catch clearly bad images.
 */
export function assessImageQuality(img: HTMLImageElement): ImageQualityResult {
  const canvas = document.createElement("canvas");
  // Work on a downscaled copy for speed (max 512 px wide).
  const scale = Math.min(1, 512 / img.width);
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Build grayscale array.
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const avgLum = computeAvgLuminance(data);
  const lapVariance = computeLapVariance(gray, width, height);
  const warnings = qualityWarningsFromScores({ lapVariance, avgLum });
  return { ok: warnings.length === 0, warnings };
}
