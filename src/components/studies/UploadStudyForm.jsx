import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { records } from "@/api/records";
import { getInferenceStatus, runAnalysis } from "@/lib/server-fns";
import { resolveStudyModality } from "@/lib/modalities";
import UploadFileField, { isSupportedFile } from "./UploadFileField";
import UploadResultCard from "./UploadResultCard";

// Chest X-ray is the active workflow; CT and MRI keep their configuration but
// are paused, so the pause is stated where the scan type is chosen.
const MODALITIES = [
  { value: "X-ray", label: "X-ray · chest (active)" },
  { value: "CT", label: "CT · paused" },
  { value: "MRI", label: "MRI · paused" },
];
const FIELD_GAP = { display: "grid", gap: 12, marginTop: 14 };

// Picking a scan type sets the metadata the inference router expects for it.
const DEFAULTS = {
  "X-ray": { slices: "1", technique: "PA chest radiograph" },
  CT: { slices: "120", technique: "CT chest without IV contrast" },
  MRI: { slices: "60", technique: "MRI chest without contrast" },
};

export default function UploadStudyForm({ patients = [], onCreated, onClose, onOpenStudy }) {
  const [target, setTarget] = useState(patients[0]?.id || "new");
  const [newId, setNewId] = useState("");
  const [newDiagnosis, setNewDiagnosis] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [modality, setModality] = useState("X-ray");
  const [bodyPart, setBodyPart] = useState("Chest");
  const [slices, setSlices] = useState("1");
  const [accession, setAccession] = useState("");
  const [technique, setTechnique] = useState("PA chest radiograph");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [models, setModels] = useState([]);
  const analyse = useServerFn(runAnalysis);

  // Each scan type has its own endpoint, so a missing model is stated up front
  // instead of only after the study has been uploaded.
  useEffect(() => {
    getInferenceStatus()
      .then((state) => setModels(state?.models || []))
      .catch(() => setModels([]));
  }, []);

  const route = resolveStudyModality({ modality });
  const routed = route.model;
  const routedConfig = models.find((m) => m.key === routed?.key);
  const notice = !routed
    ? route.reason
    : models.length && !routedConfig?.configured
      ? `${routed.label} inference not configured — this study is still stored, and its analysis will stop with that notice until ${routed.secret_prefix}_URL is set.`
      : null;

  const changeModality = (value) => {
    setModality(value);
    setBodyPart("Chest");
    setSlices(DEFAULTS[value].slices);
    setTechnique(DEFAULTS[value].technique);
  };

  const selectFile = (picked) => {
    setError("");
    if (!picked) { setFile(null); return; }
    if (!isSupportedFile(picked)) {
      setFile(null);
      setError("Unsupported file type — choose a JPG, PNG or DICOM file.");
      return;
    }
    setFile(picked);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setResult(null);
    if (target === "new" && !newId.trim()) { setError("A de-identified patient ID is required."); return; }
    // A study without stored pixels can never be analysed, so nothing is written
    // to the database until the image is safely in private storage.
    if (!file) {
      setError("Select a JPEG, PNG or DICOM image first — no study is created without a stored file.");
      return;
    }

    setBusy(true);
    try {
      setStatus("Uploading image file…");
      let file_uri = "";
      try {
        const uploaded = await records.integrations.Core.UploadPrivateFile({ file });
        file_uri = uploaded?.file_uri || "";
      } catch (uploadError) {
        throw new Error(
          `Private file storage rejected the image: ${uploadError?.message || "upload failed"}. No study was created — please retry the upload.`,
        );
      }
      if (!file_uri) {
        throw new Error(
          "Private file storage returned no file reference for this image, so no study was created. Please retry the upload.",
        );
      }
      const file_name = file.name;
      const file_size = file.size;

      let patientId = target;
      let deidentified = patients.find((p) => p.id === target)?.deidentified_id;

      if (target === "new") {
        setStatus("Creating patient record…");
        const patient = await records.entities.Patient.create({
          deidentified_id: newId.trim().toUpperCase(),
          diagnosis: newDiagnosis || "Under evaluation",
          stage: "—",
          status: "new_baseline",
          is_demo: false,
        });
        patientId = patient.id;
        deidentified = patient.deidentified_id;
      }

      setStatus("Registering study…");
      const study = await records.entities.ImagingStudy.create({
        patient_id: patientId,
        deidentified_id: deidentified,
        accession: accession || `ACC-${Date.now().toString().slice(-6)}`,
        study_date: date,
        modality,
        body_part: bodyPart,
        technique,
        slice_count: Number(slices) || null,
        series_count: 1,
        institution: "Imported study",
        status: "uploaded",
        source: "dicom_upload",
        render_mode: "unavailable",
        file_name,
        file_uri,
        file_size,
        notes: /\.(jpe?g|png)$/i.test(file_name)
          ? "Uploaded image. Shown in the workstation viewer. Research use only — not a clinical study."
          : "Uploaded DICOM. Stored on this server and not decoded in the browser.",
      });
      // Analysis is only started once the stored record really carries its image.
      if (!study.file_uri) {
        throw new Error("The study was saved without its image reference, so analysis was not started.");
      }
      onCreated?.(study);

      // Hand the registered study to the pipeline so routing, inference and the
      // preliminary report happen without a second manual step.
      setStatus("Running AI analysis…");
      const run = await analyse({ data: { studyId: study.id } }).catch((err) => ({
        ok: false,
        status: "failed",
        error: err?.message || "The analysis request could not be completed.",
      }));

      const record = run?.runId ? await records.entities.AnalysisRun.get(run.runId).catch(() => null) : null;
      const lesions = await records.entities.Lesion.filter({ study_id: study.id }).catch(() => []);
      setResult({ study, run, record, lesions });
    } catch (err) {
      setError(err?.message || "Upload failed.");
    } finally {
      setBusy(false);
      setStatus("");
    }
  };

  const footerButton = { flex: "1 1 auto", minWidth: 130 };

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: "1 1 auto" }}>
      <div className="ol-scroll" style={{ minHeight: 0, flex: "1 1 auto", overflowY: "auto", padding: "14px 20px 18px" }}>
        {result ? (
          <UploadResultCard study={result.study} run={result.run} record={result.record} lesions={result.lesions} />
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            <div>
              <label className="ol-label" htmlFor="up-patient">Patient</label>
              <select id="up-patient" className="ol-field" value={target} onChange={(e) => setTarget(e.target.value)}>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.deidentified_id} · {p.diagnosis}</option>
                ))}
                <option value="new">+ New de-identified patient</option>
              </select>
            </div>

            {target === "new" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="ol-label" htmlFor="up-newid">De-identified ID</label>
                  <input id="up-newid" className="ol-field ol-mono" placeholder="RL-CXR-0512" value={newId} onChange={(e) => setNewId(e.target.value)} />
                </div>
                <div>
                  <label className="ol-label" htmlFor="up-diag">Working diagnosis</label>
                  <input id="up-diag" className="ol-field" placeholder="Lung adenocarcinoma" value={newDiagnosis} onChange={(e) => setNewDiagnosis(e.target.value)} />
                </div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label className="ol-label" htmlFor="up-date">Study date</label>
                <input id="up-date" className="ol-field ol-mono" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div>
                <label className="ol-label" htmlFor="up-modality">Modality</label>
                <select id="up-modality" className="ol-field" value={modality} onChange={(e) => changeModality(e.target.value)}>
                  {MODALITIES.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {modality !== "X-ray" && (
              <p style={{ fontSize: 11.5, color: "var(--as1-warn)", lineHeight: 1.5, margin: 0 }}>
                {modality} development is paused for now. Its existing model configuration is preserved, and analysis
                only runs if a {modality} model is connected.
              </p>
            )}

            {notice && (
              <p style={{ fontSize: 11.5, color: "var(--as1-warn)", lineHeight: 1.5, margin: 0 }}>{notice}</p>
            )}

            <UploadFileField file={file} onSelect={selectFile} disabled={busy} />
            <p style={{ fontSize: 11, color: "var(--as1-text-muted)", margin: 0, lineHeight: 1.5 }}>
              JPG, PNG or a single DICOM object. The file is stored privately and sent to the model through a
              short-lived signed link; JPEG and PNG are previewed above before upload.
            </p>

            <div style={FIELD_GAP}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="ol-label" htmlFor="up-body">Body part</label>
                  <input id="up-body" className="ol-field" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} />
                </div>
                <div>
                  <label className="ol-label" htmlFor="up-slices">Slices</label>
                  <input id="up-slices" className="ol-field ol-mono" type="number" min="1" value={slices} onChange={(e) => setSlices(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="ol-label" htmlFor="up-acc">Accession</label>
                <input id="up-acc" className="ol-field ol-mono" placeholder="ACC-2026-1201" value={accession} onChange={(e) => setAccession(e.target.value)} />
              </div>
              <div>
                <label className="ol-label" htmlFor="up-tech">Technique</label>
                <input id="up-tech" className="ol-field" value={technique} onChange={(e) => setTechnique(e.target.value)} />
              </div>
            </div>

            {error && <p role="alert" style={{ fontSize: 12, color: "var(--as1-danger)", margin: 0, lineHeight: 1.5 }}>{error}</p>}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          justifyContent: "flex-end",
          padding: "12px 20px",
          borderTop: "1px solid var(--as1-hairline)",
          background: "var(--as1-panel-bg)",
          flexShrink: 0,
        }}
      >
        {result ? (
          <>
            <button type="button" className="ol-btn" style={footerButton} onClick={onClose}>Close</button>
            <button type="button" className="ol-btn ol-btn--accent" style={footerButton} onClick={() => onOpenStudy?.(result.study)}>
              Open study
            </button>
          </>
        ) : (
          <>
            <button type="button" className="ol-btn" style={footerButton} onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="ol-btn ol-btn--accent" style={footerButton} disabled={busy}>
              {busy ? (status || "Working…") : "Upload & Analyze"}
            </button>
          </>
        )}
      </div>
    </form>
  );
}