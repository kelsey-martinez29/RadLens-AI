import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill, { PATIENT_STATUS, STUDY_STATUS } from "@/components/common/StatusPill";
import RunAnalysisButton from "@/components/analysis/RunAnalysisButton";
import TrendChart from "@/components/comparison/TrendChart";
import UploadStudyDialog from "@/components/studies/UploadStudyDialog";
import useRecords from "@/hooks/useRecords";
import { examShortLabel, studyOrderKey } from "@/lib/nih-dataset";

export const Route = createFileRoute("/_authed/patients/$patientId")({
  head: () => ({ meta: [{ title: "Patient · RadLens AI" }] }),
  component: PatientDetail,
});

function PatientDetail() {
  const { patientId } = Route.useParams();
  const navigate = useNavigate();
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data, loading, reload } = useRecords(async () => {
    const patient = await base44.entities.Patient.get(patientId);
    const [studies, lesions, reports, comparisons, patients] = await Promise.all([
      base44.entities.ImagingStudy.filter({ patient_id: patientId }),
      base44.entities.Lesion.filter({ patient_id: patientId }),
      base44.entities.Report.filter({ patient_id: patientId }),
      base44.entities.Comparison.filter({ patient_id: patientId }),
      base44.entities.Patient.list("-created_date"),
    ]);
    // Newest first; an imported dataset sample has no date, so its documented
    // scan order decides instead.
    studies.sort((a, b) => studyOrderKey(b).localeCompare(studyOrderKey(a)));
    return { patient, studies, lesions, reports, comparisons, patients };
  }, [patientId]);

  if (loading) return <div className="ol-page"><p style={{ padding: "30px 0", color: "var(--as1-text-2)" }}>Loading patient…</p></div>;
  if (!data?.patient) return <div className="ol-page"><p style={{ padding: "30px 0", color: "var(--as1-text-2)" }}>Patient not found.</p></div>;

  const { patient, studies, lesions, reports, comparisons, patients } = data;
  const st = PATIENT_STATUS[patient.status] || PATIENT_STATUS.archived;
  const latestComparison = comparisons.slice().sort((a, b) => (a.current_date < b.current_date ? 1 : -1))[0];
  const latestLesion = studies.length
    ? lesions.filter((l) => l.study_id === studies.find((s) => s.status === "analyzed")?.id)[0] || lesions[0]
    : null;
  const awaiting = reports.filter((r) => r.status === "awaiting_validation").length;

  const trend = lesions
    .map((l) => ({ date: studies.find((s) => s.id === l.study_id)?.study_date, diameter: Number(l.diameter_mm) }))
    .filter((p) => p.date)
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Patient record"
        title={patient.deidentified_id}
        sub={`${patient.diagnosis || "Under evaluation"} · stage ${patient.stage || "—"} · ${patient.age || "—"}y ${patient.sex || ""}`}
        actions={
          <>
            <StatusPill tone={st.tone} dot={st.tone === "live"}>{st.label}</StatusPill>
            {patient.dataset_name && <StatusPill tone="icy">{patient.dataset_name} sample</StatusPill>}
            <button type="button" className="ol-btn" onClick={() => setUploadOpen(true)}>Upload study</button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 22 }}>
        {[
          { label: "Studies", value: studies.length, note: `${studies.filter((s) => s.status === "analyzed").length} analysed` },
          { label: "Latest diameter", value: latestLesion ? `${Number(latestLesion.diameter_mm).toFixed(1)} mm` : "—", note: latestLesion?.location || "no measurements" },
          {
            label: "Interval change",
            value: latestComparison ? `${latestComparison.diameter_delta_pct > 0 ? "+" : ""}${Number(latestComparison.diameter_delta_pct).toFixed(1)}%` : "—",
            note: latestComparison ? `${latestComparison.prior_date} → ${latestComparison.current_date}` : "needs two analysed studies",
          },
          { label: "Reports awaiting validation", value: awaiting, note: `${reports.length} total` },
        ].map((k) => (
          <div key={k.label} className="ol-card" style={{ padding: "12px 14px" }}>
            <p className="ol-label" style={{ marginBottom: 6 }}>{k.label}</p>
            <p className="ol-mono" style={{ fontSize: 22, lineHeight: 1, color: "var(--as1-text)", letterSpacing: "-0.03em" }}>{k.value}</p>
            <p style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 5 }}>{k.note}</p>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <div className="ol-card">
          <div className="ol-card-head">
            <p className="ol-h2">Imaging history</p>
            <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)" }}>newest first</span>
          </div>
          {studies.length === 0 && <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>No studies recorded for this patient.</p>}
          {studies.map((s) => {
            const sst = STUDY_STATUS[s.status] || STUDY_STATUS.uploaded;
            const studyLesions = lesions.filter((l) => l.study_id === s.id);
            const studyReport = reports.find((r) => r.study_id === s.id);
            return (
              <div key={s.id} style={{ padding: "12px 14px", borderTop: "1px solid var(--as1-hairline)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <span className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text-2)", width: 74 }}>{examShortLabel(s)}</span>
                  <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                    <p style={{ fontSize: 12.5, color: "var(--as1-text)" }}>{s.modality} · {s.body_part}</p>
                    <p className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 2 }}>
                      {s.slice_count || "?"} slices · {s.source === "demo_reference" ? "reference set" : s.source === "nih_sample" ? "NIH research sample" : "uploaded"} · {s.accession || s.id.slice(-6)}
                    </p>
                  </div>
                  <StatusPill tone={sst.tone} dot={sst.dot}>{sst.label}</StatusPill>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/studies/$studyId", params: { studyId: s.id } })}>
                      Viewer
                    </button>
                    {s.status !== "analyzed" && s.status !== "processing" && (
                      <RunAnalysisButton studyId={s.id} size="sm" label="Analyse" onDone={() => reload()} />
                    )}
                    {studyReport && (
                      <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/reports/$reportId", params: { reportId: studyReport.id } })}>
                        Report
                      </button>
                    )}
                  </div>
                </div>
                {studyLesions.length > 0 && (
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8, paddingLeft: 84 }}>
                    {studyLesions.map((l) => (
                      <span key={l.id} className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-icy)" }}>
                        {l.location} · {Number(l.diameter_mm).toFixed(1)} mm · {Math.round(l.volume_mm3).toLocaleString("en-US")} mm³
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 16 }}>
          <div className="ol-card">
            <div className="ol-card-head"><p className="ol-h2">Lesion diameter trend</p></div>
            <div className="ol-card-body"><TrendChart points={trend} height={170} /></div>
          </div>

          <div className="ol-card">
            <div className="ol-card-head"><p className="ol-h2">Reports</p></div>
            {reports.length === 0 && <p style={{ padding: 14, fontSize: 12.5, color: "var(--as1-text-2)" }}>No reports yet.</p>}
            {reports.map((r) => (
              <Link key={r.id} to="/reports/$reportId" params={{ reportId: r.id }} className="ol-row" style={{ textDecoration: "none" }}>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: "block", fontSize: 12, color: "var(--as1-text)" }}>{r.title}</span>
                  <span className="ol-mono" style={{ display: "block", fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 2 }}>{r.exam_date}</span>
                </span>
                <StatusPill tone={r.status === "validated" ? "live" : "warn"}>
                  {r.status === "validated" ? "Validated" : "Awaiting review"}
                </StatusPill>
              </Link>
            ))}
          </div>

          {patient.notes && (
            <div className="ol-note">
              <span aria-hidden="true">✎</span>
              <span>{patient.notes}</span>
            </div>
          )}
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