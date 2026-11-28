import AiDisclaimer from "@/components/common/AiDisclaimer";
import StatusPill from "@/components/common/StatusPill";

export default function ReportPreviewCard({ report, onOpen }) {
  return (
    <div className="ol-card flex flex-col" style={{ minHeight: 0 }}>
      <div className="ol-card-head">
        <p className="ol-h2">Preliminary report</p>
        {report ? (
          <StatusPill tone={report.status === "validated" ? "live" : "warn"}>{report.status === "validated" ? "Validated" : "Awaiting validation"}</StatusPill>
        ) : (
          <StatusPill>Not generated</StatusPill>
        )}
      </div>

      <div className="ol-card-body ol-scroll flex flex-1 flex-col gap-3" style={{ minHeight: 0 }}>
        <AiDisclaimer />
        {report ? (
          <>
            <div>
              <p className="ol-label" style={{ marginBottom: 4 }}>Impression</p>
              <p style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--as1-text)" }}>{report.impression}</p>
            </div>
            <div>
              <p className="ol-label" style={{ marginBottom: 4 }}>Findings</p>
              <ul style={{ margin: 0, paddingLeft: 15, fontSize: 12, lineHeight: 1.65, color: "var(--as1-text-2)" }}>
                {(report.findings || []).slice(0, 3).map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)" }}>
                {report.model_version || "reference annotations"}
              </span>
              <button type="button" className="ol-btn ol-btn--sm" onClick={onOpen}>Open report</button>
            </div>
          </>
        ) : (
          <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
            A structured preliminary report is generated only after a completed analysis run with verified model output.
          </p>
        )}
      </div>
    </div>
  );
}