// Infrastructure: offline SurfaceDetector used in demo mode (no Vertex AI key).
// Returns the surfaces of the bundled sample photo (samples/sample-house.jpg).
// On any other photo these boxes are only a starting point: the user adjusts
// them in the region editor, exactly as they would after AI detection.
import type { SurfaceDetector } from "../../application/ports/SurfaceDetector.js";
import type { RegionHint } from "../../domain/detection.js";
import { refineRegionHints } from "../../domain/detection.js";
import type { SurfaceKind } from "../../domain/models.js";

// Pixel boxes on the 1600x1000 sample photo: [xMin, yMin, xMax, yMax].
const W = 1600;
const H = 1000;
const SAMPLE: ReadonlyArray<[SurfaceKind, number, number, number, number]> = [
  ["roof_edge", 250, 190, 1350, 212],
  ["parapet", 285, 212, 1315, 260],
  ["wall", 300, 260, 1300, 500],
  ["window", 380, 320, 560, 460],
  ["window", 1040, 320, 1220, 460],
  ["balcony", 620, 420, 980, 500],
  ["wall", 270, 522, 1330, 818],
  ["pillar", 300, 522, 344, 818],
  ["pillar", 1256, 522, 1300, 818],
  ["window", 420, 590, 620, 740],
  ["window", 980, 590, 1180, 740],
  ["door", 730, 585, 870, 818],
  ["gate", 60, 700, 230, 850],
];

export class DemoSurfaceDetector implements SurfaceDetector {
  async detect(_baseImageBase64: string): Promise<readonly RegionHint[]> {
    const hints: RegionHint[] = SAMPLE.map(([kind, x0, y0, x1, y1]) => ({
      kind,
      box: { xMin: x0 / W, yMin: y0 / H, xMax: x1 / W, yMax: y1 / H },
      confidence: 0.9,
    }));
    return refineRegionHints(hints);
  }
}
