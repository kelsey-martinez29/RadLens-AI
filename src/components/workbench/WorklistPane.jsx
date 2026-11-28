import StatusPill, { STUDY_STATUS } from "@/components/common/StatusPill";
import { examShortLabel, studyOrderKey } from "@/lib/nih-dataset";

// Studies still needing work on the workstation, and the completed ones.
const PENDING = ["uploaded", "validated", "processing", "review_required"];
const COMPLETED = ["analyzed", "failed"];

function StudyRow({ study, patient, active, onSelect }) {
  const st = STUDY_STATUS[study.status] || STUDY_STATUS.uploaded;
  return (
    <button
      type="button"
      className="ol-row"
      data-active={active}
      onClick={() => onSelect(study)}
      style={{ alignItems: "flex-start" }}
    >
      <span className="ol-mono shrink-0" style={{ fontSize: 10.5, color: "var(--as1-text-2)", width: 64, paddingTop: 1 }}>
        {examShortLabel(study)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="ol-mono block truncate" style={{ fontSize: 12, color: "var(--as1-text)", letterSpacing: "0.02em" }}>
          {patient?.deidentified_id || "—"}
        </span>
        <span className="block truncate" style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 2 }}>
          {study.modality} · {study.body_part}
        </span>
      </span>
      <StatusPill tone={st.tone} dot={st.dot}>{st.label}</StatusPill>
    </button>
  );
}

export default function WorklistPane({ studies = [], patients = [], activeStudyId, onSelectStudy, onUpload }) {
  const patientById = new Map(patients.map((p) => [p.id, p]));
  const ordered = studies.slice().sort((a, b) => studyOrderKey(b).localeCompare(studyOrderKey(a)));
  const pending = ordered.filter((s) => PENDING.includes(s.status));
  const completed = ordered.filter((s) => COMPLETED.includes(s.status));

  return (
    <div className="flex min-h-0 flex-col" style={{ height: "100%" }}>
      <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
        <div>
          <p className="ol-eyebrow">Worklist</p>
          <p className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text)", marginTop: 3 }}>
            {pending.length} pending · {completed.length} completed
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

      <div style={{ flex: "1 1 55%", minHeight: 0, display: "flex", flexDirection: "column", borderBottom: "1px solid var(--as1-hairline)" }}>
        <div className="flex items-center justify-between px-4 py-2.5">
          <p className="ol-eyebrow">To work on</p>
          <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-accent)" }}>{pending.length}</span>
        </div>
        <div className="ol-scroll" style={{ minHeight: 0 }}>
          {pending.length === 0 && (
            <p style={{ padding: "0 16px 14px", fontSize: 12.5, color: "var(--as1-text-2)" }}>
              Nothing waiting — every study has been analysed.
            </p>
          )}
          {pending.map((s) => (
            <StudyRow
              key={s.id}
              study={s}
              patient={patientById.get(s.patient_id)}
              active={s.id === activeStudyId}
              onSelect={onSelectStudy}
            />
          ))}
        </div>
      </div>

      <div style={{ flex: "1 1 45%", minHeight: 0, display: "flex", flexDirection: "column" }}>
        <div className="flex items-center justify-between px-4 py-2.5">
          <p className="ol-eyebrow">Completed history</p>
          <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-2)" }}>{completed.length}</span>
        </div>
        <div className="ol-scroll" style={{ minHeight: 0 }}>
          {completed.length === 0 && (
            <p style={{ padding: "0 16px 16px", fontSize: 12.5, color: "var(--as1-text-2)" }}>
              No completed studies yet.
            </p>
          )}
          {completed.map((s) => (
            <StudyRow
              key={s.id}
              study={s}
              patient={patientById.get(s.patient_id)}
              active={s.id === activeStudyId}
              onSelect={onSelectStudy}
            />
          ))}
        </div>
      </div>
    </div>
  );
}