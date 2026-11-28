import { Link, useNavigate } from "@tanstack/react-router";
import StatusPill from "@/components/common/StatusPill";

export default function PatientReportsGroup({ patient, reports }) {
  const navigate = useNavigate();
  const awaiting = reports.filter((r) => r.status !== "validated").length;

  return (
    <div className="ol-card">
      <div className="ol-card-head" style={{ alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p className="ol-mono" style={{ fontSize: 12.5, color: "var(--as1-text)", letterSpacing: "0.02em" }}>
            {patient?.deidentified_id || "Unassigned"}
          </p>
          <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 3 }}>
            {patient ? `${patient.diagnosis || "Under evaluation"} · stage ${patient.stage || "—"}` : "Reports without a linked patient"}
            {` · ${reports.length} ${reports.length === 1 ? "report" : "reports"}`}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {awaiting > 0 && <StatusPill tone="warn" dot>{awaiting} awaiting review</StatusPill>}
          {patient && (
            <button
              type="button"
              className="ol-btn ol-btn--sm"
              onClick={() => navigate({ to: "/patients/$patientId", params: { patientId: patient.id } })}
            >
              Open patient
            </button>
          )}
        </div>
      </div>

      {reports.map((r) => (
        <Link
          key={r.id}
          to="/reports/$reportId"
          params={{ reportId: r.id }}
          className="ol-row"
          style={{ alignItems: "flex-start", textDecoration: "none" }}
        >
          <span style={{ minWidth: 0, flex: "1 1 260px" }}>
            <span style={{ display: "block", fontSize: 12.5, color: "var(--as1-text)" }}>{r.title || r.study_identifier || "Report"}</span>
            <span className="ol-mono" style={{ display: "block", fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 2 }}>
              {r.exam_date || "—"} · {r.modality || "—"} · {r.model_version || "—"}
            </span>
            {r.impression && (
              <span style={{ display: "block", fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 4, lineHeight: 1.5 }}>
                {r.impression}
              </span>
            )}
          </span>
          <StatusPill tone={r.report_type === "comparison" ? "icy" : "muted"}>
            {r.report_type === "comparison" ? "Comparison" : "Study"}
          </StatusPill>
          <StatusPill tone={r.status === "validated" ? "live" : "warn"} dot={r.status === "awaiting_validation"}>
            {r.status === "validated" ? "Validated" : r.status === "draft" ? "Draft" : "Awaiting validation"}
          </StatusPill>
        </Link>
      ))}
    </div>
  );
}