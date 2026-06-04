// Variant tabs + compare toggle for design variants (req 5.3 / Phase 2.2).
import type { Variant } from "../types";

interface Props {
  variants: Variant[];
  activeId: string;
  comparing: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onToggleCompare: () => void;
}

export function VariantBar({
  variants,
  activeId,
  comparing,
  onSelect,
  onAdd,
  onDelete,
  onToggleCompare,
}: Props) {
  return (
    <div className="variant-bar">
      <div className="variant-tabs">
        {variants.map((v) => (
          <div
            key={v.id}
            className={`variant-tab ${v.id === activeId ? "active" : ""}`}
            onClick={() => onSelect(v.id)}
          >
            <span>{v.name}</span>
            {variants.length > 1 && (
              <button
                className="icon-btn"
                title="Delete variant"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(v.id);
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <button className="secondary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={onAdd}>
          + Variant
        </button>
      </div>
      {variants.length > 1 && (
        <button
          className={comparing ? "" : "secondary"}
          style={{ padding: "6px 14px", fontSize: 13 }}
          onClick={onToggleCompare}
        >
          {comparing ? "Exit compare" : "Compare"}
        </button>
      )}
    </div>
  );
}
