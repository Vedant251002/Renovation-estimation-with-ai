// Wizard: upload -> detect/edit regions -> assign materials -> areas+cost -> redesign.
// Phases 2-4: design variants, mask blend-back, PDF report, auth, project persistence.
import { useEffect, useState } from "react";
import { api } from "./api";
import { RegionEditor } from "./components/RegionEditor";
import { RegionList } from "./components/RegionList";
import { CostTable } from "./components/CostTable";
import { VariantBar } from "./components/VariantBar";
import {
  assessImageQuality,
  blendWithMask,
  buildMaskBase64,
  fileToDataUrl,
  loadImage,
  stripDataUrl,
} from "./lib/image";
import { generateReport } from "./lib/report";
import { newRegionId } from "./lib/surfaces";
import { groupRegionsForRedesign, buildGroupPrompt } from "./lib/redesignPrompt";
import type {
  AreaEstimate,
  CostEstimate,
  Material,
  RateOverride,
  Region,
  Variant,
} from "./types";

type Step = "upload" | "regions" | "estimate" | "redesign";
const STEPS: { id: Step; label: string }[] = [
  { id: "upload", label: "1. Upload" },
  { id: "regions", label: "2. Surfaces & Materials" },
  { id: "estimate", label: "3. Area & Cost" },
  { id: "redesign", label: "4. Redesign" },
];

// crypto.randomUUID only exists in secure contexts (HTTPS / localhost).
// Fall back to a manual UUIDv4 when serving over plain HTTP.
function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0"));
    return `${h[0]}${h[1]}${h[2]}${h[3]}-${h[4]}${h[5]}-${h[6]}${h[7]}-${h[8]}${h[9]}-${h[10]}${h[11]}${h[12]}${h[13]}${h[14]}${h[15]}`;
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

function makeVariant(name: string, regions: Region[]): Variant {
  const assignments: Record<string, string> = {};
  for (const r of regions) if (r.materialId) assignments[r.id] = r.materialId;
  return { id: uuid(), name, assignments, overrides: {}, cost: null, images: [] };
}

export function App() {
  // ── Project state ─────────────────────────────────────────────────────────────
  const [projectList, setProjectList] = useState<{ id: string; name: string; updatedAt: string }[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("My Project");
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // ── Wizard state ────────────────────────────────────────────────────────────
  const [step, setStep] = useState<Step>("upload");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageB64, setImageB64] = useState<string>("");
  const [regions, setRegions] = useState<Region[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [areas, setAreas] = useState<AreaEstimate | null>(null);

  // ── Variants (Phase 2.2) ────────────────────────────────────────────────────
  const [variants, setVariants] = useState<Variant[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string>("");
  const [comparing, setComparing] = useState(false);

  // No separate scale state — scale override is entered inline in the area table.

  // ── UI state ────────────────────────────────────────────────────────────────
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qualityWarnings, setQualityWarnings] = useState<string[]>([]);
  const [redesignStatus, setRedesignStatus] = useState("");

  const activeVariant = variants.find((v) => v.id === activeVariantId) ?? variants[0];

  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    api.getMaterials().then(setMaterials).catch((e) => setError(String(e)));
    fetch("/api/mode").then((r) => (r.ok ? r.json() : { demo: false })).then((m) => setDemoMode(Boolean(m.demo))).catch(() => {});
  }, []);

  function refreshProjects() {
    api.listProjects().then((d) => setProjectList(d.projects)).catch(() => {});
  }

  useEffect(() => {
    refreshProjects();
  }, []);

  // ── Project save / load ──────────────────────────────────────────────────────
  async function handleSaveProject() {
    if (!image) return;
    setBusy(true);
    setSaveStatus(null);
    try {
      const body = {
        name: projectName,
        originalImageDataUrl: image.src,
        imageWidthPx: image.width,
        imageHeightPx: image.height,
        ftPerPixel: areas?.ftPerPixel,
        areas,
        regions,
        variants,
        activeVariantId,
        step,
      };
      if (currentProjectId) {
        await api.updateProject(currentProjectId, body);
      } else {
        const result = await api.saveProject(body) as { id: string };
        setCurrentProjectId(result.id);
      }
      const d = await api.listProjects();
      setProjectList(d.projects);
      setSaveStatus("Project saved.");
    } catch (err) {
      setError(`Save failed: ${err}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadProject(id: string) {
    setBusy(true);
    setError(null);
    try {
      const p = await api.loadProject(id) as {
        id: string; name: string; regions: Region[];
        variants: Variant[]; imageWidthPx: number; imageHeightPx: number;
        originalImageDataUrl?: string; areas?: AreaEstimate | null;
        activeVariantId?: string; step?: Step;
      };
      setCurrentProjectId(p.id);
      setProjectName(p.name);
      setRegions(p.regions ?? []);

      if (p.originalImageDataUrl) {
        const img = await loadImage(p.originalImageDataUrl);
        setImage(img);
        setImageB64(stripDataUrl(p.originalImageDataUrl));
      } else {
        setImage(null);
        setImageB64("");
      }

      setAreas(p.areas ?? null);

      const vArr = p.variants?.length ? p.variants : [makeVariant("Variant 1", p.regions ?? [])];
      setVariants(vArr);
      const active = p.activeVariantId && vArr.some((v) => v.id === p.activeVariantId)
        ? p.activeVariantId
        : vArr[0].id;
      setActiveVariantId(active);

      // Resume where the user left off, but never on a step that needs data we
      // don't have (no image -> upload; no areas -> not estimate/redesign).
      let resume: Step = p.step ?? "regions";
      if ((resume === "estimate" || resume === "redesign") && !p.areas) resume = "regions";
      setStep(p.originalImageDataUrl ? resume : "upload");
    } catch (err) {
      setError(`Load failed: ${err}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject(id: string) {
    setBusy(true);
    try {
      await api.deleteProject(id);
      if (currentProjectId === id) setCurrentProjectId(null);
      const d = await api.listProjects();
      setProjectList(d.projects);
    } catch (err) {
      setError(`Delete failed: ${err}`);
    } finally {
      setBusy(false);
    }
  }

  // ── Wizard handlers ──────────────────────────────────────────────────────────
  function reset() {
    setImage(null); setImageB64(""); setRegions([]);
    setAreas(null); setVariants([]); setActiveVariantId("");
    setComparing(false); setSaveStatus(null);
    setQualityWarnings([]); setCurrentProjectId(null);
    setStep("upload");
    refreshProjects();
  }

  async function handleUpload(file: File) {
    setError(null); setQualityWarnings([]);
    try {
      const dataUrl = await fileToDataUrl(file);
      const img = await loadImage(dataUrl);
      if (img.width < 400 || img.height < 300) {
        setError("Image is too small. Please upload a clearer, larger photo."); return;
      }
      const quality = assessImageQuality(img);
      if (!quality.ok) setQualityWarnings(quality.warnings);
      setImage(img);
      setImageB64(stripDataUrl(dataUrl));
      const v = makeVariant("Variant 1", []);
      setVariants([v]);
      setActiveVariantId(v.id);
      setStep("regions");
    } catch (e) { setError(String(e)); }
  }

  async function runDetection() {
    if (!imageB64) return;
    setBusy(true); setError(null);
    try {
      const { hints } = await api.detect(imageB64);
      setRegions(hints.map((h) => ({ id: newRegionId(), kind: h.kind, box: h.box })));
    } catch (e) { setError(`Detection failed: ${e}`); }
    finally { setBusy(false); }
  }

  /** Called from the inline area table input when the user enters a known height for a region. */
  async function handleApplyScaleForRegion(regionId: string, realHeightFt: number) {
    if (!image) return;
    const region = regions.find((r) => r.id === regionId);
    if (!region) return;
    const pixelH = (region.box.yMax - region.box.yMin) * image.height;
    if (pixelH <= 0) return;
    await runEstimate(realHeightFt / pixelH);
  }

  async function runEstimate(ftPerPixelOverride?: number) {
    if (!image) return;
    setBusy(true); setError(null);
    try {
      const assigned = regions.filter((r) => r.materialId);
      if (assigned.length === 0) { setError("Assign a material to at least one region."); return; }
      const assignedIds = new Set(assigned.map((r) => r.id));
      const fullAreaEst = await api.estimateAreas({
        imageWidthPx: image.width, imageHeightPx: image.height,
        regions: regions.map((r) => ({ id: r.id, kind: r.kind, box: r.box })),
        ...(ftPerPixelOverride != null ? { ftPerPixelOverride } : {}),
      });
      const areaEst = { ...fullAreaEst, results: fullAreaEst.results.filter((a) => assignedIds.has(a.id)) };
      setAreas(areaEst);

      // Update active variant's assignments from current regions.
      const currentOverrides = activeVariant?.overrides ?? {};
      const updatedCost = await computeCost(assigned, areaEst, currentOverrides);
      setVariants((vs) => vs.map((v) =>
        v.id === activeVariantId
          ? { ...v, assignments: Object.fromEntries(assigned.map((r) => [r.id, r.materialId!])), cost: updatedCost }
          : v
      ));
      setStep("estimate");
    } catch (e) { setError(`Estimation failed: ${e}`); }
    finally { setBusy(false); }
  }

  async function computeCost(
    assigned: Region[], areaEst: AreaEstimate, currentOverrides: Record<string, RateOverride>
  ): Promise<CostEstimate> {
    const areaById = new Map(areaEst.results.map((a) => [a.id, a]));
    const { estimate } = await api.estimateCost({
      currency: "INR",
      regions: assigned.map((r) => { const a = areaById.get(r.id); return { id: r.id, kind: r.kind, areaSqft: a?.areaSqft, lengthFt: a?.lengthFt }; }),
      assignments: assigned.map((r) => ({ regionId: r.id, materialId: r.materialId!, overrides: currentOverrides[r.id] })),
    });
    return estimate;
  }

  async function handleOverrideChange(regionId: string, override: RateOverride) {
    if (!areas || !activeVariant) return;
    const next = { ...activeVariant.overrides, [regionId]: override };
    const assigned = regions.filter((r) => r.materialId);
    setBusy(true);
    try {
      const cost = await computeCost(assigned, areas, next);
      setVariants((vs) => vs.map((v) => v.id === activeVariantId ? { ...v, overrides: next, cost } : v));
    } catch (e) { setError(`Re-estimate failed: ${e}`); }
    finally { setBusy(false); }
  }

  async function runRedesign() {
    if (!image || !activeVariant) return;
    const groups = groupRegionsForRedesign(regions, materials);
    if (groups.length === 0) { setError("Assign a material to at least one region first."); return; }
    setBusy(true); setError(null); setRedesignStatus("");
    try {
      const CANDIDATES = 2;
      const totalPasses = CANDIDATES * groups.length;
      let done = 0;
      const finals: string[] = [];

      for (let c = 0; c < CANDIDATES; c++) {
        // Each candidate starts from the original photo and accumulates one
        // focused inpainting pass per material+colour group. Blending each
        // result back through that group's own mask keeps every other surface
        // pixel-identical, so colours never bleed between regions.
        let workingImg = image;
        let workingB64 = imageB64;

        for (const group of groups) {
          done++;
          setRedesignStatus(`Generating… pass ${done} of ${totalPasses}`);
          const maskB64 = buildMaskBase64(group.boxes, image.width, image.height);
          const prompt = buildGroupPrompt(group);
          const { images } = await api.redesign({
            baseImageBase64: workingB64,
            maskImageBase64: maskB64,
            prompt,
            sampleCount: 1,
          });
          if (images.length === 0) continue;
          const blended = await blendWithMask(workingImg, images[0].bytesBase64, images[0].mimeType, maskB64);
          workingB64 = blended;
          workingImg = await loadImage(`data:image/png;base64,${blended}`);
        }
        finals.push(workingB64);
      }

      setVariants((vs) => vs.map((v) => v.id === activeVariantId ? { ...v, images: finals } : v));
      setStep("redesign");
    } catch (e) { setError(`Redesign failed: ${e}`); }
    finally { setBusy(false); setRedesignStatus(""); }
  }

  function addVariant() {
    const v = makeVariant(`Variant ${variants.length + 1}`, regions);
    setVariants((vs) => [...vs, v]);
    setActiveVariantId(v.id);
  }

  function deleteVariant(id: string) {
    const next = variants.filter((v) => v.id !== id);
    setVariants(next);
    if (activeVariantId === id) setActiveVariantId(next[0]?.id ?? "");
  }

  // ── PDF report ────────────────────────────────────────────────────────────────
  async function handleDownloadReport() {
    if (!image || !areas) return;
    await generateReport({ originalImageSrc: image.src, areas, regions, variants, activeVariantId });
  }

  return (
    <div className="app">
      <div className="app-header">
        <div>
          <h1>Exterior Renovation Planner</h1>
          <p className="subtitle">Upload a photo, pick materials, and see a redesigned house with a cost estimate.</p>
        </div>
      </div>

      {/* Project list */}
      {projectList.length > 0 && step === "upload" && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Your projects</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {projectList.map((p) => (
              <div key={p.id} className="row">
                <span style={{ flex: 1 }}>{p.name}</span>
                <span className="muted">{new Date(p.updatedAt).toLocaleDateString()}</span>
                <button className="secondary" style={{ padding: "4px 12px", fontSize: 12 }} onClick={() => handleLoadProject(p.id)}>
                  Open
                </button>
                <button className="secondary" style={{ padding: "4px 12px", fontSize: 12 }} onClick={() => handleDeleteProject(p.id)}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="steps">
        {STEPS.map((s) => (
          <span key={s.id} className={`step ${step === s.id ? "active" : ""}`}>{s.label}</span>
        ))}
      </div>

      {demoMode && (
        <div className="panel warning">
          <strong>Demo mode.</strong> No Google Cloud key is set, so surface detection uses the sample
          house layout and the redesign recolours surfaces instead of using AI. Costs and areas work as normal.
        </div>
      )}

      {error && <div className="panel error">{error}</div>}

      {step === "upload" && <UploadStep onUpload={handleUpload} />}

      {step === "regions" && image && (
        <>
          {qualityWarnings.length > 0 && (
            <div className="panel warning">
              <strong>Image quality tips:</strong>
              <ul style={{ margin: "4px 0 0 0", paddingLeft: 20 }}>
                {qualityWarnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
              <p className="muted" style={{ margin: "6px 0 0 0" }}>You can continue, but results may be less accurate.</p>
            </div>
          )}
          <RegionsStep
            image={image} regions={regions} materials={materials}
            selectedId={selectedId} busy={busy}
            onSelect={setSelectedId} onChange={setRegions}
            onDetect={runDetection} onNext={() => runEstimate()} onBack={reset}
          />
        </>
      )}

      {step === "estimate" && areas && activeVariant && (
        <EstimateStep
          areas={areas} variant={activeVariant} variants={variants}
          regions={regions} activeVariantId={activeVariantId}
          busy={busy} redesignStatus={redesignStatus}
          onApplyScale={handleApplyScaleForRegion}
          onOverrideChange={handleOverrideChange}
          onVariantSelect={setActiveVariantId} onVariantAdd={addVariant}
          onVariantDelete={deleteVariant} comparing={comparing}
          onToggleCompare={() => setComparing((c) => !c)}
          onBack={() => setStep("regions")} onRedesign={runRedesign}
        />
      )}

      {step === "redesign" && image && (
        <RedesignStep
          original={image.src} variants={variants}
          activeVariantId={activeVariantId} comparing={comparing}
          projectName={projectName} onProjectNameChange={setProjectName}
          onSave={handleSaveProject} saveStatus={saveStatus}
          isSaved={!!currentProjectId}
          onVariantSelect={setActiveVariantId} onVariantAdd={addVariant}
          onVariantDelete={deleteVariant}
          onToggleCompare={() => setComparing((c) => !c)}
          onBack={() => setStep("estimate")} onRestart={reset}
          onDownloadReport={handleDownloadReport} busy={busy}
        />
      )}
    </div>
  );
}

// ── Step components ───────────────────────────────────────────────────────────

function UploadStep({ onUpload }: { onUpload: (f: File) => void }) {
  async function useSample() {
    const res = await fetch("/sample-house.jpg");
    const blob = await res.blob();
    onUpload(new File([blob], "sample-house.jpg", { type: blob.type || "image/jpeg" }));
  }
  return (
    <div className="panel">
      <h2>Upload house exterior</h2>
      <p className="muted">JPG or PNG. Use a clear, well-lit, front-facing photo for best results.</p>
      <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); }} />
      <p className="muted" style={{ margin: "12px 0 6px" }}>No photo handy?</p>
      <button className="secondary" onClick={useSample}>Try the sample house</button>
    </div>
  );
}

function RegionsStep(props: {
  image: HTMLImageElement; regions: Region[]; materials: Material[];
  selectedId: string | null; busy: boolean;
  onSelect: (id: string | null) => void; onChange: (r: Region[]) => void;
  onDetect: () => void; onNext: () => void; onBack: () => void;
}) {
  const assignedCount = props.regions.filter((r) => r.materialId).length;
  const hasMaterials = assignedCount > 0;
  const hasRegions = props.regions.length > 0;
  return (
    <div className="panel">
      <div className="step-head">
        <div>
          <h2 style={{ margin: 0 }}>Surfaces &amp; materials</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Detect surfaces automatically, then assign a material and shade to each region.
          </p>
        </div>
        <button className="secondary" onClick={props.onBack}>Start over</button>
      </div>

      <div className="detect-bar">
        <button onClick={props.onDetect} disabled={props.busy}>
          {props.busy ? "Detecting…" : hasRegions ? "Re-detect surfaces" : "Auto-detect surfaces"}
        </button>
        <span className="detect-hint">
          {props.busy
            ? "Analyzing the photo for walls, roof, doors and more…"
            : "or drag directly on the image to add a region by hand"}
        </span>
      </div>

      <div className="regions-layout">
        <div className="regions-canvas-wrap">
          <RegionEditor image={props.image} regions={props.regions} selectedId={props.selectedId} onSelect={props.onSelect} onChange={props.onChange} />
        </div>
        <RegionList regions={props.regions} materials={props.materials} selectedId={props.selectedId} onSelect={props.onSelect} onChange={props.onChange} />
      </div>

      <div className="step-footer">
        <span className="muted">
          {hasMaterials
            ? `${assignedCount} of ${props.regions.length} region${props.regions.length === 1 ? "" : "s"} ready`
            : "Assign a material to at least one region to continue."}
        </span>
        <button onClick={props.onNext} disabled={props.busy || !hasMaterials}>Estimate area &amp; cost →</button>
      </div>
    </div>
  );
}

function EstimateStep(props: {
  areas: AreaEstimate; variant: Variant; variants: Variant[];
  regions: Region[]; activeVariantId: string; busy: boolean; redesignStatus: string;
  onApplyScale: (regionId: string, realHeightFt: number) => void;
  onOverrideChange: (regionId: string, override: RateOverride) => void;
  onVariantSelect: (id: string) => void; onVariantAdd: () => void;
  onVariantDelete: (id: string) => void; comparing: boolean;
  onToggleCompare: () => void; onBack: () => void; onRedesign: () => void;
}) {
  const renderCost = (v: Variant) => v.cost ? (
    <CostTable estimate={v.cost} overrides={v.overrides} onOverrideChange={props.onOverrideChange} />
  ) : <p className="muted">No cost estimate yet.</p>;

  return (
    <div className="panel">
      <h2>Area & cost estimate</h2>
      <VariantBar variants={props.variants} activeId={props.activeVariantId} comparing={props.comparing}
        onSelect={props.onVariantSelect} onAdd={props.onVariantAdd} onDelete={props.onVariantDelete}
        onToggleCompare={props.onToggleCompare} />

      <p className="muted" style={{ marginTop: 8 }}>
        Scale: {props.areas.ftPerPixel.toFixed(4)} ft/px
        {props.areas.referenceRegionId ? " (from a detected door/window)" : " (user-provided)"}. Approximate.
      </p>

      <table style={{ marginBottom: 20 }}>
        <thead>
          <tr>
            <th>Region</th>
            <th className="num">Width (ft)</th>
            <th className="num">Height (ft)</th>
            <th className="num">Area (sqft)</th>
            <th className="num">Length (ft)</th>
            <th className="num" title="Enter the known real height of this region to recalibrate scale">Real height (ft)</th>
          </tr>
        </thead>
        <tbody>
          {props.areas.results.map((a) => (
            <AreaRow
              key={a.id}
              result={a}
              busy={props.busy}
              onApplyScale={(realFt) => props.onApplyScale(a.id, realFt)}
            />
          ))}
        </tbody>
      </table>

      {props.comparing ? (
        <div className="grid2">
          {props.variants.map((v) => (
            <div key={v.id}>
              <p style={{ fontWeight: 600, marginBottom: 4 }}>{v.name}</p>
              {renderCost(v)}
            </div>
          ))}
        </div>
      ) : renderCost(props.variant)}

      <div className="row" style={{ marginTop: 16 }}>
        <button className="secondary" onClick={props.onBack}>← Back</button>
        <div className="spacer" />
        <button onClick={props.onRedesign} disabled={props.busy}>{props.busy ? (props.redesignStatus || "Generating…") : "Generate redesign →"}</button>
      </div>
    </div>
  );
}

function AreaRow(props: {
  result: AreaEstimate["results"][number];
  busy: boolean;
  onApplyScale: (realHeightFt: number) => void;
}) {
  const [draft, setDraft] = useState("");

  function commit() {
    const v = parseFloat(draft);
    if (!isNaN(v) && v > 0) props.onApplyScale(v);
  }

  return (
    <tr>
      <td>{props.result.kind}</td>
      <td className="num">{props.result.widthFt}</td>
      <td className="num">{props.result.heightFt}</td>
      <td className="num">{props.result.areaSqft ?? "—"}</td>
      <td className="num">{props.result.lengthFt ?? "—"}</td>
      <td className="num">
        <input
          className="rate-input"
          type="number"
          min={0.1}
          step={0.1}
          placeholder="—"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          disabled={props.busy}
          title="Enter known real height to recalibrate scale"
        />
      </td>
    </tr>
  );
}

function RedesignStep(props: {
  original: string; variants: Variant[]; activeVariantId: string; comparing: boolean;
  projectName: string; onProjectNameChange: (name: string) => void;
  onSave: () => void; saveStatus: string | null; isSaved: boolean;
  onVariantSelect: (id: string) => void; onVariantAdd: () => void;
  onVariantDelete: (id: string) => void; onToggleCompare: () => void;
  onBack: () => void; onRestart: () => void; onDownloadReport: () => void; busy: boolean;
}) {
  const active = props.variants.find((v) => v.id === props.activeVariantId);

  const renderImages = (v: Variant) => (
    <div>
      {props.variants.length > 1 && <p style={{ fontWeight: 600, marginBottom: 4 }}>{v.name}</p>}
      {v.images.length === 0 && <p className="muted">No redesign generated yet for this variant.</p>}
      {v.images.map((b64, i) => (
        <img key={i} className="preview" style={{ marginBottom: 12 }}
          src={`data:image/png;base64,${b64}`} alt={`redesign ${i + 1}`} />
      ))}
    </div>
  );

  return (
    <div className="panel">
      <h2>Redesign preview</h2>
      <VariantBar variants={props.variants} activeId={props.activeVariantId} comparing={props.comparing}
        onSelect={props.onVariantSelect} onAdd={props.onVariantAdd} onDelete={props.onVariantDelete}
        onToggleCompare={props.onToggleCompare} />

      {props.comparing ? (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(props.variants.length + 1, 3)}, 1fr)`, gap: 16, marginTop: 16 }}>
          <div><h3>Original</h3><img className="preview" src={props.original} alt="original" /></div>
          {props.variants.map((v) => <div key={v.id}>{renderImages(v)}</div>)}
        </div>
      ) : (
        <div className="grid2" style={{ marginTop: 16 }}>
          <div><h3>Original</h3><img className="preview" src={props.original} alt="original" /></div>
          <div><h3>Redesigned</h3>{active ? renderImages(active) : null}</div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 16, background: "var(--panel-2, transparent)" }}>
        <h3 style={{ marginTop: 0 }}>Save this project</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Save your regions, materials, variants, and cost so you can reopen it later.
        </p>
        <div className="row" style={{ gap: 8 }}>
          <input
            value={props.projectName}
            onChange={(e) => props.onProjectNameChange(e.target.value)}
            placeholder="Project name"
            style={{ flex: 1, maxWidth: 280 }}
          />
          <button onClick={props.onSave} disabled={props.busy}>
            {props.isSaved ? "Update saved project" : "Save project"}
          </button>
          {props.saveStatus && <span className="muted" style={{ color: "var(--accent)" }}>{props.saveStatus}</span>}
        </div>
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        <button className="secondary" onClick={props.onBack}>← Back</button>
        <div className="spacer" />
        <button className="secondary" onClick={props.onDownloadReport} disabled={props.busy}>Download report (PDF)</button>
        <button onClick={props.onRestart}>Start a new project</button>
      </div>
    </div>
  );
}
