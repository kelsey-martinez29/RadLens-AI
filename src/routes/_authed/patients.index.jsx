import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill, { PATIENT_STATUS } from "@/components/common/StatusPill";
import UploadStudyDialog from "@/components/studies/UploadStudyDialog";
import useRecords from "@/hooks/useRecords";

export const Route = createFileRoute("/_authed/patients/")({
  validateSearch: (search) => ({ q: typeof search.q === "string" ? search.q : undefined }),
  head: () => ({ meta: [{ title: "Patients · RadLens AI" }] }),
  component: PatientsPage,
});

function PatientsPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const [term, setTerm] = useState(q || "");
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data, loading, reload } = useRecords(async () => {
    const [patients, studies] = await Promise.all([
      base44.entities.Patient.list("-created_date"),
      base44.entities.ImagingStudy.list("-study_date"),
    ]);
    return { patients, studies };
  }, []);

  const patients = data?.patients || [];
  const studies = data?.studies || [];
  const needle = term.trim().toLowerCase();
  const filtered = patients.filter((p) =>
    !needle ||
    p.deidentified_id?.toLowerCase().includes(needle) ||
    p.diagnosis?.toLowerCase().includes(needle),
  );

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Patient registry"
        title="Patients"
        sub="De-identified chest-imaging records. NIH research samples come from the public ChestX-ray14 release. Uploads stay in private storage."
        actions={<button type="button" className="ol-btn ol-btn--accent" onClick={() => setUploadOpen(true)}>Upload DICOM</button>}
      />

      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <input
          className="ol-field"
          style={{ maxWidth: 340 }}
          placeholder="Search de-identified ID or diagnosis…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Search patients"
        />
        <span className="ol-mono" style={{ alignSelf: "center", fontSize: 11, color: "var(--as1-text-muted)" }}>
          {filtered.length} of {patients.length} records
        </span>
      </div>

      <div className="ol-card">
        {loading && <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>Loading patient records…</p>}
        {!loading && filtered.length === 0 && (
          <p style={{ padding: 16, fontSize: 12.5, color: "var(--as1-text-2)" }}>No records match that search.</p>
        )}
        {filtered.map((p) => {
          const st = PATIENT_STATUS[p.status] || PATIENT_STATUS.archived;
          const history = studies.filter((s) => s.patient_id === p.id);
          const latest = history[0];
          return (
            <div key={p.id} className="ol-row" style={{ alignItems: "flex-start", gap: 14 }}>
              <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                <Link
                  to="/patients/$patientId"
                  params={{ patientId: p.id }}
                  className="ol-mono"
                  style={{ fontSize: 12.5, color: "var(--as1-text)", textDecoration: "none", letterSpacing: "0.02em" }}
                >
                  {p.deidentified_id}
                </Link>
                <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 3 }}>
                  {p.diagnosis || "—"} · stage {p.stage || "—"} · {p.age || "—"}y {p.sex || ""}
                </p>
              </div>
              <div style={{ flex: "0 1 190px", fontSize: 11.5, color: "var(--as1-text-2)" }}>
                <span className="ol-mono" style={{ fontSize: 11 }}>{history.length}</span> studies
                {latest && (
                  <span className="ol-mono" style={{ display: "block", fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 2 }}>
                    latest {latest.study_date} · {latest.modality}
                  </span>
                )}
              </div>
              <StatusPill tone={st.tone} dot={st.tone === "live"}>{st.label}</StatusPill>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="ol-btn ol-btn--sm"
                  onClick={() => navigate({ to: "/patients/$patientId", params: { patientId: p.id } })}
                >
                  Open
                </button>
              </div>
            </div>
          );
        })}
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