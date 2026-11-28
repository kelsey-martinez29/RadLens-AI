import ReportScoreTable from "@/components/reports/ReportScoreTable";

function Section({ title, children }) {
  return (
    <section style={{ marginTop: 18 }}>
      <h3 className="ol-eyebrow" style={{ marginBottom: 7 }}>{title}</h3>
      <div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--as1-text)" }}>{children}</div>
    </section>
  );
}

/** Two-examination sections for a comparison report. */
export default function ComparisonReportSections({ report }) {
  const measurements = report.manual_measurements || [];

  return (
    <>
      <Section title="Examinations compared">
        <p style={{ margin: 0 }}>{report.comparison_text}</p>
      </Section>

      <Section title="Predictions, not diagnoses">
        <p style={{ margin: 0, color: "var(--as1-text-2)" }}>
          Every score below is a model prediction for a class label. None is a confirmed diagnosis, and a difference
          between two scores does not establish disease progression, regression, or tumour growth.
        </p>
      </Section>

      <ReportScoreTable rows={report.score_rows || []} comparison />

      {measurements.length > 0 && (
        <Section title="Verified manual measurements">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead>
              <tr>
                {["Measurement", "Value", "Verified by"].map((heading) => (
                  <th key={heading} className="ol-eyebrow" style={{ textAlign: "left", paddingBottom: 7, borderBottom: "1px solid var(--as1-hairline)" }}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {measurements.map((entry, index) => (
                <tr key={`${entry.label}-${index}`} style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
                  <td style={{ padding: "7px 8px 7px 0" }}>{entry.label}</td>
                  <td className="ol-mono">{Number(entry.value_mm).toFixed(1)} mm</td>
                  <td style={{ color: "var(--as1-text-2)" }}>{entry.entered_by || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
    </>
  );
}