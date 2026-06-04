import { describe, expect, it } from "vitest";
import {
  BLUR_THRESHOLD,
  BRIGHT_THRESHOLD,
  DARK_THRESHOLD,
  computeAvgLuminance,
  computeLapVariance,
  ftPerPixelFromRegion,
  qualityWarningsFromScores,
} from "./imageQuality";

// ── computeAvgLuminance ───────────────────────────────────────────────────────

describe("computeAvgLuminance", () => {
  it("returns 0 for an empty buffer", () => {
    expect(computeAvgLuminance(new Uint8ClampedArray(0))).toBe(0);
  });

  it("returns correct luminance for a pure-red image", () => {
    // RGBA: [255, 0, 0, 255]  →  0.299*255 ≈ 76.245
    const data = new Uint8ClampedArray([255, 0, 0, 255]);
    expect(computeAvgLuminance(data)).toBeCloseTo(76.245);
  });

  it("returns 255 for a pure-white image", () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255]);
    expect(computeAvgLuminance(data)).toBeCloseTo(255);
  });

  it("returns 0 for a pure-black image", () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255]);
    expect(computeAvgLuminance(data)).toBe(0);
  });

  it("averages luminance across multiple pixels", () => {
    // Two pixels: black and white → avg ≈ 127.5
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    expect(computeAvgLuminance(data)).toBeCloseTo(127.5);
  });
});

// ── computeLapVariance ────────────────────────────────────────────────────────

describe("computeLapVariance", () => {
  it("returns 0 for a uniform image (no edges)", () => {
    // 5×5 uniform gray image — Laplacian response is 0 everywhere.
    const gray = new Float32Array(5 * 5).fill(128);
    expect(computeLapVariance(gray, 5, 5)).toBe(0);
  });

  it("returns a positive value for an image with edges", () => {
    // 5×5 image with a sharp horizontal edge at row 2.
    const gray = new Float32Array(5 * 5);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++)
        gray[y * 5 + x] = y < 2 ? 0 : 255;
    expect(computeLapVariance(gray, 5, 5)).toBeGreaterThan(0);
  });

  it("returns 0 for a 1×1 image (no interior pixels)", () => {
    const gray = new Float32Array([200]);
    expect(computeLapVariance(gray, 1, 1)).toBe(0);
  });
});

// ── qualityWarningsFromScores ─────────────────────────────────────────────────

describe("qualityWarningsFromScores", () => {
  it("returns no warnings for a good image", () => {
    const warnings = qualityWarningsFromScores({
      lapVariance: BLUR_THRESHOLD + 1,
      avgLum: (DARK_THRESHOLD + BRIGHT_THRESHOLD) / 2,
    });
    expect(warnings).toHaveLength(0);
  });

  it("warns when lapVariance is below blur threshold", () => {
    const warnings = qualityWarningsFromScores({
      lapVariance: BLUR_THRESHOLD - 1,
      avgLum: 128,
    });
    expect(warnings.some((w) => w.includes("blurry"))).toBe(true);
  });

  it("warns when image is too dark", () => {
    const warnings = qualityWarningsFromScores({
      lapVariance: BLUR_THRESHOLD + 10,
      avgLum: DARK_THRESHOLD - 1,
    });
    expect(warnings.some((w) => w.includes("dark"))).toBe(true);
  });

  it("warns when image is overexposed", () => {
    const warnings = qualityWarningsFromScores({
      lapVariance: BLUR_THRESHOLD + 10,
      avgLum: BRIGHT_THRESHOLD + 1,
    });
    expect(warnings.some((w) => w.includes("overexposed"))).toBe(true);
  });

  it("can warn for both blur and dark simultaneously", () => {
    const warnings = qualityWarningsFromScores({
      lapVariance: BLUR_THRESHOLD - 10,
      avgLum: DARK_THRESHOLD - 5,
    });
    expect(warnings).toHaveLength(2);
  });

  it("does not warn for both dark and overexposed at the same time", () => {
    // Dark threshold applies only when avgLum < DARK; bright only when > BRIGHT.
    // Mid-range hits neither.
    const warnings = qualityWarningsFromScores({ lapVariance: 200, avgLum: 128 });
    expect(warnings.filter((w) => w.includes("dark") || w.includes("overexposed"))).toHaveLength(0);
  });
});

// ── ftPerPixelFromRegion ──────────────────────────────────────────────────────

describe("ftPerPixelFromRegion", () => {
  it("computes correct scale for a door spanning 10% of image height", () => {
    // Region occupies yMin=0.6, yMax=0.7 on a 1000px tall image → 100px.
    // Real height = 6.9 ft → 0.069 ft/px.
    const result = ftPerPixelFromRegion(6.9, 0.6, 0.7, 1000);
    expect(result).toBeCloseTo(0.069);
  });

  it("returns null for zero-height region", () => {
    expect(ftPerPixelFromRegion(6.9, 0.5, 0.5, 1000)).toBeNull();
  });

  it("returns null for zero real height", () => {
    expect(ftPerPixelFromRegion(0, 0.3, 0.7, 1000)).toBeNull();
  });

  it("returns null for negative real height", () => {
    expect(ftPerPixelFromRegion(-1, 0.3, 0.7, 1000)).toBeNull();
  });

  it("returns null when yMax < yMin (inverted region)", () => {
    expect(ftPerPixelFromRegion(7, 0.7, 0.3, 1000)).toBeNull();
  });

  it("scales proportionally with image height", () => {
    const r1 = ftPerPixelFromRegion(8, 0.0, 0.1, 800); // 80px → 0.1 ft/px
    const r2 = ftPerPixelFromRegion(8, 0.0, 0.1, 1600); // 160px → 0.05 ft/px
    expect(r1).toBeCloseTo(0.1);
    expect(r2).toBeCloseTo(0.05);
  });
});
