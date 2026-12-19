// Konva canvas to review/correct detected regions (req 5.2).
// Draws the photo, overlays each region as a draggable/resizable rect,
// and lets the user add new boxes by dragging on empty canvas.
import { useEffect, useRef, useState } from "react";
import { Stage, Layer, Image as KImage, Rect, Transformer } from "react-konva";
import type Konva from "konva";
import type { BoundingBox, Region } from "../types";
import { SURFACE_COLORS, newRegionId } from "../lib/surfaces";

interface Props {
  image: HTMLImageElement;
  regions: Region[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (regions: Region[]) => void;
}

const MAX_W = 680;

export function RegionEditor({ image, regions, selectedId, onSelect, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerW, setContainerW] = useState(MAX_W);

  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setContainerW(Math.floor(w));
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  const scale = Math.min(containerW / image.width, MAX_W / image.width, 1);
  const w = image.width * scale;
  const h = image.height * scale;

  const trRef = useRef<Konva.Transformer>(null);
  const rectRefs = useRef<Map<string, Konva.Rect>>(new Map());
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const drawStart = useRef<{ x: number; y: number } | null>(null);

  // Attach the transformer to the selected rect.
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selectedId ? rectRefs.current.get(selectedId) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, regions]);

  function toBox(px: number, py: number, pw: number, ph: number): BoundingBox {
    return {
      xMin: px / w,
      yMin: py / h,
      xMax: (px + pw) / w,
      yMax: (py + ph) / h,
    };
  }

  function updateRegion(id: string, box: BoundingBox) {
    onChange(regions.map((r) => (r.id === id ? { ...r, box } : r)));
  }

  function onStageMouseDown(e: Konva.KonvaEventObject<MouseEvent>) {
    // Begin drawing a new box only when clicking empty canvas (the stage/image).
    const clickedEmpty = e.target === e.target.getStage() || e.target.className === "Image";
    if (!clickedEmpty) return;
    onSelect(null);
    const pos = e.target.getStage()!.getPointerPosition()!;
    drawStart.current = { x: pos.x, y: pos.y };
    setDraft({ x: pos.x, y: pos.y, w: 0, h: 0 });
  }

  function onStageMouseMove(e: Konva.KonvaEventObject<MouseEvent>) {
    if (!drawStart.current) return;
    const pos = e.target.getStage()!.getPointerPosition()!;
    const s = drawStart.current;
    setDraft({
      x: Math.min(s.x, pos.x),
      y: Math.min(s.y, pos.y),
      w: Math.abs(pos.x - s.x),
      h: Math.abs(pos.y - s.y),
    });
  }

  function onStageMouseUp() {
    if (draft && draft.w > 8 && draft.h > 8) {
      const region: Region = {
        id: newRegionId(),
        kind: "wall",
        box: toBox(draft.x, draft.y, draft.w, draft.h),
      };
      onChange([...regions, region]);
      onSelect(region.id);
    }
    drawStart.current = null;
    setDraft(null);
  }

  return (
    <div ref={containerRef} style={{ width: "100%" }}>
      <Stage
        width={w}
        height={h}
        onMouseDown={onStageMouseDown}
        onMouseMove={onStageMouseMove}
        onMouseUp={onStageMouseUp}
        style={{ border: "1px solid rgba(255, 255, 255, 0.12)", borderRadius: 8, display: "block" }}
      >
      <Layer>
        <KImage image={image} width={w} height={h} />
      </Layer>
      <Layer>
        {regions.map((r) => {
          const color = SURFACE_COLORS[r.kind];
          return (
            <Rect
              key={r.id}
              ref={(node) => {
                if (node) rectRefs.current.set(r.id, node);
                else rectRefs.current.delete(r.id);
              }}
              x={r.box.xMin * w}
              y={r.box.yMin * h}
              width={(r.box.xMax - r.box.xMin) * w}
              height={(r.box.yMax - r.box.yMin) * h}
              stroke={color}
              strokeWidth={selectedId === r.id ? 3 : 2}
              fill={color}
              opacity={selectedId === r.id ? 0.28 : 0.16}
              draggable
              onClick={() => onSelect(r.id)}
              onTap={() => onSelect(r.id)}
              onDragEnd={(e) => {
                updateRegion(r.id, toBox(e.target.x(), e.target.y(),
                  (r.box.xMax - r.box.xMin) * w, (r.box.yMax - r.box.yMin) * h));
              }}
              onTransformEnd={(e) => {
                const node = e.target as Konva.Rect;
                const nw = node.width() * node.scaleX();
                const nh = node.height() * node.scaleY();
                node.scaleX(1);
                node.scaleY(1);
                updateRegion(r.id, toBox(node.x(), node.y(), nw, nh));
              }}
            />
          );
        })}
        {draft && (
          <Rect
            x={draft.x}
            y={draft.y}
            width={draft.w}
            height={draft.h}
            stroke="#2f6df6"
            dash={[6, 4]}
            fill="#2f6df6"
            opacity={0.15}
          />
        )}
        <Transformer ref={trRef} rotateEnabled={false} />
      </Layer>
    </Stage>
    </div>
  );
}
