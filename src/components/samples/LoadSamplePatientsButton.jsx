import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { importSamplePatients } from "@/lib/server-fns";
import { NIH_DATASET } from "@/lib/nih-dataset";

// One-click import of the public NIH sample cases. It never creates a second
// copy of a stored patient or scan, so pressing it again is safe.
export default function LoadSamplePatientsButton({ onDone, className = "ol-btn" }) {
  const load = useServerFn(importSamplePatients);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const summary = await load({ data: {} });
      setResult(summary);
      if (summary?.importedPatients || summary?.importedStudies) onDone?.();
    } catch (err) {
      setError(err?.message || "The sample patients could not be loaded.");
    } finally {
      setBusy(false);
    }
  };

  const summary = result
    ? `${result.patients} NIH patient${result.patients === 1 ? "" : "s"} · ${result.importedStudies} X-ray${result.importedStudies === 1 ? "" : "s"} imported` +
      (result.skippedStudies ? ` · ${result.skippedStudies} already stored` : "")
    : "";

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      <button type="button" className={className} onClick={run} disabled={busy}>
        {busy ? "Loading NIH samples…" : "Load Sample Patients"}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: 11, color: "var(--as1-danger)", lineHeight: 1.5, maxWidth: 320 }}>
          {error}
        </span>
      )}
      {result && !error && (
        <span role="status" style={{ fontSize: 11, color: "var(--as1-text-2)", lineHeight: 1.5, maxWidth: 320 }}>
          {summary}
          {result.errors?.length ? ` · ${result.errors.length} scan(s) failed: ${result.errors[0]}` : ""}
          {" · "}{NIH_DATASET} research samples, marked as such.
        </span>
      )}
    </span>
  );
}