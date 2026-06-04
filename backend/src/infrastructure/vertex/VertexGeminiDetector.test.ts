import { afterEach, describe, expect, it, vi } from "vitest";
import { VertexGeminiDetector } from "./VertexGeminiDetector.js";
import { VertexAuth } from "./VertexAuth.js";

// Auth stub so no real credentials are needed.
const fakeAuth = {
  accessToken: async () => "test-token",
  projectId: async () => "test-project",
} as unknown as VertexAuth;

function mockGeminiResponse(detections: unknown) {
  const payload = {
    candidates: [{ content: { parts: [{ text: JSON.stringify(detections) }] } }],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("VertexGeminiDetector", () => {
  const detector = new VertexGeminiDetector(
    { location: "us-central1" },
    fakeAuth
  );

  it("normalizes [ymin,xmin,ymax,xmax] 0-1000 boxes to 0-1 xMin/yMin/xMax/yMax", async () => {
    mockGeminiResponse([{ kind: "wall", box_2d: [100, 200, 800, 600], confidence: 0.9 }]);
    const hints = await detector.detect("base64img");
    expect(hints).toHaveLength(1);
    expect(hints[0]).toMatchObject({
      kind: "wall",
      box: { xMin: 0.2, yMin: 0.1, xMax: 0.6, yMax: 0.8 },
      confidence: 0.9,
    });
  });

  it("drops detections with unknown surface kinds", async () => {
    mockGeminiResponse([
      { kind: "swimming_pool", box_2d: [0, 0, 100, 100] },
      { kind: "door", box_2d: [10, 10, 90, 40] },
    ]);
    const hints = await detector.detect("img");
    expect(hints.map((h) => h.kind)).toEqual(["door"]);
  });

  it("returns empty when the model emits non-JSON text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "sorry, no objects" }] } }],
            }),
            { status: 200 }
          )
      )
    );
    expect(await detector.detect("img")).toEqual([]);
  });

  it("throws on a non-OK Vertex response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("quota exceeded", { status: 429 }))
    );
    await expect(detector.detect("img")).rejects.toThrow(/429/);
  });
});
