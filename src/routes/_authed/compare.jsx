import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill, { STUDY_STATUS } from "@/components/common/StatusPill";
import AiDisclaimer from "@/components/common/AiDisclaimer";
import XrayRasterView from "@/components/viewer/XrayRasterView";
import ScoreComparisonTable from "@/components/comparison/ScoreComparisonTable";
import ComparisonTimeline from "@/components/comparison/ComparisonTimeline";
import ManualMeasurementsCard from "@/components/comparison/ManualMeasurementsCard";
import useRecords from "@/hooks/useRecords";
import { previewComparison, saveComparison, createComparisonReport } from "@/lib/server-fns";
import { datasetLabelText, examShortLabel, isDatasetSample, studyOrderKey } from "@/lib/nih-dataset";

export const Route = createFileRoute("/_authed/compare")({
  validateSearch: (search) => ({ patientId: typeof search.patientId === "string" ? search.patientId : undefined }),
  head: () => ({ meta: [{ title: "Chest X-ray comparison · RadLens AI" }] }),
  component: ComparePage,
});

function ComparePage() {
  const { patientId } = Route.useSearch();
  const navigate = useNavigate();
  const previewFn = useServerFn(previewComparison);
  const saveFn = useServerFn(saveComparison);
  const reportFn = useServerFn(createComparisonReport);

  const [priorId, setPriorId] = useState("");
  const [currentId, setCurrentId] = useState("");
  const [preview, setPreview] = useState({ loading: true, data: null });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const { data, loading, reload } = useRecords(async () => {
    const patients = await base44.entities.Patient.list("-created_date");
    const activeId = patientId || patients[0]?.id;
    if (!activeId) return { patients, activeId: null, studies: [], runs: [], comparisons: [], reports: [] };
    const [studies, runs, comparisons, reports] = await Promise.all([
      base44.entities.ImagingStudy.filter({ patient_id: activeId }),
      base44.entities.AnalysisRun.filter({ patient_id: activeId }),
      base44.entities.Comparison.filter({ patient_id: activeId }),
      base44.entities.Report.filter({ patient_id: activeId }),
    ]);
    return { patients, activeId, studies, runs, comparisons, reports };
  }, [patientId]);

  const patients = data?.patients || [];
  const xrayStudies = (data?.studies || [])
    .filter((study) => study.modality === "X-ray")
    .sort((a, b) => studyOrderKey(a).localeCompare(studyOrderKey(b)));
  const runs = data?.runs || [];
  const comparisons = data?.comparisons || [];
  const reports = data?.reports || [];

  const runByStudy = {};
  for (const run of runs) {
    const current = runByStudy[run.study_id];
    if (!current || String(run.created_date || "") > String(current.created_date || "")) runByStudy[run.study_id] = run;
  }

  // Default to the two most recent analysed examinations for this patient.
  // Only on first load — a refresh must not drop the pair the user selected.
  useEffect(() => {
    if (!data) return;
    const ids = new Set(xrayStudies.map((study) => study.id));
    if (currentId && priorId && ids.has(currentId) && ids.has(priorId)) return;
    const analysed = xrayStudies.filter((study) => study.status === "analyzed");
    const current = analysed[analysed.length - 1] || xrayStudies[xrayStudies.length - 1] || null;
    const prior = analysed.filter((study) => study.id !== current?.id).pop()
      || xrayStudies.filter((study) => study.id !== current?.id).pop()
      || null;
    setCurrentId(current?.id || "");
    setPriorId(prior?.id || "");
  }, [data, xrayStudies.length, currentId, priorId]);

  useEffect(() => {
    if (!priorId || !currentId) {
      setPreview({ loading: false, data: { ok: false, error: "Select both a prior and a current chest X-ray study." } });
      return undefined;
    }
    let alive = true;
    setPreview({ loading: true, data: null });
    previewFn({ data: { priorId, currentId } })
      .then((result) => { if (alive) setPreview({ loading: false, data: result }); })
      .catch((err) => { if (alive) setPreview({ loading: false, data: { ok: false, error: err?.message || "Comparison could not be prepared." } }); });
    return () => { alive = false; };
  }, [priorId, currentId]);

  const prior = xrayStudies.find((study) => study.id === priorId) || null;
  const current = xrayStudies.find((study) => study.id === currentId) || null;
  const stored = comparisons.find((entry) => entry.prior_study_id === priorId && entry.current_study_id === currentId) || null;
  const report = stored ? reports.find((entry) => entry.comparison_id === stored.id || entry.id === stored.report_id) : null;

  const previewData = preview.data;
  const rows = previewData?.rows || [];

  const save = async () => {
    setBusy("save");
    setError("");
    setMessage("");
    try {
      const result = await saveFn({ data: { priorId, currentId } });
      if (!result?.ok) { setError(result?.error || "The comparison could not be saved."); return; }
      setMessage("Comparison stored and linked to both studies.");
      reload();
    } catch (err) {
      setError(err?.message || "The comparison could not be saved.");
    } finally {
      setBusy("");
    }
  };

  const generate = async () => {
    if (!stored) return;
    setBusy("report");
    setError("");
    setMessage("");
    try {
      const result = await reportFn({ data: { comparisonId: stored.id } });
      if (!result?.ok) { setError(result?.error || "The comparison report could not be generated."); return; }
      setMessage("Preliminary comparison report generated.");
      reload();
    } catch (err) {
      setError(err?.message || "The comparison report could not be generated.");
    } finally {
      setBusy("");
    }
  };

  // Keeping the workspace mounted during a refresh stops the image panels from
  // unmounting (and re-signing the same stored images) on every save.
  if (loading && !data) {
    return <div className="ol-page"><p style={{ padding: "30px 0", color: "var(--as1-text-2)" }}>Loading comparison workspace…</p></div>;
  }

  return (
    <div className="ol-page ol-page--wide">
      <PageHeader
        eyebrow="Chest X-ray workflow"
        title="Comparison workspace"
        sub="Two chest X-ray examinations read by the same model, with stored class scores side by side. Priorities are X-ray only; CT and MRI keep their configuration but are paused."
        actions={
          <select
            className="ol-field"
            style={{ maxWidth: 260 }}
            value={data?.activeId || ""}
            onChange={(e) => navigate({ to: "/compare", search: { patientId: e.target.value } })}
            aria-label="Select patient"
          >
            {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.deidentified_id}</option>)}
          </select>
        }
      />

      <AiDisclaimer />

      {xrayStudies.length < 2 ? (
        <div className="ol-card" style={{ marginTop: 16, padding: "18px 20px" }}>
          <p style={{ fontSize: 13, color: "var(--as1-text)" }}>Two chest X-ray studies are needed to compare this patient.</p>
          <p style={{ fontSize: 12, color: "var(--as1-text-2)", marginTop: 6, lineHeight: 1.6 }}>
            {xrayStudies.length === 0
              ? "No chest X-ray study is stored for this patient yet."
              : "Only one chest X-ray study is stored for this patient."}{" "}
            Upload and analyse a second examination — comparisons use saved model results only.
          </p>
          <button
            type="button"
            className="ol-btn ol-btn--accent"
            style={{ marginTop: 12 }}
            onClick={() => navigate({ to: "/studies", search: { upload: "1" } })}
          >
            Upload a chest X-ray
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2" style={{ marginTop: 14 }}>
            {[{ key: "prior", label: "PRIOR", study: prior }, { key: "current", label: "CURRENT", study: current }].map((side) => {
              const status = STUDY_STATUS[side.study?.status] || STUDY_STATUS.uploaded;
              return (
                <div key={side.key} className="ol-card" style={{ overflow: "hidden" }}>
                  <div className="ol-card-head" style={{ flexWrap: "wrap", gap: 8 }}>
                    <p className="ol-h2">{side.label}</p>
                    {side.study && <StatusPill tone={status.tone} dot={status.dot}>{status.label}</StatusPill>}
                    {isDatasetSample(side.study) && <StatusPill tone="icy">NIH sample</StatusPill>}
                  </div>
                  <div style={{ minHeight: 250 }}>
                    {side.study?.file_uri ? (
                      <XrayRasterView study={side.study} tag={side.label} />
                    ) : (
                      <div className="grid place-content-center p-6 text-center" style={{ background: "#02050a", minHeight: 250 }}>
                        <p className="ol-mono" style={{ fontSize: 10.5, letterSpacing: "0.1em", color: "var(--as1-warn)" }}>NO STORED IMAGE</p>
                        <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 8, maxWidth: 260, lineHeight: 1.55 }}>
                          This examination has no stored pixel data. Its saved model scores are still compared below.
                        </p>
                      </div>
                    )}
                  </div>
                  <div style={{ padding: "10px 14px" }}>
                    <label className="ol-label" htmlFor={`${side.key}-select`}>{side.key === "prior" ? "Prior study" : "Current study"}</label>
                    <select
                      id={`${side.key}-select`}
                      className="ol-field"
                      value={side.study?.id || ""}
                      onChange={(e) => (side.key === "prior" ? setPriorId(e.target.value) : setCurrentId(e.target.value))}
                    >
                      {xrayStudies.map((study) => (
                        <option key={study.id} value={study.id}>
                          {examShortLabel(study)} · {study.status === "analyzed" ? "analysed" : study.status} · {study.accession || study.id.slice(-6)}
                        </option>
                      ))}
                    </select>
                    <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)", marginTop: 6 }}>
                      {side.study?.technique || "chest radiograph"}
                    </p>
                    {isDatasetSample(side.study) && (
                      <p style={{ fontSize: 10.5, color: "var(--as1-warn)", marginTop: 5, lineHeight: 1.5 }}>
                        Dataset labels (not AI): {datasetLabelText(side.study)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="ol-card" style={{ marginTop: 14 }}>
            <div className="ol-card-head" style={{ flexWrap: "wrap", gap: 8 }}>
              <p className="ol-h2">Model score comparison</p>
              {previewData?.ok && (
                <StatusPill tone={previewData.compatibility?.same_version ? "live" : "warn"}>
                  {previewData.compatibility?.same_version ? "same model & version" : "same model, versions differ"}
                </StatusPill>
              )}
            </div>
            <div className="ol-card-body">
              {preview.loading ? (
                <ScoreComparisonTable loading />
              ) : previewData?.ok ? (
                <>
                  <ScoreComparisonTable rows={rows} />
                  <p style={{ fontSize: 11, color: "var(--as1-text-muted)", marginTop: 10, lineHeight: 1.55 }}>
                    {previewData.compatibility?.note} Class probabilities are model predictions, not confirmed diagnoses, and
                    this task reports no localisation or measurement.
                  </p>
                </>
              ) : (
                <p role="alert" style={{ fontSize: 12.5, color: "var(--as1-warn)", lineHeight: 1.6 }}>
                  {previewData?.error || "These studies cannot be compared."}
                </p>
              )}

              {(error || message) && (
                <p
                  role={error ? "alert" : "status"}
                  style={{ fontSize: 12, marginTop: 12, lineHeight: 1.5, color: error ? "var(--as1-danger)" : "var(--as1-icy)" }}
                >
                  {error || message}
                </p>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                <button type="button" className="ol-btn" disabled={!previewData?.ok || busy === "save"} onClick={save}>
                  {busy === "save" ? "Saving…" : stored ? "Refresh stored comparison" : "Save comparison record"}
                </button>
                <button
                  type="button"
                  className="ol-btn ol-btn--accent"
                  disabled={!stored || busy === "report"}
                  onClick={generate}
                  title={stored ? undefined : "Save the comparison record first"}
                >
                  {busy === "report" ? "Generating…" : report ? "Regenerate comparison report" : "Generate comparison report"}
                </button>
                {report && (
                  <button
                    type="button"
                    className="ol-btn"
                    onClick={() => navigate({ to: "/reports/$reportId", params: { reportId: report.id } })}
                  >
                    Open comparison report
                  </button>
                )}
              </div>
              <p style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 8, lineHeight: 1.5 }}>
                The report is built only from class scores recorded on both examinations plus any measurements you verified.
              </p>
            </div>
          </div>

          <div className="grid gap-3.5 lg:grid-cols-2" style={{ marginTop: 14 }}>
            <div className="ol-card">
              <div className="ol-card-head"><p className="ol-h2">Verified manual measurements</p></div>
              <div className="ol-card-body">
                {stored ? (
                  <ManualMeasurementsCard comparison={stored} onSaved={reload} />
                ) : (
                  <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
                    Save the comparison record first, then add any measurement you verified on the source images.
                    Localisation and segmentation models can populate this automatically later.
                  </p>
                )}
              </div>
            </div>

            <div className="ol-card">
              <div className="ol-card-head"><p className="ol-h2">Findings timeline</p></div>
              <div className="ol-card-body">
                <ComparisonTimeline
                  studies={xrayStudies}
                  runByStudy={runByStudy}
                  priorId={priorId}
                  currentId={currentId}
                  onSetPrior={setPriorId}
                  onSetCurrent={setCurrentId}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}