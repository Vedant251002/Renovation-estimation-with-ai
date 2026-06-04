// Client-side PDF report generation (req 5.8 / Phase 3).
// Uses jsPDF only — no html2canvas dependency.
import { jsPDF } from "jspdf";
import type { AreaEstimate, Region, Variant } from "../types";
import { colorLabel } from "./colors";

const ACCENT: [number, number, number] = [47, 109, 246];
const MUTED: [number, number, number] = [107, 114, 128];
const BLACK: [number, number, number] = [28, 34, 48];

function fmtInr(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

interface ReportInput {
  originalImageSrc: string;      // data-url or object-url of the original photo
  areas: AreaEstimate;
  regions: Region[];             // for the selected-shades summary
  variants: Variant[];           // all design variants to include
  activeVariantId: string;
}

export async function generateReport(input: ReportInput): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  let y = 18;

  // ── Title ─────────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...ACCENT);
  doc.text("Exterior Renovation Report", 14, y);
  y += 7;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MUTED);
  doc.text(`Generated ${new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}`, 14, y);
  y += 6;
  doc.setDrawColor(220, 225, 234);
  doc.line(14, y, W - 14, y);
  y += 6;

  // ── Original image ─────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...BLACK);
  doc.text("Original Photo", 14, y);
  y += 4;
  try {
    const b64 = await urlToBase64(input.originalImageSrc);
    const imgProps = doc.getImageProperties(b64);
    const maxW = W - 28;
    const imgH = Math.min((imgProps.height / imgProps.width) * maxW, 70);
    doc.addImage(b64, "JPEG", 14, y, maxW, imgH);
    y += imgH + 6;
  } catch {
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text("(Image could not be embedded)", 14, y + 4);
    y += 12;
  }

  // ── Area table ─────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...BLACK);
  doc.text("Area Estimates", 14, y);
  y += 5;
  y = drawTable(
    doc,
    y,
    ["Region", "Width (ft)", "Height (ft)", "Area (sqft)", "Length (ft)"],
    [50, 30, 30, 30, 30],
    input.areas.results.map((a) => [
      a.kind,
      String(a.widthFt),
      String(a.heightFt),
      a.areaSqft != null ? String(a.areaSqft) : "—",
      a.lengthFt != null ? String(a.lengthFt) : "—",
    ])
  );
  y += 4;

  // ── Selected shades ──────────────────────────────────────────────────────────
  const colored = input.regions.filter((r) => r.color);
  if (colored.length > 0) {
    if (y > 250) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...BLACK);
    doc.text("Selected Shades", 14, y);
    y += 6;
    for (const r of colored) {
      const hex = r.color!.hex;
      const rgb = hexToRgb(hex);
      if (rgb) {
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.setDrawColor(200, 205, 214);
        doc.rect(14, y - 3.5, 5, 5, "FD");
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...BLACK);
      doc.text(`${r.kind.replace("_", " ")}: ${colorLabel(r.color!)} (${hex})`, 22, y);
      y += 6;
    }
    y += 2;
  }

  // ── Variants ───────────────────────────────────────────────────────────────
  for (const variant of input.variants) {
    if (y > 240) { doc.addPage(); y = 18; }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...ACCENT);
    doc.text(`Design Variant: ${variant.name}`, 14, y);
    y += 5;

    // Redesign images
    if (variant.images.length > 0) {
      let imgX = 14;
      const maxImgW = (W - 28 - 4 * (variant.images.length - 1)) / Math.min(variant.images.length, 2);
      for (let i = 0; i < Math.min(variant.images.length, 2); i++) {
        try {
          const imgH = Math.min(maxImgW * 0.6, 55);
          doc.addImage(`data:image/png;base64,${variant.images[i]}`, "PNG", imgX, y, maxImgW, imgH);
          imgX += maxImgW + 4;
        } catch { /* skip */ }
      }
      y += Math.min(maxImgW * 0.6, 55) + 6;
    }

    if (variant.cost) {
      y = drawTable(
        doc,
        y,
        ["Material", "Qty", "Unit", "Material Cost", "Labor Cost", "Total"],
        [42, 16, 20, 32, 32, 32],
        variant.cost.lines.map((l) => [
          l.materialName,
          String(l.unitsRequired),
          l.unitLabel,
          fmtInr(l.materialCost),
          fmtInr(l.laborCost),
          fmtInr(l.totalCost),
        ]),
        {
          label: "Grand Total",
          values: [
            fmtInr(variant.cost.materialTotal),
            fmtInr(variant.cost.laborTotal),
            fmtInr(variant.cost.grandTotal),
          ],
        }
      );
    }
    y += 6;
  }

  doc.save("renovation-report.pdf");
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function drawTable(
  doc: jsPDF,
  startY: number,
  headers: string[],
  colWidths: number[],
  rows: string[][],
  totals?: { label: string; values: string[] }
): number {
  const ROW_H = 7;
  const HEAD_H = 8;
  const PAD = 2;
  let y = startY;
  const x0 = 14;

  // Header row
  doc.setFillColor(247, 249, 252);
  doc.rect(x0, y, colWidths.reduce((a, b) => a + b, 0), HEAD_H, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  let cx = x0;
  for (let i = 0; i < headers.length; i++) {
    doc.text(headers[i].toUpperCase(), cx + PAD, y + HEAD_H - PAD);
    cx += colWidths[i];
  }
  y += HEAD_H;

  // Data rows
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...BLACK);
  for (const row of rows) {
    cx = x0;
    doc.setDrawColor(226, 229, 234);
    doc.line(x0, y, x0 + colWidths.reduce((a, b) => a + b, 0), y);
    for (let i = 0; i < row.length; i++) {
      doc.text(String(row[i]), cx + PAD, y + ROW_H - PAD);
      cx += colWidths[i];
    }
    y += ROW_H;
  }

  // Totals row
  if (totals) {
    doc.setFillColor(247, 249, 252);
    const totalW = colWidths.reduce((a, b) => a + b, 0);
    doc.rect(x0, y, totalW, ROW_H, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(totals.label, x0 + PAD, y + ROW_H - PAD);
    cx = x0 + colWidths.slice(0, headers.length - totals.values.length).reduce((a, b) => a + b, 0);
    for (const v of totals.values) {
      doc.text(v, cx + PAD, y + ROW_H - PAD);
      cx += colWidths[headers.length - totals.values.length + totals.values.indexOf(v)];
    }
    y += ROW_H;
  }

  return y;
}

async function urlToBase64(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const res = await fetch(src);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
