import { useEffect, useRef, useState } from "react";

// JPEG, PNG and DICOM only — the formats the inference services accept.
export const ACCEPTED_FILE = ".jpg,.jpeg,.png,.dcm,.dicom,image/jpeg,image/png,application/dicom";
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png"];

export function isSupportedFile(file) {
  if (!file) return false;
  const ext = String(file.name || "").toLowerCase().split(".").pop();
  return IMAGE_EXTENSIONS.includes(ext) || ["dcm", "dicom"].includes(ext);
}

const isRaster = (file) => IMAGE_EXTENSIONS.includes(String(file?.name || "").toLowerCase().split(".").pop());

function prettySize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadFileField({ file, onSelect, disabled = false }) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);

  // Object URLs are created and revoked with the file so nothing leaks between picks.
  useEffect(() => {
    if (!file || !isRaster(file)) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div>
      <label className="ol-label" htmlFor="up-file">Image file</label>
      <input
        id="up-file"
        ref={inputRef}
        type="file"
        accept={ACCEPTED_FILE}
        disabled={disabled}
        style={{ display: "none" }}
        onChange={(e) => onSelect(e.target.files?.[0] || null)}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          className="ol-btn"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {file ? "Choose a different file" : "Choose file"}
        </button>
        <span className="ol-mono" style={{ fontSize: 11, color: file ? "var(--as1-text)" : "var(--as1-text-muted)", minWidth: 0, overflowWrap: "anywhere" }}>
          {file ? `${file.name} · ${prettySize(file.size)}` : "No file selected — JPG, PNG or DICOM"}
        </span>
        {file && (
          <button type="button" className="ol-btn ol-btn--sm ol-btn--ghost" disabled={disabled} onClick={() => onSelect(null)}>
            Remove
          </button>
        )}
      </div>

      {preview && (
        <img
          src={preview}
          alt={`Preview of ${file.name}`}
          style={{
            display: "block",
            marginTop: 10,
            maxHeight: 190,
            maxWidth: "100%",
            objectFit: "contain",
            borderRadius: 6,
            border: "1px solid var(--as1-hairline)",
            background: "#04070c",
          }}
        />
      )}
      {file && !preview && (
        <p className="ol-mono" style={{ fontSize: 11, color: "var(--as1-text-2)", marginTop: 8 }}>
          DICOM object selected — no inline preview, pixel data stays in private storage.
        </p>
      )}
    </div>
  );
}