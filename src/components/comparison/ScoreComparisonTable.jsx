const fmt = (value) => (Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "—");
const signed = (value) => {
  if (!Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  return `${number > 0 ? "+" : ""}${number.toFixed(2)}`;
};

/** Class-probability table for one study pair, built only from stored model output. */
export default function ScoreComparisonTable({ rows = [], loading = false, emptyMessage = "No class scores are available for this pair." }) {
  if (loading) {
    return <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", padding: "8px 0" }}>Comparing stored model output…</p>;
  }
  if (!rows.length) {
    return <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", padding: "8px 0", lineHeight: 1.6 }}>{emptyMessage}</p>;
  }

  const both = rows.filter((row) => row.reported_by_both).length;

  return (
    <div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 380 }}>
          <thead>
            <tr>
              {["Class", "Prior", "Current", "Δ score"].map((heading) => (
                <th
                  key={heading}
                  className="ol-eyebrow"
                  style={{ textAlign: heading === "Class" ? "left" : "right", paddingBottom: 8, borderBottom: "1px solid var(--as1-hairline)", whiteSpace: "nowrap" }}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
                <td style={{ padding: "8px 8px 8px 0", color: "var(--as1-text)" }}>
                  {row.label}
                  {row.current_uncertain && (
                    <span className="ol-mono" style={{ fontSize: 9, color: "var(--as1-warn)", marginLeft: 6, letterSpacing: "0.06em" }}>
                      UNCERTAIN
                    </span>
                  )}
                </td>
                <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text-2)" }}>{fmt(row.prior_score)}</td>
                <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text)" }}>{fmt(row.current_score)}</td>
                <td className="ol-mono" style={{ textAlign: "right", color: row.delta === null ? "var(--as1-text-muted)" : "var(--as1-icy)" }}>
                  {row.delta === null ? "—" : signed(row.delta)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 10, lineHeight: 1.55 }}>
        Δ is the arithmetic difference between the two model scores — it is not a measurement and not evidence of disease progression.
        {both > 0 ? ` ${both} of ${rows.length} classes recorded a score on both examinations.` : ""}
      </p>
    </div>
  );
}