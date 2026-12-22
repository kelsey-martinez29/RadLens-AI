import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { records } from "@/api/records";
import WorklistPane from "@/components/workbench/WorklistPane";
import ComparisonCard from "@/components/workbench/ComparisonCard";
import ReportPreviewCard from "@/components/workbench/ReportPreviewCard";
import ScanViewer from "@/components/viewer/ScanViewer";
import XrayRasterView from "@/components/viewer/XrayRasterView";
import { hasStoredRaster } from "@/lib/study-image";
import StatusPill from "@/components/common/StatusPill";
import RunAnalysisButton from "@/components/analysis/RunAnalysisButton";
import UploadStudyDialog from "@/components/studies/UploadStudyDialog";
import LoadSamplePatientsButton from "@/components/samples/LoadSamplePatientsButton";
import useRecords from "@/hooks/useRecords";
import { examDateLabel } from "@/lib/nih-dataset";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Overview · RadLens AI" }] }),
  component: Overview,
});

function Overview() {
  const navigate = useNavigate();
  const [patientId, setPatientId] = useState("");
  const [studyId, setStudyId] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data, loading, reload } = useRecords(async () => {
    const patients = await records.entities.Patient.list("-created_date");
    const pid = patientId || patients[0]?.id || "";
    const allStudies = await records.entities.ImagingStudy.list("-study_date");
    const mine = allStudies.filter((s) => s.patient_id === pid).sort((a, b) => (a.study_date < b.study_date ? 1 : -1));
    const sid = mine.some((s) => s.id === studyId) ? studyId : mine[0]?.id || "";
    const study = allStudies.find((s) => s.id === sid) || null;
    if (!study) return { patients, studies: allStudies, pid, study: null, lesions: [], comparison: null, report: null };
    const [lesions, comparisons, reports] = await Promise.all([
      records.entities.Lesion.filter({ study_id: sid }),
      records.entities.Comparison.filter({ current_study_id: sid }),
      records.entities.Report.filter({ study_id: sid }),
    ]);
    return { patients, studies: allStudies, pid, study, lesions, comparison: comparisons[0] || null, report: reports[0] || null };
  }, [patientId, studyId]);

  const patients = data?.patients || [];
  const studies = data?.studies || [];
  const study = data?.study;
  const lesion = data?.lesions?.[0] || null;

  if (!loading && patients.length === 0) {
    return (
      <div className="ol-page" style={{ paddingTop: 40 }}>
        <p className="ol-eyebrow">RadLens AI</p>
        <h1 className="ol-h1">No patient records yet</h1>
        <p className="ol-sub">Load the public NIH ChestX-ray14 samples, or upload a de-identified JPG or PNG.</p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 10, marginTop: 16 }}>
          <button type="button" className="ol-btn ol-btn--accent" onClick={() => setUploadOpen(true)}>
            Upload DICOM
          </button>
          <LoadSamplePatientsButton onDone={reload} />
        </div>
        <UploadStudyDialog open={uploadOpen} onOpenChange={setUploadOpen} patients={patients} onCreated={() => { setUploadOpen(false); reload(); }} />
      </div>
    );
  }

  return (
    <div className="ol-workbench">
      <aside style={{ borderRight: "1px solid var(--as1-hairline)", minHeight: 0, display: "flex", flexDirection: "column" }}>
        <WorklistPane
          patients={patients}
          studies={studies}
          activeStudyId={study?.id || ""}
          onSelectStudy={(s) => { setPatientId(s.patient_id); setStudyId(s.id); }}
          onUpload={() => setUploadOpen(true)}
        />
      </aside>

      <div style={{ display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", minHeight: 0, borderLeft: "1px solid var(--as1-hairline)", marginLeft: -1 }}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" style={{ padding: "10px 14px", borderBottom: "1px solid var(--as1-hairline)" }}>
          <div className="min-w-0">
            <p className="ol-mono" style={{ fontSize: 12.5, color: "var(--as1-text)", letterSpacing: "0.02em" }}>
              {study?.deidentified_id || "—"}
            </p>
            <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 2 }}>
              {study ? `${examDateLabel(study)} · ${study.modality} ${study.body_part} · ${study.slice_count || "?"} slices` : "Select a study from the imaging history"}
            </p>
          </div>
          <span className="flex-1" />
          {lesion?.is_reference && <StatusPill tone="icy">Reference annotations</StatusPill>}
          {study && <StatusPill tone={study.status === "analyzed" ? "info" : "muted"}>{study.status === "analyzed" ? "AI analysed" : study.status.replace(/_/g, " ")}</StatusPill>}
          {study && study.status !== "analyzed" && (
            <RunAnalysisButton studyId={study.id} size="sm" label="Run AI analysis" onDone={() => reload()} />
          )}
          {study && (
            <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/studies/$studyId", params: { studyId: study.id } })}>
              Open study
            </button>
          )}
          <LoadSamplePatientsButton className="ol-btn ol-btn--sm" onDone={reload} />
        </div>

        <div style={{ display: "grid", gridTemplateRows: "minmax(300px, 1fr) minmax(190px, 32%)", gap: 12, padding: 14, minHeight: 0 }}>
          <div className="ol-card flex flex-col overflow-hidden" style={{ minHeight: 0 }}>
            {study ? (
              hasStoredRaster(study) ? (
                <XrayRasterView study={study} tag={data?.comparison ? "FOLLOW-UP" : ""} />
              ) : (
                <ScanViewer study={study} lesion={lesion} comparisonLabel={data?.comparison ? "FOLLOW-UP" : ""} />
              )
            ) : (
              <div className="grid place-content-center p-8 text-center">
                <p style={{ fontSize: 12.5, color: "var(--as1-text-2)", maxWidth: 320, lineHeight: 1.6 }}>
                  {loading ? "Loading study…" : "This patient has no imaging studies yet."}
                </p>
              </div>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, minHeight: 0 }}>
            <ComparisonCard comparison={data?.comparison} onOpen={() => navigate({ to: "/compare", search: { patientId: data?.pid } })} />
            <ReportPreviewCard
              report={data?.report}
              onOpen={() => data?.report && navigate({ to: "/reports/$reportId", params: { reportId: data.report.id } })}
            />
          </div>
        </div>
      </div>

      <UploadStudyDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        patients={patients}
        onCreated={() => { setUploadOpen(false); reload(); }}
      />
    </div>
  );
}