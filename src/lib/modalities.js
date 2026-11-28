// Shared catalogue of imaging tasks. Safe to import on both client and server:
// it holds no secrets — endpoints and keys are resolved server-side only
// (see src/lib/inference.server.js).

export const MODALITY_MODELS = [
  {
    key: "chest_xray",
    label: "Chest X-ray",
    canonical_modality: "X-ray",
    study_modalities: ["X-RAY", "XRAY", "XR", "CR", "DX", "RADIOGRAPH", "CHEST X-RAY"],
    body_parts: ["chest", "thorax", "lung", "pulmonary", "rib"],
    task: "chest_xray_classification",
    task_label: "Chest X-ray classification",
    output: "findings",
    priority: 1,
    enabled: true,
    accepts: ["dicom", "raster"],
    secret_prefix: "ONCOLENS_XRAY",
    fallback_secret_prefix: null,
  },
  {
    key: "chest_ct",
    label: "Chest CT",
    canonical_modality: "CT",
    study_modalities: ["CT", "CHEST CT"],
    body_parts: ["chest", "thorax", "lung", "pulmonary"],
    task: "lung_ct_nodule_detection",
    task_label: "Lung CT nodule detection",
    output: "lesions",
    priority: 2,
    enabled: true,
    accepts: ["dicom", "series_zip"],
    secret_prefix: "ONCOLENS_CT",
    // A single-endpoint deployment predating the router keeps working for CT only.
    fallback_secret_prefix: "ONCOLENS_INFERENCE",
  },
  {
    key: "mri",
    label: "MRI",
    canonical_modality: "MRI",
    study_modalities: ["MRI", "MR"],
    body_parts: [],
    task: null,
    task_label: "No MRI model registered",
    output: null,
    priority: 3,
    enabled: false,
    accepts: [],
    secret_prefix: "ONCOLENS_MRI",
    fallback_secret_prefix: null,
  },
];

export const STUDY_MODALITIES = ["X-ray", "CT", "MRI", "PET/CT"];

const upper = (value) => String(value ?? "").trim().toUpperCase();

export function modelByKey(key) {
  return MODALITY_MODELS.find((m) => m.key === key) || null;
}

// Decides which model may read a study, before anything is sent anywhere.
// Returns { model, reason } — reason is the plain-language refusal when no
// model handles this scan type, so the pipeline can stop instead of inventing
// findings.
export function resolveStudyModality(study) {
  const raw = study?.modality;
  const model = MODALITY_MODELS.find((m) => m.study_modalities.includes(upper(raw)));

  if (!model) {
    return {
      model: null,
      reason: `No imaging model is registered for "${raw || "unspecified"}" studies. Supported scan types: chest X-ray, chest CT.`,
    };
  }
  if (!model.enabled) {
    return {
      model: null,
      model_label: model.label,
      reason: `${model.label} analysis is not available yet — no model is registered for this scan type. The study is stored and no findings are produced.`,
    };
  }
  return { model, reason: null };
}