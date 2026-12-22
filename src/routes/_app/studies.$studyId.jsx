import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { records } from "@/api/records";
import PageHeader from "@/components/common/PageHeader";
import StatusPill, { STUDY_STATUS } from "@/components/common/StatusPill";
import ScanViewer from "@/components/viewer/ScanViewer";
import XrayRasterView from "@/components/viewer/XrayRasterView";
import { hasStoredRaster } from "@/lib/study-image";
import PipelineStages from "@/components/analysis/PipelineStages";
import RunAnalysisButton from "@/components/analysis/RunAnalysisButton";
import AiDisclaimer from "@/components/common/AiDisclaimer";
import useRecords from "@/hooks/useRecords";
import { datasetLabelText, examDateLabel, isDatasetSample } from "@/lib/nih-dataset";
import PneumoniaLocalizationCard from "@/components/localization/PneumoniaLocalizationCard";

export const Route = createFileRoute("/_app/studies/$studyId")({
  head: () => ({ meta: [{ title: "Study viewer · RadLens AI" }] }),
  component: StudyDetail,
});

function StudyDetail() {
  const { studyId } = Route.useParams();
  const navigate = useNavigate();

  const { data, loading, reload } = useRecords(async () => {
    const study = await records.entities.ImagingStudy.get(studyId);
    const [patient, runs, lesions, reports, comparisons, localizations] = await Promise.all([
      records.entities.Patient.get(study.patient_id).catch(() => null),
      records.entities.AnalysisRun.filter({ study_id: studyId }),
      records.entities.Lesion.filter({ study_id: studyId }),
      records.entities.Report.filter({ study_id: studyId }),
      records.entities.Comparison.filter({ current_study_id: studyId }),
      records.entities.PneumoniaLocalization.filter({ study_id: studyId }),
    ]);
    runs.sort((a, b) => (a.created_date < b.created_date ? 1 : -1));
    localizations.sort((a, b) => (a.created_date < b.created_date ? 1 : -1));
    return {
      study, patient, run: runs[0] || null, lesions, report: reports[0] || null,
      comparison: comparisons[0] || null, localizations,
    };
  }, [studyId]);

  const [showOverlay, setShowOverlay] = useState(false);
  const [maskUrl, setMaskUrl] = useState("");

  const localizations = data?.localizations || [];
  const latestLocalization = localizations.find((entry) => entry.status === "completed") || localizations[0] || null;
  const maskFileUri = latestLocalization?.status === "completed" ? latestLocalization.mask_file_uri : null;

  useEffect(() => {
    setMaskUrl("");
    if (!maskFileUri) return undefined;
    let alive = true;
    records.integrations.Core.CreateFileSignedUrl({ file_uri: maskFileUri, expires_in: 900 })
      .then((result) => { if (alive) setMaskUrl(result?.signed_url || ""); })
      .catch(() => { if (alive) setMaskUrl(""); });
    return () => { alive = false; };
  }, [maskFileUri]);

  if (loading) return <div className="ol-page"><p style={{ padding: "30px 0", color: "var(--as1-text-2)" }}>Loading study…</p></div>;
  if (!data?.study) return <div className="ol-page"><p style={{ padding: "30px 0", color: "var(--as1-text-2)" }}>Study not found.</p></div>;

  const { study, patient, run, lesions, report, comparison } = data;
  const st = STUDY_STATUS[study.status] || STUDY_STATUS.uploaded;

  return (
    <div className="ol-page ol-page--wide">
      <PageHeader
        eyebrow="Imaging study"
        title={`${study.modality} ${study.body_part} · ${examDateLabel(study)}`}
        sub={`${patient?.deidentified_id || study.deidentified_id || "—"} · accession ${study.accession || "—"} · ${study.institution || "—"}`}
        actions={
          <>
            <StatusPill tone={st.tone} dot={st.dot}>{st.label}</StatusPill>
            {isDatasetSample(study) && <StatusPill tone="icy">{study.dataset_name || "NIH research sample"}</StatusPill>}
            {study.status !== "analyzed" && (
              <RunAnalysisButton studyId={study.id} onDone={() => reload()} />
            )}
            <button type="button" className="ol-btn" onClick={() => navigate({ to: "/compare", search: { patientId: study.patient_id } })}>
              Compare studies
            </button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <div className="ol-card flex flex-col overflow-hidden" style={{ minHeight: 460 }}>
          {hasStoredRaster(study) ? (
            <XrayRasterView
              study={study}
              tag={study.source === "demo_reference" ? "REFERENCE SET" : isDatasetSample(study) ? "NIH SAMPLE" : "UPLOADED"}
              overlayUrl={showOverlay ? maskUrl : ""}
            />
          ) : (
            <ScanViewer study={{ ...study, id: study.id }} lesion={lesions[0]} comparisonLabel={study.source === "demo_reference" ? "REFERENCE SET" : "UPLOADED"} />
          )}
        </div>

        <div style={{ display: "grid", gap: 16 }}>
          <div className="ol-card">
            <div className="ol-card-head">
              <p className="ol-h2">Autonomous pipeline</p>
              {run && (
                <StatusPill tone={run.status === "review_required" ? "warn" : run.status === "failed" ? "danger" : run.status === "not_configured" ? "muted" : "info"}>
                  {run.status.replace(/_/g, " ")}
                </StatusPill>
              )}
            </div>
            <div className="ol-card-body">
              {run ? (
                <>
                  <PipelineStages stages={run.stages || []} />
                  {run.error && (
                    <p style={{ marginTop: 12, fontSize: 11.5, color: "var(--as1-warn)", lineHeight: 1.5 }}>{run.error}</p>
                  )}
                  <p className="ol-mono" style={{ marginTop: 12, fontSize: 10, color: "var(--as1-text-muted)" }}>
                    mode {run.inference_mode} · {run.model_name} {run.model_version}
                  </p>
                  {run.status !== "running" && (
                    <button type="button" className="ol-btn ol-btn--sm" style={{ marginTop: 10 }} onClick={() => reload()}>
                      Refresh status
                    </button>
                  )}
                </>
              ) : (
                <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
                  No analysis run yet. Starting a run validates the study, identifies the modality, calls the configured
                  inference service (or loads the bundled reference annotations), records measurements and drafts a report.
                </p>
              )}
            </div>
          </div>

          <div className="ol-card">
            <div className="ol-card-head"><p className="ol-h2">Recorded findings</p></div>
            <div className="ol-card-body">
              {lesions.length === 0 && <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>No findings recorded for this study.</p>}
              {lesions.map((l) => (
                <div key={l.id} style={{ paddingBottom: 10, marginBottom: 10, borderBottom: "1px solid var(--as1-hairline)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <p style={{ fontSize: 12.5, color: "var(--as1-text)" }}>{l.location} · {l.label}</p>
                    <StatusPill tone={l.is_reference ? "warn" : "info"}>{l.is_reference ? "reference" : "model"}</StatusPill>
                  </div>
                  <p className="ol-mono" style={{ fontSize: 11.5, color: "var(--as1-icy)", marginTop: 4 }}>
                    {Number(l.diameter_mm).toFixed(1)} mm · {Math.round(l.volume_mm3).toLocaleString("en-US")} mm³
                    {l.confidence !== null && l.confidence !== undefined ? ` · conf ${Number(l.confidence).toFixed(2)}` : ""}
                  </p>
                  <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)", marginTop: 3 }}>{l.model_version}</p>
                </div>
              ))}
              {lesions.some((l) => l.is_reference) && (
                <p style={{ fontSize: 11, color: "var(--as1-warn)", lineHeight: 1.5 }}>
                  Reference annotations, not model output. No inference model processed this study.
                </p>
              )}
            </div>
          </div>

          {study.modality === "X-ray" && (
            <PneumoniaLocalizationCard
              study={study}
              localization={latestLocalization}
              showOverlay={showOverlay}
              onToggleOverlay={setShowOverlay}
              overlayReady={Boolean(maskUrl)}
              onFinished={(record) => {
                reload();
                if (record?.status === "completed" && Number(record?.highlighted_fraction) > 0) setShowOverlay(true);
              }}
            />
          )}

          {isDatasetSample(study) && (
            <div className="ol-card">
              <div className="ol-card-head"><p className="ol-h2">Dataset reference labels</p></div>
              <div className="ol-card-body">
                <p style={{ fontSize: 12.5, color: "var(--as1-text)" }}>{datasetLabelText(study)}</p>
                <p style={{ fontSize: 11, color: "var(--as1-text-muted)", marginTop: 8, lineHeight: 1.55 }}>
                  Published with {study.dataset_name || "the source dataset"} as its own annotation. These are dataset labels,
                  not AI output — the model&rsquo;s predictions are listed separately in the analysis and report panels.
                </p>
                <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)", marginTop: 8 }}>
                  patient_id {study.dataset_patient_id} · scan_id {study.dataset_sequence}
                </p>
              </div>
            </div>
          )}

          {comparison && (
            <div className="ol-card">
              <div className="ol-card-head">
                <p className="ol-h2">Interval comparison</p>
                <StatusPill tone={comparison.uncertain ? "warn" : "icy"}>{comparison.uncertain ? "uncertain match" : "matched"}</StatusPill>
              </div>
              <div className="ol-card-body">
                <p className="ol-mono" style={{ fontSize: 24, lineHeight: 1, color: "var(--as1-text)", letterSpacing: "-0.03em" }}>
                  {comparison.diameter_delta_pct > 0 ? "+" : ""}{Number(comparison.diameter_delta_pct).toFixed(1)}%
                </p>
                <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 6 }}>
                  {Number(comparison.prior_diameter_mm).toFixed(1)} mm → {Number(comparison.current_diameter_mm).toFixed(1)} mm
                  {" · "}{comparison.prior_date} → {comparison.current_date}
                </p>
                <p style={{ fontSize: 11, color: "var(--as1-text-muted)", marginTop: 6 }}>{comparison.match_basis}</p>
              </div>
            </div>
          )}

          {report && (
            <div className="ol-card">
              <div className="ol-card-head"><p className="ol-h2">Preliminary report</p></div>
              <div className="ol-card-body" style={{ display: "grid", gap: 10 }}>
                <AiDisclaimer />
                <p style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--as1-text)" }}>{report.impression}</p>
                <Link to="/reports/$reportId" params={{ reportId: report.id }} className="ol-btn ol-btn--sm" style={{ textDecoration: "none", alignSelf: "flex-start" }}>
                  Open report
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}