import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";
import { examDateLabel, examShortLabel } from "@/lib/nih-dataset";

/**
 * Renders a stored chest X-ray raster (JPG/PNG in private storage) through a
 * short-lived signed URL. Annotation-free on purpose: classification output has
 * no location, so nothing is drawn over the pixels.
 */
export default function XrayRasterView({ study, tag = "", overlayUrl = "" }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);

  useEffect(() => {
    let alive = true;
    setUrl("");
    setError("");
    if (!study?.file_uri) {
      setError("This study has no stored image file.");
      return () => { alive = false; };
    }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: study.file_uri, expires_in: 900 })
      .then((result) => { if (alive) setUrl(result?.signed_url || ""); })
      .catch((err) => { if (alive) setError(err?.message || "The stored image could not be opened."); });
    return () => { alive = false; };
  }, [study?.file_uri]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative flex-1" style={{ background: "#02050a", minHeight: 230 }}>
        {url ? (
          <Image
            src={url}
            alt={`Chest X-ray ${examShortLabel(study)}`}
            fittingType="fit"
            className="absolute inset-0 h-full w-full"
            style={{ objectFit: "contain", filter: `brightness(${brightness}%) contrast(${contrast}%)` }}
          />
        ) : (
          <div className="absolute inset-0 grid place-content-center gap-2 p-6 text-center">
            <p className="ol-mono" style={{ fontSize: 10.5, letterSpacing: "0.1em", color: error ? "var(--as1-warn)" : "var(--as1-text-muted)" }}>
              {error ? "IMAGE UNAVAILABLE" : "LOADING STORED IMAGE…"}
            </p>
            {error && <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", maxWidth: 260, lineHeight: 1.5 }}>{error}</p>}
          </div>
        )}
        {url && overlayUrl && (
          <img
            src={overlayUrl}
            alt="AI-suggested pneumonia localization overlay, research only"
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ objectFit: "contain", opacity: 0.55 }}
          />
        )}
        {tag && (
          <span
            className="ol-mono pointer-events-none absolute left-3 top-3"
            style={{ fontSize: 10, letterSpacing: "0.12em", color: "var(--as1-icy)", background: "rgba(3,10,20,0.75)", padding: "2px 6px", borderRadius: 3 }}
          >
            {tag}
          </span>
        )}
        <span className="ol-mono pointer-events-none absolute bottom-3 left-3" style={{ fontSize: 10, color: "var(--as1-text-2)" }}>
          {examDateLabel(study)} · {study?.modality}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-3 py-2" style={{ borderColor: "var(--as1-hairline)" }}>
        <label className="ol-mono flex items-center gap-1.5" style={{ fontSize: 9.5, color: "var(--as1-text-muted)" }}>
          B
          <input className="ol-range w-16" type="range" min={50} max={180} value={brightness} aria-label="Brightness" onChange={(e) => setBrightness(Number(e.target.value))} />
        </label>
        <label className="ol-mono flex items-center gap-1.5" style={{ fontSize: 9.5, color: "var(--as1-text-muted)" }}>
          C
          <input className="ol-range w-16" type="range" min={50} max={200} value={contrast} aria-label="Contrast" onChange={(e) => setContrast(Number(e.target.value))} />
        </label>
        <button type="button" className="ol-btn ol-btn--sm ol-btn--ghost" onClick={() => { setBrightness(100); setContrast(100); }}>
          Reset
        </button>
      </div>
    </div>
  );
}