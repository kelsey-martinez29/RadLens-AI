import { useState } from "react";
import StatusPill, { PATIENT_STATUS, STUDY_STATUS } from "@/components/common/StatusPill";
import { examShortLabel, studyOrderKey } from "@/lib/nih-dataset";

export default function PatientListPane({ patients, studies, activePatientId, activeStudyId, onSelectPatient, onSelectStudy, onUpload }) {
  const [q, setQ] = useState("");
  const filtered = patients.filter((p) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (
      p.deidentified_id.toLowerCase().includes(needle) ||
      (p.primary_diagnosis || "").toLowerCase().includes(needle)
    );
  });
  const active = patients.find((p) => p.id === activePatientId);
  const history = studies
    .filter((s) => s.patient_id === activePatientId)
    .slice()
    .sort((a, b) => studyOrderKey(b).localeCompare(studyOrderKey(a)));

  return (
    <div className="flex min-h-0 flex-col" style={{ height: "100%" }}>
      <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
        <div>
          <p className="ol-eyebrow">Patient records</p>
          <p className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text)", marginTop: 3 }}>
            {patients.length} de-identified · demo
          </p>
        </div>
        <button type="button" className="ol-btn ol-btn--sm" onClick={onUpload}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4M7.5 8.5 12 4l4.5 4.5" />
            <path d="M4 16v3.2A1.8 1.8 0 0 0 5.8 21h12.4A1.8 1.8 0 0 0 20 19.2V16" />
          </svg>
          Upload DICOM
        </button>
      </div>

      <div className="px-4 py-2.5" style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
        <input
          className="ol-field"
          placeholder="Search ID or diagnosis…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search patients"
        />
      </div>

      <div className="ol-scroll" style={{ flex: "1 1 auto", minHeight: 96 }}>
        {filtered.length === 0 && (
          <p style={{ padding: "16px", fontSize: 12.5, color: "var(--as1-text-2)" }}>No records match that search.</p>
        )}
        {filtered.map((p) => {
          const st = PATIENT_STATUS[p.status] || PATIENT_STATUS.archived;
          const isActive = p.id === activePatientId;
          return (
            <button
              key={p.id}
              type="button"
              className="ol-row"
              data-active={isActive}
              onClick={() => onSelectPatient(p.id)}
            >
              <span
                className="ol-mono grid shrink-0 place-items-center"
                style={{
                  width: 30, height: 30, borderRadius: 4,
                  border: "1px solid var(--as1-hairline-lift)",
                  background: isActive ? "rgba(0,229,255,0.1)" : "rgba(255,255,255,0.02)",
                  color: isActive ? "var(--as1-accent)" : "var(--as1-text-2)",
                  fontSize: 10,
                }}
                aria-hidden="true"
              >
                {String(p.age ?? "")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="ol-mono block truncate" style={{ fontSize: 12, color: "var(--as1-text)", letterSpacing: "0.02em" }}>
                  {p.deidentified_id}
                </span>
                <span className="block truncate" style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 2 }}>
                  {p.primary_diagnosis} · {p.stage}
                </span>
              </span>
              <StatusPill tone={st.tone} dot={st.tone === "live"}>{st.label}</StatusPill>
            </button>
          );
        })}
      </div>

      <div style={{ borderTop: "1px solid var(--as1-hairline)", flex: "0 0 auto", maxHeight: "45%", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="flex items-center justify-between px-4 py-2.5">
          <p className="ol-eyebrow">Imaging history</p>
          <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-2)" }}>{active?.deidentified_id}</span>
        </div>
        <div className="ol-scroll" style={{ minHeight: 0 }}>
          {history.length === 0 && (
            <p style={{ padding: "0 16px 16px", fontSize: 12.5, color: "var(--as1-text-2)" }}>No studies yet for this patient.</p>
          )}
          {history.map((s) => {
            const st = STUDY_STATUS[s.status] || STUDY_STATUS.uploaded;
            return (
              <button
                key={s.id}
                type="button"
                className="ol-row"
                data-active={s.id === activeStudyId}
                onClick={() => onSelectStudy(s.id)}
                style={{ alignItems: "flex-start" }}
              >
                <span className="ol-mono shrink-0" style={{ fontSize: 10.5, color: "var(--as1-text-2)", width: 62, paddingTop: 1 }}>
                  {examShortLabel(s)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block" style={{ fontSize: 12, color: "var(--as1-text)" }}>
                    {s.modality} · {s.body_part}
                  </span>
                  <span className="ol-mono block" style={{ fontSize: 10.5, color: "var(--as1-text-muted)", marginTop: 2 }}>
                    {s.slice_count} slices · {s.source === "demo_reference" ? "reference set" : s.source === "nih_sample" ? "NIH research sample" : "uploaded"}
                  </span>
                </span>
                <StatusPill tone={st.tone} dot={st.dot}>{st.label}</StatusPill>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}