import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { addComparisonMeasurement } from "@/lib/server-fns";

/**
 * Reviewer-entered measurements for a stored comparison. Only values the
 * reviewer confirms against the source image are stored; the classification
 * model itself reports no measurement.
 */
export default function ManualMeasurementsCard({ comparison, onSaved }) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(addComparisonMeasurement);

  if (!comparison) return null;
  const entries = comparison.manual_measurements || [];

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!label.trim()) { setError("Name the structure or finding you measured."); return; }
    const mm = Number(value);
    if (!Number.isFinite(mm) || mm <= 0) { setError("Enter the measured diameter in millimetres."); return; }
    if (!verified) {
      setError("Confirm you verified this value on the source image — unverified entries are not stored.");
      return;
    }
    setBusy(true);
    try {
      const result = await save({ data: { comparisonId: comparison.id, label, value_mm: mm, note } });
      if (!result?.ok) { setError(result?.error || "Could not save the measurement."); return; }
      setLabel("");
      setValue("");
      setNote("");
      setVerified(false);
      onSaved?.();
    } catch (err) {
      setError(err?.message || "Could not save the measurement.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {entries.length > 0 ? (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginBottom: 14 }}>
          <thead>
            <tr>
              {["Measurement", "Value", "Verified by"].map((heading) => (
                <th key={heading} className="ol-eyebrow" style={{ textAlign: "left", paddingBottom: 8, borderBottom: "1px solid var(--as1-hairline)" }}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => (
              <tr key={`${entry.label}-${index}`} style={{ borderBottom: "1px solid var(--as1-hairline)" }}>
                <td style={{ padding: "8px 8px 8px 0", color: "var(--as1-text)" }}>
                  {entry.label}
                  {entry.note ? <span style={{ display: "block", fontSize: 10.5, color: "var(--as1-text-muted)" }}>{entry.note}</span> : null}
                </td>
                <td className="ol-mono" style={{ color: "var(--as1-text)" }}>{Number(entry.value_mm).toFixed(1)} mm</td>
                <td style={{ fontSize: 11, color: "var(--as1-text-2)" }}>{entry.entered_by || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginBottom: 12, lineHeight: 1.55 }}>
          No verified manual measurements on this comparison. The X-ray classifier reports no size or location, so any
          measurement here must come from your own review of the source image.
        </p>
      )}

      <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="ol-label" htmlFor="mm-label">Structure / finding</label>
            <input id="mm-label" className="ol-field" placeholder="Right lower lobe opacity" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div>
            <label className="ol-label" htmlFor="mm-value">Measured diameter (mm)</label>
            <input id="mm-value" className="ol-field ol-mono" type="number" min="0.1" step="0.1" placeholder="18.4" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="ol-label" htmlFor="mm-note">Note (optional)</label>
          <input id="mm-note" className="ol-field" placeholder="Measured on the PA view at full inspiration" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 11.5, color: "var(--as1-text-2)", lineHeight: 1.5 }}>
          <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} style={{ marginTop: 2 }} />
          I verified this measurement on the source image.
        </label>
        {error && <p role="alert" style={{ fontSize: 11.5, color: "var(--as1-danger)", margin: 0 }}>{error}</p>}
        <div>
          <button type="submit" className="ol-btn ol-btn--accent" disabled={busy}>
            {busy ? "Saving…" : "Store verified measurement"}
          </button>
        </div>
      </form>
    </div>
  );
}