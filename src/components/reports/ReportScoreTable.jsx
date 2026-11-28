const fmt = (value) => (Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "—");
const signed = (value) => {
  if (!Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  return `${number > 0 ? "+" : ""}${number.toFixed(2)}`;
};

/** Numeric model output as stored, never re-typed from prose. */
export default function ReportScoreTable({ rows = [], comparison = false }) {
  if (!rows.length) return null;

  const headings = comparison ? ["Class", "Prior", "Current", "Δ score"] : ["Class", "Probability", "Uncertainty"];

  return (
    <section style={{ marginTop: 18 }}>
      <h3 className="ol-eyebrow" style={{ marginBottom: 8 }}>
        {comparison ? "Class probability comparison" : "Model class scores"}
      </h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, minWidth: 320 }}>
          <thead>
            <tr>
              {headings.map((heading) => (
                <th
                  key={heading}
                  className="ol-eyebrow"
                  style={{ textAlign: heading === "Class" ? "left" : "right", paddingBottom: 7, borderBottom: "1px solid var(--as1-hairline)", whiteSpace: "nowrap" }}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
                <td style={{ padding: "7px 8px 7px 0", color: "var(--as1-text)" }}>{row.label}</td>
                {comparison ? (
                  <>
                    <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text-2)" }}>{fmt(row.prior_score)}</td>
                    <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text)" }}>{fmt(row.current_score)}</td>
                    <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-icy)" }}>{signed(row.delta)}</td>
                  </>
                ) : (
                  <>
                    <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text)" }}>{fmt(row.current_score)}</td>
                    <td className="ol-mono" style={{ textAlign: "right", color: "var(--as1-text-2)" }}>
                      {Number.isFinite(Number(row.uncertainty)) ? Number(row.uncertainty).toFixed(2) : "—"}
                      {row.uncertain ? " · uncertain" : ""}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 9, lineHeight: 1.55 }}>
        {comparison
          ? "These are model classification scores from each examination and their arithmetic difference — not measurements, and not evidence of disease progression."
          : "Probabilities are model predictions, not confirmed diagnoses. This task reports no localisation, size, or volume."}
      </p>
    </section>
  );
}