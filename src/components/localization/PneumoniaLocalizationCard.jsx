import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { localizePneumonia } from "@/lib/server-fns";
import StatusPill from "@/components/common/StatusPill";

const RESEARCH_ONLY = "AI-Suggested Pneumonia Localization — Research Only";

const percent = (fraction) => {
  if (fraction === null || fraction === undefined) return "—";
  const value = Number(fraction) * 100;
  if (!Number.isFinite(value)) return "—";
  return value === 0 ? "0%" : `${value < 1 ? value.toFixed(2) : value.toFixed(1)}%`;
};

const stamp = (iso) => (iso ? `${String(iso).replace("T", " ").slice(0, 16)} UTC` : "—");

const STATUS_TEXT = {
  failed: "Model request failed",
  unsupported: "Image not supported",
  not_configured: "Service not configured",
};

export default function PneumoniaLocalizationCard({
  study,
  localization,
  showOverlay,
  onToggleOverlay,
  overlayReady,
  onFinished,
}) {
  const run = useServerFn(localizePneumonia);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setRunning(true);
    setError("");
    try {
      const result = await run({ data: { studyId: study.id } });
      if (!result?.ok) {
        setError(result?.error || "Localization did not return a result.");
      }
      onFinished?.(result?.localization || null);
    } catch (failure) {
      setError(failure?.message || "The localization request could not be completed.");
    } finally {
      setRunning(false);
    }
  };

  const completed = localization?.status === "completed";
  const coverage = completed ? Number(localization.highlighted_fraction) : null;
  const emptyMask = completed && coverage === 0;

  return (
    <div className="ol-card">
      <div className="ol-card-head">
        <p className="ol-h2">Pneumonia localization</p>
        <StatusPill tone="warn">research only</StatusPill>
      </div>
      <div className="ol-card-body" style={{ display: "grid", gap: 10 }}>
        <p style={{ fontSize: 12, lineHeight: 1.6, color: "var(--as1-text-2)" }}>
          Sends this stored X-ray to the connected chest X-ray service&rsquo;s <span className="ol-mono">/localize</span>{" "}
          endpoint and stores the returned opacity mask. Separate model, separate output — it does not change the
          DenseNet findings or the report.
        </p>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="ol-btn ol-btn--sm" onClick={start} disabled={running}>
            {running ? "Localizing…" : "Localize Pneumonia"}
          </button>
          {completed && overlayReady && (
            <button type="button" className="ol-btn ol-btn--sm ol-btn--ghost" onClick={() => onToggleOverlay(!showOverlay)}>
              {showOverlay ? "Hide overlay" : "Show overlay"}
            </button>
          )}
        </div>

        {error && (
          <p className="ol-mono" style={{ fontSize: 11, lineHeight: 1.5, color: "var(--as1-warn)" }}>
            {error}
          </p>
        )}

        {localization && !completed && (
          <div style={{ display: "grid", gap: 4, paddingTop: 4, borderTop: "1px solid var(--as1-hairline)" }}>
            <p className="ol-mono" style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--as1-warn)" }}>
              {(STATUS_TEXT[localization.status] || "No overlay available").toUpperCase()}
            </p>
            <p style={{ fontSize: 12, lineHeight: 1.5, color: "var(--as1-text-2)" }}>{localization.error}</p>
            <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)" }}>
              {stamp(localization.requested_at)}
            </p>
          </div>
        )}

        {completed && (
          <div style={{ display: "grid", gap: 8, paddingTop: 8, borderTop: "1px solid var(--as1-hairline)" }}>
            <p style={{ fontSize: 12.5, fontWeight: 600, color: "var(--as1-text)", lineHeight: 1.45 }}>{RESEARCH_ONLY}</p>

            <p className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)" }}>
              {localization.model_name || "Unnamed model"} {localization.model_version || ""} · {localization.task}
            </p>

            <p className="ol-mono" style={{ fontSize: 12, color: "var(--as1-icy)" }}>
              pneumonia score {localization.classification_score === null ? "not reported" : Number(localization.classification_score).toFixed(3)}
            </p>
            <p style={{ fontSize: 11, color: "var(--as1-text-2)", lineHeight: 1.55 }}>
              This score comes from the localization model and is reported separately from the DenseNet class
              probabilities above — the two are not combined.
            </p>

            <p className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text-2)" }}>
              mask {localization.mask_width && localization.mask_height ? `${localization.mask_width}×${localization.mask_height}` : "size unreported"}
              {" · "}threshold {localization.threshold === null ? "—" : Number(localization.threshold).toFixed(2)}
              {" · "}coverage {percent(localization.highlighted_fraction)}
            </p>
            {localization.mask_label && (
              <p style={{ fontSize: 11.5, color: "var(--as1-text-2)" }}>
                Service label: “{localization.mask_label}” ({localization.mask_units || "units unreported"})
              </p>
            )}

            {emptyMask && (
              <p style={{ fontSize: 11.5, color: "var(--as1-warn)", lineHeight: 1.55 }}>
                The service returned a valid mask, but no pixel exceeds its threshold, so the overlay is empty for this
                scan. Nothing was drawn on the image.
              </p>
            )}

            {!emptyMask && showOverlay && (
              <p style={{ fontSize: 11.5, color: "var(--as1-icy)", lineHeight: 1.55 }}>
                The mask is drawn over the X-ray in the viewer. It marks opacity the model flagged, not a diagnosis or a
                reliable boundary.
              </p>
            )}

            {localization.limitations && (
              <p style={{ fontSize: 11, color: "var(--as1-text-muted)", lineHeight: 1.55 }}>{localization.limitations}</p>
            )}

            <p className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-muted)" }}>
              {stamp(localization.completed_at)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}