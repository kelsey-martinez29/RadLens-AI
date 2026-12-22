import AiDisclaimer from "@/components/common/AiDisclaimer";
import StatusPill from "@/components/common/StatusPill";
import ReportScoreTable from "@/components/reports/ReportScoreTable";
import ComparisonReportSections from "@/components/reports/ComparisonReportSections";
import { isReferenceReport } from "@/lib/score-format";

function Section({ title, children }) {
  return (
    <section style={{ marginTop: 18 }}>
      <h3 className="ol-eyebrow" style={{ marginBottom: 7 }}>{title}</h3>
      <div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--as1-text)" }}>{children}</div>
    </section>
  );
}

export default function ReportDocument({ report, patient }) {
  if (!report) return null;

  const isComparison = report.report_type === "comparison";
  const status = report.status === "validated" ? "live" : report.status === "draft" ? "muted" : "warn";
  const statusLabel = report.status === "validated" ? "Validated" : report.status === "draft" ? "Draft" : "Awaiting clinical validation";

  return (
    <article>
      <AiDisclaimer />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 14 }}>
        <StatusPill tone={status} dot={report.status === "awaiting_validation"}>{statusLabel}</StatusPill>
        {isComparison && <StatusPill tone="icy">Comparison report</StatusPill>}
        <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)" }}>{report.model_version}</span>
      </div>

      <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginTop: 16 }}>
        <div className="ol-kv">
          <dt>{isComparison ? "Examinations compared" : "Study identifier"}</dt>
          <dd className="ol-mono">{report.study_identifier || "—"}</dd>
        </div>
        <div className="ol-kv">
          <dt>{isComparison ? "Current examination" : "Examination date"}</dt>
          <dd className="ol-mono">{report.exam_date || "—"}</dd>
        </div>
        <div className="ol-kv"><dt>Modality</dt><dd>{report.modality || "—"}</dd></div>
        <div className="ol-kv"><dt>Patient</dt><dd className="ol-mono">{patient?.deidentified_id || "—"}</dd></div>
      </dl>

      {isComparison ? (
        <ComparisonReportSections report={report} />
      ) : (
        <>
          {report.technique && <Section title="Technique">{report.technique}</Section>}

          <Section title={isReferenceReport(report) ? "Dataset reference labels" : "Model-supported findings"}>
            <p style={{ margin: "0 0 10px", fontSize: 11.5, color: "var(--as1-text-2)" }}>
              {isReferenceReport(report)
                ? "Public dataset annotations for this scan. No model ran, and no probability was assigned."
                : "Predictions, not confirmed diagnoses. Values are the model’s own output for this examination."}
            </p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {(report.findings || []).map((finding, index) => <li key={index} style={{ marginBottom: 6 }}>{finding}</li>)}
            </ul>
          </Section>

          {!isReferenceReport(report) && <ReportScoreTable rows={report.score_rows || []} />}

          <Section title="Comparison with previous imaging">
            {report.comparison_text || "No prior study available."}
          </Section>
        </>
      )}

      <Section title={isComparison ? "Comparison interpretation" : "Preliminary impression"}>
        <p style={{ margin: 0, fontWeight: 500 }}>{report.impression}</p>
      </Section>

      <Section title="Limitations and uncertainty">
        <p style={{ margin: 0, color: "var(--as1-text-2)" }}>{report.limitations}</p>
      </Section>

      {report.status === "validated" && (
        <Section title="Validation">
          <p style={{ margin: 0, color: "var(--as1-text-2)" }}>
            Reviewed by {report.reviewer || "—"}
            {report.validated_at ? ` on ${new Date(report.validated_at).toISOString().slice(0, 10)}` : ""}.
          </p>
        </Section>
      )}
    </article>
  );
}