const TONES = {
  live: "ol-pill--live",
  warn: "ol-pill--warn",
  info: "ol-pill--info",
  icy: "ol-pill--icy",
  danger: "ol-pill--danger",
  muted: "ol-pill--muted",
};

export default function StatusPill({ tone = "muted", dot = false, children, className = "" }) {
  return (
    <span className={`ol-pill ${TONES[tone] || ""} ${className}`.trim()}>
      {dot && <span className="ol-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export const STUDY_STATUS = {
  uploaded: { label: "Uploaded", tone: "muted" },
  validated: { label: "Validated", tone: "icy" },
  processing: { label: "Processing", tone: "warn", dot: true },
  analyzed: { label: "AI analysed", tone: "info" },
  review_required: { label: "Review required", tone: "warn", dot: true },
  failed: { label: "Processing failed", tone: "danger" },
};

export const PATIENT_STATUS = {
  active_monitoring: { label: "Active monitoring", tone: "live" },
  awaiting_review: { label: "Awaiting review", tone: "warn" },
  new_baseline: { label: "New baseline", tone: "icy" },
  archived: { label: "Archived", tone: "muted" },
};