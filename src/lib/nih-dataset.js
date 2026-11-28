// Facts about the public NIH ChestX-ray14 sample importer, shared by client and
// server code. The dataset publishes patient_id, scan_id, age, sex, its own
// reference labels and the image — and no examination dates, diagnoses or
// reports. Nothing here invents any of those.

export const NIH_DATASET = "NIH ChestX-ray14";
export const NIH_SOURCE = "nih_sample";

// Label indices exactly as documented by the dataset (README of the Hugging
// Face release of ChestX-ray14).
export const NIH_LABELS = [
  "No Finding",
  "Atelectasis",
  "Cardiomegaly",
  "Effusion",
  "Infiltration",
  "Mass",
  "Nodule",
  "Pneumonia",
  "Pneumothorax",
  "Consolidation",
  "Edema",
  "Emphysema",
  "Fibrosis",
  "Pleural Thickening",
  "Hernia",
];

export function labelNames(indices) {
  return (Array.isArray(indices) ? indices : [])
    .map((index) => NIH_LABELS[Number(index)])
    .filter(Boolean);
}

export const isDatasetSample = (study) => study?.source === NIH_SOURCE;

// The dataset's own scan order — the only ordering it documents.
export function studyOrderKey(study) {
  const sequence = Number.isFinite(Number(study?.dataset_sequence)) ? Number(study.dataset_sequence) : 0;
  return `${study?.study_date || "0000-00-00"}|${String(sequence).padStart(4, "0")}`;
}

export function examShortLabel(study) {
  if (study?.study_date) return study.study_date;
  if (Number.isFinite(Number(study?.dataset_sequence))) return `scan #${Number(study.dataset_sequence) + 1}`;
  return "undated";
}

export function examDateLabel(study) {
  if (study?.study_date) return study.study_date;
  if (Number.isFinite(Number(study?.dataset_sequence))) {
    return `Dataset scan #${Number(study.dataset_sequence) + 1} · no exam date`;
  }
  return "No exam date recorded";
}

export function datasetLabelText(study) {
  const labels = Array.isArray(study?.dataset_labels) ? study.dataset_labels : [];
  return labels.length ? labels.join(", ") : "none listed";
}