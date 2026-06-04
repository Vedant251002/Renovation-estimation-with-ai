// Region list: change a region's surface kind, assign a material, or delete it.
import type { Material, Region } from "../types";
import { SURFACE_KINDS, SURFACE_COLORS } from "../lib/surfaces";
import { SHADE_PALETTE, colorLabel } from "../lib/colors";

interface Props {
  regions: Region[];
  materials: Material[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (regions: Region[]) => void;
}

export function RegionList({ regions, materials, selectedId, onSelect, onChange }: Props) {
  function update(id: string, patch: Partial<Region>) {
    onChange(regions.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function remove(id: string) {
    onChange(regions.filter((r) => r.id !== id));
  }

  const assignedCount = regions.filter((r) => r.materialId).length;

  return (
    <div className="region-list">
      <div className="region-list-head">
        <span className="region-list-title">Regions &amp; materials</span>
        {regions.length > 0 && (
          <span className="region-count">{assignedCount}/{regions.length} assigned</span>
        )}
      </div>

      {regions.length === 0 ? (
        <p className="muted region-empty">No regions yet — drag on the image above to add one, or use Auto-detect.</p>
      ) : (
        <div className="region-grid">
          {regions.map((r, i) => {
            const compatible = materials.filter((m) => m.appliesTo.includes(r.kind));
            const active = selectedId === r.id;
            return (
              <div
                key={r.id}
                className={`region-row${active ? " selected" : ""}`}
                onClick={() => onSelect(r.id)}
              >
                {/* Left: index + dot */}
                <div className="region-row-id">
                  <span className="region-dot" style={{ background: SURFACE_COLORS[r.kind] }} />
                  <span className="region-index">{i + 1}</span>
                </div>

                {/* Middle: selects */}
                <div className="region-row-selects">
                  <select
                    value={r.kind}
                    title="Surface type"
                    onChange={(e) =>
                      update(r.id, { kind: e.target.value as Region["kind"], materialId: undefined })
                    }
                    onClick={(e) => e.stopPropagation()}
                  >
                    {SURFACE_KINDS.map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                  <select
                    className={r.materialId ? "" : "unset"}
                    value={r.materialId ?? ""}
                    title="Material"
                    onChange={(e) => update(r.id, { materialId: e.target.value || undefined })}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <option value="">— material —</option>
                    {compatible.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>

                {/* Right: delete */}
                <button
                  className="icon-btn"
                  title="Delete region"
                  aria-label="Delete region"
                  onClick={(e) => { e.stopPropagation(); remove(r.id); }}
                >
                  ✕
                </button>

                {/* Color picker — full-width sub-row when material assigned */}
                {r.materialId && (
                  <div className="region-row-color" onClick={(e) => e.stopPropagation()}>
                    <ColorPicker
                      color={r.color}
                      onChange={(color) => update(r.id, { color })}
                      onClear={() => update(r.id, { color: undefined })}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ColorPicker({
  color,
  onChange,
  onClear,
}: {
  color?: { hex: string; name?: string };
  onChange: (color: { hex: string; name?: string }) => void;
  onClear: () => void;
}) {
  return (
    <div className="color-picker">
      <span className="color-picker-label">Shade:</span>
      <div className="swatches">
        {SHADE_PALETTE.map((s) => (
          <button
            key={s.hex}
            type="button"
            className={`swatch${color?.hex.toLowerCase() === s.hex.toLowerCase() ? " selected" : ""}`}
            style={{ background: s.hex }}
            title={s.name}
            aria-label={s.name}
            onClick={() => onChange({ hex: s.hex, name: s.name })}
          />
        ))}
        <input
          type="color"
          className="swatch custom-swatch"
          title="Custom colour"
          value={color?.hex ?? "#ffffff"}
          onChange={(e) => onChange({ hex: e.target.value })}
        />
      </div>
      {color && (
        <span className="color-name">
          {colorLabel(color)}
          <button className="color-clear" title="Clear shade" onClick={onClear}>✕</button>
        </span>
      )}
    </div>
  );
}
