import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill, { STUDY_STATUS } from "@/components/common/StatusPill";
import UploadStudyDialog from "@/components/studies/UploadStudyDialog";
import RunAnalysisButton from "@/components/analysis/RunAnalysisButton";
import useRecords from "@/hooks/useRecords";
import { examDateLabel } from "@/lib/nih-dataset";

export const Route = createFileRoute("/_authed/studies/")({
  validateSearch: (search) => ({ upload: typeof search.upload === "string" ? search.upload : undefined }),
  head: () => ({ meta: [{ title: "Imaging Studies · RadLens AI" }] }),
  component: StudiesPage,
});

function StudiesPage() {
  const { upload } = Route.useSearch();
  const navigate = useNavigate();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [filter, setFilter] = useState("all");

  useEffect(() => { if (upload === "1") setUploadOpen(true); }, [upload]);

  const { data, loading, reload } = useRecords(async () => {
    const [studies, patients] = await Promise.all([
      base44.entities.ImagingStudy.list("-study_date"),
      base44.entities.Patient.list("-created_date"),
    ]);
    return { studies, patients };
  }, []);

  const studies = data?.studies || [];
  const patients = data?.patients || [];
  const shown =
    filter === "all"
      ? studies
      : filter === "xray"
        ? studies.filter((s) => s.modality === "X-ray")
        : studies.filter((s) => s.status === filter);

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Imaging registry"
        title="Imaging studies"
        sub="Chest X-ray reporting is the active workflow — CT and MRI keep their configuration but are paused. Images stay in private storage; JPEG and PNG studies open in the viewer."
        actions={<button type="button" className="ol-btn ol-btn--accent" onClick={() => setUploadOpen(true)}>Upload DICOM</button>}
      />

      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[
          ["all", "All"],
          ["xray", "Chest X-ray"],
          ["uploaded", "Uploaded"],
          ["processing", "Processing"],
          ["analyzed", "AI analysed"],
          ["failed", "Failed"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="ol-btn ol-btn--sm"
            onClick={() => setFilter(value)}
            style={filter === value ? { color: "var(--as1-accent)", borderColor: "rgba(0,229,255,0.45)" } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="ol-card">
        {loading && <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>Loading studies…</p>}
        {!loading && shown.length === 0 && (
          <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>No studies in this view.</p>
        )}
        {shown.map((s) => {
          const st = STUDY_STATUS[s.status] || STUDY_STATUS.uploaded;
          return (
            <div key={s.id} className="ol-row" style={{ gap: 12 }}>
              <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                <p className="ol-mono" style={{ fontSize: 12, color: "var(--as1-text)" }}>{s.deidentified_id || s.patient_id.slice(-6)}</p>
                <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 2 }}>
                  {examDateLabel(s)} · {s.modality} {s.body_part} · {s.slice_count || "?"} slices
                </p>
              </div>
              <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)", flex: "0 1 150px" }}>
                {s.source === "demo_reference"
                  ? "reference set"
                  : s.source === "nih_sample"
                    ? `NIH research sample${s.file_name ? ` · ${s.file_name}` : ""}`
                    : `uploaded${s.file_name ? ` · ${s.file_name}` : ""}`}
              </span>
              <StatusPill tone={st.tone} dot={st.dot}>{st.label}</StatusPill>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="ol-btn ol-btn--sm" onClick={() => navigate({ to: "/studies/$studyId", params: { studyId: s.id } })}>
                  Viewer
                </button>
                {s.status !== "analyzed" && (
                  <RunAnalysisButton studyId={s.id} size="sm" label="Analyse" onDone={() => reload()} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <UploadStudyDialog
        open={uploadOpen}
        onOpenChange={(o) => {
          setUploadOpen(o);
          if (!o) { reload(); navigate({ to: "/studies", search: {} }); }
        }}
        patients={patients}
        onCreated={() => reload()}
        onOpenStudy={(study) => { setUploadOpen(false); navigate({ to: "/studies/$studyId", params: { studyId: study.id } }); }}
      />
    </div>
  );
}