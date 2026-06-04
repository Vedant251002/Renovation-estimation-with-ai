// Cost breakdown table with editable material/labor rates (req 5.7).
import { useState } from "react";
import type { CostEstimate, RateOverride } from "../types";

interface Props {
  estimate: CostEstimate;
  /** Called whenever the user edits a rate; parent re-runs estimate. */
  onOverrideChange: (regionId: string, override: RateOverride) => void;
  overrides: Record<string, RateOverride>;
}

export function CostTable({ estimate, onOverrideChange, overrides }: Props) {
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: estimate.currency,
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <table>
      <thead>
        <tr>
          <th>Material</th>
          <th className="num">Qty</th>
          <th>Unit</th>
          <th className="num">Mat. Rate</th>
          <th className="num">Labor Rate</th>
          <th className="num">Material</th>
          <th className="num">Labor</th>
          <th className="num">Total</th>
        </tr>
      </thead>
      <tbody>
        {estimate.lines.map((l, i) => (
          <CostRow
            key={`${l.regionId}-${i}`}
            line={l}
            override={overrides[l.regionId] ?? {}}
            currency={estimate.currency}
            fmt={fmt}
            onOverrideChange={(ov) => onOverrideChange(l.regionId, ov)}
          />
        ))}
        <tr className="total-row">
          <td colSpan={5}>Grand Total</td>
          <td className="num">{fmt(estimate.materialTotal)}</td>
          <td className="num">{fmt(estimate.laborTotal)}</td>
          <td className="num">{fmt(estimate.grandTotal)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function CostRow({
  line,
  override,
  fmt,
  onOverrideChange,
}: {
  line: CostEstimate["lines"][number];
  override: RateOverride;
  currency: string;
  fmt: (n: number) => string;
  onOverrideChange: (ov: RateOverride) => void;
}) {
  // Local draft so the user can finish typing before triggering a re-estimate.
  const [matRate, setMatRate] = useState(
    override.materialRatePerUnit != null ? String(override.materialRatePerUnit) : ""
  );
  const [laborRate, setLaborRate] = useState(
    (override.laborRatePerSqft ?? override.laborRatePerFt) != null
      ? String(override.laborRatePerSqft ?? override.laborRatePerFt)
      : ""
  );

  function commitMat(raw: string) {
    const v = parseFloat(raw);
    onOverrideChange({ ...override, materialRatePerUnit: isNaN(v) ? undefined : v });
  }

  function commitLabor(raw: string) {
    const v = parseFloat(raw);
    // The backend will use the right field based on measure type; we send both
    // and the backend ignores whichever is irrelevant.
    onOverrideChange({
      ...override,
      laborRatePerSqft: isNaN(v) ? undefined : v,
      laborRatePerFt: isNaN(v) ? undefined : v,
    });
  }

  return (
    <tr>
      <td>{line.materialName}</td>
      <td className="num">{line.unitsRequired}</td>
      <td>{line.unitLabel}</td>
      <td className="num">
        <input
          className="rate-input"
          type="number"
          min={0}
          placeholder="default"
          value={matRate}
          onChange={(e) => setMatRate(e.target.value)}
          onBlur={() => commitMat(matRate)}
          title="Override material rate"
        />
      </td>
      <td className="num">
        <input
          className="rate-input"
          type="number"
          min={0}
          placeholder="default"
          value={laborRate}
          onChange={(e) => setLaborRate(e.target.value)}
          onBlur={() => commitLabor(laborRate)}
          title="Override labor rate"
        />
      </td>
      <td className="num">{fmt(line.materialCost)}</td>
      <td className="num">{fmt(line.laborCost)}</td>
      <td className="num">{fmt(line.totalCost)}</td>
    </tr>
  );
}
