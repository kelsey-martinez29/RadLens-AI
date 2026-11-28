import StatusPill, { STUDY_STATUS } from "@/components/common/StatusPill";

const topFindings = (run, count = 3) =>
  (run?.findings || [])
    .filter((finding) => Number.isFinite(Number(finding.probability)))
    .slice()
    .sort((a, b) => Number(b.probability) - Number(a.probability))
    .slice(0, count);

/** Chronological record of a patient's chest X-ray examinations with their stored scores. */
export default function ComparisonTimeline({ studies = [], runByStudy = {}, priorId, currentId, onSetPrior, onSetCurrent }) {
  if (!studies.length) {
    return <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>No chest X-ray studies recorded for this patient.</p>;
  }

  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {studies.map((study, index) => {
        const run = runByStudy[study.id];
        const top = topFindings(run);
        const status = STUDY_STATUS[study.status] || STUDY_STATUS.uploaded;
        const isPrior = study.id === priorId;
        const isCurrent = study.id === currentId;

        return (
          <li key={study.id} style={{ display: "grid", gridTemplateColumns: "12px minmax(0, 1fr)", gap: 12 }}>
            <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 9,
                  marginTop: 6,
                  background: isCurrent ? "var(--as1-accent)" : isPrior ? "var(--as1-icy)" : "var(--as1-text-muted)",
                  opacity: isCurrent || isPrior ? 1 : 0.45,
                }}
              />
              {index < studies.length - 1 && (
                <span style={{ width: 1, flex: "1 1 auto", minHeight: 18, background: "var(--as1-hairline)" }} />
              )}
            </div>

            <div style={{ paddingBottom: 16, minWidth: 0 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <span className="ol-mono" style={{ fontSize: 11.5, color: "var(--as1-text)" }}>{study.study_date}</span>
                <StatusPill tone={status.tone} dot={status.dot}>{status.label}</StatusPill>
                {isPrior && <StatusPill tone="icy">Prior</StatusPill>}
                {isCurrent && <StatusPill tone="info">Current</StatusPill>}
              </div>

              <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)", marginTop: 4 }}>
                {run?.model_name ? `${run.model_name} ${run.model_version || ""}` : "No model result stored"}
              </p>

              {top.length > 0 ? (
                <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 5, lineHeight: 1.55 }}>
                  {top.map((finding) => `${finding.label} ${Number(finding.probability).toFixed(2)}`).join(" · ")}
                </p>
              ) : (
                <p style={{ fontSize: 11.5, color: "var(--as1-text-muted)", marginTop: 5 }}>
                  {run ? "Analysis stored no class scores." : "Run the analysis to record findings for this examination."}
                </p>
              )}

              <div style={{ display: "flex", gap: 6, marginTop: 7, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ol-btn ol-btn--sm"
                  disabled={isPrior}
                  onClick={() => onSetPrior?.(study.id)}
                  style={isPrior ? { opacity: 0.55 } : undefined}
                >
                  Use as prior
                </button>
                <button
                  type="button"
                  className="ol-btn ol-btn--sm"
                  disabled={isCurrent}
                  onClick={() => onSetCurrent?.(study.id)}
                  style={isCurrent ? { opacity: 0.55 } : undefined}
                >
                  Use as current
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}