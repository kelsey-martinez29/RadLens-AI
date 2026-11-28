import { useState } from "react";
import { runAnalysis } from "@/lib/server-fns";

export default function RunAnalysisButton({ studyId, disabled, onDone, label = "Run AI analysis", size }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await runAnalysis({ data: { studyId } });
      onDone?.(result);
      if (result && result.ok === false) setError(result.error || "Analysis did not complete.");
    } catch (e) {
      setError(e?.message || "Analysis request failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
      <button
        type="button"
        className={`ol-btn${size === "sm" ? " ol-btn--sm" : ""}`}
        onClick={start}
        disabled={busy || disabled}
        aria-busy={busy}
      >
        {busy ? (
          <>
            <span
              aria-hidden="true"
              style={{
                width: 11, height: 11, borderRadius: "50%",
                border: "1.5px solid rgba(0,229,255,0.25)", borderTopColor: "var(--as1-accent)",
                animation: "ol-spin 0.8s linear infinite",
              }}
            />
            Processing…
          </>
        ) : label}
      </button>
      {error && (
        <span role="status" style={{ fontSize: 11, color: "var(--as1-warn)", maxWidth: 280, lineHeight: 1.4 }}>
          {error}
        </span>
      )}
    </span>
  );
}