import StatusPill from "@/components/common/StatusPill";

const pct = (value) => (value === null || value === undefined ? "—" : Number(value).toFixed(2));

// Shows the pipeline's real output: the model that answered, its findings or
// measurements, or the exact reason the run stopped.
export default function UploadResultCard({ study, run, record, lesions = [] }) {
  const failed = !run?.ok;
  const notConfigured = run?.status === "not_configured";
  const tone = run?.ok ? "live" : notConfigured ? "warn" : "danger";
  const heading = run?.ok ? "AI results ready" : notConfigured ? "Inference not configured" : "Analysis failed";
  const findings = record?.findings || [];

  return (
    <div data-testid="upload-result" style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <StatusPill tone={tone} dot={!run?.ok}>
          {heading}
        </StatusPill>
        <span className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text-2)" }}>
          {study?.deidentified_id || "—"} · {study?.modality} · {study?.study_date}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 12, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
        Study saved{study?.file_name ? ` · ${study.file_name}` : ""}.
        {run?.ok
          ? " The study was routed, the model answered, and a preliminary report is queued for validation."
          : " The study is on record; no report was produced for this run."}
      </p>

      {record?.model_name && (
        <p className="ol-mono" style={{ margin: 0, fontSize: 11, color: "var(--as1-text-muted)" }}>
          {record.model_name} {record.model_version} · {record.task}
          {record.uncertainty !== null && record.uncertainty !== undefined ? ` · uncertainty ${pct(record.uncertainty)}` : ""}
        </p>
      )}

      {findings.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <p className="ol-label" style={{ margin: 0 }}>Model output</p>
          {findings.map((f, index) => (
            <div
              key={`${f.label}-${index}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "7px 10px",
                border: "1px solid var(--as1-hairline)",
                borderRadius: 6,
                fontSize: 12,
              }}
            >
              <span style={{ color: "var(--as1-text)" }}>
                {f.label}
                {f.location ? ` · ${f.location}` : ""}
              </span>
              <span className="ol-mono" style={{ color: f.uncertain ? "var(--as1-warn)" : "var(--as1-accent)", whiteSpace: "nowrap" }}>
                p {pct(f.probability)}{f.uncertain ? " · uncertain" : ""}
              </span>
            </div>
          ))}
        </div>
      )}

      {lesions.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <p className="ol-label" style={{ margin: 0 }}>Measured findings</p>
          {lesions.map((l) => (
            <div
              key={l.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "7px 10px",
                border: "1px solid var(--as1-hairline)",
                borderRadius: 6,
                fontSize: 12,
              }}
            >
              <span style={{ color: "var(--as1-text)" }}>{l.location} · {l.label}</span>
              <span className="ol-mono" style={{ color: "var(--as1-accent)", whiteSpace: "nowrap" }}>
                {Number(l.diameter_mm).toFixed(1)} mm
              </span>
            </div>
          ))}
        </div>
      )}

      {run?.ok && findings.length === 0 && lesions.length === 0 && (
        <p style={{ margin: 0, fontSize: 12, color: "var(--as1-text-2)" }}>
          The model returned no finding above its reporting threshold.
        </p>
      )}

      {failed && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: "var(--as1-danger)", lineHeight: 1.6 }}>
          {run?.error || "The analysis step returned no response."}
        </p>
      )}
    </div>
  );
}