import StatusPill from "@/components/common/StatusPill";

export default function ComparisonCard({ comparison, onOpen }) {
  const delta = comparison?.diameter_delta_pct;
  const rising = typeof delta === "number" && delta > 0;

  return (
    <div className="ol-card flex flex-col" style={{ minHeight: 0 }}>
      <div className="ol-card-head">
        <p className="ol-h2">Interval comparison</p>
        {comparison ? (
          <StatusPill tone={comparison.uncertain ? "warn" : "icy"}>
            {comparison.uncertain ? "Uncertain match" : "Matched"}
          </StatusPill>
        ) : (
          <StatusPill>No prior</StatusPill>
        )}
      </div>

      <div className="ol-card-body flex flex-1 flex-col justify-between gap-3">
        {comparison ? (
          <>
            <div className="flex items-end gap-2">
              <span className="ol-mono" style={{ fontSize: 28, lineHeight: 1, color: "var(--as1-text)", letterSpacing: "-0.04em" }}>
                {rising ? "+" : ""}{Number(delta).toFixed(1)}%
              </span>
              <span style={{ fontSize: 11.5, color: "var(--as1-text-2)", paddingBottom: 3 }}>
                diameter, {comparison.prior_date} → {comparison.current_date}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="ol-label" style={{ marginBottom: 3 }}>Prior</p>
                <p className="ol-mono" style={{ fontSize: 13, color: "var(--as1-text-2)" }}>
                  {Number(comparison.prior_diameter_mm).toFixed(1)} mm
                </p>
              </div>
              <div>
                <p className="ol-label" style={{ marginBottom: 3 }}>Current</p>
                <p className="ol-mono" style={{ fontSize: 13, color: "var(--as1-text)" }}>
                  {Number(comparison.current_diameter_mm).toFixed(1)} mm
                </p>
              </div>
              <div>
                <p className="ol-label" style={{ marginBottom: 3 }}>Volume</p>
                <p className="ol-mono" style={{ fontSize: 13, color: "var(--as1-text-2)" }}>
                  {typeof comparison.volume_delta_pct === "number"
                    ? `${comparison.volume_delta_pct > 0 ? "+" : ""}${comparison.volume_delta_pct.toFixed(0)}%`
                    : "—"}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span style={{ fontSize: 11, color: "var(--as1-text-muted)", lineHeight: 1.4 }}>
                {comparison.match_basis || "Reference annotation match"}
              </span>
              <button type="button" className="ol-btn ol-btn--sm" onClick={onOpen}>Compare</button>
            </div>
          </>
        ) : (
          <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
            No earlier study with a matched lesion. Comparison becomes available once a prior analysed scan exists.
          </p>
        )}
      </div>
    </div>
  );
}