/**
 * Pure image-quality scoring helpers (no DOM dependency).
 * Separated so they can be unit-tested without a browser environment.
 */

export const BLUR_THRESHOLD = 80;
export const DARK_THRESHOLD = 40;
export const BRIGHT_THRESHOLD = 220;

export interface QualityScores {
  lapVariance: number;
  avgLum: number;
}

/** Derive quality warnings from pre-computed scores. Testable without DOM. */
export function qualityWarningsFromScores(scores: QualityScores): string[] {
  const warnings: string[] = [];
  if (scores.lapVariance < BLUR_THRESHOLD) {
    warnings.push("Image looks blurry — try a sharper photo for better surface detection.");
  }
  if (scores.avgLum < DARK_THRESHOLD) {
    warnings.push("Image is too dark — use a well-lit photo for accurate results.");
  } else if (scores.avgLum > BRIGHT_THRESHOLD) {
    warnings.push("Image is overexposed — try a photo with less glare or direct sunlight.");
  }
  return warnings;
}

/**
 * Compute Laplacian variance from a grayscale array and image dimensions.
 * Laplacian kernel: [0,1,0, 1,-4,1, 0,1,0]
 */
export function computeLapVariance(gray: Float32Array, width: number, height: number): number {
  let lapSum = 0;
  let lapSumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const lap =
        gray[(y - 1) * width + x] +
        gray[(y + 1) * width + x] +
        gray[y * width + (x - 1)] +
        gray[y * width + (x + 1)] -
        4 * gray[y * width + x];
      lapSum += lap;
      lapSumSq += lap * lap;
      count++;
    }
  }
  if (count === 0) return 0;
  const mean = lapSum / count;
  return lapSumSq / count - mean * mean;
}

/** Average luminance of an RGBA pixel buffer. */
export function computeAvgLuminance(data: Uint8ClampedArray): number {
  let sum = 0;
  const pixels = data.length / 4;
  for (let i = 0; i < pixels; i++) {
    sum += 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  return pixels > 0 ? sum / pixels : 0;
}

/**
 * Convert image quality scores into scale-conversion ft/px.
 * Pure helper for the manual-scale feature (req 5.5).
 */
export function ftPerPixelFromRegion(
  realHeightFt: number,
  regionYMin: number,
  regionYMax: number,
  imageHeightPx: number
): number | null {
  const pixelH = (regionYMax - regionYMin) * imageHeightPx;
  if (pixelH <= 0 || realHeightFt <= 0) return null;
  return realHeightFt / pixelH;
}
