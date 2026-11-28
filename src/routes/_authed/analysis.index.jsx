import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import PipelineStages from "@/components/analysis/PipelineStages";
import { getInferenceStatus } from "@/lib/server-fns";
import useRecords from "@/hooks/useRecords";

export const Route = createFileRoute("/_authed/analysis/")({
  head: () => ({ meta: [{ title: "AI Analysis · RadLens AI" }] }),
  component: AnalysisPage,
});

const RUN_TONE = {
  running: "info",
  completed: "live",
  review_required: "warn",
  not_configured: "muted",
  failed: "danger",
  queued: "muted",
};

function AnalysisPage() {
  const navigate = useNavigate();
  const { data, loading, reload } = useRecords(async () => {
    const [runs, studies, patients, inference] = await Promise.all([
      base44.entities.AnalysisRun.list("-created_date", 40),
      base44.entities.ImagingStudy.list("-study_date"),
      base44.entities.Patient.list("-created_date"),
      getInferenceStatus().catch(() => null),
    ]);
    return { runs, studies, patients, inference };
  }, []);

  const runs = data?.runs || [];
  const studies = data?.studies || [];
  const inference = data?.inference;
  const pending = studies.filter((s) => s.status === "uploaded");
  // Each scan type has its own endpoint, so one missing model never hides the others.
  const configuredLabels = (inference?.models || []).filter((m) => m.configured).map((m) => m.label);
  const missingLabels = (inference?.models || []).filter((m) => m.enabled && !m.configured).map((m) => m.label);

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Autonomous processing"
        title="AI analysis"
        sub="Every stage below is written by the backend pipeline as it runs. Nothing on this page simulates progress."
        actions={<button type="button" className="ol-btn" onClick={reload}>Refresh</button>}
      />

      <div
        className="ol-card"
        style={{
          padding: "14px 16px",
          marginBottom: 18,
          borderColor: inference?.configured ? "rgba(0,230,118,0.3)" : "rgba(255,176,32,0.3)",
          background: inference?.configured ? "rgba(0,230,118,0.04)" : "rgba(255,176,32,0.05)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <StatusPill tone={inference?.configured ? "live" : "warn"} dot>
            {inference?.configured ? "Inference service connected" : "AI Analysis Not Configured"}
          </StatusPill>
          <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", margin: 0, flex: "1 1 320px", lineHeight: 1.55 }}>
            {inference?.configured
              ? `Studies are routed by scan type: ${configuredLabels.join(" · ")}.${
                  missingLabels.length
                    ? ` ${missingLabels.map((label) => `${label} inference not configured`).join(" · ")} — those studies are stored and their analysis stops with that notice.`
                    : ""
                } Results store the model, task and uncertainty that produced them.`
              : "No medical imaging model is connected. Each scan type needs its own endpoint — chest X-ray and chest CT are configured independently, so one can run while the other reports “inference not configured”."}
          </p>
          <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/settings" })}>Integration settings</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <div className="ol-card">
          <div className="ol-card-head">
            <p className="ol-h2">Processing runs</p>
            <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)" }}>{runs.length} recorded</span>
          </div>
          {loading && <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>Loading runs…</p>}
          {!loading && runs.length === 0 && (
            <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>
              No analysis has run yet. Open a study and start the pipeline.
            </p>
          )}
          {runs.map((r) => {
            const study = studies.find((s) => s.id === r.study_id);
            const blocked = (r.stages || []).find((s) => s.status === "blocked");
            return (
              <div key={r.id} style={{ padding: "12px 14px", borderTop: "1px solid var(--as1-hairline)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                    <p className="ol-mono" style={{ fontSize: 12, color: "var(--as1-text)" }}>{r.deidentified_id || r.study_id.slice(-6)}</p>
                    <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 2 }}>
                      {study?.study_date || "—"} · {study?.modality || "—"} · {r.inference_mode.replace(/_/g, " ")}
                    </p>
                  </div>
                  <StatusPill tone={RUN_TONE[r.status] || "muted"} dot={r.status === "running"}>
                    {r.status.replace(/_/g, " ")}
                  </StatusPill>
                  <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/studies/$studyId", params: { studyId: r.study_id } })}>
                    Open study
                  </button>
                </div>
                {r.summary && <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 7, lineHeight: 1.5 }}>{r.summary}</p>}
                {blocked && (
                  <p style={{ fontSize: 11, color: "var(--as1-warn)", marginTop: 5, lineHeight: 1.5 }}>
                    {blocked.label}: {blocked.detail}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 16 }}>
          <div className="ol-card">
            <div className="ol-card-head"><p className="ol-h2">Awaiting analysis</p></div>
            {pending.length === 0 && <p style={{ padding: 14, fontSize: 12.5, color: "var(--as1-text-2)" }}>No unprocessed studies.</p>}
            {pending.map((s) => (
              <button key={s.id} type="button" className="ol-row" onClick={() => navigate({ to: "/studies/$studyId", params: { studyId: s.id } })}>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="ol-mono" style={{ display: "block", fontSize: 11.5, color: "var(--as1-text)" }}>{s.deidentified_id}</span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--as1-text-2)", marginTop: 2 }}>{s.study_date} · {s.modality}</span>
                </span>
                <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-accent)" }}>open →</span>
              </button>
            ))}
          </div>

          <div className="ol-card">
            <div className="ol-card-head"><p className="ol-h2">Latest run stages</p></div>
            <div className="ol-card-body">
              {runs[0] ? <PipelineStages stages={runs[0].stages || []} dense /> : (
                <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>No run recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}